/**
 * The packed point: 8 bytes, little-endian.
 * uint16 lon, uint16 lat (quantised over BBOX), uint16 slot, uint8 intensity, uint8 flags.
 * Flags: bit 0 night; bits 1-2 type; bits 3-4 confidence.
 */

export const BYTES_PER_POINT = 8;
export const BBOX = { west: 68, east: 98, south: 6, north: 38 } as const;

export type Point = {
  lon: number;
  lat: number;
  slot: number;
  frp: number;
  night: boolean;
  type: 0 | 1 | 2 | 3;
  confidence: 0 | 1 | 2;
};

const Q = 65535;
const FRP_MAX = 5000;
const LOG_MAX = Math.log10(1 + FRP_MAX);

export function inBbox(lon: number, lat: number): boolean {
  return lon >= BBOX.west && lon <= BBOX.east && lat >= BBOX.south && lat <= BBOX.north;
}

export function encodeIntensity(frpMw: number): number {
  if (!(frpMw > 0)) return 0;
  return Math.min(255, Math.round((255 * Math.log10(1 + frpMw)) / LOG_MAX));
}

export function decodeIntensity(byte: number): number {
  return 10 ** ((byte / 255) * LOG_MAX) - 1;
}

export function packFlags(night: boolean, type: number, confidence: number): number {
  return (night ? 1 : 0) | ((type & 3) << 1) | ((confidence & 3) << 3);
}

export function unpackFlags(byte: number): { night: boolean; type: 0 | 1 | 2 | 3; confidence: 0 | 1 | 2 } {
  return {
    night: (byte & 1) === 1,
    type: ((byte >> 1) & 3) as 0 | 1 | 2 | 3,
    confidence: Math.min(2, (byte >> 3) & 3) as 0 | 1 | 2,
  };
}

export function quantiseLon(lon: number): number {
  return Math.round(((lon - BBOX.west) / (BBOX.east - BBOX.west)) * Q);
}
export function quantiseLat(lat: number): number {
  return Math.round(((lat - BBOX.south) / (BBOX.north - BBOX.south)) * Q);
}
export function dequantiseLon(v: number): number {
  return BBOX.west + (v / Q) * (BBOX.east - BBOX.west);
}
export function dequantiseLat(v: number): number {
  return BBOX.south + (v / Q) * (BBOX.north - BBOX.south);
}

/** Caller sorts by slot first. */
export function encodePoints(points: Point[]): Uint8Array {
  const out = new Uint8Array(points.length * BYTES_PER_POINT);
  const view = new DataView(out.buffer);
  points.forEach((p, i) => {
    const o = i * BYTES_PER_POINT;
    view.setUint16(o, quantiseLon(p.lon), true);
    view.setUint16(o + 2, quantiseLat(p.lat), true);
    view.setUint16(o + 4, p.slot, true);
    view.setUint8(o + 6, encodeIntensity(p.frp));
    view.setUint8(o + 7, packFlags(p.night, p.type, p.confidence));
  });
  return out;
}

export function decodePoint(view: DataView, index: number): Point {
  const o = index * BYTES_PER_POINT;
  return {
    lon: dequantiseLon(view.getUint16(o, true)),
    lat: dequantiseLat(view.getUint16(o + 2, true)),
    slot: view.getUint16(o + 4, true),
    frp: decodeIntensity(view.getUint8(o + 6)),
    ...unpackFlags(view.getUint8(o + 7)),
  };
}
