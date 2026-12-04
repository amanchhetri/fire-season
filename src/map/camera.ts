import type { Map as MapLibreMap } from 'maplibre-gl';
import type { CameraView } from '../state/stories';

/** India's extent, a little inside the packing bbox. */
export const INDIA_BOUNDS: [[number, number], [number, number]] = [
  [68, 6.5],
  [97.5, 35.7],
];

let map: MapLibreMap | null = null;

export function registerMap(m: MapLibreMap | null): void {
  map = m;
}

export const prefersReducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Padding when fitting India to the screen; also used for the opening camera. */
export const COUNTRY_PADDING = 24;

/**
 * Flies to a view, or jumps there when the visitor prefers reduced motion.
 * 'country' fits India's bounds, so the whole country shows on a phone too.
 */
export function moveTo(view: CameraView): void {
  if (!map) return;
  const jump = prefersReducedMotion();
  if (view === 'country') {
    map.fitBounds(INDIA_BOUNDS, { padding: COUNTRY_PADDING, ...(jump ? { duration: 0 } : { duration: 1600, essential: false }) });
    return;
  }
  const target = { center: [view.longitude, view.latitude] as [number, number], zoom: view.zoom };
  if (jump) map.jumpTo(target);
  else map.flyTo({ ...target, duration: 1600, essential: false });
}
