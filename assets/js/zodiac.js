/*
 * zodiac.js: the wheel of Zodicub. Twelve enamel plates carry the real constellations, and the sign at the
 * front sends its animal to the middle. The animals are the models of the app, cut into blocks by
 * scripts/blocks.mjs in xhmrnz/zodicub. Stars: d3-celestial, see assets/data/zodicub.
 */
import * as T from "../vendor/three.min.js";
import { inColumns } from "./plant.js";

const TAU = Math.PI * 2;
const STEP = TAU / 12;
const R = 4.25; // centre of the plates
const PLATE = 0.93;
const INNER = 3.12;
const OUTER = 5.4;
const PLINTH = 2.72;
const TOP = 0.42; // of the plinth
const SLOTS = [19800, 7000]; // blocks kept for an animal, as in blocks.mjs
const SWAP = 1.7; // seconds from one animal to the next

/* x, y and magnitude per star. Dates shift by a day from year to year. */
export const SIGNS = [
  { file: "aries", name: "Aries", dates: "Mar 21 to Apr 19", element: "fire",
    stars: [[-1,0.64,3.6],[0.49,-0.0,2.0],[0.95,-0.41,2.6],[1,-0.64,3.9]],
    lines: [[0,1],[1,2],[2,3]] },
  { file: "taurus", name: "Taurus", dates: "Apr 20 to May 20", element: "earth",
    stars: [[-1,0.45,3.0],[-0.08,0.09,0.9],[0.03,0.05,3.4],[0.15,0.03,3.6],[0.11,0.15,3.8],[0.03,0.25,3.5],[-0.78,0.91,1.6],[0.44,-0.16,3.4],[0.96,-0.31,3.7],[0.41,-0.56,3.9],[1,-0.36,3.6],[0.83,-0.91,4.3]],
    lines: [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[3,7],[7,8],[8,9],[8,10],[10,11]] },
  { file: "gemini", name: "Gemini", dates: "May 21 to Jun 20", element: "air",
    stars: [[1,0.04,3.3],[0.81,0.03,2.9],[0.33,0.26,3.1],[-0.26,0.75,4.4],[-0.74,0.94,1.6],[-1,0.57,1.2],[-0.8,0.45,4.1],[-0.47,-0.05,3.5],[-0.11,-0.19,4.0],[0.51,-0.59,1.9],[0.34,-0.94,3.4],[-0.44,-0.58,3.6]],
    lines: [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,7],[7,8],[8,9],[9,10],[7,11]] },
  { file: "cancer", name: "Cancer", dates: "Jun 21 to Jul 22", element: "water",
    stars: [[-0.53,-0.73,4.3],[-0.18,-0.09,3.9],[-0.15,0.25,4.7],[-0.22,1,4.0],[0.53,-1,3.5]],
    lines: [[0,1],[1,2],[2,3],[1,4]] },
  { file: "leo", name: "Leo", dates: "Jul 23 to Aug 22", element: "fire",
    stars: [[0.68,-0.48,1.4],[0.68,-0.15,3.5],[0.48,0.04,2.0],[-0.38,0.11,2.6],[-1,-0.25,2.1],[-0.4,-0.23,3.3],[0.52,0.28,3.4],[0.88,0.48,3.9],[1,0.34,3.0]],
    lines: [[0,1],[1,2],[2,3],[3,4],[4,5],[5,0],[2,6],[6,7],[7,8]] },
  { file: "virgo", name: "Virgo", dates: "Aug 23 to Sep 22", element: "earth",
    stars: [[1,0.3,4.0],[0.94,0.08,3.6],[0.6,-0.03,3.9],[0.36,-0.06,2.7],[0.06,-0.23,4.4],[-0.1,-0.47,1.0],[-0.65,-0.26,4.1],[-0.96,-0.25,3.9],[0.14,0.47,2.9],[0.21,0.15,3.4],[-0.2,-0.02,3.4],[-0.49,0.07,4.2],[-1,0.09,3.7]],
    lines: [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,7],[8,9],[9,3],[4,10],[10,11],[11,12]] },
  { file: "libra", name: "Libra", dates: "Sep 23 to Oct 22", element: "air",
    stars: [[0.21,-0.56,3.2],[0.54,0.33,2.8],[-0.07,1,2.6],[-0.51,0.46,3.9],[-0.51,-0.84,3.6],[-0.54,-1,3.7]],
    lines: [[0,1],[1,2],[2,3],[3,4],[4,5],[1,3]] },
  { file: "scorpio", name: "Scorpio", dates: "Oct 23 to Nov 21", element: "water",
    stars: [[0.95,0.43,2.9],[0.96,0.74,2.3],[0.88,1,2.6],[0.53,0.51,2.9],[0.36,0.45,1.1],[0.24,0.3,2.8],[-0.03,-0.21,2.3],[-0.05,-0.52,3],[-0.09,-0.89,3.6],[-0.36,-0.98,3.3],[-0.76,-1,1.9],[-0.96,-0.78,3.0],[-0.89,-0.67,2.4],[-0.76,-0.49,1.6]],
    lines: [[0,1],[1,2],[1,3],[3,4],[4,5],[5,6],[6,7],[7,8],[8,9],[9,10],[10,11],[11,12],[12,13]] },
  { file: "sagitarius", name: "Sagittarius", dates: "Nov 22 to Dec 21", element: "fire",
    stars: [[0.62,-0.48,3.1],[0.54,-0.3,1.8],[0.61,0.01,2.7],[0.53,0.33,2.8],[0.78,0.61,3.8],[-0.27,-1,4.0],[-0.3,-0.72,4.0],[-0.01,0.04,2.6],[0.25,0.23,3.2],[-0.71,-0.85,4.1],[-0.83,-0.39,4.4],[-0.84,0.24,4.7],[-0.54,0.36,4.6],[-0.37,0.4,5.0],[-0.21,0.35,4.9],[0.1,0.28,2.0],[0.84,-0.06,3.0],[-0.08,0.19,3.3],[-0.04,0.6,3.8],[-0.13,0.65,2.9],[-0.26,0.79,4.9],[-0.33,0.86,3.9],[-0.33,1,4.5],[0.07,0.64,3.5],[0.12,0.53,4.9]],
    lines: [[0,1],[1,2],[2,3],[3,4],[5,6],[6,7],[7,8],[8,3],[9,10],[10,11],[11,12],[12,13],[13,14],[14,15],[15,8],[8,2],[2,16],[16,1],[1,7],[7,17],[17,15],[15,18],[18,19],[19,20],[20,21],[21,22],[18,23],[23,24],[24,15]] },
  { file: "capricorn", name: "Capricorn", dates: "Dec 22 to Jan 19", element: "earth",
    stars: [[1,0.65,4.3],[0.91,0.44,3.0],[0.72,0.17,4.8],[0.33,-0.5,4.1],[0.21,-0.65,4.1],[-0.52,-0.25,3.8],[-1,0.31,2.9],[-0.84,0.27,3.7],[-0.44,0.27,4.3],[-0.09,0.24,4.1]],
    lines: [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,7],[7,8],[8,9],[9,0]] },
  { file: "aquarius", name: "Aquarius", dates: "Jan 20 to Feb 18", element: "air",
    stars: [[1,-0.01,3.8],[0.94,0.02,4.7],[0.47,0.2,2.9],[0.08,0.44,3.0],[-0.1,0.4,3.9],[-0.18,0.46,3.6],[-0.26,0.45,4.0],[-0.45,0.11,3.7],[-0.73,0.03,4.4],[-0.62,-0.52,3.7],[0.07,-0.17,4.3],[-0.05,0.11,4.2],[-0.14,0.52,4.8],[-0.77,-0.48,4.0],[-1,-0.39,4.8]],
    lines: [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,7],[7,8],[8,9],[2,10],[3,11],[5,12],[13,8],[8,14]] },
  { file: "pisces", name: "Pisces", dates: "Feb 19 to Mar 20", element: "water",
    stars: [[-0.42,0.38,4.7],[-0.39,0.64,4.5],[-0.47,0.51,4.7],[-0.4,0.22,4.7],[-0.62,-0.02,3.6],[-0.79,-0.28,4.3],[-1,-0.57,3.8],[-0.9,-0.55,4.6],[-0.75,-0.45,4.5],[-0.62,-0.42,4.8],[-0.44,-0.37,5.2],[-0.32,-0.35,4.3],[-0.17,-0.37,4.4],[0.35,-0.4,4.0],[0.57,-0.45,4.1],[0.7,-0.41,4.3],[0.79,-0.45,5.0],[0.84,-0.54,3.7],[0.73,-0.64,5.0],[0.55,-0.61,4.5],[0.5,-0.54,5.0],[1,-0.52,4.5]],
    lines: [[0,1],[1,2],[2,0],[0,3],[3,4],[4,5],[5,6],[6,7],[7,8],[8,9],[9,10],[10,11],[11,12],[12,13],[13,14],[14,15],[15,16],[16,17],[17,18],[18,19],[19,20],[20,14],[17,21]] },
];

