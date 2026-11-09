import { withBase } from '../lib/base';
import type { ChapterId, ProjectId } from '../content/types';

/**
 * The hrefs the personal world links to, built the way the route controller
 * reads them: anchors for the homepage scenes, queries for the destinations.
 * Every link rendered from these is an ordinary anchor, so the same href
 * works for direct loads, modifier clicks and nested deployment bases.
 */

export type AnchorId = ChapterId | 'contact';

/** The project ids that have their own full-page destination. */
export const PROJECT_WORLD_IDS: readonly ProjectId[] = ['animalabs', 'opencraft', 'diffex', 'uplate'];

/** The project ids whose destination is an experience world instead. */
export const EXPERIENCE_WORLD_IDS: readonly ProjectId[] = ['judi', 'rtx'];

export function anchorHref(id: AnchorId): string {
  return `#${id}`;
}

export function projectHref(id: ProjectId): string {
  return withBase(`?project=${id}`);
}

export function experienceHref(id: ProjectId): string {
  return withBase(`?experience=${id}`);
}

export function backgroundHref(): string {
  return withBase('?view=background');
}

/** The destination for a project record: its experience world when it has one, otherwise its project world. */
export function workHref(id: ProjectId): string {
  return EXPERIENCE_WORLD_IDS.includes(id) ? experienceHref(id) : projectHref(id);
}
