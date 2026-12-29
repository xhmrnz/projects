/*
 * plant.js: a simulated lettuce for TilikTunas. Leaves open one at a time around the golden angle.
 * The canopy area is measured the way the app does it: count what covers the ground, seen from
 * above, and scale it with a 5 cm ArUco marker.
 */
import * as T from "../vendor/three.min.js";

export const LEAVES = 24;
export const LAST_DAY = 42;
export const SOIL = -0.14;

const GOLDEN = 2.399963;
const MARKER = 1.3; // side of the black square, 5 cm
const CM = 5 / MARKER;
const MARKER_AT = [2.55, 0.62, 1.45];
const ID0 = ["1011", "0101", "0011", "0010"]; // DICT_4X4_50, marker 0

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); };

const adultLength = (age) => mix(2.35, 0.95, age);

/* Azimuth, how far it leans out, length, how far it has opened. */
function leaf(i, day) {
  const age = i / LEAVES;
  const time = day / LAST_DAY - age * 0.7;
  const open = smooth(time / 0.34), grown = smooth((time + 0.06) / 0.98);
  return [i * GOLDEN, mix(0.35, mix(1.42, 0.3, age), open), adultLength(age) * (0.16 + 0.9 * grown) * smooth(open * 12), open];
}

/* Half the width of a leaf at u, from stalk to tip, as a share of its length. Same curve in shaders.js. */
const halfWidth = (u) => 0.46 * (0.15 + 0.85 * smooth(u / 0.6)) * Math.sqrt(1 - 0.9 * u ** 6);

export class Plant {
  constructor() {
    this.data = new Float32Array(LEAVES * 4);
    this.texture = new T.DataTexture(this.data, LEAVES, 1, T.RGBAFormat, T.FloatType);
    this.texture.minFilter = this.texture.magFilter = T.NearestFilter;
    this.shown = this.day = 24;
    this.update(1, true);
  }

  grow(day) { this.day = day; }

  update(dt, instant) {
    this.shown = instant ? this.day : mix(this.shown, this.day, 1 - Math.exp(-dt * 7));
    for (let i = 0; i < LEAVES; i++) this.data.set(leaf(i, this.shown), i * 4);
    this.texture.needsUpdate = true;
  }

  measure() {
    const cells = 90, span = 5.4, seen = new Uint8Array(cells * cells);
    let leaves = 0, covered = 0;
    for (let i = 0; i < LEAVES; i++) {
      const [turn, lean, length, open] = leaf(i, this.day);
      if (open < 0.04) continue;
      leaves++;
      const c = Math.cos(turn), s = Math.sin(turn);
      for (let k = 0; k <= 44; k++) {
        const u = k / 44;
        const reach = (length * (Math.cos(lean * 0.55) - Math.cos(lean * (0.55 + 0.75 * u)))) / (lean * 0.75);
        const half = halfWidth(u) * length;
        for (let v = -1; v <= 1; v += 0.08) {
          const x = Math.floor(((c * reach - s * v * half) / span + 0.5) * cells);
          const z = Math.floor(((s * reach + c * v * half) / span + 0.5) * cells);
          const at = z * cells + x;
          if (!seen[at]) { seen[at] = 1; covered++; }
        }
      }
    }
    return { leaves, area: covered * ((span / cells) * CM) ** 2 };
  }
}

/* xyz: u, v and step along a leaf (w: its index), or a fixed place (w: -1 pot, -2 soil, -3 white, -4 black, -6 dust). */
export function plantTargets(count, cols, rows, random) {
  const list = [];
  const cell = 0.07 * Math.sqrt(41472 / count);
  const add = (x, y, z, kind) => list.push([x, y, z, kind, x]);

  const wall = 0.86;
  for (let y = 0; y < wall; y += cell) {
    const r = 0.84 + 0.2 * (y / wall) + (y > wall - 0.16 ? 0.05 : 0);
    const n = Math.round((Math.PI * 2 * r) / cell);
    for (let i = 0; i < n; i++) add(Math.cos((i / n) * Math.PI * 2) * r, y - 0.95, Math.sin((i / n) * Math.PI * 2) * r, -1);
  }
  for (let x = -1; x <= 1; x += cell) {
    for (let z = -1; z <= 1; z += cell) if (Math.hypot(x, z) < 0.98) add(x, SOIL + (random() - 0.5) * 0.06, z, -2);
  }

  // The marker stands at canopy height: the app measures in the plane of the reference.
  const unit = MARKER / 6, fine = Math.max(2, Math.round(unit / cell)), [mx, my, mz] = MARKER_AT;
  for (let i = 0; i < 8 * fine; i++) {
    for (let j = 0; j < 8 * fine; j++) {
      const a = Math.floor(i / fine), b = Math.floor(j / fine);
      const margin = a === 0 || b === 0 || a === 7 || b === 7;
      const white = margin || (a > 1 && a < 6 && b > 1 && b < 6 && ID0[b - 2][a - 2] === "1");
      add(mx + ((i + 0.5) / fine - 4) * unit, my, mz + ((j + 0.5) / fine - 4) * unit, white ? -3 : -4);
    }
  }
  for (let y = -0.95; y < my - 0.05; y += cell * 0.8) {
    for (const [dx, dz] of [[0, 0], [cell * 0.7, 0], [0, cell * 0.7], [cell * 0.7, cell * 0.7]]) add(mx + dx, y, mz + dz, -1);
  }

  const weights = Array.from({ length: LEAVES }, (_, i) => adultLength(i / LEAVES) ** 2);
  const total = weights.reduce((a, b) => a + b, 0);
  const forLeaves = count * 0.985 - list.length;
  weights.forEach((weight, i) => {
    const across = Math.floor(Math.sqrt(((weight / total) * forLeaves) / 1.1)), along = Math.floor(across * 1.1);
    const reach = Math.cos(i * GOLDEN) * adultLength(i / LEAVES);
    for (let a = 0; a < along; a++) {
      for (let b = 0; b < across; b++) {
        const u = (a + 0.5) / along;
        list.push([u, ((b + 0.5) / across) * 2 - 1, 1 / along, i, u * reach]);
      }
    }
  });
  while (list.length < count) {
    const a = random() * Math.PI * 2, r = 1.2 + random() * 3;
    add(Math.cos(a) * r, random() * 3.4 - 0.4, Math.sin(a) * r, -6);
  }
  return { out: inColumns(list, cols, rows), cell, markerCell: unit / fine };
}

/* Left to right, column by column, so neighbouring forms fold into each other. The last number decides. */
export function inColumns(list, cols, rows) {
  const out = new Float32Array(cols * rows * 4);
  list.sort((a, b) => a[4] - b[4]);
  for (let k = 0; k < cols * rows; k++) out.set(list[k].slice(0, 4), ((k % rows) * cols + Math.floor(k / rows)) * 4);
  return out;
}
