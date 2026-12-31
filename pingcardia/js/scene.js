// The connection as a cable of fibres. Its shape is the data: the thickness is the latency,
// a gap is a probe that never came back. In the route view one main fibre stands for 1% of the packets.
import * as THREE from '../vendor/three.js';

export const COLS = 360;
const HALF = 6, MAIN = 100, FINE = 200;
const SEGS = matchMedia('(max-width: 700px)').matches ? 220 : 360;

const body = /* glsl */`
uniform highp sampler2D live, route;
uniform float morph, time, cutAt, cutShare, breath;
const float HALF = ${HALF}.0;
float hash(float n) { return fract(sin(n * 91.345) * 47453.5453); }
vec4 at(highp sampler2D t, float u) {
  float x = clamp(u, 0.0, 1.0) * ${COLS - 1}.0, i = floor(x);
  return mix(texelFetch(t, ivec2(int(i), 0), 0), texelFetch(t, ivec2(min(int(i) + 1, ${COLS - 1}), 0), 0), x - i);
}
vec3 axis(float u) {
  return vec3((u * 2.0 - 1.0) * HALF, 0.16 * sin(u * 5.2 + 0.6 + breath * 0.21), 0.22 * sin(u * 3.7 + breath * 0.17));
}
`;

const vertex = /* glsl */`
${body}
attribute vec2 corner;    // place along the fibre, side
attribute vec4 fibre;     // angle, share of packets it stands for (0 to 1), seed, fine or main
uniform vec2 res;
uniform float dpr, focus, still, gain;
varying float vSide, vHeat, vAlpha, vBad, vSpark;

vec4 d;
float past;
vec3 place(float u) {
  d = mix(at(live, u), at(route, u), morph);
  float h = hash(fibre.z), fine = fibre.w;
  float a = fibre.x + (u - 0.5) * 2.1 + 0.13 * sin(u * 11.0 + fibre.z * 40.0) + breath * 0.05;
  float r = d.r * mix(1.0, 0.35 + 0.62 * h, fine) * (1.0 + 0.035 * sin(u * 23.0 + fibre.z * 77.0));
  r *= 1.0 + d.a * (0.15 + 0.75 * h);
  // Fibres cut on the route bend away and end.
  past = max(0.0, u - cutAt - 0.035 * hash(fibre.z + 3.0)) * step(fibre.y, cutShare) * morph;
  float q = past / 0.12;
  r += q * q * (0.45 + 0.8 * h);
  vec3 p = axis(u) + vec3(0.0, cos(a), sin(a)) * r;
  p.y -= q * q * 0.35;
  return p;
}
void main() {
  float u = corner.x, step_ = 1.0 / ${SEGS}.0;
  vec4 a = projectionMatrix * modelViewMatrix * vec4(place(u - step_), 1.0);
  vec4 b = projectionMatrix * modelViewMatrix * vec4(place(u + step_), 1.0);
  vec3 p = place(u);
  vec4 eye = modelViewMatrix * vec4(p, 1.0), c = projectionMatrix * eye;
  vec2 dir = normalize((b.xy / b.w - a.xy / a.w) * res + 1e-5);
  // Out of focus: wider and fainter, like a close-up photograph.
  float blur = abs(-eye.z - focus) / focus * 5.5;
  float width = mix(1.35, 0.95, fibre.w) + blur * 1.5;
  vec3 axisEye = (modelViewMatrix * vec4(axis(u), 1.0)).xyz;
  float front = 0.5 + 0.5 * clamp((eye.z - axisEye.z) / max(d.r, 0.05), -1.0, 1.0);
  c.xy += vec2(-dir.y, dir.x) * corner.y * (width + 1.0) * dpr / res * c.w;
  gl_Position = c;

  // Light running out along the fibre.
  float s = hash(fibre.z + 11.0), k = fract(time * 0.09 * (0.6 + 0.8 * s) + s * 7.0 - u * 1.2);
  float flow = exp(-k * 26.0) * smoothstep(0.0, 0.02, k) * step(hash(fibre.z + 23.0), mix(0.10, 0.42, morph)) * (1.0 - still);

  float torn = 0.35 * hash(fibre.z * 3.0 + 1.0);
  float whole = 1.0 - smoothstep(0.35 + torn, 0.6 + torn, d.a);
  float end = 1.0 - smoothstep(0.55, 1.0, past / 0.12);
  float ends = smoothstep(0.0, 0.035, u) * smoothstep(0.0, 0.012, 1.0 - u);
  vSide = corner.y;
  vHeat = d.g;
  vBad = max(smoothstep(0.05, 0.5, d.a), smoothstep(0.0, 0.25, past / 0.12));
  vSpark = flow * mix(0.6, 1.0, d.b);
  vAlpha = mix(0.40, 0.17, fibre.w) * mix(0.28, 1.0, front) * mix(0.16, 1.0, d.b) * whole * end * ends
    / (1.0 + blur * 1.1) * (1.0 + 1.2 * vBad) * gain;
}
`;

