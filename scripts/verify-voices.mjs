import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { INSTRUMENT_CATALOG } from '../src/parser.js';

const PORT = Number(process.env.VOICE_PORT || 4179);
const BASE_URL = `http://127.0.0.1:${PORT}/`;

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
try {
  await waitForServer(BASE_URL);
  const chromePath = process.env.CHROME_PATH
    || (process.platform === 'darwin' && existsSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
      ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      : undefined);

  browser = await chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage();
  await page.goto(BASE_URL);
  await page.waitForTimeout(250);

  const results = await page.evaluate(async (instruments) => {
    const { parseProgram } = await import('./src/parser.js');
    const { exportWav } = await import('./src/exporter.js');

    async function measure(instrument) {
      const code = `tempo 120\nsection Probe {\n  ${instrument} x...............\n}`;
      const source = parseProgram(code);
      const start = performance.now();
      const result = await exportWav(source, { fileName: 'probe.wav', sampleRate: 44100 });
      const renderMs = performance.now() - start;
      const buffer = await result.blob.arrayBuffer();
      const view = new DataView(buffer);

      let dataOffset = -1;
      let dataSize = 0;
      let offset = 12;
      while (offset + 8 <= view.byteLength) {
        const id = String.fromCharCode(
          view.getUint8(offset),
          view.getUint8(offset + 1),
          view.getUint8(offset + 2),
          view.getUint8(offset + 3),
        );
        const size = view.getUint32(offset + 4, true);
        if (id === 'data') {
          dataOffset = offset + 8;
          dataSize = size;
          break;
        }
        offset += 8 + size;
      }

      if (dataOffset < 0) throw new Error('WAV data chunk not found');

      const samples = new Int16Array(buffer, dataOffset, Math.floor(dataSize / 2));
      let peak = 0;
      let sumSquares = 0;
      let nonZero = 0;
      for (const sample of samples) {
        const normalized = sample / 32768;
        peak = Math.max(peak, Math.abs(normalized));
        sumSquares += normalized * normalized;
        if (sample !== 0) nonZero += 1;
      }

      return {
        instrument,
        renderMs,
        seconds: result.duration,
        bytes: result.blob.size,
        peak,
        rms: Math.sqrt(sumSquares / samples.length),
        nonZeroRatio: nonZero / samples.length,
      };
    }

    const measurements = [];
    for (const instrument of instruments) {
      measurements.push(await measure(instrument));
    }
    return measurements;
  }, INSTRUMENT_CATALOG.map((instrument) => instrument.name));

  const failures = results.filter((result) => result.peak < 0.001 || result.rms < 0.0001 || result.nonZeroRatio < 0.001);
  if (failures.length) {
    throw new Error(`Silent or invalid voice renders: ${failures.map((result) => result.instrument).join(', ')}`);
  }

  const lines = [
    '# Voice Verification',
    '',
    `Generated ${new Date().toISOString().slice(0, 10)} with \`npm run verify:voices\`.`,
    '',
    'Each of the 22 instruments renders one hit at 120 BPM through the real offline WAV pipeline. Every render must contain non-silent stereo PCM.',
    '',
    '| Instrument | Peak | RMS | Non-zero samples | Render time |',
    '| --- | ---: | ---: | ---: | ---: |',
    ...results.map((result) => `| ${result.instrument} | ${result.peak.toFixed(4)} | ${result.rms.toFixed(4)} | ${(result.nonZeroRatio * 100).toFixed(1)}% | ${(result.renderMs / 1000).toFixed(2)} s |`),
    '',
    `All ${results.length} voices passed the non-silence check.`,
    '',
  ];

  await mkdir(path.join(process.cwd(), 'docs'), { recursive: true });
  await writeFile(path.join(process.cwd(), 'docs', 'voice-verification.md'), lines.join('\n'));
  console.log(lines.join('\n'));
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
}
