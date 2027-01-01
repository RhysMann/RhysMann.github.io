import { HALF, PX, FHALF, FPX, DET_TILE, TREE_CELL } from './world.js?v=67';
import { TREELINE, GROUND } from './places.js?v=67';
const f = v => Number(v).toFixed(6);

// ---------- shared by every surface ----------
export const COMMON = /* glsl */`${GROUND}
#define PI 3.14159265
uniform highp sampler2D uH, uHF; uniform sampler2D uDet, uNoise, uMask, uBase, uBaseF, uShade, uSky;
uniform vec3 uSun, uSunCol, uAmb, uBounce, uCam; uniform float uTime, uHazeK, uCloudShadow, uStorm;
float bilH(highp sampler2D t, vec2 p, float n){ p=clamp(p,vec2(0.),vec2(n-1.001)); ivec2 i=ivec2(p); vec2 a=p-vec2(i);
  return mix(mix(texelFetch(t,i,0).r,texelFetch(t,i+ivec2(1,0),0).r,a.x),mix(texelFetch(t,i+ivec2(0,1),0).r,texelFetch(t,i+ivec2(1,1),0).r,a.x),a.y); }
vec2 uvI(vec2 p){ return (p+${f(HALF)})/${f(2 * HALF)}; }
vec2 fold(vec2 p){ return abs(mod(p-31900.,127600.)-63800.)-31900.; } // past the edge of the outer map the ranges carry on, mirrored
vec2 uvF(vec2 p){ return (fold(p)+${f(FHALF)})/${f(2 * FHALF)}; }
float farW(vec2 p){ return smoothstep(${f(HALF - 420)},${f(HALF - 20)},max(abs(p.x),abs(p.y))); }
float baseH(vec2 p){ float w=farW(p); float h=0.;
  if(w<1.) h=bilH(uH,(p+${f(HALF)})/${f(PX)}-.5,2048.);
  if(w>0.) h=mix(h,bilH(uHF,(fold(p)+${f(FHALF)})/${f(FPX)}-.5,1024.),w); return h; }
float terrainH(vec2 p,float lod){ float h=baseH(p); float w=farW(p); if(w>=1.) return h;
  float r=textureLod(uBase,uvI(p),0.).z; vec2 d=textureLod(uDet,p/${f(DET_TILE)},lod).rg-.5;
  return h+(d.x*12.*r+d.y*2.*(1.-r))*(1.-w); }
// sky look-up (non-linear in elevation so the horizon gets the texels)
vec3 skyL(vec3 d){ float e=asin(clamp(d.y,-1.,1.))/(PI*.5); return textureLod(uSky,vec2(atan(d.z,d.x)/(2.*PI)+.5,.5+.5*sign(e)*sqrt(abs(e))),0.).rgb; }
// aerial perspective: analytic optical depth through exponential Rayleigh + haze layers
vec3 air(vec3 c, vec3 P){
  vec3 v=P-uCam; float d=length(v); v/=d; float dy=v.y; dy=abs(dy)<1e-3?1e-3:dy;
  float r=exp(-uCam.y/8000.)*8000./dy*(1.-exp(-d*dy/8000.));
  float hz=750.; float m=exp(-max(uCam.y-550.,-300.)/hz)*hz/dy*(1.-exp(-clamp(d*dy/hz,-60.,60.)));
  vec3 od=vec3(5.8,13.5,33.1)*1.15e-6*r+vec3(1.0,1.04,1.1)*uHazeK*min(m,1e6);
  vec3 T=exp(-od); vec3 s=skyL(normalize(vec3(v.x,max(v.y,.035),v.z)));
  return c*T+s*(1.-T); }
float cloudShade(vec3 P){ vec2 q=(P.xz+uSun.xz/max(uSun.y,.1)*(3000.-P.y))/9000.+uTime*.0012;
  float n=textureLod(uNoise,q,0.).r*.6+textureLod(uNoise,q*2.7,0.).g*.4; return 1.-uCloudShadow*smoothstep(.5,.66,n); }
// terrain sun shadow: rel = height above ground
float bigShadow(vec2 p,float rel){ if(max(abs(p.x),abs(p.y))>${f(HALF - 30)}) return 1.; vec2 s=textureLod(uShade,uvI(p),0.).rg; float w=2.+s.g*.012; return 1.-smoothstep(-w,w,s.r-rel); }
`;
export const WEATHER = /* glsl */`
// what weather does to limestone: black algae running down from ledges, rust, pale fresh breaks, beds of different stone
vec3 weather(vec3 c,float a,float y,float h){ vec2 q=vec2(a,y); float bed=texture2D(uNoise,vec2(.37,y/310.+texture2D(uNoise,q/900.).r*.10)).g; float ink=smoothstep(.52,.68,texture2D(uNoise,vec2(a/46.,y/620.)).r+.10*(texture2D(uNoise,q/vec2(9.,130.)).b-.5)); float rust=smoothstep(.55,.72,texture2D(uNoise,vec2(a/120.+.4,y/260.)).b),fresh=smoothstep(.60,.70,texture2D(uNoise,q/70.+.17).g);
  float l=dot(c,vec3(.3,.6,.1)); c*=mix(.78,1.22,smoothstep(.35,.65,bed)); c=mix(c,l*vec3(1.42,1.00,.62),rust*.55*(.5+h)); c=mix(c,l*vec3(1.30,1.27,1.20)+.02,fresh*.6); return mix(c,c*vec3(.34,.36,.40),ink*.75); }
`;
export const NEARSHADOW = /* glsl */`
uniform highp sampler2D uSM; uniform mat4 uSMat; uniform float uSMOn;
float nearShadow(vec3 P){ if(uSMOn<.5) return 1.; vec3 q=(uSMat*vec4(P,1.)).xyz*.5+.5; vec2 e=abs(q.xy-.5); float ed=max(e.x,e.y); if(ed>.49||q.z>1.) return 1.;
  float s=0.; for(int i=0;i<9;i++){ vec2 o=vec2(float(i%3)-1.,float(i/3)-1.)*1.1/2048.; s+=step(q.z-.0009,textureLod(uSM,q.xy+o,0.).r); }
  return mix(s/9.,1.,smoothstep(.4,.49,ed)); }
`;
const TREEPLACE = /* glsl */`
uvec3 h3(ivec2 c){ uint h=uint(c.x)*374761393u+uint(c.y)*668265263u; h=(h^(h>>13))*1274126177u; h^=h>>16; return uvec3(h&1023u,(h>>10)&1023u,(h>>20)&1023u); }
`;

// ---------- full-screen helpers ----------
export const FSV = /* glsl */`varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;

export const BAKE_BASE = /* glsl */`
varying vec2 vUv; uniform highp sampler2D uT; uniform float uPx,uN; uniform float uAO;
float H(ivec2 i){ return texelFetch(uT,clamp(i,ivec2(0),ivec2(int(uN)-1)),0).r; }
void main(){ ivec2 i=ivec2(vUv*uN); vec2 g=vec2(H(i+ivec2(1,0))-H(i-ivec2(1,0)),H(i+ivec2(0,1))-H(i-ivec2(0,1)))/(2.*uPx);
  float h=H(i), ao=0.; for(int k=0;k<8;k++){ float a=float(k)*.7854+.3; vec2 d=vec2(cos(a),sin(a)); float m=0.; float r=uAO; for(int s=0;s<6;s++){ m=max(m,(H(i+ivec2(d*r))-h)/(length(floor(d*r))*uPx)); r*=1.9; } ao+=1.-m/sqrt(1.+m*m); }
  vec3 n=normalize(vec3(-g.x,1.,-g.y)); gl_FragColor=vec4(n.x,n.z,smoothstep(.62,1.15,length(g)),pow(ao/8.,1.25)); }`;

export const BAKE_SHADE = COMMON + /* glsl */`
varying vec2 vUv; void main(){ vec2 p=vUv*${f(2 * HALF)}-${f(HALF)}; float h0=baseH(p); vec2 d=normalize(uSun.xz); float te=uSun.y/length(uSun.xz);
  float m=-1e3,tm=0.,t=11.; for(int i=0;i<110;i++){ float v=baseH(p+d*t)-t*te-h0; if(v>m){m=v;tm=t;} t*=1.063; if(t*te>3300.) break; }
  gl_FragColor=vec4(m,tm,0.,1.); }`;

export const SKYLUT = /* glsl */`
varying vec2 vUv; uniform vec3 uSun; uniform float uE,uTurb,uGrey; const float PI=3.14159265,RG=6360e3,RA=6440e3;
float ray(vec3 o,vec3 d,float R){ float b=dot(o,d),c=dot(o,o)-R*R,q=b*b-c; return q<0.?-1.:-b+sqrt(q); }
vec3 dens(float h){ return vec3(exp(-h/8000.),exp(-h/1200.),max(0.,1.-abs(h-25e3)/15e3)); }
const vec3 bR=vec3(5.802,13.558,33.1)*1e-6,bO=vec3(.65,1.881,.085)*1e-6;
vec3 ext(vec3 o){ return exp(-(bR*o.x+vec3(4.4e-6*uTurb)*o.y+bO*o.z)); }
void main(){ float e=(vUv.y*2.-1.); e=sign(e)*e*e*PI*.5; float a=(vUv.x-.5)*2.*PI; vec3 d=vec3(cos(e)*cos(a),sin(e),cos(e)*sin(a));
  vec3 dd=normalize(vec3(d.x,max(d.y,-.01),d.z)); vec3 o=vec3(0.,RG+2200.,0.); float L=ray(o,dd,RA); float g0=dot(o,dd); float cg=dot(o,o)-RG*RG; float q=g0*g0-cg; if(q>0.&&-g0-sqrt(q)>0.) L=-g0-sqrt(q);
  float mu=dot(dd,uSun); vec3 od=vec3(0.),S=vec3(0.),MS=vec3(0.); float t0=0.; float g=.78;
  float pR=3./(16.*PI)*(1.+mu*mu), pM=3./(8.*PI)*((1.-g*g)*(1.+mu*mu))/((2.+g*g)*pow(1.+g*g-2.*g*mu,1.5));
  for(int i=0;i<32;i++){ float t1=L*pow(float(i+1)/32.,2.); float dt=t1-t0; vec3 p=o+dd*(t0+dt*.5); t0=t1; float h=length(p)-RG; vec3 dn=dens(h); od+=dn*dt;
    float ls=ray(p,uSun,RA)/8.; vec3 ol=vec3(0.); bool blk=false; for(int j=0;j<8;j++){ vec3 q2=p+uSun*(float(j)+.5)*ls; float hh=length(q2)-RG; if(hh<-2000.) blk=true; ol+=dens(max(hh,0.))*ls; }
    vec3 T=ext(od); vec3 sc=T*(blk?vec3(0.):ext(ol)); S+=sc*(bR*dn.x*pR+vec3(4e-6*uTurb)*dn.y*pM)*dt; MS+=T*ext(ol*.55)*(bR*dn.x+vec3(4e-6*uTurb)*dn.y)*dt*.022*smoothstep(-.12,.12,uSun.y); }
  vec3 c=uE*(S+MS); if(uGrey>0.) c=vec3(.46,.55,.64)*mix(1.15,.42,smoothstep(0.,.7,d.y))*uGrey; if(d.y<0.) c*=mix(1.,.55,smoothstep(0.,.5,-d.y)); gl_FragColor=vec4(c,1.); }`;

// ---------- sky dome ----------
export const SKY_V = /* glsl */`varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }`;
export const SKY_F = COMMON + /* glsl */`varying vec3 vD; uniform sampler2D uSkyT; uniform vec4 uSkyA; uniform vec3 uSkyK,uSkyLo,uSkyHi; uniform float uClear,uSeed; uniform vec4 uBolt; // where the lightning stands, how bright it is now
float h1d(float x){ return fract(sin(x*127.1)*43758.5453)-.5; }
float kink(float x,float s){ float i=floor(x); return mix(h1d(i+s),h1d(i+1.+s),x-i); }
float path(float y,float s){ return kink(y*9.,s)*.15+kink(y*31.,s+4.)*.050+kink(y*96.,s+9.)*.014; }
vec3 stormSky(vec3 d){ float A=dot(uAmb,vec3(.3,.6,.1)),y=max(d.y,.0); vec2 p=d.xz/(y+.13)*.055; float t=uTime*.0016;
  float a=texture2D(uNoise,p*.8+vec2(t,t*.4)).r; vec2 w=vec2(a-.5,texture2D(uNoise,p*.8+.37-t).g-.5); float b=texture2D(uNoise,p*1.9+w*.15+vec2(t*1.7,0.)).r,e=texture2D(uNoise,p*4.7+w*.22-vec2(0.,t*2.)).g,f=texture2D(uNoise,p*11.+w*.3+vec2(t*3.,t)).b;
  float n=a*.42+b*.32+e*.17+f*.09,lit=smoothstep(.36,.66,n),edge=smoothstep(.10,.0,abs(n-.5))*.5;
  vec3 c=mix(vec3(.075,.095,.125),vec3(.50,.58,.66),lit*lit)+vec3(.10,.12,.14)*edge*lit; c*=mix(1.,.62,smoothstep(.15,.8,y)); // torn, heavy bellies
  float rainy=smoothstep(.40,.62,textureLod(uNoise,vec2(d.x*.31+t*2.,d.z*.31),0.).r); vec3 low=mix(vec3(.92,1.02,.94),vec3(.20,.25,.31),rainy); c=mix(c,low,exp(-y*11.)*.85); /* a pale slot under the cloud, and curtains of rain hanging in it */
  c*=A*.55; if(uBolt.w>.001){ vec2 q=vec2(atan(d.x,-d.z)-atan(uBolt.x,-uBolt.z),d.y); q.x-=6.28318*floor(q.x/6.28318+.5); float g=exp(-(q.x*q.x*2.6+(q.y-.30)*(q.y-.30)*7.)); c+=vec3(.62,.74,1.)*A*uBolt.w*g*(.25+2.2*lit);
    float o=q.x-path(q.y,uSeed),wd=.0022+.0022*q.y; float l=smoothstep(wd*1.8,wd*.4,abs(o))*step(q.y,.42)+exp(-abs(o)*45.)*.10*smoothstep(.46,.3,q.y); float o2=q.x-path(.24,uSeed)-(.24-q.y)*.75-path(q.y*1.4,uSeed+.31)*.5+path(.24*1.4,uSeed+.31)*.5; l+=smoothstep(wd*1.1,wd*.2,abs(o2))*.55*step(q.y,.24)*smoothstep(.02,.10,q.y); c+=vec3(.80,.88,1.)*l*A*uBolt.w*60.; }
  return c; }
