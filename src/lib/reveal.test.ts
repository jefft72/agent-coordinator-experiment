import { describe, expect, it } from 'vitest';
import { READING_LINE, REVEAL_SPAN, TAKEOVER_SPAN, easeOut, progressFor, readingProgress, revealState } from './reveal';

describe('reveal progress', () => {
  it('is 0 while the top edge is at or below the bottom of the viewport', () => {
    expect(progressFor(900, 900, REVEAL_SPAN)).toBe(0);
    expect(progressFor(1400, 900, REVEAL_SPAN)).toBe(0);
  });

  it('reaches 1 once the edge has risen the span and stays there above the viewport', () => {
    const settledAt = 900 - 900 * REVEAL_SPAN;
    expect(progressFor(settledAt, 900, REVEAL_SPAN)).toBe(1);
    expect(progressFor(200, 900, REVEAL_SPAN)).toBe(1);
    expect(progressFor(-3000, 900, REVEAL_SPAN)).toBe(1);
  });

  it('is linear in between and symmetric in either scroll direction', () => {
    const half = 900 - (900 * REVEAL_SPAN) / 2;
    expect(progressFor(half, 900, REVEAL_SPAN)).toBeCloseTo(0.5, 6);
    const down = [900, 800, 700, 600].map((top) => progressFor(top, 900, REVEAL_SPAN));
    const up = [600, 700, 800, 900].map((top) => progressFor(top, 900, REVEAL_SPAN));
    expect(up).toEqual([...down].reverse());
  });

  it('settles the whole takeover within the viewport so the covered content is never left half moved', () => {
    expect(progressFor(900 * (1 - TAKEOVER_SPAN), 900, TAKEOVER_SPAN)).toBe(1);
    expect(progressFor(0, 900, TAKEOVER_SPAN)).toBe(1);
  });

  it('eases out without overshoot, pins both ends, and keeps the second half of the travel visible', () => {
    expect(easeOut(0)).toBe(0);
    expect(easeOut(1)).toBe(1);
    expect(easeOut(0.5)).toBeCloseTo(0.75, 6);
    expect(easeOut(-1)).toBe(0);
    expect(easeOut(2)).toBe(1);
  });

  it('measures reading position from the line where arrivals settle', () => {
    expect(READING_LINE).toBeCloseTo(1 - REVEAL_SPAN, 6);
    const line = 900 * READING_LINE;
    // Nothing is read until the top edge reaches the line, wherever it is below.
    expect(readingProgress(line, 2000, 900)).toBe(0);
    expect(readingProgress(900, 2000, 900)).toBe(0);
    expect(readingProgress(5000, 2000, 900)).toBe(0);
    // Half the element above the line is half read; the whole of it above is done, and stays done.
    expect(readingProgress(line - 1000, 2000, 900)).toBeCloseTo(0.5, 6);
    expect(readingProgress(line - 2000, 2000, 900)).toBe(1);
    expect(readingProgress(-9000, 2000, 900)).toBe(1);
  });

  it('reads position linearly, so the fill is the scroll and reverses with it', () => {
    const line = 900 * READING_LINE;
    const quarter = readingProgress(line - 500, 2000, 900);
    const threeQuarters = readingProgress(line - 1500, 2000, 900);
    expect(quarter).toBeCloseTo(0.25, 6);
    expect(threeQuarters).toBeCloseTo(0.75, 6);
    const down = [0, 500, 1000, 1500, 2000].map((read) => readingProgress(line - read, 2000, 900));
    const up = [2000, 1500, 1000, 500, 0].map((read) => readingProgress(line - read, 2000, 900));
    expect(up).toEqual([...down].reverse());
    // A degenerate height never divides by zero.
    expect(readingProgress(line - 1, 0, 900)).toBe(1);
  });

  it('names the three states for the tests and the stylesheet', () => {
    expect(revealState(0)).toBe('pending');
    expect(revealState(0.3)).toBe('arriving');
    expect(revealState(1)).toBe('settled');
  });
});
