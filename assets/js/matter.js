/*
 * matter.js: one body of roughly 40,000 solid blocks that takes five forms.
 *
 *   DISK    accretion disk around a black hole, lensed per vertex
 *   ROUTE   a live latency landscape, 12 network hops deep
 *   TOKEN   the Crowbux mark, built from cubes
 *   TABLE   the periodic table of Atomipedia, melting and boiling with a slider
 *   ORBITS  one body per public repository, circling the same black hole
 *
 * Every form is computed in the vertex shader, so any two can be blended at any
 * point and scrolling backwards retraces the exact same path.
 */
import * as T from "../vendor/three.min.js";
import { ELEMENTS, CATEGORIES, LETTERS, stateAt } from "./elements.js";
import { SOLVE_FRAG, VERT, FRAG, QUAD_VERT, RING_FRAG, DOWN_FRAG, UP_FRAG, FINAL_FRAG } from "./shaders.js";

export const FORM = { DISK: 0, ROUTE: 1, TOKEN: 2, TABLE: 3, ORBITS: 4 };
export const HOPS = 12;

const ROUTE_W = 17;
const ROUTE_D = 8.4;
const PITCH = 0.86; // from one element to the next
const TILE_W = 0.7;
const TILE_H = 0.58;
const SHADOW = 1.35;
const ORBIT_SCALE = 0.38;
const TICK = 1 / 12;
const TAU = Math.PI * 2;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);

function makeRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- Simulated route (Pingcardia) ---------- */

class Route {
  constructor(cols) {
    this.cols = cols;
    this.data = new Float32Array(cols * HOPS * 4);
    this.texture = new T.DataTexture(this.data, cols, HOPS, T.RGBAFormat, T.FloatType);
    this.texture.minFilter = this.texture.magFilter = T.NearestFilter;
    this.head = 0;
    this.clock = 0;
    this.time = 0;
    this.jams = [];
    this.now = new Float32Array(HOPS);
    this.base = [1, 3, 7, 9, 14, 18, 25, 28, 34, 39, 43, 47];
    this.random = makeRandom(7);
    this.nextAuto = 5;
    for (let i = 0; i < cols; i++) this.step();
    this.jams.length = 0;
  }

  jam(hop, amount = 150, seconds = 1.7) {
    this.jams.push({ hop: clamp(hop, 0, HOPS - 1), start: this.time, seconds, amount });
    if (this.jams.length > 6) this.jams.shift();
    this.nextAuto = this.time + 9;
  }

  step() {
    this.time += TICK;
    if (this.time > this.nextAuto) {
      this.jam(3 + Math.floor(this.random() * 7), 60 + this.random() * 60, 1.1);
    }
    this.jams = this.jams.filter((j) => this.time < j.start + j.seconds + 0.6);
    // Queueing at one router delays every reply that has to pass through it.
    let extra = 0;
    for (let h = 0; h < HOPS; h++) {
      for (const j of this.jams) {
        if (j.hop !== h) continue;
        const k = (this.time - j.start) / j.seconds;
        extra += j.amount * (k < 1 ? Math.sin(Math.min(1, k * 1.15) * Math.PI * 0.62) : Math.exp(-(k - 1) * 6));
      }
      const wobble = 1 + 0.12 * Math.sin(this.time * 1.7 + h * 1.3) + 0.26 * (this.random() - 0.5);
      const value = this.base[h] * wobble + extra * (0.82 + this.random() * 0.36);
      this.now[h] = value;
      this.data[(h * this.cols + this.head) * 4] = value;
    }
    this.head = (this.head + 1) % this.cols;
    this.texture.needsUpdate = true;
  }

  update(dt) {
    this.clock = Math.min(this.clock + dt, TICK * 4);
    while (this.clock >= TICK) {
      this.clock -= TICK;
      this.step();
    }
    return this.clock / TICK;
  }

  /* First hop where the delay jumps, or -1 when the path is clear. */
  slowFrom() {
    for (let h = 0; h < HOPS; h++) {
      const before = h ? this.now[h - 1] - this.base[h - 1] : 0;
      if (this.now[h] - this.base[h] - before > 32) return h;
    }
    return -1;
  }
}

/* ---------- Elements under heat (Atomipedia) ---------- */

class Elements {
  constructor() {
    this.count = ELEMENTS.length;
    this.data = new Float32Array(this.count * 3 * 4);
    this.texture = new T.DataTexture(this.data, this.count, 3, T.RGBAFormat, T.FloatType);
    this.texture.minFilter = this.texture.magFilter = T.NearestFilter;
    this.hovered = -1;
    this.places = ELEMENTS.map(([, , col, row]) => [(col - 9.5) * PITCH, (row - 5.25) * PITCH]);
    const color = new T.Color();
    ELEMENTS.forEach((element, i) => {
      color.set(CATEGORIES[element[4]]);
      this.data.set([...this.places[i], 0, 1], i * 4);
      this.data.set([color.r, color.g, color.b, 0], (this.count + i) * 4);
    });
    this.heat(25);
    this.update(1, true);
  }

