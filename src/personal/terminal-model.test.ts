import { describe, expect, it } from 'vitest';
import { education, experience, identity, projects, skills } from '../content/site';
import {
  COMMAND_NAMES,
  MAX_ENTRIES,
  SUGGESTED_COMMANDS,
  appendEntry,
  commandAnchor,
  contactDestination,
  initialOutput,
  parseCommand,
  runCommand,
} from './terminal-model';

const FORBIDDEN = /\b(20\d\d)\b.*\b(graduat|expected|class of)|\(\d{3}\)\s?\d{3}|\d{3}[-.]\d{3}[-.]\d{4}/i;

function text(output: ReturnType<typeof runCommand>): string {
  switch (output.kind) {
    case 'list':
      return [output.title, ...output.items.flatMap((item) => [item.label, item.detail ?? '', item.href ?? ''])].join('\n');
    case 'lines':
      return output.lines.join('\n');
    case 'navigate':
      return `${output.label} ${output.href}`;
    default:
      return '';
  }
}

describe('terminal commands', () => {
  it('parses the six documented commands plus background and help, ignoring a prompt character', () => {
    for (const name of COMMAND_NAMES) expect(parseCommand(`  ${name.toUpperCase()} `)).toBe(name);
    expect(parseCommand('> skills')).toBe('skills');
    expect(parseCommand('ls')).toBeNull();
    expect(parseCommand('')).toBeNull();
  });

  it('offers the brief’s commands as suggestions', () => {
    expect(SUGGESTED_COMMANDS).toEqual(['projects', 'experience', 'education', 'skills', 'contact', 'clear']);
  });

  it('lists the four project pages with exact award text and real routes', () => {
    const output = runCommand('projects');
    if (output.kind !== 'list') throw new Error('expected a list');
    expect(output.items.map((item) => item.label)).toEqual(['AnimaLabs', 'OpenCraft', 'Diffex', 'UPlate']);
    expect(output.items[0].detail).toBe(
      'Cal Hacks 13.0: Winner, [CREAO AI] Best AI-First Disruptor; Awarded, [MLH] Commit Fellowship',
    );
    expect(output.items[1].detail).toBe('HackPrinceton Spring 2026: Winner, [Dedalus] Best use of Dedalus Containers');
    expect(output.items.map((item) => item.href)).toEqual([
      '/?project=animalabs',
      '/?project=opencraft',
      '/?project=diffex',
      '/?project=uplate',
    ]);
    expect(output.footer?.href).toBe('#hackathons');
  });

  it('lists every role and opens the two employers as experience worlds', () => {
    const output = runCommand('experience');
    if (output.kind !== 'list') throw new Error('expected a list');
    expect(output.items).toHaveLength(experience.length);
    expect(output.items[0]).toMatchObject({ label: 'Judi Health, formerly Capital Rx', href: '/?experience=judi' });
    expect(output.items[2]).toMatchObject({ label: 'Purdue Data Mine / RTX Corporation', href: '/?experience=rtx' });
    expect(output.items[1].href).toBe('/?project=diffex');
    expect(output.items[3].href).toBe('/?project=uplate');
  });

  it('shows the degree, every course and every skill, linking to the background page', () => {
    const edu = runCommand('education');
    const edText = text(edu);
    expect(edText).toContain(education.school);
    expect(edText).toContain(education.degree);
    for (const course of education.coursework) expect(edText).toContain(course);
    expect(edu.kind === 'list' && edu.footer?.href).toBe('/?view=background');

    const sk = runCommand('skills');
    const skText = text(sk);
    for (const group of skills) {
      expect(skText).toContain(group.label);
      for (const item of group.items) expect(skText).toContain(item);
    }
  });

  it('shows the three contact links and points at the contact anchor', () => {
    const output = runCommand('contact');
    if (output.kind !== 'list') throw new Error('expected a list');
    expect(output.items.map((item) => item.href)).toEqual(identity.contact.map((link) => link.href));
    expect(output.items[0].detail).toBe('tseng94@purdue.edu');
    expect(commandAnchor('contact')).toBe('#contact');
    expect(commandAnchor('background')).toBe('/?view=background');
    expect(commandAnchor('skills')).toBeNull();
  });

  it('treats background as navigation, clear as clear, and anything else as unknown', () => {
    expect(runCommand('background')).toMatchObject({ kind: 'navigate', href: '/?view=background' });
    expect(runCommand('clear')).toEqual({ kind: 'clear' });
    expect(runCommand('npm run build')).toEqual({ kind: 'unknown', input: 'npm run build' });
  });

  it('never prints a graduation date or a phone number', () => {
    for (const name of COMMAND_NAMES) expect(text(runCommand(name))).not.toMatch(FORBIDDEN);
    expect(projects.length).toBe(6);
  });

  it('opens on the four project pages with their kinds', () => {
    const output = initialOutput();
    if (output.kind !== 'list') throw new Error('expected a list');
    expect(output.items.map((item) => [item.label, item.detail, item.href])).toEqual([
      ['AnimaLabs', 'Research agents and simulation reports', '/?project=animalabs'],
      ['OpenCraft', 'Multi-agent coordination in Minecraft', '/?project=opencraft'],
      ['Diffex', 'Rust agent harness', '/?project=diffex'],
      ['UPlate', 'Campus dining and nutrition', '/?project=uplate'],
    ]);
    expect(output.footer?.href).toBe('#hackathons');
  });

  it('formats contact destinations without their scheme', () => {
    expect(contactDestination('mailto:tseng94@purdue.edu')).toBe('tseng94@purdue.edu');
    expect(contactDestination('https://linkedin.com/in/j-tseng/')).toBe('linkedin.com/in/j-tseng');
  });

  it('keeps only the most recent entries', () => {
    let entries: ReturnType<typeof appendEntry> = [];
    for (let i = 0; i < MAX_ENTRIES + 3; i += 1) {
      entries = appendEntry(entries, { id: i, input: 'help', output: { kind: 'lines', lines: [] } });
    }
    expect(entries).toHaveLength(MAX_ENTRIES);
    expect(entries[0].id).toBe(3);
  });
});
