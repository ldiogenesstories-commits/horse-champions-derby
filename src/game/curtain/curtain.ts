// The felt stage curtain. Two pictures (upright and sideways) are bent live on a see-through
// canvas, so the folds bunch and spread and the bottom trails like heavy cloth.
import cover from './cover.glsl?raw';
import shader from './curtain.glsl?raw';
import tallSrc from './curtain-tall.webp';
import wideSrc from './curtain-wide.webp';

/** Seconds on the curtain's own clock. It is fully closed from CLOSED to OPENS, and gone at END. */
const CLOSE = 0.6;
const LAG = 0.13; // how far the bottom trails the top
const SHUT = 0.75;
export const CLOSED = CLOSE + LAG;
export const OPENS = CLOSED + SHUT;
export const END = OPENS + CLOSE + LAG;

type Shape = 'tall' | 'wide';
const SRC: Record<Shape, string> = { tall: tallSrc, wide: wideSrc };
const pics = {} as Record<Shape, HTMLImageElement>;
const textures = {} as Record<Shape, WebGLTexture | null>;
const uniforms: Record<string, WebGLUniformLocation | null> = {};

let canvas: HTMLCanvasElement | null = null;
let gl: WebGLRenderingContext | null = null;
let ready = false;
let loading: Promise<boolean> | null = null;

/** Get the pictures and the graphics set up. Resolves false if this device can't draw the curtain. */
export function loadCurtain(): Promise<boolean> {
  loading ??= (async () => {
    try {
      await Promise.all((Object.keys(SRC) as Shape[]).map(async (k) => {
        const im = new Image();
        im.src = SRC[k];
        await im.decode();
        pics[k] = im;
      }));
      canvas = document.createElement('canvas');
      canvas.className = 'tx-felt';
      gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
      if (!gl) return false;
      // Phones drop graphics when the game sits in the background; set up again when they come back.
      canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); ready = false; });
      canvas.addEventListener('webglcontextrestored', () => { ready = setup(); });
      ready = setup();
      if (ready) { canvas.width = canvas.height = 2; paint(1); } // first draw now, so the first curtain doesn't hitch
      return ready;
    } catch { return false; }
  })();
  return loading;
}

/** Load it, but never keep the player waiting: after `ms`, use the plain curtain instead. */
export async function curtainReady(ms: number): Promise<boolean> {
  const ok = await Promise.race([loadCurtain(), new Promise<boolean>((r) => setTimeout(() => r(false), ms))]);
  return ok && ready;
}

function setup(): boolean {
  const g = gl!;
  const part = (type: number, code: string): WebGLShader => {
    const s = g.createShader(type)!;
    g.shaderSource(s, code);
    g.compileShader(s);
    return s;
  };
  const prog = g.createProgram()!;
  g.attachShader(prog, part(g.VERTEX_SHADER, cover));
  g.attachShader(prog, part(g.FRAGMENT_SHADER, shader));
  g.linkProgram(prog);
  if (!g.getProgramParameter(prog, g.LINK_STATUS)) return false;
  g.useProgram(prog);
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
  g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
  const a = g.getAttribLocation(prog, 'a');
  g.enableVertexAttribArray(a);
  g.vertexAttribPointer(a, 2, g.FLOAT, false, 0, 0);
  for (const n of ['px', 'src', 't', 'close', 'lag', 'shut']) uniforms[n] = g.getUniformLocation(prog, n);
  g.uniform1f(uniforms.close, CLOSE);
  g.uniform1f(uniforms.lag, LAG);
  g.uniform1f(uniforms.shut, SHUT);
  for (const k of Object.keys(SRC) as Shape[]) {
    textures[k] = g.createTexture();
    g.bindTexture(g.TEXTURE_2D, textures[k]);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, pics[k]);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
  }
  return true;
}

/** Put the curtain in a transition layer, drawn as it looks at time `t`. */
export function hangCurtain(root: HTMLElement, t: number): void {
  root.append(canvas!);
  drawCurtain(t);
}

export function drawCurtain(t: number): void {
  if (!ready || !canvas) return;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  // Sharp on phones, without drawing more than a big TV can show.
  const scale = Math.min(window.devicePixelRatio || 1, 2, 2048 / Math.max(w, h, 1));
  const W = Math.max(1, Math.round(w * scale));
  const H = Math.max(1, Math.round(h * scale));
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  paint(t);
}

function paint(t: number): void {
  const g = gl!;
  const { width, height } = canvas!;
  const k: Shape = width > height * 0.9 ? 'wide' : 'tall';
  g.viewport(0, 0, width, height);
  g.bindTexture(g.TEXTURE_2D, textures[k]);
  g.uniform2f(uniforms.px, width, height);
  g.uniform2f(uniforms.src, pics[k].naturalWidth, pics[k].naturalHeight);
  g.uniform1f(uniforms.t, t);
  g.drawArrays(g.TRIANGLES, 0, 3);
}

/** The next frame, or a short wait when the page is in the background and frames stop coming. */
const nextFrame = (): Promise<void> => new Promise((r) => {
  const done = () => { clearTimeout(timer); cancelAnimationFrame(raf); r(); };
  const timer = setTimeout(done, 250);
  const raf = requestAnimationFrame(done);
});

/** Play the curtain between two moments on its clock. A slow moment holds it still instead of skipping ahead. */
export async function playCurtain(from: number, to: number): Promise<void> {
  let t = from;
  let last = performance.now();
  while (t < to) {
    drawCurtain(t);
    await nextFrame();
    const now = performance.now();
    t += Math.min(now - last, document.hidden ? 1000 : 50) / 1000;
    last = now;
  }
  drawCurtain(to);
}
