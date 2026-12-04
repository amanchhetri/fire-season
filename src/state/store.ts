import { create } from 'zustand';
import type { YearBuffers } from '../data/decode';
import type { Manifest } from '../data/manifest';

export type YearState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; buffers: YearBuffers }
  | { status: 'failed'; message: string };

type FiresState = {
  manifest: Manifest | null;
  manifestError: string | null;
  years: Record<number, YearState>;
  setManifest(manifest: Manifest): void;
  setManifestError(message: string): void;
  setYear(year: number, state: YearState): void;
};

export const useFires = create<FiresState>()((set) => ({
  manifest: null,
  manifestError: null,
  years: {},
  setManifest: (manifest) => set({ manifest }),
  setManifestError: (manifestError) => set({ manifestError }),
  setYear: (year, state) => set((s) => ({ years: { ...s.years, [year]: state } })),
}));
