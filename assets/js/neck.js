/*
 * neck.js: the guitar neck of Strumdante. It shows a chord and waits: only strums move it on.
 * Chord shapes, finger colours and strums per chord are the ones the app uses.
 */
import * as T from "../vendor/three.min.js";
import { inColumns } from "./plant.js";

export const NUT = -5.8;
export const END = 9.6;
export const BOARD = 1.72; // half its width
const SCALE = 26;
const GAP = 0.56;
const STRUMS = 4;

const fretX = (n) => NUT + SCALE * (1 - 2 ** (-n / 12));
const stringZ = (s) => (2.5 - s) * GAP;
const pressX = (f) => fretX(f) - 0.4 * (fretX(f) - fretX(f - 1));
const POSTS = [-6.9, -7.75, -8.6, -8.6, -7.75, -6.9];

export const STRINGS = ["Low E", "A", "D", "G", "B", "High E"];
const x = null;
/* Fret per string, then [finger, fret, string, last string]. */
const CHORDS = {
  Am: { frets: [x, 0, 2, 2, 1, 0], fingers: [[1, 1, 4], [2, 2, 2], [3, 2, 3]] },
  F: { frets: [x, x, 3, 2, 1, 1], fingers: [[1, 1, 4, 5], [2, 2, 3], [3, 3, 2]] },
  C: { frets: [x, 3, 2, 0, 1, 0], fingers: [[1, 1, 4], [2, 2, 2], [3, 3, 1]] },
  G: { frets: [3, 2, 0, 0, 0, 3], fingers: [[1, 2, 1], [2, 3, 0], [3, 3, 5]] },
};
const SEQUENCE = ["Am", "F", "C", "G"];

export class Neck {
  constructor() {
    this.fingers = [0, 1, 2].map(() => new T.Vector4()); // place, how firmly it presses, half its reach
    this.strings = STRINGS.map(() => new T.Vector4(0, NUT, 0, 0)); // swing, where it is held, muted
    this.goal = this.fingers.map(() => new T.Vector4());
    this.place = 0;
    this.strums = 0;
    this.beat = 0; // light on the fingers after a strum
    this.wait = 0;
    this.plucks = [];
    this.show();
    this.update(1, true);
  }

  get chord() { return SEQUENCE[this.place % SEQUENCE.length]; }
  get next() { return SEQUENCE[(this.place + 1) % SEQUENCE.length]; }
  get target() { return STRUMS; }

  show() {
    const { frets, fingers } = CHORDS[this.chord];
    for (const [finger, fret, from, to = from] of fingers) {
      this.goal[finger - 1].set(pressX(fret), (stringZ(from) + stringZ(to)) / 2, 1, Math.abs(stringZ(from) - stringZ(to)) / 2);
    }
    frets.forEach((fret, s) => {
      this.strings[s].y = fret ? fretX(fret) : NUT;
      this.strings[s].z = fret === null ? 1 : 0;
    });
  }

  strum(still) {
    if (this.wait > 0) return;
    this.strums++;
    this.beat = 1;
    this.strings.forEach((string, s) => { if (!string.z) this.plucks.push({ s, in: s * 0.016, by: 1 }); });
    if (this.strums >= STRUMS) this.wait = still ? 1e-6 : 0.45; // let the last one ring before the fingers move
  }

  pluck(s) { this.plucks.push({ s, in: 0, by: this.strings[s].z ? 0.15 : 0.7 }); }

  update(dt, instant) {
    if (this.wait > 0 && (this.wait -= dt) <= 0) {
      this.wait = 0;
      this.strums = 0;
      this.place++;
      this.show();
    }
    this.plucks = this.plucks.filter((p) => {
      p.in -= dt;
      if (p.in <= 0) this.strings[p.s].x = Math.max(this.strings[p.s].x, p.by);
      return p.in > 0;
    });
    for (const string of this.strings) string.x = instant ? 0 : string.x * Math.exp(-dt * (string.z ? 12 : 2.1));
    this.beat = instant ? 0 : this.beat * Math.exp(-dt * 4.5);
    this.fingers.forEach((finger, i) => {
      const goal = this.goal[i];
      const far = Math.hypot(goal.x - finger.x, goal.y - finger.y);
      finger.lerp(goal, instant ? 1 : 1 - Math.exp(-dt * 9));
      if (!instant) finger.z = 1 - Math.min(1, far * 1.4); // lifts while it travels
    });
  }

