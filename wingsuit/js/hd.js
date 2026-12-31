// The detailed gorge: scanned cliffs as real geometry, with light worked out beforehand in Cycles (tools/scans/hd_*.py).
// Pieces are bent along the course on the GPU; every vertex reads its light from one big table.
import * as THREE from '../vendor/three.module.min.js';
import * as S from './shaders.js?v=65';
import { W, height } from './world.js?v=65';
import { mobile, picture, slim, strip as cut, free, bytes, fetched, warm } from './web.js?v=65';

const v = x => ({ value: x }), get = async (n, T) => fetched.tick(new T(await bytes('hd/' + n + '?v=7')));
// big jobs take turns, a few frames apart, so loading never stalls the flight
let line = Promise.resolve(); const turn = f => line = line.catch(() => {}).then(() => new Promise(q => setTimeout(q, 45))).then(f);
const phone = () => mobile;
const part = q => q === 'high' ? '.bin' : '_s.bin'; // only the high setting draws the finest level
const small = q => q === 'low' || phone() ? '2' : ''; // phones: the same photographs, a quarter of the memory
const img = (R, n, srgb) => picture('hd/' + n + '?v=7').then(slim).then(b => turn(() => { const t = new THREE.Texture(b); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; R.r.initTexture(t); free(b); return fetched.tick(t); }));

