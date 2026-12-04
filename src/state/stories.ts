import { dateToDayIndex } from '../data/time';
import { DEFAULT_FILTERS, type Filters } from './filters';
import type { Axis, TimeMode } from './timeline';

export type Story = {
  id: 'stubble' | 'spring' | 'industry' | 'everything';
  label: string;
  blurb: string;
  /** A fixed camera, or 'country' to fit India's bounds to whatever the screen is. */
  view: CameraView;
  /** Inclusive [month, day] dates within one calendar year. */
  season?: { from: [number, number]; to: [number, number] };
  filters: Partial<Filters>;
};

export type CameraView = { longitude: number; latitude: number; zoom: number } | 'country';

export const STORIES: Story[] = [
  {
    id: 'stubble',
    label: 'Stubble season',
    blurb: 'Punjab and Haryana, 1 Oct to 30 Nov',
    view: { longitude: 75.6, latitude: 30.2, zoom: 6.2 },
    season: { from: [10, 1], to: [11, 30] },
    filters: {},
  },
  {
    id: 'spring',
    label: 'Spring fires',
    blurb: 'Central India and the north-east, 1 Mar to 30 Apr',
    view: { longitude: 84, latitude: 22.5, zoom: 4.6 },
    season: { from: [3, 1], to: [4, 30] },
    filters: {},
  },
  {
    id: 'industry',
    label: 'Industry at night',
    blurb: 'Static sources such as flares and furnaces, night passes only',
    view: 'country',
    filters: { showVegetation: false, showDay: false },
  },
  {
    id: 'everything',
    label: 'Everything',
    blurb: 'The whole country, every loaded year',
    view: 'country',
    filters: {},
  },
];

/**
 * The time mode and filters a story sets. Seasonal stories use the most recent
 * loaded year (every loaded year holds a whole calendar year, so it holds the
 * season in full). Stories reset the toggles but keep the visitor's intensity
 * range, except Everything, which resets all. Null when no year is loaded.
 */
export function applyStory(story: Story, axis: Axis, base: Filters): { mode: TimeMode; filters: Filters } | null {
  if (axis.years.length === 0) return null;
  const filters: Filters =
    story.id === 'everything' ? { ...DEFAULT_FILTERS } : { ...DEFAULT_FILTERS, intensity: base.intensity, ...story.filters };
  if (!story.season) return { mode: { mode: 'all' }, filters };

  const year = axis.years[axis.years.length - 1];
  const from = dateToDayIndex(year, ...story.season.from);
  const to = dateToDayIndex(year, ...story.season.to);
  return { mode: { mode: 'window', startDay: axis.offsetOf(year) + from, lengthDays: to - from + 1 }, filters };
}
