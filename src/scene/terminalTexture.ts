import { withBase } from '../lib/base';
import { screenAspect } from './laptop';
import {
  CODEX_PANE,
  CURRENT_LINE,
  NVIM_CODE,
  NVIM_STATUS,
  NVIM_TABS,
  PALETTE,
  TELESCOPE,
  TERMINAL_STATES,
  TESTS_PANE,
  TITLEBAR,
  TMUX_STATUS,
  type Token,
} from './terminalSpec';

/**
 * Paints the laptop's screen: the Cornflower Glass terminal from the old
 * landing page, drawn on a canvas at a resolution that keeps the editor
 * structure readable at the hero scale, repainted only when one of the
 * four mock states changes. The wallpaper is the old site's own
 * `terminal-wallpaper.jpg`, blurred behind the glass window as the source
 * did with a backdrop filter, with the window and panes opaque enough that
 * the code stays crisp rather than a translucent blue blur.
 */
export const TERMINAL_TEXTURE = { width: 2048, height: Math.round(2048 / screenAspect()) };

/** The font the source used for the terminal only; served locally under the SIL OFL. */
const MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
const FONT_FACES = ['400 32px "JetBrains Mono"', '700 32px "JetBrains Mono"', 'italic 400 32px "JetBrains Mono"'];

export interface TerminalPainter {
  canvas: HTMLCanvasElement;
  /** Paints the given state (0..3). */
  paint(state: number): void;
  /** True once the wallpaper and the terminal font have both arrived. */
  assetsReady: boolean;
  dispose(): void;
}

function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2d canvas unavailable for the terminal texture');
  return ctx;
}

function rgba(hex: string, alpha: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Draws the wallpaper to cover the whole screen, or a sky-like stand-in until it arrives. */
function paintWallpaper(ctx: CanvasRenderingContext2D, image: HTMLImageElement | null, w: number, h: number): void {
  if (image && image.naturalWidth > 0) {
    const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight);
    const dw = image.naturalWidth * scale, dh = image.naturalHeight * scale;
    ctx.drawImage(image, (w - dw) / 2, (h - dh) / 2, dw, dh);
    return;
  }
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#2b2a33');
  sky.addColorStop(0.45, '#c69a7a');
  sky.addColorStop(0.62, '#4a3f4a');
  sky.addColorStop(1, '#141418');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
}

