import { BODY } from './laptop';
import { CREAM, STICKERS, type Sticker } from './stickers';
import { PALETTE } from './terminalSpec';

/**
 * Paints the lid's back once: satin aluminium with the sticker collection
 * on top, as one colour canvas plus one surface canvas whose green channel
 * is roughness and blue channel is metalness, so vinyl reads as matte or
 * laminated paper against the polished metal around it. Each sticker is a
 * die-cut vinyl shape with a pale cut border, a soft contact shadow, its
 * drawing, and for a few a lifted worn corner.
 */
export const LID_TEXTURE = { width: 2048, height: Math.round(2048 * (BODY.lid.height / BODY.width)) };

export const ALUMINIUM = { color: '#d3d6db', roughness: 0.3, metalness: 1 };

export interface LidTextures {
  color: HTMLCanvasElement;
  surface: HTMLCanvasElement;
}

const DEG = Math.PI / 180;

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** The sticker's die-cut path in its own frame (centred, unrotated), in pixels. */
function cutPath(ctx: CanvasRenderingContext2D, s: Sticker, w: number, h: number): void {
  switch (s.art) {
    case 'monstera': {
      // A heart-shaped leaf with three lobes cut out of each side.
      ctx.beginPath();
      ctx.moveTo(0, h * 0.5);
      ctx.bezierCurveTo(-w * 0.62, h * 0.46, -w * 0.56, -h * 0.4, 0, -h * 0.5);
      ctx.bezierCurveTo(w * 0.56, -h * 0.4, w * 0.62, h * 0.46, 0, h * 0.5);
      ctx.closePath();
      return;
    }
    case 'fern': {
      ctx.beginPath();
      ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
      return;
    }
    case 'cat': {
      // A hexagon cat badge.
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * 60 - 30) * DEG;
        ctx[i === 0 ? 'moveTo' : 'lineTo']((w / 2) * Math.cos(a), (h / 2) * Math.sin(a));
      }
      ctx.closePath();
      return;
    }
    case 'wq': {
      roundRectPath(ctx, -w / 2, -h / 2, w, h, w * 0.14);
      return;
    }
    case 'hold': {
      // A climbing hold: an off-round blob.
      ctx.beginPath();
      ctx.moveTo(-w * 0.5, 0);
      ctx.bezierCurveTo(-w * 0.52, -h * 0.55, w * 0.1, -h * 0.6, w * 0.42, -h * 0.3);
      ctx.bezierCurveTo(w * 0.62, -h * 0.05, w * 0.3, h * 0.55, -w * 0.08, h * 0.5);
      ctx.bezierCurveTo(-w * 0.42, h * 0.46, -w * 0.5, h * 0.25, -w * 0.5, 0);
      ctx.closePath();
      return;
    }
    default:
      if (s.footprint === 'ellipse') {
        ctx.beginPath();
        ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
      } else {
        roundRectPath(ctx, -w / 2, -h / 2, w, h, Math.min(w, h) * 0.16);
      }
  }
}

