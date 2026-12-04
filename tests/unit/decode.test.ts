import { encodeIntensity, encodePoints, packFlags, type Point } from '../../src/data/codec';
import { decodeYear } from '../../src/data/decode';
import { categoryOf } from '../../src/data/manifest';

const points: Point[] = [
  { lon: 75.8, lat: 30.5, slot: 10, frp: 5.4, night: false, type: 0, confidence: 1 },
  { lon: 81.6, lat: 21.2, slot: 20, frp: 120, night: true, type: 0, confidence: 2 },
  { lon: 86.2, lat: 22.8, slot: 30, frp: 40, night: true, type: 2, confidence: 0 },
  { lon: 88.1, lat: 23.5, slot: 17000, frp: 0, night: false, type: 3, confidence: 1 },
];
const bin = encodePoints(points);
const ab = () => bin.slice().buffer;

describe('decodeYear', () => {
  it('decodes positions (lon, lat, slot as height), filter values, categories and flags', () => {
    const b = decodeYear(2023, ab(), points.length);
    expect(b.year).toBe(2023);
    expect(b.length).toBe(4);
    points.forEach((p, i) => {
      expect(Math.abs(b.positions[3 * i] - p.lon)).toBeLessThan(0.0005);
      expect(Math.abs(b.positions[3 * i + 1] - p.lat)).toBeLessThan(0.0005);
      expect(b.positions[3 * i + 2]).toBe(p.slot);
      expect(b.filterValues[2 * i]).toBe(p.slot);
      expect(b.filterValues[2 * i + 1]).toBe(encodeIntensity(p.frp));
      expect(b.categories[i]).toBe(categoryOf(p.night, p.type));
      expect(b.flags[i]).toBe(packFlags(p.night, p.type, p.confidence));
    });
  });

  it('rejects a length that is not a multiple of 8', () => {
    expect(() => decodeYear(2023, new ArrayBuffer(15), 2)).toThrow(RangeError);
  });

  it('rejects a point count that does not match the manifest', () => {
    expect(() => decodeYear(2023, ab(), 5)).toThrow(RangeError);
    expect(() => decodeYear(2023, bin.slice(0, 24).buffer, 4)).toThrow(RangeError);
  });
});
