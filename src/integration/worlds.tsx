/**
 * The one seam between the lead's composition and the helpers' modules.
 * While the world and personal helpers finish, these names resolve to plain
 * factual stubs; cherry-picking their commits swaps the exports here and
 * nowhere else.
 */
export { ProjectWorld } from '../worlds/ProjectWorld';
export { ExperienceWorldStub as ExperienceWorld, BackgroundWorldStub as BackgroundWorld, PersonalWorldStub as PersonalWorld } from './stubs/WorldStub';