  heat(temperature) {
    this.temperature = temperature;
    this.states = ELEMENTS.map((element) => stateAt(element, temperature));
  }

  tally() {
    const sum = { solid: 0, liquid: 0, gas: 0, unknown: 0 };
    for (const state of this.states) sum[state]++;
    return sum;
  }

  update(dt, instant) {
    const move = (at, to, speed) => {
      this.data[at] = instant ? to : lerp(this.data[at], to, 1 - Math.exp(-dt * speed));
    };
    this.states.forEach((state, i) => {
      move(i * 4 + 2, i === this.hovered ? 1 : 0, 11);
      move(i * 4 + 3, state === "unknown" ? 0 : 1, 4);
      move((this.count + i) * 4 + 3, state === "liquid" || state === "gas" ? 1 : 0, 3.4);
      move((this.count * 2 + i) * 4, state === "gas" ? 1 : 0, 2.2);
    });
    this.texture.needsUpdate = true;
  }

  at(x, z) {
    return this.places.findIndex(([px, pz]) => Math.abs(px - x) < PITCH / 2 && Math.abs(pz - z) < PITCH / 2);
  }
}

/* ---------- Per-block targets ---------- */

/* Every element gets the same cube of cubes. With seven a side there is room for its symbol on top. */
function tableTargets(count, cols, rows, places) {
  const side = Math.floor(Math.cbrt(count / places.length));
  const list = [];
  places.forEach(([px], index) => {
    const symbol = ELEMENTS[index][0];
    const ink = (x, z) => {
      if (side < 7 || z < 1 || z > 5) return false;
      const local = symbol.length === 1 ? x - 2 : x % 4;
      const letter = symbol[symbol.length === 1 ? 0 : x >> 2];
      return local >= 0 && local < 3 && Boolean((LETTERS[letter][z - 1] >> (2 - local)) & 1);
    };
    for (let x = 0; x < side; x++) {
      for (let y = 0; y < side; y++) {
        for (let z = 0; z < side; z++) {
          const top = y === side - 1 && ink(x, z);
          list.push([(x + 0.5) / side - 0.5, (y + 0.5) / side, (z + 0.5) / side - 0.5, index + (top ? 0.5 : 0), px]);
        }
      }
    }
  });
  while (list.length < count) list.push([0, 0, 0, -1, (list.length % 18 - 8.5) * PITCH]);
  // Column by column again, so neighbouring forms fold into the table from the side.
  list.sort((a, b) => a[4] + a[0] * TILE_W - b[4] - b[0] * TILE_W);
  const out = new Float32Array(count * 4);
  list.forEach((item, k) => out.set(item.slice(0, 4), ((k % rows) * cols + Math.floor(k / rows)) * 4));
  return { out, cell: TILE_W / side };
}

const MARK = "M47 19c-4-4-9-6-15-6-11 0-20 8-20 19s9 19 20 19c7 0 13-3 17-8l-8-7c-2 3-5 5-9 5-5 0-9-4-9-9s4-9 9-9c3 0 6 1 8 4l7-8Z";

function tokenTargets(count, cols, rows, random) {
  const size = 4.7;
  const corner = size * (18 / 64);
  const depth = 0.74;
  const half = size / 2;
  const ctx = document.createElement("canvas").getContext("2d");
  const path = new Path2D(MARK);
  const inside = (x, y) => {
    const qx = Math.max(Math.abs(x) - (half - corner), 0);
    const qy = Math.max(Math.abs(y) - (half - corner), 0);
    return Math.hypot(qx, qy) <= corner;
  };
  const inMark = (x, y) => ctx.isPointInPath(path, 32 + (x / size) * 64, 32 - (y / size) * 64);

  let cell = Math.sqrt(51 / (count * 0.86));
  let list = [];
  for (let attempt = 0; attempt < 8; attempt++) {
    list = [];
    const n = Math.floor(size / cell);
    const off = ((n - 1) * cell) / 2;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const x = i * cell - off;
        const y = j * cell - off;
        if (!inside(x, y)) continue;
        const front = inMark(x, y);
        const back = inMark(-x, y);
        list.push([x, y, depth / 2 - (front ? 0.17 : 0), front ? 1 : 0]);
        list.push([x, y, -depth / 2 + (back ? 0.17 : 0), back ? 1 : 0]);
      }
    }
    const layers = Math.max(1, Math.round(depth / cell) - 1);
    const straight = size - 2 * corner;
    const perimeter = 4 * straight + TAU * corner;
    const steps = Math.floor(perimeter / cell);
    for (let s = 0; s < steps; s++) {
      let d = (s / steps) * perimeter;
      let side = 0;
      const span = straight + (Math.PI / 2) * corner;
      while (d >= span && side < 3) { d -= span; side++; }
      let x, y;
      if (d < straight) { x = half; y = -straight / 2 + d; }
      else {
        const a = (d - straight) / corner;
        x = half - corner + Math.cos(a) * corner;
        y = half - corner + Math.sin(a) * corner;
      }
      const c = Math.cos((side * Math.PI) / 2), sn = Math.sin((side * Math.PI) / 2);
      for (let l = 0; l < layers; l++) {
        const z = ((l + 1) / (layers + 1) - 0.5) * depth;
        list.push([x * c - y * sn, x * sn + y * c, z, 0]);
      }
    }
    if (list.length <= count * 0.93) break;
    cell *= 1.04;
  }
  while (list.length < count) {
    const a = random() * TAU;
    const r = 3.5 + Math.pow(random(), 1.8) * 2.2;
    list.push([Math.cos(a) * r, (random() - 0.5) * 0.3, Math.sin(a) * r, 3]);
  }
  // Sort left to right and hand out column by column, so the landscape folds into the token.
  list.sort((a, b) => a[0] - b[0]);
  const out = new Float32Array(count * 4);
  let k = 0;
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) out.set(list[k++], (r * cols + c) * 4);
  }
  return { out, cell };
}

