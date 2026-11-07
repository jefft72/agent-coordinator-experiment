/**
 * Pure geometry for the opening artwork: one open silver 14-inch MacBook
 * Pro (2021, M1 Pro era) with its terminal facing the viewer and a
 * sticker-covered lid behind. Everything here is deterministic plain math
 * shared by the WebGL scene, the SVG poster, and the unit tests: the body's
 * dimensions, the keyboard layout, the hinge hierarchy, the rest and
 * sticker-facing poses, and the camera projection.
 *
 * Units are 100 mm. The laptop's own frame has x to the right across the
 * keyboard, y up, and z toward the front edge, with the origin at the centre
 * of the keyboard deck's top surface. The lid hangs from a hinge group at
 * the back edge of the deck; in the hinge frame the lid rises along +y with
 * its screen facing +z, and the hinge's rotation about x opens it.
 */

export type Vec2 = [number, number];
export type Vec3 = [number, number, number];

const DEG = Math.PI / 180;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

// --- the body ------------------------------------------------------------------

/**
 * The 14-inch 2021 MacBook Pro: 312.6 x 221.2 mm and 15.5 mm thick when
 * closed, a 302.7 x 196.5 mm panel behind a black bezel with a notch. The
 * closed thickness is shared out between the base, the thin display
 * housing, and the clearance between them when shut.
 */
const CLOSED = 0.155;
const LID_THICKNESS = 0.04;
const CLEARANCE = 0.003;

export const BODY = {
  width: 3.126,
  depth: 2.212,
  closed: CLOSED,
  /** The base alone: the closed thickness less the lid and the gap. */
  height: CLOSED - LID_THICKNESS - CLEARANCE,
  /** Plan corner radius and the small rolled edge, both on the base and the lid. */
  planRadius: 0.1,
  edgeRadius: 0.024,
  lid: { height: 2.212, thickness: LID_THICKNESS, clearance: CLEARANCE, planRadius: 0.1, edgeRadius: 0.012, rim: 0.02 },
  /** The hinge axis: this far in from the back edge and above the deck. */
  hinge: { setback: 0.09, lift: 0.004, radius: 0.036, length: 2.72 },
  /** Opening angle between the deck and the lid, in degrees. */
  openAngle: 110,
  screen: { width: 3.027, height: 1.965, top: 0.07 },
  notch: { width: 0.4, height: 0.092, radius: 0.034 },
  keyboard: { pitch: 0.182, gap: 0.025, keyHeight: 0.011, wellDepth: 0.013, wellPad: 0.025, back: 0.16 },
  trackpad: { width: 1.3, depth: 0.82, front: 0.07 },
  speaker: { width: 0.14 },
} as const;

export function screenAspect(): number {
  return BODY.screen.width / BODY.screen.height;
}

// --- the keyboard --------------------------------------------------------------

export type KeyKind = 'glyph' | 'word' | 'arrow' | 'blank';

export interface Key {
  /** Centre on the deck, in the laptop frame (x right, z toward the front). */
  x: number;
  z: number;
  /** Cap size across and front-to-back. */
  w: number;
  d: number;
  /** The restrained legend: one glyph, a lowercase modifier word, an arrow direction, or nothing. */
  label: string;
  kind: KeyKind;
}

interface KeySpec {
  w: number;
  label: string;
  kind?: KeyKind;
  half?: 'top' | 'bottom';
}

const glyphs = (chars: string): KeySpec[] => [...chars].map((label) => ({ w: 1, label }));
const word = (w: number, label: string): KeySpec => ({ w, label, kind: 'word' });

