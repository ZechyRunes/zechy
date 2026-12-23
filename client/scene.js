// The standing stone. One WebGL scene behind the site: a slab of basalt under the moon, your Rune's name cut into its face,
// and the latest Bitcoin blocks standing around it, each as tall as the number of transactions it holds.
import { WebGLRenderer, Scene, PerspectiveCamera, Mesh, BoxGeometry, PlaneGeometry, InstancedMesh, InstancedBufferAttribute, BufferGeometry, BufferAttribute, ShaderMaterial, CanvasTexture, Vector2, Vector3, Color, Object3D, DoubleSide, LinearFilter, DataTexture, RGFormat, RepeatWrapping } from './vendor/three.js';
import { futhark } from './lib/runes.js';

const HX = 1.12, HY = 2.75, HZ = 0.46, TW = 512, TH = 1200, SUN = new Vector3(-0.62, 0.5, 0.6).normalize();
const FOG = new Color().setRGB(0.1, 0.142, 0.158);
const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h >>> 0; };
const NOISE = `
uniform sampler2D uNoise;
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);vec2 t=texture2D(uNoise,(i.xy+vec2(37.,113.)*i.z+f.xy+.5)/256.).rg;return mix(t.x,t.y,f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n3(p);p=p*2.03+7.1;a*=.5;}return s;}`;

// Noise comes from a small texture: worked out in the shader, it takes Windows drivers half a minute to compile.
// Green repeats red one z-step along, so a single filtered read covers both layers.
const noiseTex = (() => { const S = 256, a = new Uint8Array(S * S), d = new Uint8Array(S * S * 2); let s = 90210; for (let i = 0; i < a.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; a[i] = s >>> 24; } for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { d[(y * S + x) * 2] = a[y * S + x]; d[(y * S + x) * 2 + 1] = a[((y + 113) % S) * S + ((x + 37) % S)]; } const t = new DataTexture(d, S, S, RGFormat); t.wrapS = t.wrapT = RepeatWrapping; t.minFilter = t.magFilter = LinearFilter; t.needsUpdate = true; return t; })();

// cheap value noise for shaping geometry on the CPU
const h3 = (x, y, z) => { let n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return n - Math.floor(n); };
function vn(x, y, z) { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), s = (t) => t * t * (3 - 2 * t), a = s(x - X), b = s(y - Y), c = s(z - Z), l = (p, q, t) => p + (q - p) * t; return l(l(l(h3(X, Y, Z), h3(X + 1, Y, Z), a), l(h3(X, Y + 1, Z), h3(X + 1, Y + 1, Z), a), b), l(l(h3(X, Y, Z + 1), h3(X + 1, Y, Z + 1), a), l(h3(X, Y + 1, Z + 1), h3(X + 1, Y + 1, Z + 1), a), b), c); }

function stone(seed, detail = 1) {
  const g = new BoxGeometry(HX * 2, HY * 2, HZ * 2, Math.round(44 * detail), Math.round(100 * detail), Math.round(18 * detail)), p = g.attributes.position, n = g.attributes.normal, face = new Float32Array(p.count * 3), r = 0.24, s = (seed % 977) * 0.37, lean = ((seed >> 4) % 100) / 100 - 0.5, taper = 0.16 + ((seed >> 9) % 100) / 700;
  const bump = (x, y, z) => (vn(x * 0.9 + s, y * 0.7, z * 1.3) - 0.5) * 0.3 + (vn(x * 2.6 + s, y * 2.1, z * 2.6) - 0.5) * 0.11 + (vn(x * 7 + s, y * 6, z * 7) - 0.5) * 0.03;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), c = (v, h) => Math.max(-(h - r), Math.min(h - r, v)), qx = c(x, HX), qy = c(y, HY), qz = c(z, HZ); let nx = x - qx, ny = y - qy, nz = z - qz; const m = Math.hypot(nx, ny, nz) || 1; nx /= m; ny /= m; nz /= m;
    let X = qx + nx * r, Y = qy + ny * r, Z = qz + nz * r; const e = 0.03, calm = nz > 0.6 ? 0.42 : 1, b = bump(X, Y, Z), gx = (bump(X + e, Y, Z) - b) / e, gy = (bump(X, Y + e, Z) - b) / e, gz = (bump(X, Y, Z + e) - b) / e, dot = gx * nx + gy * ny + gz * nz;
    X += nx * b * calm; Y += ny * b * calm; Z += nz * b * calm; let mx = nx - (gx - dot * nx) * calm, my = ny - (gy - dot * ny) * calm, mz = nz - (gz - dot * nz) * calm;
    const t = (Y + HY) / (2 * HY), k = 1 - taper * t * t - 0.05 * Math.sin(t * 5 + s); face[i * 3] = x / HX; face[i * 3 + 1] = y / HY; face[i * 3 + 2] = nz;
    Y += X * lean * 0.75 * Math.max(0, t - 0.6) * 2.5 * 0.5; X = X * k + lean * 0.16 * t; Z = Z * (1 - 0.28 * t); my += Math.abs(mx) * taper * 0.4;
    p.setXYZ(i, X, Y, Z); const w = Math.hypot(mx, my, mz); n.setXYZ(i, mx / w, my / w, mz / w);
  }
  g.setAttribute('face', new BufferAttribute(face, 3)); return g;
}

