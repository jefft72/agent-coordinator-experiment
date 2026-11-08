import { useState, type KeyboardEvent } from 'react';
import type { Project } from '../content/types';
import { withBase } from '../lib/base';
import { fanDepth, fanSlot, stepIndex } from './screen-fan-model';
import './screen-fan.css';

export interface ScreenFanProps {
  project: Project;
  className?: string;
}

/**
 * The project's real screenshots held as a shallow fan: the selected screen
 * in front and straight, the other two tucked behind it on opposite sides
 * with enough edge showing to read the collection. Every screen is in the
 * DOM at its real aspect ratio with its own alt text and caption; only the
 * front caption is shown. Previous and Next wrap around, ArrowLeft and
 * ArrowRight move the selection while focus is inside, and tapping a back
 * screen brings it forward. The planes rearrange in one short movement; the
 * stacking order and the counter change at once.
 */
export function ScreenFan({ project, className }: ScreenFanProps) {
  const screens = project.evidence;
  const count = screens.length;
  const [current, setCurrent] = useState(0);

  if (count === 0) return null;

  const step = (delta: number) => setCurrent((index) => stepIndex(index, delta, count));
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft') step(-1);
    else if (event.key === 'ArrowRight') step(1);
    else return;
    event.preventDefault();
  };

  return (
    <div
      className={className ? `screen-fan ${className}` : 'screen-fan'}
      data-testid={`gallery-${project.id}`}
      data-current={current}
      role="group"
      aria-roledescription="carousel"
      aria-label={`${project.name} screenshots`}
      onKeyDown={onKeyDown}
    >
      <div className="screen-fan__controls">
        <button
          type="button"
          className="screen-fan__button"
          data-testid={`gallery-${project.id}-prev`}
          aria-label="Previous screenshot"
          onClick={() => step(-1)}
        >
          <Arrow direction="left" />
        </button>
        <span className="screen-fan__counter" data-testid={`gallery-${project.id}-counter`} aria-live="polite" aria-atomic="true">
          {`${current + 1} / ${count}`}
        </span>
        <button
          type="button"
          className="screen-fan__button"
          data-testid={`gallery-${project.id}-next`}
          aria-label="Next screenshot"
          onClick={() => step(1)}
        >
          <Arrow direction="right" />
        </button>
      </div>

      <div className="screen-fan__sheet">
        {screens.map((item, index) => {
          const slot = fanSlot(index, current, count);
          const front = slot === 'front';
          return (
            <figure
              key={item.src}
              className="screen-fan__screen"
              data-slot={slot}
              data-testid={`screen-${project.id}-${index}`}
              style={{ zIndex: fanDepth(slot) }}
              role="group"
              aria-roledescription="slide"
              aria-label={`${index + 1} of ${count}`}
              aria-current={front ? 'true' : undefined}
            >
              <div className="screen-fan__plane">
                <img
                  src={withBase(item.src)}
                  alt={item.alt}
                  width={item.width}
                  height={item.height}
                  loading="lazy"
                  decoding="async"
                />
                {front ? null : (
                  <button
                    type="button"
                    className="screen-fan__pick"
                    tabIndex={-1}
                    aria-label={`Show screenshot ${index + 1}`}
                    onClick={() => setCurrent(index)}
                  />
                )}
              </div>
              <figcaption className="screen-fan__caption">{item.caption}</figcaption>
            </figure>
          );
        })}
      </div>
    </div>
  );
}

function Arrow({ direction }: { direction: 'left' | 'right' }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {direction === 'left' ? <path d="M16 10H4m5-5-5 5 5 5" /> : <path d="M4 10h12m-5-5 5 5-5 5" />}
    </svg>
  );
}
