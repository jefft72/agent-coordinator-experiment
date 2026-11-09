/**
 * Pure camera and laptop path for the introduction: the closed laptop
 * suspended in a deep structural shaft, falling ahead of the camera while
 * its hinge opens, then the camera settling square to the terminal's editor
 * pane and passing through it into the page. Everything here is plain
 * deterministic math over three's vector types, shared by the WebGL scene,
 * the interaction region, and the unit tests. Nothing here touches the DOM.
 *
 * World frame: y up, the shaft runs along y, the laptop starts at the origin
 * and falls toward -y. The laptop's own frame is the one in laptop.ts (x
 * right across the keyboard, y up from the deck, z toward the front edge).
 */
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { BODY, clampPitch, type Bounds, type CameraFrame, type Viewport } from '../scene/laptop';
import { FALL_DEPTH, FOG_DENSITY, LANDING, buildMembers, type Member } from './structure';

export { FALL_DEPTH };
import { editorPaneRect } from '../scene/terminalTexture';

const DEG = Math.PI / 180;

/** Native scroll allotted to the introduction, in viewport heights. The section is this tall; progress is scroll / height. */
export const INTRO_HEIGHTS = 3;

/**
 * The chapter boundaries in progress. Suspension and release to RELEASE_END,
 * acceleration and the dimensional reveal to the hinge, then arrival: the
 * hinge opens, the camera squares to the terminal, and the pane fills the
 * viewport.
 */
export const FALL_START = 0.02;
export const RELEASE_END = 0.24;
export const OPEN_START = 0.58;
export const OPEN_END = 0.74;
export const SQUARE_START = 0.72;
export const SQUARE_END = 0.84;
export const PANE_START = 0.84;
/** The near plane the scene camera uses; the final approach stops well outside it. */
export const NEAR = 0.05;

export type IntroStage = 'rest' | 'fall' | 'pane' | 'done';

export function stageFor(progress: number): IntroStage {
  if (progress < FALL_START) return 'rest';
  if (progress < PANE_START) return 'fall';
  if (progress < 1) return 'pane';
  return 'done';
}

export interface IntroProfile {
  fov: number;
  /** Share of the viewport width the closed laptop occupies at rest. */
  restWidth: number;
  /** Rest camera direction from the laptop: azimuth from the front (+z) toward +x, and elevation, in degrees. */
  restAzimuth: number;
  restElevation: number;
  /** The orbit over the first chapter ends at these angles. */
  orbitAzimuth: number;
  orbitElevation: number;
  /** Share of the viewport width the editor pane occupies when the camera first squares to it. */
  paneArrival: number;
  /** Where the rest camera aims relative to the machine, world units: under it so the silhouette sits high, and left of it so it sits right of the name. */
  restAim: [number, number];
}

export const DESKTOP_PROFILE: IntroProfile = {
  fov: 36,
  restWidth: 0.54,
  restAzimuth: -30,
  restElevation: 56,
  orbitAzimuth: -2,
  orbitElevation: 36,
  paneArrival: 0.42,
  restAim: [-1.1, 0.5],
};

export const PHONE_PROFILE: IntroProfile = {
  fov: 50,
  restWidth: 0.84,
  restAzimuth: -22,
  restElevation: 54,
  orbitAzimuth: 2,
  orbitElevation: 40,
  paneArrival: 0.5,
  restAim: [0, -1.0],
};

export function profileFor(viewport: Viewport): IntroProfile {
  return viewport.width < 768 ? PHONE_PROFILE : DESKTOP_PROFILE;
}