export function createTerminalPainter(onAssets: () => void): TerminalPainter {
  const canvas = document.createElement('canvas');
  canvas.width = TERMINAL_TEXTURE.width;
  canvas.height = TERMINAL_TEXTURE.height;
  const ctx = context2d(canvas);
  const W = canvas.width, H = canvas.height;

  let wallpaper: HTMLImageElement | null = null;
  let fontsReady = false;
  let disposed = false;
  const painter: TerminalPainter = { canvas, paint, assetsReady: false, dispose };

  const image = new Image();
  image.decoding = 'async';
  image.onload = () => {
    if (disposed) return;
    wallpaper = image;
    settle();
  };
  image.onerror = () => settle();
  image.src = withBase('terminal-wallpaper.jpg');

  const fonts = 'fonts' in document ? document.fonts : null;
  Promise.all(fonts ? FONT_FACES.map((f) => fonts.load(f)) : [])
    .catch(() => undefined)
    .then(() => {
      if (disposed) return;
      fontsReady = true;
      settle();
    });

  function settle(): void {
    painter.assetsReady = fontsReady && (wallpaper !== null || image.complete);
    onAssets();
  }

  function dispose(): void {
    disposed = true;
    image.onload = null;
    image.onerror = null;
  }

  function text(str: string, x: number, y: number, color: string, size: number, weight = 400, style = 'normal', align: CanvasTextAlign = 'left'): number {
    ctx.font = `${style} ${weight} ${size}px ${MONO}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
    return ctx.measureText(str).width;
  }

  function caret(x: number, y: number, size: number): void {
    ctx.fillStyle = PALETTE.blue;
    ctx.fillRect(x + size * 0.12, y - size * 0.55, size * 0.62, size * 1.1);
  }

  function tokens(line: readonly Token[], x: number, y: number, size: number): void {
    let cursor = x;
    for (const token of line) {
      const color = token.kind === 'keyword' ? PALETTE.magenta : token.kind === 'string' ? PALETTE.green : token.kind === 'name' ? PALETTE.blue : PALETTE.fg;
      cursor += text(token.text, cursor, y, color, size, 400, token.kind === 'keyword' ? 'italic' : 'normal');
    }
  }

  function paint(state: number): void {
    const current = TERMINAL_STATES[((state % TERMINAL_STATES.length) + TERMINAL_STATES.length) % TERMINAL_STATES.length];
    const scene = ((state % TERMINAL_STATES.length) + TERMINAL_STATES.length) % TERMINAL_STATES.length;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.filter = 'none';
    ctx.globalAlpha = 1;

    // The display: wallpaper edge to edge, the notch cut into the top margin.
    paintWallpaper(ctx, wallpaper, W, H);
    const notchH = Math.round(H * 0.047), notchW = Math.round(W * 0.132);
    ctx.fillStyle = '#050607';
    roundRectPath(ctx, (W - notchW) / 2, -20, notchW, notchH + 20, 22);
    ctx.fill();

    // The glass window: the wallpaper blurred and darkened behind it, as the source's backdrop filter did.
    const margin = Math.round(W * 0.02);
    const win = { x: margin, y: notchH + Math.round(H * 0.012), w: W - 2 * margin, h: 0, r: 18 };
    win.h = H - win.y - margin;
    ctx.save();
    roundRectPath(ctx, win.x, win.y, win.w, win.h, win.r);
    ctx.clip();
    ctx.filter = 'blur(28px) saturate(1.15)';
    paintWallpaper(ctx, wallpaper, W, H);
    ctx.filter = 'none';
    ctx.fillStyle = rgba(PALETTE.bg, 0.62);
    ctx.fillRect(win.x, win.y, win.w, win.h);
    ctx.restore();

    const F = 30; // base type size; the source scaled its terminal type with the viewport.
    const small = 24;
    const titleH = 58, tmuxH = 46;

    // Title bar.
    ctx.save();
    roundRectPath(ctx, win.x, win.y, win.w, win.h, win.r);
    ctx.clip();
    ctx.fillStyle = rgba(PALETTE.bgDark, 0.68);
    ctx.fillRect(win.x, win.y, win.w, titleH);
    ctx.fillStyle = PALETTE.border;
    ctx.fillRect(win.x, win.y + titleH - 1.5, win.w, 1.5);
    const dotY = win.y + titleH / 2;
    [PALETTE.red, PALETTE.yellow, PALETTE.green].forEach((color, i) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(win.x + 26 + i * 26, dotY, 7.5, 0, Math.PI * 2);
      ctx.fill();
    });
    text(TITLEBAR.title, win.x + win.w / 2, dotY, PALETTE.muted, small, 400, 'normal', 'center');
    ctx.fillStyle = PALETTE.red;
    ctx.beginPath();
    const badge = TITLEBAR.badge.toUpperCase();
    ctx.font = `400 ${small}px ${MONO}`;
    const badgeW = ctx.measureText(badge).width;
    ctx.arc(win.x + win.w - 24 - badgeW - 14, dotY, 5.5, 0, Math.PI * 2);
    ctx.fill();
    text(badge, win.x + win.w - 24, dotY, PALETTE.muted, small, 400, 'normal', 'right');

    // Panes.
    const panes = { x: win.x, y: win.y + titleH, w: win.w, h: win.h - titleH - tmuxH };
    const leftW = Math.round(panes.w / 2);
    const left = { x: panes.x, y: panes.y, w: leftW, h: panes.h };
    const codex = { x: panes.x + leftW, y: panes.y, w: panes.w - leftW, h: Math.round(panes.h / 2) };
    const tests = { x: codex.x, y: codex.y + codex.h, w: codex.w, h: panes.h - codex.h };
    ctx.fillStyle = rgba(PALETTE.bg, 0.58);
    ctx.fillRect(panes.x, panes.y, panes.w, panes.h);

    // Editor pane: tabs, numbered code with the state's current line, the Telescope picker, the command line, and the status line.
    const tabH = 50;
    ctx.fillStyle = rgba(PALETTE.bgDark, 0.72);
    ctx.fillRect(left.x, left.y, left.w, tabH);
    let tabX = left.x;
    NVIM_TABS.forEach((tab, i) => {
      ctx.font = `400 ${small + 2}px ${MONO}`;
      const w = ctx.measureText(tab).width + 44;
      if (i === 0) {
        ctx.fillStyle = rgba(PALETTE.cell, 0.78);
        ctx.fillRect(tabX, left.y, w, tabH);
      }
      text(tab, tabX + 22, left.y + tabH / 2, i === 0 ? PALETTE.fg : PALETTE.muted, small + 2);
      tabX += w;
    });
    const lineH = Math.round(F * 1.6);
    const codeTop = left.y + tabH + 26;
    const gutter = 86;
    NVIM_CODE.forEach((line, i) => {
      const y = codeTop + i * lineH + lineH / 2;
      if (CURRENT_LINE[scene] === i + 1) {
        ctx.fillStyle = PALETTE.cellBright;
        ctx.fillRect(left.x, y - lineH / 2, left.w - 2, lineH);
      }
      text(String(i + 1), left.x + gutter - 22, y, PALETTE.muted, F, 400, 'normal', 'right');
      tokens(line, left.x + gutter, y, F);
    });
    const statusH = 46, commandH = 46;
    const statusY = left.y + left.h - statusH;
    const commandY = statusY - commandH;
    if (TELESCOPE.visibleIn === scene) {
      const tx = left.x + left.w * 0.12, ty = left.y + left.h * 0.14, tw = left.w * 0.76;
      const rowH = 54, headH = 58;
      const th = headH + TELESCOPE.rows.length * rowH;
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.38)';
      ctx.shadowBlur = 40;
      ctx.shadowOffsetY = 14;
      ctx.fillStyle = PALETTE.cell;
      roundRectPath(ctx, tx, ty, tw, th, 12);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = PALETTE.blue;
      ctx.lineWidth = 2;
      roundRectPath(ctx, tx, ty, tw, th, 12);
      ctx.stroke();
      ctx.fillStyle = PALETTE.border;
      ctx.fillRect(tx, ty + headH - 1, tw, 1.5);
      text(TELESCOPE.title, tx + 18, ty + headH / 2, PALETTE.cyan, F, 700);
      TELESCOPE.rows.forEach((row, i) => {
        const ry = ty + headH + i * rowH;
        if (i === 0) {
          ctx.fillStyle = PALETTE.cellBright;
          ctx.fillRect(tx + 1, ry, tw - 2, rowH);
        }
        text(row, tx + 18, ry + rowH / 2, i === 0 ? PALETTE.blue : PALETTE.fg, F);
      });
    }
    ctx.fillStyle = rgba(PALETTE.bg, 0.72);
    ctx.fillRect(left.x, commandY, left.w, commandH);
    const cmdW = text(current.command, left.x + 16, commandY + commandH / 2, PALETTE.fg, F);
    caret(left.x + 16 + cmdW + 2, commandY + commandH / 2, F);
    ctx.fillStyle = rgba(PALETTE.cell, 0.82);
    ctx.fillRect(left.x, statusY, left.w, statusH);
    ctx.fillStyle = PALETTE.blue;
    ctx.font = `700 ${small}px ${MONO}`;
    const modeW = ctx.measureText(NVIM_STATUS.mode).width + 40;
    roundRectPath(ctx, left.x - 20, statusY, modeW + 20, statusH, 20);
    ctx.fill();
    text(NVIM_STATUS.mode, left.x + 18, statusY + statusH / 2, PALETTE.bg, small, 700);
    text(NVIM_STATUS.branch, left.x + modeW + 18, statusY + statusH / 2, PALETTE.muted, small);
    text(NVIM_STATUS.file, left.x + modeW + 18 + 4 * small, statusY + statusH / 2, PALETTE.muted, small);
    text(NVIM_STATUS.end, left.x + left.w - 18, statusY + statusH / 2, PALETTE.muted, small, 400, 'normal', 'right');
    ctx.fillStyle = PALETTE.blue;
    ctx.fillRect(left.x + left.w - 2, left.y, 2, left.h);

    // Codex pane.
    const pad = 44;
    text(CODEX_PANE.label.toUpperCase(), codex.x + codex.w - 20, codex.y + 24, PALETTE.muted, small - 4, 400, 'normal', 'right');
    text(CODEX_PANE.mark, codex.x + pad, codex.y + pad + 60, PALETTE.blue, 104, 700);
    text(CODEX_PANE.heading, codex.x + pad, codex.y + pad + 150, PALETTE.fg, F);
    const codexW = text(current.codex, codex.x + pad, codex.y + pad + 150 + lineH, PALETTE.cyan, F);
    caret(codex.x + pad + codexW + 2, codex.y + pad + 150 + lineH, F);
    const actY = codex.y + codex.h * 0.82, actX = codex.x + codex.w * 0.1, actW = codex.w * 0.8;
    ctx.fillStyle = PALETTE.cellBright;
    ctx.fillRect(actX, actY, actW, 3);
    const sweep = ctx.createLinearGradient(actX + actW * (scene / TERMINAL_STATES.length), 0, actX + actW * ((scene + 1) / TERMINAL_STATES.length), 0);
    sweep.addColorStop(0, 'rgba(145, 180, 255, 0)');
    sweep.addColorStop(0.5, PALETTE.blue);
    sweep.addColorStop(1, 'rgba(145, 180, 255, 0)');
    ctx.fillStyle = sweep;
    ctx.fillRect(actX + actW * (scene / TERMINAL_STATES.length), actY, actW / TERMINAL_STATES.length, 3);
    ctx.fillStyle = PALETTE.border;
    ctx.fillRect(codex.x, codex.y + codex.h - 1.5, codex.w, 1.5);

    // Tests pane.
    text(TESTS_PANE.label.toUpperCase(), tests.x + tests.w - 20, tests.y + 24, PALETTE.muted, small - 4, 400, 'normal', 'right');
    const promptW = text(TESTS_PANE.prompt, tests.x + pad, tests.y + pad + 20, PALETTE.green, F);
    text(` ${TESTS_PANE.command}`, tests.x + pad + promptW, tests.y + pad + 20, PALETTE.fg, F);
    const testW = text(current.test, tests.x + pad, tests.y + pad + 20 + lineH, PALETTE.cyan, F);
    caret(tests.x + pad + testW + 2, tests.y + pad + 20 + lineH, F);
    if (TESTS_PANE.summaryIn === scene) text(TESTS_PANE.summary, tests.x + pad, tests.y + pad + 20 + lineH * 2, PALETTE.green, F);

    // tmux status line.
    const tmuxY = win.y + win.h - tmuxH;
    ctx.fillStyle = rgba(PALETTE.cell, 0.84);
    ctx.fillRect(win.x, tmuxY, win.w, tmuxH);
    ctx.font = `700 ${small}px ${MONO}`;
    const sessionW = ctx.measureText(TMUX_STATUS.session).width + 36;
    ctx.fillStyle = PALETTE.blue;
    ctx.fillRect(win.x, tmuxY, sessionW, tmuxH);
    text(TMUX_STATUS.session, win.x + 18, tmuxY + tmuxH / 2, PALETTE.bg, small, 700);
    const windowW = ctx.measureText(TMUX_STATUS.window).width + 28;
    ctx.fillStyle = PALETTE.cyan;
    ctx.fillRect(win.x + sessionW + 14, tmuxY + 8, windowW, tmuxH - 16);
    text(TMUX_STATUS.window, win.x + sessionW + 28, tmuxY + tmuxH / 2, PALETTE.bg, small, 700);
    text(TMUX_STATUS.end, win.x + win.w - 18, tmuxY + tmuxH / 2, PALETTE.muted, small, 400, 'normal', 'right');
    ctx.restore();

    // Window border and a faint inner glow, as the source's box shadows.
    ctx.strokeStyle = PALETTE.border;
    ctx.lineWidth = 2;
    roundRectPath(ctx, win.x, win.y, win.w, win.h, win.r);
    ctx.stroke();
    ctx.restore();
  }

  return painter;
}
