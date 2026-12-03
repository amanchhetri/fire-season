# India Fires Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A static web page that draws every NASA-detected fire over India (2012 to 2025, about 8 million points) with Deck.gl, opens on more than a million points, and filters them on the GPU with no lag.

**Architecture:** A Node script packs NASA's yearly CSVs into 8-byte-per-point binary files plus a manifest of per-day histograms, committed under `public/data/`. The page loads the manifest, decodes year files in a web worker into typed arrays, and renders one `ScatterplotLayer` per loaded year over a MapLibre base map; `DataFilterExtension` filters by time, intensity and category on the GPU. All state (loaded years, filters, timeline) lives in one Zustand store; counts shown to the visitor come from the manifest histograms, not from the points.

**Tech Stack:** Vite 8, React 19, TypeScript, Zustand, deck.gl 9 (`@deck.gl/core`, `@deck.gl/layers`, `@deck.gl/extensions`, `@deck.gl/mapbox`), MapLibre GL, `tsx` for scripts, Vitest (jsdom), Playwright.

**Spec:** `docs/superpowers/specs/2026-12-04-india-fires-design.md`

## Global Constraints

- Node on this machine is 20.20; every tool version must run on it.
- No backend, no paid key, no key at all for the base map. Static files only.
- The base map draws no international boundary lines and no country labels.
- Days are IST days everywhere: packed time, histograms, timeline, story months, hover text. IST is UTC+5:30, no daylight saving.
- Packed point: 8 bytes, little-endian: `uint16 lon`, `uint16 lat`, `uint16 slot`, `uint8 intensity`, `uint8 flags`. Bounding box longitude 68 to 98, latitude 6 to 38. Slot is half-hours since 00:00 IST on 1 January of the file's year. Points sorted by slot.
- Flags byte: bit 0 night (1) or day (0); bits 1-2 type (0 to 3); bits 3-4 confidence (0 low, 1 nominal, 2 high).
- Nothing ever plays by itself. With `prefers-reduced-motion`, camera moves jump instead of flying.
- Copy is plain: a point is "a detection", never "a fire". The intensity-filtered count is labelled "up to".
- The page carries the NASA FIRMS acknowledgement and a link to NASA's disclaimer.
- Conventional Commits, directly on `main`, each commit ending with `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`. No Git LFS. Nothing is pushed.
- The plan ends with a site that builds, passes tests and runs locally.

## Review Focus

1. **A year file that fails or is the wrong size** (network error, truncated, length not a multiple of 8 or not matching the manifest): that year shows as failed with a retry; every other year keeps working; nothing throws to a blank page.
2. **No WebGL2** (old browser, blocked GPU): a plain message in place of the map, with the About text still readable; no blank page and no console-only error.
3. **Year edges in IST:** a row at 23:45 UTC on 31 December belongs to the next year at slot 10; 29 February exists in leap years; a non-leap year never produces slot 17,520 or above.
4. **Changing loaded years under a live timeline:** removing the year the window sits in, or the last loaded year, while playing: playback stops, the window clamps into what is still loaded, and "points shown" stays consistent with the map.
5. **Rapid year toggling:** clicking a year chip on, off, on quickly never loads it twice, never leaves a decoded buffer orphaned, and ends in the state of the last click.

Each has a test in the task that owns the code (Tasks 3, 4, 1, 5, 3).

---

### Task 1: Project scaffold and the point codec

**Files:**
- Create: `package.json`, `tsconfig*.json`, `vite.config.ts`, `eslint.config.js`, `index.html`, `src/main.tsx`, `src/App.tsx` (placeholder), `.gitignore` (`node_modules`, `dist`, `.cache`, `test-results`, `.superpowers`)
- Create: `src/data/codec.ts`, `src/data/time.ts`
- Test: `tests/unit/codec.test.ts`, `tests/unit/time.test.ts`

**Interfaces — Produces:**

