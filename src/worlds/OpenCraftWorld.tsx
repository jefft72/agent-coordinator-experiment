import type { MouseEventHandler } from 'react';
import type { Project } from '../content/types';
import { TaskTrace } from '../chapters/TaskTrace';
import { AwardTitles, WorldBack, WorldImage, WorldLink } from './WorldFrame';
import { worldTitleId } from './world-model';
import './opencraft-world.css';

export interface OpenCraftWorldProps {
  project: Project;
  backHref: string;
  onBack?: MouseEventHandler<HTMLAnchorElement>;
}

/**
 * The OpenCraft world. The opening is one authored viewport: the demo scene
 * as a landscape crop that keeps the hut, the agent and the farm across the
 * upper part, an off-white band that cuts into the lower edge of the picture
 * and carries the project name at the width of the page, and a solid forest
 * strip with the event, the exact Dedalus award and its proof. Everything is
 * visible at rest. The body is a graphite reading field: the ownership
 * statement as one large asymmetric block with the role and stack grouped
 * at its baseline, then the task trace as the principal exhibit, which holds
 * every contribution sentence behind its real controls, and a short action
 * area with the source and the demo as the primary actions.
 */
export function OpenCraftWorld({ project, backHref, onBack }: OpenCraftWorldProps) {
  const evidence = project.evidence[0];
  const titleId = worldTitleId(project.id);
  const proofHref = project.award?.proof.href;
  const actions = project.links.filter((link) => link.href !== proofHref);

  return (
    <article className="world oc" data-testid={`world-${project.id}`} data-world={project.id} aria-labelledby={titleId}>
      <header className="oc__opening">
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

      <section className="oc__ownership" aria-label="What Jeffrey built">
        <p className="oc__statement">{project.summary}</p>
        <dl className="oc__meta">
          <div className="oc__meta-item">
            <dt className="label oc__meta-term">Role</dt>
            <dd>{project.role}</dd>
          </div>
          {project.figures.map((figure) => (
            <div className="oc__meta-item" key={figure}>
              <dt className="label oc__meta-term">Stack</dt>
              <dd>{figure}</dd>
            </div>
          ))}
        </dl>
      </section>

      {project.flow ? (
        <section className="oc__exhibit" aria-label={project.flow.title}>
          <div className="oc__exhibit-inner">
            <TaskTrace project={project} />
          </div>
        </section>
      ) : null}

      <nav className="oc__actions" aria-label={`${project.name} links`}>
        <ul className="oc__action-list">
          {actions.map((link) => (
            <li key={link.href}>
              <WorldLink className="oc__action" link={link} />
            </li>
          ))}
        </ul>
        {project.award ? <WorldLink className="oc__action-proof" link={project.award.proof} /> : null}
      </nav>
    </article>
  );
}
