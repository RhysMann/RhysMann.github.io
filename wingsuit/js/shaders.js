import { HALF, PX, FHALF, FPX, DET_TILE, TREE_CELL } from './world.js';
const f = v => Number(v).toFixed(6);

// ---------- shared by every surface ----------
export const COMMON = /* glsl */`
#define PI 3.14159265
uniform highp sampler2D uH, uHF; uniform sampler2D uDet, uNoise, uMask, uBase, uBaseF, uShade, uSky;
uniform vec3 uSun, uSunCol, uAmb, uBounce, uCam; uniform float uTime, uHazeK, uCloudShadow;
float bilH(highp sampler2D t, vec2 p, float n){ p=clamp(p,vec2(0.),vec2(n-1.001)); ivec2 i=ivec2(p); vec2 a=p-vec2(i);
  return mix(mix(texelFetch(t,i,0).r,texelFetch(t,i+ivec2(1,0),0).r,a.x),mix(texelFetch(t,i+ivec2(0,1),0).r,texelFetch(t,i+ivec2(1,1),0).r,a.x),a.y); }
vec2 uvI(vec2 p){ return (p+${f(HALF)})/${f(2 * HALF)}; }
vec2 uvF(vec2 p){ return (p+${f(FHALF)})/${f(2 * FHALF)}; }
float farW(vec2 p){ return smoothstep(${f(HALF - 420)},${f(HALF - 20)},max(abs(p.x),abs(p.y))); }
float baseH(vec2 p){ float w=farW(p); float h=0.;
  if(w<1.) h=bilH(uH,(p+${f(HALF)})/${f(PX)}-.5,2048.);
  if(w>0.) h=mix(h,bilH(uHF,(p+${f(FHALF)})/${f(FPX)}-.5,1024.),w); return h; }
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
varying vec2 vUv; uniform vec3 uSun; uniform float uE,uTurb; const float PI=3.14159265,RG=6360e3,RA=6440e3;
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
  vec3 c=uE*(S+MS); if(d.y<0.) c*=mix(1.,.55,smoothstep(0.,.5,-d.y)); gl_FragColor=vec4(c,1.); }`;

// ---------- sky dome ----------
export const SKY_V = /* glsl */`varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }`;
export const SKY_F = COMMON + /* glsl */`varying vec3 vD; uniform float uCirrus;
void main(){ vec3 d=normalize(vD); vec3 c=skyL(d); float mu=dot(d,uSun);
  if(d.y>.01){ vec2 q=d.xz/(d.y+.12)*.16+uTime*.0004; vec2 w=vec2(textureLod(uNoise,q*.7,0.).g,textureLod(uNoise,q*.7+.4,0.).r)-.5;
    float n=textureLod(uNoise,vec2(q.x*.55+w.x*.03,q.y*1.7+w.y*.04),0.).r*.55+textureLod(uNoise,q*vec2(1.2,3.6)+w*.05,0.).g*.3+textureLod(uNoise,q*vec2(3.,8.)+w*.08,0.).b*.15;
    float a=smoothstep(.46,.80,n)*uCirrus*smoothstep(.01,.2,d.y); vec3 cc=uSunCol*(.10+.5*pow(max(mu,0.),10.))+uAmb*1.1; c=mix(c,cc,a*.75); }
  float disc=smoothstep(.99994,.99998,mu); c+=uSunCol*(disc*60.+pow(max(mu,0.),1800.)*3.+pow(max(mu,0.),180.)*.12)*smoothstep(-.02,.01,d.y);
  gl_FragColor=vec4(min(c,vec3(300.)),1.); }`;

// ---------- terrain ----------
export const TERR_V = COMMON + /* glsl */`
uniform float uS,uLv; uniform vec2 uC; varying vec3 vP; varying float vRel;
void main(){ vec2 g=position.xy; vec2 p=(g+uC)*uS; vec2 q=abs(p-uCam.xz)/(uS*80.); float m=smoothstep(.66,.87,max(q.x,q.y));
  vec2 id=g+uC; vec2 odd=mod(id,2.); p-=odd*uS*m; float lod=max(2.,uLv+m+2.);
  float h=terrainH(p,lod); vP=vec3(p.x,h,p.y); vRel=0.; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
export const TERR_F = COMMON + NEARSHADOW + /* glsl */`
uniform sampler2D uSat,uSatF,uSnow; uniform highp sampler2DArray uMD,uMN; uniform float uSnowLine,uHi,uCan; varying vec3 vP;
vec3 dX,dY; // screen-space derivatives of world position, so scans can be sampled inside branches
struct M { vec3 c; vec2 n; float h; };
M sampleM(float l,vec2 u,vec2 gx,vec2 gy){ M m; m.c=textureGrad(uMD,vec3(u,l),gx,gy).rgb; vec3 n=textureGrad(uMN,vec3(u,l),gx,gy).rgb; m.n=n.xy*2.-1.; m.h=n.z-.5; return m; }
// ground projection; every scan is laid down twice, rotated, and mixed by noise to hide repetition
M ground(float l,vec3 P,float s,float k){ mat2 R=mat2(.8,.6,-.6,.8); M a=sampleM(l,P.xz*s,dX.xz*s,dY.xz*s),b=sampleM(l,R*P.xz*s*.73+.37,R*dX.xz*s*.73,R*dY.xz*s*.73); b.n=b.n*R; float t=smoothstep(-.12,.12,k+(b.h-a.h)*.5); a.c=mix(a.c,b.c,t); a.n=mix(a.n,b.n,t); a.h=mix(a.h,b.h,t); return a; }
struct C { vec3 c,n; float h; };
C cliff(float l,vec3 P,vec3 N,float s,vec2 o){ vec2 w=pow(abs(N.xz),vec2(5.)); w/=w.x+w.y+1e-5; C r; r.c=vec3(0.); r.n=vec3(0.); r.h=0.;
  if(w.x>.03){ M m=sampleM(l,vec2(P.z,-P.y)*s+o,vec2(dX.z,-dX.y)*s,vec2(dY.z,-dY.y)*s); r.c+=m.c*w.x; r.n+=vec3(0.,m.n.y,m.n.x)*w.x; r.h+=m.h*w.x; }
  if(w.y>.03){ M m=sampleM(l,vec2(P.x,-P.y)*s+o+.41,vec2(dX.x,-dX.y)*s,vec2(dY.x,-dY.y)*s); r.c+=m.c*w.y; r.n+=vec3(m.n.x,m.n.y,0.)*w.y; r.h+=m.h*w.y; } return r; }
