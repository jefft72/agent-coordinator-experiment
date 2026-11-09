/// <reference lib="dom" />
import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test';

export type LoadState = 'loading' | 'reveal' | 'ready' | 'bypassed' | 'failed';
export type RenderState = 'ready' | 'fallback' | 'failed';

export const SETTLED_LOAD_STATES: readonly LoadState[] = ['ready', 'bypassed', 'failed'];
export const SETTLED_RENDER_STATES: readonly RenderState[] = ['ready', 'fallback', 'failed'];

export const INTRO_STORAGE_KEY = 'jt:intro';

/** Patterns that must never appear in rendered copy. */
export const FORBIDDEN_TEXT = {
  staleDates: /\bgraduat(?:ion|ing)\b|\bexpected\b|\bclass of\b/i,
  phone: /(?:\+1[ .-]?)?\(?\b\d{3}\)?[ .-]\d{3}[ .-]\d{4}\b/,
  emDash: /—/,
  inflatedClaims: /\b(grand prize|overall winner|first place|1st place|best overall)\b/i,
} as const;

export function stateRegex(states: readonly string[]): RegExp {
  return new RegExp(`^(${states.join('|')})$`);
}

export function htmlRoot(page: Page): Locator {
  return page.locator('html');
}

export function scene(page: Page): Locator {
  return page.getByTestId('scene');
}

export function intro(page: Page): Locator {
  return page.getByTestId('intro');
}

export function skipIntroButton(page: Page): Locator {
  return page.locator('button[data-testid="skip-intro"]');
}

export function siteHeader(page: Page): Locator {
  return page.locator('header[data-testid="site-header"]');
}

/** The home document, which stays mounted (hidden) while a world is shown. */
export function home(page: Page): Locator {
  return page.locator('#home[data-testid="home"]');
}

/** The container of the current world route, present only while a world is rendered. */
export function worldRoot(page: Page): Locator {
  return page.locator('#world[data-testid="world"]');
}

/** The one persistent Back control in the header while a world is the document. */
export function headerBack(page: Page): Locator {
  return page.getByTestId('back-to-work');
}

/** The clone that flies between the gallery and a world's hero while a transition runs. */
export function flightClone(page: Page): Locator {
  return page.locator('.flight');
}

export function galleryPanel(page: Page, id: string): Locator {
  return page.getByTestId(`gallery-panel-${id}`);
}

export function galleryEnter(page: Page, id: string): Locator {
  return page.getByTestId(`gallery-enter-${id}`);
}

export function galleryAward(page: Page, id: string): Locator {
  return page.getByTestId(`gallery-award-${id}`);
}

export function contributionTab(page: Page, project: string, id: string): Locator {
  return page.locator(`button[data-testid="contribution-${project}-${id}"]`);
}

export function contributionPanel(page: Page, project: string): Locator {
  return page.locator(`[data-testid="contribution-panel-${project}"]`);
}

export function flowStep(page: Page, project: string, id: string): Locator {
  return page.locator(`[data-testid="flow-step-${project}-${id}"]`);
}

/** The height of the opening, which is also the scroll distance of the handoff. */
export function openingHeight(page: Page): Promise<number> {
  return page.evaluate(() => document.getElementById('opening')?.offsetHeight ?? 0);
}

export async function scrollTo(page: Page, top: number): Promise<void> {
  await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), top);
}

export function scrollY(page: Page): Promise<number> {
  return page.evaluate(() => window.scrollY);
}

/** Scrolls the element to the top of the viewport instantly and lets the zone tracker settle. */
export async function scrollIntoView(locator: Locator, block: ScrollLogicalPosition = 'start'): Promise<void> {
  await locator.evaluate((el, block) => el.scrollIntoView({ block, behavior: 'instant' }), block);
  await locator.page().waitForTimeout(150);
}

