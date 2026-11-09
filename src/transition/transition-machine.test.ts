import { describe, expect, it } from 'vitest';
import { ENTER, FADE, IMMEDIATE, LEAVE, clampToViewport, planTransition, restingPhase, settledPhase } from './transition-machine';

const a = { left: 0, top: 84, width: 892, height: 816 };
const b = { left: 0, top: 0, width: 1440, height: 640 };

describe('planTransition', () => {
  it('flies when both rectangles exist', () => {
    const plan = planTransition({ direction: 'enter', reducedMotion: false, from: a, to: b });
    expect(plan).toEqual({ phase: 'entering', timing: ENTER, flight: { from: a, to: b } });
    expect(planTransition({ direction: 'leave', reducedMotion: false, from: b, to: a }).timing).toBe(LEAVE);
  });
  it('crossfades when a rectangle is missing or degenerate', () => {
    expect(planTransition({ direction: 'enter', reducedMotion: false, from: null, to: b }).timing).toBe(FADE);
    expect(planTransition({ direction: 'leave', reducedMotion: false, from: b, to: { ...a, width: 0 } })).toEqual({ phase: 'leaving', timing: FADE });
  });
  it('is immediate under reduced motion', () => {
    expect(planTransition({ direction: 'enter', reducedMotion: true, from: a, to: b }).timing).toBe(IMMEDIATE);
  });
  it('never leaves a blank interval: fades overlap the flight', () => {
    for (const timing of [ENTER, LEAVE]) {
      expect(timing.outgoing[1]).toBeGreaterThan(timing.flight[0]);
      expect(timing.incoming[0]).toBeLessThan(timing.flight[1]);
      expect(timing.total).toBeLessThanOrEqual(900);
    }
  });
});

describe('phases', () => {
  it('settles into world after entering and idle after leaving', () => {
    expect(settledPhase({ phase: 'entering', timing: ENTER })).toBe('world');
    expect(settledPhase({ phase: 'leaving', timing: LEAVE })).toBe('idle');
    expect(restingPhase(true)).toBe('world');
    expect(restingPhase(false)).toBe('idle');
  });
});

describe('clampToViewport', () => {
  it('keeps a far-off rectangle at least half on screen', () => {
    const clamped = clampToViewport({ left: 0, top: 5000, width: 400, height: 300 }, { width: 1440, height: 900 });
    expect(clamped.top).toBe(750);
    expect(clamped.left).toBe(0);
  });
});