```ts
// src/data/time.ts
export const SLOT_MINUTES = 30;
export const IST_OFFSET_MINUTES = 330;
export function isLeapYear(year: number): boolean;
export function daysInYear(year: number): number;
export function slotsInYear(year: number): number;               // daysInYear * 48
/** IST calendar year and slot for a UTC date 'YYYY-MM-DD' and time 'HHMM' (may be 1-4 digits). Null if unparseable. */
export function toIstSlot(acqDate: string, acqTime: string): { year: number; slot: number } | null;
export function slotToDayIndex(slot: number): number;             // 0-based day of year, IST
export function dayIndexToDate(year: number, dayIndex: number): { month: number; day: number }; // month 1-12
export function dateToDayIndex(year: number, month: number, day: number): number;

// src/data/codec.ts
export const BYTES_PER_POINT = 8;
export const BBOX = { west: 68, east: 98, south: 6, north: 38 } as const;
export type Point = { lon: number; lat: number; slot: number; frp: number; night: boolean; type: 0 | 1 | 2 | 3; confidence: 0 | 1 | 2 };
export function inBbox(lon: number, lat: number): boolean;
export function encodeIntensity(frpMw: number): number;           // 0-255, log scale: round(255 * log10(1 + frp) / log10(1 + 5000)), clamped
export function decodeIntensity(byte: number): number;            // inverse, MW
export function packFlags(night: boolean, type: number, confidence: number): number;
export function unpackFlags(byte: number): { night: boolean; type: 0 | 1 | 2 | 3; confidence: 0 | 1 | 2 };
export function encodePoints(points: Point[]): Uint8Array;        // caller sorts by slot first
export function decodePoint(view: DataView, index: number): Point;
```

- [ ] **Step 1:** Scaffold with the same major versions BeatLab uses (`D:\Code\beatlab\package.json` is the reference for Vite, React, TypeScript, Vitest, Playwright and ESLint setup). `npm run dev`, `build`, `lint`, `test:run`, `test:e2e`, `data` (added in Task 2) scripts.
- [ ] **Step 2: Write the failing tests.**
  - `time.test.ts`: `toIstSlot('2023-01-01','0745')` is `{year: 2023, slot: 26}` (13:15 IST); `toIstSlot('2023-12-31','2345')` is `{year: 2024, slot: 10}`; `toIstSlot('2023-12-31','1829')` is `{year: 2023, slot: 365*48 - 1}`; `toIstSlot('2023-12-31','1830')` is `{year: 2024, slot: 0}`; `toIstSlot('2024-02-29','0000')` is `{year: 2024, slot: 59*48 + 11}`; `'7'` and `'0007'` parse the same; `toIstSlot('bad','0000')` and `toIstSlot('2023-02-30','0000')` are null; `slotsInYear(2023)` is 17520 and `slotsInYear(2024)` is 17568; `dayIndexToDate`/`dateToDayIndex` round-trip every day of 2023 and 2024.
  - `codec.test.ts`: encode then decode returns lon and lat within 0.0005 degrees, slot exact, flags exact, for points at each bbox corner and the centre; `decodeIntensity(encodeIntensity(x))` is within 6 % of x for x in 0.5, 3, 50, 800, 4000, and `encodeIntensity` is 0 for 0 or negative and 255 for 1e6; every combination of night, type 0-3 and confidence 0-2 round-trips through the flags byte; `encodePoints` output length is `8 * n`; `inBbox` is false just outside each edge.
- [ ] **Step 3:** Run `npm run test:run`. Expected: FAIL (modules missing).
- [ ] **Step 4:** Implement `time.ts` and `codec.ts`. Lon and lat quantise as `round((v - min) / (max - min) * 65535)`.
- [ ] **Step 5:** Run `npm run test:run`, `npm run lint`, `npm run build`. Expected: PASS.
- [ ] **Step 6:** Commit `feat: scaffold project and add point codec`.

---

### Task 2: Data pipeline and the committed data

**Files:**
- Create: `scripts/build-data.ts`, `src/data/pipeline.ts` (pure parts, testable), `src/data/manifest.ts` (types), `tests/fixtures/sample.csv`
- Create (generated, committed): `public/data/manifest.json`, `public/data/fires-<year>.bin`
- Test: `tests/unit/pipeline.test.ts`

**Interfaces — Consumes:** Task 1's `toIstSlot`, `inBbox`, `encodePoints`, `Point`, `slotToDayIndex`, `daysInYear`.

**Produces:**

```ts
// src/data/manifest.ts
/** Category index: 0 vegetation-day, 1 vegetation-night, 2 other-day, 3 other-night. "Other" is type 1, 2 or 3. */
export type YearEntry = {
  year: number;
  file: string;            // 'fires-2023.bin'
  points: number;
  bytes: number;
  /** [category][dayIndex] detections per IST day; each inner array has daysInYear(year) entries. */
  daily: [number[], number[], number[], number[]];
};
export type Manifest = { generatedAt: string; source: string; years: YearEntry[] }; // years ascending
export function categoryOf(night: boolean, type: number): 0 | 1 | 2 | 3;

// src/data/pipeline.ts
export type ParseResult = { byYear: Map<number, Point[]>; dropped: { outsideBbox: number; malformed: number } };
/** Parse one FIRMS CSV (header row required; columns located by name, not position). */
export function parseFirmsCsv(text: string): ParseResult;
export function buildYear(year: number, points: Point[]): { bin: Uint8Array; entry: YearEntry }; // sorts by slot
```

