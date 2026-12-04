import { decodeIntensity } from '../data/codec';
import { formatMw } from '../map/hover';
import type { Filters as FilterState } from '../state/filters';
import { useFires } from '../state/store';
import ColorKey from './ColorKey';

type ToggleKey = 'showDay' | 'showNight' | 'showVegetation' | 'showOther';
const TOGGLES: Array<{ key: ToggleKey; label: string; hint: string }> = [
  { key: 'showDay', label: 'Day', hint: 'Early-afternoon satellite pass' },
  { key: 'showNight', label: 'Night', hint: 'After-midnight satellite pass' },
  { key: 'showVegetation', label: 'Fires', hint: 'Presumed vegetation fires: forests, crops, scrub' },
  {
    key: 'showOther',
    label: 'Industry',
    hint: 'Static hot sources such as flares and furnaces, plus volcano and offshore',
  },
];

const mw = (byte: number) => (byte === 0 ? '0 MW' : formatMw(decodeIntensity(byte)));

export default function Filters() {
  const filters = useFires((s) => s.filters);
  const setFilters = useFires((s) => s.setFilters);
  const [lo, hi] = filters.intensity;

  const setRange = (next: FilterState['intensity']) => setFilters({ intensity: next });

  return (
    <fieldset className="filters">
      <legend>Filters</legend>
      <div className="intensity">
        <span className="intensity-label" id="intensity-label">
          Intensity <span className="num">{mw(lo)}</span> to{' '}
          <span className="num">{hi === 255 ? `${mw(hi)}+` : mw(hi)}</span>
        </span>
        <div className="dual-range" style={{ '--lo': lo / 255, '--hi': hi / 255 } as React.CSSProperties}>
          <input
            type="range"
            min={0}
            max={255}
            value={lo}
            aria-label="Lowest intensity"
            aria-valuetext={mw(lo)}
            onChange={(e) => setRange([Math.min(Number(e.target.value), hi), hi])}
          />
          <input
            type="range"
            min={0}
            max={255}
            value={hi}
            aria-label="Highest intensity"
            aria-valuetext={mw(hi)}
            onChange={(e) => setRange([lo, Math.max(Number(e.target.value), lo)])}
          />
        </div>
        <ColorKey />
      </div>
      <div className="toggles">
        {TOGGLES.map((t) => (
          <button
            key={t.key}
            type="button"
            className="toggle"
            aria-pressed={filters[t.key]}
            title={t.hint}
            onClick={() => setFilters({ [t.key]: !filters[t.key] })}
          >
            {t.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
