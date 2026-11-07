import { useEffect, useState } from 'react';
import { LaptopSvg } from './LaptopSvg';
import type { Viewport } from './laptop';
import { motion, type ViewName } from './motion';

function readViewport(): Viewport {
  if (typeof window === 'undefined') return { width: 1440, height: 900 };
  return { width: window.innerWidth || 1440, height: window.innerHeight || 900 };
}

/** The viewport size, refreshed on resize so the poster keeps the scene's exact framing. */
function useViewport(): Viewport {
  const [viewport, setViewport] = useState(readViewport);
  useEffect(() => {
    let frame = 0;
    const onResize = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setViewport(readViewport()));
    };
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', onResize);
    };
  }, []);
  return viewport;
}

/** The selected side, following the view control so the poster turns with it. */
function useView(): 0 | 1 {
  const [view, setView] = useState<0 | 1>(motion.view);
  useEffect(() => {
    const onView = (event: Event) => setView((event as CustomEvent<ViewName>).detail === 'stickers' ? 1 : 0);
    window.addEventListener('jt:view', onView);
    return () => window.removeEventListener('jt:view', onView);
  }, []);
  return view;
}

/**
 * Static composition with the same silhouette and framing as the WebGL scene,
 * projected through the same camera at the real viewport size. Used when WebGL
 * is unavailable, fails, or while the scene is still loading, and it shows
 * whichever side the view control selected.
 */
export function SceneFallback({ compact }: { compact: boolean }) {
  const viewport = useViewport();
  const view = useView();
  return <LaptopSvg viewport={viewport} compact={compact} view={view} className="scene-fallback" testId="scene-fallback" />;
}
