import { dayIndexToDate, daysInYear, slotsInYear } from '../data/time';
import type { YearSlotRange } from '../map/layers';

const SLOTS_PER_DAY = 48;

/** The axis is the loaded years in ascending order, laid end to end, in IST days. */
export type Axis = { years: number[]; totalDays: number; offsetOf(year: number): number };

export function makeAxis(loadedYears: number[]): Axis {
  const years = [...new Set(loadedYears)].sort((a, b) => a - b);
  const offsets = new Map<number, number>();
  let total = 0;
  for (const y of years) {
    offsets.set(y, total);
    total += daysInYear(y);
  }
  return { years, totalDays: total, offsetOf: (year) => offsets.get(year) ?? -1 };
}

/** Days on the axis. startDay may be fractional while playing. */
export type TimeMode = { mode: 'all' } | { mode: 'window'; startDay: number; lengthDays: number };

export function clampWindow(axis: Axis, w: TimeMode): TimeMode {
  if (w.mode === 'all') return w;
  if (axis.totalDays === 0) return { mode: 'all' };
  const lengthDays = Math.min(Math.max(1, w.lengthDays), axis.totalDays);
  const startDay = Math.min(Math.max(0, w.startDay), axis.totalDays - lengthDays);
  return { mode: 'window', startDay, lengthDays };
}

/**
 * Year A's window carried onto another single-year axis (year B when
 * comparing): the same days of the year, slid back if it runs past B's end.
 */
export function alignedMode(axisB: Axis, mode: TimeMode): TimeMode {
  return clampWindow(axisB, mode);
}

/** The slot range each loaded year should draw for this mode. */
export function slotRanges(axis: Axis, mode: TimeMode): Map<number, YearSlotRange> {
  const out = new Map<number, YearSlotRange>();
  for (const year of axis.years) {
    if (mode.mode === 'all') {
      out.set(year, [0, slotsInYear(year) - 1]);
      continue;
    }
    const off = axis.offsetOf(year);
    const from = Math.max(0, Math.floor((mode.startDay - off) * SLOTS_PER_DAY));
    const to = Math.min(slotsInYear(year), Math.floor((mode.startDay + mode.lengthDays - off) * SLOTS_PER_DAY));
    out.set(year, from < to ? [from, to - 1] : null);
  }
  return out;
}

export function step(axis: Axis, mode: TimeMode, days: number): { mode: TimeMode; atEnd: boolean } {
  if (mode.mode === 'all') return { mode, atEnd: true };
  const last = axis.totalDays - mode.lengthDays;
  const next = clampWindow(axis, { ...mode, startDay: mode.startDay + days });
  return { mode: next, atEnd: next.mode === 'window' && next.startDay >= last };
}

/**
 * When the set of loaded years changes: keep the window on the same calendar
 * dates if its year is still loaded, else clamp; 'all' stays 'all'.
 * `clamped` is true when the window could not keep its dates.
 */
export function rebaseInfo(prev: Axis, next: Axis, mode: TimeMode): { mode: TimeMode; clamped: boolean } {
  if (mode.mode === 'all') return { mode, clamped: false };
  if (next.totalDays === 0) return { mode: { mode: 'all' }, clamped: true };

  const year = prev.years.find((y) => mode.startDay >= prev.offsetOf(y) && mode.startDay < prev.offsetOf(y) + daysInYear(y));
  let start: number;
  let kept = false;
  if (year !== undefined && next.offsetOf(year) >= 0) {
    start = next.offsetOf(year) + (mode.startDay - prev.offsetOf(year));
    kept = true;
  } else {
    // Where the missing year would have sat on the new axis.
    const ref = year ?? prev.years[prev.years.length - 1];
    start = next.years.filter((y) => y < ref).reduce((n, y) => n + daysInYear(y), 0);
  }
  const clampedMode = clampWindow(next, { mode: 'window', startDay: start, lengthDays: mode.lengthDays });
  const moved = clampedMode.mode !== 'window' || clampedMode.startDay !== start || clampedMode.lengthDays !== mode.lengthDays;
  return { mode: clampedMode, clamped: !kept || moved };
}

export function rebase(prev: Axis, next: Axis, mode: TimeMode): TimeMode {
  return rebaseInfo(prev, next, mode).mode;
}

/** The calendar date of an axis day (clamped to the axis), or null on an empty axis. */
export function axisDate(axis: Axis, day: number): { year: number; month: number; day: number } | null {
  if (axis.totalDays === 0) return null;
  const d = Math.min(Math.max(0, Math.floor(day)), axis.totalDays - 1);
  for (const year of axis.years) {
    const off = axis.offsetOf(year);
    if (d < off + daysInYear(year)) return { year, ...dayIndexToDate(year, d - off) };
  }
  return null;
}

/**
 * True when the window's middle day falls in June to September, when monsoon
 * cloud hides most burning from the satellite.
 */
export function inMonsoon(axis: Axis, mode: TimeMode): boolean {
  if (mode.mode !== 'window') return false;
  const d = axisDate(axis, mode.startDay + mode.lengthDays / 2);
  return d !== null && d.month >= 6 && d.month <= 9;
}
