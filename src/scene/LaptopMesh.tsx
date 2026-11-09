import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  InstancedMesh,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  Shape,
  ShapeGeometry,
  TextureLoader,
  type Group,
  type Material,
  type Texture,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { withBase } from '../lib/base';
import { ALUMINIUM, ASSETS_MEASURE, BODY, LID_ARTWORK, LID_BACK, groupPose, hingePose, keyLayout, keyboardWell, layoutFor, speakers, trackpad, type Key, type Pose, type PoseParams } from './laptop';
import { motion } from './motion';
import { TERMINAL_INTERVAL_MS, TERMINAL_STATES } from './terminalSpec';
import { createTerminalPainter, type TerminalPainter } from './terminalTexture';

const DEG = Math.PI / 180;
const ASSETS_MARK_START = `${ASSETS_MEASURE}:start`;
const ASSETS_MARK_END = `${ASSETS_MEASURE}:end`;

export type ArtworkState = 'pending' | 'ready' | 'failed';

interface FrameState {
  group: Pose;
  params: PoseParams;
  pointer: { x: number; y: number };
  fold: number;
  reveal: number;
  /** The eased orientation following the reader's yaw and pitch. */
  yaw: number;
  pitch: number;
  seenVersion: number;
  seenReveal: number;
  settled: boolean;
  primed: boolean;
}

function freshPose(): Pose {
  return { position: [0, 0, 0], rotation: [0, 0, 0], scale: 1 };
}

function ease(current: number, target: number, rate: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-rate * dt));
}

function close(a: number, b: number, epsilon: number): boolean {
  return Math.abs(a - b) < epsilon;
}

function applyPose(object: Object3D, pose: Pose): void {
  object.position.set(pose.position[0], pose.position[1], pose.position[2]);
  object.rotation.set(pose.rotation[0], pose.rotation[1], pose.rotation[2]);
  object.scale.setScalar(pose.scale);
}

/** A rounded-rectangle shape centred at the origin. */
function roundedShape(width: number, height: number, radius: number): Shape {
  const shape = new Shape();
  const r = Math.min(radius, width / 2, height / 2);
  const x = -width / 2, y = -height / 2;
  shape.moveTo(x + r, y);
  shape.lineTo(x + width - r, y);
  shape.absarc(x + width - r, y + r, r, -Math.PI / 2, 0, false);
  shape.lineTo(x + width, y + height - r);
  shape.absarc(x + width - r, y + height - r, r, 0, Math.PI / 2, false);
  shape.lineTo(x + r, y + height);
  shape.absarc(x + r, y + height - r, r, Math.PI / 2, Math.PI, false);
  shape.lineTo(x, y + r);
  shape.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return shape;
}

/**
 * A slab with a rounded plan and rolled edges: three's standard bevelled
 * extrusion of the plan, shrunk so the bevel brings it back to the exact
 * outer size, centred on the origin with its thickness along z.
 */
function roundedSlab(width: number, length: number, thickness: number, planRadius: number, edgeRadius: number, holes: Shape[] = []): ExtrudeGeometry {
  const shape = roundedShape(width - 2 * edgeRadius, length - 2 * edgeRadius, planRadius - edgeRadius);
  shape.holes.push(...holes);
  const geometry = new ExtrudeGeometry(shape, {
    depth: thickness - 2 * edgeRadius,
    bevelEnabled: true,
    bevelThickness: edgeRadius,
    bevelSize: edgeRadius,
    bevelSegments: 5,
    curveSegments: 10,
  });
  geometry.translate(0, 0, -(thickness - 2 * edgeRadius) / 2);
  return geometry;
}

/** A flat rounded rectangle whose UVs run 0..1 across it, for a textured face. */
function roundedFace(width: number, height: number, radius: number): ShapeGeometry {
  const geometry = new ShapeGeometry(roundedShape(width, height, radius), 10);
  const position = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, position.getX(i) / width + 0.5, position.getY(i) / height + 0.5);
  }
  uv.needsUpdate = true;
  return geometry;
}

function canvasTexture(canvas: HTMLCanvasElement, anisotropy: number): CanvasTexture {
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = anisotropy;
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  return texture;
}

