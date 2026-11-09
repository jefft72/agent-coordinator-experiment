import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { SceneStatus } from '../loader/useLoadSequence';
import { webglAvailable } from '../lib/webgl';
import { motion } from '../scene/motion';
import { SceneErrorBoundary } from '../scene/SceneErrorBoundary';
import { SceneFallback } from '../scene/SceneFallback';

const OpeningScene = lazy(() =>
  new URLSearchParams(window.location.search).get('scene') === 'chunk-fail'
    ? Promise.reject(new Error('forced by ?scene=chunk-fail'))
    : import('../scene/OpeningScene'),
);

export interface SceneHostProps {
  status: SceneStatus;
  onReady: () => void;
  onFallback: () => void;
  onFail: (reason: string) => void;
}

function sceneParam(name: 'scene'): string | null {
  if (typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get(name);
}

/**
 * Hosts the one canvas. The static SVG composition paints first and stays
 * until the WebGL scene reports its first frame, then crossfades out. If
 * WebGL is disabled, unavailable, or fails, the SVG simply remains.
 * `?scene=stall` swallows readiness to exercise the loader deadline;
 * `?scene=fail` forces the failure path; `?scene=chunk-fail` rejects the
 * lazy scene chunk, which the boundary turns into the same failure path.
 */
export function SceneHost({ status, onReady, onFallback, onFail }: SceneHostProps) {
  // Whether a live scene is expected at all, probed once, synchronously, so the introduction's layout is decided
  // in the first render rather than after the canvas mounts or the first frame arrives.
  const [expected] = useState(() => sceneParam('scene') !== 'fail' && webglAvailable());
  const [wantsWebGL, setWantsWebGL] = useState(false);
  const [active, setActive] = useState(true);
  // A context lost while the scene is hidden (a world is open, or the reader is past the introduction) is not a
  // failure of the page: the browser reclaimed an idle context. The scene is rebuilt when it is next needed.
  const [generation, setGeneration] = useState(0);
  const lostWhileHidden = useRef(false);

  useEffect(() => {
    if (sceneParam('scene') === 'fail') {
      onFail('forced by ?scene=fail');
      return;
    }
    if (!expected) {
      onFallback();
      return;
    }
    const id = window.requestAnimationFrame(() => setWantsWebGL(true));
    return () => window.cancelAnimationFrame(id);
  }, [expected, onFail, onFallback]);

  useEffect(() => {
    const onActive = (event: Event) => {
      const next = (event as CustomEvent<boolean>).detail;
      setActive(next);
      if (next && lostWhileHidden.current) {
        lostWhileHidden.current = false;
        setGeneration((g) => g + 1);
      }
    };
    window.addEventListener('jt:scene-active', onActive);
    return () => window.removeEventListener('jt:scene-active', onActive);
  }, []);

  const handleFirstFrame = useCallback(() => {
    if (sceneParam('scene') === 'stall') return;
    onReady();
  }, [onReady]);

  const handleFail = useCallback(
    (reason: string) => {
      if (reason === 'webgl context lost' && !motion.active) {
        lostWhileHidden.current = true;
        return;
      }
      console.warn('Opening scene unavailable, keeping the static composition.', reason);
      onFail(reason);
    },
    [onFail],
  );

  const renderState = status === 'ready' ? 'ready' : status === 'failed' ? 'failed' : 'fallback';
  const showCanvas = wantsWebGL && status !== 'failed';

  // The document mirrors the render state, and whether the introduction has its scroll runway. The runway is
  // reserved from the first layout whenever a live scene is expected, pending or ready, so the layout never grows
  // under a reader once the scene arrives; it collapses to one viewport only without WebGL or after a real
  // failure, when the poster is the entrance. Layout effects, so the attribute is there before the first paint.
  const runway = expected && status !== 'failed' && status !== 'fallback';
  useLayoutEffect(() => {
    document.documentElement.dataset.sceneState = renderState;
    return () => {
      delete document.documentElement.dataset.sceneState;
    };
  }, [renderState]);
  useLayoutEffect(() => {
    document.documentElement.dataset.introRunway = runway ? 'true' : 'false';
    window.dispatchEvent(new CustomEvent('jt:intro-runway', { detail: runway }));
    return () => {
      delete document.documentElement.dataset.introRunway;
    };
  }, [runway]);

  return (
    <div
      className="scene"
      data-testid="scene"
      data-render-state={renderState}
      data-active={active ? 'true' : 'false'}
      aria-hidden="true"
    >
      <div className="scene__fallback">
        <SceneFallback live={renderState !== 'ready'} />
      </div>
      {showCanvas ? (
        <div className="scene__webgl" data-testid="scene-webgl">
          <SceneErrorBoundary onFail={handleFail}>
            <Suspense fallback={null}>
              <OpeningScene key={generation} onFirstFrame={handleFirstFrame} onFail={handleFail} />
            </Suspense>
          </SceneErrorBoundary>
        </div>
      ) : null}
    </div>
  );
}
