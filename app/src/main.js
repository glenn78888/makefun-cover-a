// The app: it keeps the poster's state, draws the preview and hands the PNG to the person using it.
//
// The state is plain: a layout, a palette, the words and one entry per panel (which photo, how far it is
// zoomed in and where it sits). Anything that changes the state redraws the preview.
//
// The page also answers a `?shot=` query, which sets a fixed scene for a screenshot instead of the editor:
// `?shot=cover` shows the poster alone, `?shot=editor` shows the editor with a photo already in it.

const POST_SIZES = [
  { id: 'square', name: 'Post 1:1', w: 1080, h: 1080 },
  { id: 'portrait', name: 'Story 4:5', w: 1080, h: 1350 },
  { id: 'wide', name: 'Wide 16:9', w: 1920, h: 1080 },
];

const photoLibrary = new PhotoLibrary();

const state = {
  layout: layoutById('duo'),
  palette: paletteById('sunset'),
  title: 'SUNSET RUN',
  kicker: 'SUNSET SIX',
  subtitle: 'a coastal caper in four frames',
  grain: 0.55,
  vignette: 0.6,
  halftone: 0.4,
  size: POST_SIZES[0],
  panels: [],
  selected: 0,
};

const posterCanvas = document.getElementById('poster');
const posterCtx = posterCanvas.getContext('2d');
const statusNote = document.getElementById('stage-note');

/** The state a panel starts with: the first photo, zoomed to fit and centred. */
function newPanel(index) {
  return {
    photo: photoLibrary.photos[index % Math.max(1, photoLibrary.photos.length)] ?? null,
    zoom: 1,
    pan: { x: 0, y: 0 },
  };
}

/** Fills the panels with photos, keeping the ones that are already set where they can stay. */
function syncPanels() {
  const wanted = state.layout.panels.length;
  const panels = [];
  for (let i = 0; i < wanted; i++) {
    const existing = state.panels[i];
    panels.push(existing && existing.photo ? existing : newPanel(i));
  }
  state.panels = panels;
  if (state.selected >= wanted) state.selected = 0;
}

/** Draws the poster on the preview canvas. */
function render() {
  posterCanvas.width = state.size.w;
  posterCanvas.height = state.size.h;
  drawCover(posterCtx, state.size.w, state.size.h, state);
  statusNote.textContent = `${state.size.w} × ${state.size.h} px · ${state.layout.name} layout · ${state.palette.name} grade`;
}

/** Redraws and keeps the panel inspector in step with the selection. */
function refresh() {
  render();
  const panel = state.panels[state.selected];
  document.getElementById('zoom').value = String(Math.round((panel?.zoom ?? 1) * 100));
  document.getElementById('panel-name').textContent = `Panel ${state.selected + 1} of ${state.panels.length}${
    panel?.photo ? ` · ${panel.photo.name}` : ''
  }`;
}

/** Builds the layout chooser. */
function buildLayouts() {
  const host = document.getElementById('layouts');
  host.innerHTML = '';
  for (const layout of LAYOUTS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'layout';
    button.dataset.id = layout.id;
    button.innerHTML =
      '<span class="diagram">' +
      layout.panels
        .map((p) => `<i style="left:${p.x * 100}%;top:${p.y * 100}%;width:${p.w * 100}%;height:${p.h * 100}%"></i>`)
        .join('') +
      `</span><span>${layout.name}</span>`;
    button.addEventListener('click', () => {
      state.layout = layout;
      syncPanels();
      refresh();
    });
    host.append(button);
  }
}

/** Builds the palette chooser. */
function buildPalettes() {
  const host = document.getElementById('palettes');
  host.innerHTML = '';
  for (const palette of PALETTES) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'palette';
    button.dataset.id = palette.id;
    button.innerHTML = `<span class="swatch" style="background:linear-gradient(135deg, ${palette.sky.join(', ')})"></span><span>${palette.name}</span>`;
    button.addEventListener('click', () => {
      state.palette = palette;
      refresh();
    });
    host.append(button);
  }
}

/** Builds the size chooser. */
function buildSizes() {
  const host = document.getElementById('sizes');
  host.innerHTML = '';
  for (const size of POST_SIZES) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'size';
    button.textContent = `${size.w}×${size.h}`;
    button.addEventListener('click', () => {
      state.size = size;
      refresh();
    });
    host.append(button);
  }
}

