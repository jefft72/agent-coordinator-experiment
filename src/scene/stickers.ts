import { BODY, type StickerFootprint } from './laptop';
import { PALETTE } from './terminalSpec';

/**
 * The collected stickers on the lid's back: original drawings around
 * coding, climbing, plants, geometric creatures, a tiny planet, and
 * abstract type, laid out as overlapping clusters with unequal spacing so
 * the lid reads as a personal, well-travelled surface rather than a grid of
 * logos. Positions are in lid units with the origin at the lid's centre and
 * x to the viewer's right when the lid is seen from behind (the hinge is at
 * the bottom). The palette is the Cornflower terminal's blues, mint, and
 * lavender with cream, ink, and a few warm accents.
 */
export type StickerArt =
  | 'planet'
  | 'braces'
  | 'monstera'
  | 'carabiner'
  | 'prompt'
  | 'jt'
  | 'cat'
  | 'ridge'
  | 'semicolons'
  | 'fern'
  | 'tmux'
  | 'owl'
  | 'hold'
  | 'frog'
  | 'wq'
  | 'slashes'
  | 'cactus'
  | 'dots';

export interface Sticker extends StickerFootprint {
  id: string;
  art: StickerArt;
  /** Base vinyl colour, accent, and ink. */
  base: string;
  accent: string;
  ink: string;
  /** Matte vinyl or glossy laminate. */
  finish: 'matte' | 'gloss';
  /** A lifted, worn corner. */
  worn?: boolean;
}

export const CREAM = '#f3f1ea';
export const INK = '#121c30';
export const WARM = '#e8a06a';
export const PEACH = '#f0c9a2';

export const STICKERS: readonly Sticker[] = [
  { id: 'monstera', art: 'monstera', footprint: 'ellipse', x: 0.84, y: 0.38, w: 1.06, h: 0.96, rotation: -22, base: PALETTE.green, accent: '#4e8f74', ink: INK, finish: 'matte' },
  { id: 'planet', art: 'planet', footprint: 'ellipse', x: -0.9, y: 0.42, w: 0.86, h: 0.86, rotation: -12, base: PALETTE.magenta, accent: CREAM, ink: INK, finish: 'gloss' },
  { id: 'braces', art: 'braces', footprint: 'rect', x: 0.02, y: 0.6, w: 0.66, h: 0.66, rotation: 8, base: INK, accent: PALETTE.blue, ink: CREAM, finish: 'matte', worn: true },
  { id: 'ridge', art: 'ridge', footprint: 'rect', x: 0.98, y: -0.6, w: 1.04, h: 0.68, rotation: 5, base: PEACH, accent: WARM, ink: INK, finish: 'matte' },
  { id: 'carabiner', art: 'carabiner', footprint: 'rect', x: -1.2, y: -0.3, w: 0.46, h: 0.84, rotation: 14, base: CREAM, accent: WARM, ink: INK, finish: 'gloss' },
  { id: 'cat', art: 'cat', footprint: 'ellipse', x: -0.5, y: -0.46, w: 0.72, h: 0.72, rotation: 10, base: PALETTE.red, accent: CREAM, ink: INK, finish: 'matte' },
  { id: 'prompt', art: 'prompt', footprint: 'ellipse', x: -0.38, y: 0.08, w: 0.52, h: 0.52, rotation: 0, base: PALETTE.bg, accent: PALETTE.blue, ink: PALETTE.fg, finish: 'gloss' },
  { id: 'jt', art: 'jt', footprint: 'ellipse', x: 0.42, y: -0.08, w: 0.64, h: 0.44, rotation: -6, base: '#c9ccd2', accent: '#f4f5f7', ink: '#2a2d33', finish: 'gloss' },
  { id: 'owl', art: 'owl', footprint: 'rect', x: 1.24, y: -0.04, w: 0.5, h: 0.62, rotation: -10, base: PALETTE.magenta, accent: CREAM, ink: INK, finish: 'matte' },
  { id: 'fern', art: 'fern', footprint: 'ellipse', x: 0.6, y: 0.1, w: 0.36, h: 0.86, rotation: 62, base: '#7fbf9c', accent: '#2f6b4f', ink: INK, finish: 'matte' },
  { id: 'semicolons', art: 'semicolons', footprint: 'rect', x: 0.0, y: -0.9, w: 0.9, h: 0.28, rotation: -4, base: INK, accent: PALETTE.cyan, ink: CREAM, finish: 'gloss' },
  { id: 'tmux', art: 'tmux', footprint: 'rect', x: -0.3, y: 0.92, w: 0.9, h: 0.26, rotation: 3, base: PALETTE.cellBright, accent: PALETTE.cyan, ink: PALETTE.fg, finish: 'matte' },
  { id: 'hold', art: 'hold', footprint: 'ellipse', x: -1.16, y: 0.78, w: 0.5, h: 0.44, rotation: 20, base: PALETTE.yellow, accent: WARM, ink: INK, finish: 'matte', worn: true },
  { id: 'frog', art: 'frog', footprint: 'rect', x: 0.42, y: 0.8, w: 0.46, h: 0.46, rotation: 12, base: CREAM, accent: '#6fae7f', ink: INK, finish: 'matte' },
  { id: 'wq', art: 'wq', footprint: 'rect', x: -0.88, y: -0.72, w: 0.48, h: 0.48, rotation: 45, base: PALETTE.green, accent: INK, ink: INK, finish: 'gloss' },
  { id: 'slashes', art: 'slashes', footprint: 'rect', x: 0.46, y: -0.56, w: 1.1, h: 0.24, rotation: -16, base: CREAM, accent: PALETTE.red, ink: INK, finish: 'gloss', worn: true },
  { id: 'cactus', art: 'cactus', footprint: 'rect', x: 1.3, y: 0.8, w: 0.36, h: 0.48, rotation: 6, base: PEACH, accent: '#5b9c6e', ink: INK, finish: 'matte' },
  { id: 'dots', art: 'dots', footprint: 'ellipse', x: -1.3, y: 0.3, w: 0.38, h: 0.38, rotation: 0, base: CREAM, accent: PALETTE.blue, ink: INK, finish: 'matte' },
];

