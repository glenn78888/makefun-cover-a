// The renderer: it draws the whole cover on a 2D canvas.
//
// The cover is built in layers. First the paper, a sky gradient in the palette's colours with a sun behind the
// panels; then the photo panels, each one a picture cropped and placed where the layout says, framed in a bright
// border and washed with the palette's colour; then the print texture, a halftone screen, film grain and a
// vignette; and last the lettering, the poster's own words drawn in the app's stroke alphabet.
//
// Every size (1080 x 1080, 1080 x 1350, 1920 x 1080) is drawn by the same code at a different scale, so the
// proportions hold and nothing is stretched.

/** A hash-based noise, the same on every machine, so a cover always prints the same. */
function noiseAt(x, y, seed) {
  const h = Math.imul(Math.round(x) * 374761393 + Math.round(y) * 668265263 + seed * 2246822519, 1274126177);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** The paper: the sky gradient and the warm glow behind the panels. */
function drawSky(ctx, w, h, palette) {
  const sky = ctx.createLinearGradient(0, 0, w * 0.2, h);
  palette.sky.forEach((colour, i) => sky.addColorStop(i / (palette.sky.length - 1), colour));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // The glow of a low sun, behind the panels: only the edges of it show, and they warm the whole page.
  const sunX = w * 0.66;
  const sunY = h * 0.3;
  const sunR = h * 0.5;
  const halo = ctx.createRadialGradient(sunX, sunY, sunR * 0.05, sunX, sunY, sunR);
  halo.addColorStop(0, 'rgba(255, 236, 190, 0.7)');
  halo.addColorStop(0.4, 'rgba(255, 160, 110, 0.28)');
  halo.addColorStop(1, 'rgba(255, 120, 90, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, h);
}

/**
 * Draws one photo panel: the picture cropped to the panel's shape, washed with the palette, and framed.
 *
 *   panel   the panel's rectangle: x and width as fractions of the poster's width, y and height as fractions
 *            of the panel area above the title band
 *   area    the panel area, in pixels
 *   photo   the picture, or null when the panel is empty
 *   zoom    how far the picture is zoomed in
 *   pan     the picture's offset, in fractions of the panel
 */
function drawPanel(ctx, w, panel, area, photo, zoom, pan, palette, border) {
  const x = panel.x * w;
  const y = area.top + panel.y * area.height;
  const pw = panel.w * w;
  const ph = panel.h * area.height;

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, pw, ph);
  ctx.clip();

  if (photo) {
    const iw = photo.image.naturalWidth;
    const ih = photo.image.naturalHeight;
    const scale = Math.max(pw / iw, ph / ih) * zoom;
    const dw = iw * scale;
    const dh = ih * scale;
    // The pan is clamped so the picture always covers the panel.
    const maxX = Math.max(0, (dw - pw) / 2);
    const maxY = Math.max(0, (dh - ph) / 2);
    const dx = x + (pw - dw) / 2 + Math.max(-maxX, Math.min(maxX, pan.x * pw));
    const dy = y + (ph - dh) / 2 + Math.max(-maxY, Math.min(maxY, pan.y * ph));
    ctx.drawImage(photo.image, dx, dy, dw, dh);

    // The palette's colour over the picture, so every panel is in the same grade: the deep colour in the
    // shadows, the accent in the highlights.
    ctx.globalCompositeOperation = 'overlay';
    ctx.fillStyle = palette.panel;
    ctx.fillRect(x, y, pw, ph);
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = palette.accent;
    ctx.globalAlpha = 0.3;
    ctx.fillRect(x, y, pw, ph);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = palette.deep;
    ctx.globalAlpha = 0.26;
    ctx.fillRect(x, y, pw, ph);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  } else {
    ctx.fillStyle = palette.deep;
    ctx.fillRect(x, y, pw, ph);
  }
  ctx.restore();

  if (border <= 0) return;

  // The frame: a bright border, with a plate of colour a little behind it, the way a print is set slightly
  // off register.
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = border * 0.7;
  ctx.strokeRect(
    x + border / 2 + border * 0.7,
    y + border / 2 + border * 0.7,
    pw - border - border * 1.4,
    ph - border - border * 1.4,
  );
  ctx.restore();

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = border * 0.7;
  ctx.shadowOffsetY = border * 0.35;
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = border;
  ctx.strokeRect(x + border / 2, y + border / 2, pw - border, ph - border);
  ctx.restore();
}

/**
 * The seams of a grid layout: the light gutter between the blocks.
 *
 * The blocks are drawn edge to edge and the gutter is stroked on top of them, one short rule for every edge a
 * block has, so a block that covers two grid cells is not cut in half by the grid.
 */
function drawSeams(ctx, w, area, layout, variant, palette) {
  const seam = layout.seam * w;
  const { columns, rows, cells } = variant;

  // Which edges the blocks have: a horizontal edge at a row for a span of columns, and a vertical edge at a
  // column for a span of rows.
  const horizontal = new Map();
  const vertical = new Map();
  for (const cell of cells) {
    for (const row of [cell.r0, cell.r1 + 1]) {
      if (!horizontal.has(row)) horizontal.set(row, new Set());
      for (let c = cell.c0; c <= cell.c1; c++) horizontal.get(row).add(c);
    }
    for (const column of [cell.c0, cell.c1 + 1]) {
      if (!vertical.has(column)) vertical.set(column, new Set());
      for (let r = cell.r0; r <= cell.r1; r++) vertical.get(column).add(r);
    }
  }

  ctx.save();
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = seam;
  ctx.lineCap = 'butt';
  for (const [row, spans] of horizontal) {
    const y = area.top + (row / rows) * area.height;
    for (const column of spans) {
      const x0 = (column / columns) * w;
      const x1 = ((column + 1) / columns) * w;
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x1, y);
      ctx.stroke();
    }
  }
  for (const [column, spans] of vertical) {
    const x = (column / columns) * w;
    for (const row of spans) {
      const y0 = area.top + (row / rows) * area.height;
      const y1 = area.top + ((row + 1) / rows) * area.height;
      ctx.beginPath();
      ctx.moveTo(x, y0);
      ctx.lineTo(x, y1);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * The halftone screen: a grid of dots whose size follows the darkness of what is underneath.
 *
 * It reads the poster's own pixels, which a browser forbids when the poster holds a picture loaded from
 * another place (a file opened from disk, for one). The screen is then left out and the poster keeps its
 * grain and its vignette.
 */
function drawHalftone(ctx, w, h, palette, strength, cell) {
  if (strength <= 0) return;
  let sample;
  try {
    sample = ctx.getImageData(0, 0, w, h);
  } catch {
    return;
  }
  const data = sample.data;
  const radius = cell * 0.6;
  ctx.save();
  ctx.globalAlpha = 0.22 * strength;
  ctx.fillStyle = palette.deep;
  for (let y = 0; y < h; y += cell) {
    for (let x = 0; x < w; x += cell) {
      const i = (y * w + x) * 4;
      const luminance = (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) / 255;
      const darkness = 1 - luminance;
      if (darkness < 0.5) continue;
      const r = radius * Math.min(1, (darkness - 0.5) / 0.5);
      if (r < 0.3) continue;
      ctx.beginPath();
      ctx.arc(x + cell / 2, y + cell / 2, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Film grain: a field of noise, laid over the whole poster. */
function drawGrain(ctx, w, h, strength, seed) {
  if (strength <= 0) return;
  const size = 220;
  const tile = document.createElement('canvas');
  tile.width = size;
  tile.height = size;
  const tileCtx = tile.getContext('2d');
  const image = tileCtx.createImageData(size, size);
  for (let i = 0; i < image.data.length; i += 4) {
    const value = 110 + Math.floor(noiseAt(i, seed, 7) * 90);
    image.data[i] = value;
    image.data[i + 1] = value;
    image.data[i + 2] = value;
    image.data[i + 3] = 255;
  }
  tileCtx.putImageData(image, 0, 0);
  const pattern = ctx.createPattern(tile, 'repeat');
  ctx.save();
  ctx.globalCompositeOperation = 'overlay';
  ctx.globalAlpha = 0.16 * strength;
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

/** The vignette: the corners of the poster fall away into shadow. */
function drawVignette(ctx, w, h, palette, strength) {
  if (strength <= 0) return;
  const vignette = ctx.createRadialGradient(w / 2, h * 0.46, Math.min(w, h) * 0.25, w / 2, h * 0.5, Math.max(w, h) * 0.78);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, `rgba(0,0,0,${0.62 * strength})`);
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);
}

/**
 * Splits the title into the lines it takes: one line if it fits at the size a single line wants, otherwise two,
 * each of which still fits the page.
 */
function titleLines(title, width, capOne, capTwo) {
  const words = title.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const one = words.join(' ');
  if (measureText(one, capOne) <= width) return [one];
  if (words.length >= 2) {
    const first = words[0];
    const second = words.slice(1).join(' ');
    const size = fitSize(second, width, capTwo, 10);
    return [first, second];
  }
  return [one];
}

/**
 * The measurements of the poster's bottom band: how tall it is, where the rule and the title sit, how big the
 * letters are. The panels are placed above it, so the two agree on where the page is divided.
 *
 * A grid poster gets a band of its own: the title sits at the foot of the page with room for its rim, and the
 * small words sit on the rule above it.
 */
function measureBand(w, h, state) {
  const margin = w * 0.055;
  const titleWidth = w - margin * 2;
  const subtitleSize = Math.max(9, h * 0.022);
  const subtitleText = state.subtitle.trim().toUpperCase();
  const block = Boolean(state.layout.block);

  const capOne = Math.min(w * 0.135, h * 0.175);
  const capTwo = h * 0.105;
  const lines = titleLines(state.title, titleWidth, capOne, capTwo);
  const capMax = lines.length > 1 ? capTwo : capOne;
  const capSize = lines.length ? Math.min(capMax, fitSize(lines[0], titleWidth, capMax, 10)) : capMax;

  // Two lines need room for the rim of the letters, so they sit further apart than the cap height.
  const lineStep = capSize * (lines.length > 1 ? 1.34 : 1.04);
  const kickerBlock = h * 0.052;

  let bandTop;
  let ruleY;
  let titleBaseline;
  if (block) {
    // The title stands on the foot of the page and the rule sits above it, so a second line has room.
    const bandHeight = capSize + lineStep * (lines.length - 1) + h * 0.16;
    bandTop = h - bandHeight;
    ruleY = bandTop + kickerBlock;
    titleBaseline = h - h * 0.075 - lineStep * (lines.length - 1);
  } else {
    const titleBlock = capSize + lineStep * (lines.length - 1);
    const bandHeight = kickerBlock + titleBlock + h * 0.045 + (subtitleText ? subtitleSize * 1.9 : 0);
    bandTop = h - bandHeight;
    ruleY = bandTop + kickerBlock;
    titleBaseline = bandTop + kickerBlock + h * 0.03 + capSize;
  }

  return {
    margin,
    titleWidth,
    lines,
    capSize,
    subtitleSize,
    subtitleText,
    bandTop,
    ruleY,
    titleBaseline,
    lineStep,
    panelTop: h * 0.045,
    panelBottom: bandTop - h * 0.02,
  };
}

/** The lettering: the kicker, the title and the subtitle, over the bottom band of the poster. */
function drawLettering(ctx, w, h, state, palette, band, layout) {
  const { margin, titleWidth, lines, capSize, subtitleSize, subtitleText, ruleY, titleBaseline, lineStep } = band;

  // The band the words sit on. A grid poster gets a solid block of colour, the way a magazine puts its
  // headline on a panel; the others get a deep wash that keeps the type legible over the paper.
  if (layout.block) {
    ctx.fillStyle = palette.deep;
    ctx.fillRect(0, band.bandTop, w, h - band.bandTop);
    const tint = ctx.createLinearGradient(0, band.bandTop, 0, h);
    tint.addColorStop(0, `${palette.accent}33`);
    tint.addColorStop(1, `${palette.accent}00`);
    ctx.fillStyle = tint;
    ctx.fillRect(0, band.bandTop, w, h - band.bandTop);
  } else {
    const wash = ctx.createLinearGradient(0, band.bandTop - h * 0.08, 0, h);
    wash.addColorStop(0, 'rgba(0,0,0,0)');
    wash.addColorStop(0.32, `${palette.deep}d9`);
    wash.addColorStop(1, `${palette.deep}f7`);
    ctx.fillStyle = wash;
    ctx.fillRect(0, band.bandTop - h * 0.08, w, h - band.bandTop + h * 0.08);
  }

  // The rule above the title, with a small diamond in the middle.
  ctx.strokeStyle = `${palette.accent}dd`;
  ctx.lineWidth = Math.max(2, h * 0.0035);
  ctx.beginPath();
  ctx.moveTo(margin, ruleY);
  ctx.lineTo(w * 0.44, ruleY);
  ctx.moveTo(w * 0.56, ruleY);
  ctx.lineTo(w - margin, ruleY);
  ctx.stroke();
  const diamond = h * 0.013;
  ctx.fillStyle = palette.accent;
  ctx.beginPath();
  ctx.moveTo(w / 2, ruleY - diamond);
  ctx.lineTo(w / 2 + diamond, ruleY);
  ctx.lineTo(w / 2, ruleY + diamond);
  ctx.lineTo(w / 2 - diamond, ruleY);
  ctx.closePath();
  ctx.fill();

  // The kicker, in small spaced capitals, and the issue number at the other end of the rule. On a grid poster
  // the small words share the rule with the subtitle, and the issue number becomes a tag over the pictures.
  if (state.kicker.trim()) {
    const kicker = state.kicker.trim().toUpperCase();
    const size = Math.max(10, h * 0.026);
    drawText(ctx, kicker, margin, ruleY - h * 0.024, size, palette.accent, {
      weight: 0.15,
      tracking: 0.24,
      slant: 0.05,
      seed: 3,
    });
  }
  const issue = 'NO. 06';
  const issueSize = Math.max(9, h * 0.022);
  const issueWidth = measureText(issue, issueSize, 0.24);
  if (layout.block) {
    if (subtitleText) {
      const width = measureText(subtitleText, subtitleSize, 0.2);
      drawText(ctx, subtitleText, w - margin - width, ruleY - h * 0.024, subtitleSize, `${palette.ink}cc`, {
        weight: 0.13,
        tracking: 0.2,
        slant: 0.05,
        seed: 29,
      });
    }
    // The issue number, printed on a small tag in the corner of the pictures.
    const tagWidth = issueWidth + h * 0.03;
    const tagHeight = h * 0.05;
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = palette.deep;
    ctx.fillRect(margin, h * 0.03, tagWidth, tagHeight);
    ctx.restore();
    drawText(ctx, issue, margin + h * 0.015, h * 0.03 + tagHeight * 0.7, issueSize, palette.ink, {
      weight: 0.13,
      tracking: 0.24,
      slant: 0.05,
      seed: 5,
    });
  } else {
    drawText(ctx, issue, w - margin - issueWidth, ruleY - h * 0.022, issueSize, `${palette.ink}bb`, {
      weight: 0.13,
      tracking: 0.24,
      slant: 0.05,
      seed: 5,
    });
  }

  // The title itself.
  lines.forEach((line, index) => {
    const lineSize = fitSize(line, titleWidth, capSize, 10);
    drawText(ctx, line, margin, titleBaseline + index * lineStep, lineSize, palette.ink, {
      weight: 0.22,
      tracking: 0.045,
      slant: 0.15,
      seed: 11 + index,
      shadow: { color: palette.accent, alpha: 0.85 },
      outline: { color: palette.deep, alpha: 1 },
    });
  });

  // The subtitle: on the rule of a grid poster, beside a one-line title when the page is wide enough for it,
  // under the title otherwise.
  if (subtitleText && !layout.block) {
    const width = measureText(subtitleText, subtitleSize, 0.2);
    const titleWidthUsed = measureText(lines[0] ?? '', capSize, 0.045);
    const gap = w - margin * 2 - titleWidthUsed - width;
    const beside = lines.length === 1 && gap > margin * 1.6;
    const x = beside ? w - margin - width : margin;
    const y = beside ? titleBaseline : h - h * 0.028;
    drawText(ctx, subtitleText, x, y, subtitleSize, `${palette.ink}dd`, {
      weight: 0.13,
      tracking: 0.2,
      slant: 0.05,
      seed: 29,
    });
  }
}

/**
 * The keyline: a thin rule inside the edge of the poster, with the printer's corner marks, so the page reads as
 * a printed sheet rather than a screenshot.
 */
function drawKeyline(ctx, w, h, palette) {
  const inset = Math.min(w, h) * 0.022;
  ctx.save();
  ctx.globalAlpha = 0.45;
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = Math.max(1, h * 0.0018);
  ctx.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
  ctx.restore();
}

/**
 * The strip of the page the panels sit in: a grid layout runs to the very edge of the paper; the others keep a
 * margin. The editor and the renderer share this, so a click and a picture always agree.
 */
function panelArea(band, layout) {
  return layout.grid
    ? { top: 0, height: band.bandTop }
    : { top: band.panelTop, height: band.panelBottom - band.panelTop };
}

/**
 * Everything the poster's geometry comes down to: the title band, the strip of page the panels sit in, the
 * variant of the layout that suits that strip, and the panels themselves.
 *
 * The renderer, the editor's hit test and the photo mixer all ask this, so a click, a picture and a drawn
 * panel always agree on where everything is.
 */
function posterGeometry(w, h, state) {
  const band = measureBand(w, h, state);
  const layout = state.layout;
  const area = panelArea(band, layout);
  const aspect = area.height > 0 ? w / area.height : 1;
  const variant = variantOf(layout, aspect > 1.6 ? 'wide' : 'tall');
  return { band, area, layout, variant, width: w, height: h, panels: panelsOf(layout, variant) };
}

/**
 * Draws the cover.
 *
 *   ctx       the 2D context of a canvas of w by h pixels
 *   state     the poster's state: the layout, the palette, the panels and the words
 *   geometry  the layout and the panels for this size, when it is not the one the editor shows
 *   photos    the picture for each panel, when it is not the one the editor shows
 */
function drawCover(ctx, w, h, state, geometry = null, photos = null) {
  const palette = state.palette;
  const layout = state.layout;
  const unit = Math.min(w, h) / 1080;

  ctx.save();
  ctx.clearRect(0, 0, w, h);
  drawSky(ctx, w, h, palette);

  // The band of words at the foot, the panel area above it, and the panels themselves.
  const geo = geometry ?? posterGeometry(w, h, state);
  const { band, area, variant, panels } = geo;
  const pictures = photos ?? panels.map((_, index) => state.panels[index]?.photo ?? null);

  const border = layout.seam ? 0 : Math.max(3, h * 0.011);
  panels.forEach((panel, index) => {
    const panelState = state.panels[index] ?? {};
    drawPanel(
      ctx,
      w,
      panel,
      area,
      pictures[index] ?? null,
      panelState.zoom ?? 1,
      panelState.pan ?? { x: 0, y: 0 },
      palette,
      border,
    );
  });
  if (layout.seam) drawSeams(ctx, w, area, layout, variant, palette);

  // The whole poster in the palette's colour, lightly.
  ctx.save();
  ctx.globalCompositeOperation = 'soft-light';
  ctx.fillStyle = palette.wash;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  drawLettering(ctx, w, h, state, palette, band, layout);
  drawHalftone(ctx, w, h, palette, state.halftone, Math.max(3, Math.round(6 * unit)));
  drawGrain(ctx, w, h, state.grain, 17);
  drawVignette(ctx, w, h, palette, state.vignette);
  if (!layout.grid) drawKeyline(ctx, w, h, palette);
  ctx.restore();
}