void main(){ vec3 P=vP; dX=dFdx(P); dY=dFdy(P); float D=length(P-uCam); vec3 V=(uCam-P)/D; float fw=farW(P.xz);
  vec4 b=mix(texture2D(uBase,uvI(P.xz)),texture2D(uBaseF,uvF(P.xz)),fw);
  vec3 N=vec3(b.x,sqrt(max(1.-b.x*b.x-b.y*b.y,.01)),b.y); float ao=b.a, rk=b.z;
  vec3 sat=mix(texture2D(uSat,uvI(P.xz)).rgb,texture2D(uSatF,uvF(P.xz)).rgb,fw); float lum=dot(sat,vec3(.3,.55,.15));
  vec3 mk=texture2D(uMask,uvI(P.xz)).rgb;
  if(fw>0.){ vec3 mf=vec3(smoothstep(.3,.5,lum),0.,smoothstep(.02,-.02,sat.g-sat.r)); mk=mix(mk,mf,fw); }
  float water=fw>.99?smoothstep(1.25,1.6,sat.b/(sat.r+.004))*smoothstep(.9994,.9999,N.y)*step(lum,.12):0.;
  vec4 mac=textureLod(uNoise,P.xz/900.,0.); vec4 mac2=texture2D(uNoise,P.xz/170.); float k1=mac2.r-.5, k2=mac.g-.5; float near=1.-smoothstep(70.,260.,D);
  float r=smoothstep(.22,.62,rk+(mac2.g-.5)*.35);
  vec3 alb=vec3(0.),Nn=N; float hh=0.; vec3 big=vec3(0.); float bh=0.;
  // --- open ground: meadow, alpine rock garden, scree, chosen by satellite greenness, slope and altitude
  if(r<.99){ float bare=smoothstep(.35,.75,mk.b+k1*.5); float high=smoothstep(.16,.50,1.-N.y+(P.y-1900.)/3200.+k1*.45+k2*.4);
    M g; g.c=vec3(0.); g.n=vec2(0.); g.h=0.; float wg=(1.-bare)*(1.-high),wa=(1.-bare)*high,ws=bare;
    if(wg>.02){ M m=ground(4.,P,1./38.,k1); if(near>.01){ M f=ground(4.,P,1./8.5,k2); m.c*=mix(vec3(1.),f.c/vec3(.075,.105,.030),near*.75); m.n+=f.n*near; } g.c+=m.c*wg; g.n+=m.n*wg; g.h+=m.h*wg; }
    if(wa>.02){ M m=ground(3.,P,1./62.,k1); if(near>.01){ M f=ground(3.,P,1./15.,k2); m.c*=mix(vec3(1.),f.c/vec3(.115,.12,.065),near*.6); m.n+=f.n*near*.8; } g.c+=m.c*wa; g.n+=m.n*wa; g.h+=m.h*wa; }
    if(ws>.02){ M m=ground(2.,P,1./54.,k1); if(near>.01){ M f=ground(2.,P,1./13.,k2); m.c*=mix(vec3(1.),f.c/vec3(.2,.195,.165),near*.6); m.n+=f.n*near*.8; } g.c+=m.c*ws; g.n+=m.n*ws; g.h+=m.h*ws; }
    vec3 tgt=vec3(.075,.105,.030)*wg+vec3(.115,.12,.065)*wa+vec3(.2,.195,.165)*ws; g.c*=mix(vec3(1.),clamp(sat*1.5/tgt,.35,2.2),.62); 
    alb=g.c; hh=g.h; Nn=normalize(N+vec3(g.n.x,0.,-g.n.y)*1.05); }
  // --- cliffs: scanned limestone at three scales
  if(r>.01){ vec2 o=vec2(mac.b,mac.r)*.05; C m=cliff(1.,P,N,1./46.,o); C q=cliff(0.,P,N,1./170.,o.yx); vec3 c=m.c*mix(vec3(1.),q.c/vec3(.27,.255,.235),.8); vec3 n=m.n*1.0+q.n*.9; float h=m.h*.6+q.h*.6;
    if(near>.01){ C f=cliff(0.,P,N,1./11.,o); c*=mix(vec3(1.),f.c/vec3(.27,.255,.235),near*.65); n+=f.n*near*.8; h+=f.h*near*.3; }
    float st=textureLod(uNoise,vec2(P.y/310.+mac.r*.15,mac.g*.1),0.).r; c*=.72+st*.62; c=mix(c,c*vec3(1.10,.93,.74),smoothstep(.52,.7,mac2.g)*.55);
    float seep=smoothstep(.54,.72,textureLod(uNoise,vec2((P.x+P.z)/210.,P.y/1500.),0.).g); c*=1.-seep*.42; c=mix(c,c*clamp(sat/vec3(.17,.155,.14),.6,1.5),.35*(1.-smoothstep(.3,.5,lum)));
    vec3 cn=normalize(N+n*.95); float t=clamp(r+(h-hh)*r*(1.-r)*4.,0.,1.); alb=mix(alb,c,t); Nn=normalize(mix(Nn,cn,t)); hh=mix(hh,h,t); }
  // --- forest floor / distant canopy
  float fo=smoothstep(.25,.6,mk.g)*(1.-r); float can=smoothstep(uCan*.75,uCan,D); if(fo>.01){ vec3 g2=texture2D(uNoise,P.xz/34.).rgb-.5; alb=mix(alb,mix(vec3(.040,.036,.020)*(1.+hh),vec3(.030,.040,.017)*(1.+g2.b*2.2+k1),can),fo*.94); Nn=normalize(Nn+vec3(g2.r,0.,g2.g)*fo*can*3.); }
  // --- snow: satellite snowfields plus fresh snow caught on ledges
  float line=uSnowLine+(mac.r-.5)*500.; float ledge=smoothstep(.02,.22,Nn.y-.66+(P.y-line)/3200.+hh*.35)*smoothstep(line-250.,line+350.,P.y);
  float sn=max(smoothstep(.35,.60,mk.r+hh*.30)*smoothstep(.42,.62,N.y+hh*.2),ledge); sn=clamp(sn,0.,1.); vec3 Ns=N;
  if(sn>.01){ vec3 s2=texture2D(uSnow,P.zx/67.).rgb,s1=texture2D(uSnow,P.xz/19.).rgb; M m=ground(5.,P,1./5.5,k1); float sf=1.-smoothstep(120.,900.,D); vec2 n=(s2.xy*2.-1.)+(s1.xy*2.-1.)*sf*.7+m.n*near*.55; Ns=normalize(mix(N,Nn,.18)+vec3(n.x,0.,n.y)*.6);
    float ice=smoothstep(.42,.2,lum)*step(.3,mk.r); vec3 sc=mix(vec3(.84,.87,.90),vec3(.46,.58,.64),ice*.55)*(.96+.08*s2.z)*mix(1.,m.c.g/.89,near*.5); alb=mix(alb,sc,sn); Nn=normalize(mix(Nn,Ns,sn)); }
  // --- light
  float sh=bigShadow(P.xz,0.)*cloudShade(P); float ns=nearShadow(P+N*.25); float nl=max(dot(Nn,uSun),0.); nl*=smoothstep(-.02,.12,dot(N,uSun)+.05);
  float wrap=max((dot(Nn,uSun)+.25)/1.25,0.); vec3 sun=uSunCol*sh*ns;
  vec3 dif=sun*(mix(vec3(nl),vec3(wrap*.35+nl*.65)*vec3(1.,.985,.97),sn));
  float veg=(1.-r)*(1.-sn); float back=pow(max(dot(-V,uSun),0.),3.); dif+=sun*veg*back*vec3(.22,.26,.07)*(1.-fo);
  float cav=clamp(1.+hh*1.5*(1.-sn*.8),.4,1.25); vec3 amb=(uAmb*(Nn.y*.4+.6)+uBounce*(.6-.4*Nn.y)*(.35+mac.b*.2))*(ao/(1.-min(alb,vec3(.75))*(1.-ao)*1.15))*cav; amb+=uSunCol*vec3(1.,.90,.76)*(1.-ao)*.034*(.55+.45*cloudShade(P))*(1.-.35*sn)*cav; /* light bounced between the walls */ amb*=1.-fo*(1.-can)*.45;
  vec3 c=alb*(dif*mix(1.,cav,.35)+amb);
  vec3 H=normalize(uSun+V); float nh=max(dot(Nn,H),0.); float fr=pow(1.-max(dot(Nn,V),0.),5.);
  c+=sun*nl*(pow(nh,18.)*.025*r+pow(nh,60.)*.30*sn+pow(nh,14.)*.05*sn)*(1.+fr*3.); c+=skyL(reflect(-V,Nn)*vec3(1.,.0,1.)+vec3(0.,.4,0.))*fr*(.04*r+.15*sn)*ao;
  if(sn>.4&&D<140.&&uHi>.5){ vec2 gq=P.xz*9.; vec2 gi=floor(gq); vec3 rh=fract(sin(vec3(dot(gi,vec2(12.98,78.23)),dot(gi,vec2(39.3,11.1)),dot(gi,vec2(73.1,52.2))))*4375.5); vec3 gn=normalize(rh-.5+Nn*.6);
    float gl=pow(max(dot(gn,H),0.),90.)*smoothstep(.45,.1,length(fract(gq)-.5)); c+=sun*gl*6.*(1.-D/140.)*sn; }
  if(water>0.){ vec3 wn=normalize(vec3((mac2.r-.5)*.05,1.,(mac2.g-.5)*.05)); vec3 R=reflect(-V,wn); float F=.02+.98*pow(1.-max(dot(V,wn),0.),5.); vec3 wc=sat*(uAmb+uSunCol*.25)*.7+skyL(R)*F+uSunCol*pow(max(dot(R,uSun),0.),300.)*8.; c=mix(c,wc,water); }
  gl_FragColor=vec4(air(c,P),1.); }`;

// ---------- conifers: relightable impostors of scanned firs (2 trees x 3 elevations x 8 azimuths) ----------
export const TREE_V = COMMON + TREEPLACE + /* glsl */`
attribute vec2 cell; uniform float uGrid,uR0,uR1; varying vec3 vP; varying vec4 vCell; varying vec2 vQ; varying vec3 vT; varying float vRel;
#ifdef DEPTH
uniform mat4 uSMat;
#endif
void main(){ vec2 cc=floor(uCam.xz/${f(TREE_CELL)}); vec2 c=cell+uGrid*floor((cc-cell)/uGrid+.5); ivec2 ic=ivec2(c); vec3 a=vec3(h3(ic))/1023.; vec3 b=vec3(h3(ic+ivec2(7919,0)))/1023.;
  vec2 p=(c+.15+a.xy*.7)*${f(TREE_CELL)}; float d=distance(p,uCam.xz); gl_Position=vec4(2.,2.,2.,1.); vP=vec3(0.); vCell=vec4(0.); vQ=vec2(0.); vT=vec3(0.); vRel=0.;
  if(d<uR0||d>=uR1||max(abs(p.x),abs(p.y))>${f(HALF - 500)}) return;
  if(textureLod(uMask,uvI(p),0.).g<.25+a.z*.5) return; if(textureLod(uBase,uvI(p),0.).z>.75) return;
  float y=terrainH(p,2.); if(y>2050.) return; float hh=(9.+11.*b.x)*(1.-.45*smoothstep(1500.,2050.,y)); hh*=smoothstep(uR1,uR1*.9,d)*.999+.001;
  float var=step(.80,b.z); float an=b.y*6.2832; vec3 ce=vec3(p.x,y-.35+hh*.5,p.y);
#ifdef DEPTH
  vec3 v=uSun;
#else
  vec3 v=normalize(uCam-ce);
#endif
  vec3 rt=normalize(vec3(v.z,0.,-v.x)+vec3(1e-5,0.,0.)); vec3 up=cross(v,rt); float el=degrees(asin(clamp(v.y,-1.,1.)))+(a.x-.5)*8.; float row=el<17.?0.:el<46.?1.:2.;
  float az=(atan(v.x,v.z)-an)/6.2832*8.; az=mod(az,8.); vCell=vec4(floor(az),mod(floor(az)+1.,8.),var*3.+row,fract(az)); vQ=position.xy*.5+.5; vT=vec3(cos(an),sin(an),b.z);
  float sw=(position.y+1.)*.006*hh*sin(uTime*1.7+p.x*.05+p.y*.07+a.x*3.); float wide=var<.5?1.12:1.; vP=ce+rt*(position.x*.3533*hh*wide+sw)+up*position.y*.53*hh; vRel=max(vP.y-y,0.);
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
export const TREE_F = COMMON + NEARSHADOW + FIR + /* glsl */`varying vec3 vP; varying float vRel;
void main(){ vec2 q=vQ*vec2(.125,-1./6.),gx=dFdx(q),gy=dFdy(q),u=firUV(); vec4 t=textureGrad(uFir,u,gx*.8,gy*.8); float mip=max(0.,log2(max(length(gx*vec2(2048.,2304.)),length(gy*vec2(2048.,2304.))))); float al=t.a*(1.+mip*.32);
#ifdef A2C
  al=clamp((al-.42)/max(fwidth(al),.08)+.5,0.,1.); if(al<.02) discard;
#else
  if(al<.42) discard; al=1.;
#endif
  vec3 V=normalize(uCam-vP); vec3 m=textureGrad(uFirN,u,gx,gy).rgb*2.-1.; vec3 N=normalize(vec3(m.x*vT.x+m.z*vT.y,m.y+.12,m.z*vT.x-m.x*vT.y)); vec3 alb=t.rgb*mix(vec3(.62,.80,.66),vec3(.95,1.04,.78),vT.z);
  float sh=bigShadow(vP.xz,vRel)*cloudShade(vP)*nearShadow(vP+uSun*1.6); float nl=max(dot(N,uSun)*.8+.2,0.); float bk=pow(max(dot(-V,uSun),0.),4.); float low=smoothstep(-.1,.75,vQ.y);
  float ao=texture2D(uBase,uvI(vP.xz)).a*(.35+.65*low); vec3 c=alb*(uSunCol*sh*(nl*(.45+.55*low)+bk*.35*vec3(1.,1.1,.55))+uAmb*ao*(N.y*.4+.6)); gl_FragColor=vec4(air(c,vP),al); }`;

// ---------- lit meshes: flyer, chalets, props ----------
export const MESH_V = COMMON + /* glsl */`
attribute float mat; attribute float aAo; varying vec3 vP,vN,vL; varying float vM,vA,vId; uniform float uFlut,uSpread;
#ifdef DEPTH
uniform mat4 uSMat;
#endif
void main(){ vec3 q=position,n=normal; mat4 M=modelMatrix; vId=0.;
#ifdef USE_INSTANCING
  M=modelMatrix*instanceMatrix; vId=fract(instanceMatrix[3].x*.37+instanceMatrix[3].z*.11);
#endif
#ifdef SUIT
  if(mat<.5){ float e=smoothstep(.25,.95,abs(q.x))+smoothstep(.55,.98,q.z)*.7; float f=sin(uTime*47.+q.x*9.+q.z*17.)*.6+sin(uTime*71.-q.x*21.+q.z*8.)*.4; q.y+=f*e*.016*uFlut; n.x+=f*e*.10*uFlut; n.z+=f*e*.12*uFlut; }
  q.y-=pow(abs(q.x),2.)*(.02-.12*uSpread); 
#endif
  vL=position; vM=mat; vA=aAo; vec4 w=M*vec4(q,1.); vP=w.xyz; vN=normalize(mat3(M)*n);
#ifdef DEPTH
  gl_Position=uSMat*w;
#else
  gl_Position=projectionMatrix*viewMatrix*w;
#endif
}`;
const BRDF = /* glsl */`
vec3 lit(vec3 alb,vec3 N,vec3 V,float ro,float f0,float sh,float ao){ float nl=max(dot(N,uSun),0.),nv=max(dot(N,V),.05); vec3 H=normalize(uSun+V); float nh=max(dot(N,H),0.); float a=ro*ro,a2=a*a; float d=a2/(PI*pow(nh*nh*(a2-1.)+1.,2.)); float k=a*.5; float g=1./((nl*(1.-k)+k)*(nv*(1.-k)+k)*4.); float F=f0+(1.-f0)*pow(1.-max(dot(H,V),0.),5.);
  vec3 R=reflect(-V,N); float Fv=f0+(max(1.-ro,f0)-f0)*pow(1.-nv,5.); vec3 env=mix(skyL(normalize(vec3(R.x,max(R.y,.02),R.z))),uAmb,ro); env=mix(uBounce*.6,env,smoothstep(-.3,.2,R.y));
  return alb*(uSunCol*sh*nl+(uAmb*(N.y*.5+.5)+uBounce*(.5-.5*N.y))*ao)+uSunCol*PI*sh*nl*min(d*g,30.)*F+env*Fv*ao; }
`;
export const SUIT_F = COMMON + NEARSHADOW + BRDF + /* glsl */`
#ifdef STAND
varying vec3 vO; varying float vH;
#endif
varying vec3 vP,vN,vL; varying float vM,vA; uniform vec3 uC1,uC2,uC3; uniform float uRel,uGhost,uSheen;
void main(){ float mM=vM;
#ifdef STAND
  if(vH>.01) discard; float ox=abs(vO.x);
  if(vM>.5&&vM<2.5){ float rv=max(abs(vO.y-1.700)-.052+.21*max(ox-.07,0.),vO.z+.03); mM=rv<0.?2.:1.; }
  float web=min(max(abs(ox-(.095+(1.46-vO.y)*.0227))-.0215,vO.z-.02),min(max(max(abs(vO.y-1.30)-.013,ox-.10),vO.z),max(abs(vO.y-.90+.25*vO.z)-.018,ox-.235))); if(vO.y>1.47||vO.y<.84) web=1.; bool bk=vO.z<-.10&&(abs(ox-.100)<.026&&abs(vO.y-1.30)<.019||abs(ox-.102)<.022&&abs(vO.y-1.12)<.026);
  if(vM<.5&&web<0.) mM=4.; else if(vM>3.5&&vM<4.5&&ox<.26&&vO.y>.84&&vO.y<1.5&&vO.z<.14&&web>0.&&!bk) mM=0.;
#endif
 vec3 V=normalize(uCam-vP); vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; vec3 alb=uC1; float ro=.62,f0=.04; float x=abs(vL.x),z=vL.z;
  // cloth: wrinkles fan out from the shoulders and hips, woven grain close up, dirt and fading
  vec2 cu=vec2(vL.x,vL.z); vec3 w1=texture2D(uNoise,vec2(vL.x*.9+z*.35,z*.22-x*.3)).rgb-.5,w2=texture2D(uNoise,vec2(z*.8-x*.5,x*.30)+.3).rgb-.5; float grain=texture2D(uNoise,cu*7.).b-.5; vec3 tN=vec3(w1.b*1.3+w1.g*1.1,0.,w2.b*1.0+w2.g*1.2);
  if(mM<.5){ float ch=z+x*.85; float e=.005; alb=uC1; alb=mix(alb,uC2,smoothstep(0.,e,ch-.13)*smoothstep(0.,e,.40-ch)); alb=mix(alb,uC3,smoothstep(0.,e,ch-.45)*smoothstep(0.,e,.485-ch)); alb=mix(alb,uC3,smoothstep(0.,e,x-.84));
    alb=mix(alb,uC3,smoothstep(0.,e,z-.86)); alb=mix(alb,uC3,smoothstep(0.,.004,.017-x)*step(.16,z)); float rib=abs(fract(x*13.)-.5); float wing=smoothstep(.2,.3,x)*step(z,.5); float seam=smoothstep(.03,.0,rib)*wing; float hem=smoothstep(.012,.0,abs(ch-.13))+smoothstep(.012,0.,abs(ch-.40)); alb*=1.-.45*seam-.3*min(hem,1.);
    alb*=.92+w1.r*.35+grain*.22; alb=mix(alb,vec3(.09,.075,.06),smoothstep(.02,.22,w2.r+z*.12-.05)*.22); N=normalize(N+tN*.62*(vN.y<0.?.6:1.)+vec3((fract(x*13.)-.5)*.55*wing*sign(vL.x),0.,0.)+grain*.10); ro=.72; }
  else if(mM<1.5){ alb=mix(uC2,uC1,smoothstep(0.,.003,abs(vL.x)-.022)); alb*=.95+grain*.12; ro=.24+w1.b*.1; f0=.05; }
  else if(mM<2.5){ alb=vec3(.012); ro=.07; f0=.42; }
  else if(mM<3.5){ alb=vec3(.020,.021,.024)*(1.+grain*.8); float strap=smoothstep(0.,.003,.010-abs(abs(vL.x)-.075)); alb=mix(alb,vec3(.05),strap); float flap=smoothstep(.006,0.,abs(z+.10))+smoothstep(.006,0.,abs(z+.30)); alb*=1.-.7*min(flap,1.); alb=mix(alb,uC1,smoothstep(0.,.003,.016-abs(z+.205))*step(x,.05)); N=normalize(N+tN*.35+vec3(0.,0.,.8*flap*sign(z+.2))); ro=.78; }
  else if(mM<4.5){ alb=vec3(.022,.021,.020)*(1.+grain); N=normalize(N+tN*.3); ro=.65; } else { alb=mix(uC1,uC2,step(.5,fract(vL.x*.9+.25))); alb*=.92+w1.r*.3; ro=.7; }
#ifdef STAND
  if(mM<.5||mM>2.5){ vec2 a=vec2(vO.x+vO.z*.8,vO.y),e=vec2(.006,0.); vec2 s1=texture2D(uNoise,a*vec2(1.3,3.1)).rg-.5,s2=texture2D(uNoise,a*vec2(3.7,7.)+.4).gb-.5; float k=mM<.5?1.:.45; vec3 tx=normalize(cross(vec3(0.,1.,.01),N)),ty=cross(N,tx); N=normalize(N+(tx*(s1.x*.9+s2.x*.55)+ty*(s1.y*1.5+s2.y*.9))*k*.62); alb*=.86+(s1.y+s2.x)*.45+(texture2D(uNoise,a*19.).b-.5)*.22; }
#endif
  float sh=bigShadow(vP.xz,uRel)*cloudShade(vP)*nearShadow(vP+N*.06); vec3 c=lit(alb,N,V,ro,f0,sh,vA);
  c+=uC2*uSheen*pow(1.-max(dot(N,V),0.),3.)*uAmb; if(mM>4.5) c+=alb*uSunCol*sh*.35*max(-dot(N,uSun),0.);
  if(uGhost>0.){ float f=pow(1.-abs(dot(N,V)),1.6); gl_FragColor=vec4(uC2*(f*2.6+.12)*(uAmb.b+.4),(f*.75+.10)*uGhost); return; }
  gl_FragColor=vec4(air(c,vP),1.); }`;
export const HOUSE_F = COMMON + NEARSHADOW + BRDF + /* glsl */`varying vec3 vP,vN,vL; varying float vM,vA,vId; uniform float uNight;
void main(){ vec3 V=normalize(uCam-vP),N=normalize(vN),alb; float ro=.8,em=0.; float D=distance(uCam,vP);
  vec3 l=vL; float side=abs(l.x)>4.01?l.z:l.x;
  if(vM<.5){ alb=l.y<2.6?vec3(.62,.59,.53):mix(vec3(.17,.085,.035),vec3(.30,.16,.07),fract(vId*7.))*(.8+.2*step(.12,fract(l.y*3.2)));
    vec2 w=vec2(fract(side/2.+.5)-.5,fract(l.y/2.7)-.52); float in1=step(abs(w.x),.21)*step(abs(w.y),.23)*step(abs(side),3.9); float fr=step(abs(w.x),.27)*step(abs(w.y),.29)*step(abs(side),3.9);
    alb=mix(alb,vec3(.55,.5,.42),fr); if(in1>.5){ alb=vec3(.02,.025,.03); ro=.12; float on=step(.35,fract(sin(dot(floor(vec2(side/2.+.5,l.y/2.7)),vec2(12.9,78.2))+vId*91.)*437.5)); em=on*uNight; }
    if(l.y>2.55&&l.y<2.75) alb=vec3(.12,.06,.03); }
  else { alb=mix(vec3(.16,.11,.085),vec3(.20,.19,.18),step(.5,vId))*(.75+.3*step(.25,fract(l.z*2.2))); if(vId>.86) alb=vec3(.30,.10,.06); }
  float sh=bigShadow(vP.xz,l.y)*cloudShade(vP)*nearShadow(vP+N*.2); vec3 c=lit(alb,N,V,ro,.04,sh,.85*vA)+vec3(1.,.55,.2)*em*1.6; gl_FragColor=vec4(air(c,vP),1.); }`;
// scanned rock: launch ledge and falling blocks
export const ROCK_V = COMMON + /* glsl */`varying vec3 vP,vN,vL; varying vec2 vU;
#ifdef DEPTH
uniform mat4 uSMat;
#endif
void main(){ mat4 M=modelMatrix; vU=uv;
#ifdef USE_INSTANCING
  M=modelMatrix*instanceMatrix; vU=uv*vec2(2.,1.)+instanceMatrix[3].xz*.13;
#endif
  vL=position; vec4 w=M*vec4(position,1.); vP=w.xyz; vN=normalize(mat3(M)*normal);
#ifdef DEPTH
  gl_Position=uSMat*w;
#else
  gl_Position=projectionMatrix*viewMatrix*w;
#endif
}`;
export const ROCK_F = COMMON + NEARSHADOW + BRDF + /* glsl */`varying vec3 vP,vN,vL; varying vec2 vU; uniform sampler2D uRD,uRN; uniform float uSnow;
void main(){ vec3 V=normalize(uCam-vP),G=normalize(vN); if(!gl_FrontFacing) G=-G; vec4 t=texture2D(uRD,vU); vec3 alb=t.rgb*t.rgb; float dt=texture2D(uNoise,vP.xz*.9+vP.y*.7).b; alb*=.7+.6*dt;
  vec3 dp1=dFdx(vP),dp2=dFdy(vP); vec2 d1=dFdx(vU),d2=dFdy(vU); vec3 p2=cross(dp2,G),p1=cross(G,dp1),T=p2*d1.x+p1*d2.x,B=p2*d1.y+p1*d2.y; float im=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-12)); vec3 n=texture2D(uRN,vU).xyz*2.-1.; n.y=-n.y; vec3 N=normalize(T*im*n.x*1.3+B*im*n.y*1.3+G*n.z);
  float ro=.86,sn=uSnow*smoothstep(.62,.86,G.y*.8+N.y*.2+(texture2D(uNoise,vP.xz*.35).r-.55)*.7+(t.a-.7)*.3); alb=mix(alb,vec3(.80,.83,.88),sn); N=normalize(mix(N,G,sn*.6)); ro=mix(ro,.6,sn);
  float sh=bigShadow(vP.xz,max(2.,vP.y-baseH(vP.xz)))*cloudShade(vP)*nearShadow(vP+G*.05); vec3 c=lit(alb,N,V,ro,.04,sh,mix(t.a,1.,sn*.6)*(.55+.45*smoothstep(-.6,.5,G.y))); gl_FragColor=vec4(air(c,vP),1.); }`;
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

// ---------- post ----------
export const COMP_F = /* glsl */`varying vec2 vUv; uniform sampler2D uScene,uCloud; uniform highp sampler2D uDepth; uniform vec2 uCR; uniform float uOn,uAO; uniform vec2 uNF,uAR; uniform sampler2D uSS;
float lz(float z){ return uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x)); }
void main(){ vec3 c=texture2D(uScene,vUv).rgb; c=min(max(c,0.),vec3(400.)); if(uAO>0.){ float d0=lz(textureLod(uDepth,vUv,0.).r),a=0.,w=0.; for(int i=0;i<16;i++){ vec2 u=vUv+(vec2(float(i%4),float(i/4))-1.5)/uAR; float d=lz(textureLod(uDepth,u,0.).r),k=1./(.03+abs(d-d0)/(d0*.06+.05)); a+=texture2D(uSS,u).r*k; w+=k; } a/=w; vec3 m=min(c/(c+vec3(6.)),vec3(1.)); c*=mix(vec3(a),vec3(1.),m*.45+.0); }
  if(uOn>.5){ float d0=lz(textureLod(uDepth,vUv,0.).r); vec4 s=vec4(0.); float w=0.;
  for(int i=0;i<9;i++){ vec2 o=(vec2(float(i%3),float(i/3))-1.)/uCR; vec2 u=vUv+o*.9; float d=lz(textureLod(uDepth,(floor(u*uCR)+.5)/uCR,0.).r); float k=1./(.02+abs(d-d0)/(d0+1.)); k*=i==4?1.5:1.; s+=texture2D(uCloud,u)*k; w+=k; } s/=w; c=c*s.a+s.rgb; }
  gl_FragColor=vec4(c,1.); }`;
export const DOWN_F = /* glsl */`varying vec2 vUv; uniform sampler2D uT; uniform vec2 uPx; uniform float uFirst; vec3 s(vec2 o){ vec3 c=texture2D(uT,vUv+o*uPx).rgb; if(uFirst>.5) c/=1.+max(c.r,max(c.g,c.b))*.02; return c; }
void main(){ vec3 c=s(vec2(0.))*4.+s(vec2(-1.,-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.))+s(vec2(1.,1.)); c+=(s(vec2(-2.,0.))+s(vec2(2.,0.))+s(vec2(0.,-2.))+s(vec2(0.,2.)))*.5; c/=10.; gl_FragColor=vec4(c,1.); }`;
export const UP_F = /* glsl */`varying vec2 vUv; uniform sampler2D uT; uniform vec2 uPx; void main(){ vec3 c=texture2D(uT,vUv).rgb*4.; for(int i=0;i<4;i++){ vec2 o=vec2(i<2?-1.:1.,i%2==0?-1.:1.); c+=texture2D(uT,vUv+o*uPx).rgb*1.+texture2D(uT,vUv+vec2(o.x,0.)*uPx*step(0.,o.y)+vec2(0.,o.y)*uPx*step(o.y,0.)).rgb; } gl_FragColor=vec4(c/12.*.85,1.); }`;
export const RAYS_F = /* glsl */`varying vec2 vUv; uniform highp sampler2D uDepth; uniform sampler2D uCloud; uniform vec2 uSP; uniform float uOn;
void main(){ vec2 d=(uSP-vUv)/28.; float s=0.,w=1.; float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))); vec2 u=vUv+d*j; for(int i=0;i<28;i++){ float o=step(1.,textureLod(uDepth,u,0.).r); if(uOn>.5) o*=texture2D(uCloud,u).a; vec2 q=u-uSP; o*=exp(-dot(q,q)*5.); s+=o*w; w*=.965; u+=d; } gl_FragColor=vec4(vec3(s/28.),1.); }`;
// screen-space contact shadows: how much of the hemisphere nearby geometry hides
export const SSAO_F = /* glsl */`varying vec2 vUv; uniform highp sampler2D uDepth; uniform mat4 uInvVP; uniform vec3 uCam; uniform float uAsp,uTan; uniform vec2 uPx;
vec3 wp(vec2 u){ float z=textureLod(uDepth,u,0.).r; vec4 p=uInvVP*vec4(vec3(u,z)*2.-1.,1.); return p.xyz/p.w; }
void main(){ float z=textureLod(uDepth,vUv,0.).r; if(z>=1.){ gl_FragColor=vec4(1.); return; } vec3 P=wp(vUv); float D=length(P-uCam); if(D>900.){ gl_FragColor=vec4(1.); return; }
  vec3 r=wp(vUv+vec2(uPx.x,0.))-P,l=P-wp(vUv-vec2(uPx.x,0.)),t=wp(vUv+vec2(0.,uPx.y))-P,b=P-wp(vUv-vec2(0.,uPx.y)); vec3 N=normalize(cross(dot(r,r)<dot(l,l)?r:l,dot(t,t)<dot(b,b)?t:b)); if(dot(N,uCam-P)<0.) N=-N;
  float R=min(.16+D*.075,14.),sr=min(.11,R/(D*uTan*2.)); ivec2 q=ivec2(gl_FragCoord.xy)&3; float j=(float((q.x*5+q.y*3)&15)+.5)/16.,a0=j*6.2832,o=0.;
  for(int i=0;i<12;i++){ float k=(float(i)+j)/12.,a=a0+float(i)*2.39996; vec2 u=vUv+vec2(cos(a)/uAsp,sin(a))*sr*sqrt(k); vec3 v=wp(u)-P; float d=length(v); o+=max(0.,dot(N,v)/max(d,1e-4)-.10)*smoothstep(R*1.6,R*.35,d); }
  float ao=clamp(1.-o/12.*2.3,0.,1.); gl_FragColor=vec4(mix(ao,1.,smoothstep(500.,900.,D))); }`;
// last lens: edges smoothed after the film curve, light sharpening, grain that lives in the mid-tones
export const LENS_F = /* glsl */`varying vec2 vUv; uniform sampler2D uT; uniform vec2 uPx; uniform float uTime;
float L(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
float hs(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
void main(){ vec3 m=texture2D(uT,vUv).rgb; vec3 cn=texture2D(uT,vUv+vec2(0.,uPx.y)).rgb,cs=texture2D(uT,vUv-vec2(0.,uPx.y)).rgb,ce=texture2D(uT,vUv+vec2(uPx.x,0.)).rgb,cw=texture2D(uT,vUv-vec2(uPx.x,0.)).rgb;
  float nw=L(texture2D(uT,vUv+vec2(-uPx.x,uPx.y)).rgb),ne=L(texture2D(uT,vUv+uPx).rgb),sw=L(texture2D(uT,vUv-uPx).rgb),se=L(texture2D(uT,vUv+vec2(uPx.x,-uPx.y)).rgb),M=L(m),n=L(cn),s=L(cs),e=L(ce),w=L(cw); float lo=min(M,min(min(min(n,s),min(e,w)),min(min(nw,ne),min(sw,se)))),hi=max(M,max(max(max(n,s),max(e,w)),max(max(nw,ne),max(sw,se)))),rg=hi-lo; vec3 c=m;
  if(rg>max(.045,hi*.12)){ vec2 d=vec2(-((nw+ne)-(sw+se)),(nw+sw)-(ne+se)); float rd=max((nw+ne+sw+se)*.03125,.0078); d=clamp(d/(min(abs(d.x),abs(d.y))+rd),-8.,8.)*uPx; vec3 a=.5*(texture2D(uT,vUv+d*(1./3.-.5)).rgb+texture2D(uT,vUv+d*(2./3.-.5)).rgb),b=a*.5+.25*(texture2D(uT,vUv-d*.5).rgb+texture2D(uT,vUv+d*.5).rgb); float lb=L(b); c=lb<lo||lb>hi?a:b; }
  else c=m+clamp((m*4.-cn-cs-ce-cw)*.10,-.03,.03);
  float g=L(c); vec2 p=floor(gl_FragCoord.xy/1.35); float k=hs(p+floor(uTime*24.)*17.)+hs(p*1.7+floor(uTime*24.)*31.+5.)-1.; c+=k*.013*(.25+smoothstep(0.,.35,g)*smoothstep(1.,.5,g)); gl_FragColor=vec4(c,1.); }`;
export const FINAL_F = /* glsl */`varying vec2 vUv; uniform sampler2D uScene,uBloom,uRays; uniform highp sampler2D uDepth; uniform mat4 uInvVP,uPrevVP; uniform float uExp,uMB,uTime,uFlash,uHurt,uSat,uCA,uAsp,uSunVis,uCon,uDof,uFoc,uFear; uniform vec3 uCamP; uniform vec2 uSP; uniform vec3 uSunCol,uTintS,uTintH;
vec3 film(vec3 v){ v=mat3(.842479062,.0423282423,.0423756549,.0784336,.878468636,.0784336,.0792237451,.0791661275,.879142974)*v; v=clamp((log2(max(v,1e-10))+12.47393)/16.5,0.,1.); vec3 a=v*v,b=a*a; v=15.5*b*a-40.14*b*v+31.96*b-6.868*a*v+.4298*a+.1191*v-.00232;
  v=pow(max(v,0.),vec3(1.36)); float g=dot(v,vec3(.2126,.7152,.0722)); v=g+(v-g)*uSat; v=mat3(1.196879,-.0528968518,-.0529716355,-.0980208811,1.15190313,-.0980434501,-.0990297441,-.0989611768,1.15107367)*v; return pow(clamp(v,0.,1.),vec3(2.2)); }
float ghost(vec2 c,float r,float s){ vec2 q=(vUv-c)*vec2(uAsp,1.); return smoothstep(r,r-s,length(q)); }
void main(){ vec2 q=vUv-.5; float r2=dot(q,q); float z=textureLod(uDepth,vUv,0.).r; vec4 a=uInvVP*vec4(vUv*2.-1.,z*2.-1.,1.); vec4 p=uPrevVP*vec4(a.xyz/a.w,1.); vec2 vel=(vUv-(p.xy/p.w*.5+.5))*uMB; float l=length(vel); vel*=min(1.,.045/max(l,1e-5));
  if(z<.88) vel*=0.; vec3 c=vec3(0.); float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))); vec2 ca=q*r2*uCA;
  if(l>.0006){ float w=0.; for(int i=0;i<9;i++){ vec2 u=vUv-vel*((float(i)+j)/9.-.5); float zz=textureLod(uDepth,u,0.).r; float k=zz<.88&&z>=.88?.0:1.; c+=vec3(texture2D(uScene,u+ca).r,texture2D(uScene,u).g,texture2D(uScene,u-ca).b)*k; w+=k; } c/=max(w,1.); if(w<.5) c=texture2D(uScene,vUv).rgb; }
  else c=vec3(texture2D(uScene,vUv+ca).r,texture2D(uScene,vUv).g,texture2D(uScene,vUv-ca).b);
  if(uDof>0.){ float d0=length(a.xyz/a.w-uCamP),R=min(.013,.021*uDof*abs(1./uFoc-1./d0)*uFoc*(d0<uFoc?.7:1.)); float w=1.; if(R>.0008) for(int i=0;i<22;i++){ float k=float(i)+.5,r=sqrt(k/22.),an=k*2.39996+j*6.28; vec2 u=vUv+vec2(cos(an)/uAsp,sin(an))*r*R; vec4 e=uInvVP*vec4(u*2.-1.,textureLod(uDepth,u,0.).r*2.-1.,1.); float d=length(e.xyz/e.w-uCamP),q=d<d0*.8?clamp(.021*uDof*abs(1./uFoc-1./d)*uFoc/max(r*R,1e-5),0.,1.):1.; vec3 s=min(texture2D(uScene,u).rgb,vec3(60.)); c+=s*q; w+=q; } c/=w; }
  vec3 b=texture2D(uBloom,vUv).rgb; c=mix(c,b,.045); c+=max(b-2.6,0.)*.03; c+=max(b-1.4/max(uExp,.01),0.)*vec3(.16,.045,.012); /* halation: red light scattered back by the film base */
  c+=uSunCol*texture2D(uRays,vUv).r*.26*uSunVis;
  if(uSunVis>.01){ vec2 s=.5-uSP; vec3 fl=vec3(0.); fl+=vec3(.5,.7,1.)*ghost(uSP+s*1.45,.05,.02)*.035; fl+=vec3(1.,.6,.3)*ghost(uSP+s*1.75,.09,.04)*.022; fl+=vec3(.4,1.,.7)*ghost(uSP+s*.6,.028,.01)*.03; fl+=vec3(1.,.4,.6)*ghost(uSP+s*2.25,.15,.03)*.014; vec2 sq=(vUv-uSP)*vec2(uAsp,1.); fl+=vec3(1.,.8,.55)*exp(-abs(sq.y)*170.)*exp(-abs(sq.x)*3.2)*.05; c+=fl*uSunCol*uSunVis; }
  c*=uExp; c*=1.-r2*.45; c=film(c); float g=dot(c,vec3(.2126,.7152,.0722)); c=mix(c,vec3(g),uCon); c+=uTintS*(1.-g)*(1.-g)*.012+uTintH*g*.02;
  c=mix(c,vec3(g)*vec3(.94,.98,1.05),uFear*.16); c*=1.-uFear*smoothstep(.10,.50,dot(q*vec2(1.,.9),q*vec2(1.,.9)))*1.05; c=mix(c,vec3(1.),uFlash); c=mix(c,vec3(g*.9,g*.12,g*.1),uHurt*(.35+r2*1.6));
  c=pow(max(c,0.),vec3(1./2.2)); gl_FragColor=vec4(c,1.); }`;

// ---------- effects ----------
export const GATE_V = `varying vec3 vL,vP; varying vec3 vN; void main(){ vL=position; vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`;
// rings keep a minimum on-screen thickness (uPxW, radians) so distant gates never thin out to nothing
export const RING_V = /* glsl */`uniform vec3 uCam; uniform float uPxW,uTube; varying vec3 vL,vP,vN; void main(){ vec3 c=modelMatrix[3].xyz; float s=length(modelMatrix[0].xyz); float t=max(uTube,distance(c,uCam)*uPxW/s); vec3 q=position+normal*(t-uTube); vL=position; vec4 w=modelMatrix*vec4(q,1.); vP=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`;
export const GATE_F = /* glsl */`varying vec3 vL,vP,vN; uniform vec3 uCol,uCam; uniform float uTime,uA,uNext; void main(){ float f=abs(dot(normalize(uCam-vP),normalize(vN))); float an=atan(vL.y,vL.x);
  float run=smoothstep(.80,1.,fract(an*.4775-uTime*.9)); vec3 c=uCol*(1.+uNext*run*1.2); c=mix(uCol*.01,c,smoothstep(.50,.66,f)); gl_FragColor=vec4(c,uA); }`;
export const TRAIL_V = `attribute float a; attribute float side; varying float vA,vS; varying vec3 vP; void main(){ vA=a; vS=side; vP=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`;
export const TRAIL_F = COMMON + /* glsl */`varying float vA,vS; varying vec3 vP; uniform vec3 uCol; void main(){ float e=1.-vS*vS; float n=texture2D(uNoise,vP.xz*.045+vP.y*.03).b*.6+texture2D(uNoise,vP.zy*.013).g*.6; float al=vA*e*e*smoothstep(.28,.75,n+e*.25)*.75; if(al<.004) discard; vec3 c=uCol*(uSunCol*.5+uAmb)*(.75+.4*n); gl_FragColor=vec4(air(c,vP),al); }`;
export const STREAK_V = /* glsl */`attribute vec3 off; uniform vec3 uCam,uVel; uniform float uLen,uB; varying float vA; void main(){ vec3 p=mod(off-uCam+uB*.5,uB)-uB*.5; float d=length(p); vec3 dir=normalize(uVel); vec3 sd=normalize(cross(dir,p+vec3(.001))); vec3 w=uCam+p+dir*position.y*uLen+sd*position.x*.012*(1.+d*.05); vA=smoothstep(uB*.5,uB*.2,d)*smoothstep(1.5,5.,d); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`;
export const STREAK_F = `varying float vA; uniform vec3 uCol; uniform float uA; void main(){ gl_FragColor=vec4(uCol,vA*uA); }`;
export const PUFF_V = `attribute vec3 vel; attribute vec2 dat; uniform float uAge,uPx; varying float vA; void main(){ float t=uAge; vec3 p=position+vel*(1.-exp(-t*2.2))/2.2+vec3(0.,-2.2*t*t*dat.y,0.); vec4 m=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; gl_PointSize=min(uPx*dat.x*(1.+t*3.)/max(-m.z,.5),420.); vA=exp(-t*1.5)*(1.-exp(-t*30.)); }`;
export const PUFF_F = `varying float vA; uniform vec3 uCol; void main(){ vec2 q=gl_PointCoord-.5; float a=smoothstep(.5,.0,length(q)); gl_FragColor=vec4(uCol,a*a*vA*.6); }`;
export const FALL_F = COMMON + /* glsl */`varying vec3 vL,vP,vN; uniform float uLenY; void main(){ float x=vL.x; float y=vL.y; float n=texture2D(uNoise,vec2(x*.03,y*.006+uTime*.10)).b*.5+texture2D(uNoise,vec2(x*.09,y*.02+uTime*.33)).b*.6; float a=smoothstep(.42,.75,n+.15)*(1.-pow(abs(x)/(4.+(1.-y/uLenY)*8.),2.)); if(a<.01) discard; float sh=bigShadow(vP.xz,y); vec3 c=vec3(.7)*(uSunCol*sh*.5+uAmb*.8); a*=smoothstep(0.,25.,y)*.6+.4; gl_FragColor=vec4(air(c,vP),clamp(a,0.,1.)*.62); }`;
