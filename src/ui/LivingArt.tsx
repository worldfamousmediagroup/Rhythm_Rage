import { useEffect, useRef, useState } from 'react';

/**
 * "Living" character art for the select screen: the cut-out art is drawn on a fine WebGL mesh that bends like a body.
 * The feet stay planted while the hips shift, the chest breathes and the shoulders and head sway with a slight lag.
 * When the fighter is picked the motion turns into a ready-to-fight bounce. Falls back to the plain image when WebGL
 * is unavailable or the player asked for reduced motion.
 */

const VS = `#version 300 es
in vec2 a_uv;
uniform float u_t;
uniform float u_stance;   // 0 idle, 1 picked (fight-ready bounce)
uniform vec2 u_pad;       // empty margin around the art so the bend stays inside the canvas
out vec2 v_uv;
float bump(float x, float c, float w) { float d = (x - c) / w; return exp(-d * d); }
void main() {
  vec2 uv = a_uv;
  float h = 1.0 - uv.y;                       // 0 at the feet, 1 at the top of the head
  float up = smoothstep(0.04, 1.0, h);
  float t = u_t;
  // idle: slow weight shift, breathing, head following the body a beat late
  float w1 = 1.15, w2 = 2.0;
  float sway = 0.014 * sin(t * w1) * pow(up, 1.6);
  float hips = 0.005 * sin(t * w1 - 0.8) * bump(h, 0.45, 0.18);
  float head = 0.006 * sin(t * w1 - 1.1) * smoothstep(0.78, 1.0, h);
  float breath = 0.5 + 0.5 * sin(t * w2);
  float lift = 0.006 * breath * smoothstep(0.35, 0.9, h);
  float chest = 0.014 * breath * bump(h, 0.7, 0.12);
  // picked: a bouncier stance, knees giving a little on every beat
  float bob = 0.5 + 0.5 * sin(t * 4.4);
  float sSway = 0.016 * sin(t * 2.2) * pow(up, 1.3);
  float sDrop = -0.012 * bob * smoothstep(0.08, 0.5, h);
  float dx = mix(sway + hips + head, sSway + hips * 1.5 + head, u_stance);
  float dy = mix(lift, sDrop + lift * 0.6, u_stance);
  float x = uv.x + dx + (uv.x - 0.5) * chest;
  float y = h + dy;
  v_uv = uv;
  vec2 clip = vec2(mix(-1.0 + u_pad.x * 2.0, 1.0 - u_pad.x * 2.0, x), mix(-1.0, 1.0 - u_pad.y * 2.0, y));
  gl_Position = vec4(clip, 0.0, 1.0);
}`;

const FS = `#version 300 es
precision mediump float;
in vec2 v_uv;
uniform sampler2D u_tex;
uniform float u_alpha;
uniform float u_flash;
out vec4 o;
void main() {
  vec4 c = texture(u_tex, v_uv);
  c.rgb = mix(c.rgb, vec3(c.a), u_flash * 0.6);  // pick flash (premultiplied)
  o = c * u_alpha;
}`;

const COLS = 32;
const ROWS = 64;
const PAD: [number, number] = [0.05, 0.02];

function compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
}

interface Props {
  src: string;
  picked: boolean;
  className: string;
  testId: string;
  reducedMotion?: boolean;
}