vec3 photo(vec3 d,float turn,float lift){ float el=asin(clamp(d.y,-1.,1.)),e2=el<uSkyA.y?el*uSkyA.z/uSkyA.y:1.5708-(1.5708-el)*(1.5708-uSkyA.z)/(1.5708-uSkyA.y); e2+=lift; vec2 u=vec2(.5+(atan(d.x,-d.z)-uSkyA.x+turn)/6.28318,(1.5708-e2)/1.5708*.9624); vec3 c=textureLod(uSkyT,u,0.).rgb; float m=max(c.r,max(c.g,c.b)),t=min(m*m,.985); return c/max(m,1e-3)*4.*t/(1.-t); }
void main(){ vec3 d=normalize(vD); vec3 h=skyL(d); float mu=dot(d,uSun); vec3 c=h; if(d.y>-.03){ vec3 p=photo(d,0.,0.); /* the photograph's big overhead clouds once more, lower down and nearer, over the gaps */ if(uSkyA.w>0.){ vec3 q=photo(d,2.35,uSkyA.w*(1.-smoothstep(.1,.9,d.y))); float k=smoothstep(.56,.80,q.r/max(q.b,1e-3))*smoothstep(.02,.10,d.y)*smoothstep(.75,.5,d.y)*smoothstep(.93,.80,mu); p=mix(p,q,k); } p*=uSkyK; c=mix(h,p,smoothstep(-.01,.26,d.y)); }
  c*=mix(uSkyLo,uSkyHi,smoothstep(.02,.62,d.y-.22*max(mu,0.))); // evening colours: warm low and round the sun, deep overhead
  if(uStorm>.5){ gl_FragColor=vec4(min(stormSky(d),vec3(300.)),1.); return; }
  float disc=smoothstep(.99994,.99998,mu); c+=uSunCol*(disc*60.*uClear+pow(max(mu,0.),1800.)*3.*uClear)*smoothstep(-.02,.01,d.y);
  gl_FragColor=vec4(min(c,vec3(300.)),1.); }`;

// ---------- terrain ----------
export const TERR_V = COMMON + /* glsl */`
uniform float uS,uLv; uniform vec2 uC; varying vec3 vP; varying float vRel;
void main(){ vec2 g=position.xy; vec2 p=(g+uC)*uS; vec2 q=abs(p-uCam.xz)/(uS*80.); float m=smoothstep(.66,.87,max(q.x,q.y));
  vec2 id=g+uC; vec2 odd=mod(id,2.); p-=odd*uS*m; float lod=max(2.,uLv+m+2.);
  float h=terrainH(p,lod); vP=vec3(p.x,h,p.y); vRel=0.; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
export const TERR_F = COMMON + WEATHER + NEARSHADOW + /* glsl */`uniform vec3 uMouth[2]; float iced(vec2 p){ float d=min(distance(p,uMouth[0].xy)+1e5*(1.-uMouth[0].z),distance(p,uMouth[1].xy)+1e5*(1.-uMouth[1].z)); return smoothstep(340.,150.,d); } // plastered with snow round the way into the ice
uniform vec3 uBack; uniform float uDim;
uniform sampler2D uSat,uSatF,uSnow; uniform highp sampler2DArray uMD,uMN,uKD,uKN; uniform float uSnowLine,uHi,uCan; varying vec3 vP;
vec3 dX,dY; // screen-space derivatives of world position, so scans can be sampled inside branches
struct M { vec3 c; vec2 n; float h; }; float wild(vec2 p){ return smoothstep(.47,.66,textureLod(uNoise,p/118.,0.).r*.55+textureLod(uNoise,p/31.+.3,0.).g*.45); } /* sun-dried grass and needles, in patches */
M sampleM(float l,vec2 u,vec2 gx,vec2 gy){ M m; m.c=textureGrad(uMD,vec3(u,l),gx,gy).rgb; vec3 n=textureGrad(uMN,vec3(u,l),gx,gy).rgb; m.n=n.xy*2.-1.; m.h=n.z-.5; return m; }
// ground projection; every scan is laid down twice, rotated, and mixed by noise to hide repetition
M ground(float l,vec3 P,float s,float k){ mat2 R=mat2(.8,.6,-.6,.8);
#ifdef LITE
  // phones: one of the two layings wherever the noise has all but decided, both only along the seam
  float t0=smoothstep(-.09,.09,k); if(t0<.03) return sampleM(l,P.xz*s,dX.xz*s,dY.xz*s); if(t0>.97){ M m=sampleM(l,R*P.xz*s*.73+.37,R*dX.xz*s*.73,R*dY.xz*s*.73); m.n=m.n*R; return m; }
#endif
  M a=sampleM(l,P.xz*s,dX.xz*s,dY.xz*s),b=sampleM(l,R*P.xz*s*.73+.37,R*dX.xz*s*.73,R*dY.xz*s*.73); b.n=b.n*R; float t=smoothstep(-.12,.12,k+(b.h-a.h)*.5); a.c=mix(a.c,b.c,t); a.n=mix(a.n,b.n,t); a.h=mix(a.h,b.h,t); return a; }
struct C { vec3 c,n; float h; };
M sampleK(float l,vec2 u,vec2 gx,vec2 gy){ M m; vec3 c=textureGrad(uKD,vec3(u,l),gx,gy).rgb; m.c=c*c; vec3 n=textureGrad(uKN,vec3(u,l),gx,gy).rgb; m.n=n.xy*2.-1.; m.h=n.z-.5; return m; }
C cliff(float l,vec3 P,vec3 N,float s,vec2 o){ vec3 w3=pow(abs(N),vec3(5.)); w3.y*=.8; w3/=w3.x+w3.y+w3.z+1e-5;
#ifdef LITE
  w3=max(w3-.17,0.); w3/=w3.x+w3.y+w3.z+1e-5;
#endif
  vec2 w=w3.xz; C r; r.c=vec3(0.); r.n=vec3(0.); r.h=0.;
  if(w.x>.03){ M m=sampleK(l,vec2(P.z,-P.y)*s+o,vec2(dX.z,-dX.y)*s,vec2(dY.z,-dY.y)*s); r.c+=m.c*w.x; r.n+=vec3(0.,m.n.y,m.n.x)*w.x; r.h+=m.h*w.x; }
  if(w.y>.03){ M m=sampleK(l,vec2(P.x,-P.y)*s+o+.41,vec2(dX.x,-dX.y)*s,vec2(dY.x,-dY.y)*s); r.c+=m.c*w.y; r.n+=vec3(m.n.x,m.n.y,0.)*w.y; r.h+=m.h*w.y; }
  if(w3.y>.03){ M m=sampleK(l,P.xz*s+o+.23,dX.xz*s,dY.xz*s); r.c+=m.c*w3.y; r.n+=vec3(m.n.x,0.,-m.n.y)*w3.y; r.h+=m.h*w3.y; } return r; }
void main(){ vec3 P=vP; dX=dFdx(P); dY=dFdy(P); float D=length(P-uCam); vec3 V=(uCam-P)/D; float fw=farW(P.xz);
  vec4 b=mix(texture2D(uBase,uvI(P.xz)),texture2D(uBaseF,uvF(P.xz)),fw);
  vec3 N=vec3(b.x,sqrt(max(1.-b.x*b.x-b.y*b.y,.01)),b.y); float ao=b.a, rk=b.z;
  vec3 sat=mix(texture2D(uSat,uvI(P.xz)).rgb,texture2D(uSatF,uvF(P.xz)).rgb,fw); float lum=dot(sat,vec3(.3,.55,.15));
  vec3 mk=texture2D(uMask,uvI(P.xz)).rgb;
  if(fw>0.){ vec3 mf=vec3(smoothstep(.3,.5,lum)*mix(1.,smoothstep(SNOWH-500.,SNOWH+200.,P.y),TOUR),0.,smoothstep(.02,-.02,sat.g-sat.r)); mk=mix(mk,mf,fw); }
  float water=fw>.99?smoothstep(1.25,1.6,sat.b/(sat.r+.004))*smoothstep(.9994,.9999,N.y)*step(lum,.12):0.;
  vec4 mac=textureLod(uNoise,P.xz/900.,0.); vec4 mac2=texture2D(uNoise,P.xz/170.); float k1=mac2.r-.5, k2=mac.g-.5; float near=1.-smoothstep(70.,260.,D);
  float r=smoothstep(.22,.62,rk+(mac2.g-.5)*.35);
  vec3 alb=vec3(0.),Nn=N; float hh=0.; vec3 big=vec3(0.); float bh=0.;
#ifdef LITE
  r=clamp((r-.24)/.52,0.,1.); // on a phone a slope is one material wherever it can be: the steeper courses would otherwise mix three everywhere
#endif
  float fo=smoothstep(.25,.6,mk.g)*(1.-r);
  // --- open ground: meadow, alpine rock garden, scree, chosen by satellite greenness, slope and altitude
  if(r<.99&&fo<.985){ float bare=smoothstep(.35,.75,mk.b+k1*.5); float high=smoothstep(.16,.50,1.-N.y+(P.y-1900.)/3200.+k1*.45+k2*.4); high=max(high,smoothstep(.52,.66,mac2.b*.7+mac.b*.3+.5*(1.-N.y))*.9*TOUR);
#ifdef FIRS
    { float al=smoothstep(2480.,2120.,P.y+k1*260.+k2*200.)*(1.-.8*TOUR); bare*=1.-.88*al*smoothstep(-.22,.02,k1); high*=1.-.85*al; sat=mix(sat,vec3(.052,.080,.024)*(.8+.5*mac2.b),al*.62); } // alpine pasture below the snow, with scree showing through here and there
#endif
    M g; g.c=vec3(0.); g.n=vec2(0.); g.h=0.; float wg=(1.-bare)*(1.-high),wa=(1.-bare)*high,ws=bare;
#ifdef LITE
    { vec3 q=max(vec3(wg,wa,ws)-.27,0.); q/=q.x+q.y+q.z+1e-5; wg=q.x; wa=q.y; ws=q.z; }
#endif
    if(wg>.02){ M m=ground(4.,P,1./38.,k1); if(near>.01){ M f=ground(0.,P,1./15.,k2); float cl=1.-smoothstep(45.,130.,D); if(cl>.01){ M e=ground(1.,P,1./2.3,k1); 
#ifdef FIRS
    f.c*=mix(1.,clamp(dot(e.c,vec3(.3,.6,.1))/.202,.35,2.2),cl*.75);
#else
    f.c*=mix(vec3(1.),clamp(e.c/vec3(.107,.107,.059),.35,2.6),cl*.75);
#endif
     f.n+=e.n*cl*.9; f.h+=e.h*cl*.5; } m.c=mix(m.c,f.c*vec3(.72,.82,.59),near); m.n=mix(m.n,f.n,near); m.h=mix(m.h,f.h,near); } g.c+=m.c*wg; g.n+=m.n*wg; g.h+=m.h*wg; }
    if(wa>.02){ M m=ground(3.,P,1./62.,k1); if(near>.01){ M f=ground(3.,P,1./15.,k2); m.c*=mix(vec3(1.),f.c/vec3(.115,.12,.065),near*.6); m.n+=f.n*near*.8; } g.c+=m.c*wa; g.n+=m.n*wa; g.h+=m.h*wa; }
    if(ws>.02){ M m=ground(2.,P,1./54.,k1); if(near>.01){ M f=ground(2.,P,1./13.,k2); m.c*=mix(vec3(1.),f.c/vec3(.2,.195,.165),near*.6); m.n+=f.n*near*.8; } g.c+=m.c*ws; g.n+=m.n*ws; g.h+=m.h*ws; }
    vec3 tgt=vec3(.075,.105,.030)*wg+vec3(.115,.12,.065)*wa+vec3(.2,.195,.165)*ws; g.c*=mix(vec3(1.),clamp(sat*1.5/tgt,.35,2.2),.62*(1.-near*wg)); g.c=mix(g.c,g.c*clamp(lum*12.,.75,1.3),near*wg*.6); { float gl=dot(g.c,vec3(.3,.6,.1)); g.c=mix(vec3(gl)*vec3(1.16,1.,.66),g.c,mix(.55,.92,near)); }
#ifdef FIRS
    { float a2=smoothstep(3200.,2650.,P.y+k1*300.+k2*260.)*(1.-wg*smoothstep(2080.,1820.,P.y)); float gl=dot(g.c,vec3(.3,.6,.1)),l2=gl/(1.+gl*8.)*1.08; vec3 heath=mix(vec3(.84,1.13,.36),vec3(1.40,.90,.44),smoothstep(.50,.66,mac2.b+k2*.3)*.75); vec3 stone=vec3(1.05,1.,.90); float st=ws*smoothstep(.02,.30,-k1+g.h*.5); g.c=mix(g.c,l2*mix(heath,stone,st),a2*.88); g.c=mix(g.c,vec3(l2)*vec3(1.05,1.,.91),(1.-a2)*(1.-wg)*.7); } // low heath, bilberry and turf between the stones, not bleached gravel
#endif
    alb=soil(g.c); { float wl=wild(P.xz)*(1.-high)*(1.-.9*smoothstep(1900.,2500.,P.y)*(1.-TOUR)),l=dot(alb,vec3(.3,.6,.1)); vec3 dry=l*mix(vec3(1.62,1.08,.50),vec3(1.50,.94,.56),mac2.g)*(1.+g.h*.5); float cl=1.-smoothstep(70.,190.,D); if(wl*cl>.02){ M e=ground(1.,P,1./3.1,k2); vec3 q=soil(e.c); q=mix(vec3(dot(q,vec3(.3,.6,.1))),q,.62)*vec3(.92,.74,.55)*clamp(.75+e.h*1.9,.25,1.6)*.85; dry=mix(dry,q,cl); g.h=mix(g.h,e.h,wl*cl); g.n=mix(g.n,e.n*1.5,wl*cl); } /* needles, twigs and dead leaves */ alb=mix(alb,dry,wl*.92); } alb=mix(alb,sat*1.3*clamp(1.+g.h*2.2,.35,1.9)*mix(vec3(1.),vec3(1.10,.93,.76),ARID),TOUR*.8*(1.-near)*(1.-.35*ARID)); hh=g.h; Nn=normalize(N+vec3(g.n.x,0.,-g.n.y)*1.05); }
  // --- cliffs: scanned limestone at three scales
  if(r>.01){ vec2 o=vec2(mac.b,mac.r)*.05; float pk=smoothstep(.55,.63,textureLod(uNoise,vec2(P.x+P.z,P.y*.7)/150.,0.).r); C m,m1; if(pk<.99) m=cliff(0.,P,N,1./52.,o); if(pk>.01){ m1=cliff(1.,P,N,1./52.,o+.3); if(pk<.99){ float t=clamp(pk+(m1.h-m.h)*pk*(1.-pk)*8.,0.,1.); m.c=mix(m.c,m1.c,t); m.n=mix(m.n,m1.n,t); m.h=mix(m.h,m1.h,t); } else m=m1; } C q=cliff(0.,P,N,1./460.,o.yx+.2); vec3 c=m.c*mix(vec3(1.),clamp(q.c/.33,.5,1.6),.75); vec3 n=m.n*1.25+q.n*1.5; float h=m.h*.6+q.h*.6;
    float nr=1.-smoothstep(45.,150.,D); if(nr>.01){ C f=cliff(step(.5,pk),P,N,1./13.3,o); float lc=dot(c,vec3(.3,.59,.11))/.33; c=mix(c,f.c*mix(1.,clamp(lc,.6,1.4),.6),nr); n=mix(n,f.n*1.1+m.n*.6+q.n*1.2,nr); h=mix(h,f.h,nr); }
    float st=textureLod(uNoise,vec2(P.y/310.+mac.r*.15,mac.g*.1),0.).r; c*=.72+st*.62; c=mix(c,c*vec3(1.08,.96,.82),smoothstep(.52,.7,mac2.g)*.5);
    float seep=smoothstep(.54,.72,textureLod(uNoise,vec2((P.x+P.z)/210.,P.y/1500.),0.).g); c*=1.-seep*.42; c=mix(c,c*clamp(sat/vec3(.17,.155,.14),.6,1.5),.35*(1.-smoothstep(.3,.5,lum)));
    c=weather(c,P.x*.8+P.z*.6,P.y,clamp(h+.5,0.,1.)); c*=.62*clamp(.72+h*1.5,.35,1.35); c=stone(c,P); { float cl=dot(c,vec3(.3,.6,.1)); c=mix(c,sat*clamp(cl/.105,.30,1.55)*mix(vec3(1.),vec3(1.12,.93,.72),ARID),TOUR*.55*smoothstep(150.,900.,D)); } vec3 cn=normalize(N+n*mix(1.05,.62,smoothstep(250.,2600.,D))); float t=clamp(r+(h-hh)*r*(1.-r)*4.,0.,1.); alb=mix(alb,c,t); Nn=normalize(mix(Nn,cn,t)); hh=mix(hh,h,t); }
  // --- forest floor / distant canopy
  float can=smoothstep(uCan*.75,uCan,D); if(fo>.01){ vec3 g2=texture2D(uNoise,P.xz/34.).rgb-.5; vec3 fl=vec3(.040,.036,.020)*(1.+hh);
#ifdef FIRS
    { float cl=1.-smoothstep(60.,170.,D); if(cl>.01){ M e=ground(1.,P,1./4.6,k1); float m2=smoothstep(-.16,.20,g2.r+k1*.6); e.c=mix(vec3(dot(e.c,vec3(.3,.6,.1))),e.c,.60); fl=mix(fl*1.6,e.c*mix(vec3(.60,.52,.44),vec3(.54,.74,.44),m2)*.70*clamp(.7+e.h*1.7,.3,1.4),cl); Nn=normalize(mix(Nn,normalize(N+vec3(e.n.x,0.,-e.n.y)*1.1),cl*fo)); hh=mix(hh,e.h,cl*fo); } }
#endif
    alb=mix(alb,mix(fl,vec3(.030,.040,.017)*(1.+g2.b*2.2+k1),can),fo*.94); Nn=normalize(Nn+vec3(g2.r,0.,g2.g)*fo*can*3.); }
  // --- snow: satellite snowfields plus fresh snow caught on ledges
  float line=uSnowLine+(mac.r-.5)*500.; float ledge=smoothstep(.02,.22,Nn.y-.66+(P.y-line)/3200.+hh*.35)*smoothstep(line-250.,line+350.,P.y)*smoothstep(.16,.42,N.y+hh*.30+(mac2.g-.5)*.22); // a wall sheds it: only its steps stay white
  float sn=max(smoothstep(.35,.60,mk.r+hh*.30)*smoothstep(.42,.62,N.y+hh*.2),ledge); { float q=iced(P.xz); if(q>0.) sn=max(sn,smoothstep(.0,.30,q*1.9-.55+Nn.y*.35+hh*.5+(mac.r-.5)*.8)); } sn=clamp(sn,0.,1.); vec3 Ns=N;
  if(sn>.01){ vec3 s2=texture2D(uSnow,P.zx/67.).rgb,s1=texture2D(uSnow,P.xz/19.).rgb; M m=ground(5.,P,1./5.5,k1); float sf=1.-smoothstep(120.,900.,D); vec2 n=(s2.xy*2.-1.)+(s1.xy*2.-1.)*sf*.7+m.n*near*.55; Ns=normalize(mix(N,Nn,.18)+vec3(n.x,0.,n.y)*.6);
    float ice=smoothstep(.42,.2,lum)*step(.3,mk.r); vec3 sc=mix(vec3(.84,.87,.90),vec3(.46,.58,.64),ice*.55)*(.96+.08*s2.z)*mix(1.,m.c.g/.89,near*.5); alb=mix(alb,sc,sn); Nn=normalize(mix(Nn,Ns,sn)); }
  alb*=1.-.36*uStorm*(1.-sn); // soaked
  // --- light
  float cs=cloudShade(P),sh=bigShadow(P.xz,0.)*cs; float ns=nearShadow(P+N*.25); float nl=max(dot(Nn,uSun),0.); nl*=smoothstep(-.02,.12,dot(N,uSun)+.05);
  float wrap=max((dot(Nn,uSun)+.25)/1.25,0.); vec3 sun=uSunCol*sh*ns;
  vec3 dif=sun*(mix(vec3(nl),vec3(wrap*.35+nl*.65)*vec3(1.,.985,.97),sn));
  float veg=(1.-r)*(1.-sn); float back=pow(max(dot(-V,uSun),0.),3.); dif+=sun*veg*back*vec3(.22,.26,.07)*(1.-fo);
  float cav=clamp(1.+hh*1.5*(1.-sn*.8),.4,1.25); vec3 amb=(uAmb*(Nn.y*.4+.6)+uBounce*(.6-.4*Nn.y)*(.35+mac.b*.2))*(ao/(1.-min(alb,vec3(.75))*(1.-ao)*1.15))*cav; amb+=uSunCol*vec3(1.,.90,.76)*(1.-ao)*.034*(.55+.45*cs)*(1.-.35*sn)*cav; /* light bounced between the walls */ amb*=1.-fo*(1.-can)*.45;
  vec3 c=alb*(dif*mix(1.,cav,.35)+amb);
  vec3 H=normalize(uSun+V); float nh=max(dot(Nn,H),0.); float fr=pow(1.-max(dot(Nn,V),0.),5.);
  c+=sun*nl*(pow(nh,18.)*.025*r+pow(nh,60.)*.30*sn+pow(nh,14.)*.05*sn)*(1.+fr*3.); c+=skyL(reflect(-V,Nn)*vec3(1.,.0,1.)+vec3(0.,.4,0.))*fr*(.04*r+.15*sn+.16*uStorm*(1.-sn))*ao;
  if(sn>.4&&D<140.&&uHi>.5){ vec2 gq=P.xz*9.; vec2 gi=floor(gq); vec3 rh=fract(sin(vec3(dot(gi,vec2(12.98,78.23)),dot(gi,vec2(39.3,11.1)),dot(gi,vec2(73.1,52.2))))*4375.5); vec3 gn=normalize(rh-.5+Nn*.6);
    float gl=pow(max(dot(gn,H),0.),90.)*smoothstep(.45,.1,length(fract(gq)-.5)); c+=sun*gl*6.*(1.-D/140.)*sn; }
  if(water>0.){ vec3 wn=normalize(vec3((mac2.r-.5)*.05,1.,(mac2.g-.5)*.05)); vec3 R=reflect(-V,wn); float F=.05+.95*pow(1.-max(dot(V,wn),0.),4.); vec3 wc=sat*(uAmb+uSunCol*.25)*.7+skyL(R)*F+uSunCol*pow(max(dot(R,uSun),0.),300.)*8.; c=mix(c,wc,water); }
  { float g=clamp((1.-uDim)/.3,0.,1.)*smoothstep(170.,90.,distance(P,uCam)); c=c*(1.-.95*g)+uBack*g; } // inside a detailed gorge, ground this close only shows through gaps in the rock
  gl_FragColor=vec4(air(c,P),1.); }`;

// ---------- conifers: relightable impostors of scanned firs (2 trees x 3 elevations x 8 azimuths) ----------
export const TREE_V = COMMON + TREEPLACE + /* glsl */`
attribute vec2 cell; uniform float uGrid,uR0,uR1,uAim; varying vec3 vP; varying float vF; varying vec4 vCell; varying vec2 vQ; varying vec3 vT; varying float vRel;
#ifdef DEPTH
uniform mat4 uSMat;
#endif
void main(){ vec2 cc=floor(uCam.xz/${f(TREE_CELL)}); vec2 c=uAim>.5?cc+cell:cell+uGrid*floor((cc-cell)/uGrid+.5); ivec2 ic=ivec2(c); vec3 a=vec3(h3(ic))/1023.; vec3 b=vec3(h3(ic+ivec2(7919,0)))/1023.;
  vec2 p=(c+.15+a.xy*.7)*${f(TREE_CELL)}; float d=distance(p,uCam.xz); gl_Position=vec4(2.,2.,2.,1.); vP=vec3(0.); vCell=vec4(0.); vQ=vec2(0.); vT=vec3(0.); vRel=0.; vF=1.;
  if(d<uR0||d>=uR1||max(abs(p.x),abs(p.y))>${f(HALF - 500)}) return;
  if(textureLod(uMask,uvI(p),0.).g<.25+a.z*.5) return; if(textureLod(uBase,uvI(p),0.).z>.75) return;
  float y=terrainH(p,2.); if(y>${f(TREELINE)}) return; float hh=(13.+15.*b.x)*(1.-.35*smoothstep(${f(TREELINE - 650)},${f(TREELINE)},y)); hh*=smoothstep(uR1,uR1*.9,d)*.999+.001;
  
#ifdef FIRS
  float var=step(.60,b.z);
#else
  float var=step(.80,b.z);
#endif
  float an=b.y*6.2832; vec3 ce=vec3(p.x,y-.35+hh*.5,p.y);
#ifdef DEPTH
  vec3 v=uSun;
#else
  vec3 v=normalize(uCam-ce);
#endif
  vec3 rt=normalize(vec3(v.z,0.,-v.x)+vec3(1e-5,0.,0.)); vec3 up=cross(v,rt); float el=degrees(asin(clamp(v.y,-1.,1.)))+(a.x-.5)*8.; float row=el<17.?0.:el<46.?1.:2.;
  float az=(atan(v.x,v.z)-an)/6.2832*8.; az=mod(az,8.); vCell=vec4(floor(az),mod(floor(az)+1.,8.),var*3.+row,fract(az)); vQ=position.xy*.5+.5; vT=vec3(cos(an),sin(an),b.z);
  float sw=(position.y+1.)*.006*hh*sin(uTime*1.7+p.x*.05+p.y*.07+a.x*3.); float wide=var<.5?1.12:1.; vP=ce+rt*(position.x*.3533*hh*wide+sw)+up*position.y*.53*hh; vRel=max(vP.y-y,0.); vF=uR0>1.?clamp((d-uR0)/12.,0.,1.):1.;
#ifdef DEPTH
  gl_Position=uSMat*vec4(vP,1.);
#else
  gl_Position=projectionMatrix*viewMatrix*vec4(vP+v*hh*.10,1.);
#endif
}`;
const FIR = /* glsl */`uniform sampler2D uFir,uFirN; varying vec4 vCell; varying vec2 vQ; varying vec3 vT;
vec2 firUV(){ float dz=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))); float col=dz<vCell.w?vCell.y:vCell.x; return vec2((floor(col+.5)+vQ.x)/8.,(floor(vCell.z+.5)+1.-vQ.y)/6.); }
`;
export const TREE_DEPTH_F = FIR + /* glsl */`void main(){ if(textureLod(uFir,firUV(),1.).a<.4) discard; gl_FragColor=vec4(1.); }`;
export const TREE_F = COMMON + NEARSHADOW + FIR + /* glsl */`varying vec3 vP; varying float vRel,vF;
void main(){ if(vF<1.&&vF<=fract(52.98*fract(dot(floor(gl_FragCoord.xy),vec2(.0671,.00584))))) discard; vec2 q=vQ*vec2(.125,-1./6.),gx=dFdx(q),gy=dFdy(q),u=firUV(); vec4 t=textureGrad(uFir,u,gx*.8,gy*.8); float mip=max(0.,log2(max(length(gx*vec2(2048.,2304.)),length(gy*vec2(2048.,2304.))))); float al=t.a*(1.+mip*.20);
#ifdef A2C
  al=clamp((al-.42)/max(fwidth(al),.08)+.5,0.,1.); if(al<.02) discard;
#else
  if(al<.42) discard; al=1.;
#endif
  vec3 V=normalize(uCam-vP); vec3 m=textureGrad(uFirN,u,gx,gy).rgb*2.-1.; vec3 N=normalize(vec3(m.x*vT.x+m.z*vT.y,m.y+.12,m.z*vT.x-m.x*vT.y)); float lu=dot(t.rgb,vec3(.3,.6,.1)); vec3 alb=mix(vec3(lu),t.rgb,.86)*clamp(pow(lu/.085,1.2),.15,2.4)*mix(vec3(.28,.36,.38),vec3(.42,.45,.38),vT.z);
#ifdef FIRS
  { float L=dot(t.rgb,vec3(.3,.6,.1)); alb=mix(vec3(L),t.rgb,.74)*mix(vec3(.70,1.00,.68),vec3(1.),step(t.g*1.18,t.r))*.26*clamp(pow(L/.10,.8),.35,1.7)*mix(vec3(.72,.94,.96),vec3(1.14,1.,.80),vT.z); }
#endif
 
  float sh=bigShadow(vP.xz,vRel)*cloudShade(vP)*nearShadow(vP+uSun*1.6); float nl=max(dot(N,uSun)*.8+.2,0.); float bk=pow(max(dot(-V,uSun),0.),4.); float low=smoothstep(-.1,.75,vQ.y);
  float ao=texture2D(uBase,uvI(vP.xz)).a*(.48+.52*low); vec3 c=alb*(uSunCol*sh*(nl*(.45+.55*low)+bk*.35*vec3(1.,1.1,.55))+uAmb*ao*(N.y*.4+.6)*1.75+uSunCol*ao*vec3(1.,.95,.7)*.022); gl_FragColor=vec4(air(c,vP),al); }`;

// ---------- conifers close by: whole 3D spruces (spruce.js), same lattice, same places ----------
export const SPRUCE_V = COMMON + /* glsl */`
attribute vec3 k; attribute vec4 at,ab; uniform float uR1; varying vec3 vP,vN,vK; varying vec2 vU; varying float vRel,vF,vTint; // at: place and height, ab: turn, tint, sway phase, distance
void main(){ float hh=at.w,ca=cos(ab.x),sa=sin(ab.x),ph=ab.z,s=k.z*hh; vec3 q=position*hh; 
#ifdef FIRS
  q.xz*=ab.y<.6?1.12:1.;
#else
  q.xz*=ab.y<.8?1.12:1.;
#endif
  q.x+=.012*hh*position.y*position.y*sin(uTime*1.7+ph); q.y+=s*(.020*sin(uTime*3.1+ph+position.y*40.+position.x*30.)+.010*sin(uTime*7.3+position.z*70.+ph));
  vP=vec3(at.x+q.x*ca+q.z*sa,at.y-.35+q.y,at.z+q.z*ca-q.x*sa); vN=vec3(normal.x*ca+normal.z*sa,normal.y,normal.z*ca-normal.x*sa); vK=vec3(k.xy,position.y); vU=uv; vRel=max(q.y,0.); vTint=ab.y; vF=1.-clamp((ab.w-uR1)/12.,0.,1.); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
export const SPRUCE_F = COMMON + NEARSHADOW + /* glsl */`uniform sampler2D uSp,uSpN,uBark; varying vec3 vP,vN,vK; varying vec2 vU; varying float vRel,vF,vTint;
void main(){ if(vF<1.&&vF<=1.-fract(52.98*fract(dot(floor(gl_FragCoord.xy),vec2(.0671,.00584))))) discard; bool wood=vK.x>.5; vec2 gx=dFdx(vU),gy=dFdy(vU); vec4 t=wood?vec4(textureGrad(uBark,vU,gx,gy).rgb*.8,1.):textureGrad(uSp,vU,gx*.7,gy*.7); float al=t.a;
  if(!wood){ float mip=max(0.,log2(max(length(gx*vec2(1024.,2048.)),length(gy*vec2(1024.,2048.)))*.7)); al*=1.+mip*.13;
#ifdef A2C
    al=clamp((al-.45)/max(fwidth(al),.08)+.5,0.,1.); if(al<.02) discard;
#else
    if(al<.45) discard; al=1.;
#endif
  }
  vec3 V=normalize(uCam-vP),N=normalize(vN); if(!wood){ vec3 m=textureGrad(uSpN,vU,gx,gy).rgb*2.-1.; vec3 T=normalize(cross(N,vec3(.3,.1,.9))); N=normalize(N+(T*m.x+cross(N,T)*m.y)*.75); }
  float lu=dot(t.rgb,vec3(.3,.6,.1)); vec3 alb=wood?t.rgb:mix(vec3(lu),t.rgb,.86)*clamp(pow(lu/.115,1.7),.12,2.6)*mix(vec3(.23,.31,.33),vec3(.35,.38,.33),vTint)*mix(.80,1.12,smoothstep(.3,1.,vK.y));
#ifdef FIRS
  { float L=dot(t.rgb,vec3(.3,.6,.1)),o=vK.y*vK.y; alb=wood?t.rgb*.75:mix(vec3(L),t.rgb,.74)*mix(vec3(.70,1.00,.68),vec3(1.),step(t.g*1.18,t.r))*.26*clamp(pow(L/.10,.8),.35,1.7)*mix(.30,1.12,o)*mix(vec3(.72,.94,.96),vec3(1.14,1.,.80),vTint); }
#endif
 
  float sh=bigShadow(vP.xz,vRel)*cloudShade(vP)*nearShadow(vP+uSun*.9+N*.25); float occ=vK.y,nl=max(dot(N,uSun)*.85+.15,0.); float bk=wood?0.:pow(max(dot(-V,uSun),0.),3.)*(.35+.65*occ);
  float ao=texture2D(uBase,uvI(vP.xz)).a; vec3 H=normalize(V+uSun); float sp=wood?0.:pow(max(dot(N,H),0.),18.)*.05*occ;
  vec3 c=alb*(uSunCol*sh*(nl*(.35+.65*occ)+bk*.8*vec3(1.05,1.15,.45))+uAmb*ao*occ*(N.y*.4+.6)*1.55+uSunCol*ao*occ*vec3(1.,.95,.7)*.022)+uSunCol*sh*sp*.5; gl_FragColor=vec4(air(c,vP),al); }`;

// ---------- lit meshes: flyer, chalets, props ----------
export const MESH_V = COMMON + /* glsl */`
attribute float mat; attribute float aAo; varying vec3 vP,vN,vL; varying float vM,vA,vId; uniform float uFlut,uSpread;
#ifdef FLY
attribute vec2 aL; attribute float aS; varying float vS;
#endif
#ifdef DEPTH
uniform mat4 uSMat;
#endif
void main(){ vec3 q=position,n=normal; mat4 M=modelMatrix; vId=0.;
#ifdef USE_INSTANCING
  M=modelMatrix*instanceMatrix; vId=fract(instanceMatrix[3].x*.37+instanceMatrix[3].z*.11);
#endif
#ifdef SUIT
  if(mat<.5){ float e=smoothstep(.25,.95,abs(q.x))+smoothstep(.55,.98,q.z)*.7; float f=sin(uTime*47.+q.x*9.+q.z*17.)*.6+sin(uTime*71.-q.x*21.+q.z*8.)*.4; q.y+=f*e*.004*uFlut; n.x+=f*e*.05*uFlut; n.z+=f*e*.06*uFlut; }
  q.y-=pow(abs(q.x),2.)*(.02-.12*uSpread); 
#endif
  vL=position; vM=mat;
#ifdef FLY
  vL=vec3(aL.x,position.y,aL.y); vS=aS;
#endif
 vA=aAo; vec4 w=M*vec4(q,1.); vP=w.xyz; vN=normalize(mat3(M)*n);
#ifdef DEPTH
  gl_Position=uSMat*w;
#else
  gl_Position=projectionMatrix*viewMatrix*w;
#ifdef FLY
  gl_Position.z=max(gl_Position.z,(-1.+1e-4*gl_Position.w)*gl_Position.w); // the boots come closer than the near plane
#endif
#endif
}`;
const BRDF = /* glsl */`
vec3 lit(vec3 alb,vec3 N,vec3 V,float ro,float f0,float sh,float ao){ float nl=max(dot(N,uSun),0.),nv=max(dot(N,V),.05); vec3 H=normalize(uSun+V); float nh=max(dot(N,H),0.); float a=ro*ro,a2=a*a; float d=a2/(PI*pow(nh*nh*(a2-1.)+1.,2.)); float k=a*.5; float g=1./((nl*(1.-k)+k)*(nv*(1.-k)+k)*4.); float F=f0+(1.-f0)*pow(1.-max(dot(H,V),0.),5.);
  vec3 R=reflect(-V,N); float Fv=f0+(max(1.-ro,f0)-f0)*pow(1.-nv,5.); vec3 env=mix(skyL(normalize(vec3(R.x,max(R.y,.02),R.z))),uAmb,ro); env=mix(uBounce*.6,env,smoothstep(-.3,.2,R.y));
  return alb*(uSunCol*sh*nl+(uAmb*(N.y*.5+.5)+uBounce*(.5-.5*N.y))*ao)+uSunCol*PI*sh*nl*min(d*g,30.)*F+env*Fv*ao; }
`;
export const SUIT_F = COMMON + NEARSHADOW + BRDF + /* glsl */`
// loose nylon: long soft creases pulled between the joints, p in metres
float crease(vec3 p){ vec3 q=p+.045*sin(p.yzx*vec3(11.,8.3,13.)+vec3(0.,1.7,.6))+.018*sin(p.zxy*vec3(27.,31.,23.)); float a=sin(q.y*34.+q.x*19.+2.1*sin(q.z*12.+q.x*7.)),b=sin(q.y*21.-q.x*31.+q.z*17.+1.4*sin(q.y*9.)),c=sin(q.y*77.+q.x*48.+q.z*39.+1.8*sin(q.x*17.)); float m=.5+.5*sin(q.x*9.+q.y*5.)*sin(q.y*7.+q.z*6.); a=1.-abs(a); b=1.-abs(b); return a*a*(.35+.65*m)+b*b*(1.-.6*m)*.8+c*.09; }
vec3 creaseN(vec3 N,vec3 p,float k){ float e=.004,h=crease(p); vec3 g=vec3(crease(p+vec3(e,0.,0.)),crease(p+vec3(0.,e,0.)),crease(p+vec3(0.,0.,e)))-h; g/=e; g-=N*dot(g,N); return normalize(N-g*k); }
#ifdef STAND
varying vec3 vO; varying float vH;
#endif
varying vec3 vP,vN,vL; varying float vM,vA;
#ifdef FLY
varying float vS; uniform float uDim,uLK,uLS,uGlow; uniform sampler2D uCloth; uniform vec3 uLP[6],uLR; // light measured in the air of the detailed gorge: right, left, up, down, ahead, behind; how much of it, sun, the course's right
// the draped cloth's own folds (tools/scans/flyer_cloth.py): bends the normal, returns how open the spot is
float drape(inout vec3 N,vec3 V,float k){ vec3 t=texture2D(uCloth,vec2(vL.x,vL.z)*.5+.5).rgb; vec2 g=(t.xy*2.-1.)*1.5*k; vec3 p1=dFdx(vP),p2=dFdy(vP); vec2 u1=dFdx(vL.xz),u2=dFdy(vL.xz); vec3 a=cross(p2,N),b=cross(N,p1); float D=dot(p1,a); vec3 X=a*u1.x+b*u2.x,Z=a*u1.y+b*u2.y; float iv=1./(abs(D)+1e-12)*sign(D); vec3 G=(X*g.x+Z*g.y)*iv; float l=length(G); G*=min(1.,1.6/max(l,1e-4)); N=normalize(N-G); return t.z; }
vec3 airL(vec3 n){ vec3 F=vec3(uLR.z,0.,-uLR.x); vec3 d=vec3(dot(n,uLR),n.y,dot(n,F)),q=d*d; return (d.x>0.?uLP[0]:uLP[1])*q.x+(d.y>0.?uLP[2]:uLP[3])*q.y+(d.z>0.?uLP[4]:uLP[5])*q.z; }
#endif
 uniform vec3 uC1,uC2,uC3; uniform float uRel,uGhost,uSheen;
// helmet and goggles (tools/scans/helmet.py). h: across, towards the face, towards the crown, in metres
vec3 gTint; float gMir=0.; uniform vec3 uH1,uH2,uHL; uniform vec2 uHK; // the helmet's shell, its second colour, the lens; how much of a mirror it is, and its pattern
float hbox(vec2 p,vec2 b,float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
vec3 weave(vec2 p,float k,inout vec3 N,vec3 V){ vec2 g=p*420.,i=floor(g); float a=mod(i.x+i.y,4.)<2.?1.:0.; vec2 f=fract(g)-.5; float fade=smoothstep(.55,.15,fwidth(g.x)+fwidth(g.y)); float s=pow(max(1.-abs((a>.5?f.x:f.y))*1.5,0.),1.5); return mix(vec3(.022),mix(vec3(.010),vec3(.050,.052,.058),s*(a>.5?1.:.62)),fade*k); }
void gear(float m,vec3 h,vec3 V,inout vec3 N,out vec3 alb,out float ro,out float f0){ float ax=abs(h.x),aa=fwidth(h.y)+fwidth(h.z)+fwidth(h.x)+.0003; vec2 sd=vec2(h.y,h.z); vec3 nz=texture2D(uNoise,h.xy*9.+h.z*5.).rgb-.5;
  if(m<1.5){ float q=h.z-.42*h.y-.10*ax; vec3 w=uH1; alb=w; float pt=uHK.y; if(pt<.5){
    alb=mix(alb,uC1,smoothstep(-aa,aa,q-.016)); alb=mix(alb,uC2,smoothstep(-aa,aa,q-.0215)*smoothstep(-aa,aa,.0315-q)); alb=mix(alb,uC3,smoothstep(-aa,aa,q-.036)*smoothstep(-aa,aa,.0395-q)); // the flash that sweeps up from the jaw
    alb=mix(alb,w,smoothstep(-aa,aa,q-.098+.25*max(ax-.034,0.))*smoothstep(-aa,aa,.118-q-.25*max(ax-.034,0.))); // a band over the back of the crown
    vec3 cf=weave(vec2(h.x,h.y),1.,N,V); float cw=.0345-.05*max(-h.y-.05,0.); alb=mix(cf,alb,smoothstep(-aa,aa,max(ax-cw,.035-h.z))); alb=mix(alb,uC2,smoothstep(-aa,aa,ax-cw)*smoothstep(-aa,aa,cw+.0028-ax)*step(.035,h.z)); }
    else if(pt<1.5) alb=mix(alb,uH2,smoothstep(-aa,aa,q+.030-.022*abs(sin(h.y*46.+ax*30.))-.35*max(ax-.05,0.))); // flames running back
    else if(pt<2.5) alb=mix(alb,uH2,smoothstep(-aa,aa,.0135-abs(ax-.026))*step(-.02,h.z)); // two stripes over the top
    else if(pt<3.5) alb=mix(alb,uH2,smoothstep(-aa*20.,aa*20.,sin(h.y*92.)*sin(h.z*92.+h.x*40.))*step(.0,h.z)); // checks
    else alb=mix(weave(vec2(h.x+h.y,h.z),1.,N,V)*1.4,uH2,smoothstep(-aa,aa,.0045-abs(q-.026)));
    float j=h.z+.0565; if(h.y>0.) alb=mix(weave(vec2(h.x+h.y,h.z),1.,N,V),alb,smoothstep(-aa,aa,j)); // carbon jaw
    float ep=hbox(vec2(h.y+.018+.25*(h.z+.02),h.z+.030),vec2(.046,.040),.017); if(ax>.06){ alb=mix(weave(sd,1.,N,V),alb,smoothstep(-aa,aa,ep)); vec2 cp=vec2(h.y+.020,h.z+.030); float bd=hbox(cp,vec2(.0175),.004),cr=min(hbox(cp,vec2(.0110,.0036),.0002),hbox(cp,vec2(.0036,.0110),.0002)); alb=mix(vec3(.42,.006,.010),alb,smoothstep(-aa,aa,bd)); alb=mix(vec3(.62),alb,smoothstep(-aa,aa,cr)); vec2 sc=vec2(abs(h.y+.026)-.034,abs(h.z+.030)-.028); float bo=length(sc)-.0030; alb=mix(vec3(.16),alb,smoothstep(-aa,aa,bo)); }
    float sc=texture2D(uNoise,vec2(h.y*3.+h.x*17.,h.z*21.)).b; alb*=1.+nz.x*.10; alb=mix(alb,alb*.75+.05,smoothstep(.72,.80,sc)*.35); ro=.17+.10*max(nz.y,0.)+.12*smoothstep(.70,.80,sc); f0=.055; if(uHK.x>0.){ float me=1.; if(h.y>0.) me*=smoothstep(-aa,aa,j); if(ax>.06) me*=smoothstep(-aa,aa,ep); gTint=mix(vec3(.02),alb*mix(vec3(1.45),vec3(2.3,1.45,.9),clamp((alb.r-alb.b)*1.6,0.,1.)),me); ro=mix(ro,.13,me); gMir=.86*me; alb*=1.-.9*me; } }
  else if(m<2.5){ alb=vec3(.010,.008,.012); ro=.05; f0=.06; float nv=max(dot(N,V),0.),k=clamp((h.z-.02)/.09+.5,0.,1.); vec3 hot=mix(uHL*vec3(1.,.57,.62),min(uHL*vec3(1.,1.77,1.5),vec3(1.)),k); gTint=mix(mix(vec3(.30,.16,1.0),hot,smoothstep(.10,.62,nv)),vec3(1.),pow(1.-nv,5.)); gMir=.80; if(ax>.115&&h.z>.06){ gTint=vec3(.35,.30,.6); gMir=.25; } }
  else if(m<8.5){ alb=weave(sd+h.x,.55,N,V)*.8; ro=.30+nz.x*.12; f0=.05; }
  else { vec2 r=abs(fract(vec2(h.z*560.,(h.y+h.x)*560.))-.5); float fd=smoothstep(3.,.9,distance(uCam,vP)),y=h.z-(.018-.16*max(-h.y-.02,0.)); alb=mix(vec3(.014),uC2,smoothstep(aa,-aa,abs(y)-.0085)); alb=mix(alb,uC3,smoothstep(aa,-aa,abs(abs(y)-.0125)-.0012)); float a=atan(h.x,-h.y)*.13; vec2 p=vec2(mod(a,.030)-.015,y); float ch=abs(p.x-abs(p.y)*.8+.002)-.0024; alb=mix(alb,vec3(.014),smoothstep(aa,-aa,max(ch,abs(y)-.0062))); alb*=1.-.35*fd*smoothstep(.25,.5,max(r.x,r.y)); ro=.78; f0=.03; } }
// what a mirror lens sees: sky, a jagged skyline, the ground
vec3 mirror(vec3 N,vec3 V,vec3 sky,vec3 gnd){ vec3 R=reflect(-V,N); float az=atan(R.x,R.z),r=.03+.20*texture2D(uNoise,vec2(az*.32,.37)).r+.05*texture2D(uNoise,vec2(az*1.7,.11)).g; vec3 far=mix(gnd*.75,sky,.45); float cl=smoothstep(.50,.72,texture2D(uNoise,R.xz/(abs(R.y)+.25)*.13).r); vec3 e=mix(sky*(1.+.7*cl),far*(.55+.6*texture2D(uNoise,vec2(az*2.,R.y*3.)).g),smoothstep(.012,-.012,R.y-r)); return mix(e,gnd*.8,smoothstep(.0,-.10,R.y)); }
void main(){ float mM=vM; bool gr=mM>7.5||(mM>.5&&mM<2.5); vec3 gh;
#ifdef STAND
  if(vH>.01) discard; float ox=abs(vO.x);
  gh=vL;
  float web=min(max(abs(ox-(.095+(1.46-vO.y)*.0227))-.0215,vO.z-.02),min(max(max(abs(vO.y-1.30)-.013,ox-.10),vO.z),max(abs(vO.y-.90+.25*vO.z)-.018,ox-.235))); if(vO.y>1.47||vO.y<.84) web=1.; bool bk=vO.z<-.10&&(abs(ox-.100)<.026&&abs(vO.y-1.30)<.019||abs(ox-.102)<.022&&abs(vO.y-1.12)<.026);
  if(vM<.5&&web<0.) mM=4.; else if(vM>3.5&&vM<4.5&&ox<.26&&vO.y>.84&&vO.y<1.5&&vO.z<.14&&web>0.&&!bk) mM=0.;
#endif
 vec3 V=normalize(uCam-vP); vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; vec3 alb=uC1; float ro=.62,f0=.04; float x=abs(vL.x),z=vL.z;
  // cloth: wrinkles fan out from the shoulders and hips, woven grain close up, dirt and fading
  vec2 cu=vec2(vL.x,vL.z); vec3 w1=texture2D(uNoise,vec2(vL.x*.9+z*.35,z*.22-x*.3)).rgb-.5,w2=texture2D(uNoise,vec2(z*.8-x*.5,x*.30)+.3).rgb-.5; float grain=texture2D(uNoise,cu*7.).b-.5; vec3 tN=vec3(w1.b*1.3+w1.g*1.1,0.,w2.b*1.0+w2.g*1.2);
  if(mM<.5){ float ch=z+x*.85; float e=.005; alb=uC1; alb=mix(alb,uC2,smoothstep(0.,e,ch-.13)*smoothstep(0.,e,.40-ch)); alb=mix(alb,uC3,smoothstep(0.,e,ch-.45)*smoothstep(0.,e,.485-ch)); alb=mix(alb,uC3,smoothstep(0.,e,x-.84));
    alb=mix(alb,uC3,smoothstep(0.,e,z-.86)); alb=mix(alb,uC3,smoothstep(0.,.004,.017-x)*step(.16,z)); float rib=abs(fract(x*13.)-.5); float wing=smoothstep(.2,.3,x)*step(z,.5); float seam=smoothstep(.03,.0,rib)*wing; float hem=smoothstep(.012,.0,abs(ch-.13))+smoothstep(.012,0.,abs(ch-.40)); alb*=1.-.45*seam-.3*min(hem,1.);
    alb*=.92+w1.r*.35+grain*.22; alb=mix(alb,vec3(.09,.075,.06),smoothstep(.02,.22,w2.r+z*.12-.05)*.22); vec3 cp=vec3(vL.x*.75,vL.z*1.15,vL.y); vec3 on=N; N=normalize(N+tN*.30+vec3((fract(x*13.)-.5)*.75*wing*sign(vL.x),0.,0.)+grain*.06); N=creaseN(N,cp,.012); float cr=crease(cp); alb*=.50+.62*cr; ro=.90; }
  else if(mM<1.5){ alb=mix(uC2,uC1,smoothstep(0.,.003,abs(vL.x)-.022)); alb*=.95+grain*.12; ro=.24+w1.b*.1; f0=.05; }
  else if(mM<2.5){ alb=vec3(.012); ro=.07; f0=.42; }
  else if(mM<3.5){ alb=vec3(.009,.0095,.011)*(1.+grain*.8); ro=.9; float strap=smoothstep(0.,.003,.010-abs(abs(vL.x)-.075)); alb=mix(alb,vec3(.05),strap); float flap=smoothstep(.006,0.,abs(z+.10))+smoothstep(.006,0.,abs(z+.30)); alb*=1.-.7*min(flap,1.); alb=mix(alb,uC1,smoothstep(0.,.003,.016-abs(z+.205))*step(x,.05)); N=normalize(N+tN*.35+vec3(0.,0.,.8*flap*sign(z+.2))); ro=.92; }
  else if(mM<4.5){ alb=vec3(.022,.021,.020)*(1.+grain); N=normalize(N+tN*.3); ro=.65; } else { alb=mix(uC1,uC2,step(.5,fract(vL.x*.9+.25))); alb*=.92+w1.r*.3; ro=.7; }
#ifdef FLY
  { float dc=distance(uCam,vP),fw=max(fwidth(vS)*.03,.0004),sd=vS*.03; N=normalize(vN); if(!gl_FrontFacing) N=-N; f0=.018; vec3 q=vL; float sx=sign(vL.x);
    if(gr){ float dy=vL.y-.118,C=vL.z,F=(C*.40776-dy)/.91309; gh=vec3(vL.x,F,C); gear(mM,gh,V,N,alb,ro,f0); if(!gl_FrontFacing){ alb=vec3(.010); ro=.9; f0=.02; gMir=0.; } /* padding inside the shell */ }
    else if(mM<.5){ // cut in panels: a bright chevron over the back and wings, accents on the shoulders, tips and tail
      float ch=z+x*.62,e=.0022; vec3 c=uC1; float p1=smoothstep(-e,e,ch-.02)*smoothstep(-e,e,.27-ch),p2=smoothstep(-e,e,ch-.285)*smoothstep(-e,e,.335-ch),p3=smoothstep(-e,e,x-.70-.25*(z+.35)),p4=smoothstep(-e,e,z-.62),p5=smoothstep(-e,e,-.40-z-.55*x); c=mix(c,uC2,p1); c=mix(c,vec3(.40,.40,.39),p2); c=mix(c,uC3,p3); c=mix(c,vec3(.016,.017,.019),p4); c=mix(c,vec3(.016,.017,.019),smoothstep(-e,e,.034-abs(x-.215-.10*z))*step(ch,.62)*smoothstep(-e,e,ch-.335)); /* black leg wing, coloured body */ c=mix(c,uC3,p5*step(.19,x));
      if(uGlow<.01){ vec3 bk=vec3(.013,.0135,.015),pale=uC2*1.25+.01; float ef=z+.300-.12*x+.10*smoothstep(.5,.9,x),kx=x-.115-.10*smoothstep(-.5,.2,z),tz=z-.60-1.1*x,lg=abs(x-.150-.085*(z-.2)); float fl=smoothstep(e,-e,ef)*smoothstep(-e,e,kx),tl=smoothstep(-e,e,tz)*smoothstep(.202,.198,x)*step(.27,z);
        c=mix(bk,uC1*1.25,max(fl,tl)); c=mix(c,pale,smoothstep(.0085+e,.0085,min(abs(ef)+9.*step(kx,0.),abs(kx)+9.*step(0.,ef)))); c=mix(c,pale,smoothstep(.0105+e,.0105,abs(tz))*step(x,.21)*step(.27,z)); c=mix(c,uC3*1.4+.01,smoothstep(.0042+e,.0042,lg)*step(.20,z)*smoothstep(-.2,.1,vN.y)); if(vN.y<-.2) c=bk; ch=9.; } /* a bright flash along the leading edge and a bright tail, black between, pale piping (tools: unreal/Razorfall/Tools/pilot.py) */
       float cut=ch>8.?9.:min(min(abs(ch-.02),abs(ch-.27)),min(min(abs(ch-.285),abs(ch-.335)),min(abs(x-.70-.25*(z+.35)),abs(z-.62)))); sd=min(sd,cut);
      float wn=texture2D(uNoise,cu*1.7+.31).r-.5,wm=texture2D(uNoise,cu*5.3).g-.5; alb=c*(.93+.22*wn+.10*wm); alb=mix(alb,alb*.55+vec3(.030,.026,.020),smoothstep(.10,.30,w2.r+z*.10)*.08); // sun-faded, a little dusty towards the feet
      N=creaseN(N,vec3(q.x*1.5,q.z*2.1,q.y*1.5),.0016); float near=smoothstep(3.2,.7,dc)*smoothstep(.45,.15,fwidth(cu.x*185.)+fwidth(cu.y*185.)); vec2 rp=abs(fract(cu*185.)-.5); float rip=smoothstep(.40,.48,max(rp.x,rp.y)); alb*=1.-.16*rip*near; N=normalize(N+vec3(wm*.16,0.,wn*.16));
      float fold=smoothstep(.0065+fw,.0,sd); alb*=1.-.42*fold; float th=smoothstep(.0011+fw,.0003,abs(sd-.0055))*step(.42,fract((abs(vN.x)>.5?z:x+z)*150.)); alb=mix(alb,alb*1.5+.03,th*.6*smoothstep(2.6,.8,dc)); ro=.62+.12*wm; f0=.028; }
    else if(mM<1.5){ float st=abs(vL.x); vec3 hc=mix(vec3(.42),uC1,smoothstep(0.,.002,st-.030)); hc=mix(hc,uC2,smoothstep(0.,.002,st-.052)*smoothstep(0.,.002,.066-st)); alb=mix(hc,uC3,smoothstep(0.,.002,-.02-vL.y+.25*(z+.80))); ro=.16; f0=.05; N=normalize(N+(texture2D(uNoise,cu*31.).rgb-.5)*.012); }
    else if(mM<2.5){ alb=vec3(.006); ro=.045; f0=.10; vec3 rf=reflect(-V,N); alb+=mix(vec3(.10,.02,.12),vec3(.16,.09,.01),clamp(rf.y*.5+.5,0.,1.))*.35*pow(1.-max(dot(N,V),0.),1.2); }
    else if(mM<3.5){ float wv=texture2D(uNoise,cu*23.).b-.5; vec2 cd=abs(fract(cu*vec2(260.,260.))-.5); alb=vec3(.010,.011,.013)*(1.+wv*.7)*(1.-.25*smoothstep(.36,.5,max(cd.x,cd.y))*smoothstep(3.,.8,dc)); float pi=smoothstep(.0022,.0008,abs(abs(vL.x)-.088)); alb=mix(alb,uC2,smoothstep(0.,.002,x-.092)*.9); alb=mix(alb,uC3,pi); N=creaseN(N,q*1.3,.004); ro=.82; }
    else if(mM<5.5){ float wv=texture2D(uNoise,cu*41.).b-.5; alb=vec3(.012,.012,.013)*(1.+wv); if(x>.70) alb=mix(alb,uC2,smoothstep(0.,.003,x-.875)*.0); ro=.62; N=normalize(N+wv*.10); }
    else if(mM<6.5){ alb=uC3*.9; ro=.6; }
    else { alb=vec3(.30,.31,.32); ro=.7; } }
#endif
#ifdef STAND
  if(mM<.5){ float d=ox*.92+(1.46-vO.y)*.30; vec3 bk=vec3(.013,.0135,.015),pale=uC2*1.25+.01; alb=mix(bk,uC1*1.1,smoothstep(1.352,1.355,vO.y+.10*ox)); alb=mix(alb,pale,smoothstep(.006,.004,abs(vO.y+.10*ox-1.353))); alb=mix(alb,uC3*1.4+.01,smoothstep(.007,.005,abs(ox-.150))*step(vO.y,1.34)); if(vO.y<.62){ alb=mix(uC1*1.1,pale,smoothstep(.006,.004,abs(vO.y-.612))); } /* the flying suit's design: black, a bright yoke, bright lower legs */ vec2 rp=abs(fract(vO.xy*160.)-.5); alb*=1.-.10*smoothstep(.42,.5,max(rp.x,rp.y))*smoothstep(4.,1.2,distance(uCam,vP)); }
  if(gr){ N=normalize(vN); if(!gl_FrontFacing) N=-N; gear(mM,gh,V,N,alb,ro,f0); }
  else if(mM<.5||mM>2.5){ float k=mM<.5?1.:.3; vec3 oN=normalize(vN); if(!gl_FrontFacing) oN=-oN; N=creaseN(oN,vO,.0075*k); alb*=mix(1.,.80+.32*crease(vO),.5*k); if(mM<.5) ro=.52; }
#endif
  float sh=bigShadow(vP.xz,uRel)*cloudShade(vP)*nearShadow(vP+N*.06); 
#ifdef FLY
  float fo=1.; if(mM<.5||(mM>2.5&&mM<3.5)){ fo=drape(N,V,mM<.5?.50:.0); if(mM<.5){ ro-=.06; f0=.03; } }
  float cv=vA*vA*mix(1.,fo,.45); alb*=mix(1.,.80+.20*fo,mM<.5?1.:.4); if(mM<.5){ float mx=max(alb.r,max(alb.g,alb.b)); alb=max(mx-(mx-alb)*1.04,0.)*1.02; } if(mM<.5||(mM>2.5&&!gr)){ vec3 k=normalize(uSun+vec3(0.,.25,0.)); float nk=dot(N,k); N=normalize(N+(N-k*nk)*.45); } /* deepen the folds */
#else
  float cv=vA*(.55+.45*smoothstep(-.02,.10,vL.y));
#ifdef STAND
  if(gr) cv=vA;
#endif
#endif
  vec3 c=lit(alb,N,V,ro,f0,sh,cv);
#ifdef FLY
  if(uLK>0.){ float s2=.62*uLS*nearShadow(vP+N*.06),nl=max(dot(N,uSun),0.),nv=max(dot(N,V),.05); vec3 R=reflect(-V,N); R.y+=ro*.25; R=normalize(R);
    vec3 gN=normalize(vN)*(gl_FrontFacing?1.:-1.),L=airL(N),L0=airL(gN); L*=clamp(pow(dot(L,vec3(.3,.6,.1))/max(dot(L0,vec3(.3,.6,.1)),1e-4),1.1),.45,1.7); vec3 sky=uLP[2]*2.6,env=mix(airL(R),sky,smoothstep(.55-.3*ro,.98,R.y)*(1.-ro*.6)); float F=f0+(max(1.-ro,f0)-f0)*pow(1.-nv,5.); vec3 H=normalize(V+uSun); float a=ro*ro,nh=max(dot(N,H),0.),d=a*a/(PI*pow(nh*nh*(a*a-1.)+1.,2.));
    float fuzz=mM<.5?pow(1.-nv,4.)*.03:0.; float thin=mM<.5?max(-dot(N,uSun),0.)*.22:0.; // light grazes the weave and glows through the cloth from behind
    vec3 h=alb*(L*cv+uSunCol*s2*(nl+thin))+env*(mM<.5?F*.65+fuzz:F)*mix(1.,cv,.7)+uSunCol*s2*nl*min(d*.8,6.)*f0; c=mix(c,h,uLK); }
#endif
  if(gMir>0.){ vec3 R=reflect(-V,N),sk=skyL(normalize(vec3(R.x,max(R.y,.03),R.z))),gd=uBounce*.75+uAmb*.10;
#ifdef FLY
    if(uLK>0.){ sk=mix(sk,uLP[2]*2.4,uLK); gd=mix(gd,airL(vec3(R.x,min(R.y,.1),R.z)),uLK); }
#endif
    vec3 m=mirror(N,V,sk,gd)*gTint; float sp=max(dot(R,uSun),0.); m+=uSunCol*sh*(pow(sp,900.)*9.+pow(sp,60.)*.22)*mix(gTint,vec3(1.),.5); c=mix(c,m,gMir)*mix(1.,vA,.5); }
  c+=uC2*uSheen*pow(1.-max(dot(N,V),0.),3.)*uAmb; if(mM>4.5&&mM<5.5) c+=alb*uSunCol*sh*.35*max(-dot(N,uSun),0.);
  if(uGhost>0.){ float f=pow(1.-abs(dot(N,V)),1.6); gl_FragColor=vec4(uC2*(f*2.6+.12)*(uAmb.b+.4),(f*.75+.10)*uGhost); return; }
#ifdef FLY
  c+=uGlow*alb*(uSunCol*.25+uAmb+.12);
  c*=uDim;
#endif
  gl_FragColor=vec4(air(c,vP),1.); }`;
export const HOUSE_F = COMMON + NEARSHADOW + BRDF + /* glsl */`varying vec3 vP,vN,vL; varying float vM,vA,vId; uniform float uNight; uniform sampler2D uHW,uHR;
void main(){ vec3 V=normalize(uCam-vP),N=normalize(vN),alb; float ro=.8,em=0.; float D=distance(uCam,vP);
#ifdef FIRS
  { vec3 l=vL; bool gable=abs(l.z)>4.99; float side=gable?l.x:l.z,wide=gable?3.6:4.6,near1=1.-smoothstep(60.,160.,D); vec3 wood=texture2D(uHW,vec2(side,l.y)/2.6).rgb; wood*=wood; wood=mix(wood,vec3(dot(wood,vec3(.33))),.15)*mix(vec3(1.25,.92,.70),vec3(.72,.50,.36),fract(vId*7.)); float big=texture2D(uNoise,vP.xz/9.+vP.y/7.).r;
    if(vM<.5){ alb=l.y<2.5?vec3(.52,.48,.42)*(.72+.45*big)*(.65+.35*smoothstep(-.2,1.1,l.y)):wood; vec2 c=vec2(fract(side/2.4+.5)-.5,fract(l.y/2.6)-.55); float ok=step(abs(side),wide)*step(l.y,5.1)*step(.2,l.y),fr=step(abs(c.x),.225)*step(abs(c.y),.26)*ok,gl=step(abs(c.x),.19)*step(abs(c.y),.225)*ok*step(.012,abs(c.x))*step(.012,abs(c.y-.06)),sh=step(.235,abs(c.x))*step(abs(c.x),.40)*step(abs(c.y),.27)*ok;
      vec3 paint=fract(vId*13.)<.5?vec3(.035,.10,.05):vec3(.30,.03,.025); alb=mix(alb,paint*(.75+.4*step(.3,fract(l.y*9.))),sh); alb=mix(alb,vec3(.62,.58,.50),fr); if(gl>.5){ alb=vec3(.015,.018,.02); ro=.08; em=step(.35,fract(sin(dot(floor(vec2(side/2.4+.5,l.y/2.6)),vec2(12.9,78.2))+vId*91.)*437.5))*uNight; } }
    else if(vM<1.5){ // split-larch shingles: every one its own piece, lapped over the row below, silvered by weather, mossy where it stays damp
      float dn=abs(l.x)*1.25,row=dn/.42,ri=floor(row),rf=fract(row); vec2 h0=fract(sin(vec2(ri*12.9+vId*31.,ri*78.2))*4375.5); float cu=l.z/.34+h0.x+.35*sin(l.z*2.1+ri*3.),ci=floor(cu),cf=fract(cu); vec3 h=fract(sin(vec3(dot(vec2(ci,ri),vec2(12.98,78.23)),dot(vec2(ci,ri),vec2(39.3,11.1)),dot(vec2(ci,ri),vec2(73.1,52.2)))+vId*9.)*4375.5);
      float sharp=1.-smoothstep(.12,.55,max(fwidth(l.z),fwidth(dn))/.34); vec3 r=texture2D(uHW,vec2(dn+h.x*2.,l.z+h.y*2.)/1.7).rgb; r*=r; float lu=dot(r,vec3(.33)); vec3 silver=vec3(.19,.185,.18),brown=vec3(.17,.105,.062); vec3 tone=mix(mix(brown,silver,fract(vId*5.3)*.6+.2),silver*1.25,smoothstep(.55,1.,h.z)*.7*sharp); alb=tone*mix(1.,clamp(lu/.09,.45,1.9),.75)*mix(1.,.62+.75*h.x,sharp);
      float cut2=rf+(h.y-.5)*.22,lip=smoothstep(.80,.98,cut2)*(1.-smoothstep(1.02,1.12,cut2)),gap=1.-smoothstep(.02,.09,min(cf,1.-cf)); alb*=1.-sharp*max(.72*smoothstep(.22,.0,rf),.65*gap); alb*=1.+.35*lip*sharp; float mo=smoothstep(.50,.72,big+.22*h.z*sharp+.10*smoothstep(3.,6.,dn)); alb=mix(alb,vec3(.055,.075,.022)*(.6+lu*5.),mo*.65);
      N=normalize(N+(vec3(sign(l.x)*.0,0.,(cf-.5)*.22+(h.x-.5)*.30)+vec3(0.,(h.y-.5)*.35,0.))*sharp*near1); ro=.8; }
    else if(vM<2.5) alb=wood*.62;
    else if(vM<3.5){ float f=texture2D(uNoise,vL.xz*3.1+vL.y*2.3).g; alb=f<.42?vec3(.035,.08,.018):mix(vec3(.55,.018,.022),vec3(.62,.10,.20),step(.5,fract(vId*17.)))*(.6+.8*f); N=normalize(N+vec3(f-.5,.3,big-.5)); }
    else alb=vec3(.20,.18,.16)*(.5+.8*texture2D(uNoise,vL.xy*.7+vL.z).b);
    float sh=bigShadow(vP.xz,l.y)*cloudShade(vP)*nearShadow(vP+N*.2),under=gable||abs(l.x)>3.9?mix(1.,.62,smoothstep(3.6,5.2,l.y)*step(vM,.5)):1.; vec3 c=lit(alb,N,V,ro,.04,sh,.9*vA*under)+alb*(uAmb*.25+uSunCol*vec3(1.,.93,.8)*.05)+vec3(1.,.55,.2)*em*1.6; gl_FragColor=vec4(air(c,vP),1.); return; }
#endif
  vec3 l=vL; float side=abs(l.x)>4.01?l.z:l.x;
  if(vM<.5){ alb=l.y<2.6?vec3(.62,.59,.53):mix(vec3(.17,.085,.035),vec3(.30,.16,.07),fract(vId*7.))*(.8+.2*step(.12,fract(l.y*3.2)));
    vec2 w=vec2(fract(side/2.+.5)-.5,fract(l.y/2.7)-.52); float in1=step(abs(w.x),.21)*step(abs(w.y),.23)*step(abs(side),3.9); float fr=step(abs(w.x),.27)*step(abs(w.y),.29)*step(abs(side),3.9);
    alb=mix(alb,vec3(.55,.5,.42),fr); if(in1>.5){ alb=vec3(.02,.025,.03); ro=.12; float on=step(.35,fract(sin(dot(floor(vec2(side/2.+.5,l.y/2.7)),vec2(12.9,78.2))+vId*91.)*437.5)); em=on*uNight; }
    if(l.y>2.55&&l.y<2.75) alb=vec3(.12,.06,.03); }
  else { alb=mix(vec3(.16,.11,.085),vec3(.20,.19,.18),step(.5,vId))*(.75+.3*step(.25,fract(l.z*2.2))); if(vId>.86) alb=vec3(.30,.10,.06); }
  float sh=bigShadow(vP.xz,l.y)*cloudShade(vP)*nearShadow(vP+N*.2); vec3 c=lit(alb,N,V,ro,.04,sh,.85*vA)+vec3(1.,.55,.2)*em*1.6; gl_FragColor=vec4(air(c,vP),1.); }`;
// scanned rock: launch ledge and falling blocks
export const ROCK_V = COMMON + /* glsl */`varying vec3 vP,vN,vL; varying vec2 vU;
#ifdef WALL
attribute vec4 gl; varying vec4 vGL;
#endif
#ifdef DEPTH
uniform mat4 uSMat;
#endif
void main(){ mat4 M=modelMatrix; vU=uv;
#ifdef WALL
  vGL=gl;
#endif
#ifdef USE_INSTANCING
  M=modelMatrix*instanceMatrix;
#ifndef BIG
  vU=uv*vec2(2.,1.)+instanceMatrix[3].xz*.13;
#endif
#endif
  vL=position; vec4 w=M*vec4(position,1.); vP=w.xyz; vN=normalize(mat3(M)*normal);
#ifdef BIG
  vec3 s2=vec3(dot(M[0].xyz,M[0].xyz),dot(M[1].xyz,M[1].xyz),dot(M[2].xyz,M[2].xyz)); vN=normalize(mat3(M)*(normal/s2));
#endif
#ifdef DEPTH
  gl_Position=uSMat*w;
#else
  gl_Position=projectionMatrix*viewMatrix*w;
#endif
}`;
export const ROCK_F = COMMON + NEARSHADOW + BRDF + /* glsl */`varying vec3 vP,vN,vL; varying vec2 vU; uniform sampler2D uRD,uRN; uniform float uSnow;
#ifdef BIG
uniform highp sampler2DArray uKD,uKN; uniform float uSnowLine;
#endif
#ifdef WALL
uniform float uSnowLine,uGK; varying vec4 vGL;
#endif
void main(){ vec3 V=normalize(uCam-vP),G=normalize(vN); if(!gl_FrontFacing) G=-G; vec4 t=texture2D(uRD,vU); vec3 alb=t.rgb*t.rgb; float dt=texture2D(uNoise,vP.xz*.9+vP.y*.7).b; alb*=.7+.6*dt;
  vec3 dp1=dFdx(vP),dp2=dFdy(vP); vec2 d1=dFdx(vU),d2=dFdy(vU); vec3 p2=cross(dp2,G),p1=cross(G,dp1),T=p2*d1.x+p1*d2.x,B=p2*d1.y+p1*d2.y; float im=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-12)); vec3 n=texture2D(uRN,vU).xyz*2.-1.; n.y=-n.y; vec3 N=normalize(T*im*n.x*1.3+B*im*n.y*1.3+G*n.z);
  float grow=0.;
#ifdef WALL
  { float hz=vP.x*.8+vP.z*.7; float big=texture2D(uNoise,vec2(hz,vP.y*.8)/47.).r,run=texture2D(uNoise,vec2(hz/7.,vP.y/95.)).b,moss=texture2D(uNoise,vec2(hz,vP.y)/17.).g; alb*=.62+.62*big; alb*=1.-.45*smoothstep(.50,.72,run); alb=mix(alb,vec3(dot(alb,vec3(.33)))*vec3(1.06,1.,.88),.6)*.80; alb=mix(alb,vec3(.060,.068,.030),smoothstep(.56,.74,moss)*.6*smoothstep(-.4,.6,G.y+.3)); } t.a=1.;
#endif
#ifdef FIRS
  alb=mix(alb,vec3(dot(alb,vec3(.33)))*vec3(1.16,1.01,.82),.85);
#ifdef BIG
  alb=mix(alb,vec3(.215,.195,.165)*(.75+.5*dt),.6); // one stone all over: the close scan gives it its face
#endif
#endif
#ifdef BIG
  { t.a=1.; vec3 w=pow(abs(G),vec3(4.)); w/=w.x+w.y+w.z; float s=1./19.; vec3 a=texture(uKD,vec3(vP.zy*vec2(s,-s),0.)).rgb,b=texture(uKD,vec3(vP.xz*s,0.)).rgb,c=texture(uKD,vec3(vP.xy*vec2(s,-s),0.)).rgb; vec3 k=(a*a*w.x+b*b*w.y+c*c*w.z)/vec3(.33); float l=dot(alb,vec3(.33)); alb=mix(alb,vec3(l)*vec3(1.08,1.0,.90),.55)*1.25*clamp(k,.25,2.2); vec3 na=texture(uKN,vec3(vP.zy*vec2(s,-s),0.)).rgb*2.-1.,nb=texture(uKN,vec3(vP.xz*s,0.)).rgb*2.-1.,nc=texture(uKN,vec3(vP.xy*vec2(s,-s),0.)).rgb*2.-1.; N=normalize(N+(vec3(0.,na.y,na.x)*w.x+vec3(nb.x,0.,-nb.y)*w.y+vec3(nc.x,nc.y,0.)*w.z)*1.2); { float s3=1./5.3; vec3 e=texture(uKD,vec3((abs(G.x)>abs(G.z)?vP.zy:vP.xy)*vec2(s3,-s3)+.3,0.)).rgb,en=texture(uKN,vec3((abs(G.x)>abs(G.z)?vP.zy:vP.xy)*vec2(s3,-s3)+.3,0.)).rgb*2.-1.; float q=(1.-w.y)*(1.-smoothstep(60.,220.,distance(uCam,vP))); alb*=mix(1.,clamp(e.g*e.g/.33,.4,1.8),q*.7); N=normalize(N+(abs(G.x)>abs(G.z)?vec3(0.,en.y,en.x):vec3(en.x,en.y,0.))*q*.7); }
    float hi=smoothstep(uSnowLine-500.,uSnowLine+200.,vP.y+(texture2D(uNoise,vP.xz/300.).r-.5)*400.),up=smoothstep(.45,.75,N.y*.7+G.y*.5+(texture2D(uNoise,vP.xz/23.).r-.5)*.5); alb=mix(stone(alb,vP),vec3(.045,.065,.018)*(1.+k.g*.6),up*(1.-ARID)*(1.-hi)*.75*smoothstep(2500.,1900.,vP.y)); grow=up*hi; }
#endif
#if !defined(BIG)&&!defined(WALL)&&!defined(FIRS)
  alb=mix(alb,stone(alb,vP),ARID);
#endif
  float ro=.86,sn=uSnow*smoothstep(.62,.86,G.y*.8+N.y*.2+(texture2D(uNoise,vP.xz*.35).r-.55)*.7+(t.a-.7)*.3); sn=max(sn,grow); alb=mix(alb,vec3(.80,.83,.88),sn); N=normalize(mix(N,G,sn*.6)); ro=mix(ro,.6,sn);
  float sh=bigShadow(vP.xz,max(2.,vP.y-baseH(vP.xz)))*cloudShade(vP)*nearShadow(vP+G*.05); vec3 c=lit(alb,N,V,ro,.04,sh,mix(t.a,1.,sn*.6)*(.55+.45*smoothstep(-.6,.5,G.y)))
#if defined(BIG)||defined(WALL)
  +alb*(uAmb*.45+uSunCol*vec3(1.,.93,.80)*.075)*(.75-.35*G.y)
#endif
  ;
#if defined(FIRS)&&defined(BIG)
  { const vec3 W3=vec3(.3,.6,.1); vec3 hue=uSunCol*mix(.03,.22,sh)+uAmb; hue/=max(dot(hue,W3),.001); vec3 tone=alb/max(dot(alb,W3),.001)*hue; c=mix(c,tone*dot(c,W3)/max(dot(tone,W3),.001),(1.-sn)*.8); } // sun and sky mix in the bounce between stone and turf: one light, no blue patches
#endif
#ifdef WALL
  if(vGL.w>-.01){ vec3 up=normalize(G+vec3(0.,.7,0.)); float bend=clamp((.55+dot(N,up))/(.55+dot(G,up)),.35,1.6); vec3 sl=uSunCol*vGL.w*nearShadow(vP+G*.1); c=alb*(vGL.rgb*uGK*bend+sl*max(dot(N,uSun),0.))*1.35; }
#endif
  gl_FragColor=vec4(air(c,vP),1.); }`;
export const METAL_F = COMMON + NEARSHADOW + BRDF + /* glsl */`varying vec3 vP,vN; void main(){ vec3 V=normalize(uCam-vP),N=normalize(vN); if(dot(N,V)<0.) N=-N; float n=texture2D(uNoise,vP.xz*.7+vP.y).r; vec3 a=mix(vec3(.33,.34,.35),vec3(.20,.15,.11),smoothstep(.62,.8,n)); gl_FragColor=vec4(air(lit(a,N,V,.42,.35,bigShadow(vP.xz,1.)*cloudShade(vP)*nearShadow(vP+N*.1),.8),vP),1.); }`;
// standing pilot: arms and their wings swing about the shoulder, knees fold, the chest breathes, the head turns
export const STAND_V = COMMON + /* glsl */`attribute float mat,aAo,aW; attribute vec3 aL; varying vec3 vP,vN,vL,vO; varying float vM,vA; uniform float uFlut,uArm,uCrouch,uLean,uBreath,uHide; uniform vec2 uHead;
#ifdef DEPTH
uniform mat4 uSMat;
#endif
void rot(inout vec2 p,float a){ float c=cos(a),s=sin(a); p=vec2(c*p.x-s*p.y,s*p.x+c*p.y); }
varying float vH; void main(){ vH=0.; vec3 q=position,n=normal; float sg=sign(q.x);
  if(mat<.5){ float cl=smoothstep(.10,.5,aW)*(1.-smoothstep(.8,1.,aW))+smoothstep(.95,.5,q.y)*smoothstep(.09,.02,abs(q.x))*.8; float f=sin(uTime*23.+q.y*17.+q.x*9.)*.55+sin(uTime*37.-q.y*11.+q.x*23.)*.3+sin(uTime*7.+q.y*5.)*.5; q.z+=f*cl*.020*uFlut; n.y+=f*cl*.18*uFlut; }
  if(mat>.5&&mat<2.5||(mat>3.5&&q.y>1.56)){ vec3 c=vec3(0.,1.60,.045); q-=c; rot(q.yz,uHead.y); rot(n.yz,uHead.y); rot(q.xz,uHead.x); rot(n.xz,uHead.x); q+=c; vH=uHide; }
  if(uHide>.5&&position.y>1.36&&aW<.55) vH=1.;
  q.z-=uBreath*.007*smoothstep(1.0,1.3,q.y)*smoothstep(1.55,1.35,q.y)*step(q.z,.05); 
  float w=aW*aW*(3.-2.*aW)*.4+aW*.6; vec2 sh=vec2(.185*sg,1.43); vec2 a=q.xy-sh; float an=uArm*1.02*w*sg; rot(a,an); rot(n.xy,an); q.xy=mix(q.xy,sh+a,step(.001,aW)); q.z*=1.-.55*uArm*w;
  vec3 h=vec3(0.,.98,.0); float up=smoothstep(.82,1.08,q.y); up=max(up,step(.01,aW)); vec3 b=q-h; rot(b.yz,-uLean*up); rot(n.yz,-uLean*up); q=b+h;
  float leg=smoothstep(.10,.95,position.y); q.y-=uCrouch*.30*max(leg,step(.01,aW)); q.z-=uCrouch*(.26*exp(-pow((position.y-.52)/.24,2.))-.10*leg)*(1.-step(.01,aW))-uCrouch*.10*step(.01,aW);
  vO=position; vL=aL; vM=mat; vA=aAo; vec4 o=modelMatrix*vec4(q,1.); vP=o.xyz; vN=normalize(mat3(modelMatrix)*n);
#ifdef DEPTH
  gl_Position=uSMat*o;
#else
  gl_Position=projectionMatrix*viewMatrix*o;
#endif
}`;
export const DEPTH_F = `void main(){ gl_FragColor=vec4(1.); }`;

// ---------- volumetric clouds (low-res, composited by depth) ----------
export const CLOUD_F = COMMON + /* glsl */`varying vec2 vUv; uniform highp sampler2D uDepth; uniform highp sampler3D uVol; uniform mat4 uInvVP; uniform vec3 uCl; uniform vec2 uCloudY; uniform float uFrame; uniform int uSteps;
float dn(vec3 p){ float t=(p.y-uCloudY.x)/(uCloudY.y-uCloudY.x); if(t<0.||t>1.) return 0.;
  // broad coverage only: anything finer than the layer is thick would extrude into vertical curtains
  vec2 q=p.xz/13000.+uTime*.0010; float cv=textureLod(uNoise,q,0.).r*.72+textureLod(uNoise,q*.9+.3,0.).g*.28; cv=smoothstep(uCl.x-.03,uCl.x+.16,cv); if(cv<.02) return 0.;
  vec3 w=p/vec3(2600.,2200.,2600.)+vec3(uTime*.006,0.,0.); float n=textureLod(uVol,w,0.).r*.60+textureLod(uVol,w*2.7+.37,0.).r*.27+textureLod(uVol,w*6.9+.11,0.).r*.13;
  float dome=cv*1.3-t*t*.95-t*.10; float b=clamp(dome,0.,1.)*smoothstep(0.,.09,t); return clamp((b-(1.-n)*.98+.12)*3.4,0.,1.)*smoothstep(0.,.12,b)*uCl.y; }
