// The finished picture: the scene in high range, soft shade where light cannot reach, sunbeams, glow, colour and film curve.
// Everything after the scene is drawn at half size or less, except one last pass that puts it together.
import * as THREE from 'three';
import { SUN } from './world.js';

const VERT = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }';
const DEPTH = /* glsl */`uniform sampler2D tDepth; uniform vec2 uNF; float far(float d){ return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); } float depthAt(vec2 p){ return far(texture2D(tDepth,p).r); }\n`;
const NOISE = 'float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }\n';

const SHADE = /* glsl */`varying vec2 v; uniform vec2 uPx, uRay; ${DEPTH}${NOISE}
vec3 at(vec2 p){ float z=depthAt(p); return vec3((p*2.-1.)*uRay*z,-z); }
void main(){
  float z=depthAt(v); if(z>70.){ gl_FragColor=vec4(1.,1.,1.,1.); return; }
  vec3 P=vec3((v*2.-1.)*uRay*z,-z), l=at(v-vec2(uPx.x,0.)), r=at(v+vec2(uPx.x,0.)), d=at(v-vec2(0.,uPx.y)), u=at(v+vec2(0.,uPx.y));
  vec3 dx=abs(l.z-P.z)<abs(r.z-P.z)?P-l:r-P, dy=abs(d.z-P.z)<abs(u.z-P.z)?P-d:u-P, N=normalize(cross(dx,dy));
  float R=mix(.38,1.1,smoothstep(3.,40.,z)), turn=ign(gl_FragCoord.xy)*6.2832, sum=0.; vec2 spread=min(vec2(R/z)/uRay*.5,vec2(.12));
  for(int i=0;i<TAPS;i++){ float q=(float(i)+.5)/float(TAPS), a=turn+float(i)*2.39996; vec3 D=at(v+vec2(cos(a),sin(a))*sqrt(q)*spread)-P; float L=dot(D,D); sum+=max(0.,dot(N,D)-.012*z*.25-.008)/(L+.02)*max(0.,1.-L/(R*R)); }
  float ao=1.-clamp(sum/float(TAPS)*2.6*R,0.,1.); float far01=clamp(z/70.,0.,1.);
  gl_FragColor=vec4(mix(ao,1.,smoothstep(30.,70.,z)),floor(far01*255.)/255.,fract(far01*255.),1.);
}`;
const SOFTEN = /* glsl */`varying vec2 v; uniform sampler2D tShade; uniform vec2 uPx;
void main(){ vec4 c=texture2D(tShade,v); float z=c.g+c.b/255., s=0., w=0.; for(int y=0;y<4;y++) for(int x=0;x<4;x++){ vec4 q=texture2D(tShade,v+(vec2(float(x),float(y))-1.5)*uPx); float k=1./(1e-3+abs(q.g+q.b/255.-z)/(z+.01)*9.); s+=q.r*k; w+=k; } gl_FragColor=vec4(s/w,c.gb,1.); }`;
const RAYS = /* glsl */`varying vec2 v; uniform sampler2D tScene; uniform vec3 uSunAt; uniform float uAspect; ${DEPTH}${NOISE}
void main(){ vec2 to=(uSunAt.xy-v)*.85; float j=ign(gl_FragCoord.xy), s=0., w=0.; for(int i=0;i<22;i++){ float t=(float(i)+j)/22.; vec2 p=v+to*t; vec2 q=(p-uSunAt.xy)*vec2(uAspect,1.); float k=1.-t*.55, open=step(.99999,texture2D(tDepth,p).r)*exp(-dot(q,q)*5.); vec3 c=texture2D(tScene,p).rgb; s+=open*min(dot(c,vec3(.3,.5,.2)),2.5)*k; w+=k; } gl_FragColor=vec4(vec3(s/w*.4),1.); }`;
const BLUR = 'varying vec2 v; uniform sampler2D tMap; uniform vec2 uPx; void main(){ vec3 s=vec3(0.); for(int y=0;y<4;y++) for(int x=0;x<4;x++) s+=texture2D(tMap,v+(vec2(float(x),float(y))*1.5-2.25)*uPx).rgb; gl_FragColor=vec4(s/16.,1.); }';
const DOWN = /* glsl */`varying vec2 v; uniform sampler2D tMap; uniform vec2 uPx; uniform float uFirst;
vec3 g(float x,float y){ vec3 c=min(texture2D(tMap,v+vec2(x,y)*uPx).rgb,vec3(40.)); if(uFirst>.5){ float l=max(max(c.r,c.g),c.b); c*=smoothstep(1.7,3.4,l)/(1.+l*.06); } return c; }
void main(){ gl_FragColor=vec4(g(0.,0.)*.5+(g(-1.,-1.)+g(1.,-1.)+g(-1.,1.)+g(1.,1.))*.125,1.); }`;
const UP = /* glsl */`varying vec2 v; uniform sampler2D tMap; uniform vec2 uPx; uniform float uGain;
vec3 g(float x,float y){ return texture2D(tMap,v+vec2(x,y)*uPx).rgb; }
void main(){ gl_FragColor=vec4((g(0.,0.)*4.+(g(-1.,0.)+g(1.,0.)+g(0.,-1.)+g(0.,1.))*2.+g(-1.,-1.)+g(1.,-1.)+g(-1.,1.)+g(1.,1.))/16.*uGain,1.); }`;
const FINISH = /* glsl */`varying vec2 v; uniform sampler2D tScene,tShade,tRays,tGlow; uniform float uHurt,uShade,uRays,uGlow; uniform vec3 uWarm; ${NOISE}
void main(){
  vec3 c=texture2D(tScene,v).rgb; float l=dot(c,vec3(.3,.5,.2));
  if(uShade>0.){ float a=texture2D(tShade,v).r; c*=mix(1.,a,uShade*(1.-.55*smoothstep(.45,2.2,l))); } // sunlit places keep their light: only the sky's share is held back
  if(uRays>0.) c+=uWarm*texture2D(tRays,v).r*uRays;
  if(uGlow>0.) c+=texture2D(tGlow,v).rgb*uGlow;
  l=dot(c,vec3(.3,.5,.2)); c=mix(vec3(l),c,1.02-uHurt*.6); c*=mix(vec3(.93,.98,1.09),vec3(1.05,1.,.93),smoothstep(0.,.75,l));
  float d=length(v-.5); c*=1.-smoothstep(.35,.95,d)*.50; gl_FragColor=vec4(max(c,0.),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb+=(ign(gl_FragCoord.xy)-.5)/255.; // a grain too fine to see, so that the sky has no steps in it
}`;

