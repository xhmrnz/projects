import { createMatter, layoutBodies, FORM, HOPS } from "./matter.js";
import { SIGNS } from "./zodiac.js";
import { ELEMENTS } from "./elements.js";
import { loadRepositories, prefersStill, wirePointer, wireMotion, showTag } from "./shared.js";

const $ = (id) => document.getElementById(id);
const still = prefersStill();
const acts = [...document.querySelectorAll("[data-act]")];
const stretch = [...document.querySelectorAll("[data-stretch]")].map((el) => ({ el, act: acts.indexOf(el.closest("[data-act]")), last: -1 }));
const tag = $("tag");

const STAGES = [
  {
    form: FORM.DISK, tint: [0.011, 0.003, 0.0006],
    frame: { distance: 24, pitch: 0.125, yaw: -0.35, roll: 0.16, shiftX: 0.36, shiftY: 0.2, fit: 0.25 },
    portrait: { distance: 34, shiftX: 0.12, shiftY: 0.3, fit: 0 },
  },
  {
    form: FORM.ROUTE, tint: [0.001, 0.007, 0.026],
    frame: { distance: 22, pitch: 0.34, yaw: 0.42, y: 0.4, shiftX: 0.2, shiftY: -0.36, fit: 0.2, reach: 0.4 },
    portrait: { distance: 27, pitch: 0.5, yaw: -0.5, shiftX: 0.1, shiftY: -0.42, fit: 0 },
  },
  {
    form: FORM.PLANT, tint: [0.004, 0.014, 0.002],
    frame: { distance: 13.5, pitch: 0.5, yaw: -0.3, y: 0.75, shiftX: 0.16, shiftY: -0.12, fit: 0.35, reach: 0.8 },
    portrait: { distance: 25.5, pitch: 0.55, yaw: 0, x: 0.65, shiftX: 0, shiftY: -0.16, fit: 0 },
  },
  {
    form: FORM.TABLE, tint: [0.001, 0.016, 0.014],
    frame: { distance: 26, pitch: 0.74, yaw: 0.1, shiftX: 0.1, shiftY: -0.4, fit: 0.45, reach: 0.4 },
    portrait: { distance: 66, pitch: 0.95, yaw: -0.1, shiftX: 0, shiftY: -0.3, fit: 0 },
  },
  {
    form: FORM.NECK, tint: [0.02, 0.008, 0.001],
    frame: { distance: 19, pitch: 0.82, yaw: 0.1, x: -0.6, shiftX: 0, shiftY: -0.46, fit: 0.3, reach: 0.35 },
    portrait: { distance: 27, pitch: 0.95, yaw: 0, x: -3.7, shiftX: 0, shiftY: -0.3, fit: 0 },
  },
  {
    form: FORM.ZODIAC, tint: [0.016, 0.003, 0.012],
    frame: { distance: 24.5, pitch: 0.5, yaw: 0, y: 1.1, shiftX: 0.12, shiftY: -0.27, fit: 0.35, reach: 0.5 },
    portrait: { distance: 44, pitch: 0.6, yaw: 0, shiftX: 0, shiftY: -0.24, fit: 0 },
  },
  {
    form: FORM.ORBITS, tint: [0.016, 0.005, 0.001],
    frame: { distance: 34, pitch: 0.42, yaw: 0.4, roll: -0.08, shiftX: 0.44, shiftY: 0.04, fit: 0.2 },
    portrait: { distance: 58, pitch: 0.6, shiftX: 0, shiftY: 0.24, fit: 0 },
  },
];

const repositories = await loadRepositories().catch(() => []);
if (repositories.length) $("repo-count").textContent = repositories.length;

const matter = createMatter({ canvas: $("matter"), stages: STAGES, bodies: layoutBodies(repositories), still });