void main(){ float z=textureLod(uDepth,vUv,0.).r; vec4 a=uInvVP*vec4(vUv*2.-1.,z*2.-1.,1.); vec3 P=a.xyz/a.w; vec3 d=P-uCam; float L=length(d); d/=L; if(z>=1.) L=1e6;
  float t0=(uCloudY.x-uCam.y)/d.y,t1=(uCloudY.y-uCam.y)/d.y; if(abs(d.y)<1e-4){ bool i=uCam.y>uCloudY.x&&uCam.y<uCloudY.y; t0=i?0.:1.; t1=i?3e4:0.; } if(t0>t1){float s=t0;t0=t1;t1=s;} t0=max(t0,0.); t1=min(min(t1,L),32000.);
  if(t1<=t0){ gl_FragColor=vec4(0.,0.,0.,1.); return; } t1=min(t1,t0+14000.);
  float j=fract(52.98*fract(dot(gl_FragCoord.xy+uFrame*5.588,vec2(.0671,.00584)))); float n=float(uSteps); float T=1.; vec3 S=vec3(0.); float mu=dot(d,uSun); float ph=mix(.55,1.,.0)+.9*pow(max(mu,0.),6.)+2.2*pow(max(mu,0.),40.); float tp=t0,dw=0.,tw=0.;
  for(int i=0;i<uSteps;i++){ float u=(float(i)+j)/n; float t=t0+(t1-t0)*u*u; float dt=(t1-t0)*(2.*u+1./n)/n; vec3 p=uCam+d*t; float k=dn(p)*smoothstep(200.,1500.,t); if(k>.003){ float o=0.; float s=60.; for(int q=0;q<4;q++){ o+=dn(p+uSun*s)*s; s*=2.1; }
      float sg=.011; float be=exp(-o*sg)*.8+exp(-o*sg*.22)*.28; float pw=1.-exp(-k*220.*sg*2.); vec3 li=uSunCol*be*ph*mix(.6,1.,pw)*.34+uAmb*(.55+.45*(p.y-uCloudY.x)/(uCloudY.y-uCloudY.x)); float e=exp(-k*sg*dt); float w=T*(1.-e); S+=w*li; tw+=w*t; dw+=w; T*=e; if(T<.02) break; } }
  if(dw>.001){ vec3 Q=uCam+d*(tw/dw); vec3 c=air(S/dw,Q); S=c*dw; }
  float fade=smoothstep(32000.,18000.,t0); gl_FragColor=vec4(S*fade,mix(1.,T,fade)); }`;

// sunlight you can see: marches through the shadow maps so beams stop where trees and walls block them
export const BEAM_F = COMMON + NEARSHADOW + /* glsl */`varying vec2 vUv; uniform highp sampler2D uDepth; uniform mat4 uInvVP; uniform float uFrame,uBeam;
void main(){ float z=textureLod(uDepth,vUv,0.).r; vec4 a=uInvVP*vec4(vUv*2.-1.,z*2.-1.,1.); vec3 d=a.xyz/a.w-uCam; float L=length(d); d/=L; L=min(z>=1.?160.:L,700.); float mu=max(dot(d,uSun),0.); float ph=.035+.45*mu*mu*mu+1.6*pow(mu,14.);
  float j=fract(52.98*fract(dot(gl_FragCoord.xy+uFrame*5.588,vec2(.0671,.00584)))),s=0.; for(int i=0;i<14;i++){ float u=(float(i)+j)/14.,t=L*u*u,dt=L*2.*u/14.; vec3 p=uCam+d*t; float w=exp(-t*.0021)*dt; if(w<.01) continue; float g=max(p.y-terrainH(p.xz,3.),0.); float m=.55+.9*exp(-g*.035)+.5*(textureLod(uNoise,(p.xz+p.y*.6)*.0045+uTime*.004,0.).b-.5); s+=w*m*bigShadow(p.xz,g)*nearShadow(p); }
  gl_FragColor=vec4(uSunCol*vec3(1.,.93,.80)*s*ph*uBeam,exp(-s*uBeam*1.6)); }`;

// ---------- post ----------
export const COMP_F = /* glsl */`varying vec2 vUv; uniform sampler2D uScene,uCloud; uniform highp sampler2D uDepth; uniform vec2 uCR; uniform float uOn,uAO; uniform vec2 uNF,uAR; uniform sampler2D uSS;
float lz(float z){ return uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x)); }
void main(){ vec3 c=texture2D(uScene,vUv).rgb; c=min(max(c,0.),vec3(400.)); if(uAO>0.){ float d0=lz(textureLod(uDepth,vUv,0.).r),a=0.,w=0.; for(int i=0;i<16;i++){ vec2 u=vUv+(vec2(float(i%4),float(i/4))-1.5)/uAR; float d=lz(textureLod(uDepth,u,0.).r),k=1./(.03+abs(d-d0)/(d0*.06+.05)); a+=texture2D(uSS,u).r*k; w+=k; } a/=w; vec3 m=min(c/(c+vec3(6.)),vec3(1.)); c*=mix(vec3(a),vec3(1.),m*.45+.0); }
  if(uOn>.5){ float d0=lz(textureLod(uDepth,vUv,0.).r); vec4 s=vec4(0.); float w=0.;
  for(int i=0;i<9;i++){ vec2 o=(vec2(float(i%3),float(i/3))-1.)/uCR; vec2 u=vUv+o*.9; float d=lz(textureLod(uDepth,(floor(u*uCR)+.5)/uCR,0.).r); float k=1./(.02+abs(d-d0)/(d0+1.)); k*=i==4?1.5:1.; s+=texture2D(uCloud,u)*k; w+=k; } s/=w; c=c*s.a+s.rgb; }
  gl_FragColor=vec4(c,1.); }`;
export const ADAPT_F = /* glsl */`uniform sampler2D uT,uPrev; uniform float uK; void main(){ float a=0.; for(int i=0;i<48;i++){ vec2 u=(vec2(float(i%8),float(i/8))+.5)/vec2(8.,6.); vec3 c=textureLod(uT,u,0.).rgb; a+=log2(max(dot(c,vec3(.2126,.7152,.0722)),1e-4))*(u.y<.55?1.55:.45); } a/=48.; float p=texture2D(uPrev,vec2(.5)).r; gl_FragColor=vec4(mix(p,a,uK)); }`;
export const DOWN_F = /* glsl */`varying vec2 vUv; uniform sampler2D uT; uniform vec2 uPx; uniform float uFirst; vec3 s(vec2 o){ vec3 c=texture2D(uT,vUv+o*uPx).rgb; if(uFirst>.5) c/=1.+max(c.r,max(c.g,c.b))*.02; return c; }
void main(){ vec3 c=s(vec2(0.))*4.+s(vec2(-1.,-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.))+s(vec2(1.,1.)); c+=(s(vec2(-2.,0.))+s(vec2(2.,0.))+s(vec2(0.,-2.))+s(vec2(0.,2.)))*.5; c/=10.; gl_FragColor=vec4(c,1.); }`;
export const UP_F = /* glsl */`varying vec2 vUv; uniform sampler2D uT; uniform vec2 uPx; void main(){ vec3 c=texture2D(uT,vUv).rgb*4.; for(int i=0;i<4;i++){ vec2 o=vec2(i<2?-1.:1.,i%2==0?-1.:1.); c+=texture2D(uT,vUv+o*uPx).rgb*1.+texture2D(uT,vUv+vec2(o.x,0.)*uPx*step(0.,o.y)+vec2(0.,o.y)*uPx*step(o.y,0.)).rgb; } gl_FragColor=vec4(c/12.*.85,1.); }`;
export const RAYS_F = /* glsl */`varying vec2 vUv; uniform highp sampler2D uDepth; uniform sampler2D uCloud; uniform vec2 uSP; uniform float uOn;
void main(){ vec2 d=(uSP-vUv)/28.; float s=0.,w=1.; float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))); vec2 u=vUv+d*j; for(int i=0;i<28;i++){ float o=step(1.,textureLod(uDepth,u,0.).r); if(uOn>.5) o*=texture2D(uCloud,u).a; vec2 q=u-uSP; o*=exp(-dot(q,q)*5.); s+=o*w; w*=.965; u+=d; } gl_FragColor=vec4(vec3(s/28.),1.); }`;
// screen-space contact shadows: how much of the hemisphere nearby geometry hides
export const SSAO_F = /* glsl */`varying vec2 vUv; uniform highp sampler2D uDepth; uniform mat4 uInvVP; uniform vec3 uCam; uniform float uAsp,uTan; uniform vec2 uPx;
vec3 wp(vec2 u){ u=(floor(u/uPx+.25)+.5)*uPx; float z=textureLod(uDepth,u,0.).r,d=90000./(90000.-z*89999.); return vec3((u*2.-1.)*uTan*vec2(uAsp,1.),-1.)*d; } // view space: no precision lost far from the origin
void main(){ float z=textureLod(uDepth,vUv,0.).r; if(z>=1.){ gl_FragColor=vec4(1.); return; } vec3 P=wp(vUv); float D=length(P); if(D>900.){ gl_FragColor=vec4(1.); return; }
  vec3 r=wp(vUv+vec2(uPx.x,0.))-P,l=P-wp(vUv-vec2(uPx.x,0.)),t=wp(vUv+vec2(0.,uPx.y))-P,b=P-wp(vUv-vec2(0.,uPx.y)); vec3 N=normalize(cross(dot(r,r)<dot(l,l)?r:l,dot(t,t)<dot(b,b)?t:b)); if(dot(N,P)>0.) N=-N;
  float R=min(.16+D*.075,14.),sr=min(.11,R/(D*uTan*2.)); ivec2 q=ivec2(gl_FragCoord.xy)&3; float j=(float((q.x*5+q.y*3)&15)+.5)/16.,a0=j*6.2832,o=0.;
  for(int i=0;i<12;i++){ float k=(float(i)+j)/12.,a=a0+float(i)*2.39996; vec2 u=vUv+vec2(cos(a)/uAsp,sin(a))*sr*sqrt(k); vec3 v=wp(u)-P; float d=length(v); o+=max(0.,dot(N,v)/max(d,1e-4)-.10)*smoothstep(R*1.6,R*.35,d); }
  float ao=clamp(1.-o/12.*2.3,0.,1.); gl_FragColor=vec4(mix(ao,1.,smoothstep(500.,900.,D))); }`;
// Temporal reconstruction: every frame is drawn a fraction of a pixel off, then added to what earlier frames saw of the same
// surface. Output can be larger than the drawn picture. uRel: screen -> direction from this camera, uPrev: that -> last frame.
export const TAA_F = /* glsl */`varying vec2 vUv; uniform sampler2D uCur,uHist; uniform highp sampler2D uDepth; uniform highp mat4 uRel,uPrev; uniform vec2 uIn,uOut,uJit,uPD; uniform vec4 uPil; uniform float uAsp,uReset,uK;
vec3 E(vec3 c){ c=min(max(c,0.),vec3(4e3)); c/=1.+uK*max(c.r,max(c.g,c.b)); return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0.,-.5)),dot(c,vec3(-.25,.5,-.25))); }
vec3 Dc(vec3 y){ float t=y.x-y.z; vec3 c=max(vec3(t+y.y,y.x+y.z,t-y.y),0.); return c/max(1.-uK*max(c.r,max(c.g,c.b)),.002); }
vec3 hist(vec2 u){ vec2 p=u*uOut,c=floor(p-.5)+.5,f=p-c,w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w=w1+w2; vec2 a=(c-1.)/uOut,b=(c+w2/w)/uOut,d=(c+2.)/uOut;
  vec4 r=vec4(E(texture2D(uHist,vec2(b.x,a.y)).rgb),1.)*w.x*w0.y+vec4(E(texture2D(uHist,vec2(a.x,b.y)).rgb),1.)*w0.x*w.y+vec4(E(texture2D(uHist,b).rgb),1.)*w.x*w.y+vec4(E(texture2D(uHist,vec2(d.x,b.y)).rgb),1.)*w3.x*w.y+vec4(E(texture2D(uHist,vec2(b.x,d.y)).rgb),1.)*w.x*w3.y; return r.rgb/r.a; }