export class Picture {
  constructor(renderer, scene, cam) {
    this.r = renderer; this.scene = scene; this.cam = cam; this.on = { shade: true, rays: true, glow: true }; this.samples = 4; this.taps = 10; this.scale = 1;
    const u = this.u = { tScene: { value: null }, tDepth: { value: null }, tShade: { value: null }, tRays: { value: null }, tGlow: { value: null }, tMap: { value: null }, uNF: { value: new THREE.Vector2() }, uRay: { value: new THREE.Vector2() }, uSunAt: { value: new THREE.Vector3() }, uAspect: { value: 1 }, uHurt: { value: 0 }, uShade: { value: 0 }, uRays: { value: 0 }, uGlow: { value: 0 }, uWarm: { value: new THREE.Color(1, .74, .42) }, uPx: { value: new THREE.Vector2() }, uFirst: { value: 0 }, uGain: { value: 1 } };
    const mat = (fragmentShader, more) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false, ...more });
    this.m = { shade: mat(SHADE, { defines: { TAPS: 10 } }), soften: mat(SOFTEN), rays: mat(RAYS), blur: mat(BLUR), down: mat(DOWN), up: mat(UP, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }), finish: mat(FINISH, { toneMapped: true }) };
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad = new THREE.Mesh(g, this.m.finish); this.quad.frustumCulled = false; this.flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.t = []; this.key = '';
  }
  get hurt() { return this.u.uHurt; }
  resize() { // new targets only when a size really changed
    const s = this.r.getDrawingBufferSize(new THREE.Vector2()), w = Math.max(2, Math.round(s.x * this.scale)), h = Math.max(2, Math.round(s.y * this.scale)), key = [w, h, this.samples].join(); if (key === this.key) return; this.key = key; for (const t of this.t) { t.depthTexture?.dispose(); t.dispose(); } this.t = [];
    const mk = (k, type, more) => { const t = new THREE.WebGLRenderTarget(Math.max(1, Math.round(w / k)), Math.max(1, Math.round(h / k)), { type, depthBuffer: false, ...more }); this.t.push(t); return t; }, H = THREE.HalfFloatType, B = THREE.UnsignedByteType;
    this.main = mk(1, H, { depthBuffer: true, samples: this.samples, depthTexture: new THREE.DepthTexture(w, h) }); this.shadeA = mk(2, B, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.shadeB = mk(2, B); this.beams = mk(4, B); this.beamsB = mk(4, B); this.mips = [2, 4, 8, 16, 32].map(k => mk(k, H));
  }
  pass(m, target, clear = true) { this.quad.material = m; this.r.setRenderTarget(target); const a = this.r.autoClear; this.r.autoClear = clear && !!target; this.r.render(this.quad, this.flat); this.r.autoClear = a; }
  render() {
    const { r, u, m, cam } = this; this.resize(); r.setRenderTarget(this.main); r.clear(); r.render(this.scene, cam);
    u.tScene.value = this.main.texture; u.tDepth.value = this.main.depthTexture; u.uNF.value.set(cam.near, cam.far); const th = Math.tan(cam.fov * Math.PI / 360); u.uRay.value.set(th * cam.aspect, th); u.uAspect.value = cam.aspect;
    u.uShade.value = 0; if (this.on.shade) { if (m.shade.defines.TAPS !== this.taps) { m.shade.defines.TAPS = this.taps; m.shade.needsUpdate = true; } u.uPx.value.set(1 / this.shadeA.width, 1 / this.shadeA.height); this.pass(m.shade, this.shadeA); u.tShade.value = this.shadeA.texture; this.pass(m.soften, this.shadeB); u.tShade.value = this.shadeB.texture; u.uShade.value = .8; }
    // beams, only while the sun is in the picture or just beside it
    u.uRays.value = 0; if (this.on.rays) { const p = u.uSunAt.value.copy(SUN).transformDirection(cam.matrixWorldInverse), front = -p.z; if (front > .2) { p.set(p.x / front / u.uRay.value.x * .5 + .5, p.y / front / u.uRay.value.y * .5 + .5, 0); const out = Math.max(Math.abs(p.x - .5), Math.abs(p.y - .5)) - .5, k = 1 - THREE.MathUtils.smoothstep(out, 0, .35); if (k > .01) { this.pass(m.rays, this.beams); u.tMap.value = this.beams.texture; u.uPx.value.set(1 / this.beams.width, 1 / this.beams.height); this.pass(m.blur, this.beamsB); u.tRays.value = this.beamsB.texture; u.uRays.value = .7 * k; } } }
    u.uGlow.value = 0; if (this.on.glow) { const M = this.mips; let from = this.main; for (let i = 0; i < M.length; i++) { u.tMap.value = from.texture; u.uPx.value.set(1 / from.width, 1 / from.height); u.uFirst.value = i ? 0 : 1; this.pass(m.down, M[i]); from = M[i]; } for (let i = M.length - 1; i > 0; i--) { u.tMap.value = M[i].texture; u.uPx.value.set(1 / M[i].width, 1 / M[i].height); u.uGain.value = .8; this.pass(m.up, M[i - 1], false); } u.tGlow.value = M[0].texture; u.uGlow.value = .055; }
    this.pass(m.finish, null);
  }
}
