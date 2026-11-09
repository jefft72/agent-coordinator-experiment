import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { hackathonProjects } from '../../content/site';
import type { Project, ProjectId } from '../../content/types';
import { withBase } from '../../lib/base';
import { useInView } from '../../lib/useInView';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { useReducedMotion } from '../../lib/useReducedMotion';
import { webglAvailable } from '../../lib/webgl';
import { hrefFor, type Destination } from '../../router/destination';
import { ANIMA_CROP, SEAM_LEAN, originKeyFor, splitFor, type GallerySelection } from './gallery-model';
import type { SurfacePanel } from './RefractionSurface';
import './gallery.css';

const RefractionSurface = lazy(() => import('./RefractionSurface').then((m) => ({ default: m.RefractionSurface })));

export type EnterWorld = (destination: Destination, event: MouseEvent<HTMLAnchorElement>, originKey: string) => void;

export interface HackathonGalleryProps {
  onEnter: EnterWorld;
}

type WinId = 'animalabs' | 'opencraft';

/** The OpenCraft landscape is cropped toward the hut, the agent and the farm, not the sky. */
const CRAFT_POSITION: [number, number] = [0.42, 0.78];

/**
 * Scene 2: the two-win gallery. One edge-to-edge stage below a slim strip,
 * cut by a single leaning seam into two sides with different graphic
 * identities. AnimaLabs is an optical aperture: the pictorial region of its
 * real title frame, cropped above the frame's own typography, held in a large
 * ellipse on a violet-black field with one pale rim. OpenCraft answers with
 * an angular edge-to-edge landscape, cut by a slanted off-white title band.
 * Each side carries a substantial name band with its Explore action, then
 * the exact track award on a solid strip. Pointer or keyboard selection leans
 * the split to 72/28 so the selected surface and its band take the stage; on
 * activation that same surface becomes the destination's hero. On phones the
 * two sides are two consecutive scenes in normal flow, in the same order.
 */
