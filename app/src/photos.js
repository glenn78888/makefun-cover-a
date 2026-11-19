// The photo library: the sample pictures that come with the app and the ones a person adds from their own
// machine. A photo is never uploaded anywhere; it is read with the file picker or dropped on the page and stays
// in this tab as an image the canvas can draw.

/** The sample photographs that ship with the app, made with an image model. */
const SAMPLE_PHOTOS = [
  { id: 'sunset-cabrio', name: 'Sunset cabrio', file: 'samples/sunset-cabrio.jpg' },
  { id: 'boulevard-runner', name: 'Boulevard runner', file: 'samples/boulevard-runner.jpg' },
  { id: 'night-parking', name: 'Night parking', file: 'samples/night-parking.jpg' },
  { id: 'neon-trio', name: 'Neon trio', file: 'samples/neon-trio.jpg' },
  { id: 'sunset-boulevard', name: 'Sunset boulevard', file: 'samples/sunset-boulevard.jpg' },
  { id: 'neon-tail-lights', name: 'Tail lights', file: 'samples/neon-tail-lights.jpg' },
  { id: 'tunnel-lights', name: 'Tunnel lights', file: 'samples/tunnel-lights.jpg' },
  { id: 'boardwalk-dusk', name: 'Boardwalk dusk', file: 'samples/boardwalk-dusk.jpg' },
  { id: 'rooftop-sunset', name: 'Rooftop sunset', file: 'samples/rooftop-sunset.jpg' },
  { id: 'wheel-closeup', name: 'On the wheel', file: 'samples/wheel-closeup.jpg' },
];

/** Loads an image from a URL, resolving once it can be drawn. */
function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`cannot load ${url}`));
    image.src = url;
  });
}

/** A photo in the library: the image itself, where it came from and the name it is shown under. */
class PhotoLibrary {
  constructor() {
    this.photos = [];
    this.byId = new Map();
  }

  /** Adds a photo that is already loaded. */
  add(image, name, source) {
    const id = `p${this.photos.length}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    const photo = { id, name, image, source };
    this.photos.push(photo);
    this.byId.set(id, photo);
    return photo;
  }

  /** The photo with a given id, or null. */
  get(id) {
    return this.byId.get(id) ?? null;
  }

  /** Loads the sample photographs that ship with the app. */
  async loadSamples(base = '.') {
    const loaded = [];
    for (const sample of SAMPLE_PHOTOS) {
      try {
        const image = await loadImage(`${base}/${sample.file}`);
        loaded.push(this.add(image, sample.name, 'sample'));
      } catch {
        // A sample that will not load is simply left out; the rest of the app works.
      }
    }
    return loaded;
  }

  /**
   * Reads the files a person picked and adds them to the library. The files are read in the browser with
   * FileReader; nothing is sent anywhere.
   */
  async addFiles(files) {
    const added = [];
    for (const file of files) {
      if (!file.type.startsWith('image/')) continue;
      const url = URL.createObjectURL(file);
      try {
        const image = await loadImage(url);
        added.push(this.add(image, file.name.replace(/\.[^.]+$/, ''), 'local'));
      } catch {
        // A file that is not an image the browser can draw is skipped.
      }
    }
    return added;
  }
}
