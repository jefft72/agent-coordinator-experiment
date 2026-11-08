import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useMediaQuery } from '../lib/useMediaQuery';
import { DRAG_SWEEP, PITCH_RANGE, PITCH_STEP, YAW_STEP, interactionBounds, layoutFor, nearestFront, type Bounds } from '../scene/laptop';
import { motion, setLaptopPose } from '../scene/motion';

/** A touch must travel this far mostly sideways before it is a drag; a mostly vertical touch stays native page scroll. */
const TOUCH_INTENT_PX = 8;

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
  const [region, setRegion] = useState<Bounds | null>(null);
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<Drag | null>(null);
  const elementRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      setRegion(interactionBounds(layoutFor(compact), readViewport()));
    };
    const onResize = () => {
      if (!frame) frame = window.requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener('resize', onResize);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('resize', onResize);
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
    ? {
        left: `${(region.left * 100).toFixed(2)}%`,
        top: `${(region.top * 100).toFixed(2)}vh`,
        width: `${((region.right - region.left) * 100).toFixed(2)}%`,
        height: `${((region.bottom - region.top) * 100).toFixed(2)}vh`,
      }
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
