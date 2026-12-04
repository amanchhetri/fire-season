import type { YearBuffers } from '../../src/data/decode';
import { createLoader, defaultYears, workerDecoder } from '../../src/data/loader';
import type { Manifest, YearEntry } from '../../src/data/manifest';
import type { YearState } from '../../src/state/store';

function manifestOf(counts: number[], first = 2012): Manifest {
  const years: YearEntry[] = counts.map((points, i) => ({
    year: first + i,
    file: `fires-${first + i}.bin`,
    points,
    bytes: points * 8,
    daily: [[], [], [], []],
  }));
  return { generatedAt: '', source: '', years };
}

type Deferred<T> = { promise: Promise<T>; resolve: (v: T) => void; reject: (e: unknown) => void };
function deferred<T>(): Deferred<T> {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const flush = () => new Promise((r) => setTimeout(r, 0));
const buffersFor = (year: number): YearBuffers => ({
  year,
  length: 0,
  positions: new Float32Array(),
  filterValues: new Float32Array(),
  categories: new Uint8Array(),
  flags: new Uint8Array(),
});

function harness(manifest = manifestOf([100, 200, 300])) {
  const fetches: Array<{ file: string; signal: AbortSignal; d: Deferred<ArrayBuffer> }> = [];
  const decodes: Array<{ year: number; expected: number; d: Deferred<YearBuffers> }> = [];
  const states = new Map<number, YearState>();
  const history: Array<[number, YearState['status']]> = [];
  const loader = createLoader({
    manifest,
    fetchBin: (file, signal) => {
      const d = deferred<ArrayBuffer>();
      fetches.push({ file, signal, d });
      return d.promise;
    },
    decode: (year, _bin, expected) => {
      const d = deferred<YearBuffers>();
      decodes.push({ year, expected, d });
      return d.promise;
    },
    onChange: (year, state) => {
      states.set(year, state);
      history.push([year, state.status]);
    },
  });
  return { loader, fetches, decodes, states, history };
}

describe('defaultYears', () => {
  it('takes the newest years until the total passes a million', () => {
    expect(defaultYears(manifestOf([600000, 579733, 552312, 500000]), { phone: false }).sort()).toEqual([2014, 2015]);
    expect(defaultYears(manifestOf([900000, 400000, 300000, 200000, 150000]), { phone: false }).sort()).toEqual([
      2013, 2014, 2015, 2016,
    ]);
  });

  it('takes only the newest year on a phone', () => {
    expect(defaultYears(manifestOf([600000, 579733, 552312, 500000]), { phone: true })).toEqual([2015]);
  });

  it('takes everything when the total never passes a million', () => {
    expect(defaultYears(manifestOf([10, 20]), { phone: false }).sort()).toEqual([2012, 2013]);
  });
});

describe('createLoader', () => {
  it('goes loading then ready, passing the manifest count to decode', async () => {
    const h = harness();
    h.loader.load(2013);
    expect(h.states.get(2013)?.status).toBe('loading');
    expect(h.fetches[0].file).toBe('fires-2013.bin');
    h.fetches[0].d.resolve(new ArrayBuffer(1600));
    await flush();
    expect(h.decodes[0].expected).toBe(200);
    h.decodes[0].d.resolve(buffersFor(2013));
    await flush();
    const s = h.states.get(2013)!;
    expect(s.status).toBe('ready');
    if (s.status === 'ready') expect(s.buffers.year).toBe(2013);
  });

  it('fails on a rejected fetch and retry loads again', async () => {
    const h = harness();
    h.loader.load(2012);
    h.fetches[0].d.reject(new Error('HTTP 500'));
    await flush();
    const s = h.states.get(2012)!;
    expect(s.status).toBe('failed');
    if (s.status === 'failed') expect(s.message).toMatch(/500/);
    h.loader.retry(2012);
    expect(h.fetches).toHaveLength(2);
    expect(h.states.get(2012)?.status).toBe('loading');
    h.fetches[1].d.resolve(new ArrayBuffer(800));
    await flush();
    h.decodes[0].d.resolve(buffersFor(2012));
    await flush();
    expect(h.states.get(2012)?.status).toBe('ready');
  });

  it('fails on a decode RangeError', async () => {
    const h = harness();
    h.loader.load(2012);
    h.fetches[0].d.resolve(new ArrayBuffer(15));
    await flush();
    h.decodes[0].d.reject(new RangeError('bad length'));
    await flush();
    expect(h.states.get(2012)?.status).toBe('failed');
  });

  it('load, unload, load quickly: at most two fetches, the first aborted, ends ready', async () => {
    const h = harness();
    h.loader.load(2013);
    h.loader.unload(2013);
    h.loader.load(2013);
    expect(h.fetches.length).toBeLessThanOrEqual(2);
    expect(h.fetches[0].signal.aborted).toBe(true);
    // The stale fetch resolving late must not win or decode.
    h.fetches[0].d.resolve(new ArrayBuffer(1600));
    h.fetches[h.fetches.length - 1].d.resolve(new ArrayBuffer(1600));
    await flush();
    expect(h.decodes).toHaveLength(1);
    h.decodes[0].d.resolve(buffersFor(2013));
    await flush();
    expect(h.states.get(2013)?.status).toBe('ready');
  });

  it('discards a decode that finishes after unload', async () => {
    const h = harness();
    h.loader.load(2013);
    h.fetches[0].d.resolve(new ArrayBuffer(1600));
    await flush();
    h.loader.unload(2013);
    h.decodes[0].d.resolve(buffersFor(2013));
    await flush();
    expect(h.states.get(2013)?.status).toBe('idle');
  });

  it('ends idle when unloaded while loading even if the fetch resolves', async () => {
    const h = harness();
    h.loader.load(2013);
    h.loader.unload(2013);
    h.fetches[0].d.resolve(new ArrayBuffer(1600));
    await flush();
    expect(h.decodes).toHaveLength(0);
    expect(h.states.get(2013)?.status).toBe('idle');
  });

  it('does nothing when loading a year already loading or ready', async () => {
    const h = harness();
    h.loader.load(2013);
    h.loader.load(2013);
    expect(h.fetches).toHaveLength(1);
    h.fetches[0].d.resolve(new ArrayBuffer(1600));
    await flush();
    h.decodes[0].d.resolve(buffersFor(2013));
    await flush();
    h.loader.load(2013);
    expect(h.fetches).toHaveLength(1);
  });

  it('a failed year never changes another year', async () => {
    const h = harness();
    h.loader.load(2012);
    h.loader.load(2013);
    h.fetches[1].d.resolve(new ArrayBuffer(1600));
    await flush();
    h.decodes[0].d.resolve(buffersFor(2013));
    await flush();
    h.fetches[0].d.reject(new Error('network'));
    await flush();
    expect(h.states.get(2012)?.status).toBe('failed');
    expect(h.states.get(2013)?.status).toBe('ready');
    expect(h.history.filter(([y]) => y === 2013).map(([, s]) => s)).toEqual(['loading', 'ready']);
  });

  it('ignores years not in the manifest', () => {
    const h = harness();
    h.loader.load(1999);
    expect(h.fetches).toHaveLength(0);
  });
});

describe('workerDecoder', () => {
  type Msg = { id: number; year: number };
  class FakeWorker {
    static all: FakeWorker[] = [];
    onmessage: ((e: { data: unknown }) => void) | null = null;
    onerror: ((e: { message: string; preventDefault(): void }) => void) | null = null;
    posted: Msg[] = [];
    terminated = false;
    constructor() {
      FakeWorker.all.push(this);
    }
    postMessage(m: Msg) {
      this.posted.push(m);
    }
    terminate() {
      this.terminated = true;
    }
  }

  beforeEach(() => {
    FakeWorker.all = [];
    vi.stubGlobal('Worker', FakeWorker);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('fails in-flight decodes when the worker errors, then decodes on a fresh worker', async () => {
    const decode = workerDecoder();
    const first = decode(2024, new ArrayBuffer(8), 1);
    const w1 = FakeWorker.all[0];
    w1.onerror!({ message: 'boom', preventDefault() {} });
    await expect(first).rejects.toThrow('boom');
    expect(w1.terminated).toBe(true);

    const second = decode(2024, new ArrayBuffer(8), 1);
    expect(FakeWorker.all).toHaveLength(2);
    const w2 = FakeWorker.all[1];
    const buffers = buffersFor(2024);
    w2.onmessage!({ data: { id: w2.posted[0].id, ok: true, buffers } });
    await expect(second).resolves.toBe(buffers);
  });

  it('a worker error turns a loading year into failed, so its chip offers Retry', async () => {
    const decode = workerDecoder();
    const states: YearState[] = [];
    const loader = createLoader({
      manifest: manifestOf([1], 2024),
      fetchBin: async () => new ArrayBuffer(8),
      decode,
      onChange: (_y, st) => states.push(st),
    });
    loader.load(2024);
    await vi.waitFor(() => expect(FakeWorker.all).toHaveLength(1));
    FakeWorker.all[0].onerror!({ message: '', preventDefault() {} });
    await vi.waitFor(() => expect(states.at(-1)?.status).toBe('failed'));
  });
});
