/// <reference lib="dom" />
import { test, expect, type Page } from '@playwright/test';
import { education, experience, hackathonProjects, identity, projectById, skills } from '../src/content/site';
import { ENTER } from '../src/transition/transition-machine';
import { YAW_STEP } from '../src/scene/laptop';
import {
  DESTINATIONS,
  FORBIDDEN_TEXT,
  collectConsoleErrors,
  currentRoute,
  isHomeUrl,
  documentScrollWidth,
  enterFrom,
  expectCleanLog,
  expectFullyInViewport,
  expectHomeSettled,
  expectInViewport,
  expectScenePlaced,
  expectWorldSettled,
  flightClone,
  flightCount,
  focusedDescription,
  galleryAward,
  galleryEnter,
  galleryPanel,
  gotoAndSettle,
  headerBack,
  home,
  htmlRoot,
  intro,
  recordFlights,
  requireBox,
  scene,
  scrollIntoView,
  scrollY,
  siteHeader,
  skipUnlessProject,
  waitForLoadState,
  waitForRenderState,
  worldArticle,
  worldRoot,
  worldTitle,
  worldVisual,
  type DestinationCase,
} from './helpers';

/** The Back control a world shows: the header's persistent one. */
async function goBackFromHeader(page: Page): Promise<void> {
  const back = headerBack(page);
  await expect(back).toBeVisible();
  await back.click();
}