/* Where the Sun is today, good to about 0.01 degrees. */
export function signOfToday(now = Date.now()) {
  const days = now / 864e5 - 10957.5, rad = Math.PI / 180;
  const g = (357.528 + 0.9856003 * days) * rad;
  const longitude = 280.46 + 0.9856474 * days + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g);
  return Math.floor((((longitude % 360) + 360) % 360) / 30);
}

/* See blocks.mjs for the layout of the file. */
function readBlocks(buffer) {
  const view = new DataView(buffer), bytes = new Uint8Array(buffer);
  const count = view.getUint16(0, true), colors = bytes[2], nx = bytes[3], nz = bytes[4], cell = view.getFloat32(5, true);
  let at = 9 + colors * 4, id = 0;
  const list = [];
  for (let i = 0; i < count; i++) {
    for (let shift = 0, more = true; more; shift += 7) { const b = bytes[at++]; id += (b & 127) << shift; more = b > 127; }
    const c = 9 + bytes[at++] * 4;
    const ink = (bytes[c] >> 1) * 131072 + (bytes[c + 1] >> 1) * 1024 + (bytes[c + 2] >> 1) * 8 + (bytes[c + 3] >> 5); // 7 + 7 + 7 + 3 bits
    list.push([(id % nx + 0.5) * cell, (Math.floor(id / nx / nz) - 0.5) * cell, (Math.floor(id / nx) % nz + 0.5) * cell, ink]);
  }
  const middle = (k) => { let lo = 1e9, hi = -1e9; for (const b of list) { lo = Math.min(lo, b[k]); hi = Math.max(hi, b[k]); } return (lo + hi) / 2; };
  const mx = middle(0), mz = middle(2);
  for (const b of list) { b[0] -= mx; b[1] += TOP; b[2] -= mz; }
  return { cell, list: list.sort((a, b) => a[0] - b[0]) };
}

