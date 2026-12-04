import type { Map as MapLibreMap } from 'maplibre-gl';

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

/** Flies to a view, or jumps there when the visitor prefers reduced motion. */
export function moveTo(view: { longitude: number; latitude: number; zoom: number }): void {
  if (!map) return;
  const target = { center: [view.longitude, view.latitude] as [number, number], zoom: view.zoom };
  if (prefersReducedMotion()) map.jumpTo(target);
  else map.flyTo({ ...target, duration: 1600, essential: false });
}
