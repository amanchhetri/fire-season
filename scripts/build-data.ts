/**
 * Downloads NASA FIRMS VIIRS (Suomi NPP) yearly India CSVs, packs them into
 * public/data/fires-<year>.bin and writes public/data/manifest.json.
 *
 * Run: npm run data
 *
 * Rows are filed by their IST year, so late-December UTC rows spill into the
 * next year's file. Re-runnable: downloads are cached in .cache/, and the
 * output bytes depend only on the input (generatedAt is the one exception).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Point } from '../src/data/codec.ts';
import type { Manifest, YearEntry } from '../src/data/manifest.ts';
import { buildYear, parseFirmsCsv } from '../src/data/pipeline.ts';

const FIRST_YEAR = 2012;
const CACHE = '.cache';
const OUT = join('public', 'data');
const SPILL_ONLY_MAX = 1000;
const USER_AGENT = 'india-fires-data-builder/1.0';
const SOURCE = 'NASA FIRMS, VIIRS 375 m active fire detections (Suomi NPP), yearly country files';

const urlFor = (year: number) =>
  `https://firms.modaps.eosdis.nasa.gov/data/country/viirs-snpp/${year}/viirs-snpp_${year}_India.csv`;

/** The CSV text for a year, or null when the source has no file for it. */
async function download(year: number): Promise<string | null> {
  const path = join(CACHE, `viirs-snpp_${year}_India.csv`);
  if (existsSync(path)) return readFileSync(path, 'utf8');
  const res = await fetch(urlFor(year), { headers: { 'User-Agent': USER_AGENT } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${year}: HTTP ${res.status}`);
  const text = await res.text();
  writeFileSync(path, text);
  return text;
}

const fmt = (n: number) => n.toLocaleString('en-IN');

async function main() {
  mkdirSync(CACHE, { recursive: true });
  mkdirSync(OUT, { recursive: true });

  const entries: YearEntry[] = [];
  let carry = new Map<number, Point[]>(); // points for later years found in earlier files
  let totalRows = 0;
  let totalDropped = 0;

  for (let year = FIRST_YEAR; ; year++) {
    process.stdout.write(`${year}: downloading… `);
    const text = await download(year);
    const spill = carry.get(year) ?? [];
    carry.delete(year);

    if (text === null) {
      console.log('no source file');
      if (spill.length) {
        if (spill.length >= SPILL_ONLY_MAX) throw new Error(`${year}: ${spill.length} spill-over points but no source file`);
        console.log(`${year}: ${fmt(spill.length)} spill-over points from ${year - 1} with no file of their own: dropped`);
        totalDropped += spill.length;
      }
      for (const [y, pts] of carry) {
        console.log(`${y}: ${fmt(pts.length)} stray points: dropped`);
        totalDropped += pts.length;
      }
      break;
    }

    const rows = text.split('\n').filter((l, i) => i > 0 && l.trim()).length;
    const { byYear, dropped } = parseFirmsCsv(text);
    const own = byYear.get(year) ?? [];
    let strays = 0;
    for (const [y, pts] of byYear) {
      if (y === year) continue;
      if (y === year + 1) carry.set(y, [...(carry.get(y) ?? []), ...pts]);
      else strays += pts.length; // an earlier year's row in this file: should not happen
    }
    const points = spill.length ? [...spill, ...own] : own;
    const { bin, entry } = buildYear(year, points);
    writeFileSync(join(OUT, entry.file), bin);
    entries.push(entry);

    totalRows += rows;
    totalDropped += dropped.malformed + dropped.outsideBbox + strays;
    console.log(
      `rows read ${fmt(rows)}, points kept ${fmt(entry.points)} (incl. ${fmt(spill.length)} from ${year - 1}), ` +
        `dropped: outside bbox ${fmt(dropped.outsideBbox)}, malformed ${fmt(dropped.malformed)}` +
        (strays ? `, wrong year ${fmt(strays)}` : ''),
    );
    carry = new Map([...carry].filter(([y]) => y > year));
  }

  const manifest: Manifest = { generatedAt: new Date().toISOString(), source: SOURCE, years: entries };
  const json = JSON.stringify(manifest);
  writeFileSync(join(OUT, 'manifest.json'), json);

  const kept = entries.reduce((a, e) => a + e.points, 0);
  console.log(
    `\n${entries.length} year files, ${fmt(kept)} points, ${fmt(totalDropped)} dropped of ${fmt(totalRows)} rows ` +
      `(${((100 * totalDropped) / totalRows).toFixed(3)} %), manifest ${(json.length / 1024).toFixed(0)} KB`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
