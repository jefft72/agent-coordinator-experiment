import { useEffect, useState } from 'react';
import { motion, setView, type ViewName } from '../scene/motion';

/**
 * The one artwork control: turns the laptop between its screen and its
 * sticker-covered lid. A real button, so keyboard, touch, and pointer all
 * reach it; its label always names the side it will show next, and
 * aria-pressed tells assistive technology which side is showing. The
 * selected side persists through the scroll handoff and back.
 */
export function ViewControl() {
  const [view, setLocal] = useState<ViewName>(motion.view === 1 ? 'stickers' : 'screen');
  useEffect(() => {
    document.documentElement.dataset.view = view;
  }, [view]);
  const next: ViewName = view === 'screen' ? 'stickers' : 'screen';
  const onClick = () => {
    setLocal(next);
    setView(next);
  };
  return (
    <button
      type="button"
      className="view-control label"
      data-testid="view-control"
      data-view={view}
      aria-pressed={view === 'stickers'}
      onClick={onClick}
    >
      <span className="view-control__dot" aria-hidden="true" />
      {next === 'stickers' ? 'View stickers' : 'View screen'}
    </button>
  );
}
