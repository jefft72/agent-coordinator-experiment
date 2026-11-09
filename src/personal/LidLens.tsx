import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react';
import { withBase } from '../lib/base';
import { useElementWidth } from '../lib/useElementWidth';
import { backgroundHref } from './destinations';
import { HOTSPOTS, hotspotInset } from './hotspots';
import {
  CENTRE,
  DEFAULT_ZOOM,
  ZOOM_STEPS,
  lensDiameter,
  lensStyle,
  moveByKey,
  pointFromClient,
  stepZoom,
  type Point,
} from './lens-model';

export type NavigateHandler = (event: MouseEvent<HTMLAnchorElement>, href: string) => void;

/**
 * The supplied photograph of the lid, re-encoded at two widths. The display
 * image is one fixed source rather than a srcset: a candidate switch on
 * resize would repaint the surface while the sticker links stay in place,
 * and 2400 pixels is enough for every layout. The 4000 source feeds the lens.
 */
const PHOTO = {
  display: 'personal/lid-2400.webp',
  large: 'personal/lid-4000.webp',
  width: 2400,
  height: 1800,
  alt: 'The closed lid of a laptop photographed from above on a wooden table, covered edge to edge with overlapping stickers.',
} as const;

/**
 * The lid photograph as a surface. Three of its real stickers are links,
 * and an optical magnifier follows the pointer: a circle whose background
 * is the high-resolution photograph, scaled by the zoom and offset so the
 * point under the lens centre is the point under the pointer. Pointer and
 * touch place it, arrow keys move it, plus and minus change the zoom, zero
 * resets. Without any interaction the complete photograph is an image and
 * the sticker links are ordinary anchors, so nothing here is required.
 */
