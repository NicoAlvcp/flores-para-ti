// Ramo de rosas de partículas: cada rosa está hecha de miles de puntos de luz.
// Las partículas se juntan desde la nada, forman capullos, crecen sobre sus tallos,
// florecen, y el ramo se arma girando.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// ---------- Personalización por URL: ?para=Ana&msg=Te%20quiero&de=Nico&q=0.5 ----------
const params = new URLSearchParams(location.search);
const para = params.get('para'), msg = params.get('msg'), de = params.get('de');
if (para) document.getElementById('title').textContent = 'Para ti, ' + para;
if (msg) document.getElementById('note').textContent = msg;
if (de) document.getElementById('from').textContent = '— ' + de;

const isSmall = Math.min(innerWidth, innerHeight) < 700 || matchMedia('(pointer: coarse)').matches;
const Q = clamp(parseFloat(params.get('q')) || (isSmall ? 0.55 : 1), 0.15, 2);

function clamp(x, a = 0, b = 1) { return Math.min(b, Math.max(a, x)); }
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);
const easeInOut = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

// generador aleatorio con semilla: el ramo sale igual cada vez
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const R = rng(1402);
const j = a => (R() - 0.5) * 2 * a;

// ---------- Escena ----------
let renderer;
try { renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); }
catch (e) { document.getElementById('nowebgl').style.display = 'flex'; throw e; }
const PR = Math.min(devicePixelRatio, isSmall ? 2 : 1.5);
renderer.setPixelRatio(PR);
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.setClearColor(0x030003, 1);
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 200);
const world = new THREE.Group();
scene.add(world);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.5, 0.5, 0.7);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// ---------- Composición del ramo ----------
const DOME_C = new THREE.Vector3(0, 0.55, 0);
const DOME_R = 2.3;
const BUNDLE = new THREE.Vector3(0, -2.05, 0);
const D2R = Math.PI / 180;
const RINGS = [[0, 1, 0.66], [24, 6, 0.62], [46, 11, 0.6], [67, 13, 0.56]];
const roses = [];
{
  let n = 0;
  RINGS.forEach(([polar, count, size], ri) => {
    for (let i = 0; i < count; i++) {
      const az = (i / count) * Math.PI * 2 + ri * 0.31;
      const p = (polar + j(3)) * D2R;
      const dir = new THREE.Vector3(Math.sin(p) * Math.cos(az), Math.cos(p), Math.sin(p) * Math.sin(az)).normalize();
      const head = DOME_C.clone().addScaledVector(dir, DOME_R);
      const axis = dir.clone().add(new THREE.Vector3(j(0.15), 0.12 + j(0.08), j(0.15))).normalize();
      const half = (ri === 2 && i % 4 === 1) || (ri === 3 && i % 5 === 2);
      roses.push({
        head, axis, size: size * (1 + j(0.06)), ring: ri, id: n, spin: R() * 6.283,
        appear: n === 0 ? 0.6 : 1.1 + (n / 30) * 8.6 + j(0.25),
        bloom: 10.2 + ri * 1.35 + R() * 1.4, dur: 5.2 - ri * 0.35 + j(0.4), fin: half ? 0.62 : 1,
      });
      n++;
    }
  });
  // capullos metidos entre los anillos
  [[35, 0.5], [35, 3.6], [57, 1.9], [57, 5.0], [76, 2.6]].forEach(([polar, az], i) => {
    const p = polar * D2R;
    const dir = new THREE.Vector3(Math.sin(p) * Math.cos(az), Math.cos(p), Math.sin(p) * Math.sin(az));
    roses.push({
      head: DOME_C.clone().addScaledVector(dir, DOME_R * 0.95), axis: dir.clone().add(new THREE.Vector3(0, 0.15, 0)).normalize(),
      size: 0.4, ring: polar > 50 ? 3 : 2, id: 31 + i, spin: R() * 6.283,
      appear: [3.0, 4.4, 7.6, 8.4, 9.2][i], bloom: 15 + i * 0.5, dur: 3, fin: [0.2, 0.32, 0.25, 0.4, 0.22][i],
    });
  });
}