function mono(ctx: CanvasRenderingContext2D, size: number, weight = 700): void {
  ctx.font = `${weight} ${size}px "JetBrains Mono", ui-monospace, Menlo, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
}

/** The drawing inside each sticker, in its own frame with (0, 0) at the centre. */
function drawArt(ctx: CanvasRenderingContext2D, s: Sticker, w: number, h: number): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  switch (s.art) {
    case 'planet': {
      const r = w * 0.24;
      ctx.fillStyle = s.accent;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.blue;
      ctx.beginPath();
      ctx.arc(-r * 0.3, -r * 0.2, r * 0.32, 0, Math.PI * 2);
      ctx.arc(r * 0.35, r * 0.3, r * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = s.ink;
      ctx.lineWidth = w * 0.03;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.75, r * 0.5, -18 * DEG, Math.PI * 0.08, Math.PI * 0.92);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.75, r * 0.5, -18 * DEG, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
      ctx.fillStyle = s.accent;
      for (const [x, y, k] of [
        [-0.36, -0.34, 0.018],
        [0.3, -0.38, 0.012],
        [0.38, 0.1, 0.015],
        [-0.3, 0.36, 0.012],
      ]) {
        ctx.beginPath();
        ctx.arc(x * w, y * h, k * w, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }
    case 'braces': {
      ctx.fillStyle = s.accent;
      mono(ctx, w * 0.62);
      ctx.fillText('{ }', 0, h * 0.04);
      ctx.fillStyle = PALETTE.cyan;
      ctx.beginPath();
      ctx.arc(0, h * 0.06, w * 0.035, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    case 'monstera': {
      ctx.strokeStyle = s.accent;
      ctx.lineWidth = w * 0.028;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.46);
      ctx.lineTo(0, -h * 0.4);
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const y = h * (0.3 - i * 0.2);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.quadraticCurveTo(-w * 0.22, y - h * 0.08, -w * 0.46, y - h * 0.16);
        ctx.moveTo(0, y);
        ctx.quadraticCurveTo(w * 0.22, y - h * 0.08, w * 0.46, y - h * 0.16);
        ctx.stroke();
      }
      // Fenestrations: the holes a monstera leaf grows.
      ctx.fillStyle = '#9fd1b9';
      for (const [x, y, rx, ry] of [
        [-0.28, 0.08, 0.1, 0.045],
        [0.3, -0.06, 0.1, 0.04],
        [-0.22, -0.26, 0.08, 0.035],
        [0.26, 0.24, 0.08, 0.035],
      ]) {
        ctx.beginPath();
        ctx.ellipse(x * w, y * h, rx * w, ry * h, (x < 0 ? -22 : 22) * DEG, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }
    case 'carabiner': {
      ctx.strokeStyle = s.accent;
      ctx.lineWidth = w * 0.16;
      roundRectPath(ctx, -w * 0.24, -h * 0.36, w * 0.48, h * 0.72, w * 0.22);
      ctx.stroke();
      ctx.strokeStyle = s.base;
      ctx.lineWidth = w * 0.2;
      ctx.beginPath();
      ctx.moveTo(w * 0.24, -h * 0.1);
      ctx.lineTo(w * 0.24, h * 0.18);
      ctx.stroke();
      ctx.strokeStyle = s.ink;
      ctx.lineWidth = w * 0.1;
      ctx.beginPath();
      ctx.moveTo(w * 0.24, -h * 0.1);
      ctx.lineTo(w * 0.3, h * 0.18);
      ctx.stroke();
      return;
    }
    case 'prompt': {
      ctx.fillStyle = s.accent;
      mono(ctx, w * 0.5);
      ctx.fillText('›_', 0, h * 0.02);
      return;
    }
    case 'jt': {
      ctx.strokeStyle = s.accent;
      ctx.lineWidth = w * 0.05;
      ctx.beginPath();
      ctx.ellipse(0, 0, w * 0.42, h * 0.38, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = s.ink;
      ctx.font = `italic 900 ${h * 0.5}px "Archivo ExtraCondensed", "Archivo", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('JT', 0, h * 0.03);
      return;
    }
    case 'cat': {
      ctx.fillStyle = s.ink;
      ctx.beginPath();
      ctx.moveTo(-w * 0.3, -h * 0.34);
      ctx.lineTo(-w * 0.12, -h * 0.12);
      ctx.lineTo(w * 0.12, -h * 0.12);
      ctx.lineTo(w * 0.3, -h * 0.34);
      ctx.lineTo(w * 0.3, h * 0.12);
      ctx.lineTo(0, h * 0.34);
      ctx.lineTo(-w * 0.3, h * 0.12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = s.accent;
      for (const x of [-0.12, 0.12]) {
        ctx.beginPath();
        ctx.moveTo(x * w - w * 0.06, h * 0.02);
        ctx.lineTo(x * w + w * 0.06, h * 0.02);
        ctx.lineTo(x * w, h * 0.1);
        ctx.closePath();
        ctx.fill();
      }
      return;
    }
    case 'ridge': {
      const sky = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
      sky.addColorStop(0, '#f6d7b4');
      sky.addColorStop(1, s.accent);
      ctx.fillStyle = sky;
      roundRectPath(ctx, -w / 2, -h / 2, w, h, w * 0.08);
      ctx.fill();
      ctx.fillStyle = PALETTE.yellow;
      ctx.beginPath();
      ctx.arc(w * 0.22, -h * 0.12, h * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = s.ink;
      ctx.beginPath();
      ctx.moveTo(-w / 2, h / 2);
      ctx.lineTo(-w * 0.34, -h * 0.06);
      ctx.lineTo(-w * 0.2, h * 0.14);
      ctx.lineTo(0, -h * 0.3);
      ctx.lineTo(w * 0.16, h * 0.08);
      ctx.lineTo(w * 0.32, -h * 0.1);
      ctx.lineTo(w / 2, h * 0.2);
      ctx.lineTo(w / 2, h / 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = CREAM;
      ctx.beginPath();
      ctx.moveTo(0, -h * 0.3);
      ctx.lineTo(-w * 0.06, -h * 0.17);
      ctx.lineTo(w * 0.05, -h * 0.17);
      ctx.closePath();
      ctx.fill();
      return;
    }
    case 'semicolons': {
      ctx.fillStyle = s.ink;
      mono(ctx, h * 0.62);
      ctx.fillText('; ; ; ;', 0, h * 0.02);
      ctx.fillStyle = s.accent;
      ctx.fillRect(-w * 0.44, h * 0.3, w * 0.88, h * 0.06);
      return;
    }
    case 'fern': {
      ctx.strokeStyle = s.accent;
      ctx.lineWidth = w * 0.06;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.42);
      ctx.lineTo(0, -h * 0.42);
      ctx.stroke();
      ctx.lineWidth = w * 0.04;
      for (let i = 0; i < 7; i++) {
        const y = h * (0.32 - i * 0.11);
        const len = w * (0.42 - i * 0.04);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.quadraticCurveTo(-len * 0.5, y - h * 0.04, -len, y - h * 0.09);
        ctx.moveTo(0, y);
        ctx.quadraticCurveTo(len * 0.5, y - h * 0.04, len, y - h * 0.09);
        ctx.stroke();
      }
      return;
    }
    case 'tmux': {
      // Two measured columns with padding, as the tmux status line: the session on blue, the window on cyan.
      const pad = w * 0.045;
      const size = h * 0.4;
      mono(ctx, size);
      ctx.textAlign = 'left';
      const sessionW = ctx.measureText('main').width + pad * 2;
      const windowW = ctx.measureText('1:nvim*').width + pad * 2;
      const total = sessionW + pad + windowW;
      let x = -total / 2;
      ctx.fillStyle = PALETTE.blue;
      roundRectPath(ctx, x, -h * 0.3, sessionW, h * 0.6, h * 0.08);
      ctx.fill();
      ctx.fillStyle = PALETTE.bg;
      ctx.fillText('main', x + pad, h * 0.03);
      x += sessionW + pad;
      ctx.fillStyle = s.accent;
      roundRectPath(ctx, x, -h * 0.3, windowW, h * 0.6, h * 0.08);
      ctx.fill();
      ctx.fillStyle = PALETTE.bg;
      ctx.fillText('1:nvim*', x + pad, h * 0.03);
      return;
    }
    case 'owl': {
      ctx.fillStyle = s.accent;
      ctx.beginPath();
      ctx.ellipse(0, h * 0.08, w * 0.32, h * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = s.ink;
      ctx.beginPath();
      ctx.moveTo(-w * 0.32, -h * 0.26);
      ctx.lineTo(-w * 0.16, -h * 0.4);
      ctx.lineTo(0, -h * 0.26);
      ctx.lineTo(w * 0.16, -h * 0.4);
      ctx.lineTo(w * 0.32, -h * 0.26);
      ctx.closePath();
      ctx.fill();
      for (const x of [-0.13, 0.13]) {
        ctx.fillStyle = s.ink;
        ctx.beginPath();
        ctx.arc(x * w, -h * 0.08, w * 0.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = PALETTE.yellow;
        ctx.beginPath();
        ctx.arc(x * w, -h * 0.08, w * 0.05, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = PALETTE.yellow;
      ctx.beginPath();
      ctx.moveTo(-w * 0.05, h * 0.02);
      ctx.lineTo(w * 0.05, h * 0.02);
      ctx.lineTo(0, h * 0.12);
      ctx.closePath();
      ctx.fill();
      return;
    }
    case 'hold': {
      ctx.fillStyle = s.ink;
      ctx.beginPath();
      ctx.arc(w * 0.04, -h * 0.04, w * 0.07, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = s.accent;
      ctx.beginPath();
      ctx.arc(w * 0.04, -h * 0.04, w * 0.03, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = s.accent;
      ctx.lineWidth = w * 0.03;
      ctx.beginPath();
      ctx.arc(-w * 0.18, h * 0.14, w * 0.16, Math.PI * 0.9, Math.PI * 1.7);
      ctx.stroke();
      return;
    }
    case 'frog': {
      const px = w / 10;
      ctx.fillStyle = s.accent;
      const cells = ['..xxxxxx..', '.xxxxxxxx.', 'xxoxxxxoxx', 'xxxxxxxxxx', '.xxxxxxxx.', '..xx..xx..'];
      cells.forEach((row, j) => {
        [...row].forEach((cell, i) => {
          if (cell === '.') return;
          ctx.fillStyle = cell === 'o' ? s.ink : s.accent;
          ctx.fillRect(-w / 2 + i * px, -h * 0.34 + j * px, px, px);
        });
      });
      return;
    }
    case 'wq': {
      ctx.save();
      ctx.rotate(-45 * DEG);
      ctx.fillStyle = s.ink;
      mono(ctx, w * 0.34);
      ctx.fillText(':wq', 0, 0);
      ctx.restore();
      return;
    }
    case 'slashes': {
      ctx.fillStyle = s.accent;
      mono(ctx, h * 0.66);
      ctx.fillText('/ / / / / / / /', 0, h * 0.04);
      return;
    }
    case 'cactus': {
      ctx.fillStyle = s.accent;
      roundRectPath(ctx, -w * 0.12, -h * 0.36, w * 0.24, h * 0.6, w * 0.12);
      ctx.fill();
      roundRectPath(ctx, -w * 0.38, -h * 0.2, w * 0.18, h * 0.3, w * 0.09);
      ctx.fill();
      ctx.fillRect(-w * 0.3, -h * 0.02, w * 0.2, h * 0.06);
      roundRectPath(ctx, w * 0.2, -h * 0.1, w * 0.18, h * 0.26, w * 0.09);
      ctx.fill();
      ctx.fillRect(w * 0.1, h * 0.06, w * 0.2, h * 0.06);
      ctx.fillStyle = s.ink;
      roundRectPath(ctx, -w * 0.28, h * 0.22, w * 0.56, h * 0.2, w * 0.04);
      ctx.fill();
      return;
    }
    case 'dots': {
      ctx.fillStyle = s.accent;
      for (let j = -2; j <= 2; j++) {
        for (let i = -2; i <= 2; i++) {
          if (Math.abs(i) + Math.abs(j) > 3) continue;
          ctx.beginPath();
          ctx.arc(i * w * 0.16, j * h * 0.16, w * 0.045, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      return;
    }
  }
}

/** A subtle brushed-metal ground: the aluminium colour with faint horizontal grain. */
function paintAluminium(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = ALUMINIUM.color;
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = 0.045;
  for (let y = 0; y < h; y += 3) {
    ctx.fillStyle = (y / 3) % 2 === 0 ? '#ffffff' : '#000000';
    ctx.fillRect(0, y, w, 1.5);
  }
  ctx.globalAlpha = 1;
}

export function paintLidTextures(stickers: readonly Sticker[] = STICKERS): LidTextures {
  const color = document.createElement('canvas');
  const surface = document.createElement('canvas');
  color.width = surface.width = LID_TEXTURE.width;
  color.height = surface.height = LID_TEXTURE.height;
  const cc = color.getContext('2d');
  const sc = surface.getContext('2d');
  if (!cc || !sc) throw new Error('2d canvas unavailable for the lid texture');
  const W = color.width, H = color.height;
  const ppu = W / BODY.width;

  paintAluminium(cc, W, H);
  sc.fillStyle = `rgb(0, ${Math.round(ALUMINIUM.roughness * 255)}, 255)`;
  sc.fillRect(0, 0, W, H);

  const place = (ctx: CanvasRenderingContext2D, s: Sticker) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // Lid units: x right, y up from the lid's centre; canvas y runs down.
    ctx.translate(W / 2 + s.x * ppu, H / 2 - s.y * ppu);
    ctx.rotate(-s.rotation * DEG);
  };

  for (const s of stickers) {
    const w = s.w * ppu, h = s.h * ppu;
    const border = Math.max(7, Math.min(w, h) * 0.045);

    // Contact shadow and the pale die-cut border, both on the colour canvas.
    cc.save();
    place(cc, s);
    cc.shadowColor = 'rgba(10, 12, 18, 0.42)';
    cc.shadowBlur = 16;
    cc.shadowOffsetY = 6;
    cutPath(cc, s, w, h);
    cc.lineWidth = border * 2;
    cc.strokeStyle = '#f7f6f2';
    cc.lineJoin = 'round';
    cc.stroke();
    cc.shadowColor = 'transparent';
    cc.fillStyle = '#f7f6f2';
    cc.fill();
    cutPath(cc, s, w, h);
    cc.fillStyle = s.base;
    cc.fill();
    cc.clip();
    drawArt(cc, s, w, h);
    if (s.finish === 'gloss') {
      const sheen = cc.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
      sheen.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
      sheen.addColorStop(0.45, 'rgba(255, 255, 255, 0)');
      sheen.addColorStop(1, 'rgba(255, 255, 255, 0.08)');
      cc.fillStyle = sheen;
      cc.fillRect(-w, -h, 2 * w, 2 * h);
    }
    cc.restore();

    if (s.worn) {
      // A lifted corner: the vinyl's pale back with a small shadow beneath it.
      cc.save();
      place(cc, s);
      const cx = s.footprint === 'ellipse' ? w * 0.32 : w / 2 - border, cy = s.footprint === 'ellipse' ? h * 0.32 : h / 2 - border;
      const k = Math.min(w, h) * 0.16;
      cc.shadowColor = 'rgba(0, 0, 0, 0.35)';
      cc.shadowBlur = 8;
      cc.fillStyle = ALUMINIUM.color;
      cc.beginPath();
      cc.moveTo(cx + border, cy - k);
      cc.lineTo(cx + border, cy + border);
      cc.lineTo(cx - k, cy + border);
      cc.closePath();
      cc.fill();
      cc.shadowColor = 'transparent';
      cc.fillStyle = '#e9e6dd';
      cc.beginPath();
      cc.moveTo(cx + border, cy - k);
      cc.lineTo(cx - k, cy + border);
      cc.lineTo(cx - k * 0.2, cy - k * 0.2);
      cc.closePath();
      cc.fill();
      cc.restore();
    }

    // Surface: the sticker and its border are not metal; matte vinyl is rough, laminate is smoother.
    sc.save();
    place(sc, s);
    cutPath(sc, s, w, h);
    sc.lineWidth = border * 2;
    const rough = s.finish === 'gloss' ? 0.3 : 0.72;
    sc.strokeStyle = sc.fillStyle = `rgb(0, ${Math.round(rough * 255)}, 0)`;
    sc.lineJoin = 'round';
    sc.stroke();
    sc.fill();
    sc.restore();
  }
  cc.setTransform(1, 0, 0, 1, 0, 0);
  sc.setTransform(1, 0, 0, 1, 0, 0);
  return { color, surface };
}
