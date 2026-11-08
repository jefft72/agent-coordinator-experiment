import { describe, expect, it } from 'vitest';
import { fanDepth, fanSlot, stepIndex } from './screen-fan-model';

describe('screen fan selection', () => {
  it('steps forward and backward around the three screens', () => {
    expect(stepIndex(0, 1, 3)).toBe(1);
    expect(stepIndex(2, 1, 3)).toBe(0);
    expect(stepIndex(0, -1, 3)).toBe(2);
    expect(stepIndex(1, -4, 3)).toBe(0);
    expect(stepIndex(0, 1, 0)).toBe(0);
  });

  it('puts the selected screen in front and the two others on opposite sides', () => {
    for (let current = 0; current < 3; current += 1) {
      const slots = [0, 1, 2].map((index) => fanSlot(index, current, 3));
      expect(slots[current]).toBe('front');
      expect(slots.filter((slot) => slot === 'left')).toHaveLength(1);
      expect(slots.filter((slot) => slot === 'right')).toHaveLength(1);
    }
  });

  it('keeps the next screen on the right so Next brings the right-hand screen forward', () => {
    expect(fanSlot(1, 0, 3)).toBe('right');
    expect(fanSlot(2, 0, 3)).toBe('left');
    expect(fanSlot(0, 2, 3)).toBe('right');
    expect(fanSlot(1, 2, 3)).toBe('left');
  });

  it('stacks the front screen over both back screens', () => {
    expect(fanDepth('front')).toBeGreaterThan(fanDepth('left'));
    expect(fanDepth('front')).toBeGreaterThan(fanDepth('right'));
  });
});
