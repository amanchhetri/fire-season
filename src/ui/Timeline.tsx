import { useEffect, useMemo, useRef } from 'react';
import { daysInYear, dateToDayIndex } from '../data/time';
import { MONTHS } from '../map/hover';
import { dailySeries } from '../state/counts';
import { SPEEDS, useFires } from '../state/store';
import { axisDate, inMonsoon, makeAxis, type Axis, type TimeMode } from '../state/timeline';

const COLORS = { bar: '#e8662a', barB: 'rgba(40, 140, 255, 0.75)', grid: '#2a3340', label: '#959cab', yearRule: '#323c4b' };

function fmtDate(axis: Axis, day: number): string {
  const d = axisDate(axis, day);
  return d ? `${d.day} ${MONTHS[d.month - 1]} ${d.year}` : '';
}

function windowLabel(axis: Axis, time: TimeMode): string {
  if (axis.totalDays === 0) return 'No years loaded';
  if (time.mode === 'all') {
    const first = axis.years[0];
    const last = axis.years[axis.years.length - 1];
    return first === last ? `All of ${first}` : `All loaded years, ${first} to ${last}`;
  }
  return `${fmtDate(axis, time.startDay)} to ${fmtDate(axis, time.startDay + time.lengthDays - 1)}`;
}

/** seriesB: year B's days when comparing, drawn as a blue outline over year A's bars. */
function draw(canvas: HTMLCanvasElement, axis: Axis, series: Uint32Array, seriesB: Uint32Array | null) {
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  if (axis.totalDays === 0) return;

  const labelH = 16;
  const plotH = h - labelH;
  let max = 1;
  for (const v of series) if (v > max) max = v;
  if (seriesB) for (const v of seriesB) if (v > max) max = v;
  const dx = w / axis.totalDays;

  // Bars on a square-root scale so the quiet monsoon months stay readable next to the March peak.
  ctx.fillStyle = COLORS.bar;
  for (let d = 0; d < series.length; d++) {
    if (!series[d]) continue;
    const bh = Math.max(1, Math.sqrt(series[d] / max) * (plotH - 4));
    ctx.fillRect(d * dx, plotH - bh, Math.max(1, dx), bh);
  }
  if (seriesB) {
    // Year B as a step line on the same square-root scale.
    ctx.strokeStyle = COLORS.barB;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let d = 0; d < Math.min(seriesB.length, axis.totalDays); d++) {
      const y = plotH - Math.sqrt(seriesB[d] / max) * (plotH - 4);
      if (d === 0) ctx.moveTo(0, y);
      else ctx.lineTo(d * dx, y);
      ctx.lineTo((d + 1) * dx, y);
    }
    ctx.stroke();
  }

  ctx.font = '600 11px "Public Sans", system-ui, sans-serif';
  ctx.textBaseline = 'top';
  for (const year of axis.years) {
    const x0 = axis.offsetOf(year) * dx;
    const yearW = daysInYear(year) * dx;
    // Month ticks
    ctx.fillStyle = COLORS.grid;
    for (let m = 2; m <= 12; m++) {
      const x = x0 + dateToDayIndex(year, m, 1) * dx;
      ctx.fillRect(Math.round(x), plotH, 1, 4);
    }
    // Year rule and label
    ctx.fillStyle = COLORS.yearRule;
    ctx.fillRect(Math.round(x0), 0, 1, h);
    ctx.fillStyle = COLORS.label;
    const label = yearW > 60 ? String(year) : `'${String(year).slice(2)}`;
    if (yearW > 22) ctx.fillText(label, x0 + 4, plotH + 3);
  }
}

