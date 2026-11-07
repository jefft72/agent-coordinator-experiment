import {
  BackSide,
  Color,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type Texture,
  type WebGLRenderer,
} from 'three';

/**
 * Authored studio environment, prefiltered once with PMREM. No external HDR.
 *
 * The enclosure is one smooth neutral studio shaded per fragment, so the
 * satin aluminium reflects broad light-to-dark gradients with no visible
 * cards or facets, and the paper stickers receive even diffuse light. A
 * graded base (pale overhead, mid grey horizon, dark grey floor) gives the
 * rolled edges their sweep from a bright top edge to a graphite underside.
 * One generous overhead softbox sits above and a little behind the machine:
 * the keyboard deck, pitched toward the camera, mirrors it as a broad
 * silver midtone, and the lid's front rim catches its edge. One soft disc
 * just right of the camera axis is the key light for the surfaces that
 * face the viewer. A broad low fill on the camera's side, down and to the
 * left, is what the lid's back mirrors in its sticker-facing pose, so the
 * exposed metal between the stickers stays visibly silver rather than
 * reflecting a black floor. A cooler fill high on the right lifts the
 * surfaces that turn away, and one narrow cool strip far to the left is the
 * only hard-edged source, landing as a crisp line on the edges that face
 * left. The screen is unlit and does not read any of this.
 */
export interface SceneEnvironment {
  texture: Texture;
  dispose: () => void;
}

type Vec3 = [number, number, number];

/** Directions from the object; the camera looks down -z, so +z is toward the camera. */
export const OVERHEAD_DIRECTION: Vec3 = unit([0, 0.86, -0.5]);
export const KEY_DIRECTION: Vec3 = direction(10, 4);
export const LOW_FILL_DIRECTION: Vec3 = unit([-0.55, -0.5, -0.15]);
export const FILL_DIRECTION: Vec3 = unit([0.55, 0.7, -0.45]);
export const COOL_LIGHT: Vec3 = [-30, 8, -6];

function unit(v: Vec3): Vec3 {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

/** A unit direction from azimuth (degrees right of the camera axis, toward the camera at 0) and elevation. */
function direction(azimuth: number, elevation: number): Vec3 {
  const az = (azimuth * Math.PI) / 180;
  const el = (elevation * Math.PI) / 180;
  return [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
}

/** The overhead softbox: fully lit inside the inner angle, fading out by the outer. */
export const OVERHEAD_INNER = 20;
export const OVERHEAD_OUTER = 52;
/** The key disc near the camera axis. */
export const KEY_INNER = 12;
export const KEY_OUTER = 34;

const SKY_VERTEX = /* glsl */ `
  varying vec3 vDirection;
  void main() {
    vDirection = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAGMENT = /* glsl */ `
  uniform vec3 top;
  uniform vec3 horizon;
  uniform vec3 floorColor;
  uniform vec3 overhead;
  uniform vec3 key;
  uniform vec3 lowFill;
  uniform vec3 fill;
  uniform vec3 overheadDirection;
  uniform vec3 keyDirection;
  uniform vec3 lowFillDirection;
  uniform vec3 fillDirection;
  uniform float overheadInner;
  uniform float overheadOuter;
  uniform float keyInner;
  uniform float keyOuter;
  varying vec3 vDirection;
  void main() {
    vec3 d = normalize(vDirection);
    vec3 c = d.y >= 0.0 ? mix(horizon, top, pow(d.y, 0.7)) : mix(horizon, floorColor, pow(-d.y, 0.6));
    float o = smoothstep(overheadOuter, overheadInner, dot(d, overheadDirection)) * 1.15;
    float k = smoothstep(keyOuter, keyInner, dot(d, keyDirection)) * 0.9;
    float l = pow(max(0.0, dot(d, lowFillDirection)), 2.2) * 0.8;
    float f = pow(max(0.0, dot(d, fillDirection)), 3.0) * 0.25;
    gl_FragColor = vec4(c + overhead * o + key * k + lowFill * l + fill * f, 1.0);
  }
`;

/** The studio is shaded per fragment, so its gradients have no facets for a polished surface to reveal. */
function paintedStudio(radius: number): { geometry: SphereGeometry; material: ShaderMaterial } {
  const geometry = new SphereGeometry(radius, 32, 16);
  const cos = (degrees: number) => Math.cos((degrees * Math.PI) / 180);
  const material = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: new Color('#aeb2b9') },
      horizon: { value: new Color('#3a3c41') },
      floorColor: { value: new Color('#1c1d21') },
      overhead: { value: new Color('#ffffff') },
      key: { value: new Color('#ffffff') },
      lowFill: { value: new Color('#d9dce1') },
      fill: { value: new Color('#c9d3e2') },
      overheadDirection: { value: new Vector3(...OVERHEAD_DIRECTION) },
      keyDirection: { value: new Vector3(...KEY_DIRECTION) },
      lowFillDirection: { value: new Vector3(...LOW_FILL_DIRECTION) },
      fillDirection: { value: new Vector3(...FILL_DIRECTION) },
      overheadInner: { value: cos(OVERHEAD_INNER) },
      overheadOuter: { value: cos(OVERHEAD_OUTER) },
      keyInner: { value: cos(KEY_INNER) },
      keyOuter: { value: cos(KEY_OUTER) },
    },
    vertexShader: SKY_VERTEX,
    fragmentShader: SKY_FRAGMENT,
  });
  return { geometry, material };
}

export function createEnvironment(renderer: WebGLRenderer): SceneEnvironment {
  const scene = new Scene();
  const studio = paintedStudio(40);
  const strip = new PlaneGeometry(1.4, 22);
  const stripMaterial = new MeshBasicMaterial({ color: new Color('#d6e4ff').multiplyScalar(3) });
  const stripMesh = new Mesh(strip, stripMaterial);
  stripMesh.position.set(COOL_LIGHT[0], COOL_LIGHT[1], COOL_LIGHT[2]);
  stripMesh.lookAt(0, 0, 0);
  scene.add(new Mesh(studio.geometry, studio.material));
  scene.add(stripMesh);

  const pmrem = new PMREMGenerator(renderer);
  const target = pmrem.fromScene(scene, 0.04, 0.1, 100);
  pmrem.dispose();
  studio.geometry.dispose();
  studio.material.dispose();
  strip.dispose();
  stripMaterial.dispose();

  return {
    texture: target.texture,
    dispose: () => target.dispose(),
  };
}
