import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import { Loader } from './loader/Loader';
import { useLoadSequence, type SceneStatus } from './loader/useLoadSequence';
import { installMotionControllers } from './lib/controllers';
import { installZoneTracker } from './lib/zones';
import { useInitialFragment } from './lib/useInitialFragment';
import { SceneHost } from './opening/SceneHost';
import { SiteHeader } from './opening/SiteHeader';
import { Home } from './home/Home';
import { World } from './World';
import { destinationFromHref, hrefFor, isWorld, type Destination } from './router/destination';
import { useRoute, type RouteChange } from './router/useRoute';
import { useWorldTransition } from './transition/useWorldTransition';

/** Only an unmodified primary click is enhanced; everything else is the browser's. */
function plainActivation(event: MouseEvent<HTMLAnchorElement>): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && !event.defaultPrevented;
}

/** The home scene a world returns to. */
function returnScene(destination: Destination): Destination {
  switch (destination.kind) {
    case 'project':
      return { kind: 'home', scene: destination.id === 'diffex' || destination.id === 'uplate' ? 'ventures' : 'hackathons' };
    case 'experience':
      return { kind: 'home', scene: 'experience' };
    case 'background':
      return { kind: 'home', scene: 'about' };
    default:
      return { kind: 'home' };
  }
}

export default function App() {
  const [scene, setScene] = useState<SceneStatus>('pending');
  const onSceneReady = useCallback(() => setScene('ready'), []);
  const onSceneFallback = useCallback(() => setScene('fallback'), []);
  const onSceneFail = useCallback(() => setScene('failed'), []);
  const sequence = useLoadSequence(scene);

  const transitionRef = useRef<{ prepare: (change: RouteChange) => void } | null>(null);
  const onRouteChange = useCallback((change: RouteChange) => transitionRef.current?.prepare(change), []);
  const route = useRoute(onRouteChange);
  const transition = useWorldTransition(route.destination, route.state);
  useLayoutEffect(() => {
    transitionRef.current = transition;
  });

  useEffect(() => installMotionControllers(), []);
  useEffect(() => installZoneTracker(), []);
  useInitialFragment(sequence.state);

  const enter = useCallback(
    (destination: Destination, event: MouseEvent<HTMLAnchorElement>, originKey: string) => {
      if (!plainActivation(event)) return;
      event.preventDefault();
      route.navigate(destination, { originKey });
    },
    [route],
  );

  // Links in the personal scene are plain anchors; the clicked one is marked
  // as the origin so Back restores both the home's scroll and its focus.
  const navigateHref = useCallback(
    (event: MouseEvent<HTMLAnchorElement>, href: string) => {
      if (!plainActivation(event)) return;
      const destination = destinationFromHref(href);
      if (!destination || destination.kind === 'home') return;
      event.preventDefault();
      const anchor = event.currentTarget;
      const originKey = anchor.dataset.originFocus ?? `personal:${anchor.dataset.hotspot ?? anchor.dataset.command ?? href}`;
      anchor.dataset.originFocus = originKey;
      route.navigate(destination, { originKey });
    },
    [route],
  );

  const back = useCallback(
    (event: MouseEvent<HTMLAnchorElement>) => {
      if (!plainActivation(event)) return;
      event.preventDefault();
      route.back(returnScene(transition.world ?? route.destination));
    },
    [route, transition.world],
  );

  const home = useCallback(
    (event: MouseEvent<HTMLAnchorElement>) => {
      if (!plainActivation(event) || !isWorld(route.destination)) return;
      event.preventDefault();
      route.navigate({ kind: 'home' }, { replace: !route.state.originKey });
      window.scrollTo({ top: 0, behavior: 'instant' });
    },
    [route],
  );

  const world = transition.world;
  const backHref = hrefFor(returnScene(world ?? route.destination));

  return (
    <>
      <a className="skip-link" href={isWorld(route.destination) ? '#world' : '#hackathons'}>
        Skip to the work
      </a>
      <span id="top" className="visually-hidden" aria-hidden="true" />
      <SceneHost status={scene} onReady={onSceneReady} onFallback={onSceneFallback} onFail={onSceneFail} />
      <SiteHeader destination={route.destination} backHref={backHref} onBack={back} onHome={home} />
      <main id="main" className="page" data-phase={transition.phase}>
        <Home onEnter={enter} onNavigate={navigateHref} />
        {world ? <World destination={world} backHref={backHref} onBack={back} /> : null}
      </main>
      <Loader sequence={sequence} />
    </>
  );
}
