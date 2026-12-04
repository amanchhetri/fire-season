# Fire Season

Every fire detection NASA's VIIRS instrument recorded over India from 2012 to 2025, about 8.2 million points, drawn in the browser on one map. It opens on the two most recent years (more than a million detections) and you can scrub or play through time, filter by intensity, day or night pass and fires or industry, jump to the two fire seasons, and load any other year.

It is a static site: Vite, React, TypeScript, deck.gl and MapLibre GL. No backend, no API keys.

```sh
npm install
npm run dev        # http://localhost:5173
npm run build      # static site in dist/
```

## Two other views

- **Time as height.** Each detection is lifted by its date: the start of what is shown sits on the ground and its end at the top, so fire seasons stack into layers you can turn and tilt (right-drag, or two fingers). The height is each point's slot, stored as its z; one model matrix per year scales it, so switching views never rebuilds the data.
- **Compare two years.** Two years are laid over the same days of the year, the first in ember and the second in blue. Under the additive blend, places where both burned add up to white. The readout counts both years over the same days, and the timeline draws the second year as a line over the first.

## How the data is packed

`npm run data` (`scripts/build-data.ts`) downloads NASA FIRMS' yearly India CSVs (VIIRS 375 m, Suomi NPP) into `.cache/`, validates each row, and writes one binary file per year plus `public/data/manifest.json`. The packed files are committed, so the site does not depend on NASA being reachable at build time. Re-running it on the same CSVs gives the same bytes.

Each detection is 8 bytes, little-endian, sorted by time:

| Bytes | Field | Notes |
| --- | --- | --- |
| 2 | longitude | `uint16` over 68 to 98 E (about 50 m steps) |
| 2 | latitude | `uint16` over 6 to 38 N |
| 2 | time | half-hour slots since 00:00 on 1 January **in IST** |
| 1 | intensity | fire radiative power on a log scale, 0 to 5,000 MW |
| 1 | flags | night pass, type (vegetation, volcano, static land source, offshore), confidence |

A detection is filed under the year of its IST date, so a late-December UTC row can land in the next year's file. Rows outside the bounding box or with unparseable fields are dropped and counted. The manifest holds, per year, the file name, point count, byte size and a per-day histogram split by category, which drives the timeline and the "shown" count without touching the points.

In the browser each year is fetched and decoded in a web worker and its typed arrays are transferred, not copied, to deck.gl: one `ScatterplotLayer` per year. Time, intensity and category filtering run on the GPU through `DataFilterExtension`, so moving a control changes uniforms and never rebuilds arrays.

The base map (`public/basemap.json`, built by `scripts/build-basemap.ts` from OpenFreeMap's key-free dark style) has no boundary layers and no country or state labels. Depictions of India's borders are sensitive; the detections trace the country on their own.

## Data caveats

- A point is a **detection**: one satellite pixel, about 375 m across, flagged as hot at one overpass. It is not one fire. A large fire is many points, and a fire that burns for days is seen on every pass.
- The satellite passes in the early afternoon and after midnight and cannot see through cloud, so late-afternoon burning and the monsoon months (June to September) are under-counted. A quiet monsoon means cloud, not an absence of burning.
- The newest months may be provisional and can change when NASA reprocesses them.
- "Industry" groups static land sources (flares, furnaces) with the rare volcano and offshore detections.
- When the intensity filter is narrowed, the shown count is labelled "up to": the manifest histograms do not split by intensity.

## Measured performance

Measured on 5 December 2026 on this machine: AMD Ryzen 7 5700X, 32 GB RAM, NVIDIA GeForce RTX 3070 Ti (ANGLE, Direct3D 11), Windows 11, Google Chrome 158, a 144 Hz display. Headed (visible) Chrome driven by Playwright at 1440 by 900, against the production build (`vite preview`), panning by dragging the map for 6 seconds.

| Scenario | Points loaded | Average FPS | 95th percentile frame |
| --- | --- | --- | --- |
| Pan, default years (2024 and 2025) | 1,198,621 | 144 (the display's refresh cap) | 7 ms |
| Pan, all fourteen years | 8,222,840 | 110 | 14 ms |

Time from navigation to the readout passing one million points loaded: 612 ms on a cold load, about 200 ms on reloads with the files in the browser cache (local server, so no network latency).

These are one machine with a fast discrete GPU. A typical laptop will be slower; it has not been measured on one, nor on a phone.

## Tests

```sh
npm run test:run   # unit tests (Vitest)
npm run test:e2e   # browser tests (Playwright, installed Chrome)
npm run lint
```

The browser tests use the installed Chrome with hardware WebGL, because software WebGL (SwiftShader) is too slow for the playback test. On a machine without a GPU set `E2E_SOFTWARE_GL=1`. Base-map tiles are blocked during the tests, so they do not need the network.

## Credits

Detections: NASA FIRMS. We acknowledge the use of data and/or imagery from NASA's Fire Information for Resource Management System (FIRMS) (https://www.earthdata.nasa.gov/data/tools/firms), part of NASA's Earth Science Data and Information System (ESDIS). The data is provided as is; see [NASA's disclaimer for LANCE and FIRMS data](https://www.earthdata.nasa.gov/data/projects/lance/disclaimer).

Base map: [OpenFreeMap](https://openfreemap.org), © [OpenMapTiles](https://openmaptiles.org), data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.

Fonts: Big Shoulders Display and Public Sans, via Google Fonts.
