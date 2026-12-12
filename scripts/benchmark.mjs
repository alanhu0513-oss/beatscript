import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { chromium } from 'playwright';
import { parseProgram } from '../src/parser.js';
import { buildMidiFile } from '../src/midi.js';
import { PRESETS } from '../src/presets.js';

const PORT = Number(process.env.BENCH_PORT || 4178);
const BASE_URL = `http://127.0.0.1:${PORT}/`;

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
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

function formatMs(value) {
  return `${value.toFixed(2)} ms`;
}

function formatSize(bytes) {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

const server = spawn(process.execPath, ['scripts/serve.mjs', process.cwd()], {
  env: { ...process.env, PORT: String(PORT) },
  stdio: ['ignore', 'pipe', 'pipe'],
});

let browser;
try {
  await waitForServer(BASE_URL);

  const rows = [];
  for (const preset of PRESETS) {
    const program = parseProgram(preset.code);
    const parseSamples = [];
    const midiSamples = [];

    for (let index = 0; index < 100; index += 1) {
      const start = performance.now();
      parseProgram(preset.code);
      parseSamples.push(performance.now() - start);
    }

    for (let index = 0; index < 100; index += 1) {
      const start = performance.now();
      buildMidiFile(program, { fileName: 'benchmark.mid' });
      midiSamples.push(performance.now() - start);
    }

    const midi = buildMidiFile(program, { fileName: 'benchmark.mid' });
    rows.push({
      id: preset.id,
      name: preset.name,
      bars: program.totalBars,
      parseMs: median(parseSamples),
      midiMs: median(midiSamples),
      midiBytes: midi.bytes.length,
    });
  }

  const chromePath = process.env.CHROME_PATH
    || (process.platform === 'darwin' && existsSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
      ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      : undefined);

  browser = await chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage();
  await page.goto(BASE_URL);
  await page.waitForTimeout(300);

  for (const row of rows) {
    const preset = PRESETS.find((item) => item.id === row.id);
    row.render = await page.evaluate(async (code) => {
      const { parseProgram: compile } = await import('./src/parser.js');
      const { exportWav } = await import('./src/exporter.js');
      const program = compile(code);
      const start = performance.now();
      const result = await exportWav(program, { fileName: 'benchmark.wav', sampleRate: 44100 });
      return {
        ms: performance.now() - start,
        seconds: result.duration,
        bytes: result.blob.size,
      };
    }, preset.code);
  }

  const userAgent = await page.evaluate(() => navigator.userAgent);
  const date = new Date().toISOString().slice(0, 10);
  const cpu = os.cpus()[0]?.model || 'Unknown CPU';
  const memory = `${(os.totalmem() / 1024 / 1024 / 1024).toFixed(0)} GB`;

  const lines = [
    '# Performance Snapshot',
    '',
    `Generated ${date} with \`npm run benchmark\`.`,
    '',
    '## Environment',
    '',
    `- CPU: ${cpu}`,
    `- Memory: ${memory}`,
    `- Node: ${process.version}`,
    `- Browser: ${userAgent}`,
    '',
    '## Compiler And MIDI Export',
    '',
    'Median of 100 runs per preset. MIDI export includes conductor, tempo, section markers, program changes, note timing, and swing quantization.',
    '',
    '| Preset | Bars | Parse | MIDI build | MIDI size |',
    '| --- | ---: | ---: | ---: | ---: |',
    ...rows.map((row) => `| ${row.name} | ${row.bars} | ${formatMs(row.parseMs)} | ${formatMs(row.midiMs)} | ${formatSize(row.midiBytes)} |`),
    '',
    '## Offline WAV Render',
    '',
    'One render per preset at 44.1 kHz, 16-bit stereo. Time includes synthesis, effects, automation, and WAV encoding.',
    '',
    '| Preset | Audio length | Render time | WAV size |',
    '| --- | ---: | ---: | ---: |',
    ...rows.map((row) => `| ${row.name} | ${row.render.seconds.toFixed(1)} s | ${(row.render.ms / 1000).toFixed(2)} s | ${formatSize(row.render.bytes)} |`),
    '',
    '## Interpretation',
    '',
    'Parsing and MIDI generation are comfortably interactive for scripts of this size. WAV rendering is intentionally an offline, progress-reported task because it renders the entire arrangement with effects and a reverb tail.',
    '',
  ];

  await mkdir(path.join(process.cwd(), 'docs'), { recursive: true });
  await writeFile(path.join(process.cwd(), 'docs', 'performance.md'), lines.join('\n'));
  console.log(lines.join('\n'));
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
}