/** Each row from the back: the US layout of the 2021 machine, with its full-height function row and inverted-T arrows. */
const ROWS: KeySpec[][] = [
  [word(1.5, 'esc'), ...Array.from({ length: 12 }, (_, i) => word(1, `F${i + 1}`)), { w: 1, label: '', kind: 'blank' }],
  [...glyphs('`1234567890-='), word(1.5, 'delete')],
  [word(1.5, 'tab'), ...glyphs('QWERTYUIOP[]\\')],
  [word(1.75, 'caps lock'), ...glyphs("ASDFGHJKL;'"), word(1.75, 'return')],
  [word(2.25, 'shift'), ...glyphs('ZXCVBNM,./'), word(2.25, 'shift')],
  [
    word(1, 'fn'),
    word(1, 'control'),
    word(1, 'option'),
    word(1.25, 'command'),
    { w: 5, label: '', kind: 'blank' },
    word(1.25, 'command'),
    word(1, 'option'),
    { w: 1, label: 'left', kind: 'arrow', half: 'bottom' },
    { w: 1, label: 'up', kind: 'arrow', half: 'top' },
    { w: 1, label: 'down', kind: 'arrow', half: 'bottom' },
    { w: 1, label: 'right', kind: 'arrow', half: 'bottom' },
  ],
];

/** Width of the widest row in key units; every row is laid out from the same left edge. */
export const ROW_UNITS = 14.5;

/** The keyboard well: a rounded recess in the deck that holds every key with a small margin. */
export function keyboardWell(): { x: number; z: number; width: number; depth: number } {
  const { pitch, wellPad, back } = BODY.keyboard;
  const width = ROW_UNITS * pitch + 2 * wellPad;
  const depth = ROWS.length * pitch + 2 * wellPad;
  return { x: 0, z: -BODY.depth / 2 + back + depth / 2, width, depth };
}

/** Every keycap of the six-row keyboard, laid out from the back row forward. */
export function keyLayout(): Key[] {
  const { pitch, gap } = BODY.keyboard;
  const well = keyboardWell();
  const left = -(ROW_UNITS * pitch) / 2;
  const backZ = well.z - well.depth / 2 + BODY.keyboard.wellPad;
  const keys: Key[] = [];
  ROWS.forEach((row, r) => {
    let cursor = left;
    for (const spec of row) {
      const w = spec.w * pitch - gap;
      const d = spec.half ? (pitch - gap) / 2 - gap / 2 : pitch - gap;
      const zCentre = backZ + r * pitch + pitch / 2;
      const shift = (pitch - gap) / 4 + gap / 4;
      const z = spec.half === 'top' ? zCentre - shift : spec.half === 'bottom' ? zCentre + shift : zCentre;
      keys.push({ x: cursor + (spec.w * pitch) / 2, z, w, d, label: spec.label, kind: spec.kind ?? 'glyph' });
      // The up arrow shares its column with the down arrow that follows it, so the cursor holds.
      if (spec.half !== 'top') cursor += spec.w * pitch;
    }
  });
  return keys;
}

/** The trackpad, centred under the keyboard with its front edge near the deck's front. */
export function trackpad(): { x: number; z: number; width: number; depth: number } {
  const { width, depth, front } = BODY.trackpad;
  return { x: 0, z: BODY.depth / 2 - front - depth / 2, width, depth };
}

/** The two speaker grilles flanking the keyboard well. */
export function speakers(): Array<{ x: number; z: number; width: number; depth: number }> {
  const well = keyboardWell();
  const width = BODY.speaker.width;
  const x = well.width / 2 + 0.03 + width / 2;
  return [
    { x: -x, z: well.z, width, depth: well.depth - 0.04 },
    { x, z: well.z, width, depth: well.depth - 0.04 },
  ];
}

// --- layout and poses ---------------------------------------------------------

export interface Pose {
  position: Vec3;
  /** Euler angles in radians, applied in three's default XYZ order. */
  rotation: Vec3;
  scale: number;
}

