import { encodeIntensity } from '../data/codec';
import { rampGradient } from '../map/layers';
import { useFires } from '../state/store';

/** Marks under the key, placed by the same log scale the data is packed with. */
export const KEY_TICKS = [
  { mw: 1, label: '1 MW' },
  { mw: 10, label: '10' },
  { mw: 100, label: '100' },
  { mw: 1000, label: '1,000' },
];

const pct = (byte: number) => `${(byte / 255) * 100}%`;

/**
 * What the colours mean. Each point's shade is its intensity; brightness also
 * builds where points overlap, because they add up. When comparing, the hue
 * says which year a point belongs to instead.
 */
export default function ColorKey() {
  const compare = useFires((s) => s.compare);
  const [lo, hi] = useFires((s) => s.filters.intensity);

  if (compare) {
    return (
      <div className="color-key" aria-label="Colour key">
        <div className="key-pair">
          <span className="key-year">{compare.a}</span>
          <span className="key-bar" style={{ background: rampGradient('ember') }} aria-hidden="true" />
          <span className="key-year">{compare.b}</span>
          <span className="key-bar" style={{ background: rampGradient('cool') }} aria-hidden="true" />
        </div>
        <p className="key-note">
          <span className="swatch both" aria-hidden="true" />
          White: both years burned there. Within each colour, deeper is weaker and lighter is stronger.
        </p>
      </div>
    );
  }

  return (
    <div className="color-key" aria-label="Colour key">
      <div className="key-scale">
        <span className="key-bar" style={{ background: rampGradient('ember') }} aria-hidden="true">
          {/* Shade what the intensity filter hides. */}
          <span className="key-out" style={{ left: 0, width: pct(lo) }} />
          <span className="key-out" style={{ left: pct(hi), right: 0 }} />
        </span>
        <span className="key-ticks">
          {KEY_TICKS.map((t) => (
            <span key={t.mw} className="key-tick" style={{ left: pct(encodeIntensity(t.mw)) }}>
              {t.label}
            </span>
          ))}
        </span>
      </div>
      <p className="key-ends">
        <span>Weaker</span>
        <span>Stronger</span>
      </p>
      <p className="key-note">Colour is each detection&rsquo;s intensity. Brighter where detections overlap: many weak ones can glow like one strong one.</p>
    </div>
  );
}
