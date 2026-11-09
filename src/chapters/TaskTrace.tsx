import { useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import type { FlowStep, Project } from '../content/types';
import { useElementWidth } from '../lib/useElementWidth';
import {
  explanationFor,
  highlightedStages,
  initialSelection,
  moveStage,
  relationsFor,
  selectContribution,
  selectStage,
  traceEdges,
  traceStages,
  type TraceEdge,
} from './task-trace-model';
import './task-trace.css';

export interface TaskTraceProps {
  project: Project;
  /** Layout classes from the spread; the trace itself is one block. */
  className?: string;
}

/**
 * Where each stage sits on the desktop map, in canvas units (100 wide by 66
 * tall, the same space the edge routes are drawn in), and how the
 * coordination edges are routed between them: orthogonal traces that step
 * around the stages, drawn under them. The map is authored for OpenCraft's
 * five stages; a project without a layout falls back to the vertical path on
 * every width.
 */
interface StagePosition {
  x: number;
  y: number;
}
const CANVAS = { width: 100, height: 66 };
/**
 * The narrowest trace that can carry the map with its side explanation. The
 * map takes 11/20 of the width after the 56px gap and every stage box 28% of
 * that; below this width "Integration harness" and its note no longer fit
 * inside a box, so the trace uses the vertical path however wide the
 * viewport is. Measured on the component, not the viewport, so a narrower
 * column elsewhere gets the path rather than clipped labels.
 */
export const MAPPED_MIN_WIDTH = 1180;
const LAYOUTS: Partial<Record<Project['id'], Record<string, StagePosition>>> = {
  opencraft: {
    agents: { x: 18, y: 33 },
    postgres: { x: 50, y: 10 },
    realtime: { x: 84, y: 10 },
    pgvector: { x: 50, y: 56 },
    harness: { x: 18, y: 56 },
  },
};
/**
 * Stage boxes are 28% of the canvas wide and 20% tall, so an edge ends on a
 * box edge at 14 units left or right of a centre and 6.6 units above or
 * below it; every route is written to those edges so its arrowhead shows.
 * The two agents/pgvector traces run as a parallel pair, and the three
 * traces that reach the agents from the right arrive at separate heights.
 */
const ROUTES: Record<string, string> = {
  'agents>postgres': 'M 18 26.4 V 10 H 36',
  'postgres>realtime': 'M 64 10 H 70',
  'realtime>agents': 'M 84 16.6 V 30 H 32',
  'agents>pgvector': 'M 32 34 H 47 V 49.4',
  'pgvector>agents': 'M 53 49.4 V 38 H 32',
  'harness>agents': 'M 18 49.4 V 39.6',
};

/** A canvas position as CSS percentages of the canvas box. */
function placement(position: StagePosition): CSSProperties {
  return {
    '--x': `${(position.x / CANVAS.width) * 100}%`,
    '--y': `${(position.y / CANVAS.height) * 100}%`,
  } as CSSProperties;
}

function routeFor(edge: TraceEdge, positions: Record<string, StagePosition>): string {
  const authored = ROUTES[`${edge.from}>${edge.to}`];
  if (authored) return authored;
  const from = positions[edge.from];
  const to = positions[edge.to];
  return `M ${from.x} ${from.y} H ${to.x} V ${to.y}`;
}

/**
 * The OpenCraft task trace: the contribution controls, the labelled stages
 * as a connected map, and one explanation area. Selecting a contribution tab,
 * a stage, or pressing the arrow keys on a stage moves the single marker to
 * the selected stage and shows the exact sentences of the contribution that
 * names it, with the stages feeding into and out of it written out. The
 * state is deterministic: the first contribution and its first stage on
 * load. Whenever the trace has less than MAPPED_MIN_WIDTH of its own width
 * the stages become a vertical path with the explanation directly beneath
 * the selected one; the first paint, before the width is known, is that path.
 */
export function TaskTrace({ project, className }: TaskTraceProps) {
  const base = useId();
  const root = useRef<HTMLDivElement>(null);
  const width = useElementWidth(root);
  const compact = width === null || width < MAPPED_MIN_WIDTH;
  const [selection, setSelection] = useState(() => initialSelection(project));
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  const stageButtons = useRef<Map<string, HTMLButtonElement>>(new Map());

  const stages = traceStages(project);
  const edges = traceEdges(project);
  const positions = LAYOUTS[project.id];
  const mapped = !compact && positions !== undefined;
  const contribution = explanationFor(project, selection) ?? project.contributions[0];
  const stage = stages.find((step) => step.id === selection.stage);
  const highlighted = highlightedStages(project, selection);
  const relations = relationsFor(project, selection.stage);
  const panelId = `${base}-panel`;

  const pickContribution = (index: number, focus = false) => {
    const next = (index + project.contributions.length) % project.contributions.length;
    const id = project.contributions[next].id;
    setSelection((current) => selectContribution(project, current, id));
    if (focus) tabs.current[next]?.focus();
  };
  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const keys: Record<string, () => void> = {
      ArrowRight: () => pickContribution(index + 1, true),
      ArrowDown: () => pickContribution(index + 1, true),
      ArrowLeft: () => pickContribution(index - 1, true),
      ArrowUp: () => pickContribution(index - 1, true),
      Home: () => pickContribution(0, true),
      End: () => pickContribution(project.contributions.length - 1, true),
    };
    const action = keys[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  };

  const pickStage = (id: string) => setSelection((current) => selectStage(project, current, id));
  const walk = (delta: number) => {
    const next = moveStage(project, selection, delta);
    setSelection(next);
    stageButtons.current.get(next.stage)?.focus();
  };
  const onStageKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const keys: Record<string, () => void> = {
      ArrowRight: () => walk(1),
      ArrowDown: () => walk(1),
      ArrowLeft: () => walk(-1),
      ArrowUp: () => walk(-1),
      Home: () => walk(-stages.findIndex((step) => step.id === selection.stage)),
      End: () => walk(stages.length - 1 - stages.findIndex((step) => step.id === selection.stage)),
    };
    const action = keys[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  };

  const panel = (
    <div
      className="trace__panel body"
      role="tabpanel"
      id={panelId}
      data-testid={`contribution-panel-${project.id}`}
      data-contribution={contribution.id}
      data-stage={selection.stage}
      aria-labelledby={`${base}-tab-${contribution.id}`}
      tabIndex={0}
    >
      {stage ? (
        <p className="trace__at">
          <span className="label trace__at-label">{stage.label}</span>
          {stage.note ? <span className="trace__at-note">{stage.note}</span> : null}
        </p>
      ) : null}
      <div className="trace__explanation">
        {contribution.body.map((sentence) => (
          <p key={sentence}>{sentence}</p>
        ))}
      </div>
      {relations.incoming.length > 0 || relations.outgoing.length > 0 ? (
        <dl className="trace__relations" data-testid={`relations-${project.id}`}>
          {relations.incoming.length > 0 ? <Relation term="From" steps={relations.incoming} /> : null}
          {relations.outgoing.length > 0 ? <Relation term="To" steps={relations.outgoing} /> : null}
        </dl>
      ) : null}
    </div>
  );

  const stageNode = (step: FlowStep, index: number): ReactNode => {
    const on = step.id === selection.stage;
    const named = highlighted.includes(step.id);
    const position = positions?.[step.id];
    const style = mapped && position ? placement(position) : undefined;
    return (
      <li
        key={step.id}
        className="trace__stage"
        style={style}
        data-testid={`flow-step-${project.id}-${step.id}`}
        data-active={on ? 'true' : 'false'}
        data-named={named ? 'true' : 'false'}
        aria-current={on ? 'step' : undefined}
      >
        <button
          type="button"
          className="trace__stage-button"
          ref={(el) => {
            if (el) stageButtons.current.set(step.id, el);
            else stageButtons.current.delete(step.id);
          }}
          aria-pressed={on}
          aria-describedby={on ? panelId : undefined}
          tabIndex={on ? 0 : -1}
          onClick={() => pickStage(step.id)}
          onKeyDown={onStageKeyDown}
        >
          <span className="trace__stage-index">{String(index + 1).padStart(2, '0')}</span>
          <span className="trace__stage-label">{step.label}</span>
          {step.note ? <span className="trace__stage-note">{step.note}</span> : null}
        </button>
        {!mapped && on ? panel : null}
      </li>
    );
  };

  const marker = positions?.[selection.stage];
  const rootClass = ['trace', mapped ? 'trace--mapped' : 'trace--path', className].filter(Boolean).join(' ');

  return (
    <div
      ref={root}
      className={rootClass}
      data-testid={`trace-${project.id}`}
      data-layout={mapped ? 'mapped' : 'path'}
      data-stage={selection.stage}
      data-contribution={contribution.id}
    >
      <div className="trace__tabs" data-testid={`contributions-${project.id}`}>
        <div className="trace__tablist" role="tablist" aria-label="Jeffrey’s work on this project">
          {project.contributions.map((item, index) => {
            const on = item.id === contribution.id;
            return (
              <button
                key={item.id}
                ref={(el) => {
                  tabs.current[index] = el;
                }}
                type="button"
                role="tab"
                id={`${base}-tab-${item.id}`}
                className="trace__tab"
                data-testid={`contribution-${project.id}-${item.id}`}
                aria-selected={on}
                aria-controls={panelId}
                tabIndex={on ? 0 : -1}
                onClick={() => pickContribution(index)}
                onKeyDown={(event) => onTabKeyDown(event, index)}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <figure className="trace__map" data-testid={`flow-${project.id}`} data-highlighting="true">
        {project.flow ? <figcaption className="label trace__title">{project.flow.title}</figcaption> : null}
        <div className="trace__canvas" style={{ '--canvas-ratio': `${CANVAS.width} / ${CANVAS.height}` } as CSSProperties}>
          {mapped ? (
            <svg
              className="trace__edges"
              viewBox={`0 0 ${CANVAS.width} ${CANVAS.height}`}
              preserveAspectRatio="none"
              aria-hidden="true"
              focusable="false"
            >
              <defs>
                <marker
                  id={`${base}-arrow`}
                  className="trace__arrow"
                  viewBox="0 0 8 8"
                  refX="7"
                  refY="4"
                  markerWidth="2.4"
                  markerHeight="2.4"
                  markerUnits="userSpaceOnUse"
                  orient="auto"
                >
                  <path d="M 0 0.5 L 7.5 4 L 0 7.5 Z" />
                </marker>
              </defs>
              {edges.map((edge) => {
                const relation =
                  edge.to === selection.stage ? 'incoming' : edge.from === selection.stage ? 'outgoing' : 'other';
                return (
                  <path
                    key={`${edge.from}>${edge.to}`}
                    className="trace__edge"
                    data-relation={relation}
                    data-from={edge.from}
                    data-to={edge.to}
                    d={routeFor(edge, positions)}
                    markerEnd={`url(#${base}-arrow)`}
                  />
                );
              })}
            </svg>
          ) : null}
          <ol className="trace__stages" role="group" aria-label={project.flow?.title}>
            {stages.map(stageNode)}
          </ol>
          {mapped && marker ? (
            <span
              className="trace__marker"
              data-testid={`trace-marker-${project.id}`}
              style={placement(marker)}
              aria-hidden="true"
            />
          ) : null}
        </div>
      </figure>

      {mapped ? panel : null}
    </div>
  );
}

function Relation({ term, steps }: { term: string; steps: FlowStep[] }) {
  return (
    <div className="trace__relation">
      <dt className="label">{term}</dt>
      <dd>{steps.map((step) => step.label).join(', ')}</dd>
    </div>
  );
}
