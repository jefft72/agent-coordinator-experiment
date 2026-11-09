import type { MouseEvent } from 'react';
import { Opening } from '../opening/Opening';
import { PersonalWorld } from '../personal/PersonalWorld';
import { HackathonGallery, type EnterWorld } from './gallery/HackathonGallery';
import { ExperienceScenes } from './experience/ExperienceScenes';
import { VenturesGallery } from './ventures/VenturesGallery';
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
  return (
    <div className="home" id="home" data-testid="home">
      <Opening />
      <HackathonGallery onEnter={onEnter} />
      <ExperienceScenes onEnter={onEnter} />
      <VenturesGallery onEnter={onEnter} />
      <PersonalWorld onNavigate={onNavigate} />
    </div>
  );
}