// ---------- GLSL común ----------
const common = /* glsl */`
  uniform float uT, uPx, uWind, uPt;
  uniform vec3 uDomeC, uBundle;
  const float PI = 3.14159265;
  float ease3(float x) { x = clamp(x, 0.0, 1.0); return x * x * (3.0 - 2.0 * x); }
  vec3 rotY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
  // el ramo se arma: cada anillo llega girando desde afuera hacia su lugar
  float assemK(float ring) { return ease3((uT - 6.0 - ring * 0.75) / 8.0); }
  float swirlA(float ring) { return (1.0 - assemK(ring)) * (2.6 + ring * 0.45); }
  vec3 headNow(vec3 H, float ring, float id) {
    float ka = assemK(ring);
    vec3 rel = rotY(H - uDomeC, swirlA(ring));
    rel.xz *= mix(2.05, 1.0, ka);
    rel.y = mix(rel.y * 0.55 - 0.5, rel.y, ka);
    float t = uT;
    vec3 w = vec3(sin(t * 0.83 + id * 1.37) * 0.6 + sin(t * 1.71 + id * 0.53) * 0.25, 0.0,
                  sin(t * 0.67 + id * 0.91) * 0.5 + sin(t * 1.43 + id * 1.9) * 0.2);
    float gust = 1.0 + 1.2 * pow(0.5 + 0.5 * sin(t * 0.23 + 1.3), 8.0);
    return uDomeC + rel + w * 0.04 * uWind * gust;
  }
  vec3 axisNow(vec3 A, float ring) {
    float ka = assemK(ring);
    return normalize(mix(vec3(0.0, 1.0, 0.0), rotY(A, swirlA(ring)), 0.35 + 0.65 * ka));
  }
  void stemAt(vec3 Hn, vec3 An, float size, float s, out vec3 P, out vec3 T) {
    vec3 B = uBundle;
    if (s < 0.8) {
      float q = s / 0.8, iq = 1.0 - q;
      vec3 p0 = Hn - An * 0.05 * size / 0.6;
      vec3 p1 = p0 - An * 1.3;
      vec3 p2 = B + vec3((Hn.x - B.x) * 0.22, 1.15, (Hn.z - B.z) * 0.22);
      vec3 p3 = B;
      P = iq * iq * iq * p0 + 3.0 * iq * iq * q * p1 + 3.0 * iq * q * q * p2 + q * q * q * p3;
      T = normalize(3.0 * iq * iq * (p1 - p0) + 6.0 * iq * q * (p2 - p1) + 3.0 * q * q * (p3 - p2) + 1e-5);
    } else {
      float q = (s - 0.8) / 0.2;
      vec3 E = B + vec3(-(Hn.x - B.x) * 0.1, -2.5, -(Hn.z - B.z) * 0.1);
      P = mix(B, E, q); T = normalize(E - B);
    }
  }
  vec3 scatterPos(float r1, float r2, float id) {
    float a = r1 * 6.2831 + uT * 0.35 + id;
    float cz = r2 * 2.0 - 1.0, sr = sqrt(1.0 - cz * cz);
    float rad = 5.0 + 6.0 * fract(r1 * 13.7 + r2 * 7.1);
    return vec3(sr * cos(a), cz * 0.7, sr * sin(a)) * rad + vec3(0.0, 1.0, 0.0);
  }
  void basisOf(vec3 A, out vec3 X, out vec3 Z) {
    vec3 ref = abs(A.z) < 0.9 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
    X = normalize(cross(A, ref)); Z = cross(X, A);
  }
  void hide() { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; }
`;

const dotFrag = /* glsl */`
  varying vec3 vCol;
  void main() {
    vec2 c = gl_PointCoord - 0.5; float d = length(c);
    if (d > 0.5) discard;
    float hl = smoothstep(0.32, 0.0, length(c - vec2(-0.13, -0.13)));
    vec3 cc = vCol * (0.82 + 0.4 * hl);
    gl_FragColor = vec4(pow(max(cc, 0.0), vec3(2.2)) * 1.1, 1.0);
  }
`;

