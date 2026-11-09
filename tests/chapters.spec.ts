/// <reference lib="dom" />
import { test, expect, type Page } from '@playwright/test';
import { chapters, education, experience, experienceProjects, hackathonProjects, identity, nav, projectById, projects, skills } from '../src/content/site';
import type { Project } from '../src/content/types';
import { READING_LINE, REVEAL_SPAN } from '../src/lib/reveal';
import { PANE_START } from '../src/intro/intro-path';
import {
  FORBIDDEN_TEXT,
  article,
  chapter,
  compositedContrast,
  contrastRatio,
  contributionPanel,
  contributionTab,
  expectAnchorPlaced,
  expectAtLeastOne,
  flowStep,
  gotoAndSettle,
  requireBox,
  scrollThroughPage,
  skipUnlessProject,
  waitForRenderState,
  waitForScrollIdle,
} from './helpers';

const CHAPTER_IDS = ['experience', 'hackathons', 'ventures', 'about', 'contact'];

/** Asserts a computed rgb() colour is within two units per channel of the authored one. */
function expectNear(color: string, rgb: [number, number, number]) {
  const match = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  expect(match, `unparsable colour ${color}`).not.toBeNull();
  const channels = match ? [Number(match[1]), Number(match[2]), Number(match[3])] : [];
  channels.forEach((value, i) => expect(Math.abs(value - rgb[i]), `${color} vs rgb(${rgb.join(', ')})`).toBeLessThanOrEqual(2));
}

/** What one project article renders, gathered in a single round trip so a slow frame costs one wait rather than fifteen. */
interface ProjectRender {
  count: number;
  heading: string | null;
  text: string;
  alts: string[];
  hrefs: string[];
}

function renderedProject(page: Page, id: string): Promise<ProjectRender> {
  return page.evaluate((id) => {
    const nodes = document.querySelectorAll(`article[data-testid="project-${id}"]`);
    const node = nodes[0];
    return {
      count: nodes.length,
      heading: node?.querySelector(`h3#project-title-${id}`)?.textContent ?? null,
      text: node?.textContent ?? '',
      alts: node ? Array.from(node.querySelectorAll('img'), (img) => img.getAttribute('alt') ?? '') : [],
      hrefs: node ? Array.from(node.querySelectorAll('a'), (a) => a.getAttribute('href') ?? '') : [],
    };
  }, id);
}

/** The normalisation toHaveText and toContainText apply to both sides: zero-width spaces and soft hyphens dropped, whitespace collapsed. */
function normalizeText(text: string): string {
  return text.replace(/[\u200b\u00ad]/g, '').trim().replace(/\s+/g, ' ');
}

/** Every sentence a project must show on the main page, with no control pressed, reported as what is missing. */
function missingFromProject(project: Project, rendered: ProjectRender): string[] {
  if (rendered.count !== 1) return [`article (found ${rendered.count})`];
  const text = normalizeText(rendered.text);
  const missing: string[] = [];
  const expectText = (label: string, value: string) => {
    if (!text.includes(normalizeText(value))) missing.push(`${label} "${value}"`);
  };
  if (normalizeText(rendered.heading ?? '') !== normalizeText(project.name)) {
    missing.push(`name heading "${project.name}" (found ${JSON.stringify(rendered.heading)})`);
  }
  expectText('role', project.role);
  if (project.dates) expectText('dates', project.dates);
  expectText('summary', project.summary);
  for (const figure of project.figures) expectText('figure', figure);
  for (const link of project.links) {
    if (!rendered.hrefs.includes(link.href)) missing.push(`link ${link.href}`);
  }
  for (const evidence of project.evidence) {
    if (!rendered.alts.includes(evidence.alt)) missing.push(`image "${evidence.alt}"`);
    expectText('caption', evidence.caption);
  }
  const award = project.award;
  if (award) {
    expectText('award event', award.event);
    for (const { title } of award.titles) expectText('award title', title);
    if (!rendered.hrefs.includes(award.proof.href)) missing.push(`proof link ${award.proof.href}`);
  }
  return missing;
}

/** Polls the one-round-trip gather until nothing is missing; a failure names the project and every missing string. */
async function expectProjectOnPage(page: Page, project: Project) {
  await expect
    .poll(async () => missingFromProject(project, await renderedProject(page, project.id)), {
      message: `${project.id} is missing content on the main page`,
    })
    .toEqual([]);
}

/**
 * Asserts a settled chapter landing shows one continuous field under the
 * navigation: the header is a solid field (no mask) in the arriving chapter's
 * colour, the chapter's top edge meets the header's bottom edge, and the
 * chapter label sits fully below it.
 */
async function expectSolidLanding(page: Page, id: string) {
  await waitForScrollIdle(page);
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.zone), { message: `zone at #${id}` }).toBe(id);
  const seam = await page.evaluate((id) => {
    const header = document.querySelector('header[data-testid="site-header"]') as HTMLElement;
    const section = document.getElementById(id) as HTMLElement;
    const label = section.querySelector(`[data-testid="chapter-label-${id}"]`) as HTMLElement;
    const headerStyle = getComputedStyle(header);
    return {
      headerBottom: header.getBoundingClientRect().bottom,
      chapterTop: section.getBoundingClientRect().top,
      labelTop: label.getBoundingClientRect().top,
      mask: headerStyle.maskImage,
      headerField: headerStyle.backgroundColor,
      chapterField: getComputedStyle(section).backgroundColor,
    };
  }, id);
  expect(seam.mask, 'the header field runs solid through its full height').toBe('none');
  expect(Math.abs(seam.chapterTop - seam.headerBottom), `#${id} top ${seam.chapterTop} meets the header edge ${seam.headerBottom}`).toBeLessThanOrEqual(1);
  expect(seam.headerField, 'the header has taken the arriving chapter\'s field').toBe(seam.chapterField);
  expect(seam.labelTop, 'the chapter label is fully below the header').toBeGreaterThanOrEqual(seam.headerBottom + 8);
}

