// Renders every layout and every grade, so each one can be looked at.
//
//   node tools/check-layouts.mjs

import { spawn } from 'node:child_process';
import { writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '..');
const profile = join(repo, '.chrome-profile');
const DEBUG_PORT = 9371;
const PORT = 8155;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const server = spawn(process.execPath, [join(repo, 'serve.ts'), '--port', String(PORT)], {
  cwd: repo,
  stdio: ['ignore', 'ignore', 'ignore'],
});
await wait(700);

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

const outDir = join(repo, 'out', 'layouts');
mkdirSync(outDir, { recursive: true });

const cases = [
  ['vice', 'sunset', 'SUNSET RUN'],
  ['vice', 'neon', 'LAST LIGHT'],
  ['duo', 'sunset', 'SUNSET RUN'],
  ['trio', 'magenta', 'NIGHT SHIFT'],
  ['stack', 'neon', 'LAST LIGHT'],
  ['quad', 'teal', 'HEAT WAVE 86'],
];

for (const [layout, palette, title] of cases) {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  await send('Page.enable', {}, sessionId);
  await send('Runtime.enable', {}, sessionId);
  await send('Emulation.setDeviceMetricsOverride', { width: 1080, height: 1080, deviceScaleFactor: 1, mobile: false }, sessionId);
  await send(
    'Page.navigate',
    { url: `http://127.0.0.1:${PORT}/?shot=cover&layout=${layout}&palette=${palette}&title=${encodeURIComponent(title)}` },
    sessionId,
  );
  for (let i = 0; i < 200; i++) {
    await wait(150);
    const { result } = await send('Runtime.evaluate', { expression: 'window.__shotReady === true', returnByValue: true }, sessionId);
    if (result.value) break;
  }
  await wait(400);
  const { data } = await send('Page.captureScreenshot', { format: 'png' }, sessionId);
  const file = join(outDir, `${layout}-${palette}.png`);
  writeFileSync(file, Buffer.from(data, 'base64'));
  console.log(`${layout}/${palette} -> ${file}`);
}

socket.close();
chrome.kill();
server.kill();
await wait(400);
try {
  rmSync(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 300 });
} catch {
  // the profile is a scratch directory; leaving it is harmless
}
