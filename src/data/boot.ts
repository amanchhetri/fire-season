import { useFires } from '../state/store';
import { createLoader, defaultYears, httpFetchBin, workerDecoder } from './loader';
import type { Manifest } from './manifest';

const DATA_BASE = `${import.meta.env.BASE_URL}data/`;

export const isPhone = () => typeof matchMedia === 'function' && matchMedia('(max-width: 640px)').matches;

let started = false;

/** Loads the manifest, then the default years. Safe to call more than once. */
export async function boot(): Promise<void> {
  if (started) return;
  started = true;
  const store = useFires.getState();
  let manifest: Manifest;
  try {
    const res = await fetch(`${DATA_BASE}manifest.json`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    manifest = (await res.json()) as Manifest;
  } catch (err) {
    store.setManifestError(err instanceof Error ? err.message : String(err));
    started = false;
    return;
  }
  const loader = createLoader({
    manifest,
    fetchBin: httpFetchBin(DATA_BASE),
    decode: workerDecoder(),
    onChange: (year, state) => useFires.getState().setYear(year, state),
  });
  store.setManifest(manifest, loader);
  for (const year of defaultYears(manifest, { phone: isPhone() })) loader.load(year);
}