test.describe('chapters', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    skipUnlessProject(testInfo, 'desktop', 'mobile');
    // Chapter choreography is independent of the spatial entrance; the live
    // portal has dedicated coverage below and in opening.spec.ts.
    await gotoAndSettle(page, '/?intro=skip&webgl=off');
  });

  test('the five destinations follow the opening in order, each on its own surface', async ({ page }) => {
    const order = await page.evaluate((ids) => {
      const tops = ids.map((id) => {
        const el = document.getElementById(id);
        return el ? el.getBoundingClientRect().top + window.scrollY : Number.NaN;
      });
      return { tops, openingBottom: (document.getElementById('opening')?.offsetHeight ?? 0) };
    }, CHAPTER_IDS);
    for (let i = 0; i < CHAPTER_IDS.length; i += 1) {
      expect(order.tops[i], `#${CHAPTER_IDS[i]} should exist`).not.toBeNaN();
      if (i > 0) expect(order.tops[i], `#${CHAPTER_IDS[i]} should follow #${CHAPTER_IDS[i - 1]}`).toBeGreaterThan(order.tops[i - 1]);
    }
    for (const { id, title, number } of chapters) {
      const section = chapter(page, id);
      await expect(section).toHaveAttribute('aria-labelledby', `${id}-heading`);
      await expect(section.locator(`h2#${id}-heading`)).toHaveText(title);
      await expect(page.locator(`[data-testid="chapter-label-${id}"]`)).toContainText(`${number} / ${title}`);
    }
    await expect(chapter(page, 'contact').locator('h2#contact-heading')).toHaveText('Contact');

    // Each chapter paints a different surface from the one before it, and OpenCraft from AnimaLabs.
    const surfaces = await page.evaluate(() => {
      const of = (selector: string) => {
        const el = document.querySelector(selector);
        return el ? getComputedStyle(el).backgroundColor : 'missing';
      };
      return {
        hackathons: of('[data-testid="chapter-hackathons"]'),
        opencraft: of('[data-testid="project-opencraft"]'),
        experience: of('[data-testid="chapter-experience"]'),
        ventures: of('[data-testid="chapter-ventures"]'),
        about: of('[data-testid="chapter-about"]'),
      };
    });
    // Headless Chrome colour-manages the computed values by a unit or two.
    expectNear(surfaces.hackathons, [58, 44, 72]);
    expectNear(surfaces.opencraft, [28, 44, 15]);
    expectNear(surfaces.experience, [236, 235, 230]);
    expectNear(surfaces.ventures, [10, 11, 13]);
    expectNear(surfaces.about, [22, 23, 27]);
  });

  test('chapter animations hold their arrival coordinates while the terminal pane grows', async ({ page }) => {
    await gotoAndSettle(page, '/?intro=skip');
    await waitForRenderState(page, ['ready']);
    const end = await page.locator('#opening').evaluate((element) => (element as HTMLElement).offsetHeight);
    const read = () => page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>('[data-reveal], [data-takeover], [data-progress], #experience'), (element) => ({
      reveal: element.style.getPropertyValue('--reveal'),
      takeover: element.style.getPropertyValue('--takeover'),
      progress: element.style.getPropertyValue('--progress'),
      covered: element.style.getPropertyValue('--covered'),
    })));
    for (const fraction of [0.25, 0.7]) {
      await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), Math.round(end * (PANE_START + (1 - PANE_START) * fraction)));
      await expect(page.locator('html')).toHaveAttribute('data-intro-stage', 'pane');
      await page.waitForTimeout(150);
      const inPane = await read();
      await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), end);
      await expect(page.locator('html')).toHaveAttribute('data-intro-stage', 'done');
      await page.waitForTimeout(150);
      expect(await read(), 'the same natural landing drives the pane and the real chapter').toEqual(inPane);
    }
  });

  test('all six projects are on the main page in order, with no dialog and no stray canvas', async ({ page }) => {
    const articles = page.locator('article[data-testid^="project-"]');
    await expect(articles).toHaveCount(projects.length);
    const ids = await articles.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-testid')));
    expect(ids).toEqual(projects.map((project) => `project-${project.id}`));
    await expect(article(page, 'animalabs').locator('a[href*="github.com"]')).toHaveCount(0);
    await expect(page.locator('dialog')).toHaveCount(0);
    await expect(page.locator('canvas:not([data-testid="scene"] canvas)')).toHaveCount(0);
  });

  // One test per project keeps each within its own budget when every round trip waits for a software-rendered frame.
  for (const project of projects) {
    test(`${project.id} is readable on the main page without opening anything`, async ({ page }) => {
      await expectProjectOnPage(page, project);
    });
  }

  test('every project feature and experience contribution is readable in blocks or labelled controls', async ({ page }) => {
    for (const project of projects) {
      const node = article(page, project.id);
      const tabs = node.locator('[role="tab"]');
      if ((await tabs.count()) === 0) {
        for (const contribution of project.contributions) {
          const block = node.locator(`[data-testid="contribution-${project.id}-${contribution.id}"]`);
          await expect(block).toContainText(contribution.label);
          for (const sentence of contribution.body) await expect(block, `${project.id} ${contribution.id}`).toContainText(sentence);
        }
        continue;
      }
      expect(hackathonProjects.map((p) => p.id), `${project.id} should only use tabs in the hackathon chapter`).toContain(project.id);
      for (const contribution of project.contributions) {
        const tab = contributionTab(page, project.id, contribution.id);
        await expect(tab).toHaveText(contribution.label);
        await tab.scrollIntoViewIfNeeded();
        await tab.click();
        await expect(tab).toHaveAttribute('aria-selected', 'true');
        const panel = contributionPanel(page, project.id);
        await expect(panel).toHaveAttribute('data-contribution', contribution.id);
        for (const sentence of contribution.body) await expect(panel, `${project.id} ${contribution.id}`).toContainText(sentence);
      }
    }
  });

  test('each hackathon win has one award block in its spread, after Experience and before Ventures', async ({ page }) => {
    await expect(page.locator('[data-testid="hackathons-index"], .hack__index')).toHaveCount(0);
    const positions = await page.evaluate(() => {
      const top = (selector: string) => document.querySelector(selector)!.getBoundingClientRect().top + window.scrollY;
      return {
        rtx: top('[data-testid="project-rtx"]'),
        animalabs: top('[data-testid="award-animalabs"]'),
        opencraft: top('[data-testid="award-opencraft"]'),
        ventures: top('#ventures'),
      };
    });
    expect(positions.rtx).toBeLessThan(positions.animalabs);
    expect(positions.animalabs).toBeLessThan(positions.opencraft);
    expect(positions.opencraft).toBeLessThan(positions.ventures);
    await expect(page.locator('[data-testid^="award-"]')).toHaveCount(hackathonProjects.length);
    for (const project of hackathonProjects) {
      const award = article(page, project.id).getByTestId(`award-${project.id}`);
      await expect(award).toHaveCount(1);
      await expect(award).toContainText(project.award!.event);
      for (const { title } of project.award!.titles) await expect(award).toContainText(title);
    }

    // Scroll the way a reader would and confirm each award block passes through the viewport.
    const seen = await page.evaluate(async () => {
      const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
      const targets = ['award-animalabs', 'award-opencraft'];
      const seenIds: string[] = [];
      const step = Math.max(200, Math.floor(window.innerHeight * 0.6));
      for (let i = 0; i < 80; i += 1) {
        for (const id of targets) {
          const r = document.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect();
          if (r && r.top >= 0 && r.bottom <= window.innerHeight && !seenIds.includes(id)) seenIds.push(id);
        }
        if (seenIds.length === targets.length) break;
        window.scrollBy({ top: step, behavior: 'instant' });
        await sleep(40);
      }
      return seenIds;
    });
    expect(seen).toEqual(['award-animalabs', 'award-opencraft']);
  });

  test('the hackathon media arrives inside the chapter viewport and the first role arrives with Experience', async ({ page }, testInfo) => {
    const vh = page.viewportSize()?.height ?? 0;
    const clearance = await page.evaluate(() => Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-clearance')));
    // Land the chapter under the header the way the navigation does, let the arrivals settle, then measure what the reader sees.
    await page.locator('#hackathons').evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
    await waitForScrollIdle(page, 200);
    await page.waitForTimeout(200);
    const media = await requireBox(article(page, 'animalabs').locator('img').first());
    if (testInfo.project.name === 'desktop') {
      expect(media.y, 'the real AnimaLabs media starts inside the first Hackathons viewport').toBeLessThan(vh * 0.6);
      const visibleHeight = Math.min(vh, media.y + media.height) - Math.max(clearance, media.y);
      expect(visibleHeight, 'at least half of the real image is visible on arrival').toBeGreaterThanOrEqual(media.height * 0.5);
    }
    await page.locator('#experience').evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
    await waitForScrollIdle(page, 200);
    await page.waitForTimeout(250);
    const heading = await requireBox(page.locator('h2#experience-heading'));
    const judi = article(page, 'judi');
    const judiBox = await requireBox(judi);
    const lead = await requireBox(judi.locator('.project__lead'));
    expect(heading.y, 'the chapter heading is placed under the header').toBeGreaterThanOrEqual(clearance - 2);
    expect(judiBox.y - (heading.y + heading.height), 'no blank band between EXPERIENCE and the first role').toBeLessThanOrEqual(120);
    expect(lead.y, 'the Firecracker lead is inside the first Experience viewport').toBeLessThan(vh * 0.75);
    if (testInfo.project.name === 'mobile') {
      const title = await requireBox(judi.locator('h3.project__title'));
      expect(lead.y - title.y, 'on phones the lead follows the employer name directly').toBeLessThanOrEqual(120);
      const facts = await requireBox(judi.locator('dl.experience__facts'));
      expect(facts.y, 'the condensed facts sit right after the lead').toBeGreaterThan(lead.y);
      expect(facts.y - (lead.y + lead.height)).toBeLessThanOrEqual(40);
      expect(facts.height, 'the facts read as a compact block, not a ledger').toBeLessThanOrEqual(120);
    }
  });

  test('arrivals and takeovers are scroll-linked, settle in reading position, and reverse on the way back up', async ({ page }) => {
    const spread = article(page, 'opencraft');
    const head = spread.locator('.spread__head');
    expect(await spread.locator('.spread__media').evaluate((element) => getComputedStyle(element).clipPath), 'the image reveal never crops its caption').toBe('none');
    const readSpread = () =>
      spread.evaluate((el) => ({
        state: el.dataset.revealState,
        reveal: Number(el.style.getPropertyValue('--reveal')),
        transform: getComputedStyle(el.querySelector('.spread__head')!).transform,
        opacity: Number(getComputedStyle(el.querySelector('.spread__head')!).opacity),
        clip: getComputedStyle(el.querySelector('.spread__media .media__image')!).clipPath,
      }));
    const placeTop = async (selector: string, fraction: number) => {
      await page.evaluate(
        ({ selector, fraction }) => {
          const top = document.querySelector(selector)!.getBoundingClientRect().top + window.scrollY;
          window.scrollTo({ top: top - window.innerHeight * fraction, behavior: 'instant' });
        },
        { selector, fraction },
      );
      await page.waitForTimeout(120);
    };

    // Far below the viewport: pending, moved aside, and transparent, but fully in the document.
    let state = await readSpread();
    expect(state.state).toBe('pending');
    expect(state.reveal).toBe(0);
    expect(state.opacity).toBe(0);
    expect(state.clip).not.toBe('none');
    await expect(head).toHaveCount(1);

    // Top edge at 85% of the viewport: arriving, part way through its travel.
    await placeTop('#project-opencraft', 0.85);
    state = await readSpread();
    expect(state.state).toBe('arriving');
    expect(state.reveal).toBeGreaterThan(0);
    expect(state.reveal).toBeLessThan(1);
    expect(state.opacity).toBeGreaterThan(0);
    expect(state.opacity).toBeLessThan(1);
    expect(state.transform).not.toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
    const midway = state.reveal;

    // In the reading zone: settled, no transform, no clip, full opacity.
    await placeTop('#project-opencraft', 0.15);
    state = await readSpread();
    expect(state.state).toBe('settled');
    expect(state.reveal).toBe(1);
    expect(state.opacity).toBe(1);
    expect(state.transform).toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
    expect(state.clip).toMatch(/^(none|inset\(0(px|%)? 0(px|%)? 0(px|%)? 0(px|%)?\))$/);
    await expect(head.locator('h3')).toBeVisible();

    // Back up to the same position: the same intermediate value, so the motion is reversible.
    await placeTop('#project-opencraft', 0.85);
    state = await readSpread();
    expect(state.state).toBe('arriving');
    expect(state.reveal).toBeCloseTo(midway, 2);

    // The Ventures takeover: its surface rising writes --takeover on itself and --covered on the chapter
    // beneath; only the OpenCraft media plane recedes, and every word of the outgoing spread stays opaque.
    await placeTop('#ventures', 0.65);
    const takeover = await page.evaluate(() => {
      const opaque = (selector: string) => Number(getComputedStyle(document.querySelector(selector)!).opacity);
      return {
        takeover: Number(document.getElementById('ventures')!.style.getPropertyValue('--takeover')),
        covered: Number(document.getElementById('hackathons')!.style.getPropertyValue('--covered')),
        title: getComputedStyle(document.getElementById('ventures-heading')!).transform,
        recedes: getComputedStyle(document.querySelector('#project-opencraft .recedes')!).transform,
        recedesIsMedia: document.querySelector('#project-opencraft .recedes')!.classList.contains('spread__media'),
        mediaOpacity: opaque('#project-opencraft .recedes'),
        textOpacity: [
          opaque('#project-opencraft [role="tabpanel"]'),
          opaque('#project-opencraft [data-testid="flow-opencraft"]'),
          opaque('#project-opencraft .spread__proof'),
          opaque('#project-opencraft .spread__head'),
        ],
      };
    });
    expect(takeover.takeover).toBeGreaterThan(0);
    expect(takeover.takeover).toBeLessThan(1);
    expect(takeover.covered).toBeCloseTo(takeover.takeover, 3);
    expect(takeover.title).not.toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
    expect(takeover.recedesIsMedia).toBe(true);
    expect(takeover.recedes).not.toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
    expect(takeover.mediaOpacity).toBe(1);
    expect(takeover.textOpacity).toEqual([1, 1, 1, 1]);
    await placeTop('#ventures', 0.05);
    const settled = await page.evaluate(() => ({
      takeover: Number(document.getElementById('ventures')!.style.getPropertyValue('--takeover')),
      title: getComputedStyle(document.getElementById('ventures-heading')!).transform,
      lead: getComputedStyle(document.querySelector('[data-testid="project-diffex"] .venture-diffex__title')!).transform,
    }));
    expect(settled.takeover).toBe(1);
    expect(settled.title).toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
    expect(settled.lead).toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
    for (const id of ['hackathons', 'ventures', 'about']) {
      await expect(page.locator(`#${id}`)).toHaveAttribute('data-takeover', '');
    }
  });

  test('each award arrives as one movement with its media: the rule draws and the titles settle before the summary is read', async ({ page }) => {
    const vh = page.viewportSize()?.height ?? 0;
    const readAward = (id: string) =>
      page.evaluate((id) => {
        const spread = document.getElementById(`project-${id}`)!;
        const award = spread.querySelector('.award') as HTMLElement;
        const scale = (transform: string) => {
          const match = transform.match(/^matrix\(([-\d.e]+),/);
          return transform === 'none' ? 1 : match ? Number(match[1]) : Number.NaN;
        };
        const titles = Array.from(award.querySelectorAll<HTMLElement>('.award__titles li')).map((li) => {
          const style = getComputedStyle(li);
          return { opacity: Number(style.opacity), transform: style.transform, text: li.textContent ?? '' };
        });
        return {
          reveal: Number(spread.style.getPropertyValue('--reveal')),
          rule: scale(getComputedStyle(award, '::before').transform),
          ruleOrigin: getComputedStyle(award, '::before').transformOrigin,
          titles,
          clip: getComputedStyle(spread.querySelector('.spread__media .media__image')!).clipPath,
          summaryTop: spread.querySelector('.spread__summary')!.getBoundingClientRect().top,
        };
      }, id);
    const placeTop = async (selector: string, fraction: number) => {
      await page.evaluate(
        ({ selector, fraction }) => {
          const top = document.querySelector(selector)!.getBoundingClientRect().top + window.scrollY;
          window.scrollTo({ top: top - window.innerHeight * fraction, behavior: 'instant' });
        },
        { selector, fraction },
      );
      await page.waitForTimeout(120);
    };
    const settledTransform = /^(none|matrix\(1, 0, 0, 1, 0, 0\))$/;

    // Just inside the viewport: the proof has started opening but the recognition has not yet begun.
    await placeTop('#project-animalabs', 0.95);
    let state = await readAward('animalabs');
    expect(state.reveal).toBeGreaterThan(0);
    expect(state.rule).toBeCloseTo(0, 2);
    for (const title of state.titles) expect(title.opacity).toBe(0);

    // Part way: the rule is drawing from the text side, the titles are settling, and the crop is still opening.
    await placeTop('#project-animalabs', 0.8);
    state = await readAward('animalabs');
    expect(state.rule).toBeGreaterThan(0.2);
    expect(state.rule).toBeLessThan(0.8);
    expect(state.ruleOrigin).toMatch(/^0px /);
    for (const title of state.titles) {
      expect(title.opacity).toBeGreaterThan(0.2);
      expect(title.opacity).toBeLessThan(0.8);
      expect(title.transform).not.toMatch(settledTransform);
    }
    expect(state.clip).not.toMatch(/^(none|inset\(0(px|%)? 0(px|%)? 0(px|%)? 0(px|%)?\))$/);
    const midway = state;

    // The summary at the reading line: every award title is already fully readable, in its final baseline,
    // under a complete rule, while the picture may still be finishing its opening.
    await placeTop('#project-animalabs .spread__summary', 1 - REVEAL_SPAN);
    state = await readAward('animalabs');
    expect(state.summaryTop).toBeLessThanOrEqual(vh * (1 - REVEAL_SPAN) + 2);
    expect(state.rule).toBe(1);
    expect(state.titles.map((title) => title.text)).toEqual(
      projectById.animalabs.award!.titles.map(({ outcome, title }) => `${outcome} ${title}`),
    );
    for (const title of state.titles) {
      expect(title.opacity).toBe(1);
      expect(title.transform).toMatch(settledTransform);
    }

    // Back to the same position: the same values, so the movement reverses with the scroll.
    await placeTop('#project-animalabs', 0.8);
    state = await readAward('animalabs');
    expect(state.rule).toBeCloseTo(midway.rule, 2);
    expect(state.titles[0].opacity).toBeCloseTo(midway.titles[0].opacity, 2);

    // OpenCraft mirrors the direction: its rule draws from the right, where its text sits.
    await placeTop('#project-opencraft', 0.8);
    state = await readAward('opencraft');
    expect(state.rule).toBeGreaterThan(0.2);
    expect(state.rule).toBeLessThan(0.8);
    expect(state.ruleOrigin).not.toMatch(/^0px /);
  });

  test('desktop: the OpenCraft media holds while the dark Ventures surface advances over it', async ({ page }, testInfo) => {
    skipUnlessProject(testInfo, 'desktop');
    const clearance = await page.evaluate(() => Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-clearance')));
    const media = article(page, 'opencraft').locator('figure.spread__media');
    expect(await media.evaluate((el) => getComputedStyle(el).position)).toBe('sticky');
    // Read down the right column: the media stays at the top of the viewport while the text scrolls.
    await page.locator('#project-opencraft .spread__proof').evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.waitForTimeout(150);
    let box = await requireBox(media);
    // Held at the header line; the recede may already have lifted it by up to 4vh.
    const held = clearance + 16;
    expect(box.y, 'the media is held under the header').toBeLessThanOrEqual(held + 1);
    expect(box.y, 'the media is held under the header').toBeGreaterThanOrEqual(held - 40);
    // The cover: Ventures' surface rises over the held media before the media is pushed away.
    await page.evaluate(() => {
      const top = document.getElementById('ventures')!.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({ top: top - window.innerHeight * 0.55, behavior: 'instant' });
    });
    await page.waitForTimeout(150);
    box = await requireBox(media);
    const ventures = await requireBox(chapter(page, 'ventures'));
    expect(ventures.y, 'the dark edge has risen above the bottom of the held media').toBeLessThan(box.y + box.height);
    expect(ventures.y, 'and the media is still visible above it').toBeGreaterThan(box.y + 40);
    expect(box.y, 'the media is still held, not pushed').toBeLessThanOrEqual(held + 1);
    expect(box.y, 'the media is still held, not pushed').toBeGreaterThanOrEqual(held - 40);
    const text = await page.evaluate(() =>
      ['[role="tabpanel"]', '[data-testid="flow-opencraft"]', '.spread__proof'].map((s) => Number(getComputedStyle(document.querySelector(`#project-opencraft ${s}`)!).opacity)),
    );
    expect(text).toEqual([1, 1, 1]);
    // Under reduced motion the same reader meets plain document order: no hold, no overlap.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForTimeout(100);
    expect(await media.evaluate((el) => getComputedStyle(el).position)).not.toBe('sticky');
    const stacked = await page.evaluate(() => {
      const hack = document.getElementById('hackathons')!.getBoundingClientRect();
      const exp = document.getElementById('ventures')!.getBoundingClientRect();
      return exp.top - hack.bottom;
    });
    expect(Math.round(stacked)).toBe(0);
  });

  test('the AnimaLabs controls change the explanation and highlight the matching steps', async ({ page }) => {
    const project = projectById.animalabs;
    const panel = contributionPanel(page, project.id);
    await contributionTab(page, project.id, 'research').scrollIntoViewIfNeeded();
    await expect(contributionTab(page, project.id, 'research')).toHaveAttribute('aria-selected', 'true');
    await expect(panel).toContainText('Europe PMC');
    await expect(flowStep(page, project.id, 'search')).toHaveAttribute('data-active', 'true');
    await expect(flowStep(page, project.id, 'compare')).toHaveAttribute('data-active', 'false');

    const before = await panel.innerText();
    await contributionTab(page, project.id, 'analyst').click();
    await expect(panel).toHaveAttribute('data-contribution', 'analyst');
    expect(await panel.innerText()).not.toBe(before);
    await expect(panel).toContainText('compares them with published studies');
    await expect(flowStep(page, project.id, 'simulate')).toHaveAttribute('data-active', 'true');
    await expect(flowStep(page, project.id, 'compare')).toHaveAttribute('data-active', 'true');
    await expect(flowStep(page, project.id, 'search')).toHaveAttribute('data-active', 'false');
    await expect(flowStep(page, project.id, 'compare')).toHaveAttribute('aria-current', 'step');

    // Keyboard: the arrow keys move the selection and the focus; Home returns.
    await contributionTab(page, project.id, 'analyst').focus();
    await page.keyboard.press('ArrowRight');
    await expect(contributionTab(page, project.id, 'reports')).toBeFocused();
    await expect(panel).toHaveAttribute('data-contribution', 'reports');
    await expect(panel).toContainText('23 charts');
    await expect(flowStep(page, project.id, 'report')).toHaveAttribute('data-active', 'true');
    await page.keyboard.press('Home');
    await expect(contributionTab(page, project.id, 'research')).toBeFocused();
    await expect(panel).toHaveAttribute('data-contribution', 'research');

    // Inactive steps stay readable with a single dim, not alpha on top of opacity; the selected step is told by rule and weight.
    await contributionTab(page, project.id, 'analyst').click();
    // The step colours transition over 200ms; sample once they have settled.
    await page.waitForTimeout(350);
    const steps = await page.evaluate((id) => {
      const read = (step: string) => {
        const el = document.querySelector<HTMLElement>(`[data-testid="flow-step-${id}-${step}"]`)!;
        const label = el.querySelector<HTMLElement>('.flow__step-label')!;
        const alpha = (color: string) => {
          const match = color.match(/rgba?\(\d+,\s*\d+,\s*\d+(?:,\s*([\d.]+))?\)/);
          return match ? (match[1] === undefined ? 1 : Number(match[1])) : Number.NaN;
        };
        return {
          opacity: Number(getComputedStyle(el).opacity),
          labelAlpha: alpha(getComputedStyle(label).color),
          weight: Number(getComputedStyle(label).fontWeight),
          rule: getComputedStyle(el).borderTopWidth,
        };
      };
      return { inactive: read('search'), active: read('compare') };
    }, project.id);
    expect(steps.inactive.opacity).toBe(1);
    expect(steps.active.opacity).toBe(1);
    expect(steps.inactive.labelAlpha).toBeGreaterThanOrEqual(0.8);
    expect(steps.active.labelAlpha).toBe(1);
    expect(steps.active.weight).toBeGreaterThan(steps.inactive.weight);
    expect(Number.parseFloat(steps.active.rule)).toBeGreaterThan(Number.parseFloat(steps.inactive.rule));

    // The award, summary, and proof never move behind the controls.
    const node = article(page, project.id);
    for (const { title } of project.award?.titles ?? []) await expect(node.getByText(title)).toBeVisible();
    await expect(node.getByText(project.summary)).toBeVisible();
    await expect(node.locator(`a[href="${project.award?.proof.href}"]`).first()).toBeVisible();
  });

  test('the OpenCraft controls explain the backend and highlight the schematic', async ({ page }) => {
    const project = projectById.opencraft;
    const panel = contributionPanel(page, project.id);
    await contributionTab(page, project.id, 'memory').scrollIntoViewIfNeeded();
    await contributionTab(page, project.id, 'memory').click();
    await expect(panel).toContainText('pgvector');
    await expect(flowStep(page, project.id, 'pgvector')).toHaveAttribute('data-active', 'true');
    await expect(flowStep(page, project.id, 'realtime')).toHaveAttribute('data-active', 'false');
    await contributionTab(page, project.id, 'testing').click();
    await expect(panel).toContainText('job contention, memory writes, and chat-based task handoff');
    await expect(flowStep(page, project.id, 'harness')).toHaveAttribute('data-active', 'true');
    await expect(flowStep(page, project.id, 'pgvector')).toHaveAttribute('data-active', 'false');
    const node = article(page, project.id);
    await expect(node.locator('a[href="https://github.com/MarcDasilva/OpenCraft"]').first()).toBeVisible();
    await expect(node.locator('a[href="https://devpost.com/software/opencraft"]').first()).toBeVisible();
  });

  test('Watch demo opens the real video in a new tab without loading it inline', async ({ page }) => {
    await expect(page.locator('iframe')).toHaveCount(0);
    await expect(page.locator('video')).toHaveCount(0);
    await page.context().route('https://www.youtube.com/**', (route) =>
      route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>intercepted</title>' }),
    );
    const link = article(page, 'animalabs').locator('a[href="https://www.youtube.com/watch?v=UBaKKoPopSg"]').first();
    await link.scrollIntoViewIfNeeded();
    await expect(link).toHaveText('Watch demo');
    await expect(link).toHaveAttribute('target', '_blank');
    const [popup] = await Promise.all([page.waitForEvent('popup'), link.click()]);
    await popup.waitForLoadState();
    expect(popup.url()).toBe('https://www.youtube.com/watch?v=UBaKKoPopSg');
    await popup.close();
    await expect(page.locator('iframe')).toHaveCount(0);
  });

  test('external links open in a new tab with rel=noreferrer', async ({ page }) => {
    const external = page.locator('main a[href^="http"]');
    const offenders = await external.evaluateAll((nodes) =>
      nodes
        .filter((node) => node.getAttribute('target') !== '_blank' || !(node.getAttribute('rel') ?? '').split(/\s+/).includes('noreferrer'))
        .map((node) => `${node.getAttribute('href')} target=${node.getAttribute('target')} rel=${node.getAttribute('rel')}`),
    );
    expect(offenders).toEqual([]);
  });

  test('experience carries both roles with their leads, scope, and diagrams on the light surface', async ({ page }) => {
    const section = chapter(page, 'experience');
    for (const entry of experience.filter((item) => item.project === 'judi' || item.project === 'rtx')) {
      for (const text of [entry.organisation, entry.role, entry.dates, entry.location]) {
        await expect(section, `experience entry ${entry.organisation}: "${text}"`).toContainText(text);
      }
    }
    const judi = article(page, 'judi');
    await expect(judi).toContainText('Firecracker execution platform');
    await expect(judi.locator('[data-testid="schematic-judi"]')).toBeVisible();
    for (const step of projectById.judi.flow?.steps ?? []) await expect(judi).toContainText(step.label);
    await expect(judi.locator('[data-testid="contribution-judi-claims"]')).toContainText('5M+ contracted lives');
    await expect(judi.locator('[data-testid="schematic-judi"]')).not.toContainText('5M+');

    const rtx = article(page, 'rtx');
    await expect(rtx).toContainText('Aircraft trajectory research');
    await expect(rtx).toContainText('Mentored by Raytheon engineers');
    const diagram = rtx.locator('[data-testid="diagram-rtx"]');
    await expect(diagram).toBeVisible();
    for (const step of projectById.rtx.flow?.steps ?? []) await expect(rtx).toContainText(step.label);

    const ink = await section.evaluate((el) => {
      const lead = el.querySelector('.project__lead') ?? el.querySelector('h3');
      return { surface: getComputedStyle(el).backgroundColor, text: lead ? getComputedStyle(lead).color : 'none' };
    });
    expect(contrastRatio(ink.text, ink.surface), `${ink.text} on ${ink.surface}`).toBeGreaterThanOrEqual(7);
  });

  test('the employer rail reads the position in the current role and hands over as the next role enters the reading zone', async ({ page }, testInfo) => {
    const vh = page.viewportSize()?.height ?? 0;
    const line = vh * READING_LINE;
    const readRoles = () =>
      page.evaluate(() => {
        const scale = (transform: string, axis: 'x' | 'y') => {
          if (transform === 'none') return 1;
          const match = transform.match(/^matrix\(([-\d.e]+), [-\d.e]+, [-\d.e]+, ([-\d.e]+),/);
          return match ? Number(axis === 'x' ? match[1] : match[2]) : Number.NaN;
        };
        return ['judi', 'rtx'].map((id) => {
          const role = document.querySelector<HTMLElement>(`article[data-testid="project-${id}"]`)!;
          const track = role.querySelector<HTMLElement>('.experience__track')!;
          const rail = role.querySelector<HTMLElement>('.experience__rail')!;
          const field = role.querySelector<HTMLElement>('.experience__field')!;
          const fill = getComputedStyle(track, '::after').transform;
          return {
            id,
            top: role.getBoundingClientRect().top,
            bottom: role.getBoundingClientRect().bottom,
            progress: Number(role.style.getPropertyValue('--progress')),
            fillY: scale(fill, 'y'),
            fillX: scale(fill, 'x'),
            track: track.getBoundingClientRect().toJSON() as DOMRect,
            rail: rail.getBoundingClientRect().toJSON() as DOMRect,
            field: field.getBoundingClientRect().toJSON() as DOMRect,
            railPosition: getComputedStyle(rail).position,
            trackPosition: getComputedStyle(track).position,
            title: role.querySelector('h3.project__title')!.textContent,
            facts: Array.from(role.querySelectorAll('.experience__fact dd'), (dd) => Number(getComputedStyle(dd).opacity)),
          };
        });
      });
    // Scrolls so the element's top edge sits `viewportTop` pixels from the top of the viewport.
    const placeTop = async (selector: string, viewportTop: number) => {
      await page.evaluate(
        ({ selector, viewportTop }) => {
          const top = document.querySelector(selector)!.getBoundingClientRect().top + window.scrollY;
          window.scrollTo({ top: Math.round(top - viewportTop), behavior: 'instant' });
        },
        { selector, viewportTop },
      );
      await page.waitForTimeout(150);
    };
    await expect(page.locator('article[data-progress]')).toHaveCount(experienceProjects.length);

    // Judi's top at the reading line: nothing of it is read yet, and the role beneath is untouched.
    await placeTop('[data-testid="project-judi"]', line);
    let [judi, rtx] = await readRoles();
    expect(judi.progress).toBeLessThanOrEqual(0.01);
    expect(rtx.progress).toBe(0);
    // The employer, role, and dates are present and fully readable throughout.
    expect(judi.title).toBe(projectById.judi.name);
    expect(judi.facts.length).toBeGreaterThan(0);
    for (const opacity of judi.facts) expect(opacity).toBe(1);

    // Half the role above the line: the fill reads half, as a linear function of the scroll.
    const half = (judi.bottom - judi.top) / 2;
    await placeTop('[data-testid="project-judi"]', line - half);
    [judi, rtx] = await readRoles();
    expect(judi.progress).toBeGreaterThan(0.45);
    expect(judi.progress).toBeLessThan(0.55);
    expect(rtx.progress).toBe(0);
    const midway = judi.progress;
    if (testInfo.project.name === 'desktop') {
      // The track stands beside the stuck rail, in the gap before the field, the height of the rail.
      expect(judi.railPosition).toBe('sticky');
      expect(judi.fillY).toBeCloseTo(midway, 2);
      expect(judi.track.x).toBeGreaterThanOrEqual(judi.rail.x + judi.rail.width);
      expect(judi.track.x + judi.track.width).toBeLessThanOrEqual(judi.field.x);
      expect(judi.track.width).toBeLessThanOrEqual(2);
      expect(Math.abs(judi.track.y - judi.rail.y)).toBeLessThanOrEqual(1);
      expect(Math.abs(judi.track.height - judi.rail.height)).toBeLessThanOrEqual(1);
      expect(rtx.fillY).toBe(0);
    } else {
      // On phones the mark is in flow on the role's own rule, not a second sticky bar.
      expect(judi.railPosition).not.toBe('sticky');
      expect(judi.trackPosition).toBe('absolute');
      expect(Math.abs(judi.track.y - judi.top)).toBeLessThanOrEqual(2);
      expect(judi.track.height).toBeLessThanOrEqual(2);
      expect(judi.track.width).toBeLessThanOrEqual(64);
      // The first role's mark drew with the chapter takeover, which has settled; the next role's is still pending.
      expect(judi.fillX).toBe(1);
      expect(rtx.fillX).toBe(0);
    }

    // The next role at the reading line: the first is read through, the second begins; the handover is in order.
    await placeTop('[data-testid="project-rtx"]', line);
    [judi, rtx] = await readRoles();
    expect(judi.progress).toBe(1);
    expect(rtx.progress).toBeLessThanOrEqual(0.01);
    if (testInfo.project.name === 'mobile') expect(rtx.fillX).toBe(1);
    await placeTop('[data-testid="project-rtx"]', line - 300);
    [judi, rtx] = await readRoles();
    expect(rtx.progress).toBeGreaterThan(0);
    expect(rtx.progress).toBeLessThan(1);
    expect(rtx.title).toBe(projectById.rtx.name);

    // Back to the earlier position: the same reading, so the fill reverses with the scroll.
    await placeTop('[data-testid="project-judi"]', line - half);
    [judi] = await readRoles();
    expect(judi.progress).toBeCloseTo(midway, 2);

    // Reduced motion: static full markers, no inline position, and the same words.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForTimeout(150);
    const still = await readRoles();
    for (const role of still) {
      expect(role.progress, `${role.id} carries no inline --progress under reduced motion`).toBe(0);
      expect(role.fillY).toBe(1);
      expect(role.fillX).toBe(1);
      for (const opacity of role.facts) expect(opacity).toBe(1);
    }
    await expect(page.locator('[style*="--progress"]')).toHaveCount(0);
  });

  test('ventures tells Diffex typographically and UPlate through its real screenshots', async ({ page }) => {
    const diffex = article(page, 'diffex');
    await expect(diffex).toContainText('$50,000 in compute awarded through the Daytona Grid Startup Initiative');
    await expect(diffex).toContainText('20% on SWE-bench Lite after one evolution cycle');
    await expect(diffex.locator('[data-testid="flow-diffex"]')).toBeVisible();
    await expect(diffex.locator('img')).toHaveCount(0);

    const uplate = article(page, 'uplate');
    const gallery = uplate.locator('[data-testid="gallery-uplate"]');
    await gallery.scrollIntoViewIfNeeded();
    const counter = uplate.locator('[data-testid="gallery-uplate-counter"]');
    const next = uplate.locator('button[data-testid="gallery-uplate-next"]');
    const prev = uplate.locator('button[data-testid="gallery-uplate-prev"]');
    const evidence = projectById.uplate.evidence;
    await expect(counter).toHaveText('1 / 3');
    await expect(gallery.locator('img:visible')).toHaveCount(1);
    await expect(gallery.locator('img:visible')).toHaveAttribute('alt', evidence[0].alt);
    await expect(gallery).toContainText(evidence[0].caption);
    await next.click();
    await expect(counter).toHaveText('2 / 3');
    await expect(gallery.locator('img:visible')).toHaveAttribute('alt', evidence[1].alt);
    await expect(gallery).toContainText(evidence[1].caption);
    await next.click();
    await expect(counter).toHaveText('3 / 3');
    await expect(gallery.locator('img:visible')).toHaveAttribute('alt', evidence[2].alt);
    await next.click();
    await expect(counter).toHaveText('1 / 3');
    await prev.click();
    await expect(counter).toHaveText('3 / 3');
    await expect(gallery.locator('img:visible')).toHaveAttribute('alt', evidence[2].alt);
    await expect(prev).toHaveAccessibleName(/previous/i);
    await expect(next).toHaveAccessibleName(/next/i);
    const shown = gallery.locator('img:visible');
    await expect.poll(() => shown.evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  });

  test('the header marks the current chapter and takes its surface', async ({ page }) => {
    const header = page.locator('header[data-testid="site-header"]');
    const current = () => header.locator('a[aria-current="true"]');
    for (const id of ['experience', 'hackathons', 'ventures', 'about', 'contact']) {
      await page.locator(`#${id}`).evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
      await waitForScrollIdle(page, 200);
      // The last destination may not reach the header line when the page cannot scroll further.
      const atBottom = await page.evaluate(() => Math.ceil(window.scrollY + window.innerHeight) >= document.documentElement.scrollHeight - 1);
      const accepted = id === 'contact' && atBottom ? /^#(about|contact)$/ : new RegExp(`^#${id}$`);
      await expect(current(), `current link at #${id}`).toHaveAttribute('href', accepted);
      // The current link's dimming eases over 240ms; sample every link once it has settled.
      await page.waitForTimeout(450);
      const sample = await page.evaluate(() => {
        const head = document.querySelector('header[data-testid="site-header"]') as HTMLElement;
        const links = Array.from(head.querySelectorAll<HTMLElement>('a')).map((link) => {
          const style = getComputedStyle(link);
          return { href: link.getAttribute('href') ?? '', color: style.color, opacity: Number.parseFloat(style.opacity) };
        });
        return { background: getComputedStyle(head).backgroundColor, links, zone: document.documentElement.dataset.zone };
      });
      for (const link of sample.links) {
        expect(compositedContrast(link.color, sample.background, link.opacity), `${id}: ${link.href} ${link.color} at opacity ${link.opacity} on ${sample.background}`).toBeGreaterThanOrEqual(4.5);
      }
      if (id === 'experience') {
        expect(sample.zone).toBe('experience');
        expectNear(sample.background, [236, 235, 230]);
      }
      if (id === 'hackathons') expectNear(sample.background, [58, 44, 72]);
    }
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await waitForScrollIdle(page, 200);
    await expect(current()).toHaveCount(0);
  });

  test('the header palette stays readable on every frame of a zone change', async ({ page }) => {
    // Land on Hackathons so upward scrolling crosses back to the light Experience surface.
    await page.locator('#hackathons').evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
    await waitForScrollIdle(page, 200);
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.zone)).toBe('hackathons');
    await page.waitForTimeout(450);
    await page.mouse.move(page.viewportSize()!.width / 2, page.viewportSize()!.height / 2);

    const crossBoundary = async (delta: number, from: string) => {
      // Sample every link against the header background on each animation frame while a native wheel crosses the boundary.
      await page.evaluate(() => {
        const head = document.querySelector('header[data-testid="site-header"]') as HTMLElement;
        const links = Array.from(head.querySelectorAll<HTMLElement>('a'));
        const frames: { zone: string; background: string; links: { href: string; color: string; opacity: number }[] }[] = [];
        const started = performance.now();
        const tick = () => {
          frames.push({
            zone: document.documentElement.dataset.zone ?? '',
            background: getComputedStyle(head).backgroundColor,
            links: links.map((link) => {
              const style = getComputedStyle(link);
              return { href: link.getAttribute('href') ?? '', color: style.color, opacity: Number.parseFloat(style.opacity) };
            }),
          });
          if (performance.now() - started < 900) requestAnimationFrame(tick);
        };
        (window as unknown as { __headerFrames: typeof frames }).__headerFrames = frames;
        requestAnimationFrame(tick);
      });
      await page.mouse.wheel(0, delta);
      await page.waitForTimeout(1000);
      const frames = await page.evaluate(() => (window as unknown as { __headerFrames: { zone: string; background: string; links: { href: string; color: string; opacity: number }[] }[] }).__headerFrames);
      const zones = new Set(frames.map((frame) => frame.zone));
      expect(zones.size, `the wheel from ${from} crossed a zone boundary (${[...zones].join(', ')})`).toBeGreaterThan(1);
      frames.forEach((frame, index) => {
        for (const link of frame.links) {
          const ratio = compositedContrast(link.color, frame.background, link.opacity);
          expect(ratio, `frame ${index} (${frame.zone}): ${link.href} ${link.color} at opacity ${link.opacity} on ${frame.background}`).toBeGreaterThanOrEqual(4.5);
        }
      });
      return [...zones];
    };

    const up = await crossBoundary(-240, 'hackathons');
    expect(up[up.length - 1]).toBe('experience');
    await waitForScrollIdle(page, 200);
    const down = await crossBoundary(240, 'experience');
    expect(down[down.length - 1]).toBe('hackathons');
  });

  test('clicking the header links lands each heading below the fixed header', async ({ page }) => {
    for (const target of CHAPTER_IDS) {
      // Chrome can drop a fragment navigation issued while the previous smooth scroll is still animating.
      await waitForScrollIdle(page);
      await page.locator(`header[data-testid="site-header"] a[href="#${target}"]`).click();
      await expectAnchorPlaced(page, target);
    }
  });

  test('chapter links land on a solid header edge with no strip of the previous surface', async ({ page }) => {
    // Reproduces the settled nav-click defect: the previous laptop or OpenCraft image showed in a strip
    // under the navigation because the header faded out above the chapter's landing line.
    for (const target of ['hackathons', 'experience']) {
      await waitForScrollIdle(page);
      await page.locator(`header[data-testid="site-header"] a[href="#${target}"]`).click();
      await expectSolidLanding(page, target);
      // The same destination reached as a direct hash, the way a shared link or the address bar arrives.
      await page.evaluate(() => {
        window.location.hash = '';
        window.scrollTo({ top: 0, behavior: 'instant' });
      });
      await waitForScrollIdle(page);
      await page.evaluate((id) => {
        window.location.hash = `#${id}`;
      }, target);
      await expectSolidLanding(page, target);
    }
  });

  test('activating a header link from the keyboard lands the heading below the header', async ({ page }) => {
    await page.locator('header[data-testid="site-header"] a[href="#ventures"]').focus();
    await page.keyboard.press('Enter');
    await expectAnchorPlaced(page, 'ventures');
  });

  test('about lists education and every skill, and contact carries the three links', async ({ page }) => {
    const about = chapter(page, 'about');
    for (const text of [education.school, education.degree, education.location, ...education.coursework]) {
      await expect(about, `education "${text}"`).toContainText(text);
    }
    for (const group of skills) {
      await expect(about, `skill group "${group.label}"`).toContainText(group.label);
      for (const item of group.items) await expect(about, `skill "${item}"`).toContainText(item);
    }
    const contact = chapter(page, 'contact');
    expect(identity.contact).toHaveLength(3);
    for (const link of identity.contact) {
      await expectAtLeastOne(contact.locator(`a[href="${link.href}"]`), `contact link ${link.href}`);
    }
    await expect(contact).toContainText('tseng94@purdue.edu');
    expect(nav.map((item) => item.href)).toContain('#contact');
  });

  test('reduced motion keeps the chapters, drops the handoff transforms, and switches controls at once', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.reload();
    await gotoAndSettle(page, '/?intro=skip');
    const height = await page.evaluate(() => document.getElementById('opening')?.offsetHeight ?? 0);
    await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), Math.round(height * 0.5));
    await page.waitForTimeout(200);
    const transform = await page.locator('h1#name').evaluate((el) => getComputedStyle(el).transform);
    expect(transform, 'the name must not be scaled by scroll under reduced motion').toBe('none');
    expect(await page.evaluate(() => document.documentElement.style.getPropertyValue('--fold'))).toBe('0.0000');
    expect(await page.locator('section#opening').evaluate((el) => getComputedStyle(el).position)).not.toBe('sticky');
    for (const id of CHAPTER_IDS) await expect(page.locator(`#${id}`)).toHaveCount(1);
    // Nothing arrives or recedes: every chapter shows complete and in place at once.
    const moved = await page.evaluate(() =>
      Array.from(document.querySelectorAll<HTMLElement>('[data-reveal], [data-takeover], [data-progress], .spread__head, .recedes, .plane, .arrive'))
        .filter((el) => el.style.getPropertyValue('--reveal') || el.style.getPropertyValue('--takeover') || el.style.getPropertyValue('--progress') || el.dataset.revealState || getComputedStyle(el).opacity !== '1')
        .map((el) => el.className.toString()),
    );
    expect(moved).toEqual([]);
    // The award compositions show finished: full rule, titles opaque in their baseline.
    const awards = await page.evaluate(() =>
      Array.from(document.querySelectorAll<HTMLElement>('.spread__head .award')).map((award) => ({
        rule: getComputedStyle(award, '::before').transform,
        titles: Array.from(award.querySelectorAll<HTMLElement>('.award__titles li')).map((li) => [getComputedStyle(li).opacity, getComputedStyle(li).transform]),
      })),
    );
    expect(awards.length).toBe(2);
    for (const award of awards) {
      expect(award.rule).toBe('none');
      for (const [opacity, transform] of award.titles) {
        expect(opacity).toBe('1');
        expect(transform).toBe('none');
      }
    }
    const tab = contributionTab(page, 'opencraft', 'testing');
    await tab.scrollIntoViewIfNeeded();
    await tab.click();
    await expect(contributionPanel(page, 'opencraft')).toHaveAttribute('data-contribution', 'testing');
  });

  test('copy carries no stale dates, phone numbers, em dashes, or inflated claims', async ({ page }) => {
    const innerText = await page.evaluate(() => document.body.innerText);
    const textContent = await page.evaluate(() => document.body.textContent ?? '');
    for (const [label, pattern] of Object.entries(FORBIDDEN_TEXT)) {
      expect(innerText, `visible text matches ${label} ${pattern}`).not.toMatch(pattern);
      expect(textContent, `document text matches ${label} ${pattern}`).not.toMatch(pattern);
    }
    expect(textContent).not.toMatch(/abstract study|\breplay\b|\bphase\b/i);

    // Hashed asset URLs and SVG geometry are not copy; strip them before scanning the markup.
    const html = (await page.content())
      .replace(/<svg[\s\S]*?<\/svg>/g, '')
      .replace(/\/assets\/[^"' >]+/g, '');
    expect(html, 'HTML source contains a phone number').not.toMatch(FORBIDDEN_TEXT.phone);
    expect(html, 'HTML source contains "expected"').not.toMatch(/\bexpected\b/i);
    expect(html, 'HTML source contains an em dash').not.toMatch(FORBIDDEN_TEXT.emDash);
  });

  test('a full scroll keeps every control and line inside the viewport width', async ({ page }) => {
    await scrollThroughPage(page, 60);
    const width = page.viewportSize()?.width ?? 0;
    const overflow = await page.evaluate((limit) => {
      const out: string[] = [];
      for (const el of Array.from(document.querySelectorAll<HTMLElement>('main h2, main h3, main p, main button, main a, main li, main img, main svg'))) {
        const r = el.getBoundingClientRect();
        if (r.width === 0) continue;
        if (r.right > limit + 1 || r.left < -1) out.push(`${el.tagName.toLowerCase()} "${(el.textContent ?? '').trim().slice(0, 30)}" ${Math.round(r.left)}..${Math.round(r.right)}`);
      }
      return out;
    }, width);
    expect(overflow).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const box = await requireBox(chapter(page, 'contact'));
    expect(box.width).toBeLessThanOrEqual(width);
  });
});

