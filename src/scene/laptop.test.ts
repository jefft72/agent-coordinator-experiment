import { describe, expect, it } from 'vitest';
import {
  BODY,
  COMPACT,
  DESKTOP,
  DRAG_SWEEP,
  LID_ARTWORK,
  LID_BACK,
  PITCH_RANGE,
  ROW_UNITS,
  YAW_STEP,
  clampPitch,
  groupPose,
  hingePose,
  interactionBounds,
  keyLayout,
  keyboardWell,
  lidBackPoint,
  nearestFront,
  projectedBounds,
  projectedFaces,
  screenAspect,
  screenNormal,
  speakers,
  trackpad,
  type Key,
} from './laptop';
import {
  CURRENT_LINE,
  NVIM_CODE,
  TELESCOPE,
  TERMINAL_CONFIG,
  TERMINAL_INTERVAL_MS,
  TERMINAL_STATES,
  TERMINAL_THEME,
  TESTS_PANE,
  TITLEBAR,
  TMUX_STATUS,
} from './terminalSpec';

const DESKTOP_VIEW = { width: 1440, height: 900 };
const PHONE_VIEW = { width: 390, height: 844 };
const NARROW_VIEW = { width: 320, height: 700 };
const FRONT = { reveal: 1, fold: 0, yaw: 0, pitch: 0 };
const REAR = { reveal: 1, fold: 0, yaw: 180, pitch: 0 };
const LAYOUTS = [
  [DESKTOP, DESKTOP_VIEW],
  [COMPACT, PHONE_VIEW],
  [COMPACT, NARROW_VIEW],
] as const;

describe('the body', () => {
  it('has the 14-inch 2021 MacBook Pro proportions: 312.6 x 221.2 mm, 15.5 mm closed across base, lid, and gap, with a 14.2-inch 16:10-ish panel', () => {
    expect(BODY.width).toBeCloseTo(3.126, 3);
    expect(BODY.depth).toBeCloseTo(2.212, 3);
    expect(BODY.closed).toBeCloseTo(0.155, 3);
    expect(BODY.height + BODY.lid.thickness + BODY.lid.clearance).toBeCloseTo(BODY.closed, 6);
    expect(BODY.height).toBeGreaterThan(BODY.lid.thickness * 2);
    expect(BODY.hinge.radius).toBeLessThanOrEqual(BODY.height / 2);
    expect(BODY.width / BODY.depth).toBeGreaterThan(1.38);
    expect(BODY.width / BODY.depth).toBeLessThan(1.45);
    const diagonalInches = Math.hypot(BODY.screen.width, BODY.screen.height) / 0.254;
    expect(diagonalInches).toBeGreaterThan(14.1);
    expect(diagonalInches).toBeLessThan(14.3);
    expect(screenAspect()).toBeGreaterThan(1.5);
    expect(screenAspect()).toBeLessThan(1.6);
    // Not a wedge and not a Touch Bar machine: one flat slab, full-height function row, a notch at the top.
    expect(BODY.notch.width).toBeGreaterThan(0.3);
    expect(BODY.notch.height).toBeLessThan(BODY.screen.top + 0.05);
    expect(BODY.lid.thickness).toBeLessThan(0.06);
  });

  it('opens the lid between 105 and 115 degrees about a hinge at the back edge of the deck', () => {
    expect(BODY.openAngle).toBeGreaterThanOrEqual(105);
    expect(BODY.openAngle).toBeLessThanOrEqual(115);
    const hinge = hingePose();
    expect(hinge.position[2]).toBeLessThan(-BODY.depth / 2 + 0.15);
    expect(hinge.position[2]).toBeGreaterThan(-BODY.depth / 2);
    expect(hinge.rotation[0]).toBeCloseTo((-(BODY.openAngle - 90) * Math.PI) / 180, 6);
    // The screen sits inside the lid's plan with a black bezel all round and its active area below the notch.
    expect(BODY.screen.width).toBeLessThan(BODY.width - 2 * BODY.lid.rim);
    expect(BODY.screen.top + BODY.screen.height).toBeLessThan(BODY.lid.height - 0.1);
  });
});

