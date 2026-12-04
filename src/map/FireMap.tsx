import { lazy, Suspense } from 'react';
import { supportsWebGL2 } from './webgl';

const MapView = lazy(() => import('./MapView'));

/** The map, or a plain message when the browser cannot draw it. */
export default function FireMap() {
  if (!supportsWebGL2()) {
    return (
      <div className="no-webgl" role="alert">
        <p>
          This map needs WebGL 2, which this browser has turned off or does not support. Try a recent Chrome, Edge,
          Firefox or Safari with hardware acceleration on.
        </p>
      </div>
    );
  }
  return (
    <Suspense fallback={<div className="map-loading" aria-hidden="true" />}>
      <MapView />
    </Suspense>
  );
}
