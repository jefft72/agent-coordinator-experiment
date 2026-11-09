/**
 * The structural shaft the introduction falls through, as data: nested
 * square rings of graphite members around the fall, continuous columns, a
 * few cross-members, some bays left open, strays near the camera path, and
 * sparse dust. Everything is seeded so scrolling back reconstructs the same
 * world, and nothing here touches three's scene graph except to build the
 * dust geometry.
 */
import { BufferAttribute, BufferGeometry } from 'three';

/** How far the laptop falls before it settles, in world units; the shaft is built around this depth. */
export const FALL_DEPTH = 70;

/** The page's own field, which the fog and the far structure dissolve into. */
export const FIELD = '#0a0b0d';
export const FOG_DENSITY = 0.016;

/** The shaft: nested square rings of structure around the fall, every LEVEL units from above the rest down past the landing. */
const SHAFTS = [
  { half: 13, section: 0.9, columns: 4 },
  { half: 28, section: 1.6, columns: 8 },
  { half: 58, section: 3.2, columns: 8 },
] as const;
const LEVEL = 9;
const TOP = 30;
const BOTTOM = -FALL_DEPTH - 60;

/** A small deterministic generator so scrolling back reconstructs the same world. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Member {
  position: [number, number, number];
  size: [number, number, number];
  /** Turn about the shaft axis, then tilt about the member's own depth axis, radians. */
  rotationY?: number;
  roll?: number;
  /** 0 dark graphite body, 1 worn silver: collars and a few members take the brighter finish. */
  finish?: number;
}

/**
 * The structural members as data: for each shaft, square rings of beams at
 * every level (a few bays left open), continuous columns at the corners and
 * mid-sides, and diagonal cross-members on alternate faces. A handful of
 * stray members hang inside the inner shaft near the fall so something
 * crosses the frame close to the camera.
 */
export function buildMembers(seed = 7): Member[] {
  const random = mulberry32(seed);
  const members: Member[] = [];
  for (const shaft of SHAFTS) {
    const { half, section } = shaft;
    for (let y = TOP; y >= BOTTOM; y -= LEVEL) {
      for (const side of [-1, 1]) {
        // Beams along x at z = +-half and along z at x = +-half; roughly one bay in seven is left open.
        if (random() > 0.14) members.push({ position: [0, y, side * half], size: [2 * half + section, section, section] });
        if (random() > 0.14) members.push({ position: [side * half, y, 0], size: [section, section, 2 * half + section] });
      }
      // Cross-members on alternate levels, one face at a time.
      if (Math.round((TOP - y) / LEVEL) % 2 === 0) {
        const face = Math.floor(random() * 4);
        const length = Math.hypot(2 * half, LEVEL);
        const angle = Math.atan2(LEVEL, 2 * half);
        const thin = section * 0.55;
        const at: [number, number, number] = face === 0 ? [0, y - LEVEL / 2, half] : face === 1 ? [0, y - LEVEL / 2, -half] : face === 2 ? [half, y - LEVEL / 2, 0] : [-half, y - LEVEL / 2, 0];
        members.push({ position: at, size: [length, thin, thin], rotationY: face < 2 ? 0 : Math.PI / 2, roll: angle });
      }
    }
    // Collars where the rings meet the corner columns: slightly larger, brighter joints that break the uniform run.
    for (let y = TOP; y >= BOTTOM; y -= LEVEL) {
      if (random() > 0.6) continue;
      for (const [x, z] of [[-half, -half], [half, -half], [-half, half], [half, half]] as const) {
        members.push({ position: [x, y, z], size: [section * 1.7, section * 1.25, section * 1.7], finish: 1 });
      }
    }
    // Columns: corners and mid-sides, continuous.
    const height = TOP - BOTTOM + LEVEL;
    const centre = (TOP + BOTTOM) / 2;
    const spots: Array<[number, number]> = [
      [-half, -half],
      [half, -half],
      [-half, half],
      [half, half],
    ];
    if (shaft.columns > 4) spots.push([0, -half], [0, half], [-half, 0], [half, 0]);
    for (const [x, z] of spots) members.push({ position: [x, centre, z], size: [section * 1.15, height, section * 1.15] });
  }
  // Stray members inside the inner shaft, never nearer the axis than the camera path wanders.
  for (let i = 0; i < 14; i++) {
    const angle = random() * Math.PI * 2;
    const radius = 6.5 + random() * 5;
    const y = 8 - random() * (FALL_DEPTH + 6);
    const length = 6 + random() * 9;
    const thin = 0.35 + random() * 0.4;
    members.push({ position: [Math.cos(angle) * radius, y, Math.sin(angle) * radius], size: [length, thin, thin], rotationY: random() * Math.PI, finish: random() > 0.5 ? 1 : 0 });
  }
  return members;
}

/** The dust: sparse points along the fall, denser around the path, static in the world so the camera's motion reveals the depth. */
export function buildDust(count: number, seed = 11): BufferGeometry {
  const random = mulberry32(seed);
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const angle = random() * Math.PI * 2;
    const radius = Math.sqrt(random()) * 16;
    positions[i * 3] = Math.cos(angle) * radius;
    positions[i * 3 + 1] = 12 - random() * (FALL_DEPTH + 24);
    positions[i * 3 + 2] = Math.sin(angle) * radius;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  return geometry;
}
