import { describe, expect, it } from 'vitest';
import { Matrix4, Vector3 } from 'three';
import { BODY } from '../scene/laptop';
import {
  DESKTOP_PROFILE,
  FALL_DEPTH,
  INTRO_HEIGHTS,
  OPEN_END,
  OPEN_START,
  PANE_START,
  PHONE_PROFILE,
  RELEASE_END,
  evaluateIntro,
  fovBoost,
  streakIntensity,
  travelSpeed,
  paneFill,
  posterFrame,
  hingeOffsets,
  paneCorners,
  restBounds,
  restDistance,
  spline,
  stageFor,
} from './intro-path';

const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
const DEG = Math.PI / 180;

/** Viewport-fraction projection of a world point through a frame's camera. */
function projectPoint(frame: ReturnType<typeof evaluateIntro>, point: Vector3, viewport: { width: number; height: number }) {
  const view = new Matrix4().compose(frame.camera.position, frame.camera.quaternion, new Vector3(1, 1, 1)).invert();
  const aspect = viewport.width / viewport.height;
  const t = Math.tan((frame.camera.fov * DEG) / 2);
  const proj = new Matrix4().makePerspective(-0.05 * t * aspect, 0.05 * t * aspect, 0.05 * t, -0.05 * t, 0.05, 400);
  const s = point.clone().applyMatrix4(view).applyMatrix4(proj);
  return { x: 0.5 + s.x / 2, y: 0.5 - s.y / 2 };
}

describe('the spline', () => {
  it('passes through its keys, holds repeated values flat, and clamps outside the range', () => {
    const keys = [
      { p: 0, v: [1] },
      { p: 0.2, v: [1] },
      { p: 0.5, v: [4] },
      { p: 1, v: [2] },
    ];
    expect(spline(keys, 0)[0]).toBe(1);
    expect(spline(keys, 0.2)[0]).toBeCloseTo(1, 9);
    expect(spline(keys, 0.5)[0]).toBeCloseTo(4, 9);
    expect(spline(keys, 1)[0]).toBe(2);
    expect(spline(keys, -1)[0]).toBe(1);
    expect(spline(keys, 2)[0]).toBe(2);
    expect(spline(keys, 0.1)[0]).toBeCloseTo(1, 6);
  });
});

describe('the stages', () => {
  it('rest, then the fall, then the pane opening, then done at the end of the section', () => {
    expect(stageFor(0)).toBe('rest');
    expect(stageFor(0.1)).toBe('fall');
    expect(stageFor(PANE_START)).toBe('pane');
    expect(stageFor(0.999)).toBe('pane');
    expect(stageFor(1)).toBe('done');
    expect(INTRO_HEIGHTS).toBeGreaterThanOrEqual(2);
    expect(INTRO_HEIGHTS).toBeLessThanOrEqual(3.2);
  });
});

describe('the closed lid', () => {
  it('rests on its clearance, flush with the chassis, and the pivot returns to the accepted hinge once open', () => {
    const closed = hingeOffsets(0);
    const lidBottom = closed.y - BODY.lid.thickness / 2;
    expect(lidBottom).toBeCloseTo(BODY.lid.clearance, 9);
    expect(lidBottom).toBeGreaterThan(0);
    // Shut, the lid runs from the hinge toward the front edge; its far edge must not overhang the deck.
    expect(closed.z + BODY.lid.height).toBeLessThanOrEqual(BODY.depth / 2 + 1e-9);
    const open = hingeOffsets(BODY.openAngle);
    expect(open.y).toBeCloseTo(BODY.hinge.lift, 9);
    expect(open.z).toBeCloseTo(-BODY.depth / 2 + BODY.hinge.setback, 9);
  });

  it('is shut through the orbit and fully open at the accepted angle before the camera squares to the screen', () => {
    expect(evaluateIntro(0, DESKTOP).laptop.openAngle).toBe(0);
    expect(evaluateIntro(OPEN_START, DESKTOP).laptop.openAngle).toBe(0);
    expect(evaluateIntro((OPEN_START + OPEN_END) / 2, DESKTOP).laptop.openAngle).toBeGreaterThan(30);
    expect(evaluateIntro(OPEN_END, DESKTOP).laptop.openAngle).toBeCloseTo(BODY.openAngle, 9);
    expect(evaluateIntro(1, DESKTOP).laptop.openAngle).toBeCloseTo(BODY.openAngle, 9);
  });
});

