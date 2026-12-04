import {
  BBOX,
  BYTES_PER_POINT,
  decodeIntensity,
  decodePoint,
  encodeIntensity,
  encodePoints,
  inBbox,
  packFlags,
  unpackFlags,
  type Point,
} from '../../src/data/codec';

const base: Omit<Point, 'lon' | 'lat'> = { slot: 1234, frp: 12, night: true, type: 2, confidence: 1 };

describe('encodePoints / decodePoint', () => {
  const corners: Array<[number, number]> = [
    [BBOX.west, BBOX.south],
    [BBOX.west, BBOX.north],
    [BBOX.east, BBOX.south],
    [BBOX.east, BBOX.north],
    [(BBOX.west + BBOX.east) / 2, (BBOX.south + BBOX.north) / 2],
    [77.2091, 28.6139],
  ];

  it('round-trips position within 0.0005 degrees and slot and flags exactly', () => {
    const points: Point[] = corners.map(([lon, lat], i) => ({ ...base, lon, lat, slot: i * 1000, type: (i % 4) as Point['type'] }));
    const bin = encodePoints(points);
    expect(bin.length).toBe(BYTES_PER_POINT * points.length);
    const view = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
    points.forEach((p, i) => {
      const d = decodePoint(view, i);
      expect(Math.abs(d.lon - p.lon)).toBeLessThan(0.0005);
      expect(Math.abs(d.lat - p.lat)).toBeLessThan(0.0005);
      expect(d.slot).toBe(p.slot);
      expect(d.night).toBe(p.night);
      expect(d.type).toBe(p.type);
      expect(d.confidence).toBe(p.confidence);
    });
  });

  it('writes 8 bytes per point', () => {
    expect(encodePoints([]).length).toBe(0);
    expect(encodePoints([{ ...base, lon: 80, lat: 20 }, { ...base, lon: 81, lat: 21 }]).length).toBe(16);
  });
});

describe('intensity', () => {
  it('round-trips within 6 %', () => {
    for (const x of [0.5, 3, 50, 800, 4000]) {
      const back = decodeIntensity(encodeIntensity(x));
      expect(Math.abs(back - x) / x).toBeLessThan(0.06);
    }
  });

  it('clamps', () => {
    expect(encodeIntensity(0)).toBe(0);
    expect(encodeIntensity(-5)).toBe(0);
    expect(encodeIntensity(1e6)).toBe(255);
  });
});

describe('flags', () => {
  it('round-trips every combination', () => {
    for (const night of [false, true])
      for (const type of [0, 1, 2, 3] as const)
        for (const confidence of [0, 1, 2] as const) {
          const b = packFlags(night, type, confidence);
          expect(b).toBeGreaterThanOrEqual(0);
          expect(b).toBeLessThan(256);
          expect(unpackFlags(b)).toEqual({ night, type, confidence });
        }
  });
});

describe('inBbox', () => {
  it('accepts the edges and rejects just outside each', () => {
    expect(inBbox(68, 6)).toBe(true);
    expect(inBbox(98, 38)).toBe(true);
    expect(inBbox(67.999, 20)).toBe(false);
    expect(inBbox(98.001, 20)).toBe(false);
    expect(inBbox(80, 5.999)).toBe(false);
    expect(inBbox(80, 38.001)).toBe(false);
  });
});
