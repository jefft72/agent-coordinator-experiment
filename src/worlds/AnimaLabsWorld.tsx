import type { MouseEventHandler } from 'react';
import type { Project } from '../content/types';
import { AwardTitles, WorldBack, WorldImage, WorldLink } from './WorldFrame';
import { ordinal, plainFigures, proofLinks, quantifiedFigures, worldTitleId } from './world-model';
import './animalabs-world.css';

export interface AnimaLabsWorldProps {
  project: Project;
  backHref: string;
  onBack?: MouseEventHandler<HTMLAnchorElement>;
}

/**
 * The AnimaLabs world. It opens as one dark viewport: the pictorial dish
 * region of the demo title frame, cropped clear of the frame's own lettering,
 * held in a large circular aperture against a near-black violet field; the
 * project name set across the foot of the field, cutting into the aperture;
 * and the two exact Cal Hacks awards on a solid plum strip. Then the page turns
 * sharp ivory and reads like the report the pipeline produces: the real
 * counts, 7 and 23, set as the largest type on the page with their exact
 * qualifiers, a narrow ownership column with the role and summary, and a wide
 * research story made of the three contributions and the five named steps
 * of how a report is produced.
 */
export function AnimaLabsWorld({ project, backHref, onBack }: AnimaLabsWorldProps) {
  const evidence = project.evidence[0];
  const titleId = worldTitleId(project.id);
  const counts = quantifiedFigures(project);
  const statements = plainFigures(project);
  const links = proofLinks(project);

  return (
    <article className="world al" data-testid={`world-${project.id}`} data-world={project.id} aria-labelledby={titleId}>
      <header className="al__opening">
        <WorldBack id={project.id} href={backHref} onClick={onBack} />
        <div className="al__stage">
          <p className="label world__kicker al__kicker">{project.kind}</p>
          {evidence ? (
            <div className="al__aperture" data-world-visual="">
              <WorldImage item={evidence} className="al__image" caption="none" />
            </div>
          ) : null}
          <h1 className="al__name" id={titleId} tabIndex={-1}>
            {project.name}
          </h1>
          {evidence ? <p className="al__source">{evidence.caption}</p> : null}
        </div>
        {project.award ? (
          <div className="al__award" data-testid={`world-award-${project.id}`}>
            <AwardTitles award={project.award} className="al__award-inner" />
          </div>
        ) : null}
      </header>

      <section className="al__report" aria-label="What the pipeline produced and what Jeffrey built">
        <div className="al__report-inner">
          <div className="al__counts" data-testid={`world-figures-${project.id}`}>
            {counts.map((figure, index) => (
              <p className="al__count" key={figure.qualifier} style={{ ['--i' as string]: index }}>
                <span className="al__count-value">{figure.value}</span>
                <span className="al__count-qualifier">{figure.qualifier}</span>
              </p>
            ))}
            {statements.map((statement) => (
              <p className="al__stamp" key={statement}>
                {statement}
              </p>
            ))}
          </div>

          <div className="al__reading">
            <aside className="al__ownership" aria-label="Ownership">
              <p className="label al__ownership-kicker">Ownership</p>
              <p className="al__role">{project.role}</p>
              <p className="al__summary">{project.summary}</p>
              <ul className="al__links">
                {links.map((link) => (
                  <li key={link.href}>
                    <WorldLink className="al__link" link={link} />
                  </li>
                ))}
              </ul>
            </aside>

            <div className="al__story">
              <ol className="al__sections" data-testid={`world-contributions-${project.id}`}>
                {project.contributions.map((contribution, index) => (
                  <li className="al__section" key={contribution.id}>
                    <p className="label al__section-index">{`§ ${ordinal(index)}`}</p>
                    <h2 className="al__section-label">{contribution.label}</h2>
                    <div className="world__body al__section-body">
                      {contribution.body.map((sentence) => (
                        <p key={sentence}>{sentence}</p>
                      ))}
                    </div>
                  </li>
                ))}
              </ol>

              {project.flow ? (
                <section className="al__method" aria-labelledby={`${titleId}-method`}>
                  <h2 className="label al__method-title" id={`${titleId}-method`}>
                    {project.flow.title}
                  </h2>
                  <ol className="al__steps">
                    {project.flow.steps.map((step, index) => (
                      <li className="al__step" key={step.id}>
                        <span className="al__step-index">{ordinal(index)}</span>
                        <span className="al__step-label">{step.label}</span>
                        {step.note ? <span className="al__step-note">{step.note}</span> : null}
                      </li>
                    ))}
                  </ol>
                </section>
              ) : null}
            </div>
          </div>
        </div>
      </section>
    </article>
  );
}
