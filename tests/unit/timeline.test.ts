import { slotsInYear } from '../../src/data/time';
import { axisDate, clampWindow, inMonsoon, makeAxis, rebase, slotRanges, step, type TimeMode } from '../../src/state/timeline';

const win = (startDay: number, lengthDays: number): TimeMode => ({ mode: 'window', startDay, lengthDays });

describe('makeAxis', () => {
  it('lays loaded years end to end', () => {
    const axis = makeAxis([2024, 2023]);
    expect(axis.years).toEqual([2023, 2024]);
    expect(axis.totalDays).toBe(731);
    expect(axis.offsetOf(2023)).toBe(0);
    expect(axis.offsetOf(2024)).toBe(365);
  });

  it('puts non-contiguous years directly after each other', () => {
    const axis = makeAxis([2012, 2024]);
    expect(axis.offsetOf(2024)).toBe(366);
    expect(axis.totalDays).toBe(732);
  });
});

describe('slotRanges', () => {
  const axis = makeAxis([2023, 2024]);

  it('draws whole years in all mode', () => {
    const r = slotRanges(axis, { mode: 'all' });
    expect(r.get(2023)).toEqual([0, slotsInYear(2023) - 1]);
    expect(r.get(2024)).toEqual([0, slotsInYear(2024) - 1]);
  });

  it('splits a window across the year boundary', () => {
    const r = slotRanges(axis, win(360, 14));
    expect(r.get(2023)).toEqual([360 * 48, 365 * 48 - 1]);
    expect(r.get(2024)).toEqual([0, 9 * 48 - 1]);
  });

  it('gives null to a year outside the window', () => {
    const r = slotRanges(axis, win(400, 14));
    expect(r.get(2023)).toBeNull();
    expect(r.get(2024)).toEqual([35 * 48, 49 * 48 - 1]);
  });
});

describe('step', () => {
  const axis = makeAxis([2023]);

  it('moves the window', () => {
    expect(step(axis, win(10, 14), 7)).toEqual({ mode: win(17, 14), atEnd: false });
  });

  it('stops at the end without passing it', () => {
    const r = step(axis, win(350, 14), 7);
    expect(r.atEnd).toBe(true);
    expect(r.mode).toEqual(win(351, 14));
    expect(step(axis, r.mode, 7)).toEqual({ mode: win(351, 14), atEnd: true });
  });

  it('does not go before the start', () => {
    expect(step(axis, win(3, 14), -7).mode).toEqual(win(0, 14));
  });
});

describe('clampWindow', () => {
  const axis = makeAxis([2023]);

  it('pulls an overrunning window back inside', () => {
    expect(clampWindow(axis, win(360, 14))).toEqual(win(351, 14));
    expect(clampWindow(axis, win(-5, 14))).toEqual(win(0, 14));
  });

  it('shrinks a window longer than the axis', () => {
    expect(clampWindow(axis, win(0, 500))).toEqual(win(0, 365));
  });

  it('leaves all mode alone', () => {
    expect(clampWindow(axis, { mode: 'all' })).toEqual({ mode: 'all' });
  });
});

describe('rebase', () => {
  it('keeps the window on the same calendar dates when its year is still loaded', () => {
    const prev = makeAxis([2023, 2024]);
    const next = makeAxis([2024]);
    expect(rebase(prev, next, win(365 + 100, 14))).toEqual(win(100, 14));
    expect(rebase(next, prev, win(100, 14))).toEqual(win(465, 14));
  });

  it('clamps into the remaining axis when the window year is removed', () => {
    const prev = makeAxis([2022, 2023, 2024]);
    const next = makeAxis([2022, 2024]);
    const m = rebase(prev, next, win(365 + 200, 14));
    expect(m.mode).toBe('window');
    if (m.mode === 'window') {
      expect(m.startDay).toBeGreaterThanOrEqual(0);
      expect(m.startDay + m.lengthDays).toBeLessThanOrEqual(next.totalDays);
    }
  });

  it('clamps when the last loaded year is removed', () => {
    const prev = makeAxis([2023, 2024]);
    const next = makeAxis([2023]);
    expect(rebase(prev, next, win(700, 14))).toEqual(win(351, 14));
  });

  it('returns all when every year is removed, and keeps all as all', () => {
    expect(rebase(makeAxis([2023]), makeAxis([]), win(10, 14))).toEqual({ mode: 'all' });
    expect(rebase(makeAxis([2023]), makeAxis([2024]), { mode: 'all' })).toEqual({ mode: 'all' });
  });
});

describe('axisDate', () => {
  it('maps an axis day back to a calendar date', () => {
    const axis = makeAxis([2012, 2024]);
    expect(axisDate(axis, 0)).toEqual({ year: 2012, month: 1, day: 1 });
    expect(axisDate(axis, 365)).toEqual({ year: 2012, month: 12, day: 31 });
    expect(axisDate(axis, 366)).toEqual({ year: 2024, month: 1, day: 1 });
    expect(axisDate(axis, 366 + 59.7)).toEqual({ year: 2024, month: 2, day: 29 });
    expect(axisDate(axis, 10_000)).toEqual({ year: 2024, month: 12, day: 31 });
    expect(axisDate(makeAxis([]), 3)).toBeNull();
  });
});

describe('inMonsoon', () => {
  const axis = makeAxis([2023, 2024]);
  it('is true when the middle of the window is in June to September', () => {
    expect(inMonsoon(axis, win(365 + 181, 14))).toBe(true); // early July 2024
    expect(inMonsoon(axis, win(365 + 60, 14))).toBe(false); // March 2024
    expect(inMonsoon(axis, win(148, 14))).toBe(true); // starts 29 May 2023, middle day 5 June
    expect(inMonsoon(axis, win(140, 14))).toBe(false); // starts 21 May, middle day 28 May
    expect(inMonsoon(axis, { mode: 'all' })).toBe(false);
  });
});
