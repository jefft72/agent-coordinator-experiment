import { useEffect, useState, type RefObject } from 'react';

/**
 * The element's own content-box width in CSS pixels, from a ResizeObserver,
 * or null until the first measurement. Components that change layout by the
 * room they actually have, rather than by the viewport, read this so a later
 * placement in a narrower column cannot recreate a collision; the measured
 * box is the untransformed layout box, so the value never depends on an
 * animated child.
 */
export function useElementWidth(ref: RefObject<HTMLElement | null>): number | null {
  const [width, setWidth] = useState<number | null>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const size = entry.contentBoxSize?.[0]?.inlineSize ?? entry.contentRect.width;
        setWidth((current) => (current === size ? current : size));
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}