/** WCAG contrast ratio between two CSS rgb()/rgba() colours; an alpha below 1 is treated as opaque for a conservative check. */
export function contrastRatio(foreground: string, background: string): number {
  const channel = (value: number) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  const luminance = (color: string) => {
    const match = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (!match) throw new Error(`unparsable colour ${color}`);
    return 0.2126 * channel(Number(match[1])) + 0.7152 * channel(Number(match[2])) + 0.0722 * channel(Number(match[3]));
  };
  const a = luminance(foreground);
  const b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** Skips the current test unless it runs in the named project. */
export function skipUnlessProject(testInfo: TestInfo, ...names: string[]): void {
  test.skip(!names.includes(testInfo.project.name), `${names.join(' or ')} project only`);
}

/** Waits for html[data-load-state] to settle on one of the given states and returns it. */
export async function waitForLoadState(
  page: Page,
  states: readonly LoadState[],
  timeout = 15_000,
): Promise<LoadState> {
  await expect(htmlRoot(page)).toHaveAttribute('data-load-state', stateRegex(states), { timeout });
  return (await htmlRoot(page).getAttribute('data-load-state')) as LoadState;
}

/** Waits for [data-testid="scene"][data-render-state] to settle on one of the given states. */
export async function waitForRenderState(
  page: Page,
  states: readonly RenderState[],
  timeout = 15_000,
): Promise<RenderState> {
  await expect(scene(page)).toHaveAttribute('data-render-state', stateRegex(states), { timeout });
  return (await scene(page).getAttribute('data-render-state')) as RenderState;
}

/**
 * Records every value html[data-load-state] takes, in order, from before the
 * app mounts. Call before navigation and read the result with loadStateHistory.
 */
export async function recordLoadStates(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const history: string[] = [];
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        if (record.oldValue !== null && record.oldValue !== history[history.length - 1]) history.push(record.oldValue);
      }
      const current = document.documentElement.getAttribute('data-load-state');
      if (current !== null && current !== history[history.length - 1]) history.push(current);
    });
    observer.observe(document, { subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ['data-load-state'] });
    (window as unknown as { __loadStates: string[] }).__loadStates = history;
  });
}

/** The load states recorded by recordLoadStates, oldest first. */
export function loadStateHistory(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as unknown as { __loadStates?: string[] }).__loadStates ?? []);
}

/**
 * Counts every flight clone ever attached to the body, from before the app
 * mounts, so a test can prove that no flight happened at all (reduced motion)
 * rather than only that none is left.
 */
export async function recordFlights(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const counter = { count: 0 };
    (window as unknown as { __flights: { count: number } }).__flights = counter;
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        record.addedNodes.forEach((node) => {
          if (node instanceof HTMLElement && node.classList.contains('flight')) counter.count += 1;
        });
      }
    });
    const start = () => observer.observe(document.body, { childList: true });
    if (document.body) start();
    else document.addEventListener('DOMContentLoaded', start, { once: true });
  });
}

/** The number of flight clones recorded by recordFlights. */
export function flightCount(page: Page): Promise<number> {
  return page.evaluate(() => (window as unknown as { __flights?: { count: number } }).__flights?.count ?? 0);
}

/** Durations of every User Timing measure with the given name, in the order they were recorded. */
export function measureDurations(page: Page, name: string): Promise<number[]> {
  return page.evaluate((name) => performance.getEntriesByName(name, 'measure').map((entry) => entry.duration), name);
}

/** Returns the first value of html[data-load-state] observed after navigation. */
export async function firstLoadState(page: Page, timeout = 10_000): Promise<string> {
  const handle = await page.waitForFunction(
    () => document.documentElement.dataset.loadState ?? null,
    undefined,
    { polling: 'raf', timeout },
  );
  const value = await handle.jsonValue();
  await handle.dispose();
  return String(value);
}

/** Navigates, waits for the loader to settle, and waits for web fonts. */
export async function gotoAndSettle(page: Page, path: string, timeout = 15_000): Promise<LoadState> {
  await page.goto(path);
  const state = await waitForLoadState(page, SETTLED_LOAD_STATES, timeout);
  await page.evaluate(() => document.fonts.ready);
  return state;
}

export interface ConsoleLog {
  consoleErrors: string[];
  pageErrors: string[];
  failedRequests: string[];
}

