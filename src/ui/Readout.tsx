import { useMemo } from 'react';
import { pointsLoaded, pointsShown } from '../state/counts';
import { intensityNarrowed } from '../state/filters';
import { useFires } from '../state/store';
import { fmtInt } from './format';
import { useFps } from './useFps';

export default function Readout() {
  const manifest = useFires((s) => s.manifest);
  const axis = useFires((s) => s.axis);
  const time = useFires((s) => s.time);
  const filters = useFires((s) => s.filters);
  const fps = useFps();
  const loaded = useMemo(() => (manifest ? pointsLoaded(manifest, axis.years) : 0), [manifest, axis]);
  const shown = useMemo(() => (manifest ? pointsShown(manifest, axis, time, filters) : 0), [manifest, axis, time, filters]);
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
    </dl>
  );
}