- [ ] **Step 1: Write the failing test** with a 12-row fixture covering: a normal day row, a night row, type 2, a row outside the bbox, a row with a non-numeric latitude, a row with `frp` empty (treated as 0, kept), a 31 December 23:45 UTC row, confidence `l`/`n`/`h`, and shuffled time order. Assert: dropped counts are exactly 1 and 1; the 31 December row is under the next year; `buildYear` output is sorted by slot and `bin.length === 8 * entry.points`; the sum of all four `daily` arrays equals `entry.points`; each `daily[c]` has `daysInYear(year)` entries; a header with columns in a different order parses the same.
- [ ] **Step 2:** Run the test. Expected: FAIL.
- [ ] **Step 3:** Implement `pipeline.ts` and `manifest.ts`.
- [ ] **Step 4:** Implement `scripts/build-data.ts` (run with `tsx`, script name `data`): for each year from 2012 upward until the source returns 404, download `https://firms.modaps.eosdis.nasa.gov/data/country/viirs-snpp/<year>/viirs-snpp_<year>_India.csv` into `.cache/` (skip if cached; generic `User-Agent`), parse, merge points by IST year across files, write `public/data/fires-<year>.bin` and `manifest.json`, and print per year: rows read, points kept, dropped by reason. A year present only because of spill-over from the previous December (fewer than 1,000 points and no source file) is not written; its points are counted as dropped and printed. `generatedAt` is the only non-deterministic field.
- [ ] **Step 5:** Run `npm run data`. Expected: 14 year files; for 2023 "points kept" within 0.5 % of 579,733; total dropped under 1 % of rows; `manifest.json` under 400 KB. Then run it again and confirm with `git status` that no `.bin` file changed.
- [ ] **Step 6:** Run `npm run test:run`, `npm run lint`. Expected: PASS.
- [ ] **Step 7:** Commit code, then data: `feat: add FIRMS data pipeline` and `chore(data): add packed fire detections 2012-2025`.

---

### Task 3: Loading years in a worker

**Files:**
- Create: `src/data/decode.ts`, `src/data/decode.worker.ts`, `src/data/loader.ts`, `src/state/store.ts`
- Test: `tests/unit/decode.test.ts`, `tests/unit/loader.test.ts`

**Interfaces — Produces:**

```ts
// src/data/decode.ts
export type YearBuffers = {
  year: number;
  length: number;
  positions: Float32Array;   // [lon, lat] per point
  filterValues: Float32Array; // [slot, intensityByte] per point
  categories: Uint8Array;     // categoryOf() per point
  flags: Uint8Array;          // raw flags byte per point (for hover)
};
/** Throws RangeError if byteLength is not a multiple of 8 or does not equal 8 * expectedPoints. */
export function decodeYear(year: number, bin: ArrayBuffer, expectedPoints: number): YearBuffers;

// src/data/loader.ts
export function defaultYears(manifest: Manifest, opts: { phone: boolean }): number[]; // newest first until total > 1_000_000; phone: newest only
export type Loader = { load(year: number): void; unload(year: number): void; retry(year: number): void };
export function createLoader(deps: { manifest: Manifest; fetchBin: (file: string, signal: AbortSignal) => Promise<ArrayBuffer>; decode: (year: number, bin: ArrayBuffer, expected: number) => Promise<YearBuffers>; onChange: (year: number, state: YearState) => void }): Loader;

// src/state/store.ts
export type YearState = { status: 'idle' } | { status: 'loading' } | { status: 'ready'; buffers: YearBuffers } | { status: 'failed'; message: string };
export const useFires: UseBoundStore<...>; // { manifest, years: Record<number, YearState>, ...filters and timeline added in Tasks 4-5 }
```

