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

/** Splits the title into at most two lines that fit the width. */
function titleLines(title, width, maxSize) {
  const words = title.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines = [''];
  for (const word of words) {
    const candidate = lines.length === 1 ? `${lines[0]} ${word}`.trim() : `${lines[lines.length - 1]} ${word}`.trim();
    const size = fitSize(candidate, width, maxSize, 10);
    if (measureText(candidate, size) <= width || lines[lines.length - 1] === '') {
      lines[lines.length - 1] = candidate;
    } else {
      lines.push(word);
    }
  }
  return lines.slice(0, 2);
}

/**
 * The measurements of the poster's bottom band: how tall it is, where the rule and the title sit, how big the
 * letters are. The panels are placed above it, so the two agree on where the page is divided.
 */
function measureBand(w, h, state) {
  const margin = w * 0.055;
  const titleWidth = w - margin * 2;
  const subtitleSize = Math.max(9, h * 0.022);
  const subtitleText = state.subtitle.trim().toUpperCase();

  const lines = titleLines(state.title, titleWidth, h * 0.19);
  const capMax = lines.length > 1 ? h * 0.105 : Math.min(w * 0.115, h * 0.155);
  const capSize = lines.length ? Math.min(capMax, fitSize(lines[0], titleWidth, capMax, 10)) : capMax;

  // Two lines need room for the rim of the letters, so they sit further apart than the cap height.
  const lineStep = capSize * (lines.length > 1 ? 1.34 : 1.04);
  const kickerBlock = h * 0.052;
  const titleBlock = capSize + lineStep * (lines.length - 1);
  const bandHeight = kickerBlock + titleBlock + h * 0.045 + (subtitleText ? subtitleSize * 1.9 : 0);
  const bandTop = h - bandHeight;

  return {
    margin,
    titleWidth,
    lines,
    capSize,
    subtitleSize,
    subtitleText,
    bandTop,
    bandHeight,
    ruleY: bandTop + kickerBlock,
    titleBaseline: bandTop + kickerBlock + h * 0.03 + capSize,
    lineStep,
    panelTop: h * 0.045,
    panelBottom: bandTop - h * 0.02,
  };
}

/** The lettering: the kicker, the title and the subtitle, over the bottom band of the poster. */
function drawLettering(ctx, w, h, state, palette, band) {
  const { margin, titleWidth, lines, capSize, subtitleSize, subtitleText, ruleY, titleBaseline, lineStep } = band;

  // The band the words sit on: a deep wash that keeps the type legible over the paper.
  const wash = ctx.createLinearGradient(0, band.bandTop - h * 0.08, 0, h);
  wash.addColorStop(0, 'rgba(0,0,0,0)');
  wash.addColorStop(0.32, `${palette.deep}d9`);
  wash.addColorStop(1, `${palette.deep}f7`);
  ctx.fillStyle = wash;
  ctx.fillRect(0, band.bandTop - h * 0.08, w, h - band.bandTop + h * 0.08);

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

  // The kicker, in small spaced capitals, and the issue number at the other end of the rule.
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
  drawText(ctx, issue, w - margin - issueWidth, ruleY - h * 0.022, issueSize, `${palette.ink}bb`, {
    weight: 0.13,
    tracking: 0.24,
    slant: 0.05,
    seed: 5,
  });

  // The title itself.
  let titleWidthUsed = 0;
  lines.forEach((line, index) => {
    const lineSize = fitSize(line, titleWidth, capSize, 10);
    titleWidthUsed = Math.max(titleWidthUsed, measureText(line, lineSize, 0.045));
    drawText(ctx, line, margin, titleBaseline + index * lineStep, lineSize, palette.ink, {
      weight: 0.22,
      tracking: 0.045,
      slant: 0.15,
      seed: 11 + index,
      shadow: { color: palette.accent, alpha: 0.85 },
      outline: { color: palette.deep, alpha: 1 },
    });
  });

  // The subtitle: beside a one-line title when the page is wide enough for it, under the title otherwise.
  if (subtitleText) {
    const subtitleWidth = measureText(subtitleText, subtitleSize, 0.2);
    const gap = w - margin * 2 - titleWidthUsed - subtitleWidth;
    const beside = lines.length === 1 && gap > margin * 1.6;
    const x = beside ? w - margin - subtitleWidth : margin;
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
 * Draws the cover.
 *
 *   ctx     the 2D context of a canvas of w by h pixels
 *   state   the poster's state: the layout, the palette, the panels and the words
 */
function drawCover(ctx, w, h, state) {
  const palette = state.palette;
  const layout = state.layout;
  const unit = Math.min(w, h) / 1080;

  ctx.save();
  ctx.clearRect(0, 0, w, h);
  drawSky(ctx, w, h, palette);

  // The band of words at the foot, and the panel area above it.
  const band = measureBand(w, h, state);
  const area = { top: band.panelTop, height: band.panelBottom - band.panelTop };

  const border = Math.max(3, h * 0.011);
  layout.panels.forEach((panel, index) => {
    const panelState = state.panels[index] ?? {};
    drawPanel(
      ctx,
      w,
      panel,
      area,
      panelState.photo ?? null,
      panelState.zoom ?? 1,
      panelState.pan ?? { x: 0, y: 0 },
      palette,
      border,
    );
  });

  // The whole poster in the palette's colour, lightly.
  ctx.save();
  ctx.globalCompositeOperation = 'soft-light';
  ctx.fillStyle = palette.wash;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  drawLettering(ctx, w, h, state, palette, band);
  drawHalftone(ctx, w, h, palette, state.halftone, Math.max(3, Math.round(6 * unit)));
  drawGrain(ctx, w, h, state.grain, 17);
  drawVignette(ctx, w, h, palette, state.vignette);
  drawKeyline(ctx, w, h, palette);
  ctx.restore();
}

