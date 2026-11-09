import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { AdditiveBlending, Color, Euler, InstancedMesh, Matrix4, MeshStandardMaterial, PerspectiveCamera, PointsMaterial, Quaternion, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CosmicSpace } from './CosmicSpace';
import { CosmicLights } from './CosmicLights';
import { LaptopMesh } from '../scene/LaptopMesh';
import { motion } from '../scene/motion';
import { evaluateIntro, freshFrame, type IntroFrame } from './intro-path';
import { FIELD, FOG_DENSITY, buildDust, buildMembers } from './structure';

const MATRIX = new Matrix4();
const QUATERNION = new Quaternion();
const EULER = new Euler();
const SCALE = new Vector3();
const POSITION = new Vector3();
const GRAPHITE = new Color('#151a22');
const SILVER = new Color('#566579');
const SILHOUETTE = new Color('#111317');

/** Sums offsetTop up the chain: the element's top in document coordinates regardless of transforms. */
function documentTop(element: HTMLElement): number {
  let top = 0;
  for (let node: HTMLElement | null = element; node; node = node.offsetParent as HTMLElement | null) top += node.offsetTop;
  return top;
}

export interface IntroSceneProps {
  /** Whether the layout is the phone's, which selects the authored phone path and lighter fields. */
  compact: boolean;
}

/**
 * The introduction's world: open space with a distant dust band and vast
 * dark silhouettes, the clustered multi-axis structure the fall passes
 * through, travel streaks on the fast interval, light and dust, and the
 * camera driver. Every frame the scroll progress is evaluated into a camera
 * and a laptop pose; the pose is written to the shared cinematic store for
 * the laptop mesh, the streaks take their visibility from the authored
 * speed, and the editor pane's opening is published to the document as
 * custom properties so the page's first section can be placed inside it
 * (the stage itself is written by the scroll controller). Under reduced
 * motion the rest frame is held and the page is left to scroll normally.
 */
export function IntroScene({ compact }: IntroSceneProps) {
  const get = useThree((s) => s.get);
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const frameRef = useRef<IntroFrame>(freshFrame());
  const published = useRef({ pane: '', live: '' });
  const members = useMemo(() => buildMembers(), []);
  const beamGeometry = useMemo(() => new RoundedBoxGeometry(1, 1, 1, 2, 0.06), []);
  const beamMaterial = useMemo(() => new MeshStandardMaterial({ color: new Color('#ffffff'), roughness: 0.48, metalness: 0.65, envMapIntensity: 0.28 }), []);
  const dust = useMemo(() => buildDust(compact ? 240 : 480), [compact]);
  const dustMaterial = useMemo(() => new PointsMaterial({ color: new Color('#c9ced6'), size: 0.07, sizeAttenuation: true, transparent: true, opacity: 0.42, depthWrite: false, blending: AdditiveBlending }), []);
  const beamsRef = useRef<InstancedMesh>(null);

  useEffect(
    () => () => {
      beamGeometry.dispose();
      beamMaterial.dispose();
      dust.dispose();
      dustMaterial.dispose();
    },
    [beamGeometry, beamMaterial, dust, dustMaterial],
  );

  useEffect(() => {
    const mesh = beamsRef.current;
    if (!mesh) return;
    members.forEach((member, i) => {
      QUATERNION.setFromEuler(EULER.set(member.rotation[0], member.rotation[1], member.rotation[2]));
      MATRIX.compose(POSITION.set(...member.position), QUATERNION, SCALE.set(...member.size));
      mesh.setMatrixAt(i, MATRIX);
      // Dark graphite bodies, worn silver collars and chords, near-black silhouettes far out: the metal reflects the
      // studio, so most faces stay dark while the rolled edges and the brighter joints catch the broad sources.
      mesh.setColorAt(i, member.family === 'silhouette' ? SILHOUETTE : member.finish ? SILVER : GRAPHITE);
    });
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    invalidate();
  }, [members, invalidate]);

  // The introduction owns the laptop while this scene is mounted.
  useEffect(() => {
    motion.cinematic.active = true;
    const root = document.documentElement;
    return () => {
      motion.cinematic.active = false;
      delete root.dataset.introLive;
      for (const name of ['--pane-x', '--pane-y', '--pane-s', '--pane-clip']) root.style.removeProperty(name);
    };
  }, []);

  useFrame(() => {
    if (!motion.active) return;
    const reduced = motion.reducedMotion;
    const progress = reduced ? 0 : motion.intro;
    const frame = evaluateIntro(progress, size, { yaw: motion.yaw, pitch: motion.pitch, reveal: reduced ? 1 : motion.reveal }, frameRef.current);

    const camera = get().camera;
    if (camera instanceof PerspectiveCamera) {
      if (camera.fov !== frame.camera.fov || camera.near !== 0.05 || camera.far !== 600) {
        camera.fov = frame.camera.fov;
        camera.near = 0.05;
        camera.far = 600;
        camera.updateProjectionMatrix();
      }
      camera.position.copy(frame.camera.position);
      camera.quaternion.copy(frame.camera.quaternion);
    }

    const c = motion.cinematic;
    c.active = true;
    c.root.position[0] = frame.laptop.position.x;
    c.root.position[1] = frame.laptop.position.y;
    c.root.position[2] = frame.laptop.position.z;
    c.root.rotation[0] = frame.laptop.rotation.x;
    c.root.rotation[1] = frame.laptop.rotation.y;
    c.root.rotation[2] = frame.laptop.rotation.z;
    c.root.scale = 1;
    c.openAngle = frame.laptop.openAngle;
    c.hinge.y = frame.laptop.hinge.y;
    c.hinge.z = frame.laptop.hinge.z;

    // Publish whether the intro is live and the pane opening for the page; only on change, and never through React.
    const root = document.documentElement;
    const live = reduced ? 'static' : 'true';
    if (published.current.live !== live) {
      published.current.live = live;
      root.dataset.introLive = live;
    }
    if (frame.pane && !reduced) {
      const gallery = document.getElementById('hackathons');
      const naturalTop = gallery ? documentTop(gallery) - window.scrollY : size.height;
      const x = frame.pane.left * size.width;
      const y = frame.pane.top * size.height - naturalTop;
      const s = frame.pane.width;
      const key = `${x.toFixed(2)}|${y.toFixed(2)}|${s.toFixed(5)}|${size.height}`;
      if (published.current.pane !== key) {
        published.current.pane = key;
        root.style.setProperty('--pane-x', `${x.toFixed(2)}px`);
        root.style.setProperty('--pane-y', `${y.toFixed(2)}px`);
        root.style.setProperty('--pane-s', s.toFixed(5));
        root.style.setProperty('--pane-clip', `${size.height}px`);
      }
    }
  }, -1);

  return (
    <>
      <color attach="background" args={[FIELD]} />
      <fogExp2 attach="fog" args={[FIELD, FOG_DENSITY]} />
      {/* One chalk-white key from high in the space, a cool negative fill from below, and a low hemisphere so the graphite never goes to pure black. */}
      <directionalLight position={[8, 40, 18]} intensity={3.0} color="#f4f3ee" />
      <directionalLight position={[-14, -30, -8]} intensity={0.4} color="#7f8aa3" />
      <hemisphereLight args={['#454b55', '#0b0c0f', 0.35]} />
      <instancedMesh ref={beamsRef} args={[beamGeometry, beamMaterial, members.length]} frustumCulled={false} />

      <points geometry={dust} material={dustMaterial} frustumCulled={false} />

      <CosmicSpace compact={compact} />
      <CosmicLights compact={compact} />
      <LaptopMesh />
    </>
  );
}