describe('the keyboard deck', () => {
  const keys = keyLayout();
  const well = keyboardWell();

  const overlaps = (a: Key, b: Key) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 - 1e-9 && Math.abs(a.z - b.z) < (a.d + b.d) / 2 - 1e-9;

  it('lays out six full-height rows of individually sized keys that never overlap and all sit in the well', () => {
    expect(keys.length).toBeGreaterThan(70);
    expect(keys.length).toBeLessThan(90);
    // Restrained real legends: every key but the space bar and the power key names itself, with the US letters in order.
    expect(keys.filter((k) => k.kind === 'blank')).toHaveLength(2);
    expect(keys.filter((k) => k.kind === 'glyph' && /^[A-Z]$/.test(k.label)).map((k) => k.label).join('')).toBe('QWERTYUIOPASDFGHJKLZXCVBNM');
    expect(keys.filter((k) => k.kind === 'arrow').map((k) => k.label)).toEqual(['left', 'up', 'down', 'right']);
    expect(keys.filter((k) => k.kind === 'word').map((k) => k.label)).toContain('command');
    const rows = new Set(keys.map((k) => Math.round(k.z * 1000)));
    // Six rows, plus the half-height arrow keys on the front row.
    expect(rows.size).toBeGreaterThanOrEqual(6);
    for (let i = 0; i < keys.length; i++) {
      for (let j = i + 1; j < keys.length; j++) expect(overlaps(keys[i], keys[j]), `keys ${i} and ${j} overlap`).toBe(false);
      const k = keys[i];
      expect(k.x - k.w / 2).toBeGreaterThan(well.x - well.width / 2);
      expect(k.x + k.w / 2).toBeLessThan(well.x + well.width / 2);
      expect(k.z - k.d / 2).toBeGreaterThan(well.z - well.depth / 2);
      expect(k.z + k.d / 2).toBeLessThan(well.z + well.depth / 2);
    }
    // Every row spans the same width: the keyboard is a rectangle, with a wide space bar in the front row.
    const widest = Math.max(...keys.map((k) => k.w));
    expect(widest).toBeGreaterThan(4 * BODY.keyboard.pitch);
    expect(ROW_UNITS * BODY.keyboard.pitch).toBeLessThan(BODY.width - 2 * BODY.speaker.width);
  });

  it('places the trackpad centred in front of the keyboard and the speakers beside it, all on the deck', () => {
    const pad = trackpad();
    expect(pad.x).toBe(0);
    expect(pad.z - pad.depth / 2).toBeGreaterThan(well.z + well.depth / 2);
    expect(pad.z + pad.depth / 2).toBeLessThan(BODY.depth / 2);
    expect(pad.width / pad.depth).toBeGreaterThan(1.4);
    const [left, right] = speakers();
    expect(left.x).toBeLessThan(-well.width / 2);
    expect(right.x).toBeGreaterThan(well.width / 2);
    expect(right.x + right.width / 2).toBeLessThan(BODY.width / 2);
  });
});