const fragment = /* glsl */`
varying float vSide, vHeat, vAlpha, vBad, vSpark;
vec3 ramp(float t) {   // the latency colours of the desktop app, low to high
  vec3 a = vec3(0.090, 0.341, 0.675), b = vec3(0.200, 0.549, 0.929), c = vec3(0.616, 0.784, 0.969), e = vec3(0.86, 0.93, 1.0);
  return t < 0.33 ? mix(a, b, t * 3.0) : t < 0.7 ? mix(b, c, (t - 0.33) / 0.37) : mix(c, e, min(1.0, (t - 0.7) / 0.3));
}
void main() {
  float edge = 1.0 - vSide * vSide;
  vec3 col = mix(ramp(clamp(vHeat, 0.0, 1.0)), vec3(0.96, 0.27, 0.24), vBad);
  vec3 spark = mix(vec3(0.72, 0.87, 1.0), vec3(1.0, 0.45, 0.38), vBad);
  gl_FragColor = vec4((col + spark * vSpark * 5.0) * vAlpha * edge, 1.0);
}
`;

const ringVertex = /* glsl */`
${body}
attribute vec4 ring;      // angle, side
uniform float where, radius, thick, dpr;
uniform vec2 res;
varying float vA, vS;
void main() {
  vec3 o = axis(where);
  float a = ring.x, s = 0.02;
  vec4 c = projectionMatrix * modelViewMatrix * vec4(o + vec3(0.0, cos(a), sin(a)) * radius, 1.0);
  vec4 n = projectionMatrix * modelViewMatrix * vec4(o + vec3(0.0, cos(a + s), sin(a + s)) * radius, 1.0);
  vec2 dir = normalize((n.xy / n.w - c.xy / c.w) * res + 1e-6);
  c.xy += vec2(-dir.y, dir.x) * ring.y * (thick + 1.0) * dpr / res * c.w;
  gl_Position = c;
  vA = a; vS = ring.y;
}
`;
const ringFragment = /* glsl */`
uniform vec3 color;
uniform float alpha, dashes;
varying float vA, vS;
void main() {
  float on = dashes > 0.0 ? step(0.45, fract(vA * dashes / 6.28318)) : 1.0;
  gl_FragColor = vec4(color * alpha * on * (1.0 - vS * vS), 1.0);
}
`;

const radiusOf = share => 0.2 + 1.0 * Math.min(share, 1.7);
const additive = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending };

