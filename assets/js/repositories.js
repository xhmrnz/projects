import { createMatter, layoutBodies, FORM } from "./matter.js";
import { loadRepositories, prefersStill, wirePointer, wireMotion, showTag, colorOf } from "./shared.js";

const $ = (id) => document.getElementById(id);
const still = prefersStill();
const tag = $("tag"), rows = $("rows"), search = $("search"), sort = $("sort");

const STAGES = [
  {
    form: FORM.DISK, tint: [0.02, 0.006, 0.001],
    frame: { distance: 26, pitch: 0.125, yaw: -0.35, roll: 0.16, shiftX: 0.4, fit: 0.25 },
    portrait: { distance: 40, shiftX: 0, shiftY: 0.45, fit: 0 },
  },
  {
    form: FORM.ORBITS, tint: [0.016, 0.005, 0.001],
    frame: { distance: 41, pitch: 0.6, yaw: 0.35, roll: -0.06, shiftX: 0.4, fit: 0.3 },
    portrait: { distance: 62, pitch: 0.75, yaw: 0.35, shiftX: 0, shiftY: 0.42, fit: 0 },
  },
];

const repositories = await loadRepositories().catch(() => []);
const fromProjects = /\/(index\.html)?$/.test(document.referrer) && document.referrer.startsWith(location.origin);
const matter = createMatter({
  canvas: $("matter"), stages: STAGES, bodies: layoutBodies(repositories), still, startAt: fromProjects || still ? 1 : 0,
});

const date = new Intl.DateTimeFormat("en", { month: "short", year: "numeric" });
const weight = (kb) => (kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`);
const make = (name, props = {}, ...children) => {
  const el = Object.assign(document.createElement(name), props);
  el.append(...children);
  return el;
};

/* ---------- List ---------- */

const items = repositories.map((repo, index) => {
  const detailId = `detail-${index}`;
  const toggle = make("button", { type: "button", className: "row-toggle" },
    make("span", { className: "row-name", textContent: repo.name }),
    make("span", { className: "row-language", textContent: repo.language }),
    make("time", { className: "row-date", dateTime: repo.pushed, textContent: date.format(new Date(repo.pushed)) }));
  toggle.setAttribute("aria-expanded", "false");
  toggle.setAttribute("aria-controls", detailId);
  const facts = [`Created ${date.format(new Date(repo.created))}`, weight(repo.size)];
  if (repo.stars) facts.push(`${repo.stars} ${repo.stars === 1 ? "star" : "stars"}`);
  const actions = make("div", { className: "actions" },
    make("a", { className: "button", href: repo.url, target: "_blank", rel: "noopener", textContent: "Open on GitHub" }));
  if (repo.homepage) actions.append(make("a", { className: "link", href: repo.homepage, target: "_blank", rel: "noopener", textContent: "Live site" }));
  const inner = make("div", { className: "row-inner" });
  if (repo.description) inner.append(make("p", { textContent: repo.description }));
  inner.append(make("p", { className: "facts", textContent: facts.join(", ") }), actions);
  const detail = make("div", { className: "row-detail", id: detailId, inert: true }, inner);
  const item = make("li", { className: "row" }, toggle, detail);
  item.style.setProperty("--dot", repo.color);
  item.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") matter?.setHover(index); });
  item.addEventListener("pointerleave", () => matter?.setHover(-1));
  toggle.addEventListener("focus", () => { if (toggle.matches(":focus-visible")) matter?.setHover(index); });
  toggle.addEventListener("blur", () => matter?.setHover(-1));
  toggle.addEventListener("click", () => select(selected === index ? -1 : index));
  return { repo, index, item, toggle, detail };
});

let selected = -1;
const chosen = new Set();

function select(index, { scroll = false } = {}) {
  if (selected >= 0) {
    const old = items[selected];
    old.item.classList.remove("is-open");
    old.toggle.setAttribute("aria-expanded", "false");
    old.detail.inert = true;
  }
  selected = index;
  matter?.focus(index);
  history.replaceState(null, "", index >= 0 ? `#${encodeURIComponent(items[index].repo.name)}` : location.pathname + location.search);
  if (index < 0) return;
  const { item, toggle, detail } = items[index];
  item.classList.add("is-open");
  toggle.setAttribute("aria-expanded", "true");
  detail.inert = false;
  if (scroll) item.scrollIntoView({ block: "center", behavior: still ? "auto" : "smooth" });
}

