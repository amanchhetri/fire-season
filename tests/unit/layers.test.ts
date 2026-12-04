import { encodeIntensity } from '../../src/data/codec';
import type { YearBuffers } from '../../src/data/decode';
import { coolColor, effectiveAlpha, FireFilterExtension, fireLayerProps, MIN_POINT_ALPHA, opacityFor, rampColor } from '../../src/map/layers';
import { activeCategories, DEFAULT_FILTERS, type Filters } from '../../src/state/filters';

const buffers: YearBuffers = {
  year: 2023,
  length: 3,
  positions: new Float32Array([75, 30, 10, 80, 20, 20, 85, 25, 30]),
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
    expect(p.data.attributes.getPosition).toMatchObject({ value: buffers.positions, size: 3 });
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

  it('colours the compared year with the cool ramp, sharing positions and filter values', () => {
    const ember = props([0, 100]);
    const cool = fireLayerProps(buffers, [0, 100], DEFAULT_FILTERS, { palette: 'cool' }) as Props;
    expect(cool.data).not.toBe(ember.data);
    expect(cool.data.attributes.getPosition.value).toBe(ember.data.attributes.getPosition.value);
    const c = cool.data.attributes.getFillColor.value;
    expect(Array.from(c).slice(0, 4)).toEqual(coolColor(5));
  });

  it('passes the height matrix through', () => {
    const m = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 2, 0, 0, 0, 7, 1];
    expect((fireLayerProps(buffers, [0, 100], DEFAULT_FILTERS, { modelMatrix: m }) as { modelMatrix: number[] }).modelMatrix).toBe(m);
  });
});

describe('cool ramp', () => {
  it('is blue-led with little red, so where it overlaps the ember ramp the sum turns white', () => {
    for (const b of [0, 21, 120, 255]) {
      const [r, , bl] = coolColor(b);
      expect(bl).toBeGreaterThan(r);
      expect(r).toBeLessThan(80);
    }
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
  it('has no blue up to byte 180, so stacked points climb to gold rather than white', () => {
    for (let b = 0; b <= 180; b++) expect(rampColor(b)[2]).toBe(0);
  });

  it('keeps a lone 1 MW detection visible at country scale, even with every year loaded', () => {
    const ONE_MW = encodeIntensity(1);
    const red = rampColor(ONE_MW)[0];
    const COUNTRY_ZOOM = 4.4; // the opening camera at 1440 by 900
    for (const shown of [1_198_621, 8_222_840]) {
      // At least +30 on the red channel over the #05070c map background.
      expect(effectiveAlpha(ONE_MW, opacityFor(COUNTRY_ZOOM, shown)) * red).toBeGreaterThanOrEqual(30);
    }
    expect(effectiveAlpha(ONE_MW, 0.04)).toBe(MIN_POINT_ALPHA);
  });

  it('draws sparse views at full strength and dense ones fainter', () => {
    expect(opacityFor(6.5, 65_000)).toBe(1); // a zoomed-in season
    expect(opacityFor(4.4, 40_000)).toBe(1); // a two-week window over the whole country
    expect(opacityFor(4.4, 1_200_000)).toBeLessThan(0.2); // two whole years over the whole country
    expect(opacityFor(4.4, 8_000_000)).toBeGreaterThan(0); // never vanishes
    expect(opacityFor(4.4, 0)).toBe(1);
  });
});

describe('rampGradient', () => {
  it('draws each ramp as a CSS gradient through its own colours, fully opaque', async () => {
    const { rampGradient } = await import('../../src/map/layers');
    const ember = rampGradient('ember');
    expect(ember.startsWith('linear-gradient(90deg, ')).toBe(true);
    const [r, g, b] = rampColor(0);
    expect(ember).toContain(`rgb(${r}, ${g}, ${b}) 0%`);
    const [r2, g2, b2] = rampColor(255);
    expect(ember).toContain(`rgb(${r2}, ${g2}, ${b2}) 100%`);
    const [cr, cg, cb] = coolColor(255);
    expect(rampGradient('cool')).toContain(`rgb(${cr}, ${cg}, ${cb}) 100%`);
  });
});
