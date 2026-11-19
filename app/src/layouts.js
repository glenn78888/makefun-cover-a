// The poster layouts: where the photo panels sit on the page.
//
// A panel's x and width are fractions of the poster's width; its y and height are fractions of the panel area,
// the strip of the page above the title band. That way a layout holds together whatever size the poster is and
// however tall the title turns out to be.
//
// A layout may also be a grid: `cells` gives the cells of a columns-by-rows grid and the panels are the merged
// blocks of them. A grid with a `seam` draws its cells edge to edge with a light gutter between them, which is
// the dense poster look.

const LAYOUTS = [
  {
    id: 'vice',
    name: 'Vice Grid',
    grid: true,
    seam: 0.011,
    block: true,
    // The grid changes shape with the page: a square or a portrait poster takes four columns of four rows, a
    // wide one six columns of three rows, so the cells keep their proportions either way.
    variants: [
      {
        aspect: 'tall',
        columns: 4,
        rows: 4,
        cells: [
          { c0: 0, c1: 0, r0: 0, r1: 1 },
          { c0: 1, c1: 1, r0: 0, r1: 1 },
          { c0: 2, c1: 3, r0: 0, r1: 0 },
          { c0: 2, c1: 2, r0: 1, r1: 1 },
          { c0: 3, c1: 3, r0: 1, r1: 1 },
          { c0: 0, c1: 1, r0: 2, r1: 2 },
          { c0: 2, c1: 2, r0: 2, r1: 3 },
          { c0: 3, c1: 3, r0: 2, r1: 3 },
          { c0: 0, c1: 1, r0: 3, r1: 3 },
        ],
      },
      {
        aspect: 'wide',
        columns: 6,
        rows: 3,
        cells: [
          { c0: 0, c1: 0, r0: 0, r1: 1 },
          { c0: 1, c1: 1, r0: 0, r1: 1 },
          { c0: 2, c1: 3, r0: 0, r1: 0 },
          { c0: 4, c1: 4, r0: 0, r1: 0 },
          { c0: 5, c1: 5, r0: 0, r1: 1 },
          { c0: 2, c1: 3, r0: 1, r1: 1 },
          { c0: 4, c1: 5, r0: 1, r1: 1 },
          { c0: 0, c1: 1, r0: 2, r1: 2 },
          { c0: 2, c1: 3, r0: 2, r1: 2 },
          { c0: 4, c1: 5, r0: 2, r1: 2 },
        ],
      },
    ],
  },
  {
    id: 'duo',
    name: 'Split',
    panels: [
      { x: 0.045, y: 0, w: 0.545, h: 1 },
      { x: 0.615, y: 0, w: 0.34, h: 0.475 },
      { x: 0.615, y: 0.525, w: 0.34, h: 0.475 },
    ],
  },
  {
    id: 'trio',
    name: 'Triptych',
    panels: [
      { x: 0.045, y: 0, w: 0.29, h: 1 },
      { x: 0.355, y: 0, w: 0.29, h: 1 },
      { x: 0.665, y: 0, w: 0.29, h: 1 },
    ],
  },
  {
    id: 'stack',
    name: 'Stack',
    panels: [
      { x: 0.045, y: 0, w: 0.44, h: 0.475 },
      { x: 0.515, y: 0, w: 0.44, h: 0.475 },
      { x: 0.045, y: 0.525, w: 0.91, h: 0.475 },
    ],
  },
  {
    id: 'quad',
    name: 'Quad',
    panels: [
      { x: 0.045, y: 0, w: 0.44, h: 0.475 },
      { x: 0.515, y: 0, w: 0.44, h: 0.475 },
      { x: 0.045, y: 0.525, w: 0.29, h: 0.475 },
      { x: 0.365, y: 0.525, w: 0.59, h: 0.475 },
    ],
  },
];

/** The layout with a given id, or the first one. */
function layoutById(id) {
  return LAYOUTS.find((layout) => layout.id === id) ?? LAYOUTS[0];
}

/**
 * The variant of a layout that suits a strip of the page of a given shape.
 *
 * A layout with one variant is always that variant; a grid with several takes the one whose name matches the
 * shape of the strip, and the 'tall' one otherwise.
 */
function variantOf(layout, aspect) {
  if (!layout.variants) return layout;
  return (
    layout.variants.find((variant) => variant.aspect === aspect) ??
    layout.variants.find((variant) => variant.aspect === 'tall') ??
    layout.variants[0]
  );
}

/**
 * The panels of a layout, as rectangles.
 *
 * A grid layout's panels are the merged blocks of its cells; every other layout lists its panels outright.
 */
function panelsOf(layout, variant = layout) {
  if (!variant.cells) return layout.panels;
  return variant.cells.map((cell) => ({
    x: cell.c0 / variant.columns,
    y: cell.r0 / variant.rows,
    w: (cell.c1 - cell.c0 + 1) / variant.columns,
    h: (cell.r1 - cell.r0 + 1) / variant.rows,
  }));
}
