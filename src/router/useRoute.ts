import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { HOME, hrefFor, isWorld, parseDestination, sameDestination, type Destination } from './destination';

/**
 * What a history entry remembers besides its URL: where the home page was
 * scrolled when the reader left it (restored on Back), and which control
 * they left through (so the return flight has a rectangle to land on and
 * focus has a place to go). Nothing here is guessed from a global.
 */
export interface RouteState {
  returnScroll?: number;
  originKey?: string;
}

export interface NavigateOptions {
  /** A stable key for the control that was activated, written to the new entry. */
  originKey?: string;
  /** Replace the current entry instead of pushing one. */
  replace?: boolean;
}

export interface RouteChange {
  destination: Destination;
  previous: Destination;
  /** True when the browser moved through history (Back or Forward), false for an in-page activation. */
  traversal: boolean;
  /** The state of the entry now current. */
  state: RouteState;
  /** The state of the entry just left. */
  leftState: RouteState;
}

export interface Route {
  destination: Destination;
  state: RouteState;
  /** Moves to a destination, pushing history. Returns false if already there. */
  navigate: (destination: Destination, options?: NavigateOptions) => boolean;
  /** Goes back if the previous entry is this site's home, otherwise replaces the entry with the given home scene. */
  back: (fallback: Destination) => void;
}

function readState(): RouteState {
  const state: unknown = window.history.state;
  return state && typeof state === 'object' ? (state as RouteState) : {};
}

function current(): Destination {
  return parseDestination(window.location.search, window.location.hash);
}

/**
 * The route controller for a static site: the destination is parsed from the
 * URL, activations push history with the return scroll and origin key in
 * state, and popstate re-reads the URL. Scroll restoration is manual so the
 * transition system decides when and where the document scrolls. `onChange`
 * is invoked for every change, in-page or traversal, before React renders it.
 */
export function useRoute(onChange?: (change: RouteChange) => void): Route {
  const [destination, setDestination] = useState<Destination>(() => (typeof window === 'undefined' ? HOME : current()));
  const [state, setState] = useState<RouteState>(() => (typeof window === 'undefined' ? {} : readState()));
  const destinationRef = useRef(destination);
  const changeRef = useRef(onChange);
  useLayoutEffect(() => {
    changeRef.current = onChange;
  });

  const apply = useCallback((next: Destination, nextState: RouteState, traversal: boolean, leftState: RouteState) => {
    const previous = destinationRef.current;
    destinationRef.current = next;
    changeRef.current?.({ destination: next, previous, traversal, state: nextState, leftState });
    setDestination(next);
    setState(nextState);
  }, []);

  useEffect(() => {
    if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';
    const onPop = () => {
      const next = current();
      const previous = destinationRef.current;
      const leftState = { returnScroll: isWorld(previous) ? undefined : window.scrollY };
      if (sameDestination(next, previous)) return;
      apply(next, readState(), true, leftState);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [apply]);

  const navigate = useCallback(
    (next: Destination, options: NavigateOptions = {}) => {
      const previous = destinationRef.current;
      if (sameDestination(next, previous)) return false;
      const leftState: RouteState = { ...readState() };
      if (!isWorld(previous)) {
        leftState.returnScroll = window.scrollY;
        window.history.replaceState(leftState, '', window.location.href);
      }
      const nextState: RouteState = { originKey: options.originKey };
      const href = hrefFor(next);
      if (options.replace) window.history.replaceState(nextState, '', href);
      else window.history.pushState(nextState, '', href);
      apply(next, nextState, false, leftState);
      return true;
    },
    [apply],
  );

  const back = useCallback(
    (fallback: Destination) => {
      // A direct load has no previous entry of ours to return to; a visit from the home page does.
      const cameFromHome = readState().originKey !== undefined;
      if (cameFromHome && window.history.length > 1) window.history.back();
      else navigate(fallback, { replace: true });
    },
    [navigate],
  );

  return useMemo(() => ({ destination, state, navigate, back }), [destination, state, navigate, back]);
}