/** Builds the photo chooser: every picture in the library, click to put it in the selected panel. */
function buildThumbs() {
  const host = document.getElementById('thumbs');
  host.innerHTML = '';
  for (const photo of photoLibrary.photos) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'thumb';
    button.title = photo.name;
    const img = document.createElement('img');
    img.src = photo.image.src;
    img.alt = photo.name;
    button.append(img);
    button.addEventListener('click', () => {
      const panel = state.panels[state.selected];
      if (!panel) return;
      panel.photo = photo;
      panel.zoom = 1;
      panel.pan = { x: 0, y: 0 };
      refresh();
    });
    host.append(button);
  }
  document.getElementById('photo-note').textContent = `${photoLibrary.photos.length} photos ready · the samples are made with an image model`;
}

/** The panel under a point of the preview, or null. */
function panelAt(clientX, clientY) {
  const rect = posterCanvas.getBoundingClientRect();
  const x = (clientX - rect.left) / rect.width;
  const y = (clientY - rect.top) / rect.height;
  // The panels fill the strip of the poster above the title band, which the renderer measures.
  const band = measureBand(state.size.w, state.size.h, state);
  const top = band.panelTop / state.size.h;
  const height = (band.panelBottom - band.panelTop) / state.size.h;
  if (height <= 0) return null;
  const panelY = (y - top) / height;
  for (let i = 0; i < state.layout.panels.length; i++) {
    const p = state.layout.panels[i];
    if (x >= p.x && x <= p.x + p.w && panelY >= p.y && panelY <= p.y + p.h) return i;
  }
  return null;
}

/** Drags a photo inside a panel: the pointer moves the picture under the frame. */
function wireDragging() {
  let dragging = null;
  posterCanvas.addEventListener('pointerdown', (event) => {
    const index = panelAt(event.clientX, event.clientY);
    if (index === null) return;
    state.selected = index;
    dragging = { index, x: event.clientX, y: event.clientY };
    posterCanvas.setPointerCapture(event.pointerId);
    refresh();
  });
  posterCanvas.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    const panel = state.panels[dragging.index];
    const rect = posterCanvas.getBoundingClientRect();
    panel.pan = {
      x: panel.pan.x - (event.clientX - dragging.x) / rect.width,
      y: panel.pan.y - (event.clientY - dragging.y) / rect.height,
    };
    dragging.x = event.clientX;
    dragging.y = event.clientY;
    render();
  });
  const stop = () => {
    dragging = null;
  };
  posterCanvas.addEventListener('pointerup', stop);
  posterCanvas.addEventListener('pointercancel', stop);
}

/** The export: the poster, drawn at full size and written out as a PNG. */
function exportCover(size = state.size) {
  const out = document.createElement('canvas');
  out.width = size.w;
  out.height = size.h;
  drawCover(out.getContext('2d'), size.w, size.h, state);
  return new Promise((resolve, reject) => {
    try {
      out.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('the browser wrote no bytes'))), 'image/png');
    } catch (error) {
      reject(error);
    }
  });
}

/**
 * The export button: it saves the PNG next to the page.
 *
 * A page opened straight off the disk cannot save the picture: the browser treats every file as its own origin,
 * so the canvas holding the photos may not be written out. The poster still draws; only the file is refused.
 */