// hours of the day. sun, sky: colour of the light in the bake's units; e: exposure; night: how far the picture is graded to moonlight
const NOON = [[2.9, 4.5, 7.2], [66, 52, 37]]; // blue sky, and the sun's light after a bounce off the rock
export const TIMES = {
  sunrise: { name: 'Sunrise', mood: 'gRise', bake: 'rise', sun: [43, 23.5, 11.5], sky: [7.8, 5.9, 6.9], ice: [[.84, .98, 1.22], [1.02, 1.0, 1.95], .62], e: .74, lo: [.62, .36, .26], hi: [.26, .33, .52] },
  noon: { name: 'Midday', mood: 'noon', bake: 'noon', plain: 1, sun: [51.7, 45, 36.5], sky: NOON[0], bnc: NOON[1], e: .36, adapt: 1.9 },
  sunset: { name: 'Sunset', mood: 'gSet', bake: 'set', sun: [66, 25, 6.5], sky: [4.4, 3.3, 5.6], ice: [[.9, 1.02, 1.42], [.84, .98, 2.9], .64], e: .74, open: .40, dim: .8, lo: [.75, .27, .09], hi: [.24, .20, .42] },
  dusk: { name: 'Dusk', mood: 'gDusk', bake: 'set', sun: [21, 5.2, 4.2], sky: [3.3, 2.5, 6.4], e: 1.15, open: .30, dim: .62, lo: [.42, .10, .10], hi: [.07, .07, .22] },
  late: { name: 'Golden hour', punch: 1, mood: 'gLate', bake: 'set', sun: [59.5, 51.5, 40.5], sky: [6.0, 7.0, 8.6], ice: [[.92, 1, 1.12], [.92, 1, 1.5], .66], e: .64, open: .40, dim: .9, lo: [1.0, 1.0, .97], hi: [.86, 1.02, 1.08] },
  storm: { name: 'Storm', mood: 'gStorm', bake: 'noon', storm: 1, pw: .09, sun: [5.6, 6.2, 7.0], sky: [6.4, 7.6, 9.2], bnc: [6.2, 6.6, 7.0], ice: [[.92, 1, 1.08], [.92, 1, 1.12], .78], e: .62, open: .21 },
  moon: { name: 'Night', mood: 'gNight', bake: 'noon', plain: 1, sun: [51.7, 45, 36.5], sky: NOON[0], bnc: NOON[1], e: .36, night: 1 },
};
const FRAME = /* glsl */`
uniform highp sampler2D uCourse; uniform float uS0,uSN;
void frameAt(float s,out vec4 a,out vec4 b){ float c=clamp(s-uS0,0.,uSN-1.001); int i=int(c); float f=c-float(i); a=mix(texelFetch(uCourse,ivec2(i,0),0),texelFetch(uCourse,ivec2(i+1,0),0),f); b=mix(texelFetch(uCourse,ivec2(i,1),0),texelFetch(uCourse,ivec2(i+1,1),0),f); }
`;
const SUNLIGHT = 'uSL'; // the bake's own units; uK turns them into the game's
const ROCK_V = S.COMMON + FRAME + /* glsl */`
attribute vec4 iA,iB; attribute vec2 wt,tc,nr; attribute vec3 ix; uniform vec3 uLo,uHi; uniform vec2 uFC; uniform sampler2D uLight; uniform float uTH;
varying vec3 vP,vN,vL; varying vec2 vT; varying float vS;
#ifdef DEPTH
uniform mat4 uSMat;
#endif
vec4 lt(float i){ int k=int(i+.5),t=int(iB.z+.5); return texelFetch(uLight,ivec2((t&31)*128+(k&127),(t>>5)*int(uTH)+(k>>7)),0); } // each piece has its own tile
void main(){ vec3 p=mix(uLo,uHi,position); float m=iA.w,g=iB.y*2.-1.; vec4 a,b; frameAt(iA.x+(p.x-uFC.y)*iA.z*m,a,b); vec2 R=normalize(b.xy);
  float o=(iB.y>.5?b.z:a.w)+iB.w-(p.z-uFC.x)*iA.z; vP=vec3(a.x+R.x*o*g,a.y+iA.y+p.y*iA.z,a.z+R.y*o*g);
#ifdef DEPTH
  gl_Position=uSMat*vec4(vP,1.);
#else
  vec3 n=vec3(nr,1.-abs(nr.x)-abs(nr.y)); if(n.z<0.) n.xy=(1.-abs(n.yx))*vec2(n.x>=0.?1.:-1.,n.y>=0.?1.:-1.); n=normalize(n); vN=vec3(R.y,0.,-R.x)*n.x*m+vec3(0.,n.y,0.)-vec3(R.x,0.,R.y)*g*n.z;
  vec4 A=lt(ix.x),B=lt(ix.y),C=lt(ix.z); A.rgb*=A.rgb; B.rgb*=B.rgb; C.rgb*=C.rgb; vec4 L=A*wt.x+B*wt.y+C*(1.-wt.x-wt.y); vL=L.rgb*16.; vS=L.a; vT=tc; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
#endif
}`;
// close by the sun's shadow is drawn live and sharp; farther off the baked one takes over
const SUNVIS = /* glsl */`
uniform highp sampler2D uSM; uniform mat4 uSMat; uniform float uSMOn;
uniform vec3 uMouth[2]; float mouth(vec3 P){ float d=min(distance(P.xz,uMouth[0].xy)+1e5*(1.-uMouth[0].z),distance(P.xz,uMouth[1].xy)+1e5*(1.-uMouth[1].z)),k=smoothstep(110.,45.,d); return k>0.?mix(1.,bigShadow(P.xz,max(2.,P.y-baseH(P.xz))),k):1.; } // at the way in, the mountain's own shadow counts too
float sunVis(vec3 P,vec3 n,float baked){ 
#ifdef ICE
  baked*=mouth(P);
#endif
  if(uSMOn<.5) return baked; vec3 q=(uSMat*vec4(P+n*.14,1.)).xyz*.5+.5; vec2 e=abs(q.xy-.5); float ed=max(e.x,e.y); if(ed>.49||q.z>1.) return baked;
  float a=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*6.283,s=0.; mat2 m=mat2(cos(a),sin(a),-sin(a),cos(a)); for(int i=0;i<8;i++){ float r=sqrt((float(i)+.5)/8.),t=float(i)*2.4; s+=step(q.z-.0006,textureLod(uSM,q.xy+m*vec2(cos(t),sin(t))*r*1.5/2048.,0.).r); }
  return mix(s/8.,baked,smoothstep(.36,.48,ed)); }
`;
// ice: light goes in and comes out blue, so it never falls to black; clear ice mirrors the sky at a slant, snow does not. a: ambient, d: sun on it, l: sunlight about, nl: how it faces the sun
const ICE = /* glsl */`
uniform vec3 uSL,uFrost;
// whole parts of the wall are old and blue, others full of air and white
vec3 iceTone(vec3 c,vec3 p){ float w=textureLod(uNoise,(p.xz+p.y*vec2(.35,.2))/170.,1.).r*.6+textureLod(uNoise,vec2(p.x+p.z,p.y*2.2)/83.,1.).g*.4; w=smoothstep(.36,.64,w+uFrost.x); float l=dot(c,vec3(.3,.6,.1)); return mix(mix(vec3(l),c,1.12)*.94,mix(vec3(l),c,.45)*1.22+.05,w)*uFrost.y; }
vec3 iceLit(vec3 c,float snow,vec3 n,vec3 V,vec3 a,float d,float l,float nl){ float clear=1.-snow; float warm=clamp((uSL.r/max(uSL.b,.001)-1.6)*.35,0.,1.); c=mix(c,vec3(dot(c,vec3(.34,.42,.24)))*vec3(.95,1.,1.07),warm*.85*clamp(d*2.5,0.,1.)); /* a low sun colours ice as it does snow: no green, no yellow */ vec3 through=mix(uSL,vec3(dot(uSL,vec3(.3,.6,.1))),.75)*l*clear*vec3(.018,.085,.125)*(1.-.75*warm)*(.55+.45*nl); float wrap=max((nl+.35)/1.35,0.)-max(nl,0.);
  vec3 L=a+uSL*(d+wrap*l*mix(.30,.12,snow)*vec3(.55,.9,1.)); vec3 col=c*L+through; float nv=max(dot(n,V),0.),F=.02+.80*pow(1.-nv,5.); vec3 R=reflect(-V,n),H=normalize(V+uSun); vec3 env=a*mix(.35,1.9,smoothstep(-.35,.75,R.y));
  col=mix(col,env,F*clear*.85); col+=uSL*d*(clear*14.*pow(max(dot(n,H),0.),110.)*(.03+.5*pow(1.-max(dot(V,H),0.),5.))+snow*.05*pow(max(dot(n,H),0.),12.)); return col; }
`;
const ROCK_F = S.COMMON + SUNVIS + /* glsl */`
#ifdef ICE
${ICE}
#else
uniform vec3 uSL;
#endif

uniform sampler2D uD,uN,uDet2; uniform vec3 uTint; uniform float uK,uSat,uVal,uDry; varying vec3 vP,vN,vL; varying vec2 vT; varying float vS;
float det(vec3 q,vec3 w){ return texture2D(uDet2,q.zy).r*w.x+texture2D(uDet2,q.xz).r*w.y+texture2D(uDet2,q.xy).r*w.z; }
void main(){ vec3 n0=normalize(vN),V=normalize(uCam-vP); if(dot(n0,V)<-.25&&!gl_FrontFacing) n0=n0;
  vec3 c=texture2D(uD,vT).rgb; float mx=max(c.r,max(c.g,c.b)); c=(mx-(mx-c)*uSat)*uVal; { float g=smoothstep(-.10,.02,(c.g-c.r)/(mx+.005))*uDry; c=mix(c,vec3(dot(c,vec3(.3,.6,.1)))*vec3(1.42,1.04,.66),g*.92); c*=uTint; } // dry canyons: lichen the colour of the stone in place of moss
 
  vec3 dp1=dFdx(vP),dp2=dFdy(vP); vec2 d1=dFdx(vT),d2=dFdy(vT); vec3 a=cross(dp2,n0),b=cross(n0,dp1),T=a*d1.x+b*d2.x,B=a*d1.y+b*d2.y; float iv=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-20)); vec3 t=texture2D(uN,vT).xyz*2.-1.; t.y=-t.y; vec3 n=normalize(T*iv*t.x+B*iv*t.y+n0*max(t.z,.2));
  vec3 w=pow(abs(n0),vec3(5.)); w/=w.x+w.y+w.z; float dist=length(vP-uCam); vec3 q=vP*.32; float h=det(q,w); c*=clamp(.45+(h-.15)*1.75,.45,1.5);
  { vec3 r1=cross(dp2,n),r2=cross(n,dp1); float D=dot(dp1,r1),e=.045*smoothstep(90.,15.,dist); vec2 dh=vec2(dFdx(h),dFdy(h))*e; n=normalize(abs(D)*n-sign(D)*(dh.x*r1+dh.y*r2)); }
#ifdef ICE
  n=normalize(mix(n,normalize(T*iv*t.x+B*iv*t.y+n0*sqrt(max(1.-dot(t.xy,t.xy),.05))),.8)); vec3 iu=normalize(n0+vec3(0.,.7,0.)); float mo=mouth(vP),sn=max(texture2D(uN,vT).b,uFrost.z*smoothstep(.18,.5,n.y*.6+n0.y*.4+(h-.15)*.5)); gl_FragColor=vec4(air(iceLit(mix(iceTone(texture2D(uD,vT).rgb,vP)*(.90+.35*(h-.15)),vec3(.80,.835,.88),sn),sn,n,V,mix(vec3(dot(vL,vec3(.3,.6,.1)))*vec3(.98,.96,1.12),vL,mo)*clamp((.55+dot(n,iu))/(.55+dot(n0,iu)),.45,1.5),max(dot(n,uSun),0.)*sunVis(vP,n0,smoothstep(.04,.96,vS)),smoothstep(0.,1.,vS)*mo,dot(n,uSun))*uK,vP),1.); return;
#endif
  float nl=max(dot(n,uSun),0.); vec3 up=normalize(n0+vec3(0.,.7,0.)); float bend=clamp((.55+dot(n,up))/(.55+dot(n0,up)),.35,1.6);
  vec3 sunL=${SUNLIGHT}*nl*sunVis(vP,n0,smoothstep(.04,.96,vS)); vec3 L=vL*bend+sunL; vec3 H=normalize(V+uSun); float sp=pow(max(dot(n,H),0.),18.)*.035;
  vec3 col=(c*L+sp*sunL)*uK; gl_FragColor=vec4(air(col,vP),1.); }`;
