import type { ReactNode } from 'react';
import type { Chapter } from '../content/types';

export interface ChapterEntryProps {
  chapter: Chapter;
  /** Short text on the right of the label row, for example the two events. */
  aside?: ReactNode;
  children?: ReactNode;
}

/**
 * The numbered label row and the chapter title, shared by every chapter.
 *
 * The entry is the chapter's threshold. The outer block is the stable layout
 * box that anchors, the zone tracker, and the tests measure; inside it the
 * threshold plane carries the label and the heading, and the heading's ink is
 * a separate inline block, so the oversized arriving title is a transform of
 * that ink and never of the heading's own box. Content passed as children is
 * the first plane beneath the title and is unmasked after it.
 */
export function ChapterEntry({ chapter, aside, children }: ChapterEntryProps) {
  return (
    <div className="chapter__entry">
      <div className="chapter__threshold">
        <div className="chapter__label" data-testid={`chapter-label-${chapter.id}`}>
          <span className="label">
            {chapter.number} / {chapter.title}
          </span>
          {aside ? <span className="label chapter__label-aside">{aside}</span> : null}
        </div>
        <h2 className="chapter__title" id={`${chapter.id}-heading`}>
          <span className="chapter__title-ink">{chapter.title}</span>
        </h2>
      </div>
      {children ? <div className="chapter__below">{children}</div> : null}
    </div>
  );
}