describe('direct rotation', () => {
  it('rests in a front three-quarter view with the terminal facing the viewer and the deck seen from above', () => {
    for (const layout of [DESKTOP, COMPACT]) {
      const pose = groupPose(layout, DESKTOP_VIEW, FRONT);
      // Pitched down enough to read the keyboard, turned a little toward the name, never square-on.
      expect(pose.rotation[0]).toBeGreaterThan((12 * Math.PI) / 180);
      expect(pose.rotation[0]).toBeLessThan((30 * Math.PI) / 180);
      expect(Math.abs(pose.rotation[1])).toBeGreaterThan((15 * Math.PI) / 180);
      expect(Math.abs(pose.rotation[1])).toBeLessThan((45 * Math.PI) / 180);
      const n = screenNormal(layout, DESKTOP_VIEW, FRONT);
      expect(n[2], 'the screen faces the camera').toBeGreaterThan(0.6);
    }
  });

  it('shows the lid back with its artwork and hides the screen after half a turn', () => {
    for (const layout of [DESKTOP, COMPACT]) {
      const n = screenNormal(layout, DESKTOP_VIEW, REAR);
      expect(n[2], 'the screen faces away').toBeLessThan(-0.6);
      const faces = projectedFaces(layout, DESKTOP_VIEW, REAR);
      expect(faces.find((f) => f.part === 'screen')?.facing).toBe(false);
      expect(faces.find((f) => f.part === 'lid' && f.name === 'bottom')?.facing).toBe(true);
      const rest = groupPose(layout, DESKTOP_VIEW, FRONT);
      const rear = groupPose(layout, DESKTOP_VIEW, REAR);
      expect(rear.rotation[1] - rest.rotation[1]).toBeCloseTo(Math.PI, 6);
    }
  });

  it('accumulates yaw without bound or wrap: every full turn is the rest pose again, and the angle keeps growing', () => {
    const rest = groupPose(DESKTOP, DESKTOP_VIEW, FRONT);
    for (const turns of [1, 2, -3]) {
      const pose = groupPose(DESKTOP, DESKTOP_VIEW, { ...FRONT, yaw: 360 * turns });
      expect(pose.rotation[1] - rest.rotation[1]).toBeCloseTo(2 * Math.PI * turns, 6);
      pose.position.forEach((v, i) => expect(v).toBeCloseTo(rest.position[i], 9));
      expect(pose.scale).toBeCloseTo(rest.scale, 9);
    }
    // Home goes the short way: the nearest front, never an unwinding of every turn.
    expect(nearestFront(700)).toBe(720);
    expect(nearestFront(-100)).toBe(0);
    expect(nearestFront(190)).toBe(360);
    // One sweep across the interaction region is a half turn or a little more, and the keys step in small increments.
    expect(DRAG_SWEEP).toBeGreaterThanOrEqual(180);
    expect(DRAG_SWEEP).toBeLessThanOrEqual(240);
    expect(YAW_STEP).toBeLessThanOrEqual(15);
    expect(360 % YAW_STEP).toBe(0);
  });

  it('bounds the tilt about the rest pitch so the deck never inverts and the underside never shows', () => {
    expect(PITCH_RANGE).toBeLessThanOrEqual(12);
    expect(clampPitch(40)).toBe(PITCH_RANGE);
    expect(clampPitch(-40)).toBe(-PITCH_RANGE);
    expect(clampPitch(5)).toBe(5);
    for (const layout of [DESKTOP, COMPACT]) {
      const up = groupPose(layout, DESKTOP_VIEW, { ...FRONT, pitch: -PITCH_RANGE });
      const down = groupPose(layout, DESKTOP_VIEW, { ...FRONT, pitch: PITCH_RANGE });
      expect(up.rotation[0]).toBeGreaterThan(0);
      expect(down.rotation[0]).toBeLessThan((45 * Math.PI) / 180);
      expect(groupPose(layout, DESKTOP_VIEW, { ...FRONT, pitch: 90 })).toEqual(down);
    }
  });

  it('hides the lid artwork from the screen-facing view', () => {
    const faces = projectedFaces(DESKTOP, DESKTOP_VIEW, FRONT);
    expect(faces.find((f) => f.part === 'lid' && f.name === 'bottom')?.facing).toBe(false);
    expect(faces.find((f) => f.part === 'screen')?.facing).toBe(true);
  });

  it('re-frames the turned machine toward the rest silhouette: a near centre, never much larger, and continuous in the angle', () => {
    for (const [layout, viewport] of LAYOUTS) {
      const rest = projectedBounds(layout, viewport, FRONT);
      const restCentre = [(rest.left + rest.right) / 2, (rest.top + rest.bottom) / 2];
      let previous = groupPose(layout, viewport, FRONT);
      for (let yaw = 5; yaw <= 360; yaw += 5) {
        const b = projectedBounds(layout, viewport, { ...FRONT, yaw });
        expect(Math.abs((b.left + b.right) / 2 - restCentre[0]), `centre x at yaw ${yaw}`).toBeLessThan(0.08);
        expect(Math.abs((b.top + b.bottom) / 2 - restCentre[1]), `centre y at yaw ${yaw}`).toBeLessThan(0.08);
        expect(b.right - b.left, `width at yaw ${yaw}`).toBeLessThanOrEqual((rest.right - rest.left) * 1.07);
        const pose = groupPose(layout, viewport, { ...FRONT, yaw });
        expect(Math.hypot(pose.position[0] - previous.position[0], pose.position[1] - previous.position[1]), `travel between ${yaw - 5} and ${yaw}`).toBeLessThan(0.1);
        expect(Math.abs(pose.scale - previous.scale), `scale step at ${yaw}`).toBeLessThan(0.03);
        expect(pose.scale, `scale at ${yaw}`).toBeGreaterThan(layout.scale * 0.9);
        previous = pose;
      }
    }
  });
});

