import type { YearState } from '../state/store';
import type { YearBuffers } from './decode';
import type { DecodeRequest, DecodeResponse } from './decode.worker';
import type { Manifest } from './manifest';

const DEFAULT_TARGET = 1_000_000;

/** Newest first until the total passes a million points; on a phone, the newest year only. */
export function defaultYears(manifest: Manifest, opts: { phone: boolean }): number[] {
  const newestFirst = [...manifest.years].sort((a, b) => b.year - a.year);
  if (opts.phone) return newestFirst.slice(0, 1).map((y) => y.year);
  const out: number[] = [];
  let total = 0;
  for (const y of newestFirst) {
    out.push(y.year);
    total += y.points;
    if (total > DEFAULT_TARGET) break;
  }
  return out;
}

export type Loader = { load(year: number): void; unload(year: number): void; retry(year: number): void };

type Deps = {
  manifest: Manifest;
  fetchBin: (file: string, signal: AbortSignal) => Promise<ArrayBuffer>;
  decode: (year: number, bin: ArrayBuffer, expected: number) => Promise<YearBuffers>;
  onChange: (year: number, state: YearState) => void;
};

/**
 * Loads years one request each. A token per year marks the current request,
 * so anything that finishes after an unload or a newer load is discarded.
 */
export function createLoader({ manifest, fetchBin, decode, onChange }: Deps): Loader {
  const status = new Map<number, YearState['status']>();
  const tokens = new Map<number, number>();
  const controllers = new Map<number, AbortController>();
  let nextToken = 1;

  const set = (year: number, state: YearState) => {
    status.set(year, state.status);
    onChange(year, state);
  };

  function start(year: number) {
    const entry = manifest.years.find((y) => y.year === year);
    if (!entry) return;
    const token = nextToken++;
    tokens.set(year, token);
    const controller = new AbortController();
    controllers.set(year, controller);
    set(year, { status: 'loading' });
    const current = () => tokens.get(year) === token;

    fetchBin(entry.file, controller.signal)
      .then((bin) => {
        if (!current()) return null;
        return decode(year, bin, entry.points);
      })
      .then(
        (buffers) => {
          if (!buffers || !current()) return;
          controllers.delete(year);
          set(year, { status: 'ready', buffers });
        },
        (err: unknown) => {
          if (!current()) return;
          controllers.delete(year);
          set(year, { status: 'failed', message: messageOf(err) });
        },
      );
  }

  return {
    load(year) {
      const s = status.get(year);
      if (s === 'loading' || s === 'ready') return;
      start(year);
    },
    unload(year) {
      if (!status.has(year) || status.get(year) === 'idle') return;
      tokens.delete(year);
      controllers.get(year)?.abort();
      controllers.delete(year);
      set(year, { status: 'idle' });
    },
    retry(year) {
      if (status.get(year) === 'failed') start(year);
    },
  };
}

function messageOf(err: unknown): string {
  if (err instanceof RangeError) return 'The file did not match the manifest.';
  if (err instanceof Error) return err.message || 'Could not load this year.';
  return 'Could not load this year.';
}

/** Fetches a year file from `base` (e.g. '/data/'), failing on any non-2xx response. */
export function httpFetchBin(base: string) {
  return async (file: string, signal: AbortSignal): Promise<ArrayBuffer> => {
    const res = await fetch(base + file, { signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.arrayBuffer();
  };
}

/** Decodes in one shared web worker, recreated after it errors; buffers move by transfer, not copy. */
export function workerDecoder() {
  let worker: Worker | null = null;
  let nextId = 1;
  const pending = new Map<number, { resolve: (b: YearBuffers) => void; reject: (e: Error) => void }>();

  const ensure = () => {
    if (worker) return worker;
    worker = new Worker(new URL('./decode.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<DecodeResponse>) => {
      const p = pending.get(e.data.id);
      if (!p) return;
      pending.delete(e.data.id);
      if (e.data.ok) p.resolve(e.data.buffers);
      else {
        const err = e.data.name === 'RangeError' ? new RangeError(e.data.message) : new Error(e.data.message);
        p.reject(err);
      }
    };
    worker.onerror = (e) => {
      // The worker may be dead. Fail what it held (those years show Retry) and
      // start a fresh worker for the next decode instead of posting into a corpse.
      e.preventDefault?.();
      for (const p of pending.values()) p.reject(new Error(e.message || 'The decoder stopped. Try again.'));
      pending.clear();
      worker?.terminate();
      worker = null;
    };
    return worker;
  };

  return (year: number, bin: ArrayBuffer, expected: number): Promise<YearBuffers> =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject });
      const req: DecodeRequest = { id, year, bin, expected };
      ensure().postMessage(req, [bin]);
    });
}
