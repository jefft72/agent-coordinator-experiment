/// <reference lib="dom" />
import { test, expect, type Page } from '@playwright/test';
import { chapters, education, experience, experienceProjects, hackathonProjects, identity, nav, projectById, projects, skills } from '../src/content/site';
import type { Project } from '../src/content/types';
import { PHASES, READING_LINE, REVEAL_SPAN } from '../src/lib/reveal';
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

const CHAPTER_IDS = ['hackathons', 'experience', 'ventures', 'about', 'contact'];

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
    await gotoAndSettle(page, '/?intro=skip');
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

  test('every contribution sentence is on the page, in blocks or behind a labelled control', async ({ page }) => {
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

  test('both hackathon wins are encountered in order by scrolling, before any other role', async ({ page }) => {
    const positions = await page.evaluate(() => {
      const top = (selector: string) => {
        const el = document.querySelector(selector);
        return el ? el.getBoundingClientRect().top + window.scrollY : Number.NaN;
      };
      return {
        index: top('[data-testid="hackathons-index"]'),
        animalabs: top('[data-testid="award-animalabs"]'),
        opencraft: top('[data-testid="award-opencraft"]'),
        judi: top('[data-testid="project-judi"]'),
      };
    });
    expect(positions.index).toBeLessThan(positions.animalabs);
    expect(positions.animalabs).toBeLessThan(positions.opencraft);
    expect(positions.opencraft).toBeLessThan(positions.judi);

    const index = page.locator('[data-testid="hackathons-index"]');
    for (const project of hackathonProjects) {
      await expect(index).toContainText(project.name);
      await expect(index).toContainText(project.award?.event ?? '');
      for (const { title } of project.award?.titles ?? []) await expect(index).toContainText(title);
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
      expect(media.y + media.height, 'and at least half of it shows there').toBeGreaterThan(vh);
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

  test('each chapter threshold holds its oversized title, resolves before the heading lands, and never clips the labels', async ({ page }, testInfo) => {
    const desktop = testInfo.project.name === 'desktop';
    const readThreshold = (id: string) =>
      page.evaluate((id) => {
        const section = document.getElementById(id)!;
        const heading = document.getElementById(`${id}-heading`)!;
        const ink = heading.querySelector('.chapter__title-ink') as HTMLElement;
        const label = section.querySelector('.chapter__label') as HTMLElement;
        const scale = (transform: string) => {
          const match = transform.match(/^matrix\(([-\d.e]+),/);
          return transform === 'none' ? 1 : match ? Number(match[1]) : Number.NaN;
        };
        return {
          threshold: Number(section.style.getPropertyValue('--threshold')),
          state: section.dataset.thresholdState,
          scale: scale(getComputedStyle(ink).transform),
          inkWidth: ink.getBoundingClientRect().width,
          inkLayoutWidth: ink.offsetWidth,
          headingWidth: heading.getBoundingClientRect().width,
          aperture: getComputedStyle(heading).clipPath,
          plane: getComputedStyle(section.querySelector('.chapter__threshold')!).transform,
          labelClip: getComputedStyle(label).clipPath,
          labelOpacity: Array.from(label.querySelectorAll<HTMLElement>('.label')).map((el) => Number(getComputedStyle(el).opacity)),
          sceneActive: document.querySelector('[data-testid="scene"]')?.getAttribute('data-active'),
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
    const settledTransform = /^(none|matrix\(1, 0, 0, 1, 0, 0\)|matrix3d\(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1\))$/;
    const open = desktop ? 1.6 : 1.15;

    for (const id of ['hackathons', 'experience']) {
      // Below the start of the phase the opening composition holds: the ink at its oversized scale, seen through
      // the aperture cut in the heading's box, the labels not yet shown but never clipped.
      await placeTop(`#${id}`, 0.75);
      let state = await readThreshold(id);
      expect(state.state, `${id} holds at top 75%`).toBe('pending');
      expect(state.threshold).toBe(0);
      expect(state.scale).toBeCloseTo(open, 2);
      expect(state.aperture).toMatch(/^inset\(/);
      expect(state.labelClip).toBe('none');
      for (const opacity of state.labelOpacity) expect(opacity).toBe(0);
      if (desktop) expect(state.plane, 'the plane is tilted back while the threshold is open').not.toMatch(settledTransform);
      if (id === 'hackathons' && desktop) expect(state.sceneActive, 'the laptop is still on screen under the first threshold').toBe('true');

      // Half way up the viewport the title is still clearly oversized, resolving linearly.
      await placeTop(`#${id}`, 0.5);
      state = await readThreshold(id);
      expect(state.state).toBe('arriving');
      expect(state.threshold).toBeCloseTo((0.68 - 0.5) / (0.68 - 0.18), 2);
      if (desktop) {
        expect(state.scale).toBeGreaterThanOrEqual(1.35);
        expect(state.scale).toBeLessThanOrEqual(1.45);
      } else {
        expect(state.scale).toBeGreaterThan(1.05);
        expect(state.scale).toBeLessThan(1.15);
      }
      expect(state.inkWidth / state.inkLayoutWidth, 'the ink is drawn wider than its layout box').toBeCloseTo(state.scale, 1);
      expect(state.inkWidth, 'the oversized ink stays inside the heading box width').toBeLessThanOrEqual(state.headingWidth + 1);
      const midway = state.threshold;

      // At the top fifth of the viewport the heading is final: flat, whole letters, labels readable.
      await placeTop(`#${id}`, 0.15);
      state = await readThreshold(id);
      expect(state.state).toBe('settled');
      expect(state.threshold).toBe(1);
      expect(state.scale).toBe(1);
      expect(state.aperture).toBe('none');
      expect(state.plane).toMatch(settledTransform);
      for (const opacity of state.labelOpacity) expect(opacity).toBe(1);

      // The chapter link lands on the settled composition, and the way back up reverses the same values.
      await page.locator(`#${id}`).evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
      await page.waitForTimeout(120);
      state = await readThreshold(id);
      expect(state.state, `#${id} lands settled`).toBe('settled');
      await placeTop(`#${id}`, 0.5);
      state = await readThreshold(id);
      expect(state.threshold).toBeCloseTo(midway, 2);
    }

    // The content beneath the title is never masked: while the threshold holds, the index travels as one
    // intact block, and a link inside it is visible the moment it is focused.
    await placeTop('#hackathons', 0.6);
    const below = await page.evaluate(() => {
      const el = document.querySelector('#hackathons .chapter__below')!;
      const style = getComputedStyle(el);
      return { mask: style.maskImage, clip: style.clipPath, transform: style.transform };
    });
    expect(below.mask).toBe('none');
    expect(below.clip).toBe('none');
    expect(below.transform, 'the index is still travelling into place').not.toMatch(settledTransform);
    await page.locator('#hackathons .hack__index-name').first().evaluate((el) => (el as HTMLElement).focus({ preventScroll: true }));
    await expect(page.locator('#hackathons .hack__index-name').first()).toBeVisible();
    expect(await page.locator('#hackathons .hack__index-name').first().evaluate((el) => Number(getComputedStyle(el).opacity))).toBeGreaterThan(0.5);
  });

  test('the Experience takeover rises from the end of Hackathons while its threshold resolves, and the first role follows intact', async ({ page }) => {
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
    const settledTransform = /^(none|matrix\(1, 0, 0, 1, 0, 0\)|matrix3d\(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1\))$/;
    // Experience starts exactly where Hackathons ends: no held media, no overlap, no empty tail after the trace.
    const seam = await page.evaluate(() => {
      const hack = document.getElementById('hackathons')!.getBoundingClientRect();
      const exp = document.getElementById('experience')!.getBoundingClientRect();
      const trace = document.querySelector('[data-testid="trace-opencraft"]')!.getBoundingClientRect();
      return { gap: exp.top - hack.bottom, tail: hack.bottom - trace.bottom };
    });
    expect(Math.round(seam.gap)).toBe(0);
    expect(seam.tail, 'only the spread padding follows the trace').toBeGreaterThanOrEqual(24);
    expect(seam.tail).toBeLessThan(200);
    // The surface rising writes --takeover on itself and --covered on the chapter beneath; every word of the
    // outgoing spread stays opaque, and the first role's planes are whole blocks, never masked or faded.
    await placeTop('#experience', 0.65);
    const takeover = await page.evaluate(() => {
      const opaque = (selector: string) => Number(getComputedStyle(document.querySelector(selector)!).opacity);
      // On phones the meta line is not displayed (the facts condense beside the lead), so only shown planes count.
      const planes = Array.from(document.querySelectorAll<HTMLElement>('[data-testid="project-judi"] .plane'))
        .map((el) => getComputedStyle(el))
        .filter((style) => style.display !== 'none')
        .map((style) => ({ mask: style.maskImage, clip: style.clipPath, opacity: style.opacity, transform: style.transform }));
      return {
        takeover: Number(document.getElementById('experience')!.style.getPropertyValue('--takeover')),
        covered: Number(document.getElementById('hackathons')!.style.getPropertyValue('--covered')),
        heading: getComputedStyle(document.getElementById('experience-heading')!).transform,
        ink: getComputedStyle(document.querySelector('#experience-heading .chapter__title-ink')!).transform,
        textOpacity: [opaque('#project-opencraft [role="tabpanel"]'), opaque('#project-opencraft [data-testid="flow-opencraft"]'), opaque('#project-opencraft .spread__head')],
        planes,
      };
    });
    expect(takeover.takeover).toBeGreaterThan(0);
    expect(takeover.takeover).toBeLessThan(1);
    expect(takeover.covered).toBeCloseTo(takeover.takeover, 3);
    expect(takeover.heading, 'the heading box itself is never transformed').toMatch(settledTransform);
    expect(takeover.ink).not.toMatch(settledTransform);
    expect(takeover.textOpacity).toEqual([1, 1, 1]);
    expect(takeover.planes.length).toBeGreaterThan(3);
    for (const plane of takeover.planes) {
      expect(plane.mask, 'role planes are never masked').toBe('none');
      expect(plane.clip).toBe('none');
      expect(plane.opacity).toBe('1');
      expect(plane.transform, 'a role plane is still travelling into place').not.toMatch(settledTransform);
    }
    await placeTop('#experience', 0.05);
    const settled = await page.evaluate(() => ({
      takeover: Number(document.getElementById('experience')!.style.getPropertyValue('--takeover')),
      ink: getComputedStyle(document.querySelector('#experience-heading .chapter__title-ink')!).transform,
      lead: getComputedStyle(document.querySelector('[data-testid="project-judi"] .project__lead')!).transform,
    }));
    expect(settled.takeover).toBe(1);
    expect(settled.ink).toMatch(settledTransform);
    expect(settled.lead).toMatch(settledTransform);
    for (const id of ['ventures', 'about']) {
      await expect(page.locator(`#${id}`)).toHaveAttribute('data-takeover', '');
    }
    await expect(page.locator('#ventures')).toHaveAttribute('data-phase', 'threshold');
    await expect(page.locator('#about')).not.toHaveAttribute('data-phase', /.*/);
  });

  test('each hackathon picture arrives as a broad poster measured on its figure, turns on the outer edge, and lands flat before it is read', async ({ page }, testInfo) => {
    const desktop = testInfo.project.name === 'desktop';
    const readMedia = (id: string) =>
      page.evaluate((id) => {
        const spread = document.getElementById(`project-${id}`)!;
        const figure = spread.querySelector('.spread__media') as HTMLElement;
        const plane = figure.querySelector('.media__plane') as HTMLElement;
        const img = figure.querySelector('img') as HTMLImageElement;
        const head = spread.querySelector('.spread__head') as HTMLElement;
        const transform = getComputedStyle(plane).transform;
        const m = transform.match(/^matrix3d\(([^)]+)\)$/)?.[1].split(',').map(Number);
        const m2 = transform.match(/^matrix\(([^)]+)\)$/)?.[1].split(',').map(Number);
        return {
          media: Number(spread.style.getPropertyValue('--media')),
          state: spread.dataset.mediaState,
          transform,
          scale: transform === 'none' ? 1 : m ? m[0] : m2 ? m2[0] : Number.NaN,
          // The third column of a Y rotation: non-zero only while the plane is turned.
          turn: m ? m[8] : 0,
          origin: getComputedStyle(plane).transformOrigin,
          clip: getComputedStyle(plane).clipPath,
          figureRect: figure.getBoundingClientRect().toJSON(),
          planeRect: plane.getBoundingClientRect().toJSON(),
          imgRect: img.getBoundingClientRect().toJSON(),
          headRect: head.getBoundingClientRect().toJSON(),
          headOpacity: Number(getComputedStyle(head).opacity),
          captionOpacity: Number(getComputedStyle(figure.querySelector('figcaption')!).opacity),
          figureTop: figure.getBoundingClientRect().top / window.innerHeight,
        };
      }, id);
    const placeMediaTop = async (id: string, fraction: number) => {
      await page.evaluate(
        ({ id, fraction }) => {
          const top = document.querySelector(`#project-${id} .spread__media`)!.getBoundingClientRect().top + window.scrollY;
          window.scrollTo({ top: top - window.innerHeight * fraction, behavior: 'instant' });
        },
        { id, fraction },
      );
      // Long enough for the caption's 240ms hold-and-show transition to finish.
      await page.waitForTimeout(320);
    };
    const poster = desktop ? 1.5 : 1.18;

    // With the figure's top edge below 60% of the viewport the poster holds: the plane well over its column width.
    await placeMediaTop('animalabs', 0.65);
    let state = await readMedia('animalabs');
    expect(state.state).toBe('pending');
    expect(state.media).toBe(0);
    expect(state.scale).toBeCloseTo(poster, 2);
    expect(state.planeRect.width / state.figureRect.width, 'the poster reaches far beyond its column').toBeGreaterThan(poster - 0.05);
    expect(state.clip).not.toBe('none');
    expect(state.captionOpacity).toBe(0);
    if (desktop) {
      // The poster reaches toward the text column, which is not yet shown, so no readable word is covered.
      expect(state.planeRect.x, 'the poster extends past the gap toward the title column').toBeLessThan(state.figureRect.x - 100);
      expect(state.planeRect.x).toBeLessThan(state.headRect.x + state.headRect.width);
      expect(state.headOpacity).toBe(0);
    } else {
      // In one column the title block above the picture is already read.
      expect(state.headOpacity).toBe(1);
    }

    // Midway the plane is turned on its outer edge and shrinking.
    await placeMediaTop('animalabs', 0.45);
    state = await readMedia('animalabs');
    expect(state.state).toBe('arriving');
    expect(state.media).toBeCloseTo((PHASES.media.from - 0.45) / (PHASES.media.from - PHASES.media.to), 2);
    expect(state.turn, 'the AnimaLabs plane is turned').not.toBe(0);
    expect(state.scale).toBeGreaterThan(1.05);
    expect(state.scale).toBeLessThan(poster);
    expect(state.origin).toMatch(/^[\d.]+px 0px/);
    expect(Math.round(Number(state.origin.split(' ')[0].replace('px', '')))).toBe(Math.round(state.figureRect.width));
    const midway = state;

    // Settled before it is read: flat, unclipped, at its real aspect ratio inside the figure, with its caption.
    await placeMediaTop('animalabs', 0.2);
    state = await readMedia('animalabs');
    expect(state.state).toBe('settled');
    expect(state.media).toBe(1);
    expect(state.transform).toBe('none');
    expect(state.clip).toBe('none');
    expect(Math.abs(state.imgRect.width - state.figureRect.width)).toBeLessThanOrEqual(1);
    expect(state.imgRect.width / state.imgRect.height).toBeCloseTo(16 / 9, 1);
    expect(state.captionOpacity).toBe(1);
    expect(state.headOpacity).toBe(1);

    // Reversible: the same position gives the same value on the way back up.
    await placeMediaTop('animalabs', 0.45);
    state = await readMedia('animalabs');
    expect(state.media).toBeCloseTo(midway.media, 2);
    expect(state.turn).toBeCloseTo(midway.turn, 3);

    // OpenCraft answers from the left: hinged on its left edge, turning the other way.
    await placeMediaTop('opencraft', 0.45);
    state = await readMedia('opencraft');
    expect(state.state).toBe('arriving');
    expect(state.origin).toMatch(/^0px 0px/);
    expect(Math.sign(state.turn)).toBe(-Math.sign(midway.turn));
    expect(state.turn).not.toBe(0);
  });

  test('each award arrives as one movement with its media: the rule draws and the titles settle before the summary is read', async ({ page }, testInfo) => {
    const desktop = testInfo.project.name === 'desktop';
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
          rule: scale(getComputedStyle(award, '::before').transform),
          ruleOrigin: getComputedStyle(award, '::before').transformOrigin,
          titles,
          plane: getComputedStyle(spread.querySelector('.media__plane')!).transform,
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
    // On desktop the recognition follows the media phase, so it is sampled against the figure; in one column
    // the title block is above the picture and follows the spread's own reveal.
    const early: [string, number] = desktop ? ['#project-animalabs .spread__media', 0.62] : ['#project-animalabs', 0.95];
    const mid: [string, number] = desktop ? ['#project-animalabs .spread__media', 0.4] : ['#project-animalabs', 0.8];
    const midOpencraft: [string, number] = desktop ? ['#project-opencraft .spread__media', 0.4] : ['#project-opencraft', 0.8];

    // Early: the poster is on its way but the recognition has not yet begun.
    await placeTop(...early);
    let state = await readAward('animalabs');
    expect(state.rule).toBeCloseTo(0, 2);
    for (const title of state.titles) expect(title.opacity).toBe(0);

    // Part way: the rule is drawing from the text side, the titles are settling, and the picture is still turning.
    await placeTop(...mid);
    state = await readAward('animalabs');
    expect(state.rule).toBeGreaterThan(0.1);
    expect(state.rule).toBeLessThan(0.9);
    expect(state.ruleOrigin).toMatch(/^0px /);
    for (const title of state.titles) {
      expect(title.opacity).toBeGreaterThan(0.1);
      expect(title.opacity).toBeLessThan(0.9);
      expect(title.transform).not.toMatch(settledTransform);
    }
    expect(state.plane).not.toBe('none');
    const midway = state;

    // The summary at the reading line: every award title is already fully readable, in its final baseline,
    // under a complete rule.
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
    await placeTop(...mid);
    state = await readAward('animalabs');
    expect(state.rule).toBeCloseTo(midway.rule, 2);
    expect(state.titles[0].opacity).toBeCloseTo(midway.titles[0].opacity, 2);

    // OpenCraft mirrors the direction: its rule draws from the right, where its text sits.
    await placeTop(...midOpencraft);
    state = await readAward('opencraft');
    expect(state.rule).toBeGreaterThan(0.1);
    expect(state.rule).toBeLessThan(0.9);
    expect(state.ruleOrigin).not.toMatch(/^0px /);
  });

  test('OpenCraft reads as an introduction beside its picture and then a full-width task trace, laid out by the room it has', async ({ page }, testInfo) => {
    const desktop = testInfo.project.name === 'desktop';
    const spread = article(page, 'opencraft');
    await expect(spread.locator('img')).toHaveCount(1);
    await expect(spread.locator('[role="tablist"]')).toHaveCount(1);
    await expect(spread.locator('[data-testid="flow-opencraft"]')).toHaveCount(1);
    expect(await spread.locator('figure.spread__media').evaluate((el) => getComputedStyle(el).position), 'nothing is held any more').not.toBe('sticky');
    await spread.evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
    await page.waitForTimeout(350);
    const layout = await spread.evaluate((el) => {
      const rect = (selector: string) => el.querySelector(selector)!.getBoundingClientRect();
      const grid = el.querySelector('.spread__grid') as HTMLElement;
      const style = getComputedStyle(grid);
      const media = rect('.spread__media');
      const head = rect('.spread__head');
      const proof = rect('.spread__proof');
      const trace = rect('[data-testid="trace-opencraft"]');
      return {
        content: grid.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight),
        media,
        head,
        proof,
        trace,
        layout: (el.querySelector('[data-testid="trace-opencraft"]') as HTMLElement).dataset.layout,
      };
    });
    // The trace is a second act under the whole introduction, as wide as the content, with the proof links above it.
    expect(layout.trace.top).toBeGreaterThanOrEqual(Math.max(layout.media.bottom, layout.proof.bottom) - 1);
    expect(Math.abs(layout.trace.width - layout.content)).toBeLessThanOrEqual(1);
    if (desktop) {
      expect(layout.proof.left, 'the proof links sit beside the picture, in the title column').toBeGreaterThanOrEqual(layout.media.right);
      expect(layout.proof.left).toBeCloseTo(layout.head.left, 0);
      expect(layout.layout, 'with 1376px of room the trace draws its map').toBe('mapped');
    } else {
      expect(layout.layout, 'in one column the trace is a vertical path').toBe('path');
    }
    // Every stage box holds its label and note without clipping, and nothing widens the document.
    const fit = await spread.evaluate((el) => ({
      over: Array.from(el.querySelectorAll<HTMLElement>('.trace__stage-button'))
        .filter((b) => b.scrollHeight > b.clientHeight + 1 || b.scrollWidth > b.clientWidth + 1)
        .map((b) => b.textContent?.trim().slice(0, 24)),
      scrollWidth: document.documentElement.scrollWidth,
      width: window.innerWidth,
    }));
    expect(fit.over).toEqual([]);
    expect(fit.scrollWidth).toBeLessThanOrEqual(fit.width);
    if (!desktop) {
      // The explanation sits directly under the selected stage, and a keyboard step keeps both on screen.
      await spread.locator('[data-testid="flow-step-opencraft-agents"] button').scrollIntoViewIfNeeded();
      await spread.locator('[data-testid="flow-step-opencraft-agents"] button').focus();
      await page.keyboard.press('ArrowDown');
      await page.waitForTimeout(450);
      const after = await page.evaluate(() => {
        const active = document.activeElement as HTMLElement;
        const stage = active.closest('.trace__stage') as HTMLElement;
        const panel = document.querySelector('[data-testid="contribution-panel-opencraft"]') as HTMLElement;
        const a = active.getBoundingClientRect();
        const p = panel.getBoundingClientRect();
        return {
          stage: stage.dataset.testid,
          panelInsideStage: stage.contains(panel),
          activeInView: a.top >= 0 && a.bottom <= window.innerHeight,
          panelBelowButton: p.top >= a.bottom - 1,
          panelTopInView: p.top >= 0 && p.top < window.innerHeight,
        };
      });
      expect(after.stage).toBe('flow-step-opencraft-postgres');
      expect(after.panelInsideStage).toBe(true);
      expect(after.activeInView).toBe(true);
      expect(after.panelBelowButton).toBe(true);
      expect(after.panelTopInView).toBe(true);
    }
  });

  test('desktop: the trace chooses its map or path by its own width, and the map fits at 1280 by 600 while 1024 takes the path', async ({ page }, testInfo) => {
    skipUnlessProject(testInfo, 'desktop');
    for (const [width, height, expected] of [
      [1280, 600, 'mapped'],
      [1024, 768, 'path'],
    ] as const) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(250);
      await page.locator('[data-testid="trace-opencraft"]').scrollIntoViewIfNeeded();
      const state = await page.evaluate(() => {
        const trace = document.querySelector('[data-testid="trace-opencraft"]') as HTMLElement;
        return {
          layout: trace.dataset.layout,
          width: trace.getBoundingClientRect().width,
          over: Array.from(trace.querySelectorAll<HTMLElement>('.trace__stage-button'))
            .filter((b) => b.scrollHeight > b.clientHeight + 1 || b.scrollWidth > b.clientWidth + 1)
            .map((b) => b.textContent?.trim().slice(0, 24)),
          marker: trace.querySelectorAll('[data-testid="trace-marker-opencraft"]').length,
          scrollWidth: document.documentElement.scrollWidth,
        };
      });
      expect(state.layout, `${width}px wide`).toBe(expected);
      expect(state.marker).toBe(expected === 'mapped' ? 1 : 0);
      expect(state.over, `${width}px: every stage label and note fits its box`).toEqual([]);
      expect(state.scrollWidth).toBeLessThanOrEqual(width);
      // Direct destinations land settled on this window too: the phases end above the header landing.
      for (const id of ['hackathons', 'project-animalabs', 'project-opencraft', 'experience', 'ventures']) {
        await page.locator(`#${id}`).evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
        await page.waitForTimeout(200);
        const landed = await page.evaluate((id) => {
          const el = document.getElementById(id)!;
          const chapter = el.closest('.chapter') as HTMLElement;
          const spread = el.classList.contains('spread') ? el : null;
          const heading = el.querySelector('h2, h3')!.getBoundingClientRect();
          return {
            headingTop: heading.top,
            headingBottom: heading.bottom,
            threshold: chapter.dataset.thresholdState,
            media: spread?.dataset.mediaState,
            plane: spread ? getComputedStyle(spread.querySelector('.media__plane')!).transform : 'none',
          };
        }, id);
        expect(landed.headingTop, `#${id} heading below the header at ${width}x${height}`).toBeGreaterThanOrEqual(80);
        expect(landed.headingBottom).toBeLessThanOrEqual(height);
        expect(landed.threshold, `#${id} threshold settled at ${width}x${height}`).toBe('settled');
        if (landed.media !== undefined) {
          expect(landed.media, `#${id} media settled at ${width}x${height}`).toBe('settled');
          expect(landed.plane).toBe('none');
        }
      }
    }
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

  test('the OpenCraft trace moves one marker through the real stages and explains what was built at each', async ({ page }) => {
    const project = projectById.opencraft;
    const panel = contributionPanel(page, project.id);
    const trace = page.locator('[data-testid="trace-opencraft"]');
    const stage = (id: string) => flowStep(page, project.id, id);
    await trace.scrollIntoViewIfNeeded();
    // Deterministic start: the first contribution and the first stage it names.
    await expect(trace).toHaveAttribute('data-contribution', 'jobs');
    await expect(trace).toHaveAttribute('data-stage', 'agents');
    await expect(stage('agents')).toHaveAttribute('data-active', 'true');
    await expect(stage('agents')).toHaveAttribute('aria-current', 'step');
    // A contribution tab names its stages and keeps the marker where it already is if it names it.
    await contributionTab(page, project.id, 'memory').click();
    await expect(panel).toContainText('pgvector');
    await expect(panel).toHaveAttribute('data-contribution', 'memory');
    await expect(trace).toHaveAttribute('data-stage', 'agents');
    for (const id of ['agents', 'pgvector']) await expect(stage(id)).toHaveAttribute('data-named', 'true');
    for (const id of ['postgres', 'realtime', 'harness']) await expect(stage(id)).toHaveAttribute('data-named', 'false');
    // A contribution that does not name the current stage moves the marker to its first stage.
    await contributionTab(page, project.id, 'testing').click();
    await expect(panel).toContainText('job contention, memory writes, and chat-based task handoff');
    await expect(trace).toHaveAttribute('data-stage', 'harness');
    await expect(stage('harness')).toHaveAttribute('data-active', 'true');
    await expect(stage('agents')).toHaveAttribute('data-active', 'false');
    await expect(page.locator('[data-testid="relations-opencraft"]')).toContainText('Minecraft agents');
    // A stage button picks the contribution that names it and shows that stage's exact sentence.
    await stage('realtime').locator('button').click();
    await expect(trace).toHaveAttribute('data-stage', 'realtime');
    await expect(panel).toHaveAttribute('data-contribution', 'jobs');
    await expect(panel).toHaveAttribute('data-stage', 'realtime');
    await expect(panel).toContainText('Supabase Realtime pushes the changes out to the agents');
    // Arrow keys on the focused stage walk the marker and move focus with it.
    await stage('realtime').locator('button').focus();
    await page.keyboard.press('ArrowRight');
    await expect(trace).toHaveAttribute('data-stage', 'pgvector');
    expect(await page.evaluate(() => (document.activeElement as HTMLElement).closest('.trace__stage')?.getAttribute('data-testid'))).toBe('flow-step-opencraft-pgvector');
    await page.keyboard.press('Home');
    await expect(trace).toHaveAttribute('data-stage', 'agents');
    // The factual summary, figures, and links stay outside the control, visible.
    const node = article(page, project.id);
    await expect(node.locator('.spread__summary')).toHaveText(project.summary);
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
    // Every real screen is in the fan; the front one is straight and carries the shown caption.
    const front = gallery.locator('.screen-fan__screen[data-slot="front"]');
    await expect(gallery.locator('img')).toHaveCount(evidence.length);
    await expect(counter).toHaveText('1 / 3');
    await expect(front).toHaveCount(1);
    await expect(front.locator('img')).toHaveAttribute('alt', evidence[0].alt);
    await expect(front).toContainText(evidence[0].caption);
    await next.click();
    await expect(counter).toHaveText('2 / 3');
    await expect(front.locator('img')).toHaveAttribute('alt', evidence[1].alt);
    await expect(front).toContainText(evidence[1].caption);
    await next.click();
    await expect(counter).toHaveText('3 / 3');
    await expect(front.locator('img')).toHaveAttribute('alt', evidence[2].alt);
    await next.click();
    await expect(counter).toHaveText('1 / 3');
    await prev.click();
    await expect(counter).toHaveText('3 / 3');
    await expect(front.locator('img')).toHaveAttribute('alt', evidence[2].alt);
    await expect(prev).toHaveAccessibleName(/previous/i);
    await expect(next).toHaveAccessibleName(/next/i);
    // Once the planes have settled the front one is untransformed and the two behind it are not,
    // and every screen keeps its real aspect ratio.
    const planes = gallery.locator('.screen-fan__plane');
    const straight = () => planes.evaluateAll((els) => els.map((el) => getComputedStyle(el).transform).filter((t) => t === 'none' || t === 'matrix(1, 0, 0, 1, 0, 0)').length);
    await expect.poll(straight, { message: 'exactly one straight plane' }).toBe(1);
    const ratios = await gallery.locator('img').evaluateAll((imgs) => imgs.map((img) => (img as HTMLImageElement).offsetWidth / (img as HTMLImageElement).offsetHeight));
    for (const ratio of ratios) expect(ratio).toBeCloseTo(evidence[0].width / evidence[0].height, 1);
    const shown = front.locator('img');
    await expect.poll(() => shown.evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  });

  test('the header marks the current chapter and takes its surface', async ({ page }) => {
    const header = page.locator('header[data-testid="site-header"]');
    const current = () => header.locator('a[aria-current="true"]');
    for (const id of ['hackathons', 'experience', 'ventures', 'about', 'contact']) {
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
    // Land on Experience, the one light surface, so the next boundary flips the header from ink on paper to paper on forest.
    await page.locator('#experience').evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
    await waitForScrollIdle(page, 200);
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.zone)).toBe('experience');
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

    const up = await crossBoundary(-240, 'experience');
    expect(up[up.length - 1]).toBe('opencraft');
    await waitForScrollIdle(page, 200);
    const down = await crossBoundary(240, 'opencraft');
    expect(down[down.length - 1]).toBe('experience');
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
      Array.from(document.querySelectorAll<HTMLElement>('[data-reveal], [data-takeover], [data-progress], [data-phase], [data-phase-scope], .spread__head, .recedes, .plane, .arrive, .media__plane, .chapter__title-ink, .chapter__label .label'))
        .filter((el) => el.style.getPropertyValue('--reveal') || el.style.getPropertyValue('--takeover') || el.style.getPropertyValue('--progress') || el.style.getPropertyValue('--threshold') || el.style.getPropertyValue('--media') || el.dataset.revealState || el.dataset.thresholdState || el.dataset.mediaState || getComputedStyle(el).opacity !== '1' || !/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/.test(getComputedStyle(el).transform) || getComputedStyle(el).clipPath !== 'none' || getComputedStyle(el).maskImage !== 'none')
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
    await expect(page.locator('[data-testid="hackathons-index"]')).toBeVisible();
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