// --- interpolation ---------------------------------------------------------------

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** The equivalent angle in [-180, 180). */
export function wrapDegrees(degrees: number): number {
  return ((((degrees + 180) % 360) + 360) % 360) - 180;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export interface Key {
  p: number;
  v: number[];
}

/**
 * Monotone cubic (Fritsch-Carlson) through the keys, component-wise, with
 * non-uniform spacing in progress: continuous in velocity across every key,
 * never overshooting a key, and flat wherever consecutive keys repeat a
 * value, so a hold is a true hold. Clamped outside the range.
 */
export function spline(keys: readonly Key[], p: number, out: number[] = []): number[] {
  const n = keys.length;
  const dims = keys[0].v.length;
  if (p <= keys[0].p) {
    for (let d = 0; d < dims; d++) out[d] = keys[0].v[d];
    return out;
  }
  if (p >= keys[n - 1].p) {
    for (let d = 0; d < dims; d++) out[d] = keys[n - 1].v[d];
    return out;
  }
  let i = 0;
  while (i < n - 2 && p > keys[i + 1].p) i++;
  const h = keys[i + 1].p - keys[i].p;
  const t = (p - keys[i].p) / h;
  for (let d = 0; d < dims; d++) {
    const secant = (a: number) => (keys[a + 1].v[d] - keys[a].v[d]) / (keys[a + 1].p - keys[a].p);
    const tangent = (k: number): number => {
      if (k === 0) return secant(0);
      if (k === n - 1) return secant(n - 2);
      const d0 = secant(k - 1), d1 = secant(k);
      if (d0 * d1 <= 0) return 0;
      const h0 = keys[k].p - keys[k - 1].p, h1 = keys[k + 1].p - keys[k].p;
      return (3 * (h0 + h1)) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1);
    };
    const y0 = keys[i].v[d], y1 = keys[i + 1].v[d];
    const m0 = tangent(i) * h, m1 = tangent(i + 1) * h;
    const t2 = t * t, t3 = t2 * t;
    out[d] = (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * m1;
  }
  return out;
}

// --- the authored keys -------------------------------------------------------------

/**
 * Where the laptop is: it hangs at rest, recedes a little as the reader
 * releases it, falls hard through the structure, settles at the landing as
 * the hinge opens, and keeps drifting slowly down through the arrival field
 * while the camera closes on the screen, so the structure never stops
 * moving in depth.
 */
export const LAPTOP_POSITION: Key[] = [
  { p: 0, v: [0, 0, 0] },
  { p: FALL_START, v: [0, 0, 0] },
  { p: RELEASE_END, v: [0.4, -14, 0.2] },
  { p: 0.34, v: [0.9, -48, 0.5] },
  { p: 0.46, v: [0.6, -140, 0.3] },
  { p: 0.56, v: [0.3, -205, 0.1] },
  { p: 0.66, v: [0.1, -236, 0] },
  { p: 0.78, v: [0, LANDING + 2, 0] },
  { p: SQUARE_END, v: [0, LANDING, 0] },
  { p: 1, v: [0, LANDING - 12, 0] },
];

/** The laptop's own turn, degrees (pitch about x, yaw about y, roll about z): oblique at rest, rolling a little away on release, turning to face the camera and tipping its deck toward it through the fall. */
export const LAPTOP_ROTATION: Key[] = [
  { p: 0, v: [0, -32, 6] },
  { p: FALL_START, v: [0, -32, 6] },
  { p: RELEASE_END, v: [8, -22, 11] },
  { p: 0.4, v: [26, -8, -6] },
  { p: 0.56, v: [22, -2, 0] },
  { p: 0.7, v: [16, 0, 0] },
  { p: SQUARE_END, v: [14, 0, 0] },
  { p: 1, v: [14, 0, 0] },
];

/** The camera's offset from the laptop, world axes, before the final squaring: above and in front, climbing higher as the laptop falls ahead, then settling in. */
export const CAMERA_OFFSET: Key[] = [
  { p: RELEASE_END, v: [0, 0, 0] }, // replaced by the orbit below; present so the spline starts where the release ends
  { p: 0.34, v: [2.6, 11, 6.2] },
  { p: 0.46, v: [1.2, 13.5, 7.4] },
  { p: 0.56, v: [0.5, 9.5, 7] },
  { p: 0.66, v: [0.2, 5.6, 6.2] },
  { p: SQUARE_END, v: [0, 3.4, 5.2] },
];

/** The camera's roll about its own axis, degrees: restrained, and back to level before the screen. */
export const CAMERA_ROLL: Key[] = [
  { p: 0, v: [0] },
  { p: RELEASE_END, v: [0] },
  { p: 0.38, v: [-6] },
  { p: 0.52, v: [4] },
  { p: 0.66, v: [0] },
  { p: SQUARE_END, v: [0] },
];

/** A modest widening of the field of view through the acceleration, settled again before the screen approach. */
export const FOV_WIDEN = 8;
export function fovBoost(progress: number): number {
  return FOV_WIDEN * smoothstep(0.26, 0.42, progress) * (1 - smoothstep(0.52, 0.66, progress));
}

const SPEED_STEP = 0.002;
const speedScratch: number[] = [];
function fallRate(progress: number): number {
  const before = spline(LAPTOP_POSITION, Math.max(0, progress - SPEED_STEP), speedScratch)[1];
  const after = spline(LAPTOP_POSITION, Math.min(1, progress + SPEED_STEP), speedScratch)[1];
  return Math.abs(after - before) / (2 * SPEED_STEP);
}
const MAX_FALL_RATE = (() => {
  let max = 0;
  for (let p = 0; p <= 1; p += 0.001) max = Math.max(max, fallRate(p));
  return max;
})();

/** The authored speed of the fall, 0 at rest to 1 at the fastest interval, from the position keys themselves. */
export function travelSpeed(progress: number): number {
  return MAX_FALL_RATE > 0 ? fallRate(progress) / MAX_FALL_RATE : 0;
}

/** How visible the travel streaks are: only across the fast interval, never at rest or at the screen. */
export function streakIntensity(progress: number): number {
  return smoothstep(0.35, 0.8, travelSpeed(progress));
}

/** How far the editor pane fills the viewport width from the squaring to the crossing. */
export function paneFill(progress: number, profile: IntroProfile): number {
  const approach = smoothstep(PANE_START, 0.94, progress);
  const cross = smoothstep(0.93, 1, progress);
  const mid = 0.72;
  return profile.paneArrival + (mid - profile.paneArrival) * approach + (1 - mid) * cross;
}

export function openAngleFor(progress: number): number {
  return BODY.openAngle * smoothstep(OPEN_START, OPEN_END, progress);
}

/**
 * The hinge group's offsets for an opening angle. The accepted model centres
 * the lid's thickness on a pivot 4 mm above the deck and 9 mm in from the
 * back edge, which is right for the open machine; shut, that would sink the
 * lid 1.6 mm into the deck and overhang the front by 9 mm. Closed, the pivot
 * is raised so the lid rests on its clearance and moved back so the lid sits
 * flush with the chassis; the two blend away over the first thirty degrees.
 */
export function hingeOffsets(openAngle: number): { y: number; z: number } {
  const open = smoothstep(0, 30, openAngle);
  const closedY = BODY.lid.clearance + BODY.lid.thickness / 2;
  const y = closedY + (BODY.hinge.lift - closedY) * open;
  const z = -BODY.depth / 2 + BODY.hinge.setback * open;
  return { y, z };
}

// --- the frame -----------------------------------------------------------------------

export interface IntroInput {
  /** The reader's own turn and tilt from the drag control; honoured at rest and faded out as the fall begins. */
  yaw?: number;
  pitch?: number;
  /** 0 = loader entrance (the camera a little further out), 1 = settled. */
  reveal?: number;
}

export interface PaneRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface IntroFrame {
  progress: number;
  stage: IntroStage;
  /** The authored fall speed, 0 to 1, and the streak visibility derived from it. */
  speed: number;
  streaks: number;
  camera: { position: Vector3; quaternion: Quaternion; fov: number };
  laptop: { position: Vector3; rotation: Euler; openAngle: number; hinge: { y: number; z: number } };
  /** The editor pane's opening onto the page in viewport fractions, once the camera is square to it; null before. */
  pane: PaneRect | null;
}

export function freshFrame(): IntroFrame {
  return {
    progress: 0,
    stage: 'rest',
    speed: 0,
    streaks: 0,
    camera: { position: new Vector3(), quaternion: new Quaternion(), fov: DESKTOP_PROFILE.fov },
    laptop: { position: new Vector3(), rotation: new Euler(), openAngle: 0, hinge: hingeOffsets(0) },
    pane: null,
  };
}

const scratch = {
  v: [0, 0, 0],
  dir: new Vector3(),
  target: new Vector3(),
  up: new Vector3(),
  m: new Matrix4(),
  m2: new Matrix4(),
  q: new Quaternion(),
  q2: new Quaternion(),
  qFollow: new Quaternion(),
  e: new Euler(),
  p: new Vector3(),
  one: new Vector3(1, 1, 1),
  followPosition: new Vector3(),
  squarePosition: new Vector3(),
  normal: new Vector3(),
  lidUp: new Vector3(),
  centre: new Vector3(),
  corners: [new Vector3(), new Vector3(), new Vector3(), new Vector3()],
  view: new Matrix4(),
  proj: new Matrix4(),
  lid: new Matrix4(),
  hinge: new Matrix4(),
};

function direction(azimuth: number, elevation: number, out: Vector3): Vector3 {
  const az = azimuth * DEG, el = elevation * DEG;
  return out.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
}

/** Rotation from a view direction and an up hint, as three's lookAt builds it, then rolled about the view axis. */
function orient(from: Vector3, target: Vector3, up: Vector3, rollDeg: number, out: Quaternion): Quaternion {
  scratch.m.lookAt(from, target, up);
  out.setFromRotationMatrix(scratch.m);
  if (rollDeg !== 0) {
    scratch.dir.subVectors(target, from).normalize();
    scratch.q2.setFromAxisAngle(scratch.dir, rollDeg * DEG);
    out.premultiply(scratch.q2);
  }
  return out;
}

/** The eight corners of the closed machine in its own frame: the deck slab and the shut lid as one box. */
const CLOSED_CORNERS: Vector3[] = (() => {
  const points: Vector3[] = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const y of [-BODY.height, BODY.closed - BODY.height]) points.push(new Vector3((sx * BODY.width) / 2, y, (sz * BODY.depth) / 2));
  return points;
})();

