import { describe, expect, it } from 'vitest';
import { destinationFromHref, hrefFor, parseDestination, sameDestination } from './destination';

const SUBPATH = '/agent-coordinator-experiment/';

describe('parseDestination', () => {
  it('reads project worlds from the query', () => {
    expect(parseDestination('?project=opencraft')).toEqual({ kind: 'project', id: 'opencraft' });
    expect(parseDestination('?project=uplate&x=1')).toEqual({ kind: 'project', id: 'uplate' });
  });
  it('reads experience worlds and the background view', () => {
    expect(parseDestination('?experience=judi')).toEqual({ kind: 'experience', id: 'judi' });
    expect(parseDestination('?view=background')).toEqual({ kind: 'background' });
  });
  it('treats unknown ids and views as home', () => {
    expect(parseDestination('?project=nothing')).toEqual({ kind: 'home' });
    expect(parseDestination('?experience=diffex')).toEqual({ kind: 'home' });
    expect(parseDestination('?view=resume')).toEqual({ kind: 'home' });
  });
  it('reads a home scene from the fragment', () => {
    expect(parseDestination('', '#ventures')).toEqual({ kind: 'home', scene: 'ventures' });
    expect(parseDestination('', '#nowhere')).toEqual({ kind: 'home' });
  });
});

describe('hrefFor', () => {
  it('builds root hrefs', () => {
    expect(hrefFor({ kind: 'home' }, '/')).toBe('/');
    expect(hrefFor({ kind: 'home', scene: 'about' }, '/')).toBe('/#about');
    expect(hrefFor({ kind: 'project', id: 'animalabs' }, '/')).toBe('/?project=animalabs');
    expect(hrefFor({ kind: 'experience', id: 'rtx' }, '/')).toBe('/?experience=rtx');
    expect(hrefFor({ kind: 'background' }, '/')).toBe('/?view=background');
  });
  it('builds nested deployment hrefs', () => {
    expect(hrefFor({ kind: 'project', id: 'opencraft' }, SUBPATH)).toBe(`${SUBPATH}?project=opencraft`);
    expect(hrefFor({ kind: 'home', scene: 'hackathons' }, SUBPATH)).toBe(`${SUBPATH}#hackathons`);
    expect(hrefFor({ kind: 'background' }, '/agent-coordinator-experiment')).toBe(`${SUBPATH}?view=background`);
  });
  it('round-trips through parseDestination', () => {
    const url = new URL(hrefFor({ kind: 'experience', id: 'judi' }, SUBPATH), 'http://localhost');
    expect(parseDestination(url.search, url.hash)).toEqual({ kind: 'experience', id: 'judi' });
  });
});

describe('destinationFromHref', () => {
  it('resolves contract hrefs against the base', () => {
    expect(destinationFromHref('?project=diffex', '/')).toEqual({ kind: 'project', id: 'diffex' });
    expect(destinationFromHref('#contact', '/')).toEqual({ kind: 'home', scene: 'contact' });
    expect(destinationFromHref(`${SUBPATH}?view=background`, SUBPATH)).toEqual({ kind: 'background' });
  });
  it('leaves external and unrelated links alone', () => {
    expect(destinationFromHref('https://devpost.com/software/opencraft', '/')).toBeNull();
    expect(destinationFromHref('/other-page', '/')).toBeNull();
  });
});

describe('sameDestination', () => {
  it('compares by kind, id and scene', () => {
    expect(sameDestination({ kind: 'home' }, { kind: 'home' })).toBe(true);
    expect(sameDestination({ kind: 'home' }, { kind: 'home', scene: 'about' })).toBe(false);
    expect(sameDestination({ kind: 'project', id: 'uplate' }, { kind: 'project', id: 'uplate' })).toBe(true);
    expect(sameDestination({ kind: 'project', id: 'uplate' }, { kind: 'project', id: 'diffex' })).toBe(false);
  });
});
