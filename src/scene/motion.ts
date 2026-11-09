import { BODY, clampPitch, type Pose } from './laptop';

/**
 * One shared motion state for the whole page.
 * The loader, the scroll controller, the pointer listener, and the laptop's
 * interaction surface write to it; the WebGL scene reads it every frame.
 * Nothing here triggers a React render.
 */
export interface MotionState {
  /** 0 = loader intro framing, 1 = settled opening framing. Driven by the loader. */
  reveal: number;
  /** 0 = opening at rest, 1 = turned and carried away as the first chapter covers it. Driven by scroll. */
  fold: number;
  /** The reader's own turn of the laptop in degrees from the rest pose, unbounded, accumulated from drags and arrow keys. */
  yaw: number;
  /** The reader's own tilt in degrees from the rest pitch, bounded by PITCH_RANGE. */
  pitch: number;
  /** Pointer in normalized device coordinates, -1..1, active only while over the viewport. */
  pointer: { x: number; y: number; active: boolean };
  /** Mirrors prefers-reduced-motion. The scene must not animate when true. */
  reducedMotion: boolean;
  /** False once the opening has been covered; the scene stops rendering until the reader returns. */
  active: boolean;
  /** Progress through the introduction, 0 at rest to 1 where the page takes over. Driven by scroll. */
  intro: number;
  /**
   * The introduction's authored pose for the machine. While active, the laptop
   * mesh applies this root pose and hinge instead of its own framing, so one
   * writer owns the object and the two never fight.
   */
  cinematic: CinematicPose;
  /** Bumped by every scroll, pointer, rotation, or preference write so the demand renderer knows a frame is owed. */
  version: number;
}

export interface CinematicPose {
  active: boolean;
  /** World pose of the laptop group. */
  root: Pose;
  /** Opening angle between the deck and the lid, degrees; 0 is shut. */
  openAngle: number;
  /** The hinge pivot's offsets in the laptop frame. */
  hinge: { y: number; z: number };
}

export const motion: MotionState = {
  reveal: 0,
  fold: 0,
  yaw: 0,
  pitch: 0,
  pointer: { x: 0, y: 0, active: false },
  reducedMotion: false,
  active: true,
  intro: 0,
  cinematic: {
    active: false,
    root: { position: [0, 0, 0], rotation: [0, 0, 0], scale: 1 },
    openAngle: BODY.openAngle,
    hinge: { y: BODY.hinge.lift, z: -BODY.depth / 2 + BODY.hinge.setback },
  },
  version: 0,
};

/** Marks the motion state changed; the scene renders one frame per change and then settles. */
export function touchMotion(): void {
  motion.version = (motion.version + 1) % 1_000_000;
}

export interface LaptopPose {
  yaw: number;
  pitch: number;
}

/**
 * Sets the reader's orientation, announces it on the document (rounded, for
 * the poster's listeners and the tests) and wakes the scene. Pitch is
 * clamped here so every writer shares one bound.
 */
export function setLaptopPose(yaw: number, pitch: number): void {
  motion.yaw = yaw;
  motion.pitch = clampPitch(pitch);
  const root = document.documentElement;
  root.dataset.laptopYaw = String(Math.round(motion.yaw));
  root.dataset.laptopPitch = String(Math.round(motion.pitch));
  touchMotion();
  window.dispatchEvent(new CustomEvent<LaptopPose>('jt:laptop-pose', { detail: { yaw: motion.yaw, pitch: motion.pitch } }));
}

/**
 * The handoff is the scroll distance over which the first chapter rises over
 * the pinned opening: the opening's own height, one full viewport. The
 * laptop turns and travels up and right between these two fractions of that
 * distance, so it is clearly moving by the time the chapter's surface
 * reaches it and has left the reading plane before the surface covers
 * the last of the opening.
 */
export const FOLD_START = 0.12;
export const FOLD_END = 0.88;
