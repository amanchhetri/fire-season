import { dateToDayIndex } from '../../src/data/time';
import { DEFAULT_FILTERS } from '../../src/state/filters';
import { applyStory, STORIES } from '../../src/state/stories';
import { makeAxis } from '../../src/state/timeline';

const story = (id: string) => STORIES.find((s) => s.id === id)!;

describe('stories', () => {
  it('has the four views', () => {
    expect(STORIES.map((s) => s.id)).toEqual(['stubble', 'spring', 'industry', 'everything']);
  });

  it('stubble uses the most recent loaded year, 1 October to 30 November', () => {
    const axis = makeAxis([2024, 2025]);
    const r = applyStory(story('stubble'), axis, DEFAULT_FILTERS)!;
    expect(r.mode).toEqual({ mode: 'window', startDay: axis.offsetOf(2025) + dateToDayIndex(2025, 10, 1), lengthDays: 61 });
  });

  it('uses the only loaded year when that is all there is', () => {
    const axis = makeAxis([2023]);
    const r = applyStory(story('spring'), axis, DEFAULT_FILTERS)!;
    expect(r.mode).toEqual({ mode: 'window', startDay: dateToDayIndex(2023, 3, 1), lengthDays: 61 });
  });

  it('industry shows static sources at night over the whole range', () => {
    const r = applyStory(story('industry'), makeAxis([2023]), DEFAULT_FILTERS)!;
    expect(r.filters.showVegetation).toBe(false);
    expect(r.filters.showDay).toBe(false);
    expect(r.filters.showOther).toBe(true);
    expect(r.filters.showNight).toBe(true);
    expect(r.mode).toEqual({ mode: 'all' });
  });

  it('everything resets to the whole range and default filters', () => {
    const narrowed = { ...DEFAULT_FILTERS, intensity: [20, 90] as [number, number], showDay: false };
    const r = applyStory(story('everything'), makeAxis([2023, 2024]), narrowed)!;
    expect(r.mode).toEqual({ mode: 'all' });
    expect(r.filters).toEqual(DEFAULT_FILTERS);
  });

  it('returns null for every story with no years loaded', () => {
    for (const s of STORIES) expect(applyStory(s, makeAxis([]), DEFAULT_FILTERS)).toBeNull();
  });
});
