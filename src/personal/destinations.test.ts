import { describe, expect, it } from 'vitest';
import { anchorHref, backgroundHref, experienceHref, projectHref, workHref } from './destinations';

describe('personal destinations', () => {
  it('builds anchors for the homepage scenes', () => {
    expect(anchorHref('contact')).toBe('#contact');
    expect(anchorHref('hackathons')).toBe('#hackathons');
  });

  it('builds query routes under the deployment base', () => {
    expect(projectHref('opencraft')).toBe('/?project=opencraft');
    expect(experienceHref('judi')).toBe('/?experience=judi');
    expect(backgroundHref()).toBe('/?view=background');
  });

  it('sends the two roles to experience worlds and everything else to project worlds', () => {
    expect(workHref('judi')).toBe('/?experience=judi');
    expect(workHref('rtx')).toBe('/?experience=rtx');
    expect(workHref('diffex')).toBe('/?project=diffex');
    expect(workHref('animalabs')).toBe('/?project=animalabs');
  });
});
