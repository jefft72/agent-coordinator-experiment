import type { MouseEventHandler } from 'react';
import type { ExperienceEntry, Project } from '../../content/types';
import { education, identity, skills } from '../../content/site';
import { withBase } from '../../lib/base';
import { ContentLink } from '../../chapters/ContentLink';
import './world-stub.css';

/**
 * Temporary, plain renderings of the factual records while the world and
 * personal helpers finish their authored compositions. Nothing here is
 * invented: the heading, the real evidence as the expanding visual, every
 * contribution sentence, the award and the verified links. Replaced by
 * cherry-picking the helpers' commits.
 */
interface BackProps {
  backHref: string;
  onBack?: MouseEventHandler<HTMLAnchorElement>;
}

function Back({ backHref, onBack }: BackProps) {
  return (
    <a className="stub__back" href={backHref} onClick={onBack} data-testid="world-back">
      Back to work
    </a>
  );
}

export function ProjectWorldStub({ project, backHref, onBack }: { project: Project } & BackProps) {
  const picture = project.evidence[0];
  return (
    <article className="stub" data-testid={`world-${project.id}`}>
      {picture ? (
        <div className="stub__visual" data-world-visual>
          <img src={withBase(picture.src)} alt={picture.alt} width={picture.width} height={picture.height} />
        </div>
      ) : (
        <div className="stub__visual stub__visual--type" data-world-visual aria-hidden="true">
          {project.name}
        </div>
      )}
      <div className="stub__body">
        <Back backHref={backHref} onBack={onBack} />
        <h1 className="stub__title">{project.name}</h1>
        <p className="stub__kind">{project.kind}</p>
        <p>{project.role}</p>
        {project.dates ? <p>{project.dates}</p> : null}
        {project.award ? (
          <div className="stub__award">
            <p>{project.award.event}</p>
            <ul>
              {project.award.titles.map((title) => (
                <li key={title.title}>
                  {title.outcome} {title.title}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <p className="stub__summary">{project.summary}</p>
        <ul className="stub__figures">
          {project.figures.map((figure) => (
            <li key={figure}>{figure}</li>
          ))}
        </ul>
        {project.contributions.map((contribution) => (
          <section key={contribution.id} className="stub__contribution">
            <h2>{contribution.label}</h2>
            {contribution.body.map((sentence) => (
              <p key={sentence}>{sentence}</p>
            ))}
          </section>
        ))}
        <ul className="stub__links">
          {project.links.map((link) => (
            <li key={link.href}>
              <ContentLink link={link} />
            </li>
          ))}
        </ul>
      </div>
    </article>
  );
}

export function ExperienceWorldStub({ entry, project, backHref, onBack }: { entry: ExperienceEntry; project: Project } & BackProps) {
  return (
    <article className="stub stub--light" data-testid={`world-${project.id}`}>
      <div className="stub__visual stub__visual--type" data-world-visual aria-hidden="true">
        {entry.organisation}
      </div>
      <div className="stub__body">
        <Back backHref={backHref} onBack={onBack} />
        <h1 className="stub__title">{entry.organisation}</h1>
        <p>{entry.role}</p>
        <p>
          {entry.dates}, {entry.location}
        </p>
        <p className="stub__summary">{project.summary}</p>
        {project.contributions.map((contribution) => (
          <section key={contribution.id} className="stub__contribution">
            <h2>{contribution.label}</h2>
            {contribution.body.map((sentence) => (
              <p key={sentence}>{sentence}</p>
            ))}
          </section>
        ))}
      </div>
    </article>
  );
}

export function BackgroundWorldStub({ backHref, onBack }: BackProps) {
  return (
    <article className="stub stub--light" data-testid="world-background">
      <div className="stub__body">
        <Back backHref={backHref} onBack={onBack} />
        <h1 className="stub__title">Background</h1>
        <h2>Education</h2>
        <p>
          {education.school}, {education.location}
        </p>
        <p>{education.degree}</p>
        <ul>
          {education.coursework.map((course) => (
            <li key={course}>{course}</li>
          ))}
        </ul>
        {skills.map((group) => (
          <section key={group.label}>
            <h2>{group.label}</h2>
            <p>{group.items.join(', ')}</p>
          </section>
        ))}
        <ul className="stub__links">
          {identity.contact.map((link) => (
            <li key={link.href}>
              <ContentLink link={link} />
            </li>
          ))}
        </ul>
      </div>
    </article>
  );
}

export function PersonalWorldStub({ backgroundHref, onNavigate }: { backgroundHref: string; onNavigate?: (event: React.MouseEvent<HTMLAnchorElement>, href: string) => void }) {
  return (
    <section className="stub stub--personal" id="about" data-zone="about" data-chapter="about" aria-labelledby="about-heading">
      <div className="stub__body">
        <h2 className="stub__title" id="about-heading">
          About
        </h2>
        <p>
          {education.school}, {education.degree}
        </p>
        <a href={backgroundHref} onClick={(event) => onNavigate?.(event, backgroundHref)}>
          Background
        </a>
        <section id="contact" data-chapter="contact" aria-labelledby="contact-heading">
          <h2 id="contact-heading">Contact</h2>
          <ul className="stub__links">
            {identity.contact.map((link) => (
              <li key={link.href}>
                <ContentLink link={link} />
              </li>
            ))}
          </ul>
        </section>
      </div>
    </section>
  );
}