const COMMON = { uNoise: { value: noiseTex }, uFog: { value: FOG }, uSun: { value: SUN }, uTime: { value: 0 }, uGlow: { value: 0 } };
const stoneMat = (carved, instanced) => new ShaderMaterial({
  uniforms: { ...COMMON, uTex: { value: null }, uReveal: { value: 0 }, uHot: { value: new Vector3() }, uTexel: { value: new Vector2(1 / TW, 1 / TH) } }, defines: { ...(carved ? { CARVED: 1 } : {}) },
  vertexShader: `attribute vec3 face;varying vec3 vO,vN,vW,vF;varying float vS;
  void main(){vF=face;vO=position;vS=0.;vec4 w=vec4(position,1.);vec3 n=normal;
  #ifdef USE_INSTANCING
  w=instanceMatrix*w;n=mat3(instanceMatrix)*(n/vec3(dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz),dot(instanceMatrix[1].xyz,instanceMatrix[1].xyz),dot(instanceMatrix[2].xyz,instanceMatrix[2].xyz)));vS=instanceMatrix[3].x*3.7;
  #endif
  w=modelMatrix*w;vW=w.xyz;vN=normalize(mat3(modelMatrix)*n);gl_Position=projectionMatrix*viewMatrix*w;}`,
  fragmentShader: `precision highp float;varying vec3 vO,vN,vW,vF;varying float vS;uniform vec3 uFog,uSun,uHot;uniform float uTime,uReveal;uniform sampler2D uTex;uniform vec2 uTexel;${NOISE}
  float rough(vec3 p){float a=fbm(p*vec3(3.1,2.3,3.1)),c=1.-abs(n3(p*vec3(1.7,3.4,1.7)+4.)*2.-1.);return a*.75+fbm(p*13.)*.34-pow(c,14.)*.16;}
  void main(){vec3 p=vO+vS,n=normalize(vN),V=normalize(cameraPosition-vW);
  float e=.012,r0=rough(p);vec3 g=vec3(rough(p+vec3(e,0,0)),rough(p+vec3(0,e,0)),rough(p+vec3(0,0,e)))-r0;g/=e;n=normalize(n-(g-dot(g,n)*n)*.085);
  float inlay=0.,cut=0.,hot=0.,wall=0.,halo=0.;
  #ifdef CARVED
  vec2 uv=vF.xy*vec2(.5)+.5;float on=smoothstep(.75,.95,vF.z);
  if(on>0.){vec4 t=texture2D(uTex,uv);float gx=texture2D(uTex,uv+vec2(uTexel.x*2.,0.)).g-texture2D(uTex,uv-vec2(uTexel.x*2.,0.)).g,gy=texture2D(uTex,uv+vec2(0.,uTexel.y*2.)).g-texture2D(uTex,uv-vec2(0.,uTexel.y*2.)).g;
  float edge=1.-uv.y,rv=smoothstep(edge-.02,edge+.02,uReveal)*on;cut=t.g*rv;halo=t.b*rv;wall=length(vec2(gx,gy))*rv;n=normalize(n+vec3(gx,gy,0.)*2.4*rv);inlay=smoothstep(.45,.62,t.r)*rv;
  hot=(exp(-pow((edge-uReveal)*13.,2.))*step(uReveal,1.2)*t.g+uHot.z*exp(-dot((uv-uHot.xy)*vec2(1.,2.2),(uv-uHot.xy)*vec2(1.,2.2))*110.)*t.g)*on;}
  #endif
  float d=max(dot(n,uSun),0.),sky=.5+.5*n.y,rim=pow(1.-max(dot(n,V),0.),3.);
  vec3 base=mix(vec3(.135,.15,.155),vec3(.33,.345,.34),smoothstep(.25,.85,r0));base*=.82+.36*n3(p*.9);
  float up=smoothstep(.1,.85,n.y+.5*fbm(p*4.)-.2+.12*vO.y),li=smoothstep(.55,.68,fbm(p*3.4+20.))*smoothstep(-.2,1.6,vO.y+1.2*n3(p*1.4));base=mix(base,vec3(.46,.47,.37),li*.5);base=mix(base,vec3(.33,.36,.24),up*.5*step(.35,normalize(vN).y+.2));
  float ao=mix(.42,1.,smoothstep(-2.7,-1.2,vO.y));
  vec3 c=base*(vec3(.66,.8,.98)*d*1.25+vec3(.2,.26,.3)*(.35+.75*sky)*ao);c*=1.-cut*.55*(1.-inlay);c+=rim*vec3(.36,.47,.54)*.13;
  #ifdef CARVED
  vec3 H=normalize(uSun+V);float sp=pow(max(dot(n,H),0.),38.),br=pow(max(dot(reflect(-V,n),normalize(vec3(.3,.55,.7))),0.),6.);
  c+=(base*3.+.05)*vec3(1.,.5,.13)*halo*(.8+.06*sin(uTime*1.7+vO.y*2.));vec3 gold=vec3(1.,.6,.14)*(.74+.4*d+.14*sky)+vec3(1.,.82,.45)*(sp*.9+br*.4)-r0*.2;c=mix(c,gold,inlay*.94);c+=vec3(1.,.62,.2)*hot*1.5;
  #endif
  float f=1.-exp(-pow(max(length(vW-cameraPosition)-10.5,0.)*.06,1.35));f=max(f,(1.-smoothstep(-2.75,-1.5,vW.y))*.34);c=mix(c,uFog,clamp(f,0.,1.));
  gl_FragColor=vec4(pow(c,vec3(.93)),1.);}`,
});

