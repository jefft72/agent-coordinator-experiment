import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Destination } from '../router/destination';
import { isWorld } from '../router/destination';
import type { RouteChange } from '../router/useRoute';
import { planTransition, type Rect, type TransitionPhase, type TransitionPlan } from './transition-machine';
import './transition.css';

export interface PendingChange {
  direction: 'enter' | 'leave';
  from: Rect | null;
  /** The surface the clone lifts off from; hidden while the clone is the visible picture. */
  source: HTMLElement | null;
  /** The picture that flies, read from the origin media, and the crop it starts with. */
  picture: Picture;
  /** Where the flight should land on return, and what to focus. */
  originKey?: string;
  returnScroll?: number;
  /** The home scene to land on when there is no saved scroll (a direct load's Back). */
  scene?: string;
}

export interface WorldTransition {
  phase: TransitionPhase;
  /** The world currently rendered: the destination, or the one being left. */
  world: Destination | null;
  /** Called from the route's onChange, before React renders the new destination. */
  prepare: (change: RouteChange) => void;
}

const HOME_ID = 'home';
const WORLD_ID = 'world';
const CLONE_CLASS = 'flight';

function rectOf(element: Element | null): Rect | null {
  if (!element) return null;
  const r = element.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
}

function visualOf(scope: Element | null): HTMLElement | null {
  return scope?.querySelector<HTMLElement>('[data-world-visual]') ?? null;
}

function originMediaFor(key: string | undefined): HTMLElement | null {
  if (!key) return null;
  return document.querySelector<HTMLElement>(`[data-transition-media][data-origin-key="${key}"]`);
}

interface Picture {
  src: string | null;
  /** The source's rectangle as fractions of the frame box: the exact crop shown. */
  frame: { x: number; y: number; width: number; height: number };
  /** The frame's corner radius while flying: an ellipse opens into a rectangle. */
  radius: string;
}

const COVER: Picture['frame'] = { x: 0, y: 0, width: 1, height: 1 };

/**
 * What a media element actually shows: the picture, and which part of it.
 * The source rectangle is derived from the rendered geometry, the image box
 * inside the frame plus the cover or contain fit of the natural picture
 * inside that box, so the clone starts and lands on exactly the pixels the
 * DOM shows on both pages, whatever CSS positioned them. The frame's
 * rendered corner radius travels with it, so an aperture opens into a
 * rectangle and closes back into a circle.
 */
function pictureOf(element: HTMLElement | null): Picture {
  const img = element?.matches('img') ? (element as HTMLImageElement) : (element?.querySelector('img') ?? null);
  if (!img || !element) return { src: null, frame: COVER, radius: '0' };
  const radius = getComputedStyle(element).borderRadius || '0';
  const src = img.currentSrc || img.src;
  const natural = { width: img.naturalWidth || Number(img.getAttribute('width')) || 1, height: img.naturalHeight || Number(img.getAttribute('height')) || 1 };
  const box = element.getBoundingClientRect();
  if (box.width < 1 || box.height < 1) return { src, frame: COVER, radius };
  const imgBox = img.getBoundingClientRect();
  const style = getComputedStyle(img);
  let drawn = { left: imgBox.left, top: imgBox.top, width: imgBox.width, height: imgBox.height };
  if (style.objectFit === 'cover' || style.objectFit === 'contain') {
    const position = (style.objectPosition || '50% 50%').split(/\s+/).map((part) => Number.parseFloat(part) / 100);
    const px = Number.isFinite(position[0]) ? position[0] : 0.5;
    const py = Number.isFinite(position[1]) ? position[1] : 0.5;
    const pick = style.objectFit === 'cover' ? Math.max : Math.min;
    const scale = pick(imgBox.width / natural.width, imgBox.height / natural.height);
    const width = natural.width * scale;
    const height = natural.height * scale;
    drawn = { left: imgBox.left + (imgBox.width - width) * px, top: imgBox.top + (imgBox.height - height) * py, width, height };
  }
  return {
    src,
    radius,
    frame: { x: (drawn.left - box.left) / box.width, y: (drawn.top - box.top) / box.height, width: drawn.width / box.width, height: drawn.height / box.height },
  };
}

function reducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * The page-level transition between the home document and a world. A single
 * layer owns the visual expansion: an inert clone of the selected picture
 * flies from its gallery rectangle to the world's hero while the home recedes
 * and the world settles, and the reverse on return after the home's layout
 * and scroll position are restored. The state machine is idle, entering,
 * world, leaving; any new change finishes the running one instantly before
 * it starts, so rapid Back, repeated activation or a resize never leave two
 * flights or a half-faded page. Reduced motion changes the route at once.
 */
