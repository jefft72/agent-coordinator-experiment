import type { MouseEventHandler } from 'react';
import { education, identity, skills } from '../content/site';
import { contactDestination } from './terminal-model';
import './background.css';

export interface BackgroundWorldProps {
  /** Already resolved by the route controller; rendered verbatim. */
  backHref: string;
  onBack?: MouseEventHandler<HTMLAnchorElement>;
}

/**
 * The background destination: every education, coursework and skill fact
 * from the content, set as one ledger. The left column names the kind of
 * fact, the right column is the fact itself, large enough to be the page's
 * visual material. No dates beyond those the content supplies, so none.
 * The heading carries id world-title-background and tabIndex -1, and the
 * Back link data-testid world-back-background, matching the other worlds
 * so the route controller can focus and find them the same way.
 */
export function BackgroundWorld({ backHref, onBack }: BackgroundWorldProps) {
  return (
    <article className="background" data-testid="background-world" aria-labelledby="world-title-background">
      <div className="background__bar">
        <a className="background__back" href={backHref} onClick={onBack} data-testid="world-back-background">
          Back to work
        </a>
        <span className="background__owner">{identity.name}</span>
      </div>

      <header className="background__head" data-world-visual="">
        <h1 className="background__title" id="world-title-background" tabIndex={-1}>
          Background
        </h1>
      </header>

      <dl className="ledger">
        <div className="ledger__row ledger__row--school">
          <dt className="ledger__key">Education</dt>
          <dd className="ledger__value">
            <p className="ledger__school">{education.school}</p>
            <p className="ledger__degree">{education.degree}</p>
            <p className="ledger__place">{education.location}</p>
          </dd>
        </div>

        <div className="ledger__row">
          <dt className="ledger__key">Coursework</dt>
          <dd className="ledger__value">
            <ul className="ledger__courses">
              {education.coursework.map((course) => (
                <li key={course}>{course}</li>
              ))}
            </ul>
          </dd>
        </div>

        {skills.map((group) => (
          <div className="ledger__row ledger__row--skills" key={group.label}>
            <dt className="ledger__key">{group.label}</dt>
            <dd className="ledger__value">
              <ul className="ledger__skills">
                {group.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </dd>
          </div>
        ))}
      </dl>

      <footer className="background__foot">
        <ul className="background__contact" aria-label="Contact">
          {identity.contact.map((link) => {
            const external = link.href.startsWith('http');
            return (
              <li key={link.href}>
                <a href={link.href} target={external ? '_blank' : undefined} rel={external ? 'noreferrer' : undefined}>
                  {contactDestination(link.href)}
                </a>
              </li>
            );
          })}
        </ul>
        <a className="background__back" href={backHref} onClick={onBack}>
          Back to work
        </a>
      </footer>
    </article>
  );
}
