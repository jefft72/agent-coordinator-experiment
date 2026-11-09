import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { anchorHref, backgroundHref } from './destinations';
import {
  COMMAND_NAMES,
  SUGGESTED_COMMANDS,
  appendEntry,
  commandAnchor,
  initialOutput,
  parseCommand,
  runCommand,
  type CommandName,
  type TerminalEntry,
  type TerminalItem,
} from './terminal-model';

export type NavigateHandler = (event: MouseEvent<HTMLAnchorElement>, href: string) => void;

const EXTERNAL = /^https?:\/\//;
const COMMAND_LIST = COMMAND_NAMES.join(', ');

type LinkedItem = TerminalItem & { href: string };

/** The standing destinations shown under the prompt, in page order. */
const STANDING_LINKS: LinkedItem[] = [
  { label: 'Hackathons', href: anchorHref('hackathons') },
  { label: 'Experience', href: anchorHref('experience') },
  { label: 'Ventures', href: anchorHref('ventures') },
  { label: 'Background', href: backgroundHref() },
  { label: 'Contact', href: anchorHref('contact') },
];

interface LinkProps {
  item: LinkedItem;
  className?: string;
  onNavigate?: NavigateHandler;
  anchorRef?: (element: HTMLAnchorElement | null) => void;
}

/** An ordinary anchor; the site's own destinations also report the click to the navigation callback. */
function TerminalLink({ item, className, onNavigate, anchorRef }: LinkProps) {
  const external = EXTERNAL.test(item.href);
  return (
    <a
      ref={anchorRef}
      className={className}
      href={item.href}
      target={external ? '_blank' : undefined}
      rel={external ? 'noreferrer' : undefined}
      onClick={external || !onNavigate ? undefined : (event) => onNavigate(event, item.href)}
    >
      {item.label}
    </a>
  );
}

function EntryOutput({ entry, onNavigate }: { entry: TerminalEntry; onNavigate?: NavigateHandler }) {
  const { output } = entry;
  switch (output.kind) {
    case 'list':
      return (
        <>
          <p className="term__title">{output.title}</p>
          <ul className="term__items">
            {output.items.map((item) => (
              <li key={`${item.label}:${item.href ?? ''}`} className="term__item">
                {item.href ? (
                  <TerminalLink item={{ ...item, href: item.href }} className="term__link" onNavigate={onNavigate} />
                ) : (
                  <span className="term__plain">{item.label}</span>
                )}
                {item.detail ? <span className="term__detail">{item.detail}</span> : null}
              </li>
            ))}
          </ul>
          {output.footer?.href ? (
            <p className="term__footer">
              <TerminalLink item={{ ...output.footer, href: output.footer.href }} className="term__link" onNavigate={onNavigate} />
            </p>
          ) : null}
        </>
      );
    case 'lines':
      return (
        <>
          {output.lines.map((line) => (
            <p key={line} className="term__line">
              {line}
            </p>
          ))}
        </>
      );
    case 'navigate':
      return (
        <p className="term__line">
          {output.label}:{' '}
          <TerminalLink item={{ label: output.href, href: output.href }} className="term__link" onNavigate={onNavigate} />
        </p>
      );
    case 'unknown':
      return (
        <p className="term__line term__line--unknown">
          {output.input ? `“${output.input}” is not a command here.` : 'Type a command.'} Try: {COMMAND_LIST}.
        </p>
      );
    case 'clear':
      return null;
  }
}

/** The terminal opens on the project destinations: its first screen is navigation, not an echoed command. */
function initialEntries(): TerminalEntry[] {
  return [{ id: 1, input: '', output: initialOutput() }];
}

/**
 * A terminal-styled navigation palette. Typing or choosing a command prints
 * facts from the site content with their real links, or activates the
 * page's own anchor for that destination. It is a way around the site, not
 * a shell: nothing is executed and nothing is invented.
 */
export function NavTerminal({ onNavigate }: { onNavigate?: NavigateHandler }) {
  const [entries, setEntries] = useState<TerminalEntry[]>(initialEntries);
  const [input, setInput] = useState('');
  const nextId = useRef(2);
  const logRef = useRef<HTMLDivElement>(null);
  const anchors = useRef(new Map<string, HTMLAnchorElement>());
  const inputId = useId();

  /* One stable ref callback per standing link, so React attaches each anchor once. */
  const anchorRefs = useMemo(
    () =>
      new Map(
        STANDING_LINKS.map((item) => [
          item.href,
          (element: HTMLAnchorElement | null) => {
            if (element) anchors.current.set(item.href, element);
            else anchors.current.delete(item.href);
          },
        ]),
      ),
    [],
  );

  const run = useCallback((raw: string) => {
    const output = runCommand(raw);
    if (output.kind === 'clear') {
      setEntries([]);
      return;
    }
    const command: CommandName | null = parseCommand(raw);
    setEntries((current) => appendEntry(current, { id: nextId.current++, input: raw.trim(), output }));
    const anchor = command ? commandAnchor(command) : null;
    if (anchor) anchors.current.get(anchor)?.click();
  }, []);

  const onSubmit = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (!input.trim()) return;
      run(input);
      setInput('');
    },
    [input, run],
  );

  const count = entries.length;
  useEffect(() => {
    const log = logRef.current;
    if (log && count > 0) log.scrollTop = log.scrollHeight;
  }, [count]);

  return (
    <div className="term" data-testid="nav-terminal">
      <div className="term__head">
        <p className="term__name">Site navigation</p>
        <p className="term__hint">Type a command or choose one</p>
      </div>
      <div className="term__log" ref={logRef} role="log" aria-live="polite" aria-relevant="additions" aria-label="Command output">
        {entries.map((entry) => (
          <section className="term__entry" key={entry.id} aria-label={entry.input || 'Projects'}>
            {entry.input ? (
              <p className="term__echo">
                <span className="term__prompt" aria-hidden="true">
                  &gt;
                </span>
                {entry.input}
              </p>
            ) : null}
            <EntryOutput entry={entry} onNavigate={onNavigate} />
          </section>
        ))}
      </div>
      <form className="term__form" onSubmit={onSubmit}>
        <label className="visually-hidden" htmlFor={inputId}>
          Command
        </label>
        <span className="term__prompt" aria-hidden="true">
          &gt;
        </span>
        <input
          id={inputId}
          className="term__input"
          type="text"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder="projects"
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          data-testid="terminal-input"
        />
        <button type="submit" className="term__run">
          Run
        </button>
      </form>
      <ul className="term__suggest" aria-label="Commands">
        {SUGGESTED_COMMANDS.map((name) => (
          <li key={name}>
            <button type="button" className="term__chip" onClick={() => run(name)} data-command={name}>
              {name}
            </button>
          </li>
        ))}
      </ul>
      <nav className="term__links" aria-label="Destinations">
        {STANDING_LINKS.map((item) => (
          <TerminalLink
            key={item.href}
            item={item}
            className="term__standing"
            onNavigate={onNavigate}
            anchorRef={anchorRefs.get(item.href)}
          />
        ))}
      </nav>
    </div>
  );
}
