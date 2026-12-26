// The detailed gorge: scanned cliffs as real geometry, with light worked out beforehand in Cycles (tools/scans/hd_*.py).
// Pieces are bent along the course on the GPU; every vertex reads its light from one big table.
import * as THREE from 'three';
import * as S from './shaders.js';
import { W } from './world.js';

const v = x => ({ value: x }), get = async (n, T) => { const r = await fetch('hd/' + n + '?v=3'); if (!r.ok) throw new Error('Could not load ' + n); return new T(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); };
const img = (R, n, srgb) => fetch('hd/' + n + '?v=3').then(r => { if (!r.ok) throw new Error('Could not load ' + n); return r.blob(); }).then(b => createImageBitmap(b, { imageOrientation: 'none', colorSpaceConversion: 'none', premultiplyAlpha: 'none' })).then(b => { const t = new THREE.Texture(b); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; R.r.initTexture(t); b.close?.(); return t; });

// hours of the day. sun, sky: colour of the light in the bake's units; e: exposure; night: how far the picture is graded to moonlight
const NOON = [[2.9, 4.5, 7.2], [66, 52, 37]]; // blue sky, and the sun's light after a bounce off the rock
export const TIMES = {
  sunrise: { name: 'Sunrise', mood: 'gRise', bake: 'rise', sun: [43, 23.5, 11.5], sky: [7.8, 5.9, 6.9], e: .74, lo: [.62, .36, .26], hi: [.26, .33, .52] },
  noon: { name: 'Midday', mood: 'noon', bake: 'noon', plain: 1, sun: [51.7, 45, 36.5], sky: NOON[0], bnc: NOON[1], e: .36, adapt: 1.9 },
  sunset: { name: 'Sunset', mood: 'gSet', bake: 'set', sun: [66, 25, 6.5], sky: [4.4, 3.3, 5.6], e: .74, dim: .8, lo: [.75, .27, .09], hi: [.24, .20, .42] },
  dusk: { name: 'Dusk', mood: 'gDusk', bake: 'set', sun: [21, 5.2, 4.2], sky: [3.3, 2.5, 6.4], e: 1.15, dim: .62, lo: [.42, .10, .10], hi: [.07, .07, .22] },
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
float sunVis(vec3 P,vec3 n,float baked){ if(uSMOn<.5) return baked; vec3 q=(uSMat*vec4(P+n*.14,1.)).xyz*.5+.5; vec2 e=abs(q.xy-.5); float ed=max(e.x,e.y); if(ed>.49||q.z>1.) return baked;
  float a=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*6.283,s=0.; mat2 m=mat2(cos(a),sin(a),-sin(a),cos(a)); for(int i=0;i<8;i++){ float r=sqrt((float(i)+.5)/8.),t=float(i)*2.4; s+=step(q.z-.0006,textureLod(uSM,q.xy+m*vec2(cos(t),sin(t))*r*1.5/2048.,0.).r); }
  return mix(s/8.,baked,smoothstep(.36,.48,ed)); }
`;
const ROCK_F = S.COMMON + SUNVIS + /* glsl */`
uniform sampler2D uD,uN,uDet2; uniform vec3 uSL; uniform float uK,uSat,uVal; varying vec3 vP,vN,vL; varying vec2 vT; varying float vS;
float det(vec3 q,vec3 w){ return texture2D(uDet2,q.zy).r*w.x+texture2D(uDet2,q.xz).r*w.y+texture2D(uDet2,q.xy).r*w.z; }
void main(){ vec3 n0=normalize(vN),V=normalize(uCam-vP); if(dot(n0,V)<-.25&&!gl_FrontFacing) n0=n0;
  vec3 c=texture2D(uD,vT).rgb; float mx=max(c.r,max(c.g,c.b)); c=(mx-(mx-c)*uSat)*uVal;
  vec3 dp1=dFdx(vP),dp2=dFdy(vP); vec2 d1=dFdx(vT),d2=dFdy(vT); vec3 a=cross(dp2,n0),b=cross(n0,dp1),T=a*d1.x+b*d2.x,B=a*d1.y+b*d2.y; float iv=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-20)); vec3 t=texture2D(uN,vT).xyz*2.-1.; t.y=-t.y; vec3 n=normalize(T*iv*t.x+B*iv*t.y+n0*max(t.z,.2));
  vec3 w=pow(abs(n0),vec3(5.)); w/=w.x+w.y+w.z; float dist=length(vP-uCam); vec3 q=vP*.32; float h=det(q,w); c*=clamp(.45+(h-.15)*1.75,.45,1.5);
  { vec3 r1=cross(dp2,n),r2=cross(n,dp1); float D=dot(dp1,r1),e=.045*smoothstep(90.,15.,dist); vec2 dh=vec2(dFdx(h),dFdy(h))*e; n=normalize(abs(D)*n-sign(D)*(dh.x*r1+dh.y*r2)); }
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

