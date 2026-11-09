/**
 * Pure helpers shared by the world pages. They only rearrange the existing
 * factual records: which links count as proof, how a measurable figure splits
 * into its quantity and its qualifier, and the stable ids the lead focuses.
 * Nothing here adds a claim.
 */
import type { Link, Project, ProjectId } from '../content/types';

/** The heading id every world gives its single h1, so the lead can focus it after the transition. */
export function worldTitleId(id: ProjectId): string {
  return `world-title-${id}`;
}

/** The test id of the one Back link on a world. */
export function worldBackTestId(id: ProjectId): string {
  return `world-back-${id}`;
}

const EXTERNAL = /^https?:\/\//;

export function isExternalHref(href: string): boolean {
  return EXTERNAL.test(href);
}

/**
 * Every outward link of a project exactly once: the award proof first when
 * there is one, then the project's own links in their order, with a link
 * that repeats the proof destination dropped.
 */
export function proofLinks(project: Project): Link[] {
  const seen = new Set<string>();
  const ordered: Link[] = [];
  const push = (link: Link) => {
    if (seen.has(link.href)) return;
    seen.add(link.href);
    ordered.push(link);
  };
  if (project.award) push(project.award.proof);
  project.links.forEach(push);
  return ordered;
}

export interface SplitFigure {
  /** The leading quantity as written, for example "20%", "$50,000" or "7"; null when the figure does not begin with one. */
  value: string | null;
  /** Everything after the quantity, with the exact qualification the résumé gives it. */
  qualifier: string;
}

const LEADING_QUANTITY = /^(\$?\d[\d,.]*(?:%|\+|M\+)?)\s+(\S.*)$/;

/**
 * Splits a measurable figure into the quantity that can be set large and the
 * qualification that must stay attached to it. A figure that does not start
 * with a number is returned whole, so a sentence such as "Mentored by
 * Raytheon engineers" never becomes a fake statistic.
 */
export function splitFigure(figure: string): SplitFigure {
  const match = figure.match(LEADING_QUANTITY);
  if (!match) return { value: null, qualifier: figure };
  return { value: match[1], qualifier: match[2] };
}

/** The figures that begin with a quantity, in order, for compositions that set numbers large. */
export function quantifiedFigures(project: Project): Array<SplitFigure & { value: string }> {
  return project.figures
    .map(splitFigure)
    .filter((figure): figure is SplitFigure & { value: string } => figure.value !== null);
}

/** The figures that are plain statements, in order. */
export function plainFigures(project: Project): string[] {
  return project.figures.filter((figure) => splitFigure(figure).value === null);
}

/** Two-digit ordinal used by the authored sequences, "01" for index 0. */
export function ordinal(index: number): string {
  return String(index + 1).padStart(2, '0');
}