export class Zodiac {
  constructor({ cols, rows, slots, small, still }) {
    const count = cols * rows;
    Object.assign(this, { slots, small, still, count });
    this.today = signOfToday();
    this.sign = this.today; // at the front
    this.shown = -1; // standing in the middle
    this.angle = this.goal = -this.sign * STEP;
    const texture = () => {
      const t = new T.DataTexture(new Float32Array(count * 4).fill(-1), cols, rows, T.RGBAFormat, T.FloatType);
      t.minFilter = t.magFilter = T.NearestFilter;
      t.needsUpdate = true;
      return t;
    };
    this.from = { texture: texture(), cell: 0.05 };
    this.to = { texture: texture(), cell: 0.05 };
    this.mix = 1;
    this.hop = 0; // seconds left in the air
    this.files = new Map();
  }

  load(sign) {
    if (!this.files.has(sign)) {
      this.files.set(sign, fetch(new URL(`../data/zodicub/${SIGNS[sign].file}${this.small ? "-s" : ""}.bin`, import.meta.url))
        .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); })
        .then(readBlocks)
        .catch(() => { this.files.delete(sign); return null; }));
    }
    return this.files.get(sign);
  }

  /* Turns the wheel the short way round and calls the animal. Resolves once it may be drawn. */
  async choose(sign) {
    this.sign = (sign + 12) % 12;
    const turn = -this.sign * STEP - this.goal;
    this.goal += turn - TAU * Math.round(turn / TAU);
    if (this.still) this.angle = this.goal;
    const wanted = this.sign, blocks = await this.load(wanted);
    if (blocks && wanted === this.sign) this.waiting = { sign: wanted, blocks };
    if (this.still) this.update(1, true);
    this.load((wanted + 1) % 12); // the likely next one
  }

  place({ sign, blocks }) {
    [this.from, this.to] = [this.to, this.from];
    const { data } = this.to.texture.image, { list } = blocks, { slots } = this;
    for (let k = 0; k < slots.length; k++) {
      const i = Math.floor((k * list.length) / slots.length), spare = k > 0 && i === Math.floor(((k - 1) * list.length) / slots.length);
      const b = list[i];
      data[slots[k]] = b[0]; data[slots[k] + 1] = b[1]; data[slots[k] + 2] = b[2];
      data[slots[k] + 3] = spare ? -1 : b[3]; // fewer blocks than places: the rest stay out of sight
    }
    this.to.cell = blocks.cell;
    this.to.texture.needsUpdate = true;
    this.shown = sign;
    this.mix = 0;
  }

  jump() { if (!this.still && this.hop <= 0) this.hop = 0.85; }

  update(dt, instant) {
    if (this.waiting && (this.mix >= 1 || instant)) {
      const next = this.waiting;
      this.waiting = null;
      if (next.sign !== this.shown) this.place(next);
    }
    this.mix = instant ? 1 : Math.min(1, this.mix + dt / SWAP);
    this.angle = instant ? this.goal : this.angle + (this.goal - this.angle) * (1 - Math.exp(-dt * 3.2));
    this.hop = Math.max(0, this.hop - dt);
  }

  /* Crouch, two hops, land. Height and squash. */
  get bounce() {
    if (this.hop <= 0) return [0, 1];
    const t = 1 - this.hop / 0.85, leap = Math.abs(Math.sin(t * TAU)) * (t < 0.5 ? 1 : 0.45);
    return [leap * 0.55, 1 - 0.1 * Math.abs(Math.cos(t * TAU)) * Math.sin(Math.PI * Math.min(1, t * 1.02))];
  }

  /* The plate under a point on the wheel, or -1. */
  at(x, z) {
    const a = Math.atan2(x, z) - this.angle, sign = ((Math.round(a / STEP) % 12) + 12) % 12;
    const mid = sign * STEP + this.angle;
    return Math.hypot(x - Math.sin(mid) * R, z - Math.cos(mid) * R) < PLATE + 0.1 ? sign : -1;
  }
}