/** Projected x extent (viewport fractions) of the closed machine for a laptop matrix and a camera. */
function closedWidth(laptopMatrix: Matrix4, view: Matrix4, proj: Matrix4): number {
  let left = Infinity, right = -Infinity;
  for (const corner of CLOSED_CORNERS) {
    const s = scratch.p.copy(corner).applyMatrix4(laptopMatrix).applyMatrix4(view).applyMatrix4(proj);
    if (s.x < left) left = s.x;
    if (s.x > right) right = s.x;
  }
  return (right - left) / 2;
}

function projection(fov: number, aspect: number, out: Matrix4): Matrix4 {
  return out.makePerspective(-NEAR * Math.tan((fov * DEG) / 2) * aspect, NEAR * Math.tan((fov * DEG) / 2) * aspect, NEAR * Math.tan((fov * DEG) / 2), -NEAR * Math.tan((fov * DEG) / 2), NEAR, 400);
}

const restCache = new Map<string, number>();

/**
 * The rest distance that frames the closed machine at the profile's share of
 * the viewport width, from its rest direction, for this aspect. Solved by
 * two corrections of a first guess (projection is close to linear in the
 * distance for a body this compact) and cached per aspect.
 */
export function restDistance(viewport: Viewport, profile: IntroProfile = profileFor(viewport)): number {
  const aspect = viewport.width / Math.max(1, viewport.height);
  const key = `${profile.fov}:${profile.restWidth}:${profile.restAzimuth}:${profile.restElevation}:${profile.restAim.join(',')}:${aspect.toFixed(4)}`;
  const cached = restCache.get(key);
  if (cached !== undefined) return cached;
  const laptop = scratch.m2.makeRotationFromEuler(new Euler(LAPTOP_ROTATION[0].v[0] * DEG, LAPTOP_ROTATION[0].v[1] * DEG, LAPTOP_ROTATION[0].v[2] * DEG));
  const proj = projection(profile.fov, aspect, scratch.proj);
  let distance = 5;
  for (let i = 0; i < 3; i++) {
    const from = direction(profile.restAzimuth, profile.restElevation, scratch.dir).multiplyScalar(distance);
    // Solved against the actual rest aim, so the off-axis framing lands exactly on the share.
    const view = new Matrix4().lookAt(from, scratch.target.set(profile.restAim[0], -profile.restAim[1], 0), scratch.up.set(0, 1, 0)).setPosition(from).invert();
    const width = closedWidth(laptop, view, proj);
    distance *= width / profile.restWidth;
  }
  restCache.set(key, distance);
  return distance;
}