describe('framing', () => {
  it('fits the whole open laptop in the right of the desktop opening beside the name, front and rear', () => {
    for (const params of [FRONT, REAR]) {
      const b = projectedBounds(DESKTOP, DESKTOP_VIEW, params);
      expect(b.left).toBeGreaterThan(0.47);
      expect(b.right).toBeLessThan(0.985);
      expect(b.top).toBeGreaterThan(0.08);
      expect(b.bottom).toBeLessThan(0.86);
      expect(b.right - b.left).toBeGreaterThan(0.36);
      expect(b.right - b.left).toBeLessThan(0.52);
    }
  });

  it('keeps the whole machine inside the viewport through a full turn at every tilt on every layout', () => {
    for (const [layout, viewport] of LAYOUTS) {
      for (let yaw = 0; yaw < 360; yaw += 15) {
        for (const pitch of [-PITCH_RANGE, 0, PITCH_RANGE]) {
          const b = projectedBounds(layout, viewport, { ...FRONT, yaw, pitch });
          expect(b.right, `right edge at yaw ${yaw} pitch ${pitch}`).toBeLessThan(0.99);
          expect(b.left, `left edge at yaw ${yaw} pitch ${pitch}`).toBeGreaterThan(layout === DESKTOP ? 0.4 : 0.01);
          expect(b.top, `top edge at yaw ${yaw} pitch ${pitch}`).toBeGreaterThan(layout === DESKTOP ? 0.08 : 0.4);
          expect(b.bottom, `bottom edge at yaw ${yaw} pitch ${pitch}`).toBeLessThan(0.95);
        }
      }
      // The interaction surface covers every one of those silhouettes and stays inside the viewport, clear of the name on desktop.
      const region = interactionBounds(layout, viewport);
      expect(region.left).toBeGreaterThanOrEqual(0);
      expect(region.right).toBeLessThanOrEqual(1);
      expect(region.bottom).toBeLessThanOrEqual(1);
      if (layout === DESKTOP) expect(region.left).toBeGreaterThan(0.42);
      const rear = projectedBounds(layout, viewport, REAR);
      expect(region.left).toBeLessThanOrEqual(rear.left);
      expect(region.right).toBeGreaterThanOrEqual(rear.right);
    }
  });

  it('paints the poster far to near with the deck details after the deck and the screen after the lid front', () => {
    for (const params of [FRONT, REAR]) {
      const faces = projectedFaces(DESKTOP, DESKTOP_VIEW, params);
      const at = (part: string, name?: string) => faces.findIndex((f) => f.part === part && (name === undefined || f.name === name));
      expect(at('deck')).toBeGreaterThan(at('base', 'top'));
      expect(at('keys')).toBeGreaterThan(at('deck'));
      expect(at('trackpad')).toBeGreaterThan(at('base', 'top'));
      expect(at('screen')).toBeGreaterThan(at('lid', 'top'));
    }
    // Front view: the lid stands behind the deck, so it is painted first; rear view: the lid is nearer and painted last.
    const front = projectedFaces(DESKTOP, DESKTOP_VIEW, FRONT);
    expect(front.findIndex((f) => f.part === 'lid')).toBeLessThan(front.findIndex((f) => f.part === 'base' && f.name === 'top'));
    const rear = projectedFaces(DESKTOP, DESKTOP_VIEW, REAR);
    expect(rear.findIndex((f) => f.part === 'lid' && f.name === 'bottom')).toBeGreaterThan(rear.findIndex((f) => f.part === 'keys'));
  });

  it.each([
    ['phone', PHONE_VIEW],
    ['narrow', NARROW_VIEW],
  ])('shows the whole open laptop under the identity lines on a %s viewport, front and rear', (_name, viewport) => {
    for (const params of [FRONT, REAR]) {
      const b = projectedBounds(COMPACT, viewport, params);
      expect(b.left).toBeGreaterThan(0.02);
      expect(b.right).toBeLessThan(0.98);
      expect(b.right - b.left).toBeGreaterThan(0.6);
      expect(b.right - b.left).toBeLessThan(0.96);
      expect(b.top).toBeGreaterThan(0.42);
      expect(b.bottom).toBeLessThan(0.94);
    }
  });
});

