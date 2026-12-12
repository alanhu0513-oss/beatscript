import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, rename, rm, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

const PORT = Number(process.env.DEMO_PORT || 4177);
const BASE_URL = `http://127.0.0.1:${PORT}/`;
const outputDir = path.join(process.cwd(), 'docs', 'demo');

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
  env: { ...process.env, PORT: String(PORT) },
  stdio: ['ignore', 'pipe', 'pipe'],
});

let browser;
let videoTempDir;
try {
  await waitForServer(BASE_URL);
  await mkdir(outputDir, { recursive: true });
  videoTempDir = await mkdtemp(path.join(os.tmpdir(), 'beatscript-demo-'));

  const chromePath = process.env.CHROME_PATH
    || (process.platform === 'darwin' && existsSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
      ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      : undefined);

  browser = await chromium.launch({ headless: true, executablePath: chromePath });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    recordVideo: { dir: videoTempDir, size: { width: 1440, height: 900 } },
    acceptDownloads: true,
  });
  const page = await context.newPage();
  await page.goto(BASE_URL);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForTimeout(700);

  await page.locator('#playBtn').click();
  await page.waitForTimeout(4000);
  await page.locator('#stopBtn').click();
  await page.waitForTimeout(500);

  await page.locator('#presetSelect').selectOption('velvet-room');
  await page.waitForTimeout(500);
  await page.locator('#playBtn').click();
  await page.waitForTimeout(5000);
  await page.locator('#stopBtn').click();
  await page.waitForTimeout(500);

  const [wavDownload] = await Promise.all([
    page.waitForEvent('download', { timeout: 60000 }),
    page.locator('#exportBtn').click(),
  ]);
  await wavDownload.saveAs(path.join(outputDir, 'beatscript-demo.wav'));

  const [midiDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#exportMidiBtn').click(),
  ]);
  await midiDownload.saveAs(path.join(outputDir, 'beatscript-demo.mid'));

  await page.waitForTimeout(700);
  const video = page.video();
  await page.close();
  const rawVideoPath = await video.path();
  const finalVideoPath = path.join(outputDir, 'beatscript-demo.webm');
  await rename(rawVideoPath, finalVideoPath);
  await context.close();

  for (const file of [finalVideoPath, path.join(outputDir, 'beatscript-demo.wav'), path.join(outputDir, 'beatscript-demo.mid')]) {
    const info = await stat(file);
    console.log(`${path.relative(process.cwd(), file)} ${(info.size / 1024 / 1024).toFixed(1)} MB`);
  }
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
  if (videoTempDir) await rm(videoTempDir, { recursive: true, force: true });
}
