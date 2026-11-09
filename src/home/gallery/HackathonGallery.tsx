import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { hackathonProjects } from '../../content/site';
import type { Project, ProjectId } from '../../content/types';
import { withBase } from '../../lib/base';
import { useInView } from '../../lib/useInView';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { useReducedMotion } from '../../lib/useReducedMotion';
import { webglAvailable } from '../../lib/webgl';
import { hrefFor, type Destination } from '../../router/destination';
import { SEAM_LEAN, originKeyFor, splitFor, type GallerySelection } from './gallery-model';
import type { SurfacePanel } from './RefractionSurface';
import './gallery.css';

const RefractionSurface = lazy(() => import('./RefractionSurface').then((m) => ({ default: m.RefractionSurface })));

export type EnterWorld = (destination: Destination, event: MouseEvent<HTMLAnchorElement>, originKey: string) => void;

export interface HackathonGalleryProps {
  onEnter: EnterWorld;
}

/** Where each demo frame is cropped from when the panel is narrower than the picture. */
const POSITIONS: Record<string, [number, number]> = {
  animalabs: [0.5, 0.42],
  opencraft: [0.36, 0.5],
};

/**
 * Scene 2: the two-win gallery. One edge-to-edge stage below a slim strip,
 * cut by a single leaning seam into AnimaLabs (62 percent at rest) and
 * OpenCraft (38 percent). Each side is the actual demo frame as a full-height
 * crop with the project's name set large across its lower portion, a solid
 * award strip at its foot with the exact track awards, and an always visible
 * Explore link. Pointer or keyboard focus leans the split to 72/28 toward the
 * selected project, and only then does the refraction surface draw over its
 * picture. On phones the two sides become two consecutive full-width scenes
 * in native vertical flow, in the same order, with nothing hidden.
 */
export function HackathonGallery({ onEnter }: HackathonGalleryProps) {
  const [first, second] = hackathonProjects;
  const [selection, setSelection] = useState<GallerySelection>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const inView = useInView(stageRef);
  const compact = useMediaQuery('(max-width: 767px)');
  const finePointer = useMediaQuery('(pointer: fine)');
  const reduced = useReducedMotion();
  const split = splitFor(selection, first.id, second.id);
  const surfaceWanted = !compact && finePointer && !reduced && inView && typeof window !== 'undefined' && webglAvailable();

  const panels = useMemo<[SurfacePanel, SurfacePanel]>(
    () => [
      { id: first.id, image: first.evidence[0], position: POSITIONS[first.id] },
      { id: second.id, image: second.evidence[0], position: POSITIONS[second.id] },
    ],
    [first, second],
  );

  const clear = useCallback(() => setSelection(null), []);
  // The seam leans by a share of the stage height; clip-path needs that in pixels.
  const [leanPx, setLeanPx] = useState(28);
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) setLeanPx(Math.round(entry.contentRect.height * SEAM_LEAN));
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);
  const stageStyle = { '--split': `${split}%`, '--lean-px': `${leanPx}px` } as CSSProperties;

  return (
    <section className="gallery" id="hackathons" data-testid="gallery" data-zone="gallery" data-chapter="hackathons" aria-labelledby="hackathons-heading">
      <div className="gallery__strip">
        <h2 className="gallery__title" id="hackathons-heading">
          Hackathons
        </h2>
        <p className="gallery__events">
          {first.award?.event} and {second.award?.event}
        </p>
        <nav className="gallery__selector" aria-label="Projects" data-testid="gallery-selector">
          {hackathonProjects.map((project) => (
            <a
              key={project.id}
              className="gallery__select"
              href={hrefFor({ kind: 'project', id: project.id as 'animalabs' | 'opencraft' })}
              data-selected={selection === project.id ? 'true' : 'false'}
              onPointerEnter={() => setSelection(project.id)}
              onFocus={() => setSelection(project.id)}
              onBlur={clear}
              onClick={(event) => onEnter({ kind: 'project', id: project.id as 'animalabs' | 'opencraft' }, event, originKeyFor(project.id))}
            >
              {project.name}
            </a>
          ))}
        </nav>
      </div>

      <div className="gallery__stage" ref={stageRef} style={stageStyle} data-selected={selection ?? 'none'} onPointerLeave={clear} data-testid="gallery-stage">
        <Panel project={first} side="first" position={POSITIONS[first.id]} selected={selection === first.id} onSelect={setSelection} onClear={clear} onEnter={onEnter} eager />
        <Panel project={second} side="second" position={POSITIONS[second.id]} selected={selection === second.id} onSelect={setSelection} onClear={clear} onEnter={onEnter} />
        {surfaceWanted ? (
          <Suspense fallback={null}>
            <RefractionSurface stage={stageRef} panels={panels} split={split} selected={selection} />
          </Suspense>
        ) : null}
        <span className="gallery__seam" aria-hidden="true" />
      </div>
    </section>
  );
}

interface PanelProps {
  project: Project;
  side: 'first' | 'second';
  position: [number, number];
  selected: boolean;
  eager?: boolean;
  onSelect: (id: ProjectId) => void;
  onClear: () => void;
  onEnter: EnterWorld;
}

function Panel({ project, side, position, selected, eager, onSelect, onClear, onEnter }: PanelProps) {
  const picture = project.evidence[0];
  const destination: Destination = { kind: 'project', id: project.id as 'animalabs' | 'opencraft' };
  const href = hrefFor(destination);
  const key = originKeyFor(project.id);
  return (
    <article
      className={`panel panel--${project.id}`}
      data-side={side}
      data-selected={selected ? 'true' : 'false'}
      data-testid={`gallery-panel-${project.id}`}
      aria-labelledby={`gallery-name-${project.id}`}
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse' || event.pointerType === 'pen') onSelect(project.id);
      }}
    >
      <div className="panel__inner">
        <div className="panel__media" data-transition-media data-origin-key={key} data-testid={`gallery-media-${project.id}`}>
          <img
            src={withBase(picture.src)}
            alt={picture.alt}
            width={picture.width}
            height={picture.height}
            loading={eager ? 'eager' : 'lazy'}
            decoding="async"
            style={{ objectPosition: `${position[0] * 100}% ${position[1] * 100}%` }}
          />
          <p className="panel__caption">{picture.caption}</p>
        </div>
        <a
          className="panel__enter"
          href={href}
          data-testid={`gallery-enter-${project.id}`}
          onFocus={() => onSelect(project.id)}
          onBlur={onClear}
          onClick={(event) => onEnter(destination, event, key)}
        >
          <span className="panel__name" id={`gallery-name-${project.id}`}>
            {project.name}
          </span>
          <span className="panel__explore">Explore {project.name}</span>
        </a>
        <p className="panel__kind">{project.kind}</p>
        {project.award ? (
          <div className="panel__award" data-testid={`gallery-award-${project.id}`}>
            <p className="panel__event">{project.award.event}</p>
            <ul className="panel__titles">
              {project.award.titles.map((title) => (
                <li key={title.title}>
                  <span className="panel__outcome">{title.outcome}</span> {title.title}
                </li>
              ))}
            </ul>
            <a className="panel__proof" href={project.award.proof.href} target="_blank" rel="noreferrer">
              {project.award.proof.label}
            </a>
          </div>
        ) : null}
      </div>
    </article>
  );
}
