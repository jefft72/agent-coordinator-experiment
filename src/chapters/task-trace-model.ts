/**
 * Selection model of the task trace: one selected contribution and one
 * selected stage, kept in agreement through the existing mapping between
 * contribution.steps and the flow stages. The coordination edges are the
 * only authored addition, and each one restates a relationship the project's
 * own sentences already make; nothing here invents a pipeline order.
 */
import type { Contribution, FlowStep, Project, ProjectId } from '../content/types';

export interface TraceSelection {
  contribution: string;
  stage: string;
}

/** One directed relationship between two stages, read from the project's copy. */
export interface TraceEdge {
  from: string;
  to: string;
}

/**
 * OpenCraft, from its sentences: agents take jobs and report state into
 * Postgres; Realtime pushes the changes back out to the agents; agents write
 * memory into pgvector and retrieve what other agents recorded; the harness
 * simulates agent behaviour against the backend.
 */
const COORDINATION: Partial<Record<ProjectId, TraceEdge[]>> = {
  opencraft: [
    { from: 'agents', to: 'postgres' },
    { from: 'postgres', to: 'realtime' },
    { from: 'realtime', to: 'agents' },
    { from: 'agents', to: 'pgvector' },
    { from: 'pgvector', to: 'agents' },
    { from: 'harness', to: 'agents' },
  ],
};

export function traceEdges(project: Project): TraceEdge[] {
  return COORDINATION[project.id] ?? [];
}

export function traceStages(project: Project): FlowStep[] {
  return project.flow?.steps ?? [];
}

function contributionById(project: Project, id: string): Contribution | undefined {
  return project.contributions.find((contribution) => contribution.id === id);
}

/** The first contribution and the first stage it names. */
export function initialSelection(project: Project): TraceSelection {
  const contribution = project.contributions[0];
  return { contribution: contribution.id, stage: contribution.steps?.[0] ?? traceStages(project)[0]?.id ?? '' };
}

/**
 * Selecting a contribution keeps the stage if that contribution names it,
 * otherwise moves the marker to the first stage the contribution names.
 */
export function selectContribution(project: Project, current: TraceSelection, id: string): TraceSelection {
  const contribution = contributionById(project, id);
  if (!contribution) return current;
  const steps = contribution.steps ?? [];
  const stage = steps.includes(current.stage) ? current.stage : (steps[0] ?? current.stage);
  return { contribution: id, stage };
}

/**
 * Selecting a stage keeps the contribution if it names that stage, otherwise
 * switches to the first contribution that does. A stage no contribution
 * names leaves the contribution as it is.
 */
export function selectStage(project: Project, current: TraceSelection, stage: string): TraceSelection {
  if (!traceStages(project).some((step) => step.id === stage)) return current;
  const owner = contributionById(project, current.contribution);
  if (owner?.steps?.includes(stage)) return { ...current, stage };
  const next = project.contributions.find((contribution) => contribution.steps?.includes(stage));
  return { contribution: next?.id ?? current.contribution, stage };
}

/** Moves the marker `delta` stages along the labelled path, wrapping at both ends. */
export function moveStage(project: Project, current: TraceSelection, delta: number): TraceSelection {
  const stages = traceStages(project);
  if (stages.length === 0) return current;
  const index = Math.max(0, stages.findIndex((step) => step.id === current.stage));
  const next = (((index + delta) % stages.length) + stages.length) % stages.length;
  return selectStage(project, current, stages[next].id);
}

/** The stages the selected contribution names, for highlighting the path. */
export function highlightedStages(project: Project, current: TraceSelection): string[] {
  return contributionById(project, current.contribution)?.steps ?? [];
}

export interface StageRelations {
  incoming: FlowStep[];
  outgoing: FlowStep[];
}

/** The stages that feed into and out of `stage`, in path order. */
export function relationsFor(project: Project, stage: string): StageRelations {
  const stages = traceStages(project);
  const edges = traceEdges(project);
  const incoming = stages.filter((step) => edges.some((edge) => edge.to === stage && edge.from === step.id));
  const outgoing = stages.filter((step) => edges.some((edge) => edge.from === stage && edge.to === step.id));
  return { incoming, outgoing };
}

/** The exact sentences of the selected contribution: what Jeffrey built here. */
export function explanationFor(project: Project, current: TraceSelection): Contribution | undefined {
  return contributionById(project, current.contribution);
}
