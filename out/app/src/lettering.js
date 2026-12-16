// The lettering: the poster's words, drawn from the app's own stroke alphabet.
//
// A line of text is a run of glyph strokes, each nudged a little so the letters look brushed rather than
// typeset, and painted in a few passes (a soft drop shadow, a dark rim, the colour of the ink) so the words
// hold their own against a photograph. The whole line leans together, as a poster's title does, and the jitter
// comes from a fixed seed, so the same words always draw the same way and an exported cover matches the preview.

/** A small deterministic generator, so a given seed always gives the same hand-drawn wobble. */
function letteringRandom(seed) {
  let state = (seed >>> 0) || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  };
}

/** The strokes of one character, as arrays of unit-space points. */
function glyphStrokes(char) {
  const glyph = glyphOf(char);
  const out = [];
  for (const stroke of glyph.s) {
    const kind = stroke[0];
    if (kind === 'l') {
      out.push([[stroke[1], stroke[2]], [stroke[3], stroke[4]]]);
    } else if (kind === 'p') {
      const points = [];
      for (let i = 1; i + 1 < stroke.length; i += 2) points.push([stroke[i], stroke[i + 1]]);
      out.push(points);
    } else if (kind === 'd') {
      const [cx, cy] = [stroke[1], stroke[2]];
      const ring = [];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ring.push([cx + Math.cos(a) * 0.07, cy + Math.sin(a) * 0.07]);
      }
      out.push(ring);
    } else if (kind === 'e') {
      const [cx, cy, rx, ry] = stroke.slice(1, 5);
      const from = stroke[5] ?? 0;
      const to = stroke[6] ?? 360;
      const steps = Math.max(8, Math.round(Math.abs(to - from) / 12));
      const ring = [];
      for (let i = 0; i <= steps; i++) {
        const a = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
        ring.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
      }
      out.push(ring);
    }
  }
  return out;
}

/** The width of a string at a given cap height, in pixels. */
function measureText(text, size, tracking = 0.08) {
  let width = 0;
  for (const char of text) width += (glyphOf(char).w + tracking) * size;
  return Math.max(0, width - tracking * size);
}

/** The cap height that makes `text` fit a width, capped at `max` and floored at `min`. */
function fitSize(text, width, max, min = 12, tracking = 0.08) {
  const em = measureText(text, 1, tracking);
  if (em <= 0) return max;
  return Math.max(min, Math.min(max, width / em));
}

/**
 * Draws a line of text.
 *
 *   ctx        the 2D context
 *   text       the words
 *   x, y       the left end of the baseline
 *   size       the cap height in pixels
 *   color      the ink colour
 *   options    slant (how far the letters lean), weight (the pen width, in cap heights), tracking
 *              (the space between letters, in cap heights), shadow, outline and seed
 */
function drawText(ctx, text, x, y, size, color, options = {}) {
  const {
    slant = 0.1,
    weight = 0.17,
    tracking = 0.08,
    shadow = null,
    outline = null,
    seed = 1,
    jitter = 0.014,
  } = options;
  const rand = letteringRandom(seed * 2654435761);
  const laid = [...text.toUpperCase()].map((char) => ({ glyph: glyphOf(char), strokes: glyphStrokes(char) }));

  // A pass draws the whole line in one colour; the passes below are shadow, rim and ink.
  const paint = (dx, dy, strokeWidth, style, alpha = 1) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = style;
    ctx.fillStyle = style;
    ctx.lineWidth = strokeWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // The whole line leans together: a shear that leaves the baseline where it is.
    ctx.transform(1, 0, -slant, 1, slant * y, 0);
    let cursor = 0;
    for (const { glyph, strokes } of laid) {
      for (const points of strokes) {
        ctx.beginPath();
        for (let i = 0; i < points.length; i++) {
          const [gx, gy] = points[i];
          const wob = i === 0 ? 0 : jitter;
          const jx = (rand() - 0.5) * wob * size;
          const jy = (rand() - 0.5) * wob * size;
          const px = x + cursor + gx * size + jx + dx;
          const py = y - (1 - gy) * size + jy + dy;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      cursor += (glyph.w + tracking) * size;
    }
    ctx.restore();
  };

  const lineWidth = size * weight;
  if (shadow) paint(lineWidth * 0.34, lineWidth * 0.36, lineWidth * 1.04, shadow.color, shadow.alpha ?? 0.55);
  if (outline) paint(0, 0, lineWidth * 2.1, outline.color, outline.alpha ?? 0.9);
  paint(0, 0, lineWidth, color);
}

/**
 * Draws a line of text centred on `cx`, fitted to `width` if it is too wide.
 * Returns the size it was drawn at.
 */
function drawCentered(ctx, text, cx, y, width, maxSize, color, options = {}) {
  const tracking = options.tracking ?? 0.08;
  const size = fitSize(text, width, maxSize, options.min ?? 12, tracking);
  const w = measureText(text, size, tracking);
  drawText(ctx, text, cx - w / 2, y, size, color, options);
  return size;
}
