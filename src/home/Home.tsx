import type { MouseEvent } from 'react';
import { Opening } from '../opening/Opening';
import { hrefFor, type Destination } from '../router/destination';
import { HackathonGallery, type EnterWorld } from './gallery/HackathonGallery';
import { ExperienceScenes } from './experience/ExperienceScenes';
import { VenturesGallery } from './ventures/VenturesGallery';
import { PersonalWorld } from '../integration/worlds';
import './home.css';

export interface HomeProps {
  onEnter: EnterWorld;
  onNavigate: (event: MouseEvent<HTMLAnchorElement>, href: string) => void;
}

/**
 * The home document: the preserved opening, then the authored scenes. It
 * stays mounted while a world is shown (hidden, so its layout and the
 * laptop's pose survive) and is revealed again, at the same scroll, on return.
 */
export function Home({ onEnter, onNavigate }: HomeProps) {
  const background: Destination = { kind: 'background' };
  return (
    <div className="home" id="home" data-testid="home">
      <Opening />
      <HackathonGallery onEnter={onEnter} />
      <ExperienceScenes onEnter={onEnter} />
      <VenturesGallery onEnter={onEnter} />
      <PersonalWorld backgroundHref={hrefFor(background)} onNavigate={onNavigate} />
    </div>
  );
}
