import type { MouseEvent } from 'react';
import { identity } from '../content/site';
import { LidLens } from './LidLens';
import { NavTerminal, type NavigateHandler } from './NavTerminal';
import { contactDestination } from './terminal-model';
import './personal.css';

export interface PersonalWorldProps {
  /** Called with the click and the href for every link to one of the site's own destinations. */
  onNavigate?: (event: MouseEvent<HTMLAnchorElement>, href: string) => void;
}

/**
 * The homepage's last scene. The real lid photograph is the plane: three of
 * its stickers open pages and a magnifier follows the pointer. A compact
 * terminal that navigates the site sits across the photograph's lower-right
 * edge, and the contact destinations close the scene as a strip.
 * Section id "about", contact id "contact".
 */
export function PersonalWorld({ onNavigate }: PersonalWorldProps) {
  const navigate: NavigateHandler | undefined = onNavigate;
  return (
    <section
      className="personal"
      id="about"
      data-testid="chapter-about"
      data-zone="about"
      data-chapter="about"
      aria-labelledby="about-heading"
    >
      <div className="personal__strip">
        <h2 className="personal__label" id="about-heading">
          About
        </h2>
        <p className="personal__strip-note">{identity.name}</p>
      </div>
      <div className="personal__scene">
        <LidLens onNavigate={navigate} />
        <NavTerminal onNavigate={navigate} />
      </div>
      <section
        className="personal__contact"
        id="contact"
        data-testid="chapter-contact"
        data-zone="about"
        data-chapter="contact"
        aria-labelledby="contact-heading"
      >
        <h2 className="personal__contact-heading" id="contact-heading">
          Contact
        </h2>
        <ul className="personal__addresses">
          {identity.contact.map((link) => {
            const external = link.href.startsWith('http');
            return (
              <li key={link.href} className="personal__address-row">
                <a
                  className="personal__address"
                  href={link.href}
                  target={external ? '_blank' : undefined}
                  rel={external ? 'noreferrer' : undefined}
                >
                  {contactDestination(link.href)}
                </a>
                <span className="personal__address-label">{link.label}</span>
              </li>
            );
          })}
        </ul>
        <p className="personal__signature">{identity.name}</p>
      </section>
    </section>
  );
}
