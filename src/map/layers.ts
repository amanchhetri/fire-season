import { LayerExtension } from '@deck.gl/core';
import { DataFilterExtension } from '@deck.gl/extensions';
import type { YearBuffers } from '../data/decode';
import { activeCategories, type Filters } from '../state/filters';

/** Slot range to draw for one year, or null if the year is entirely outside the timeline window. */
export type YearSlotRange = [number, number] | null;

/**
 * DataFilterExtension maps category values to bits in the order it first sees
 * them in `filterCategories`. Our categories arrive as a binary attribute of
 * raw values 0-3, which the shader uses as bit indices directly, so the map
 * must be the identity or toggling filters hides the wrong points.
 */
export class FireFilterExtension extends DataFilterExtension {
  static extensionName = 'FireFilterExtension';
  _getCategoryKey(category: number): number {
    return category;
  }
}

/**
 * Smallest alpha any drawn point gets, after the density opacity. It keeps a
 * lone 1 MW detection visible however many points are loaded: about +33 on
 * the red channel over the near-black map. Blue is zero in the low and middle
 * of the ramp, so even this floor stacked hundreds deep climbs to gold, not white.
 */
export const MIN_POINT_ALPHA = 0.15;

/** Applies MIN_POINT_ALPHA in the vertex shader, after deck multiplies in the layer opacity. */
export class AlphaFloorExtension extends LayerExtension {
  static extensionName = 'AlphaFloorExtension';
  getShaders() {
    return {
      inject: {
        'vs:DECKGL_FILTER_COLOR': `color.a = max(color.a, ${MIN_POINT_ALPHA.toFixed(3)});`,
      },
    };
  }
}

const FILTER = new FireFilterExtension({ filterSize: 2, categorySize: 1 });
export const EXTENSIONS = [FILTER, new AlphaFloorExtension()];

/** What one point adds under the additive blend: ramp alpha times layer opacity, floored as in the shader. */
export function effectiveAlpha(byte: number, opacity: number): number {
  return Math.max((rampColor(byte)[3] / 255) * opacity, MIN_POINT_ALPHA);
}

/**
 * Ember ramp over the intensity byte. Low bytes (about 1 MW sits at byte 21)
 * stay a visible deep red on their own. Blue is zero up to byte 180 and low
 * until the top stop, so where hundreds of points stack under the additive
 * blend the sum climbs red, orange, gold instead of burning to white.
 */
const STOPS: Array<[number, [number, number, number, number]]> = [
  [0, [210, 10, 0, 80]],
  [40, [230, 18, 0, 88]],
  [110, [248, 70, 0, 104]],
  [180, [255, 118, 0, 132]],
  [255, [255, 180, 40, 170]],
];

/**
 * Cool ramp for the second year when comparing: blue-led with little red, so
 * on its own it reads blue to cyan, and where both years burned the additive
 * sum of ember and cool turns white.
 */
const COOL_STOPS: Array<[number, [number, number, number, number]]> = [
  [0, [0, 70, 220, 80]],
  [110, [10, 130, 255, 104]],
  [255, [70, 215, 255, 170]],
];

type Rgba = [number, number, number, number];

function interpolate(stops: Array<[number, Rgba]>, byte: number): Rgba {
  for (let i = 1; i < stops.length; i++) {
    const [b1, c1] = stops[i];
    if (byte <= b1) {
      const [b0, c0] = stops[i - 1];
      const t = (byte - b0) / (b1 - b0);
      return c0.map((v, k) => Math.round(v + (c1[k] - v) * t)) as Rgba;
    }
  }
  return stops[stops.length - 1][1];
}

export const rampColor = (byte: number): Rgba => interpolate(STOPS, byte);
export const coolColor = (byte: number): Rgba => interpolate(COOL_STOPS, byte);

export type Palette = 'ember' | 'cool';

/** A ramp as a left-to-right CSS gradient over bytes 0 to 255, opaque, for the colour key. */
export function rampGradient(palette: Palette): string {
  const stops = palette === 'ember' ? STOPS : COOL_STOPS;
  return `linear-gradient(90deg, ${stops.map(([b, [r, g, bl]]) => `rgb(${r}, ${g}, ${bl}) ${(b / 255) * 100}%`).join(', ')})`;
}

