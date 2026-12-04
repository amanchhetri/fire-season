export const fmtInt = (n: number) => Math.round(n).toLocaleString('en-US');

/** 579733 -> "580k", 1198621 -> "1.2M" */
export function fmtCompact(n: number): string {
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${Math.round(n / 1e3)}k`;
  return String(n);
}

/** "62% fewer in 2025 than 2016": plain, with A as the subject. */
export function changeText(a: number, b: number, years: { a: number; b: number }): string {
  if (b === 0) return a === 0 ? 'None in either year' : `None in ${years.b}`;
  const pct = Math.round(((a - b) / b) * 100);
  if (pct === 0) return 'About the same in both years';
  return `${Math.abs(pct)}% ${pct < 0 ? 'fewer' : 'more'} in ${years.a} than ${years.b}`;
}
