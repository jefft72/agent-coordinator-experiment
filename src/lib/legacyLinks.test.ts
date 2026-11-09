import { describe, expect, it } from 'vitest';
import { legacyRedirect } from './legacyLinks';

const ROOT = 'https://example.com/';
const SUBPATH = 'https://example.com/agent-coordinator-experiment/';

describe('legacyRedirect', () => {
  it('sends each hackathon project link to its own anchor', () => {
    expect(legacyRedirect(`${ROOT}?project=animalabs`)).toBe(`${ROOT}#project-animalabs`);
    expect(legacyRedirect(`${ROOT}?project=opencraft`)).toBe(`${ROOT}#project-opencraft`);
  });

  it('sends venture, experience and background links to their chapters', () => {
    expect(legacyRedirect(`${ROOT}?project=diffex`)).toBe(`${ROOT}#project-diffex`);
    expect(legacyRedirect(`${ROOT}?project=uplate`)).toBe(`${ROOT}#project-uplate`);
    expect(legacyRedirect(`${ROOT}?experience=judi`)).toBe(`${ROOT}#project-judi`);
    expect(legacyRedirect(`${ROOT}?experience=rtx`)).toBe(`${ROOT}#project-rtx`);
    expect(legacyRedirect(`${ROOT}?view=background`)).toBe(`${ROOT}#about`);
  });

  it('keeps the deployment base and every other parameter', () => {
    expect(legacyRedirect(`${SUBPATH}?intro=skip&project=opencraft&webgl=off`)).toBe(`${SUBPATH}?intro=skip&webgl=off#project-opencraft`);
  });

  it('lets an explicit fragment win over the implied anchor but still drops the parameter', () => {
    expect(legacyRedirect(`${ROOT}?project=opencraft#about`)).toBe(`${ROOT}#about`);
  });

  it('leaves URLs without a legacy parameter, or with an unknown value, untouched', () => {
    expect(legacyRedirect(ROOT)).toBeNull();
    expect(legacyRedirect(`${ROOT}?intro=skip#experience`)).toBeNull();
    expect(legacyRedirect(`${ROOT}?project=unknown`)).toBeNull();
    expect(legacyRedirect(`${ROOT}?project=toString`)).toBeNull();
    expect(legacyRedirect(`${ROOT}?view=gallery`)).toBeNull();
  });
});
