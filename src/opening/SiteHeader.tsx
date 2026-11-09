import { useEffect, useState, type MouseEvent } from 'react';
import { identity, nav } from '../content/site';
import { hrefFor, isWorld, type Destination } from '../router/destination';

/** Mirrors html[data-chapter], which the zone tracker writes from scroll position. */
function useCurrentChapter(): string {
  const [chapter, setChapter] = useState('');
  useEffect(() => {
    const root = document.documentElement;
    const read = () => setChapter(root.dataset.chapter ?? '');
    read();
    const observer = new MutationObserver(read);
    observer.observe(root, { attributes: true, attributeFilter: ['data-chapter'] });
    return () => observer.disconnect();
  }, []);
  return chapter;
}

export interface SiteHeaderProps {
  destination: Destination;
  /** The home scene a world returns to. */
  backHref: string;
  onBack: (event: MouseEvent<HTMLAnchorElement>) => void;
  onHome: (event: MouseEvent<HTMLAnchorElement>) => void;
}

/**
 * Fixed header. On the home document it is the name and the scene
 * navigation, coloured by the zone under it. On a world it becomes the name
 * and one persistent Back to work control, each on its own solid backing so
 * the pair stays readable over any world's palette and above the transition
 * layer.
 */
export function SiteHeader({ destination, backHref, onBack, onHome }: SiteHeaderProps) {
  const current = useCurrentChapter();
  const world = isWorld(destination);
  return (
    <header className="site-header" data-testid="site-header" data-mode={world ? 'world' : 'home'}>
      <a className="site-header__home label" href={hrefFor({ kind: 'home' })} onClick={onHome}>
        {identity.name}
      </a>
      {world ? (
        <a className="site-header__back label" href={backHref} onClick={onBack} data-testid="back-to-work">
          Back to work
        </a>
      ) : (
        <nav className="site-nav" data-testid="site-nav" aria-label="Scenes">
          <ul className="site-nav__list">
            {nav.map((item) => {
              const on = item.href === `#${current}`;
              return (
                <li key={item.href}>
                  <a className="site-nav__link label" href={item.href} aria-current={on ? 'true' : undefined}>
                    {item.label}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </header>
  );
}
