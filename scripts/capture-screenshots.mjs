import { spawn } from 'node:child_process';
import { mkdir, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const PORT = Number(process.env.SCREENSHOT_PORT || 4176);
const BASE_URL = `http://127.0.0.1:${PORT}/`;
const outputDir = path.join(process.cwd(), 'docs', 'screenshots');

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
  await mkdir(outputDir, { recursive: true });

  const chromePath = process.env.CHROME_PATH
    || (process.platform === 'darwin' && existsSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
      ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      : undefined);

  browser = await chromium.launch({ headless: true, executablePath: chromePath });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto(BASE_URL);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForTimeout(400);
  await page.locator('#presetSelect').selectOption('velvet-room');
  await page.waitForTimeout(300);
  await page.locator('#playBtn').click();
  await page.waitForTimeout(2200);

  const desktopPath = path.join(outputDir, 'studio-desktop.png');
  await page.screenshot({ path: desktopPath, fullPage: true });
  await page.locator('#stopBtn').click();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(350);
  const mobilePath = path.join(outputDir, 'studio-mobile.png');
  await page.screenshot({ path: mobilePath, fullPage: true });

  for (const file of [desktopPath, mobilePath]) {
    const info = await stat(file);
    console.log(`${path.relative(process.cwd(), file)} ${(info.size / 1024).toFixed(0)} KB`);
  }
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
}
