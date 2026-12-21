/**
 * The moving backgrounds, each a fragment shader for gl.ts. Colors come in as
 * u_a (paper), u_b (the second color), u_c (the accent) and u_d (ink); every
 * scene keeps most of the screen near the paper so the time stays easy to read.
 *
 * `res` is the fraction of the screen's CSS pixels a scene renders at (soft
 * scenes need few), `max` caps the longer side, and `fps` how often it moves.
 * `b` and `c` stand in for the second color and the accent when the design
 * sets neither.
 */

export interface GenScene {
  frag: string;
  res: number;
  max: number;
  fps: number;
  b: string;
  c: string;
}

const FLOW = `void main(){
vec2 p=gl_FragCoord.xy/u_r.y*1.4;float t=u_t*.025;
vec2 q=vec2(fbm(p+vec2(0.,t)),fbm(p+vec2(5.2,1.3)-t));
vec2 r=vec2(fbm(p+3.*q+vec2(1.7,9.2)+t*1.3),fbm(p+3.*q+vec2(8.3,2.8)-t*1.1));
float f=fbm(p+2.4*r);
vec3 col=mix(u_a,u_b,smoothstep(.3,.85,f)*.62);
col=mix(col,u_c,smoothstep(.55,1.15,length(r))*.45);
gl_FragColor=vec4(col,1.);}`;

const LAVA = `void main(){
vec2 p=gl_FragCoord.xy/u_r.y;float a=u_r.x/u_r.y,t=u_t*.12,f=0.;
for(int i=0;i<9;i++){float k=float(i);
vec2 c=vec2(a*(.5+.46*sin(t*(.29+k*.041)+k*1.9)),.5+.47*sin(t*(.21+k*.035)+k*2.7));
float r=.07+.06*fract(k*.618+.2);
vec2 d=p-c;f+=r*r/max(dot(d,d),1e-4);}
#ifdef DERIV
float e=fwidth(min(f,2.))*1.3+.001;
#else
float e=.06;
#endif
float m=smoothstep(1.-e,1.+e,f);
vec3 b=mix(u_b,u_c,clamp(p.y*1.1-.05+.12*sin(t*2.+p.x*3.),0.,1.));
vec3 col=mix(u_a,b,smoothstep(.3,.9,f)*.14);
col=mix(col,b,m*.7);
gl_FragColor=vec4(col,1.);}`;

const WAVES = `void main(){
vec2 p=gl_FragCoord.xy/u_r.y;float t=u_t,px=1.5/u_r.y;
vec3 col=u_a;
for(int i=0;i<6;i++){float k=float(i);
float y=.64-k*.1+.03*sin(p.x*(1.6+k*.45)+t*(.16+k*.035)+k*2.1)+.013*sin(p.x*(4.1+k*.9)-t*(.27+k*.04)+k);
float m=smoothstep(y+px,y-px,p.y);
col=mix(col,mix(u_b,u_c,k/5.),m*(.1+k*.035));
col=mix(col,u_d,smoothstep(px*2.,0.,abs(p.y-y))*.07);}
gl_FragColor=vec4(col,1.);}`;

const CONTOURS = `void main(){
vec2 p=gl_FragCoord.xy/u_r.y*1.5;float t=u_t*.012;
float f=fbm(p+vec2(t,-t*.7))*.65+fbm(p*.5-vec2(t*.6,t))*.7;
float v=f*22.,g=abs(fract(v-.5)-.5);
#ifdef DERIV
float w=fwidth(v);
#else
float w=40./u_r.y;
#endif
float mj=1.-step(.5,mod(floor(v+.5),5.));
float l=1.-smoothstep(w*(.45+mj*.5),w*(1.35+mj*.5),g);
vec3 col=mix(u_a,u_b,smoothstep(.35,1.2,f)*.3);
col=mix(col,mix(u_d,u_c,mj),l*(.12+.16*mj));
gl_FragColor=vec4(col,1.);}`;

const STARS = `float star(vec2 p,float s,float d,float sz,float th){
vec2 c=floor(p),f=fract(p);float k=h(c+s),b=(k-th)/(1.-th);
vec2 o=vec2(h(c+s+3.1),h(c+s+7.7))*.8+.1;
float tw=b>.6?.6+.4*sin(u_t*(1.+2.*b)+k*90.):1.;
float r=sz*d/u_r.y*(.7+.6*b);
return step(th,k)*smoothstep(r,r*.2,length(f-o))*tw*(.35+.65*b);}
void main(){
vec2 p=gl_FragCoord.xy/u_r.y;float t=u_t*.004;
vec3 col=mix(u_a,u_b,smoothstep(-.2,1.3,p.y)*.5);
col=mix(col,u_c,smoothstep(.5,.85,fbm(p*1.7+vec2(t*2.,.3)))*.2);
float s=star((p+vec2(t,0.))*60.,1.,60.,.9,.9)+star((p+vec2(t*2.,0.))*30.,2.,30.,1.2,.92)+star((p+vec2(t*4.,0.))*15.,3.,15.,1.6,.95);
col=mix(col,u_d,clamp(s,0.,1.)*.85);
gl_FragColor=vec4(col,1.);}`;

const BOKEH = `vec4 disc(vec2 p,float s,float e){
vec2 c=floor(p),f=fract(p);float k=h(c+s),r=.16+.2*h(c+s+4.3);
vec2 o=r+(1.-2.*r)*vec2(h(c+s+1.7),h(c+s+8.9));float d=length(f-o);
float a=smoothstep(r,r-e,d)*step(.6,k)*(.62+.38*smoothstep(r*.5,r,d));
return vec4(mix(u_b,u_c,h(c+s+2.2)),a*(.25+.4*k));}
void main(){
vec2 p=gl_FragCoord.xy/u_r.y;float t=u_t*.02;
vec3 col=mix(u_a,u_b,.06+.08*p.y);
for(int i=0;i<4;i++){float k=float(i);
vec4 d=disc(p*(2.2+k*1.3)+vec2(k*7.1+sin(t*2.+k)*.25,-t*(1.+k*.5)),k*13.,.07-k*.014);
col=mix(col,d.rgb,d.a*(.55-k*.08));}
gl_FragColor=vec4(col,1.);}`;

export const SCENES: Record<string, GenScene> = {
  flow: { frag: FLOW, res: 0.25, max: 420, fps: 10, b: '#2b6cb0', c: '#9f7aea' },
  lava: { frag: LAVA, res: 0.33, max: 560, fps: 10, b: '#ff5e3a', c: '#ff2a68' },
  waves: { frag: WAVES, res: 0.5, max: 900, fps: 12, b: '#1e6091', c: '#52b69a' },
  contours: { frag: CONTOURS, res: 0.6, max: 1100, fps: 6, b: '#718096', c: '#d69e2e' },
  starfield: { frag: STARS, res: 0.5, max: 1100, fps: 10, b: '#1b2a4a', c: '#7f5af0' },
  bokeh: { frag: BOKEH, res: 0.33, max: 560, fps: 10, b: '#f6ad55', c: '#ed64a6' },
};