const uniforms = {
  uT: { value: 0 }, uPx: { value: 1 }, uWind: { value: 0.25 }, uPt: { value: 0.026 / Math.sqrt(Q) },
  uDomeC: { value: DOME_C }, uBundle: { value: BUNDLE },
};

// ---------- Rosas ----------
const roseVS = common + /* glsl */`
  attribute vec4 aAxis;   // eje + tamaño
  attribute vec4 aTime;   // aparece, florece, duración, apertura final
  attribute vec4 aPet;    // ángulo, k (0 dentro → 1 fuera), r0, tipo (0 pétalo, 1 sépalo, 2 centro)
  attribute vec4 aUV;     // u, v, azar, azar
  attribute vec3 aMeta;   // anillo, id, giro
  varying vec3 vCol;

  vec3 petalPt(float u, float v, float th, float r0, float L, float W, float phi, float bend, float wrap, float roll, float sep) {
    float am = phi + bend * u * u / 3.0;
    float a = phi + bend * u * u;
    float rho = r0 + L * u * sin(am);
    float y = L * u * cos(am);
    float sh = sep > 0.5 ? pow(max(0.0, sin(PI * sqrt(u))), 1.2) * (1.0 - 0.45 * u)
                         : pow(max(0.0, sin(PI * (0.1 + 0.9 * u))), 0.55) * (0.5 + 0.5 * u);
    float w = W * sh;
    float off = roll * w * (smoothstep(0.45, 1.0, u) * pow(abs(v), 2.2) + 0.35 * smoothstep(0.8, 1.0, u));
    rho += off * cos(a); y -= off * sin(a) * 0.6;
    float Rw = max(rho, 0.02) / max(wrap, 0.04);
    float al = clamp(v * w / Rw, -3.0, 3.0);
    vec2 c = vec2(cos(th), sin(th)) * (rho - Rw);
    vec2 q = c + Rw * vec2(cos(th + al), sin(th + al));
    return vec3(q.x, y, q.y);
  }

  vec3 redRamp(float x) {
    x = clamp(x, 0.0, 1.0);
    vec3 c0 = vec3(0.10, 0.005, 0.02), c1 = vec3(0.30, 0.01, 0.05), c2 = vec3(0.55, 0.03, 0.08),
         c3 = vec3(0.78, 0.06, 0.11), c4 = vec3(0.95, 0.16, 0.18), c5 = vec3(1.0, 0.42, 0.38);
    if (x < 0.2) return mix(c0, c1, x / 0.2);
    if (x < 0.42) return mix(c1, c2, (x - 0.2) / 0.22);
    if (x < 0.64) return mix(c2, c3, (x - 0.42) / 0.22);
    if (x < 0.86) return mix(c3, c4, (x - 0.64) / 0.22);
    return mix(c4, c5, (x - 0.86) / 0.14);
  }

  void main() {
    float t = uT;
    float appear = aTime.x, bloomT = aTime.y, dur = aTime.z, fin = aTime.w;
    float asmb = clamp((t - appear - aUV.z * 1.8) / 1.5, 0.0, 1.0);
    if (asmb <= 0.0) { hide(); vCol = vec3(0.0); return; }
    float ea = ease3(asmb);
    float grow = clamp((t - appear) / max(2.0, bloomT - appear), 0.0, 1.0);
    float size = aAxis.w * mix(0.3, 1.0, 1.0 - (1.0 - grow) * (1.0 - grow));
    float bp = clamp((t - bloomT) / dur, 0.0, 1.0);
    float bloom = fin * (0.5 - 0.5 * cos(PI * bp));
    float k = aPet.y, type = aPet.w, u = aUV.x, v = aUV.y;
    float th = aPet.x + aMeta.z;

    vec3 lp, lu, lv;
    if (type < 0.5) {
      float b = ease3((bloom - (1.0 - k) * 0.45) / 0.55);
      float jit = fract(sin(aPet.x * 12.9898) * 43758.5) * 0.14 - 0.07;
      float flutter = uWind * (0.01 + 0.05 * k * u * u) * sin(t * 2.4 + th * 3.0 + aMeta.y);
      float phi = mix(0.05 + 0.2 * k, 0.2 + 1.18 * pow(k, 1.3) + jit, b) + flutter;
      float bend = mix(-(0.18 + 0.75 * k), -0.25 + 0.95 * k, b);
      float wrap = mix(1.0, 0.95 - 0.62 * k, b);
      float roll = mix(0.0, 0.5 * k, b);
      float L = 0.3 + 0.4 * k, W = L * (0.8 + 0.55 * k);
      float dv = v > 0.9 ? -0.06 : 0.06;
      lp = petalPt(u, v, th, aPet.z, L, W, phi, bend, wrap, roll, 0.0);
      lu = petalPt(min(u + 0.03, 1.0) - (u > 0.97 ? 0.06 : 0.0), v, th, aPet.z, L, W, phi, bend, wrap, roll, 0.0);
      lv = petalPt(u, v + dv, th, aPet.z, L, W, phi, bend, wrap, roll, 0.0);
      if (u > 0.97) lu = lp + (lp - lu);
      if (v > 0.9) lv = lp + (lp - lv);
    } else if (type < 1.5) {
      float se = ease3(bloom * 1.7);
      float phi = mix(0.25, 2.05, se), bend = mix(-0.6, 0.6, se), wrap = mix(1.0, 0.2, se);
      lp = petalPt(u, v, th, 0.03, 0.36, 0.09, phi, bend, wrap, 0.0, 1.0);
      lu = petalPt(min(u + 0.04, 1.0), v, th, 0.03, 0.36, 0.09, phi, bend, wrap, 0.0, 1.0);
      lv = petalPt(u, clamp(v + 0.1, -1.0, 1.0), th, 0.03, 0.36, 0.09, phi, bend, wrap, 0.0, 1.0);
    } else {
      float a1 = u * PI, a2 = v * PI;
      lp = vec3(sin(a1) * cos(a2) * 0.085, -0.05 + cos(a1) * 0.07, sin(a1) * sin(a2) * 0.085);
      lu = lp; lv = lp;
    }
    vec3 nL = type > 1.5 ? normalize(lp - vec3(0.0, -0.05, 0.0)) : normalize(cross(lu - lp, lv - lp) + 1e-6);

    vec3 Hn = headNow(position, aMeta.x, aMeta.y);
    vec3 An = axisNow(aAxis.xyz, aMeta.x);
    vec3 X, Z; basisOf(An, X, Z);
    lp *= size;
    vec3 wp = Hn + X * lp.x + An * lp.y + Z * lp.z;
    vec3 nw = X * nL.x + An * nL.y + Z * nL.z;

    vec3 pos = mix(scatterPos(aUV.z, aUV.w, aMeta.y), wp, ea);
    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mv;

    vec3 nv = normalize(normalMatrix * nw);
    if (nv.z < 0.0) nv = -nv;
    vec3 Ld = normalize(vec3(0.35, 0.8, 0.5));
    float dif = max(dot(nv, Ld), 0.0);
    float rim = pow(1.0 - nv.z, 2.5);
    vec3 col;
    if (type < 0.5) {
      float x = (0.3 + 0.55 * u + 0.12 * abs(v)) * (0.5 + 0.5 * k);
      x *= 0.22 + 0.95 * dif;
      x *= 0.45 + 0.55 * smoothstep(0.0, 0.55, u);
      col = redRamp(x) + rim * vec3(0.35, 0.03, 0.06) * (0.3 + u);
    } else {
      col = mix(vec3(0.02, 0.09, 0.02), vec3(0.18, 0.42, 0.12), 0.25 + 0.75 * dif) + rim * vec3(0.05, 0.12, 0.04);
    }
    vec3 fly = vec3(1.0, 0.5, 0.7) * 1.15;
    vCol = mix(fly, col, ea);
    gl_PointSize = uPt * uPx / -mv.z * mix(0.6, 1.0, ea) * smoothstep(0.0, 0.2, asmb) * (0.85 + 0.3 * aUV.w);
  }
`;

