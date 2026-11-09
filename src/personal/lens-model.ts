/**
 * Geometry for the optical magnifier over the lid photograph. The lens is a
 * circle whose background is the high-resolution photograph scaled by the
 * zoom factor and positioned so the point under the lens centre is the same
 * point of the photograph that sits under the pointer.
 */

export const ZOOM_STEPS: readonly number[] = [2, 3, 4];
export const DEFAULT_ZOOM = 3;

/** How far one arrow press moves the lens, as a fraction of the stage. */
export const KEY_STEP = 0.04;

export interface Point {
  /** Horizontal position as a fraction of the stage width, 0 to 1. */
  x: number;
  /** Vertical position as a fraction of the stage height, 0 to 1. */
  y: number;
}

export const CENTRE: Point = { x: 0.5, y: 0.5 };

export function clamp01(value: number): number {
  if (Number.isNaN(value)) return 0.5;
  return Math.min(1, Math.max(0, value));
}

export function clampPoint(point: Point): Point {
  return { x: clamp01(point.x), y: clamp01(point.y) };
}

/** The pointer's position inside a stage rectangle, as a clamped fraction. */
export function pointFromClient(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
): Point {
  if (rect.width <= 0 || rect.height <= 0) return CENTRE;
  return clampPoint({ x: (clientX - rect.left) / rect.width, y: (clientY - rect.top) / rect.height });
}

/** The next zoom step in the given direction, staying on the last step at either end. */
export function stepZoom(current: number, direction: 1 | -1, steps: readonly number[] = ZOOM_STEPS): number {
  const index = steps.indexOf(current);
  if (index === -1) return direction > 0 ? steps[0] : steps[steps.length - 1];
  const next = Math.min(steps.length - 1, Math.max(0, index + direction));
  return steps[next];
}

/** Where an arrow key moves the lens; null for keys that do not move it. */
export function moveByKey(point: Point, key: string, step: number = KEY_STEP): Point | null {
  switch (key) {
    case 'ArrowLeft':
      return clampPoint({ x: point.x - step, y: point.y });
    case 'ArrowRight':
      return clampPoint({ x: point.x + step, y: point.y });
    case 'ArrowUp':
      return clampPoint({ x: point.x, y: point.y - step });
    case 'ArrowDown':
      return clampPoint({ x: point.x, y: point.y + step });
    default:
      return null;
  }
}

export interface LensStyle {
  /** Lens centre in stage pixels. */
  left: number;
  top: number;
  /** background-size of the magnified photograph, in stage pixels. */
  backgroundWidth: number;
  backgroundHeight: number;
  /** background-position so the photograph point under the centre matches the stage point. */
  backgroundX: number;
  backgroundY: number;
}

/**
 * The lens placement and its background for a stage of the given size. The
 * background is the whole photograph scaled by the zoom; the offset puts
 * the magnified copy of the stage point under the lens centre.
 */
export function lensStyle(point: Point, zoom: number, stage: { width: number; height: number }, diameter: number): LensStyle {
  const left = point.x * stage.width;
  const top = point.y * stage.height;
  const radius = diameter / 2;
  return {
    left,
    top,
    backgroundWidth: stage.width * zoom,
    backgroundHeight: stage.height * zoom,
    backgroundX: radius - left * zoom,
    backgroundY: radius - top * zoom,
  };
}

/** Lens diameter for a stage width: a quarter of the stage, between 112 and 240 pixels. */
export function lensDiameter(stageWidth: number): number {
  return Math.round(Math.min(240, Math.max(112, stageWidth * 0.26)));
}