- [ ] **Step 1: Write the failing tests.**
  - `decode.test.ts`: decoding `encodePoints` output gives positions within 0.0005 degrees, `filterValues` of `[slot, intensityByte]`, and categories matching `categoryOf`; a buffer of 15 bytes throws `RangeError`; a buffer with the wrong point count throws `RangeError`.
  - `loader.test.ts` (fake `fetchBin` and `decode` with controllable promises): `defaultYears` on counts `[…, 579733, 552312, 500000]` returns the newest two years (1,052,312 points), on counts ending `[…, 400000, 300000, 200000]` returns the newest four, and on a phone returns one; load goes `loading` then `ready`; a rejected fetch gives `failed` with a message and `retry` loads again; a decode `RangeError` gives `failed`; **load, unload, load in quick succession fetches at most twice, ends `ready`, and the first fetch's signal is aborted** (Review Focus 5); unload while loading ends `idle` even when the fetch later resolves; loading a year already `ready` or `loading` does nothing; a failed year never changes another year's state (Review Focus 1).
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement. The worker wraps `decodeYear` and transfers the four buffers. `createLoader` tracks a token per year so a stale result is discarded.
- [ ] **Step 4:** Run `npm run test:run`, `npm run lint`, `npm run build`. Expected: PASS.
- [ ] **Step 5:** Commit `feat: load and decode year files in a worker`.

---

### Task 4: Map, base map and fire layers

**Files:**
- Create: `scripts/build-basemap.ts`, `public/basemap.json` (generated, committed), `src/map/FireMap.tsx`, `src/map/layers.ts`, `src/map/webgl.ts`, `src/state/filters.ts`
- Test: `tests/unit/basemap.test.ts`, `tests/unit/layers.test.ts`

**Interfaces — Consumes:** `YearBuffers`, `useFires`.

**Produces:**

```ts
// src/state/filters.ts
export type Filters = {
  intensity: [number, number];          // bytes 0-255, default [0, 255]
  showDay: boolean; showNight: boolean; // default true
  showVegetation: boolean; showOther: boolean; // default true
};
export function activeCategories(f: Filters): number[];   // subset of [0, 1, 2, 3]

// src/map/layers.ts
/** Slot range to draw for one year, or null if the year is entirely outside the timeline window. */
export type YearSlotRange = [number, number] | null;
export function fireLayerProps(buffers: YearBuffers, slotRange: YearSlotRange, filters: Filters): object; // props for ScatterplotLayer
export function supportsWebGL2(): boolean;  // src/map/webgl.ts
```

- [ ] **Step 1: Write the failing tests.**
  - `basemap.test.ts`: `public/basemap.json` parses as a MapLibre style; **no layer has `source-layer` equal to `boundary`**; no symbol layer's filter or id selects country labels (`class` of `country`, or id containing `country`); every `sources[*].url` or tile URL is https and contains no `key=` or `token=`; `glyphs` and `sprite` are present if any symbol layer remains.
  - `layers.test.ts`: `fireLayerProps` returns `data.length === buffers.length`, binary attributes for position (size 2), filter value (size 2) and filter category (size 1); `filterRange` is `[[slotRange], [intensity]]`; `filterCategories` equals `activeCategories(filters)`; with `slotRange` null or no active category, `visible` is false; changing only filters returns the same typed-array references (no rebuild); `activeCategories` for day-only vegetation-only is `[0]`, for everything off is `[]`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement `scripts/build-basemap.ts`: fetch a dark, key-free vector style (OpenFreeMap; choose the darkest available, or restyle its colours), remove every layer whose `source-layer` is `boundary` and every country-label layer, and write `public/basemap.json`. Run it and commit the output. Keep state and city labels.
- [ ] **Step 4:** Implement `FireMap.tsx`: MapLibre map with `public/basemap.json`, initial view fitting the bbox, deck.gl through `MapboxOverlay` (overlaid, not interleaved), one `ScatterplotLayer` per `ready` year with `DataFilterExtension({ filterSize: 2, categorySize: 1 })`, `radiusUnits: 'pixels'` with a zoom-dependent radius and a 1-pixel floor, additive blending, colour from the intensity byte. Hover shows date, IST time, intensity in MW, type and confidence, read from `flags` and `filterValues` by picked index. If `supportsWebGL2()` is false, render a plain message instead of the map (Review Focus 2); test that branch with a component test that stubs `supportsWebGL2`.
- [ ] **Step 5:** Run `npm run test:run`, `npm run lint`, `npm run build`; then `npm run dev` and confirm by screenshot that points draw over India with the default years and no international boundary line is visible.
- [ ] **Step 6:** Commit `feat: render fire detections with deck.gl over a border-free base map`.