export function LidLens({ onNavigate }: { onNavigate?: NavigateHandler }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const lensRef = useRef<HTMLDivElement>(null);
  const pointRef = useRef<Point>(CENTRE);
  const [zoom, setZoom] = useState(DEFAULT_ZOOM);
  const [hovering, setHovering] = useState(false);
  const [focused, setFocused] = useState(false);
  const [placed, setPlaced] = useState(false);
  const stageWidth = useElementWidth(stageRef);
  const diameter = lensDiameter(stageWidth ?? 900);
  const helpId = useId();
  const active = hovering || focused || placed;

  const apply = useCallback(() => {
    const stage = stageRef.current;
    const lens = lensRef.current;
    if (!stage || !lens) return;
    const style = lensStyle(pointRef.current, zoom, { width: stage.clientWidth, height: stage.clientHeight }, diameter);
    lens.style.transform = `translate(${style.left - diameter / 2}px, ${style.top - diameter / 2}px)`;
    lens.style.backgroundSize = `${style.backgroundWidth}px ${style.backgroundHeight}px`;
    lens.style.backgroundPosition = `${style.backgroundX}px ${style.backgroundY}px`;
  }, [zoom, diameter]);

  useEffect(() => {
    if (active) apply();
  }, [active, apply]);

  const place = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      const stage = stageRef.current;
      if (!stage) return;
      pointRef.current = pointFromClient(event.clientX, event.clientY, stage.getBoundingClientRect());
      apply();
    },
    [apply],
  );

  const onPointerMove = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      if (event.pointerType !== 'mouse' && event.buttons === 0) return;
      place(event);
      if (event.pointerType === 'mouse') setHovering(true);
    },
    [place],
  );

  const onPointerDown = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      place(event);
      setPlaced(true);
    },
    [place],
  );

  const onPointerLeave = useCallback((event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse') setHovering(false);
  }, []);

  /* Focus on the stage itself engages the lens; focus on a sticker link inside it does not. */
  const onFocus = useCallback((event: FocusEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) setFocused(true);
  }, []);
  const onBlur = useCallback((event: FocusEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) setFocused(false);
  }, []);

  const reset = useCallback(() => {
    pointRef.current = CENTRE;
    setZoom(DEFAULT_ZOOM);
    setPlaced(false);
    apply();
  }, [apply]);

  const zoomIn = useCallback(() => setZoom((current) => stepZoom(current, 1)), []);
  const zoomOut = useCallback(() => setZoom((current) => stepZoom(current, -1)), []);

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (event.target !== event.currentTarget) return;
      const moved = moveByKey(pointRef.current, event.key);
      if (moved) {
        pointRef.current = moved;
        setPlaced(true);
        apply();
        event.preventDefault();
        return;
      }
      if (event.key === '+' || event.key === '=') {
        zoomIn();
        event.preventDefault();
      } else if (event.key === '-' || event.key === '_') {
        zoomOut();
        event.preventDefault();
      } else if (event.key === '0' || event.key === 'Escape') {
        reset();
        if (event.key === 'Escape') setFocused(false);
        event.preventDefault();
      }
    },
    [apply, reset, zoomIn, zoomOut],
  );

  /* The high-resolution source over the display source: the display image shows until the large one arrives. */
  const lensBackground = `url(${withBase(PHOTO.large)}), url(${withBase(PHOTO.display)})`;

  return (
    <figure className="lid" data-testid="lid-photo">
      <div
        className="lid__stage"
        ref={stageRef}
        tabIndex={0}
        role="group"
        aria-label="Magnifier over the photograph"
        aria-describedby={helpId}
        data-lens={active ? 'on' : 'off'}
        data-zoom={zoom}
        style={{ '--lens-d': `${diameter}px` } as CSSProperties}
        onPointerMove={onPointerMove}
        onPointerDown={onPointerDown}
        onPointerLeave={onPointerLeave}
        onFocus={onFocus}
        onBlur={onBlur}
        onKeyDown={onKeyDown}
      >
        <img
          className="lid__photo"
          src={withBase(PHOTO.display)}
          width={PHOTO.width}
          height={PHOTO.height}
          alt={PHOTO.alt}
          decoding="async"
          draggable={false}
        />
        <div
          className="lid__lens"
          ref={lensRef}
          data-testid="lid-lens"
          aria-hidden="true"
          style={{ backgroundImage: lensBackground }}
        >
          <span className="lid__readout">{zoom}×</span>
        </div>
        <ul className="lid__hotspots" aria-label="Stickers that open pages">
          {HOTSPOTS.map((spot) => (
            <li key={spot.id} className="lid__hotspot" style={hotspotInset(spot.box)}>
              <a
                className="lid__target"
                href={spot.href}
                data-hotspot={spot.id}
                target={spot.external ? '_blank' : undefined}
                rel={spot.external ? 'noreferrer' : undefined}
                aria-label={`${spot.sticker}: open the ${spot.opens}`}
                onClick={spot.external || !onNavigate ? undefined : (event) => onNavigate(event, spot.href)}
              >
                <span className="lid__tag" aria-hidden="true">
                  {spot.opens}
                </span>
              </a>
            </li>
          ))}
        </ul>
      </div>
      <figcaption className="lid__caption">
        <div className="lid__words">
          <p className="lid__note">The lid of the laptop, photographed.</p>
          <p className="lid__help" id={helpId}>
            Move over the photograph to magnify it. Arrow keys move the lens, plus and minus change the zoom, zero resets.
          </p>
          <p className="lid__fallback">
            Stickers that open pages:{' '}
            {HOTSPOTS.map((spot, index) => (
              <span key={spot.id}>
                {index > 0 ? ', ' : ''}
                <a
                  href={spot.href}
                  target={spot.external ? '_blank' : undefined}
                  rel={spot.external ? 'noreferrer' : undefined}
                  onClick={spot.external || !onNavigate ? undefined : (event) => onNavigate(event, spot.href)}
                >
                  {spot.opens}
                </a>
              </span>
            ))}
            .{' '}
            <a href={backgroundHref()} onClick={onNavigate ? (event) => onNavigate(event, backgroundHref()) : undefined}>
              Full background
            </a>
          </p>
        </div>
        <div className="lid__controls" role="group" aria-label="Magnifier zoom">
          <button type="button" className="lid__button" onClick={zoomOut} disabled={zoom === ZOOM_STEPS[0]} aria-label="Zoom out">
            −
          </button>
          <output className="lid__zoom" aria-live="polite">
            {zoom}×
          </output>
          <button
            type="button"
            className="lid__button"
            onClick={zoomIn}
            disabled={zoom === ZOOM_STEPS[ZOOM_STEPS.length - 1]}
            aria-label="Zoom in"
          >
            +
          </button>
          <button type="button" className="lid__button lid__button--reset" onClick={reset}>
            Reset
          </button>
        </div>
      </figcaption>
    </figure>
  );
}
