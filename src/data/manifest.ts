/** Category index: 0 vegetation-day, 1 vegetation-night, 2 other-day, 3 other-night. "Other" is type 1, 2 or 3. */
export type YearEntry = {
  year: number;
  file: string;
  points: number;
  bytes: number;
  /** [category][dayIndex] detections per IST day; each inner array has daysInYear(year) entries. */
  daily: [number[], number[], number[], number[]];
};

/** Years ascending. */
export type Manifest = { generatedAt: string; source: string; years: YearEntry[] };

export function categoryOf(night: boolean, type: number): 0 | 1 | 2 | 3 {
  if (type === 0) return night ? 1 : 0;
  return night ? 3 : 2;
}