---

### Task 5: Timeline, filters, readout and story views

**Files:**
- Create: `src/state/timeline.ts`, `src/state/counts.ts`, `src/state/stories.ts`, `src/ui/Timeline.tsx`, `src/ui/Filters.tsx`, `src/ui/YearChips.tsx`, `src/ui/Readout.tsx`, `src/ui/Stories.tsx`, `src/ui/useFps.ts`, `src/input/keyboard.ts`
- Modify: `src/state/store.ts`, `src/map/FireMap.tsx`, `src/App.tsx`
- Test: `tests/unit/timeline.test.ts`, `tests/unit/counts.test.ts`, `tests/unit/stories.test.ts`

**Interfaces — Produces:**

```ts
// src/state/timeline.ts — the axis is the loaded years in ascending order, laid end to end, in IST days.
export type Axis = { years: number[]; totalDays: number; offsetOf(year: number): number };
export function makeAxis(loadedYears: number[]): Axis;
export type TimeMode = { mode: 'all' } | { mode: 'window'; startDay: number; lengthDays: number }; // days on the axis
export function clampWindow(axis: Axis, w: TimeMode): TimeMode;
/** The slot range each loaded year should draw for this mode. */
export function slotRanges(axis: Axis, mode: TimeMode): Map<number, YearSlotRange>;
export function step(axis: Axis, mode: TimeMode, days: number): { mode: TimeMode; atEnd: boolean };
/** When the set of loaded years changes: keep the window on the same calendar dates if still loaded, else clamp; 'all' stays 'all'. */
export function rebase(prev: Axis, next: Axis, mode: TimeMode): TimeMode;

// src/state/counts.ts
export function pointsLoaded(manifest: Manifest, loadedYears: number[]): number;
export function pointsShown(manifest: Manifest, axis: Axis, mode: TimeMode, filters: Filters): number; // time + category exact; ignores intensity
export function dailySeries(manifest: Manifest, axis: Axis, filters: Filters): Uint32Array;            // for the histogram

// src/state/stories.ts
export type Story = { id: 'stubble' | 'spring' | 'industry' | 'everything'; label: string; view: { longitude: number; latitude: number; zoom: number }; season?: { from: [number, number]; to: [number, number] }; filters: Partial<Filters> };
export const STORIES: Story[];
/** Null when no loaded year contains the story's season. */
export function applyStory(story: Story, axis: Axis, base: Filters): { mode: TimeMode; filters: Filters } | null;
```

- [ ] **Step 1: Write the failing tests.**
  - `timeline.test.ts`: axis of `[2023, 2024]` has 731 days and `offsetOf(2024)` is 365; `slotRanges` in `all` mode gives each year `[0, slotsInYear - 1]`; a 14-day window starting on day 360 gives 2023 `[360*48, 365*48 - 1]` and 2024 `[0, 9*48 - 1]`; a window wholly inside 2024 gives 2023 null; non-contiguous `[2012, 2024]` lays 2024 directly after 2012; `step` at the end returns `atEnd: true` and does not move past it; `clampWindow` pulls a window that overruns the axis back inside and shrinks one longer than the axis; **`rebase` after removing the year the window sits in returns a window inside the remaining axis, and after removing every year returns `all`** (Review Focus 4).
  - `counts.test.ts`: build a small manifest from 2,000 random points over two years with `buildYear`; `pointsShown` equals a brute-force count over the points for `all`, for a window crossing the year boundary, and for each single-category filter; with every category off it is 0; `dailySeries` sums to `pointsShown` in `all` mode.
  - `stories.test.ts`: with `[2024, 2025]` loaded, stubble gives a window from 1 October to 30 November of 2025 (61 days); with only 2023 loaded it uses 2023; `industry` sets `showVegetation: false, showDay: false`; `everything` gives `all` and default filters; with no years loaded every story returns null.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement the three state modules and extend the store: `filters`, `time: TimeMode`, `playing`, `speed` (days per second: 7, 30, 90), `windowDays` (default 14), and actions. The store calls `rebase` whenever the set of `ready` years changes and stops playback if `rebase` had to clamp.
