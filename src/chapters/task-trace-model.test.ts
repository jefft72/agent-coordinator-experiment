import { describe, expect, it } from 'vitest';
import { projectById, projects } from '../content/site';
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
} from './task-trace-model';

const opencraft = projectById.opencraft;

describe('task trace coordination edges', () => {
  it('only joins stages the project actually names', () => {
    for (const project of projects) {
      const ids = new Set(traceStages(project).map((step) => step.id));
      for (const edge of traceEdges(project)) {
        expect(ids.has(edge.from), `${project.id} ${edge.from}`).toBe(true);
        expect(ids.has(edge.to), `${project.id} ${edge.to}`).toBe(true);
        expect(edge.from).not.toBe(edge.to);
      }
    }
  });

  it('reads OpenCraft as coordination around the agents, not a straight production line', () => {
    const edges = traceEdges(opencraft);
    const sequential = traceStages(opencraft)
      .slice(1)
      .every((step, index) => edges.some((edge) => edge.from === traceStages(opencraft)[index].id && edge.to === step.id));
    expect(sequential).toBe(false);
    expect(relationsFor(opencraft, 'agents').incoming.map((step) => step.id)).toEqual(['realtime', 'pgvector', 'harness']);
    expect(relationsFor(opencraft, 'agents').outgoing.map((step) => step.id)).toEqual(['postgres', 'pgvector']);
    expect(relationsFor(opencraft, 'realtime')).toEqual({
      incoming: [expect.objectContaining({ id: 'postgres' })],
      outgoing: [expect.objectContaining({ id: 'agents' })],
    });
    expect(relationsFor(opencraft, 'harness').incoming).toEqual([]);
  });
});

describe('task trace selection', () => {
  it('starts deterministically on the first contribution and its first stage', () => {
    expect(initialSelection(opencraft)).toEqual({ contribution: 'jobs', stage: 'agents' });
    expect(highlightedStages(opencraft, initialSelection(opencraft))).toEqual(['agents', 'postgres', 'realtime']);
  });

  it('moves the marker to a contribution’s first stage, or keeps the stage it already names', () => {
    const start = initialSelection(opencraft);
    expect(selectContribution(opencraft, start, 'testing')).toEqual({ contribution: 'testing', stage: 'harness' });
    expect(selectContribution(opencraft, start, 'memory')).toEqual({ contribution: 'memory', stage: 'agents' });
    const onPgvector = { contribution: 'memory', stage: 'pgvector' };
    expect(selectContribution(opencraft, onPgvector, 'jobs')).toEqual({ contribution: 'jobs', stage: 'agents' });
    expect(selectContribution(opencraft, { contribution: 'jobs', stage: 'realtime' }, 'jobs')).toEqual({ contribution: 'jobs', stage: 'realtime' });
    expect(selectContribution(opencraft, start, 'missing')).toBe(start);
  });

  it('switches the contribution only when the current one does not name the stage', () => {
    const memory = { contribution: 'memory', stage: 'pgvector' };
    // Both Shared jobs and Agent memory name the agents; the current one keeps the explanation.
    expect(selectStage(opencraft, memory, 'agents')).toEqual({ contribution: 'memory', stage: 'agents' });
    expect(selectStage(opencraft, { contribution: 'testing', stage: 'harness' }, 'agents')).toEqual({ contribution: 'jobs', stage: 'agents' });
    expect(selectStage(opencraft, memory, 'realtime')).toEqual({ contribution: 'jobs', stage: 'realtime' });
    expect(selectStage(opencraft, memory, 'harness')).toEqual({ contribution: 'testing', stage: 'harness' });
    expect(selectStage(opencraft, memory, 'nowhere')).toBe(memory);
  });

  it('walks the labelled path with the arrow keys and wraps at both ends', () => {
    let state = initialSelection(opencraft);
    const visited = [state.stage];
    for (let i = 0; i < 5; i += 1) {
      state = moveStage(opencraft, state, 1);
      visited.push(state.stage);
    }
    expect(visited).toEqual(['agents', 'postgres', 'realtime', 'pgvector', 'harness', 'agents']);
    expect(moveStage(opencraft, initialSelection(opencraft), -1)).toEqual({ contribution: 'testing', stage: 'harness' });
    // Walking into pgvector hands the explanation to Agent memory; walking back keeps it on the agents it also names.
    const atPgvector = moveStage(opencraft, { contribution: 'jobs', stage: 'realtime' }, 1);
    expect(atPgvector).toEqual({ contribution: 'memory', stage: 'pgvector' });
    expect(moveStage(opencraft, atPgvector, -3)).toEqual({ contribution: 'memory', stage: 'agents' });
  });

  it('explains every stage with the exact sentences of a contribution that names it', () => {
    for (const stage of traceStages(opencraft)) {
      const state = selectStage(opencraft, initialSelection(opencraft), stage.id);
      const explanation = explanationFor(opencraft, state);
      expect(explanation?.steps).toContain(stage.id);
      expect(explanation?.body.length).toBeGreaterThan(0);
    }
  });

  it('copes with a project whose flow names no edges or stages', () => {
    const diffex = projectById.diffex;
    expect(traceEdges(diffex)).toEqual([]);
    expect(relationsFor(diffex, 'traces')).toEqual({ incoming: [], outgoing: [] });
    const uplate = projectById.uplate;
    expect(initialSelection(uplate)).toEqual({ contribution: 'app', stage: '' });
    expect(moveStage(uplate, initialSelection(uplate), 1)).toEqual(initialSelection(uplate));
  });
});
