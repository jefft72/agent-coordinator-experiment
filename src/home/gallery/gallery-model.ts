/**
 * The two-win gallery's composition as numbers: how the stage is divided at
 * rest and when one project is selected, and how the seam leans. Pure, so the
 * split that the CSS, the pointer handling and the refraction surface share
 * is tested once.
 */
import type { ProjectId } from '../../content/types';

export type GallerySelection = ProjectId | null;

/** AnimaLabs' share of the stage width at rest. */
export const REST_SPLIT = 62;
/** The selected project's share when one has pointer or keyboard focus. */
export const FOCUS_SPLIT = 72;
/** How far, as a share of the stage height, the seam's top is to the right of its foot. */
export const SEAM_LEAN = 0.034;

/** The first project's share of the width, in percent, for a selection. */
export function splitFor(selection: GallerySelection, first: ProjectId, second: ProjectId): number {
  if (selection === first) return FOCUS_SPLIT;
  if (selection === second) return 100 - FOCUS_SPLIT;
  return REST_SPLIT;
}

/**
 * The seam's x position, in stage pixels, at a given height fraction (0 at
 * the top, 1 at the foot). The seam leans so it reads as a cut rather than a
 * column boundary; the lean is a fixed fraction of the stage height.
 */
export function seamX(split: number, stageWidth: number, stageHeight: number, t: number): number {
  const foot = (split / 100) * stageWidth - (SEAM_LEAN * stageHeight) / 2;
  return foot + (1 - t) * SEAM_LEAN * stageHeight;
}

/** Which side of the seam a stage point lies on. */
export function sideOf(split: number, stageWidth: number, stageHeight: number, x: number, y: number): 'first' | 'second' {
  const t = stageHeight > 0 ? y / stageHeight : 0;
  return x < seamX(split, stageWidth, stageHeight, t) ? 'first' : 'second';
}

export interface Cover {
  /** The drawn image's origin and size, in the same pixels as the box. */
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Where an image lands inside a box under `object-fit: cover` with an
 * `object-position` of (px, py) as fractions. Shared by the DOM fallback
 * (through the CSS) and the refraction surface, so the picture never jumps
 * when the surface takes over.
 */
export function coverFit(box: { width: number; height: number }, image: { width: number; height: number }, px: number, py: number): Cover {
  const scale = Math.max(box.width / image.width, box.height / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  return { x: (box.width - width) * px, y: (box.height - height) * py, width, height };
}

/** The stable key of a project's gallery surface, written on its media and read by the transition. */
export function originKeyFor(id: ProjectId): string {
  return `project:${id}`;
}

/** A fixed display crop of a source picture, in source pixels. */
export interface Crop {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * The pictorial region of the AnimaLabs title frame: the dish and its ground,
 * stopping above the frame's own baked-in typography. A display crop of the
 * real source, shared by the DOM aperture, the refraction texture and the
 * flight clone so the picture never jumps between them.
 */
export const ANIMA_CROP: Crop = { x: 350, y: 5, width: 600, height: 430 };

/** Where a fixed crop lands inside a box that shows exactly that crop. */
export function cropFit(box: { width: number; height: number }, image: { width: number; height: number }, crop: Crop): Cover {
  const scale = box.width / crop.width;
  return { x: -crop.x * scale, y: -crop.y * scale, width: image.width * scale, height: image.height * scale };
}

/** A fit as fractions of its box, the form the DOM and the flight clone use. */
export function fitFractions(fit: Cover, box: { width: number; height: number }): Cover {
  return { x: fit.x / box.width, y: fit.y / box.height, width: fit.width / box.width, height: fit.height / box.height };
}
