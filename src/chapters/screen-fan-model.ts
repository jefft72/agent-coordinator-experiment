/**
 * Selection model of the screen fan: which of the real screens is in front,
 * and where the others sit behind it. Pure functions, so the arrangement is
 * deterministic and testable without a browser.
 */

export type FanSlot = 'front' | 'left' | 'right';

/** Moves the selection by `delta`, wrapping around the collection. */
export function stepIndex(current: number, delta: number, count: number): number {
  if (count <= 0) return 0;
  return (((current + delta) % count) + count) % count;
}

/**
 * Where screen `index` sits when `current` is selected. The selected screen is
 * in front; the screen after it (wrapping) is tucked behind on the right and
 * the one before it behind on the left, so Next always brings the right-hand
 * screen forward and Previous the left-hand one, in both directions.
 */
export function fanSlot(index: number, current: number, count: number): FanSlot {
  if (index === current) return 'front';
  const after = stepIndex(current, 1, count);
  if (index === after) return 'right';
  return 'left';
}

/** Stacking order for a slot: the front screen covers the back ones. */
export function fanDepth(slot: FanSlot): number {
  return slot === 'front' ? 3 : 1;
}
