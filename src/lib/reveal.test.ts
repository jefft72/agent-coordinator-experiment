import { describe, expect, it } from 'vitest';
import { PHASES, READING_LINE, REVEAL_SPAN, TAKEOVER_SPAN, easeOut, phaseProgress, progressFor, readingProgress, revealState } from './reveal';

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

describe('phase progress', () => {
  it('holds the opening composition until the edge reaches the phase start, wherever it is below', () => {
    expect(phaseProgress(900 * PHASES.threshold.from, 900, PHASES.threshold)).toBe(0);
    expect(phaseProgress(900, 900, PHASES.threshold)).toBe(0);
    expect(phaseProgress(3000, 900, PHASES.threshold)).toBe(0);
  });

  it('is linear, not eased, between the start and the end of the phase', () => {
    const { from, to } = PHASES.threshold;
    const half = 900 * (from + to) / 2;
    expect(phaseProgress(half, 900, PHASES.threshold)).toBeCloseTo(0.5, 6);
    // The brief's gate: with the chapter top at half the viewport the title is still clearly oversized.
    const atHalf = phaseProgress(450, 900, PHASES.threshold);
    const scale = 1.6 - 0.6 * atHalf;
    expect(scale).toBeGreaterThanOrEqual(1.35);
    expect(scale).toBeLessThanOrEqual(1.45);
  });

  it('settles before a chapter link lands the edge on the header and stays settled above', () => {
    for (const header of [84, 66, 78]) {
      expect(phaseProgress(header, 900, PHASES.threshold)).toBe(1);
      expect(phaseProgress(header, 700, PHASES.threshold)).toBe(1);
    }
    expect(phaseProgress(900 * PHASES.threshold.to, 900, PHASES.threshold)).toBe(1);
    expect(phaseProgress(-500, 900, PHASES.threshold)).toBe(1);
  });

  it('keeps the media broad while most of the picture is still arriving and settles it before it is read', () => {
    expect(phaseProgress(900 * 0.6, 900, PHASES.media)).toBe(0);
    expect(phaseProgress(900 * 0.45, 900, PHASES.media)).toBeGreaterThan(0.3);
    expect(phaseProgress(900 * 0.45, 900, PHASES.media)).toBeLessThan(0.5);
    expect(phaseProgress(900 * 0.25, 900, PHASES.media)).toBe(1);
    expect(phaseProgress(900 * READING_LINE - 400, 900, PHASES.media)).toBe(1);
    // A project link lands the figure at the header clearance plus the spread padding on a short window.
    expect(phaseProgress(86 + 48, 600, PHASES.media)).toBe(1);
    expect(phaseProgress(70 + 40, 700, PHASES.media)).toBe(1);
  });

  it('is symmetric in either scroll direction', () => {
    const down = [700, 600, 500, 400, 300, 200].map((top) => phaseProgress(top, 900, PHASES.threshold));
    const up = [200, 300, 400, 500, 600, 700].map((top) => phaseProgress(top, 900, PHASES.threshold));
    expect(up).toEqual([...down].reverse());
  });
});
