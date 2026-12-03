# India Fires: design

Working title: **Fire Season**. A map of every fire a NASA satellite has seen over India, year by year, that stays fast with millions of points on screen.

## Why this exists

This is a portfolio piece for Aman Chhetri. Its job is to back up the geospatial line on his resume (Deck.gl, tile-based rendering, map products at Lepton Maps) with something a hiring engineer can open and immediately feel is fast, and that an ordinary visitor from India finds interesting enough to play with for a minute.

Two things have to be true at once:

- **The engineering claim is visible.** More than a million real points on screen, filters that respond instantly, and a counter that shows it.
- **The data tells a story people recognise.** India has two fire seasons. Forest and crop fires sweep central and north-east India in March and April. After the monsoon, Punjab and Haryana light up with stubble burning in October and November, which is the Delhi smog story.

## The data (checked on 2026-12-04)

Source: NASA FIRMS, VIIRS 375 m active fire detections from the Suomi NPP satellite, yearly per-country files.

- URL pattern: `https://firms.modaps.eosdis.nasa.gov/data/country/viirs-snpp/<year>/viirs-snpp_<year>_India.csv`
- Years available: 2012 to 2025 (confirmed 2012, 2016, 2021 to 2025 return files). The pipeline takes every year the source has.
- Counts: 2021 has 771,938 rows, 2022 has 591,594, 2023 has 579,733, 2024 has 552,312. Fourteen years is roughly 8 million rows.
- November 2024 has 50,418 rows against 56,348 in November 2023, so the reported satellite outage that month did not gut the stubble season in this file.
- Columns: `latitude, longitude, bright_ti4, scan, track, acq_date, acq_time, satellite, instrument, confidence, version, bright_ti5, frp, daynight, type`
- `acq_time` is UTC as `HHMM`. `frp` is fire radiative power in megawatts. `confidence` is `l`, `n` or `h`. `daynight` is `D` or `N`.
- `type`: 0 is a presumed vegetation fire, 1 an active volcano, 2 another static land source (industry: flares, furnaces), 3 offshore.
- 2023 breakdown: 505,193 vegetation, 73,364 static land source, 1,174 offshore; 412,799 day and 166,934 night. March and April hold about 120,000 detections each; July to September about 3,500 each.

Licence: NASA's open data policy; free to use and redistribute with acknowledgement. The page must carry the FIRMS acknowledgement and a link to NASA's disclaimer. The builder checks the exact current wording on the FIRMS citation page before shipping.

Honesty about the data, stated on the page in plain words:

- A point is one satellite pixel (about 375 m) flagged as hot at one overpass. It is not one fire: a large fire is many points, and a fire that burns for days is seen many times.
- The satellite passes in the early afternoon and after midnight, and cannot see through cloud, so the monsoon months and late-afternoon burning are under-counted.
- Recent months of the newest year may be provisional.

## Goals

1. Open the page and see more than **one million** points drawn over India within a few seconds on an ordinary laptop, at a smooth frame rate while panning and zooming.
2. Scrub or play through time and watch the seasons move, with no perceptible lag between moving a control and the map changing.
3. Load more years on demand, up to the full record (about 8 million points), and keep working.
4. Make the claim checkable: a live readout of points loaded, points currently shown, and frames per second.
5. Tell the two-season story with one-click views.
6. Work on a phone well enough to open, pan, and press play.

## Non-goals

- No backend, database or API. Everything is static files.
- No live or near-real-time feed. The data is the yearly archive.
- No search, accounts, sharing of annotations, or data export.
- No coverage outside India.
- No analysis of causes or responsibility beyond what the `type` column says.

## Anti-goals (it fails if any of these is true, even if it works)

- A slider or the play button stutters with the default data loaded.
- The page freezes while data loads.
- The page implies a point is a counted fire, or presents the monsoon gap as "no fires".
- The base map draws India's international boundaries in a way that could be read as taking a position on disputed borders. See Constraints.
- It looks like a Deck.gl tutorial.

## Constraints

- **Stack:** Vite, React, TypeScript, Deck.gl, MapLibre GL for the base map. Vitest and Playwright for tests. Deployed on Vercel. New repository at `D:\Code\india-fires`.
- **Free to run:** no paid map key, no server. The base map uses a free, key-free tile source with attribution.
- **Borders:** depictions of India's boundaries are legally and politically sensitive in India. The base map must not draw international boundary lines or country labels. Land, water, state-level context and place labels are fine. The fire points themselves outline the country.
- **Node on this machine is 20.20.** Choose tool versions that run on it.
- Aman's working style: concise, plain copy; Conventional Commits; direct to `main`.

## Approaches considered

1. **Pre-packed binary files, everything drawn in the browser (chosen).** A build script turns NASA's CSVs into compact binary files, one per year. The page fetches them in a web worker and hands typed arrays straight to Deck.gl. Filtering by time, intensity and category runs on the GPU. No server and no running cost, and every point is really on screen, which is the claim.
2. **Vector tiles.** Scales without limit, but tiles thin points out when zoomed out and time filtering stops being instant. It undercuts "every point, at once".
3. **A database behind an API.** Flexible queries, but adds a server to pay for and wait on with no visible gain.

Aman picked option 1.

## What was decided

### Data pipeline

- A Node script, `scripts/build-data.mjs`, downloads each year's CSV (cached locally, not committed), validates rows, and writes one packed file per year plus one `manifest.json`.
- **Packed format, 8 bytes per point, little-endian, sorted by time:**
  - `uint16` longitude and `uint16` latitude, quantised over a fixed bounding box (longitude 68 to 98, latitude 6 to 38). That is about 50 m of precision, well inside the 375 m pixel.
  - `uint16` time: half-hour slots since 00:00 on 1 January of that year **in India Standard Time** (17,568 slots in a leap year).
  - `uint8` intensity: `frp` on a log scale, so both 1 MW and 1,000+ MW are distinguishable.
  - `uint8` flags: day or night, type (0 to 3), confidence (low, nominal, high).
