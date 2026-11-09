import { useMemo } from 'react';
import { posterFrame, type PosterFrame, type PosterPolygon } from '../intro/intro-path';
import { withBase } from '../lib/base';
import { DESKTOP, LID_ARTWORK, lidBackPoint, project, projectedFaces, transformPoint, type Face, type Mat4, type ScreenPoint, type Vec3, type Viewport } from './laptop';
import './scene-fallback.css';
/** Cells across and up the lid: each is drawn with its own affine transform, which approximates the perspective closely at this size. */
const ARTWORK_GRID = { across: 4, up: 3 } as const;

export interface LaptopSvgProps {
  viewport: Viewport;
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

function polygonPath(polygon: PosterPolygon, viewport: Viewport): string {
  return `${polygon.points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${(x * viewport.width).toFixed(1)} ${(y * viewport.height).toFixed(1)}`).join(' ')} Z`;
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
      return '#18243d';
  }
}

/** A structural face's tone: graphite lifting to worn silver where the key light lands, dimmed into the fog. */
function shadeFill(shade: number): string {
  const v = Math.round(14 + shade * 180);
  return `rgb(${v}, ${v + 2}, ${v + 6})`;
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

/**
 * The static poster: the introduction's first frame drawn without WebGL.
 * The shaft's members and the closed laptop in the reader's orientation are
 * projected through the introduction's own rest camera at the real viewport
 * size and painted far to near, so the poster and the scene's first frame
 * share one composition. The lid's back carries the same photographed
 * sticker artwork as the WebGL scene.
 */
export function LaptopSvg({ viewport, yaw, pitch, className, testId }: LaptopSvgProps) {
  const frame: PosterFrame = useMemo(() => posterFrame(viewport, { yaw, pitch }), [viewport, yaw, pitch]);
  const faces = useMemo(() => projectedFaces(DESKTOP, viewport, { ...REST, yaw, pitch }, frame), [viewport, yaw, pitch, frame]);
  const lidBack = faces.find((f) => f.part === 'lid' && f.name === 'bottom');
  const artwork = useMemo(() => (lidBack?.facing ? artworkCells(frame.lid, frame.fov, viewport.width / viewport.height, viewport) : []), [lidBack?.facing, frame, viewport]);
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
      <rect width={viewport.width} height={viewport.height} fill="#0a0b0d" />
      <g data-structure="shaft">
        {frame.structure.map((polygon, i) => (
          <path key={i} d={polygonPath(polygon, viewport)} fill={shadeFill(polygon.shade)} />
        ))}
      </g>
      {faces.map((f) => {
        if (!f.facing) return null;
        const key = `${f.part}-${f.name}`;
        return (
          <g key={key} data-part={f.part} data-face={f.name}>
            <path d={pathOf(f, viewport)} fill={fillFor(f, id)} strokeLinejoin="round" />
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
