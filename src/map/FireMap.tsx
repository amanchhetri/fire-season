import { Component, lazy, Suspense, type ReactNode } from 'react';
import { supportsWebGL2 } from './webgl';

const MapView = lazy(() => import('./MapView'));

/** The plain message shown in place of the map. The controls and About the data stay usable around it. */
export function NoMap({ children }: { children: ReactNode }) {
  return (
    <div className="no-webgl" role="alert">
      <p>{children}</p>
    </div>
  );
}

const NO_WEBGL =
  'This map needs WebGL 2, which this browser has turned off or does not support. Try a recent Chrome, Edge, Firefox or Safari with hardware acceleration on.';
const MAP_FAILED =
  'The map could not start. This browser may have WebGL 2 turned off, or part of the page failed to load. Reload the page to try again, or try a recent Chrome, Edge, Firefox or Safari with hardware acceleration on.';

/**
 * Catches anything the map throws, including MapLibre failing to create its
 * own context and the lazy map chunk failing to load, and shows the plain
 * message instead of a blank page.
 */
export class MapErrorBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error('Map failed to start:', error);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** The map, or a plain message when the browser cannot draw it. */
export default function FireMap() {
  if (!supportsWebGL2()) return <NoMap>{NO_WEBGL}</NoMap>;
  return (
    <MapErrorBoundary fallback={<NoMap>{MAP_FAILED}</NoMap>}>
      <Suspense fallback={<div className="map-loading" aria-hidden="true" />}>
        <MapView />
      </Suspense>
    </MapErrorBoundary>
  );
}