export interface Layout {
  fov: number;
  distance: number;
  /** Screen position of the laptop's centre, 0..1 from the left and from the top. */
  centre: Vec2;
  shortShift: number;
  scale: number;
  /** Rest orientation in degrees (pitch, yaw, roll): a front three-quarter view looking down at the deck. */
  rest: Vec3;
  /** The sticker-facing orientation at the end of the orbit, and its extra lift. */
  stickers: Vec3;
  stickersLift: number;
  /** Sideways travel at the far end of the orbit, so the turned machine stays centred in its region. */
  stickersShift: number;
  /** Sideways travel and shrink at the middle of the orbit, where the swung-out lid would otherwise reach the viewport's edge. */
  orbitSwing: number;
  orbitShrink: number;
  foldPitch: number;
  foldYaw: number;
  foldTravel: Vec2;
  revealApproach: number;
  revealPitch: number;
}

export const DESKTOP: Layout = {
  fov: 32,
  distance: 8.6,
  centre: [0.705, 0.54],
  shortShift: 0,
  scale: 0.86,
  rest: [21, -32, 0],
  stickers: [9, 149, 0],
  stickersLift: 0.1,
  stickersShift: 0.35,
  orbitSwing: -0.8,
  orbitShrink: 0.05,
  foldPitch: -4,
  foldYaw: 18,
  foldTravel: [1.0, 1.2],
  revealApproach: 1.4,
  revealPitch: 6,
};

export const COMPACT: Layout = {
  fov: 40,
  distance: 8.6,
  centre: [0.5, 0.69],
  shortShift: 0.0004,
  scale: 0.56,
  rest: [20, -28, 0],
  stickers: [9, 151, 0],
  stickersLift: 0.08,
  stickersShift: 0.3,
  orbitSwing: -0.12,
  orbitShrink: 0.16,
  foldPitch: -4,
  foldYaw: 14,
  foldTravel: [0.8, 1.0],
  revealApproach: 1.1,
  revealPitch: 5,
};

export interface Viewport {
  width: number;
  height: number;
}

export const SHORT_VIEWPORT = 760;

export function screenCentre(layout: Layout, viewport: Viewport, out: Vec2 = [0, 0]): Vec2 {
  const short = Math.max(0, SHORT_VIEWPORT - viewport.height);
  out[0] = layout.centre[0];
  out[1] = layout.centre[1] + short * layout.shortShift;
  return out;
}

export function layoutFor(compact: boolean): Layout {
  return compact ? COMPACT : DESKTOP;
}

/** The orbit between the two views: long enough to read as deliberate, short enough to never feel like a spin. */
export const VIEW_ORBIT_MS = 950;

/** User Timing measure of the scene's one-time asset build (geometry, atlases, first terminal frame); the browser tests bound it. */
export const ASSETS_MEASURE = 'jt:laptop-assets';

export interface PoseParams {
  /** 0 = loader entrance, 1 = settled. */
  reveal: number;
  /** 0 = rest, 1 = turned and carried away as the first chapter covers the opening. */
  fold: number;
  /** 0 = screen facing the viewer, 1 = stickers facing the viewer. */
  view: number;
  pointerX?: number;
  pointerY?: number;
}

function freshPose(): Pose {
  return { position: [0, 0, 0], rotation: [0, 0, 0], scale: 1 };
}

const scratchCentre: Vec2 = [0, 0];

/** Shortest-way interpolation between two yaws in degrees. */
function mixAngle(a: number, b: number, t: number): number {
  let delta = ((b - a) % 360) + 360;
  delta %= 360;
  if (delta > 180) delta -= 360;
  return a + delta * t;
}

/**
 * Pose of the whole laptop in camera space: the camera sits at the origin
 * looking down -z, so a point at depth `distance` projects to the layout's
 * screen centre. The view orbit turns the whole object about its vertical
 * axis from the rest yaw to the sticker yaw the long way round the front
 * three-quarter, lifting it a little at the far end so the lid reads
 * squarely and easing it sideways through the middle so the swung-out lid
 * stays inside the viewport; the fold and the pointer add their own small
 * turns on top.
 */
