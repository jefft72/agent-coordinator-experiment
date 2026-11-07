/**
 * One shared motion state for the whole page.
 * The loader, the scroll controller, the pointer listener, and the view
 * control write to it; the WebGL scene reads it every frame. Nothing here
 * triggers a React render.
 */
export interface MotionState {
  /** 0 = loader intro framing, 1 = settled opening framing. Driven by the loader. */
  reveal: number;
  /** 0 = opening at rest, 1 = turned and carried away as the first chapter covers it. Driven by scroll. */
  fold: number;
  /** 0 = the screen faces the viewer, 1 = the sticker-covered lid does. Driven by the view control. */
  view: 0 | 1;
  /** Pointer in normalized device coordinates, -1..1, active only while over the viewport. */
  pointer: { x: number; y: number; active: boolean };
  /** Mirrors prefers-reduced-motion. The scene must not animate when true. */
  reducedMotion: boolean;
  /** False once the opening has been covered; the scene stops rendering until the reader returns. */
  active: boolean;
  /** Bumped by every scroll, pointer, view, or preference write so the demand renderer knows a frame is owed. */
  version: number;
}

export const motion: MotionState = {
  reveal: 0,
  fold: 0,
  view: 0,
  pointer: { x: 0, y: 0, active: false },
  reducedMotion: false,
  active: true,
  version: 0,
};

/** Marks the motion state changed; the scene renders one frame per change and then settles. */
export function touchMotion(): void {
  motion.version = (motion.version + 1) % 1_000_000;
}

export type ViewName = 'screen' | 'stickers';

/** Sets the selected side, announces it on the document for the poster and the tests, and wakes the scene. */
export function setView(view: ViewName): void {
  motion.view = view === 'stickers' ? 1 : 0;
  document.documentElement.dataset.view = view;
  touchMotion();
  window.dispatchEvent(new CustomEvent<ViewName>('jt:view', { detail: view }));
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