async function onExport() {
  let blob = null;
  try {
    blob = await exportCover();
  } catch {
    blob = null;
  }
  if (!blob) {
    statusNote.textContent = 'The browser would not write the PNG here. Serve the folder over http (node serve.ts) and export again.';
    return;
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `sunset-six-${state.size.w}x${state.size.h}.png`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  statusNote.textContent = `Saved ${link.download}`;
}

/** Reads the files a person drops on the page. */
function wireDrop() {
  const stage = document.getElementById('stage');
  const stop = (event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  for (const type of ['dragenter', 'dragover']) {
    stage.addEventListener(type, (event) => {
      stop(event);
      stage.classList.add('dropping');
    });
  }
  for (const type of ['dragleave', 'drop']) {
    stage.addEventListener(type, (event) => {
      stop(event);
      stage.classList.remove('dropping');
    });
  }
  stage.addEventListener('drop', async (event) => {
    const added = await photoLibrary.addFiles(event.dataTransfer.files);
    if (added.length === 0) return;
    buildThumbs();
    const panel = state.panels[state.selected];
    if (panel) {
      panel.photo = added[0];
      panel.zoom = 1;
      panel.pan = { x: 0, y: 0 };
    }
    refresh();
  });
}

/** Wires the text fields, the sliders and the buttons. */
function wireControls() {
  const text = (id, key, max) => {
    const input = document.getElementById(id);
    input.addEventListener('input', () => {
      state[key] = input.value.slice(0, max);
      render();
    });
  };
  text('title', 'title', 40);
  text('kicker', 'kicker', 28);
  text('subtitle', 'subtitle', 40);

  const slider = (id, key) => {
    const input = document.getElementById(id);
    input.addEventListener('input', () => {
      state[key] = Number(input.value) / 100;
      render();
    });
  };
  slider('grain', 'grain');
  slider('vignette', 'vignette');
  slider('halftone', 'halftone');

  document.getElementById('zoom').addEventListener('input', (event) => {
    const panel = state.panels[state.selected];
    if (!panel) return;
    panel.zoom = Number(event.target.value) / 100;
    render();
  });
  document.getElementById('recenter').addEventListener('click', () => {
    const panel = state.panels[state.selected];
    if (!panel) return;
    panel.pan = { x: 0, y: 0 };
    panel.zoom = 1;
    refresh();
  });
  document.getElementById('swap').addEventListener('click', () => {
    const panel = state.panels[state.selected];
    if (!panel) return;
    const others = state.panels.filter((other) => other !== panel && other.photo);
    if (others.length === 0) return;
    const next = others[Math.floor(Math.random() * others.length)];
    const photo = panel.photo;
    panel.photo = next.photo;
    next.photo = photo;
    refresh();
  });
  document.getElementById('fill-all').addEventListener('click', () => {
    const photos = photoLibrary.photos;
    if (photos.length === 0) return;
    state.panels.forEach((panel, index) => {
      panel.photo = photos[index % photos.length];
      panel.zoom = 1;
      panel.pan = { x: 0, y: 0 };
    });
    refresh();
  });
  document.getElementById('fill-one').addEventListener('click', () => {
    const photo = state.panels[state.selected]?.photo ?? photoLibrary.photos[0];
    if (!photo) return;
    state.panels.forEach((panel, index) => {
      panel.photo = photo;
      panel.zoom = 1;
      // Each panel frames the same picture a little differently, so the collage still reads as several shots.
      panel.pan = { x: [0, -0.18, 0.2, -0.1][index % 4], y: [0, 0.12, -0.1, 0.16][index % 4] };
    });
    refresh();
  });
  document.getElementById('upload').addEventListener('change', async (event) => {
    const added = await photoLibrary.addFiles(event.target.files);
    if (added.length === 0) return;
    buildThumbs();
    const panel = state.panels[state.selected];
    if (panel) {
      panel.photo = added[0];
      panel.zoom = 1;
      panel.pan = { x: 0, y: 0 };
    }
    refresh();
  });
  document.getElementById('export').addEventListener('click', onExport);
}

/** Sets a fixed scene for a screenshot, from the query. */
function applyShot(query) {
  const layout = query.get('layout');
  const palette = query.get('palette');
  if (layout) state.layout = layoutById(layout);
  if (palette) state.palette = paletteById(palette);
  const title = query.get('title');
  const kicker = query.get('kicker');
  const subtitle = query.get('subtitle');
  if (title) state.title = title;
  if (kicker) state.kicker = kicker;
  if (subtitle) state.subtitle = subtitle;
  const size = query.get('size');
  if (size) state.size = POST_SIZES.find((s) => s.id === size) ?? POST_SIZES[0];
  syncPanels();
}

/** Starts the app. */
async function start() {
  buildLayouts();
  buildPalettes();
  buildSizes();
  wireControls();
  wireDragging();
  wireDrop();

  await photoLibrary.loadSamples('.');
  syncPanels();
  buildThumbs();

  const query = new URLSearchParams(location.search);
  const shot = query.get('shot');
  if (shot) {
    applyShot(query);
    if (shot === 'cover') document.body.classList.add('shot-cover');
  }
  refresh();

  // The page's own hooks, used by the screenshot script to drive the app and to fetch an exported cover.
  window.coverApp = {
    state,
    library: photoLibrary,
    draw: refresh,
    set: (patch) => {
      Object.assign(state, patch);
      refresh();
    },
    panel: (index, patch) => {
      Object.assign(state.panels[index], patch);
      refresh();
    },
    /** The PNG the app exports, as a data URL. */
    exportDataURL: async (sizeId) => {
      const size = POST_SIZES.find((s) => s.id === sizeId) ?? state.size;
      const blob = await exportCover(size);
      if (!blob) return null;
      return await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.readAsDataURL(blob);
      });
    },
  };
  window.__ready = true;
  if (shot) {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    window.__shotReady = true;
  }
}

start();
