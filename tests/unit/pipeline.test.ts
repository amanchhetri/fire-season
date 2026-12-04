import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { daysInYear } from '../../src/data/time';
import { buildYear, parseFirmsCsv } from '../../src/data/pipeline';
import { categoryOf } from '../../src/data/manifest';

const csv = readFileSync(resolve('tests/fixtures/sample.csv'), 'utf8');

describe('parseFirmsCsv', () => {
  it('drops exactly one outside-bbox row and one malformed row', () => {
    const { dropped } = parseFirmsCsv(csv);
    expect(dropped).toEqual({ outsideBbox: 1, malformed: 1 });
  });

  it('keeps the rest, with empty frp as 0', () => {
    const { byYear } = parseFirmsCsv(csv);
    const all = [...byYear.values()].flat();
    expect(all).toHaveLength(10);
    expect(all.some((p) => p.frp === 0)).toBe(true);
  });

  it('files 31 December 23:45 UTC under the next year', () => {
    const { byYear } = parseFirmsCsv(csv);
    expect(byYear.get(2024)).toHaveLength(1);
    expect(byYear.get(2024)![0].slot).toBe(10);
    expect(byYear.get(2023)).toHaveLength(9);
  });

  it('reads night, type and confidence', () => {
    const pts = parseFirmsCsv(csv).byYear.get(2023)!;
    const industry = pts.find((p) => p.type === 2)!;
    expect(industry.night).toBe(true);
    expect(industry.confidence).toBe(0);
    expect(pts.filter((p) => p.confidence === 2)).toHaveLength(3);
    expect(pts.filter((p) => p.type === 3)).toHaveLength(1);
  });

  it('locates columns by name, not position', () => {
    const lines = csv.trim().split('\n').map((l) => l.split(','));
    const order = lines[0].map((_, i) => i).reverse();
    const shuffled = lines.map((cols) => order.map((i) => cols[i]).join(',')).join('\n');
    const a = parseFirmsCsv(csv);
    const b = parseFirmsCsv(shuffled);
    expect(b.dropped).toEqual(a.dropped);
    expect([...b.byYear.entries()]).toEqual([...a.byYear.entries()]);
  });

  it('handles CRLF line endings', () => {
    const a = parseFirmsCsv(csv);
    const b = parseFirmsCsv(csv.replace(/\n/g, '\r\n'));
    expect([...b.byYear.entries()]).toEqual([...a.byYear.entries()]);
  });
});

describe('buildYear', () => {
  const pts = parseFirmsCsv(csv).byYear.get(2023)!;
  const { bin, entry } = buildYear(2023, pts);

  it('sorts by slot and writes 8 bytes per point', () => {
    expect(bin.length).toBe(8 * entry.points);
    expect(entry.points).toBe(9);
    expect(entry.bytes).toBe(bin.length);
    expect(entry.file).toBe('fires-2023.bin');
    const view = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
    for (let i = 1; i < entry.points; i++) {
      expect(view.getUint16(i * 8 + 4, true)).toBeGreaterThanOrEqual(view.getUint16((i - 1) * 8 + 4, true));
    }
  });

  it('has daily histograms of the right length that sum to the point count', () => {
    expect(entry.daily).toHaveLength(4);
    let sum = 0;
    for (const d of entry.daily) {
      expect(d).toHaveLength(daysInYear(2023));
      sum += d.reduce((a, b) => a + b, 0);
    }
    expect(sum).toBe(entry.points);
  });

  it('puts each point in its category', () => {
    const expected = [0, 0, 0, 0];
    for (const p of pts) expected[categoryOf(p.night, p.type)]++;
    expect(entry.daily.map((d) => d.reduce((a, b) => a + b, 0))).toEqual(expected);
  });
});

describe('categoryOf', () => {
  it('maps vegetation and other by day and night', () => {
    expect(categoryOf(false, 0)).toBe(0);
    expect(categoryOf(true, 0)).toBe(1);
    expect(categoryOf(false, 2)).toBe(2);
    expect(categoryOf(true, 3)).toBe(3);
    expect(categoryOf(true, 1)).toBe(3);
  });
});