export function groupPose(layout: Layout, viewport: Viewport, params: PoseParams, out: Pose = freshPose()): Pose {
  const reveal = easeInOutCubic(params.reveal);
  const fold = easeInOutCubic(params.fold);
  const view = clamp01(params.view);
  const distance = layout.distance - (1 - reveal) * layout.revealApproach;
  const halfHeight = Math.tan((layout.fov * DEG) / 2) * distance;
  const aspect = viewport.width / Math.max(1, viewport.height);
  const centre = screenCentre(layout, viewport, scratchCentre);
  out.position[0] =
    (centre[0] - 0.5) * 2 * halfHeight * aspect + layout.foldTravel[0] * fold + layout.stickersShift * view + layout.orbitSwing * Math.sin(Math.PI * view);
  out.position[1] = (0.5 - centre[1]) * 2 * halfHeight + layout.foldTravel[1] * fold + layout.stickersLift * view;
  out.position[2] = -distance;
  const pointerX = params.pointerX ?? 0;
  const pointerY = params.pointerY ?? 0;
  const pitch = layout.rest[0] + (layout.stickers[0] - layout.rest[0]) * view;
  const yaw = mixAngle(layout.rest[1], layout.stickers[1], view);
  out.rotation[0] = (pitch + layout.revealPitch * (1 - reveal) + layout.foldPitch * fold - pointerY * 2.5) * DEG;
  out.rotation[1] = (yaw + layout.foldYaw * fold + pointerX * 3.5) * DEG;
  out.rotation[2] = layout.rest[2] * DEG;
  out.scale = layout.scale * (1 - layout.orbitShrink * Math.sin(Math.PI * view));
  return out;
}

/** The hinge group's pose in the laptop frame: at the back of the deck, turned open about x. */
export function hingePose(out: Pose = freshPose()): Pose {
  out.position[0] = 0;
  out.position[1] = BODY.hinge.lift;
  out.position[2] = -BODY.depth / 2 + BODY.hinge.setback;
  out.rotation[0] = -(BODY.openAngle - 90) * DEG;
  out.rotation[1] = 0;
  out.rotation[2] = 0;
  out.scale = 1;
  return out;
}

// --- transforms and projection ------------------------------------------------

/** Column-major 4x4 matrix, as three.js stores it. */
export type Mat4 = Float64Array;

export function poseMatrix(pose: Pose, out: Mat4 = new Float64Array(16)): Mat4 {
  const [a, b, c] = pose.rotation;
  const ca = Math.cos(a), sa = Math.sin(a);
  const cb = Math.cos(b), sb = Math.sin(b);
  const cc = Math.cos(c), sc = Math.sin(c);
  const s = pose.scale;
  const ae = ca * cc, af = ca * sc, be = sa * cc, bf = sa * sc;
  out[0] = cb * cc * s;
  out[4] = -cb * sc * s;
  out[8] = sb * s;
  out[1] = (af + be * sb) * s;
  out[5] = (ae - bf * sb) * s;
  out[9] = -sa * cb * s;
  out[2] = (bf - ae * sb) * s;
  out[6] = (be + af * sb) * s;
  out[10] = ca * cb * s;
  out[3] = 0;
  out[7] = 0;
  out[11] = 0;
  out[12] = pose.position[0];
  out[13] = pose.position[1];
  out[14] = pose.position[2];
  out[15] = 1;
  return out;
}

export function multiplyMatrices(a: Mat4, b: Mat4, out: Mat4 = new Float64Array(16)): Mat4 {
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      out[col * 4 + row] = a[row] * b[col * 4] + a[4 + row] * b[col * 4 + 1] + a[8 + row] * b[col * 4 + 2] + a[12 + row] * b[col * 4 + 3];
    }
  }
  return out;
}

export function transformPoint(m: Mat4, p: Vec3, out: Vec3 = [0, 0, 0]): Vec3 {
  const x = p[0], y = p[1], z = p[2];
  out[0] = m[0] * x + m[4] * y + m[8] * z + m[12];
  out[1] = m[1] * x + m[5] * y + m[9] * z + m[13];
  out[2] = m[2] * x + m[6] * y + m[10] * z + m[14];
  return out;
}

