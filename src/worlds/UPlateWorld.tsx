import type { MouseEventHandler } from 'react';
import type { Project } from '../content/types';
import { ScreenFan } from '../chapters/ScreenFan';
import { WorldBack, WorldLink } from './WorldFrame';
import { ordinal, plainFigures, proofLinks, quantifiedFigures, worldTitleId } from './world-model';
import './uplate-world.css';

export interface UPlateWorldProps {
  project: Project;
  backHref: string;
  onBack?: MouseEventHandler<HTMLAnchorElement>;
}

/**
 * The UPlate world: a product installation on a cool light field. The real
 * app screens are the subject, held by the shared ScreenFan on a large stage
 * that takes the right of the viewport, with the name, dates, role and
 * summary standing beside them. Below, the two measured facts are set as
 * large statements with their exact qualifications, the two contributions
 * read as two wide columns, and the website and source links close the page.
 */
export function UPlateWorld({ project, backHref, onBack }: UPlateWorldProps) {
  const titleId = worldTitleId(project.id);
  const counts = quantifiedFigures(project);
  const statements = plainFigures(project);
  const links = proofLinks(project);

  return (
    <article className="world up" data-testid={`world-${project.id}`} data-world={project.id} aria-labelledby={titleId}>
      <header className="up__hero">
        <WorldBack id={project.id} href={backHref} onClick={onBack} />
        <div className="up__intro">
          <p className="label world__kicker up__kicker">{project.kind}</p>
          <h1 className="up__name" id={titleId} tabIndex={-1}>
            {project.name}
          </h1>
          <dl className="up__meta">
            <div>
              <dt className="label world__kicker">Role</dt>
              <dd>{project.role}</dd>
            </div>
            {project.dates ? (
              <div>
                <dt className="label world__kicker">Dates</dt>
                <dd>{project.dates}</dd>
              </div>
            ) : null}
          </dl>
          <p className="up__summary">{project.summary}</p>
        </div>
        <div className="up__stage" data-world-visual="">
          <ScreenFan project={project} className="up__fan" />
        </div>
      </header>

      <section className="up__facts" aria-label="Facts">
        <div className="up__facts-inner" data-testid={`world-figures-${project.id}`}>
          {counts.map((figure) => (
            <p className="up__count" key={figure.qualifier}>
              <span className="up__count-value">{figure.value}</span>
              <span className="up__count-qualifier">{figure.qualifier}</span>
            </p>
          ))}
          {statements.map((statement) => (
            <p className="up__statement" key={statement}>
              {statement}
            </p>
          ))}
        </div>
      </section>

      <section className="up__work" aria-label="What Jeffrey built">
        <ol className="up__parts" data-testid={`world-contributions-${project.id}`}>
          {project.contributions.map((contribution, index) => (
            <li className="up__part" key={contribution.id}>
              <p className="label up__part-index">{ordinal(index)}</p>
              <h2 className="up__part-label">{contribution.label}</h2>
              <div className="world__body up__part-body">
                {contribution.body.map((sentence) => (
                  <p key={sentence}>{sentence}</p>
                ))}
              </div>
            </li>
          ))}
        </ol>
        <nav className="up__links" aria-label={`${project.name} links`}>
          {links.map((link) => (
            <WorldLink className="up__link" link={link} key={link.href} />
          ))}
        </nav>
      </section>
    </article>
  );
}