/**
 * Cold fragment navigation: every test runs in a fresh browser context, so
 * these are real first visits to a chapter link. The browser's own fragment
 * scroll runs before React renders the target, so the page must settle the
 * fragment itself once the content and fonts exist.
 */
test.describe('cold chapter links', () => {
  test.beforeEach(({ page }, testInfo) => {
    void page;
    skipUnlessProject(testInfo, 'desktop', 'mobile');
  });

  for (const target of CHAPTER_IDS) {
    test(`a fresh visit to /?webgl=off#${target} lands on the heading`, async ({ page }) => {
      await gotoAndSettle(page, `/?webgl=off#${target}`);
      await page.waitForLoadState('networkidle');
      await waitForRenderState(page, ['fallback']);
      await expectAnchorPlaced(page, target);
      expect(await page.evaluate(() => window.scrollY), 'the page should have scrolled').toBeGreaterThan(0);
    });
  }

  test('a fresh visit to /#hackathons with the scene lands on the heading and keeps both wins readable', async ({ page }) => {
    await gotoAndSettle(page, '/#hackathons');
    await expectAnchorPlaced(page, 'hackathons');
    await expect(page.locator('[data-testid="hackathons-index"]')).toHaveCount(0);
    for (const project of ['animalabs', 'opencraft']) {
      await expect(article(page, project)).toBeVisible();
    }
  });

  for (const target of ['hackathons', 'experience']) {
    test(`a fresh visit to /#${target} lands on a solid header edge`, async ({ page }) => {
      await gotoAndSettle(page, `/#${target}`);
      await expectAnchorPlaced(page, target);
      await expectSolidLanding(page, target);
    });
  }

  test('a fresh visit under reduced motion lands on the heading without smooth scrolling', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await gotoAndSettle(page, '/#experience');
    await expectAnchorPlaced(page, 'experience');
  });

  test('back from a chapter link returns to the top, and forward lands on the chapter again', async ({ page }) => {
    await gotoAndSettle(page, '/?intro=skip');
    await page.locator('header a[href="#about"]').first().click();
    await expectAnchorPlaced(page, 'about');
    await waitForScrollIdle(page);
    await page.goBack();
    await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 8_000 }).toBeLessThan(10);
    await waitForScrollIdle(page);
    await page.goForward();
    await expectAnchorPlaced(page, 'about');
  });
});
