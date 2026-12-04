import type { YearBuffers } from '../../src/data/decode';
import { useFires } from '../../src/state/store';

const initial = useFires.getState();
const ready = (year: number) => ({
  status: 'ready' as const,
  buffers: {
    year,
    length: 0,
    positions: new Float32Array(),
    filterValues: new Float32Array(),
    categories: new Uint8Array(),
    flags: new Uint8Array(),
  } satisfies YearBuffers,
});
const s = () => useFires.getState();

beforeEach(() => useFires.setState(initial, true));

describe('store timeline', () => {
  it('builds the axis from ready years', () => {
    s().setYear(2024, ready(2024));
    s().setYear(2023, { status: 'loading' });
    expect(s().axis.years).toEqual([2024]);
    s().setYear(2023, ready(2023));
    expect(s().axis.years).toEqual([2023, 2024]);
  });

  it('opens in all mode, paused', () => {
    s().setYear(2024, ready(2024));
    expect(s().time).toEqual({ mode: 'all' });
    expect(s().playing).toBe(false);
  });

  it('play in all mode starts a window at the start of the most recent year', () => {
    s().setYear(2023, ready(2023));
    s().setYear(2024, ready(2024));
    s().play();
    expect(s().playing).toBe(true);
    expect(s().time).toEqual({ mode: 'window', startDay: 365, lengthDays: 14 });
  });

  it('stops at the end', () => {
    s().setYear(2023, ready(2023));
    s().play();
    s().advance(1000);
    expect(s().playing).toBe(false);
    expect(s().time).toEqual({ mode: 'window', startDay: 351, lengthDays: 14 });
  });

  it('removing the year the window sits in while playing stops and clamps', () => {
    s().setYear(2022, ready(2022));
    s().setYear(2023, ready(2023));
    s().setYear(2024, ready(2024));
    s().setTime({ mode: 'window', startDay: 365 + 100, lengthDays: 14 });
    s().play();
    s().setYear(2023, { status: 'idle' });
    expect(s().playing).toBe(false);
    const t = s().time;
    expect(t.mode).toBe('window');
    if (t.mode === 'window') expect(t.startDay + t.lengthDays).toBeLessThanOrEqual(s().axis.totalDays);
  });

  it('removing the last loaded year while playing stops and clamps', () => {
    s().setYear(2023, ready(2023));
    s().setYear(2024, ready(2024));
    s().setTime({ mode: 'window', startDay: 700, lengthDays: 14 });
    s().play();
    s().setYear(2024, { status: 'idle' });
    expect(s().playing).toBe(false);
    expect(s().time).toEqual({ mode: 'window', startDay: 351, lengthDays: 14 });
  });

  it('removing every year returns to all', () => {
    s().setYear(2023, ready(2023));
    s().play();
    s().setYear(2023, { status: 'idle' });
    expect(s().time).toEqual({ mode: 'all' });
    expect(s().playing).toBe(false);
  });

  it('adding a year while playing keeps the dates and keeps playing', () => {
    s().setYear(2024, ready(2024));
    s().setTime({ mode: 'window', startDay: 100, lengthDays: 14 });
    s().play();
    s().setYear(2023, ready(2023));
    expect(s().playing).toBe(true);
    expect(s().time).toEqual({ mode: 'window', startDay: 465, lengthDays: 14 });
  });

  it('a year failing to load does not touch the timeline', () => {
    s().setYear(2024, ready(2024));
    s().setTime({ mode: 'window', startDay: 100, lengthDays: 14 });
    s().play();
    s().setYear(2023, { status: 'failed', message: 'x' });
    expect(s().playing).toBe(true);
    expect(s().time).toEqual({ mode: 'window', startDay: 100, lengthDays: 14 });
  });

  it('stepWindow moves by the window length', () => {
    s().setYear(2023, ready(2023));
    s().setTime({ mode: 'window', startDay: 20, lengthDays: 14 });
    s().stepWindow(1);
    expect(s().time).toEqual({ mode: 'window', startDay: 34, lengthDays: 14 });
    s().stepWindow(-1);
    s().stepWindow(-1);
    expect(s().time).toEqual({ mode: 'window', startDay: 6, lengthDays: 14 });
  });
});

describe('pause', () => {
  it('snaps a playing window to a whole day', () => {
    s().setYear(2024, ready(2024));
    s().play();
    s().advance(3.6);
    s().pause();
    expect(s().playing).toBe(false);
    expect(s().time).toEqual({ mode: 'window', startDay: 4, lengthDays: 14 });
  });
});

describe('store compare', () => {
  const loads: number[] = [];
  const loader = { load: (y: number) => loads.push(y), unload: () => {}, retry: () => {} };
  beforeEach(() => {
    loads.length = 0;
    useFires.setState({ loader });
  });

  it('runs the timeline on year A alone and asks for both years', () => {
    s().setYear(2016, ready(2016));
    s().setYear(2024, ready(2024));
    s().setYear(2025, ready(2025));
    s().setCompare({ a: 2024, b: 2016 });
    expect(loads).toEqual([2024, 2016]);
    expect(s().axis.years).toEqual([2024]);
    expect(s().compare).toEqual({ a: 2024, b: 2016 });
  });

  it('keeps the window on the same dates of year A', () => {
    s().setYear(2024, ready(2024));
    s().setYear(2025, ready(2025));
    s().setTime({ mode: 'window', startDay: 366 + 300, lengthDays: 14 }); // 2025, day 300
    s().setCompare({ a: 2025, b: 2024 });
    expect(s().time).toEqual({ mode: 'window', startDay: 300, lengthDays: 14 });
  });

  it('waits for year A before building the axis, and ignores other years loading meanwhile', () => {
    s().setCompare({ a: 2016, b: 2024 });
    expect(s().axis.years).toEqual([]);
    s().setYear(2024, ready(2024));
    expect(s().axis.years).toEqual([]);
    s().setYear(2016, ready(2016));
    expect(s().axis.years).toEqual([2016]);
  });

  it('ending the comparison restores every loaded year to the axis and stops playback', () => {
    s().setYear(2016, ready(2016));
    s().setYear(2024, ready(2024));
    s().setCompare({ a: 2016, b: 2024 });
    s().play();
    s().setCompare(null);
    expect(s().axis.years).toEqual([2016, 2024]);
    expect(s().playing).toBe(false);
    expect(s().compare).toBeNull();
  });

  it('a story ends the comparison first', () => {
    s().setYear(2024, ready(2024));
    s().setYear(2025, ready(2025));
    s().setCompare({ a: 2025, b: 2024 });
    s().applyStory('everything');
    expect(s().compare).toBeNull();
    expect(s().axis.years).toEqual([2024, 2025]);
  });

  it('turning time-as-height on and off', () => {
    expect(s().lifted).toBe(false);
    s().setLifted(true);
    expect(s().lifted).toBe(true);
  });
});
