import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useMediaQuery } from '../lib/useMediaQuery';
import { DRAG_SWEEP, PITCH_RANGE, PITCH_STEP, YAW_STEP, interactionBounds, layoutFor, nearestFront } from '../scene/laptop';
import { motion, setLaptopPose } from '../scene/motion';

/** A touch must travel this far mostly sideways before it is a drag; a mostly vertical touch stays native page scroll. */
const TOUCH_INTENT_PX = 8;
/** Breathing room between the region (and its focus ring) and the viewport edges, the header, and the opening's text. */
const GUTTER_PX = 12;

interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * The element's untransformed layout box inside the opening. The name and
 * the lines are translated and scaled by the scroll handoff while the page
 * is scrolled, so a bounding client rect taken during an offscreen resize
 * would describe the animated box, not the resting one.
 */
function rectOf(element: HTMLElement | null): Rect | null {
  if (!element) return null;
  return { left: element.offsetLeft, top: element.offsetTop, right: element.offsetLeft + element.offsetWidth, bottom: element.offsetTop + element.offsetHeight };
}

function intersects(a: Rect, b: Rect): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

/**
 * The region in pixels inside the opening (the offset parent of the name,
 * the lines, and the region itself): the mathematical envelope of every
 * pose, kept a gutter inside the viewport and below the fixed header, and
 * pushed off the name and identity lines' resting layout boxes so no letter
 * ink is ever under the region or its focus ring. The envelope is cut along the
 * edge that loses the least area: on desktop the name takes a strip off
 * the left, on phones the identity lines take a strip off the top.
 */
function measureRegion(compact: boolean, opening: HTMLElement): Rect | null {
  const viewport = readViewport();
  const envelope = interactionBounds(layoutFor(compact), viewport);
  const headerHeight = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-height')) || 0;
  const region: Rect = {
    left: Math.max(GUTTER_PX, envelope.left * viewport.width),
    top: Math.max(headerHeight + GUTTER_PX, envelope.top * viewport.height),
    right: Math.min(viewport.width - GUTTER_PX, envelope.right * viewport.width),
    bottom: Math.min(viewport.height - GUTTER_PX, envelope.bottom * viewport.height),
  };
  for (const text of [rectOf(opening.querySelector<HTMLElement>('.opening__name')), rectOf(opening.querySelector<HTMLElement>('.opening__identity'))]) {
    if (!text || !intersects(region, { left: text.left - GUTTER_PX, top: text.top - GUTTER_PX, right: text.right + GUTTER_PX, bottom: text.bottom + GUTTER_PX })) continue;
    const cuts: Array<[number, Partial<Rect>]> = [
      [(text.right + GUTTER_PX - region.left) * (region.bottom - region.top), { left: text.right + GUTTER_PX }],
      [(text.bottom + GUTTER_PX - region.top) * (region.right - region.left), { top: text.bottom + GUTTER_PX }],
      [(region.right - (text.left - GUTTER_PX)) * (region.bottom - region.top), { right: text.left - GUTTER_PX }],
      [(region.bottom - (text.top - GUTTER_PX)) * (region.right - region.left), { bottom: text.top - GUTTER_PX }],
    ];
    cuts.sort((a, b) => a[0] - b[0]);
    Object.assign(region, cuts[0][1]);
  }
  return region.right - region.left > 40 && region.bottom - region.top > 40 ? region : null;
}

interface Drag {
  pointerId: number;
  touch: boolean;
  /** False for a touch that has not yet shown horizontal intent. */
  active: boolean;
  startX: number;
  startY: number;
  yaw: number;
  pitch: number;
}

function readViewport() {
  return { width: window.innerWidth || 1, height: window.innerHeight || 1 };
}

/**
 * The laptop's interaction surface: an invisible, focusable region over the
 * area the object can occupy in any orientation, inside the opening, so the
 * header and every link stay untouched. Dragging accumulates an unbounded
 * yaw from pointer deltas, normalised so one sweep across the region turns
 * DRAG_SWEEP degrees; mouse and pen also tilt within PITCH_RANGE. Touch
 * declares pan-y so vertical gestures scroll the page natively, and only a
 * mostly horizontal movement past a small threshold becomes a drag. Nothing
 * snaps, nothing returns on its own, and release leaves the object where it
 * is. Arrow keys turn and tilt in steps and Home eases back to the front.
 */
