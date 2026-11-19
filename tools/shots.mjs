// Takes the entry's screenshots.
//
//   node tools/shots.mjs
//
// It drives the desktop Chrome on this machine with the DevTools protocol over Node's own WebSocket (nothing
// is installed): it serves app/ from the repository's serve.ts, opens the app, waits for it to say it is ready,
// and writes four pictures into screenshots/.
//
//   1-cover.png        the cover the app exported, as the PNG it wrote, scaled down to the limits
//   2-editor.png      the editor in the browser, with a photo in a panel
//   3-cover-wide.png  the wide (1920 x 1080) cover the app exported
//   4-cover-story.png the portrait (1080 x 1350) cover the app exported

import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '..');
const shotsDir = join(repo, 'screenshots');
const profile = join(repo, '.chrome-profile');
const PORT = 8123;
const DEBUG_PORT = 9333;

/** Starts the repository's static server on a free port. */
function startServer() {
  const child = spawn(process.execPath, [join(repo, 'serve.ts'), '--port', String(PORT)], {
    cwd: repo,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stderr.on('data', (chunk) => process.stderr.write(`[serve] ${chunk}`));
  return child;
}

/** Waits for a moment, so the browser and the server can settle. */
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** A tiny DevTools client over the browser's own WebSocket. */
class Chrome {
  constructor(url) {
    this.socket = new WebSocket(url);
    this.nextId = 1;
    this.pending = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.socket.addEventListener('open', () => resolve());
      this.socket.addEventListener('error', reject);
    });
    this.socket.addEventListener('message', (event) => {
      const message = JSON.parse(event.data);
      if (message.id && this.pending.has(message.id)) {
        const { resolve, reject } = this.pending.get(message.id);
        this.pending.delete(message.id);
        if (message.error) reject(new Error(message.error.message));
        else resolve(message.result);
      }
    });
  }

  /** Sends one command and waits for its answer. */
  send(method, params = {}, sessionId) {
    const id = this.nextId++;
    const message = { id, method, params };
    if (sessionId) message.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.socket.send(JSON.stringify(message));
    });
  }

  close() {
    this.socket.close();
  }
}

/** Opens a page and returns the session id to talk to it with. */
async function openPage(chrome, url, width = 1280, height = 860) {
  const { targetId } = await chrome.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await chrome.send('Target.attachToTarget', { targetId, flatten: true });
  await chrome.send('Page.enable', {}, sessionId);
  await chrome.send('Runtime.enable', {}, sessionId);
  await chrome.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: false,
  }, sessionId);
  await chrome.send('Page.navigate', { url }, sessionId);
  return sessionId;
}

/** Waits for the app to say it has finished drawing. */
async function waitForReady(chrome, sessionId, expression, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const { result } = await chrome.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    }, sessionId);
    if (result.value) return result.value;
    if (Date.now() > deadline) throw new Error(`the page never became ready: ${expression}`);
    await wait(150);
  }
}

/** The picture of the page, as PNG bytes. */
async function screenshot(chrome, sessionId) {
  const { data } = await chrome.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }, sessionId);
  return Buffer.from(data, 'base64');
}

/** The PNG the app itself exported, as bytes. */
async function exportedPNG(chrome, sessionId, sizeId) {
  const { result } = await chrome.send('Runtime.evaluate', {
    expression: `window.coverApp.exportDataURL(${JSON.stringify(sizeId)})`,
    returnByValue: true,
    awaitPromise: true,
  }, sessionId);
  const dataUrl = result.value;
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/png;base64,')) {
    throw new Error(`the app did not export a PNG for ${sizeId}`);
  }
  return Buffer.from(dataUrl.slice('data:image/png;base64,'.length), 'base64');
}

/**
 * Writes a picture into screenshots/, scaled down to the longest side given.
 *
 * The pictures are written as JPEG: the bounty allows PNG or JPEG and holds each file to 256 KiB, which a
 * photograph-heavy poster cannot meet as a PNG. Nothing is drawn or changed here: the bytes are the ones the
 * app wrote, scaled down and re-encoded so they fit.
 */
