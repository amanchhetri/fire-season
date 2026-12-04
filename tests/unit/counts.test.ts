import type { Point } from '../../src/data/codec';
import { categoryOf, type Manifest } from '../../src/data/manifest';
import { buildYear } from '../../src/data/pipeline';
import { slotsInYear, slotToDayIndex } from '../../src/data/time';
import { compareShown, dailySeries, pointsLoaded, pointsShown } from '../../src/state/counts';
import { activeCategories, DEFAULT_FILTERS, type Filters } from '../../src/state/filters';
import { makeAxis, type TimeMode } from '../../src/state/timeline';

// Deterministic pseudo-random points.
let seed = 42;
const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);

const YEARS = [2023, 2024];
const pointsByYear = new Map<number, Point[]>(
  YEARS.map((year) => [
    year,
    Array.from({ length: 1000 }, () => ({
      lon: 70 + rand() * 25,
      lat: 8 + rand() * 25,
      slot: Math.floor(rand() * slotsInYear(year)),
      frp: rand() * 100,
      night: rand() < 0.3,
      type: (rand() < 0.8 ? 0 : 2) as Point['type'],
      confidence: 1 as const,
    })),
  ]),
);
const manifest: Manifest = {
  generatedAt: '',
  source: '',
  years: YEARS.map((y) => buildYear(y, pointsByYear.get(y)!).entry),
};
const axis = makeAxis(YEARS);

function brute(mode: TimeMode, f: Filters): number {
  const cats = activeCategories(f);
  let n = 0;
  for (const year of YEARS) {
    for (const p of pointsByYear.get(year)!) {
      if (!cats.includes(categoryOf(p.night, p.type))) continue;
      const day = axis.offsetOf(year) + slotToDayIndex(p.slot);
      if (mode.mode === 'window' && (day < mode.startDay || day >= mode.startDay + mode.lengthDays)) continue;
      n++;
    }
  }
  return n;
}

describe('counts', () => {
  it('counts loaded points', () => {
    expect(pointsLoaded(manifest, YEARS)).toBe(2000);
    expect(pointsLoaded(manifest, [2024])).toBe(1000);
    expect(pointsLoaded(manifest, [])).toBe(0);
  });

  it('matches a brute-force count in all mode', () => {
    expect(pointsShown(manifest, axis, { mode: 'all' }, DEFAULT_FILTERS)).toBe(2000);
  });

  it('matches a brute-force count for a window across the year boundary', () => {
    const mode: TimeMode = { mode: 'window', startDay: 340, lengthDays: 60 };
    expect(pointsShown(manifest, axis, mode, DEFAULT_FILTERS)).toBe(brute(mode, DEFAULT_FILTERS));
  });

  it('matches a brute-force count for each single category', () => {
    const singles: Filters[] = [
      { ...DEFAULT_FILTERS, showNight: false, showOther: false },
      { ...DEFAULT_FILTERS, showDay: false, showOther: false },
      { ...DEFAULT_FILTERS, showNight: false, showVegetation: false },
      { ...DEFAULT_FILTERS, showDay: false, showVegetation: false },
    ];
    const mode: TimeMode = { mode: 'window', startDay: 100, lengthDays: 400 };
    for (const f of singles) {
      expect(pointsShown(manifest, axis, { mode: 'all' }, f)).toBe(brute({ mode: 'all' }, f));
      expect(pointsShown(manifest, axis, mode, f)).toBe(brute(mode, f));
    }
  });

  it('is 0 with every category off', () => {
    const off = { ...DEFAULT_FILTERS, showDay: false, showNight: false };
    expect(pointsShown(manifest, axis, { mode: 'all' }, off)).toBe(0);
  });

  it('daily series sums to the shown count', () => {
    const s = dailySeries(manifest, axis, DEFAULT_FILTERS);
    expect(s.length).toBe(731);
    expect(s.reduce((a, b) => a + b, 0)).toBe(pointsShown(manifest, axis, { mode: 'all' }, DEFAULT_FILTERS));
  });
});

describe('compareShown', () => {
  const oneYear = (y: number, from: number, to: number) =>
    pointsByYear.get(y)!.filter((p) => slotToDayIndex(p.slot) >= from && slotToDayIndex(p.slot) < to).length;

  it('counts both years over the same days of the year', () => {
    const a = makeAxis([2024]);
    const mode: TimeMode = { mode: 'window', startDay: 280, lengthDays: 30 };
    expect(compareShown(manifest, a, mode, DEFAULT_FILTERS, 2023)).toEqual({ a: oneYear(2024, 280, 310), b: oneYear(2023, 280, 310) });
  });

  it('clamps a window that runs past the shorter year', () => {
    const a = makeAxis([2024]); // 366 days
    const mode: TimeMode = { mode: 'window', startDay: 352, lengthDays: 14 };
    // 2023 has 365 days, so its window slides back to days 351-364.
    expect(compareShown(manifest, a, mode, DEFAULT_FILTERS, 2023).b).toBe(oneYear(2023, 351, 365));
  });

  it('counts whole years in all mode', () => {
    expect(compareShown(manifest, makeAxis([2023]), { mode: 'all' }, DEFAULT_FILTERS, 2024)).toEqual({ a: 1000, b: 1000 });
  });
});

describe('changeText', () => {
  it('says the change plainly, with year A as the subject', async () => {
    const { changeText } = await import('../../src/ui/format');
    const y = { a: 2025, b: 2016 };
    expect(changeText(38, 100, y)).toBe('62% fewer in 2025 than 2016');
    expect(changeText(150, 100, y)).toBe('50% more in 2025 than 2016');
    expect(changeText(100, 100, y)).toBe('About the same in both years');
    expect(changeText(5, 0, y)).toBe('None in 2016');
    expect(changeText(0, 0, y)).toBe('None in either year');
  });
});
