import { encodeIntensity, packFlags } from '../../src/data/codec';
import type { YearBuffers } from '../../src/data/decode';
import { describePoint } from '../../src/map/hover';

const buffers: YearBuffers = {
  year: 2024,
  length: 2,
  positions: new Float32Array([75, 30, 0, 80, 20, 0]),
  // 29 Feb 2024 05:30 IST is slot 59*48 + 11; 31 Dec 23:30 IST is the last slot
  filterValues: new Float32Array([59 * 48 + 11, encodeIntensity(42), 366 * 48 - 1, 0]),
  categories: new Uint8Array([1, 2]),
  flags: new Uint8Array([packFlags(true, 0, 2), packFlags(false, 2, 0)]),
};

describe('describePoint', () => {
  it('gives the IST date, time window, intensity, type and confidence', () => {
    const d = describePoint(buffers, 0);
    expect(d.date).toBe('29 Feb 2024');
    expect(d.time).toBe('05:30–06:00 IST');
    expect(d.intensity).toMatch(/^4[0-4] MW$/);
    expect(d.type).toBe('Presumed vegetation fire');
    expect(d.confidence).toBe('High');
    expect(d.pass).toBe('Night');
  });

  it('handles the last slot and a zero intensity', () => {
    const d = describePoint(buffers, 1);
    expect(d.date).toBe('31 Dec 2024');
    expect(d.time).toBe('23:30–00:00 IST');
    expect(d.intensity).toBe('under 0.1 MW');
    expect(d.type).toBe('Static land source (industry)');
    expect(d.confidence).toBe('Low');
  });
});
