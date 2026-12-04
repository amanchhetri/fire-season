import { create } from 'zustand';
import type { YearBuffers } from '../data/decode';
import type { Loader } from '../data/loader';
import type { Manifest } from '../data/manifest';
import { DEFAULT_FILTERS, type Filters } from './filters';
import { applyStory as storyResult, STORIES, type Story } from './stories';
import { clampWindow, makeAxis, rebaseInfo, step, type Axis, type TimeMode } from './timeline';

export type YearState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; buffers: YearBuffers }
  | { status: 'failed'; message: string };

export const SPEEDS = [7, 30, 90] as const;
export type Speed = (typeof SPEEDS)[number];

type FiresState = {
  manifest: Manifest | null;
  manifestError: string | null;
  loader: Loader | null;
  years: Record<number, YearState>;
  /** Ready years laid end to end. */
  axis: Axis;
  filters: Filters;
  time: TimeMode;
  playing: boolean;
  /** Days per second. */
  speed: Speed;
  windowDays: number;
  /** Two years overlaid on one day-of-year scale; the timeline runs on year A. */
  compare: Compare | null;
  /** Time drawn as height (the 3D view). */
  lifted: boolean;

  setManifest(manifest: Manifest, loader: Loader): void;
  setManifestError(message: string): void;
  setYear(year: number, state: YearState): void;
  setFilters(patch: Partial<Filters>): void;
  setTime(mode: TimeMode): void;
  play(): void;
  pause(): void;
  togglePlay(): void;
  setSpeed(speed: Speed): void;
  /** Move the window by `days` (playback); pauses at the end. */
  advance(days: number): void;
  /** Move the window by its own length, for the arrow keys. */
  stepWindow(direction: 1 | -1): void;
  /** Applies a story's time and filters; returns the story for the camera, or null if unavailable. */
  applyStory(id: Story['id']): Story | null;
  /** Starts, changes or (with null) ends a comparison; asks the loader for both years. */
  setCompare(compare: Compare | null): void;
  setLifted(lifted: boolean): void;
};

export type Compare = { a: number; b: number };

const readyYears = (years: Record<number, YearState>) =>
  Object.entries(years)
    .filter(([, s]) => s.status === 'ready')
    .map(([y]) => Number(y));

/** The years the timeline runs on: every ready year, or only year A while comparing. */
const axisYears = (years: Record<number, YearState>, compare: Compare | null) =>
  compare ? (years[compare.a]?.status === 'ready' ? [compare.a] : []) : readyYears(years);

export const useFires = create<FiresState>()((set, get) => ({
  manifest: null,
  manifestError: null,
  loader: null,
  years: {},
  axis: makeAxis([]),
  filters: DEFAULT_FILTERS,
  time: { mode: 'all' },
  playing: false,
  speed: 30,
  windowDays: 14,
  compare: null,
  lifted: false,

  setManifest: (manifest, loader) => set({ manifest, loader }),
  setManifestError: (manifestError) => set({ manifestError }),

  setYear: (year, state) =>
    set((s) => {
      const years = { ...s.years, [year]: state };
      const nextYears = axisYears(years, s.compare);
      if (nextYears.length === s.axis.years.length && nextYears.every((y) => s.axis.offsetOf(y) >= 0)) {
        return { years };
      }
      const axis = makeAxis(nextYears);
      const { mode, clamped } = rebaseInfo(s.axis, axis, s.time);
      return { years, axis, time: mode, playing: s.playing && !clamped && mode.mode === 'window' };
    }),

  setFilters: (patch) => set((s) => ({ filters: { ...s.filters, ...patch } })),
  setTime: (mode) => set((s) => ({ time: clampWindow(s.axis, mode) })),

  play: () =>
    set((s) => {
      if (s.axis.totalDays === 0) return {};
      let time = s.time;
      const last = s.axis.years[s.axis.years.length - 1];
      if (time.mode === 'all' || step(s.axis, time, 0).atEnd) {
        time = clampWindow(s.axis, { mode: 'window', startDay: s.axis.offsetOf(last), lengthDays: s.windowDays });
      }
      return { time, playing: true };
    }),
  // Playback leaves the window on a fractional day; snap it to a whole IST day so
  // "Shown" (whole days from the manifest) matches the map (half-hour slots).
  pause: () =>
    set((s) =>
      s.time.mode === 'window'
        ? { playing: false, time: clampWindow(s.axis, { ...s.time, startDay: Math.round(s.time.startDay) }) }
        : { playing: false },
    ),
  togglePlay: () => (get().playing ? get().pause() : get().play()),
  setSpeed: (speed) => set({ speed }),

  advance: (days) =>
    set((s) => {
      const r = step(s.axis, s.time, days);
      return { time: r.mode, playing: s.playing && !r.atEnd };
    }),

  stepWindow: (direction) =>
    set((s) => {
      if (s.time.mode !== 'window') return {};
      return { time: step(s.axis, s.time, direction * s.time.lengthDays).mode };
    }),

  applyStory: (id) => {
    const story = STORIES.find((st) => st.id === id);
    if (!story) return null;
    if (get().compare) get().setCompare(null);
    const s = get();
    const r = storyResult(story, s.axis, s.filters);
    if (!r) return null;
    set({ time: r.mode, filters: r.filters, playing: false });
    return story;
  },

  setCompare: (compare) => {
    if (compare) {
      get().loader?.load(compare.a);
      get().loader?.load(compare.b);
    }
    set((s) => {
      const axis = makeAxis(axisYears(s.years, compare));
      return { compare, axis, time: rebaseInfo(s.axis, axis, s.time).mode, playing: false };
    });
  },

  setLifted: (lifted) => set({ lifted }),
}));

/** Ready years, ascending. */
export function readyBuffers(years: Record<number, YearState>): YearBuffers[] {
  return Object.values(years)
    .flatMap((s) => (s.status === 'ready' ? [s.buffers] : []))
    .sort((a, b) => a.year - b.year);
}
