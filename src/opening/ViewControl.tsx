import { useEffect, useState } from 'react';
import { motion, setView, type ViewName } from '../scene/motion';

/**
 * The one artwork control: turns the laptop between its screen and its
 * sticker-covered lid. An ordinary action button, so keyboard, touch, and
 * pointer all reach it, and its accessible name is always the action it
 * will perform next: View stickers, then View screen. The selected side
 * persists through the scroll handoff and back.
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
      onClick={onClick}
    >
      <span className="view-control__dot" aria-hidden="true" />
      {next === 'stickers' ? 'View stickers' : 'View screen'}
    </button>
  );
}
