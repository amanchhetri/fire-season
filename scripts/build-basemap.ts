/**
 * Builds public/basemap.json from OpenFreeMap's key-free dark style.
 *
 * Borders in India are legally and politically sensitive, so every layer drawn
 * from the `boundary` source layer and every country label is removed. The
 * fire points outline the country on their own. State labels are removed too;
 * only labels for cities, towns and smaller places, and water names, stay.
 *
 * Run: npx tsx scripts/build-basemap.ts
 */
import { writeFileSync } from 'node:fs';

const SOURCE = 'https://tiles.openfreemap.org/styles/dark';

type Layer = {
  id: string;
  type: string;
  'source-layer'?: string;
  filter?: unknown;
  paint?: Record<string, unknown>;
  layout?: Record<string, unknown>;
};
type Style = { layers: Layer[]; name?: string; [k: string]: unknown };

/** Layers dropped: noise under a dense point layer, and state labels (they name disputed regions on both sides of the line of control). */
const NOISE = /^(building|aeroway|road_oneway|railway|road_area_pier|road_pier|highway_path|highway_minor|highway_name|landuse_residential|place_state)/;

/** Night-from-orbit palette: near-black land, a slightly cooler sea. */
const PAINT: Record<string, Record<string, unknown>> = {
  background: { 'background-color': '#05070c' },
  water: { 'fill-color': '#0a0e14' },
  waterway: { 'line-color': '#0c121a' },
  landcover_wood: { 'fill-color': '#090b0c', 'fill-opacity': 0.6 },
  landuse_park: { 'fill-color': '#090b0c' },
  landcover_glacier: { 'fill-color': '#101317' },
  landcover_ice_shelf: { 'fill-color': '#101317' },
};

const isBorder = (l: Layer) => l['source-layer'] === 'boundary';
const isCountryLabel = (l: Layer) =>
  l.type === 'symbol' && (l.id.includes('country') || JSON.stringify(l.filter ?? '').includes('"country"'));

async function main() {
  const res = await fetch(SOURCE, { headers: { 'User-Agent': 'fire-season-basemap-builder/1.0' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const style = (await res.json()) as Style;

  const removed: string[] = [];
  style.layers = style.layers.filter((l) => {
    const drop = isBorder(l) || isCountryLabel(l) || NOISE.test(l.id);
    if (drop) removed.push(l.id);
    return !drop;
  });
  for (const l of style.layers) {
    if (PAINT[l.id]) l.paint = { ...l.paint, ...PAINT[l.id] };
    if (l.type === 'raster') l.paint = { ...l.paint, 'raster-opacity': 0.12, 'raster-saturation': -1 };
    if (l.type === 'symbol') {
      l.paint = { ...l.paint, 'text-color': '#6b7078', 'text-halo-color': '#07080a', 'text-halo-width': 1 };
    }
    if (l.type === 'line' && l['source-layer'] === 'transportation') {
      l.paint = { ...l.paint, 'line-color': '#15181c' };
    }
  }
  style.name = 'Fire Season dark (from OpenFreeMap dark, borders and country labels removed)';

  writeFileSync('public/basemap.json', JSON.stringify(style, null, 1) + '\n');
  console.log(`kept ${style.layers.length} layers; removed ${removed.length}: ${removed.join(', ')}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
