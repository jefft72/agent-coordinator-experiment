/**
 * The experimental home addressed its full-page worlds by query string:
 * ?project=animalabs, ?experience=judi, ?view=background. Those links were
 * shared, so they keep working: on load the query is rewritten to the
 * authentic chapter or project anchor before the fragment is settled, and
 * every other parameter (for example intro=skip) is kept. Unknown values are
 * not legacy links and are left alone.
 */

const LEGACY: Record<string, Record<string, string>> = {
  project: {
    animalabs: 'project-animalabs',
    opencraft: 'project-opencraft',
    diffex: 'project-diffex',
    uplate: 'project-uplate',
  },
  experience: {
    judi: 'project-judi',
    rtx: 'project-rtx',
  },
  view: {
    background: 'about',
  },
};

/**
 * The URL a legacy world link should become, or null when the URL carries no
 * legacy parameter. The legacy parameters are removed, an existing fragment
 * wins over the one they imply, and the rest of the URL is unchanged.
 */
export function legacyRedirect(href: string): string | null {
  const url = new URL(href);
  let target: string | null = null;
  for (const [param, anchors] of Object.entries(LEGACY)) {
    const value = url.searchParams.get(param);
    if (value === null) continue;
    const anchor = Object.hasOwn(anchors, value) ? anchors[value] : undefined;
    if (!anchor) continue;
    url.searchParams.delete(param);
    target ??= anchor;
  }
  if (target === null) return null;
  if (!url.hash) url.hash = `#${target}`;
  return url.href;
}

/** Rewrites the address bar in place when the current URL is a legacy world link. */
export function rewriteLegacyLink(): void {
  const next = legacyRedirect(window.location.href);
  if (next !== null && next !== window.location.href) window.history.replaceState(window.history.state, '', next);
}
