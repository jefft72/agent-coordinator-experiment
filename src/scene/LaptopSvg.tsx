import { useMemo } from 'react';
import { withBase } from '../lib/base';
import { BODY, LID_ARTWORK, layoutFor, lidBackPoint, lidMatrix, project, projectedFaces, transformPoint, type Face, type Mat4, type ScreenPoint, type Vec3, type Viewport } from './laptop';
import { PALETTE } from './terminalSpec';
import './scene-fallback.css';
/** Cells across and up the lid: each is drawn with its own affine transform, which approximates the perspective closely at this size. */
const ARTWORK_GRID = { across: 4, up: 3 } as const;

export interface LaptopSvgProps {
  viewport: Viewport;
  compact: boolean;
  /** The reader's orientation, in degrees from the rest pose, exactly as the WebGL scene reads it. */
  yaw: number;
  pitch: number;
  className: string;
  testId: string;
}

const REST = { reveal: 1, fold: 0 };

function pathOf(face: Face, viewport: Viewport): string {
  return `${face.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${(p.x * viewport.width).toFixed(1)} ${(p.y * viewport.height).toFixed(1)}`).join(' ')} Z`;
}

/** The flat tones of the poster: pale aluminium on the faces that catch the light, graphite where they turn away. */
function fillFor(face: Face, id: string): string {
  switch (face.part) {
    case 'base':
      return face.name === 'top' ? `url(#${id}-deck)` : face.name === 'bottom' ? '#2a2d32' : `url(#${id}-edge)`;
    case 'lid':
      return face.name === 'top' ? '#15171b' : face.name === 'bottom' ? `url(#${id}-lid)` : `url(#${id}-edge)`;
    case 'deck':
      return '#111215';
    case 'keys':
      return '#1f2024';
    case 'trackpad':
      return '#c3c6cb';
    case 'screen':
      return PALETTE.bg;
  }
}

interface ArtworkCell {
  /** Screen-space clip polygon of the cell, grown a hair so neighbouring cells never show a seam. */
  clip: string;
  /** SVG matrix(a b c d e f) mapping artwork pixels to screen pixels. */
  transform: string;
}

/**
 * The photographed lid artwork on the lid's back face, projected through
 * the same camera: the face is divided into a few cells, each carrying the
 * whole image under the affine map that lands its three corners exactly.
 * Rendered only while the back faces the camera.
 */
function artworkCells(lid: Mat4, fov: number, aspect: number, viewport: Viewport): ArtworkCell[] {
  const { width: iw, height: ih } = LID_ARTWORK;
  const q: Vec3 = [0, 0, 0];
  const corner = (u: number, v: number): [number, number] => {
    const s: ScreenPoint = project(transformPoint(lid, lidBackPoint(u, v, q), q), fov, aspect);
    return [s.x * viewport.width, s.y * viewport.height];
  };
  const cells: ArtworkCell[] = [];
  for (let j = 0; j < ARTWORK_GRID.up; j++) {
    for (let i = 0; i < ARTWORK_GRID.across; i++) {
      const u0 = i / ARTWORK_GRID.across, u1 = (i + 1) / ARTWORK_GRID.across;
      // v runs up the lid; image rows run down.
      const v1 = 1 - j / ARTWORK_GRID.up, v0 = 1 - (j + 1) / ARTWORK_GRID.up;
      const tl = corner(u0, v1), tr = corner(u1, v1), bl = corner(u0, v0), br = corner(u1, v0);
      const px0 = u0 * iw, px1 = u1 * iw, py0 = (1 - v1) * ih, py1 = (1 - v0) * ih;
      // Affine from image pixels to screen: x = a px + c py + e, y = b px + d py + f, fitted to the top-left, top-right, and bottom-left corners.
      const a = (tr[0] - tl[0]) / (px1 - px0), b = (tr[1] - tl[1]) / (px1 - px0);
      const c = (bl[0] - tl[0]) / (py1 - py0), d = (bl[1] - tl[1]) / (py1 - py0);
      const e = tl[0] - a * px0 - c * py0, f = tl[1] - b * px0 - d * py0;
      const cx = (tl[0] + tr[0] + bl[0] + br[0]) / 4, cy = (tl[1] + tr[1] + bl[1] + br[1]) / 4;
      const grow = ([x, y]: [number, number]) => {
        const dx = x - cx, dy = y - cy, len = Math.hypot(dx, dy) || 1;
        return `${(x + (dx / len) * 0.6).toFixed(1)} ${(y + (dy / len) * 0.6).toFixed(1)}`;
      };
      cells.push({
        clip: `M${grow(tl)} L${grow(tr)} L${grow(br)} L${grow(bl)} Z`,
        transform: `matrix(${[a, b, c, d, e, f].map((n) => n.toFixed(5)).join(' ')})`,
      });
    }
  }
  return cells;
}

interface Pane {
  d: string;
  fill: string;
}

