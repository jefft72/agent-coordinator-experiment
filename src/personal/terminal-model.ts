import { education, experience, hackathonProjects, identity, projectById, skills, ventureProjects } from '../content/site';
import { anchorHref, backgroundHref, projectHref, workHref } from './destinations';

/**
 * The command set of the navigation terminal. Every command either prints
 * facts that already exist in the site content, with the real link to where
 * they live, or activates one of the page's existing anchors. Nothing here
 * runs, builds or simulates anything.
 */

export const COMMAND_NAMES = [
  'projects',
  'experience',
  'education',
  'skills',
  'contact',
  'background',
  'clear',
  'help',
] as const;

export type CommandName = (typeof COMMAND_NAMES)[number];

/** The commands offered as clickable suggestions, in the order they are shown. */
export const SUGGESTED_COMMANDS: readonly CommandName[] = ['projects', 'experience', 'education', 'skills', 'contact', 'clear'];

export const COMMAND_HELP: Record<CommandName, string> = {
  projects: 'List the four project pages',
  experience: 'List the roles and where each opens',
  education: 'Show the degree and coursework',
  skills: 'Show every skill group',
  contact: 'Go to the contact links',
  background: 'Open the full background page',
  clear: 'Clear this terminal',
  help: 'List these commands',
};

export interface TerminalItem {
  /** What the item is, for example a project name. */
  label: string;
  /** One short factual line after the label. */
  detail?: string;
  /** Where the item opens, when it has a destination. */
  href?: string;
}

export type TerminalOutput =
  | { kind: 'list'; title: string; items: TerminalItem[]; footer?: TerminalItem }
  | { kind: 'lines'; lines: string[] }
  | { kind: 'navigate'; href: string; label: string }
  | { kind: 'clear' }
  | { kind: 'unknown'; input: string };

export interface TerminalEntry {
  id: number;
  input: string;
  output: TerminalOutput;
}

/** The typed input reduced to a command name, or null when it is not one. */
export function parseCommand(input: string): CommandName | null {
  const word = input.trim().toLowerCase().replace(/^[>$/]\s*/, '');
  return (COMMAND_NAMES as readonly string[]).includes(word) ? (word as CommandName) : null;
}

function projectsOutput(): TerminalOutput {
  const items: TerminalItem[] = [
    ...hackathonProjects.map((project) => ({
      label: project.name,
      detail: project.award
        ? `${project.award.event}: ${project.award.titles.map((title) => `${title.outcome}, ${title.title}`).join('; ')}`
        : project.kind,
      href: projectHref(project.id),
    })),
    ...ventureProjects.map((project) => ({
      label: project.name,
      detail: project.kind,
      href: projectHref(project.id),
    })),
  ];
  return {
    kind: 'list',
    title: `${items.length} project pages`,
    items,
    footer: { label: 'Hackathons on this page', href: anchorHref('hackathons') },
  };
}

function experienceOutput(): TerminalOutput {
  return {
    kind: 'list',
    title: `${experience.length} roles`,
    items: experience.map((entry) => ({
      label: entry.organisation,
      detail: `${entry.role}. ${entry.dates}, ${entry.location.toLowerCase()}.`,
      href: entry.project ? workHref(entry.project) : undefined,
    })),
    footer: { label: 'Experience on this page', href: anchorHref('experience') },
  };
}

function educationOutput(): TerminalOutput {
  return {
    kind: 'list',
    title: `${education.school}, ${education.location}`,
    items: [
      { label: education.degree },
      ...education.coursework.map((course) => ({ label: course, detail: 'coursework' })),
    ],
    footer: { label: 'Full background page', href: backgroundHref() },
  };
}

function skillsOutput(): TerminalOutput {
  return {
    kind: 'list',
    title: `${skills.reduce((count, group) => count + group.items.length, 0)} skills in ${skills.length} groups`,
    items: skills.map((group) => ({ label: group.label, detail: group.items.join(', ') })),
    footer: { label: 'Full background page', href: backgroundHref() },
  };
}

function contactOutput(): TerminalOutput {
  return {
    kind: 'list',
    title: identity.name,
    items: identity.contact.map((link) => ({ label: link.label, detail: contactDestination(link.href), href: link.href })),
    footer: { label: 'Contact on this page', href: anchorHref('contact') },
  };
}

/** The terminal's first screen: the four project pages by name and kind, with the hackathon scene as the footer. */
export function initialOutput(): TerminalOutput {
  return {
    kind: 'list',
    title: 'Projects',
    items: [...hackathonProjects, ...ventureProjects].map((project) => ({
      label: project.name,
      detail: project.kind,
      href: projectHref(project.id),
    })),
    footer: { label: 'Hackathons on this page', href: anchorHref('hackathons') },
  };
}

/** The visible form of a contact destination: the address for mail, the path for a profile. */
export function contactDestination(href: string): string {
  if (href.startsWith('mailto:')) return href.slice('mailto:'.length);
  return href.replace(/^https?:\/\//, '').replace(/\/$/, '');
}

function helpOutput(): TerminalOutput {
  return {
    kind: 'list',
    title: 'Commands',
    items: COMMAND_NAMES.map((name) => ({ label: name, detail: COMMAND_HELP[name] })),
  };
}

/** What the terminal shows for a line of input. */
export function runCommand(input: string): TerminalOutput {
  const command = parseCommand(input);
  switch (command) {
    case 'projects':
      return projectsOutput();
    case 'experience':
      return experienceOutput();
    case 'education':
      return educationOutput();
    case 'skills':
      return skillsOutput();
    case 'contact':
      return contactOutput();
    case 'background':
      return { kind: 'navigate', href: backgroundHref(), label: 'Opening the background page' };
    case 'help':
      return helpOutput();
    case 'clear':
      return { kind: 'clear' };
    case null:
      return { kind: 'unknown', input: input.trim() };
  }
}

/** The anchor a command activates on the page, when it has one. */
export function commandAnchor(command: CommandName): string | null {
  switch (command) {
    case 'contact':
      return anchorHref('contact');
    case 'background':
      return backgroundHref();
    default:
      return null;
  }
}

/** The most recent entries kept on screen; older ones scroll off like a short buffer. */
export const MAX_ENTRIES = 6;

export function appendEntry(entries: TerminalEntry[], entry: TerminalEntry): TerminalEntry[] {
  const next = [...entries, entry];
  return next.length > MAX_ENTRIES ? next.slice(next.length - MAX_ENTRIES) : next;
}

/** The project destinations in page order, for the standing link row. */
export const WORK_LINKS: TerminalItem[] = [
  { label: projectById.animalabs.name, href: projectHref('animalabs') },
  { label: projectById.opencraft.name, href: projectHref('opencraft') },
  { label: projectById.diffex.name, href: projectHref('diffex') },
  { label: projectById.uplate.name, href: projectHref('uplate') },
];