function orbitTargets(count, bodies, random) {
  const out = new Float32Array(count * 4);
  const weights = bodies.map((b) => b.radius * b.radius + 0.012);
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  const inDisk = Math.floor(count * 0.3);
  const inTails = Math.floor(count * 0.22);
  const inBodies = count - inDisk - inTails;
  const list = [];
  bodies.forEach((b, index) => {
    const n = Math.floor((weights[index] / total) * inBodies);
    for (let i = 0; i < n; i++) {
      const y = 1 - ((i + 0.5) / n) * 2;
      const r = Math.sqrt(1 - y * y);
      const a = i * 2.399963;
      list.push([Math.cos(a) * r, y, Math.sin(a) * r, index]);
    }
  });
  if (bodies.length) {
    for (let i = 0; i < inTails; i++) list.push([random(), random(), random(), -2 - (i % bodies.length)]);
  }
  while (list.length < count) list.push([0, 0, 0, -1]);
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  for (let i = 0; i < count; i++) out.set(list[i], i * 4);
  return { out, cell: Math.sqrt((4 * Math.PI * total) / Math.max(1, inBodies)) * 0.92 };
}

/* Rank decides the orbit (recent pushes sit closest), repository size decides the radius. */
export function layoutBodies(repositories) {
  return repositories.map((repo, i) => {
    const orbit = 3.9 + i * 0.41;
    return {
      orbit,
      radius: 0.17 + 0.088 * Math.log10(1 + (repo.size || 0)),
      angle: 0.9 + i * 2.399963,
      speed: 0.34 * Math.pow(orbit, -1.5),
      tilt: Math.sin(i * 1.7) * 0.05,
      node: i * 0.9,
      color: new T.Color(repo.color),
      active: 1,
      level: 1,
      position: new T.Vector3(),
    };
  });
}

/* ---------- Engine ---------- */

