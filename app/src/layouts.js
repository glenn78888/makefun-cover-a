// The poster layouts: where the photo panels sit on the page.
//
// A panel's x and width are fractions of the poster's width; its y and height are fractions of the panel area,
// the strip of the page above the title band. That way a layout holds together whatever size the poster is and
// however tall the title turns out to be.

const LAYOUTS = [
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
