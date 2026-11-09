/**
 * The page-level transition as a finite state machine with authored timing.
 * idle: the home page is the document. entering: a clone of the selected
 * media flies from its rectangle to the destination's hero while the home
 * recedes and the destination settles. world: the destination is the
 * document. leaving: the reverse flight back to the origin rectangle after
 * the home layout and scroll are restored. Every duration is in ms and the
 * whole thing is a pure description so it can be tested without a browser.
 */
export type TransitionPhase = 'idle' | 'entering' | 'world' | 'leaving';

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Timing {
  /** Total length of the phase. */
  total: number;
  /** The clone's flight, as [start, end]. */
  flight: [number, number];
  /** The outgoing page's fade, as [start, end]. */
  outgoing: [number, number];
  /** The incoming page's fade, as [start, end]. */
  incoming: [number, number];
}

/** Entering: the seam locks, the media expands, the destination title and first facts settle. */
export const ENTER: Timing = { total: 760, flight: [120, 650], outgoing: [0, 320], incoming: [340, 760] };
/** Leaving: shorter, the picture returns to where it came from while the home comes back. */
export const LEAVE: Timing = { total: 560, flight: [0, 480], outgoing: [60, 360], incoming: [140, 560] };
/** No rectangle to fly to or from: a plain crossfade. */
export const FADE: Timing = { total: 260, flight: [0, 0], outgoing: [0, 200], incoming: [60, 260] };
/** Reduced motion: the route changes at once. */
export const IMMEDIATE: Timing = { total: 0, flight: [0, 0], outgoing: [0, 0], incoming: [0, 0] };

export interface TransitionPlan {
  phase: 'entering' | 'leaving';
  timing: Timing;
  /** Present when a clone flies; absent for a crossfade. */
  flight?: { from: Rect; to: Rect };
}

export interface PlanInput {
  direction: 'enter' | 'leave';
  reducedMotion: boolean;
  from: Rect | null;
  to: Rect | null;
}

/** Chooses the choreography from what is actually on screen. */
export function planTransition({ direction, reducedMotion, from, to }: PlanInput): TransitionPlan {
  const phase = direction === 'enter' ? 'entering' : 'leaving';
  if (reducedMotion) return { phase, timing: IMMEDIATE };
  if (!from || !to || !usable(from) || !usable(to)) return { phase, timing: FADE };
  return { phase, timing: direction === 'enter' ? ENTER : LEAVE, flight: { from, to } };
}

function usable(rect: Rect): boolean {
  return rect.width >= 8 && rect.height >= 8 && Number.isFinite(rect.left) && Number.isFinite(rect.top);
}

/** The phase that follows a completed plan. */
export function settledPhase(plan: TransitionPlan): TransitionPhase {
  return plan.phase === 'entering' ? 'world' : 'idle';
}

/** Which phase a destination kind rests in when no transition runs. */
export function restingPhase(isWorld: boolean): TransitionPhase {
  return isWorld ? 'world' : 'idle';
}

/** A rect clamped to the viewport, so a flight never starts from a box scrolled far off screen. */
export function clampToViewport(rect: Rect, viewport: { width: number; height: number }): Rect {
  const left = Math.max(-rect.width * 0.5, Math.min(viewport.width - rect.width * 0.5, rect.left));
  const top = Math.max(-rect.height * 0.5, Math.min(viewport.height - rect.height * 0.5, rect.top));
  return { ...rect, left, top };
}
