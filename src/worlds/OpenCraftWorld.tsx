import type { MouseEventHandler } from 'react';
import type { Project } from '../content/types';
import { TaskTrace } from '../chapters/TaskTrace';
import { AwardTitles, WorldBack, WorldImage, WorldLink } from './WorldFrame';
import { ordinal, proofLinks, worldTitleId } from './world-model';
import './opencraft-world.css';

export interface OpenCraftWorldProps {
  project: Project;
  backHref: string;
  onBack?: MouseEventHandler<HTMLAnchorElement>;
}

/**
 * The OpenCraft world. The demo scene fills the viewport edge to edge; the
 * only thing on it is the Back chip and the caption at its foot. A sharp
 * off-white band carries the project name at the width of the page, then a
 * solid forest band carries the exact award text with its proof. The story
 * below is set on the dark olive field: the summary as one large sentence,
 * the role and stack as flat facts, Jeffrey's three parts as a numbered
 * sequence, the coordination map as a spacious full-width act, and the
 * three outward links as the largest type on the page.
 */
export function OpenCraftWorld({ project, backHref, onBack }: OpenCraftWorldProps) {
  const evidence = project.evidence[0];
  const links = proofLinks(project);
  const titleId = worldTitleId(project.id);

  return (
    <article className="world oc" data-testid={`world-${project.id}`} data-world={project.id} aria-labelledby={titleId}>
      <header className="oc__hero">
        <WorldBack id={project.id} href={backHref} onClick={onBack} />
        {evidence ? (
          <div className="oc__media" data-world-visual="">
            <WorldImage item={evidence} className="oc__image" />
          </div>
        ) : null}
        <div className="oc__band">
          <p className="label oc__kicker">{project.kind}</p>
          <h1 className="oc__name" id={titleId} tabIndex={-1}>
            {project.name}
          </h1>
        </div>
        {project.award ? (
          <div className="oc__award" data-testid={`world-award-${project.id}`}>
            <AwardTitles award={project.award} className="oc__award-inner" />
          </div>
        ) : null}
      </header>

      <section className="oc__story" aria-label="What Jeffrey built">
        <div className="oc__story-grid">
          <p className="world__summary oc__summary">{project.summary}</p>
          <dl className="oc__facts">
            <div className="oc__fact">
              <dt className="label world__kicker">Role</dt>
              <dd>{project.role}</dd>
            </div>
            {project.figures.map((figure) => (
              <div className="oc__fact" key={figure}>
                <dt className="label world__kicker">Stack</dt>
                <dd>{figure}</dd>
              </div>
            ))}
          </dl>
          <ol className="oc__parts" data-testid={`world-contributions-${project.id}`}>
            {project.contributions.map((contribution, index) => (
              <li className="oc__part" key={contribution.id}>
                <span className="oc__part-index">{ordinal(index)}</span>
                <h2 className="oc__part-label">{contribution.label}</h2>
                <div className="world__body oc__part-body">
                  {contribution.body.map((sentence) => (
                    <p key={sentence}>{sentence}</p>
                  ))}
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {project.flow ? (
        <section className="oc__trace" aria-label={project.flow.title}>
          <div className="oc__trace-inner">
            <TaskTrace project={project} />
          </div>
        </section>
      ) : null}

      <nav className="oc__proof" aria-label={`${project.name} links`}>
        <p className="label oc__proof-kicker">See it</p>
        <ul className="oc__proof-list">
          {links.map((link) => (
            <li key={link.href}>
              <WorldLink className="oc__proof-link" link={link} />
            </li>
          ))}
        </ul>
      </nav>
    </article>
  );
}
