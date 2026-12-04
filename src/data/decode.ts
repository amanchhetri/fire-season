import { BYTES_PER_POINT, dequantiseLat, dequantiseLon } from './codec';
import { categoryOf } from './manifest';

export type YearBuffers = {
  year: number;
  length: number;
  /** [lon, lat, slot] per point; the slot is the height when time is drawn as height */
  positions: Float32Array;
  /** [slot, intensityByte] per point */
  filterValues: Float32Array;
  /** categoryOf() per point */
  categories: Uint8Array;
  /** raw flags byte per point (for hover) */
  flags: Uint8Array;
};

/** Throws RangeError if byteLength is not a multiple of 8 or does not equal 8 * expectedPoints. */
export function decodeYear(year: number, bin: ArrayBuffer, expectedPoints: number): YearBuffers {
  if (bin.byteLength % BYTES_PER_POINT !== 0) {
    throw new RangeError(`${year}: file is ${bin.byteLength} bytes, not a whole number of points`);
  }
  const length = bin.byteLength / BYTES_PER_POINT;
  if (length !== expectedPoints) {
    throw new RangeError(`${year}: file has ${length} points, manifest says ${expectedPoints}`);
  }
  const view = new DataView(bin);
  const positions = new Float32Array(length * 3);
  const filterValues = new Float32Array(length * 2);
  const categories = new Uint8Array(length);
  const flags = new Uint8Array(length);
  for (let i = 0, o = 0; i < length; i++, o += BYTES_PER_POINT) {
    const slot = view.getUint16(o + 4, true);
    positions[3 * i] = dequantiseLon(view.getUint16(o, true));
    positions[3 * i + 1] = dequantiseLat(view.getUint16(o + 2, true));
    positions[3 * i + 2] = slot;
    filterValues[2 * i] = slot;
    filterValues[2 * i + 1] = view.getUint8(o + 6);
    const f = view.getUint8(o + 7);
    flags[i] = f;
    categories[i] = categoryOf((f & 1) === 1, (f >> 1) & 3);
  }
  return { year, length, positions, filterValues, categories, flags };
}
