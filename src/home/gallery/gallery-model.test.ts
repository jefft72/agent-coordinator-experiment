import { describe, expect, it } from 'vitest';
import { FOCUS_SPLIT, REST_SPLIT, SEAM_LEAN, coverFit, seamX, sideOf, splitFor } from './gallery-model';

describe('splitFor', () => {
  it('rests at 62 and leans toward the selected project', () => {
    expect(splitFor(null, 'animalabs', 'opencraft')).toBe(REST_SPLIT);
    expect(splitFor('animalabs', 'animalabs', 'opencraft')).toBe(FOCUS_SPLIT);
    expect(splitFor('opencraft', 'animalabs', 'opencraft')).toBe(100 - FOCUS_SPLIT);
  });
});

describe('seam', () => {
  it('leans by a fixed fraction of the height, centred on the split', () => {
    const top = seamX(62, 1000, 800, 0);
    const foot = seamX(62, 1000, 800, 1);
    expect(top - foot).toBeCloseTo(SEAM_LEAN * 800);
    expect((top + foot) / 2).toBeCloseTo(620);
  });
  it('assigns points to the side they fall on', () => {
    expect(sideOf(62, 1000, 800, 100, 400)).toBe('first');
    expect(sideOf(62, 1000, 800, 900, 400)).toBe('second');
  });
});

describe('coverFit', () => {
  it('fills the box and offsets by the object position', () => {
    const fit = coverFit({ width: 800, height: 800 }, { width: 1280, height: 720 }, 0.5, 0.5);
    expect(fit.height).toBe(800);
    expect(fit.width).toBeCloseTo(1422.2, 1);
    expect(fit.x).toBeCloseTo(-311.1, 1);
    expect(fit.y).toBe(0);
    const left = coverFit({ width: 800, height: 800 }, { width: 1280, height: 720 }, 0, 0.5);
    expect(left.x).toBeCloseTo(0);
  });
});

describe('cropFit', () => {
  it('scales the source so the crop fills the box and excludes the title area', async () => {
    const { ANIMA_CROP, cropFit, fitFractions } = await import('./gallery-model');
    const box = { width: 600, height: 430 };
    const fit = cropFit(box, { width: 1280, height: 720 }, ANIMA_CROP);
    expect(fit.width).toBe(1280);
    expect(fit.x).toBe(-350);
    expect(fit.y).toBe(-5);
    // The bottom of the box lands above the frame's typography (which starts near y = 445).
    expect(-fit.y + box.height).toBeLessThan(445);
    const fractions = fitFractions(fit, box);
    expect(fractions.width).toBeCloseTo(1280 / 600);
  });
});