- **Days are IST days everywhere**: the packed time, the per-day histograms, the timeline, the story-view months and the hover text. A detection belongs to the year its IST date falls in, so a late-December UTC row can land in the next year's file. (Decided after the builder check: the night overpass is about 01:30 IST, which is the previous day in UTC, and the audience is in India.)
- Rows outside the bounding box or with unparseable fields are dropped and counted; the script prints the counts.
- `manifest.json` lists, per year: file name, point count, byte size, and a per-day histogram split by category (vegetation or other, day or night), so the page can show counts and the timeline without touching the points.
- The packed files and manifest are committed under `public/data/` so the deployed site does not depend on NASA being reachable at build time. Fourteen years is roughly 65 MB before the host's compression.
- The script is re-runnable and deterministic: same input, same bytes.

### Loading

- The page loads the manifest, then the most recent years, newest first, until the loaded total passes 1,000,000 points (two years, on the counts above). On a phone it loads the most recent year only.
- **First view:** the whole loaded range drawn at once, paused, camera on the whole country. This is the "more than a million points" moment. Nothing ever plays by itself.
- Each year is fetched and decoded in a web worker into typed arrays (positions as `Float32Array`, a time value, intensity, category) and transferred, not copied, to the main thread.
- Years appear as they arrive; the page is usable while more load. A year that fails to load shows as failed with a retry, and the rest keep working.
- A visitor can add or remove any year. Adding everything is allowed; a plain warning appears first on phones.

### Rendering

- One Deck.gl `ScatterplotLayer` per loaded year, fed binary attributes.
- `DataFilterExtension` does the filtering on the GPU: a time range, an intensity range, and category (vegetation or industry, day or night). Moving a control changes only uniforms; no arrays are rebuilt.
- Points are sized in pixels with a floor so they stay visible when zoomed out, and grow gently when zoomed in. Colour carries intensity. Blending is additive so dense areas glow rather than saturate into a flat blob.
- Hovering a point shows its date, local time (IST), intensity in MW, type and confidence.

### Controls

- **Timeline** along the bottom: one continuous calendar axis covering the loaded years in order, with a histogram of detections per day, which is also the scrubber. Years that are not loaded take no space; each loaded year is labelled. It has two modes: **whole range** (everything drawn, the opening state) and **window** (a 14-day window by default that can be dragged or played). Pressing play switches to window mode, starting at the beginning of the most recent loaded year if no window is set. Play and pause, three speeds; at the end of the range it stops.
- Because the axis is continuous and each year is its own layer, each layer gets its own time range from the window. This settles the layer question: one layer per loaded year.
- **Filters:** intensity range, day or night, fires or industry.
- **Years:** a row of year chips showing loaded, loading, failed, and point count.
- **Readout:** points loaded, points shown (summed from the manifest histograms for the current filters, so it costs nothing per frame; the intensity filter makes this an upper bound and the label says "up to" while that filter is narrowed), and frames per second.
- **Story views**, one click each, that fly the camera, set the filters, and show their whole season at once, paused (window mode with the window sized to the season). Each uses the most recent loaded year that contains that season in full:
  - Stubble season: Punjab and Haryana, 1 October to 30 November.
  - Spring fires: central India and the north-east, 1 March to 30 April.
  - Industry at night: static sources only, night only.
  - Everything: whole country, whole loaded range.
- Keyboard: space toggles play; arrow keys step the window. Controls are reachable and labelled for a screen reader. With reduced motion preferred, nothing auto-plays and camera moves jump instead of flying.

### About the data

A short panel in plain words: what a point is, what the satellite misses, the source, the acknowledgement, and the link to NASA's disclaimer. Also one line saying how the page stays fast.

## Left to the builder

- Visual design. It should feel like its own product, not a demo: a dark, night-from-orbit look suits the subject, and the palette should keep low-intensity points visible without letting high-intensity ones blow out. Use the frontend-design skill. Exact copy for labels and the About panel, within the honesty rules above.
- The base map source and style, within the borders constraint and the free, key-free rule.
- Exact log scale for intensity, point-size curve, colour ramp, window sizes and playback speeds.
- How volcano (type 1) and offshore (type 3) rows are grouped; putting both under "industry" is fine.
- File layout inside `src/`.
- How frames per second is measured and smoothed.

## Scope of the build

The plan ends with a site that builds, passes its tests and runs locally, in a git repository with plain commits (no Git LFS). Creating the GitHub remote, linking Vercel and checking the live URL need Aman's accounts and happen after, with him.

## How we will know it works

- **Unit tests:** the packed format round-trips (encode then decode returns values within the stated precision); time-slot maths including leap years; histogram sums equal point counts; the "points shown" figure matches a brute-force count on a small sample for time and category filters.
- **Pipeline check:** for each year, the manifest's point count equals the CSV's valid-row count, and the dropped-row count is printed and small.
- **Browser test:** the page loads, the readout reports at least 1,000,000 points loaded with the default years, pressing play moves the window, a story view changes the filters, and a failed year shows a retry.
- **By hand, on Aman's machine:** frame rate while panning with the default years, and with all years loaded. Record both numbers in the README rather than promising them in advance.

## Open risks

- Phone memory with many years loaded. Mitigated by the one-year default and the warning; measured before launch.
- Repository size (about 65 MB of data). Acceptable for a portfolio repo; if it becomes a problem the files can move to object storage without changing the page.
- Repository size grows with each new year added (about 5 MB a year).
