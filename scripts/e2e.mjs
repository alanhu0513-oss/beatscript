import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

const PORT = Number(process.env.E2E_PORT || 4175);
const BASE_URL = `http://127.0.0.1:${PORT}/`;
const MODIFIER = process.platform === 'darwin' ? 'Meta' : 'Control';

function assert(condition, message, detail = '') {
  if (!condition) throw new Error(`${message}${detail ? `: ${detail}` : ''}`);
  console.log(`PASS ${message}`);
}

async function waitForServer(url, timeoutMs = 10000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Server did not start at ${url}`);
}

const server = spawn(process.execPath, ['scripts/serve.mjs', process.cwd()], {
  cwd: process.cwd(),
  env: { ...process.env, PORT: String(PORT) },
  stdio: ['ignore', 'pipe', 'pipe'],
});

let browser;
let tempDir;

try {
  await waitForServer(BASE_URL);
  tempDir = await mkdtemp(path.join(os.tmpdir(), 'beatscript-e2e-'));

  const chromePath = process.env.CHROME_PATH
    || (process.platform === 'darwin' && existsSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
      ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      : undefined);

  browser = await chromium.launch({ headless: true, executablePath: chromePath });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    permissions: ['clipboard-read', 'clipboard-write'],
    acceptDownloads: true,
  });
  await context.addInitScript(() => {
    window.__mockMidiInput = { name: 'Mock Keys', onmidimessage: null };
    navigator.requestMIDIAccess = async () => ({
      inputs: new Map([['mock', window.__mockMidiInput]]),
      outputs: new Map(),
      onstatechange: null,
    });
  });

  const page = await context.newPage();
  const errors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(`PAGE: ${error.message}`));
  page.on('crash', () => errors.push('PAGE CRASHED'));

  await page.goto(BASE_URL);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForTimeout(300);

  const initial = await page.locator('#codeEditor').inputValue();
  assert(initial.includes('tempo 128'), 'bundled preset loads');
  assert(await page.locator('#exportMidiBtn').isEnabled(), 'MIDI export is enabled');
  assert(await page.locator('.patch-chip.is-live').textContent() === 'keys', 'live patch defaults to keys');

  let [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#exportMidiBtn').click(),
  ]);
  const midiPath = path.join(tempDir, 'export.mid');
  await download.saveAs(midiPath);
  const midi = await readFile(midiPath);
  assert(midi.subarray(0, 4).toString() === 'MThd', 'MIDI download has SMF header');
  assert(midi.length > 500, 'MIDI download contains events');

  [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 60000 }),
    page.locator('#exportBtn').click(),
  ]);
  const wavPath = path.join(tempDir, 'export.wav');
  await download.saveAs(wavPath);
  const wav = await readFile(wavPath);
  assert(wav.subarray(0, 4).toString() === 'RIFF', 'WAV download has RIFF header');
  assert(wav.length > 1_000_000, 'WAV offline render is non-trivial');

  await page.locator('#codeEditor').evaluate((editor) => {
    editor.focus();
    editor.selectionStart = editor.selectionEnd = 0;
  });
  await page.keyboard.type('#');
  const typed = await page.locator('#codeEditor').inputValue();
  await page.keyboard.press(`${MODIFIER}+z`);
  const undone = await page.locator('#codeEditor').inputValue();
  await page.keyboard.press(`${MODIFIER}+Shift+z`);
  const redone = await page.locator('#codeEditor').inputValue();
  await page.keyboard.press(`${MODIFIER}+z`);
  assert(typed.length === initial.length + 1 && undone === initial, 'undo restores previous code');
  assert(redone === typed, 'redo restores edit');

  [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#saveFileBtn').click(),
  ]);
  const savedPath = path.join(tempDir, 'saved.bs');
  await download.saveAs(savedPath);
  assert((await readFile(savedPath, 'utf8')) === initial, 'save downloads current script');
  assert(download.suggestedFilename().endsWith('.bs'), 'save uses .bs extension');

  await page.locator('#shareBtn').click();
  await page.waitForTimeout(250);
  const shareUrl = await page.evaluate(() => navigator.clipboard.readText());
  assert(shareUrl.includes('#s='), 'share copies an embedded URL');

  const sharedPage = await context.newPage();
  const sharedErrors = [];
  sharedPage.on('pageerror', (error) => sharedErrors.push(error.message));
  await sharedPage.goto(shareUrl);
  await sharedPage.waitForTimeout(300);
  assert((await sharedPage.locator('#codeEditor').inputValue()) === initial, 'share URL restores exact script');
  assert((await sharedPage.locator('#statusText').textContent()).includes('SHARED'), 'share URL reports shared load');
  await sharedPage.close();
  errors.push(...sharedErrors);

  await page.locator('#codeEditor').evaluate((editor) => {
    editor.focus();
    editor.selectionStart = editor.selectionEnd = editor.value.length;
  });
  await page.keyboard.type('\n');
  const draftCode = await page.locator('#codeEditor').inputValue();
  await page.reload();
  await page.waitForTimeout(300);
  assert((await page.locator('#codeEditor').inputValue()) === draftCode, 'local draft survives reload');

  await page.locator('#playBtn').click();
  await page.waitForTimeout(250);
  await page.locator('#stopBtn').click();

  await page.locator('#midiBtn').click();
  await page.waitForTimeout(150);
  assert((await page.locator('#midiBtn').textContent()).includes('MIDI in: 1'), 'Web MIDI device connects');
  assert(await page.locator('#midiCaptureBtn').isEnabled(), 'capture enables with input');

  await page.locator('#midiCaptureBtn').click();
  assert((await page.locator('#statusText').textContent()).includes('CAPTURE ARMED'), 'MIDI capture arms');

  await page.evaluate(async () => {
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const send = (data) => window.__mockMidiInput.onmidimessage({ data: new Uint8Array(data) });
    send([0x90, 60, 100]);
    send([0x90, 64, 100]);
    await sleep(117);
    send([0x80, 60, 0]);
    send([0x80, 64, 0]);
    await sleep(120);
    send([0x90, 67, 90]);
    await sleep(30);
    send([0x80, 67, 0]);
  });

  await page.waitForTimeout(2400);
  const captured = await page.locator('#codeEditor').inputValue();
  assert(captured.includes('section MIDI_Capture'), 'MIDI capture appends a section');
  assert(captured.includes('keys [C4 E4] . G4'), 'MIDI capture quantizes chord and note');

  await page.locator('#codeEditor').evaluate((editor) => editor.focus());
  await page.keyboard.press(`${MODIFIER}+z`);
  assert(!(await page.locator('#codeEditor').inputValue()).includes('section MIDI_Capture'), 'capture is one undo step');
  await page.keyboard.press(`${MODIFIER}+Shift+z`);
  assert((await page.locator('#codeEditor').inputValue()).includes('section MIDI_Capture'), 'redo restores capture');

  await page.locator('#playBtn').click();
  await page.waitForTimeout(350);
  assert((await page.locator('#statusText').textContent()).includes('PLAYING'), 'captured song plays');
  assert(await page.locator('#errorBanner').getAttribute('hidden') !== null, 'captured song compiles without errors');
  await page.locator('#stopBtn').click();

  assert(!(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)), 'desktop layout does not overflow');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(250);
  assert(!(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)), 'mobile layout does not overflow');
  assert(await page.locator('#saveFileBtn').isVisible(), 'file actions remain visible on mobile');

  assert(errors.length === 0, 'no browser console or page errors', JSON.stringify(errors));
  console.log('E2E suite complete');
} catch (error) {
  console.error('E2E FAILED');
  console.error(error);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
  if (tempDir) await rm(tempDir, { recursive: true, force: true });
}
