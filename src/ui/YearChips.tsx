import { useRef } from 'react';
import { isPhone } from '../data/boot';
import { useFires } from '../state/store';
import { fmtCompact } from './format';

const PHONE_SOFT_LIMIT = 3;

export default function YearChips() {
  const manifest = useFires((s) => s.manifest);
  const years = useFires((s) => s.years);
  const loader = useFires((s) => s.loader);
  const warned = useRef(false);
  if (!manifest || !loader) return null;

  const active = Object.values(years).filter((s) => s.status === 'ready' || s.status === 'loading').length;

  const onClick = (year: number) => {
    const status = years[year]?.status ?? 'idle';
    if (status === 'failed') return loader.retry(year);
    if (status === 'ready' || status === 'loading') return loader.unload(year);
    if (isPhone() && active >= PHONE_SOFT_LIMIT && !warned.current) {
      warned.current = true;
      const ok = window.confirm('Each year adds about 5 MB and some memory. More than three years may be slow on a phone. Load it anyway?');
      if (!ok) return;
    }
    loader.load(year);
  };

  return (
    <fieldset className="years">
      <legend>Years</legend>
      <ul>
        {manifest.years.map((entry) => {
          const state = years[entry.year] ?? { status: 'idle' };
          const label =
            state.status === 'failed'
              ? `${entry.year}: failed to load. Retry`
              : `${entry.year}, ${entry.points.toLocaleString('en-US')} detections, ${state.status === 'ready' ? 'shown' : state.status === 'loading' ? 'loading' : 'not loaded'}`;
          return (
            <li key={entry.year}>
              <button
                type="button"
                className={`chip chip-${state.status}`}
                data-testid={`year-chip-${entry.year}`}
                aria-pressed={state.status === 'ready' || state.status === 'loading'}
                aria-label={label}
                title={state.status === 'failed' ? state.message : undefined}
                onClick={() => onClick(entry.year)}
              >
                <span className="chip-year">{entry.year}</span>
                <span className="chip-meta">{state.status === 'failed' ? 'Retry' : state.status === 'loading' ? '…' : fmtCompact(entry.points)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}
