// Generates the sample photographs and scene art under app/samples/ with the MiniMax image-01 model.
//
//   node tools/gen-images.mjs            # every scene that is still missing
//   node tools/gen-images.mjs pier       # only the scenes whose name starts with "pier"
//
// The API key is read from process.env.MINIMAX_API_KEY and never printed, echoed or written anywhere.
// The endpoint's raw answer is never printed either: only its HTTP status and its base_resp are,
// and the picture itself goes straight to the file.

import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '..');
const outDir = join(repo, 'app', 'samples');

const API = 'https://api.minimax.io/v1/image_generation';
const MODEL = 'image-01';

/** The scenes to make: a file name, the picture's ratio and the prompt that describes it. */
const SCENES = [
  {
    name: 'sunset-cabrio',
    aspect_ratio: '3:4',
    prompt:
      'Candid 35mm film photograph of a fictional adult woman in her late twenties, wavy shoulder-length hair, ' +
      'dark sunglasses, a loose linen shirt, leaning against the door of a vintage cream convertible at golden hour ' +
      'on a palm-lined coastal boulevard. Natural uneven skin texture with visible pores and a small blemish, real ' +
      'hair strands catching the light, shallow depth of field, warm magenta and orange sunset bounce on her cheek, ' +
      'slight film grain, mild chromatic softness, an imperfect off-centre composition, a passing car blurred at the ' +
      'edge. Shot on Kodak Gold 200, no digital sharpness, no text, no lettering, no watermark.',
  },
  {
    name: 'boulevard-runner',
    aspect_ratio: '3:4',
    prompt:
      'Candid 35mm film photograph of a fictional adult man in his early thirties, short dark hair, aviator sunglasses, ' +
      'an open faded denim shirt over a white tank top, standing beside a dark teal classic muscle car parked on a ' +
      'coastal boulevard at dusk. Slightly sweaty skin with natural blemishes and stubble, honest uneven skin texture, ' +
      'he is caught mid-turn rather than posing, palm trees and low city lights behind him out of focus, magenta and ' +
      'teal dusk light, visible film grain, mild lens vignette, a little motion blur in the background, imperfect ' +
      'framing with the car cut off at the edge. Documentary snapshot, no text, no lettering, no watermark.',
  },
  {
    name: 'neon-trio',
    aspect_ratio: '16:9',
    prompt:
      'Documentary 35mm snapshot of three fictional adult friends in their twenties laughing together on an empty ' +
      'walled-in back street at night, one woman with curly hair in a patterned shirt, one man in a bomber jacket, one ' +
      'man with a shaved head in a rugby shirt, framed tightly from the chest up so nothing above their heads is in ' +
      'frame. Real skin texture with pores, freckles and blemishes, they are not posing for the camera but caught ' +
      'mid-joke, cyan and magenta light spilling across their faces from unseen coloured lights off to the sides, deep ' +
      'shadows, film grain, slight motion blur, an off-centre tilted composition, a wide horizontal frame with no black ' +
      'bars. The background is a dark blurred brick wall and soft bokeh only: no windows, no signs, no posters, no ' +
      'writing, no letters, no shapes that resemble writing, no text, no lettering, no watermark.',
  },
  {
    name: 'sunset-boulevard',
    aspect_ratio: '16:9',
    prompt:
      'Empty wide palm-lined coastal boulevard at sunset, wet asphalt mirroring an orange and violet sky, distant low ' +
      'buildings and a ferris wheel silhouette on the horizon, telephone wires crossing the frame, heat haze, ' +
      'photographed on 35mm film with visible grain and a soft halation around the sun, an empty road with one faded ' +
      'lane marking, slightly tilted horizon, quiet and cinematic. No people, no cars in the foreground, no text, no ' +
      'lettering, no watermark.',
  },
  {
    name: 'neon-tail-lights',
    aspect_ratio: '16:9',
    prompt:
      'Night photograph of an empty city street with the red tail lights of a car receding into the distance, wet ' +
      'road reflecting pink and cyan neon glow, out-of-focus neon signage reduced to abstract colour shapes with no ' +
      'readable letters, film grain, anamorphic flare, heavy bokeh, deep blacks, a moody 35mm look with slightly ' +
      'crushed shadows. No people, no text, no lettering, no watermark.',
  },
  {
    name: 'night-parking',
    aspect_ratio: '3:4',
    prompt:
      'Candid 35mm photograph of two fictional adults in their late twenties standing beside an open car door in an ' +
      'empty parking lot late at night, one woman with straight dark hair in a knitted top, one man with curly hair in ' +
      'a plaid shirt, talking to each other and not to the camera. Warm sodium light from a single lamp mixes with cold ' +
      'blue light, realistic skin texture with pores, acne marks and shine, deep shadows, visible film grain, slight ' +
      'motion blur, an off-centre unbalanced composition. The background is dark, empty and completely out of focus: ' +
      'asphalt, distant street lights and soft bokeh only, no buildings, no signs, no posters, no labels, no writing of ' +
      'any kind anywhere in the frame, no text, no lettering, no watermark.',
  },
  {
    name: 'tunnel-lights',
    aspect_ratio: '16:9',
    prompt:
      'Cinematic 35mm photograph from behind of a fictional adult in a dark jacket driving a vintage convertible into a ' +
      'long concrete tunnel at night, seen low and slightly off centre so the car is not symmetrical in the frame. ' +
      'Cyan and amber light falls in bars across the car\'s shoulders and the wet road, motion blur on the spinning ' +
      'wheels, visible film grain, halation around the lights, deep blacks. The tunnel walls are plain bare concrete ' +
      'with no markings, no painted arrows, no lettering, no signage of any kind, no text, no watermark.',
  },
  {
    name: 'boardwalk-dusk',
    aspect_ratio: '3:4',
    prompt:
      'Candid 35mm photograph of a lone fictional adult seen from behind, walking away along a wooden beach boardwalk at ' +
      'dusk, wearing a loose shirt and jeans, a long shadow stretching toward the camera. Warm orange sky over a grey ' +
      'ocean, palm trees in silhouette, plank boards with worn grain and sand, visible film grain, a slightly tilted ' +
      'horizon, an unbalanced composition with the figure off to one side. The frame is filled only by sky, sea, sand ' +
      'and planks: the edges are empty, there is no border strip and no mark in any corner. No signs, no lettering, no ' +
      'text, no watermark.',
  },
  {
    name: 'rooftop-sunset',
    aspect_ratio: '16:9',
    prompt:
      'Quiet 35mm photograph of a flat rooftop at sunset looking out over a low coastal town: a plain white water tower ' +
      'on stilts with a completely blank, unmarked tank, a few flat roofs, a few palm trees, power lines, and the sea ' +
      'beyond under a hazy orange and violet sky. Empty of people, weathered concrete and rust, visible film grain, ' +
      'soft halation around the sun, a calm and slightly deserted feeling, an asymmetric composition with the water ' +
      'tower off centre. Every surface is blank: the tank carries no paint, no letters and no badge, there are no ' +
      'signs, no writing, no lettering, no text, no watermark.',
  },
  {
    name: 'wheel-closeup',
    aspect_ratio: '4:3',
    prompt:
      "Tight 35mm close-up of a fictional adult woman's hands resting on the rim of an old car steering wheel at dusk, " +
      'knuckles and skin texture and a thin bracelet in sharp focus, the dashboard and windscreen blurred behind her. ' +
      'Warm low sun across the knuckles, visible film grain, dust in the light, a candid unposed framing, slightly off ' +
      'centre. No face, no logos, no badges, no lettering anywhere, no text, no watermark.',
  },
];

