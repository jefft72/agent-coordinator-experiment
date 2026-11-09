/// <reference lib="dom" />
import { test, expect, type Page } from '@playwright/test';
import { identity, nav, hackathonProjects } from '../src/content/site';
import { INTRO_HEIGHTS, PANE_START } from '../src/intro/intro-path';
import { ASSETS_MEASURE, DRAG_SWEEP, PITCH_RANGE, YAW_STEP } from '../src/scene/laptop';
import { TERMINAL_INTERVAL_MS } from '../src/scene/terminalSpec';
import {
  SETTLED_LOAD_STATES,
  SETTLED_RENDER_STATES,
  collectConsoleErrors,
  documentScrollWidth,
  expectCleanLog,
  expectInViewport,
  focusedHref,
  galleryAward,
  galleryEnter,
  galleryPanel,
  gotoAndSettle,
  htmlRoot,
  measureDurations,
  openingHeight,
  requireBox,
  scene,
  scrollIntoView,
  scrollThroughPage,
  scrollTo,
  scrollY,
  shiftTabUntilHref,
  skipUnlessProject,
  waitForLoadState,
  waitForRenderState,
} from './helpers';

test.describe('opening', () => {
  test('name, identity, and nav are present, and the opening fills the first viewport with no chapter peek', async ({ page }) => {
    await gotoAndSettle(page, '/?intro=skip');
    await expect(htmlRoot(page)).toHaveAttribute('data-load-state', 'bypassed');

    await expect(page.locator('section#opening[data-testid="opening"]')).toBeVisible();
    await expect(page.locator('h1#name')).toHaveText('Jeffrey Tseng');

    const identityBlock = page.getByTestId('identity');
    for (const line of identity.lines) {
      await expect(identityBlock).toContainText(line);
    }

    const siteNav = page.locator('header[data-testid="site-header"] nav[data-testid="site-nav"]');
    for (const item of nav) {
      const link = siteNav.locator(`a[href="${item.href}"]`);
      await expect(link, `nav link ${item.href}`).toHaveCount(1);
      await expect(link).toHaveText(item.label);
    }

    // The first resting viewport belongs to the name: nothing of the gallery shows until the reader scrolls.
    const viewport = page.viewportSize() ?? { width: 0, height: 0 };
    const rest = await page.evaluate(() => ({
      scrollY: window.scrollY,
      openingBottom: document.getElementById('opening')!.getBoundingClientRect().bottom,
      galleryTop: document.getElementById('hackathons')!.getBoundingClientRect().top,
      headingTop: document.getElementById('hackathons-heading')!.getBoundingClientRect().top,
      nameBottom: document.getElementById('name')!.getBoundingClientRect().bottom,
    }));
    expect(rest.scrollY).toBe(0);
    expect(rest.openingBottom, 'the opening reaches the bottom of the viewport').toBeGreaterThanOrEqual(viewport.height);
    expect(rest.galleryTop, 'the gallery starts below the first viewport').toBeGreaterThanOrEqual(viewport.height);
    expect(rest.headingTop, 'the Hackathons heading is below the first viewport').toBeGreaterThanOrEqual(viewport.height);
    expect(rest.nameBottom, 'the name sits inside the first screen').toBeLessThanOrEqual(viewport.height);

    // The two wins carry their exact awards and proof in the gallery itself.
    expect(hackathonProjects).toHaveLength(2);
    for (const project of hackathonProjects) {
      const award = project.award;
      expect(award, `${project.id} should carry an award`).toBeDefined();
      if (!award) continue;
      const block = galleryAward(page, project.id);
      await expect(block).toContainText(award.event);
      for (const { outcome, title } of award.titles) {
        await expect(block).toContainText(outcome);
        await expect(block).toContainText(title);
      }
      await expect(block.locator(`a[href="${award.proof.href}"]`), `${project.id} proof link ${award.proof.href}`).toHaveCount(1);
    }
  });

  test('scene renders by default', async ({ page }, testInfo) => {
    await page.goto('/');
    const stage = scene(page);
    const canvas = stage.locator('[data-testid="scene-webgl"] canvas');
    if (testInfo.project.name === 'desktop') {
      await expect(stage).toHaveAttribute('data-render-state', 'ready', { timeout: 15_000 });
      await expect(canvas).toHaveCount(1);
      await expect(canvas).toBeVisible();
      // The one-time asset build (extrusions, keycaps, the legend, sticker, and terminal canvases) stays well
      // inside the previous artwork's geometry budget on this software renderer.
      const [build] = await measureDurations(page, ASSETS_MEASURE);
      testInfo.annotations.push({ type: 'laptop-assets-ms', description: build.toFixed(0) });
      expect(build, 'asset build time').toBeLessThan(900);
      return;
    }
    // Phones may legitimately use the compact fallback; either way the stage must settle and be consistent.
    const state = await waitForRenderState(page, ['ready', 'fallback']);
    testInfo.annotations.push({ type: 'render-state', description: state });
    if (state === 'ready') {
      await expect(canvas).toHaveCount(1);
      await expect(canvas).toBeVisible();
    } else {
      await expect(page.getByTestId('scene-fallback')).toBeVisible();
      await expect(canvas).toHaveCount(0);
    }
  });

  test('the scene never paints over readable content at any scroll position', async ({ page }, testInfo) => {
    await gotoAndSettle(page, '/?intro=skip');
    await waitForRenderState(page, SETTLED_RENDER_STATES);
    // The canvas ignores pointer events, so make it hit-testable: elementFromPoint follows paint order.
    await page.addStyleTag({ content: '[data-testid="scene"], [data-testid="scene"] * { pointer-events: auto !important; }' });
    const height = page.viewportSize()?.height ?? 900;
    const positions = [0, 0.2, 0.4, 0.6, 0.8, 1.0, 1.3, 1.8, 2.1, 2.4, 3.2].map((f) => Math.round(f * height));
    for (const y of positions) {
      await scrollTo(page, y);
      await page.waitForTimeout(250);
      const covered = await page.evaluate(() => {
        const stage = document.querySelector('[data-testid="scene"]');
        const selectors = 'h1, h2, h3, h4, p, a, button, li, .opening__identity p';
        const hits: string[] = [];
        for (const el of Array.from(document.querySelectorAll<HTMLElement>(selectors))) {
          if (el.closest('[data-testid="intro"]')) continue;
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0 || r.bottom <= 0 || r.top >= innerHeight) continue;
          const x = Math.min(innerWidth - 1, Math.max(0, r.left + Math.min(r.width, 40) / 2));
          const cy = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2));
          const top = document.elementFromPoint(x, cy);
          if (top && stage?.contains(top)) hits.push(`${el.tagName.toLowerCase()} "${(el.textContent ?? '').trim().slice(0, 24)}" at ${Math.round(cy)}`);
        }
        return hits;
      });
      expect(covered, `${testInfo.project.name}: scene paints over content at scrollY ${y}`).toEqual([]);
    }
  });

  test('?webgl=off renders the static poster of the closed laptop in its shaft without any canvas, as a one-viewport entrance', async ({ page }) => {
    await page.goto('/?webgl=off&intro=skip');
    await expect(scene(page)).toHaveAttribute('data-render-state', 'fallback', { timeout: 15_000 });
    await expect(htmlRoot(page)).toHaveAttribute('data-scene-state', 'fallback');
    await expect(htmlRoot(page)).toHaveAttribute('data-intro-runway', 'false');
    const fallback = page.getByTestId('scene-fallback');
    await expect(fallback).toBeVisible();
    await expect(fallback).toHaveAttribute('data-yaw', '0');
    // The closed machine seen from above: the lid's back with the photographed stickers over the chassis, and no screen.
    await expect(fallback.locator('g[data-part="base"]')).not.toHaveCount(0);
    await expect(fallback.locator('g[data-part="lid"]')).not.toHaveCount(0);
    await expect(fallback.locator('g[data-part="screen"]')).toHaveCount(0);
    const artwork = fallback.locator('g[data-artwork="lid"] image');
    expect(await artwork.count(), 'the artwork is mapped on the lid back in cells').toBeGreaterThanOrEqual(4);
    await expect(artwork.first()).toHaveAttribute('href', /lid-stickers\.webp$/);
    // The shaft is drawn too, member by member, so the poster is the scene's first frame and not a laptop on black.
    expect(await fallback.locator('g[data-structure="shaft"] path').count(), 'structural faces').toBeGreaterThan(40);
    await expect(page.locator('canvas')).toHaveCount(0);
    const viewport = page.viewportSize() ?? { width: 0, height: 0 };
    const lid = await requireBox(fallback.locator('g[data-part="lid"][data-face="bottom"] path').first());
    expect(lid.width / viewport.width, 'the closed lid is the dominant object').toBeGreaterThan(0.4);
    expect(lid.y, 'the lid clears the header').toBeGreaterThan(84);
    expect(lid.y + lid.height).toBeLessThan(viewport.height);

    // The poster is a one-viewport entrance: no fall runway, the control reads Enter, and it reaches the gallery at once.
    expect(await openingHeight(page), 'no scroll runway without a live scene').toBe(Math.max(560, viewport.height));
    const enter = page.getByTestId('skip-opening');
    await expect(enter).toHaveText('Enter the site');
    await expect(enter).toHaveAttribute('href', '#hackathons');

    // The poster follows the same orientation state as the scene: a half turn by keyboard still shows the stickers (the
    // lid stays shut), and Home comes back to the front.
    const control = page.getByTestId('laptop-control');
    await control.focus();
    for (let i = 0; i < 180 / YAW_STEP; i += 1) await page.keyboard.press('ArrowRight');
    await expect(htmlRoot(page)).toHaveAttribute('data-laptop-yaw', '180');
    await expect(fallback).toHaveAttribute('data-yaw', '180');
    expect(await artwork.count()).toBeGreaterThanOrEqual(4);
    await expect(fallback.locator('g[data-part="screen"]')).toHaveCount(0);
    await page.keyboard.press('Home');
    await expect(fallback).toHaveAttribute('data-yaw', '360');

    await enter.click();
    await expect(htmlRoot(page)).toHaveAttribute('data-handoff', 'done');
    const gallery = await requireBox(page.locator('section#hackathons'));
    expect(Math.round(gallery.y)).toBe(0);
    expect(await page.locator('section#hackathons').evaluate((el) => getComputedStyle(el).transform)).toBe('none');
    await expect(page.locator('h2#hackathons-heading')).toBeVisible();
  });

  /** The region keeps a gutter from the header, the viewport edges, the name, and the identity lines, and still spans most of the object. */
  async function expectRegionClear(page: Page, project: string) {
    const control = page.getByTestId('laptop-control');
    const viewport = page.viewportSize() ?? { width: 0, height: 0 };
    const box = await requireBox(control);
    const name = await requireBox(page.locator('h1#name'));
    const identity = await requireBox(page.getByTestId('identity'));
    const headerHeight = await requireBox(page.locator('header[data-testid="site-header"]')).then((r) => r.height);
    // A gutter inside the viewport, below the header, so the focus ring has room and is never cut.
    expect(box.x).toBeGreaterThanOrEqual(8);
    expect(box.y, 'the region starts below the header').toBeGreaterThanOrEqual(headerHeight + 8);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width - 8);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height - 8);
    // Most of the object stays draggable: the region is still a substantial part of the viewport.
    expect(box.width / viewport.width).toBeGreaterThan(project === 'desktop' ? 0.4 : 0.6);
    expect(box.height / viewport.height).toBeGreaterThan(0.2);
    // The region never touches the name or the identity lines, with a gutter for the focus ring.
    for (const [label, text] of [
      ['name', name],
      ['identity', identity],
    ] as const) {
      const gapX = Math.max(box.x - (text.x + text.width), text.x - (box.x + box.width));
      const gapY = Math.max(box.y - (text.y + text.height), text.y - (box.y + box.height));
      expect(Math.max(gapX, gapY), `clearance between the region and the ${label}`).toBeGreaterThanOrEqual(8);
    }
    return box;
  }

  test('the laptop region is a focusable surface over the object with a visible hint, clear of the header and the name', async ({ page }, testInfo) => {
    await gotoAndSettle(page, '/?intro=skip');
    await waitForRenderState(page, SETTLED_RENDER_STATES);
    const control = page.getByTestId('laptop-control');
    await expect(control).toHaveAttribute('role', 'application');
    await expect(control).toHaveAccessibleName(/laptop/i);
    await expect(control).toHaveAccessibleDescription(/Drag to rotate/);
    await expect(page.getByTestId('laptop-hint')).toBeVisible();
    await expect(page.getByTestId('laptop-hint')).toHaveText(/Drag to rotate/);
    await expect(page.getByTestId('view-control')).toHaveCount(0);
    await expectRegionClear(page, testInfo.project.name);
    // The header stays on top of the region, so every nav link is still the element under the pointer.
    for (const link of await page.locator('header[data-testid="site-header"] nav a').all()) {
      const r = await requireBox(link);
      const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName ?? '', [r.x + r.width / 2, r.y + r.height / 2]);
      expect(hit, `nav link at ${Math.round(r.x)},${Math.round(r.y)} is reachable`).toBe('A');
    }
    expect(await control.evaluate((el) => getComputedStyle(el).touchAction)).toMatch(/pan-y/);
  });

  test('desktop: the region measured during an offscreen resize still clears the name once the reader returns', async ({ page }, testInfo) => {
    skipUnlessProject(testInfo, 'desktop');
    await gotoAndSettle(page, '/?intro=skip');
    await waitForRenderState(page, SETTLED_RENDER_STATES);
    // Scrolled past the handoff the name is transformed away; a resize there must measure its resting box, not the animated one.
    await scrollTo(page, 1800);
    await page.waitForTimeout(300);
    await page.setViewportSize({ width: 1400, height: 900 });
    await page.waitForTimeout(400);
    await scrollTo(page, 0);
    await page.waitForTimeout(400);
    await expect(htmlRoot(page)).toHaveAttribute('data-handoff', 'rest');
    await expectRegionClear(page, 'desktop');
  });

  test('desktop: a mouse drag turns the laptop continuously past a full turn, tilts within bounds, and keys step and reset it', async ({ page }, testInfo) => {
    skipUnlessProject(testInfo, 'desktop');
    await gotoAndSettle(page, '/?intro=skip');
    await waitForRenderState(page, SETTLED_RENDER_STATES);
    const control = page.getByTestId('laptop-control');
    const box = await requireBox(control);
    const yaw = async () => Number(await htmlRoot(page).getAttribute('data-laptop-yaw'));
    const pitch = async () => Number(await htmlRoot(page).getAttribute('data-laptop-pitch'));
    // One sweep across the region, in steps, is a half turn or a little more, with no snap on release.
    const y = box.y + box.height * 0.6;
    await page.mouse.move(box.x + 10, y);
    await page.mouse.down();
    await expect(control).toHaveAttribute('data-dragging', 'true');
    for (let i = 1; i <= 10; i += 1) {
      await page.mouse.move(box.x + 10 + ((box.width - 20) * i) / 10, y);
      await page.waitForTimeout(16);
    }
    const sweep = await yaw();
    expect(sweep).toBeGreaterThan(DRAG_SWEEP * 0.85);
    expect(sweep).toBeLessThan(DRAG_SWEEP * 1.05);
    await page.mouse.up();
    await expect(control).toHaveAttribute('data-dragging', 'false');
    await page.waitForTimeout(400);
    expect(await yaw(), 'release leaves the object where it is').toBe(sweep);

    // A second sweep continues past 360 degrees without wrapping or snapping.
    await page.mouse.move(box.x + 10, y);
    await page.mouse.down();
    for (let i = 1; i <= 10; i += 1) {
      await page.mouse.move(box.x + 10 + ((box.width - 20) * i) / 10, y);
      await page.waitForTimeout(16);
    }
    await page.mouse.up();
    expect(await yaw()).toBeGreaterThan(360);
    await page.waitForTimeout(500);
    expect(await yaw()).toBeGreaterThan(360);
    await expect(scene(page)).toHaveAttribute('data-render-state', /^(ready|fallback)$/);

    // Vertical mouse travel tilts, and never beyond the bound.
    await page.mouse.move(box.x + box.width / 2, box.y + 10);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height - 10, { steps: 8 });
    await page.mouse.up();
    expect(await pitch()).toBe(PITCH_RANGE);

    // Keyboard: the region is focusable, arrows step, Home resets to the nearest front pose the short way round.
    await control.focus();
    await expect(control).toBeFocused();
    const before = await yaw();
    await page.keyboard.press('ArrowLeft');
    expect(await yaw()).toBe(before - YAW_STEP);
    await page.keyboard.press('ArrowUp');
    expect(await pitch()).toBe(PITCH_RANGE - 3);
    await page.keyboard.press('Home');
    expect((await yaw()) % 360).toBe(0);
    expect(await pitch()).toBe(0);
    // Arrow keys on the region never scroll the page.
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });

  test('mobile: a vertical touch over the laptop scrolls the page natively and a horizontal one turns it', async ({ page }, testInfo) => {
    skipUnlessProject(testInfo, 'mobile');
    await gotoAndSettle(page, '/?intro=skip');
    await waitForRenderState(page, SETTLED_RENDER_STATES);
    const control = page.getByTestId('laptop-control');
    const box = await requireBox(control);
    const client = await page.context().newCDPSession(page);
    const touch = async (points: Array<[number, number]>) => {
      const [x0, y0] = points[0];
      await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] });
      for (const [x, y] of points.slice(1)) {
        await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
        await page.waitForTimeout(16);
      }
      await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    const cx = box.x + box.width / 2;
    // Vertical: the page scrolls and the orientation is untouched.
    await touch(Array.from({ length: 9 }, (_, i) => [cx, box.y + box.height - 20 - i * 30] as [number, number]));
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.scrollY), 'a vertical touch scrolls the page').toBeGreaterThan(60);
    expect(await htmlRoot(page).getAttribute('data-laptop-yaw')).toBeNull();
    await scrollTo(page, 0);
    // The fling from the vertical touch may still be running; wait until the page has actually come to rest.
    await expect.poll(async () => {
      const a = await page.evaluate(() => window.scrollY);
      await page.waitForTimeout(120);
      return Math.abs((await page.evaluate(() => window.scrollY)) - a);
    }).toBe(0);
    const resting = await page.evaluate(() => window.scrollY);
    // Horizontal: the object turns and the page stays exactly where it was.
    const cy = box.y + box.height / 2;
    await touch(Array.from({ length: 9 }, (_, i) => [box.x + 20 + ((box.width - 40) * i) / 8, cy] as [number, number]));
    await page.waitForTimeout(300);
    const yaw = Number(await htmlRoot(page).getAttribute('data-laptop-yaw'));
    expect(yaw).toBeGreaterThan(DRAG_SWEEP * 0.6);
    expect(await page.evaluate(() => window.scrollY), 'a horizontal touch never scrolls the page').toBe(resting);
    await expect(control).toHaveAttribute('data-dragging', 'false');
  });

  test('desktop: the terminal mock advances on its interval only while the opening is on screen and motion is allowed', async ({ page }, testInfo) => {
    skipUnlessProject(testInfo, 'desktop');
    await gotoAndSettle(page, '/?intro=skip');
    await expect(scene(page)).toHaveAttribute('data-render-state', 'ready', { timeout: 15_000 });
    await expect(htmlRoot(page)).toHaveAttribute('data-terminal-scene', '0');
    // One full interval plus slack: the mock has moved to its second state.
    await expect(htmlRoot(page)).toHaveAttribute('data-terminal-scene', '1', { timeout: TERMINAL_INTERVAL_MS + 1_500 });
    await expect(htmlRoot(page)).toHaveAttribute('data-terminal-scene', '2', { timeout: TERMINAL_INTERVAL_MS + 1_500 });

    // Covered by the first chapter: the scene is inactive and the mock holds its state.
    const end = await openingHeight(page);
    await scrollTo(page, end + 200);
    await page.waitForTimeout(350);
    await expect(scene(page)).toHaveAttribute('data-active', 'false');
    const held = await htmlRoot(page).getAttribute('data-terminal-scene');
    await page.waitForTimeout(TERMINAL_INTERVAL_MS * 2 + 400);
    expect(await htmlRoot(page).getAttribute('data-terminal-scene'), 'no state change while covered').toBe(held);

    // A hidden tab pauses it the same way, and showing it again resumes it.
    await scrollTo(page, 0);
    await page.waitForTimeout(350);
    await expect(scene(page)).toHaveAttribute('data-active', 'true');
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(scene(page)).toHaveAttribute('data-active', 'false');
    const hidden = await htmlRoot(page).getAttribute('data-terminal-scene');
    await page.waitForTimeout(TERMINAL_INTERVAL_MS * 2 + 400);
    expect(await htmlRoot(page).getAttribute('data-terminal-scene'), 'no state change while hidden').toBe(hidden);
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(scene(page)).toHaveAttribute('data-active', 'true');

    // Back at the top it resumes, and the reader's orientation is kept through the handoff and back.
    await scrollTo(page, 0);
    await page.waitForTimeout(350);
    await expect(scene(page)).toHaveAttribute('data-active', 'true');
    await expect(htmlRoot(page)).not.toHaveAttribute('data-terminal-scene', held ?? '', { timeout: TERMINAL_INTERVAL_MS + 1_500 });
    await page.getByTestId('laptop-control').focus();
    for (let i = 0; i < 180 / YAW_STEP; i += 1) await page.keyboard.press('ArrowRight');
    await expect(htmlRoot(page)).toHaveAttribute('data-laptop-yaw', '180');
    await scrollTo(page, end + 200);
    await page.waitForTimeout(350);
    await scrollTo(page, 0);
    await page.waitForTimeout(350);
    await expect(htmlRoot(page)).toHaveAttribute('data-laptop-yaw', '180');
    await expect(scene(page)).toHaveAttribute('data-render-state', /^(ready|fallback)$/);
  });

  test('desktop: under reduced motion the terminal holds one readable state and rotation still works directly', async ({ page }, testInfo) => {
    skipUnlessProject(testInfo, 'desktop');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await gotoAndSettle(page, '/?intro=skip');
    await expect(scene(page)).toHaveAttribute('data-render-state', 'ready', { timeout: 15_000 });
    await expect(htmlRoot(page)).toHaveAttribute('data-terminal-scene', '0');
    await page.waitForTimeout(TERMINAL_INTERVAL_MS * 2 + 400);
    expect(await htmlRoot(page).getAttribute('data-terminal-scene'), 'the mock never advances under reduced motion').toBe('0');
    await page.getByTestId('laptop-control').focus();
    await page.keyboard.press('ArrowRight');
    await expect(htmlRoot(page)).toHaveAttribute('data-laptop-yaw', String(YAW_STEP));
    await expect(scene(page)).toHaveAttribute('data-render-state', 'ready');
    // A live change back to no-preference lets the mock advance again without a reload.
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect(htmlRoot(page)).not.toHaveAttribute('data-terminal-scene', '0', { timeout: TERMINAL_INTERVAL_MS + 1_500 });
  });

  test('keyboard reaches the nav links in order and Enter on Hackathons scrolls to the heading', async ({ page }) => {
    await gotoAndSettle(page, '/?intro=skip');

    const expected: string[] = nav.map((item) => item.href);
    const reached: string[] = [];
    const seen: string[] = [];
    for (let i = 0; i < 16 && reached.length < expected.length; i += 1) {
      await page.keyboard.press('Tab');
      const href = await focusedHref(page);
      seen.push(href ?? `(${await page.evaluate(() => document.activeElement?.tagName ?? 'none')})`);
      if (href && expected.includes(href) && !reached.includes(href)) reached.push(href);
    }
    expect(reached, `tab sequence was: ${seen.join(' > ')}`).toEqual(expected);

    expect(await shiftTabUntilHref(page, '#hackathons'), 'Shift+Tab should return to the Hackathons link').toBe(true);
    await page.keyboard.press('Enter');
    await expectInViewport(page.locator('h2#hackathons-heading'));
  });

  test('the introduction: the stage pins for the fall, the gallery appears inside the pane and becomes the page at the end, and the way back rebuilds the rest', async ({ page }, testInfo) => {
    await gotoAndSettle(page, '/?intro=skip');
    const state = await waitForRenderState(page, SETTLED_RENDER_STATES);
    test.skip(state !== 'ready', 'the fall needs the live scene');
    await expect(htmlRoot(page)).toHaveAttribute('data-intro-live', 'true');
    const end = await openingHeight(page);
    const viewport = page.viewportSize() ?? { width: 0, height: 0 };
    expect(end, 'the introduction has its scroll runway').toBe(Math.round(INTRO_HEIGHTS * Math.max(560, viewport.height)));
    await expect(htmlRoot(page)).toHaveAttribute('data-intro-stage', 'rest');
    const gallery = page.locator('section#hackathons');
    const rect = () => gallery.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height), visibility: getComputedStyle(el).visibility, transform: getComputedStyle(el).transform };
    });

    // The fall: the stage stays pinned, the name has left, and the gallery is hidden rather than rising under the stage.
    await scrollTo(page, Math.round(end * 0.45));
    await page.waitForTimeout(300);
    await expect(htmlRoot(page)).toHaveAttribute('data-intro-stage', 'fall');
    await expect(htmlRoot(page)).toHaveAttribute('data-handoff', 'moving');
    expect(Math.round((await requireBox(page.locator('.opening__stage'))).y), 'the stage is pinned').toBe(0);
    expect(Number(await page.locator('h1#name').evaluate((el) => getComputedStyle(el).opacity)), 'the name has left').toBeLessThan(0.05);
    expect((await rect()).visibility).toBe('hidden');
    await expect(scene(page)).toHaveAttribute('data-active', 'true');
    expect(await page.locator('[data-testid="laptop-control"]').evaluate((el) => getComputedStyle(el).pointerEvents), 'the drag surface gives up the object during the fall').toBe('none');

    // The pane: the live gallery is inside a centred rectangle of the viewport's aspect, visible, and growing.
    await scrollTo(page, Math.round(end * (PANE_START + 0.1)));
    await page.waitForTimeout(300);
    await expect(htmlRoot(page)).toHaveAttribute('data-intro-stage', 'pane');
    const inPane = await rect();
    expect(inPane.visibility).toBe('visible');
    expect(inPane.transform).not.toBe('none');
    expect(inPane.width).toBeGreaterThan(viewport.width * 0.3);
    expect(inPane.width).toBeLessThan(viewport.width * 0.9);
    expect(Math.abs(inPane.x + inPane.width / 2 - viewport.width / 2), 'centred horizontally').toBeLessThan(4);
    expect(inPane.y).toBeGreaterThan(0);
    await expect(page.locator('h2#hackathons-heading')).toBeVisible();
    await scrollTo(page, Math.round(end * 0.96));
    await page.waitForTimeout(300);
    const nearEnd = await rect();
    expect(nearEnd.width).toBeGreaterThan(inPane.width);
    expect(nearEnd.width).toBeLessThanOrEqual(viewport.width);

    // The end: the gallery is exactly the page, untransformed, the scene has stopped, and the stage is hidden.
    await scrollTo(page, end);
    await page.waitForTimeout(350);
    await expect(htmlRoot(page)).toHaveAttribute('data-intro-stage', 'done');
    await expect(htmlRoot(page)).toHaveAttribute('data-handoff', 'done');
    const landed = await rect();
    expect([landed.x + 0, landed.y + 0, landed.width]).toEqual([0, 0, viewport.width]);
    expect(landed.transform).toBe('none');
    await expect(scene(page)).toHaveAttribute('data-active', 'false');
    expect(await page.locator('section#opening').evaluate((el) => getComputedStyle(el).visibility)).toBe('hidden');
    await expect(page.locator('h2#hackathons-heading')).toBeVisible();
    await expect(page.getByTestId('skip-opening')).toBeHidden();

    // Back up: the same points rebuild the same world, and the rest is the rest again.
    await scrollTo(page, Math.round(end * (PANE_START + 0.1)));
    await page.waitForTimeout(300);
    expect(await rect()).toEqual(inPane);
    await scrollTo(page, 0);
    await page.waitForTimeout(350);
    await expect(htmlRoot(page)).toHaveAttribute('data-intro-stage', 'rest');
    await expect(scene(page)).toHaveAttribute('data-active', 'true');
    await expect(page.locator('h1#name')).toBeVisible();
    expect(Number(await page.locator('h1#name').evaluate((el) => getComputedStyle(el).opacity))).toBe(1);
    expect(await page.locator('[data-testid="laptop-control"]').evaluate((el) => getComputedStyle(el).pointerEvents)).not.toBe('none');
    testInfo.annotations.push({ type: 'intro-height', description: String(end) });
  });

  test('Skip intro reaches the gallery landing at once, from the keyboard, with focus on the section and no replay on the way back', async ({ page }) => {
    await gotoAndSettle(page, '/?intro=skip');
    await waitForRenderState(page, SETTLED_RENDER_STATES);
    const skip = page.getByTestId('skip-opening');
    await expect(skip).toBeVisible();
    await skip.focus();
    await expect(skip).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(htmlRoot(page)).toHaveAttribute('data-handoff', 'done');
    expect(await scrollY(page)).toBe(await openingHeight(page));
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('hackathons');
    const viewport = page.viewportSize() ?? { width: 0, height: 0 };
    const gallery = await requireBox(page.locator('section#hackathons'));
    expect([Math.round(gallery.x) + 0, Math.round(gallery.y) + 0, Math.round(gallery.width)]).toEqual([0, 0, viewport.width]);
    // Nothing invisible sits over the landing: the gallery's own control is what the pointer finds.
    const enter = await requireBox(galleryEnter(page, 'animalabs'));
    const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('[data-testid]')?.getAttribute('data-testid') ?? '', [enter.x + enter.width / 2, enter.y + enter.height / 2]);
    expect(hit).toBe('gallery-enter-animalabs');
    await expect(skip).toBeHidden();
  });

  test('desktop: losing the WebGL context mid-fall releases the page cleanly, with no hidden or transformed gallery and no scroll trap', async ({ page }, testInfo) => {
    skipUnlessProject(testInfo, 'desktop');
    const log = collectConsoleErrors(page);
    await gotoAndSettle(page, '/?intro=skip');
    await expect(scene(page)).toHaveAttribute('data-render-state', 'ready', { timeout: 15_000 });
    const end = await openingHeight(page);
    await scrollTo(page, Math.round(end * 0.8));
    await page.waitForTimeout(300);
    await expect(htmlRoot(page)).toHaveAttribute('data-intro-stage', 'pane');
    await page.evaluate(() => {
      const canvas = document.querySelector('[data-testid="scene-webgl"] canvas') as HTMLCanvasElement;
      const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    });
    await expect(scene(page)).toHaveAttribute('data-render-state', 'failed', { timeout: 5_000 });
    await expect(htmlRoot(page)).toHaveAttribute('data-scene-state', 'failed');
    await expect(htmlRoot(page)).toHaveAttribute('data-intro-runway', 'false');
    await expect(htmlRoot(page)).not.toHaveAttribute('data-intro-live');
    const viewport = page.viewportSize() ?? { width: 0, height: 0 };
    expect(await openingHeight(page), 'the runway collapses to one viewport').toBe(Math.max(560, viewport.height));
    // The reader who was mid-fall is placed at the first section, which is the plain page again.
    const gallery = await page.locator('section#hackathons').evaluate((el) => ({ top: Math.round(el.getBoundingClientRect().top), visibility: getComputedStyle(el).visibility, transform: getComputedStyle(el).transform }));
    expect(gallery).toEqual({ top: 0, visibility: 'visible', transform: 'none' });
    await expect(page.locator('h2#hackathons-heading')).toBeVisible();
    await scrollTo(page, 0);
    await page.waitForTimeout(300);
    await expect(page.getByTestId('scene-fallback')).toBeVisible();
    await expect(page.getByTestId('skip-opening')).toHaveText('Enter the site');
    await expect(page.locator('h1#name')).toBeVisible();
    expect(await page.locator('canvas').count()).toBe(0);
    expectCleanLog(log);
  });

  test('desktop: a drag at rest is honoured, suspended during the fall, and still there on return', async ({ page }, testInfo) => {
    skipUnlessProject(testInfo, 'desktop');
    await gotoAndSettle(page, '/?intro=skip');
    await expect(scene(page)).toHaveAttribute('data-render-state', 'ready', { timeout: 15_000 });
    const control = page.getByTestId('laptop-control');
    await control.focus();
    for (let i = 0; i < 90 / YAW_STEP; i += 1) await page.keyboard.press('ArrowRight');
    await expect(htmlRoot(page)).toHaveAttribute('data-laptop-yaw', '90');
    const end = await openingHeight(page);
    await scrollTo(page, Math.round(end * 0.4));
    await page.waitForTimeout(300);
    // During the fall the surface is inert: a pointer sweep over it turns nothing and never captures the scroll.
    const box = await requireBox(control);
    await page.mouse.move(box.x + 20, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width - 20, box.y + box.height / 2, { steps: 6 });
    await page.mouse.up();
    await expect(htmlRoot(page)).toHaveAttribute('data-laptop-yaw', '90');
    expect(await scrollY(page)).toBe(Math.round(end * 0.4));
    await scrollTo(page, 0);
    await page.waitForTimeout(300);
    await expect(htmlRoot(page)).toHaveAttribute('data-laptop-yaw', '90');
    expect(await control.evaluate((el) => getComputedStyle(el).pointerEvents)).not.toBe('none');
  });

  test('desktop: reduced motion never pins or hides the opening and shows every chapter settled', async ({ page }, testInfo) => {
    skipUnlessProject(testInfo, 'desktop');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await gotoAndSettle(page, '/?intro=skip');
    await page.mouse.wheel(0, 400);
    await page.waitForTimeout(400);
    const opening = await page.locator('section#opening').evaluate((el) => ({
      position: getComputedStyle(el).position,
      top: el.getBoundingClientRect().top,
      visibility: getComputedStyle(el).visibility,
    }));
    expect(opening.position, 'the opening must not be sticky under reduced motion').not.toBe('sticky');
    expect(Math.round(opening.top)).toBe(-400);
    expect(opening.visibility).toBe('visible');
    expect(await page.locator('.opening__stage').evaluate((el) => getComputedStyle(el).position)).not.toBe('sticky');
    await scrollTo(page, 0);
    await page.waitForTimeout(200);
    // The static entrance keeps its control: Enter the site reaches the heading with the keyboard.
    const enter = page.getByTestId('skip-opening');
    await expect(enter).toHaveText('Enter the site');
    await enter.focus();
    await page.keyboard.press('Enter');
    await expect(htmlRoot(page)).toHaveAttribute('data-handoff', 'done');
    await expect(page.locator('h2#hackathons-heading')).toBeVisible();
    await scrollTo(page, (await openingHeight(page)) + 600);
    await page.waitForTimeout(300);
    expect(await page.locator('section#opening').evaluate((el) => getComputedStyle(el).visibility)).toBe('visible');
    // Every scene, its heading and every entry control sits in place at full opacity with nothing transformed away.
    const motion = await page.evaluate(() => {
      const nodes = Array.from(
        document.querySelectorAll<HTMLElement>(
          '#hackathons, #experience, #ventures, #about, #hackathons h2, #ventures h2, [data-origin-focus], [data-transition-media]',
        ),
      );
      return nodes
        .map((el) => ({
          tag: `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}.${el.className.toString().split(' ')[0]}`,
          transform: getComputedStyle(el).transform,
          opacity: getComputedStyle(el).opacity,
          visibility: getComputedStyle(el).visibility,
        }))
        .filter((item) => !['none', 'matrix(1, 0, 0, 1, 0, 0)'].includes(item.transform) || item.opacity !== '1' || item.visibility !== 'visible');
    });
    expect(motion).toEqual([]);
  });

  test('desktop: the introduction follows a live change of the reduced-motion preference in both directions', async ({ page }, testInfo) => {
    skipUnlessProject(testInfo, 'desktop');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await gotoAndSettle(page, '/?intro=skip');
    await expect(scene(page)).toHaveAttribute('data-render-state', 'ready', { timeout: 15_000 });
    const viewport = page.viewportSize() ?? { width: 0, height: 0 };
    const read = async () =>
      page.evaluate(() => ({
        height: document.getElementById('opening')!.offsetHeight,
        stagePosition: getComputedStyle(document.querySelector('.opening__stage')!).position,
        nameTransform: getComputedStyle(document.getElementById('name')!).transform,
        live: document.documentElement.dataset.introLive,
        control: document.querySelector('[data-testid="skip-opening"]')!.textContent,
      }));
    let state = await read();
    expect(state.height, 'one viewport, no fall').toBe(Math.max(560, viewport.height));
    expect(state.stagePosition).not.toBe('sticky');
    expect(state.nameTransform).toBe('none');
    expect(state.live).toBe('static');
    expect(state.control).toBe('Enter the site');

    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await scrollTo(page, 0);
    await page.waitForTimeout(300);
    state = await read();
    expect(state.height, 'the runway returns once motion is allowed').toBeGreaterThan(viewport.height * 2);
    expect(state.stagePosition).toBe('sticky');
    expect(state.live).toBe('true');
    expect(state.control).toBe('Skip intro');

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await scrollTo(page, 0);
    await page.waitForTimeout(300);
    state = await read();
    expect(state.height).toBe(Math.max(560, viewport.height));
    expect(state.stagePosition).not.toBe('sticky');
    expect(state.live).toBe('static');
  });

  test('desktop: tablet widths keep both employer names inside the viewport with their entry controls', async ({ page }, testInfo) => {
    skipUnlessProject(testInfo, 'desktop');
    await page.setViewportSize({ width: 820, height: 1100 });
    await gotoAndSettle(page, '/?intro=skip');
    for (const id of ['judi', 'rtx'] as const) {
      const employer = page.getByTestId(`experience-${id}`);
      await scrollIntoView(employer);
      const name = await requireBox(employer.locator('[data-transition-media]'));
      expect(name.x, `${id} name starts inside the viewport`).toBeGreaterThanOrEqual(0);
      expect(name.x + name.width, `${id} name ends inside the viewport`).toBeLessThanOrEqual(820 + 1);
      expect(name.width, `${id} name is the scene's material`).toBeGreaterThan(200);
      await expect(page.getByTestId(`experience-enter-${id}`)).toBeVisible();
      await expect(page.getByTestId(`experience-nav-${id}`).locator('a')).toHaveCount(2);
    }
    expect(await documentScrollWidth(page)).toBeLessThanOrEqual(820);
  });

  test('phones: every destination fits inside the viewport and anchors clear the taller header', async ({ page }, testInfo) => {
    skipUnlessProject(testInfo, 'mobile', 'narrow');
    await gotoAndSettle(page, '/?intro=skip');
    const width = page.viewportSize()?.width ?? 0;
    const links = await page.locator('header[data-testid="site-header"] nav a').evaluateAll((nodes) =>
      nodes.map((el) => {
        const r = el.getBoundingClientRect();
        return { text: el.textContent, left: r.left, right: r.right, bottom: r.bottom };
      }),
    );
    expect(links.map((link) => link.text)).toEqual(nav.map((item) => item.label));
    for (const link of links) {
      expect(link.left, `${link.text} starts inside the viewport`).toBeGreaterThanOrEqual(0);
      expect(link.right, `${link.text} ends inside the viewport`).toBeLessThanOrEqual(width);
    }
    const header = await page.evaluate(() => {
      const el = document.querySelector('header[data-testid="site-header"]')!;
      return { height: el.getBoundingClientRect().height, clearance: Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-clearance')) };
    });
    expect(Math.max(...links.map((link) => link.bottom)), 'the last row of links sits inside the header').toBeLessThanOrEqual(header.height);
    expect(header.clearance, 'anchor clearance is derived from the real header height').toBeGreaterThanOrEqual(header.height);
  });

  test('phones: without a live scene the one-viewport entrance scrolls away naturally; with one, the stage pins for the fall', async ({ page }, testInfo) => {
    skipUnlessProject(testInfo, 'mobile', 'narrow');
    await gotoAndSettle(page, '/?intro=skip&webgl=off');
    await expect(scene(page)).toHaveAttribute('data-render-state', 'fallback');
    await scrollTo(page, 200);
    await page.waitForTimeout(200);
    const box = await requireBox(page.locator('section#opening'));
    expect(Math.round(box.y)).toBe(-200);
    expect(await page.locator('h1#name').evaluate((el) => getComputedStyle(el).transform)).toBe('none');

    await gotoAndSettle(page, '/?intro=skip');
    const state = await waitForRenderState(page, SETTLED_RENDER_STATES);
    test.skip(state !== 'ready', 'the fall needs the live scene');
    await scrollTo(page, 200);
    await page.waitForTimeout(250);
    expect(Math.round((await requireBox(page.locator('.opening__stage'))).y), 'the stage is pinned while the fall runs').toBe(0);
    await expect(htmlRoot(page)).toHaveAttribute('data-intro-stage', 'fall');
  });

  test('default load and a full scroll produce no console errors or failed requests', async ({ page }, testInfo) => {
    skipUnlessProject(testInfo, 'desktop');
    const log = collectConsoleErrors(page);

    await page.goto('/');
    await waitForLoadState(page, SETTLED_LOAD_STATES);
    await waitForRenderState(page, SETTLED_RENDER_STATES);
    await page.evaluate(() => document.fonts.ready);
    await scrollThroughPage(page);
    await page.waitForTimeout(500);

    expectCleanLog(log);
  });

  test('no horizontal overflow at 320px', async ({ page }, testInfo) => {
    skipUnlessProject(testInfo, 'narrow');
    await gotoAndSettle(page, '/?intro=skip');
    expect(await documentScrollWidth(page), 'scroll width after load').toBeLessThanOrEqual(320);
    await scrollThroughPage(page);
    expect(await documentScrollWidth(page), 'scroll width after scrolling to the bottom').toBeLessThanOrEqual(320);
  });

  test('compact: the artwork is framed under the identity lines with a quiet lower margin', async ({ page }, testInfo) => {
    skipUnlessProject(testInfo, 'mobile', 'narrow');
    // The poster projects the same laptop through the same camera, so its paths stand in for the WebGL silhouette.
    await gotoAndSettle(page, '/?intro=skip&webgl=off');
    await expect(scene(page)).toHaveAttribute('data-render-state', 'fallback');
    const identityBox = await requireBox(page.getByTestId('identity'));
    const viewport = page.viewportSize() ?? { width: 0, height: 0 };
    const art = await page.evaluate(() => {
      let left = Infinity;
      let top = Infinity;
      let right = -Infinity;
      let bottom = -Infinity;
      for (const path of Array.from(document.querySelectorAll('[data-testid="scene-fallback"] g[data-part] path'))) {
        const r = path.getBoundingClientRect();
        left = Math.min(left, r.left);
        top = Math.min(top, r.top);
        right = Math.max(right, r.right);
        bottom = Math.max(bottom, r.bottom);
      }
      return { left, top, right, bottom };
    });
    expect(art.top, 'the artwork starts below the identity lines').toBeGreaterThanOrEqual(identityBox.y + identityBox.height + 8);
    expect(art.bottom, 'a quiet margin stays under the artwork').toBeLessThanOrEqual(viewport.height - 40);
    expect(art.left).toBeGreaterThanOrEqual(0);
    expect(art.right).toBeLessThanOrEqual(viewport.width);
    const width = art.right - art.left;
    expect(width / viewport.width, 'the form reads within the content width').toBeGreaterThan(0.6);
    expect(width / viewport.width).toBeLessThan(0.92);
  });

  test('the opening fills the visible viewport at rest on short screens too', async ({ page }, testInfo) => {
    skipUnlessProject(testInfo, 'desktop');
    await page.setViewportSize({ width: 1366, height: 768 });
    await gotoAndSettle(page, '/?intro=skip');
    const rest = await page.evaluate(() => ({
      openingBottom: document.getElementById('opening')!.getBoundingClientRect().bottom,
      chapterTop: document.getElementById('hackathons')!.getBoundingClientRect().top,
      nameBottom: document.getElementById('name')!.getBoundingClientRect().bottom,
      identityBottom: document.querySelector('[data-testid="identity"]')!.getBoundingClientRect().bottom,
      nameTop: document.getElementById('name')!.getBoundingClientRect().top,
    }));
    expect(rest.openingBottom).toBeGreaterThanOrEqual(768);
    expect(rest.chapterTop).toBeGreaterThanOrEqual(768);
    expect(rest.nameBottom).toBeLessThanOrEqual(768);
    expect(rest.identityBottom, 'the lines stay above the name').toBeLessThan(rest.nameTop);
  });

  test('mobile: the name fits, Hackathons follows it, and both awards read in sequence under the picture', async ({ page }, testInfo) => {
    skipUnlessProject(testInfo, 'mobile');
    await gotoAndSettle(page, '/?intro=skip');

    const name = page.locator('h1#name');
    await expect(name).toBeVisible();
    const nameBox = await requireBox(name);
    expect(nameBox.width, 'h1#name width').toBeLessThan(390);

    const headingBox = await requireBox(page.locator('h2#hackathons-heading'));
    expect(headingBox.y, 'the Hackathons heading should sit below the name').toBeGreaterThanOrEqual(nameBox.y + nameBox.height);

    const panel = galleryPanel(page, 'animalabs');
    await scrollIntoView(panel);
    await expect(panel).toBeVisible();

    const award = hackathonProjects.find((project) => project.id === 'animalabs')?.award;
    expect(award).toBeDefined();
    if (!award) return;
    expect(award.titles.length).toBeGreaterThanOrEqual(2);

    let previousTop = Number.NEGATIVE_INFINITY;
    for (const { title } of award.titles) {
      const titleNode = galleryAward(page, 'animalabs').getByText(title).first();
      await titleNode.scrollIntoViewIfNeeded();
      await expect(titleNode, `award title "${title}"`).toBeVisible();
      const box = await requireBox(titleNode);
      expect(box.y, `"${title}" should follow the previous award`).toBeGreaterThanOrEqual(previousTop);
      previousTop = box.y;
    }
    // Single column: the picture, then the name band with its action, then the award strip.
    const media = await requireBox(page.getByTestId('gallery-media-animalabs'));
    const enter = await requireBox(galleryEnter(page, 'animalabs'));
    const awardBox = await requireBox(galleryAward(page, 'animalabs'));
    expect(enter.y, 'the name band follows the picture').toBeGreaterThanOrEqual(media.y + media.height - 1);
    expect(awardBox.y, 'the award follows the name band').toBeGreaterThanOrEqual(enter.y + enter.height - 1);
    expect(media.x).toBeGreaterThanOrEqual(0);
    expect(media.x + media.width).toBeLessThanOrEqual(390 + 1);
  });
});
