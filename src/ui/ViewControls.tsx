import { useFires } from '../state/store';

/** The year B a comparison opens against: 2016, the stubble-burning peak, when it is in the data. */
const PREFERRED_B = 2016;

export default function ViewControls() {
  const manifest = useFires((s) => s.manifest);
  const lifted = useFires((s) => s.lifted);
  const compare = useFires((s) => s.compare);
  const years = useFires((s) => s.years);
  const { setLifted, setCompare } = useFires.getState();
  if (!manifest) return null;

  const all = manifest.years.map((y) => y.year);
  const newest = all[all.length - 1];
  const startCompare = () => {
    const b = all.includes(PREFERRED_B) && PREFERRED_B !== newest ? PREFERRED_B : all[0];
    setCompare({ a: newest, b });
  };
  const status = (year: number) => years[year]?.status ?? 'idle';
  const pick = (side: 'a' | 'b', year: number) => {
    if (!compare) return;
    const next = { ...compare, [side]: year };
    // Picking the other side's year swaps them, so A and B never match.
    if (next.a === next.b) next[side === 'a' ? 'b' : 'a'] = compare[side];
    setCompare(next);
  };

  return (
    <fieldset className="view">
      <legend>View</legend>
      <div className="toggles">
        <button
          type="button"
          className="toggle"
          data-testid="lift"
          aria-pressed={lifted}
          title="Stack detections by date: the oldest at sea level, the newest at the top. Drag with the right mouse button, or two fingers, to turn and tilt."
          onClick={() => setLifted(!lifted)}
        >
          Time as height
        </button>
        <button
          type="button"
          className="toggle"
          data-testid="compare-toggle"
          aria-pressed={compare !== null}
          title="Lay two years over each other on the same days of the year"
          onClick={() => (compare ? setCompare(null) : startCompare())}
        >
          Compare two years
        </button>
      </div>
      {compare && (
        <div className="compare">
          {(['a', 'b'] as const).map((side) => (
            <label key={side} className={`compare-pick compare-${side}`}>
              <span className="swatch" aria-hidden="true" />
              <select
                data-testid={`compare-${side}`}
                value={compare[side]}
                aria-label={side === 'a' ? 'First year, in ember' : 'Second year, in blue'}
                onChange={(e) => pick(side, Number(e.target.value))}
              >
                {all.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
              <span className="compare-status">
                {status(compare[side]) === 'loading' ? 'loading…' : status(compare[side]) === 'failed' ? 'failed' : ''}
              </span>
            </label>
          ))}
          <p className="compare-key">
            <span className="swatch both" aria-hidden="true" /> Where both years burned, the colours add up to white.
          </p>
        </div>
      )}
    </fieldset>
  );
}
