/// <reference lib="dom" />
import { test, expect, type Page } from '@playwright/test';
import { projectById } from '../src/content/site';
import {
  DESTINATIONS,
  collectConsoleErrors,
  currentRoute,
  isHomeUrl,
  enterFrom,
  expectCleanLog,
  expectHomeSettled,
  expectScenePlaced,
  expectWorldSettled,
  focusedDescription,
  galleryEnter,
  gotoAndSettle,
  headerBack,
  scrollIntoView,
  scrollThroughPage,
  scrollY,
  skipUnlessProject,
  waitForRenderState,
  worldArticle,
  worldTitle,
} from './helpers';

const BASE_PATH = '/agent-coordinator-experiment/';
const ASSET_PATTERN = /\.(?:woff2?|ttf|otf|png|jpe?g|svg|webp|avif|gif)$/i;
const UNDER_BASE = new RegExp(`^(?:https?://[^/]+)?${BASE_PATH.replace(/\//g, '\\/')}`);

test.use({ baseURL: `http://localhost:4174${BASE_PATH}` });

/** Every image on the page decodes from a URL under the base path. */
async function expectImagesUnderBase(page: Page, scope: string): Promise<void> {
  const images = page.locator(`${scope} img`);
  const count = await images.count();
  expect(count, `${scope} should render at least one image`).toBeGreaterThan(0);
  for (let i = 0; i < count; i += 1) {
    const image = images.nth(i);
    const src = await image.getAttribute('src');
    expect(src ?? '', `image src ${src} should start with ${BASE_PATH}`).toMatch(UNDER_BASE);
    if (await image.isHidden()) continue;
    await expect
      .poll(() => image.evaluate((node) => (node as HTMLImageElement).naturalWidth), { message: `image ${src} should decode` })
      .toBeGreaterThan(0);
  }
}

test.describe('project page base', () => {
  test('assets, fonts, the scene and every route href resolve under the base path', async ({ page }, testInfo) => {
    skipUnlessProject(testInfo, 'desktop');
    const log = collectConsoleErrors(page);
    const requestedUrls: string[] = [];
    page.on('request', (request) => requestedUrls.push(request.url()));

    // Relative to the baseURL, so this lands on /agent-coordinator-experiment/?intro=skip.
    await gotoAndSettle(page, '?intro=skip');
    expect(currentRoute(page).pathname).toBe(BASE_PATH);
    const renderState = await waitForRenderState(page, ['ready', 'fallback']);
    testInfo.annotations.push({ type: 'render-state', description: renderState });

    await scrollThroughPage(page);
    await expectImagesUnderBase(page, '#home');

    // Every link into a destination is written against the base, on the gallery, the scenes and the personal terminal.
    const hrefs = await page.locator('#home a[href*="?project="], #home a[href*="?experience="], #home a[href*="?view="]').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('href') ?? ''));
    expect(hrefs.length).toBeGreaterThanOrEqual(DESTINATIONS.length);
    for (const href of hrefs) expect(href, `route href ${href}`).toMatch(new RegExp(`^${BASE_PATH.replace(/\//g, '\\/')}\\?`));
    for (const destination of DESTINATIONS) expect(hrefs.some((href) => href.endsWith(destination.query)), `a link to ${destination.query} exists`).toBe(true);

    const fonts = await page.evaluate(async () => {
      const faces: FontFace[] = [];
      document.fonts.forEach((face) => {
        if (face.family.replace(/["']/g, '').startsWith('Archivo')) faces.push(face);
      });
      await Promise.allSettled(faces.map((face) => face.load()));
      return {
        faces: faces.map((face) => ({ family: face.family, weight: face.weight, status: face.status })),
        extraCondensedBlack: document.fonts.check("900 16px 'Archivo ExtraCondensed'"),
      };
    });
    expect(fonts.faces.length, 'Archivo faces should be registered').toBeGreaterThan(0);
    const unloaded = fonts.faces.filter((face) => face.status !== 'loaded');
    expect(unloaded, `Archivo faces that did not load: ${JSON.stringify(unloaded)}`).toEqual([]);
    expect(fonts.extraCondensedBlack, 'Archivo ExtraCondensed 900 should be available').toBe(true);

    const assetUrls = requestedUrls.filter((url) => ASSET_PATTERN.test(new URL(url).pathname));
    expect(assetUrls.some((url) => /\.woff2?$/i.test(new URL(url).pathname)), 'at least one font should be requested').toBe(true);
    expect(assetUrls.some((url) => /\.(?:png|jpe?g|svg|webp|avif|gif)$/i.test(new URL(url).pathname)), 'at least one image should be requested').toBe(true);
    const offBase = assetUrls.filter((url) => !new URL(url).pathname.startsWith(BASE_PATH));
    expect(offBase, 'asset requests outside the base path').toEqual([]);

    expectCleanLog(log);
  });

  test('entering a world and returning keeps the base path, and the world draws its assets under it', async ({ page }, testInfo) => {
    skipUnlessProject(testInfo, 'desktop');
    const log = collectConsoleErrors(page);
    await gotoAndSettle(page, '?intro=skip');
    const { scrollY: left } = await enterFrom(page, galleryEnter(page, 'opencraft'));
    await expectWorldSettled(page, 'opencraft');
    expect(currentRoute(page)).toEqual({ pathname: BASE_PATH, search: '?project=opencraft', hash: '' });
    await expect(headerBack(page)).toHaveAttribute('href', `${BASE_PATH}#hackathons`);
    await expectImagesUnderBase(page, '#world');

    await page.goBack();
    await expectHomeSettled(page);
    expect(currentRoute(page).pathname).toBe(BASE_PATH);
    expect(isHomeUrl(page), `home URL, was ${page.url()}`).toBe(true);
    expect(Math.abs((await scrollY(page)) - left)).toBeLessThanOrEqual(2);
    expect(await focusedDescription(page)).toBe('[data-testid=gallery-enter-opencraft]');

    // The personal scene's photograph and the UPlate screens are public assets too.
    await scrollIntoView(page.locator('#about'));
    await expectImagesUnderBase(page, '#about');
    await enterFrom(page, page.getByTestId('ventures-enter-uplate'));
    await expectWorldSettled(page, 'uplate');
    await expectImagesUnderBase(page, '#world');
    await expect(page.locator('[data-testid^="screen-uplate-"] img')).toHaveCount(projectById.uplate.evidence.length);
    expectCleanLog(log);
  });

  for (const destination of DESTINATIONS.filter((item) => ['judi', 'uplate', 'background'].includes(item.id))) {
    test(`a direct load of ${destination.query} under the base path opens the world and Back lands on #${destination.parent}`, async ({ page }, testInfo) => {
      skipUnlessProject(testInfo, 'desktop');
      const log = collectConsoleErrors(page);
      await page.goto(destination.query);
      expect(currentRoute(page)).toEqual({ pathname: BASE_PATH, search: destination.query, hash: '' });
      await expectWorldSettled(page, destination.id);
      await expect(worldTitle(page, destination.id)).toHaveText(destination.title);
      await expect(worldArticle(page, destination.id)).toBeVisible();
      await expect(headerBack(page)).toHaveAttribute('href', `${BASE_PATH}#${destination.parent}`);
      await headerBack(page).click();
      await expectHomeSettled(page);
      expect(currentRoute(page)).toEqual({ pathname: BASE_PATH, search: '', hash: `#${destination.parent}` });
      await expectScenePlaced(page, destination.parent);
      expectCleanLog(log);
    });
  }
});
