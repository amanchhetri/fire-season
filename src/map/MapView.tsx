import { ScatterplotLayer } from '@deck.gl/layers';
import { MapboxOverlay } from '@deck.gl/mapbox';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { useEffect, useMemo, useRef, useState } from 'react';
import { pointsShown } from '../state/counts';
import { drawnEstimate, intensityHistogram } from '../state/density';
import { slotRanges } from '../state/timeline';
import { readyBuffers, useFires } from '../state/store';
import { describePoint, type PointDescription } from './hover';
import { COUNTRY_PADDING, INDIA_BOUNDS, registerMap } from './camera';
import { fireLayerProps, opacityFor, radiusForZoom } from './layers';

// MapLibre 6 finds its worker next to its own module, which Vite moves; point at it explicitly.
maplibregl.setWorkerUrl(maplibreWorkerUrl);

type Hover = { x: number; y: number; info: PointDescription } | null;

export default function MapView() {
  const container = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<MapboxOverlay | null>(null);
  const [zoom, setZoom] = useState(4);
  const [hover, setHover] = useState<Hover>(null);
  const years = useFires((s) => s.years);
  const buffers = useMemo(() => readyBuffers(years), [years]);
  const axis = useFires((s) => s.axis);
  const time = useFires((s) => s.time);
  const filters = useFires((s) => s.filters);
  const manifest = useFires((s) => s.manifest);
  const shown = useMemo(() => (manifest ? pointsShown(manifest, axis, time, filters) : 0), [manifest, axis, time, filters]);
  // The manifest count ignores intensity; scale it so a narrowed range (say 100 MW and up) draws bright.
  // Build each year's intensity histogram as it arrives, not on the first slider move.
  useEffect(() => {
    for (const b of buffers) intensityHistogram(b);
  }, [buffers]);
  const drawn = useMemo(() => drawnEstimate(shown, buffers, filters), [shown, buffers, filters]);

  useEffect(() => {
    const map = new maplibregl.Map({
      container: container.current!,
      style: `${import.meta.env.BASE_URL}basemap.json`,
      bounds: INDIA_BOUNDS,
      fitBoundsOptions: { padding: COUNTRY_PADDING },
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      attributionControl: { compact: true },
      renderWorldCopies: false,
    });
    map.touchZoomRotate.disableRotation();
    const overlay = new MapboxOverlay({
      interleaved: false,
      layers: [],
      onHover: (info) => {
        const year = Number(info.layer?.id.replace('fires-', ''));
        const s = useFires.getState().years[year];
        const b = s?.status === 'ready' ? s.buffers : undefined;
        setHover(info.picked && b && info.index >= 0 ? { x: info.x, y: info.y, info: describePoint(b, info.index) } : null);
      },
    });
    map.addControl(overlay);
    overlayRef.current = overlay;
    registerMap(map);
    const onZoom = () => setZoom(Math.round(map.getZoom() * 4) / 4);
    map.on('zoom', onZoom);
    onZoom();
    return () => {
      overlayRef.current = null;
      registerMap(null);
      map.remove();
    };
  }, []);

  useEffect(() => {
    const radiusScale = radiusForZoom(zoom);
    const opacity = opacityFor(zoom, drawn);
    const ranges = slotRanges(axis, time);
    const layers = buffers.map(
      (b) => new ScatterplotLayer({ ...fireLayerProps(b, ranges.get(b.year) ?? null, filters), radiusScale, opacity }),
    );
    overlayRef.current?.setProps({ layers });
  }, [buffers, axis, time, filters, zoom, drawn]);

  return (
    <div className="map" ref={container}>
      {hover && (
        <div className="hover-card" style={{ left: hover.x, top: hover.y }} role="status">
          <strong>{hover.info.date}</strong>
          <span>{hover.info.time}</span>
          <span>{hover.info.intensity}</span>
          <span>{hover.info.type}</span>
          <span>
            {hover.info.pass} pass · {hover.info.confidence} confidence
          </span>
        </div>
      )}
    </div>
  );
}
