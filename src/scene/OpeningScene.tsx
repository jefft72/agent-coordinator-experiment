import { useEffect, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ACESFilmicToneMapping, SRGBColorSpace } from 'three';
import { IntroScene } from '../intro/IntroScene';
import { createEnvironment } from './environment';

export interface OpeningSceneProps {
  /** Called exactly once after the first frame rendered with the environment in place. */
  onFirstFrame: () => void;
  /** Called when the WebGL context cannot be created, throws, or is lost. */
  onFail: (reason: string) => void;
}

function SceneContent({ onFirstFrame, onFail }: OpeningSceneProps) {
  const get = useThree((s) => s.get);
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const compact = size.width < 768;

  const refs = useRef({ envFrame: -1, firstFrameSent: false, onFirstFrame });
  useEffect(() => {
    refs.current.onFirstFrame = onFirstFrame;
  }, [onFirstFrame]);

  // Environment: authored light shapes, applied to the scene (never the background).
  useEffect(() => {
    const { gl, scene } = get();
    const env = createEnvironment(gl);
    scene.environment = env.texture;
    refs.current.envFrame = gl.info.render.frame;
    invalidate();
    return () => {
      if (scene.environment === env.texture) scene.environment = null;
      env.dispose();
    };
  }, [get, invalidate]);

  // Context loss is a failure for the page: the lead swaps in the fallback.
  useEffect(() => {
    const canvas = get().gl.domElement;
    const lost = () => onFail('webgl context lost');
    canvas.addEventListener('webglcontextlost', lost);
    return () => canvas.removeEventListener('webglcontextlost', lost);
  }, [get, onFail]);

  useFrame((state) => {
    const r = refs.current;
    if (!r.firstFrameSent && r.envFrame >= 0 && state.gl.info.render.frame > r.envFrame) {
      r.firstFrameSent = true;
      r.onFirstFrame();
    }
  });

  return <IntroScene compact={compact} />;
}

/** The error boundary sits above the lazy import in SceneHost, so a failed chunk or render is caught there. */
export default function OpeningScene({ onFirstFrame, onFail }: OpeningSceneProps) {
  return (
    <Canvas
      dpr={[1, 1.75]}
      frameloop="demand"
      shadows={false}
      flat={false}
      gl={{
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
        toneMapping: ACESFilmicToneMapping,
        toneMappingExposure: 1.0,
        outputColorSpace: SRGBColorSpace,
      }}
      camera={{ fov: 36, near: 0.05, far: 400, position: [0, 4, 4] }}
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }}
    >
      <SceneContent onFirstFrame={onFirstFrame} onFail={onFail} />
    </Canvas>
  );
}
