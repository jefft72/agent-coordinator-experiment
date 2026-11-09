import { useEffect, useState } from 'react';
import { LaptopSvg } from './LaptopSvg';
import type { Viewport } from './laptop';
import { motion, type LaptopPose } from './motion';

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

/**
 * The reader's orientation, followed one frame at a time so a drag redraws
 * the poster at most once per frame, and only while the poster is actually
 * showing: once the WebGL scene has taken over, the hidden poster stops
 * listening, and it resyncs to the shared pose the moment it is needed
 * again, so a later failure never shows an orientation jump.
 */
function useLaptopPose(live: boolean): LaptopPose {
  const [pose, setPose] = useState<LaptopPose>({ yaw: motion.yaw, pitch: motion.pitch });
  useEffect(() => {
    if (!live) return;
    let frame = 0;
    const sync = () => {
      frame = 0;
      setPose((previous) => (previous.yaw === motion.yaw && previous.pitch === motion.pitch ? previous : { yaw: motion.yaw, pitch: motion.pitch }));
    };
    const onPose = () => {
      if (!frame) frame = requestAnimationFrame(sync);
    };
    sync();
    window.addEventListener('jt:laptop-pose', onPose);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('jt:laptop-pose', onPose);
    };
  }, [live]);
  return pose;
}

/**
 * Static composition with the same silhouette and framing as the WebGL
 * scene's rest frame, the closed laptop in its shaft, projected through the
 * introduction's camera at the real viewport size. Used when WebGL is
 * unavailable, fails, or while the scene is still loading, and while it is
 * showing it turns with the same yaw and pitch the reader gives the object.
 */
export function SceneFallback({ live }: { live: boolean }) {
  const viewport = useViewport();
  const { yaw, pitch } = useLaptopPose(live);
  return <LaptopSvg viewport={viewport} yaw={yaw} pitch={pitch} className="scene-fallback" testId="scene-fallback" />;
}