export function createMatter({ canvas, stages, bodies = [], still = false, startAt = 0 }) {
  let renderer;
  try {
    renderer = new T.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance" });
  } catch {
    return null;
  }
  const gl = renderer.getContext();
  if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) {
    renderer.dispose();
    return null;
  }
  renderer.autoClear = false;
  renderer.toneMapping = T.NoToneMapping;
  renderer.outputColorSpace = T.LinearSRGBColorSpace;
  renderer.setClearColor(0x000000, 1);

  const small = Math.min(innerWidth, innerHeight) < 620 || matchMedia("(pointer: coarse)").matches;
  const cols = small ? 176 : 288;
  const rows = small ? 84 : 144; // both divide into 12 hops
  const count = cols * rows;
  const random = makeRandom(20261222);

  const seeds = new Float32Array(count * 4);
  for (let i = 0; i < seeds.length; i++) seeds[i] = random();
  const token = tokenTargets(count, cols, rows, random);
  const orbits = orbitTargets(count, bodies, random);
  const table = (data) => {
    const texture = new T.DataTexture(data, cols, rows, T.RGBAFormat, T.FloatType);
    texture.minFilter = texture.magFilter = T.NearestFilter;
    texture.needsUpdate = true;
    return texture;
  };

  const route = new Route(cols);
  const elements = new Elements();
  const tiles = tableTargets(count, cols, rows, elements.places);
  const bodyCount = Math.max(1, bodies.length);
  const bodyData = new Float32Array(bodyCount * 3 * 4);
  const bodyTexture = new T.DataTexture(bodyData, bodyCount, 3, T.RGBAFormat, T.FloatType);
  bodyTexture.minFilter = bodyTexture.magFilter = T.NearestFilter;

  const uniforms = {
    uTime: { value: 0 },
    uFrom: { value: 0 },
    uTo: { value: 0 },
    uMix: { value: 0 },
    uGrid: { value: new T.Vector2(cols, rows) },
    uRouteSize: { value: new T.Vector2(ROUTE_W, ROUTE_D) },
    uRoute: { value: route.texture },
    uRouteHead: { value: 0 },
    uRouteFrac: { value: 0 },
    uToken: { value: new T.Quaternion() },
    uTokenCell: { value: token.cell },
    uBodies: { value: bodyTexture },
    uBodyCell: { value: orbits.cell },
    uOrbitScale: { value: ORBIT_SCALE },
    uPointer: { value: new T.Vector3(0, -99, 0) },
    uPower: { value: 0 },
    uSpin: { value: 0 },
    uAccent: { value: new T.Vector4(1, 0.3, 0.05, 0) },
    uPalette: { value: 0 },
    uEye: { value: new T.Vector3() },
    uDensity: { value: Math.sqrt(41472 / count) },
    uSeeds: { value: table(seeds) },
    uTokens: { value: table(token.out) },
    uParts: { value: table(orbits.out) },
    uTiles: { value: table(tiles.out) },
    uElements: { value: elements.texture },
    uTile: { value: new T.Vector3(TILE_W, TILE_H, tiles.cell) },
  };
  // One texel per block: solved once a frame, then read by every vertex and by both lens images.
  const solved = new T.WebGLRenderTarget(cols, rows, {
    count: 4, format: T.RGBAFormat, type: gl.getExtension("EXT_color_buffer_float") ? T.FloatType : T.HalfFloatType,
    minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false,
  });
  const solve = new T.ShaderMaterial({
    uniforms, vertexShader: QUAD_VERT, fragmentShader: SOLVE_FRAG, glslVersion: "300 es", depthTest: false, depthWrite: false, blending: T.NoBlending,
  });

  const corner = new T.BufferGeometry(); // the +x, +y and +z faces of a unit box
  {
    const p = [], n = [], idx = [];
    for (let axis = 0; axis < 3; axis++) {
      for (const [u, v] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) {
        const at = [0, 0, 0], face = [0, 0, 0];
        at[axis] = 0.5; at[(axis + 1) % 3] = u; at[(axis + 2) % 3] = v; face[axis] = 1;
        p.push(...at); n.push(...face);
      }
      const o = axis * 4;
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    corner.setAttribute("position", new T.BufferAttribute(new Float32Array(p), 3));
    corner.setAttribute("normal", new T.BufferAttribute(new Float32Array(n), 3));
    corner.setIndex(idx);
  }
  const instances = (amount) => {
    const g = new T.InstancedBufferGeometry();
    g.index = corner.index;
    g.setAttribute("position", corner.attributes.position);
    g.setAttribute("normal", corner.attributes.normal);
    g.instanceCount = amount;
    return g;
  };
  const lens = { uHole: { value: new T.Vector3() }, uLens: { value: 0 } };
  const blockMaterial = (image) => new T.ShaderMaterial({
    uniforms: {
      ...lens, uImage: { value: image }, uColumns: { value: cols },
      tPlace: { value: solved.textures[0] }, tSize: { value: solved.textures[1] },
      tTurn: { value: solved.textures[2] }, tColor: { value: solved.textures[3] },
    },
    vertexShader: VERT, fragmentShader: FRAG, side: T.DoubleSide,
  });
  const scene = new T.Scene();
  const blocks = new T.Mesh(instances(count), blockMaterial(0));
  const mirror = new T.Mesh(instances(Math.floor(count * 0.6)), blockMaterial(1)); // second image of the disk, bent under the hole
  blocks.frustumCulled = mirror.frustumCulled = false;
  const hole = new T.Mesh(new T.SphereGeometry(1, 48, 32), new T.MeshBasicMaterial({ color: 0x000000 }));
  const ring = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({
    uniforms: { uStrength: { value: 1 } }, vertexShader: "varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: RING_FRAG, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
  }));
  hole.renderOrder = -1;
  ring.renderOrder = 2;
  scene.add(hole, blocks, mirror, ring);

  const camera = new T.PerspectiveCamera(30, 1, 0.5, 120);

  /* Post: HDR scene -> bloom pyramid -> filmic grade */
  const quadCamera = new T.PerspectiveCamera();
  const quadGeometry = new T.BufferGeometry();
  quadGeometry.setAttribute("position", new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const pass = (fragmentShader, extra, blending = T.NoBlending) => new T.ShaderMaterial({
    uniforms: extra, vertexShader: QUAD_VERT, fragmentShader, depthTest: false, depthWrite: false, blending, transparent: blending !== T.NoBlending,
  });
  const down = pass(DOWN_FRAG, { tMap: { value: null }, uTexel: { value: new T.Vector2() }, uFirst: { value: 0 } });
  const up = pass(UP_FRAG, { tMap: { value: null }, uTexel: { value: new T.Vector2() } }, T.AdditiveBlending);
  const final = pass(FINAL_FRAG, {
    tMap: { value: null }, tBloom: { value: null }, uTime: { value: 0 }, uShift: { value: 0 },
    uTint: { value: new T.Vector3() }, uCenter: { value: new T.Vector2(0.5, 0.5) }, uAspect: { value: 1 }, uFade: { value: 0 }, uShadow: { value: new T.Vector3() },
  });
  const quad = new T.Mesh(quadGeometry, final);
  quad.frustumCulled = false;
  const quadScene = new T.Scene();
  quadScene.add(quad);
  const target = (samples, depthBuffer) => new T.WebGLRenderTarget(4, 4, {
    type: T.HalfFloatType, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, samples, depthBuffer,
  });
  const main = target(small ? 2 : 4, true);
  const mips = Array.from({ length: 5 }, () => target(0, false));
  const draw = (mat, dest) => {
    quad.material = mat;
    renderer.setRenderTarget(dest);
    renderer.render(quadScene, quadCamera);
  };

  /* ---------- State ---------- */
  let width = 1, height = 1, portrait = false;
  let scale = Math.min(devicePixelRatio || 1, small ? 1.5 : 1.35);
  const maxScale = scale;
  let stage = startAt, wanted = startAt;
  let clock = 0, fade = still ? 1 : 0;
  let running = false, paused = still, raf = 0, last = 0;
  let accent = null, rush = 0;
  let lite = false;
  let slowFrames = 0, fastFrames = 0, average = 16;
  const pointer = { x: 0, y: 0, sx: 0, sy: 0, inside: false, energy: 0 };
  const spin = { yaw: 0, pitch: 0, vy: 0, vp: 0, dragging: false };
  const listeners = { frame: [], hover: [], pick: [] };
  let hovered = -1, focused = -1, focusMix = 0;
  const focusPoint = new T.Vector3();
  const ray = new T.Raycaster();
  const plane = new T.Plane();
  const hit = new T.Vector3();
  const tmp = new T.Vector3();
  const look = new T.Vector3();
  const euler = new T.Euler();
  const emit = (name, value) => listeners[name].forEach((fn) => fn(value));

  function resize() {
    width = canvas.clientWidth || innerWidth;
    height = canvas.clientHeight || innerHeight;
    portrait = width / height < 0.95;
    renderer.setPixelRatio(scale);
    renderer.setSize(width, height, false);
    const w = Math.round(width * scale), h = Math.round(height * scale);
    main.setSize(w, h);
    mips.forEach((m, i) => m.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))));
    camera.aspect = width / height;
    final.uniforms.uAspect.value = camera.aspect;
    invalidate();
  }

  const frameOf = (s) => (portrait && s.portrait ? { ...s.frame, ...s.portrait } : s.frame);

  function placeCamera(a, b, t) {
    const A = frameOf(a), B = frameOf(b);
    const k = ease(t);
    const v = (key) => lerp(A[key] || 0, B[key] || 0, k);
    const freeA = a.form === FORM.TOKEN ? 0 : 1, freeB = b.form === FORM.TOKEN ? 0 : 1;
    const free = lerp(freeA, freeB, k);
    const reach = lerp(A.reach ?? 1, B.reach ?? 1, k);
    const yaw = v("yaw") + (spin.yaw * reach + pointer.sx * 0.05) * free;
    const pitch = clamp(v("pitch") + (spin.pitch * reach - pointer.sy * 0.03) * free, 0.015, 1.45);
    let distance = v("distance");
    look.set(v("x"), v("y"), v("z"));
    if (focusMix > 0.001) {
      const f = ease(focusMix);
      look.lerp(focusPoint, f);
      distance = lerp(distance, 7.5, f);
    }
    // Keep the subject's width in view when the window gets narrow.
    distance *= Math.max(1, 1 + (1.45 - camera.aspect) * v("fit"));
    camera.position.set(
      look.x + Math.sin(yaw) * Math.cos(pitch) * distance,
      look.y + Math.sin(pitch) * distance,
      look.z + Math.cos(yaw) * Math.cos(pitch) * distance,
    );
    camera.up.set(Math.sin(v("roll")), Math.cos(v("roll")), 0);
    camera.lookAt(look);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    const sx = v("shiftX"), sy = v("shiftY");
    camera.projectionMatrix.elements[8] = -sx;
    camera.projectionMatrix.elements[9] = -sy;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    final.uniforms.uCenter.value.set(0.5 + sx / 2, 0.5 + sy / 2);
    const ta = a.tint, tb = b.tint;
    final.uniforms.uTint.value.set(lerp(ta[0], tb[0], k), lerp(ta[1], tb[1], k), lerp(ta[2], tb[2], k));
  }

  /* Same lens the shader applies, so labels and picking match what is on screen. */
  function project(world, out = {}) {
    tmp.copy(world).applyMatrix4(camera.matrixWorldInverse);
    const c = lens.uHole.value;
    const behind = c.z - tmp.z;
    if (lens.uLens.value > 0 && behind > 0) {
      const s = c.z / tmp.z;
      let x = tmp.x * s - c.x, y = tmp.y * s - c.y;
      const beta = Math.max(1e-4, Math.hypot(x, y));
      const e2 = lens.uLens.value * behind / (1 + behind / 7);
      const m = (beta + Math.sqrt(beta * beta + 4 * e2)) / (2 * beta);
      tmp.x = (c.x + x * m) / s;
      tmp.y = (c.y + y * m) / s;
    }
    const depth = -tmp.z;
    const e = camera.projectionMatrix.elements;
    out.x = ((e[0] * tmp.x + e[8] * tmp.z) / depth * 0.5 + 0.5) * width;
    out.y = (0.5 - (e[5] * tmp.y + e[9] * tmp.z) / depth * 0.5) * height;
    out.scale = (e[5] / depth) * height * 0.5;
    out.depth = depth;
    return out;
  }

  const currentForm = () => stages[clamp(Math.round(stage), 0, stages.length - 1)].form;

  function castPointer() {
    ray.setFromCamera({ x: pointer.x, y: pointer.y }, camera);
    const form = currentForm();
    if (form === FORM.TOKEN) plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(tmp).negate(), look.set(0, 0, 0));
    else plane.set(tmp.set(0, 1, 0), form === FORM.ROUTE ? -0.35 : form === FORM.TABLE ? -TILE_H : 0);
    return ray.ray.intersectPlane(plane, hit);
  }

  function updateBodies(dt) {
    const p = {};
    let best = -1, bestDistance = Infinity;
    const rect = pointer.inside && currentForm() === FORM.ORBITS && !spin.dragging;
    const px = (pointer.x * 0.5 + 0.5) * width, py = (0.5 - pointer.y * 0.5) * height;
    bodies.forEach((b, i) => {
      if (!still) b.angle += b.speed * dt * (focused >= 0 ? 0.15 : 1);
      const y = Math.sin(b.angle - b.node) * b.tilt * b.orbit;
      b.position.set(Math.cos(b.angle) * b.orbit, y, Math.sin(b.angle) * b.orbit);
      const level = b.active * (i === hovered || i === focused ? 2 : 1);
      b.level = still ? level : lerp(b.level, level, 1 - Math.exp(-dt * 9));
      bodyData.set([b.position.x, b.position.y, b.position.z, b.radius], i * 4);
      bodyData.set([b.color.r, b.color.g, b.color.b, b.level], (bodyCount + i) * 4);
      bodyData.set([b.orbit, b.tilt, b.node, b.angle], (bodyCount * 2 + i) * 4);
      if (rect && b.active > 0.5) {
        project(b.position, p);
        const d = Math.hypot(p.x - px, p.y - py);
        if (d < Math.max(16, b.radius * p.scale * 1.35) && d < bestDistance) { best = i; bestDistance = d; }
      }
    });
    bodyTexture.needsUpdate = true;
    if (pointer.inside || hovered < 0 || !listExternal) {
      if (!listExternal && best !== hovered) { hovered = best; emit("hover", best); }
    }
  }
  let listExternal = false;

  function render(dt) {
    const settle = still ? 1 : 1 - Math.exp(-dt * 4.2);
    const before = stage;
    stage = Math.abs(wanted - stage) < 0.0004 ? wanted : lerp(stage, wanted, settle);
    const speed = Math.abs(stage - before) / Math.max(dt, 0.001);
    const index = clamp(Math.floor(stage), 0, stages.length - 1);
    const next = Math.min(index + 1, stages.length - 1);
    const t = stage - index;
    const a = stages[index], b = stages[next];

    if (!paused) clock += dt;
    rush = lerp(rush, accent ? 1 : 0, 1 - Math.exp(-dt * 3));
    if (!paused) uniforms.uSpin.value += dt * (1 + rush * 1.6);
    const tone = uniforms.uAccent.value;
    if (accent) {
      const k = still || tone.w < 0.02 ? 1 : 1 - Math.exp(-dt * 7);
      tone.x = lerp(tone.x, accent.color.r, k);
      tone.y = lerp(tone.y, accent.color.g, k);
      tone.z = lerp(tone.z, accent.color.b, k);
      uniforms.uPalette.value = lerp(uniforms.uPalette.value, accent.palette ? 1 : 0, k);
    }
    tone.w = still ? (accent ? 1 : 0) : lerp(tone.w, accent ? 1 : 0, 1 - Math.exp(-dt * 4.5));
    pointer.sx = lerp(pointer.sx, pointer.x, 1 - Math.exp(-dt * 3));
    pointer.sy = lerp(pointer.sy, pointer.y, 1 - Math.exp(-dt * 3));
    pointer.energy *= Math.exp(-dt * 1.6);
    if (!spin.dragging) {
      spin.yaw += spin.vy * dt;
      spin.pitch += spin.vp * dt;
      const drag = Math.exp(-dt * 2.2);
      spin.vy *= drag;
      spin.vp *= drag;
      spin.pitch *= Math.exp(-dt * 0.8);
    }
    focusMix = still ? (focused >= 0 ? 1 : 0) : lerp(focusMix, focused >= 0 ? 1 : 0, 1 - Math.exp(-dt * 3.4));
    if (focused >= 0) {
      if (focusMix < 0.02 || still) focusPoint.copy(bodies[focused].position);
      else focusPoint.lerp(bodies[focused].position, 1 - Math.exp(-dt * 5));
    }

    placeCamera(a, b, t);
    const usesRoute = a.form === FORM.ROUTE || b.form === FORM.ROUTE;
    if (usesRoute && !paused) uniforms.uRouteFrac.value = route.update(dt);
    uniforms.uRouteHead.value = route.head;
    if (a.form === FORM.TABLE || b.form === FORM.TABLE) elements.update(dt, still);

    const holeSize = (s) => (s.form === FORM.DISK ? 1 : s.form === FORM.ORBITS ? ORBIT_SCALE : 0);
    const size = lerp(holeSize(a), holeSize(b), ease(clamp(holeSize(b) > holeSize(a) ? t * 1.6 - 0.6 : t * 1.8, 0, 1)));
    hole.visible = ring.visible = size > 0.01;
    mirror.visible = size > 0.2 && !lite;
    hole.scale.setScalar(Math.max(0.001, SHADOW * size));
    ring.scale.setScalar(SHADOW * size * 8);
    ring.quaternion.copy(camera.quaternion);
    ring.material.uniforms.uStrength.value = size;
    lens.uHole.value.set(0, 0, 0).applyMatrix4(camera.matrixWorldInverse);
    // The lens only makes sense with the hole ahead. Up close to a body on the far side it sits behind the camera.
    const ahead = clamp((-lens.uHole.value.z - 0.5) / 5.5, 0, 1);
    lens.uLens.value = 0.86 * SHADOW * size * ahead * ahead * (3 - 2 * ahead);

    const centre = project(look.set(0, 0, 0), {});
    if (centre.depth > 0.1) final.uniforms.uShadow.value.set(centre.x / width, 1 - centre.y / height, (SHADOW * size * centre.scale) / height);
    else final.uniforms.uShadow.value.set(-9, -9, 0.001);

    updateBodies(paused ? 0 : dt);

    uniforms.uTime.value = clock;
    uniforms.uFrom.value = a.form;
    uniforms.uTo.value = b.form;
    uniforms.uMix.value = t;
    const idle = paused ? 0 : clock * 0.22;
    euler.set(clamp(spin.pitch * 0.9, -1.2, 1.2) + 0.12 - pointer.sy * 0.12, spin.yaw * 1.4 - 0.5 + Math.sin(idle * 2) * 0.32 + pointer.sx * 0.2, 0.04, "XYZ");
    uniforms.uToken.value.setFromEuler(euler);
    if (pointer.inside && castPointer()) uniforms.uPointer.value.lerp(hit, still ? 1 : 1 - Math.exp(-dt * 10));
    uniforms.uPower.value = still ? 0 : lerp(uniforms.uPower.value, pointer.inside ? 0.25 + Math.min(1, pointer.energy) : 0, 1 - Math.exp(-dt * 6));

    solve.uniforms.uEye.value.copy(camera.position);
    draw(solve, solved);
    renderer.setRenderTarget(main);
    renderer.clear();
    renderer.render(scene, camera);
    let source = main;
    mips.forEach((m, i) => {
      down.uniforms.tMap.value = source.texture;
      down.uniforms.uTexel.value.set(1 / source.width, 1 / source.height);
      down.uniforms.uFirst.value = i === 0 ? 1 : 0;
      draw(down, m);
      source = m;
    });
    for (let i = mips.length - 1; i > 0; i--) {
      up.uniforms.tMap.value = mips[i].texture;
      up.uniforms.uTexel.value.set(1 / mips[i].width, 1 / mips[i].height);
      draw(up, mips[i - 1]);
    }
    final.uniforms.tMap.value = main.texture;
    final.uniforms.tBloom.value = mips[0].texture;
    final.uniforms.uTime.value = paused ? 0 : clock % 10;
    final.uniforms.uShift.value = still ? 0 : Math.min(1, speed * 0.9);
    final.uniforms.uFade.value = ease(fade);
    draw(final, null);
    emit("frame", { stage, dt });
  }

  /* Trade resolution for frame rate, slowly, and only while animating. */
  function adapt(ms) {
    average = lerp(average, ms, 0.06);
    if (average > 23) { slowFrames++; fastFrames = 0; } else if (average < 17.4) { fastFrames++; slowFrames = 0; } else { slowFrames = fastFrames = 0; }
    if (slowFrames > 45 && scale > 0.62) { scale = Math.max(0.62, scale * 0.86); slowFrames = 0; average = 18; resize(); }
    if (slowFrames > 90 && !lite && average > 30) { // still struggling at the lowest resolution
      lite = true;
      main.samples = 0;
      main.dispose();
      slowFrames = 0;
    }
    if (fastFrames > 900 && scale < maxScale) { scale = Math.min(maxScale, scale * 1.08); fastFrames = 0; resize(); }
  }

  function loop(now) {
    raf = 0;
    const ms = last ? now - last : 16;
    last = now;
    if (ms < 200) adapt(ms);
    fade = Math.min(1, fade + Math.min(ms, 250) / 1100);
    render(Math.min(ms, 60) / 1000);
    if (running && !document.hidden) raf = requestAnimationFrame(loop);
  }

  function invalidate() {
    if (running || raf) return;
    raf = requestAnimationFrame((now) => { raf = 0; last = now; render(1 / 60); wake(); });
  }

  const wake = () => {
    if (document.hidden) { cancelAnimationFrame(raf); raf = 0; }
    else if (running && !raf) { last = 0; raf = requestAnimationFrame(loop); }
  };
  document.addEventListener("visibilitychange", wake);
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); document.documentElement.classList.remove("has-matter"); running = false; cancelAnimationFrame(raf); raf = 0; });
  canvas.addEventListener("webglcontextrestored", () => { document.documentElement.classList.add("has-matter"); running = !still; still ? invalidate() : wake(); });
  new ResizeObserver(resize).observe(canvas);

  const api = {
    route,
    elements,
    bodies,
    on(name, fn) { listeners[name].push(fn); return api; },
    start() {
      resize();
      if (still) { invalidate(); return api; }
      running = true;
      wake();
      return api;
    },
    setStage(value) { wanted = clamp(value, 0, stages.length - 1); if (still) { wanted = Math.round(wanted); } invalidate(); },
    get stage() { return stage; },
    get form() { return currentForm(); },
    get paused() { return paused; },
    get stats() { return { lite, ms: average, scale, count, width, height }; },
    setPaused(value) { paused = value; pointer.energy = 0; invalidate(); },
    movePointer(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      const x = ((clientX - rect.left) / rect.width) * 2 - 1;
      const y = 1 - ((clientY - rect.top) / rect.height) * 2;
      pointer.energy = Math.min(1.2, pointer.energy + Math.hypot(x - pointer.x, y - pointer.y) * 1.6);
      pointer.x = x;
      pointer.y = y;
      pointer.inside = true;
      invalidate();
    },
    leavePointer() { pointer.inside = false; invalidate(); },
    drag(dx, dy) {
      spin.dragging = true;
      const k = 3.4 / Math.max(420, Math.min(width, 1400));
      const token = currentForm() === FORM.TOKEN ? 1 : -1;
      spin.yaw += dx * k * token;
      spin.pitch = clamp(spin.pitch + dy * k * 0.7, -0.9, 0.9);
      spin.vy = lerp(spin.vy, dx * k * token * 60, 0.35);
      spin.vp = lerp(spin.vp, dy * k * 42, 0.35);
      invalidate();
    },
    release() { spin.dragging = false; },
    hopAtPointer() {
      if (currentForm() !== FORM.ROUTE || !castPointer()) return -1;
      if (Math.abs(hit.x) > ROUTE_W / 2 || Math.abs(hit.z) > ROUTE_D / 2) return -1;
      return clamp(Math.floor(((ROUTE_D / 2 - hit.z) / ROUTE_D) * HOPS), 0, HOPS - 1);
    },
    elementAtPointer() {
      return currentForm() === FORM.TABLE && castPointer() ? elements.at(hit.x, hit.z) : -1;
    },
    heat(temperature) { elements.heat(temperature); invalidate(); },
    /* Recolour the disk without breaking its shape. Pass a colour, "palette", or null. */
    setAccent(value) {
      accent = value ? { color: new T.Color(value === "palette" ? "#ffffff" : value), palette: value === "palette" } : null;
      invalidate();
    },
    setHover(index) { listExternal = index >= 0; hovered = index; invalidate(); },
    get hovered() { return hovered; },
    focus(index) { focused = index; invalidate(); },
    get focused() { return focused; },
    setActive(test) { bodies.forEach((b, i) => { b.active = test(i) ? 1 : 0.05; }); invalidate(); },
    project,
    renderOnce: () => render(1 / 60),
  };
  return api;
}
