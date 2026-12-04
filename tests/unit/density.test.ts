import type { YearBuffers } from '../../src/data/decode';
import { drawnEstimate, intensityHistogram, intensityShare } from '../../src/state/density';
import { DEFAULT_FILTERS } from '../../src/state/filters';
import { opacityFor } from '../../src/map/layers';

/** Points as [category, intensity byte]. */
function year(points: Array<[number, number]>): YearBuffers {
  const n = points.length;
  return {
    year: 2024,
    length: n,
    positions: new Float32Array(n * 3),
    filterValues: new Float32Array(points.flatMap(([, b], i) => [i, b])),
    categories: new Uint8Array(points.map(([c]) => c)),
    flags: new Uint8Array(n),
  };
}

describe('intensity share', () => {
  const a = year([
    [0, 10],
    [0, 10],
    [0, 200],
    [1, 250],
  ]);
  const b = year([
    [2, 10],
    [3, 220],
  ]);

  it('counts each year once by category and byte', () => {
    const h = intensityHistogram(a);
    expect(h[0 * 256 + 10]).toBe(2);
    expect(h[1 * 256 + 250]).toBe(1);
    expect(intensityHistogram(a)).toBe(h);
  });

  it('is 1 when intensity is not narrowed', () => {
    expect(intensityShare([a, b], DEFAULT_FILTERS)).toBe(1);
  });

  it('is the share in range across years and active categories', () => {
    const f = { ...DEFAULT_FILTERS, intensity: [200, 255] as [number, number] };
    expect(intensityShare([a, b], f)).toBeCloseTo(3 / 6);
    expect(intensityShare([a, b], { ...f, showNight: false })).toBeCloseTo(1 / 4); // categories 0 and 2 only
    expect(drawnEstimate(1000, [a, b], f)).toBeCloseTo(500);
  });

  it('makes a narrowed range draw brighter than the full range', () => {
    const f = { ...DEFAULT_FILTERS, intensity: [200, 255] as [number, number] };
    const full = opacityFor(4.4, drawnEstimate(1_200_000, [a, b], DEFAULT_FILTERS));
    const big = opacityFor(4.4, drawnEstimate(1_200_000, [a, b], { ...f, intensity: [250, 255] }));
    expect(big).toBeGreaterThan(full * 3);
  });
});
