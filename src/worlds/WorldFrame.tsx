import { useState, type MouseEventHandler, type ReactNode } from 'react';
import type { Award, Evidence, Link, ProjectId } from '../content/types';
import { withBase } from '../lib/base';
import { isExternalHref, worldBackTestId } from './world-model';
import './worlds.css';

export interface WorldBackProps {
  id: ProjectId;
  href: string;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
  className?: string;
}

/**
 * The one Back link of a world: an ordinary anchor to the home URL the lead
 * resolved, with the lead's click handler on it. It is positioned by the
 * world that places it; it never touches history or scroll itself.
 */
export function WorldBack({ id, href, onClick, className }: WorldBackProps) {
  return (
    <a
      className={className ? `world-back ${className}` : 'world-back'}
      href={href}
      onClick={onClick}
      data-testid={worldBackTestId(id)}
    >
      <svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M16 10H4m5-5-5 5 5 5" />
      </svg>
      <span>Back to work</span>
    </a>
  );
}

export interface WorldLinkProps {
  link: Link;
  className?: string;
}

/** A content link; outward destinations open in a new tab. */
export function WorldLink({ link, className }: WorldLinkProps) {
  const external = isExternalHref(link.href);
  return (
    <a className={className} href={link.href} target={external ? '_blank' : undefined} rel={external ? 'noreferrer' : undefined}>
      {link.label}
    </a>
  );
}

export interface WorldImageProps {
  item: Evidence;
  className?: string;
  /** The hero image of a world is above the fold, so it loads eagerly by default. */
  eager?: boolean;
  /** Where the caption is written; the hero images put it at an edge of the picture. */
  caption?: 'edge' | 'below' | 'none';
  children?: ReactNode;
}

/**
 * Real evidence at its real aspect ratio, filling the surface it is given.
 * When the file cannot load, the surface stays the same size on the world's
 * own colour and writes the alt text out, so the composition and the facts
 * survive without the picture.
 */
export function WorldImage({ item, className, eager = true, caption = 'edge', children }: WorldImageProps) {
  const [failed, setFailed] = useState(false);
  return (
    <figure className={className ? `world-image ${className}` : 'world-image'} data-image-state={failed ? 'failed' : 'ok'}>
      {failed ? (
        <p className="world-image__fallback body">{item.alt}</p>
      ) : (
        <img
          src={withBase(item.src)}
          alt={item.alt}
          width={item.width}
          height={item.height}
          loading={eager ? 'eager' : 'lazy'}
          fetchPriority={eager ? 'high' : undefined}
          decoding="async"
          onError={() => setFailed(true)}
        />
      )}
      {children}
      {caption === 'none' ? null : (
        <figcaption className={`world-image__caption world-image__caption--${caption}`}>{item.caption}</figcaption>
      )}
    </figure>
  );
}

export interface AwardLineProps {
  award: Award;
  className?: string;
  /** Whether the proof link is written inside the award block. */
  proof?: boolean;
}

/** The exact award text: outcome, exact title, event, and optionally the proof link. */
export function AwardTitles({ award, className, proof = true }: AwardLineProps) {
  return (
    <div className={className ? `world-award ${className}` : 'world-award'}>
      <p className="label world-award__event">{award.event}</p>
      <ul className="world-award__titles">
        {award.titles.map(({ outcome, title }) => (
          <li key={title} className="world-award__title">
            <span className="label world-award__outcome">{outcome}</span>
            <span className="world-award__name">{title}</span>
          </li>
        ))}
      </ul>
      {proof ? <WorldLink className="world-award__proof" link={award.proof} /> : null}
    </div>
  );
}
