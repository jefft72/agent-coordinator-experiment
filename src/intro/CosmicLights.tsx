import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { AdditiveBlending, BoxGeometry, Color, Euler, InstancedMesh, Matrix4, PointLight, Quaternion, ShaderMaterial, Vector3 } from 'three';
import { motion } from '../scene/motion';
import { buildMembers } from './structure';

const VERTEX = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const FRAGMENT = /* glsl */ `
  uniform vec3 scanY;
  uniform vec3 strength;
  uniform vec3 amber;
  uniform vec3 ice;
  uniform vec3 cyan;
  uniform float gain;
  varying vec3 vWorld;

  void main() {
    // Finite travelling bands reveal the architecture one depth layer at a
    // time. There is no time uniform: reversing scroll reverses each sweep.
    vec3 distanceToScan = abs(vec3(vWorld.y) - scanY);
    vec3 bands = (vec3(1.0) - smoothstep(vec3(1.8), vec3(15.0), distanceToScan)) * strength;
    float brightness = dot(bands, vec3(1.0));
    if (brightness < 0.003) discard;
    vec3 colour = (amber * bands.x + ice * bands.y + cyan * bands.z) / max(brightness, 0.001);
    // Distance attenuation keeps the far lattice present without turning
    // every rib into an equally bright line across the image.
    float depth = length(cameraPosition - vWorld);
    float atmosphere = exp(-depth * 0.014);
    gl_FragColor = vec4(colour * (1.4 + brightness), brightness * atmosphere * gain);
    #include <colorspace_fragment>
  }
`;

/** A broad smooth pulse in scroll space, with zero slope at both ends. */
function sweep(progress: number, centre: number, halfWidth: number): number {
  const x = Math.abs(progress - centre) / halfWidth;
  if (x >= 1) return 0;
  const c = Math.cos(x * Math.PI * 0.5);
  return c * c;
}

/**
 * Two edge filaments on selected existing beams, following their exact
 * orientation. Their small cross sections sit just outside the opaque
 * structure and inherit its protected central corridor.
 */
function edgeMatrices(compact: boolean): Matrix4[] {
  const result: Matrix4[] = [];
  const rotation = new Quaternion();
  const position = new Vector3();
  const scale = new Vector3();
  const members = buildMembers();
  for (let i = 0; i < members.length; i++) {
    const member = members[i];
    if (member.family === 'silhouette' || member.family === 'arrival') continue;
    // Keep coherent near frames; the larger side corridors only need a few
    // marked ribs to reveal their depth. Phones carry half the distant ribs.
    if (member.family !== 'near' && i % (compact ? 8 : 4) !== 0) continue;
    const axis = member.size.indexOf(Math.max(...member.size));
    const crossA = (axis + 1) % 3;
    const crossB = (axis + 2) % 3;
    rotation.setFromEuler(new Euler(...member.rotation));
    for (const sign of [-1, 1]) {
      position.set(0, 0, 0);
      position.setComponent(crossA, sign * (member.size[crossA] * 0.5 + 0.045));
      position.setComponent(crossB, member.size[crossB] * 0.5 + 0.045);
      position.applyQuaternion(rotation);
      position.x += member.position[0];
      position.y += member.position[1];
      position.z += member.position[2];
      scale.setScalar(compact ? 0.075 : 0.055);
      scale.setComponent(axis, member.size[axis]);
      result.push(new Matrix4().compose(position, rotation, scale));
    }
  }
  return result;
}

export interface CosmicLightsProps {
  compact: boolean;
}

/**
 * Three deliberate passages of light across the silver machine and the
 * architecture. These are real local lights, accompanied by narrow luminous
 * edges on the surrounding frames, not a screen-wide flash. Everything is
 * driven by the same native scroll pose as the laptop and settles before
 * the terminal approach. Reduced motion leaves the original calm lighting.
 */
export function CosmicLights({ compact }: CosmicLightsProps) {
  const warm = useRef<PointLight>(null);
  const cool = useRef<PointLight>(null);
  const accents = useRef<InstancedMesh>(null);
  const invalidate = useThree((state) => state.invalidate);
  const matrices = useMemo(() => edgeMatrices(compact), [compact]);
  const geometry = useMemo(() => new BoxGeometry(1, 1, 1), []);
  const material = useMemo(() => new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    blending: AdditiveBlending,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      scanY: { value: new Vector3(-104, -170, -229) },
      strength: { value: new Vector3() },
      amber: { value: new Color('#efc391') },
      ice: { value: new Color('#e5f0ff') },
      cyan: { value: new Color('#9bd7df') },
      gain: { value: compact ? 0.6 : 0.78 },
    },
  }), [compact]);

  useEffect(() => {
    const mesh = accents.current;
    if (!mesh) return;
    matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    invalidate();
  }, [matrices, invalidate]);

  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);

  // IntroScene at -1 has already written the cinematic pose; the laptop
  // applies it at the default priority after these lights have followed it.
  useFrame(() => {
    const p = motion.intro;
    const enabled = motion.active && !motion.reducedMotion;
    const a = enabled ? sweep(p, 0.34, 0.065) : 0;
    const b = enabled ? sweep(p, 0.47, 0.068) : 0;
    const c = enabled ? sweep(p, 0.61, 0.065) : 0;
    const root = motion.cinematic.root.position;
    if (warm.current) {
      // The key traverses the lid from left to right during each passage.
      const travel = (p - 0.34) / 0.065;
      warm.current.position.set(root[0] - 4 + Math.max(-1, Math.min(1, travel)) * 3.5, root[1] + 4.5, root[2] + 2.5);
      warm.current.intensity = a * 145 + c * 36;
    }
    if (cool.current) {
      const travel = (p - 0.47) / 0.068;
      cool.current.position.set(root[0] + 4.5 - Math.max(-1, Math.min(1, travel)) * 3, root[1] + 3.8, root[2] - 2);
      cool.current.intensity = b * 190 + c * 120;
    }
    const mesh = accents.current;
    if (mesh) {
      mesh.visible = a + b + c > 0.003;
      const uniforms = (mesh.material as ShaderMaterial).uniforms;
      (uniforms.strength.value as Vector3).set(a, b, c);
      (uniforms.scanY.value as Vector3).set(-104 - (p - 0.34) * 260, -170 - (p - 0.47) * 280, -229 - (p - 0.61) * 240);
    }
  }, -0.5);

  return (
    <>
      <pointLight ref={warm} color="#efc391" intensity={0} distance={32} decay={2} />
      <pointLight ref={cool} color="#c7e6f2" intensity={0} distance={36} decay={2} />
      <instancedMesh ref={accents} args={[geometry, material, matrices.length]} frustumCulled={false} visible={false} />
    </>
  );
}
