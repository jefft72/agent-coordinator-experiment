import type { CSSProperties } from 'react';
import { chapters, projectById } from '../content/site';
import type { Project } from '../content/types';
import { ChapterEntry } from './ChapterEntry';
import { ContentLink } from './ContentLink';
import { ContributionBlocks } from './Contributions';
import { Flow } from './Flow';
import { ScreenFan } from './ScreenFan';
import './ventures.css';

const chapter = chapters.find((entry) => entry.id === 'ventures') ?? chapters[2];
const diffex = projectById.diffex;
const uplate = projectById.uplate;

/**
 * 03 / Ventures: the dark field returns with two vertically sequenced product
 * stories that share no card template. Diffex is told in wide type, with the
 * two evidence figures set large beside their qualifications. UPlate reverses
 * the balance: the real phone screenshots carry the weight beside the name.
 */
export function Ventures() {
  return (
    <section
      className="chapter"
      id="ventures"
      data-testid="chapter-ventures"
      data-zone="ventures"
      data-chapter="ventures"
      data-takeover=""
      data-phase="threshold"
      aria-labelledby="ventures-heading"
    >
      <div className="chapter__inner">
        <ChapterEntry chapter={chapter} aside={`${diffex.name} / ${uplate.name}`} />
        <DiffexStory project={diffex} />
        <UplateStory project={uplate} />
      </div>
    </section>
  );
}

/** Kind, role, and dates, adjacent to the name in both stories. */
function Meta({ project, className, style }: { project: Project; className?: string; style?: CSSProperties }) {
  return (
    <div className={className ? `venture__meta ${className}` : 'venture__meta'} style={style}>
      <p className="venture__kind">{project.kind}</p>
      <p className="venture__role">{project.role}</p>
      {project.dates ? <p className="venture__dates">{project.dates}</p> : null}
    </div>
  );
}

function Links({ project }: { project: Project }) {
  return (
    <ul className="links venture__links arrive" data-reveal="">
      {project.links.map((link) => (
        <li key={link.href}>
          <ContentLink link={link} className="link--strong" />
        </li>
      ))}
    </ul>
  );
}

/**
 * Splits a figure at the first space after its number, so the number can be
 * set large with its qualification immediately underneath in the same block.
 * The full string stays in the DOM as "number qualification".
 */
function splitFigure(figure: string): { number: string; qualification: string } {
  const space = figure.indexOf(' ');
  if (space === -1) return { number: figure, qualification: '' };
  return { number: figure.slice(0, space), qualification: figure.slice(space + 1) };
}

/**
 * Diffex: a very large name, the meta at its baseline, two qualified figures
 * side by side, the flow, the blocks, the links. The name, the meta, and the
 * two figures arrive with the chapter title on the takeover as one staggered
 * composition, each on its own plane; the rest arrives in its own time.
 */
function DiffexStory({ project }: { project: Project }) {
  return (
    <article className="venture venture--diffex" data-testid={`project-${project.id}`} aria-labelledby={`project-title-${project.id}`}>
      <header className="venture-diffex__head">
        <h3 className="project__title venture-diffex__title plane" style={{ '--travel': '12vh' } as CSSProperties} id={`project-title-${project.id}`}>
          {project.name}
        </h3>
        <Meta project={project} className="plane" style={{ '--travel': '15vh' } as CSSProperties} />
      </header>
      <ul className="venture-diffex__figures">
        {project.figures.map((figure, index) => {
          const { number, qualification } = splitFigure(figure);
          return (
            <li key={figure} className="venture-diffex__figure plane plane--solid" style={{ '--travel': `${19 + index * 5}vh` } as CSSProperties}>
              <strong className="venture-diffex__number">{number}</strong>{' '}
              <span className="venture-diffex__qualification">{qualification}</span>
            </li>
          );
        })}
      </ul>
      <p className="summary venture-diffex__summary arrive" data-reveal="">
        {project.summary}
      </p>
      {project.flow ? (
        <Flow project={project.id} title={project.flow.title} steps={project.flow.steps} className="venture-diffex__flow arrive" reveal />
      ) : null}
      <ContributionBlocks project={project.id} contributions={project.contributions} className="venture-diffex__blocks" reveal />
      <Links project={project} />
    </article>
  );
}

/**
 * UPlate: the screen fan on the left, the name and the reading column on the
 * right. The fan opens from a closed stack as the story arrives, and the
 * screens pull back as About covers them.
 */
function UplateStory({ project }: { project: Project }) {
  return (
    <article className="venture venture--uplate" data-testid={`project-${project.id}`} data-reveal="" aria-labelledby={`project-title-${project.id}`}>
      <header className="venture-uplate__head arrive" style={{ '--i': 0 } as CSSProperties}>
        <h3 className="project__title" id={`project-title-${project.id}`}>
          {project.name}
        </h3>
        <Meta project={project} />
      </header>
      <ScreenFan project={project} className="recedes" />
      <div className="venture-uplate__text arrive" style={{ '--i': 1 } as CSSProperties}>
        <ul className="venture-uplate__stats">
          {project.figures.map((figure) => (
            <li key={figure}>{figure}</li>
          ))}
        </ul>
        <p className="summary venture-uplate__summary">{project.summary}</p>
        <ContributionBlocks project={project.id} contributions={project.contributions} className="venture-uplate__blocks" reveal />
        <Links project={project} />
      </div>
    </article>
  );
}
