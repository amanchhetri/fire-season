import { useMemo } from 'react';
import { compareShown, pointsLoaded, pointsShown } from '../state/counts';
import { intensityNarrowed } from '../state/filters';
import { useFires } from '../state/store';
import { changeText, fmtInt } from './format';
import { useFps } from './useFps';

export default function Readout() {
  const manifest = useFires((s) => s.manifest);
  const axis = useFires((s) => s.axis);
  const time = useFires((s) => s.time);
  const filters = useFires((s) => s.filters);
  const compare = useFires((s) => s.compare);
  const fps = useFps();
  // While comparing, the axis holds year A alone; year B is drawn too, so both count.
  const drawnYears = useMemo(() => (compare && axis.years.length ? [compare.a, compare.b] : axis.years), [compare, axis]);
  const loaded = useMemo(() => (manifest ? pointsLoaded(manifest, drawnYears) : 0), [manifest, drawnYears]);
  const pair = useMemo(
    () => (manifest && compare && axis.years.length ? compareShown(manifest, axis, time, filters, compare.b) : null),
    [manifest, compare, axis, time, filters],
  );
  const shown = useMemo(
    () => (pair ? pair.a + pair.b : manifest ? pointsShown(manifest, axis, time, filters) : 0),
    [pair, manifest, axis, time, filters],
  );
  const upTo = intensityNarrowed(filters);

  return (
    <dl className="readout" aria-label="Readout">
      <div>
        <dt>Detections loaded</dt>
        <dd className="num" data-testid="loaded-count">
          {fmtInt(loaded)}
        </dd>
      </div>
      <div>
        <dt>Shown</dt>
        <dd className="num">
          {upTo && <span className="up-to">up to </span>}
          <span data-testid="shown-count">{fmtInt(shown)}</span>
        </dd>
      </div>
      <div>
        <dt>Frames per second</dt>
        <dd className="num" data-testid="fps">
          {fps}
        </dd>
      </div>
      {pair && compare && (
        <div className="pair" data-testid="compare-readout">
          <dt>Same days of the year{upTo ? ', up to' : ''}</dt>
          <dd>
            <span className="pair-a">
              {compare.a} <span className="num">{fmtInt(pair.a)}</span>
            </span>
            <span className="pair-b">
              {compare.b} <span className="num">{fmtInt(pair.b)}</span>
            </span>
            <span className="pair-change">{changeText(pair.a, pair.b, compare)}</span>
          </dd>
        </div>
      )}
    </dl>
  );
}

