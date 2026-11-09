/** Seeded architecture and light fields along the laptop's descent. */
import { BufferAttribute, BufferGeometry, Euler, Vector3 } from 'three';

export const FALL_DEPTH = 250;
export const LANDING = -FALL_DEPTH;
export const FIELD = '#080a0e';
export const FOG_DENSITY = 0.014;
/** The empty cylinder protects both the laptop and the camera's sightline. */
export const CORRIDOR = 17;

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Family = 'silhouette' | 'near' | 'middle' | 'far' | 'corridor' | 'arrival';
export interface Member {
  position: [number, number, number];
  size: [number, number, number];
  rotation: [number, number, number];
  finish?: number;
  family: Family;
}

/** Canonical XYZ rotation is shared by placement, rendering and the poster. */
function frame(out: Member[], centre: [number, number, number], half: number, section: number, rotation: [number, number, number], family: Family, finish = 0): void {
  const euler = new Euler(...rotation);
  const sides: Array<{ offset: [number, number, number]; size: [number, number, number] }> = [
    { offset: [0, 0, half], size: [half * 2 + section, section, section] },
    { offset: [0, 0, -half], size: [half * 2 + section, section, section] },
    { offset: [half, 0, 0], size: [section, section, half * 2 + section] },
    { offset: [-half, 0, 0], size: [section, section, half * 2 + section] },
  ];
  for (const side of sides) {
    const p = new Vector3(...side.offset).applyEuler(euler).add(new Vector3(...centre));
    out.push({ position: [p.x, p.y, p.z], size: side.size, rotation, family, finish });
  }
}

/**
 * Minimum conservative distance from an oriented beam to the fall axis.
 * Project its long centreline into XZ, then subtract its cross-section radius.
 * This rejects chords across the camera corridor even when both ends are outside it.
 */
export function corridorClearance(member: Member): number {
  const axis = member.size.indexOf(Math.max(...member.size));
  const half = member.size[axis] / 2;
  const direction = new Vector3(axis === 0 ? 1 : 0, axis === 1 ? 1 : 0, axis === 2 ? 1 : 0).applyEuler(new Euler(...member.rotation));
  const a = new Vector3(...member.position).addScaledVector(direction, -half);
  const b = new Vector3(...member.position).addScaledVector(direction, half);
  const dx = b.x - a.x, dz = b.z - a.z;
  const denominator = dx * dx + dz * dz;
  const t = denominator > 1e-12 ? Math.max(0, Math.min(1, -(a.x * dx + a.z * dz) / denominator)) : 0;
  const cross = member.size.filter((_, i) => i !== axis);
  return Math.hypot(a.x + dx * t, a.z + dz * t) - Math.hypot(cross[0], cross[1]) / 2;
}

/**
 * Open space first, then a coherent field of nested frames with side passages.
 * Structural families share their axes within a cluster. Long empty intervals
 * separate the close passes, while small repeated ribs reveal immense depth.
 * Nothing spans the centre: foreground motion belongs to the edges of the view.
 */
export function buildMembers(seed = 7): Member[] {
  const random = mulberry32(seed);
  const members: Member[] = [];
  const range = (a: number, b: number) => a + random() * (b - a);

  // Two enormous, almost invisible gates establish the distant destination at rest.
  frame(members, [0, -118, 0], 58, 1.8, [0, Math.PI / 4, 0], 'silhouette');
  frame(members, [0, -164, 0], 78, 2.2, [0, Math.PI / 4, 0], 'far');

  // Nested membranes, close to the viewer only during the accelerated passage.
  for (const [cluster, y] of [-104, -166, -226].entries()) {
    const turn = [0.12, Math.PI / 4, -0.16][cluster];
    for (let i = 0; i < 7; i++) {
      frame(members, [0, y - i * 3.1, 0], 22 + i * 0.12, i === 0 ? 0.7 : 0.22, [0, turn, 0], 'near', i === 0 ? 1 : 0);
    }
    for (let i = 0; i < 5; i++) {
      frame(members, [0, y - i * 7, 0], 37 + i * 1.4, 0.45, [0.05, turn + Math.PI / 4, -0.04], 'middle', i === 0 ? 1 : 0);
    }
  }

  // Four deep perpendicular corridors, like shelves extending into other axes.
  // Their fine ribs and long rails form connected volumes, not loose debris.
  for (const [index, angle] of [0, Math.PI / 2, Math.PI, Math.PI * 1.5].entries()) {
    const y = -138 - index * 30;
    const rotation: [number, number, number] = [0, -angle, Math.PI / 2];
    for (let i = 0; i < 19; i++) {
      const distance = 38 + i * 5;
      frame(members, [Math.cos(angle) * distance, y, Math.sin(angle) * distance], 13, i % 6 === 0 ? 0.46 : 0.16, rotation, 'corridor', i % 6 === 0 ? 1 : 0);
    }
    const basis = new Euler(...rotation);
    for (const u of [-13, 13]) for (const v of [-13, 13]) {
      const corner = new Vector3(u, 0, v).applyEuler(basis);
      const centre = new Vector3(Math.cos(angle) * 83, y, Math.sin(angle) * 83).add(corner);
      members.push({ position: [centre.x, centre.y, centre.z], size: [0.24, 90, 0.24], rotation, family: 'corridor' });
    }
  }

  // Large distant interleaved frames imply a structure beyond the local passage.
  for (let i = 0; i < 12; i++) {
    frame(members, [0, -110 - i * 19, 0], 62, 0.7, [0, Math.PI / 4, 0], 'far', i % 4 === 0 ? 1 : 0);
  }
  // Arrival is quieter, letting the hinge opening and terminal become the subject.
  for (let i = 0; i < 8; i++) {
    frame(members, [0, LANDING - 12 - i * 5, 0], 26 + i * 1.1, 0.3, [0, -0.16, 0], 'arrival', i === 0 ? 1 : 0);
  }
  // A few asymmetrical connections on the outer field keep the repetition authored.
  for (let i = 0; i < 12; i++) {
    const angle = range(0, Math.PI * 2);
    members.push({ position: [Math.cos(angle) * 58, range(-120, -290), Math.sin(angle) * 58], size: [0.4, range(18, 44), 0.4], rotation: [0, angle, 0], family: 'far' });
  }
  return members.filter(member => corridorClearance(member) >= CORRIDOR);
}

export function buildDust(count: number, seed = 11): BufferGeometry {
  const random = mulberry32(seed);
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const angle = random() * Math.PI * 2;
    const radius = 6 + Math.sqrt(random()) * 34;
    positions.set([Math.cos(angle) * radius, 14 - random() * (FALL_DEPTH + 40), Math.sin(angle) * radius], i * 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  return geometry;
}

/** A distant, uneven star field with a tilted concentration, not a uniform particle wall. */
export function buildBand(count: number, seed = 13): BufferGeometry {
  const random = mulberry32(seed);
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const angle = random() * Math.PI * 2;
    const radius = 100 + random() * 140;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    positions.set([x, -60 + z * 0.45 + (random() - 0.5) * 65, z], i * 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  return geometry;
}

export interface Streak { position: [number, number, number]; length: number }
export function buildStreaks(count: number, seed = 17): Streak[] {
  const random = mulberry32(seed);
  return Array.from({ length: count }, () => {
    const angle = random() * Math.PI * 2;
    const radius = 7 + Math.sqrt(random()) * 32;
    return { position: [Math.cos(angle) * radius, -24 - random() * (FALL_DEPTH - 20), Math.sin(angle) * radius], length: 3 + random() * 13 };
  });
}
