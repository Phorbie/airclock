/**
 * The small WebGL renderer behind the moving backgrounds: a full-screen
 * fragment shader with time, size and the theme's colors. The live screen
 * draws into its own canvas; still frames (previews, thumbnails) all share one
 * hidden context and are copied out, so a page with a dozen thumbnails holds
 * one GPU context, not a dozen.
 */

const VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';

/**
 * Uniforms every scene gets: time (s), size (px), and the theme's four colors, 0–1.
 *
 * `h` hashes a lattice point with a permutation polynomial mod 289 (as in Ashima's
 * noise). Every step is a whole number under 2^24, so it is exact in 32-bit floats
 * and a driver that reorders the arithmetic still gets the same answer. The usual
 * fract(sin(dot(p, k)) * 43758.5) is not: some drivers compute sin of large numbers
 * loosely or fold `i + vec2(1, 0)` into the dot product, neighbouring noise cells
 * then disagree about their shared corner, and the picture breaks into rectangles.
 * Screens without high precision in fragment shaders (older TVs) fall back to
 * medium rather than failing.
 */
const HEAD =
  '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n' +
  'uniform float u_t;uniform vec2 u_r;uniform vec3 u_a,u_b,u_c,u_d;' +
  'float h(vec2 p){vec2 m=mod(floor(p),289.);float x=mod((m.x*34.+1.)*m.x,289.);' +
  'x=mod(((x+m.y)*34.+1.)*(x+m.y),289.);return mod((x*34.+1.)*x,289.)/289.;}' +
  // Value noise: the same hash as h, for a cell's four corners at once.
  'vec4 P(vec4 x){return mod((x*34.+1.)*x,289.);}' +
  'float n(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*(3.-2.*f);vec4 c=mod(vec4(i,i+1.),289.);' +
  'vec4 k=P(P(P(c.xzxz)+c.yyww))/289.;return mix(mix(k.x,k.y,u.x),mix(k.z,k.w,u.x),u.y);}' +
  'float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*n(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}';

type Prog = { prog: WebGLProgram; loc: Record<string, WebGLUniformLocation | null> };
interface Renderer {
  gl: WebGLRenderingContext;
  cv: HTMLCanvasElement;
  deriv: boolean;
  progs: Map<string, Prog | null>;
}

/** Draws `frag` at w×h for time t. Colors are paper, second, accent and ink, as 0–255 triples. */
export type Draw = (frag: string, w: number, h: number, t: number, colors: number[][]) => boolean;

function setup(cv: HTMLCanvasElement, copied: boolean): Renderer | null {
  const gl = cv.getContext('webgl', {
    antialias: false,
    depth: false,
    stencil: false,
    alpha: false,
    // Still frames are copied out after drawing.
    preserveDrawingBuffer: copied,
    powerPreference: 'low-power',
  });
  if (!gl) return null;
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  return { gl, cv, deriv: !!gl.getExtension('OES_standard_derivatives'), progs: new Map() };
}

function program(r: Renderer, frag: string): Prog | null {
  if (r.progs.has(frag)) return r.progs.get(frag)!;
  const g = r.gl;
  const shader = (type: number, src: string) => {
    const s = g.createShader(type)!;
    g.shaderSource(s, src);
    g.compileShader(s);
    return g.getShaderParameter(s, g.COMPILE_STATUS) ? s : (console.warn(g.getShaderInfoLog(s)), null);
  };
  const ext = r.deriv ? '#extension GL_OES_standard_derivatives : enable\n#define DERIV 1\n' : '';
  const vs = shader(g.VERTEX_SHADER, VERT);
  const fs = shader(g.FRAGMENT_SHADER, ext + HEAD + frag);
  let out: Prog | null = null;
  if (vs && fs) {
    const prog = g.createProgram()!;
    g.attachShader(prog, vs);
    g.attachShader(prog, fs);
    g.bindAttribLocation(prog, 0, 'p');
    g.linkProgram(prog);
    if (g.getProgramParameter(prog, g.LINK_STATUS)) {
      const loc: Prog['loc'] = {};
      for (const u of ['u_t', 'u_r', 'u_a', 'u_b', 'u_c', 'u_d']) loc[u] = g.getUniformLocation(prog, u);
      out = { prog, loc };
    }
  }
  r.progs.set(frag, out);
  return out;
}

function draw(r: Renderer, frag: string, w: number, h: number, t: number, colors: number[][]): boolean {
  const g = r.gl;
  if (g.isContextLost()) return false;
  const p = program(r, frag);
  if (!p) return false;
  if (r.cv.width !== w || r.cv.height !== h) {
    r.cv.width = w;
    r.cv.height = h;
  }
  g.viewport(0, 0, w, h);
  g.useProgram(p.prog);
  g.enableVertexAttribArray(0);
  g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
  g.uniform1f(p.loc.u_t, t);
  g.uniform2f(p.loc.u_r, w, h);
  ['u_a', 'u_b', 'u_c', 'u_d'].forEach((u, i) => {
    const c = colors[i] ?? [0, 0, 0];
    g.uniform3f(p.loc[u], c[0] / 255, c[1] / 255, c[2] / 255);
  });
  g.drawArrays(g.TRIANGLES, 0, 3);
  return true;
}

/** A renderer that draws straight into this canvas, for the live screen. Null without WebGL. */
export function live(cv: HTMLCanvasElement): Draw | null {
  const r = setup(cv, false);
  return r && ((frag, w, h, t, colors) => draw(r, frag, w, h, t, colors));
}

let shared: Renderer | null | undefined;

/** One still frame into a 2D canvas, through the shared context. False without WebGL. */
export function still(out: CanvasRenderingContext2D, frag: string, w: number, h: number, t: number, colors: number[][]): boolean {
  if (shared === undefined || shared?.gl.isContextLost()) shared = setup(document.createElement('canvas'), true);
  if (!shared || !draw(shared, frag, w, h, t, colors)) return false;
  out.drawImage(shared.cv, 0, 0);
  return true;
}
