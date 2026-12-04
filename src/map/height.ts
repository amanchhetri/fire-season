import { dateToDayIndex } from '../data/time';
import { axisDate, type Axis, type TimeMode } from '../state/timeline';
import { MONTHS } from './hover';

const SLOTS_PER_DAY = 48;

/** Height of the time tower at the opening zoom (4.4). */
export const TOWER_METERS = 700_000;

/**
 * Scale for the slot (stored as each point's z) when the map is flat. Not zero,
 * so the matrix stays invertible; at most 17,568 slots × 1e-6 m, under 2 cm.
 */
const FLAT_SCALE = 1e-6;

/** lifted: time is drawn as height. aligned: every year shares year A's days (comparing two years). */
export type HeightMode = { lifted: boolean; aligned: boolean };

/** The stretch of the axis the tower spans, in axis days: the window, or the whole axis. */
export type Span = { startDay: number; lengthDays: number };

export function viewSpan(axis: Axis, mode: TimeMode): Span {
  return mode.mode === 'window' ? { startDay: mode.startDay, lengthDays: mode.lengthDays } : { startDay: 0, lengthDays: axis.totalDays };
}

/** Tower height in metres for a zoom, so it stands the same height on screen however far in the visitor is. */
export function towerMeters(zoom: number): number {
  return TOWER_METERS * 2 ** (4.4 - zoom);
}

/**
 * Column-major 4×4 model matrix for one year's layer. z (the slot) is scaled
 * so the span's first day sits on the ground and its last at the top of the
 * tower; when aligned, every year is placed on year A's days. x and y
 * (longitude and latitude) pass through.
 */
export function heightMatrix(axis: Axis, year: number, mode: HeightMode, span: Span, tower: number): number[] {
  if (!mode.lifted || span.lengthDays <= 0) return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, FLAT_SCALE, 0, 0, 0, 0, 1];
  const perSlot = tower / (span.lengthDays * SLOTS_PER_DAY);
  const yearStart = mode.aligned ? 0 : Math.max(0, axis.offsetOf(year));
  const offset = (yearStart - span.startDay) * SLOTS_PER_DAY * perSlot;
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, perSlot, 0, 0, 0, offset, 1];
}

export type HeightLabel = { text: string; z: number };

const dateText = (axis: Axis, day: number) => {
  const d = axisDate(axis, day);
  return d ? `${d.day} ${MONTHS[d.month - 1]} ${d.year}` : '';
};

/**
 * Labels up the side of the tower: each year's start across the whole axis,
 * quarter months when comparing whole years, or a window's first and last day.
 */
export function heightLabels(axis: Axis, aligned: boolean, span: Span, tower: number): HeightLabel[] {
  if (axis.totalDays === 0 || span.lengthDays <= 0) return [];
  const zOf = (day: number) => ((day - span.startDay) / span.lengthDays) * tower;
  if (span.startDay > 0 || span.lengthDays < axis.totalDays) {
    return [
      { text: dateText(axis, span.startDay), z: 0 },
      { text: dateText(axis, span.startDay + span.lengthDays - 1), z: tower },
    ];
  }
  if (aligned) {
    const year = axis.years[0];
    const quarters = (['Jan', 'Apr', 'Jul', 'Oct'] as const).map((text, i) => ({ text, z: zOf(dateToDayIndex(year, i * 3 + 1, 1)) }));
    return [...quarters, { text: 'Dec 31', z: tower }];
  }
  return axis.years.map((year) => ({ text: String(year), z: zOf(axis.offsetOf(year)) }));
}