describe('the rest framing', () => {
  it('fits the whole closed machine inside the viewport at the profile share of the width, on desktop and phone', () => {
    for (const [viewport, profile] of [
      [DESKTOP, DESKTOP_PROFILE],
      [PHONE, PHONE_PROFILE],
    ] as const) {
      const bounds = restBounds(viewport, 0);
      const frame = evaluateIntro(0, viewport);
      // The rest silhouette alone (no drag) spans the profile's width.
      const laptop = new Matrix4().compose(frame.laptop.position, frame.camera.quaternion.clone().set(0, 0, 0, 1), new Vector3(1, 1, 1));
      laptop.makeRotationFromEuler(frame.laptop.rotation).setPosition(frame.laptop.position);
      let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const y of [-BODY.height, BODY.closed - BODY.height]) {
        const s = projectPoint(frame, new Vector3((sx * BODY.width) / 2, y, (sz * BODY.depth) / 2).applyMatrix4(laptop), viewport);
        left = Math.min(left, s.x); right = Math.max(right, s.x); top = Math.min(top, s.y); bottom = Math.max(bottom, s.y);
      }
      expect(Math.abs(right - left - profile.restWidth)).toBeLessThan(0.02);
      expect(top, 'the closed lid clears the fixed header').toBeGreaterThan(viewport.width < 768 ? 0.1 : 0.11);
      expect(bottom).toBeLessThan(0.92);
      if (viewport.width >= 768) expect(left, 'desktop keeps the lower-left for the name').toBeGreaterThan(0.25);
      // The drag surface, the union over every turn and tilt, is clamped to the viewport and contains the rest silhouette.
      expect(bounds.left).toBeGreaterThanOrEqual(0);
      expect(bounds.right).toBeLessThanOrEqual(1);
      expect(bounds.top).toBeGreaterThanOrEqual(0);
      expect(bounds.bottom).toBeLessThanOrEqual(1);
      expect(bounds.left).toBeLessThanOrEqual(left + 1e-6);
      expect(bounds.right).toBeGreaterThanOrEqual(right - 1e-6);
      expect(bounds.top).toBeLessThanOrEqual(top + 1e-6);
      expect(bounds.bottom).toBeGreaterThanOrEqual(bottom - 1e-6);
    }
  });

  it('looks down on the lid obliquely: the camera sits above and in front, and the distance is deterministic', () => {
    const frame = evaluateIntro(0, DESKTOP);
    expect(frame.camera.position.y).toBeGreaterThan(2);
    expect(frame.camera.position.z).toBeGreaterThan(1);
    expect(restDistance(DESKTOP)).toBeCloseTo(restDistance(DESKTOP), 12);
  });

  it('honours the reader\'s drag at rest and ignores it once the fall is under way', () => {
    const turned = evaluateIntro(0, DESKTOP, { yaw: 90 });
    const still = evaluateIntro(0, DESKTOP);
    expect(turned.laptop.rotation.y - still.laptop.rotation.y).toBeCloseTo(90 * DEG, 9);
    const fallingTurned = evaluateIntro(0.4, DESKTOP, { yaw: 90 });
    const falling = evaluateIntro(0.4, DESKTOP);
    expect(fallingTurned.laptop.rotation.y).toBeCloseTo(falling.laptop.rotation.y, 9);
    // A two-turn drag is the rest orientation again, and hands off with no unwinding; a 200 degree drag unwinds the short way.
    expect(evaluateIntro(0.1, DESKTOP, { yaw: 720 }).laptop.rotation.y).toBeCloseTo(evaluateIntro(0.1, DESKTOP).laptop.rotation.y, 9);
    const partial = evaluateIntro(0.1, DESKTOP, { yaw: 200 }).laptop.rotation.y - evaluateIntro(0.1, DESKTOP).laptop.rotation.y;
    expect(Math.abs(partial)).toBeLessThan(160 * DEG);
  });
});

