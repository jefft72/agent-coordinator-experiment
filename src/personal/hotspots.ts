import { identity, projectById } from '../content/site';
import { projectHref } from './destinations';

/**
 * The three stickers on the lid that correspond to facts already on the
 * site: the UPlate sticker opens the UPlate project, the HackPrinceton
 * sticker opens OpenCraft (the HackPrinceton Spring 2026 project), and the
 * GitHub sticker opens the verified GitHub profile. Boxes are fractions of
 * the photograph's frame, measured on the supplied image, so they stay on
 * the printed stickers at any displayed size. No other sticker is linked.
 */

export interface HotspotBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Hotspot {
  id: 'hackprinceton' | 'github' | 'uplate';
  /** What the sticker is, for the accessible name. */
  sticker: string;
  /** Where it opens, shown on hover and focus. */
  opens: string;
  href: string;
  external: boolean;
  box: HotspotBox;
}

const github = identity.contact.find((link) => link.label === 'GitHub');
if (!github) throw new Error('The GitHub contact link is required for the lid hotspot.');

export const HOTSPOTS: readonly Hotspot[] = [
  {
    id: 'hackprinceton',
    sticker: 'HackPrinceton Spring 2026 sticker',
    opens: `${projectById.opencraft.name} project`,
    href: projectHref('opencraft'),
    external: false,
    box: { x: 0.044, y: 0.083, width: 0.172, height: 0.188 },
  },
  {
    id: 'github',
    sticker: 'GitHub sticker',
    opens: 'GitHub profile',
    href: github.href,
    external: true,
    box: { x: 0.338, y: 0.071, width: 0.25, height: 0.3 },
  },
  {
    id: 'uplate',
    sticker: 'UPlate sticker',
    opens: `${projectById.uplate.name} project`,
    href: projectHref('uplate'),
    external: false,
    box: { x: 0.209, y: 0.433, width: 0.157, height: 0.217 },
  },
];

/** Percentage inset for an absolutely positioned element over the photograph. */
export function hotspotInset(box: HotspotBox): { left: string; top: string; width: string; height: string } {
  const pct = (value: number) => `${(value * 100).toFixed(2)}%`;
  return { left: pct(box.x), top: pct(box.y), width: pct(box.width), height: pct(box.height) };
}

export function boxesOverlap(a: HotspotBox, b: HotspotBox): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}
