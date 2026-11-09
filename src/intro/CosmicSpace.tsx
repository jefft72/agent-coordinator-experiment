import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  Points,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import { evaluateIntro, smoothstep, streakIntensity } from './intro-path';
import { motion } from '../scene/motion';
import { mulberry32 } from './structure';

const SKY_VERTEX = `
varying vec3 vRay;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vRay = world.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

// An inclined spiral disc: dense luminous arms are cut by turbulent dust lanes.
// All detail lives in world directions, so the camera moves through the sky.
const SKY_FRAGMENT = `
uniform vec3 uAxis;
uniform vec3 uRight;
uniform vec3 uUp;
uniform float uFade;
varying vec3 vRay;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
}
float fbm(vec2 p) {
  float n = 0.0, amplitude = 0.5;
  mat2 turn = mat2(0.8,-0.6,0.6,0.8);
  for (int i=0;i<5;i++) { n += noise(p)*amplitude; p=turn*p*2.07+17.3; amplitude*=0.5; }
  return n;
}
void main() {
  vec3 ray = normalize(vRay);
  float facing = dot(ray,uAxis);
  vec2 p = vec2(dot(ray,uRight),dot(ray,uUp)) / max(facing,0.08);
  p = mat2(0.91,-0.414,0.414,0.91)*p;
  p *= vec2(2.6,7.2);
  float r = length(p), angle = atan(p.y,p.x);
  float turbulence = fbm(p*4.3);
  float spiral = angle*2.0 - log(r+0.06)*4.3 + turbulence*1.6;
  float arm = pow(0.5+0.5*cos(spiral),9.0);
  float envelope = exp(-r*r*1.7) * smoothstep(0.0,0.4,facing);
  float dust = fbm(p*38.0 + vec2(turbulence*3.0));
  float fissure = smoothstep(0.13,0.72,dust);
  float veil = fbm(p*2.0+31.7);
  float density = envelope*(0.12+arm*1.45)*fissure;
  float core = exp(-r*r*180.0);
  vec3 cool = vec3(0.10,0.23,0.39);
  vec3 warm = vec3(0.86,0.49,0.25);
  vec3 color = mix(cool,warm,exp(-r*1.7))*density*0.85;
  color += vec3(0.85,0.91,1.0)*core*1.4;
  color += vec3(0.018,0.035,0.055)*envelope*veil;
  // Fine stars embedded in the arms and broken edges of the dust clouds.
  vec2 grid = p*360.0;
  vec2 cell = floor(grid), local = fract(grid)-0.5;
  float star = smoothstep(0.90,1.0,hash(cell))*exp(-dot(local,local)*105.0);
  color += star*envelope*(0.3+arm)*vec3(0.75,0.83,1.0)*2.5;
  color = vec3(0.0025,0.0035,0.006) + color*uFade;
  gl_FragColor = vec4(color,1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const STAR_VERTEX = `
attribute float aSize;
attribute float aWarm;
varying float vWarm;
uniform float uPixelRatio;
void main() {
  vWarm = aWarm;
  vec4 mv = modelViewMatrix*vec4(position,1.0);
  gl_PointSize = clamp(aSize*550.0/max(1.0,-mv.z),0.8,14.0)*uPixelRatio;
  gl_Position = projectionMatrix*mv;
}`;
const STAR_FRAGMENT = `
varying float vWarm;
uniform float uFade;
void main() {
  vec2 p = gl_PointCoord-0.5;
  float r=length(p);
  float core=exp(-r*r*90.0);
  float glow=exp(-r*r*16.0)*0.19;
  float cross=exp(-abs(p.x)*110.0-abs(p.y)*7.0)+exp(-abs(p.y)*110.0-abs(p.x)*7.0);
  float alpha=(core+glow+cross*0.12)*uFade;
  vec3 color=mix(vec3(0.48,0.70,1.0),vec3(1.0,0.80,0.51),vWarm);
  gl_FragColor=vec4(color,alpha);
  #include <colorspace_fragment>
}`;

const WARP_VERTEX = `
attribute vec3 aCentre;
attribute float aLength;
attribute float aWarm;
uniform float uWarp;
varying vec2 vUv;
varying float vWarm;
void main() {
  vUv=uv; vWarm=aWarm;
  vec3 axis=vec3(0.0,1.0,0.0);
  vec3 right=normalize(cross(normalize(cameraPosition-aCentre),axis));
  float length=mix(0.15,aLength,uWarp);
  float width=mix(0.025,0.36,uWarp);
  vec3 world=aCentre + right*position.x*width + axis*position.y*length;
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.0);
}`;
const WARP_FRAGMENT = `
uniform float uWarp;
varying vec2 vUv;
varying float vWarm;
void main() {
  float x=abs(vUv.x-0.5)*2.0;
  float y=abs(vUv.y-0.5)*2.0;
  float core=exp(-x*x*14.0);
  float halo=exp(-x*x*4.0)*0.2;
  float tips=pow(max(0.0,1.0-y*y),1.8);
  vec3 color=mix(vec3(0.30,0.68,1.0),vec3(1.0,0.82,0.52),vWarm);
  color=mix(color,vec3(0.90,0.97,1.0),core*0.65);
  gl_FragColor=vec4(color,(core+halo)*tips*uWarp*0.82);
  #include <colorspace_fragment>
}`;

function starField(count: number): BufferGeometry {
  const random = mulberry32(5101);
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const warmth = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const angle = random() * Math.PI * 2;
    const z = random() * 2 - 1;
    const radius = 100 + random() * 320;
    const ring = Math.sqrt(1 - z * z) * radius;
    positions.set([Math.cos(angle) * ring, z * radius - 90, Math.sin(angle) * ring], i * 3);
    sizes[i] = 0.3 + Math.pow(random(), 7) * 2.8;
    warmth[i] = Math.pow(random(), 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('aSize', new BufferAttribute(sizes, 1));
  geometry.setAttribute('aWarm', new BufferAttribute(warmth, 1));
  return geometry;
}

function warpField(count: number): InstancedBufferGeometry {
  const random = mulberry32(5227);
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0]), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), 2));
  geometry.setIndex([0, 1, 2, 2, 1, 3]);
  const centres = new Float32Array(count * 3);
  const lengths = new Float32Array(count);
  const warmth = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const angle = random() * Math.PI * 2;
    const radius = 7 + Math.pow(random(), 0.7) * 65;
    centres.set([Math.cos(angle) * radius, 30 - random() * 350, Math.sin(angle) * radius], i * 3);
    lengths[i] = 8 + random() * 44;
    warmth[i] = Math.pow(random(), 4);
  }
  geometry.setAttribute('aCentre', new InstancedBufferAttribute(centres, 3));
  geometry.setAttribute('aLength', new InstancedBufferAttribute(lengths, 1));
  geometry.setAttribute('aWarm', new InstancedBufferAttribute(warmth, 1));
  geometry.instanceCount = count;
  return geometry;
}

