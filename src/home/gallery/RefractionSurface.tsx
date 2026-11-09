import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import type { Evidence } from '../../content/types';
import { withBase } from '../../lib/base';
import { coverFit, cropFit, type Crop } from './gallery-model';

export interface SurfacePanel {
  id: string;
  image: Evidence;
  /** The element whose box shows the picture; the surface draws exactly that box. */
  frame: RefObject<HTMLElement | null>;
  /** Either a fixed display crop of the source, or a cover fit at this object position. */
  crop?: Crop;
  position?: [number, number];
  /** The aperture's shape: an ellipse inscribed in the frame, or the frame itself. */
  shape: 'ellipse' | 'rect';
}

export interface RefractionSurfaceProps {
  stage: RefObject<HTMLElement | null>;
  panels: [SurfacePanel, SurfacePanel];
  /** Which panel is selected; the surface draws only over it. */
  selected: string | null;
}

/** Peak displacement at the lens' rim, in CSS pixels. */
const MAX_PX = 12;
/** Radius of the lens, in CSS pixels. */
const RADIUS = 230;
const DPR_CAP = 1.5;

const VERT = `#version 300 es
in vec2 a;
void main(){ gl_Position = vec4(a, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 u_res;
uniform float u_dpr;
uniform vec2 u_pointer;
uniform float u_amp;
uniform float u_radius;
uniform float u_max;
uniform sampler2D u_tex;
uniform vec4 u_fit;
uniform vec4 u_frame;
uniform int u_ellipse;
void main(){
  vec2 p = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y) / u_dpr;
  vec2 local = p - u_frame.xy;
  if (local.x < 0.0 || local.y < 0.0 || local.x > u_frame.z || local.y > u_frame.w) discard;
  if (u_ellipse == 1) {
    vec2 c = (local / u_frame.zw) * 2.0 - 1.0;
    if (dot(c, c) > 1.0) discard;
  }
  vec2 d = p - u_pointer;
  float r = length(d);
  float ring = r < u_radius ? sin(3.14159265 * r / u_radius) : 0.0;
  vec2 off = r > 0.0001 ? normalize(d) * ring * u_max * u_amp : vec2(0.0);
  vec2 q = local - off;
  vec2 uv = (q - u_fit.xy) / u_fit.zw;
  uv = clamp(uv, vec2(0.0005), vec2(0.9995));
  vec4 c = texture(u_tex, uv);
  float alpha = smoothstep(0.0, 0.08, u_amp);
  o = vec4(c.rgb * alpha, alpha);
}`;

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('shader');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? 'shader');
  return shader;
}

interface Loaded {
  texture: WebGLTexture;
  width: number;
  height: number;
}

function loadTexture(gl: WebGL2RenderingContext, src: string): Promise<Loaded> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => {
      const texture = gl.createTexture();
      if (!texture) return reject(new Error('texture'));
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      resolve({ texture, width: image.naturalWidth, height: image.naturalHeight });
    };
    image.onerror = () => reject(new Error(`image ${src}`));
    image.src = src;
  });
}

/**
 * The gallery's one optical material: a lazily created WebGL2 plane over the
 * stage that redraws the selected project's picture, inside its own frame
 * (the AnimaLabs aperture or the OpenCraft landscape), with a broad localized
 * refraction around the pointer: at most MAX_PX of displacement at the lens'
 * rim and none at its centre or edge, returning to the undistorted picture
 * when the pointer rests or leaves. The frame's box and crop are read from
 * the same DOM element the fallback picture fills, so the two never differ.
 * It draws only while the lens has amplitude; the DOM pictures are the
 * complete gallery otherwise and the whole fallback if anything fails. Text,
 * bands and awards are never drawn here.
 */
