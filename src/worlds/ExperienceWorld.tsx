import type { MouseEventHandler } from 'react';
import type { ExperienceEntry, Project } from '../content/types';
import { WorldBack } from './WorldFrame';
import { ordinal, worldTitleId } from './world-model';
import './experience-world.css';

export interface ExperienceWorldProps {
  entry: ExperienceEntry;
  project: Project;
  /** The home URL with the right anchor, already resolved by the lead; rendered verbatim on the Back link. */
  backHref: string;
  /** The lead's click enhancement for the Back link; the href still works without it. */
  onBack?: MouseEventHandler<HTMLAnchorElement>;
}

/**
 * The full-page destination of an employer. The two roles have two
 * compositions with opposite axes: Judi Health is a monumental vertical
 * typographic wall on a light field, Purdue Data Mine / RTX a dark horizontal
 * band. Both carry the entry's exact organisation, role, dates and location
 * and the project's complete contributions; neither draws imagery it does
 * not have.
 */
export function ExperienceWorld(props: ExperienceWorldProps) {
  return props.project.id === 'rtx' ? <HorizontalWorld {...props} /> : <WallWorld {...props} />;
}

/** The employer's facts as a definition list, shared by both compositions. */
function Facts({ entry, className }: { entry: ExperienceEntry; className: string }) {
  return (
    <dl className={className}>
      <div>
        <dt className="label world__kicker">Role</dt>
        <dd>{entry.role}</dd>
      </div>
      <div>
        <dt className="label world__kicker">Dates</dt>
        <dd>{entry.dates}</dd>
      </div>
      <div>
        <dt className="label world__kicker">Location</dt>
        <dd>{entry.location}</dd>
      </div>
    </dl>
  );
}

function Contributions({ project, className }: { project: Project; className: string }) {
  return (
    <ol className={className} data-testid={`world-contributions-${project.id}`}>
      {project.contributions.map((contribution, index) => (
        <li className={`${className}-item`} key={contribution.id}>
          <p className={`label ${className}-index`}>{ordinal(index)}</p>
          <h2 className={`${className}-label`}>{contribution.label}</h2>
          <div className={`world__body ${className}-body`}>
            {contribution.body.map((sentence) => (
              <p key={sentence}>{sentence}</p>
            ))}
          </div>
        </li>
      ))}
    </ol>
  );
}

function Scope({ project, className, id }: { project: Project; className: string; id: string }) {
  if (!project.flow) return null;
  return (
    <section className={className} aria-labelledby={id}>
      <h2 className={`label ${className}-title`} id={id}>
        {project.flow.title}
      </h2>
      <ol className={`${className}-list`}>
        {project.flow.steps.map((step, index) => (
          <li className={`${className}-step`} key={step.id}>
            <span className={`${className}-step-index`}>{ordinal(index)}</span>
            <span className={`${className}-step-label`}>{step.label}</span>
            {step.note ? <span className={`${className}-step-note`}>{step.note}</span> : null}
          </li>
        ))}
      </ol>
    </section>
  );
}

/**
 * Judi Health: the name stacked as a wall of condensed capitals on the left
 * of a light field, the exact role, dates and location in the lower right
 * with the ownership statement, then the platform facts and the four
 * contributions on the same field.
 */
function WallWorld({ entry, project, backHref, onBack }: ExperienceWorldProps) {
  const titleId = worldTitleId(project.id);
  const words = project.name.split(' ');
  return (
    <article className="world xw" data-testid={`world-${project.id}`} data-world={project.id} aria-labelledby={titleId}>
      <header className="xw__hero">
        <WorldBack id={project.id} href={backHref} onClick={onBack} />
        <div className="xw__wall" data-world-visual="">
          <h1 className="xw__name" id={titleId} tabIndex={-1}>
            {words.map((word, index) => (
              <span className="xw__word" key={`${word}-${index}`}>
                {word}
              </span>
            ))}
          </h1>
          <p className="label xw__org">{entry.organisation}</p>
        </div>
        <div className="xw__reading">
          <Facts entry={entry} className="xw__facts" />
          <p className="xw__ownership">{project.summary}</p>
        </div>
      </header>

      <section className="xw__detail" aria-label="The work">
        <div className="xw__detail-inner">
          <div className="xw__figures">
            <p className="label world__kicker">{project.kind}</p>
            {project.figures.map((figure) => (
              <p className="xw__figure" key={figure}>
                {figure}
              </p>
            ))}
          </div>
          <Contributions project={project} className="xw__parts" />
          <Scope project={project} className="xw__scope" id={`${titleId}-scope`} />
        </div>
      </section>
    </article>
  );
}

/**
 * Purdue Data Mine / RTX: a dark horizontal field. The name runs across the
 * whole width on one line of condensed capitals, a rule runs under it with
 * the role, dates, location and mentorship written along it like stations,
 * the statement of the work closes the first viewport, and the trajectory
 * work reads as three columns along the same axis with
 * the planning problem's three named elements beneath.
 */
function HorizontalWorld({ entry, project, backHref, onBack }: ExperienceWorldProps) {
  const titleId = worldTitleId(project.id);
  return (
    <article className="world xh" data-testid={`world-${project.id}`} data-world={project.id} aria-labelledby={titleId}>
      <header className="xh__hero">
        <WorldBack id={project.id} href={backHref} onClick={onBack} />
        <div className="xh__band" data-world-visual="">
          <p className="label world__kicker xh__kicker">{project.kind}</p>
          <h1 className="xh__name" id={titleId} tabIndex={-1}>
            {project.name}
          </h1>
          <p className="label xh__org">{entry.organisation}</p>
        </div>
        <div className="xh__stations">
          <Facts entry={entry} className="xh__facts" />
          <ul className="xh__figures">
            {project.figures.map((figure) => (
              <li className="xh__figure" key={figure}>
                {figure}
              </li>
            ))}
          </ul>
        </div>
        <p className="xh__summary">{project.summary}</p>
      </header>

      <section className="xh__detail" aria-label="The work">
        <Contributions project={project} className="xh__parts" />
        <Scope project={project} className="xh__scope" id={`${titleId}-scope`} />
      </section>
    </article>
  );
}