/** A small tiling dot pattern for the speaker grilles. */
function grilleTexture(anisotropy: number): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = ALUMINIUM.color;
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#2a2c31';
    for (let j = 0; j < 4; j++) {
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(8 + i * 16 + (j % 2) * 8, 8 + j * 16, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const texture = canvasTexture(canvas, anisotropy);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  return texture;
}

/** Draws an arrow glyph pointing the named way, centred in a cell of the given size. */
function arrowGlyph(ctx: CanvasRenderingContext2D, label: string, cx: number, cy: number, size: number): void {
  const r = size * 0.16;
  const turn = { up: -Math.PI / 2, down: Math.PI / 2, left: Math.PI, right: 0 }[label] ?? 0;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(turn);
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.lineTo(-r * 0.7, -r * 0.85);
  ctx.lineTo(-r * 0.7, r * 0.85);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * The keycap legends as one atlas: a square cell per key, lettered in soft
 * white in the site's own face, with modifier words small and the arrows
 * as glyphs. Returns the atlas and each key's cell as UV bounds.
 */
function legendAtlas(keys: Key[], anisotropy: number): { texture: CanvasTexture; cells: Array<[number, number, number, number]> } {
  const columns = 10;
  const cell = 96;
  const rows = Math.ceil(keys.length / columns);
  const canvas = document.createElement('canvas');
  canvas.width = columns * cell;
  canvas.height = rows * cell;
  const ctx = canvas.getContext('2d');
  const cells: Array<[number, number, number, number]> = [];
  keys.forEach((key, i) => {
    const col = i % columns, row = Math.floor(i / columns);
    const x = col * cell, y = row * cell;
    // Canvas rows run down; texture v runs up.
    cells.push([x / canvas.width, 1 - (y + cell) / canvas.height, (x + cell) / canvas.width, 1 - y / canvas.height]);
    if (!ctx || key.kind === 'blank') return;
    ctx.fillStyle = 'rgba(245, 245, 242, 0.8)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (key.kind === 'arrow') {
      arrowGlyph(ctx, key.label, x + cell / 2, y + cell / 2, cell);
    } else if (key.kind === 'word') {
      ctx.font = `500 ${key.label.length > 6 ? 15 : 18}px "Archivo", "Helvetica Neue", Arial, sans-serif`;
      ctx.fillText(key.label, x + cell / 2, y + cell * 0.66);
    } else {
      ctx.font = `500 40px "Archivo", "Helvetica Neue", Arial, sans-serif`;
      ctx.fillText(key.label, x + cell / 2, y + cell / 2 + 2);
    }
  });
  return { texture: canvasTexture(canvas, anisotropy), cells };
}

/** One merged geometry of square legend quads, each a hair above its keycap and mapped to its atlas cell. */
function legendGeometry(keys: Key[], cells: Array<[number, number, number, number]>): BufferGeometry {
  const position = new Float32Array(keys.length * 12);
  const uv = new Float32Array(keys.length * 8);
  const index = new Uint16Array(keys.length * 6);
  const y = -BODY.keyboard.wellDepth + BODY.keyboard.keyHeight + 0.0004;
  keys.forEach((key, i) => {
    const side = Math.min(key.w, key.d) * 0.92;
    const [u0, v0, u1, v1] = cells[i];
    // Front-left, front-right, back-right, back-left: counterclockwise seen from above, text top toward the back.
    const corners = [
      [key.x - side / 2, key.z + side / 2, u0, v0],
      [key.x + side / 2, key.z + side / 2, u1, v0],
      [key.x + side / 2, key.z - side / 2, u1, v1],
      [key.x - side / 2, key.z - side / 2, u0, v1],
    ];
    corners.forEach(([x, z, u, v], k) => {
      position.set([x, y, z], i * 12 + k * 3);
      uv.set([u, v], i * 8 + k * 2);
    });
    index.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
  geometry.setIndex(new BufferAttribute(index, 1));
  geometry.computeVertexNormals();
  return geometry;
}

interface Assets {
  base: ExtrudeGeometry;
  well: BoxGeometry;
  keyCap: RoundedBoxGeometry;
  keys: Matrix4[];
  legends: BufferGeometry;
  legendMaterial: MeshBasicMaterial;
  pad: ShapeGeometry;
  padSeam: ShapeGeometry;
  grille: PlaneGeometry;
  barrel: CylinderGeometry;
  lid: ExtrudeGeometry;
  bezel: ShapeGeometry;
  screen: PlaneGeometry;
  lidBack: ShapeGeometry;
  aluminium: MeshStandardMaterial;
  dark: MeshStandardMaterial;
  key: MeshStandardMaterial;
  glass: MeshStandardMaterial;
  seam: MeshStandardMaterial;
  grilleMaterial: MeshStandardMaterial;
  bezelMaterial: MeshStandardMaterial;
  screenMaterial: MeshBasicMaterial;
  lidBackMaterial: MeshStandardMaterial;
  /** The terminal's current mock state. */
  scene(): number;
  /** Repaints the screen in the given state and marks its texture for upload. */
  repaint(state: number): void;
  /** Advances to the next mock state and repaints. */
  advance(): void;
  /** True once the wallpaper and the terminal font have arrived. */
  assetsReady(): boolean;
  /** Whether the photographed lid artwork has arrived; the lid back is plain silver until it does. */
  lidArtwork(): ArtworkState;
  /** Registers the callback run when the wallpaper, font, or lid artwork arrives, after the screen has been repainted. */
  onAssets(callback: () => void): void;
  dispose(): void;
}

function createAssets(anisotropy: number): Assets {
  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];
  const textures: Texture[] = [];
  const g = <T extends BufferGeometry>(geometry: T): T => {
    geometries.push(geometry);
    return geometry;
  };
  const m = <T extends Material>(material: T): T => {
    materials.push(material);
    return material;
  };
  const t = <T extends Texture>(texture: T): T => {
    textures.push(texture);
    return texture;
  };

  const well = keyboardWell();
  const wellHole = roundedShape(well.width, well.depth, 0.03);
  // The hole is cut in the plan, whose y runs toward the back of the deck once the slab is turned flat.
  const holePath = new Shape(wellHole.getPoints(8).map((p) => p.set(p.x + well.x, -(p.y + well.z))));
  const base = g(roundedSlab(BODY.width, BODY.depth, BODY.height, BODY.planRadius, BODY.edgeRadius, [holePath]));
  base.rotateX(-Math.PI / 2);
  base.translate(0, -BODY.height / 2, 0);

  const wellFloor = g(new BoxGeometry(well.width, 0.06, well.depth));
  const keyCap = g(new RoundedBoxGeometry(1, 1, 1, 2, 0.14));
  const layout = keyLayout();
  const atlas = legendAtlas(layout, anisotropy);
  t(atlas.texture);
  const legends = g(legendGeometry(layout, atlas.cells));
  const legendMaterial = m(new MeshBasicMaterial({ map: atlas.texture, transparent: true, depthWrite: false, toneMapped: false }));
  const keys = layout.map((key) => {
    const matrix = new Matrix4();
    const y = -BODY.keyboard.wellDepth + BODY.keyboard.keyHeight / 2;
    matrix.makeScale(key.w, BODY.keyboard.keyHeight, key.d);
    matrix.setPosition(key.x, y, key.z);
    return matrix;
  });
  const padSpec = trackpad();
  const pad = g(roundedFace(padSpec.width, padSpec.depth, 0.03));
  pad.rotateX(-Math.PI / 2);
  const padSeam = g(roundedFace(padSpec.width + 0.012, padSpec.depth + 0.012, 0.036));
  padSeam.rotateX(-Math.PI / 2);
  const grille = g(new PlaneGeometry(BODY.speaker.width, well.depth - 0.04));
  grille.rotateX(-Math.PI / 2);
  const barrel = g(new CylinderGeometry(BODY.hinge.radius, BODY.hinge.radius, BODY.hinge.length, 24));
  barrel.rotateZ(Math.PI / 2);

  const L = BODY.lid;
  const lid = g(roundedSlab(BODY.width, L.height, L.thickness, L.planRadius, L.edgeRadius));
  lid.translate(0, L.height / 2, 0);
  const bezel = g(roundedFace(BODY.width - 2 * L.rim, L.height - 2 * L.rim, L.planRadius - L.rim));
  bezel.translate(0, L.height / 2, L.thickness / 2 + 0.0006);
  const S = BODY.screen;
  const screen = g(new PlaneGeometry(S.width, S.height));
  screen.translate(0, L.height - S.top - S.height / 2, L.thickness / 2 + 0.0012);
  const lidBack = g(roundedFace(LID_BACK.width, LID_BACK.height, LID_BACK.radius));
  lidBack.rotateY(Math.PI);
  lidBack.translate(0, L.height / 2, LID_BACK.offset);

  const aluminium = m(new MeshStandardMaterial({ color: new Color(ALUMINIUM.color), metalness: ALUMINIUM.metalness, roughness: ALUMINIUM.roughness, envMapIntensity: 1 }));
  const dark = m(new MeshStandardMaterial({ color: new Color('#111215'), metalness: 0.2, roughness: 0.75 }));
  const key = m(new MeshStandardMaterial({ color: new Color('#141519'), metalness: 0.1, roughness: 0.5 }));
  const glass = m(new MeshStandardMaterial({ color: new Color('#c6c9ce'), metalness: 0.75, roughness: 0.22 }));
  const seam = m(new MeshStandardMaterial({ color: new Color('#5a5d63'), metalness: 0.6, roughness: 0.5 }));
  const grilleMap = t(grilleTexture(anisotropy));
  grilleMap.repeat.set(2.5, 20);
  const grilleMaterial = m(new MeshStandardMaterial({ map: grilleMap, metalness: 0.85, roughness: 0.45 }));
  const bezelMaterial = m(new MeshStandardMaterial({ color: new Color('#050608'), metalness: 0.3, roughness: 0.22 }));
  // Silver until the photograph arrives, then the artwork replaces the colour and the metal response.
  const lidBackMaterial = m(new MeshStandardMaterial({ color: new Color(ALUMINIUM.color), metalness: ALUMINIUM.metalness, roughness: ALUMINIUM.roughness, side: DoubleSide }));
  let scene = 0;
  let wake: () => void = () => undefined;
  let lidArtwork: ArtworkState = 'pending';
  let disposed = false;
  new TextureLoader().load(
    withBase(LID_ARTWORK.path),
    (texture) => {
      if (disposed) {
        texture.dispose();
        return;
      }
      texture.colorSpace = SRGBColorSpace;
      texture.anisotropy = anisotropy;
      t(texture);
      lidBackMaterial.map = texture;
      lidBackMaterial.color.set('#ffffff');
      lidBackMaterial.metalness = LID_ARTWORK.metalness;
      lidBackMaterial.roughness = LID_ARTWORK.roughness;
      lidBackMaterial.envMapIntensity = LID_ARTWORK.envMapIntensity;
      lidBackMaterial.needsUpdate = true;
      lidArtwork = 'ready';
      wake();
    },
    undefined,
    () => {
      lidArtwork = 'failed';
      wake();
    },
  );
  const terminal: TerminalPainter = createTerminalPainter(() => {
    repaint(scene);
    wake();
  });
  const terminalTexture = t(canvasTexture(terminal.canvas, anisotropy));
  const screenMaterial = m(new MeshBasicMaterial({ map: terminalTexture, toneMapped: false }));
  const repaint = (state: number) => {
    scene = state;
    terminal.paint(state);
    terminalTexture.needsUpdate = true;
  };

  return {
    base,
    well: wellFloor,
    keyCap,
    keys,
    legends,
    legendMaterial,
    pad,
    padSeam,
    grille,
    barrel,
    lid,
    bezel,
    screen,
    lidBack,
    aluminium,
    dark,
    key,
    glass,
    seam,
    grilleMaterial,
    bezelMaterial,
    screenMaterial,
    lidBackMaterial,
    scene: () => scene,
    repaint,
    advance: () => repaint((scene + 1) % TERMINAL_STATES.length),
    assetsReady: () => terminal.assetsReady,
    lidArtwork: () => lidArtwork,
    onAssets: (callback) => {
      wake = callback;
    },
    dispose: () => {
      disposed = true;
      terminal.dispose();
      for (const texture of textures) texture.dispose();
      for (const material of materials) material.dispose();
      for (const geometry of geometries) geometry.dispose();
    },
  };
}

/**
 * The laptop mesh: one hierarchy of base, hinge, and lid posed every frame from
 * the shared motion state. The group eases the scroll fold, the pointer, and
 * the reader's yaw and pitch toward their targets with short finite easing
 * (no inertia: the object follows the pointer closely and stops where it is
 * released) and writes the result as a rigid pose. Rendering is on demand:
 * a frame is requested whenever the store changes, an eased value is still
 * moving, or the terminal advanced to its next mock state, and nothing is
 * requested once everything has settled (a pointer held still included),
 * the opening is covered, or the document is hidden. Under reduced motion the poses are written straight
 * from the store, so a drag or a key press moves the object at once, and
 * the terminal holds its first state.
 */
export function LaptopMesh() {
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const gl = useThree((s) => s.gl);
  const compact = size.width < 768;
  const layout = useMemo(() => layoutFor(compact), [compact]);

  const [assets] = useState(() => {
    performance.mark(ASSETS_MARK_START);
    const built = createAssets(gl.capabilities.getMaxAnisotropy());
    performance.mark(ASSETS_MARK_END);
    performance.measure(ASSETS_MEASURE, ASSETS_MARK_START, ASSETS_MARK_END);
    return built;
  });

  useEffect(() => {
    const root = document.documentElement;
    const mark = () => {
      root.dataset.terminalScene = String(assets.scene());
      root.dataset.terminalAssets = assets.assetsReady() ? 'ready' : 'pending';
      root.dataset.lidArtwork = assets.lidArtwork();
    };
    assets.onAssets(() => {
      mark();
      invalidate();
    });
    assets.repaint(0);
    mark();
    // The mock advances every 2200 ms, as the source did, only while the opening is on screen, the document is
    // visible, and motion is allowed; each advance repaints the screen once and asks for one frame.
    const timer = window.setInterval(() => {
      if (!motion.active || motion.reducedMotion || document.hidden) return;
      assets.advance();
      mark();
      invalidate();
    }, TERMINAL_INTERVAL_MS);
    return () => {
      window.clearInterval(timer);
      delete root.dataset.terminalScene;
      delete root.dataset.terminalAssets;
      delete root.dataset.lidArtwork;
    };
  }, [assets, invalidate]);

  useEffect(() => () => assets.dispose(), [assets]);

  const groupRef = useRef<Group>(null);
  const hingeRef = useRef<Group>(null);
  const keysRef = useRef<InstancedMesh>(null);
  const stateRef = useRef<FrameState | null>(null);
  useEffect(() => {
    stateRef.current = {
      group: freshPose(),
      params: { reveal: 1, fold: 0, yaw: motion.yaw, pitch: motion.pitch, pointerX: 0, pointerY: 0 },
      pointer: { x: 0, y: 0 },
      fold: motion.fold,
      reveal: motion.reveal,
      yaw: motion.yaw,
      pitch: motion.pitch,
      seenVersion: -1,
      seenReveal: NaN,
      settled: false,
      primed: false,
    };
    return () => {
      stateRef.current = null;
    };
  }, [layout]);

  useEffect(() => {
    const mesh = keysRef.current;
    if (!mesh) return;
    assets.keys.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [assets]);

  // Wake the demand renderer when the store changes or a value is still easing.
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const state = stateRef.current;
      if (state && motion.active) {
        if (motion.version !== state.seenVersion || motion.reveal !== state.seenReveal || !state.settled) {
          state.seenVersion = motion.version;
          state.seenReveal = motion.reveal;
          invalidate();
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [invalidate]);

  useFrame((_, delta) => {
    const state = stateRef.current;
    const group = groupRef.current;
    const hinge = hingeRef.current;
    if (!state || !group || !hinge || !motion.active) return;
    if (motion.cinematic.active) {
      // The introduction owns the object: its root pose, its hinge pivot, and the lid's angle.
      const c = motion.cinematic;
      applyPose(group, c.root);
      hinge.position.set(0, c.hinge.y, c.hinge.z);
      hinge.rotation.set(-(c.openAngle - 90) * DEG, 0, 0);
      state.settled = true;
      return;
    }
    const dt = Math.min(delta, 1 / 30);
    const reduced = motion.reducedMotion;
    const pointerX = !reduced && motion.pointer.active ? motion.pointer.x : 0;
    const pointerY = !reduced && motion.pointer.active ? motion.pointer.y : 0;
    const targetReveal = reduced ? 1 : motion.reveal;

    if (reduced || !state.primed) {
      state.pointer.x = pointerX;
      state.pointer.y = pointerY;
      state.fold = motion.fold;
      state.yaw = motion.yaw;
      state.pitch = motion.pitch;
      state.reveal = targetReveal;
      state.primed = true;
    } else {
      state.pointer.x = ease(state.pointer.x, pointerX, 5, dt);
      state.pointer.y = ease(state.pointer.y, pointerY, 5, dt);
      state.fold = ease(state.fold, motion.fold, 22, dt);
      // Tight enough to feel attached to the pointer, soft enough that key presses read as turns rather than jumps.
      state.yaw = ease(state.yaw, motion.yaw, 18, dt);
      state.pitch = ease(state.pitch, motion.pitch, 18, dt);
      state.reveal = targetReveal;
    }
    // A held-still pointer settles like anything else: the next movement bumps the store's version and wakes a frame.
    state.settled =
      close(state.pointer.x, pointerX, 0.002) &&
      close(state.pointer.y, pointerY, 0.002) &&
      close(state.fold, motion.fold, 0.001) &&
      close(state.yaw, motion.yaw, 0.02) &&
      close(state.pitch, motion.pitch, 0.02);
    if (state.settled) {
      state.pointer.x = pointerX;
      state.pointer.y = pointerY;
      state.fold = motion.fold;
      state.yaw = motion.yaw;
      state.pitch = motion.pitch;
    }

    const params = state.params;
    params.reveal = state.reveal;
    params.fold = state.fold;
    params.yaw = state.yaw;
    params.pitch = state.pitch;
    params.pointerX = state.pointer.x;
    params.pointerY = state.pointer.y;
    applyPose(group, groupPose(layout, size, params, state.group));
    applyPose(hinge, hingePose());
  });

  const well = keyboardWell();
  const padSpec = trackpad();
  const hingeAt = hingePose();

  return (
    <group ref={groupRef}>
      <mesh geometry={assets.base} material={assets.aluminium} frustumCulled={false} />
      <mesh geometry={assets.well} material={assets.dark} position={[well.x, -BODY.keyboard.wellDepth - 0.03, well.z]} frustumCulled={false} />
      <instancedMesh ref={keysRef} args={[assets.keyCap, assets.key, assets.keys.length]} frustumCulled={false} />
      <mesh geometry={assets.legends} material={assets.legendMaterial} frustumCulled={false} />
      <mesh geometry={assets.padSeam} material={assets.seam} position={[padSpec.x, 0.0004, padSpec.z]} frustumCulled={false} />
      <mesh geometry={assets.pad} material={assets.glass} position={[padSpec.x, 0.0009, padSpec.z]} frustumCulled={false} />
      {speakers().map((grille) => (
        <mesh key={grille.x} geometry={assets.grille} material={assets.grilleMaterial} position={[grille.x, 0.0006, grille.z]} frustumCulled={false} />
      ))}
      <mesh geometry={assets.barrel} material={assets.dark} position={[hingeAt.position[0], hingeAt.position[1], hingeAt.position[2]]} frustumCulled={false} />
      <group ref={hingeRef}>
        <mesh geometry={assets.lid} material={assets.aluminium} frustumCulled={false} />
        <mesh geometry={assets.bezel} material={assets.bezelMaterial} frustumCulled={false} />
        <mesh geometry={assets.screen} material={assets.screenMaterial} frustumCulled={false} />
        <mesh geometry={assets.lidBack} material={assets.lidBackMaterial} frustumCulled={false} />
      </group>
    </group>
  );
}