- [ ] **Step 4:** Implement the UI.
  - `Timeline`: canvas histogram from `dailySeries` with year labels and month ticks; drag to scrub (enters window mode); a "Whole range" button returns to `all`; play/pause and speed. Playback advances by `speed * dt` days per animation frame and stops at the end. Pressing play in `all` mode starts a window at the first day of the most recent loaded year.
  - `Filters`: a two-handle intensity range labelled in MW via `decodeIntensity`; toggles for Day, Night, Fires, Industry.
  - `YearChips`: every manifest year with status and point count; click loads or unloads; failed shows Retry. On phones, loading beyond three years asks once first.
  - `Readout`: "N detections loaded", "N shown" (prefixed "up to" when the intensity range is narrowed), and frames per second from `useFps` (rolling one-second average of animation frames).
  - `Stories`: four buttons; a story with no available season is disabled with a reason.
  - `keyboard.ts`: Space toggles play; Left/Right step the window by its length (ignored while typing in a control).
  - First view: after the default years are ready, mode `all`, paused, camera on the whole country. `prefers-reduced-motion`: story camera moves use `jumpTo`.
- [ ] **Step 5:** Wire `FireMap` to `slotRanges` and `filters`. Run `npm run test:run`, `npm run lint`, `npm run build`. Expected: PASS.
- [ ] **Step 6:** Commit `feat: add timeline, filters, readout and story views`.

---

### Task 6: Design, About panel, browser tests and README

**Files:**
- Create: `src/ui/About.tsx`, `src/index.css` and component styles, `tests/e2e/fires.spec.ts`, `playwright.config.ts`, `README.md`
- Modify: UI components for layout and polish

**Interfaces — Consumes:** everything above. The browser test reads the readout through `data-testid="loaded-count"`, `data-testid="shown-count"`, `data-testid="year-chip-<year>"`, `data-testid="play"`, `data-testid="story-<id>"`.

- [ ] **Step 1: Write the failing browser test** (`fires.spec.ts`; Chromium launched with software WebGL; base-map tile requests are blocked so the test does not depend on the network):
  1. Open `/`. Within 30 s `loaded-count` parses to at least 1,000,000 and `shown-count` equals it.
  2. Click `story-stubble`: `shown-count` drops below `loaded-count` and is above 10,000.
  3. Click `story-everything`, then `play`: after 1.5 s `shown-count` has changed twice; press Space: it stops changing.
  4. Route one year file to return 500, click that year's chip: the chip shows Retry and `loaded-count` is unchanged; unroute and click Retry: `loaded-count` grows by that year's manifest count.
  5. Route one year file to return a body truncated by 3 bytes: the chip shows Retry (Review Focus 1).
  6. Phone viewport (390 by 844): only one year loads by default and nothing overflows horizontally.
  7. The page contains the text "NASA" and a link whose href includes `earthdata.nasa.gov` or `firms.modaps.eosdis.nasa.gov`.
- [ ] **Step 2:** Run `npm run test:e2e`. Expected: FAIL on the first missing test id.
- [ ] **Step 3:** Design pass, using the frontend-design skill. Direction: night-from-orbit; near-black base map, an ember ramp for intensity that keeps 1 MW points visible and does not blow out at 1,000 MW; one display face for the title and readout numerals, one text face; controls as a quiet panel that never covers the centre of the country at 1440 px; the timeline full width along the bottom. Phone: controls collapse into a sheet; timeline stays. Focus rings visible; every control labelled.
- [ ] **Step 4:** `About.tsx`, in plain words: what a detection is (one hot 375 m pixel at one overpass, not one fire), what the satellite misses (cloud, late-afternoon burning, the monsoon gap), that the newest months may be provisional, the source, the FIRMS acknowledgement text and disclaimer link (check the current wording on the FIRMS citation page), and one line on how the page stays fast.
- [ ] **Step 5:** Run `npm run test:e2e`, `npm run test:run`, `npm run lint`, `npm run build`. Expected: all pass.
- [ ] **Step 6:** Measure on this machine in a real (not headless) browser if one can be driven, otherwise note it as not measured: frames per second while panning with the default years and with all years loaded, and time from navigation to the first million points. Write the numbers, the machine and the date into `README.md`, along with what the project is, how the data is packed, how to rebuild it (`npm run data`), and the data caveats.
- [ ] **Step 7:** Screenshot at 1440 px and 390 px; check nothing overlaps, text contrast holds, and no international boundary shows.
- [ ] **Step 8:** Commit `feat: design pass, about panel, browser tests and README`.

---

## After the last task

These need Aman's accounts and are not part of any task:

1. Create the GitHub repository and push `main`.
2. Import it in Vercel and deploy.
3. Add the project to the portfolio once the URL exists.
