import { describe, expect, it } from 'vitest';
import { HOTSPOTS, boxesOverlap, hotspotInset } from './hotspots';

describe('lid hotspots', () => {
  it('links exactly the three supported stickers to existing destinations', () => {
    expect(HOTSPOTS.map((spot) => [spot.id, spot.href, spot.external])).toEqual([
      ['hackprinceton', '/?project=opencraft', false],
      ['github', 'https://github.com/jefft72', true],
      ['uplate', '/?project=uplate', false],
    ]);
  });

  it('keeps every box inside the frame and away from the lower-right quarter the terminal covers', () => {
    for (const spot of HOTSPOTS) {
      const { x, y, width, height } = spot.box;
      expect(x).toBeGreaterThanOrEqual(0);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(x + width).toBeLessThanOrEqual(1);
      expect(y + height).toBeLessThanOrEqual(1);
      expect(x + width < 0.6 || y + height < 0.7).toBe(true);
    }
  });

  it('does not let the boxes overlap one another', () => {
    for (let i = 0; i < HOTSPOTS.length; i += 1) {
      for (let j = i + 1; j < HOTSPOTS.length; j += 1) {
        expect(boxesOverlap(HOTSPOTS[i].box, HOTSPOTS[j].box)).toBe(false);
      }
    }
  });

  it('converts a box to percentage insets', () => {
    expect(hotspotInset({ x: 0.044, y: 0.083, width: 0.172, height: 0.188 })).toEqual({
      left: '4.40%',
      top: '8.30%',
      width: '17.20%',
      height: '18.80%',
    });
  });
});
