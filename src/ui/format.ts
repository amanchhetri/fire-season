export const fmtInt = (n: number) => Math.round(n).toLocaleString('en-US');

/** 579733 -> "580k", 1198621 -> "1.2M" */
export function fmtCompact(n: number): string {
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${Math.round(n / 1e3)}k`;
  return String(n);
}
