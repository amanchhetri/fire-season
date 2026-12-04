import type { YearBuffers } from '../../src/data/decode';
import { FireFilterExtension, fireLayerProps, opacityFor, rampColor } from '../../src/map/layers';
import { activeCategories, DEFAULT_FILTERS, type Filters } from '../../src/state/filters';

const buffers: YearBuffers = {
  year: 2023,
  length: 3,
  positions: new Float32Array([75, 30, 80, 20, 85, 25]),
  filterValues: new Float32Array([10, 5, 20, 100, 30, 250]),
  categories: new Uint8Array([0, 1, 3]),
  flags: new Uint8Array([0, 1, 7]),
};

type Attr = { value: ArrayLike<number>; size: number };
type Props = {
  data: { length: number; attributes: Record<string, Attr> };
  filterRange: [[number, number], [number, number]];
  filterCategories: number[];
  visible: boolean;
};
const props = (slot: [number, number] | null, f: Filters = DEFAULT_FILTERS) => fireLayerProps(buffers, slot, f) as Props;

describe('fireLayerProps', () => {
  it('feeds binary attributes of the right sizes', () => {
    const p = props([0, 100]);
    expect(p.data.length).toBe(3);
    expect(p.data.attributes.getPosition).toMatchObject({ value: buffers.positions, size: 2 });
    expect(p.data.attributes.getFilterValue).toMatchObject({ value: buffers.filterValues, size: 2 });
    expect(p.data.attributes.getFilterCategory).toMatchObject({ value: buffers.categories, size: 1 });
  });

  it('sets the filter range and categories', () => {
    const f: Filters = { ...DEFAULT_FILTERS, intensity: [10, 200], showNight: false };
    const p = props([48, 96], f);
    expect(p.filterRange).toEqual([[48, 96], [10, 200]]);
    expect(p.filterCategories).toEqual(activeCategories(f));
    expect(p.visible).toBe(true);
  });

  it('hides the layer outside the window or with no category', () => {
    expect(props(null).visible).toBe(false);
    expect(props([0, 10], { ...DEFAULT_FILTERS, showDay: false, showNight: false }).visible).toBe(false);
  });

  it('reuses the same typed arrays when only filters change', () => {
    const a = props([0, 100]);
    const b = props([5, 50], { ...DEFAULT_FILTERS, intensity: [3, 9], showOther: false });
    for (const k of Object.keys(a.data.attributes)) {
      expect(b.data.attributes[k].value).toBe(a.data.attributes[k].value);
    }
    expect(b.data).toBe(a.data);
  });
});

describe('activeCategories', () => {
  it('maps toggles to categories', () => {
    expect(activeCategories(DEFAULT_FILTERS)).toEqual([0, 1, 2, 3]);
    expect(activeCategories({ ...DEFAULT_FILTERS, showNight: false, showOther: false })).toEqual([0]);
    expect(activeCategories({ ...DEFAULT_FILTERS, showDay: false, showVegetation: false })).toEqual([3]);
    expect(activeCategories({ ...DEFAULT_FILTERS, showDay: false, showNight: false, showVegetation: false, showOther: false })).toEqual([]);
  });
});

describe('FireFilterExtension', () => {
  it('uses category values as bit indices, whatever order categories are first seen in', () => {
    const ext = new FireFilterExtension();
    const key = (ext as unknown as { _getCategoryKey(c: number, ch: number): number })._getCategoryKey;
    expect([3, 1, 0, 2].map((c) => key.call({ state: { categoryMap: [{}] } }, c, 0))).toEqual([3, 1, 0, 2]);
  });
});

describe('ember ramp and density opacity', () => {
  it('keeps blue low so stacked points glow orange rather than white', () => {
    for (const b of [0, 21, 110, 180]) {
      const [r, , bl] = rampColor(b);
      expect(bl).toBeLessThan(r / 8);
    }
  });

  it('draws sparse views at full strength and dense ones fainter', () => {
    expect(opacityFor(6.5, 65_000)).toBe(1); // a zoomed-in season
    expect(opacityFor(4.4, 40_000)).toBe(1); // a two-week window over the whole country
    expect(opacityFor(4.4, 1_200_000)).toBeLessThan(0.2); // two whole years over the whole country
    expect(opacityFor(4.4, 8_000_000)).toBeGreaterThan(0); // never vanishes
    expect(opacityFor(4.4, 0)).toBe(1);
  });
});