export function LaptopControl() {
  const compact = useMediaQuery('(max-width: 767px)');
  const [region, setRegion] = useState<Rect | null>(null);
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<Drag | null>(null);
  const elementRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let frame = 0;
    let disposed = false;
    const measure = () => {
      frame = 0;
      const opening = elementRef.current?.closest<HTMLElement>('.opening');
      if (opening) setRegion(measureRegion(compact, opening));
    };
    const schedule = () => {
      if (!disposed && !frame) frame = window.requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener('resize', schedule);
    // The name and the lines settle once the web fonts arrive; measure them again then.
    const fonts = 'fonts' in document ? document.fonts.ready : Promise.resolve();
    fonts.then(schedule, schedule);
    return () => {
      disposed = true;
      window.cancelAnimationFrame(frame);
      window.removeEventListener('resize', schedule);
    };
  }, [compact]);

  const begin = (event: ReactPointerEvent<HTMLDivElement>, drag: Drag) => {
    drag.active = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  };

  const end = () => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag) return;
    const element = elementRef.current;
    if (element?.hasPointerCapture(drag.pointerId)) element.releasePointerCapture(drag.pointerId);
    if (drag.active) setDragging(false);
  };

  useEffect(() => {
    // Hidden documents and unmounts release the object; the pointer events are not guaranteed to arrive.
    const onVisibility = () => {
      if (document.hidden) end();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      end();
    };
  }, []);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (dragRef.current || (event.pointerType === 'mouse' && event.button !== 0)) return;
    const drag: Drag = {
      pointerId: event.pointerId,
      touch: event.pointerType === 'touch',
      active: false,
      startX: event.clientX,
      startY: event.clientY,
      yaw: motion.yaw,
      pitch: motion.pitch,
    };
    dragRef.current = drag;
    // A mouse or pen owns the object at once; a touch waits for horizontal intent so native scrolling is never captured.
    if (!drag.touch) begin(event, drag);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.active) {
      if (Math.abs(dy) > TOUCH_INTENT_PX && Math.abs(dy) > Math.abs(dx)) {
        dragRef.current = null;
        return;
      }
      if (Math.abs(dx) < TOUCH_INTENT_PX) return;
      begin(event, drag);
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const yaw = drag.yaw + (dx / Math.max(1, rect.width)) * DRAG_SWEEP;
    const pitch = drag.touch ? drag.pitch : drag.pitch + (dy / Math.max(1, rect.height)) * PITCH_RANGE * 2;
    setLaptopPose(yaw, pitch);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    let yaw = motion.yaw;
    let pitch = motion.pitch;
    switch (event.key) {
      case 'ArrowLeft':
        yaw -= YAW_STEP;
        break;
      case 'ArrowRight':
        yaw += YAW_STEP;
        break;
      case 'ArrowUp':
        pitch -= PITCH_STEP;
        break;
      case 'ArrowDown':
        pitch += PITCH_STEP;
        break;
      case 'Home':
        yaw = nearestFront(yaw);
        pitch = 0;
        break;
      default:
        return;
    }
    event.preventDefault();
    setLaptopPose(yaw, pitch);
  };

  const style: CSSProperties | undefined = region
    ? { left: `${Math.round(region.left)}px`, top: `${Math.round(region.top)}px`, width: `${Math.round(region.right - region.left)}px`, height: `${Math.round(region.bottom - region.top)}px` }
    : undefined;

  return (
    <>
      <div
        ref={elementRef}
        className="laptop-control"
        data-testid="laptop-control"
        data-dragging={dragging ? 'true' : 'false'}
        role="application"
        tabIndex={0}
        aria-label="Open laptop with its sticker-covered lid"
        aria-describedby="laptop-hint"
        style={style}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={end}
        onPointerCancel={end}
        onLostPointerCapture={end}
        onKeyDown={onKeyDown}
      />
      <p className="opening__hint label" id="laptop-hint" data-testid="laptop-hint">
        Drag to rotate
        <span className="visually-hidden">. Arrow keys turn and tilt it, Home returns to the front.</span>
      </p>
    </>
  );
}
