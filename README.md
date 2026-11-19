# Sunset Six — a GTA 6 style cover-art studio

A web app that turns a person's own photographs into multi-panel poster cover art, in the style of a neon
south-coast video game cover: a collage of framed panels, bold hand-drawn lettering and a graded, printed finish.
It runs offline in a desktop browser, keeps every photo on the machine, and exports a PNG in the three post sizes.

Nothing in it comes from a game. The lettering is drawn by the app from an alphabet of its own (see
`app/src/glyphs.js`); the sample photographs were made with an image model for this entry.

## Running it

```
node serve.ts          # serves app/ on http://localhost:8080
```

Open http://localhost:8080 in desktop Chrome. The app asks for nothing, loads nothing from the network and sends
nothing anywhere: the samples come from `app/samples/`, and a person's own photos are read in the tab.

## What it does

- **Four layouts** (Split, Triptych, Stack, Quad): photo panels of different sizes in a poster collage, each one
  framed in a bright border with a colour plate a little behind it, the way a print is set off register.
- **Any photo**: the samples that ship with the app, plus the pictures a person adds with the file picker or by
  dropping them on the page. Each panel takes its own picture, and each one can be zoomed and dragged to crop it.
- **Four colour grades**: a sunset coast, a neon night, a magenta dusk and a teal hour. The grade is mixed over
  every panel so the whole poster reads as one picture.
- **Print texture**: a halftone screen whose dots follow the darkness of the page, film grain and a vignette.
- **Words**: a kicker, a title and a subtitle, in the app's own alphabet.
- **Export**: a PNG at 1080 x 1080, 1080 x 1350 or 1920 x 1080.

## The repository

```
app/            the app, as static files: index.html, style.css, src/, samples/
main.ts         hands the app in: copies app/ and screenshots/ and writes the dossier
serve.ts        a static server for trying the app locally
shots.json      what the screenshot script takes
screenshots/    the entry's four pictures
tools/          the scripts that made the entry
vendor/         make.fun's dossier library, unchanged
```

## The scripts in tools/

```
tools/gen-images.mjs     makes the sample photographs with the MiniMax image-01 model
tools/trim-samples.mjs   trims the letterbox bars and compresses the samples
tools/shots.mjs          takes the four screenshots with headless Chrome over the DevTools protocol
tools/snap.mjs           a quick look at any page, for working on the art
tools/check-file.mjs     checks that the app works opened straight off the disk
tools/specimen.html      a sheet of the alphabet, for working on the lettering
```

`tools/shots.mjs` drives the desktop Chrome on this machine with Node's own WebSocket; nothing is installed.