describe('the fall', () => {
  it('moves the laptop and the camera down through the shaft, laptop ahead, both continuous', () => {
    let previous = evaluateIntro(0, DESKTOP);
    let maxCameraStep = 0;
    for (let p = 0.005; p <= 1.0001; p += 0.005) {
      const frame = evaluateIntro(p, DESKTOP);
      expect(frame.laptop.position.y).toBeLessThanOrEqual(previous.laptop.position.y + 1e-9);
      maxCameraStep = Math.max(maxCameraStep, frame.camera.position.distanceTo(previous.camera.position));
      previous = frame;
    }
    expect(previous.laptop.position.y).toBeLessThan(-FALL_DEPTH);
    expect(previous.camera.position.y).toBeLessThan(-FALL_DEPTH + 10);
    // No jump larger than the fastest authored interval allows per half a percent of scroll.
    expect(maxCameraStep).toBeLessThan(9);
    const mid = evaluateIntro(0.4, DESKTOP);
    expect(mid.camera.position.y, 'the camera follows from above').toBeGreaterThan(mid.laptop.position.y + 3);
    // Release: the machine visibly recedes before the acceleration.
    expect(evaluateIntro(RELEASE_END, DESKTOP).camera.position.distanceTo(evaluateIntro(RELEASE_END, DESKTOP).laptop.position)).toBeGreaterThan(evaluateIntro(0, DESKTOP).camera.position.distanceTo(evaluateIntro(0, DESKTOP).laptop.position) * 1.3);
  });

  it('never brings the camera inside the machine or the near plane', () => {
    for (let p = 0; p <= 1.0001; p += 0.01) {
      const frame = evaluateIntro(p, DESKTOP);
      expect(frame.camera.position.distanceTo(frame.laptop.position)).toBeGreaterThan(0.6);
    }
  });
});

describe('the pane opening', () => {
  it('is inscribed in the editor pane with the viewport aspect, on the screen\'s front face', () => {
    const { corners, width, height } = paneCorners(DESKTOP, [new Vector3(), new Vector3(), new Vector3(), new Vector3()]);
    expect(width / height).toBeCloseTo(1440 / 900, 6);
    expect(width).toBeLessThanOrEqual(BODY.screen.width / 2 + 1e-9);
    for (const c of corners) {
      expect(c.z).toBeGreaterThan(BODY.lid.thickness / 2);
      expect(Math.abs(c.x)).toBeLessThan(BODY.screen.width / 2);
      expect(c.y).toBeGreaterThan(BODY.lid.height - BODY.screen.top - BODY.screen.height);
      expect(c.y).toBeLessThan(BODY.lid.height - BODY.screen.top);
    }
    const phone = paneCorners(PHONE, [new Vector3(), new Vector3(), new Vector3(), new Vector3()]);
    expect(phone.width / phone.height).toBeCloseTo(390 / 844, 6);
  });

  it('is absent before the camera squares up, then a centred axis-aligned rectangle that grows to exactly the viewport', () => {
    expect(evaluateIntro(0.5, DESKTOP).pane).toBeNull();
    let previousWidth = 0;
    for (const viewport of [DESKTOP, PHONE]) {
      previousWidth = 0;
      for (let p = PANE_START; p <= 1.0001; p += 0.01) {
        const pane = evaluateIntro(Math.min(1, p), viewport).pane!;
        expect(pane).not.toBeNull();
        expect(pane.width).toBeGreaterThanOrEqual(previousWidth - 1e-6);
        expect(pane.width / pane.height).toBeCloseTo(1, 2);
        expect(pane.left + pane.width / 2).toBeCloseTo(0.5, 2);
        expect(pane.top + pane.height / 2).toBeCloseTo(0.5, 2);
        previousWidth = pane.width;
      }
      const end = evaluateIntro(1, viewport).pane!;
      expect(end).toEqual({ left: 0, top: 0, width: 1, height: 1 });
      const almost = evaluateIntro(0.995, viewport).pane!;
      expect(almost.width).toBeGreaterThan(0.95);
      expect(almost.width).toBeLessThanOrEqual(1.001);
    }
  });

  it('projects the pane at its start, 0.9 and 0.99 exactly where the fill function says, centred', () => {
    for (const p of [PANE_START, 0.9, 0.99]) {
      const frame = evaluateIntro(p, DESKTOP);
      const pane = frame.pane!;
      expect(pane.width).toBeCloseTo(paneFill(p, DESKTOP_PROFILE), 2);
      expect(pane.left).toBeCloseTo((1 - pane.width) / 2, 2);
      expect(pane.top).toBeCloseTo((1 - pane.height) / 2, 2);
      // The camera looks straight down the pane's normal from in front of the screen.
      expect(frame.camera.position.distanceTo(frame.laptop.position)).toBeLessThan(6);
    }
  });

  it('shows the terminal recognisably when the camera squares up: the pane takes the arrival share of the width', () => {
    const pane = evaluateIntro(PANE_START, DESKTOP).pane!;
    expect(pane.width).toBeCloseTo(DESKTOP_PROFILE.paneArrival, 2);
    const phone = evaluateIntro(PANE_START, PHONE).pane!;
    expect(phone.width).toBeCloseTo(PHONE_PROFILE.paneArrival, 2);
  });
});