/** Transforms a direction (no translation). */
export function transformDirection(m: Mat4, d: Vec3, out: Vec3 = [0, 0, 0]): Vec3 {
  const x = d[0], y = d[1], z = d[2];
  out[0] = m[0] * x + m[4] * y + m[8] * z;
  out[1] = m[1] * x + m[5] * y + m[9] * z;
  out[2] = m[2] * x + m[6] * y + m[10] * z;
  return out;
}

export interface ScreenPoint {
  x: number;
  y: number;
  depth: number;
}

export function project(point: Vec3, fov: number, aspect: number, out: ScreenPoint = { x: 0, y: 0, depth: 0 }): ScreenPoint {
  const depth = -point[2];
  const safe = Math.abs(depth) < 1e-6 ? 1e-6 : depth;
  const tanHalf = Math.tan((fov * DEG) / 2);
  out.x = 0.5 + (0.5 * point[0]) / safe / (tanHalf * aspect);
  out.y = 0.5 - (0.5 * point[1]) / safe / tanHalf;
  out.depth = depth;
  return out;
}

/** World (camera-space) matrix of the laptop group. */
export function laptopMatrix(layout: Layout, viewport: Viewport, params: PoseParams, out: Mat4 = new Float64Array(16)): Mat4 {
  return poseMatrix(groupPose(layout, viewport, params), out);
}

/** World matrix of the hinge frame, in which the lid stands. */
export function lidMatrix(layout: Layout, viewport: Viewport, params: PoseParams, out: Mat4 = new Float64Array(16)): Mat4 {
  return multiplyMatrices(laptopMatrix(layout, viewport, params), poseMatrix(hingePose()), out);
}

// --- faces for the poster and the tests ----------------------------------------

export type FacePart = 'base' | 'lid' | 'screen' | 'deck' | 'keys' | 'trackpad' | 'stickers';

export interface Face {
  part: FacePart;
  /** Which face of its part: used by the poster for its gradient, and by the tests. */
  name: string;
  /** Closed polygon in screen fractions, in order. */
  points: ScreenPoint[];
  /** Mean depth, for painter's ordering. */
  depth: number;
  /** True when the polygon winds clockwise on screen, which for an outward face means it faces the camera. */
  facing: boolean;
  /** The sticker index, for sticker faces. */
  index?: number;
}

/** A rounded rectangle as a closed polyline in the plane, centred at (cx, cy), with `n` points per corner. */
export function roundedRect(cx: number, cy: number, w: number, h: number, r: number, n = 4): Vec2[] {
  const points: Vec2[] = [];
  const rr = Math.min(r, w / 2, h / 2);
  const corners: Array<[number, number, number]> = [
    [cx + w / 2 - rr, cy + h / 2 - rr, 0],
    [cx - w / 2 + rr, cy + h / 2 - rr, 90],
    [cx - w / 2 + rr, cy - h / 2 + rr, 180],
    [cx + w / 2 - rr, cy - h / 2 + rr, 270],
  ];
  for (const [x, y, start] of corners) {
    for (let i = 0; i <= n; i++) {
      const a = (start + (90 * i) / n) * DEG;
      points.push([x + rr * Math.cos(a), y + rr * Math.sin(a)]);
    }
  }
  return points;
}

