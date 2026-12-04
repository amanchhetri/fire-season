import { decodeIntensity, unpackFlags } from '../data/codec';
import type { YearBuffers } from '../data/decode';
import { dayIndexToDate, SLOT_MINUTES, slotToDayIndex } from '../data/time';

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const TYPES = ['Presumed vegetation fire', 'Active volcano', 'Static land source (industry)', 'Offshore'];
const CONFIDENCE = ['Low', 'Nominal', 'High'];

const hhmm = (minutes: number) =>
  `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

export function formatMw(mw: number): string {
  if (mw < 0.1) return 'under 0.1 MW';
  if (mw < 10) return `${mw.toFixed(1)} MW`;
  return `${Math.round(mw).toLocaleString('en-IN')} MW`;
}

export type PointDescription = { date: string; time: string; intensity: string; type: string; confidence: string; pass: string };

/** Hover text for one detection, read from the decoded buffers. */
export function describePoint(buffers: YearBuffers, index: number): PointDescription {
  const slot = buffers.filterValues[2 * index];
  const byte = buffers.filterValues[2 * index + 1];
  const { night, type, confidence } = unpackFlags(buffers.flags[index]);
  const { month, day } = dayIndexToDate(buffers.year, slotToDayIndex(slot));
  const start = (slot % 48) * SLOT_MINUTES;
  return {
    date: `${day} ${MONTHS[month - 1]} ${buffers.year}`,
    time: `${hhmm(start)}–${hhmm(start + SLOT_MINUTES)} IST`,
    intensity: byte === 0 ? 'under 0.1 MW' : formatMw(decodeIntensity(byte)),
    type: TYPES[type],
    confidence: CONFIDENCE[confidence],
    pass: night ? 'Night' : 'Day',
  };
}