const lutOf = (color: (byte: number) => Rgba) => {
  const lut = new Uint8Array(256 * 4);
  for (let b = 0; b < 256; b++) lut.set(color(b), b * 4);
  return lut;
};
const LUTS: Record<Palette, Uint8Array> = { ember: lutOf(rampColor), cool: lutOf(coolColor) };

type BinaryData = {
  length: number;
  attributes: Record<string, { value: ArrayBufferView; size: number; type?: string; normalized?: boolean }>;
};

/** One data object per year and palette, built once; filter changes never rebuild arrays. */
const dataCache: Record<Palette, WeakMap<YearBuffers, BinaryData>> = { ember: new WeakMap(), cool: new WeakMap() };

function dataFor(buffers: YearBuffers, palette: Palette): BinaryData {
  let data = dataCache[palette].get(buffers);
  if (data) return data;
  const LUT = LUTS[palette];
  const colors = new Uint8Array(buffers.length * 4);
  for (let i = 0; i < buffers.length; i++) {
    const b = buffers.filterValues[2 * i + 1];
    colors.set(LUT.subarray(b * 4, b * 4 + 4), i * 4);
  }
  data = {
    length: buffers.length,
    attributes: {
      getPosition: { value: buffers.positions, size: 3 },
      getFilterValue: { value: buffers.filterValues, size: 2 },
      getFilterCategory: { value: buffers.categories, size: 1, type: 'uint8' },
      getFillColor: { value: colors, size: 4, type: 'unorm8', normalized: true },
    },
  };
  dataCache[palette].set(buffers, data);
  return data;
}

const ADDITIVE = {
  blendColorOperation: 'add',
  blendColorSrcFactor: 'src-alpha', // deck GLSL output is not premultiplied
  blendColorDstFactor: 'one',
  blendAlphaOperation: 'add',
  blendAlphaSrcFactor: 'one',
  blendAlphaDstFactor: 'one-minus-src-alpha',
  depthWriteEnabled: false,
  depthCompare: 'always',
} as const;

export type LayerOptions = { palette?: Palette; modelMatrix?: number[] };

/** Props for one year's ScatterplotLayer. modelMatrix lifts the slot (z) into height; see height.ts. */
export function fireLayerProps(buffers: YearBuffers, slotRange: YearSlotRange, filters: Filters, opts: LayerOptions = {}): object {
  const categories = activeCategories(filters);
  return {
    id: `fires-${buffers.year}`,
    data: dataFor(buffers, opts.palette ?? 'ember'),
    modelMatrix: opts.modelMatrix ?? null,
    extensions: EXTENSIONS,
    filterRange: [slotRange ?? [-1, -1], filters.intensity],
    filterCategories: categories,
    visible: slotRange !== null && categories.length > 0,
    radiusUnits: 'pixels',
    getRadius: 1,
    radiusMinPixels: 1,
    stroked: false,
    filled: true,
    pickable: true,
    parameters: ADDITIVE,
  };
}

/**
 * Layer opacity from how densely the shown detections stack on screen.
 * Across the whole country two years put hundreds of points on one pixel,
 * which the additive blend would burn to white; a two-week window or a
 * zoomed-in region has few enough that single 1 MW points need full
 * strength. Density is detections shown per screen area at this zoom
 * (normalised to a million at zoom 4.5), softened slightly by the power.
 */
export function opacityFor(zoom: number, shown: number): number {
  const density = (shown / 1e6) * 4 ** (4.5 - zoom);
  if (density <= 0) return 1;
  return Math.min(1, Math.max(0.04, 0.2 / density ** 0.85));
}

/** Point radius in pixels for a map zoom: 1 px across the country, growing gently when zoomed in. */
export function radiusForZoom(zoom: number): number {
  return Math.min(6, Math.max(1, 1.1 * 1.4 ** (zoom - 5)));
}