/**
 * The editor pane's opening in lid coordinates: the largest rectangle of the
 * viewport's aspect inscribed in the terminal's editor pane, centred in it,
 * on the screen's front face. Corners bottom-left, bottom-right, top-right,
 * top-left in the hinge frame.
 */
export function paneCorners(viewport: Viewport, out: Vector3[] = scratch.corners): { corners: Vector3[]; width: number; height: number } {
  const S = BODY.screen, L = BODY.lid;
  const rect = editorPaneRect();
  const paneW = (rect.u1 - rect.u0) * S.width;
  const paneH = (rect.v1 - rect.v0) * S.height;
  const aspect = viewport.width / Math.max(1, viewport.height);
  let width: number, height: number;
  if (paneW / paneH > aspect) {
    height = paneH;
    width = height * aspect;
  } else {
    width = paneW;
    height = width / aspect;
  }
  const cu = (rect.u0 + rect.u1) / 2, cv = 1 - (rect.v0 + rect.v1) / 2;
  const cx = -S.width / 2 + cu * S.width;
  const cy = L.height - S.top - S.height + cv * S.height;
  const z = L.thickness / 2 + 0.0012;
  out[0].set(cx - width / 2, cy - height / 2, z);
  out[1].set(cx + width / 2, cy - height / 2, z);
  out[2].set(cx + width / 2, cy + height / 2, z);
  out[3].set(cx - width / 2, cy + height / 2, z);
  return { corners: out, width, height };
}