export function createScene(canvas, { still }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'low-power' });
  renderer.setClearColor(new THREE.Color().setHex(0x0e1116, 'srgb-linear'), 1);
  renderer.outputColorSpace = 'srgb-linear';   // colours below are already final
  const scene = new THREE.Scene(), pivot = new THREE.Group(), turn = new THREE.Group();
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
  scene.add(pivot); pivot.add(turn);

  const texture = () => {
    const t = new THREE.DataTexture(new Float32Array(COLS * 4), COLS, 1, THREE.RGBAFormat, THREE.FloatType);
    t.minFilter = t.magFilter = THREE.NearestFilter;
    t.needsUpdate = true;
    return t;
  };
  const live = texture(), route = texture();
  const shared = {
    live: { value: live }, route: { value: route }, morph: { value: 0 }, time: { value: 0 }, breath: { value: 0 },
    cutAt: { value: 0.3 }, cutShare: { value: 0 }, res: { value: new THREE.Vector2() }, dpr: { value: 1 },
    focus: { value: 10 }, gain: { value: 1 }, still: { value: still ? 1 : 0 },
  };

  // One ribbon, drawn once per fibre.
  const ribbon = new THREE.InstancedBufferGeometry(), corner = [], index = [];
  for (let i = 0; i <= SEGS; i++) {
    corner.push(i / SEGS, -1, i / SEGS, 1);
    if (i < SEGS) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
  }
  ribbon.setAttribute('corner', new THREE.BufferAttribute(new Float32Array(corner), 2));
  ribbon.setIndex(index);
  const fibres = new Float32Array((MAIN + FINE) * 4);
  for (let i = 0; i < MAIN + FINE; i++) {
    const fine = i >= MAIN, n = fine ? (i - MAIN) % MAIN : i;
    // 37 has no factor in common with 100, so neighbours stand for far apart shares.
    fibres.set([(fine ? i * 2.39996 : n / MAIN * Math.PI * 2), ((n * 37) % MAIN + 0.5) / MAIN, (i * 0.61803) % 1, fine ? 1 : 0], i * 4);
  }
  ribbon.setAttribute('fibre', new THREE.InstancedBufferAttribute(fibres, 4));
  ribbon.instanceCount = MAIN + FINE;
  const cable = new THREE.Mesh(ribbon, new THREE.ShaderMaterial({ uniforms: shared, vertexShader: vertex, fragmentShader: fragment, side: THREE.DoubleSide, ...additive }));
  cable.frustumCulled = false;
  turn.add(cable);

  const hoop = new THREE.BufferGeometry(), pts = [], tri = [], N = 128;
  for (let i = 0; i <= N; i++) {
    const a = i / N * Math.PI * 2;
    pts.push(a, -1, 0, 0, a, 1, 0, 0);
    if (i < N) tri.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
  }
  hoop.setAttribute('ring', new THREE.BufferAttribute(new Float32Array(pts), 4));
  hoop.setIndex(tri);
  const rings = [];
  function ringAt(i) {
    if (rings[i]) return rings[i];
    const own = { where: { value: 0 }, radius: { value: 0 }, thick: { value: 0.6 }, color: { value: new THREE.Color() }, alpha: { value: 0 }, dashes: { value: 0 } };
    const mesh = new THREE.Mesh(hoop, new THREE.ShaderMaterial({ uniforms: { ...shared, ...own }, vertexShader: ringVertex, fragmentShader: ringFragment, side: THREE.DoubleSide, ...additive }));
    mesh.frustumCulled = false;
    turn.add(mesh);
    return rings[i] = { mesh, own };
  }

  const view = { yaw: -0.42, pitch: 0.2, dragYaw: 0, dragPitch: 0, leanX: 0, leanY: 0, tall: false, w: 1, h: 1, shiftX: 0, shiftY: 0 };
  function resize(shift) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    shared.res.value.set(w * dpr, h * dpr);
    shared.dpr.value = dpr;
    Object.assign(view, { w, h }, shift);
    camera.aspect = w / h;
    const t = Math.tan(camera.fov * Math.PI / 360), fill = view.fill ?? 0.9;
    // The whole cable fits the free part of the page, whichever way it lies.
    view.distance = view.tall ? HALF / t / fill : HALF / (t * camera.aspect) / fill;
    camera.position.set(0, 0, view.distance);
    camera.setViewOffset(w, h, -view.shiftX, -view.shiftY, w, h);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();   // the labels are placed before the first drawing
    shared.focus.value = view.distance;
    pivot.rotation.z = view.tall ? Math.PI / 2 : 0;
    // Upright on a phone the cable is shorter, so it is drawn a little thicker, and dimmer where fibres crowd.
    // Its outer ring stays clear of the texts on the left.
    const plain = (view.tall ? h : w) * fill / (2 * HALF);
    const girth = view.tall ? Math.min(1.6, w * 0.17 / (radiusOf(1) * plain)) : view.girth ?? 1, unit = plain * girth;
    turn.scale.set(1, girth, girth);
    shared.gain.value = Math.min(1.1, 0.12 + unit / 115);
  }

  const axis = u => new THREE.Vector3((u * 2 - 1) * HALF, 0.16 * Math.sin(u * 5.2 + 0.6 + shared.breath.value * 0.21), 0.22 * Math.sin(u * 3.7 + shared.breath.value * 0.17));
  const v = new THREE.Vector3();
  /** Page position of a point `lift` above the cable's middle at u. */
  function project(u, lift = 0) {
    v.copy(axis(u));
    v.y += lift;
    v.applyMatrix4(turn.matrixWorld).project(camera);
    return { x: (v.x + 1) / 2 * view.w, y: (1 - v.y) / 2 * view.h };
  }

  return {
    live: live.image.data, route: route.image.data, view, resize, project, radiusOf,
    set(k, x) { shared[k].value = x; },
    get(k) { return shared[k].value; },
    /** rings: [{u, radius, color, alpha, thick, dashes}] */
    rings(list) {
      list.forEach((r, i) => {
        const { mesh, own } = ringAt(i);
        mesh.visible = r.alpha > 0.004;
        own.where.value = r.u; own.radius.value = r.radius; own.alpha.value = r.alpha;
        own.thick.value = r.thick ?? 0.6; own.dashes.value = r.dashes ?? 0;
        own.color.value.setHex(r.color, 'srgb-linear');
      });
      for (let i = list.length; i < rings.length; i++) rings[i].mesh.visible = false;
    },
    place() {
      turn.rotation.set(view.pitch + view.dragPitch + view.leanY, view.yaw + view.dragYaw + view.leanX, 0, 'XYZ');
      scene.updateMatrixWorld(true);
    },
    draw() {
      live.needsUpdate = true;
      route.needsUpdate = true;
      renderer.render(scene, camera);
    },
    onLost(f) { canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); f(); }); },
  };
}
