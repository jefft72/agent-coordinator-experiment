import type { MouseEventHandler } from 'react';
import type { Project } from '../content/types';
import { AwardTitles, WorldBack, WorldImage, WorldLink } from './WorldFrame';
import { ordinal, proofLinks, worldTitleId } from './world-model';
import './plain-world.css';

export interface PlainWorldProps {
  project: Project;
  backHref: string;
  onBack?: MouseEventHandler<HTMLAnchorElement>;
}

/**
 * The plain factual destination: every record of the project in document
 * order on the near-black field, with the first evidence image when there is
 * one. It is the fallback for a project id without an authored world and
 * the reference for what each authored world must still contain.
 */
export function PlainWorld({ project, backHref, onBack }: PlainWorldProps) {
  const titleId = worldTitleId(project.id);
  const evidence = project.evidence[0];
  return (
    <article className="world plain" data-testid={`world-${project.id}`} data-world={project.id} aria-labelledby={titleId}>
      <WorldBack id={project.id} href={backHref} onClick={onBack} />
      <header className="plain__head">
        <p className="label world__kicker">{project.kind}</p>
        <h1 className="plain__name" id={titleId} tabIndex={-1}>
          {project.name}
        </h1>
        <p className="plain__role">{project.role}</p>
        {project.dates ? <p className="plain__dates">{project.dates}</p> : null}
        {project.award ? <AwardTitles award={project.award} /> : null}
      </header>
      <div className="plain__visual" data-world-visual="">
        {evidence ? <WorldImage item={evidence} caption="below" /> : null}
      </div>
      <section className="plain__story" aria-label="What Jeffrey built">
        <p className="world__summary">{project.summary}</p>
        <ul className="plain__figures">
          {project.figures.map((figure) => (
            <li key={figure}>{figure}</li>
          ))}
        </ul>
        <ol className="plain__parts">
          {project.contributions.map((contribution, index) => (
            <li key={contribution.id} className="plain__part">
              <span className="label world__kicker">{ordinal(index)}</span>
              <h2 className="plain__part-label">{contribution.label}</h2>
              <div className="world__body">
                {contribution.body.map((sentence) => (
                  <p key={sentence}>{sentence}</p>
                ))}
              </div>
            </li>
          ))}
        </ol>
        {proofLinks(project).length > 0 ? (
          <ul className="plain__links">
            {proofLinks(project).map((link) => (
              <li key={link.href}>
                <WorldLink link={link} />
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </article>
  );
}