function buildRoses() {
  const PETALS = 22;
  const pos = [], axis = [], time = [], pet = [], uv = [], meta = [];
  const weights = [];
  for (let p = 0; p < PETALS; p++) { const k = p / (PETALS - 1); const L = 0.3 + 0.4 * k; weights.push(L * L * (0.8 + 0.55 * k)); }
  const wSum = weights.reduce((a, b) => a + b, 0);
  for (const r of roses) {
    const total = Math.round(9000 * Q * Math.pow(r.size / 0.6, 2));
    const push = (theta, k, r0, type, u, v) => {
      pos.push(r.head.x, r.head.y, r.head.z);
      axis.push(r.axis.x, r.axis.y, r.axis.z, r.size);
      time.push(r.appear, r.bloom, r.dur, r.fin);
      pet.push(theta, k, r0, type);
      uv.push(u, v, Math.random(), Math.random());
      meta.push(r.ring, r.id, r.spin);
    };
    const petalCount = total * 0.92;
    for (let p = 0; p < PETALS; p++) {
      const k = p / (PETALS - 1);
      const theta = p * 2.39996 + j(0.1);
      const n = Math.round(petalCount * weights[p] / wSum);
      for (let i = 0; i < n; i++) push(theta, k, 0.01 + 0.05 * k, 0, Math.pow(Math.random(), 0.8), Math.random() * 2 - 1);
    }
    const sep = Math.round(total * 0.05 / 5);
    for (let s = 0; s < 5; s++) for (let i = 0; i < sep; i++) push(s / 5 * 6.283, 1, 0.03, 1, Math.random(), Math.random() * 2 - 1);
    const core = Math.round(total * 0.03);
    for (let i = 0; i < core; i++) push(0, 0, 0, 2, Math.random(), Math.random() * 2 - 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aAxis', new THREE.Float32BufferAttribute(axis, 4));
  g.setAttribute('aTime', new THREE.Float32BufferAttribute(time, 4));
  g.setAttribute('aPet', new THREE.Float32BufferAttribute(pet, 4));
  g.setAttribute('aUV', new THREE.Float32BufferAttribute(uv, 4));
  g.setAttribute('aMeta', new THREE.Float32BufferAttribute(meta, 3));
  const m = new THREE.ShaderMaterial({ uniforms, vertexShader: roseVS, fragmentShader: dotFrag });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  return pts;
}

// ---------- Tallos y hojas ----------
const greenVS = common + /* glsl */`
  attribute vec4 aAxis;
  attribute vec4 aTime;
  attribute vec4 aG;     // tipo (0 tallo, 1 hoja), posición en el tallo, giro, tamaño
  attribute vec4 aUV;    // u, v, azar, foliolo
  attribute vec3 aMeta;
  varying vec3 vCol;
  void main() {
    float t = uT, appear = aTime.x;
    float g = clamp((t - (appear - 1.9)) / 2.4, 0.0, 1.0);
    g = 1.0 - (1.0 - g) * (1.0 - g);
    if (g <= 0.0) { hide(); vCol = vec3(0.0); return; }
    vec3 Hn = headNow(position, aMeta.x, aMeta.y);
    vec3 An = axisNow(aAxis.xyz, aMeta.x);
    float size = aAxis.w;
    vec3 P, T, nrm, col;
    float bright;
    if (aG.x < 0.5) {
      float s = 1.0 - (1.0 - aUV.x) * g;
      stemAt(Hn, An, size, s, P, T);
      vec3 ref = abs(T.y) < 0.95 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
      vec3 N1 = normalize(cross(T, ref)), N2 = cross(T, N1);
      float ang = aUV.y * PI;
      nrm = N1 * cos(ang) + N2 * sin(ang);
      float rad = 0.022 * size / 0.6;
      // espinas
      if (aUV.z < 0.04) rad += 0.05 * fract(aUV.z * 97.0) * size;
      P += nrm * rad;
      bright = 1.0;
    } else {
      float lg = ease3((t - appear - 0.4) / 1.6);
      if (lg <= 0.0) { hide(); vCol = vec3(0.0); return; }
      vec3 base; stemAt(Hn, An, size, aG.y, base, T);
      float az = atan(Hn.z - uBundle.z, Hn.x - uBundle.x) + aG.z;
      vec3 D = normalize(vec3(cos(az), 0.35, sin(az)));
      vec3 side0 = normalize(cross(vec3(0.0, 1.0, 0.0), D));
      vec3 up0 = cross(D, side0);
      float lf = aUV.w;
      float L = aG.w * (lf < 0.5 ? 1.0 : 0.72) * lg;
      vec3 Dl = D, bl;
      if (lf > 0.5) { float sg = lf < 1.5 ? 1.0 : -1.0; bl = base + D * aG.w * 0.3 * lg; Dl = normalize(D * 0.55 + side0 * sg * 0.85 - up0 * 0.1); }
      else bl = base + D * aG.w * 0.42 * lg;
      vec3 sd = normalize(cross(up0, Dl));
      float u = aUV.x, v = aUV.y;
      float sway = uWind * 0.06 * u * u * sin(t * 2.1 + aMeta.y + lf);
      float w = L * 0.42 * pow(max(0.0, sin(PI * u)), 0.85) * (1.0 - 0.25 * u) * (1.0 + 0.08 * sin(u * 48.0));
      P = bl + Dl * u * L + sd * v * w + up0 * (abs(v) * w * 0.35 + sway) - vec3(0.0, 1.0, 0.0) * u * u * L * 0.22;
      if (aUV.z < 0.06) P = mix(base, bl, u);
      nrm = up0;
      bright = abs(v) < 0.07 ? 1.25 : 1.0;
    }
    vec4 mv = modelViewMatrix * vec4(P, 1.0);
    gl_Position = projectionMatrix * mv;
    vec3 nv = normalize(normalMatrix * nrm);
    if (nv.z < 0.0) nv = -nv;
    float dif = max(dot(nv, normalize(vec3(0.35, 0.8, 0.5))), 0.0);
    float rim = pow(1.0 - nv.z, 2.0);
    col = mix(vec3(0.01, 0.04, 0.012), vec3(0.1, 0.27, 0.08), 0.15 + 0.85 * dif) * bright + rim * vec3(0.04, 0.1, 0.03);
    vCol = col;
    gl_PointSize = uPt * uPx / -mv.z * 0.95;
  }
`;

function buildGreens() {
  const pos = [], axis = [], time = [], gg = [], uv = [], meta = [];
  for (const r of roses) {
    const push = (kind, s0, az, sz, u, v, leaflet) => {
      pos.push(r.head.x, r.head.y, r.head.z);
      axis.push(r.axis.x, r.axis.y, r.axis.z, r.size);
      time.push(r.appear, r.bloom, r.dur, r.fin);
      gg.push(kind, s0, az, sz);
      uv.push(u, v, Math.random(), leaflet);
      meta.push(r.ring, r.id, r.spin);
    };
    const ns = Math.round(1500 * Q);
    for (let i = 0; i < ns; i++) push(0, 0, 0, 0, Math.random(), Math.random() * 2 - 1, 0);
    const leaves = r.size < 0.45 ? 1 : 2;
    for (let l = 0; l < leaves; l++) {
      const s0 = 0.12 + l * 0.14 + j(0.03);
      const az = (l ? -1 : 1) * (0.5 + R() * 0.6);
      const sz = 0.48 + R() * 0.14;
      for (let lf = 0; lf < 3; lf++) {
        const nl = Math.round((lf ? 420 : 560) * Q);
        for (let i = 0; i < nl; i++) push(1, s0, az, sz, Math.random(), Math.random() * 2 - 1, lf);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aAxis', new THREE.Float32BufferAttribute(axis, 4));
  g.setAttribute('aTime', new THREE.Float32BufferAttribute(time, 4));
  g.setAttribute('aG', new THREE.Float32BufferAttribute(gg, 4));
  g.setAttribute('aUV', new THREE.Float32BufferAttribute(uv, 4));
  g.setAttribute('aMeta', new THREE.Float32BufferAttribute(meta, 3));
  const pts = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms, vertexShader: greenVS, fragmentShader: dotFrag }));
  pts.frustumCulled = false;
  return pts;
}

// ---------- Lazo dorado ----------
const RIBBON_T = 18.5;
const ribbonVS = common + /* glsl */`
  attribute vec4 aInfo; // aparece, azar, azar, brillo
  varying vec3 vCol;
  void main() {
    float asmb = ease3((uT - aInfo.x) / 1.4);
    if (uT <= aInfo.x) { hide(); vCol = vec3(0.0); return; }
    vec3 p = mix(scatterPos(aInfo.y, aInfo.z, 7.0) * 0.8, position, asmb);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float sh = 0.75 + 0.35 * sin(uT * 2.5 + aInfo.y * 30.0 + position.x * 8.0);
    vec3 gold = mix(vec3(0.75, 0.45, 0.12), vec3(1.0, 0.8, 0.4), aInfo.w) * sh;
    vCol = mix(vec3(1.0, 0.8, 0.45) * 1.4, gold, asmb);
    gl_PointSize = uPt * uPx / -mv.z;
  }
`;
function buildRibbon() {
  const pos = [], info = [];
  const B = BUNDLE;
  const add = (x, y, z, b) => { pos.push(x, y, z); info.push(RIBBON_T + Math.random() * 1.5, Math.random(), Math.random(), b); };
  const n = Q;
  for (let i = 0; i < 5000 * n; i++) { const a = Math.random() * 6.283, h = Math.random() * 0.34 - 0.17; const r = 0.2; add(B.x + Math.cos(a) * r, B.y + h, B.z + Math.sin(a) * r, 0.4 + 0.6 * Math.max(0, Math.cos(a - 0.8))); }
  for (const sg of [-1, 1]) {
    for (let i = 0; i < 4000 * n; i++) { const a = Math.random() * 6.283, w = (Math.random() - 0.5) * 0.12; add(B.x + sg * 0.26 * (1 - Math.cos(a)), B.y + 0.05 + 0.16 * Math.sin(a), B.z + 0.22 + w + 0.05 * Math.sin(a * 0.5), 0.3 + 0.7 * Math.random()); }
    for (let i = 0; i < 1800 * n; i++) { const s = Math.random(), w = (Math.random() - 0.5) * 0.1; add(B.x + sg * (0.05 + 0.16 * s) + w * 0.3, B.y - 0.62 * s, B.z + 0.23 + w * 0.2, 0.5 * Math.random() + 0.3); }
  }
  for (let i = 0; i < 700 * n; i++) { const v = new THREE.Vector3().randomDirection().multiplyScalar(0.07); add(B.x + v.x, B.y + 0.05 + v.y, B.z + 0.24 + v.z, 0.9); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 4));
  const pts = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms, vertexShader: ribbonVS, fragmentShader: dotFrag }));
  pts.frustumCulled = false;
  return pts;
}