function refresh() {
  const words = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = ({ repo }) => (!chosen.size || chosen.has(repo.language))
    && words.every((w) => `${repo.name} ${repo.description} ${repo.language}`.toLowerCase().includes(w));
  const order = {
    pushed: (a, b) => a.index - b.index,
    name: (a, b) => a.repo.name.localeCompare(b.repo.name),
    size: (a, b) => b.repo.size - a.repo.size,
  }[sort.value];
  const shown = items.filter(matches).sort(order);
  rows.replaceChildren(...shown.map((i) => i.item));
  const visible = new Set(shown.map((i) => i.index));
  matter?.setActive((i) => visible.has(i));
  if (selected >= 0 && !visible.has(selected)) select(-1);
  $("empty").hidden = shown.length > 0;
  $("count").textContent = shown.length === items.length ? `${items.length} repositories` : `${shown.length} of ${items.length} repositories`;
}

const tally = new Map();
repositories.forEach((r) => tally.set(r.language, (tally.get(r.language) || 0) + 1));
[...tally].sort((a, b) => b[1] - a[1]).forEach(([language, total]) => {
  const chip = make("button", { type: "button", className: "chip" }, language, make("span", { textContent: total }));
  chip.style.setProperty("--dot", colorOf(language));
  chip.setAttribute("aria-pressed", "false");
  chip.addEventListener("click", () => {
    const on = !chosen.has(language);
    on ? chosen.add(language) : chosen.delete(language);
    chip.setAttribute("aria-pressed", String(on));
    refresh();
  });
  $("languages").append(chip);
});

search.addEventListener("input", refresh);
sort.addEventListener("change", refresh);
$("tools").addEventListener("submit", (e) => e.preventDefault());
$("clear").addEventListener("click", () => {
  search.value = "";
  chosen.clear();
  document.querySelectorAll(".chip").forEach((c) => c.setAttribute("aria-pressed", "false"));
  refresh();
  search.focus();
});
addEventListener("keydown", (e) => {
  if (e.key === "/" && !e.ctrlKey && !e.metaKey && !/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) {
    e.preventDefault();
    search.focus();
  } else if (e.key === "Escape" && selected >= 0) select(-1);
});

refresh();

/* ---------- Map ---------- */

if (matter) {
  window.matter = matter;
  document.documentElement.classList.add("has-matter");
  let lit = -1;
  const place = {};
  matter.on("frame", () => {
    const show = matter.hovered >= 0 ? matter.hovered : matter.focused;
    if (show !== lit) {
      items[lit]?.item.classList.remove("is-lit");
      items[show]?.item.classList.add("is-lit");
      lit = show;
    }
    if (show >= 0 && matter.stage > 0.9) {
      matter.project(matter.bodies[show].position, place);
      const covered = innerWidth <= 960 && scrollY > innerHeight * 0.35;
      if (covered) tag.hidden = true;
      else showTag(tag, place.x, place.y, repositories[show].name, repositories[show].language, Math.round(matter.bodies[show].radius * place.scale * 1.35 + 14));
    } else tag.hidden = true;
    document.documentElement.classList.toggle("can-click", matter.hovered >= 0);
  });
  wirePointer(matter, {
    onClick: () => {
      if (matter.hovered >= 0) select(matter.hovered, { scroll: true });
      else if (selected >= 0) select(-1);
    },
  });
  wireMotion(matter, still);
  matter.start();
  matter.setStage(1);
}

const linked = items.findIndex((i) => i.repo.name === decodeURIComponent(location.hash.slice(1)));
if (linked >= 0) select(linked, { scroll: true });