// Rows of runes, broken where the name has dots, sized to fill the face
function layout(name) {
  const words = String(name || '').toUpperCase().split(/[^A-Z]+/).filter(Boolean), total = words.join('').length; if (!total) return null; let best = null;
  for (let L = 1; L <= 9; L++) { const rows = [], cutUp = words.some((w) => w.length > L); let row = ''; for (let w of words) { if (row && row.length + w.length + 1 <= L) { row += '•' + w; continue; } if (row) rows.push(row); while (w.length > L) { const parts = Math.ceil(w.length / L), take = Math.ceil(w.length / parts); rows.push(w.slice(0, take)); w = w.slice(take); } row = w; } if (row) rows.push(row); const wide = Math.max(...rows.map((r) => r.length)), size = Math.min((TW * 0.68) / (wide * 0.66), (TH * 0.74) / (rows.length * 1.12), 250) * (cutUp ? 0.7 : 1); if (!best || size > best.size + 1) best = { rows, size, cutUp }; }
  if (best.cutUp) best.size /= 0.7; return best;
}
export function paint(ctx, name, scratch) {
  ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, TW, TH); const l = layout(name); let hot = [0.5, 0.5];
  ctx.strokeStyle = ctx.fillStyle = '#f00'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const band = (i, w) => { ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(i, TH - 210); ctx.lineTo(i, 250); ctx.bezierCurveTo(i, 100, TW * 0.3, 78 + i * 0.4, TW / 2, 78 + i * 0.4); ctx.bezierCurveTo(TW * 0.7, 78 + i * 0.4, TW - i, 100, TW - i, 250); ctx.lineTo(TW - i, TH - 210); ctx.stroke(); }; band(38, 4.5); band(56, 2.5);
  if (l) { ctx.font = `${l.size}px ZRune, Runic`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = l.size * 0.05; const top = TH * 0.5 - ((l.rows.length - 1) * l.size * 1.12) / 2 + 10;
    l.rows.forEach((r, i) => { const gl = [...futhark(r)], adv = Math.min(l.size * 0.66, (TW * 0.76) / gl.length), y = top + i * l.size * 1.12; gl.forEach((g, k) => { const x = TW / 2 + (k - (gl.length - 1) / 2) * adv; ctx.fillText(g, x, y); ctx.strokeText(g, x, y); hot = [x / TW, 1 - y / TH]; }); }); }
  // green holds a softened copy that the shader reads as depth
  const s = scratch.getContext('2d'); s.globalCompositeOperation = 'source-over'; s.clearRect(0, 0, scratch.width, scratch.height); s.drawImage(ctx.canvas, 0, 0, scratch.width, scratch.height); const im = ctx.getImageData(0, 0, TW, TH), t = document.createElement('canvas'); t.width = TW; t.height = TH; const tx = t.getContext('2d', { willReadFrequently: true }); tx.imageSmoothingQuality = 'high'; tx.drawImage(scratch, 0, 0, TW, TH); const b = tx.getImageData(0, 0, TW, TH).data, a = im.data, m = document.createElement('canvas'), mx = m.getContext('2d'); m.width = 24; m.height = 56; mx.imageSmoothingQuality = 'high'; mx.filter = 'blur(1px)'; mx.drawImage(scratch, 0, 0, 24, 56); tx.drawImage(m, 0, 0, TW, TH); const wide = tx.getImageData(0, 0, TW, TH).data; // blue holds a wide blur: the light the carving throws on the stone
  for (let i = 0; i < a.length; i += 4) { a[i + 1] = Math.min(255, b[i] * 0.8 + a[i] * 0.35); a[i + 2] = wide[i]; } ctx.putImageData(im, 0, 0); return hot;
}

