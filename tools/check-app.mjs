// Drives the app the way a person would and checks that it answers: the layout chooser, the palette chooser, the
// text fields, dragging a photo inside a panel, the zoom slider, and the export.
//
//   node tools/check-app.mjs

import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '..');
const profile = join(repo, '.chrome-profile');
const DEBUG_PORT = 9361;
const PORT = 8134;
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
const evaluate = async (sessionId, expression) => {
  const { result } = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId);
  if (result.subtype === 'error') throw new Error(result.description);
  return result.value;
};

const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
await send('Page.enable', {}, sessionId);
await send('Runtime.enable', {}, sessionId);
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);
await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/` }, sessionId);

for (let i = 0; i < 200; i++) {
  await wait(150);
  const ready = await evaluate(sessionId, 'window.__ready === true');
  if (ready) break;
}
await wait(500);

const check = async (name, expression) => {
  const value = await evaluate(sessionId, expression);
  console.log(`${value.ok ? 'ok  ' : 'FAIL'} ${name}: ${value.note}`);
  return value.ok;
};

const results = [];

results.push(
  await check('the app loads its samples', `(() => {
    const n = window.coverApp.library.photos.length;
    return { ok: n === 10, note: n + ' photos' };
  })()`),
);

results.push(
  await check('every panel of the grid holds a picture', `(() => {
    const state = window.coverApp.state;
    const empty = state.panels.filter((panel) => !panel.photo).length;
    return { ok: empty === 0, note: state.panels.length + ' panels, ' + empty + ' empty' };
  })()`),
);

results.push(
  await check('the layout chooser changes the poster', `(() => {
    const before = window.coverApp.state.layout.id;
    document.querySelector('.layout[data-id="trio"]').click();
    const after = window.coverApp.state.layout.id;
    return { ok: before !== after && after === 'trio', note: before + ' -> ' + after };
  })()`),
);

results.push(
  await check('the palette chooser changes the grade', `(() => {
    const before = window.coverApp.state.palette.id;
    document.querySelector('.palette[data-id="neon"]').click();
    const after = window.coverApp.state.palette.id;
    return { ok: before !== after && after === 'neon', note: before + ' -> ' + after };
  })()`),
);

results.push(
  await check('the title field edits the words', `(() => {
    const input = document.getElementById('title');
    input.value = 'LAST LIGHT';
    input.dispatchEvent(new Event('input'));
    return { ok: window.coverApp.state.title === 'LAST LIGHT', note: window.coverApp.state.title };
  })()`),
);

results.push(
  await check('a thumbnail goes into the selected panel', `(() => {
    const before = window.coverApp.state.panels[0].photo.name;
    document.querySelectorAll('.thumb')[4].click();
    const after = window.coverApp.state.panels[0].photo.name;
    return { ok: before !== after, note: before + ' -> ' + after };
  })()`),
);

results.push(
  await check('the zoom slider crops the panel', `(() => {
    const zoom = document.getElementById('zoom');
    zoom.value = '220';
    zoom.dispatchEvent(new Event('input'));
    return { ok: Math.abs(window.coverApp.state.panels[0].zoom - 2.2) < 0.01, note: String(window.coverApp.state.panels[0].zoom) };
  })()`),
);

results.push(
  await check('dragging inside a panel moves the photo', `(() => {
    const canvas = document.getElementById('poster');
    const rect = canvas.getBoundingClientRect();
    const state = window.coverApp.state;
    const band = window.coverApp.state;
    const x = rect.left + rect.width * 0.3;
    const y = rect.top + rect.height * 0.25;
    const before = JSON.stringify(state.panels[0].pan);
    const send = (type, px, py) => canvas.dispatchEvent(new PointerEvent(type, { clientX: px, clientY: py, bubbles: true, pointerId: 1 }));
    send('pointerdown', x, y);
    send('pointermove', x + 40, y + 20);
    send('pointerup', x + 40, y + 20);
    const after = JSON.stringify(state.panels[0].pan);
    return { ok: before !== after, note: before + ' -> ' + after };
  })()`),
);

results.push(
  await check('the size chooser changes the export size', `(() => {
    document.querySelectorAll('.size')[1].click();
    const size = window.coverApp.state.size;
    return { ok: size.w === 1080 && size.h === 1350, note: size.w + 'x' + size.h };
  })()`),
);

results.push(
  await check('the app exports a PNG', `(async () => {
    const url = await window.coverApp.exportDataURL('square');
    return { ok: typeof url === 'string' && url.startsWith('data:image/png;base64,'), note: url ? url.length + ' chars' : 'nothing' };
  })()`),
);

results.push(
  await check('nothing was fetched from the network', `(() => {
    const entries = performance.getEntriesByType('resource').map((e) => e.name);
    const offsite = entries.filter((u) => !u.startsWith('http://127.0.0.1:${PORT}/'));
    return { ok: offsite.length === 0, note: offsite.length ? offsite.join(', ') : entries.length + ' local files, no others' };
  })()`),
);

socket.close();
chrome.kill();
server.kill();
await wait(400);
try {
  rmSync(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 300 });
} catch {
  // the profile is a scratch directory; leaving it is harmless
}

const failed = results.filter((r) => !r).length;
console.log(failed === 0 ? '\nall checks pass' : `\n${failed} check(s) failed`);
process.exit(failed === 0 ? 0 : 1);
