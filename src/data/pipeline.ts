import { encodePoints, inBbox, type Point } from './codec';
import { categoryOf, type YearEntry } from './manifest';
import { daysInYear, slotToDayIndex, toIstSlot } from './time';

export type ParseResult = { byYear: Map<number, Point[]>; dropped: { outsideBbox: number; malformed: number } };

const REQUIRED = ['latitude', 'longitude', 'acq_date', 'acq_time', 'confidence', 'frp', 'daynight', 'type'] as const;
const CONFIDENCE: Record<string, 0 | 1 | 2> = { l: 0, n: 1, h: 2 };

/** Parse one FIRMS CSV (header row required; columns located by name, not position). */
export function parseFirmsCsv(text: string): ParseResult {
  const lines = text.split(/\r?\n/);
  const header = lines[0].split(',').map((h) => h.trim().toLowerCase());
  const col = Object.fromEntries(REQUIRED.map((name) => [name, header.indexOf(name)])) as Record<(typeof REQUIRED)[number], number>;
  const missing = REQUIRED.filter((name) => col[name] < 0);
  if (missing.length) throw new Error(`CSV is missing columns: ${missing.join(', ')}`);

  const byYear = new Map<number, Point[]>();
  const dropped = { outsideBbox: 0, malformed: 0 };

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    const f = line.split(',');
    const lat = parseNumber(f[col.latitude]);
    const lon = parseNumber(f[col.longitude]);
    const time = toIstSlot(f[col.acq_date] ?? '', f[col.acq_time] ?? '');
    const confidence = CONFIDENCE[(f[col.confidence] ?? '').trim().toLowerCase()];
    const dn = (f[col.daynight] ?? '').trim().toUpperCase();
    const type = parseNumber(f[col.type]);
    const frpRaw = (f[col.frp] ?? '').trim();
    const frp = frpRaw === '' ? 0 : Number(frpRaw);

    if (
      lat === null || lon === null || time === null || confidence === undefined ||
      (dn !== 'D' && dn !== 'N') || type === null || !Number.isInteger(type) || type < 0 || type > 3 ||
      !Number.isFinite(frp)
    ) {
      dropped.malformed++;
      continue;
    }
    if (!inBbox(lon, lat)) {
      dropped.outsideBbox++;
      continue;
    }
    const point: Point = { lon, lat, slot: time.slot, frp, night: dn === 'N', type: type as Point['type'], confidence };
    let list = byYear.get(time.year);
    if (!list) byYear.set(time.year, (list = []));
    list.push(point);
  }
  return { byYear, dropped };
}

function parseNumber(s: string | undefined): number | null {
  if (s === undefined) return null;
  const t = s.trim();
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** Sorts by slot (stable), packs, and builds the per-day histograms. */
export function buildYear(year: number, points: Point[]): { bin: Uint8Array; entry: YearEntry } {
  const sorted = [...points].sort((a, b) => a.slot - b.slot);
  const days = daysInYear(year);
  const daily: YearEntry['daily'] = [0, 1, 2, 3].map(() => new Array<number>(days).fill(0)) as YearEntry['daily'];
  for (const p of sorted) daily[categoryOf(p.night, p.type)][slotToDayIndex(p.slot)]++;
  const bin = encodePoints(sorted);
  return { bin, entry: { year, file: `fires-${year}.bin`, points: sorted.length, bytes: bin.length, daily } };
}
