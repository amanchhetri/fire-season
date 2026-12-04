/** Time maths. Every day here is an India Standard Time day (UTC+5:30, no daylight saving). */

export const SLOT_MINUTES = 30;
export const IST_OFFSET_MINUTES = 330;
const SLOTS_PER_DAY = (24 * 60) / SLOT_MINUTES;
const DAY_MS = 86_400_000;

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInYear(year: number): number {
  return isLeapYear(year) ? 366 : 365;
}

export function slotsInYear(year: number): number {
  return daysInYear(year) * SLOTS_PER_DAY;
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^\d{1,4}$/;

/** IST calendar year and slot for a UTC date 'YYYY-MM-DD' and time 'HHMM' (may be 1-4 digits). Null if unparseable. */
export function toIstSlot(acqDate: string, acqTime: string): { year: number; slot: number } | null {
  const d = DATE_RE.exec(acqDate.trim());
  const t = acqTime.trim();
  if (!d || !TIME_RE.test(t)) return null;
  const y = Number(d[1]);
  const mo = Number(d[2]);
  const day = Number(d[3]);
  const padded = t.padStart(4, '0');
  const h = Number(padded.slice(0, 2));
  const mi = Number(padded.slice(2));
  if (h > 23 || mi > 59) return null;
  const utc = Date.UTC(y, mo - 1, day, h, mi);
  const check = new Date(utc);
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== day) return null;

  const ist = new Date(utc + IST_OFFSET_MINUTES * 60_000);
  const year = ist.getUTCFullYear();
  const dayIndex = Math.floor((Date.UTC(year, ist.getUTCMonth(), ist.getUTCDate()) - Date.UTC(year, 0, 1)) / DAY_MS);
  const minutes = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  return { year, slot: dayIndex * SLOTS_PER_DAY + Math.floor(minutes / SLOT_MINUTES) };
}

export function slotToDayIndex(slot: number): number {
  return Math.floor(slot / SLOTS_PER_DAY);
}

export function dayIndexToDate(year: number, dayIndex: number): { month: number; day: number } {
  const d = new Date(Date.UTC(year, 0, 1) + dayIndex * DAY_MS);
  return { month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

export function dateToDayIndex(year: number, month: number, day: number): number {
  return Math.round((Date.UTC(year, month - 1, day) - Date.UTC(year, 0, 1)) / DAY_MS);
}