export async function createScene(canvas) {
  const gl = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }), scene = new Scene(), cam = new PerspectiveCamera(30, 1, 0.1, 160), still = matchMedia('(prefers-reduced-motion: reduce)').matches, small = innerWidth < 760; gl.setClearColor(FOG); gl.outputColorSpace = 'srgb-linear';
  await document.fonts.load('60px ZRune, Runic', 'ᛎᛪᚨᛒ').catch(() => {});
  const sky = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ...COMMON, uYaw: { value: 0 }, uAsp: { value: 1 }, uHor: { value: 0.5 }, uMoon: { value: new Vector2() } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,1.,1.);}',
    fragmentShader: `precision highp float;varying vec2 u;uniform vec3 uFog;uniform float uTime,uYaw,uAsp,uHor;uniform vec2 uMoon;${NOISE}
    void main(){vec2 q=vec2((u.x-.5)*uAsp,u.y-uHor);float x=q.x+uYaw;vec3 c=mix(uFog,vec3(.022,.036,.052),smoothstep(0.,.62,q.y));float cl=fbm(vec3(x*2.2+uTime*.008,q.y*5.,uTime*.012));float cv=smoothstep(.4,.75,cl);vec2 sg=vec2(x,q.y)*46.,si=floor(sg);vec2 sr=texture2D(uNoise,(si+.5)/256.).rg;float sd=length(fract(sg)-.25-sr*.5);c+=vec3(.75,.85,.95)*step(.86,sr.x)*smoothstep(.07,.0,sd)*(.35+.65*sr.y)*(.8+.2*sin(uTime*(.6+sr.y*2.)+sr.x*90.))*(1.-cv)*smoothstep(.12,.4,q.y);c=mix(c,vec3(.135,.17,.19),cv*.6*smoothstep(-.02,.3,q.y));
    float s=length((q-uMoon)*vec2(1.,1.15));c+=vec3(.42,.54,.62)*(.24*exp(-s*3.6)+.3*exp(-s*13.));vec2 mp=(q-uMoon);c=mix(c,vec3(.86,.9,.9)*(.72+.42*fbm(vec3(mp*30.,3.))),smoothstep(.0415,.0385,length(mp)));
    for(int i=0;i<3;i++){float k=float(i),h=.115-.035*k+(fbm(vec3(x*(1.6+k*1.3)+k*9.,k*3.,1.))-.5)*(.2-.04*k);float m=smoothstep(.004,-.004,q.y-h);c=mix(c,mix(vec3(.035,.055,.068),uFog,.62-.17*k+.5*smoothstep(h,-.03,q.y)),m*.8);}
    gl_FragColor=vec4(c,1.);}` })); sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);

  const ground = new Mesh(new PlaneGeometry(140, 90, 1, 1), new ShaderMaterial({ uniforms: { ...COMMON, uShade: { value: 1 }, uX: { value: 0 } }, vertexShader: 'varying vec3 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader: `precision highp float;varying vec3 w;uniform vec3 uFog,uSun;uniform float uX,uGlow;${NOISE}
    void main(){float a=fbm(vec3(w.xz*.55,1.)),b=fbm(vec3(w.xz*5.,2.));vec3 c=mix(vec3(.31,.34,.235),vec3(.56,.555,.40),a*.8+b*.35);c=mix(c,vec3(.75,.78,.74),smoothstep(.56,.75,a)*.35);
    float t=-w.z/uSun.z;float X=w.x-uX+uSun.x*t,Y=uSun.y*t,s=.1+t*.09;float sh=step(0.,t)*smoothstep(1.05+s,1.05-s,abs(X))*smoothstep(5.2+s,5.2-s*3.,Y);c*=1.-.5*sh;c*=1.-.55*exp(-pow(length((w.xz-vec2(uX,0.))*vec2(.72,1.3)),2.)*.8);c=c*vec3(.2,.27,.3)+c*vec3(1.,.5,.14)*.95*uGlow*exp(-pow(length((w.xz-vec2(uX,1.4))*vec2(.55,.6)),2.));
    float f=1.-exp(-pow(max(length(w-cameraPosition)-6.,0.)*.052,1.35));gl_FragColor=vec4(mix(c,uFog,clamp(f,0.,1.)),1.);}` })); ground.rotation.x = -Math.PI / 2; ground.position.y = -2.55; scene.add(ground);

  const N = small ? 5000 : 15000, blade = new BufferGeometry(); blade.setAttribute('position', new BufferAttribute(new Float32Array([-0.014, 0, 0, 0.014, 0, 0, -0.008, 0.5, 0, 0.008, 0.5, 0, 0, 1, 0]), 3)); blade.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]);
  const grass = new InstancedMesh(blade, new ShaderMaterial({ side: DoubleSide, uniforms: COMMON, vertexShader: `uniform float uTime;varying float h,k,dist;varying vec3 w;attribute float tint;void main(){h=position.y;k=tint;vec4 p=instanceMatrix*vec4(position,1.);float g=sin(uTime*1.3+p.x*.7+p.z*.5)*.5+sin(uTime*2.7+p.x*2.1)*.22;p.x+=(g*.1+.1)*h*h;p.z+=g*.04*h*h;w=p.xyz;dist=length(p.xyz-cameraPosition);gl_Position=projectionMatrix*viewMatrix*p;}`, fragmentShader: `precision mediump float;varying float h,k,dist;varying vec3 w;uniform vec3 uFog;uniform float uGlow;void main(){vec3 c=mix(vec3(.24,.27,.17),mix(vec3(.55,.55,.33),vec3(.76,.72,.52),k),h);c=c*vec3(.2,.27,.3)+c*vec3(1.,.5,.14)*.95*uGlow*exp(-pow(length((w.xz-vec2(0.,1.4))*vec2(.55,.6)),2.));float f=1.-exp(-pow(max(dist-6.,0.)*.052,1.35));gl_FragColor=vec4(mix(c,uFog,clamp(f,0.,1.)),1.);}` }), N), o = new Object3D(), tint = new Float32Array(N); let rs = 7; const rnd = () => ((rs = Math.imul(rs, 48271) >>> 0) % 100000) / 100000;
  for (let i = 0; i < N; i++) { const a = rnd() * 6.283, r = Math.sqrt(rnd()) * 15, cl = vn(Math.cos(a) * r * 0.8 + 50, Math.sin(a) * r * 0.8 + 50, 1); o.position.set(Math.cos(a) * r, -2.57, Math.sin(a) * r + 1); o.rotation.y = rnd() * 6.283; const s = 0.09 + rnd() * 0.2 + Math.max(0, cl - 0.45) * 0.55; o.scale.set(1 + rnd(), s, 1); o.updateMatrix(); grass.setMatrixAt(i, o.matrix); tint[i] = rnd(); } blade.setAttribute('tint', new InstancedBufferAttribute(tint, 1)); grass.frustumCulled = false; scene.add(grass);

  // the main stone and its carving
  const cv = document.createElement('canvas'); cv.width = TW; cv.height = TH; const cx = cv.getContext('2d', { willReadFrequently: true }), scratch = document.createElement('canvas'); scratch.width = TW / 5 | 0; scratch.height = TH / 5 | 0; const tex = new CanvasTexture(cv); tex.minFilter = LinearFilter; tex.generateMipmaps = false; tex.anisotropy = 4;
  const mat = stoneMat(true); mat.uniforms.uTex.value = tex; const main = new Mesh(stone(1204, small ? 0.7 : 1), mat); main.rotation.y = -0.2; scene.add(main); let name = null, reveal = 0, heat = 0, seed = 1204;

  // the ring of blocks
  const MAX = 8, ring = new InstancedMesh(stone(77, 0.45), stoneMat(false), MAX); ring.frustumCulled = false; ring.count = 0; scene.add(ring); let blocks = [], spots = [];
  const SPOTS = [[-5.6, -7.5, 0.4], [5.5, -8.5, -0.5], [-9.4, -10.5, 0.2], [9.6, -11, -0.2], [-3.9, -14, 0.1], [4.1, -15, 0.3], [-13.5, -18, 0], [14, -19, 0.2]];

  let mode = 'off', want = { x: 0, y: 0, z: 0 }, pos = new Vector3(0, -0.5, 13), look = new Vector3(0, 0.1, 0), pt = [0, 0], cur = [0, 0], onLabels = null, ready = false, t0 = 0, raf = 0, slow = 0, dpr = Math.min(devicePixelRatio || 1, 1.75);
  const SHOT = { home: () => (cam.aspect < 0.8 ? { p: [0, -1.1, 17.5], l: [0, -1.25, 0] } : { p: [0, -1.1, 14.6], l: [0, -0.2, 0] }), side: () => ({ p: [-0.7, -0.5, 13.2], l: [cam.aspect < 1 ? 0 : -0.1, 0.05, 0] }) };
  function size() { const r = canvas.getBoundingClientRect(); if (!r.width || !r.height) return; gl.setPixelRatio(dpr); gl.setSize(r.width, r.height, false); cam.aspect = r.width / r.height; cam.fov = cam.aspect < 0.8 ? 36 : 30; cam.updateProjectionMatrix(); sky.material.uniforms.uAsp.value = cam.aspect; place(); }
  function place() { const a = cam.aspect; if (mode === 'side') sky.material.uniforms.uMoon.value.set(a * 0.37, 0.33); else sky.material.uniforms.uMoon.value.set(a > 1.2 ? -0.17 * Math.min(a, 2) : -0.416 * a, 0.33); }
  function frame(now) {
    raf = 0; if (mode === 'off' || !ready || document.hidden) return; const dt = Math.min(0.05, (now - t0) / 1000 || 0.016), raw = now - t0; t0 = now; COMMON.uTime.value = still ? 3 : now / 1000;
    if (raw > 34 && raw < 400) slow++; else slow = Math.max(0, slow - 1); if (slow > 50 && dpr > 0.6) { dpr = Math.max(0.6, dpr * 0.75); slow = 0; size(); } // drop resolution on slow machines
    const s = SHOT[mode]?.() || SHOT.home(), e = still ? 1 : 1 - Math.exp(-dt * 2.6); cur[0] += (pt[0] - cur[0]) * e; cur[1] += (pt[1] - cur[1]) * e; const swing = mode === 'home' ? 1.5 : 1.1; pos.x += (s.p[0] + cur[0] * swing - pos.x) * e; pos.y += (s.p[1] - cur[1] * 0.4 - pos.y) * e; pos.z += (s.p[2] - pos.z) * e; look.x += (s.l[0] - look.x) * e; look.y += (s.l[1] - look.y) * e; cam.position.copy(pos); cam.lookAt(look); cam.updateMatrixWorld();
    sky.material.uniforms.uYaw.value = pos.x * 0.05; const hz = new Vector3(pos.x, pos.y, pos.z - 1000).project(cam); sky.material.uniforms.uHor.value = hz.y * 0.5 + 0.5;
    reveal = still ? 1.4 : Math.min(1.4, reveal + Math.min(0.3, raw / 1000 || 0) * 0.8); heat = Math.max(0, heat - dt * 1.4); mat.uniforms.uReveal.value = reveal; COMMON.uGlow.value = name && name.length ? Math.min(1, Math.max(0, reveal)) : 0.25; mat.uniforms.uHot.value.z = still ? 0 : heat;
    gl.render(scene, cam); if (onLabels && mode === 'home') onLabels(spots.map((v, i) => { const q = v.clone().project(cam); return { block: blocks[i], x: (q.x + 1) / 2, y: (1 - q.y) / 2, far: v.z }; }));
    if (!still || reveal < 1.4) raf = requestAnimationFrame(frame);
  }
  const wake = () => { if (!raf && ready && mode !== 'off') { t0 = performance.now(); raf = requestAnimationFrame(frame); } };
  addEventListener('pointermove', (e) => { pt = [(e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1]; }, { passive: true }); document.addEventListener('visibilitychange', wake); new ResizeObserver(() => { size(); wake(); }).observe(canvas); size();
  gl.compileAsync(scene, cam).catch(() => {}).then(() => { ready = true; reveal = Math.min(reveal, 0); wake(); canvas.classList.add('on'); }); // the page stays usable while shaders build
  return {
    mode(m) { if (m === mode) return; const first = mode === 'off'; mode = m; ring.visible = m === 'home'; place(); if (m === 'off') { cancelAnimationFrame(raf); raf = 0; return; } size(); if (first) { const s = SHOT[m](); pos.set(...s.p); look.set(...s.l); if (!still && m === 'home') pos.z += 4; } wake(); },
    carve(n, { typing = false, shape = false } = {}) { n = n || ''; const sd = shape ? hash(n || 'zechy') : 1204; if (sd !== seed) { seed = sd; const old = main.geometry; main.geometry = stone(sd, small ? 0.7 : 1); old.dispose(); } if (n === name) return; const longer = n.length > (name || '').length; name = n; const h = paint(cx, n, scratch); tex.needsUpdate = true; if (typing) { reveal = 1.4; if (longer) { mat.uniforms.uHot.value.set(h[0], h[1], 1); heat = 1; } } else reveal = 0; wake(); },
    blocks(list) { blocks = list.slice(0, MAX); const top = Math.max(...blocks.map((b) => b.txs), 1); spots = blocks.map((b, i) => { const [x, z, ry] = SPOTS[i], k = 0.4 + 0.5 * (b.txs / top); o.position.set(x, -2.6 + HY * k * 0.95, z); o.rotation.set(0, ry + (b.height % 7) * 0.07, 0); o.scale.set(0.55 + 0.2 * k, k, 0.8); o.updateMatrix(); ring.setMatrixAt(i, o.matrix); return new Vector3(x, -2.6 + HY * k * 1.95 + 0.15, z); }); ring.count = blocks.length; ring.instanceMatrix.needsUpdate = true; wake(); },
    labels(f) { onLabels = f; }, snapshot: () => { gl.render(scene, cam); return canvas.toDataURL('image/png'); },
  };
}
