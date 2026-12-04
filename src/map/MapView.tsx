import { LineLayer, ScatterplotLayer, TextLayer } from '@deck.gl/layers';
import type { Layer, Position } from '@deck.gl/core';
import { MapboxOverlay } from '@deck.gl/mapbox';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { useEffect, useMemo, useRef, useState } from 'react';
import { compareShown, pointsShown } from '../state/counts';
import { drawnEstimate, intensityHistogram } from '../state/density';
import { alignedMode, makeAxis, slotRanges } from '../state/timeline';
import { readyBuffers, useFires } from '../state/store';
import { describePoint, type PointDescription } from './hover';
import { COUNTRY_PADDING, INDIA_BOUNDS, registerMap, setTilt } from './camera';
import { heightLabels, heightMatrix, towerMeters, viewSpan } from './height';
import { fireLayerProps, opacityFor, radiusForZoom, type Palette } from './layers';

/**
 * Where the height scale stands on screen, in pixels from the map's bottom
 * left: clear of the side panel on desktop and of the edge on a phone.
 */
const scaleOffset = (width: number) => (width > 900 ? { x: 380, y: 70 } : { x: 36, y: 70 });
const SCALE_INK: [number, number, number, number] = [149, 156, 171, 200];

// MapLibre 6 finds its worker next to its own module, which Vite moves; point at it explicitly.
maplibregl.setWorkerUrl(maplibreWorkerUrl);

type Hover = { x: number; y: number; info: PointDescription } | null;

export default function MapView() {
  const container = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<MapboxOverlay | null>(null);
  const [zoom, setZoom] = useState(4);
  const [scaleAt, setScaleAt] = useState<[number, number]>([90.5, 12]);
  const [hover, setHover] = useState<Hover>(null);
  const years = useFires((s) => s.years);
  const compare = useFires((s) => s.compare);
  const lifted = useFires((s) => s.lifted);
  // While comparing, only years A (ember) and B (cool) are drawn.
  const buffers = useMemo(() => {
    const ready = readyBuffers(years);
    return compare ? ready.filter((b) => b.year === compare.a || b.year === compare.b) : ready;
  }, [years, compare]);
  const axis = useFires((s) => s.axis);
  const time = useFires((s) => s.time);
  const filters = useFires((s) => s.filters);
  const manifest = useFires((s) => s.manifest);
  const shown = useMemo(() => {
    if (!manifest) return 0;
    if (!compare) return pointsShown(manifest, axis, time, filters);
    const c = compareShown(manifest, axis, time, filters, compare.b);
    return c.a + c.b;
  }, [manifest, axis, time, filters, compare]);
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
      // Rotation and pitch are switched on only in the time-as-height view (setTilt).
      dragRotate: false,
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
    const placeScale = () => {
      const el = map.getContainer();
      const { x, y } = scaleOffset(el.clientWidth);
      const at = map.unproject([x, el.clientHeight - y]);
      setScaleAt([at.lng, at.lat]);
    };
    map.on('moveend', placeScale);
    map.once('load', placeScale);
    return () => {
      overlayRef.current = null;
      registerMap(null);
      map.remove();
    };
  }, []);

  const firstTilt = useRef(true);
  useEffect(() => {
    // The map opens flat; only a change of view moves the camera.
    if (firstTilt.current && !lifted) return;
    firstTilt.current = false;
    setTilt(lifted);
  }, [lifted]);

  useEffect(() => {
    const radiusScale = radiusForZoom(zoom);
    const opacity = opacityFor(zoom, drawn);
    const ranges = slotRanges(axis, time);
    const mode = { lifted, aligned: compare !== null };
    const span = viewSpan(axis, time);
    const tower = towerMeters(zoom);
    const rangeOf = (year: number) => {
      if (!compare || year !== compare.b) return ranges.get(year) ?? null;
      const axisB = makeAxis([year]);
      return slotRanges(axisB, alignedMode(axisB, time)).get(year) ?? null;
    };
    const paletteOf = (year: number): Palette => (compare && year === compare.b ? 'cool' : 'ember');
    const layers: Layer[] = buffers.map(
      (b) =>
        new ScatterplotLayer({
          ...fireLayerProps(b, rangeOf(b.year), filters, { palette: paletteOf(b.year), modelMatrix: heightMatrix(axis, b.year, mode, span, tower) }),
          radiusScale,
          opacity,
        }),
    );
    if (lifted && axis.totalDays > 0) {
      const labels = heightLabels(axis, compare !== null, span, tower);
      layers.push(
        new LineLayer({
          id: 'height-scale',
          data: [{ from: [...scaleAt, 0] as Position, to: [...scaleAt, tower] as Position }],
          getSourcePosition: (d: { from: Position }) => d.from,
          getTargetPosition: (d: { to: Position }) => d.to,
          getColor: SCALE_INK,
          getWidth: 1,
        }),
        new TextLayer({
          id: 'height-labels',
          data: labels,
          getPosition: (l: { z: number }): Position => [...scaleAt, l.z],
          getText: (l: { text: string }) => l.text,
          getColor: SCALE_INK,
          getSize: 12,
          getTextAnchor: 'start',
          getPixelOffset: [8, 0],
          fontFamily: '"Public Sans", system-ui, sans-serif',
          fontWeight: 600,
        }),
      );
    }
    overlayRef.current?.setProps({ layers });
  }, [buffers, axis, time, filters, zoom, drawn, lifted, compare, scaleAt]);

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