/** Whether the lid-back point lies inside the sticker's footprint. */
export function insideSticker(s: StickerFootprint, x: number, y: number): boolean {
  const a = -s.rotation * (Math.PI / 180);
  const dx = x - s.x, dy = y - s.y;
  const u = dx * Math.cos(a) - dy * Math.sin(a);
  const v = dx * Math.sin(a) + dy * Math.cos(a);
  if (s.footprint === 'ellipse') return (u * u) / ((s.w * s.w) / 4) + (v * v) / ((s.h * s.h) / 4) <= 1;
  return Math.abs(u) <= s.w / 2 && Math.abs(v) <= s.h / 2;
}

/** Fraction of the lid's back covered by at least one sticker, sampled on a grid. */
export function stickerCoverage(stickers: readonly StickerFootprint[], samples = 160): number {
  const w = BODY.width, h = BODY.lid.height;
  let hit = 0, total = 0;
  const nx = samples, ny = Math.round(samples * (h / w));
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const x = -w / 2 + ((i + 0.5) / nx) * w;
      const y = -h / 2 + ((j + 0.5) / ny) * h;
      total++;
      if (stickers.some((s) => insideSticker(s, x, y))) hit++;
    }
  }
  return hit / total;
}

/** Whether every corner of the sticker's footprint lies on the lid. */
export function stickerOnLid(s: StickerFootprint, margin = 0.02): boolean {
  const w = BODY.width / 2 - margin, h = BODY.lid.height / 2 - margin;
  const a = s.rotation * (Math.PI / 180);
  const c = Math.cos(a), si = Math.sin(a);
  for (const [u, v] of [
    [-s.w / 2, -s.h / 2],
    [s.w / 2, -s.h / 2],
    [s.w / 2, s.h / 2],
    [-s.w / 2, s.h / 2],
  ]) {
    const x = s.x + u * c - v * si, y = s.y + u * si + v * c;
    if (Math.abs(x) > w || Math.abs(y) > h) return false;
  }
  return true;
}
