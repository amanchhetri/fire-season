import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

type Layer = { id: string; type: string; 'source-layer'?: string; filter?: unknown };
type Style = {
  version: number;
  sources: Record<string, { type: string; url?: string; tiles?: string[] }>;
  layers: Layer[];
  glyphs?: string;
  sprite?: string;
};

const style = JSON.parse(readFileSync(resolve('public/basemap.json'), 'utf8')) as Style;

describe('public/basemap.json', () => {
  it('is a MapLibre style', () => {
    expect(style.version).toBe(8);
    expect(Object.keys(style.sources).length).toBeGreaterThan(0);
    expect(style.layers.length).toBeGreaterThan(0);
  });

  it('draws no boundary layer', () => {
    expect(style.layers.filter((l) => l['source-layer'] === 'boundary').map((l) => l.id)).toEqual([]);
  });

  it('has no country labels', () => {
    const bad = style.layers.filter(
      (l) => l.type === 'symbol' && (l.id.includes('country') || JSON.stringify(l.filter ?? '').includes('"country"')),
    );
    expect(bad.map((l) => l.id)).toEqual([]);
  });

  it('uses only key-free https sources', () => {
    for (const src of Object.values(style.sources)) {
      for (const url of [src.url, ...(src.tiles ?? [])].filter(Boolean) as string[]) {
        expect(url.startsWith('https://')).toBe(true);
        expect(url).not.toMatch(/key=|token=/i);
      }
    }
  });

  it('has glyphs and sprite if symbol layers remain', () => {
    if (style.layers.some((l) => l.type === 'symbol')) {
      expect(style.glyphs).toMatch(/^https:\/\//);
      expect(style.sprite).toBeTruthy();
    }
  });
});
