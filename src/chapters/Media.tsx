import type { Evidence } from '../content/types';
import { withBase } from '../lib/base';

export interface MediaProps {
  item: Evidence;
  /** The first spread's media is above the fold on desktop, so it loads eagerly; everything else is lazy. */
  eager?: boolean;
  className?: string;
  /** Names the phase the reveal tracker measures on this figure, for example "media". */
  phase?: string;
}

/**
 * Real media at its real aspect ratio with its truthful caption. The figure is
 * the stable layout box; the picture sits on its own plane inside it, which
 * the chapters may turn and scale as the reader arrives, while the caption
 * stays flat on the figure.
 */
export function Media({ item, eager = false, className, phase }: MediaProps) {
  return (
    <figure className={className ? `media ${className}` : 'media'} data-phase={phase}>
      <div className="media__plane">
        <img
          src={withBase(item.src)}
          alt={item.alt}
          width={item.width}
          height={item.height}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
        />
      </div>
      <figcaption>{item.caption}</figcaption>
    </figure>
  );
}