export function LivingArt({ src, picked, className, testId, reducedMotion }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  const state = useRef({ picked, pickedAt: 0, loadedAt: 0, src: '' });
  state.current.picked = picked;
  useEffect(() => {
    if (picked) state.current.pickedAt = performance.now();
  }, [picked]);

  // one GL context per side for the lifetime of the screen; only the texture changes
  const gfx = useRef<{ gl: WebGL2RenderingContext; tex: WebGLTexture; count: number; u: Record<string, WebGLUniformLocation | null> } | null>(null);

  useEffect(() => {
    if (reducedMotion) return;
    const canvas = ref.current;
    const gl = canvas?.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: true });
    if (!canvas || !gl) {
      setFailed(true);
      return;
    }
    const vs = compile(gl, gl.VERTEX_SHADER, VS), fs = compile(gl, gl.FRAGMENT_SHADER, FS);
    const prog = gl.createProgram();
    if (!vs || !fs || !prog) {
      setFailed(true);
      return;
    }
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      setFailed(true);
      return;
    }
    gl.useProgram(prog);
    const lost = (e: Event) => {
      e.preventDefault();
      setFailed(true);
    };
    canvas.addEventListener('webglcontextlost', lost);
    // grid of triangles over the art
    const uvs: number[] = [];
    const idx: number[] = [];
    for (let r = 0; r <= ROWS; r++) for (let c = 0; c <= COLS; c++) uvs.push(c / COLS, r / ROWS);
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++) {
        const i = r * (COLS + 1) + c;
        idx.push(i, i + 1, i + COLS + 1, i + 1, i + COLS + 2, i + COLS + 1);
      }
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(uvs), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a_uv');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const ib = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const u = Object.fromEntries(['u_t', 'u_stance', 'u_pad', 'u_alpha', 'u_flash', 'u_tex'].map((n) => [n, gl.getUniformLocation(prog, n)]));
    gl.uniform2f(u.u_pad, PAD[0], PAD[1]);
    gl.uniform1i(u.u_tex, 0);
    gfx.current = { gl, tex, count: idx.length, u };

    let raf = 0;
    let stance = 0;
    let last = performance.now();
    const phase = Math.random() * 10; // the two sides never move in lockstep
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const s = state.current;
      if (!s.loadedAt) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      stance += ((s.picked ? 1 : 0) - stance) * Math.min(1, dt * 4);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(u.u_t, now / 1000 + phase);
      gl.uniform1f(u.u_stance, stance);
      gl.uniform1f(u.u_alpha, Math.min(1, (now - s.loadedAt) / 250));
      gl.uniform1f(u.u_flash, s.picked ? Math.max(0, 1 - (now - s.pickedAt) / 450) : 0);
      gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      canvas.removeEventListener('webglcontextlost', lost);
      gfx.current = null;
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, [reducedMotion]);

  // swap the art without rebuilding the context
  useEffect(() => {
    if (reducedMotion || failed) return;
    let live = true;
    const img = new Image();
    img.decoding = 'async';
    // always request CORS (as Babylon does for its textures): a host that redirects assets to another origin
    // would otherwise hand WebGL a "tainted" image it may not read
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const g = gfx.current, canvas = ref.current;
      if (!live || !g || !canvas) return;
      // canvas keeps the art's aspect plus the margin; 2x for crisp edges
      canvas.width = Math.round((img.naturalWidth / (1 - PAD[0] * 2)) * 2);
      canvas.height = Math.round((img.naturalHeight / (1 - PAD[1])) * 2);
      try {
        g.gl.bindTexture(g.gl.TEXTURE_2D, g.tex);
        g.gl.texImage2D(g.gl.TEXTURE_2D, 0, g.gl.RGBA, g.gl.RGBA, g.gl.UNSIGNED_BYTE, img);
        if (g.gl.getError() !== g.gl.NO_ERROR || g.gl.isContextLost()) throw new Error('texture upload failed');
      } catch {
        // e.g. the host serves the art from another origin without CORS: show the plain image instead
        setFailed(true);
        return;
      }
      state.current.loadedAt = performance.now();
      state.current.src = src;
    };
    img.onerror = () => live && setFailed(true);
    state.current.loadedAt = 0;
    img.src = src;
    return () => {
      live = false;
    };
  }, [src, reducedMotion, failed]);

  if (reducedMotion || failed) return <img className={className} src={src} alt="" draggable={false} data-testid={testId} />;
  return <canvas ref={ref} className={`${className} living`} data-testid={testId} data-src={src} />;
}
