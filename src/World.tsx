import type { MouseEventHandler } from 'react';
import { experience, projectById } from './content/site';
import { BackgroundWorld } from './personal/BackgroundWorld';
import { ExperienceWorld } from './worlds/ExperienceWorld';
import { ProjectWorld } from './worlds/ProjectWorld';
import type { Destination } from './router/destination';

export interface WorldProps {
  destination: Destination;
  backHref: string;
  onBack: MouseEventHandler<HTMLAnchorElement>;
}

/**
 * The destination document for a world route: one of the project worlds,
 * one of the experience worlds, or the background. Ordinary content with
 * native scrolling; the transition layer positions it while a flight runs.
 */
export function World({ destination, backHref, onBack }: WorldProps) {
  let content = null;
  switch (destination.kind) {
    case 'project':
      content = <ProjectWorld project={projectById[destination.id]} backHref={backHref} onBack={onBack} />;
      break;
    case 'experience': {
      const entry = experience.find((item) => item.project === destination.id);
      if (entry) content = <ExperienceWorld entry={entry} project={projectById[destination.id]} backHref={backHref} onBack={onBack} />;
      break;
    }
    case 'background':
      content = <BackgroundWorld backHref={backHref} onBack={onBack} />;
      break;
    default:
      content = null;
  }
  return (
    <div className="route-world" id="world" data-testid="world" data-route-world={destination.kind === 'background' ? 'background' : destination.kind === 'home' ? '' : destination.id}>
      {content}
    </div>
  );
}