const RIVER_V = S.COMMON + FRAME + /* glsl */`varying vec3 vP; varying vec4 vC; varying vec2 vR; uniform float uSE; void main(){ vec4 a,b; float s=mix(uS0+6.,uSE,position.x); frameAt(s,a,b); vec2 R=normalize(b.xy); float o=position.y*28.; vP=vec3(a.x+R.x*o,a.y-.3,a.z+R.y*o); vC=vec4(s,o,a.w,b.z); vR=R; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
const RIVER_F = S.COMMON + SUNVIS + /* glsl */`
uniform sampler2D uWL; uniform vec2 uWA; uniform vec3 uSL; uniform float uK,uS0,uSE; varying vec3 vP; varying vec4 vC; varying vec2 vR;
vec2 wave(vec2 p,float k){ vec2 e=vec2(.35/k,0.); float a=texture2D(uNoise,p).g; return vec2(a-texture2D(uNoise,p+e.xy).g,a-texture2D(uNoise,p+e.yx).g); }
void main(){ vec3 V=vP-uCam; float d=length(V); V/=d; vec2 f=vec2(vR.y,-vR.x); vec2 q=vec2(vC.x,vC.y); float t=uTime;
  vec2 g=wave((q-vec2(t*3.2,0.))/vec2(46.,30.),40.)*.9+wave((q-vec2(t*4.4,sin(t*.3)))/vec2(15.,11.),14.)*.55*smoothstep(260.,40.,d)+wave((q-vec2(t*5.5,0.))/vec2(5.2,4.1),5.)*.30*smoothstep(90.,10.,d);
  vec2 gw=f*g.x+vR*g.y; vec3 n=normalize(vec3(-gw.x*.55,1.,-gw.y*.55)); float F=.02+.98*pow(1.-max(dot(-V,n),0.),5.); vec3 r=reflect(V,n); r.y=max(r.y,.015);
  vec4 wl=texture2D(uWL,vec2((vC.x-uWA.x)/uWA.y,vC.y/56.+.5)); vec3 amb=wl.rgb*wl.rgb*16.; float vis=sunVis(vP,vec3(0.,1.,0.),wl.a);
  // what the mirror shows: walk to the wall the ray runs into, and see whether the sun reaches it there
  float ro=dot(r.xz,vR),sg=ro>0.?1.:-1.,wall=(ro>0.?vC.w:vC.z)+7.,tw=max(wall-sg*vC.y,.5)/max(abs(ro),.02),hy=tw*r.y; vec3 at=vP+r*tw; float so=dot(uSun.xz,vR),wide=vC.z+vC.w+24.; float line=100.-wide*uSun.y/max(abs(so),.05); 
  float nz=texture2D(uNoise,vec2(dot(at.xz,f)/60.,hy/34.)).r,n2=texture2D(uNoise,vec2(dot(at.xz,f)/19.,hy/9.)).g; float lit=so*sg<-.02?smoothstep(-16.,16.,hy-line+(nz-.5)*46.)*smoothstep(.38,.62,n2)*min(abs(so)+.35,1.):0.;
  vec3 rock=vec3(.27,.25,.22)*(.45+1.1*n2)*(mix(vec3(1.1,1.25,1.4),vec3(3.2,3.9,4.8),clamp(hy/95.,0.,1.))+${SUNLIGHT}*lit*.62); vec3 mir=mix(rock*uK,skyL(r),smoothstep(88.,112.,hy+(nz-.5)*30.));
  float sun=vis*uSun.y; vec3 deep=vec3(.016,.060,.060)*(amb+${SUNLIGHT}*sun)*uK; float edge=min(vC.z+6.+vC.y,vC.w+6.-vC.y); float shal=smoothstep(7.,0.,edge+(nz-.5)*5.); deep=mix(deep,vec3(.085,.105,.080)*(amb+${SUNLIGHT}*sun)*uK,shal*.55);
  float foam=smoothstep(.60,.78,texture2D(uNoise,(q-vec2(t*3.2,0.))/vec2(21.,6.)).b*.6+texture2D(uNoise,(q-vec2(t*3.6,0.))/vec2(3.1,1.7)).r*.4)*smoothstep(5.,0.,edge); vec3 c=mix(deep,vec3(.7)*(amb+${SUNLIGHT}*sun)*uK,foam*.55);
  c=mix(c,mir,F); vec3 h=normalize(uSun-V); c+=uSunCol*vis*F*pow(max(dot(n,h),0.),900.)*18.; gl_FragColor=vec4(air(c,vP),1.); }`;

// the floor of a dry canyon: rubble banked against the walls (tools/scans/hd_layout.py has the same sum), blocks and gravel from two scans
const FLOOR = /* glsl */`float floorH(float s,float o,vec4 a,vec4 b){ float h=o>0.?b.z:a.w,t=clamp((abs(o)-.3*h)/(.8*h),0.,1.4); return 4.6*pow(t,1.7)+.45*sin(s*.11+o*.23)+.3*sin(s*.27-o*.31+1.)-.2; }
`;
const FLOOR_V = S.COMMON + FRAME + FLOOR + /* glsl */`uniform sampler2D uGN; uniform float uSE; varying vec3 vP; varying vec4 vC; varying vec2 vR;
#ifdef DEPTH
uniform mat4 uSMat;
#endif
void main(){ vec4 a,b; float s=mix(uS0+6.,uSE,position.x),o=position.y*abs(position.y)*8.+position.y*16.; frameAt(s,a,b); vec2 R=normalize(b.xy); float y=floorH(s,o,a,b)+(textureLod(uGN,vec2(s,o)/9.,4.).b-.45)*.9; vP=vec3(a.x+R.x*o,a.y+y,a.z+R.y*o); vC=vec4(s,o,a.w,b.z); vR=R;
#ifdef DEPTH
  gl_Position=uSMat*vec4(vP,1.);
#else
  gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
#endif
}`;
const FLOOR_F = S.COMMON + SUNVIS + /* glsl */`
#ifdef ICE
${ICE}
#else
uniform vec3 uSL;
#endif
uniform sampler2D uGD,uGN,uHD2,uHN2,uWL; uniform vec2 uWA; uniform vec3 uTint; uniform float uK; varying vec3 vP; varying vec4 vC; varying vec2 vR;
void main(){ vec3 V=uCam-vP; float d=length(V); V/=d; vec3 Fw=vec3(vR.y,0.,-vR.x),Rt=vec3(vR.x,0.,vR.y),G=normalize(cross(dFdx(vP),dFdy(vP))); if(G.y<0.) G=-G; vec2 q=vC.xy; vec2 vt=vec2(dot(V,Fw),dot(V,Rt))/max(V.y,.3);
  vec2 u=q/9.,w=(q*mat2(.83,.56,-.56,.83))/5.2; float near=smoothstep(140.,30.,d); u+=vt*(texture2D(uGN,u).b-.5)*.045*near; w+=vt*(texture2D(uHN2,w).b-.5)*.03*near;
  // the block scan is laid down twice, shifted and turned, so no pattern repeats down the canyon
  vec2 u2=mat2(-.31,.95,-.95,-.31)*u*1.13+.37; float sw=smoothstep(.44,.56,textureLod(uNoise,q/90.,0.).g); vec3 n0=mix(texture2D(uGN,u).rgb,texture2D(uGN,u2).rgb,sw),n1=texture2D(uHN2,w).rgb; float edge=smoothstep(.35,1.,abs(vC.y)/max(vC.y>0.?vC.w:vC.z,1.)); float k=smoothstep(-.12,.12,(n0.b-n1.b)*.35+(textureLod(uNoise,q/67.+.4,1.).r-.48)*1.3+.14-edge*.2);
  vec3 c=mix(texture2D(uHD2,w).rgb*vec3(1.22,1.2,1.25),mix(texture2D(uGD,u).rgb,texture2D(uGD,u2).rgb,sw)*.86,k); c*=mix(.8,1.12,texture2D(uNoise,q/140.).b); c*=uTint;
  vec3 nm=mix(n1,n0,k)*2.-1.; nm.y=-nm.y; vec3 n=normalize(G+Fw*nm.x*1.15+Rt*nm.y*1.15);
#ifdef ICE
  { vec4 wl=texture2D(uWL,vec2((vC.x-uWA.x)/uWA.y,vC.y/56.+.5)); float bare=smoothstep(.47,.64,textureLod(uNoise,q/150.+.2,3.).b+(textureLod(uNoise,q/19.,2.).g-.5)*.16+(mix(n1.b,n0.b,k)-.5)*-.05-edge*.22);
  vec3 sn=min(mix(texture2D(uHD2,w).rgb*1.62,mix(texture2D(uGD,u).rgb,texture2D(uGD,u2).rgb,sw)*2.15,k),vec3(.90)); float cr=texture2D(uNoise,q/7.+.3).r; vec3 bl=mix(vec3(.24,.44,.55),vec3(.52,.68,.76),smoothstep(.35,.7,cr)); vec3 ni=normalize(mix(n,G,.8)); vec3 nn=normalize(mix(n,ni,bare)); float nl=dot(nn,uSun);
  gl_FragColor=vec4(air(iceLit(mix(sn,bl,bare),1.-bare,nn,V,wl.rgb*wl.rgb*16.*clamp(.55+.45*nn.y,.3,1.1),max(nl,0.)*sunVis(vP,G,wl.a),wl.a,nl)*uK,vP),1.); return; }
#endif
  vec4 wl=texture2D(uWL,vec2((vC.x-uWA.x)/uWA.y,vC.y/56.+.5)); vec3 amb=wl.rgb*wl.rgb*16.; float h=mix(n1.b,n0.b,k),cv=mix(1.,.5+.8*h,near); float vis=sunVis(vP,G,wl.a); vec3 L=amb*cv*clamp(.55+.45*n.y,.3,1.1)+uSL*max(dot(n,uSun),0.)*vis;
  gl_FragColor=vec4(air(c*L*uK,vP),1.); }`;
// scanned boulders lying on it, lit by the floor's own light
const BOULDER_V = S.COMMON + FRAME + FLOOR + /* glsl */`attribute vec4 iP; attribute float iK; varying vec3 vP,vN; varying vec2 vT; varying vec4 vC;
#ifdef DEPTH
uniform mat4 uSMat;
#endif
void main(){ vec4 a,b; frameAt(iP.x,a,b); vec2 R=normalize(b.xy); float cs=cos(iP.w),sn=sin(iP.w); mat3 M=mat3(cs,0.,sn,0.,1.,0.,-sn,0.,cs); vec3 base=vec3(a.x+R.x*iP.y,a.y+floorH(iP.x,iP.y,a,b),a.z+R.y*iP.y);
#ifdef BLOB
  vec2 Fw=vec2(R.y,-R.x),off=-uSun.xz/max(uSun.y,.35)*.22*iP.z+(Fw*position.x+R*position.y)*iP.z*1.75; float s2=iP.x+dot(off,Fw),o2=iP.y+dot(off,R); frameAt(s2,a,b); R=normalize(b.xy); vP=vec3(a.x+R.x*o2,a.y+floorH(s2,o2,a,b)+.2,a.z+R.y*o2); vT=position.xy; vN=vec3(0.,1.,0.);
#else
  vec3 p=position; p.y=p.y*iK-.16*iK; vP=base+M*p*iP.z; vN=normalize(M*(normal/vec3(1.,iK,1.))); vT=uv;
#endif
  vC=vec4(iP.x,iP.y,position.y,iP.z);
#ifdef DEPTH
  gl_Position=uSMat*vec4(vP,1.);
#else
  gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
#endif
}`;
const BLOB_F = /* glsl */`uniform float uDark; varying vec2 vT; void main(){ float r=length(vT); gl_FragColor=vec4(vec3(mix(uDark,1.,smoothstep(.35,1.,r))),1.); }`;
const BOULDER_F = S.COMMON + SUNVIS + /* glsl */`
#ifdef ICE
${ICE}
#else
uniform vec3 uSL;
#endif
uniform sampler2D uBD,uBN,uDet2,uWL; uniform vec2 uWA; uniform vec3 uTint; uniform float uK; varying vec3 vP,vN; varying vec2 vT; varying vec4 vC;
void main(){ vec3 n0=normalize(vN),V=normalize(uCam-vP); vec4 t=texture2D(uBD,vT); vec3 c=t.rgb*t.rgb; float l=dot(c,vec3(.3,.6,.1)); c=mix(vec3(l),c,.35)*vec3(2.0,1.82,1.60)*uTint;
  vec3 dp1=dFdx(vP),dp2=dFdy(vP); vec2 d1=dFdx(vT),d2=dFdy(vT); vec3 a=cross(dp2,n0),b=cross(n0,dp1),T=a*d1.x+b*d2.x,B=a*d1.y+b*d2.y; float iv=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-20)); vec3 m=texture2D(uBN,vT).xyz*2.-1.; m.y=-m.y; vec3 n=normalize(T*iv*m.x*1.3+B*iv*m.y*1.3+n0*m.z);
  vec3 w=pow(abs(n0),vec3(4.)); w/=w.x+w.y+w.z; vec3 q=vP*.45; float h=texture2D(uDet2,q.zy).r*w.x+texture2D(uDet2,q.xz).r*w.y+texture2D(uDet2,q.xy).r*w.z; c*=clamp(.5+(h-.15)*1.6,.5,1.45);
  vec4 wl=texture2D(uWL,vec2((vC.x-uWA.x)/uWA.y,vC.y/56.+.5)); vec3 amb=wl.rgb*wl.rgb*16.; float up=n.y*.5+.5,ao=mix(.35,1.,smoothstep(.05,.6,vC.z));
