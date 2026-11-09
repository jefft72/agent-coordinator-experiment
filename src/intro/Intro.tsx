import { useCallback, type CSSProperties, type MouseEvent } from 'react';
import { identity } from '../content/site';
import { useReducedMotion } from '../lib/useReducedMotion';
import { LaptopControl } from '../opening/LaptopControl';
import { INTRO_HEIGHTS } from './intro-path';
import '../opening/opening.css';
import './intro.css';

/**
 * The introduction's document: one tall section whose stage is pinned for
 * the length of the fall. The fixed scene beneath the page shows through
 * it: the closed laptop in the shaft at rest, then the fall, the hinge
 * opening, and the camera closing on the terminal's editor pane, inside
 * which the first section of the page appears and grows until it is the
 * page. The name and the three factual lines read over the quiet upper and
 * lower regions at rest and leave as the fall begins. Skip intro lands on
 * the same endpoint at once. Under reduced motion the section is one
 * viewport, the scene holds its rest frame, and the control reads Enter.
 */
const HEIGHT = { '--intro-heights': INTRO_HEIGHTS } as CSSProperties;

export function Intro() {
  const reduced = useReducedMotion();

  const skip = useCallback((event: MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const section = event.currentTarget.closest<HTMLElement>('.opening');
    const target = document.getElementById('hackathons');
    if (!section || !target) return;
    event.preventDefault();
    window.scrollTo({ top: section.offsetTop + section.offsetHeight, behavior: 'instant' });
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  }, []);

  return (
    <section className="opening" id="opening" data-testid="opening" data-zone="opening" aria-labelledby="name" style={HEIGHT}>
      <div className="opening__stage">
        <div className="opening__identity" data-testid="identity">
          {identity.lines.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
        <h1 className="opening__name" id="name">
          <span className="opening__first">{identity.first}</span> <span className="opening__last">{identity.last}</span>
        </h1>
        <LaptopControl />
        <a className="opening__skip label" href="#hackathons" onClick={skip} data-testid="skip-opening">
          {reduced ? 'Enter the site' : 'Skip intro'}
        </a>
        {reduced ? null : (
          <p className="opening__scroll label" aria-hidden="true">
            Scroll
          </p>
        )}
      </div>
    </section>
  );
}