/** The text as a pattern that tolerates any whitespace, or none, between its words: spans set side by side have no space in textContent. */
function looseText(text: string): RegExp {
  return new RegExp(text.split(/\s+/).map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s*'));
}

async function expectForbiddenTextAbsent(page: Page, scope: string): Promise<void> {
  const text = await page.locator(scope).innerText();
  for (const [name, pattern] of Object.entries(FORBIDDEN_TEXT)) {
    expect(text, `${scope} must not contain ${name}`).not.toMatch(pattern);
  }
}

test.describe('gallery', () => {
  test('the two wins share one stage with their exact awards, real pictures and nothing invented', async ({ page }, testInfo) => {
    await gotoAndSettle(page, '/?intro=skip');
    const stage = page.getByTestId('gallery-stage');
    await scrollIntoView(page.locator('#hackathons'));
    expect(hackathonProjects.map((project) => project.id)).toEqual(['animalabs', 'opencraft']);
    await expect(page.locator('[data-testid^="gallery-panel-"]')).toHaveCount(2);

    const panels: Array<{ x: number; y: number; width: number; height: number }> = [];
    const pictures: Array<{ x: number; y: number; width: number; height: number }> = [];
    for (const project of hackathonProjects) {
      const panel = galleryPanel(page, project.id);
      await expect(panel).toBeVisible();
      const award = project.award;
      expect(award, `${project.id} should carry an award`).toBeDefined();
      if (!award) continue;
      const awardBlock = galleryAward(page, project.id);
      await expect(awardBlock).toContainText(award.event);
      for (const { outcome, title } of award.titles) {
        await expect(awardBlock).toContainText(outcome);
        await expect(awardBlock).toContainText(title);
      }
      await expect(awardBlock.locator(`a[href="${award.proof.href}"]`)).toHaveCount(1);
      // The entry link carries the project's name and a real href to its destination.
      const enter = galleryEnter(page, project.id);
      await expect(enter).toContainText(project.name);
      expect(await enter.getAttribute('href')).toMatch(new RegExp(`\\?project=${project.id}$`));
      // The real evidence picture is decoded, not a placeholder.
      const image = page.getByTestId(`gallery-media-${project.id}`).locator('img');
      await expect(image).toHaveAttribute('alt', project.evidence[0].alt);
      await expect.poll(() => image.evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
      panels.push(await requireBox(panel));
      pictures.push(await requireBox(page.getByTestId(`gallery-media-${project.id}`)));
    }
    await expectForbiddenTextAbsent(page, '#hackathons');

    const [first, second] = panels;
    const [aperture, landscape] = pictures;
    if (testInfo.project.name === 'desktop') {
      // One contiguous stage: the AnimaLabs aperture sits on the left share at rest, the OpenCraft landscape on the right, side by side.
      const stageBox = await requireBox(stage);
      expect(aperture.x + aperture.width, 'the aperture lies left of the landscape').toBeLessThanOrEqual(landscape.x + 1);
      expect(Math.abs(aperture.y - landscape.y), 'both pictures share the stage height').toBeLessThan(stageBox.height * 0.5);
      expect(stageBox.height, 'the stage fills the viewport under the strip').toBeGreaterThan((page.viewportSize()?.height ?? 900) * 0.7);
      expect(await stage.evaluate((el) => getComputedStyle(el).getPropertyValue('--split').trim())).toBe('62%');
      // Both complete award blocks sit inside the 900px stage at the anchor landing.
      for (const project of hackathonProjects) await expectFullyInViewport(galleryAward(page, project.id), `${project.id} award block`);
    } else {
      // Phones: two consecutive scenes in the same order, each the full content width.
      expect(second.y, 'OpenCraft follows AnimaLabs in normal flow').toBeGreaterThanOrEqual(first.y + first.height - 1);
      expect(await documentScrollWidth(page)).toBeLessThanOrEqual(page.viewportSize()?.width ?? 390);
    }
  });

  test('desktop: the descriptor and the caption of each panel never collide, at rest or when the other win is selected', async ({ page }, testInfo) => {
    skipUnlessProject(testInfo, 'desktop');
    await gotoAndSettle(page, '/?intro=skip');
    await scrollIntoView(page.locator('#hackathons'));
    const stage = page.getByTestId('gallery-stage');
    const overlaps = async (state: string) => {
      const found: string[] = [];
      for (const project of hackathonProjects) {
        const panel = galleryPanel(page, project.id);
        const texts = await panel.locator('.panel__kind, .panel__caption').evaluateAll((nodes) =>
          nodes.map((node) => {
            const r = node.getBoundingClientRect();
            return { text: (node.textContent ?? '').trim(), left: r.left, top: r.top, right: r.right, bottom: r.bottom };
          }),
        );
        for (let i = 0; i < texts.length; i += 1) {
          for (let j = i + 1; j < texts.length; j += 1) {
            const a = texts[i];
            const b = texts[j];
            if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) found.push(`${state}: ${project.id} "${a.text}" overlaps "${b.text}"`);
          }
        }
      }
      return found;
    };
    expect(await overlaps('rest')).toEqual([]);
    for (const selected of ['animalabs', 'opencraft'] as const) {
      await galleryEnter(page, selected).focus();
      await expect(stage).toHaveAttribute('data-selected', selected);
      await expect.poll(() => stage.evaluate((el) => getComputedStyle(el).getPropertyValue('--split').trim())).toBe(selected === 'animalabs' ? '72%' : '28%');
      await page.waitForTimeout(100);
      expect(await overlaps(`${selected} selected`)).toEqual([]);
    }
  });

  test('phones: selecting a win never changes the gallery layout, so focus and Back cannot shift the page', async ({ page }, testInfo) => {
    skipUnlessProject(testInfo, 'mobile', 'narrow');
    await gotoAndSettle(page, '/?intro=skip');
    await scrollIntoView(page.locator('#hackathons'));
    const layout = () =>
      page.evaluate(() =>
        Array.from(document.querySelectorAll<HTMLElement>('[data-testid^="gallery-panel-"], [data-testid^="gallery-media-"], [data-testid^="gallery-enter-"], [data-testid^="gallery-award-"]')).map((el) => {
          const r = el.getBoundingClientRect();
          return `${el.dataset.testid}: top ${Math.round(r.top + window.scrollY)} height ${Math.round(r.height)}`;
        }),
      );
    const rest = await layout();
    for (const id of ['opencraft', 'animalabs'] as const) {
      await galleryEnter(page, id).focus();
      await expect(page.getByTestId('gallery-stage')).toHaveAttribute('data-selected', id);
      await page.waitForTimeout(150);
      expect(await layout(), `the layout with ${id} selected equals the layout at rest`).toEqual(rest);
    }
  });

  test('desktop: pointer, keyboard and the selector lean the stage toward the chosen win', async ({ page }, testInfo) => {
    skipUnlessProject(testInfo, 'desktop');
    await gotoAndSettle(page, '/?intro=skip');
    await scrollIntoView(page.locator('#hackathons'));
    const stage = page.getByTestId('gallery-stage');
    const split = () => stage.evaluate((el) => getComputedStyle(el).getPropertyValue('--split').trim());
    await expect(stage).toHaveAttribute('data-selected', 'none');

    // Pointer over the OpenCraft side selects it and gives it the larger share.
    const craft = await requireBox(galleryPanel(page, 'opencraft'));
    await page.mouse.move(craft.x + craft.width * 0.8, craft.y + craft.height * 0.4);
    await expect(stage).toHaveAttribute('data-selected', 'opencraft');
    await expect.poll(split).toBe('28%');
    // Leaving the stage clears the selection and the rest split returns.
    await page.mouse.move(2, 2);
    await expect(stage).toHaveAttribute('data-selected', 'none');
    await expect.poll(split).toBe('62%');

    // Keyboard focus on the AnimaLabs entry link selects its side.
    await galleryEnter(page, 'animalabs').focus();
    await expect(stage).toHaveAttribute('data-selected', 'animalabs');
    await expect.poll(split).toBe('72%');
    await expect(galleryPanel(page, 'animalabs')).toHaveAttribute('data-selected', 'true');
    await expect(galleryPanel(page, 'opencraft')).toHaveAttribute('data-selected', 'false');

    // The numbered selector in the strip presses in and hands focus to the matching entry link.
    const select = page.getByTestId('gallery-select-opencraft');
    await select.click();
    await expect(select).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('gallery-select-animalabs')).toHaveAttribute('aria-pressed', 'false');
    await expect(galleryEnter(page, 'opencraft')).toBeFocused();
    await expect(stage).toHaveAttribute('data-selected', 'opencraft');
  });
});

