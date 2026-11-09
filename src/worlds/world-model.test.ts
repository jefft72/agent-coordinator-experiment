import { describe, expect, it } from 'vitest';
import { experienceProjects, hackathonProjects, projectById, projects, ventureProjects } from '../content/site';
import { ordinal, plainFigures, proofLinks, quantifiedFigures, splitFigure, worldBackTestId, worldTitleId } from './world-model';

describe('proofLinks', () => {
  it('puts the award proof first and never repeats a destination', () => {
    for (const project of hackathonProjects) {
      const links = proofLinks(project);
      expect(links[0]).toEqual(project.award?.proof);
      const hrefs = links.map((link) => link.href);
      expect(new Set(hrefs).size).toBe(hrefs.length);
      for (const link of project.links) expect(hrefs).toContain(link.href);
    }
  });

  it('keeps the ventures’ links in their written order', () => {
    for (const project of ventureProjects) {
      expect(proofLinks(project)).toEqual(project.links);
    }
  });

  it('gives the experience roles no outward links to invent', () => {
    for (const project of experienceProjects) expect(proofLinks(project)).toEqual([]);
  });
});

describe('splitFigure', () => {
  it('separates a leading quantity from its qualification', () => {
    expect(splitFigure('20% on SWE-bench Lite after one evolution cycle')).toEqual({
      value: '20%',
      qualifier: 'on SWE-bench Lite after one evolution cycle',
    });
    expect(splitFigure('$50,000 in compute awarded through the Daytona Grid Startup Initiative')).toEqual({
      value: '$50,000',
      qualifier: 'in compute awarded through the Daytona Grid Startup Initiative',
    });
    expect(splitFigure('150+ daily active users')).toEqual({ value: '150+', qualifier: 'daily active users' });
    expect(splitFigure('7 simulation-based reports')).toEqual({ value: '7', qualifier: 'simulation-based reports' });
    expect(splitFigure('23 charts')).toEqual({ value: '23', qualifier: 'charts' });
  });

  it('returns a statement whole rather than turning it into a statistic', () => {
    for (const figure of [
      'Checksum-verified artifacts',
      'Supabase Postgres, Realtime, and pgvector',
      'Pharmacy claim adjudication platform serving 5M+ contracted lives',
      'Mentored by Raytheon engineers',
      'Six engineers led',
    ]) {
      expect(splitFigure(figure)).toEqual({ value: null, qualifier: figure });
    }
  });

  it('partitions every project’s figures without losing one', () => {
    for (const project of projects) {
      const quantified = quantifiedFigures(project).map((figure) => `${figure.value} ${figure.qualifier}`);
      const plain = plainFigures(project);
      expect(quantified.length + plain.length).toBe(project.figures.length);
      for (const figure of project.figures) expect([...quantified, ...plain]).toContain(figure);
    }
  });

  it('finds the two qualified Diffex figures and the AnimaLabs counts', () => {
    expect(quantifiedFigures(projectById.diffex).map((figure) => figure.value)).toEqual(['20%', '$50,000']);
    expect(quantifiedFigures(projectById.animalabs).map((figure) => figure.value)).toEqual(['7', '23']);
    expect(plainFigures(projectById.animalabs)).toEqual(['Checksum-verified artifacts']);
  });
});

describe('ids', () => {
  it('derives one heading id and one back id per project', () => {
    const titles = projects.map((project) => worldTitleId(project.id));
    const backs = projects.map((project) => worldBackTestId(project.id));
    expect(new Set(titles).size).toBe(projects.length);
    expect(new Set(backs).size).toBe(projects.length);
    expect(worldTitleId('opencraft')).toBe('world-title-opencraft');
    expect(worldBackTestId('opencraft')).toBe('world-back-opencraft');
  });

  it('writes two-digit ordinals', () => {
    expect([0, 1, 9, 10].map(ordinal)).toEqual(['01', '02', '10', '11']);
  });
});
