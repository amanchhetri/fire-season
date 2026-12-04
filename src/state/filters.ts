export type Filters = {
  /** Intensity bytes 0-255 (see encodeIntensity). */
  intensity: [number, number];
  showDay: boolean;
  showNight: boolean;
  showVegetation: boolean;
  showOther: boolean;
};

export const DEFAULT_FILTERS: Filters = {
  intensity: [0, 255],
  showDay: true,
  showNight: true,
  showVegetation: true,
  showOther: true,
};

/** Category indices (see categoryOf) the toggles let through. */
export function activeCategories(f: Filters): number[] {
  const out: number[] = [];
  if (f.showVegetation && f.showDay) out.push(0);
  if (f.showVegetation && f.showNight) out.push(1);
  if (f.showOther && f.showDay) out.push(2);
  if (f.showOther && f.showNight) out.push(3);
  return out;
}

export function intensityNarrowed(f: Filters): boolean {
  return f.intensity[0] > 0 || f.intensity[1] < 255;
}
