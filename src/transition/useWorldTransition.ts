import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Destination } from '../router/destination';
import { isWorld } from '../router/destination';
import type { RouteChange } from '../router/useRoute';
import { planTransition, type Rect, type TransitionPhase, type TransitionPlan } from './transition-machine';
import './transition.css';

export interface PendingChange {
  direction: 'enter' | 'leave';
  from: Rect | null;
  /** The picture that flies, read from the origin media. */
  src: string | null;
  objectPosition: string;
  /** Where the flight should land on return, and what to focus. */
  originKey?: string;
  returnScroll?: number;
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

function pictureOf(element: HTMLElement | null): { src: string | null; objectPosition: string } {
  const img = element?.matches('img') ? (element as HTMLImageElement) : (element?.querySelector('img') ?? null);
  if (!img) return { src: null, objectPosition: '50% 50%' };
  return { src: img.currentSrc || img.src, objectPosition: getComputedStyle(img).objectPosition || '50% 50%' };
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
        pending.current = toWorld ? { direction: 'enter', from: null, src: null, objectPosition: '50% 50%' } : null;
        return;
      }
      if (toWorld) {
        const origin = originMediaFor(change.state.originKey);
        pending.current = { direction: 'enter', from: rectOf(origin), ...pictureOf(origin), originKey: change.state.originKey };
      } else {
        const hero = visualOf(document.getElementById(WORLD_ID));
        setLeaving(change.previous);
        pending.current = {
          direction: 'leave',
          from: rectOf(hero),
          ...pictureOf(hero),
          originKey: worldOrigin.current,
          returnScroll: change.state.returnScroll,
        };
        worldOrigin.current = undefined;
      }
    },
    [finishRunning],
  );

  useLayoutEffect(() => {
    const change = pending.current;
    pending.current = null;
    const root = document.documentElement;
    const home = document.getElementById(HOME_ID);
    const worldEl = document.getElementById(WORLD_ID);
    if (!change) {
      // Scene-to-scene within the home, or first render.
      return;
    }
    const toWorld = change.direction === 'enter';

    if (toWorld && !worldEl) return;

    // Restore the home's scroll before measuring where the flight lands.
    if (!toWorld) {
      home?.removeAttribute('hidden');
      window.scrollTo({ top: change.returnScroll ?? 0, behavior: 'instant' });
    }

    const target = toWorld ? visualOf(worldEl) : originMediaFor(change.originKey);
    const plan: TransitionPlan = planTransition({
      direction: change.direction,
      reducedMotion: reducedMotion(),
      from: change.from,
      to: rectOf(target),
    });

    const settle = () => {
      root.removeAttribute('data-transition');
      document.querySelectorAll(`.${CLONE_CLASS}`).forEach((node) => node.remove());
      if (toWorld) {
        home?.setAttribute('hidden', '');
        home?.style.removeProperty('opacity');
        worldEl?.classList.remove('world--fixed');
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
        setPhase('idle');
        setLeaving(null);
        const focus = change.originKey ? document.querySelector<HTMLElement>(`[data-origin-focus="${change.originKey}"]`) : null;
        focus?.focus({ preventScroll: true });
      }
      root.dataset.route = toWorld ? 'world' : 'home';
      window.dispatchEvent(new CustomEvent('jt:route', { detail: root.dataset.route }));
    };

    if (plan.timing.total === 0) {
      settle();
      return;
    }

    root.dataset.transition = plan.phase;
    setPhase(plan.phase);
    const animations: Animation[] = [];
    const { timing } = plan;
    const ease = 'cubic-bezier(0.65, 0, 0.35, 1)';
    const out = 'cubic-bezier(0.22, 1, 0.36, 1)';

    if (toWorld) {
      worldEl?.classList.add('world--fixed');
      if (worldEl) {
        worldEl.style.opacity = '0';
        animations.push(worldEl.animate([{ opacity: 0 }, { opacity: 1 }], { delay: timing.incoming[0], duration: timing.incoming[1] - timing.incoming[0], easing: out, fill: 'forwards' }));
      }
      if (home) {
        animations.push(home.animate([{ opacity: 1 }, { opacity: 0 }], { delay: timing.outgoing[0], duration: timing.outgoing[1] - timing.outgoing[0], easing: out, fill: 'forwards' }));
      }
    } else {
      worldEl?.classList.add('world--fixed');
      if (worldEl) {
        animations.push(worldEl.animate([{ opacity: 1 }, { opacity: 0 }], { delay: timing.outgoing[0], duration: timing.outgoing[1] - timing.outgoing[0], easing: out, fill: 'forwards' }));
      }
      if (home) {
        home.style.opacity = '0';
        animations.push(home.animate([{ opacity: 0 }, { opacity: 1 }], { delay: timing.incoming[0], duration: timing.incoming[1] - timing.incoming[0], easing: out, fill: 'forwards' }));
      }
    }

    if (plan.flight && change.src) {
      const clone = document.createElement('div');
      clone.className = CLONE_CLASS;
      clone.setAttribute('aria-hidden', 'true');
      const img = document.createElement('img');
      img.src = change.src;
      img.alt = '';
      img.style.objectPosition = change.objectPosition;
      clone.appendChild(img);
      const { from, to } = plan.flight;
      Object.assign(clone.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px` });
      document.body.appendChild(clone);
      animations.push(
        clone.animate(
          [
            { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px` },
            { left: `${to.left}px`, top: `${to.top}px`, width: `${to.width}px`, height: `${to.height}px` },
          ],
          { delay: timing.flight[0], duration: timing.flight[1] - timing.flight[0], easing: ease, fill: 'forwards' },
        ),
      );
      // The clone covers the hero until it has arrived, then hands over.
      animations.push(clone.animate([{ opacity: 1 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }], { duration: timing.total, fill: 'forwards' }));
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
    const onResize = () => finishRunning();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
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
