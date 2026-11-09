import { projectById } from '../../content/site';
import { withBase } from '../../lib/base';
import { hrefFor, type Destination } from '../../router/destination';
import type { EnterWorld } from '../gallery/HackathonGallery';
import './ventures.css';

export interface VenturesGalleryProps {
  onEnter: EnterWorld;
}

/**
 * Scene 4: the asymmetric Ventures gallery. One dark field. Diffex is a
 * large typographic portal set high on the left with its two qualified
 * figures; UPlate is a bright image portal on the right, set lower, built
 * from the three real app screens. Unequal widths, offset baselines, room
 * around both. Each portal is one link into its destination.
 */
export function VenturesGallery({ onEnter }: VenturesGalleryProps) {
  const diffex = projectById.diffex;
  const uplate = projectById.uplate;
  const toDiffex: Destination = { kind: 'project', id: 'diffex' };
  const toUplate: Destination = { kind: 'project', id: 'uplate' };
  return (
    <section className="ventures" id="ventures" data-zone="ventures" data-chapter="ventures" aria-labelledby="ventures-heading" data-testid="ventures">
      <div className="ventures__strip">
        <h2 className="ventures__title" id="ventures-heading">
          Ventures
        </h2>
        <p className="ventures__note">Two companies co-founded</p>
      </div>

      <article className="portal portal--diffex" data-testid="ventures-diffex" aria-labelledby="portal-diffex">
        <a className="portal__enter" href={hrefFor(toDiffex)} data-origin-focus="project:diffex" data-testid="ventures-enter-diffex" onClick={(event) => onEnter(toDiffex, event, 'project:diffex')}>
          <span className="portal__name portal__name--type" id="portal-diffex" data-transition-media data-origin-key="project:diffex">
            {diffex.name}
          </span>
          <span className="portal__cta">Enter {diffex.name}</span>
        </a>
        <p className="portal__kind">
          {diffex.kind}. {diffex.role}, {diffex.dates}.
        </p>
        <p className="portal__summary">{diffex.summary}</p>
        <ul className="portal__figures">
          {diffex.figures.map((figure) => (
            <li key={figure}>{figure}</li>
          ))}
        </ul>
      </article>

      <article className="portal portal--uplate" data-testid="ventures-uplate" aria-labelledby="portal-uplate">
        <a className="portal__enter" href={hrefFor(toUplate)} data-origin-focus="project:uplate" data-testid="ventures-enter-uplate" onClick={(event) => onEnter(toUplate, event, 'project:uplate')}>
          <span className="portal__screens" data-transition-media data-origin-key="project:uplate">
            {uplate.evidence.map((screen, index) => (
              <img key={screen.src} src={withBase(screen.src)} alt={screen.alt} width={screen.width} height={screen.height} loading="lazy" decoding="async" data-index={index} />
            ))}
          </span>
          <span className="portal__name" id="portal-uplate">
            {uplate.name}
          </span>
          <span className="portal__cta">Enter {uplate.name}</span>
        </a>
        <p className="portal__kind">
          {uplate.kind}. {uplate.role}, {uplate.dates}.
        </p>
        <p className="portal__summary">{uplate.summary}</p>
        <ul className="portal__figures">
          {uplate.figures.map((figure) => (
            <li key={figure}>{figure}</li>
          ))}
        </ul>
      </article>
    </section>
  );
}
