// A quick look at a page in headless Chrome: opens a URL, waits for window.__ready and writes a PNG.
//
//   node tools/snap.mjs <url> <out.png> [width] [height]

import { spawn } from 'node:child_process';
import { writeFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '..');
const profile = join(repo, '.chrome-profile');

const [url, out, width = '1200', height = '900'] = process.argv.slice(2);
const DEBUG_PORT = 9345;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

rmSync(profile, { recursive: true, force: true });
const chrome = spawn(
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  [
    '--headless=new',
    `--remote-debugging-port=${DEBUG_PORT}`,
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    '--allow-file-access-from-files',
    'about:blank',
  ],
  { stdio: ['ignore', 'ignore', 'ignore'] },
);

let wsUrl = null;
for (let i = 0; i < 80 && !wsUrl; i++) {
  await wait(250);
  try {
    wsUrl = (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/version`).then((r) => r.json())).webSocketDebuggerUrl;
  } catch {
    // still starting
  }
}
if (!wsUrl) throw new Error('Chrome did not start');

const socket = new WebSocket(wsUrl);
await new Promise((resolve) => socket.addEventListener('open', resolve));
let nextId = 1;
const pending = new Map();
socket.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  if (message.id && pending.has(message.id)) {
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(message.error.message));
    else resolve(message.result);
  }
});
const send = (method, params = {}, sessionId) => {
  const id = nextId++;
  socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
};

const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
await send('Page.enable', {}, sessionId);
await send('Runtime.enable', {}, sessionId);
await send('Emulation.setDeviceMetricsOverride', { width: Number(width), height: Number(height), deviceScaleFactor: 1, mobile: false }, sessionId);
await send('Page.navigate', { url }, sessionId);

for (let i = 0; i < 200; i++) {
  await wait(150);
  const { result } = await send('Runtime.evaluate', { expression: 'window.__ready === true', returnByValue: true }, sessionId);
  if (result.value) break;
}
await wait(400);
const { data } = await send('Page.captureScreenshot', { format: 'png' }, sessionId);
writeFileSync(out, Buffer.from(data, 'base64'));
console.log(`wrote ${out}`);

socket.close();
chrome.kill();
rmSync(profile, { recursive: true, force: true });