if (matter) {
  window.matter = matter;
  document.documentElement.classList.add("has-matter");
  for (const id of ["readout", "growth", "heat", "chords", "signs"]) $(id).hidden = false;

  const readScroll = () => {
    const vh = innerHeight;
    let stage = 0;
    for (let i = 1; i < acts.length; i++) {
      const top = acts[i].getBoundingClientRect().top;
      stage += Math.min(1, Math.max(0, 1 - (top - vh * 0.08) / (vh * 0.92)));
    }
    matter.setStage(Math.min(acts.length - 1, stage));
  };
  addEventListener("scroll", readScroll, { passive: true });
  addEventListener("resize", readScroll);

  // Hovering an entry in the contents washes the disk in that project's colour.
  document.querySelectorAll("[data-accent]").forEach((link) => {
    const on = () => matter.setAccent(link.dataset.accent);
    const off = () => matter.setAccent(null);
    link.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") on(); });
    link.addEventListener("pointerleave", off);
    link.addEventListener("focus", () => { if (link.matches(":focus-visible")) on(); });
    link.addEventListener("blur", off);
  });

  const jam = (hop) => matter.route.jam(hop, 170, 1.8);
  $("jam").addEventListener("click", () => jam(2 + Math.floor(Math.random() * 8)));

  // A slider plays by itself, up and back, until someone takes it.
  const selfPlaying = (slider, seconds, curve, set) => {
    let clock = 0, untouched = !still;
    const takeOver = () => { untouched = false; };
    slider.addEventListener("pointerdown", takeOver);
    slider.addEventListener("input", () => { takeOver(); set(Number(slider.value)); });
    set(Number(slider.value));
    return (dt) => {
      if (!untouched || matter.paused || document.activeElement === slider) return;
      clock = (clock + dt) % seconds;
      slider.value = curve(clock);
      set(Number(slider.value));
    };
  };
  const ramp = (value) => Math.min(1, Math.max(0, value));

  const heatUp = selfPlaying($("temperature"), 40, (t) => {
    const up = ramp((t - 2.5) / 20), back = ramp((t - 26) / 12);
    return 25 + 3475 * (up * up - back * (2 - back));
  }, (value) => {
    matter.heat(value);
    const { solid, liquid, gas } = matter.elements.tally();
    $("heat-value").textContent = value.toLocaleString("en").replace("-", "\u2212");
    $("heat-state").textContent = `${solid} solid, ${liquid} liquid, ${gas} gas`;
  });

  let day = 0;
  const growUp = selfPlaying($("day"), 34, (t) => 24 + 18 * ramp((t - 2) / 7) - 38 * ramp((t - 13) / 5) + 20 * ramp((t - 21) / 11), (value) => {
    if (value === day) return;
    day = value;
    matter.grow(day);
    const { leaves, area } = matter.plant.measure();
    $("growth-value").textContent = day;
    $("growth-state").textContent = `${leaves} leaves, ${Math.round(area)} cm\u00b2 of canopy`;
  });

  // The neck shows the first chords on its own. After the first strum by a visitor it waits for them.
  let demo = !still, sinceStrum = 0, shownChord = "";
  const showChord = () => {
    const { chord, next, strums, target } = matter.neck, key = chord + strums;
    if (key === shownChord) return;
    shownChord = key;
    $("chord-value").textContent = chord;
    $("chord-next").textContent = next;
    $("chord-state").textContent = strums ? `Strum ${strums} of ${target}` : "Waiting for a strum";
  };
  const strum = () => { demo = false; matter.strum(); showChord(); };
  $("strum").addEventListener("click", strum);
  showChord();
  let lastString = -1;

  // The wheel turns to the next sign on its own, until someone picks one.
  let browsing = !still, sinceTurn = 0;
  const { zodiac } = matter;
  const showSign = (sign) => {
    $("sign-value").textContent = SIGNS[sign].name;
    $("sign-state").textContent = sign === zodiac.today ? `${SIGNS[sign].dates}, Sun is here now` : SIGNS[sign].dates;
  };
  const choose = (sign) => { sinceTurn = 0; matter.choose(sign); showSign(zodiac.sign); };
  const pick = (sign) => { browsing = false; choose(sign); };
  $("turn").addEventListener("click", () => pick(zodiac.sign + 1));
  choose(zodiac.today);

  let mouse = null;
  wirePointer(matter, {
    onMove: (e, free) => { mouse = free && e.pointerType === "mouse" ? { x: e.clientX, y: e.clientY } : null; },
    onClick: () => {
      const hop = matter.hopAtPointer();
      if (hop >= 0) jam(hop);
      else if (matter.stringAtPointer()) strum();
      else if (matter.form === FORM.ZODIAC) {
        const sign = matter.signAtPointer();
        if (sign === "animal") zodiac.jump();
        else if (sign !== null) pick(sign);
      }
      else if (matter.form === FORM.ORBITS && matter.hovered >= 0) location.href = `repositories.html#${encodeURIComponent(repositories[matter.hovered].name)}`;
    },
  });
  wireMotion(matter, still);

  let tick = 0, section = -1;
  const place = {};
  matter.on("frame", ({ stage, dt }) => {
    const now = Math.round(stage);
    if (now !== section) { section = now; document.body.dataset.section = now; }

    // Titles open from condensed to expanded as their project assembles.
    for (const item of stretch) {
      const near = still ? 1 : Math.max(0, 1 - Math.abs(stage - item.act) * 1.25);
      const value = Math.round(75 + 50 * near * near * (3 - 2 * near));
      if (value !== item.last) { item.last = value; item.el.style.fontStretch = `${value}%`; }
    }

    const { route } = matter;
    let over = "";
    if (now === FORM.ROUTE) {
      tick += dt;
      if (tick > 0.2 || still) {
        tick = 0;
        const slow = route.slowFrom();
        $("ping-value").textContent = Math.round(route.now[HOPS - 1]);
        $("ping-state").textContent = slow < 0 ? `All ${HOPS} hops clear` : `Slows down at hop ${slow + 1}`;
        $("readout").classList.toggle("is-slow", slow >= 0);
      }
      const hop = mouse ? matter.hopAtPointer() : -1;
      if (hop >= 0) { showTag(tag, mouse.x, mouse.y, `Hop ${hop + 1}`, `${Math.round(route.now[hop])} ms`); over = "hop"; }
    } else if (now === FORM.TABLE) {
      heatUp(dt);
      const index = mouse ? matter.elementAtPointer() : -1;
      matter.elements.hovered = index;
      if (index >= 0) { showTag(tag, mouse.x, mouse.y, ELEMENTS[index][1], matter.elements.states[index]); over = "element"; }
    } else if (now === FORM.PLANT) {
      growUp(dt);
    } else if (now === FORM.NECK) {
      if (demo && !matter.paused && (sinceStrum += dt) > 0.72) { sinceStrum = 0; matter.strum(); }
      showChord();
      const string = mouse ? matter.stringAtPointer() : null;
      if (string && string.string !== lastString && lastString >= 0 && !matter.paused) matter.neck.pluck(string.string);
      lastString = string ? string.string : -1;
      if (string) { showTag(tag, mouse.x, mouse.y, string.name, string.how); over = "string"; }
    } else if (now === FORM.ZODIAC) {
      if (browsing && !matter.paused && (sinceTurn += dt) > 6.5) choose(zodiac.sign + 1);
      const sign = mouse ? matter.signAtPointer() : null;
      if (sign === "animal") over = "animal";
      else if (sign !== null) { showTag(tag, mouse.x, mouse.y, SIGNS[sign].name, SIGNS[sign].dates); over = "sign"; }
    } else if (now === FORM.ORBITS && matter.hovered >= 0) {
      const repo = repositories[matter.hovered];
      matter.project(matter.bodies[matter.hovered].position, place);
      showTag(tag, place.x, place.y, repo.name, repo.language, Math.round(matter.bodies[matter.hovered].radius * place.scale * 1.35 + 14));
      over = "repo";
    }
    if (!over || over === "animal") tag.hidden = true;
    document.documentElement.classList.toggle("can-click", Boolean(over) && over !== "element");
  });

  readScroll();
  matter.start();
}
