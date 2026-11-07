import { useMemo } from 'react';
import { BODY, layoutFor, lidMatrix, project, projectedFaces, transformPoint, type Face, type Vec3, type Viewport } from './laptop';
import { STICKERS } from './stickers';
import { PALETTE } from './terminalSpec';
import './scene-fallback.css';

export interface LaptopSvgProps {
  viewport: Viewport;
  compact: boolean;
  /** 0 = screen facing, 1 = stickers facing. */
  view: 0 | 1;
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
    case 'stickers':
      return STICKERS[face.index ?? 0]?.base ?? '#f3f1ea';
  }
}

interface Pane {
  d: string;
  fill: string;
}

/** The terminal's pane layout projected onto the screen: title bar, editor, the two right panes, the tmux line, and a few code bars. */
function screenPanes(viewport: Viewport, compact: boolean): Pane[] {
  const layout = layoutFor(compact);
  const matrix = lidMatrix(layout, viewport, { ...REST, view: 0 });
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
 * The static poster: the laptop at rest in the selected view, drawn from
 * the same faces and projected through the same camera as the WebGL scene
 * at the real viewport size, painted far to near. The screen carries the
 * terminal's pane layout in its palette; the lid's back carries the sticker
 * footprints in their base colours with a pale die-cut edge.
 */
export function LaptopSvg({ viewport, compact, view, className, testId }: LaptopSvgProps) {
  const faces = useMemo(() => projectedFaces(layoutFor(compact), viewport, { ...REST, view }, STICKERS), [compact, viewport, view]);
  const panes = useMemo(() => (view === 0 ? screenPanes(viewport, compact) : []), [viewport, compact, view]);
  const id = `${testId}-g`;
  return (
    <svg
      className={className}
      data-testid={testId}
      data-view={view === 0 ? 'screen' : 'stickers'}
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
      </defs>
      {faces.map((f) => {
        if (!f.facing) return null;
        const key = `${f.part}-${f.name}`;
        return (
          <g key={key} data-part={f.part} data-face={f.name}>
            <path d={pathOf(f, viewport)} fill={fillFor(f, id)} stroke={f.part === 'stickers' ? '#f7f6f2' : undefined} strokeWidth={f.part === 'stickers' ? 2 : undefined} strokeLinejoin="round" />
            {f.part === 'screen' ? panes.map((pane, i) => <path key={i} d={pane.d} fill={pane.fill} />) : null}
          </g>
        );
      })}
    </svg>
  );
}
