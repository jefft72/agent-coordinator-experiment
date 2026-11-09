import { experience, projectById } from '../../content/site';
import type { ExperienceEntry, Project } from '../../content/types';
import { hrefFor, type Destination, type ExperienceWorldId } from '../../router/destination';
import type { EnterWorld } from '../gallery/HackathonGallery';
import './experience.css';

export interface ExperienceScenesProps {
  onEnter: EnterWorld;
}

const ROLES: ExperienceWorldId[] = ['judi', 'rtx'];

/** The two employers as a selector: in-page links, marked with the scene they sit in. */
function EmployerNav({ current }: { current: ExperienceWorldId }) {
  return (
    <nav className="employer__nav" aria-label="Employers" data-testid={`experience-nav-${current}`}>
      {ROLES.map((id, index) => (
        <a key={id} href={`#experience-${id}`} className="employer__nav-link" aria-current={id === current ? 'true' : undefined} data-testid={`experience-goto-${id}`}>
          <span className="employer__nav-index">{String(index + 1).padStart(2, '0')}</span>
          <span>{projectById[id].name}</span>
        </a>
      ))}
    </nav>
  );
}

function entryFor(id: ExperienceWorldId): ExperienceEntry {
  const entry = experience.find((item) => item.project === id);
  if (!entry) throw new Error(`no experience entry for ${id}`);
  return entry;
}

/**
 * Scene 3: Experience as two authored employer scenes rather than a resume
 * table. Judi Health is a monumental left-aligned typographic wall on a light
 * field with the role, dates and the ownership sentence offset to the
 * lower-right reading area. Purdue Data Mine / RTX changes the axis: one
 * long line spanning a dark horizontal field, with the trajectory work and
 * the verified role details laid out along it. Each employer is a link to
 * its own full-page destination. The typography is the asset; there is no
 * imagery to invent.
 */
export function ExperienceScenes({ onEnter }: ExperienceScenesProps) {
  return (
    <section className="experience" id="experience" aria-labelledby="experience-heading" data-testid="experience">
      <h2 className="visually-hidden" id="experience-heading">
        Experience
      </h2>
      <JudiScene entry={entryFor('judi')} project={projectById.judi} onEnter={onEnter} />
      <RtxScene entry={entryFor('rtx')} project={projectById.rtx} onEnter={onEnter} />
    </section>
  );
}

interface SceneProps {
  entry: ExperienceEntry;
  project: Project;
  onEnter: EnterWorld;
}

function JudiScene({ entry, project, onEnter }: SceneProps) {
  const destination: Destination = { kind: 'experience', id: 'judi' };
  const key = 'experience:judi';
  return (
    <article className="employer employer--judi" id="experience-judi" data-zone="judi" data-chapter="experience" data-testid="experience-judi" aria-labelledby="employer-judi">
      <EmployerNav current="judi" />
      <p className="employer__role">
        {entry.role}
        <br />
        {entry.dates}, {entry.location.toLowerCase()}
      </p>
      <a className="employer__wall" href={hrefFor(destination)} data-origin-focus={key} data-testid="experience-enter-judi" onClick={(event) => onEnter(destination, event, key)}>
        <span className="employer__name" id="employer-judi" data-transition-media data-origin-key={key}>
          <span>Judi</span>
          <span>Health</span>
        </span>
        <span className="employer__enter">Enter {project.name}</span>
      </a>
      <div className="employer__reading">
        <p className="employer__statement">{project.summary}</p>
        <p className="employer__figure">{project.figures[0]}</p>
      </div>
      <p className="employer__former">formerly Capital Rx</p>
    </article>
  );
}

function RtxScene({ entry, project, onEnter }: SceneProps) {
  const destination: Destination = { kind: 'experience', id: 'rtx' };
  const key = 'experience:rtx';
  return (
    <article className="employer employer--rtx" id="experience-rtx" data-zone="rtx" data-chapter="experience" data-testid="experience-rtx" aria-labelledby="employer-rtx">
      <EmployerNav current="rtx" />
      <a className="employer__span" href={hrefFor(destination)} data-origin-focus={key} data-testid="experience-enter-rtx" onClick={(event) => onEnter(destination, event, key)}>
        <span className="employer__line" id="employer-rtx" data-transition-media data-origin-key={key}>
          Purdue Data Mine / RTX
        </span>
        <span className="employer__enter">Enter {project.name}</span>
      </a>
      <div className="employer__track">
        <p className="employer__role">
          {entry.role}
          <br />
          {entry.dates}, {entry.location.toLowerCase()}
        </p>
        <p className="employer__statement">{project.summary}</p>
        <p className="employer__figure">{project.figures[0]}</p>
      </div>
    </article>
  );
}