export function useWorldTransition(destination: Destination, routeState: { originKey?: string }): WorldTransition {
  const [phase, setPhase] = useState<TransitionPhase>(() => (isWorld(destination) ? 'world' : 'idle'));
  // The world being left stays rendered until its flight has finished.
  const [leaving, setLeaving] = useState<Destination | null>(null);
  const world = isWorld(destination) ? destination : leaving;
  const pending = useRef<PendingChange | null>(null);
  const running = useRef<{ animations: Animation[]; finish: () => void } | null>(null);
  const worldOrigin = useRef<string | undefined>(routeState.originKey);
  useLayoutEffect(() => {
    if (isWorld(destination) && routeState.originKey) worldOrigin.current = routeState.originKey;
  }, [destination, routeState.originKey]);

  const finishRunning = useCallback(() => {
    const current = running.current;
    if (!current) return;
    running.current = null;
    for (const animation of current.animations) animation.cancel();
    current.finish();
  }, []);

  const prepare = useCallback(
    (change: RouteChange) => {
      finishRunning();
      const toWorld = isWorld(change.destination);
      const fromWorld = isWorld(change.previous);
      if (toWorld === fromWorld) {
        // Home scene to home scene, or world to world: no flight, just show the new document.
        pending.current = toWorld ? { direction: 'enter', from: null, source: null, picture: { src: null, frame: COVER, radius: '0' } } : null;
        return;
      }
      if (toWorld) {
        const origin = originMediaFor(change.state.originKey);
        pending.current = { direction: 'enter', from: rectOf(origin), source: origin, picture: pictureOf(origin), originKey: change.state.originKey };
      } else {
        const hero = visualOf(document.getElementById(WORLD_ID));
        setLeaving(change.previous);
        pending.current = {
          direction: 'leave',
          from: rectOf(hero),
          source: hero,
          picture: pictureOf(hero),
          originKey: worldOrigin.current,
          returnScroll: change.state.returnScroll,
          scene: change.destination.kind === 'home' ? change.destination.scene : undefined,
        };
        worldOrigin.current = undefined;
      }
    },
    [finishRunning],
  );

  useLayoutEffect(() => {
    const change = pending.current;
    pending.current = null;
    if (!change) return;
    const root = document.documentElement;
    const home = document.getElementById(HOME_ID);
    const worldEl = document.getElementById(WORLD_ID);
    const toWorld = change.direction === 'enter';
    if (toWorld && !worldEl) return;

    const originFocus = !toWorld && change.originKey ? document.querySelector<HTMLElement>(`[data-origin-focus="${change.originKey}"]`) : null;
    const reduced = reducedMotion();

    // Every effect of this change, cancelled at settlement so no fill-forwards
    // value outlives the flight: a retained opacity would otherwise override
    // the inline styles the next flight sets on the same surfaces.
    const animations: Animation[] = [];
    const settle = () => {
      for (const animation of animations.splice(0)) animation.cancel();
      root.removeAttribute('data-transition');
      document.querySelectorAll(`.${CLONE_CLASS}`).forEach((node) => node.remove());
      for (const surface of document.querySelectorAll<HTMLElement>('[data-world-visual], [data-transition-media]')) surface.style.removeProperty('opacity');
      if (toWorld) {
        home?.setAttribute('hidden', '');
        home?.style.removeProperty('opacity');
        worldEl?.classList.remove('route-world--fixed');
        worldEl?.style.removeProperty('opacity');
        window.scrollTo({ top: 0, behavior: 'instant' });
        setPhase('world');
        const heading = worldEl?.querySelector<HTMLElement>('h1');
        if (heading) {
          heading.setAttribute('tabindex', '-1');
          heading.focus({ preventScroll: true });
        }
      } else {
        home?.style.removeProperty('opacity');
        worldEl?.classList.remove('route-world--fixed');
        setPhase('idle');
        setLeaving(null);
        originFocus?.focus({ preventScroll: true });
      }
      root.dataset.route = toWorld ? 'world' : 'home';
      window.dispatchEvent(new CustomEvent('jt:route', { detail: root.dataset.route }));
    };

    // The world is pinned over the viewport for the whole flight, in both directions.
    worldEl?.classList.add('route-world--fixed');
    if (toWorld) {
      if (worldEl) worldEl.style.opacity = '0';
    } else {
      // Restore the home's layout, scroll and the origin control's focus (which
      // selects its surface) before anything is measured.
      home?.removeAttribute('hidden');
      if (home) home.style.opacity = '0';
      if (change.returnScroll !== undefined) window.scrollTo({ top: change.returnScroll, behavior: 'instant' });
      else document.getElementById(change.scene ?? '')?.scrollIntoView({ block: 'start', behavior: 'instant' });
      originFocus?.focus({ preventScroll: true });
    }

    const fly = () => {
      const target = toWorld ? visualOf(worldEl) : originMediaFor(change.originKey);
      const plan: TransitionPlan = planTransition({ direction: change.direction, reducedMotion: reduced, from: change.from, to: rectOf(target) });
      if (plan.timing.total === 0) {
        settle();
        return;
      }
      setPhase(plan.phase);
      const { timing } = plan;
      const ease = 'cubic-bezier(0.65, 0, 0.35, 1)';
      const out = 'cubic-bezier(0.22, 1, 0.36, 1)';
      const outgoing = toWorld ? home : worldEl;
      const incoming = toWorld ? worldEl : home;
      if (outgoing) {
        animations.push(outgoing.animate([{ opacity: 1 }, { opacity: 0 }], { delay: timing.outgoing[0], duration: timing.outgoing[1] - timing.outgoing[0], easing: out, fill: 'forwards' }));
      }
      if (incoming) {
        animations.push(incoming.animate([{ opacity: 0 }, { opacity: 1 }], { delay: timing.incoming[0], duration: timing.incoming[1] - timing.incoming[0], easing: out, fill: 'forwards' }));
      }

      if (plan.flight && change.picture.src) {
        const landing = pictureOf(target);
        const start = { ...change.picture, src: change.picture.src };
        const end = landing.src === start.src ? landing : { ...start, radius: '0' };
        const clone = document.createElement('div');
        clone.className = CLONE_CLASS;
        clone.setAttribute('aria-hidden', 'true');
        const img = document.createElement('img');
        img.src = start.src;
        img.alt = '';
        clone.appendChild(img);
        const { from, to } = plan.flight;
        const percent = (value: number) => `${value * 100}%`;
        const fieldOf = (element: HTMLElement | null) => {
          const colour = element ? getComputedStyle(element).backgroundColor : '';
          return colour && colour !== 'rgba(0, 0, 0, 0)' && colour !== 'transparent' ? colour : '';
        };
        const startField = fieldOf(change.source) || fieldOf(target) || 'var(--field)';
        const endField = fieldOf(target) || startField;
        Object.assign(clone.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px`, borderRadius: start.radius, background: startField });
        // From lift-off the clone is the one visible copy of the picture.
        if (change.source) change.source.style.opacity = '0';
        Object.assign(img.style, { left: percent(start.frame.x), top: percent(start.frame.y), width: percent(start.frame.width), height: percent(start.frame.height) });
        document.body.appendChild(clone);
        const flight = { delay: timing.flight[0], duration: timing.flight[1] - timing.flight[0], easing: ease, fill: 'forwards' as const };
        animations.push(
          clone.animate(
            [
              { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px`, borderRadius: start.radius, background: startField },
              { left: `${to.left}px`, top: `${to.top}px`, width: `${to.width}px`, height: `${to.height}px`, borderRadius: end.radius, background: endField },
            ],
            flight,
          ),
        );
        animations.push(
          img.animate(
            [
              { left: percent(start.frame.x), top: percent(start.frame.y), width: percent(start.frame.width), height: percent(start.frame.height) },
              { left: percent(end.frame.x), top: percent(end.frame.y), width: percent(end.frame.width), height: percent(end.frame.height) },
            ],
            flight,
          ),
        );
        // The clone is the one picture on screen until it has arrived; only then
        // does the landing surface show and the clone hand over to it.
        animations.push(clone.animate([{ opacity: 1 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }], { duration: timing.total, fill: 'forwards' }));
        if (target) {
          target.style.opacity = '0';
          animations.push(target.animate([{ opacity: 0 }, { opacity: 1 }], { delay: timing.flight[1] - 40, duration: Math.max(80, timing.total - timing.flight[1] + 40), easing: out, fill: 'forwards' }));
        }
      }

      const timer = window.setTimeout(() => {
        running.current = null;
        settle();
      }, timing.total);
      running.current = {
        animations,
        finish: () => {
          window.clearTimeout(timer);
          settle();
        },
      };
    };

    root.dataset.transition = toWorld ? 'entering' : 'leaving';
    let frame = 0;
    if (toWorld || reduced) {
      fly();
    } else {
      // The restored selection reaches the DOM on the next frame; the world
      // still covers the viewport, so nothing is seen until the flight starts.
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        fly();
      });
      running.current = {
        animations: [],
        finish: () => {
          window.cancelAnimationFrame(frame);
          settle();
        },
      };
    }
    const onResize = () => finishRunning();
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.cancelAnimationFrame(frame);
    };
  }, [destination, finishRunning]);

  // Direct load of a world: the home is hidden from the first paint.
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (!root.dataset.route) {
      root.dataset.route = isWorld(destination) ? 'world' : 'home';
      if (isWorld(destination)) document.getElementById(HOME_ID)?.setAttribute('hidden', '');
    }
    // Intentionally only on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => () => finishRunning(), [finishRunning]);

  return { phase, world, prepare };
}