/** Resolved stars follow four spiral arms, in the same angular plane as the dust disc. */
function galaxyField(count: number, axis: Vector3, right: Vector3, up: Vector3): BufferGeometry {
  const random = mulberry32(9117);
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const warmth = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const radius = Math.pow(random(), 0.75) * 1.8;
    const arm = Math.floor(random() * 4) * Math.PI / 2;
    const angle = arm + Math.log(radius + 0.06) * 2.15 + (random() - 0.5) * 0.7;
    const x = Math.cos(angle) * radius / 2.6;
    const y = Math.sin(angle) * radius / 7.2;
    // Inverse of the shader's oblique-disc rotation.
    const dx = 0.91 * x - 0.414 * y;
    const dy = 0.414 * x + 0.91 * y;
    const point = axis.clone().addScaledVector(right, dx).addScaledVector(up, dy).normalize().multiplyScalar(440);
    positions.set([point.x, point.y, point.z], i * 3);
    sizes[i] = 0.1 + Math.pow(random(), 8) * 0.9;
    warmth[i] = Math.max(0.15, 1 - radius / 2) * random();
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('aSize', new BufferAttribute(sizes, 1));
  geometry.setAttribute('aWarm', new BufferAttribute(warmth, 1));
  return geometry;
}

/** Three curved filaments outside the subject corridor give the warp a changing silhouette. */
function curvedFilaments(): BufferGeometry {
  const positions: number[] = [];
  const uv: number[] = [];
  const warm: number[] = [];
  const indices: number[] = [];
  const steps = 160;
  for (let ribbon = 0; ribbon < 3; ribbon++) {
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const y = 20 - t * 350;
      const angle = t * 2.4 + ribbon * Math.PI * 2 / 3;
      const radius = 24 + ribbon * 7;
      for (const side of [-1, 1]) {
        const r = radius + side * 0.42;
        positions.push(Math.cos(angle) * r, y, Math.sin(angle) * r);
        uv.push((side + 1) / 2, t);
        warm.push(ribbon === 1 ? 0.9 : 0.15);
      }
      if (i < steps) {
        const k = ribbon * (steps + 1) * 2 + i * 2;
        indices.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  geometry.setAttribute('aWarm', new BufferAttribute(new Float32Array(warm), 1));
  geometry.setIndex(indices);
  return geometry;
}

const CURVE_VERTEX = `
attribute float aWarm;
varying vec2 vUv;
varying float vWarm;
void main() {
  vUv=uv; vWarm=aWarm;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
}`;

/** Procedural galaxy, three-dimensional stars, and depth-tested warp ribbons. */
export function CosmicSpace({ compact }: { compact: boolean }) {
  const skyRef = useRef<Mesh>(null);
  const warpRef = useRef<Mesh>(null);
  const starsRef = useRef<Points>(null);
  const galaxyRef = useRef<Points>(null);
  const curvesRef = useRef<Mesh>(null);
  const resources = useMemo(() => {
    const rest = evaluateIntro(0, compact ? { width: 390, height: 844 } : { width: 1440, height: 900 });
    const right = new Vector3(1, 0, 0).applyQuaternion(rest.camera.quaternion);
    const up = new Vector3(0, 1, 0).applyQuaternion(rest.camera.quaternion);
    const axis = new Vector3(0, 0, -1)
      .applyQuaternion(rest.camera.quaternion)
      .addScaledVector(right, compact ? -0.12 : -0.26)
      .addScaledVector(up, compact ? -0.12 : 0.08)
      .normalize();
    // Orthogonal tangent basis around the chosen world direction.
    const galaxyRight = right.clone().addScaledVector(axis, -right.dot(axis)).normalize();
    const galaxyUp = new Vector3().crossVectors(galaxyRight, axis).normalize();
    const sky = new ShaderMaterial({
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      side: BackSide,
      depthWrite: false,
      uniforms: {
        uAxis: { value: axis },
        uRight: { value: galaxyRight },
        uUp: { value: galaxyUp },
        uFade: { value: 1 },
      },
    });
    const stars = new ShaderMaterial({
      vertexShader: STAR_VERTEX,
      fragmentShader: STAR_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: {
        uFade: { value: 1 },
        uPixelRatio: { value: 1 },
      },
    });
    const warp = new ShaderMaterial({
      side: DoubleSide,
      vertexShader: WARP_VERTEX,
      fragmentShader: WARP_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: {
        uWarp: { value: 0 },
      },
    });
    const galaxy = stars.clone();
    const curves = warp.clone();
    curves.vertexShader = CURVE_VERTEX;
    return {
      sky,
      stars,
      warp,
      galaxy,
      curves,
      sphere: new SphereGeometry(480, 32, 20),
      starGeometry: starField(compact ? 7000 : 18000),
      galaxyGeometry: galaxyField(compact ? 9000 : 22000, axis, galaxyRight, galaxyUp),
      curveGeometry: curvedFilaments(),
      warpGeometry: warpField(compact ? 480 : 1400),
    };
  }, [compact]);
  useEffect(() => () => {
    for (const resource of Object.values(resources)) resource.dispose();
  }, [resources]);
  useFrame(({ camera, gl }) => {
    if (!motion.active) return;
    const p = motion.reducedMotion ? 0 : motion.intro;
    const sky = skyRef.current?.material as ShaderMaterial | undefined;
    const stars = starsRef.current?.material as ShaderMaterial | undefined;
    const ribbons = warpRef.current?.material as ShaderMaterial | undefined;
    const galaxy = galaxyRef.current?.material as ShaderMaterial | undefined;
    const curves = curvesRef.current?.material as ShaderMaterial | undefined;
    if (sky) sky.uniforms.uFade.value = 1 - smoothstep(0.60, 0.83, p);
    if (stars) {
      stars.uniforms.uFade.value = 0.85 * (1 - smoothstep(0.64, 0.84, p));
      stars.uniforms.uPixelRatio.value = gl.getPixelRatio();
    }
    if (galaxy) {
      galaxy.uniforms.uFade.value = 0.46 * (1 - smoothstep(0.60, 0.83, p));
      galaxy.uniforms.uPixelRatio.value = gl.getPixelRatio();
    }
    if (galaxyRef.current) galaxyRef.current.position.copy(camera.position);
    const warp = motion.reducedMotion ? 0 : streakIntensity(p);
    if (ribbons) ribbons.uniforms.uWarp.value = warp;
    if (curves) curves.uniforms.uWarp.value = warp * 0.65;
    if (warpRef.current) warpRef.current.visible = warp > 0.001;
    if (skyRef.current) skyRef.current.position.copy(camera.position);
  }, -0.5);
  return (
    <>
      <mesh ref={skyRef} geometry={resources.sphere} material={resources.sky} renderOrder={-20} frustumCulled={false} />
      <points ref={galaxyRef} geometry={resources.galaxyGeometry} material={resources.galaxy} frustumCulled={false} />
      <mesh ref={curvesRef} geometry={resources.curveGeometry} material={resources.curves} frustumCulled={false} />
      <points ref={starsRef} geometry={resources.starGeometry} material={resources.stars} frustumCulled={false} />
      <mesh ref={warpRef} geometry={resources.warpGeometry} material={resources.warp} frustumCulled={false} />
    </>
  );
}
