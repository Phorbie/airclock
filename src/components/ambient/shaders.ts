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

// A layer of stars on a grid: p scaled by d cells per screen height, seed s, size sz, threshold th (higher, fewer).
const STAR = `float star(vec2 p,float s,float d,float sz,float th){
vec2 c=floor(p),f=fract(p);float k=h(c+s),b=(k-th)/(1.-th);
vec2 o=vec2(h(c+s+3.1),h(c+s+7.7))*.8+.1;
float tw=b>.6?.6+.4*sin(u_t*(1.+2.*b)+k*90.):1.;
float r=sz*d/u_r.y*(.7+.6*b);
return step(th,k)*smoothstep(r,r*.2,length(f-o))*tw*(.35+.65*b);}
`;

const STARS = `${STAR}void main(){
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

// Glowing gas in two colors with dark dust lanes through it, drifting very slowly over stars.
const NEBULA = `${STAR}void main(){
vec2 p=gl_FragCoord.xy/u_r.y;float t=u_t*.005;
vec2 q=p*1.15+vec2(t,-t*.6);
vec2 w=vec2(fbm(q*1.3+vec2(1.7,t)),fbm(q*1.3+vec2(8.2,-t)));
float f=fbm(q+w*1.6),g=fbm(q*2.6+w*2.2+vec2(4.1,1.3));
float gas=smoothstep(.38,1.,f),lane=smoothstep(.5,.78,g)*smoothstep(.3,.7,f);
vec3 col=u_a*(1.-p.y*.25);
col+=u_b*gas*.7;
col+=u_c*pow(smoothstep(.5,1.05,f+g*.35),2.)*.75;
col*=1.-lane*.55;
float s=star(p*70.+vec2(t*20.,0.),1.,70.,.9,.88)+star(p*34.,2.,34.,1.3,.93)+star(p*16.,3.,16.,1.8,.965);
col+=vec3(.92,.95,1.)*clamp(s,0.,1.)*.85;
gl_FragColor=vec4(col,1.);}`;

// A planet's edge across the bottom of the screen, seen from orbit at sunrise: a thin lit crescent
// along the limb, the air glowing blue and warm toward the sun, clouds turning, cities on the night side.
const PLANET = `${STAR}void main(){
vec2 p=gl_FragCoord.xy/u_r.y;float a=u_r.x/u_r.y,t=u_t,px=2./u_r.y;
float R=1.6;vec2 c=vec2(a*.5-.15*min(a,1.),(a<1.?.21:.3)-R),d=p-c;float hg=length(d)-R;
vec3 L=normalize(vec3(.25,.45,-.86));vec2 sd=normalize(L.xy);
float up=max(0.,dot(normalize(d),sd));
vec3 air=mix(vec3(.25,.5,1.),u_c,pow(up,8.));
vec3 sky=u_a*.6,gr=vec3(0.);
if(hg>-px){
float s=star(p*60.,1.,60.,.9,.9)+star(p*30.,2.,30.,1.2,.94)+star(p*14.,3.,14.,1.6,.97);
sky+=vec3(.9,.93,1.)*clamp(s,0.,1.)*.8*smoothstep(.0,.08,hg);
sky+=air*exp(-max(hg,0.)/.02)*(.1+.9*pow(up,3.));}
if(hg<px){
vec2 nx=d/max(R,length(d));vec3 n=vec3(nx,sqrt(max(0.,1.-dot(nx,nx))));
float lam=dot(n,L),lo=atan(n.x,n.z)+t*.002,la=asin(clamp(n.y,-1.,1.));
vec2 uv=vec2(lo,la)*2.2;
float land=smoothstep(.5,.56,fbm(uv*1.6+3.1));
float cl=smoothstep(.45,.85,fbm(uv*3.2+vec2(t*.006,0.)+fbm(uv*2.)));
vec3 sf=mix(u_b,mix(vec3(.2,.27,.16),u_b,.35),land);sf=mix(sf,vec3(.9),cl*.85);
vec2 cc=uv*vec2(60.,40.);float k=h(floor(cc));
float city=land*(1.-cl)*step(.9,k)*smoothstep(.4,0.,length(fract(cc)-.5));
float day=smoothstep(-.05,.12,lam);
gr=mix(sf*.025+vec3(1.,.72,.38)*city*.8,sf*(.12+.88*max(lam,0.)),day);
gr+=air*exp(min(hg,0.)/.01)*(.2+.8*smoothstep(-.2,.6,dot(normalize(nx),sd)))*.75;
gr+=u_c*exp(-abs(lam)/.04)*.12;}
vec3 col=mix(gr,sky,smoothstep(-px,px,hg));
vec2 sp=c+sd*(R+.003);float sdist=length(p-sp);
col+=u_c*.55*exp(-sdist/.06)+vec3(1.)*exp(-sdist/.01)*.9;
col+=u_c*.18*exp(-abs(p.y-sp.y)/.004)*exp(-abs(p.x-sp.x)/.22);
gl_FragColor=vec4(col,1.);}`;

export const SCENES: Record<string, GenScene> = {
  flow: { frag: FLOW, res: 0.25, max: 420, fps: 10, b: '#2b6cb0', c: '#9f7aea' },
  lava: { frag: LAVA, res: 0.33, max: 560, fps: 10, b: '#ff5e3a', c: '#ff2a68' },
  waves: { frag: WAVES, res: 0.5, max: 900, fps: 12, b: '#1e6091', c: '#52b69a' },
  contours: { frag: CONTOURS, res: 0.6, max: 1100, fps: 6, b: '#718096', c: '#d69e2e' },
  starfield: { frag: STARS, res: 0.5, max: 1100, fps: 10, b: '#1b2a4a', c: '#7f5af0' },
  bokeh: { frag: BOKEH, res: 0.33, max: 560, fps: 10, b: '#f6ad55', c: '#ed64a6' },
  nebula: { frag: NEBULA, res: 0.4, max: 900, fps: 8, b: '#3b3592', c: '#c8467e' },
  planet: { frag: PLANET, res: 0.5, max: 1000, fps: 8, b: '#0e3a66', c: '#ffb46b' },
};
