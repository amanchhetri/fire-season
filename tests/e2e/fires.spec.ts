import { expect, test, type Page } from '@playwright/test';

type Manifest = { years: Array<{ year: number; points: number; file: string }> };

const num = async (page: Page, id: string) => Number(((await page.getByTestId(id).textContent()) ?? '').replace(/\D/g, ''));

async function open(page: Page) {
  // Keep the test off the network: no base-map tiles, glyphs or sprites.
  await page.route('https://tiles.openfreemap.org/**', (r) => r.abort());
  await page.goto('/');
}

async function manifest(page: Page): Promise<Manifest> {
  return (await (await page.request.get('/data/manifest.json')).json()) as Manifest;
}

async function waitForDefault(page: Page) {
  await expect.poll(() => num(page, 'loaded-count'), { timeout: 30_000 }).toBeGreaterThanOrEqual(1_000_000);
}

test('opens on more than a million detections, all shown', async ({ page }) => {
  await open(page);
  await waitForDefault(page);
  expect(await num(page, 'shown-count')).toBe(await num(page, 'loaded-count'));
});

test('stubble story narrows what is shown', async ({ page }) => {
  await open(page);
  await waitForDefault(page);
  await page.getByTestId('story-stubble').click();
  const shown = await num(page, 'shown-count');
  expect(shown).toBeLessThan(await num(page, 'loaded-count'));
  expect(shown).toBeGreaterThan(10_000);
});

test('play moves the window and Space stops it', async ({ page }) => {
  await open(page);
  await waitForDefault(page);
  await page.getByTestId('story-everything').click();
  await page.getByTestId('play').click();
  const seen = new Set<number>();
  const until = Date.now() + 1500;
  while (Date.now() < until) {
    seen.add(await num(page, 'shown-count'));
    await page.waitForTimeout(100);
  }
  expect(seen.size).toBeGreaterThanOrEqual(3); // changed at least twice
  await page.keyboard.press('Space');
  const a = await num(page, 'shown-count');
  await page.waitForTimeout(800);
  expect(await num(page, 'shown-count')).toBe(a);
});

test('a year that fails shows Retry and the rest keep working', async ({ page }) => {
  const m = await (async () => {
    await open(page);
    return manifest(page);
  })();
  await waitForDefault(page);
  const year = m.years[m.years.length - 4];
  await page.route(`**/data/${year.file}`, (r) => r.fulfill({ status: 500, body: 'nope' }));
  const before = await num(page, 'loaded-count');
  const chip = page.getByTestId(`year-chip-${year.year}`);
  await chip.click();
  await expect(chip).toContainText('Retry');
  expect(await num(page, 'loaded-count')).toBe(before);
  await page.unroute(`**/data/${year.file}`);
  await chip.click();
  await expect.poll(() => num(page, 'loaded-count'), { timeout: 20_000 }).toBe(before + year.points);
});

test('a truncated year file shows Retry', async ({ page }) => {
  await open(page);
  const m = await manifest(page);
  await waitForDefault(page);
  const year = m.years[m.years.length - 5];
  await page.route(`**/data/${year.file}`, async (r) => {
    const res = await r.fetch();
    const body = await res.body();
    await r.fulfill({ response: res, body: body.subarray(0, body.length - 3) });
  });
  const chip = page.getByTestId(`year-chip-${year.year}`);
  await chip.click();
  await expect(chip).toContainText('Retry');
});

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('loads one year and does not overflow sideways', async ({ page }) => {
    await open(page);
    const m = await manifest(page);
    const newest = m.years[m.years.length - 1];
    await expect.poll(() => num(page, 'loaded-count'), { timeout: 30_000 }).toBe(newest.points);
    await page.waitForTimeout(1000);
    expect(await num(page, 'loaded-count')).toBe(newest.points);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

test('credits NASA and links to FIRMS', async ({ page }) => {
  await open(page);
  await expect(page.getByText('NASA').first()).toBeAttached();
  const hrefs = await page.locator('a[href]').evaluateAll((as) => as.map((a) => a.getAttribute('href') ?? ''));
  expect(hrefs.some((h) => /earthdata\.nasa\.gov|firms\.modaps\.eosdis\.nasa\.gov/.test(h))).toBe(true);
});
