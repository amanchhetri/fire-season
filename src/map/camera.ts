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

/** Pitch and bearing for the time-as-height view: tilted enough to read the stack, turned a little to show depth. */
export const TILT = { pitch: 55, bearing: -18 };

/**
 * Tilts the camera into the time-as-height view and lets the visitor rotate
 * and pitch it, or flattens it back and locks rotation. Jumps under reduced motion.
 */
export function setTilt(lifted: boolean): void {
  if (!map) return;
  const target = lifted ? TILT : { pitch: 0, bearing: 0 };
  if (lifted) {
    map.dragRotate.enable();
    map.touchPitch.enable();
    map.touchZoomRotate.enableRotation();
  } else {
    map.dragRotate.disable();
    map.touchPitch.disable();
    map.touchZoomRotate.disableRotation();
  }
  if (prefersReducedMotion()) map.jumpTo(target);
  else map.easeTo({ ...target, duration: 1200, essential: false });
}