/* w: 0..11 plate, 20 + sign star (y is its size), 40 + sign line, 60 gold, 61 rail, 62 plinth, 63 its top, 64 floor, 70 dust, 100 animal. */
export function zodiacTargets(count, cols, rows, random) {
  const slots = SLOTS.find((n) => n < count * 0.6);
  let cell = Math.sqrt(66 / (count - slots)), list;
  for (let attempt = 0; attempt < 24; attempt++, cell *= 1.03) {
    list = [];
    const add = (x, y, z, kind) => list.push([x, y, z, kind, x]);
    const circle = (r, y, kind, gap = 1) => { const n = Math.round((TAU * r) / cell / gap); for (let i = 0; i < n; i++) add(Math.sin((i / n) * TAU) * r, y, Math.cos((i / n) * TAU) * r, kind); };
    for (let s = 0; s < 12; s++) {
      const a = s * STEP, sin = Math.sin(a), cos = Math.cos(a);
      const put = (u, v, y, kind) => add(sin * (R - v) + cos * u, y, cos * (R - v) - sin * u, kind); // u along the wheel, v towards its middle
      const half = Math.floor(PLATE / cell);
      for (let i = -half; i <= half; i++) for (let j = -half; j <= half; j++) if (Math.hypot(i, j) * cell < PLATE - cell * 0.4) put(i * cell, j * cell, 0, s);
      const n = Math.round((TAU * PLATE) / cell);
      for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) put(Math.cos((i / n) * TAU) * (PLATE + 0.02), Math.sin((i / n) * TAU) * (PLATE + 0.02), 0.04 + k * cell * 0.6, 60);
      const { stars, lines } = SIGNS[s], fit = (PLATE * 0.74) / Math.max(...stars.map(([x, y]) => Math.hypot(x, y)));
      for (const [x, y, magnitude] of stars) put(x * fit, y * fit, 0.135 - 0.019 * Math.min(4.6, magnitude), 20 + s);
      for (const [p, q] of lines) {
        const [ax, ay] = stars[p], [bx, by] = stars[q], steps = Math.max(2, Math.round((Math.hypot(ax - bx, ay - by) * fit) / 0.034));
        for (let i = 1; i < steps; i++) put((ax + ((bx - ax) * i) / steps) * fit, (ay + ((by - ay) * i) / steps) * fit, 0, 40 + s);
      }
    }
    for (const r of [OUTER, INNER]) for (let k = 0; k < 2; k++) for (let y = 0; y < 2; y++) circle(r + k * cell * 0.9, 0.02 + y * cell * 0.9, 61);
    for (let r = INNER + cell * 2; r < OUTER - cell * 0.5; r += cell) {
      const n = Math.round((TAU * r) / cell);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU, mid = Math.round(a / STEP) * STEP, x = Math.sin(a) * r, z = Math.cos(a) * r;
        if (Math.hypot(x - Math.sin(mid) * R, z - Math.cos(mid) * R) > PLATE + cell * 0.8) add(x, -0.05, z, 64);
      }
    }
    for (let y = -0.05; y < TOP - cell * 0.5; y += cell) circle(PLINTH, y, y > TOP - cell * 1.6 ? 61 : 62);
    for (let r = cell / 2; r < PLINTH - cell * 0.4; r += cell) circle(r, TOP - cell / 2, 63);
    if (list.length + slots <= count * 0.985) break;
  }
  for (let i = 0; i < slots; i++) list.push([0, 0, 0, 100, ((i + 0.5) / slots - 0.5) * 4.4]);
  while (list.length < count) { const x = (random() - 0.5) * 14; list.push([x, random() * 5, (random() - 0.5) * 11, 70, x]); }
  const out = inColumns(list, cols, rows), places = [];
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) { const k = (r * cols + c) * 4; if (out[k + 3] === 100) places.push(k); } // left to right
  return { out, cell, slots: places };
}