describe('motion', () => {
  it('turns the laptop modestly and carries it up and right at the end of the fold, still readable', () => {
    const rest = groupPose(DESKTOP, DESKTOP_VIEW, FRONT);
    const folded = groupPose(DESKTOP, DESKTOP_VIEW, { ...FRONT, fold: 1 });
    expect(folded.position[0]).toBeGreaterThan(rest.position[0] + 0.5);
    expect(folded.position[1]).toBeGreaterThan(rest.position[1] + 0.5);
    expect(Math.abs(folded.rotation[1] - rest.rotation[1])).toBeLessThan((30 * Math.PI) / 180);
  });

  it('is reversible and reads the rest pose again at fold 0, which is what reduced motion shows', () => {
    const rest = groupPose(DESKTOP, DESKTOP_VIEW, FRONT);
    groupPose(DESKTOP, DESKTOP_VIEW, { ...FRONT, fold: 1 });
    expect(groupPose(DESKTOP, DESKTOP_VIEW, FRONT)).toEqual(rest);
  });

  it('starts the reveal closer to the camera and pitched, then settles', () => {
    const entrance = groupPose(DESKTOP, DESKTOP_VIEW, { ...FRONT, reveal: 0 });
    const settled = groupPose(DESKTOP, DESKTOP_VIEW, FRONT);
    expect(entrance.position[2]).toBeGreaterThan(settled.position[2]);
    expect(entrance.rotation[0]).toBeGreaterThan(settled.rotation[0]);
    expect(groupPose(DESKTOP, DESKTOP_VIEW, { ...FRONT, pointerX: 1, pointerY: 1 }).rotation[1]).not.toBe(settled.rotation[1]);
  });
});

describe('the lid artwork', () => {
  it('is the photographed lid at the back face\'s own aspect ratio, mapped edge to edge and seen from behind', () => {
    const face = LID_BACK.width / LID_BACK.height;
    expect(LID_ARTWORK.width / LID_ARTWORK.height).toBeCloseTo(face, 2);
    expect(LID_ARTWORK.width).toBeGreaterThanOrEqual(2048);
    // Matte photographic print, not metal: the collected stickers stay legible under the studio reflections.
    expect(LID_ARTWORK.metalness).toBe(0);
    expect(LID_ARTWORK.roughness).toBeGreaterThan(0.5);
    // The artwork's left edge is the viewer's left when the lid is seen from behind, which is the laptop's +x side.
    const left = lidBackPoint(0, 0.5), right = lidBackPoint(1, 0.5), top = lidBackPoint(0.5, 1), bottom = lidBackPoint(0.5, 0);
    expect(left[0]).toBeCloseTo(LID_BACK.width / 2, 6);
    expect(right[0]).toBeCloseTo(-LID_BACK.width / 2, 6);
    expect(top[1] - bottom[1]).toBeCloseTo(LID_BACK.height, 6);
    expect(bottom[1]).toBeCloseTo(0.003, 6);
    expect(left[2]).toBeLessThan(-BODY.lid.thickness / 2);
  });
});

describe('the terminal specification', () => {
  it('is the old landing page mock, verbatim: theme, config, four states on a 2200 ms loop, and the pane text', () => {
    expect(TERMINAL_THEME).toBe('Cornflower Glass');
    expect(TERMINAL_CONFIG).toBe('WezTerm + tmux + Neovim');
    expect(TERMINAL_INTERVAL_MS).toBe(2200);
    expect(TERMINAL_STATES.map((s) => s.command)).toEqual([':Telescope find_files', ':vsplit src/data.ts', ':lua vim.lsp.buf.format()', ':w']);
    expect(TERMINAL_STATES.map((s) => s.codex)).toEqual(['Reading src/App.tsx', 'Reviewing current diff', 'Updating implementation', 'Running verification']);
    expect(TERMINAL_STATES.map((s) => s.test)).toEqual(['collecting tests...', '✓ typescript', '✓ eslint', '✓ 18 tests passed']);
    expect(TITLEBAR).toEqual({ title: 'main:1.1 nvim' });
    expect(TELESCOPE.rows).toEqual(['src/App.tsx', 'src/data.ts', 'src/sections/Hero.tsx']);
    expect(TESTS_PANE.summary).toBe('Test Files  4 passed');
    expect(TMUX_STATUS.window).toBe('1:nvim*');
    expect(NVIM_CODE).toHaveLength(12);
    expect(NVIM_CODE[0].map((t) => t.text).join('')).toBe("import { motion } from 'framer-motion';");
    expect(NVIM_CODE[3].map((t) => t.text).join('')).toBe('function App() {');
    expect(CURRENT_LINE).toEqual([0, 6, 5, 0]);
  });
});
