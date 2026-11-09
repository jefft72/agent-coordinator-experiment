import type { MouseEventHandler } from 'react';
import { experience } from '../content/site';
import type { Project } from '../content/types';
import { AnimaLabsWorld } from './AnimaLabsWorld';
import { DiffexWorld } from './DiffexWorld';
import { ExperienceWorld } from './ExperienceWorld';
import { OpenCraftWorld } from './OpenCraftWorld';
import { PlainWorld } from './PlainWorld';
import { UPlateWorld } from './UPlateWorld';

export interface ProjectWorldProps {
  project: Project;
  /** The home URL with the right anchor, already resolved by the lead; rendered verbatim on the Back link. */
  backHref: string;
  /** The lead's click enhancement for the Back link; the href still works without it. */
  onBack?: MouseEventHandler<HTMLAnchorElement>;
}

/**
 * The full-page destination of a project. Each of the four projects has its
 * own composition and the record decides which one renders. The two
 * employer records open their experience world when they arrive here, and
 * any id without an authored world gets the plain factual page, so every id
 * in the content model has a readable destination.
 */
export function ProjectWorld(props: ProjectWorldProps) {
  switch (props.project.id) {
    case 'opencraft':
      return <OpenCraftWorld {...props} />;
    case 'animalabs':
      return <AnimaLabsWorld {...props} />;
    case 'uplate':
      return <UPlateWorld {...props} />;
    case 'diffex':
      return <DiffexWorld {...props} />;
    case 'judi':
    case 'rtx': {
      const entry = experience.find((item) => item.project === props.project.id);
      return entry ? <ExperienceWorld entry={entry} {...props} /> : <PlainWorld {...props} />;
    }
    default:
      return <PlainWorld {...props} />;
  }
}