void main(){ vec2 q=vUv*uIn+uJit,c0=floor(q); vec3 m=vec3(0.),m2=vec3(0.),s=vec3(0.); float w=0.,zb=2.,best=0.; vec2 at=vUv; vec3 lo=vec3(9.),hi=vec3(-9.); float kk=2.9;
  for(int i=0;i<9;i++){ vec2 t=c0+vec2(float(i%3),float(i/3))-.5,u=t/uIn; vec3 c=E(texture2D(uCur,u).rgb); vec2 d=t-q; float k=exp(-dot(d,d)*kk); s+=c*k; w+=k; best=max(best,k); m+=c; m2+=c*c; lo=min(lo,c); hi=max(hi,c); float z=textureLod(uDepth,u,0.).r; if(z<zb){ zb=z; at=u; } }
  s/=w; m/=9.; vec3 sd=sqrt(max(m2/9.-m*m,0.)); vec2 v; float d=90000./(90000.-zb*89999.);
  if(abs(d-uPil.z)<2.6&&length((vUv-uPil.xy)*vec2(uAsp,1.))<uPil.w) v=uPD; else { vec4 a=uRel*vec4(at*2.-1.,zb*2.-1.,1.); vec4 p=uPrev*vec4(a.xyz/a.w,1.); v=at-(p.xy/p.w*.5+.5); }
  vec2 h=vUv-v; if(uReset>.5||h.x<0.||h.y<0.||h.x>1.||h.y>1.){ gl_FragColor=vec4(Dc(s),1.); return; }
  float mv=length(v*uOut); vec3 H=hist(h),e=sd*mix(1.5,1.,smoothstep(2.,40.,mv)); vec3 H2=clamp(H,max(lo,m-e),min(hi,m+e)); float dif=length(H-H2)/(H.x+.05);
  float al=mix(.055,.5,smoothstep(1.,40.,mv))*mix(.55,1.,best)+min(dif*.12,.12); gl_FragColor=vec4(Dc(mix(H2,s,clamp(al,.03,.5))),1.); }`;
// last lens: edges smoothed after the film curve, light sharpening, grain that lives in the mid-tones
export const SMALL_F = /* glsl */`varying vec2 vUv; uniform sampler2D uT; uniform vec2 uPx; void main(){ vec3 c=vec3(0.); for(int i=0;i<16;i++) c+=texture2D(uT,vUv+(vec2(float(i&3),float(i>>2))-1.5)*uPx*2.).rgb; gl_FragColor=vec4(c/16.,1.); }`; // the finished picture at an eighth of its size: what a drop of water sees
export const LENS_F = /* glsl */`varying vec2 vUv; uniform sampler2D uT; uniform vec2 uPx; uniform float uTime; uniform vec4 uRain,uIce; uniform sampler2D uNz,uSmall,uWet; uniform vec3 uWetOn,uGlint; /* uWetOn: is there water, one texel; uGlint: the sun on screen, how bright */ uniform float uRT,uAsp,uDrop,uGlow,uDip,uWarp; /* uWarp: the bulge of an action camera's lens */ /* uIce: frost on the goggles, snow instead of rain, desert dust */ // uRain: how much, where the rain comes from on screen, how far off that is
float L(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
float hs(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
// frost: ferns of ice grow in from the rim. xy: how it bends the view, z: how white
vec3 frost(vec2 uv,float k){ vec2 q=(uv-.5)*2.; float e=pow(pow(abs(q.x),4.)+pow(abs(q.y),4.),.25),e0=1.02-k*.40; if(e<e0-.22) return vec3(0.); vec2 p=uv*vec2(uAsp,1.); vec4 a=texture2D(uNz,p*.9),b=texture2D(uNz,p*2.7+a.rg*.22);
  float g=e+(a.r-.5)*.62+(b.g-.5)*.34,m=smoothstep(e0,e0+.26,g); if(m<=0.) return vec3(0.); float v=abs(texture2D(uNz,p*5.5+b.rg*.30).r-.5),w=abs(texture2D(uNz,p*13.+b.gr*.45).g-.5),fern=smoothstep(.10,.0,v)*.6+smoothstep(.09,.0,w)*.45; vec2 n=vec2(b.r-.5,b.g-.5)+vec2(v-.1,w-.1);
  return vec3(n*.055*m,m*clamp(.30+fern*.75+smoothstep(.5,1.,m)*.18,0.,.92)); }
// snowflakes hitting the lens: they stick as little stars and slide off
float flakes(vec2 uv){ vec2 as=vec2(uAsp,1.); float s=0.; for(int k=0;k<2;k++){ float cs=k==0?.10:.055; vec2 g=uv*as/cs+float(k)*5.1,i=floor(g); float h=hs(i+3.*float(k)),u=uRT*(.35+.5*h)+h*7.,n=floor(u),ph=u-n; if(hs(i+n*1.7+8.)>.24) continue; vec2 dir=normalize((uv-uRain.yz)*as+1e-4),q=fract(g)-.5-(vec2(hs(i+n),hs(i+n+5.))-.5)*.5-dir*ph*ph*.3; float r=length(q),an=atan(q.y,q.x)+h*6.; s+=smoothstep(1.,.35,r/(.09+.05*abs(cos(an*3.))))*(1.-ph)*smoothstep(0.,.05,ph); } return s; }
// rain at the speed you fly: every drop is a streak out of the point you are heading for
float rain(vec2 uv){ vec2 d=(uv-uRain.yz)*vec2(uAsp,1.); float r=length(d),a=atan(d.y,d.x)/6.28318+.5,s=0.; for(int k=0;k<3;k++){ float N=floor((k==0?70.:k==1?130.:210.)*(1.+uRain.w*7.)),x=a*N,i=floor(x),h=hs(vec2(i,float(k)*7.+1.)),u=log(r+.03)*(1.3+float(k)*.5)*(1.+uRain.w*3.)-uRT*(5.5-float(k)*1.1)*(.8+.5*h)+h*9.,c=floor(u),f=u-c; if(hs(vec2(i+c*3.1,c))>.42) continue; float px=abs(x-i-.5-(h-.5)*.6)/N*6.28318*r,wd=(k==0?.0016:k==1?.0011:.0008)*(.5+min(r,1.))*(1.+uIce.y*2.4); s+=smoothstep(wd,wd*.2,px)*smoothstep(0.,.12,f)*smoothstep(.62-.30*uIce.y,.30-.16*uIce.y,f)*(k==0?.55:k==1?.38:.24); } return s*smoothstep(.05,.42,r); }
void main(){ vec2 U=vUv; if(uWarp>0.){ vec2 q=(vUv-.5)*vec2(uAsp,1.); U=.5+(vUv-.5)*(1.-uWarp+uWarp*dot(q,q)/(.25*(uAsp*uAsp+1.))); } vec3 fz=vec3(0.); if(uIce.x>.01){ fz=frost(vUv,uIce.x); U+=fz.xy; } U=clamp(U,vec2(.001),vec2(.999)); vec3 m=texture2D(uT,U).rgb; vec3 cn=texture2D(uT,U+vec2(0.,uPx.y)).rgb,cs=texture2D(uT,U-vec2(0.,uPx.y)).rgb,ce=texture2D(uT,U+vec2(uPx.x,0.)).rgb,cw=texture2D(uT,U-vec2(uPx.x,0.)).rgb;
  float nw=L(texture2D(uT,U+vec2(-uPx.x,uPx.y)).rgb),ne=L(texture2D(uT,U+uPx).rgb),sw=L(texture2D(uT,U-uPx).rgb),se=L(texture2D(uT,U+vec2(uPx.x,-uPx.y)).rgb),M=L(m),n=L(cn),s=L(cs),e=L(ce),w=L(cw); float lo=min(M,min(min(min(n,s),min(e,w)),min(min(nw,ne),min(sw,se)))),hi=max(M,max(max(max(n,s),max(e,w)),max(max(nw,ne),max(sw,se)))),rg=hi-lo; vec3 c=m;
  if(rg>max(.045,hi*.12)){ vec2 d=vec2(-((nw+ne)-(sw+se)),(nw+sw)-(ne+se)); float rd=max((nw+ne+sw+se)*.03125,.0078); d=clamp(d/(min(abs(d.x),abs(d.y))+rd),-8.,8.)*uPx; vec3 a=.5*(texture2D(uT,U+d*(1./3.-.5)).rgb+texture2D(uT,U+d*(2./3.-.5)).rgb),b=a*.5+.25*(texture2D(uT,U-d*.5).rgb+texture2D(uT,U+d*.5).rgb); float lb=L(b); c=mix(m,lb<lo||lb>hi?a:b,.38)+clamp((m*4.-cn-cs-ce-cw)*.09,-.05,.05); }
  else c=m+clamp((m*4.-cn-cs-ce-cw)*.14,-.045,.045);
  if(uWetOn.x>0.){ vec4 f=texture2D(uWet,vUv); vec2 as=vec2(uAsp,1.),e=uWetOn.yz; float m=uWetOn.x*(1.-min(1.,f.g))*smoothstep(.16,.62,length((vUv-uRain.yz)*as)+(texture2D(uNz,vUv*as*.6).r-.5)*.22); /* breath and fine spray too small to see one by one: a haze that running drops wipe clean */
    if(m>.01){ vec2 b=vec2(.006/uAsp,.006); vec3 h=(texture2D(uSmall,vUv+b).rgb+texture2D(uSmall,vUv-b).rgb+texture2D(uSmall,vUv+vec2(b.x,-b.y)).rgb+texture2D(uSmall,vUv+vec2(-b.x,b.y)).rgb)*.25; c=mix(c,h*.97+.018,m*.42); }
    if(f.r>.17){ vec2 g=vec2(texture2D(uWet,vUv+vec2(e.x,0.)).r-texture2D(uWet,vUv-vec2(e.x,0.)).r,texture2D(uWet,vUv+vec2(0.,e.y)).r-texture2D(uWet,vUv-vec2(0.,e.y)).r)/(2.*e.y); vec2 sl=g*f.b/max(f.r,.001); float n=length(sl); sl*=min(1.,1.7/max(n,.001)); n=min(n,1.7); /* the slope of the water, whatever its size */
      float a=smoothstep(.19,.33,f.r),rim=1.-smoothstep(.22,.60,f.r); vec2 w=vUv-sl*(.030+.055*n*n)/as; vec2 wm=1.-abs(1.-abs(w)); vec3 k=mix(texture2D(uT,wm).rgb,texture2D(uSmall,wm).rgb,smoothstep(.08,.50,n)); k*=1.04-.42*rim*smoothstep(.5,1.3,n); /* light that meets the rim too steeply never gets through */
      vec2 sd=(w-uGlint.xy)*as; k+=vec3(1.,.93,.80)*uGlint.z*exp(-dot(sd,sd)*260.)*2.2; c=mix(c,k,a); } }
  if(fz.z>0.){ vec3 so=(texture2D(uT,U+uPx*vec2(9.,4.)).rgb+texture2D(uT,U-uPx*vec2(9.,4.)).rgb+texture2D(uT,U+uPx*vec2(-5.,9.)).rgb+texture2D(uT,U-uPx*vec2(-5.,9.)).rgb)*.25; c=mix(c,so*.55+vec3(.80,.90,1.)*(.20+.36*L(so)),fz.z); } // ice blurs and scatters what is behind it
  if(uIce.z>0.){ vec2 p=vUv*vec2(uAsp,1.),q=vUv-.5; float d=smoothstep(.46,.70,texture2D(uNz,p*7.).b*.6+texture2D(uNz,p*1.3).r*.5),e=smoothstep(.03,.24,dot(q*vec2(.85,1.),q)+(texture2D(uNz,p*.8).g-.5)*.20),sc=smoothstep(.52,.72,texture2D(uNz,vec2(p.x*.7+p.y*.25,p.y*6.-p.x*2.)).g)*smoothstep(.35,.6,texture2D(uNz,p*.9+.4).r); c=mix(c,vec3(.78,.57,.37)*(.32+.62*L(c)),min(.85,e*.42+d*e*.38+sc*e*.25)*uIce.z); vec2 g=p/.055,gi=floor(g); float gh=hs(gi+3.); c*=1.-.38*uIce.z*step(.91,gh)*smoothstep(.02,.12,dot(q,q))*smoothstep(1.2,.3,length(fract(g)-.5-(vec2(hs(gi),hs(gi+7.))-.5)*.6)/(.05+.10*hs(gi+11.))); /* grit stuck to it */ }
  if(uIce.y>0.&&uRain.x>0.&&uDrop>0.) c=mix(c,vec3(.95,.97,1.)*(.55+.45*L(c)),flakes(vUv)*uIce.y*uDrop*.8);
  if(uIce.w>0.){ vec2 p=(vUv-vec2(.5,.42))*vec2(uAsp,1.); float r=length(p),n=0.; vec2 dr=p/max(r,.001); /* inside the cloud: torn vapour rushing past, lit from within */
    for(int k=0;k<3;k++){ float f=fract(uRT*.55+float(k)/3.),z=mix(1.5,.22,f); vec2 q=p*z+vec2(float(k)*.37+floor(uRT*.55+float(k)/3.)*.23,float(k)*.61); float a=textureLod(uNz,q*.30,3.5).r*.60+textureLod(uNz,q*.80,3.).g*.28+textureLod(uNz,q*1.9,2.5).b*.12; n+=a*(1.-abs(f*2.-1.)); } n/=1.5; float d=smoothstep(.38,.60,n),v=clamp(uIce.w*1.75-.75*(1.-d)*step(uIce.w,.999)-.10*(1.-d),0.,1.); vec3 fog=mix(vec3(.045,.058,.080),vec3(.25,.30,.36),d)*(1.-.45*r); fog+=vec3(.62,.74,1.)*uGlow*(.16+.80*d)*exp(-dot(p-vec2(.25,.18),p-vec2(.25,.18))*1.6); c=mix(c,fog,v); }
  if(uRain.x>0.){ c=mix(c,vec3(.80,.87,.94)*(.45+.75*L(c)),rain(vUv)*uRain.x*(uDrop>.3?.20:.55)); }
  float g=L(c); vec2 p=floor(gl_FragCoord.xy/1.35); float k=hs(p+floor(uTime*24.)*17.)+hs(p*1.7+floor(uTime*24.)*31.+5.)-1.; c+=k*.007*(.25+smoothstep(0.,.35,g)*smoothstep(1.,.5,g)); gl_FragColor=vec4(c*(1.-uDip)*(1.-uDip*.5),1.); }`;
export const FINAL_F = /* glsl */`varying vec2 vUv; uniform sampler2D uScene,uBloom,uRays; uniform highp sampler2D uDepth; uniform mat4 uInvVP,uPrevVP; uniform float uExp,uMB,uTime,uFlash,uHurt,uSat,uCA,uAsp,uSunVis,uCon,uDof,uFoc,uFear; uniform vec3 uCamP; uniform vec4 uPil; uniform vec2 uSP; uniform sampler2D uAdapt,uLoc; uniform vec2 uFilm; uniform float uNightG,uGog; uniform vec2 uGS; /* x: how much of the reference film's look (detailed gorge), y: its exposure */
bool pil(vec2 u,float z){ float d=90000./(90000.-z*89999.); return abs(d-uPil.z)<2.6&&length((u-uPil.xy)*vec2(uAsp,1.))<uPil.w; }
 uniform vec3 uSunCol,uTintS,uTintH;
uniform float uPunch; /* how hard the print is: deep shadows, clean lights */
vec3 film(vec3 v){ v=mat3(.842479062,.0423282423,.0423756549,.0784336,.878468636,.0784336,.0792237451,.0791661275,.879142974)*v; v=clamp((log2(max(v,1e-10))+12.47393)/16.5,0.,1.); vec3 a=v*v,b=a*a; v=15.5*b*a-40.14*b*v+31.96*b-6.868*a*v+.4298*a+.1191*v-.00232;
  v=pow(max(v,0.),vec3(mix(1.36,1.16,uFilm.x)+.24*uPunch)); float g=dot(v,vec3(.2126,.7152,.0722)); v=g+(v-g)*uSat; v=mat3(1.196879,-.0528968518,-.0529716355,-.0980208811,1.15190313,-.0980434501,-.0990297441,-.0989611768,1.15107367)*v; return pow(clamp(v,0.,1.),vec3(2.2)); }
/* sunlight on a worn goggle lens. d: from the sun, u: on the lens (short side = 1) */
float h1(vec2 p){ p=fract(p*vec2(.1031,.1130)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
vec3 lens(vec2 d,vec2 u,float on){ float r=length(d); vec2 n=d/max(r,1e-4); float a=atan(d.y,d.x);
  vec3 g=vec3(1.,.70,.40)*(.030+.20*exp(-r*1.7))+vec3(1.,.86,.66)*.34*exp(-r*6.5)*on; /* the veil, and the bright core */
  float st=.5+.5*sin(a*7.+2.*sin(a*3.+1.)); st*=.5+.5*sin(a*19.+3.*sin(a*5.)); g+=vec3(1.,.80,.56)*st*st*.26*exp(-r*2.6)*(.35+.65*on); /* wipe marks smear it into rays */
  float sc=0.; for(int k=0;k<3;k++){ float s=k==0?3.2:k==1?6.5:12.; vec2 p=u*s+float(k)*7.3,i=floor(p),f=fract(p)-.5; float w=h1(i+3.1)*3.1416; vec2 t=vec2(cos(w),sin(w)); f-=(vec2(h1(i+9.),h1(i+17.))-.5)*.3; float al=dot(f,t),ac=dot(f,vec2(-t.y,t.x))+al*al*(h1(i+5.)-.5)*.9;
    sc+=smoothstep(.0022*s,.0006*s,abs(ac))*smoothstep(.36,.12,abs(al))*pow(abs(dot(vec2(-t.y,t.x),n)),9.)*h1(i+23.); } g+=vec3(1.,.88,.70)*sc*.62*exp(-r*2.); /* hairline scratches light up in rings round the sun */
  vec2 q=u*21.,qi=floor(q),qf=fract(q)-.5-(vec2(h1(qi),h1(qi+4.))-.5)*.6; float sz=.03+.12*pow(h1(qi+8.),4.); g+=vec3(1.,.85,.62)*smoothstep(sz,sz*.3,length(qf))*step(.55,h1(qi+2.))*.40*exp(-r*2.4); /* dust and dried drops */
  return g; }
float ghost(vec2 c,float r,float s){ vec2 q=(vUv-c)*vec2(uAsp,1.); return smoothstep(r,r-s,length(q)); }
void main(){ vec2 q=vUv-.5; float r2=dot(q,q); float z=textureLod(uDepth,vUv,0.).r; vec4 a=uInvVP*vec4(vUv*2.-1.,z*2.-1.,1.); vec4 p=uPrevVP*vec4(a.xyz/a.w,1.); vec2 vel=(vUv-(p.xy/p.w*.5+.5))*uMB; float l=length(vel); vel*=min(1.,.075/max(l,1e-5));
  bool me=pil(vUv,z); if(me) vel*=0.; vec3 c=vec3(0.); float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))); vec2 ca=q*r2*uCA;
  if(l>.0006){ float w=0.; for(int i=0;i<9;i++){ vec2 u=vUv-vel*((float(i)+j)/9.-.5); float zz=textureLod(uDepth,u,0.).r; float k=pil(u,zz)&&!me?.0:1.; c+=vec3(texture2D(uScene,u+ca).r,texture2D(uScene,u).g,texture2D(uScene,u-ca).b)*k; w+=k; } c/=max(w,1.); if(w<.5) c=texture2D(uScene,vUv).rgb; }
  else c=vec3(texture2D(uScene,vUv+ca).r,texture2D(uScene,vUv).g,texture2D(uScene,vUv-ca).b);
  if(uDof>0.){ float d0=length(a.xyz/a.w-uCamP),R=min(.013,.021*uDof*abs(1./uFoc-1./d0)*uFoc*(d0<uFoc?.7:1.)); float w=1.; if(R>.0008) for(int i=0;i<22;i++){ float k=float(i)+.5,r=sqrt(k/22.),an=k*2.39996+j*6.28; vec2 u=vUv+vec2(cos(an)/uAsp,sin(an))*r*R; vec4 e=uInvVP*vec4(u*2.-1.,textureLod(uDepth,u,0.).r*2.-1.,1.); float d=length(e.xyz/e.w-uCamP),q=d<d0*.8?clamp(.021*uDof*abs(1./uFoc-1./d)*uFoc/max(r*R,1e-5),0.,1.):1.; vec3 s=min(texture2D(uScene,u).rgb,vec3(60.)); c+=s*q; w+=q; } c/=w; }
  vec3 b=texture2D(uBloom,vUv).rgb; c=mix(c,b,.02); c+=max(b-2.6,0.)*.03; c+=max(b-1.4/max(uExp,.01),0.)*vec3(.16,.045,.012); /* halation: red light scattered back by the film base */
  // inside the gorge the walls hide the sun: look at the depth where it stands
  float sv=uSunVis,rk=uSunVis; if(uFilm.x>0.){ float o=0.; for(int i=0;i<9;i++){ vec2 q=uSP+(vec2(float(i%3),float(i/3))-1.)*vec2(.012/uAsp,.012); if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.) o+=step(1.,textureLod(uDepth,q,0.).r); } o/=9.; sv*=mix(1.,o,uFilm.x); rk*=mix(1.,.10+.40*o,uFilm.x); }
  c+=uSunCol*texture2D(uRays,vUv).r*.09*rk;
  if(sv>.01){ vec2 s=.5-uSP; vec3 fl=vec3(0.); fl+=vec3(.5,.7,1.)*ghost(uSP+s*1.45,.05,.02)*.035; fl+=vec3(1.,.6,.3)*ghost(uSP+s*1.75,.09,.04)*.022; fl+=vec3(.4,1.,.7)*ghost(uSP+s*.6,.028,.01)*.03; fl+=vec3(1.,.4,.6)*ghost(uSP+s*2.25,.15,.03)*.014; vec2 sq=(vUv-uSP)*vec2(uAsp,1.); fl+=vec3(1.,.8,.55)*exp(-abs(sq.y)*170.)*exp(-abs(sq.x)*3.2)*.05; c+=fl*uSunCol*sv*.30; }
  { float ga=texture2D(uAdapt,vec2(.5)).r,g0=exp2(ga); float e=clamp(pow(.60/max(g0*uExp,1e-3),.84),.6,7.); float lo=0.; for(int i=0;i<5;i++) lo+=dot(texture2D(uLoc,vUv+vec2(i==1?.03:i==2?-.03:0.,i==3?.05:i==4?-.05:0.)).rgb,vec3(.2126,.7152,.0722))*.2; e*=clamp(pow(max(lo,1e-4)/g0,-.11),.93,1.35); c*=mix(e*uExp,uFilm.y*clamp(e*uExp/max(uFilm.y,1e-6),.8,1.35),uFilm.x); }
  /* moonlight: the day picture stopped far down and turned blue, warm lights left alone, stars in the open sky */
  if(uNightG>0.){ float l=dot(c,vec3(.25,.6,.15)),hot=smoothstep(.25,1.2,(c.r-c.b)-l*.45); vec3 n=mix(vec3(l),c,me?.62:.30)*vec3(.135,.22,.43)*(me?2.1:1.); n=z>=.9999999?n*.42:n*(1.+2.2*exp(-dot(n,vec3(.25,.6,.15))*uFilm.y*9.)); /* eyes used to the dark: shade keeps its shapes */ if(z>=.9999999){ vec3 d=normalize(a.xyz/a.w-uCamP); vec2 sp=vec2(atan(d.x,-d.z)*150.,asin(d.y)*150.),ce=floor(sp),fr=fract(sp)-.5; float h=fract(sin(dot(ce,vec2(12.98,78.23)))*43758.5); n+=vec3(.8,.9,1.)*smoothstep(.16,.0,length(fr))*step(.965,h)*(.25+2.*fract(h*97.))*smoothstep(.02,.25,d.y); } if(me){ hot=0.; n*=1.35/(1.+9.*dot(n,vec3(.25,.6,.15))*uFilm.y); } c=mix(n,c,hot); }
  c*=1.-r2*.30; c=film(c); c=mix(c,c*c*(3.-2.*c),.24*(1.-uFilm.x));
  if(uFilm.x<.99){ vec3 c0=c; float gn=max(c.g-max(c.r*.97,c.b),0.); c.g-=gn*.42; c.r+=gn*.16; c*=1.-.55*smoothstep(0.,.22,gn); float yl=max(min(c.r,c.g)-c.b*1.9,0.); c.b+=yl*.16; c*=1.-.30*smoothstep(.02,.30,yl); c=mix(c,c0,uFilm.x); } /* film greens: olive and deep, never lime */ float g=dot(c,vec3(.2126,.7152,.0722)); c=mix(c,vec3(g),uCon*(1.-.6*uFilm.x)); c=max(mix(vec3(g),c,1.+.24*uFilm.x),0.); c+=uTintS*(1.-g)*(1.-g)*.012+uTintH*g*.02;
  if(uGog>.004){ float o=1.,in_=step(0.,uGS.x)*step(uGS.x,1.)*step(0.,uGS.y)*step(uGS.y,1.); if(in_>.5){ o=0.; for(int i=0;i<9;i++) o+=step(.9999999,textureLod(uDepth,uGS+(vec2(float(i%3),float(i/3))-1.)*vec2(.012/uAsp,.012),0.).r); o/=9.; } else o=mix(1.,.45,uFilm.x);
    vec2 as=vec2(uAsp,1.),d=(vUv-uGS)*as,s=.5-uGS; vec3 v=lens(d,vUv*as,o)*mix(.22,1.,o); float gr=length((vUv-uGS-s*.34)*as),g2=length((vUv-uGS-s*1.62)*as); v+=(vec3(1.,.52,.20)*smoothstep(.060,.045,gr)*.13+vec3(.35,.75,1.)*smoothstep(.17,.155,g2)*(.25+.75*smoothstep(.10,.165,g2))*.060)*o; /* the sun again, bounced between the two panes */
    c=1.-(1.-min(c,1.))*(1.-min(v*uGog,.85)); }
  c=mix(c,vec3(g)*vec3(.94,.98,1.05),uFear*.16); c*=1.-uFear*smoothstep(.10,.50,dot(q*vec2(1.,.9),q*vec2(1.,.9)))*.62; c=mix(c,vec3(1.),uFlash); c=mix(c,vec3(g*.9,g*.12,g*.1),uHurt*(.35+r2*1.6));
  c=pow(max(c,0.),vec3(1./2.2)); gl_FragColor=vec4(c,1.); }`;

// ---------- effects ----------
export const GATE_V = `varying vec3 vL,vP; varying vec3 vN; void main(){ vL=position; vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`;
// rings keep a minimum on-screen thickness (uPxW, radians) so distant gates never thin out to nothing
export const RING_V = /* glsl */`uniform vec3 uCam; uniform float uPxW,uTube; varying vec3 vL,vP,vN; void main(){ vec3 c=modelMatrix[3].xyz; float s=length(modelMatrix[0].xyz); float t=max(uTube,distance(c,uCam)*uPxW/s); vec3 q=position+normal*(t-uTube); vL=position; vec4 w=modelMatrix*vec4(q,1.); vP=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`;
export const GATE_F = /* glsl */`varying vec3 vL,vP,vN; uniform vec3 uCol,uCam; uniform float uTime,uA,uNext; void main(){ float f=abs(dot(normalize(uCam-vP),normalize(vN))); float an=atan(vL.y,vL.x);
  float run=smoothstep(.80,1.,fract(an*.4775-uTime*.9)),q=fract(an*.63662+.5),w=min(q,1.-q); if(uNext>.5&&w<.045) discard; vec3 c=uCol*mix(vec3(1.),vec3(1.,.09,.03),uNext*step(.21,w)); c*=1.+uNext*run*.8; /* four arcs, white with a red heart */ c=mix(uCol*.01,c,smoothstep(.50,.66,f)); gl_FragColor=vec4(c,uA); }`;
export const SHAFT_V = /* glsl */`uniform vec3 uCam,uAt; varying vec2 vQ; void main(){ vQ=vec2(position.x*2.,position.y); vec3 d=uAt-uCam; float D=length(d.xz); vec3 r=normalize(vec3(-d.z,0.,d.x)+vec3(1e-4,0.,0.)); vec3 p=uAt+r*position.x*max(5.,D*.022)+vec3(0.,position.y*max(150.,D*.55),0.); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`;
export const SHAFT_F = /* glsl */`varying vec2 vQ; uniform vec3 uCol; uniform float uA,uTime; void main(){ float e=1.-abs(vQ.x),y=1.-vQ.y; float a=smoothstep(0.,1.,e)*y*y*.62+smoothstep(.72,.95,e)*y*.35; vec3 c=mix(uCol,vec3(uCol.r)*vec3(1.,.93,.80),smoothstep(.55,.85,e)*.85); gl_FragColor=vec4(c*(1.+.4*smoothstep(.75,1.,fract(vQ.y*3.+uTime*.8))),min(1.,a*1.25)*uA); }`;
export const TRAIL_V = `attribute float a; attribute float side; varying float vA,vS; varying vec3 vP; void main(){ vA=a; vS=side; vP=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`;
export const TRAIL_F = COMMON + /* glsl */`varying float vA,vS; varying vec3 vP; uniform vec3 uCol; void main(){ float e=1.-vS*vS; float n=texture2D(uNoise,vP.xz*.045+vP.y*.03).b*.6+texture2D(uNoise,vP.zy*.013).g*.6; float al=vA*e*e*smoothstep(.36,.82,n+e*.2)*.06;
#ifndef SMOKE
 if(al<.004) discard;
#endif
 float dc=distance(vP,uCam); al*=smoothstep(5.,16.,dc); vec3 c=mix(uCol,vec3(.75),.93)*(uSunCol*.35+uAmb)*(.75+.4*n);
#ifdef SMOKE
  al=vA*e*e*(.10+1.15*smoothstep(.34,.80,n))*.62*smoothstep(3.,14.,dc); c=mix(uCol,vec3(.75),.42+.2*e*n)*(uSunCol*.30+uAmb*1.1+.10)*(.7+.5*n);
#endif
 gl_FragColor=vec4(air(c,vP),al*.8); }`;
export const STREAK_V = /* glsl */`attribute vec3 off; uniform vec3 uCam,uVel; uniform float uLen,uB; varying float vA; void main(){ vec3 p=mod(off-uCam+uB*.5,uB)-uB*.5; float d=length(p); vec3 dir=normalize(uVel); vec3 sd=normalize(cross(dir,p+vec3(.001))); vec3 w=uCam+p+dir*position.y*uLen+sd*position.x*.012*(1.+d*.05); vA=smoothstep(uB*.5,uB*.2,d)*smoothstep(1.5,5.,d); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`;
export const STREAK_F = `varying float vA; uniform vec3 uCol; uniform float uA; void main(){ gl_FragColor=vec4(uCol,vA*uA); }`;
export const PUFF_V = `attribute vec3 vel; attribute vec2 dat; uniform float uAge,uPx; varying float vA; void main(){ float t=uAge; vec3 p=position+vel*(1.-exp(-t*2.2))/2.2+vec3(0.,-2.2*t*t*dat.y,0.); vec4 m=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; gl_PointSize=min(uPx*dat.x*(1.+t*3.)/max(-m.z,.5),420.); vA=exp(-t*1.5)*(1.-exp(-t*30.)); }`;
export const PUFF_F = `varying float vA; uniform vec3 uCol; void main(){ vec2 q=gl_PointCoord-.5; float a=smoothstep(.5,.0,length(q)); gl_FragColor=vec4(uCol,a*a*vA*.6); }`;
export const FALL_F = COMMON + /* glsl */`varying vec3 vL,vP,vN; uniform float uLenY; void main(){ float x=vL.x; float y=vL.y; float n=texture2D(uNoise,vec2(x*.03,y*.006+uTime*.10)).b*.5+texture2D(uNoise,vec2(x*.09,y*.02+uTime*.33)).b*.6; float a=smoothstep(.42,.75,n+.15)*(1.-pow(abs(x)/(4.+(1.-y/uLenY)*8.),2.)); if(a<.01) discard; float sh=bigShadow(vP.xz,y); vec3 c=vec3(.62)*(uSunCol*sh*.4+uAmb*.6)*(.4+.6*sh); a*=smoothstep(0.,25.,y)*.6+.4; gl_FragColor=vec4(air(c,vP),clamp(a,0.,1.)*.42); }`;

// ---------- the corridor: scanned cliffs, river, ice, road ----------
const GORGE_C = /* glsl */`
uniform highp sampler2DArray uKD,uKN;
float sideU(float s,float sd){ return sd<.5?s:-s+17.; }
// two scans, chosen by broad noise; the rock that stands proud wins at the seam
vec2 pickK(vec2 u){ float n=textureLod(uNoise,u*.37+.13,0.).r,m=textureLod(uNoise,u*.21+.57,0.).g; return vec2(smoothstep(.55,.63,n),smoothstep(.44,.54,m)); }
float relief(vec2 u,float l){ vec2 k=pickK(u); vec2 v=u*1.0,w=u*.83+vec2(.37,.21); float a=mix(textureLod(uKN,vec3(v,0.),l).b,textureLod(uKN,vec3(w,0.),l).b,k.y),b=textureLod(uKN,vec3(v,1.),l).b; return mix(a,b,k.x); }
`;
// Cliffs break along joints and bedding: flat-faced blocks in courses, each set forward or back and tipped a little, with sharp steps between.
const BLOCKS = /* glsl */`
vec3 bh(vec2 i){ uvec2 q=uvec2(ivec2(i)+20000); uint h=q.x*374761393u+q.y*668265263u; h=(h^(h>>13))*1274126177u; h^=h>>16; return vec3(uvec3(h&1023u,(h>>10)&1023u,(h>>20)&1023u))/1023.; }
float bc(vec2 i,vec2 f){ vec3 a=bh(i); return (a.x-.5)*2.+(a.y-.5)*f.x*1.1+(a.z-.62)*f.y*1.3; }
float br(float r,float x,float y,float e){ x+=bh(vec2(r,77.)).x*7.; float j=floor(x),t=x-j,m=.34+.32*bh(vec2(j,r+300.)).y; return mix(bc(vec2(j,r),vec2(t,y)),bc(vec2(j+1.,r),vec2(t-1.,y)),smoothstep(m-e,m+e,t)); }
float blk(vec2 p,vec2 z,vec2 e){ p/=z; p.y+=p.x*.11+.10*sin(p.x*1.7); float j=floor(p.y),t=p.y-j; return mix(br(j,p.x,t,e.x),br(j+1.,p.x,t-1.,e.x),smoothstep(.5-e.y,.5+e.y,t)); }
`;
// where a point of the corridor is: c along (path points), v 0..1 across the floor, 1..2 up the wall, 2..3 back over the rim
const GORGE_AT = BLOCKS + /* glsl */`uniform sampler2D uPath; uniform float uPN; uniform vec2 uHD; /* path points between which the detailed gorge stands in front (hd.js) */
float hdIn(float c){ return smoothstep(uHD.x,uHD.x+3.,c)*(1.-smoothstep(uHD.y-3.,uHD.y,c)); }
vec4 row(int r,float c){ c=clamp(c,0.,uPN-1.001); int i=int(c); return mix(texelFetch(uPath,ivec2(i,r),0),texelFetch(uPath,ivec2(i+1,r),0),c-float(i)); }
float lean(float s,float h,float sd){ return 2.+13.*(1.-exp(-max(0.,h)/75.))+2.2*smoothstep(27.,31.,h+5.*sin(s*.013+sd))+2.8*smoothstep(57.,62.,h+7.*sin(s*.009+sd*2.))+.9*sin(s*.067+h*.05+sd*3.)+.6*sin(s*.151-h*.09); }
vec3 at(float c,float v,float sd,float bump,out vec4 q){
  vec4 A=row(0,c),B=row(1,c),E=row(2,c),M=row(3,c); float sg=sd*2.-1.; vec2 R=normalize(B.xy); float a=sd<.5?E.x:E.y,top=sd<.5?E.z:E.w,w=B.w,s=A.w; a=mix(9.,a,smoothstep(.0,.25,w)); if(M.x>.02) a=mix(a,min(a,9.),M.x*(1.-smoothstep(.05,.3,w))); float h=0.,o,y; float H=max(top-A.y,2.),gone=1.-smoothstep(.40,.85,w); /* where a canyon begins the walls grow out of the hillside */
  if(v<=1.){ o=a*v; if(w>.05) o=(a+2.4+gone*13.)*v; float n=textureLod(uNoise,(A.xz+R*o*sg)/38.,0.).r-.5; y=A.y+n*1.1*bump*(1.-M.x)*(1.-M.y)+(pow(v,5.)*1.5+pow(v,2.6)*3.4*M.z+n*1.2*M.z*bump)*(1.-M.y)*smoothstep(.1,.5,w)-M.y*.6; if(M.x>.02) y=mix(y,A.y+.35-smoothstep(4.6,9.,o)*(3.2*(1.-smoothstep(.1,.4,w))),M.x); }
  else { float k=min(v-1.,1.); h=H*k; vec2 u=vec2(sideU(s,sd),-(A.y+h))/56.; float r=bump>0.?clamp(blk(u*56.,vec2(27.,19.),vec2(.035,.05))*2.5+blk(u*56.+300.,vec2(10.5,7.),vec2(.08,.11))*.85,-5.5,2.6)*smoothstep(0.,3.,h)*smoothstep(.05,.4,w):0.; o=a+lean(s,h,sd)+1.6-r+gone*13.; y=A.y+h;
    o+=10.*hdIn(c); if(v>2.){ float t=v-2.; o+=t*20.; vec2 p=A.xz+R*o*sg; float g=terrainH(p,2.); y=mix(max(A.y+H,g+.3),g-1.2,t)-gone*6.*t; } }
  if(v<=1.) y-=5.*hdIn(c);
  if(v>1.) y-=(1.-smoothstep(3.,20.,top-A.y))*24.*smoothstep(1.,1.06,v); // the hill falls away here: no wall to stand up
  if(v>1.) y-=(1.-smoothstep(.10,.38,w))*(h+9.); // and where a canyon starts or ends its walls come up out of the ground, never as a loose slab standing in a meadow
  if(v<=1.) H=mix((E.z+E.w)*.5-A.y,H,v*v);
  if(v<=1.) y-=gone*3.4*(1.-M.x)*step(.0301,w);
  if(v>.5&&v<=1.&&gone>0.&&w>.03&&bump>0.){ float g=terrainH(A.xz+R*o*sg,2.)-.4; y=mix(y,min(y,g),smoothstep(.55,.95,v)*gone); } // the shoulder sinks into the hill instead of ending in a kerb
  q=vec4(s,h,o*sg,H); return vec3(A.x+R.x*o*sg,y,A.z+R.y*o*sg); }
`;
export const GORGE_V = COMMON + GORGE_C + GORGE_AT + /* glsl */`
attribute float start; varying vec3 vP,vG; varying vec4 vS,vW; varying vec3 vT,vB; varying vec2 vR; varying float vHD;
#ifdef DEPTH
uniform mat4 uSMat;
#endif
void main(){ float c=start+position.x*16.,v=position.y,sd=position.z; vec4 q,z; vec3 P=at(c,v,sd,1.,q); vP=P; vS=q; vW=row(3,c); vHD=hdIn(c)*step(1.0001,v)*smoothstep(80.,55.,q.y); vR=normalize(row(1,c).xy); float w=row(1,c).w; vT=vec3(sd,v,w);
  if(w<.03&&(v>1.||vW.x<.03)){ gl_Position=vec4(2.,2.,2.,1.); vG=vB=vec3(0.,1.,0.); return; }
#ifdef DEPTH
  gl_Position=uSMat*vec4(P,1.);
#else
  float e=.02; float v2=v<=1.?min(v+e,1.):min(v+e,v>=2.?3.:2.),v1=v<=1.?max(v-e,0.):max(v-e,v>2.?2.001:1.001); vec3 a=at(c+.12,v,sd,0.,z)-at(c-.12,v,sd,0.,z),b=at(c,v2,sd,0.,z)-at(c,v1,sd,0.,z); vec3 G=normalize(cross(a,b)); vG=sd<.5?G:-G; vB=vG;
  if(v>1.&&v<2.&&w>.05){ vec3 a1=at(c+.10,v,sd,1.,z)-at(c-.10,v,sd,1.,z),b1=at(c,min(v+.006,2.),sd,1.,z)-at(c,max(v-.006,1.001),sd,1.,z); vB=normalize(cross(a1,b1)); if(sd>=.5) vB=-vB; }
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
#endif
}`;
// ---------- things lying and growing along the flight line, placed by the GPU: slot = (step along, number within the step) ----------
const STREW = /* glsl */`attribute vec2 slot; uniform float uIdx,uRows,uStones; varying vec3 vP;
#ifdef DEPTH
uniform mat4 uSMat;
#endif
vec3 hv(float a,float b){ uint h=uint(int(a)*3+11)*374761393u+uint(int(b)*7+int(uStones)*977)*668265263u; h=(h^(h>>13))*1274126177u; h^=h>>16; return vec3(uvec3(h&1023u,(h>>10)&1023u,(h>>20)&1023u))/1023.; }
// finds a spot; returns its size factor (0: nothing here). M: road, water, ice, forest. up: 1 on open floor, 0 on a wall
float spot(out vec3 P,out vec3 r1,out vec3 r2,out vec4 M,out float up){ float c=uIdx+slot.x; P=vec3(0.); up=1.; M=vec4(0.); r1=hv(c,slot.y); r2=hv(c+5000.,slot.y+300.); if(c<2.||c>uPN-4.) return 0.; float cc=c+r1.x-.5,sd=step(.5,r2.x),w=row(1,cc).w; M=row(3,cc); vec4 q; float k=1.;
  if(w>.12){ float v=uStones>.5?1.-.42*r1.y*r1.y*r1.y:1.-.95*r1.y*r1.y; if(uStones<.5&&r2.y>.80){ v=1.03+.9*r1.y; up=0.; } if(M.y>.4&&v<.90) return 0.; if(M.x>.1&&v<.62) v=.62+.38*r1.y; P=at(cc,v,sd,1.,q); if(up<.5) P-=normalize(vec3(row(1,cc).x,0.,row(1,cc).y))*(sd*2.-1.)*-.4; }
  else { vec4 A=row(0,cc); vec2 R=normalize(row(1,cc).xy); float o=(M.x>.1?6.:0.)+r1.y*(uStones>.5?30.:42.); vec2 p=A.xz+R*o*(sd*2.-1.); P=vec3(p.x,terrainH(p,2.),p.y); if(M.x>.1&&o<9.2) P=at(cc,min(o/9.,1.),sd,1.,q); k=.9; if(w>.03) return 0.; }
  return k*(1.-smoothstep(uRows*.72,uRows*.98,slot.x)); }
`;
export const PLANT_V = COMMON + GORGE_C + GORGE_AT + STREW + /* glsl */`uniform float uSnowLine; varying vec2 vU; varying vec3 vT,vC; varying float vY,vK;
void main(){ vec3 P,a,b; vec4 M; float up; float k=spot(P,a,b,M,up); gl_Position=vec4(2.,2.,2.,1.); vP=P; vU=vec2(0.); vT=vec3(1.); vC=vec3(1.); vY=0.; vK=0.; if(k<=0.||M.z>.2) return; float n=textureLod(uNoise,P.xz/70.,0.).g; if(P.y>uSnowLine-420.+n*500.) return; if(up>.5||a.z>smoothstep(.22,.55,n)*.9+.22) return; // only on the cliffs: the floor is bare
  float alp=smoothstep(1500.,2200.,P.y); float kd=up<.5?(b.z<.34?0.:b.z<.60?6.:b.z<.86?4.:2.):b.z<.36?0.:b.z<.60?1.:b.z<.72?6.:b.z<.82?7.:b.z<.90?3.:b.z<.95?4.:mix(2.,0.,step(.4,alp)); float big=kd==3.||kd==4.||kd==5.?1.35:kd==2.?1.15:1.; float S=(1.1+1.5*b.y)*big*k*(up<.5?.75+.8*a.y:1.)*(1.-.35*alp);
#ifdef DEPTH
  vec3 v=uSun;
#else
  vec3 v=normalize(uCam-P);
#endif
  float el=degrees(asin(clamp(v.y,-1.,1.))); float rw=el<30.+a.x*8.?0.:1.; vec3 rt=normalize(vec3(v.z,0.,-v.x)+vec3(1e-5,0.,0.)),u2=cross(v,rt); float fl=a.x<.5?-1.:1.; vec3 ce=P+vec3(0.,S*.5-.10*S,0.); vec3 X=ce+rt*position.x*S+u2*position.y*S; X.xz+=vec2(sin(uTime*2.3+P.x*.3),cos(uTime*1.9+P.z*.3))*.03*S*(position.y+1.);
  vP=X; vU=vec2((kd+.5+position.x*.495*fl)/8.,(rw+.5-position.y*.495)/2.); vT=vec3(rt.x*fl,rt.z*fl,0.); vY=position.y*.5+.5; vK=kd; vC=mix(vec3(.66,.84,.50),vec3(.86,.84,.54),alp)*(.65+.45*a.y);
#ifdef DEPTH
  gl_Position=uSMat*vec4(X,1.);
#else
  gl_Position=projectionMatrix*viewMatrix*vec4(X+v*.5*S,1.);
#endif
}`;
export const BUSH_V = COMMON + GORGE_C + GORGE_AT + STREW + /* glsl */`uniform float uSnowLine; varying vec2 vU; varying vec3 vT,vC; varying float vY,vK; // scrub thick on the slopes beside the line, twice as far ahead as the grass
void main(){ gl_Position=vec4(2.,2.,2.,1.); vP=vec3(0.); vU=vec2(0.); vT=vec3(1.); vC=vec3(1.); vY=0.; vK=9.; float c=uIdx+slot.x*2.; if(c<2.||c>uPN-4.) return; vec3 a=hv(c,slot.y),b=hv(c+5000.,slot.y+300.),e=hv(c+9000.,slot.y+700.); float cc=c+a.x*2.-1.,w=row(1,cc).w; vec4 M=row(3,cc),A=row(0,cc); if(w>.03||M.z>.2) return; vec2 R=normalize(row(1,cc).xy); float o=12.+88.*pow(a.y,1.35); vec2 p=A.xz+R*o*(step(.5,b.x)*2.-1.); float n=textureLod(uNoise,p/210.,0.).r*.6+textureLod(uNoise,p/47.,0.).g*.4;
  if(e.x>(smoothstep(.28,.50,n)*mix(1.,.35,ARID)+.10)*mix(.14,1.,smoothstep(20.,52.,o))) return; vec3 P=vec3(p.x,terrainH(p,2.),p.y); if(P.y>uSnowLine-520.+n*500.) return; float gx=terrainH(p+vec2(3.,0.),2.)-P.y,gz=terrainH(p+vec2(0.,3.),2.)-P.y; if(length(vec2(gx,gz))>4.6) return; // not on cliffs
  float far=1.-smoothstep(uRows*.80,uRows*.99,slot.x),S=(1.5+2.7*b.y*b.y)*(.50+.50*smoothstep(12.,28.,o))*far; if(S<.2) return; float kd=b.z<.36?0.:b.z<.60?1.:b.z<.66?2.:3.; if(kd==2.) S*=1.5;
#ifdef DEPTH
  vec3 v=uSun;
#else
  vec3 v=normalize(uCam-P);
#endif
  float rw=v.y<.5+.2*a.x?0.:1.,fl=a.x<.5?-1.:1.; vec3 rt=normalize(vec3(v.z,0.,-v.x)+vec3(1e-5,0.,0.)),u2=cross(v,rt); vec3 X=P+vec3(0.,S*.40,0.)+rt*position.x*S+u2*position.y*S; X.xz+=vec2(sin(uTime*1.7+P.x*.2),cos(uTime*1.4+P.z*.2))*.018*S*(position.y+1.);
  vP=X; vU=vec2((kd+.5+position.x*.495*fl)/4.,(rw+.5-position.y*.495)/2.); vT=vec3(rt.x*fl,rt.z*fl,0.); vY=position.y*.5+.5; float h=e.y*.75+textureLod(uNoise,p/33.,0.).b*.45; vC=h<.46?vec3(.46,.55,.50):h<.68?vec3(.62,.60,.52):h<.86?vec3(.78,.58,.44):vec3(.92,.50,.40); vC=mix(vC,vec3(1.25,1.02,.70),ARID*.7)*(.42+.50*e.z);
#ifdef DEPTH
  gl_Position=uSMat*vec4(X,1.);
#else
  gl_Position=projectionMatrix*viewMatrix*vec4(X+v*.35*S,1.);
#endif
}`;
export const PLANT_F = COMMON + NEARSHADOW + /* glsl */`varying vec3 vP; varying vec2 vU; varying vec3 vT,vC; varying float vY,vK; uniform sampler2D uPl,uPlN;
void main(){ vec4 t=texture2D(uPl,vU); vec2 fw=fwidth(vU)*vec2(2048.,512.); float al=t.a*(1.+max(0.,log2(max(fw.x,fw.y)))*.35)*1.25;
#ifdef DEPTH
  if(al<.4) discard; gl_FragColor=vec4(1.);
#else
#ifdef A2C
  al=clamp((al-.34)/max(fwidth(al),.08)+.5,0.,1.); if(al<.02) discard;
#else
  if(al<.34) discard; al=1.;
#endif
  vec3 n=texture2D(uPlN,vU).xyz*2.-1.; vec3 V=normalize(uCam-vP),rt=vec3(vT.x,0.,vT.y),f=normalize(vec3(V.x,0.,V.z)); vec3 N=normalize(rt*n.x+vec3(0.,n.y+.6,0.)+f*n.z); vec3 alb=t.rgb*t.rgb*vC; if(vK>8.5) alb=mix(vec3(dot(alb,vec3(.3,.6,.1))),alb,.72); else { float g=dot(alb,vec3(.3,.6,.1)); alb=mix(vec3(g)*vec3(1.08,1.,.62),alb,vK>1.5&&vK<5.5?.42:.66)*(vK>1.5&&vK<2.5||vK>4.5&&vK<5.5?.62:.92); }
  float sh=bigShadow(vP.xz,max(0.,vP.y-baseH(vP.xz)))*cloudShade(vP)*nearShadow(vP+uSun*.5); float nl=max(dot(N,uSun)*.75+.25,0.),bk=pow(max(dot(-V,uSun),0.),3.)*.5,ao=.35+.65*smoothstep(.05,.6,vY); vec3 c=alb*(uSunCol*sh*(nl*ao+bk*vec3(1.,1.05,.5))+(uAmb*(N.y*.4+.6)*1.1+uSunCol*vec3(1.,.93,.8)*.03)*ao); gl_FragColor=vec4(air(c,vP),al);
#endif
}`;
export const STONE_V = COMMON + GORGE_C + GORGE_AT + STREW + /* glsl */`varying vec3 vN,vL; varying vec2 vU; uniform float uSnowLine;
void main(){ vec3 P,a,b; vec4 M; float up; float k=spot(P,a,b,M,up); gl_Position=vec4(2.,2.,2.,1.); vP=P; vN=vec3(0.,1.,0.); vL=position; vU=uv; if(k<=0.) return; float n=textureLod(uNoise,P.xz/52.,0.).r;
#ifdef WOOD
  if(M.x>.1||M.z>.2||P.y>uSnowLine-420.||a.z>.35+.5*smoothstep(.35,.6,n)) return;
#ifdef LOG
  if(a.z>.42) return; float S=(1.7+2.2*b.y)*k;
#else
  float S=(.55+1.1*b.y*b.y)*k;
#endif
#else
  if(a.z>smoothstep(.30,.62,n)*.85+.18) return; float S=(.14+1.45*b.y*b.y*b.y*b.y+.22*b.z)*k;
#endif
 float an=b.z*37.,cs=cos(an),sn=sin(an); mat3 R=mat3(cs,0.,-sn,0.,1.,0.,sn,0.,cs); vec3 sc=vec3(1.); float ti=(a.y-.5)*.25,ct=cos(ti),st=sin(ti); mat3 T=mat3(1.,0.,0.,0.,ct,st,0.,-st,ct);
  vP=P+R*(T*(position*sc))*S; { float sl=dot(vec2(terrainH(P.xz+vec2(1.5,0.),2.)-terrainH(P.xz-vec2(1.5,0.),2.),terrainH(P.xz+vec2(0.,1.5),2.)-terrainH(P.xz-vec2(0.,1.5),2.))/3.,vP.xz-P.xz); vP.y+=clamp(sl,-S,S)-S*.10; } /* lies along the slope */ vN=normalize(R*(T*(normal/sc)));
#ifdef DEPTH
  gl_Position=uSMat*vec4(vP,1.);
#else
  gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
#endif
}`;

// ---------- grass: real blades standing in the scanned turf, thick where the scan is green, none on its stones and bare soil ----------
export const BLADE_V = COMMON + GORGE_C + GORGE_AT + STREW + /* glsl */`uniform highp sampler2DArray uMD; uniform float uSnowLine; varying vec3 vN,vC; varying float vT;
void main(){ gl_Position=vec4(2.,2.,2.,1.); vP=vec3(0.); vN=vec3(0.,1.,0.); vC=vec3(0.); vT=0.; float c=uIdx+slot.x; if(c<2.||c>uPN-4.) return; vec3 a=hv(c,slot.y),b=hv(c+5000.,slot.y+300.),e=hv(c+9000.,slot.y+700.); float cc=c+a.x-.5,sd=step(.5,b.x),w=row(1,cc).w; vec4 M=row(3,cc),q; if(M.y>.4||M.z>.2) return; vec3 P;
  if(w>.03){ float v=a.y*1.02; if(M.x>.1) v=mix(.58,1.,a.y); P=at(cc,v,sd,1.,q); if(w<.12) return; }
  else { vec4 A=row(0,cc); vec2 r=normalize(row(1,cc).xy); float o=M.x>.1?6.+a.y*18.:a.y*22.; vec2 p=A.xz+r*o*(sd*2.-1.); P=vec3(p.x,terrainH(p,2.),p.y); if(M.x>.1&&o<9.2) P=at(cc,min(o/9.,1.),sd,1.,q); }
  float D=length(P-uCam); float fade=1.-smoothstep(uRows*4.2,uRows*5.7,D); if(fade<=0.) return; float no=textureLod(uNoise,P.xz/70.,0.).g; if(P.y>uSnowLine-420.+no*500.) return;
  vec2 u=P.xz/15.,u2=mat2(.8,.6,-.6,.8)*u*.71+.3; float t=smoothstep(.42,.58,textureLod(uNoise,P.xz/61.,0.).g); vec3 gc=mix(textureLod(uMD,vec3(u,0.),4.).rgb,textureLod(uMD,vec3(u2,0.),4.).rgb,t); float green=smoothstep(.84,1.04,gc.g/max(gc.r,.001)); float alp=smoothstep(1500.,2200.,P.y); if(green*(1.-.4*alp)<b.y*.9) return;
  // one blade of the tuft: position = (side, height 0..1, blade number)
  vec3 k=hv(c*17.+slot.y*3.,position.z+40.),k2=hv(c*13.+slot.y*5.,position.z+90.); float an=k.x*6.2832,le=(.20+.34*k.y+.22*e.x*e.x)*(.55+.45*green)*fade*(1.-.35*alp); vec2 dir=vec2(cos(an),sin(an)); vec2 off=vec2(cos(k2.x*6.2832),sin(k2.x*6.2832))*sqrt(k2.y)*(.42+.45*e.y);
  float h=position.y,be=(.25+.75*k.z)*le; vec3 V=normalize(uCam-P); vec3 rt=normalize(vec3(V.z,0.,-V.x)+vec3(1e-5,0.,0.)); float wd=max(.008+.007*k2.z,D*.00075); float wind=sin(uTime*2.6+P.x*.35+P.z*.22)*.09+sin(uTime*5.1+an)*.03;
  vec3 X=P+vec3(off.x,-.03,off.y)+vec3(dir.x*be*h*h+wind*h*h*le*2.,le*h*(1.-.25*k.z*h),dir.y*be*h*h)+rt*position.x*wd*(1.-h*.9); vP=X; vT=h; vN=normalize(vec3(dir.x*(.35+h),1.1,dir.y*(.35+h))+rt*position.x*.4);
  float straw=smoothstep(.70,.95,k2.z+alp*.35+(no-.5)*.7); vC=mix(gc*vec3(.92,1.06,.56),vec3(.20,.165,.08),straw*.8)*(.75+.6*k.z); if(e.z>.955&&position.z<4.){ float f=smoothstep(.6,.95,h); vec3 fc=e.x<.45?vec3(.75,.74,.70):e.x<.8?vec3(.72,.50,.03):vec3(.20,.16,.55); vC=mix(vC,fc,f); vP=X=X+rt*position.x*.035*f; }
  gl_Position=projectionMatrix*viewMatrix*vec4(X,1.); }`;
export const BLADE_F = COMMON + NEARSHADOW + /* glsl */`varying vec3 vP,vN,vC; varying float vT;
void main(){ vec3 N=normalize(vN),V=normalize(uCam-vP); float sh=bigShadow(vP.xz,max(0.,vP.y-baseH(vP.xz)))*cloudShade(vP)*nearShadow(vP+uSun*.3); float ao=.25+.75*smoothstep(0.,.65,vT),nl=max(dot(N,uSun),0.)*.85+.12,bk=pow(max(dot(-V,uSun),0.),3.)*.9; vec3 c=vC*(uSunCol*sh*(nl*ao+bk*vec3(1.05,1.1,.45)*vT)+uAmb*1.15*ao+uSunCol*vec3(1.,.93,.8)*.03*ao); gl_FragColor=vec4(air(c,vP),1.); }`;

export const GORGE_F = COMMON + WEATHER + NEARSHADOW + BRDF + GORGE_C + /* glsl */`
uniform vec3 uMouth[2]; float iced(vec2 p){ float d=min(distance(p,uMouth[0].xy)+1e5*(1.-uMouth[0].z),distance(p,uMouth[1].xy)+1e5*(1.-uMouth[1].z)); return smoothstep(210.,70.,d); } // plastered with snow round the way into the ice
uniform vec3 uBack; uniform highp sampler2DArray uMD,uMN; uniform sampler2D uSat,uRD,uKG; uniform float uSnowLine,uHi; varying vec3 vP,vG; varying vec4 vS,vW; varying vec3 vT,vB; varying vec2 vR; varying float vHD;
void tap(vec2 u,vec2 gx,vec2 gy,float l,out vec3 c,out vec3 n){ c=textureGrad(uKD,vec3(u,l),gx,gy).rgb; c*=c; n=textureGrad(uKN,vec3(u,l),gx,gy).rgb; }
vec3 gnd(float l,vec2 p,float s,out vec3 n){ vec2 q=p*s,r=mat2(.8,.6,-.6,.8)*p*s*.71+.3; float t=smoothstep(.42,.58,textureLod(uNoise,p/61.,0.).g); n=mix(texture(uMN,vec3(q,l)).rgb,texture(uMN,vec3(r,l)).rgb,t); return mix(texture(uMD,vec3(q,l)).rgb,texture(uMD,vec3(r,l)).rgb,t); }
void main(){ vec3 P=vP,G=normalize(vG); float D=length(P-uCam); vec3 V=(uCam-P)/D; if(vT.y<=1.&&G.y<0.) G=-G; float sd=vT.x,v=vT.y,w=vT.z,s=vS.x,h=vS.y; vec2 u=vec2(sideU(s,sd),-P.y)/56.,gx=dFdx(u),gy=dFdy(u);
  vec3 gF=normalize(cross(dFdx(P),dFdy(P))+vec3(0.,1e-9,0.)); float near=1.-smoothstep(50.,220.,D); float so=step(1.0001,v)*sd; vec4 mac=textureLod(uNoise,vec2(s,P.y*.6+vS.z*(1.-step(1.0001,v)))/420.+so*.3,0.),mid=texture2D(uNoise,vec2(s,P.y+vS.z*(1.-step(1.0001,v)))/90.+so*.5); float ro=.88,f0=.04,wet=0.,ss=1.; vec3 alb,N; float cav=1.;
  float rock=smoothstep(.990,1.006,v+(mid.r-.5)*.012)*(1.-smoothstep(2.05,2.35,v)*smoothstep(.6,.8,G.y)),ice=vW.z,water=vW.y*(1.-step(1.001,v)),road=vW.x*(1.-step(1.001,v));
  // ground: scree, meadow or snow by height
  vec3 gn,g2; float high=smoothstep(1500.,2300.,P.y+(mid.r-.5)*500.); vec3 sat=texture2D(uSat,uvI(P.xz)).rgb; vec3 g1n; vec3 gr=gnd(0.,P.xz,1./15.,gn); float cl=1.-smoothstep(45.,130.,D); if(cl>.01){ vec3 g1=gnd(1.,P.xz,1./2.3,g1n); gr*=mix(vec3(1.),clamp(g1/vec3(.107,.107,.059),.35,2.6),cl*.75); gn.xy=mix(gn.xy,gn.xy+(g1n.xy-.5)*.9,cl); gn.b+=(g1n.b-.5)*.5*cl; } vec3 sc=gnd(2.,P.xz,1./13.,g2); float hg=gn.b-.5; float bare=clamp(high*.55+.10+(mid.g-.5)*1.6+(g2.b-.5)*1.2,0.,1.); bare=smoothstep(.35,.65,bare-vW.x*.55); { float sl=dot(sc,vec3(.3,.6,.1)); sc=mix(sc,sl*vec3(1.07,1.,.84),.7); } gr*=vec3(.62,.67,.50)*mix(vec3(.78,.86,.80),vec3(1.22,1.10,.92),smoothstep(.35,.65,mac.b)); gr*=mix(1.,clamp(dot(sat,vec3(.3,.55,.15))*12.,.75,1.3),.6); gr*=1.-.30*vW.x*(1.-smoothstep(.1,.5,w)); vec3 ga=mix(gr*1.02,sc*1.1,bare); vec3 gN=mix(gn,g2,bare)*2.-1.; vec3 gnN=normalize(G+vec3(gN.x,0.,-gN.y)*.9); alb=soil(ga); N=gnN; cav=clamp(.62+mix(gn.b,g2.b,bare)*.9-.05,.45,1.25);
  float snowy=smoothstep(uSnowLine-500.,uSnowLine+200.,P.y+(mac.g-.5)*500.);
  if(rock>.01){ vec2 k=pickK(u); vec2 u2=u*.83+vec2(.37,.21); vec3 c,n,c1,n1; 
    if(k.x<.99){ if(k.y<.99) tap(u,gx,gy,0.,c,n); else {c=vec3(0.);n=vec3(0.);} if(k.y>.01){ tap(u2,gx*.83,gy*.83,0.,c1,n1); float t=clamp(k.y+(n1.b-n.b)*k.y*(1.-k.y)*8.,0.,1.); c=mix(c,c1,t); n=mix(n,n1,t);} } else {c=vec3(0.);n=vec3(0.);} if(k.x>.01){ tap(u,gx,gy,1.,c1,n1); float t=clamp(k.x+(n1.b-n.b)*k.x*(1.-k.x)*8.,0.,1.); c=mix(c,c1,t); n=mix(n,n1,t); }
    float rh=n.b; n=n*2.-1.; n.z=sqrt(max(.05,1.-dot(n.xy,n.xy))); n.xy*=1.25; float fine=1.-smoothstep(60.,190.,D); if(fine>.01){ // the same rock at its true size: every crack where the scanner saw it, big blocks only tint it
      vec3 d=vec3(0.),m=vec3(0.),d1,m1,Rw=vec3(vR.x,0.,vR.y),Tw=vec3(-vR.y,0.,vR.x),Bn=normalize(mix(normalize(vB),faceforward(gF,-V,gF),.75)),fx=normalize(cross(vec3(0.,1.,0.),Bn)); vec3 wq=pow(abs(vec3(dot(Bn,Rw),dot(Bn,Tw),Bn.y)),vec3(4.)); wq=max(wq-.02*(wq.x+wq.y+wq.z),0.); wq/=wq.x+wq.y+wq.z; // each face takes the scan from the side it looks towards, so nothing stretches
      vec2 ua=u*4.2+.2,ub=vec2(vS.z*sign(dot(fx,Rw)),-P.y)/13.33+.63,uc=vec2(s,vS.z)/13.33+.31,ax=dFdx(ub),ay=dFdy(ub),cx=dFdx(uc),cy=dFdy(uc); gx*=4.2; gy*=4.2;
      // the scan is laid down as shifted patches with rock-shaped seams, so no pattern repeats down the wall
      vec2 pn=textureLod(uNoise,u*.9+.71,0.).rb; float t2=smoothstep(.47,.53,pn.x),L1=k.x; bool sideA=wq.x>wq.y; float deep=(1.-smoothstep(45.,110.,D))*(1.-wq.z)*step(.5,uHi),kl=step(.5,L1);
      if(deep>.02){ // cracks have depth: the scan slides against the eye, and blocks throw shadow into them
        vec2 bg=(sideA?ua:ub)+(t2>.5?vec2(.43,.37):vec2(0.)),bx=sideA?gx:ax,by=sideA?gy:ay; vec2 vt=vec2(dot(V,fx),-V.y)/max(dot(V,Bn),.42)*.085*deep; float h0=textureGrad(uKN,vec3(bg,kl),bx*2.,by*2.).b-.62; h0+=(textureGrad(uKN,vec3(bg+vt*h0,kl),bx*2.,by*2.).b-.62-h0)*.6; vt*=h0; ua+=vt; ub+=vt; bg+=vt;
        float hh=textureGrad(uKN,vec3(bg,kl),bx,by).b,sn=dot(uSun,Bn); vec2 lt=vec2(dot(uSun,fx),-uSun.y)/max(sn,.22)*.075; float oc=0.; for(int i=1;i<=4;i++){ float z=float(i)*.085; oc=max(oc,(textureGrad(uKN,vec3(bg+lt*z,kl),bx*1.4,by*1.4).b-hh-z)*(1.3-float(i)*.15)); } ss=1.-clamp(oc*6.5,0.,1.)*deep*step(0.,sn); }
      for(int i=0;i<2;i++){ float wi=i==0?1.-t2:t2; if(wi<.01) continue; vec2 of=i==0?vec2(0.):vec2(.43,.37); for(int l=0;l<2;l++){ float wl=wi*(l==0?1.-L1:L1); if(wl<.01) continue; float fl=float(l);
        if(wq.x>0.){ tap(ua+of,gx,gy,fl,d1,m1); float q=wl*wq.x; d+=d1*q; m+=m1*q; } if(wq.y>0.){ tap(ub+of,ax,ay,fl,d1,m1); float q=wl*wq.y; d+=d1*q; m+=m1*q; } if(wq.z>0.){ tap(uc+of,cx,cy,fl,d1,m1); float q=wl*wq.z; d+=d1*q; m+=m1*q; } } }
      vec3 lo=textureLod(uKD,vec3(u,step(.5,k.x)),6.).rgb; vec2 ln=textureLod(uKN,vec3(u,step(.5,k.x)),5.).xy*2.-1.; float cl=dot(lo*lo,vec3(.3,.59,.11))/.33;
      c=mix(c,d*mix(1.,clamp(cl,.5,1.5),.8),fine); n.xy=mix(n.xy,ln*.6+(m.xy*2.-1.)*1.1,fine); rh=mix(rh,m.b,fine);
      float gk=1.-smoothstep(25.,75.,D); if(gk>.01){ vec2 q=sideA?ua:ub; vec3 g=texture2D(uKG,q*5.7).rgb; c*=mix(1.,clamp(g.b*2.,.35,1.8),gk*.85); n.xy+=(g.xy*2.-1.)*.9*gk; } }
    float str=textureLod(uNoise,vec2(P.y/240.+mac.r*.1,s/2600.),0.).r; c*=.72+.62*str; c=mix(c,c*vec3(1.10,.96,.80),smoothstep(.5,.72,mid.g)*.5); float seep=smoothstep(.53,.70,texture2D(uNoise,vec2(s/75.+sd*.4,P.y/900.)).g); c*=1.-seep*.45; c=mix(vec3(dot(c,vec3(.3,.6,.1))),c,.72)*.74; c=stone(weather(c,s+sd*170.,P.y,rh),P); wet=seep*.4;
    float dl=vW.y*(1.-smoothstep(1.,7.,h+mid.r*5.)); wet=max(wet,dl); c*=1.-dl*.45;
    vec3 Bm=normalize(mix(G,normalize(vB),.55)); vec3 fw=normalize(cross(vec3(0.,1.,0.),Bm)),T=fw,B=cross(Bm,T); /* +u runs to the viewer's right */ vec3 rN=normalize(T*n.x+B*n.y+Bm*n.z);
    ice=max(ice,iced(P.xz)); float ic=ice*smoothstep(.0,.3,ice+rh-.5); if(ic>.01){ float dp=smoothstep(.62,.30,rh); float mo=iced(P.xz); vec3 bl=mix(vec3(.80,.86,.93),mix(vec3(.24,.48,.66),vec3(.52,.68,.82),mo),dp*.85+.12*mid.r); bl*=.86+.28*str; float dirt=smoothstep(.60,.74,mid.b)*(1.-mo); bl=mix(bl,vec3(.30,.31,.33),dirt*.4); bl=mix(bl,vec3(.83,.87,.92)*(.90+.14*rh),mo*smoothstep(.16,.44,rN.y*.5+mac.g*.5+mid.r*.45)); bl=mix(bl,vec3(dot(bl,vec3(.34,.42,.24)))*vec3(.96,1.,1.06),clamp((uSunCol.r/max(uSunCol.b,.001)-1.6)*.35,0.,1.)*.75*clamp(dot(N,uSun)*2.5,0.,1.)); c=mix(c,bl,ic); ro=mix(ro,.32,ic); rN=normalize(mix(rN,G,(.25+.40*mo)*ic)); rh=mix(rh,.56,.7*mo*ic); }
    // turf and snow settle on ledges
    float led=smoothstep(.42,.72,rN.y*.75+G.y*.6+(mid.r-.5)*.5); float gras=led*(1.-ARID)*(1.-high*.8)*(1.-ic)*(1.-snowy); vec3 gw=texture(uMD,vec3(u*5.1,0.)).rgb; c=mix(c,gw*vec3(1.0,1.12,.74)*(.7+rh*.7),gras*smoothstep(.40,.62,mid.b+rh*.25)*.75); float sn=smoothstep(.30,.62,rN.y*.8+G.y*.5+(mid.g-.5)*.6)*snowy; c=mix(c,vec3(.80,.84,.90),sn); rN=normalize(mix(rN,G+vec3(0.,.5,0.),max(sn,gras)*.4));
    alb=mix(alb,c,rock); N=normalize(mix(N,rN,rock)); cav=mix(cav,clamp(.42+.98*rh,.35,1.25),rock); }
  if(v<=1.12||v>2.05){ float sn=clamp(max(ice*smoothstep(1.10,1.02,v+(mid.r-.5)*.08),smoothstep(.35,.65,snowy+(hg)*.5)*(1.-rock)),0.,1.)*(1.-water)*(1.-road); vec3 m; vec3 sc2=gnd(5.,P.xz,1./6.,m); vec3 m2; vec3 sc3=gnd(5.,P.xz,1./27.,m2); alb=mix(alb,vec3(.83,.87,.92)*mix(1.,sc2.g/.89,.8)*mix(1.,sc3.g/.89,.7),sn); N=normalize(mix(N,G+vec3(m.x*2.-1.,0.,1.-m.y*2.)*.45+vec3(m2.x*2.-1.,0.,1.-m2.y*2.)*.7,sn)); }
  float o=abs(vS.z);
  if(road>.01){ float jag=(mid.b-.5)*.5+(texture2D(uNoise,P.xz/4.).r-.5)*.5; float as=road*(1.-smoothstep(3.75,3.95,o+jag*.35)); vec4 t=texture2D(uRD,vec2(vS.z,s)/5.5),t2=texture2D(uRD,vec2(-vS.z,s)/17.+.3); vec3 a=t.rgb*t.rgb*(.55+1.2*t2.g*t2.g)*.50; float trk=exp(-pow((abs(o-1.75)-.8)/.35,2.)); a*=1.-trk*.16; float wear=smoothstep(.25,.55,t.g+mid.r*.35-.1);
    float px=max(fwidth(vS.z),.01); float ln=smoothstep(.07+px,.07,abs(o-3.35))+smoothstep(.07+px,.07,o)*step(fract(s/9.),.5); a=mix(a,vec3(.62,.61,.57),clamp(ln,0.,1.)*wear*.9); vec3 shd=sc*.9; float sh2=road*(1.-smoothstep(4.6,5.6,o+jag)); alb=mix(alb,shd,sh2); alb=mix(alb,a,as); N=normalize(mix(N,vec3((t.r-.5)*.25,1.,(t.b-.5)*.25),as)); ro=mix(ro,.62,as); }
  float dd=max(vS.w-h,0.),W0=o+9.; float vis=v<=1.?W0/sqrt(W0*W0+dd*dd):clamp(.5-.5*dd/sqrt(dd*dd+4.*W0*W0)+.5*max(G.y,0.),0.,1.); vis=mix(1.,vis,smoothstep(.1,.6,w)); if(v>2.) vis=1.; float ao=(.24+.76*vis)*cav*mix(texture2D(uBase,uvI(P.xz)).a*.9,1.,smoothstep(.08,.6,w));
  float rel=max(0.,P.y-baseH(P.xz)); float sh=bigShadow(P.xz,rel)*cloudShade(P)*nearShadow(P+G*.35)*mix(1.,ss,rock); ro=mix(ro,.22,wet*.8); alb*=1.-wet*.25;
  alb=alb*(1.-.84*vHD)+uBack*vHD; float lit0=clamp(1.-dd/140.,0.,1.); float mth=ice*iced(P.xz); vec3 bn=mix(uSunCol*vec3(1.,.90,.75),vec3(dot(uSunCol,vec3(.3,.5,.2)))*vec3(.92,1.,1.12),ice)*(1.-.6*mth)*(.030+.062*lit0)*smoothstep(.1,.5,w)*(.6+.4*mac.b)*cav; // sunlight handed from wall to wall
  vec3 c=lit(alb,N,V,ro,f0,sh,ao)+alb*bn*3.1416*.55; if(ice>.02&&rock>.5) c+=vec3(.06,.26,.36)*ice*(vec3(dot(uSunCol,vec3(.25,.5,.25)))*(.05+.12*sh)+uAmb*.35*vis)*cav*(1.-.7*iced(P.xz));
  if(water>.01){ vec2 q=vec2(vS.z,s); float rap=smoothstep(.46,.68,texture2D(uNoise,vec2(vS.z/55.,s/130.)).r+.18*smoothstep(.55,1.,v)); vec2 gr2=vec2(0.); float fm=0.,ft=uTime*.5,at2=1./(1.+D*.012); // slopes of a moving surface; two phases cross-faded so it flows without sliding as one sheet
    for(int i=0;i<2;i++){ float ph=fract(ft+float(i)*.5),kk=1.-abs(ph*2.-1.); vec2 f0q=q-vec2(0.,ph*13.)+float(i)*vec2(3.7,9.1); vec2 a=f0q/vec2(9.,21.),b2=(f0q*mat2(.92,.39,-.39,.92))/vec2(3.3,6.1); float e=.018; vec2 g1=vec2(texture2D(uNoise,a+vec2(e,0.)).g-texture2D(uNoise,a-vec2(e,0.)).g,texture2D(uNoise,a+vec2(0.,e)).g-texture2D(uNoise,a-vec2(0.,e)).g),g2=vec2(texture2D(uNoise,b2+vec2(e,0.)).r-texture2D(uNoise,b2-vec2(e,0.)).r,texture2D(uNoise,b2+vec2(0.,e)).r-texture2D(uNoise,b2-vec2(0.,e)).r); gr2+=(g1*1.1+g2*.8*near)*kk; fm+=(texture2D(uNoise,f0q/vec2(2.1,6.5)).b*.55+texture2D(uNoise,f0q/vec2(7.,26.)).g*.6)*kk; }
    vec3 wn=normalize(vec3(-gr2.x*(.7+rap*1.6)*at2,1.,-gr2.y*(.7+rap*1.6)*at2)); vec3 Rf=reflect(-V,wn); float F=.03+.97*pow(1.-max(dot(V,wn),0.),5.);
    float fo=rap*smoothstep(.56,.80,fm+.10*smoothstep(.8,1.,v)); float deep=smoothstep(1.,.60,v+(mid.r-.5)*.25); vec3 bed=sc*vec3(.50,.58,.46); vec3 wc=mix(bed*mix(vec3(1.),vec3(.35,.62,.60),smoothstep(1.,.85,v)),vec3(.075,.135,.128),deep*.92)*(uAmb*ao*1.5+uSunCol*sh*.42+bn*3.);
    vec3 wl=vec3(.17,.16,.14)*(uAmb*.9+uSunCol*(.05+.12*lit0)); float open=smoothstep(.18,.75,Rf.y+.55*pow(max(dot(normalize(Rf.xz),normalize(vec2(-viewMatrix[0][2],-viewMatrix[2][2]))),0.),14.)); vec3 rf=mix(wl,skyL(normalize(vec3(Rf.x,max(Rf.y,.05),Rf.z))),open); wc=mix(wc,rf,clamp(F*1.25,0.,1.))+uSunCol*sh*pow(max(dot(Rf,uSun),0.),220.)*3.; wc=mix(wc,vec3(.66,.70,.70)*(uAmb*ao*1.15+uSunCol*sh*.5+bn*3.),fo*.62); c=mix(c,wc,water*(1.-smoothstep(.90,.97,v+(mid.b-.5)*.20+(hg)*.10))); }
  c=mix(c,uAmb*.36+uSunCol*vec3(1.,.93,.82)*(.006+.03*lit0),(1.-exp(-D/1500.))*smoothstep(.2,.6,w)*.8*(1.-ARID)*(1.-smoothstep(80.,320.,uCam.y-P.y))); // damp valley air between the walls
  gl_FragColor=vec4(air(c,P),1.); }`;