export function HackathonGallery({ onEnter }: HackathonGalleryProps) {
  const [first, second] = hackathonProjects;
  const [selection, setSelection] = useState<GallerySelection>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const apertureRef = useRef<HTMLDivElement>(null);
  const landscapeRef = useRef<HTMLDivElement>(null);
  const enterRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const inView = useInView(stageRef);
  const compact = useMediaQuery('(max-width: 767px)');
  const finePointer = useMediaQuery('(pointer: fine)');
  const reduced = useReducedMotion();
  const split = splitFor(selection, first.id, second.id);
  const surfaceWanted = !compact && finePointer && !reduced && inView && typeof window !== 'undefined' && webglAvailable();

  const panels = useMemo<[SurfacePanel, SurfacePanel]>(
    () => [
      { id: first.id, image: first.evidence[0], frame: apertureRef, crop: ANIMA_CROP, shape: 'ellipse' },
      { id: second.id, image: second.evidence[0], frame: landscapeRef, position: CRAFT_POSITION, shape: 'rect' },
    ],
    [first, second],
  );

  const clear = useCallback(() => setSelection(null), []);
  // The seam leans by a share of the stage height; clip-path needs that in pixels.
  const [leanPx, setLeanPx] = useState(26);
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

  const choose = (id: ProjectId) => {
    setSelection(id);
    enterRefs.current[id]?.focus({ preventScroll: true });
  };

  return (
    <section className="gallery" id="hackathons" data-testid="gallery" data-zone="gallery" data-chapter="hackathons" aria-labelledby="hackathons-heading">
      <div className="gallery__strip">
        <h2 className="gallery__title" id="hackathons-heading">
          Hackathons
        </h2>
        <p className="gallery__events">
          {first.award?.event} and {second.award?.event}
        </p>
        <div className="gallery__selector" role="group" aria-label="Select a project" data-testid="gallery-selector">
          {hackathonProjects.map((project, index) => (
            <button
              key={project.id}
              type="button"
              className="gallery__select"
              aria-pressed={selection === project.id}
              data-testid={`gallery-select-${project.id}`}
              onPointerEnter={(event) => {
                if (event.pointerType === 'mouse' || event.pointerType === 'pen') setSelection(project.id);
              }}
              onClick={() => choose(project.id)}
            >
              <span className="gallery__select-index">{String(index + 1).padStart(2, '0')}</span>
              <span className="gallery__select-name">{project.name}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="gallery__stage" ref={stageRef} style={stageStyle} data-selected={selection ?? 'none'} onPointerLeave={clear} data-testid="gallery-stage">
        <Panel
          project={first}
          side="first"
          selected={selection === first.id}
          onSelect={setSelection}
          onClear={clear}
          onEnter={onEnter}
          enterRef={(el) => {
            enterRefs.current[first.id] = el;
          }}
        >
          <div className="aperture" ref={apertureRef} data-transition-media data-transition-shape="ellipse" data-crop={`${ANIMA_CROP.x} ${ANIMA_CROP.y} ${ANIMA_CROP.width} ${ANIMA_CROP.height}`} data-origin-key={originKeyFor(first.id)} data-testid={`gallery-media-${first.id}`}>
            <img
              src={withBase(first.evidence[0].src)}
              alt={first.evidence[0].alt}
              width={first.evidence[0].width}
              height={first.evidence[0].height}
              loading="eager"
              decoding="async"
              style={cropStyle(first.evidence[0])}
            />
          </div>
          <p className="panel__caption panel__caption--aperture">{first.evidence[0].caption}</p>
        </Panel>
        <Panel
          project={second}
          side="second"
          selected={selection === second.id}
          onSelect={setSelection}
          onClear={clear}
          onEnter={onEnter}
          enterRef={(el) => {
            enterRefs.current[second.id] = el;
          }}
        >
          <div className="landscape" ref={landscapeRef} data-transition-media data-origin-key={originKeyFor(second.id)} data-testid={`gallery-media-${second.id}`}>
            <img
              src={withBase(second.evidence[0].src)}
              alt={second.evidence[0].alt}
              width={second.evidence[0].width}
              height={second.evidence[0].height}
              loading="lazy"
              decoding="async"
              style={{ objectPosition: `${CRAFT_POSITION[0] * 100}% ${CRAFT_POSITION[1] * 100}%` }}
            />
            <p className="panel__caption panel__caption--landscape">{second.evidence[0].caption}</p>
          </div>
        </Panel>
        {surfaceWanted ? (
          <Suspense fallback={null}>
            <RefractionSurface stage={stageRef} panels={panels} selected={selection} />
          </Suspense>
        ) : null}
        <span className="gallery__seam" aria-hidden="true" />
      </div>
    </section>
  );
}

/** The DOM form of the fixed crop: the source positioned inside the aperture box in fractions of that box. */
function cropStyle(image: { width: number; height: number }): CSSProperties {
  const scale = 1 / ANIMA_CROP.width;
  return {
    left: `${-ANIMA_CROP.x * scale * 100}%`,
    top: `${(-ANIMA_CROP.y / ANIMA_CROP.height) * 100}%`,
    width: `${image.width * scale * 100}%`,
    height: `${(image.height / ANIMA_CROP.height) * 100}%`,
  };
}

interface PanelProps {
  project: Project;
  side: 'first' | 'second';
  selected: boolean;
  onSelect: (id: ProjectId) => void;
  onClear: () => void;
  onEnter: EnterWorld;
  enterRef: (el: HTMLAnchorElement | null) => void;
  children: React.ReactNode;
}

function Panel({ project, side, selected, onSelect, onClear, onEnter, enterRef, children }: PanelProps) {
  const destination: Destination = { kind: 'project', id: project.id as WinId };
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
        <div className="panel__field">
          <p className="panel__kind">{project.kind}</p>
          {children}
        </div>
        <div className="panel__band">
          <a
            className="panel__enter"
            href={href}
            ref={enterRef}
            data-testid={`gallery-enter-${project.id}`}
            data-origin-focus={key}
            onFocus={() => onSelect(project.id)}
            onBlur={onClear}
            onClick={(event) => onEnter(destination, event, key)}
          >
            <span className="panel__name" id={`gallery-name-${project.id}`}>
              {project.name}
            </span>
            <span className="panel__explore">Explore {project.name}</span>
          </a>
        </div>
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