function signedArea(points: ScreenPoint[]): number {
  let sum = 0;
  for (let i = 0, n = points.length; i < n; i++) {
    const a = points[i], b = points[(i + 1) % n];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

function face(part: FacePart, name: string, matrix: Mat4, local: Vec3[], fov: number, aspect: number, index?: number): Face {
  const q: Vec3 = [0, 0, 0];
  const points = local.map((p) => project(transformPoint(matrix, p, q), fov, aspect));
  const depth = points.reduce((sum, p) => sum + p.depth, 0) / points.length;
  // Screen y points down, so a face wound counterclockwise about its outward normal projects with negative signed area.
  const f: Face = { part, name, points, depth, facing: signedArea(points) < 0 };
  if (index !== undefined) f.index = index;
  return f;
}

/** The six faces of a slab whose plan is a rounded rectangle in the given plane. */
function slabFaces(
  part: FacePart,
  matrix: Mat4,
  fov: number,
  aspect: number,
  /** Maps plan coordinates (u across, v along the plan) and the thickness coordinate to the local frame. */
  map: (u: number, v: number, t: number) => Vec3,
  width: number,
  length: number,
  thickness: number,
  radius: number,
): Face[] {
  const plan = roundedRect(0, 0, width, length, radius, 3);
  const top = plan.map(([u, v]) => map(u, v, thickness / 2));
  const bottom = plan.map(([u, v]) => map(u, v, -thickness / 2)).reverse();
  const faces: Face[] = [face(part, 'top', matrix, top, fov, aspect), face(part, 'bottom', matrix, bottom, fov, aspect)];
  // Side band as one quad per plan edge.
  for (let i = 0; i < plan.length; i++) {
    const a = plan[i], b = plan[(i + 1) % plan.length];
    const quad: Vec3[] = [map(a[0], a[1], thickness / 2), map(a[0], a[1], -thickness / 2), map(b[0], b[1], -thickness / 2), map(b[0], b[1], thickness / 2)];
    faces.push(face(part, `side${i}`, matrix, quad, fov, aspect));
  }
  return faces;
}

export interface StickerFootprint {
  /** Centre and size on the lid's back, in lid units with the origin at the lid's centre, x to the viewer's right when seen from behind. */
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  footprint: 'rect' | 'ellipse';
}

/** A sticker's outline on the lid's back as a closed polyline in lid-back coordinates. */
export function stickerOutline(s: StickerFootprint, n = 16): Vec2[] {
  const points: Vec2[] = [];
  const c = Math.cos(s.rotation * DEG), si = Math.sin(s.rotation * DEG);
  const place = (u: number, v: number): Vec2 => [s.x + u * c - v * si, s.y + u * si + v * c];
  if (s.footprint === 'ellipse') {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      points.push(place((s.w / 2) * Math.cos(a), (s.h / 2) * Math.sin(a)));
    }
  } else {
    for (const [u, v] of roundedRect(0, 0, s.w, s.h, Math.min(s.w, s.h) * 0.18, 3)) points.push(place(u, v));
  }
  return points;
}

/**
 * Every face of the laptop projected through the camera for the given pose:
 * the base slab, the keyboard well, the keys, the trackpad, the lid slab,
 * the screen, and the stickers on the lid's back. Sorted far to near so the
 * poster can paint them in order.
 */
export function projectedFaces(layout: Layout, viewport: Viewport, params: PoseParams, stickers: readonly StickerFootprint[] = []): Face[] {
  const fov = layout.fov;
  const aspect = viewport.width / viewport.height;
  const group = laptopMatrix(layout, viewport, params);
  const lid = lidMatrix(layout, viewport, params);
  const faces: Face[] = [];

  // Base: plan in xz, thickness along y, top at y = 0; the plan's v runs toward the back so the top face winds outward.
  faces.push(...slabFaces('base', group, fov, aspect, (u, v, t) => [u, t - BODY.height / 2, -v], BODY.width, BODY.depth, BODY.height, BODY.planRadius));

  // Deck details, a hair above the deck plane.
  const well = keyboardWell();
  faces.push(face('deck', 'well', group, roundedRect(well.x, well.z, well.width, well.depth, 0.03, 2).map(([u, v]) => [u, 0.0005, v] as Vec3).reverse(), fov, aspect));
  const pad = trackpad();
  faces.push(face('trackpad', 'glass', group, roundedRect(pad.x, pad.z, pad.width, pad.depth, 0.03, 2).map(([u, v]) => [u, 0.0005, v] as Vec3).reverse(), fov, aspect));
  keyLayout().forEach((key, i) => {
    const y = -BODY.keyboard.wellDepth + BODY.keyboard.keyHeight;
    const quad: Vec3[] = [
      [key.x - key.w / 2, y, key.z - key.d / 2],
      [key.x - key.w / 2, y, key.z + key.d / 2],
      [key.x + key.w / 2, y, key.z + key.d / 2],
      [key.x + key.w / 2, y, key.z - key.d / 2],
    ];
    faces.push(face('keys', `key${i}`, group, quad, fov, aspect, i));
  });

  // Lid: plan in xy (rising from the hinge), thickness along z, screen face toward +z.
  const L = BODY.lid;
  faces.push(...slabFaces('lid', lid, fov, aspect, (u, v, t) => [u, v + L.height / 2, t], BODY.width, L.height, L.thickness, L.planRadius));
  const S = BODY.screen;
  const screenCentreY = L.height - S.top - S.height / 2;
  const front = L.thickness / 2 + 0.001;
  faces.push(
    face(
      'screen',
      'panel',
      lid,
      [
        [-S.width / 2, screenCentreY - S.height / 2, front],
        [S.width / 2, screenCentreY - S.height / 2, front],
        [S.width / 2, screenCentreY + S.height / 2, front],
        [-S.width / 2, screenCentreY + S.height / 2, front],
      ],
      fov,
      aspect,
    ),
  );
  // Stickers on the back: lid-back x runs against the laptop's x, since they are seen from behind.
  const back = -L.thickness / 2 - 0.001;
  stickers.forEach((s, i) => {
    const outline = stickerOutline(s).map(([u, v]) => [-u, v + L.height / 2, back] as Vec3);
    faces.push(face('stickers', `sticker${i}`, lid, outline, fov, aspect, i));
  });

  // Painter's order, far to near, with each slab's surface details pinned just after their own slab face: the
  // deck's well, trackpad, and keys follow the base's top; the screen follows the lid's front; the stickers
  // follow the lid's back in their own order, later ones on top, as the atlas paints them.
  const depthOf = (part: FacePart, name: string) => faces.find((f) => f.part === part && f.name === name)?.depth ?? 0;
  const baseTop = depthOf('base', 'top'), lidFront = depthOf('lid', 'top'), lidBack = depthOf('lid', 'bottom');
  const order = (f: Face): number => {
    switch (f.part) {
      case 'deck':
      case 'trackpad':
        return baseTop - 1e-3;
      case 'keys':
        return baseTop - 2e-3;
      case 'screen':
        return lidFront - 1e-3;
      case 'stickers':
        return lidBack - 1e-3 - (f.index ?? 0) * 1e-6;
      default:
        return f.depth;
    }
  };
  faces.sort((a, b) => order(b) - order(a));
  return faces;
}

export interface Bounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Projected screen bounds (0..1) of the whole laptop. */
export function projectedBounds(layout: Layout, viewport: Viewport, params: PoseParams): Bounds {
  const bounds: Bounds = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  for (const f of projectedFaces(layout, viewport, params)) {
    for (const p of f.points) {
      bounds.left = Math.min(bounds.left, p.x);
      bounds.right = Math.max(bounds.right, p.x);
      bounds.top = Math.min(bounds.top, p.y);
      bounds.bottom = Math.max(bounds.bottom, p.y);
    }
  }
  return bounds;
}

/** The screen's outward unit normal in camera space, for checking which way the display faces in a pose. */
export function screenNormal(layout: Layout, viewport: Viewport, params: PoseParams): Vec3 {
  const n = transformDirection(lidMatrix(layout, viewport, params), [0, 0, 1]);
  const len = Math.hypot(n[0], n[1], n[2]) || 1;
  return [n[0] / len, n[1] / len, n[2] / len];
}