/** Records console errors, uncaught page errors, and failed network requests. Nothing is filtered. */
export function collectConsoleErrors(page: Page): ConsoleLog {
  const log: ConsoleLog = { consoleErrors: [], pageErrors: [], failedRequests: [] };
  page.on('console', (message) => {
    if (message.type() === 'error') log.consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => log.pageErrors.push(error.message));
  page.on('response', (response) => {
    if (response.status() >= 400) log.failedRequests.push(`${response.status()} ${response.url()}`);
  });
  page.on('requestfailed', (request) => {
    log.failedRequests.push(`failed ${request.url()} (${request.failure()?.errorText ?? 'unknown'})`);
  });
  return log;
}

export function expectCleanLog(log: ConsoleLog): void {
  expect(log.pageErrors, `uncaught page errors:\n${log.pageErrors.join('\n')}`).toEqual([]);
  expect(log.consoleErrors, `console errors:\n${log.consoleErrors.join('\n')}`).toEqual([]);
  expect(log.failedRequests, `failed requests:\n${log.failedRequests.join('\n')}`).toEqual([]);
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Resolves the bounding box or fails with the selector in the message. */
export async function requireBox(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox();
  expect(box, `${locator.toString()} has no bounding box`).not.toBeNull();
  return box as Box;
}

/**
 * Asserts the element's top edge lies inside the viewport. Polls so smooth
 * scrolling and layout settling cannot make it flaky.
 */
export async function expectInViewport(locator: Locator, viewportHeight?: number): Promise<void> {
  const page = locator.page();
  const height = viewportHeight ?? page.viewportSize()?.height ?? 0;
  await expect
    .poll(
      async () => {
        const box = await locator.boundingBox();
        if (!box) return 'no bounding box';
        if (box.y < -1) return `top ${Math.round(box.y)} is above the viewport`;
        if (box.y >= height) return `top ${Math.round(box.y)} is below the ${height}px viewport`;
        return 'in viewport';
      },
      { message: `${locator.toString()} should be within the viewport` },
    )
    .toBe('in viewport');
}

/** Asserts the element's whole box lies inside the viewport, polling while layout settles. */
export async function expectFullyInViewport(locator: Locator, label?: string): Promise<void> {
  const page = locator.page();
  const viewport = page.viewportSize() ?? { width: 0, height: 0 };
  await expect
    .poll(
      async () => {
        const box = await locator.boundingBox();
        if (!box) return 'no bounding box';
        if (box.width < 1 || box.height < 1) return 'empty box';
        if (box.y < -1) return `top ${Math.round(box.y)} is above the viewport`;
        if (box.y + box.height > viewport.height + 1) return `bottom ${Math.round(box.y + box.height)} is below the ${viewport.height}px viewport`;
        if (box.x < -1) return `left ${Math.round(box.x)} is left of the viewport`;
        if (box.x + box.width > viewport.width + 1) return `right ${Math.round(box.x + box.width)} is right of the ${viewport.width}px viewport`;
        return 'in viewport';
      },
      { message: `${label ?? locator.toString()} should be fully within the first viewport` },
    )
    .toBe('in viewport');
}

export async function expectAtLeastOne(locator: Locator, description?: string): Promise<void> {
  await expect
    .poll(() => locator.count(), { message: description ?? `${locator.toString()} should exist` })
    .toBeGreaterThan(0);
}

/** Scrolls through the whole document in viewport-sized steps and ends at the bottom. */
export async function scrollThroughPage(page: Page, pause = 120): Promise<void> {
  await page.evaluate(async (pauseMs) => {
    const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    const step = Math.max(200, Math.floor(window.innerHeight * 0.8));
    let previous = -1;
    for (let i = 0; i < 200 && window.scrollY !== previous; i += 1) {
      previous = window.scrollY;
      window.scrollBy({ top: step, behavior: 'instant' });
      await sleep(pauseMs);
    }
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
    await sleep(pauseMs);
  }, pause);
}

export async function scrollToTop(page: Page): Promise<void> {
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
}

export function documentScrollWidth(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth);
}

export function focusedHref(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const active = document.activeElement;
    return active instanceof HTMLAnchorElement ? active.getAttribute('href') : null;
  });
}

/** A short description of the focused element: its test id, or its tag and id, so a failure names what actually had focus. */
export function focusedDescription(page: Page): Promise<string> {
  return page.evaluate(() => {
    const active = document.activeElement;
    if (!active) return 'none';
    const testId = active.getAttribute('data-testid');
    if (testId) return `[data-testid=${testId}]`;
    const hotspot = active.getAttribute('data-hotspot');
    if (hotspot) return `[data-hotspot=${hotspot}]`;
    const id = active.id ? `#${active.id}` : '';
    const href = active.getAttribute('href');
    return `${active.tagName.toLowerCase()}${id}${href ? `[href=${href}]` : ''}`;
  });
}