describe('the poster', () => {
  it('draws the rest frame without WebGL: the closed machine where the scene camera sees it, and shaft members far to near', () => {
    for (const viewport of [DESKTOP, PHONE]) {
      const poster = posterFrame(viewport);
      expect(poster.fov).toBe(evaluateIntro(0, viewport).camera.fov);
      // The laptop group in camera space sits in front of the camera at the solved rest distance.
      const z = poster.group[14];
      expect(-z).toBeGreaterThan(3);
      expect(-z).toBeLessThan(14);
      expect(poster.structure.length).toBeGreaterThan(40);
      for (let i = 1; i < poster.structure.length; i++) expect(poster.structure[i].depth).toBeLessThanOrEqual(poster.structure[i - 1].depth + 1e-9);
      for (const polygon of poster.structure) {
        expect(polygon.points).toHaveLength(4);
        expect(polygon.shade).toBeGreaterThanOrEqual(0);
        expect(polygon.shade).toBeLessThanOrEqual(1);
      }
      // Open space at rest: the nearest silhouettes stay well off the machine, the farthest dissolve into the fog.
      expect(poster.structure[0].depth).toBeGreaterThan(60);
      expect(poster.structure[poster.structure.length - 1].depth).toBeGreaterThan(5);
      expect(poster.structure[poster.structure.length - 1].depth).toBeLessThan(80);
    }
  });
});

describe('the acceleration', () => {
  it('peaks mid-fall, is silent at rest and at the screen, and widens then settles the field of view', () => {
    expect(travelSpeed(0)).toBe(0);
    expect(travelSpeed(1)).toBeLessThan(0.05);
    let peakAt = 0, peak = 0;
    for (let p = 0; p <= 1; p += 0.01) {
      const v = travelSpeed(p);
      if (v > peak) { peak = v; peakAt = p; }
    }
    expect(peak).toBeGreaterThan(0.99);
    expect(peakAt).toBeGreaterThan(0.3);
    expect(peakAt).toBeLessThan(0.6);
    expect(streakIntensity(0)).toBe(0);
    expect(streakIntensity(peakAt)).toBe(1);
    expect(streakIntensity(PANE_START)).toBe(0);
    expect(fovBoost(0)).toBe(0);
    expect(fovBoost(0.45)).toBeCloseTo(8, 6);
    expect(fovBoost(0.7)).toBe(0);
    expect(evaluateIntro(PANE_START, DESKTOP).camera.fov).toBe(DESKTOP_PROFILE.fov);
    expect(evaluateIntro(0.45, DESKTOP).camera.fov).toBeGreaterThan(DESKTOP_PROFILE.fov + 7);
  });
});