// an hour's light: open sky and bounced sun, each in its colour (rgb), and where the sun shines (a)
const MIX_F = /* glsl */`uniform sampler2D uA,uB; uniform vec3 uCA,uCB; void main(){ ivec2 p=ivec2(gl_FragCoord.xy); int h=textureSize(uA,0).y; float a=texelFetch(uA,p,0).r,b=texelFetch(uB,p,0).r,s=texelFetch(uB,p+ivec2(0,h),0).r; gl_FragColor=vec4(sqrt((a*a*uCA+b*b*.5*uCB)/16.),smoothstep(.03,.97,s)); }`;
const bounce = t => t.bnc || t.sun.map(x => x * 1.5);
const ORDER = ['a', 'b', 'd']; // the finished stretches, down the course
export const STAGES = { a: ['River gorge', '900 m'], b: ['The narrows', '750 m'], d: ['Lower gorge', '800 m'] };

export class HD {
  constructor(R, gorge) { this.R = R; this.gorge = gorge; this.on = false; this.group = new THREE.Group(); R.scene.add(this.group); this.shade = new THREE.Group(); R.smScene?.add(this.shade); }
  async load(time) {
    const R = this.R, M = this.models = (await fetch('hd/hd.json?v=3').then(r => r.json())).models; this.now = TIMES[time] ? time : 'sunset'; this.secs = {};
    const z = R.quality === 'low' ? '2' : ''; // phones: the same cliffs, quarter-size photographs, one detail level down
    const [a, b, ad, an, bd, bn, det] = await Promise.all([get('a.bin', Uint8Array), get('b.bin', Uint8Array), img(R, 'a_d' + z + '.webp', 1), img(R, 'a_n' + z + '.webp'), img(R, 'b_d' + z + '.webp', 1), img(R, 'b_n' + z + '.webp'), img(R, 'det' + z + '.webp'), this.section(ORDER[0])]);
    this.uK = v(1); this.uSL = v(new THREE.Vector3(...TIMES[this.now].sun)); const c = this.c = { uCourse: v(null), uS0: v(0), uSN: v(2), uK: this.uK, uSL: this.uSL, uLight: v(null), uTH: v(1), uWL: v(null), uWA: v(new THREE.Vector2(0, 1)), uSE: v(0) }, most = 400;
    this.sets = M.map((m, i) => {
      const buf = (i ? b : a).buffer, mat = R.mat(ROCK_V, ROCK_F, { ...c, uLo: v(new THREE.Vector3(...m.lo)), uHi: v(new THREE.Vector3(...m.hi)), uFC: v(new THREE.Vector2(m.f, m.c)), uD: v(i ? bd : ad), uN: v(i ? bn : an), uDet2: v(det), uSat: v(i ? .38 : .75), uVal: v(i ? 1 : 1.05) }, { side: THREE.DoubleSide }), md = R.mat(ROCK_V, S.DEPTH_F, { ...c, uLo: mat.uniforms.uLo, uHi: mat.uniforms.uHi, uFC: mat.uniforms.uFC }, { side: THREE.DoubleSide, defines: { DEPTH: 1 } });
      return m.lods.map(([off, nv, ni]) => { const g = new THREE.InstancedBufferGeometry(), at = (T, o, n, nm, norm) => { const A = new T(nv * n), S0 = new DataView(buf, off), sz = A.BYTES_PER_ELEMENT; for (let q = 0; q < nv; q++) for (let e = 0; e < n; e++) A[q * n + e] = sz === 2 ? S0.getUint16(q * 22 + o + e * 2, true) : T === Int8Array ? S0.getInt8(q * 22 + o + e) : S0.getUint8(q * 22 + o + e); g.setAttribute(nm, new THREE.BufferAttribute(A, n, norm)); };
        at(Uint16Array, 0, 3, 'position', true); at(Uint8Array, 6, 2, 'wt', true); at(Uint16Array, 8, 2, 'tc', true); at(Int8Array, 12, 2, 'nr', true); at(Uint16Array, 14, 3, 'ix', false); g.setIndex(new THREE.BufferAttribute(new Uint32Array(buf.slice(off + nv * 22, off + nv * 22 + ni * 4)), 1));
        for (const n of ['iA', 'iB']) { const A = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4); A.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, A); } g.instanceCount = 0; const o = new THREE.Mesh(g, mat); o.frustumCulled = false; o.renderOrder = -2; this.group.add(o); const sh = () => { const k = new THREE.InstancedBufferGeometry(); for (const q of ['position', 'wt', 'tc', 'nr', 'ix']) k.setAttribute(q, g.attributes[q]); k.setIndex(g.index); for (const q of ['iA', 'iB']) k.setAttribute(q, new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage)); k.instanceCount = 0; const d = new THREE.Mesh(k, md); d.frustumCulled = false; this.shade.add(d); return { g: k, o: d, n: 0 }; }; return { g, o, n: 0, sh: sh() }; }); });
    const rg = new THREE.PlaneGeometry(1, 2, 220, 8); rg.translate(.5, 0, 0); this.river = new THREE.Mesh(rg, R.mat(RIVER_V, RIVER_F, c, { side: THREE.DoubleSide })); this.river.frustumCulled = false; this.group.add(this.river);
    this.fr = new THREE.Frustum(); this.mx = new THREE.Matrix4(); const first = this.secs[ORDER[0]]; await this.lighten(first); this.use(first); return this;
  }
  // one gorge: where its pieces stand, the river, the room to fly in
  section(id) {
    return (this.fetching ||= {})[id] ||= (async () => {
      const [M, path, room, water, air] = await Promise.all([fetch('hd/' + id + '/sec.json?v=3').then(r => r.json()), get(id + '/path.bin', Float32Array), get(id + '/room.bin', Float32Array), get(id + '/water.bin', Uint8Array), get(id + '/air.bin', Uint8Array)]), tex = (d, w, h, ty, f) => { const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, ty); t.minFilter = t.magFilter = f; return t; };
      const o = { id, M, path, room, water, air, course: tex(path, M.n, 2, THREE.FloatType, THREE.NearestFilter), wt: tex(new Uint8Array(M.wn * 56 * 4), M.wn, 56, THREE.UnsignedByteType, THREE.LinearFilter), P: M.pieces.map(p => ({ k: p[0], sd: p[1], s: p[2], h: p[3], sc: p[4], m: p[5], o: p[6], b: p[7] })) }; o.course.needsUpdate = true;
      const s = o.P.map(p => p.s); o.s0 = Math.min(...s) - 14; o.s1 = Math.max(...s) + 14;
      for (const p of o.P) { const i = Math.min(M.n - 1, Math.max(0, Math.round(p.s - M.s0))) * 4, j = i + M.n * 4, g = p.sd * 2 - 1, q = (p.sd ? path[j + 2] : path[i + 3]) + 8, e = Math.hypot(path[j], path[j + 1]), m = this.models[p.k]; p.c = new THREE.Vector3(path[i] + path[j] / e * q * g, path[i + 1] + p.h + 5 * p.sc, path[i + 2] + path[j + 1] / e * q * g); p.r = m.w * .55 * p.sc + 6; p.lean = 3.4 + 15 * (1 - Math.exp(-Math.max(0, p.h + 4) / 75)) + p.o; }
      return this.secs[id] = o;
    })().catch(e => { delete this.fetching[id]; throw e; });
  }
  // mixes this hour's light for one gorge; pictures are let go again afterwards
  async lighten(o) {
    const k = this.now, t = TIMES[k]; if (o.lit === k) return; const pic = async n => { const r = await fetch('hd/' + o.id + '/' + n + '.webp?v=3'); if (!r.ok) throw new Error('Could not load ' + n); const x = new THREE.Texture(await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })); x.flipY = false; x.generateMipmaps = false; x.minFilter = x.magFilter = THREE.NearestFilter; x.needsUpdate = true; return x; };
    const [a, b] = await Promise.all([pic('sky'), pic(t.bake)]), R = this.R, drop = () => { for (const x of [a, b]) { x.image.close(); x.dispose(); } }; if (this.now !== k) { drop(); return this.lighten(o); }
    o.rt ||= this.spare?.height === o.M.H ? this.spare : new THREE.WebGLRenderTarget(4096, o.M.H, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false }); if (this.spare === o.rt) this.spare = null;
    const m = this.mixer ||= new THREE.ShaderMaterial({ vertexShader: S.FSV, fragmentShader: MIX_F, uniforms: { uA: v(null), uB: v(null), uCA: v(new THREE.Vector3()), uCB: v(new THREE.Vector3()) }, depthTest: false, depthWrite: false }), u = m.uniforms, B = bounce(t); u.uA.value = a; u.uB.value = b; u.uCA.value.set(...t.sky); u.uCB.value.set(...B); R.pass(m, o.rt); u.uA.value = u.uB.value = null; drop();
    const w = o.water, d = o.wt.image.data, j = { noon: 1, set: 3, rise: 5 }[t.bake]; for (let i = 0, n = w.length / 7; i < n; i++) { const s = (w[i * 7] / 255) ** 2, q = (w[i * 7 + j] / 255) ** 2 / 2; for (let c = 0; c < 3; c++) d[i * 4 + c] = Math.min(255, Math.sqrt((s * t.sky[c] + q * B[c]) / 16) * 255 + .5); d[i * 4 + 3] = w[i * 7 + j + 1]; } o.wt.needsUpdate = true; o.lit = k;
  }
  // makes a gorge the one that is drawn and flown
  use(o) {
    if (this.cur && this.cur !== o) { const keep = this.next(o); for (const id in this.secs) { const q = this.secs[id]; if (q !== o && q !== keep && q.rt) { q.rt.dispose(); q.rt = null; q.lit = ''; } } }
    this.cur = o; Object.assign(this, { P: o.P, M: o.M, s0: o.s0, s1: o.s1, path: o.path, room: o.room, air: o.air }); const c = this.c; c.uCourse.value = o.course; c.uS0.value = o.M.s0; c.uSN.value = o.M.n; c.uLight.value = o.rt.texture; c.uTH.value = o.M.TH; c.uWL.value = o.wt; c.uWA.value.set(o.M.w0, o.M.wn); c.uSE.value = o.M.s0 + o.M.n - 3; if (this.id) this.set(this.id); this.relit?.();
  }
  // starts from a chosen stretch
  async go(id) { if (!STAGES[id] || this.cur.id === id) return; const o = await this.section(id); await this.lighten(o); this.use(o); }
  next(o = this.cur) { return this.secs[ORDER[(ORDER.indexOf(o.id) + 1) % ORDER.length]]; }
  ready() { const n = this.next(); return n && n.lit === this.now ? n : null; }
  // fetches the gorge after this one while you fly
  ahead() { if (this.busyA) return; const id = ORDER[(ORDER.indexOf(this.cur.id) + 1) % ORDER.length], n = this.secs[id]; if (n && n.lit === this.now) return; this.busyA = true; this.section(id).then(o => this.lighten(o)).catch(() => new Promise(r => setTimeout(r, 8000))).finally(() => { this.busyA = false; }); }
  async time(k) { if (!TIMES[k]) k = 'noon'; if (k === this.now) return; const was = this.now; this.now = k; try { await this.lighten(this.cur); } catch (e) { this.now = was; throw e; } this.uSL.value.set(...TIMES[k].sun); this.relit?.(); }
  // the game's own sun and sky take the same colours, for pilots, haze and trees
  tint() { const t = TIMES[this.now], U = this.R.U, S = this.R.sky.material.uniforms; S.uSkyLo.value.set(...t.lo || [1, 1, 1]); S.uSkyHi.value.set(...t.hi || [1, 1, 1]); if (t.plain) return; const c = U.uSunCol.value, k = this.K = (c.x * .3 + c.y * .59 + c.z * .11) / (t.sun[0] * .3 + t.sun[1] * .59 + t.sun[2] * .11); c.set(...t.sun).multiplyScalar(k); U.uAmb.value.set(...t.sky).multiplyScalar(k * 1.1); U.uBounce.value.set(...t.sun).multiplyScalar(k * .05); }
  // light for one pilot: the eight measured points round it, blended
  lightUp(u, p, s) {
    const k = this.on ? Math.min(1, Math.max(0, Math.min((s - this.s0 + 60) / 60, (this.s1 + 20 - s) / 60))) : 0; u.uLK.value = k; if (!k) return;
    const K = this.uK.value, L = this.probe(p.x, p.y, p.z, s); u.uLR.value.set(L.rx, 0, L.rz); for (let q = 0; q < 6; q++) u.uLP.value[q].fromArray(L.c, q * 3).multiplyScalar(K); u.uLS.value = L.sun;
  }
  // measured light in the air: right, left, up, down, ahead, behind, in the bake's units
  probe(x, y, z, s) {
    const n = this.air.length / 75 / 36, t = TIMES[this.now], j = { rise: 3, set: 2 }[t.bake] || 1, bn = bounce(t), i = Math.min(this.M.n - 2, Math.max(0, Math.round(s - this.M.s0))) * 4, P = this.path, b = i + this.M.n * 4, e = Math.hypot(P[b], P[b + 1]), rx = P[b] / e, rz = P[b + 1] / e, H = [10, 14, 18, 23];
    const h = Math.min(22.99, Math.max(10, y - P[i + 1])), hi = h < 14 ? 0 : h < 18 ? 1 : 2, fs = Math.min(n - 1.001, Math.max(0, (s - this.M.w0) / 3)), fo = Math.min(7.999, Math.max(0, ((x - P[i]) * rx + (z - P[i + 2]) * rz + 12) / 3)), si = fs | 0, oi = fo | 0, fh = (h - H[hi]) / (H[hi + 1] - H[hi]), S = new Float32Array(18), B = new Float32Array(18); let sun = 0;
    for (let c = 0; c < 8; c++) { const w = (c & 1 ? fs - si : 1 - fs + si) * (c & 2 ? fh : 1 - fh) * (c & 4 ? fo - oi : 1 - fo + oi), o = (((si + (c & 1)) * 4 + hi + (c >> 1 & 1)) * 9 + oi + (c >> 2)) * 75; for (let q = 0; q < 18; q++) { S[q] += w * (this.air[o + q] / 255) ** 2; B[q] += w * (this.air[o + j * 18 + q] / 255) ** 2 / 2; } sun += w * this.air[o + 71 + j] / 255; }
    return { rx, rz, sun, c: Array.from(S, (v, q) => v * t.sky[q % 3] + B[q] * bn[q % 3]) };
  }
  toward(L, x, y, z) { const r = x * L.rx + z * L.rz, f = x * L.rz - z * L.rx, q = L.c, i = r > 0 ? 0 : 3, j = y > 0 ? 6 : 9, k = f > 0 ? 12 : 15; return [0, 1, 2].map(c => q[i + c] * r * r + q[j + c] * y * y + q[k + c] * f * f); }
  // the eye opens up in deep shade and closes again in the sun, about a second behind the light
  eye(s) {
    const a = TIMES[this.now].adapt || 0; if (!a) return 1; const i = Math.min(this.M.n - 2, Math.max(0, Math.round(s + 25 - this.M.s0))) * 4, P = this.path, L = this.probe(P[i], P[i + 1] + 16, P[i + 2], s + 25), l = (L.c.reduce((q, v, k) => q + v * [.3, .6, .1][k % 3], 0) / 6) + L.sun * 4, want = Math.min(a, Math.max(1, Math.sqrt(4 / l))), now = performance.now(), dt = now - (this.eyT || 0); this.eyT = now;
    return this.ey = dt > 600 || !this.ey ? want : this.ey + (want - this.ey) * (1 - Math.exp(-dt / 900));
  }
  set(id) {
    { const P = W.lines.jungfrau, q = P.find(p => p[3] > (this.s0 + this.s1) / 2 && p[4] < .985); this.end = Math.min(this.s1 - 70, q ? q[3] : 1e9); } // leave before the walls open out
    this.id = id; this.on = id === 'jungfrau' && !!this.P; this.group.visible = this.shade.visible = this.on; const G = W.gorge.jungfrau, P = W.lines.jungfrau; let a = 0, b = 0; if (this.on) { a = P.findIndex(p => p[3] > this.s0); b = P.findIndex(p => p[3] > this.s1); G.room = { d: this.room, s0: this.M.s0, a: this.s0, b: this.s1, n: this.M.room }; } else delete G.room; this.gorge.u.uHD.value.set(a, b);
  }
  update(cam, focus, s) {
    const F = this.R.finalMat.uniforms.uFilm.value; if (!this.on) { F.x = 0; this.R.finalMat.uniforms.uNightG.value = 0; this.R.U.uDim.value = 1; return; } cam.updateMatrixWorld(); this.uK.value = this.R.U.uSunCol.value.y / this.uSL.value.y; this.R.finalMat.uniforms.uNightG.value = TIMES[this.now].night || 0;
    { const m = this.inside = Math.min(1, Math.max(0, Math.min((s - this.s0 + 70) / 90, (this.s1 + 20 - s) / 90))); F.set(m * m * (3 - 2 * m), TIMES[this.now].e / this.uK.value * this.eye(s)); this.R.U.uDim.value = 1 - .30 * F.x; }
    const n = [0, 0, 0, 0], q = { low: .45, medium: .8, high: 1 }[this.R.quality] || .8;  this.mx.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.fr.setFromProjectionMatrix(this.mx); for (const s of this.sets) for (const l of s) l.n = 0; const sp = this.sp ||= new THREE.Sphere();
    const put = (e, p) => { const A = e.g.attributes.iA.array, B = e.g.attributes.iB.array, i = e.n++ * 4; A[i] = p.s; A[i + 1] = p.h; A[i + 2] = p.sc; A[i + 3] = p.m ? -1 : 1; B[i] = 0; B[i + 1] = p.sd; B[i + 2] = p.b; B[i + 3] = p.lean; }, flush = e => { e.g.instanceCount = e.n; e.o.visible = e.n > 0; if (e.n) for (const k of ['iA', 'iB']) { const A = e.g.attributes[k]; A.clearUpdateRanges(); A.addUpdateRange(0, e.n * 4); A.needsUpdate = true; } };
    for (const s of this.sets) for (const l of s) l.sh.n = 0; const su = this.R.U.uSun.value, w = this.w ||= new THREE.Vector3(), live = this.R.q.shadow;
    for (const p of this.P) { sp.center.copy(p.c); sp.radius = p.r; const D = p.c.distanceTo(cam.position); if (live) { w.subVectors(p.c, focus || cam.position); const a = w.dot(su); if (a > -160 && w.addScaledVector(su, -a).length() < 150 + p.r) put(this.sets[p.k][D < 90 * q ? 1 : 2].sh, p); }
      if (!this.fr.intersectsSphere(sp) || (this.R.quality === 'low' && (p.s > s + 430 || p.s < s - 60))) continue; const d = Math.max(0, D - p.r * .7), l = this.R.quality === 'low' ? (d < 16 ? 1 : d < 70 ? 2 : 3) : d < 38 * q ? 0 : d < 120 * q ? 1 : d < 330 * q ? 2 : 3; put(this.sets[p.k][l], p); n[l]++; }
    this.tris = 0; for (const s of this.sets) for (const e of s) { flush(e); flush(e.sh); this.tris += (e.n + e.sh.n) * e.g.index.count / 3; } this.n = n;
  }
}