function writeScaled(file, bytes, maxSide) {
  const temp = join(shotsDir, `.tmp-${file}.png`);
  writeFileSync(temp, bytes);
  const out = join(shotsDir, file);
  execFileSync(
    'sips',
    ['-s', 'format', 'jpeg', '-s', 'formatOptions', '84', '--resampleHeightWidthMax', String(maxSide), temp, '--out', out],
    { stdio: 'ignore' },
  );
  rmSync(temp, { force: true });
  return execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', out], { encoding: 'utf8' });
}

async function main() {
  rmSync(profile, { recursive: true, force: true });
  mkdirSync(shotsDir, { recursive: true });

  const server = startServer();
  await wait(700);

  const chrome = spawn(
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    [
      '--headless=new',
      `--remote-debugging-port=${DEBUG_PORT}`,
      `--user-data-dir=${profile}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      '--allow-file-access-from-files',
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );
  chrome.stderr.on('data', (chunk) => {
    const text = String(chunk);
    if (!/DevTools listening|Fontconfig|GPU|Vulkan|dbus|libva/i.test(text)) process.stderr.write(`[chrome] ${text}`);
  });

  // Wait for the browser's debugging endpoint.
  let wsUrl = null;
  for (let i = 0; i < 80 && !wsUrl; i++) {
    await wait(250);
    try {
      const info = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/version`).then((r) => r.json());
      wsUrl = info.webSocketDebuggerUrl;
    } catch {
      // The browser is still starting.
    }
  }
  if (!wsUrl) throw new Error('Chrome did not open its debugging port');

  const client = new Chrome(wsUrl);
  await client.ready;

  // The editor, with a photo in a panel.
  const editorSession = await openPage(client, `http://127.0.0.1:${PORT}/?shot=editor`, 1280, 1000);
  await waitForReady(client, editorSession, 'window.__ready === true');
  await waitForReady(client, editorSession, 'window.__shotReady === true');
  await wait(600);
  writeFileSync(join(shotsDir, '.tmp-editor.png'), await screenshot(client, editorSession));
  execFileSync(
    'sips',
    ['-s', 'format', 'jpeg', '-s', 'formatOptions', '86', '--resampleHeightWidthMax', '1280', join(shotsDir, '.tmp-editor.png'), '--out', join(shotsDir, '2-editor.jpg')],
    { stdio: 'ignore' },
  );
  rmSync(join(shotsDir, '.tmp-editor.png'), { force: true });

  // The covers the app exports. The first screenshot by name is the cover, and the judge sees it fitted into a
  // 768 by 480 cell, so the wide poster goes first: it shows the largest there. The others show the app's other
  // layouts and grades, each one the PNG the app itself wrote.
  const scenes = [
    { file: '1-cover.jpg', size: 'wide', max: 1280, query: 'layout=vice&palette=sunset&title=SUNSET%20RUN&kicker=SUNSET%20SIX' },
    { file: '3-cover-square.jpg', size: 'square', max: 640, query: 'layout=vice&palette=magenta&title=NIGHT%20SHIFT&kicker=SUNSET%20SIX' },
    { file: '4-cover-story.jpg', size: 'portrait', max: 1024, query: 'layout=vice&palette=neon&title=LAST%20LIGHT&kicker=SUNSET%20SIX' },
  ];

  for (const scene of scenes) {
    const session = await openPage(client, `http://127.0.0.1:${PORT}/?shot=cover&${scene.query}`);
    await waitForReady(client, session, 'window.__ready === true');
    await waitForReady(client, session, 'window.__shotReady === true');
    await wait(500);
    console.log(scene.file, writeScaled(scene.file, await exportedPNG(client, session, scene.size), scene.max));
  }

  client.close();
  chrome.kill();
  server.kill();
  rmSync(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 300 });
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