// ---------- Polvo brillante ----------
function buildDust() {
  const N = Math.round(4000 * Math.max(0.6, Q));
  const pos = new Float32Array(N * 3), info = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) {
    const v = new THREE.Vector3().randomDirection().multiplyScalar(2 + Math.pow(Math.random(), 0.6) * 14);
    pos.set([v.x, v.y * 0.7 + 1, v.z], i * 3); info.set([Math.random() * 100, Math.random()], i * 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aInfo', new THREE.BufferAttribute(info, 2));
  const m = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: common + `attribute vec2 aInfo; varying float vA; varying vec3 vC;
      void main(){ vec3 p = position; p.y += sin(uT * 0.21 + aInfo.x) * 0.5 + uT * 0.04 * (aInfo.y - 0.3);
        p = rotY(p, uT * 0.03);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        float tw = 0.5 + 0.5 * sin(uT * (1.0 + aInfo.y * 2.0) + aInfo.x);
        vA = (0.25 + 0.75 * tw * tw) * clamp(uT / 3.0, 0.0, 1.0);
        vC = mix(vec3(1.0, 0.45, 0.6), vec3(1.0, 0.8, 0.5), aInfo.y);
        gl_PointSize = (0.02 + 0.03 * aInfo.y) * uPx / -mv.z; }`,
    fragmentShader: `varying float vA; varying vec3 vC; void main(){ float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(vC * a * vA, 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  return pts;
}

world.add(buildRoses(), buildGreens(), buildRibbon());
scene.add(buildDust());

// ---------- Interacción ----------
let userYaw = 0, userVel = 0, dragging = false, lastX = 0;
addEventListener('pointerdown', e => { dragging = true; lastX = e.clientX; });
addEventListener('pointermove', e => { if (!dragging) return; const dx = e.clientX - lastX; lastX = e.clientX; userVel = dx * 0.006; userYaw += userVel; });
addEventListener('pointerup', () => dragging = false);
addEventListener('pointercancel', () => dragging = false);

const elIntro = document.getElementById('intro'), elFinal = document.getElementById('final');
const elReplay = document.getElementById('replay'), elHint = document.getElementById('hint');
const FINAL = 21.5;

let T = parseFloat(params.get('t')) || 0, spin = 0;
elReplay.addEventListener('click', () => {
  T = 0; spin = 0;
  elFinal.classList.remove('show'); elReplay.classList.remove('show'); elHint.classList.remove('show');
});
window.setTime = s => { T = s; };

function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
  uniforms.uPx.value = innerHeight * PR / (2 * Math.tan(camera.fov * D2R / 2));
}
addEventListener('resize', resize);
resize();

// ---------- Bucle ----------
const clock = new THREE.Clock();
const target = new THREE.Vector3();
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  T += dt;
  uniforms.uT.value = T;
  uniforms.uWind.value = lerp(0.25, 1, clamp((T - 18) / 4));

  const a = clamp((T - 5.5) / 11);
  spin += (lerp(0.12, 0.3, ease(a)) + 1.5 * Math.sin(Math.PI * a)) * dt;
  if (!dragging) { userYaw += userVel; userVel *= 0.94; }
  world.rotation.y = spin + userYaw;

  // cámara cinematográfica
  const tanH = Math.tan(20 * D2R), asp = camera.aspect;
  const farD = Math.max(15, 5.2 / (tanH * asp));
  const nearD = Math.max(9.6, 3.0 / (tanH * asp));
  const c = easeInOut(clamp((T - 6) / 10));
  const d = lerp(farD, nearD, c) * lerp(1, 0.96, clamp((T - 18) / 10));
  const el = lerp(14, 24, c) * D2R + Math.sin(T * 0.25) * 0.03;
  const az = Math.sin(T * 0.11) * 0.25;
  target.set(0, lerp(0.4, 0.7, c), 0);
  camera.position.set(target.x + Math.sin(az) * Math.cos(el) * d, target.y + Math.sin(el) * d, target.z + Math.cos(az) * Math.cos(el) * d);
  camera.lookAt(target);

  elIntro.classList.toggle('show', T > 0.8 && T < 6.5);
  if (T > FINAL) elFinal.classList.add('show');
  if (T > FINAL + 2.5) { elReplay.classList.add('show'); elHint.classList.add('show'); }
  if (T > FINAL + 9) elHint.classList.remove('show');

  composer.render();
  requestAnimationFrame(frame);
}
frame();
