import type { Manifest } from '../data/manifest';
import { activeCategories, type Filters } from './filters';
import { alignedMode, makeAxis, type Axis, type TimeMode } from './timeline';

export function pointsLoaded(manifest: Manifest, loadedYears: number[]): number {
  return manifest.years.reduce((n, y) => n + (loadedYears.includes(y.year) ? y.points : 0), 0);
}

/** Detections per axis day for the active categories; drives the histogram. */
export function dailySeries(manifest: Manifest, axis: Axis, filters: Filters): Uint32Array {
  const out = new Uint32Array(axis.totalDays);
  const cats = activeCategories(filters);
  for (const year of axis.years) {
    const entry = manifest.years.find((y) => y.year === year);
    if (!entry) continue;
    const off = axis.offsetOf(year);
    for (const c of cats) {
      const daily = entry.daily[c];
      for (let d = 0; d < daily.length; d++) out[off + d] += daily[d];
    }
  }
  return out;
}

/** Exact for time and category (by IST day); ignores intensity, so it is an upper bound when that is narrowed. */
export function pointsShown(manifest: Manifest, axis: Axis, mode: TimeMode, filters: Filters): number {
  const series = dailySeries(manifest, axis, filters);
  const from = mode.mode === 'all' ? 0 : Math.max(0, Math.floor(mode.startDay));
  const to = mode.mode === 'all' ? series.length : Math.min(series.length, Math.floor(mode.startDay + mode.lengthDays));
  let n = 0;
  for (let d = from; d < to; d++) n += series[d];
  return n;
}

/** Shown counts for a comparison: year A on its own axis, year B over the same days of the year. */
export function compareShown(manifest: Manifest, axisA: Axis, mode: TimeMode, filters: Filters, b: number): { a: number; b: number } {
  const axisB = makeAxis([b]);
  return {
    a: pointsShown(manifest, axisA, mode, filters),
    b: pointsShown(manifest, axisB, alignedMode(axisB, mode), filters),
  };
}