function laptopMatrix(frame: IntroFrame, out: Matrix4): Matrix4 {
  return out.compose(frame.laptop.position, scratch.q.setFromEuler(frame.laptop.rotation), scratch.one);
}

function hingeMatrix(frame: IntroFrame, out: Matrix4): Matrix4 {
  const h = frame.laptop.hinge;
  return out.compose(scratch.p.set(0, h.y, h.z), scratch.q.setFromEuler(scratch.e.set(-(frame.laptop.openAngle - 90) * DEG, 0, 0)), scratch.one);
}

/**
 * The frame for a progress: camera, laptop, and the pane opening.
 *
 * 0 to 0.24: suspension and release. The closed machine hangs in open space;
 * the camera orbits from its oblique rest view toward the front while the
 * machine rolls a little away and recedes, the camera following at a lag.
 * The reader's own drag turn is honoured here and fades.
 * 0.24 to 0.72: acceleration and the dimensional reveal. The laptop falls
 * hard ahead of the camera through the structural families; the field of
 * view widens a little and settles; the hinge opens from 0.58.
 * 0.72 to 0.84: the camera blends to a position square to the editor pane
 * and settles, with the open machine readable in front of the arrival field.
 * 0.84 to 1: the camera closes on the pane along its normal until the pane
 * fills the viewport exactly, where the page takes over; the machine keeps
 * drifting down so the structure continues to move in depth.
 */