export function RefractionSurface({ stage, panels, selected }: RefractionSurfaceProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const live = useRef({ selected });
  useLayoutEffect(() => {
    live.current = { selected };
  }, [selected]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = stage.current;
    if (!canvas || !host) return;
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' });
    if (!gl) return;

    let disposed = false;
    let program: WebGLProgram | null = null;
    const textures: Array<Loaded | null> = [null, null];
    let frame = 0;
    let amp = 0;
    let target = 0;
    const pointer = { x: -9999, y: -9999 };
    let lastTime = 0;
    const uniforms: Record<string, WebGLUniformLocation | null> = {};

    try {
      program = gl.createProgram();
      if (!program) return;
      gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERT));
      gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
      gl.useProgram(program);
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const a = gl.getAttribLocation(program, 'a');
      gl.enableVertexAttribArray(a);
      gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      for (const name of ['u_res', 'u_dpr', 'u_pointer', 'u_amp', 'u_radius', 'u_max', 'u_tex', 'u_fit', 'u_frame', 'u_ellipse']) {
        uniforms[name] = gl.getUniformLocation(program, name);
      }
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    } catch {
      return;
    }

    const resize = () => {
      const rect = host.getBoundingClientRect();
      const dpr = Math.min(DPR_CAP, window.devicePixelRatio || 1);
      const width = Math.max(1, Math.round(rect.width * dpr));
      const height = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      gl.viewport(0, 0, width, height);
      gl.uniform2f(uniforms.u_res, width, height);
      gl.uniform1f(uniforms.u_dpr, dpr);
      return rect;
    };

    const draw = (now: number) => {
      frame = 0;
      if (disposed) return;
      const dt = lastTime ? Math.min(64, now - lastTime) : 16;
      lastTime = now;
      const rate = 1 - Math.exp(-dt / (target > amp ? 90 : 160));
      amp += (target - amp) * rate;
      if (Math.abs(target - amp) < 0.004) amp = target;

      const index = panels.findIndex((panel) => panel.id === live.current.selected);
      const panel = index >= 0 ? panels[index] : null;
      const texture = index >= 0 ? textures[index] : null;
      const frameEl = panel?.frame.current;
      if (amp <= 0.001 || !panel || !texture || !frameEl) {
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        canvas.dataset.active = 'false';
        lastTime = 0;
        if (target > 0 && panel) frame = requestAnimationFrame(draw);
        return;
      }
      const stageRect = resize();
      const box = frameEl.getBoundingClientRect();
      const frameBox = { x: box.left - stageRect.left, y: box.top - stageRect.top, width: box.width, height: box.height };
      const fit = panel.crop ? cropFit(frameBox, texture, panel.crop) : coverFit(frameBox, texture, panel.position?.[0] ?? 0.5, panel.position?.[1] ?? 0.5);
      canvas.dataset.active = 'true';
      gl.uniform2f(uniforms.u_pointer, pointer.x, pointer.y);
      gl.uniform1f(uniforms.u_amp, amp);
      gl.uniform1f(uniforms.u_radius, RADIUS);
      gl.uniform1f(uniforms.u_max, MAX_PX);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture.texture);
      gl.uniform1i(uniforms.u_tex, 0);
      gl.uniform4f(uniforms.u_fit, fit.x, fit.y, fit.width, fit.height);
      gl.uniform4f(uniforms.u_frame, frameBox.x, frameBox.y, frameBox.width, frameBox.height);
      gl.uniform1i(uniforms.u_ellipse, panel.shape === 'ellipse' ? 1 : 0);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (amp !== target || target > 0) frame = requestAnimationFrame(draw);
    };
    const wake = () => {
      if (!frame && !disposed) frame = requestAnimationFrame(draw);
    };

    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
      const rect = host.getBoundingClientRect();
      pointer.x = event.clientX - rect.left;
      pointer.y = event.clientY - rect.top;
      target = 1;
      wake();
    };
    const onLeave = () => {
      target = 0;
      wake();
    };
    const onVisibility = () => {
      if (document.hidden) onLeave();
    };

    Promise.all(panels.map((panel) => loadTexture(gl, withBase(panel.image.src))))
      .then((loaded) => {
        if (disposed) {
          for (const item of loaded) gl.deleteTexture(item.texture);
          return;
        }
        textures[0] = loaded[0];
        textures[1] = loaded[1];
        host.addEventListener('pointermove', onMove, { passive: true });
        host.addEventListener('pointerleave', onLeave);
        host.addEventListener('pointerdown', onLeave);
        document.addEventListener('visibilitychange', onVisibility);
        canvas.dataset.ready = 'true';
      })
      .catch(() => {
        // A missing texture means no material; the DOM pictures are the gallery.
        canvas.dataset.ready = 'false';
      });

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerleave', onLeave);
      host.removeEventListener('pointerdown', onLeave);
      document.removeEventListener('visibilitychange', onVisibility);
      for (const item of textures) if (item) gl.deleteTexture(item.texture);
      if (program) gl.deleteProgram(program);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, [stage, panels]);

  return <canvas ref={canvasRef} className="gallery__surface" data-testid="gallery-surface" data-active="false" aria-hidden="true" />;
}