test.describe('entering a world and returning', () => {
  test('activating OpenCraft from the gallery opens its world, and browser Back returns to the same gallery link', async ({ page }) => {
    await gotoAndSettle(page, '/?intro=skip');
    await waitForRenderState(page, ['ready', 'fallback', 'failed']);
    const origin = galleryEnter(page, 'opencraft');
    const { scrollY: left } = await enterFrom(page, origin);
    expect(left, 'the reader had scrolled to the gallery').toBeGreaterThan(100);

    await expectWorldSettled(page, 'opencraft');
    const route = currentRoute(page);
    expect(route.search).toBe('?project=opencraft');
    expect(route.hash).toBe('');
    expect(await scrollY(page), 'the world opens at its top').toBe(0);
    await expect(worldTitle(page, 'opencraft')).toHaveText('OpenCraft');
    expect(await focusedDescription(page), 'the world heading takes focus').toBe('h1#world-title-opencraft');
    // The laptop belongs to the home document: it is never seen through a world.
    expect(await scene(page).evaluate((el) => getComputedStyle(el).visibility)).toBe('hidden');
    // One persistent Back control, in the header; the world's own chip is not shown beside it.
    const visibleBacks = await page.getByRole('link', { name: /back to work/i }).evaluateAll((nodes) =>
      nodes.filter((node) => {
        const rect = node.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 && getComputedStyle(node).visibility !== 'hidden' && rect.top < window.innerHeight;
      }).length,
    );
    expect(visibleBacks, 'exactly one Back control in the first viewport').toBe(1);
    await expect(headerBack(page)).toHaveAttribute('href', /#hackathons$/);
    await expect(page.locator('a.skip-link')).toHaveAttribute('href', '#world');

    await page.goBack();
    await expectHomeSettled(page);
    expect(isHomeUrl(page), `home URL, was ${page.url()}`).toBe(true);
    expect(Math.abs((await scrollY(page)) - left), 'Back restores the exact home scroll').toBeLessThanOrEqual(2);
    expect(await focusedDescription(page), 'focus returns to the gallery link that was activated').toBe('[data-testid=gallery-enter-opencraft]');
    // The introduction is not replayed on return: the reader is past it, on the plain page.
    await expect(htmlRoot(page)).toHaveAttribute('data-intro-stage', 'done');
    expect(await page.locator('section#hackathons').evaluate((el) => getComputedStyle(el).transform)).toBe('none');
    await expect(page.locator('a.skip-link')).toHaveAttribute('href', '#hackathons');
  });

  test('the header Back control returns the same way as the browser, with focus on the AnimaLabs link', async ({ page }) => {
    await gotoAndSettle(page, '/?intro=skip');
    const { scrollY: left } = await enterFrom(page, galleryEnter(page, 'animalabs'));
    await expectWorldSettled(page, 'animalabs');
    await expect(worldTitle(page, 'animalabs')).toHaveText('AnimaLabs');
    await goBackFromHeader(page);
    await expectHomeSettled(page);
    expect(isHomeUrl(page), `home URL, was ${page.url()}`).toBe(true);
    expect(Math.abs((await scrollY(page)) - left)).toBeLessThanOrEqual(2);
    expect(await focusedDescription(page)).toBe('[data-testid=gallery-enter-animalabs]');
  });

  test('Forward reopens the world, a reload keeps it, and Back still reaches the home', async ({ page }, testInfo) => {
    skipUnlessProject(testInfo, 'desktop');
    await gotoAndSettle(page, '/?intro=skip');
    const { scrollY: left } = await enterFrom(page, galleryEnter(page, 'opencraft'));
    await expectWorldSettled(page, 'opencraft');
    await page.goBack();
    await expectHomeSettled(page);
    await page.goForward();
    await expectWorldSettled(page, 'opencraft');
    expect(currentRoute(page).search).toBe('?project=opencraft');
    expect(await scrollY(page)).toBe(0);
    expect(await focusedDescription(page)).toBe('h1#world-title-opencraft');

    await page.reload();
    await waitForLoadState(page, ['bypassed', 'ready', 'failed']);
    await expectWorldSettled(page, 'opencraft');
    await expect(intro(page)).toBeHidden();
    expect(currentRoute(page).search).toBe('?project=opencraft');

    await goBackFromHeader(page);
    await expectHomeSettled(page);
    expect(isHomeUrl(page), `home URL, was ${page.url()}`).toBe(true);
    // Whether the browser returned to the saved entry or the Back fell back to the parent scene, the gallery is what the reader sees.
    const y = await scrollY(page);
    const gallery = await requireBox(page.locator('#hackathons'));
    expect(gallery.y, 'the gallery scene is on screen').toBeLessThan((page.viewportSize()?.height ?? 900) * 0.5);
    expect(gallery.y + gallery.height).toBeGreaterThan(0);
    testInfo.annotations.push({ type: 'return-scroll', description: `${y} (left at ${left})` });
  });

  test('desktop: every destination opens from its home control and Back restores that control and its scroll', async ({ page }, testInfo) => {
    skipUnlessProject(testInfo, 'desktop');
    await gotoAndSettle(page, '/?intro=skip');
    for (const destination of DESTINATIONS.filter((item): item is DestinationCase & { origin: string } => Boolean(item.origin))) {
      const origin = page.getByTestId(destination.origin);
      const { scrollY: left } = await enterFrom(page, origin);
      await expectWorldSettled(page, destination.id);
      expect(currentRoute(page).search, destination.id).toBe(destination.query);
      await expect(worldTitle(page, destination.id)).toHaveText(destination.title);
      expect(await focusedDescription(page), `${destination.id} heading focused`).toBe(`h1#world-title-${destination.id}`);
      await expect(headerBack(page)).toHaveAttribute('href', new RegExp(`#${destination.parent}$`));
      await goBackFromHeader(page);
      await expectHomeSettled(page);
      expect(Math.abs((await scrollY(page)) - left), `${destination.id}: Back restores the home scroll`).toBeLessThanOrEqual(2);
      expect(await focusedDescription(page), `${destination.id}: focus returns to its control`).toBe(`[data-testid=${destination.origin}]`);
    }
  });

  test('mobile: the Experience and Ventures portals open by tap and return to themselves', async ({ page }, testInfo) => {
    skipUnlessProject(testInfo, 'mobile');
    await gotoAndSettle(page, '/?intro=skip');
    for (const id of ['experience-enter-judi', 'ventures-enter-uplate'] as const) {
      const destination = DESTINATIONS.find((item) => item.origin === id)!;
      const { scrollY: left } = await enterFrom(page, page.getByTestId(id));
      await expectWorldSettled(page, destination.id);
      await expect(worldTitle(page, destination.id)).toHaveText(destination.title);
      expect(await documentScrollWidth(page), `${destination.id} has no horizontal overflow`).toBeLessThanOrEqual(390);
      await goBackFromHeader(page);
      await expectHomeSettled(page);
      expect(Math.abs((await scrollY(page)) - left)).toBeLessThanOrEqual(2);
      expect(await focusedDescription(page)).toBe(`[data-testid=${id}]`);
    }
  });

  test('the laptop pose and the home layout survive a round trip', async ({ page }, testInfo) => {
    skipUnlessProject(testInfo, 'desktop');
    await gotoAndSettle(page, '/?intro=skip');
    await waitForRenderState(page, ['ready', 'fallback']);
    await page.getByTestId('laptop-control').focus();
    for (let i = 0; i < 180 / YAW_STEP; i += 1) await page.keyboard.press('ArrowRight');
    await expect(htmlRoot(page)).toHaveAttribute('data-laptop-yaw', '180');
    const heightBefore = await page.evaluate(() => document.documentElement.scrollHeight);

    const { scrollY: left } = await enterFrom(page, page.getByTestId('ventures-enter-diffex'));
    await expectWorldSettled(page, 'diffex');
    await page.goBack();
    await expectHomeSettled(page);
    expect(Math.abs((await scrollY(page)) - left)).toBeLessThanOrEqual(2);
    await expect(htmlRoot(page)).toHaveAttribute('data-laptop-yaw', '180');
    expect(await page.evaluate(() => document.documentElement.scrollHeight), 'the home keeps its layout').toBe(heightBefore);
    await scrollIntoView(page.locator('#top'));
    await expect(scene(page)).toHaveAttribute('data-active', 'true');
    expect(await scene(page).evaluate((el) => getComputedStyle(el).visibility)).toBe('visible');
  });
});

test.describe('direct loads', () => {
  for (const destination of DESTINATIONS) {
    test(`${destination.query} opens as a page of its own and Back returns to #${destination.parent}`, async ({ page }, testInfo) => {
      const log = collectConsoleErrors(page);
      await page.goto(`/${destination.query}`);
      // A world is its own page: the opening's intro never plays and the home is hidden from the first paint.
      await expect(htmlRoot(page)).toHaveAttribute('data-load-state', 'bypassed', { timeout: 5_000 });
      await expect(intro(page)).toBeHidden();
      await expectWorldSettled(page, destination.id);
      await expect(worldTitle(page, destination.id)).toHaveText(destination.title);
      await expect(worldRoot(page).locator('h1')).toHaveCount(1);
      expect(await scrollY(page)).toBe(0);
      await expect(headerBack(page)).toHaveAttribute('href', new RegExp(`#${destination.parent}$`));

      // Direct-load Back has no entry of ours to return to, so it must land on the actual parent scene, not a fixed one.
      await goBackFromHeader(page);
      await expectHomeSettled(page);
      expect(isHomeUrl(page), `home URL, was ${page.url()}`).toBe(true);
      expect(currentRoute(page).hash).toBe(`#${destination.parent}`);
      await expectScenePlaced(page, destination.parent);
      if (testInfo.project.name === 'desktop') expectCleanLog(log);
    });
  }

  test('a direct world load does not wait for the laptop scene', async ({ page }, testInfo) => {
    skipUnlessProject(testInfo, 'desktop');
    const started = Date.now();
    await page.goto('/?project=opencraft&scene=stall');
    await expect(worldTitle(page, 'opencraft')).toBeVisible({ timeout: 4_000 });
    await expect(htmlRoot(page)).toHaveAttribute('data-load-state', 'bypassed');
    testInfo.annotations.push({ type: 'direct-world-ms', description: String(Date.now() - started) });
    await expect(intro(page)).toBeHidden();
  });

  test('the name in the header leaves a world for the top of the home', async ({ page }) => {
    await page.goto('/?experience=judi');
    await expectWorldSettled(page, 'judi');
    await siteHeader(page).locator('a').first().click();
    await expectHomeSettled(page);
    expect(isHomeUrl(page), `home URL, was ${page.url()}`).toBe(true);
    expect(await scrollY(page)).toBe(0);
    await expect(page.locator('h1#name')).toBeVisible();
  });

  test('keyboard: Tab from a fresh world reaches the Back control early and Enter returns to the parent scene', async ({ page }, testInfo) => {
    skipUnlessProject(testInfo, 'desktop');
    await page.goto('/?project=uplate');
    await expectWorldSettled(page, 'uplate');
    const seen: string[] = [];
    let reached = false;
    for (let i = 0; i < 4 && !reached; i += 1) {
      await page.keyboard.press('Tab');
      seen.push(await focusedDescription(page));
      reached = await headerBack(page).evaluate((el) => el === document.activeElement);
    }
    expect(reached, `tab sequence was ${seen.join(' > ')}`).toBe(true);
    await page.keyboard.press('Enter');
    await expectHomeSettled(page);
    expect(currentRoute(page).hash).toBe('#ventures');
    await expectScenePlaced(page, 'ventures');
  });
});

test.describe('destination content', () => {
  for (const destination of DESTINATIONS) {
    test(`${destination.id}: the first viewport carries the identity and the facts are exact`, async ({ page }, testInfo) => {
      await page.goto(`/${destination.query}`);
      await expectWorldSettled(page, destination.id);
      await page.evaluate(() => document.fonts.ready);
      const article = worldArticle(page, destination.id);
      const viewport = page.viewportSize() ?? { width: 0, height: 0 };

      // Name and hero surface inside the first viewport, on every width; the whole name on desktop.
      if (testInfo.project.name === 'desktop') await expectFullyInViewport(worldTitle(page, destination.id), `${destination.id} title`);
      else await expectInViewport(worldTitle(page, destination.id));
      await expect(worldRoot(page).locator('[data-world-visual]'), 'one expanding hero surface').toHaveCount(1);
      const visual = worldVisual(page);
      const visualBox = await requireBox(visual);
      expect(visualBox.y, `${destination.id} hero surface starts in the first viewport`).toBeLessThan(viewport.height);
      expect(visualBox.y + visualBox.height).toBeGreaterThan(0);
      expect(await documentScrollWidth(page), 'no horizontal overflow').toBeLessThanOrEqual(viewport.width);

      if (destination.id === 'background') {
        await expect(article).toContainText(education.school);
        await expect(article).toContainText(education.degree);
        await expect(article).toContainText(education.location);
        for (const course of education.coursework) await expect(article).toContainText(course);
        for (const group of skills) for (const item of group.items) await expect(article).toContainText(item);
        for (const link of identity.contact) await expect(article.locator(`a[href="${link.href}"]`).first()).toBeAttached();
        // No graduation date, no year of any kind, no phone number.
        const text = await article.innerText();
        expect(text).not.toMatch(/\b(19|20)\d{2}\b/);
        expect(text).not.toMatch(FORBIDDEN_TEXT.phone);
      } else {
        const project = projectById[destination.id];
        if (destination.hackathon) {
          // Astra's gate: name, real imagery and the exact award together in the first desktop viewport, before anything scrolls.
          const award = project.award!;
          const awardBlock = page.getByTestId(`world-award-${project.id}`);
          await expect(awardBlock).toContainText(award.event);
          for (const { outcome, title } of award.titles) {
            await expect(awardBlock).toContainText(outcome);
            await expect(awardBlock).toContainText(title);
          }
          await expect(awardBlock.locator(`a[href="${award.proof.href}"]`)).toHaveCount(1);
          if (testInfo.project.name === 'desktop') await expectFullyInViewport(awardBlock, `${project.id} award block`);
          const image = visual.locator('img');
          await expect(image).toHaveAttribute('alt', project.evidence[0].alt);
          await expect.poll(() => image.evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
        }
        await expect(article).toContainText(project.kind);
        await expect(article).toContainText(project.summary);
        // A figure may set its quantity and qualifier in separate spans; the words must all be there in order.
        for (const figure of project.figures) await expect(article).toContainText(looseText(figure));
        const contributions = page.getByTestId(`world-contributions-${project.id}`);
        if (project.id === 'opencraft') {
          // OpenCraft keeps its sentences behind the task trace's real controls.
          for (const contribution of project.contributions) {
            await page.getByTestId(`contribution-${project.id}-${contribution.id}`).click();
            for (const sentence of contribution.body) await expect(page.getByTestId(`contribution-panel-${project.id}`)).toContainText(sentence);
          }
        } else {
          await expect(contributions).toHaveCount(1);
          for (const contribution of project.contributions) {
            await expect(contributions).toContainText(contribution.label);
            for (const sentence of contribution.body) await expect(contributions).toContainText(sentence);
          }
        }
        for (const link of project.links) await expect(article.locator(`a[href="${link.href}"]`).first()).toBeAttached();
        if (project.id === 'judi' || project.id === 'rtx') {
          const entry = experience.find((item) => item.project === project.id)!;
          await expect(article).toContainText(entry.organisation);
          await expect(article).toContainText(entry.role);
          await expect(article).toContainText(entry.dates);
          await expect(article).toContainText(entry.location);
        }
      }
      await expectForbiddenTextAbsent(page, '#world');
    });
  }

  test('UPlate keeps its real screens in the fan and the fan still turns', async ({ page }) => {
    await page.goto('/?project=uplate');
    await expectWorldSettled(page, 'uplate');
    const counter = page.getByTestId('gallery-uplate-counter');
    await expect(counter).toContainText('1');
    const screens = page.locator('[data-testid^="screen-uplate-"] img');
    await expect(screens).toHaveCount(projectById.uplate.evidence.length);
    for (let i = 0; i < projectById.uplate.evidence.length; i += 1) {
      await expect(screens.nth(i)).toHaveAttribute('alt', projectById.uplate.evidence[i].alt);
    }
    await page.getByTestId('gallery-uplate-next').click();
    await expect(counter).toContainText('2');
    await expect(page.getByTestId('screen-uplate-1')).toHaveAttribute('aria-current', 'true');
  });
});

test.describe('history edge cases', () => {
  test('desktop: a resize during the entry flight finishes it cleanly', async ({ page }, testInfo) => {
    skipUnlessProject(testInfo, 'desktop');
    await gotoAndSettle(page, '/?intro=skip');
    await enterFrom(page, galleryEnter(page, 'opencraft'));
    await expect(htmlRoot(page)).toHaveAttribute('data-transition', 'entering');
    await page.setViewportSize({ width: 1200, height: 800 });
    await expectWorldSettled(page, 'opencraft');
    expect(await worldRoot(page).evaluate((el) => getComputedStyle(el).position), 'the world is no longer pinned').not.toBe('fixed');
    expect(await worldRoot(page).evaluate((el) => el.style.opacity)).toBe('');
    expect(await scrollY(page)).toBe(0);
    await expectFullyInViewport(worldTitle(page, 'opencraft'));
    expect(await documentScrollWidth(page)).toBeLessThanOrEqual(1200);
  });

  test('desktop: Back during the entry flight settles on the home with no leftover flight', async ({ page }, testInfo) => {
    skipUnlessProject(testInfo, 'desktop');
    await gotoAndSettle(page, '/?intro=skip');
    const { scrollY: left } = await enterFrom(page, galleryEnter(page, 'animalabs'));
    await expect(htmlRoot(page)).toHaveAttribute('data-transition', 'entering');
    await page.waitForTimeout(ENTER.flight[0] + 60);
    await page.goBack();
    await expectHomeSettled(page);
    expect(isHomeUrl(page), `home URL, was ${page.url()}`).toBe(true);
    expect(Math.abs((await scrollY(page)) - left)).toBeLessThanOrEqual(2);
    expect(await focusedDescription(page)).toBe('[data-testid=gallery-enter-animalabs]');
    expect(await home(page).evaluate((el) => el.style.opacity), 'no inline opacity is left on the home').toBe('');
    await expect(flightClone(page)).toHaveCount(0);
  });

  test('desktop: Back then Forward in quick succession settles on the world', async ({ page }, testInfo) => {
    skipUnlessProject(testInfo, 'desktop');
    await gotoAndSettle(page, '/?intro=skip');
    await enterFrom(page, galleryEnter(page, 'opencraft'));
    await expectWorldSettled(page, 'opencraft');
    await page.goBack();
    await page.waitForTimeout(80);
    await page.goForward();
    await expectWorldSettled(page, 'opencraft');
    expect(currentRoute(page).search).toBe('?project=opencraft');
    expect(await scrollY(page)).toBe(0);
    await expect(worldRoot(page)).toHaveCount(1);
    await expect(worldArticle(page, 'opencraft')).toHaveCount(1);
  });

  test('desktop: repeated activation during a flight never leaves two worlds or two flights', async ({ page }, testInfo) => {
    skipUnlessProject(testInfo, 'desktop');
    await gotoAndSettle(page, '/?intro=skip');
    const origin = galleryEnter(page, 'opencraft');
    await origin.scrollIntoViewIfNeeded();
    await page.waitForTimeout(150);
    await origin.click();
    await expect(htmlRoot(page)).toHaveAttribute('data-transition', 'entering');
    await page.waitForTimeout(ENTER.flight[0] + 40);
    // The home is inert during a flight; the second activation must not reach it.
    await origin.click({ force: true, noWaitAfter: true, timeout: 1_000 }).catch(() => undefined);
    await expectWorldSettled(page, 'opencraft');
    await expect(worldRoot(page)).toHaveCount(1);
    await expect(worldArticle(page, 'opencraft')).toHaveCount(1);
    await page.goBack();
    await expectHomeSettled(page);
    expect(isHomeUrl(page), `home URL, was ${page.url()}`).toBe(true);
  });

  /**
   * The shared-media lifecycle, GPU free but with motion on: through a flight exactly one dish is visible (the
   * clone), the source and the landing surface are both hidden, and at every settled endpoint no transition
   * effect survives. A retained fill-forwards opacity once overrode the next flight's inline hide and showed
   * the stationary dish beside the moving one on the second return.
   */
  test('desktop: AnimaLabs enter, return, re-enter and return again keep one dish in flight and leave no retained effects', async ({ page }, testInfo) => {
    skipUnlessProject(testInfo, 'desktop');
    await gotoAndSettle(page, '/?intro=skip&webgl=off');
    await scrollIntoView(page.locator('#hackathons'));
    const effects = () =>
      page.evaluate(() => {
        const visible = (el: Element) => {
          const rect = el.getBoundingClientRect();
          const style = getComputedStyle(el);
          return rect.width > 0 && style.opacity !== '0' && style.visibility !== 'hidden' && el.closest('[hidden]') === null;
        };
        const hero = document.querySelector<HTMLElement>('#world [data-world-visual]');
        const landing = document.querySelector<HTMLElement>('[data-testid="gallery-media-animalabs"]');
        return {
          // CSS transitions of the gallery's own hover state are not transition-layer effects.
          retainedEffects: document.getAnimations().filter((a) => !(a instanceof CSSTransition) && !(a instanceof CSSAnimation)).length,
          heroOpacity: hero ? getComputedStyle(hero).opacity : null,
          landingOpacity: landing ? getComputedStyle(landing).opacity : null,
          flights: document.querySelectorAll('.flight').length,
          visibleDishes: [hero, landing, ...Array.from(document.querySelectorAll('.flight'))].filter((el): el is HTMLElement => el !== null && visible(el)).length,
        };
      });
    const enter = galleryEnter(page, 'animalabs');
    const midFlight = async (direction: 'entering' | 'leaving') => {
      await page.waitForFunction((direction) => document.documentElement.dataset.transition === direction && document.querySelector('.flight') !== null, direction, { timeout: 3_000 });
      return effects();
    };

    for (const cycle of [1, 2]) {
      await enter.click();
      const entering = await midFlight('entering');
      expect(entering.flights, `cycle ${cycle}: one clone flies in`).toBe(1);
      expect(entering.visibleDishes, `cycle ${cycle}: only the clone shows during entry`).toBe(1);
      await expectWorldSettled(page, 'animalabs');
      await page.waitForTimeout(100);
      const world = await effects();
      expect(world.retainedEffects, `cycle ${cycle}: no transition effect survives the settled world`).toBe(0);
      expect(world.heroOpacity, `cycle ${cycle}: the hero is shown on the settled world`).toBe('1');
      expect(world.visibleDishes, `cycle ${cycle}: one dish on the settled world`).toBe(1);

      await goBackFromHeader(page);
      const leaving = await midFlight('leaving');
      expect(leaving.flights, `cycle ${cycle}: one clone flies back`).toBe(1);
      expect(leaving.heroOpacity, `cycle ${cycle}: the departing hero is hidden while the clone travels`).toBe('0');
      expect(leaving.landingOpacity, `cycle ${cycle}: the landing aperture is hidden until the clone arrives`).toBe('0');
      expect(leaving.visibleDishes, `cycle ${cycle}: exactly one dish during the return flight`).toBe(1);
      await expectHomeSettled(page);
      await page.waitForTimeout(100);
      const home = await effects();
      expect(home.retainedEffects, `cycle ${cycle}: no transition effect survives the settled home`).toBe(0);
      expect(home.landingOpacity, `cycle ${cycle}: the aperture is shown again`).toBe('1');
      expect(home.visibleDishes, `cycle ${cycle}: one dish on the settled home`).toBe(1);
      expect(await focusedDescription(page)).toBe('[data-testid=gallery-enter-animalabs]');
    }
  });

  test('reduced motion changes the route at once, without any flight, and Back still restores focus', async ({ page }) => {
    await recordFlights(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await gotoAndSettle(page, '/?intro=skip');
    const { scrollY: left } = await enterFrom(page, galleryEnter(page, 'opencraft'));
    await expectWorldSettled(page, 'opencraft', 2_000);
    expect(await focusedDescription(page)).toBe('h1#world-title-opencraft');
    await goBackFromHeader(page);
    await expectHomeSettled(page, 2_000);
    expect(Math.abs((await scrollY(page)) - left)).toBeLessThanOrEqual(2);
    expect(await focusedDescription(page)).toBe('[data-testid=gallery-enter-opencraft]');
    expect(await flightCount(page), 'no clone ever flew').toBe(0);
  });
});

test.describe('personal scene', () => {
  test('the sticker hotspots open their projects and Back returns to the photograph', async ({ page }, testInfo) => {
    await gotoAndSettle(page, '/?intro=skip');
    await scrollIntoView(page.locator('#about'));
    const photo = page.getByTestId('lid-photo').locator('img.lid__photo');
    await expect.poll(() => photo.evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    // The GitHub sticker is an outward link in a new tab and is not clicked here.
    const github = page.locator('a.lid__target[data-hotspot="github"]');
    await expect(github).toHaveAttribute('href', identity.contact.find((link) => link.label === 'GitHub')!.href);
    await expect(github).toHaveAttribute('target', '_blank');

    for (const [hotspot, id] of [
      ['hackprinceton', 'opencraft'],
      ['uplate', 'uplate'],
    ] as const) {
      const target = page.locator(`a.lid__target[data-hotspot="${hotspot}"]`);
      await expect(target).toHaveAttribute('href', new RegExp(`\\?project=${id}$`));
      await expect(target).toHaveAccessibleName(new RegExp(projectById[id].name));
      await target.scrollIntoViewIfNeeded();
      await page.waitForTimeout(150);
      const left = await scrollY(page);
      await target.click();
      await expectWorldSettled(page, id);
      expect(currentRoute(page).search).toBe(`?project=${id}`);
      await goBackFromHeader(page);
      await expectHomeSettled(page);
      expect(Math.abs((await scrollY(page)) - left), `${hotspot}: Back restores the home scroll`).toBeLessThanOrEqual(2);
      expect(await focusedDescription(page), `${hotspot}: focus returns to the sticker`).toBe(`[data-hotspot=${hotspot}]`);
    }
    if (testInfo.project.name === 'desktop') {
      // The magnifier engages on the stage, not on a sticker link, and never intercepts the sticker. The sticker
      // clicks above placed it (a press on the photograph is a placement), so Reset clears it first.
      const stage = page.locator('.lid__stage');
      await page.getByRole('button', { name: 'Reset' }).click();
      await expect(stage).toHaveAttribute('data-lens', 'off');
      const box = await requireBox(stage);
      await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.8);
      await expect(stage).toHaveAttribute('data-lens', 'on');
      await expect(page.getByTestId('lid-lens')).toBeVisible();
      await page.mouse.move(2, 2);
      await expect(stage).toHaveAttribute('data-lens', 'off');
    }
  });

  test('the terminal navigates by typed command and by its listed links', async ({ page }, testInfo) => {
    skipUnlessProject(testInfo, 'desktop');
    await gotoAndSettle(page, '/?intro=skip');
    const terminal = page.getByTestId('nav-terminal');
    await scrollIntoView(terminal, 'center');
    const input = page.getByTestId('terminal-input');
    // The terminal opens on the four project destinations with their real hrefs.
    for (const id of ['animalabs', 'opencraft', 'diffex', 'uplate'] as const) {
      await expect(terminal.locator(`a[href$="?project=${id}"]`).first()).toContainText(projectById[id].name);
    }

    // A typed command that names a page opens it; Back restores the terminal's place and focus inside it.
    const left = await scrollY(page);
    await input.fill('background');
    await input.press('Enter');
    await expectWorldSettled(page, 'background');
    expect(currentRoute(page).search).toBe('?view=background');
    await goBackFromHeader(page);
    await expectHomeSettled(page);
    expect(Math.abs((await scrollY(page)) - left), 'Back restores the home scroll').toBeLessThanOrEqual(2);
    expect(
      await page.evaluate(() => document.activeElement?.closest('[data-testid="nav-terminal"]') !== null && document.activeElement !== document.body),
      `focus returns into the terminal, not the body (was ${await focusedDescription(page)})`,
    ).toBe(true);

    // An unknown word is answered, not executed.
    await input.fill('rm -rf');
    await input.press('Enter');
    await expect(terminal.locator('.term__line--unknown')).toContainText('is not a command here');

    // A listed project link enters that world.
    await page.getByRole('button', { name: 'projects' }).click();
    const craft = terminal.locator('a[href$="?project=opencraft"]').last();
    await craft.click();
    await expectWorldSettled(page, 'opencraft');
    await goBackFromHeader(page);
    await expectHomeSettled(page);

    // Contact is a home scene: the command moves the page to the contact heading natively.
    await input.fill('contact');
    await input.press('Enter');
    await expect.poll(() => currentRoute(page).hash).toBe('#contact');
    await expectInViewport(page.locator('h2#contact-heading'));
    await expectHomeSettled(page);
  });

  test('phones: the personal scene stacks without overlap and the hotspots stay on the photograph', async ({ page }, testInfo) => {
    skipUnlessProject(testInfo, 'mobile', 'narrow');
    await gotoAndSettle(page, '/?intro=skip');
    await scrollIntoView(page.locator('#about'));
    const width = page.viewportSize()?.width ?? 0;
    const photo = await requireBox(page.locator('img.lid__photo'));
    const terminal = await requireBox(page.getByTestId('nav-terminal'));
    expect(photo.x).toBeGreaterThanOrEqual(0);
    expect(photo.x + photo.width).toBeLessThanOrEqual(width + 1);
    expect(terminal.y, 'the terminal follows the photograph in flow').toBeGreaterThanOrEqual(photo.y + photo.height - 1);
    for (const target of await page.locator('a.lid__target').all()) {
      const box = await requireBox(target);
      expect(box.x).toBeGreaterThanOrEqual(photo.x - 1);
      expect(box.x + box.width).toBeLessThanOrEqual(photo.x + photo.width + 1);
      expect(box.y).toBeGreaterThanOrEqual(photo.y - 1);
      expect(box.y + box.height).toBeLessThanOrEqual(photo.y + photo.height + 1);
    }
    expect(await documentScrollWidth(page)).toBeLessThanOrEqual(width);
  });
});

test.describe('journey hygiene', () => {
  test('desktop: a complete journey through every destination produces no errors or failed requests', async ({ page }, testInfo) => {
    skipUnlessProject(testInfo, 'desktop');
    const log = collectConsoleErrors(page);
    await gotoAndSettle(page, '/?intro=skip');
    await waitForRenderState(page, ['ready', 'fallback', 'failed']);
    for (const destination of DESTINATIONS.filter((item): item is DestinationCase & { origin: string } => Boolean(item.origin))) {
      await enterFrom(page, page.getByTestId(destination.origin));
      await expectWorldSettled(page, destination.id);
      await page.goBack();
      await expectHomeSettled(page);
    }
    await scrollIntoView(page.locator('#about'));
    await page.getByTestId('terminal-input').fill('background');
    await page.getByTestId('terminal-input').press('Enter');
    await expectWorldSettled(page, 'background');
    await page.goBack();
    await expectHomeSettled(page);
    await page.waitForTimeout(300);
    expectCleanLog(log);
  });
});