export function evaluateIntro(progress: number, viewport: Viewport, input: IntroInput = {}, out: IntroFrame = freshFrame()): IntroFrame {
  const p = clamp01(progress);
  const profile = profileFor(viewport);
  const aspect = viewport.width / Math.max(1, viewport.height);
  const reveal = clamp01(input.reveal ?? 1);
  out.progress = p;
  out.stage = stageFor(p);
  out.speed = travelSpeed(p);
  out.streaks = streakIntensity(p);
  out.camera.fov = profile.fov + fovBoost(p);

  // Laptop.
  const pos = spline(LAPTOP_POSITION, p, scratch.v);
  out.laptop.position.set(pos[0], pos[1], pos[2]);
  const rot = spline(LAPTOP_ROTATION, p, scratch.v);
  // The reader's drag is unbounded at rest; as the fall begins it hands off through the equivalent
  // orientation, so a two-turn drag unwinds by at most half a turn along the shortest rotation.
  const hold = 1 - smoothstep(0, RELEASE_END, p);
  out.laptop.rotation.set((rot[0] + clampPitch(input.pitch ?? 0) * hold) * DEG, (rot[1] + wrapDegrees(input.yaw ?? 0) * hold) * DEG, rot[2] * DEG);
  out.laptop.openAngle = openAngleFor(p);
  out.laptop.hinge = hingeOffsets(out.laptop.openAngle);

  // The following camera: the orbit and release (the camera follows at a lag, so the machine visibly recedes), then the authored offsets.
  const distance = restDistance(viewport, profile) * (1 + 0.14 * (1 - reveal));
  const orbit = smoothstep(0, RELEASE_END, p);
  const azimuth = profile.restAzimuth + (profile.orbitAzimuth - profile.restAzimuth) * orbit;
  const elevation = profile.restElevation + (profile.orbitElevation - profile.restElevation) * orbit;
  const orbitOffset = direction(azimuth, elevation, scratch.dir).multiplyScalar(distance * (1 + 0.6 * orbit));
  CAMERA_OFFSET[0].v[0] = orbitOffset.x;
  CAMERA_OFFSET[0].v[1] = orbitOffset.y;
  CAMERA_OFFSET[0].v[2] = orbitOffset.z;
  const offset = p <= RELEASE_END ? [orbitOffset.x, orbitOffset.y, orbitOffset.z] : spline(CAMERA_OFFSET, p, scratch.v);
  const followPosition = scratch.followPosition.set(out.laptop.position.x + offset[0], out.laptop.position.y + offset[1], out.laptop.position.z + offset[2]);
  // At rest the camera aims a little under the machine so it sits above the viewport's centre, clear of the name.
  const followTarget = scratch.target.copy(out.laptop.position);
  followTarget.x += profile.restAim[0] * (1 - orbit);
  followTarget.y -= profile.restAim[1] * (1 - orbit);
  const roll = spline(CAMERA_ROLL, p, scratch.v)[0];
  const followQuaternion = orient(followPosition, followTarget, scratch.up.set(0, 1, 0), roll, scratch.qFollow);

  // The square camera: on the pane's normal, far enough that the pane fills the chosen share of the width.
  const square = smoothstep(SQUARE_START, SQUARE_END, p);
  const lidToWorld = laptopMatrix(out, scratch.lid).multiply(hingeMatrix(out, scratch.hinge));
  const pane = paneCorners(viewport);
  const centre = scratch.centre.set(0, 0, 0);
  for (const c of pane.corners) centre.addScaledVector(c, 0.25);
  centre.applyMatrix4(lidToWorld);
  const normal = scratch.normal.set(0, 0, 1).transformDirection(lidToWorld);
  const lidUp = scratch.lidUp.set(0, 1, 0).transformDirection(lidToWorld);
  const fill = paneFill(p, profile);
  const squareDistance = pane.width / (2 * Math.tan((out.camera.fov * DEG) / 2) * aspect * fill);
  const squarePosition = scratch.squarePosition.copy(centre).addScaledVector(normal, squareDistance);
  const squareQuaternion = orient(squarePosition, centre, lidUp, 0, scratch.q);

  out.camera.position.lerpVectors(followPosition, squarePosition, square);
  out.camera.quaternion.slerpQuaternions(followQuaternion, squareQuaternion, square);

  // The pane opening, projected through this camera.
  if (p >= PANE_START) {
    if (p >= 0.9995) {
      out.pane = { left: 0, top: 0, width: 1, height: 1 };
    } else {
      const view = scratch.view.compose(out.camera.position, out.camera.quaternion, scratch.one).invert();
      const proj = projection(out.camera.fov, aspect, scratch.proj);
      let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
      for (const c of pane.corners) {
        const s = scratch.p.copy(c).applyMatrix4(lidToWorld).applyMatrix4(view).applyMatrix4(proj);
        const x = 0.5 + s.x / 2, y = 0.5 - s.y / 2;
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
      out.pane = { left, top, width: right - left, height: bottom - top };
    }
  } else {
    out.pane = null;
  }
  return out;
}

/**
 * The viewport region (fractions) the closed machine can occupy at rest
 * through any drag turn and tilt: the union of its projected silhouettes,
 * padded. This is the drag control's surface.
 */
export function restBounds(viewport: Viewport, pad = 0.015): Bounds {
  const bounds: Bounds = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  const frame = freshFrame();
  const aspect = viewport.width / Math.max(1, viewport.height);
  const proj = projection(profileFor(viewport).fov, aspect, new Matrix4());
  const view = new Matrix4();
  const laptop = new Matrix4();
  const point = new Vector3();
  for (let yaw = 0; yaw < 360; yaw += 15) {
    for (const pitch of [-12, 0, 12]) {
      evaluateIntro(0, viewport, { yaw, pitch }, frame);
      view.compose(frame.camera.position, frame.camera.quaternion, point.set(1, 1, 1)).invert();
      laptopMatrix(frame, laptop);
      for (const corner of CLOSED_CORNERS) {
        const s = point.copy(corner).applyMatrix4(laptop).applyMatrix4(view).applyMatrix4(proj);
        const x = 0.5 + s.x / 2, y = 0.5 - s.y / 2;
        bounds.left = Math.min(bounds.left, x);
        bounds.right = Math.max(bounds.right, x);
        bounds.top = Math.min(bounds.top, y);
        bounds.bottom = Math.max(bounds.bottom, y);
      }
    }
  }
  bounds.left = Math.max(0, bounds.left - pad);
  bounds.right = Math.min(1, bounds.right + pad);
  bounds.top = Math.max(0, bounds.top - pad);
  bounds.bottom = Math.min(1, bounds.bottom + pad);
  return bounds;
}

// --- the poster ---------------------------------------------------------------------

export interface PosterPolygon {
  /** Screen-fraction points, in order. */
  points: Array<[number, number]>;
  /** 0 dark to 1 lit, after the key light and the fog. */
  shade: number;
  depth: number;
}

export interface PosterFrame extends CameraFrame {
  /** The shaft's members in front of the camera, far to near, as flat-shaded polygons. */
  structure: PosterPolygon[];
}

const POSTER_KEY = new Vector3(8, 40, 18).normalize();
const POSTER_MEMBERS: Member[] = buildMembers();
const BOX_CORNERS: Array<[number, number, number]> = [
  [-0.5, -0.5, -0.5],
  [0.5, -0.5, -0.5],
  [0.5, 0.5, -0.5],
  [-0.5, 0.5, -0.5],
  [-0.5, -0.5, 0.5],
  [0.5, -0.5, 0.5],
  [0.5, 0.5, 0.5],
  [-0.5, 0.5, 0.5],
];
/** Each face as four corner indices, counterclockwise about its outward normal, with that normal. */
const BOX_FACES: Array<{ corners: [number, number, number, number]; normal: [number, number, number] }> = [
  { corners: [4, 5, 6, 7], normal: [0, 0, 1] },
  { corners: [1, 0, 3, 2], normal: [0, 0, -1] },
  { corners: [5, 1, 2, 6], normal: [1, 0, 0] },
  { corners: [0, 4, 7, 3], normal: [-1, 0, 0] },
  { corners: [7, 6, 2, 3], normal: [0, 1, 0] },
  { corners: [0, 1, 5, 4], normal: [0, -1, 0] },
];

/**
 * The rest frame for the static poster: the laptop group and hinge in
 * camera space, the field of view, and the shaft members the camera sees,
 * flat-shaded by the scene's key direction and dimmed by the same fog, so
 * the poster is the scene's own first frame drawn without WebGL.
 */
export function posterFrame(viewport: Viewport, input: IntroInput = {}): PosterFrame {
  const frame = evaluateIntro(0, viewport, { ...input, reveal: 1 }, freshFrame());
  const view = new Matrix4().compose(frame.camera.position, frame.camera.quaternion, new Vector3(1, 1, 1)).invert();
  const laptop = new Matrix4().compose(frame.laptop.position, new Quaternion().setFromEuler(frame.laptop.rotation), new Vector3(1, 1, 1));
  const hinge = new Matrix4().compose(new Vector3(0, frame.laptop.hinge.y, frame.laptop.hinge.z), new Quaternion().setFromEuler(new Euler(-(frame.laptop.openAngle - 90) * DEG, 0, 0)), new Vector3(1, 1, 1));
  const group = new Matrix4().multiplyMatrices(view, laptop);
  const lid = new Matrix4().multiplyMatrices(group, hinge);
  const aspect = viewport.width / Math.max(1, viewport.height);
  const proj = projection(frame.camera.fov, aspect, new Matrix4());

  const structure: PosterPolygon[] = [];
  const world = new Matrix4();
  const q = new Quaternion();
  const euler = new Euler();
  const corner = new Vector3();
  const normal = new Vector3();
  const cameraSpace: Vector3[] = BOX_CORNERS.map(() => new Vector3());
  for (const member of POSTER_MEMBERS) {
    q.setFromEuler(euler.set(member.rotation[0], member.rotation[1], member.rotation[2]));
    world.compose(new Vector3(...member.position), q, new Vector3(...member.size));
    // Camera space for every corner; a member with any corner at or behind the near plane is left out.
    let behind = false;
    let nearest = Infinity;
    BOX_CORNERS.forEach((c, i) => {
      cameraSpace[i].set(c[0], c[1], c[2]).applyMatrix4(world).applyMatrix4(view);
      if (cameraSpace[i].z > -NEAR * 4) behind = true;
      nearest = Math.min(nearest, -cameraSpace[i].z);
    });
    if (behind || nearest > 160) continue;
    for (const face of BOX_FACES) {
      normal.set(face.normal[0], face.normal[1], face.normal[2]).transformDirection(world);
      // Back-face: the face's centre to the camera against its normal.
      corner.set(0, 0, 0);
      for (const i of face.corners) corner.add(cameraSpace[i]);
      corner.multiplyScalar(0.25);
      const toCamera = corner.clone().applyMatrix4(new Matrix4().copy(view).invert()).sub(frame.camera.position).normalize();
      if (normal.dot(toCamera) >= 0) continue;
      const depth = -corner.z;
      const lit = Math.max(0, normal.dot(POSTER_KEY));
      const fog = Math.exp(-FOG_DENSITY * depth);
      const finish = member.finish ? 0.5 : 0.09;
      const shade = Math.min(1, (finish + lit * (member.finish ? 0.42 : 0.22)) * fog);
      const points = face.corners.map((i) => {
        const s = cameraSpace[i].clone().applyMatrix4(proj);
        return [0.5 + s.x / 2, 0.5 - s.y / 2] as [number, number];
      });
      structure.push({ points, shade, depth });
    }
  }
  structure.sort((a, b) => b.depth - a.depth);
  return { group: Float64Array.from(group.elements), lid: Float64Array.from(lid.elements), fov: frame.camera.fov, structure };
}