/** The terminal's pane layout projected onto the screen: title bar, editor, the two right panes, the tmux line, and a few code bars. */
function screenPanes(viewport: Viewport, compact: boolean, yaw: number, pitch: number): Pane[] {
  const layout = layoutFor(compact);
  const matrix = lidMatrix(layout, viewport, { ...REST, yaw, pitch });
  const aspect = viewport.width / viewport.height;
  const S = BODY.screen;
  const top = BODY.lid.height - S.top;
  const z = BODY.lid.thickness / 2 + 0.002;
  // Screen fractions (u across, v down) to a projected path.
  const rect = (u0: number, v0: number, u1: number, v1: number): string => {
    const corners: Array<[number, number]> = [
      [u0, v0],
      [u1, v0],
      [u1, v1],
      [u0, v1],
    ];
    const q: Vec3 = [0, 0, 0];
    return `${corners
      .map(([u, v], i) => {
        const p: Vec3 = [-S.width / 2 + u * S.width, top - v * S.height, z];
        const s = project(transformPoint(matrix, p, q), layout.fov, aspect);
        return `${i === 0 ? 'M' : 'L'}${(s.x * viewport.width).toFixed(1)} ${(s.y * viewport.height).toFixed(1)}`;
      })
      .join(' ')} Z`;
  };
  const panes: Pane[] = [
    { d: rect(0.02, 0.06, 0.98, 0.97), fill: '#1d2a46' },
    { d: rect(0.02, 0.06, 0.98, 0.1), fill: PALETTE.bgDark },
    { d: rect(0.5, 0.1, 0.98, 0.54), fill: '#1a2742' },
    { d: rect(0.5, 0.54, 0.98, 0.935), fill: '#19253f' },
    { d: rect(0.02, 0.935, 0.98, 0.97), fill: PALETTE.cell },
    { d: rect(0.02, 0.935, 0.07, 0.97), fill: PALETTE.blue },
    { d: rect(0.499, 0.1, 0.502, 0.935), fill: PALETTE.blue },
    { d: rect(0.52, 0.15, 0.58, 0.2), fill: PALETTE.blue },
    { d: rect(0.56, 0.26, 0.74, 0.28), fill: PALETTE.cyan },
  ];
  const widths = [0.3, 0.32, 0, 0.2, 0.14, 0.12, 0.16, 0.22, 0.2, 0.12, 0.08, 0.04];
  widths.forEach((w, i) => {
    if (w === 0) return;
    const v = 0.14 + i * 0.036;
    panes.push({ d: rect(0.08, v, 0.08 + w, v + 0.014), fill: i % 3 === 0 ? PALETTE.magenta : i % 3 === 1 ? PALETTE.blue : PALETTE.muted });
  });
  return panes;
}

/**
 * The static poster: the laptop at rest in the reader's orientation, drawn
 * from the same faces and projected through the same camera as the WebGL
 * scene at the real viewport size, painted far to near. The screen carries
 * the terminal's pane layout in its palette; the lid's back carries the same
 * photographed sticker artwork as the WebGL scene.
 */
export function LaptopSvg({ viewport, compact, yaw, pitch, className, testId }: LaptopSvgProps) {
  const layout = layoutFor(compact);
  const faces = useMemo(() => projectedFaces(layout, viewport, { ...REST, yaw, pitch }), [layout, viewport, yaw, pitch]);
  const screen = faces.find((f) => f.part === 'screen');
  const lidBack = faces.find((f) => f.part === 'lid' && f.name === 'bottom');
  const panes = useMemo(() => (screen?.facing ? screenPanes(viewport, compact, yaw, pitch) : []), [screen?.facing, viewport, compact, yaw, pitch]);
  const artwork = useMemo(
    () => (lidBack?.facing ? artworkCells(lidMatrix(layout, viewport, { ...REST, yaw, pitch }), layout.fov, viewport.width / viewport.height, viewport) : []),
    [lidBack?.facing, layout, viewport, yaw, pitch],
  );
  const id = `${testId}-g`;
  return (
    <svg
      className={className}
      data-testid={testId}
      data-yaw={Math.round(yaw)}
      data-pitch={Math.round(pitch)}
      viewBox={`0 0 ${viewport.width} ${viewport.height}`}
      preserveAspectRatio="none"
      width="100%"
      height="100%"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={`${id}-deck`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#d8dbe0" />
          <stop offset="1" stopColor="#9ea3aa" />
        </linearGradient>
        <linearGradient id={`${id}-edge`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f1f2f4" />
          <stop offset="0.3" stopColor="#8d9299" />
          <stop offset="1" stopColor="#3a3d43" />
        </linearGradient>
        <linearGradient id={`${id}-lid`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#e2e4e8" />
          <stop offset="1" stopColor="#aeb2b8" />
        </linearGradient>
        {lidBack && artwork.length > 0 ? (
          <clipPath id={`${id}-lidback`}>
            <path d={pathOf(lidBack, viewport)} />
          </clipPath>
        ) : null}
        {artwork.map((cell, i) => (
          <clipPath id={`${id}-cell${i}`} key={i}>
            <path d={cell.clip} />
          </clipPath>
        ))}
      </defs>
      {faces.map((f) => {
        if (!f.facing) return null;
        const key = `${f.part}-${f.name}`;
        return (
          <g key={key} data-part={f.part} data-face={f.name}>
            <path d={pathOf(f, viewport)} fill={fillFor(f, id)} strokeLinejoin="round" />
            {f.part === 'screen' ? panes.map((pane, i) => <path key={i} d={pane.d} fill={pane.fill} />) : null}
            {f === lidBack && artwork.length > 0 ? (
              <g clipPath={`url(#${id}-lidback)`} data-artwork="lid">
                {artwork.map((cell, i) => (
                  <g clipPath={`url(#${id}-cell${i})`} key={i}>
                    <image href={withBase(LID_ARTWORK.path)} width={LID_ARTWORK.width} height={LID_ARTWORK.height} transform={cell.transform} preserveAspectRatio="none" />
                  </g>
                ))}
              </g>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}
