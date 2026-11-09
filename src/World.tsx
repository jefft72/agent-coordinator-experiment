import type { MouseEventHandler } from 'react';
import { experience, projectById } from './content/site';
import { BackgroundWorld, ExperienceWorld, ProjectWorld } from './integration/worlds';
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
    <div className="world" id="world" data-testid="world" data-world={destination.kind === 'home' ? '' : destination.kind === 'background' ? 'background' : destination.id}>
      {content}
    </div>
  );
}
