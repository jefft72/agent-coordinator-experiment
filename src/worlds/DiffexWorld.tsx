import type { MouseEventHandler } from 'react';
import type { Project } from '../content/types';
import { WorldBack, WorldLink } from './WorldFrame';
import { ordinal, proofLinks, quantifiedFigures, worldTitleId } from './world-model';
import './diffex-world.css';

export interface DiffexWorldProps {
  project: Project;
  backHref: string;
  onBack?: MouseEventHandler<HTMLAnchorElement>;
}

/**
 * The Diffex world, in black and white type only. The name is set as an
 * oversized wordmark and is the surface the transition expands into; the
 * two qualified evidence figures share the first viewport with it on a white
 * band, their exact qualifications attached; then the harness story runs on
 * black as an authored sequence: the summary, the four named steps of one
 * evolution cycle laid out as a row, the three contributions in turn with the
 * result set as the closing statement, and the two real links. No product
 * screenshot, benchmark graph or terminal output is drawn.
 */
export function DiffexWorld({ project, backHref, onBack }: DiffexWorldProps) {
  const titleId = worldTitleId(project.id);
  const figures = quantifiedFigures(project);
  const links = proofLinks(project);
  const closing = project.contributions[project.contributions.length - 1];
  const sequence = project.contributions.slice(0, -1);

  return (
    <article className="world dx" data-testid={`world-${project.id}`} data-world={project.id} aria-labelledby={titleId}>
      <header className="dx__opening">
        <WorldBack id={project.id} href={backHref} onClick={onBack} />
        <div className="dx__mark" data-world-visual="">
          <p className="label dx__kicker">{project.kind}</p>
          <h1 className="dx__name" id={titleId} tabIndex={-1}>
            {project.name}
          </h1>
          <p className="dx__role">
            <span>{project.role}</span>
            {project.dates ? <span>{project.dates}</span> : null}
          </p>
        </div>
        <section className="dx__evidence" aria-label="Evidence" data-testid={`world-figures-${project.id}`}>
          {figures.map((figure) => (
            <p className="dx__figure" key={figure.qualifier}>
              <span className="dx__figure-value">{figure.value}</span>
              <span className="dx__figure-qualifier">{figure.qualifier}</span>
            </p>
          ))}
        </section>
      </header>

      <section className="dx__story" aria-label="The harness">
        <div className="dx__story-inner">
          <p className="dx__summary">{project.summary}</p>

          {project.flow ? (
            <section className="dx__cycle" aria-labelledby={`${titleId}-cycle`}>
              <h2 className="label dx__cycle-title" id={`${titleId}-cycle`}>
                {project.flow.title}
              </h2>
              <ol className="dx__steps">
                {project.flow.steps.map((step, index) => (
                  <li className="dx__step" key={step.id}>
                    <span className="dx__step-index">{ordinal(index)}</span>
                    <span className="dx__step-label">{step.label}</span>
                    {step.note ? <span className="dx__step-note">{step.note}</span> : null}
                  </li>
                ))}
              </ol>
            </section>
          ) : null}

          <ol className="dx__parts" data-testid={`world-contributions-${project.id}`}>
            {sequence.map((contribution, index) => (
              <li className="dx__part" key={contribution.id} data-side={index % 2 === 0 ? 'left' : 'right'}>
                <h2 className="dx__part-label">
                  <span className="dx__part-index">{ordinal(index)}</span>
                  {contribution.label}
                </h2>
                <div className="world__body dx__part-body">
                  {contribution.body.map((sentence) => (
                    <p key={sentence}>{sentence}</p>
                  ))}
                </div>
              </li>
            ))}
            {closing ? (
              <li className="dx__closing" key={closing.id}>
                <h2 className="label dx__closing-label">
                  <span className="dx__part-index">{ordinal(sequence.length)}</span>
                  {closing.label}
                </h2>
                {closing.body.map((sentence) => (
                  <p className="dx__closing-text" key={sentence}>
                    {sentence}
                  </p>
                ))}
              </li>
            ) : null}
          </ol>

          <nav className="dx__links" aria-label={`${project.name} links`}>
            {links.map((link) => (
              <WorldLink className="dx__link" link={link} key={link.href} />
            ))}
          </nav>
        </div>
      </section>
    </article>
  );
}
