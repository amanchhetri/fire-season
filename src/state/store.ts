import { create } from 'zustand';
import type { YearBuffers } from '../data/decode';
import type { Loader } from '../data/loader';
import type { Manifest } from '../data/manifest';

export type YearState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; buffers: YearBuffers }
  | { status: 'failed'; message: string };

type FiresState = {
  manifest: Manifest | null;
  manifestError: string | null;
  loader: Loader | null;
  years: Record<number, YearState>;
  setManifest(manifest: Manifest, loader: Loader): void;
  setManifestError(message: string): void;
  setYear(year: number, state: YearState): void;
};

export const useFires = create<FiresState>()((set) => ({
  manifest: null,
  manifestError: null,
  loader: null,
  years: {},
  setManifest: (manifest, loader) => set({ manifest, loader }),
  setManifestError: (manifestError) => set({ manifestError }),
  setYear: (year, state) => set((s) => ({ years: { ...s.years, [year]: state } })),
}));

/** Ready years, ascending. */
export function readyBuffers(years: Record<number, YearState>): YearBuffers[] {
  return Object.values(years)
    .flatMap((s) => (s.status === 'ready' ? [s.buffers] : []))
    .sort((a, b) => a.year - b.year);
}