#ifdef ICE
  { float sn=smoothstep(.35,.75,n0.y+(h-.15)*.8); vec3 ic=mix(mix(vec3(.13,.38,.52),vec3(.55,.74,.82),smoothstep(.12,.5,l*2.2+(h-.15))),vec3(.80,.83,.87),sn); float nl=dot(n,uSun); gl_FragColor=vec4(air(iceLit(ic,sn,n,V,amb*mix(.34,1.12,up)*ao,max(nl,0.)*sunVis(vP,n0,wl.a),wl.a,nl)*uK,vP),1.); return; }
#endif
  vec3 L=amb*mix(.34,1.12,up)*ao+uSL*max(dot(n,uSun),0.)*sunVis(vP,n0,wl.a)+uSL*wl.a*.06*(1.-up); gl_FragColor=vec4(air(c*L*uK,vP),1.); }`;

// an hour's light: open sky and bounced sun, each in its colour (rgb), and where the sun shines (a)
const MIX_F = /* glsl */`uniform sampler2D uA,uB,uS; uniform vec3 uCA,uCB; uniform float uY; void main(){ ivec2 p=ivec2(gl_FragCoord.x,gl_FragCoord.y-uY); float a=texelFetch(uA,p,0).r,b=texelFetch(uB,p,0).r,s=texelFetch(uS,p,0).r; gl_FragColor=vec4(sqrt((a*a*uCA+b*b*.5*uCB)/16.),smoothstep(.03,.97,s)); }`;
const OPEN = .5; // how far the eye closes on open ground, against a canyon
const bounce = t => t.bnc || t.sun.map(x => x * 1.5);
const ORDER = [...'jagl'], ENDS = { j: 3030, a: 9010, g: 14830, l: 19110 }; // the canyons of the run, down the course, and where each is behind you
const DRY = 'cefglm', ICY = 'hijk', FROST = { h: [0, 1, 0], i: [.17, 1.03, 1], j: [-.15, .84, 0], k: [.05, .95, .5] }, // ice: how white (against blue), how light, how much snow clings to it
  TINT = { c: [1.04, 1.02, 1.0], e: [1.30, 1.03, .76], f: [1.42, .92, .70], g: [1.20, 1.04, .86], l: [1.02, 1.03, 1.06], m: [1.32, 1.10, .80] }; // dry canyons, and the colour of their stone
const kind = id => DRY.includes(id) ? 'dry' : ICY.includes(id) ? 'ice' : 'river';
// what the sky and the bounced sun turn into between walls of ice
const hues = (id, t) => ICY.includes(id) ? t.plain ? [t.sky.map((x, i) => x * [1.08, 1.06, .97][i]), t.sun.map((x, i) => x * [1.12, 1.34, 1.36][i])] : [t.sky.map((x, i) => x * (t.ice?.[0] || [.78, 1.18, 1.12])[i]), t.sun.map((x, i) => x * (t.ice?.[1] || [.62, 1.2, 2.9])[i])] : [t.sky, bounce(t)];
// places to start from; from every one of them the way goes on down to the valley: name, how far, start at metre
export const STAGES = { all: ['Summit', '21.6 km', 0], ice: ['Crevasse', '19.5 km', 2080], high: ['High road', '16.4 km', 5120], river: ['River gorge', '13.9 km', 7680], wood: ['Fir forest', '12.0 km', 9540], alp: ['Alpine meadows', '8.9 km', 12640], gold: ['Stone alley', '7.8 km', 13800], vale: ['Valley run', '4.4 km', 17120] };

export class HD {
  constructor(R, gorge, props) { this.R = R; this.props = props; this.gorge = gorge; this.on = false; this.group = new THREE.Group(); R.scene.add(this.group); this.shade = new THREE.Group(); R.smScene?.add(this.shade); this.floor = new THREE.Group(); this.group.add(this.floor); this.floorS = new THREE.Group(); this.shade.add(this.floorS); }
  async load(time) {
    const R = this.R, M = this.models = (await fetch('hd/hd.json?v=9').then(r => r.json())).models; this.now = TIMES[time] ? time : 'late'; this.secs = {};
    const det = await img(R, 'det' + small(R.quality) + '.webp');
    this.det = det; this.uK = v(1); this.uSL = v(new THREE.Vector3(...TIMES[this.now].sun)); const c = this.c = { uCourse: v(null), uS0: v(0), uSN: v(2), uK: this.uK, uSL: this.uSL, uLight: v(null), uTH: v(1), uWL: v(null), uWA: v(new THREE.Vector2(0, 1)), uSE: v(0), uTint: v(new THREE.Vector3(1, 1, 1)), uDry: v(0), uFrost: v(new THREE.Vector3(0, 1, 0)) }, most = 400;
    this.cliff = async (m, buf, d, nr, sat, val, ice) => {
      const df = ice ? { ICE: 1 } : {}, mat = R.mat(ROCK_V, ROCK_F, { ...c, uLo: v(new THREE.Vector3(...m.lo)), uHi: v(new THREE.Vector3(...m.hi)), uFC: v(new THREE.Vector2(m.f, m.c)), uD: v(d), uN: v(nr), uDet2: v(det), uSat: v(sat), uVal: v(val) }, { side: THREE.DoubleSide, defines: df }), md = R.mat(ROCK_V, S.DEPTH_F, { ...c, uLo: mat.uniforms.uLo, uHi: mat.uniforms.uHi, uFC: mat.uniforms.uFC }, { side: THREE.DoubleSide, defines: { DEPTH: 1 } });
      const cut0 = R.quality === 'high' ? 0 : m.lods[1][0], sets = []; for (const [q, [off, nv, ni]] of m.lods.entries()) sets.push(!q && R.quality !== 'high' ? null : await turn(() => { const g = new THREE.InstancedBufferGeometry(), at = (T, o, n, nm, norm) => { const A = new T(nv * n), S0 = new DataView(buf, off - cut0), sz = A.BYTES_PER_ELEMENT; for (let q = 0; q < nv; q++) for (let e = 0; e < n; e++) A[q * n + e] = sz === 2 ? S0.getUint16(q * 22 + o + e * 2, true) : T === Int8Array ? S0.getInt8(q * 22 + o + e) : S0.getUint8(q * 22 + o + e); g.setAttribute(nm, new THREE.BufferAttribute(A, n, norm)); };
        at(Uint16Array, 0, 3, 'position', true); at(Uint8Array, 6, 2, 'wt', true); at(Uint16Array, 8, 2, 'tc', true); at(Int8Array, 12, 2, 'nr', true); at(Uint16Array, 14, 3, 'ix', false); g.setIndex(new THREE.BufferAttribute(new Uint32Array(buf.slice(off - cut0 + nv * 22, off - cut0 + nv * 22 + ni * 4)), 1));
        for (const n of ['iA', 'iB']) { const A = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4); A.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, A); } g.instanceCount = 0; const o = new THREE.Mesh(g, mat); o.frustumCulled = false; o.renderOrder = -2; this.group.add(o); const sh = () => { const k = new THREE.InstancedBufferGeometry(); for (const q of ['position', 'wt', 'tc', 'nr', 'ix']) k.setAttribute(q, g.attributes[q]); k.setIndex(g.index); for (const q of ['iA', 'iB']) k.setAttribute(q, new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage)); k.instanceCount = 0; const d = new THREE.Mesh(k, md); d.frustumCulled = false; this.shade.add(d); return { g: k, o: d, n: 0 }; }; return { g, o, n: 0, sh: sh() }; })); return sets; };
    this.sets = [[], [], [], []]; // river and dry cliffs, then icy ones
    const rg = new THREE.PlaneGeometry(1, 2, 220, 8); rg.translate(.5, 0, 0); this.river = new THREE.Mesh(rg, R.mat(RIVER_V, RIVER_F, c, { side: THREE.DoubleSide })); this.river.frustumCulled = false; this.group.add(this.river);
    this.fr = new THREE.Frustum(); this.mx = new THREE.Matrix4(); this.all = true; this.stage = 'all'; const first = await this.section(ORDER[0]); await this.lighten(first); this.use(first); return this;
  }
  // the scanned cliffs of one sort, fetched with the first canyon that has them
  cliffs(ice) {
    return (this.scans ||= {})[+ice] ||= (async () => {
      const R = this.R, M = this.models, z = small(R.quality), [p, q] = ice ? ['i0', 'i1'] : ['a', 'b'], [a, b, ad, an, bd, bn] = await Promise.all([get(p + part(R.quality), Uint8Array), get(q + part(R.quality), Uint8Array), img(R, p + '_d' + z + '.webp', 1), img(R, p + '_n' + z + '.webp'), img(R, q + '_d' + z + '.webp', 1), img(R, q + '_n' + z + '.webp')]), i = ice ? 2 : 0;
      const A = await this.cliff(M[i], a.buffer, ad, an, ice ? 1 : .75, ice ? 1 : 1.05, ice), B = await this.cliff(M[i + 1], b.buffer, bd, bn, ice ? 1 : .38, 1, ice); this.sets[i] = A; this.sets[i + 1] = B;
    })().catch(e => { delete this.scans[+ice]; throw e; });
  }
  // the downloads the first canyon needs, before there is anything to draw them with
  static early(quality, time) { const z = small(quality), k = ORDER[0], ice = kind(k) === 'ice'; warm([...(ice ? ['i0', 'i1'] : ['a', 'b']).flatMap(n => [n + part(quality), n + '_d' + z + '.webp', n + '_n' + z + '.webp']), 'det' + z + '.webp', ...(ice ? ['s0', 's1'] : []).flatMap(n => [n + '_d' + z + '.webp', n + '_n' + z + '.webp']), ...['path.bin', 'room.bin', 'water.bin', 'air.bin', 'sky.webp', (TIMES[time] || TIMES.late).bake + '.webp'].map(f => k + '/' + f)].map(f => 'hd/' + f + '?v=7')); }
  // what only dry canyons or only ice need, fetched with the first of them
  ground(kd) {
    return (this.grounds ||= {})[kd] ||= (async () => {
      const R = this.R, z = small(R.quality), ice = kd === 'ice', [gd, gn, hd, hn] = await Promise.all((ice ? ['s0_d', 's0_n', 's1_d', 's1_n'] : ['g0_d', 'g0_n', 'g1_d', 'g1_n']).map((n, i) => img(R, n + z + '.webp', !(i & 1)))), U = { ...this.c, uGD: v(gd), uGN: v(gn), uHD2: v(hd), uHN2: v(hn) }, g = new THREE.PlaneGeometry(1, 2, R.quality === 'low' ? 420 : 640, 24); g.translate(.5, 0, 0);
      const F = { g: new THREE.Group(), s: new THREE.Group() }; this.floor.add(F.g); this.floorS.add(F.s); const df = ice ? { ICE: 1 } : {};
      const add = (geo, m, d) => { const o = new THREE.Mesh(geo, m); o.frustumCulled = false; F.g.add(o); if (d) { const s = new THREE.Mesh(geo, d); s.frustumCulled = false; F.s.add(s); } return o; }, two = { side: THREE.DoubleSide, defines: df }, dp = { side: THREE.DoubleSide, defines: { DEPTH: 1 } };
      add(g, R.mat(FLOOR_V, FLOOR_F, U, two), R.mat(FLOOR_V, S.DEPTH_F, U, dp)); const P = this.props, B = { ...this.c, uBD: P.u.uRD, uBN: P.u.uRN, uDet2: v(this.det) }, bm = R.mat(BOULDER_V, BOULDER_F, B, { defines: df }), bd = R.mat(BOULDER_V, S.DEPTH_F, B, dp), inst = (g0, n) => { const k = new THREE.InstancedBufferGeometry(); for (const a in g0.attributes) k.setAttribute(a, g0.attributes[a]); k.setIndex(g0.index); k.setAttribute('iP', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage)); k.setAttribute('iK', new THREE.InstancedBufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage)); k.instanceCount = 0; return k; };
      F.stones = P.kinds.map(k => { const q = inst(k.m.geometry, 36); add(q, bm, R.quality === 'high' && bd); return q; }); const quad = new THREE.PlaneGeometry(2, 2, 5, 5); F.blobs = inst(quad, 240); const o = add(F.blobs, R.mat(BOULDER_V, BLOB_F, { ...B, uDark: v(ice ? .62 : .28) }, { side: THREE.DoubleSide, defines: { BLOB: 1 }, transparent: true, depthWrite: false, blending: THREE.MultiplyBlending, premultipliedAlpha: true })); o.renderOrder = 1; F.g.visible = F.s.visible = false; return F;
    })().catch(e => { delete this.grounds[kd]; throw e; });
  }
  // the canyon's boulders: small ones everywhere, big ones mostly at the foot of the walls; always the same for the same canyon
  strewn(o) { let x = o.M.s0 * 7919 | 1; const r = () => { x = (x * 16807) % 2147483647; return x / 2147483647; }, L = []; for (let s = o.s0; s < o.s1; s += .35 + .75 * r()) { const i = Math.min(o.M.n - 1, Math.max(0, Math.round(s - o.M.s0))) * 4, sd = r() < .5 ? -1 : 1, half = sd > 0 ? o.path[i + o.M.n * 4 + 2] : o.path[i + 3], z = .26 + 3.1 * r() ** 6, w = Math.max(z / 3.4, r()); L.push({ s, o: sd * half * (.08 + 1.02 * Math.sqrt(w)), z, a: r() * 6.28, k: .8 + .55 * r(), m: L.length % 6 }); } return L; }
  rocks(cam, s) {
    const L = this.cur.rocks ||= this.strewn(this.cur), low = this.R.quality !== 'high', { stones, blobs } = this.F, n = stones.map(() => 0), cap = low ? this.R.quality === 'low' ? 9 : 11 : 34, B = blobs; let b = 0; const set = (g, i, q) => { g.attributes.iP.setXYZW(i, q.s, q.o, q.z, q.a); g.attributes.iK.setX(i, q.k); };
    for (const q of L) { const d = q.s - s; if (d < -14 || d > (low ? 60 + 90 * q.z : 90 + 170 * q.z)) continue; if (n[q.m] < cap) { set(stones[q.m], n[q.m]++, q); if (b < 240) set(B, b++, q); } } stones.forEach((g, i) => { g.instanceCount = n[i]; g.attributes.iP.needsUpdate = g.attributes.iK.needsUpdate = true; }); B.instanceCount = b; B.attributes.iP.needsUpdate = B.attributes.iK.needsUpdate = true;
  }
  // one gorge: where its pieces stand, the river, the room to fly in
  section(id) {
    return (this.fetching ||= {})[id] ||= (async () => {
      const [M, path, room, water, air, F] = await Promise.all([fetch('hd/' + id + '/sec.json?v=7').then(r => r.json()), get(id + '/path.bin', Float32Array).then(a => a.slice()), get(id + '/room.bin', Float32Array), get(id + '/water.bin', Uint8Array), get(id + '/air.bin', Uint8Array), kind(id) !== 'river' && this.ground(kind(id)), this.cliffs(kind(id) === 'ice')]), tex = (d, w, h, ty, f) => { const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, ty); t.minFilter = t.magFilter = f; return t; };
      { const f = W.fall?.jungfrau; if (f) for (let i = 0, k = 0; i < M.n; i++) { const s = M.s0 + i; while (k < f.length - 2 && f[k + 1][0] < s) k++; const a = f[k], b = f[k + 1], t = Math.min(1, Math.max(0, (s - a[0]) / (b[0] - a[0]))); path[i * 4 + 1] += a[1] + (b[1] - a[1]) * t; } } // the gorge follows the course down
      const o = { id, F, M, path, room, water, air, course: tex(path, M.n, 2, THREE.FloatType, THREE.NearestFilter), wt: tex(new Uint8Array(M.wn * 56 * 4), M.wn, 56, THREE.UnsignedByteType, THREE.LinearFilter), P: M.pieces.map(p => ({ k: p[0], sd: p[1], s: p[2], h: p[3], sc: p[4], m: p[5], o: p[6], b: p[7] })) }; o.course.needsUpdate = true;
      const s = o.P.map(p => p.s); o.s0 = Math.min(...s) - 14; o.s1 = Math.max(...s) + 14;
      for (const p of o.P) { const i = Math.min(M.n - 1, Math.max(0, Math.round(p.s - M.s0))) * 4, j = i + M.n * 4, g = p.sd * 2 - 1, q = (p.sd ? path[j + 2] : path[i + 3]) + 8, e = Math.hypot(path[j], path[j + 1]), m = this.models[p.k]; p.c = new THREE.Vector3(path[i] + path[j] / e * q * g, path[i + 1] + p.h + 5 * p.sc, path[i + 2] + path[j + 1] / e * q * g); p.r = m.w * .55 * p.sc + 6; p.lean = 3.4 + 15 * (1 - Math.exp(-Math.max(0, p.h + 4) / 75)) + p.o; 
        if (Math.min(p.s - o.s0, o.s1 - p.s) < 95) { const d = q + 12, y = height(path[i] + path[j] / e * d * g, path[i + 2] + path[j + 1] / e * d * g); p.bare = p.c.y + 5 * p.sc > y + 7; } } // near the mouths: nothing stands above the mountain behind it
      o.P = o.P.filter(p => !p.bare);
      return this.secs[id] = o;
    })().catch(e => { delete this.fetching[id]; throw e; });
  }
  // mixes this hour's light for one gorge; pictures are let go again afterwards
  async lighten(o) {
    const k = this.now, t = TIMES[k]; if (o.lit === k) return; const pic = n => picture('hd/' + o.id + '/' + n + '.webp?v=7');
    const [a, b] = await Promise.all([pic('sky'), pic(t.bake)]), R = this.R, drop = () => { free(a); free(b); }; if (this.now !== k) { drop(); return this.lighten(o); }
    o.rt ||= this.spare?.height === o.M.H ? this.spare : new THREE.WebGLRenderTarget(4096, o.M.H, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false }); if (this.spare === o.rt) this.spare = null;
    const m = this.mixer ||= new THREE.ShaderMaterial({ vertexShader: S.FSV, fragmentShader: MIX_F, uniforms: { uA: v(null), uB: v(null), uS: v(null), uCA: v(new THREE.Vector3()), uCB: v(new THREE.Vector3()), uY: v(0) }, depthTest: false, depthWrite: false }), u = m.uniforms, [A, B] = hues(o.id, t); 
    // strip by strip, each in its own turn: the whole picture at once would hold up the flight
    const H = 256, strip = async (x, y, h) => { const t = new THREE.Texture(await cut(x, y, 4096, h)); t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; };
    for (let y = 0; y < o.M.H; y += H) { const h = Math.min(H, o.M.H - y), [p, q, r] = await Promise.all([strip(a, y, h), strip(b, y, h), strip(b, y + o.M.H, h)]), job = () => { u.uA.value = p; u.uB.value = q; u.uS.value = r; u.uCA.value.set(...A); u.uCB.value.set(...B); u.uY.value = y; const e = o.rt; e.scissorTest = true; e.scissor.set(0, y, 4096, h); e.viewport.set(0, 0, 4096, o.M.H); R.pass(m, e); e.scissorTest = false; u.uA.value = u.uB.value = u.uS.value = null; for (const x of [p, q, r]) { x.dispose(); free(x.image); } }; await (o === this.cur || !this.cur ? job() : turn(job)); }
    drop(); if (this.now !== k) return this.lighten(o);
   
    const w = o.water, d = o.wt.image.data, j = { noon: 1, set: 3, rise: 5 }[t.bake]; for (let i = 0, n = w.length / 7; i < n; i++) { const s = (w[i * 7] / 255) ** 2, q = (w[i * 7 + j] / 255) ** 2 / 2; for (let c = 0; c < 3; c++) d[i * 4 + c] = Math.min(255, Math.sqrt((s * A[c] + q * B[c]) / 16) * 255 + .5); d[i * 4 + 3] = w[i * 7 + j + 1]; } o.wt.needsUpdate = true; o.lit = k;
  }
  // makes a gorge the one that is drawn and flown
  use(o) {
    if (this.cur && this.cur !== o) { const keep = this.next(o); for (const id in this.secs) { const q = this.secs[id]; if (q !== o && q !== keep && q.rt) { q.rt.dispose(); q.rt = null; q.lit = ''; } } }
    if (this.F) this.F.g.visible = this.F.s.visible = false; this.F = o.F; if (o.F) o.F.g.visible = o.F.s.visible = true; this.river.visible = !o.F; this.R.U.uBack.value.set(...kind(o.id) === 'ice' ? [.05, .20, .30] : [0, 0, 0]); { const m = this.R.U.uMouth.value, ic = +(kind(o.id) === 'ice'); [o.s0, o.s1].forEach((s, k) => { const i = Math.min(o.M.n - 1, Math.max(0, Math.round(s - o.M.s0))) * 4; m[k].set(o.path[i], o.path[i + 2], ic); }); } this.c.uFrost.value.set(...FROST[o.id] || [0, 1, 0]); this.c.uDry.value = +(kind(o.id) === 'dry'); this.c.uTint.value.set(...TINT[o.id] || [1, 1, 1]); this.cur = o; Object.assign(this, { P: o.P, M: o.M, s0: o.s0, s1: o.s1, path: o.path, room: o.room, air: o.air }); const c = this.c; c.uCourse.value = o.course; c.uS0.value = o.M.s0; c.uSN.value = o.M.n; c.uLight.value = o.rt.texture; c.uTH.value = o.M.TH; c.uWL.value = o.wt; c.uWA.value.set(o.M.w0, o.M.wn); c.uSE.value = o.M.s0 + o.M.n - 3; if (this.id) this.set(this.id); this.relit?.();
  }
  // starts from a chosen stretch
  get from() { return STAGES[this.stage][2]; }
  first() { return ORDER.find(k => ENDS[k] > this.from + 60); }
  async go(id) { if (!STAGES[id]) return; this.stage = id; const k = this.first(); if (this.cur.id === k) return; const o = await this.section(k); await this.lighten(o); this.use(o); }
  stages() { return Object.keys(STAGES); }
  get pick() { return this.stage; }
  // the whole mountain in one flight: each stretch takes over from the one before it on the open ground between them
  after(o = this.cur) { const i = ORDER.indexOf(o.id) + 1; return i < ORDER.length ? ORDER[i] : this.all ? null : ORDER[0]; }
  rewind() { const k = this.first(); if (this.cur.id === k) return; this.section(k).then(async o => { await this.lighten(o); if (this.first() === k) this.use(o); }).catch(() => {}); }
  // how thick the cloud is where two stretches touch (0 to 1); passes the baton when it is time
  relay(s) { const n = this.all && this.ready(); if (!n) return 0; const near = n.s0 < this.s1 + 80, at = near ? this.s1 - 20 : this.s1 + 40; if (s > at) this.use(n); return near ? Math.max(0, 1 - Math.abs(s - at) / 70) : 0; }
  next(o = this.cur) { return this.secs[this.after(o)]; }
  ready() { const n = this.next(); return n && n.lit === this.now ? n : null; }
  // fetches the gorge after this one while you fly
  ahead() { if (this.busyA) return; const id = this.after(), n = this.secs[id]; if (!id || n && n.lit === this.now) return; this.busyA = true; this.section(id).then(o => this.lighten(o)).catch(() => new Promise(r => setTimeout(r, 8000))).finally(() => { this.busyA = false; }); }
  async time(k) { if (!TIMES[k]) k = 'noon'; if (k === this.now) return; const was = this.now; this.now = k; try { await this.lighten(this.cur); } catch (e) { this.now = was; throw e; } this.uSL.value.set(...TIMES[k].sun); this.relit?.(); }
  // the game's own sun and sky take the same colours, for pilots, haze and trees
  tint() { const t = TIMES[this.now], U = this.R.U, S = this.R.sky.material.uniforms; S.uSkyLo.value.set(...t.lo || [1, 1, 1]); S.uSkyHi.value.set(...t.hi || [1, 1, 1]); if (t.plain) return; const c = U.uSunCol.value.copy(this.R.sun0) /* always from the untouched light: a race must not dim the one after it */, k = this.K = (c.x * .3 + c.y * .59 + c.z * .11) / (t.sun[0] * .3 + t.sun[1] * .59 + t.sun[2] * .11) * (t.pw || 1); c.set(...t.sun).multiplyScalar(k); U.uAmb.value.set(...t.sky).multiplyScalar(k * 1.1); U.uBounce.value.set(...t.sun).multiplyScalar(k * .05); }
  // light for one pilot: the eight measured points round it, blended
  lightUp(u, p, s) {
    const k = this.on ? Math.min(1, Math.max(0, Math.min((s - this.s0 + 60) / 60, (this.s1 + 20 - s) / 60))) : 0; u.uLK.value = k; if (!k) return;
    const K = this.uK.value, L = this.probe(p.x, p.y, p.z, s); u.uLR.value.set(L.rx, 0, L.rz); for (let q = 0; q < 6; q++) u.uLP.value[q].fromArray(L.c, q * 3).multiplyScalar(K); u.uLS.value = L.sun;
  }
  // measured light in the air: right, left, up, down, ahead, behind, in the bake's units
  probe(x, y, z, s) {
    const n = this.air.length / 75 / 36, t = TIMES[this.now], j = { rise: 3, set: 2 }[t.bake] || 1, [sk, bn] = hues(this.cur.id, t), i = Math.min(this.M.n - 2, Math.max(0, Math.round(s - this.M.s0))) * 4, P = this.path, b = i + this.M.n * 4, e = Math.hypot(P[b], P[b + 1]), rx = P[b] / e, rz = P[b + 1] / e, H = [10, 14, 18, 23];
    const h = Math.min(22.99, Math.max(10, y - P[i + 1])), hi = h < 14 ? 0 : h < 18 ? 1 : 2, fs = Math.min(n - 1.001, Math.max(0, (s - this.M.w0) / 3)), fo = Math.min(7.999, Math.max(0, ((x - P[i]) * rx + (z - P[i + 2]) * rz + 12) / 3)), si = fs | 0, oi = fo | 0, fh = (h - H[hi]) / (H[hi + 1] - H[hi]), S = new Float32Array(18), B = new Float32Array(18); let sun = 0;
    for (let c = 0; c < 8; c++) { const w = (c & 1 ? fs - si : 1 - fs + si) * (c & 2 ? fh : 1 - fh) * (c & 4 ? fo - oi : 1 - fo + oi), o = (((si + (c & 1)) * 4 + hi + (c >> 1 & 1)) * 9 + oi + (c >> 2)) * 75; for (let q = 0; q < 18; q++) { S[q] += w * (this.air[o + q] / 255) ** 2; B[q] += w * (this.air[o + j * 18 + q] / 255) ** 2 / 2; } sun += w * this.air[o + 71 + j] / 255; }
    return { rx, rz, sun, c: Array.from(S, (v, q) => v * sk[q % 3] + B[q] * bn[q % 3]) };
  }
  toward(L, x, y, z) { const r = x * L.rx + z * L.rz, f = x * L.rz - z * L.rx, q = L.c, i = r > 0 ? 0 : 3, j = y > 0 ? 6 : 9, k = f > 0 ? 12 : 15; return [0, 1, 2].map(c => q[i + c] * r * r + q[j + c] * y * y + q[k + c] * f * f); }
  // the eye opens up in deep shade and closes again in the sun, about a second behind the light
  eye(s) {
    const ice = ICY.includes(this.cur.id), a = TIMES[this.now].adapt || 0; if (!a) return ice ? TIMES[this.now].ice?.[2] || .78 : 1; const i = Math.min(this.M.n - 2, Math.max(0, Math.round(s + 25 - this.M.s0))) * 4, P = this.path, L = this.probe(P[i], P[i + 1] + 16, P[i + 2], s + 25), l = (L.c.reduce((q, v, k) => q + v * [.3, .6, .1][k % 3], 0) / 6) + L.sun * 4, want = Math.min(a, Math.max(ice ? .7 : 1, Math.sqrt(4 / l))), now = performance.now(), dt = now - (this.eyT || 0); this.eyT = now;
    return this.ey = dt > 600 || !this.ey ? want : this.ey + (want - this.ey) * (1 - Math.exp(-dt / 900));
  }
  set(id) {
    { const P = W.lines.jungfrau, q = P.find(p => p[3] > (this.s0 + this.s1) / 2 && p[4] < .985); this.end = Math.min(this.s1 - 70, q ? q[3] : 1e9); } // leave before the walls open out
    this.id = id; this.on = id === 'jungfrau' && !!this.P; this.group.visible = this.shade.visible = this.on; const G = W.gorge.jungfrau, P = W.lines.jungfrau; let a = 0, b = 0; if (this.on) { a = P.findIndex(p => p[3] > this.s0); b = P.findIndex(p => p[3] > this.s1); G.room = { d: this.room, s0: this.M.s0, a: this.s0, b: this.s1, n: this.M.room }; } else delete G.room; this.gorge.u.uHD.value.set(a, b);
  }
  update(cam, focus, s) {
    const F = this.R.finalMat.uniforms.uFilm.value; if (!this.on) { F.x = 0; this.R.finalMat.uniforms.uNightG.value = 0; this.R.U.uDim.value = 1; return; } cam.updateMatrixWorld(); this.uK.value = this.R.U.uSunCol.value.y / this.uSL.value.y; this.R.finalMat.uniforms.uNightG.value = TIMES[this.now].night || 0; this.R.finalMat.uniforms.uPunch.value = TIMES[this.now].punch || 0;
    { const m = this.inside = Math.min(1, Math.max(0, Math.min((s - this.s0 + 70) / 90, (this.s1 + 20 - s) / 90))); const k = m * m * (3 - 2 * m), T = TIMES[this.now], open = T.open || OPEN; F.set(1, T.e / this.uK.value * (k ? this.eye(s) * k + open * (1 - k) : open)); this.R.U.uDim.value = 1 - .30 * k; }
    const n = [0, 0, 0, 0], top = this.R.quality === 'high', lo = this.R.quality === 'low'; this.mx.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.fr.setFromProjectionMatrix(this.mx); for (const s of this.sets) for (const l of s) if (l) l.n = 0; const sp = this.sp ||= new THREE.Sphere();
    const put = (e, p) => { const A = e.g.attributes.iA.array, B = e.g.attributes.iB.array, i = e.n++ * 4; A[i] = p.s; A[i + 1] = p.h; A[i + 2] = p.sc; A[i + 3] = p.m ? -1 : 1; B[i] = 0; B[i + 1] = p.sd; B[i + 2] = p.b; B[i + 3] = p.lean; }, flush = e => { e.g.instanceCount = e.n; e.o.visible = e.n > 0; if (e.n) for (const k of ['iA', 'iB']) { const A = e.g.attributes[k]; A.clearUpdateRanges(); A.addUpdateRange(0, e.n * 4); A.needsUpdate = true; } };
    for (const s of this.sets) for (const l of s) if (l) l.sh.n = 0; const su = this.R.U.uSun.value, w = this.w ||= new THREE.Vector3(), live = this.R.q.shadow;
    for (const p of this.P) { sp.center.copy(p.c); sp.radius = p.r; const D = p.c.distanceTo(cam.position); if (live) { w.subVectors(p.c, focus || cam.position); const a = w.dot(su); if (a > -160 && w.addScaledVector(su, -a).length() < 150 + p.r) put(this.sets[p.k][top ? D < 90 ? 1 : 2 : 3].sh, p); }
      if (!this.fr.intersectsSphere(sp) || (!top && (p.s > s + (lo ? 430 : 520) || p.s < s - 60))) continue; const d = Math.max(0, D - p.r * .7), l = !top ? (d < 7 ? 1 : d < (lo ? 55 : 62) ? 2 : 3) : d < 38 ? 0 : d < 120 ? 1 : d < 330 ? 2 : 3; put(this.sets[p.k][l], p); n[l]++; }
    if (this.F) this.rocks(cam, s); this.tris = 0; for (const s of this.sets) for (const e of s) if (e) { flush(e); flush(e.sh); this.tris += (e.n + e.sh.n) * e.g.index.count / 3; } this.n = n;
  }
}