/** Presses Tab until the locator is focused. Returns false when the budget runs out. */
export async function tabUntilFocused(page: Page, locator: Locator, maxTabs = 12): Promise<boolean> {
  for (let i = 0; i < maxTabs; i += 1) {
    await page.keyboard.press('Tab');
    if (await locator.evaluate((el) => el === document.activeElement)) return true;
  }
  return false;
}

/** Presses Shift+Tab until the focused anchor has the given href. */
export async function shiftTabUntilHref(page: Page, href: string, maxTabs = 12): Promise<boolean> {
  for (let i = 0; i < maxTabs; i += 1) {
    if ((await focusedHref(page)) === href) return true;
    await page.keyboard.press('Shift+Tab');
  }
  return (await focusedHref(page)) === href;
}

/**
 * Asserts that the heading of the section `#id` has been scrolled into place:
 * below the fixed header and near it, unless the document cannot scroll any
 * further, in which case the heading must at least be fully inside the
 * viewport. Polls because smooth scrolling may still be in flight.
 */
export async function expectAnchorPlaced(page: Page, id: string): Promise<void> {
  const headerBox = await requireBox(siteHeader(page));
  const headerBottom = headerBox.y + headerBox.height;
  const viewportHeight = page.viewportSize()?.height ?? 0;
  const heading = page.locator(`#${id} h2, #${id} h3`).first();
  await expect
    .poll(
      async () => {
        const box = await heading.boundingBox();
        if (!box) return 'no box';
        const atBottom = await page.evaluate(
          () => Math.ceil(window.scrollY + window.innerHeight) >= document.documentElement.scrollHeight - 1,
        );
        if (box.y < headerBottom - 1) return `top ${Math.round(box.y)} is under the ${Math.round(headerBottom)}px header`;
        if (box.y + box.height > viewportHeight) return `bottom ${Math.round(box.y + box.height)} is below the viewport`;
        if (!atBottom && box.y > headerBottom + 120) return `top ${Math.round(box.y)} is far below the header at scrollY ${await page.evaluate(() => window.scrollY)}`;
        return 'placed';
      },
      { message: `#${id} heading placement`, timeout: 8_000 },
    )
    .toBe('placed');
}

/**
 * Asserts that the home scene `#id` has been brought to the top of the
 * viewport: its top edge at or just under the fixed header. The gallery,
 * experience and ventures scenes pad for the header themselves, so their
 * top may sit at 0; the About scene has a scroll margin of the header height.
 */
export async function expectScenePlaced(page: Page, id: string): Promise<void> {
  const headerBox = await requireBox(siteHeader(page));
  await expect
    .poll(
      async () => {
        const box = await page.locator(`#${id}`).boundingBox();
        if (!box) return 'no box';
        if (box.y < -2) return `top ${Math.round(box.y)} is above the viewport`;
        if (box.y > headerBox.height + 2) return `top ${Math.round(box.y)} is below the header`;
        return 'placed';
      },
      { message: `#${id} should start at the top of the viewport`, timeout: 8_000 },
    )
    .toBe('placed');
}

