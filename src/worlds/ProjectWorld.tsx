import type { MouseEventHandler } from 'react';
import type { Project } from '../content/types';
import { OpenCraftWorld } from './OpenCraftWorld';
import { PlainWorld } from './PlainWorld';

export interface ProjectWorldProps {
  project: Project;
  /** The home URL with the right anchor, already resolved by the lead; rendered verbatim on the Back link. */
  backHref: string;
  /** The lead's click enhancement for the Back link; the href still works without it. */
  onBack?: MouseEventHandler<HTMLAnchorElement>;
}

/**
 * The full-page destination of a project. Each project has its own
 * composition; the record decides which one renders. A project without an
 * authored world gets the plain factual page, so every id in the content
 * model has a readable destination.
 */
export function ProjectWorld(props: ProjectWorldProps) {
  switch (props.project.id) {
    case 'opencraft':
      return <OpenCraftWorld {...props} />;
    default:
      return <PlainWorld {...props} />;
  }
}
