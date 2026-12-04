import { heightLabels, heightMatrix, towerMeters, TOWER_METERS, viewSpan } from '../../src/map/height';
import { makeAxis } from '../../src/state/timeline';

const axis = makeAxis([2023, 2024]); // 365 + 366 days
const z = (m: number[], slot: number) => m[10] * slot + m[14];
const lifted = { lifted: true, aligned: false };

describe('viewSpan', () => {
  it('is the whole axis in all mode and the window otherwise', () => {
    expect(viewSpan(axis, { mode: 'all' })).toEqual({ startDay: 0, lengthDays: 731 });
    expect(viewSpan(axis, { mode: 'window', startDay: 300, lengthDays: 60 })).toEqual({ startDay: 300, lengthDays: 60 });
  });
});

describe('towerMeters', () => {
  it('keeps the tower the same height on screen at every zoom', () => {
    expect(towerMeters(4.4)).toBe(TOWER_METERS);
    expect(towerMeters(6.4)).toBeCloseTo(TOWER_METERS / 4);
  });
});

describe('heightMatrix', () => {
  it('stacks the whole axis from the ground to the top of the tower', () => {
    const span = { startDay: 0, lengthDays: 731 };
    const m23 = heightMatrix(axis, 2023, lifted, span, 1000);
    const m24 = heightMatrix(axis, 2024, lifted, span, 1000);
    expect(z(m23, 0)).toBe(0);
    expect(z(m24, 0)).toBeCloseTo((365 / 731) * 1000);
    expect(z(m24, 366 * 48)).toBeCloseTo(1000);
  });

  it('puts a window first day on the ground and its last at the top', () => {
    const span = { startDay: 365 + 280, lengthDays: 30 }; // 2024, days 280 to 310
    const m = heightMatrix(axis, 2024, lifted, span, 1000);
    expect(z(m, 280 * 48)).toBeCloseTo(0);
    expect(z(m, 310 * 48)).toBeCloseTo(1000);
  });

  it('keeps x and y untouched', () => {
    const m = heightMatrix(axis, 2024, lifted, { startDay: 0, lengthDays: 731 }, 1000);
    expect([m[0], m[5], m[15], m[12], m[13]]).toEqual([1, 1, 1, 0, 0]);
  });

  it('puts every year on year A days when comparing', () => {
    const one = makeAxis([2016]);
    const span = { startDay: 274, lengthDays: 61 };
    const a = heightMatrix(one, 2016, { lifted: true, aligned: true }, span, 1000);
    const b = heightMatrix(one, 2024, { lifted: true, aligned: true }, span, 1000);
    expect(a).toEqual(b);
    expect(z(a, 274 * 48)).toBeCloseTo(0);
  });

  it('flattens to a sub-centimetre height when not lifted', () => {
    const m = heightMatrix(axis, 2024, { lifted: false, aligned: false }, { startDay: 0, lengthDays: 731 }, 1000);
    expect(z(m, 17_567)).toBeLessThan(0.02);
    expect(m[14]).toBe(0);
  });
});

describe('heightLabels', () => {
  it('labels each year at its start across the whole axis', () => {
    const labels = heightLabels(axis, false, { startDay: 0, lengthDays: 731 }, 1000);
    expect(labels.map((l) => l.text)).toEqual(['2023', '2024']);
    expect(labels[1].z).toBeCloseTo((365 / 731) * 1000);
  });

  it('labels quarter months when comparing whole years', () => {
    const one = makeAxis([2016]);
    const labels = heightLabels(one, true, { startDay: 0, lengthDays: 366 }, 1000);
    expect(labels.map((l) => l.text)).toEqual(['Jan', 'Apr', 'Jul', 'Oct', 'Dec 31']);
    expect(labels[labels.length - 1].z).toBeCloseTo(1000);
  });

  it('labels a window by its first and last day', () => {
    const labels = heightLabels(axis, false, { startDay: 365 + 274, lengthDays: 61 }, 1000);
    expect(labels).toEqual([
      { text: '1 Oct 2024', z: 0 },
      { text: '30 Nov 2024', z: 1000 },
    ]);
  });

  it('returns no labels on an empty axis', () => {
    expect(heightLabels(makeAxis([]), false, { startDay: 0, lengthDays: 0 }, 1000)).toEqual([]);
  });
});