/** One picture from the model, as PNG bytes. */
async function generate(scene) {
  const body = {
    model: MODEL,
    prompt: scene.prompt,
    aspect_ratio: scene.aspect_ratio,
    response_format: 'base64',
    n: 1,
  };
  const response = await fetch(API, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.MINIMAX_API_KEY}`,
    },
    body: JSON.stringify(body),
  });
  const status = response.status;
  const payload = await response.json().catch(() => ({}));
  const base = payload.base_resp ?? {};
  console.log(`${scene.name}: HTTP ${status} base_resp ${base.status_code ?? '?'} ${base.status_msg ?? ''}`);
  const entry = Array.isArray(payload.data) ? payload.data[0] : payload.data;
  if (status !== 200 || !entry) {
    throw new Error(`${scene.name}: the model returned no picture (HTTP ${status}, base_resp ${base.status_code ?? '?'})`);
  }
  const raw = entry.image_base64 ?? (entry.url ? await fetch(entry.url).then((r) => r.arrayBuffer()).then((b) => Buffer.from(b).toString('base64')) : null);
  const base64 = Array.isArray(raw) ? raw[0] : raw;
  if (!base64) throw new Error(`${scene.name}: the model returned no image data`);
  return Buffer.from(base64, 'base64');
}

const filter = process.argv[2] ?? '';
mkdirSync(outDir, { recursive: true });

for (const scene of SCENES) {
  if (filter && !scene.name.startsWith(filter)) continue;
  const file = join(outDir, `${scene.name}.png`);
  if (existsSync(file)) {
    console.log(`${scene.name}: already there, skipped`);
    continue;
  }
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const bytes = await generate(scene);
      const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8;
      const target = isJpeg ? file.replace(/\.png$/, '.jpg') : file;
      writeFileSync(target, bytes);
      console.log(`${scene.name}: wrote ${target} (${bytes.length} bytes)`);
      break;
    } catch (error) {
      console.log(`${scene.name}: attempt ${attempt} failed: ${error.message}`);
      if (attempt === 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, 4000 * attempt));
    }
  }
}