  /* The string under a point on the board, and what holds it. */
  at(px, pz) {
    if (px < NUT - 1 || px > END || Math.abs(pz) > BOARD) return null;
    const string = Math.min(5, Math.max(0, Math.round(2.5 - pz / GAP)));
    const { frets, fingers } = CHORDS[this.chord];
    const held = fingers.find(([, , from, to = from]) => string >= from && string <= to && frets[string]);
    const how = frets[string] === null ? "not played" : held ? `fret ${frets[string]}, finger ${held[0]}` : "open";
    return { string, name: `${STRINGS[string]} string`, how };
  }
}

/* w: 0 board, 1 fret, 2 ivory, 3 head, 4 edge, 5 post, 10 + string, 20 + finger (xyz inside it), 30 dust. */
export function neckTargets(count, cols, rows, random) {
  let cell = Math.sqrt(86 / count), list;
  const dots = [[3, 0], [5, 0], [7, 0], [9, 0], [12, -0.8], [12, 0.8]].map(([f, z]) => [(fretX(f) + fretX(f - 1)) / 2, z]);
  for (let attempt = 0; attempt < 12; attempt++, cell *= 1.04) {
    list = [];
    const add = (px, y, z, kind, order = px) => list.push([px, y, z, kind, order]);
    for (let px = NUT; px < END; px += cell) {
      for (let z = -BOARD + cell / 2; z < BOARD; z += cell) add(px, 0, z, dots.some(([dx, dz]) => Math.hypot(px - dx, z - dz) < 0.17) ? 2 : 0);
      for (let y = 1; y * cell < 0.46; y++) add(px, -y * cell, BOARD - cell / 2, 4);
    }
    for (let n = 1; fretX(n) < END; n++) {
      for (let z = -BOARD; z <= BOARD; z += cell) { add(fretX(n), 0.05, z, 1); add(fretX(n) + cell * 0.6, 0.04, z, 1); }
    }
    for (let z = -BOARD; z <= BOARD; z += cell) for (let k = 0; k < 3; k++) add(NUT - k * cell * 0.8, 0.08, z, 2);
    for (let px = NUT - 0.16; px > -9.5; px -= cell) {
      const half = BOARD - 0.1 + 0.42 * Math.min(1, (NUT - 0.16 - px) / 0.7) - (px < -9.2 ? (-9.2 - px) * 1.2 : 0);
      for (let z = -half; z < half; z += cell) add(px, -0.12, z, 3);
      for (let y = 1; y * cell < 0.34; y++) add(px, -0.12 - y * cell, half, 4);
    }
    const seg = cell * 1.5;
    POSTS.forEach((post, s) => {
      for (let px = post; px < END; px += seg) add(px, 0.17, stringZ(s), 10 + s);
      for (let a = 0; a < 10; a++) for (let y = 0; y < 4; y++) add(post + Math.cos(a * 0.628) * 0.09, -0.06 + y * 0.09, stringZ(s) + Math.sin(a * 0.628) * 0.09, 5);
    });
    for (let f = 0; f < 3; f++) {
      const r = 0.27, d = cell * 0.9;
      for (let a = -r; a <= r; a += d) for (let b = -r; b <= r; b += d) for (let y = 0; y < 0.22; y += d) {
        if (Math.hypot(a, b) <= r) add(a, y, b, 20 + f, pressX(f + 1));
      }
    }
    if (list.length <= count * 0.985) break;
  }
  while (list.length < count) list.push([-9 + random() * 19, 0.6 + random() * 2.6, (random() - 0.5) * 7, 30, -9 + random() * 19]);
  return { out: inColumns(list, cols, rows), cell };
}
