import type { YearBuffers } from '../data/decode';
import { activeCategories, intensityNarrowed, type Filters } from './filters';

/** Per year: detections by [category * 256 + intensity byte]. Built once per decoded year, on first use. */
const histograms = new WeakMap<YearBuffers, Uint32Array>();

export function intensityHistogram(b: YearBuffers): Uint32Array {
  let h = histograms.get(b);
  if (h) return h;
  h = new Uint32Array(4 * 256);
  for (let i = 0; i < b.length; i++) h[b.categories[i] * 256 + b.filterValues[2 * i + 1]]++;
  histograms.set(b, h);
  return h;
}

/**
 * Share of the detections in the active categories whose intensity lies in
 * the filter's range, across the loaded years. 1 when the range is not narrowed.
 */
export function intensityShare(buffers: YearBuffers[], filters: Filters): number {
  if (!intensityNarrowed(filters)) return 1;
  const [lo, hi] = filters.intensity;
  let inRange = 0;
  let total = 0;
  for (const b of buffers) {
    const h = intensityHistogram(b);
    for (const c of activeCategories(filters)) {
      for (let byte = 0; byte < 256; byte++) {
        const n = h[c * 256 + byte];
        total += n;
        if (byte >= lo && byte <= hi) inRange += n;
      }
    }
  }
  return total === 0 ? 1 : inRange / total;
}

/**
 * Detections the map actually draws, estimated for the density opacity: the
 * manifest's shown count (time and category) scaled by the intensity share.
 */
export function drawnEstimate(shown: number, buffers: YearBuffers[], filters: Filters): number {
  return shown * intensityShare(buffers, filters);
}
