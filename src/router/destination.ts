/// <reference types="vite/client" />
/**
 * The site's destinations and the URLs that address them. Static hosting on
 * GitHub Pages means every destination is the one HTML document with a query
 * string: `?project=opencraft`, `?experience=judi`, `?view=background`. The
 * home page is the bare document, and its scenes are fragments. Every href
 * is built from the deployment base so the same code serves `/` and a
 * project page such as `/agent-coordinator-experiment/`.
 */
import type { ProjectId } from '../content/types';

export const PROJECT_WORLDS = ['animalabs', 'opencraft', 'diffex', 'uplate'] as const satisfies readonly ProjectId[];
export const EXPERIENCE_WORLDS = ['judi', 'rtx'] as const satisfies readonly ProjectId[];

export type ProjectWorldId = (typeof PROJECT_WORLDS)[number];
export type ExperienceWorldId = (typeof EXPERIENCE_WORLDS)[number];

export type HomeScene = 'hackathons' | 'experience' | 'ventures' | 'about' | 'contact';

export type Destination =
  | { kind: 'home'; scene?: HomeScene }
  | { kind: 'project'; id: ProjectWorldId }
  | { kind: 'experience'; id: ExperienceWorldId }
  | { kind: 'background' };

export const HOME: Destination = { kind: 'home' };

const HOME_SCENES: readonly HomeScene[] = ['hackathons', 'experience', 'ventures', 'about', 'contact'];

function isProjectWorld(value: string | null): value is ProjectWorldId {
  return (PROJECT_WORLDS as readonly string[]).includes(value ?? '');
}
function isExperienceWorld(value: string | null): value is ExperienceWorldId {
  return (EXPERIENCE_WORLDS as readonly string[]).includes(value ?? '');
}
function isHomeScene(value: string): value is HomeScene {
  return (HOME_SCENES as readonly string[]).includes(value);
}

/**
 * Reads the destination from a URL's search and hash. An unknown id or view
 * is the home page, so a mistyped link still lands somewhere readable.
 */
export function parseDestination(search: string, hash = ''): Destination {
  const params = new URLSearchParams(search);
  const project = params.get('project');
  if (isProjectWorld(project)) return { kind: 'project', id: project };
  const experience = params.get('experience');
  if (isExperienceWorld(experience)) return { kind: 'experience', id: experience };
  if (params.get('view') === 'background') return { kind: 'background' };
  const fragment = hash.startsWith('#') ? hash.slice(1) : hash;
  return isHomeScene(fragment) ? { kind: 'home', scene: fragment } : HOME;
}

/** The deployment base, always ending in a slash. */
export function deploymentBase(base: string = import.meta.env.BASE_URL): string {
  return base.endsWith('/') ? base : `${base}/`;
}

/** The href that addresses a destination, relative to the deployment base. */
export function hrefFor(destination: Destination, base: string = import.meta.env.BASE_URL): string {
  const root = deploymentBase(base);
  switch (destination.kind) {
    case 'home':
      return destination.scene ? `${root}#${destination.scene}` : root;
    case 'project':
      return `${root}?project=${destination.id}`;
    case 'experience':
      return `${root}?experience=${destination.id}`;
    case 'background':
      return `${root}?view=background`;
  }
}

/** Whether two destinations address the same page. */
export function sameDestination(a: Destination, b: Destination): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === 'home' && b.kind === 'home') return (a.scene ?? '') === (b.scene ?? '');
  if ((a.kind === 'project' && b.kind === 'project') || (a.kind === 'experience' && b.kind === 'experience')) return a.id === b.id;
  return true;
}

/** Whether the destination is a page of its own rather than the home document. */
export function isWorld(destination: Destination): boolean {
  return destination.kind !== 'home';
}

/**
 * Resolves an href written against the route contract (`?project=x`,
 * `#about`, or a full home URL) to a destination, or null for an external
 * or unrelated link that the browser should handle itself.
 */
export function destinationFromHref(href: string, base: string = import.meta.env.BASE_URL): Destination | null {
  let url: URL;
  try {
    url = new URL(href, typeof window === 'undefined' ? 'http://localhost/' : window.location.href);
  } catch {
    return null;
  }
  if (typeof window !== 'undefined' && url.origin !== window.location.origin) return null;
  const root = deploymentBase(base);
  if (url.pathname !== root && url.pathname !== root.slice(0, -1) && url.pathname !== `${root}index.html`) return null;
  return parseDestination(url.search, url.hash);
}