/** Resolves once window.scrollY has not changed for `quiet` milliseconds. */
export async function waitForScrollIdle(page: Page, quiet = 300, timeout = 8_000): Promise<void> {
  await page.evaluate(
    ({ quiet, timeout }) =>
      new Promise<void>((resolve) => {
        const started = performance.now();
        let last = window.scrollY;
        let since = performance.now();
        const tick = () => {
          const now = performance.now();
          if (window.scrollY !== last) {
            last = window.scrollY;
            since = now;
          }
          if (now - since >= quiet || now - started >= timeout) resolve();
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
    { quiet, timeout },
  );
}

/* Route destinations ------------------------------------------------------ */

export type HomeScene = 'hackathons' | 'experience' | 'ventures' | 'about' | 'contact';

export interface DestinationCase {
  /** The route id, which also names the world's test id, heading id and Back link. */
  id: 'animalabs' | 'opencraft' | 'diffex' | 'uplate' | 'judi' | 'rtx' | 'background';
  /** The query that addresses the destination, relative to the deployment base. */
  query: string;
  /** The world's heading. */
  title: RegExp;
  /** The home scene a direct load's Back returns to. */
  parent: HomeScene;
  /** The test id of the home control that enters the destination, when one single control does. */
  origin?: string;
  /** Project destinations with an award and a picture. */
  hackathon?: boolean;
}

export const DESTINATIONS: readonly DestinationCase[] = [
  { id: 'animalabs', query: '?project=animalabs', title: /^AnimaLabs$/, parent: 'hackathons', origin: 'gallery-enter-animalabs', hackathon: true },
  { id: 'opencraft', query: '?project=opencraft', title: /^OpenCraft$/, parent: 'hackathons', origin: 'gallery-enter-opencraft', hackathon: true },
  { id: 'judi', query: '?experience=judi', title: /^Judi\s*Health$/, parent: 'experience', origin: 'experience-enter-judi' },
  { id: 'rtx', query: '?experience=rtx', title: /^Purdue Data Mine \/ RTX$/, parent: 'experience', origin: 'experience-enter-rtx' },
  { id: 'diffex', query: '?project=diffex', title: /^Diffex$/, parent: 'ventures', origin: 'ventures-enter-diffex' },
  { id: 'uplate', query: '?project=uplate', title: /^UPlate$/, parent: 'ventures', origin: 'ventures-enter-uplate' },
  { id: 'background', query: '?view=background', title: /^Background$/, parent: 'about' },
];

/** The world article of a destination, by the test id the helpers give it. */
export function worldArticle(page: Page, id: DestinationCase['id']): Locator {
  return page.getByTestId(id === 'background' ? 'background-world' : `world-${id}`);
}

/** The single h1 of a world. */
export function worldTitle(page: Page, id: DestinationCase['id']): Locator {
  return page.locator(`h1#world-title-${id}`);
}

/** The world's expanding hero surface. */
export function worldVisual(page: Page): Locator {
  return worldRoot(page).locator('[data-world-visual]').first();
}

/** True when the URL addresses no world: no project, experience or view parameter (other parameters such as intro=skip may remain). */
export function isHomeUrl(page: Page): boolean {
  const params = new URL(page.url()).searchParams;
  return !params.has('project') && !params.has('experience') && !params.has('view');
}

/** The pathname and query of the current URL, so root and subpath builds share one assertion. */
export function currentRoute(page: Page): { pathname: string; search: string; hash: string } {
  const url = new URL(page.url());
  return { pathname: url.pathname, search: url.search, hash: url.hash };
}

/**
 * Waits until a world is the document: the route is marked, no transition is
 * running, the world container is present with its article, and the home is
 * hidden. The flight clone must be gone.
 */
export async function expectWorldSettled(page: Page, id: DestinationCase['id'], timeout = 10_000): Promise<void> {
  await expect(htmlRoot(page)).toHaveAttribute('data-route', 'world', { timeout });
  await expect(htmlRoot(page)).not.toHaveAttribute('data-transition', /.+/, { timeout });
  await expect(page.locator('main[data-phase]')).toHaveAttribute('data-phase', 'world', { timeout });
  await expect(worldArticle(page, id)).toBeVisible({ timeout });
  await expect(home(page)).toBeHidden();
  await expect(flightClone(page)).toHaveCount(0);
  await expect(siteHeader(page)).toHaveAttribute('data-mode', 'world');
}

/**
 * Waits until the home is the document again: route idle, home visible, the
 * world container removed and no flight left behind.
 */
export async function expectHomeSettled(page: Page, timeout = 10_000): Promise<void> {
  await expect(htmlRoot(page)).toHaveAttribute('data-route', 'home', { timeout });
  await expect(htmlRoot(page)).not.toHaveAttribute('data-transition', /.+/, { timeout });
  await expect(page.locator('main[data-phase]')).toHaveAttribute('data-phase', 'idle', { timeout });
  await expect(home(page)).toBeVisible();
  await expect(worldRoot(page)).toHaveCount(0);
  await expect(flightClone(page)).toHaveCount(0);
  await expect(siteHeader(page)).toHaveAttribute('data-mode', 'home');
}

/**
 * Activates a home control that enters a world with an ordinary click: it is
 * scrolled into view first so the reader's scroll position is a real one.
 */
export async function enterFrom(page: Page, origin: Locator): Promise<{ scrollY: number }> {
  await origin.scrollIntoViewIfNeeded();
  await page.waitForTimeout(150);
  const before = await scrollY(page);
  await origin.click();
  return { scrollY: before };
}
