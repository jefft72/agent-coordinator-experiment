/**
 * The terminal shown on the laptop's screen, transcribed from the old
 * landing page's `src/sections/TerminalSetup.tsx` (jefft72/jtseng-website at
 * 59191ab48e79ac3dc06f0f10dbbea1c16cdf1093) and its styles. That section
 * was an authored, looping MOCK recording of the Cornflower Glass WezTerm +
 * tmux + Neovim setup, not a capture of a real shell, and it stays one
 * here: every string below is the source's own text and the four states
 * advance on the source's 2200 ms interval. The source's `live mock` badge
 * is the one element left out, at Jeffrey's request; nothing replaces it,
 * and nothing here is a live connection. Nothing is added, generated, or
 * claimed about this site's own checks; `✓ 18 tests passed` is the old
 * scene's text.
 */

export const TERMINAL_THEME = 'Cornflower Glass';
export const TERMINAL_CONFIG = 'WezTerm + tmux + Neovim';
export const TERMINAL_INTERVAL_MS = 2200;

/** The reference palette, from the `.terminal-demo` custom properties. */
export const PALETTE = {
  bg: '#18243d',
  bgDark: '#121c30',
  cell: '#1b2944',
  cellBright: '#2d4268',
  fg: '#eaf2ff',
  muted: '#a9b9d6',
  border: '#536f9f',
  blue: '#91b4ff',
  cyan: '#a7dcf5',
  green: '#b6e3d1',
  yellow: '#f3dfa8',
  red: '#f3a6b9',
  magenta: '#cab7ff',
} as const;

export interface TerminalState {
  command: string;
  codex: string;
  test: string;
}

/** The four scenes, verbatim and in order. */
export const TERMINAL_STATES: readonly TerminalState[] = [
  { command: ':Telescope find_files', codex: 'Reading src/App.tsx', test: 'collecting tests...' },
  { command: ':vsplit src/data.ts', codex: 'Reviewing current diff', test: '✓ typescript' },
  { command: ':lua vim.lsp.buf.format()', codex: 'Updating implementation', test: '✓ eslint' },
  { command: ':w', codex: 'Running verification', test: '✓ 18 tests passed' },
];

export const TITLEBAR = { title: 'main:1.1 nvim' } as const;

export const NVIM_TABS = ['App.tsx', 'data.ts'] as const;

export type Token = { kind: 'plain' | 'keyword' | 'string' | 'name'; text: string };

/** The twelve lines of the editor pane; keyword, string, and name tokens take the source's em, q, and mark colours. */
export const NVIM_CODE: readonly (readonly Token[])[] = [
  [kw('import'), plain(' { motion } '), kw('from'), plain(' '), str("'framer-motion'"), plain(';')],
  [kw('import'), plain(' Hero '), kw('from'), plain(' '), str("'./sections/Hero'"), plain(';')],
  [],
  [kw('function'), plain(' '), name('App'), plain('() {')],
  [plain('  '), kw('return'), plain(' (')],
  [plain('    <'), name('main'), plain('>')],
  [plain('      <'), name('Hero'), plain(' />')],
  [plain('      <'), name('Experience'), plain(' />')],
  [plain('      <'), name('Projects'), plain(' />')],
  [plain('    </'), name('main'), plain('>')],
  [plain('  );')],
  [plain('}')],
];

/** Which code line (1-based) the source highlights in each state; 0 for none. */
export const CURRENT_LINE: readonly number[] = [0, 6, 5, 0];

/** The Telescope picker is open in the first state only. */
export const TELESCOPE = { title: 'Find Files', rows: ['src/App.tsx', 'src/data.ts', 'src/sections/Hero.tsx'], visibleIn: 0 } as const;

export const NVIM_STATUS = { mode: 'NORMAL', branch: 'main', file: 'src/App.tsx', end: 'tsx  utf-8  6:5' } as const;

export const CODEX_PANE = { label: 'codex', mark: '›_', heading: 'Working in jtseng-website' } as const;

export const TESTS_PANE = { label: 'tests', prompt: '~/jtseng-website', command: 'npm run check', summary: 'Test Files  4 passed', summaryIn: 3 } as const;

export const TMUX_STATUS = { session: 'main', window: '1:nvim*', end: 'jtseng-website   14:32' } as const;

function kw(text: string): Token {
  return { kind: 'keyword', text };
}
function str(text: string): Token {
  return { kind: 'string', text };
}
function name(text: string): Token {
  return { kind: 'name', text };
}
function plain(text: string): Token {
  return { kind: 'plain', text };
}
