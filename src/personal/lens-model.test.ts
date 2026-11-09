import { describe, expect, it } from 'vitest';
import {
  CENTRE,
  DEFAULT_ZOOM,
  ZOOM_STEPS,
  lensDiameter,
  lensStyle,
  moveByKey,
  pointFromClient,
  stepZoom,
} from './lens-model';

describe('lens geometry', () => {
  it('maps a client position to a clamped fraction of the stage', () => {
    const rect = { left: 100, top: 50, width: 800, height: 600 };
    expect(pointFromClient(500, 350, rect)).toEqual({ x: 0.5, y: 0.5 });
    expect(pointFromClient(0, 0, rect)).toEqual({ x: 0, y: 0 });
    expect(pointFromClient(2000, 2000, rect)).toEqual({ x: 1, y: 1 });
    expect(pointFromClient(10, 10, { left: 0, top: 0, width: 0, height: 0 })).toEqual(CENTRE);
  });

  it('puts the magnified copy of the stage point under the lens centre', () => {
    const style = lensStyle({ x: 0.25, y: 0.5 }, 3, { width: 800, height: 600 }, 200);
    expect(style.left).toBe(200);
    expect(style.top).toBe(300);
    expect(style.backgroundWidth).toBe(2400);
    expect(style.backgroundHeight).toBe(1800);
    // The photograph point at (200, 300) scales to (600, 900); the centre is 100 px into the lens.
    expect(style.backgroundX).toBe(100 - 600);
    expect(style.backgroundY).toBe(100 - 900);
  });

  it('steps through the zoom levels and holds at the ends', () => {
    expect(ZOOM_STEPS).toContain(DEFAULT_ZOOM);
    expect(stepZoom(2, 1)).toBe(3);
    expect(stepZoom(3, 1)).toBe(4);
    expect(stepZoom(4, 1)).toBe(4);
    expect(stepZoom(2, -1)).toBe(2);
    expect(stepZoom(99, 1)).toBe(2);
  });

  it('moves the lens with the arrow keys inside the stage', () => {
    expect(moveByKey({ x: 0.5, y: 0.5 }, 'ArrowLeft', 0.1)).toEqual({ x: 0.4, y: 0.5 });
    expect(moveByKey({ x: 0.5, y: 0.5 }, 'ArrowDown', 0.1)).toEqual({ x: 0.5, y: 0.6 });
    expect(moveByKey({ x: 0.02, y: 0.5 }, 'ArrowLeft', 0.1)).toEqual({ x: 0, y: 0.5 });
    expect(moveByKey({ x: 0.5, y: 0.5 }, 'Enter')).toBeNull();
  });

  it('scales the lens with the stage between fixed limits', () => {
    expect(lensDiameter(350)).toBe(112);
    expect(lensDiameter(700)).toBe(182);
    expect(lensDiameter(1400)).toBe(240);
  });
});
