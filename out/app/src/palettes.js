// The colour grades: the sunset coast and the neon nights, each a small set of colours the renderer mixes over
// the photographs and paints the poster's paper, its ink and its lettering with.
//
//   sky      the paper behind the panels, top to bottom
//   wash     the colour laid over the whole poster, lightly
//   ink      the colour of the lettering and the panel borders
//   accent   the second colour of the lettering
//   deep     the shadow colour under the lettering

const PALETTES = [
  {
    id: 'sunset',
    name: 'Sunset',
    sky: ['#2b0f3d', '#7a1d5c', '#d6336c', '#ff7a3d'],
    wash: 'rgba(255, 92, 61, 0.16)',
    ink: '#fff4e0',
    accent: '#ffd166',
    deep: '#2b0f3d',
    panel: 'rgba(255, 180, 90, 0.1)',
  },
  {
    id: 'neon',
    name: 'Neon',
    sky: ['#0a0a1f', '#131a3d', '#1f2b5e', '#3b1f5c'],
    wash: 'rgba(80, 220, 255, 0.13)',
    ink: '#eafcff',
    accent: '#ff4fd8',
    deep: '#06060f',
    panel: 'rgba(90, 230, 255, 0.13)',
  },
  {
    id: 'magenta',
    name: 'Magenta',
    sky: ['#16041f', '#3d0b3c', '#8a1259', '#e63f7a'],
    wash: 'rgba(255, 60, 130, 0.18)',
    ink: '#fff0f6',
    accent: '#63f5d2',
    deep: '#16041f',
    panel: 'rgba(255, 120, 180, 0.12)',
  },
  {
    id: 'teal',
    name: 'Teal Hour',
    sky: ['#02141f', '#053044', '#0a5a63', '#e0a44a'],
    wash: 'rgba(20, 180, 190, 0.16)',
    ink: '#f2fbff',
    accent: '#ffd166',
    deep: '#02141f',
    panel: 'rgba(40, 190, 200, 0.12)',
  },
];

/** The palette with a given id, or the first one. */
function paletteById(id) {
  return PALETTES.find((palette) => palette.id === id) ?? PALETTES[0];
}