export default function Timeline() {
  const manifest = useFires((s) => s.manifest);
  const axis = useFires((s) => s.axis);
  const filters = useFires((s) => s.filters);
  const time = useFires((s) => s.time);
  const playing = useFires((s) => s.playing);
  const speed = useFires((s) => s.speed);
  const windowDays = useFires((s) => s.windowDays);
  const { setTime, togglePlay, setSpeed, pause } = useFires.getState();

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const compare = useFires((s) => s.compare);
  const series = useMemo(() => (manifest ? dailySeries(manifest, axis, filters) : new Uint32Array()), [manifest, axis, filters]);
  const seriesB = useMemo(
    () => (manifest && compare ? dailySeries(manifest, makeAxis([compare.b]), filters) : null),
    [manifest, compare, filters],
  );

  // Redraw on data or size change; the window itself is a DOM overlay, so playback never redraws the canvas.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const redraw = () => draw(canvas, axis, series, seriesB);
    redraw();
    // Year labels use the web font; draw again once it has arrived.
    void document.fonts?.ready.then(redraw);
    const ro = new ResizeObserver(redraw);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [axis, series, seriesB]);

  // Playback: advance by speed × elapsed time each animation frame.
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (t: number) => {
      const dt = Math.min(0.25, (t - last) / 1000);
      last = t;
      useFires.getState().advance(useFires.getState().speed * dt);
      if (useFires.getState().playing) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  const dayAt = (clientX: number) => {
    const r = trackRef.current!.getBoundingClientRect();
    return ((clientX - r.left) / r.width) * axis.totalDays;
  };

  const drag = useRef<{ grab: number } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    if (axis.totalDays === 0) return;
    pause();
    const day = dayAt(e.clientX);
    const len = time.mode === 'window' ? time.lengthDays : windowDays;
    const start = time.mode === 'window' ? time.startDay : 0;
    const inside = time.mode === 'window' && day >= start && day <= start + len;
    const grab = inside ? day - start : len / 2;
    drag.current = { grab };
    setTime({ mode: 'window', startDay: Math.round(day - grab), lengthDays: len });
    (e.target as Element).setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag.current || time.mode !== 'window') return;
    setTime({ ...time, startDay: Math.round(dayAt(e.clientX) - drag.current.grab) });
  };
  const onPointerUp = () => {
    drag.current = null;
  };

  const onSliderKey = (e: React.KeyboardEvent) => {
    if (axis.totalDays === 0) return;
    const keys: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, PageDown: 4, PageUp: -4 };
    if (e.key === 'Home' || e.key === 'End' || keys[e.key] !== undefined) e.preventDefault();
    else return;
    const len = time.mode === 'window' ? time.lengthDays : windowDays;
    const start = time.mode === 'window' ? time.startDay : axis.offsetOf(axis.years[axis.years.length - 1]);
    if (e.key === 'Home') return setTime({ mode: 'window', startDay: 0, lengthDays: len });
    if (e.key === 'End') return setTime({ mode: 'window', startDay: axis.totalDays, lengthDays: len });
    setTime({ mode: 'window', startDay: time.mode === 'all' ? start : start + keys[e.key] * len, lengthDays: len });
  };

  const windowStyle =
    time.mode === 'window' && axis.totalDays > 0
      ? { left: `${(time.startDay / axis.totalDays) * 100}%`, width: `${(time.lengthDays / axis.totalDays) * 100}%` }
      : undefined;
  const label = compare && axis.totalDays > 0 ? `${windowLabel(axis, time)}, against the same days of ${compare.b}` : windowLabel(axis, time);

  return (
    <section className="timeline" aria-label="Timeline">
      <div className="timeline-bar">
        <button type="button" className="play" data-testid="play" onClick={togglePlay} disabled={axis.totalDays === 0} aria-label={playing ? 'Pause' : 'Play'}>
          {playing ? (
            <svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="2" width="3.5" height="12" /><rect x="9.5" y="2" width="3.5" height="12" /></svg>
          ) : (
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2 L14 8 L4 14 Z" /></svg>
          )}
        </button>
        <p className="window-label" aria-live="polite" data-testid="window-label">
          {label}
          {inMonsoon(axis, time) && (
            <>
              {' '}
              <span className="monsoon-note">Monsoon: cloud hides most burning</span>
            </>
          )}
        </p>
        <div className="speeds" role="group" aria-label="Playback speed">
          {SPEEDS.map((s) => (
            <button key={s} type="button" aria-pressed={speed === s} onClick={() => setSpeed(s)} title={`${s} days per second`}>
              {s}d/s
            </button>
          ))}
        </div>
        <button type="button" className="whole" onClick={() => setTime({ mode: 'all' })} disabled={time.mode === 'all'}>
          Whole range
        </button>
      </div>
      <div
        className="track"
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label="Time window"
        aria-valuemin={0}
        aria-valuemax={Math.max(0, axis.totalDays - 1)}
        aria-valuenow={time.mode === 'window' ? Math.round(time.startDay) : 0}
        aria-valuetext={label}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onSliderKey}
      >
        <canvas ref={canvasRef} className="histogram" aria-hidden="true" />
        {windowStyle && <div className="window" style={windowStyle} aria-hidden="true" />}
      </div>
    </section>
  );
}
