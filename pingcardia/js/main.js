import { COLS, createScene } from './scene.js';
import { summary, status, scaleFor } from './stats.js';
import { watch, place } from './measure.js';
import { hops, SCENES } from './route.js';
import { t, lang, setLang, paint } from './lang.js';

const $ = id => document.getElementById(id);
const LONGEST = 120e3, DELAY = 1300, ROUTE_SCALE = 112;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const samples = [];
let view = 'live', scene3 = null, pointer = null;
let scale = 20, shownScale = 20, WINDOW = 40e3, routeScene = 'isp', dirty = true;

/* Texts and numbers */

const num = (v, d = v < 10 ? 1 : 0) => v.toLocaleString(lang() === 'id' ? 'id-ID' : 'en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
function show(el, value, unit, digits) {
  el.replaceChildren(value === null ? '–' : num(value, digits));
  if (unit && value !== null) el.append(' ', Object.assign(document.createElement('small'), { textContent: unit }));
}

function report() {
  const s = summary(samples), last = samples.at(-1), word = navigator.onLine ? status(samples) : 'down';
  $('now').textContent = last && last.ms !== null ? num(last.ms) : '–';
  $('now').parentElement.toggleAttribute('data-long', last?.ms >= 999.5);
  show($('median'), s.median, 'ms'); show($('jitter'), s.jitter, 'ms'); show($('p95'), s.p95, 'ms');
  show($('lost'), s.count ? s.lost / s.count * 100 : null, '%', s.lost ? 1 : 0);
  $('word').dataset.level = word;
  if ($('word').textContent !== t(word)) $('word').textContent = t(word);
  $('why').textContent = navigator.onLine ? t(`${word}Text`, { n: samples.slice(-30).filter(x => x.ms === null).length }) : t('offlineText');
  $('toward').textContent = place.city ? t('toward', { city: place.city }) : t(last ? 'host' : 'measuring');
  scale = scaleFor(s.p95);
}

function routeReport() {
  for (const [id, k] of [['r-title', 'T'], ['r-text', 'X'], ['r-advice', 'A']]) $(id).textContent = t(routeScene + k);
}
function translate() {
  paint();
  for (const b of document.querySelectorAll('[data-lang]')) b.setAttribute('aria-pressed', b.dataset.lang === lang());
  const windows = /Windows/.test(navigator.userAgent);
  for (const e of [$('get'), $('more')]) {
    e.textContent = t(windows ? 'get' : 'getOther');
    e.href = `https://github.com/xhmrnz/pingcardia${windows ? '/releases/latest' : ''}`;
  }
  report(); routeReport();
  layout();
}

/* The two shapes */

const ease = (from, to, k) => still ? to : from + (to - from) * k;
const smooth = x => x * x * (3 - 2 * x);

function fillLive(out, now) {
  let i = 0;
  for (let c = 0; c < COLS; c++) {
    const at = now - WINDOW * (1 - c / (COLS - 1));
    while (i < samples.length && samples[i].at <= at) i++;
    const a = samples[i - 1], b = samples[i];
    let ms = 0, known = 0, cut = 0;
    // More than a few seconds without a sample means nobody measured: leave that part dark.
    if (a && (b ? b.at - a.at < 6000 : at - a.at < 1500)) {
      known = 1;
      const f = b ? smooth((at - a.at) / (b.at - a.at)) : 0;
      ms = a.level + ((b ?? a).level - a.level) * f;
      if (a.ms === null) cut = Math.max(cut, 1 - (at - a.at) / 700);
      if (b?.ms === null) cut = Math.max(cut, 1 - (b.at - at) / 700);
      if (a.ms === null && b?.ms === null) cut = 1;
    }
    const share = ms / shownScale;
    out[c * 4] = scene3.radiusOf(share);
    out[c * 4 + 1] = share * 0.95;
    out[c * 4 + 2] = known;
    out[c * 4 + 3] = cut;
  }
}

const noise = (u, time) => 0.5 * Math.sin(u * 19 - time * 2.1) + 0.3 * Math.sin(u * 43 - time * 3.7 + 1) + 0.2 * Math.sin(u * 7 - time * 1.3 + 4);
let list = hops(routeScene), share = 0, cutAt = SCENES.isp.from / 6;
function fillRoute(out, time, k) {
  const s = SCENES[routeScene], from = (s.from ?? 9) / 6;
  for (let c = 0; c < COLS; c++) {
    const u = c / (COLS - 1), x = Math.min(u * 6, 5.9999), i = Math.floor(x);
    const ms = list[i].ms + (list[i + 1].ms - list[i].ms) * smooth(x - i);
    const wobble = 0.05 + (s.wobble - 0.05) * Math.min(1, Math.max(0, (u - from + 0.1) / 0.1));
    const r = ms * (1 + wobble * noise(u, time)) / ROUTE_SCALE;
    out[c * 4] = ease(out[c * 4], scene3.radiusOf(r * 1.1), k);
    out[c * 4 + 1] = ease(out[c * 4 + 1], 0.22 + r * 0.85, k);
    out[c * 4 + 2] = 1;
  }
  // The old break heals before a new one opens somewhere else.
  const want = s.lost / 100, moved = s.lost && cutAt !== s.from / 6;
  share = ease(share, moved ? 0 : want, k);
  if (moved && share < 0.004) cutAt = s.from / 6;
  scene3.set('cutAt', cutAt); scene3.set('cutShare', share);
}

/* Labels that follow the cable */

const pool = [];
function mark(i, cls, html, x, y, ax, ay) {
  const e = pool[i] ??= $('marks').appendChild(document.createElement('div'));
  if (e.className !== `mark ${cls}`) e.className = `mark ${cls}`;
  if (e.source !== html) { e.innerHTML = e.source = html; e.size = null; }
  e.size ??= { w: e.offsetWidth, h: e.offsetHeight };
  const px = Math.min(Math.max(x + ax * e.size.w, 6), scene3.view.w - e.size.w - 6);
  e.style.transform = `translate(${px.toFixed(1)}px,${(y + ay * e.size.h).toFixed(1)}px)`;
  e.style.opacity = 1;
}
function hideMarks(from) { for (let i = from; i < pool.length; i++) pool[i].style.opacity = 0; }

function liveMarks(now) {
  const tall = scene3.view.tall, rings = [], full = scene3.radiusOf(1), half = scene3.radiusOf(0.5);
  let n = 0;
  rings.push({ u: 1, radius: full, color: 0xa3adba, alpha: 0.42 }, { u: 1, radius: half, color: 0xa3adba, alpha: 0.24 });
  if (tall) {
    // Both names sit on the top ring, and move apart when the ring is smaller than they are.
    const left = scene3.project(1, full), right = scene3.project(1, -full), mid = (left.x + right.x) / 2, y = Math.min(left.y, right.y) - 8;
    const wide = i => pool[i]?.size?.w ?? 60;
    mark(n++, '', `${num(scale, 0)} ms`, Math.max(right.x, mid + 5 + wide(0)), y, -1, -1);
    mark(n++, '', t('now'), Math.min(left.x, mid - 5 - wide(1)), y, 0, -1);
  } else for (const [k, r] of [[1, full], [0.5, half]]) {
    const p = scene3.project(1, r);
    mark(n++, '', `${num(scale * k, 0)} ms`, p.x, p.y - 4, -0.5, -1);
  }
  for (const ago of [0, 30e3, 60e3, 90e3]) {
    const u = 1 - ago / WINDOW;
    if (u < 0.04) break;
    if (ago) rings.push({ u, radius: full, color: 0xa3adba, alpha: 0.13 });
    const p = scene3.project(u, tall ? full : -full), text = ago ? t(tall ? 'agoShort' : 'ago', { n: ago / 1000 }) : t('now');
    if (!tall) mark(n++, '', text, p.x, p.y + 6, -0.5, 0);
    else if (ago) mark(n++, '', text, p.x - 6, p.y, -1, -0.5);
  }
  const hit = pointer && nearest(now);
  if (hit) {
    const p = scene3.project(hit.u, scene3.radiusOf(hit.s.level / shownScale));
    rings.push({ u: hit.u, radius: scene3.radiusOf(hit.s.level / shownScale) + 0.05, color: 0xffffff, alpha: 0.9, thick: 1 });
    const time = new Date(hit.s.at).toLocaleTimeString(lang() === 'id' ? 'id-ID' : 'en-GB');
    mark(n++, 'read', `${hit.s.ms === null ? t('none') : num(hit.s.ms) + ' ms'} · ${time}`, p.x, p.y - 10, -0.5, -1);
  }
  hideMarks(n);
  $('stems').replaceChildren();
  return rings;
}
function nearest(now) {
  let best = null, far = 70 ** 2;
  for (const s of samples) {
    const u = 1 - (now - s.at) / WINDOW;
    if (u < 0 || u > 1) continue;
    const p = scene3.project(u), d = (p.x - pointer.x) ** 2 + (p.y - pointer.y) ** 2 * (scene3.view.tall ? 1 : 0.25);
    if (d < far) { far = d; best = { s, u }; }
  }
  return best;
}

const INK = { ok: 0x7c8795, quiet: 0x7c8795, cause: 0xf18a59, after: 0x7c8795 };
function routeMarks() {
  const { tall, w } = scene3.view, stems = [];
  const rings = list.map((h, i) => {
    const u = i / 6, r = scene3.route[Math.round(u * (COLS - 1)) * 4] + 0.09, cause = h.state === 'cause';
    const p = scene3.project(u, -r), detail = i ? `${num(h.ms, h.ms < 10 ? 1 : 0)} ms${h.lost ? ` · ${t('gone', { n: h.lost })}` : ''}` : h.ip;
    const note = cause ? t('cause') : h.state === 'quiet' ? t('limits') : '';
    const html = `<b>${i ? h.name : t('you')}</b>${detail}${note ? `<em>${note}</em>` : ''}`;
    if (tall) {
      const x = 20, y = p.y;
      mark(i, `hop ${h.state} side`, html, x, y, 0, -0.5);
      stems.push(`<path class="${h.state}" d="M${x + (pool[i].size?.w ?? 90) + 8} ${y.toFixed(1)}L${(p.x - 3).toFixed(1)} ${p.y.toFixed(1)}"/>`);
    } else {
      const y = scene3.view.labels;
      mark(i, `hop ${h.state}`, html, p.x, y, -0.5, 0);
      stems.push(`<path class="${h.state}" d="M${p.x.toFixed(1)} ${(p.y + 5).toFixed(1)}V${y - 7}"/>`);
    }
    return { u, radius: r, color: INK[h.state], alpha: cause ? 1 : 0.55, thick: cause ? 1.8 : 0.7, dashes: h.state === 'quiet' ? 26 : 0 };
  });
  hideMarks(list.length);
  $('stems').innerHTML = stems.join('');
  return rings;
}

/* Drawing */

const upright = matchMedia('(max-width: 960px), (max-aspect-ratio: 10/11)');   // the same as in style.css

let before = performance.now(), clock = 0, morph = 0;
function layout() {
  const w = innerWidth, h = Math.max(document.body.clientHeight, 1), tall = upright.matches;
  // Upright, the cable takes the room that the texts leave free.
  const box = q => document.querySelector(`#${view} ${q}`).getBoundingClientRect(), up = document.body.getBoundingClientRect().top;
  const from = (view === 'live' ? document.querySelector('header').getBoundingClientRect().bottom + 44 : box('.lead').bottom + 34) - up;
  const to = box(tall && view === 'route' ? '.note' : '.foot').top - up - (view === 'live' ? 26 : 30);
  // Lying down, the cable stays between the texts above and the names or numbers below.
  const labels = Math.round(Math.min(h * 0.745, box('.foot').top - up - 64)), floor = view === 'live' ? box('.foot').top - up - 30 : labels - 12;
  // On a low screen the route first moves up, then gets thinner.
  const need = view === 'live' ? w * 0.147 : w * 0.102, middle = (box('.lead').bottom - up + labels) / 2;
  const low = view === 'live' ? h * 0.055 : Math.min(h * 0.06, Math.max(middle, floor - need) - h / 2);
  const shift = tall
    ? { shiftX: w * 0.24, shiftY: (from + to - h) / 2, fill: (to - from) / h }
    : { shiftX: view === 'live' ? w * 0.005 : 0, shiftY: low, girth: Math.min(1, (floor - h / 2 - low) / need), fill: view === 'live' ? 0.8 : 0.84 };
  scene3?.resize({ ...shift, tall, labels });
  dirty = true;
}
function frame(time) {
  if (!still) requestAnimationFrame(frame);
  else if (!dirty) return void setTimeout(() => requestAnimationFrame(frame), 120);
  else setTimeout(() => requestAnimationFrame(frame), 120);
  dirty = false;
  const dt = Math.min(0.1, (time - before) / 1000), k = 1 - Math.exp(-dt * 5), now = Date.now() - DELAY;
  before = time; clock += still ? 0 : dt;
  // The first minutes stretch out over the whole cable, so it never looks empty for long.
  if (samples.length) WINDOW = Math.min(LONGEST, Math.max(40e3, (now - samples[0].at) * 1.08));
  morph = ease(morph, view === 'route' ? 1 : 0, 1 - Math.exp(-dt * 4.2));
  if (Math.abs(morph - Math.round(morph)) < 0.002) morph = Math.round(morph);
  shownScale = ease(shownScale, scale, k);
  scene3.set('morph', morph); scene3.set('time', clock); scene3.set('breath', clock);
  fillLive(scene3.live, now);
  fillRoute(scene3.route, clock, k);
  const v = scene3.view;
  v.yaw = (v.tall ? -0.2 : -0.42) * (1 - morph) + (v.tall ? 0.16 : 0.3) * morph;
  v.pitch = v.tall ? 0 : 0.2;
  scene3.place();
  const list = view === 'live' ? liveMarks(now) : routeMarks();
  const settled = Math.abs(morph - (view === 'route' ? 1 : 0)), clear = Math.max(0, 1 - settled * 3);
  $('marks').style.opacity = $('stems').style.opacity = clear;
  scene3.rings(list.map(r => ({ ...r, alpha: r.alpha * clear })));
  scene3.draw();
}

/** Without 3D: the same two minutes as a plain line. */
function flat() {
  const c = $('scene').cloneNode(), g = c.getContext('2d');
  $('scene').replaceWith(c);
  $('tab-route').hidden = true;
  $('marks').innerHTML = `<p class="flat">${t('noGl')}</p>`;
  document.body.classList.add('no3d');
  setInterval(() => {
    const w = c.width = c.clientWidth, h = c.height = c.clientHeight, up = document.body.getBoundingClientRect().top, now = Date.now();
    // The line takes the room between the texts above and below.
    const top = $('why').getBoundingClientRect().bottom - up + 24, tall = Math.max(40, document.querySelector('#live .foot').getBoundingClientRect().top - up - top - 60);
    $('marks').firstChild.style.top = `${top + tall + 14}px`;
    g.strokeStyle = '#338ced'; g.lineWidth = 2; g.beginPath();
    let pen = false;
    for (const s of samples) {
      if (s.ms === null) { pen = false; continue; }
      const x = w * (0.04 + 0.92 * (1 - (now - s.at) / WINDOW)), y = top + tall * (1 - Math.min(1, s.ms / scale));
      if (pen) g.lineTo(x, y); else g.moveTo(x, y);
      pen = true;
    }
    g.stroke();
  }, 1000);
}

/* Actions */

function look(next) {
  view = next;
  document.body.dataset.view = next;
  for (const v of ['live', 'route']) {
    $(v).hidden = v !== next;
    $(`tab-${v}`).setAttribute('aria-selected', v === next);
    $(`tab-${v}`).tabIndex = v === next ? 0 : -1;
  }
  $('scene').setAttribute('aria-label', t('chart'));
  layout();
}
for (const v of ['live', 'route']) {
  $(`tab-${v}`).onclick = () => look(v);
  $(`tab-${v}`).onkeydown = e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    look(view === 'live' ? 'route' : 'live');
    $(`tab-${view}`).focus();
  };
}
for (const b of document.querySelectorAll('[data-lang]')) b.onclick = () => { setLang(b.dataset.lang); translate(); };
for (const r of document.querySelectorAll('[name=s]')) r.onchange = () => { routeScene = r.value; list = hops(routeScene); routeReport(); layout(); };
$('how').onclick = () => $('info').showModal();
document.querySelector('.x').onclick = () => $('info').close();
$('info').onclick = e => { if (e.target === $('info')) $('info').close(); };

const board = $('scene');
let drag = null;
board.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, yaw: scene3?.view.dragYaw, pitch: scene3?.view.dragPitch }; board.setPointerCapture(e.pointerId); });
board.addEventListener('pointermove', e => {
  if (!scene3) return;
  const box = board.getBoundingClientRect(), v = scene3.view;
  pointer = { x: e.clientX - box.left, y: e.clientY - box.top };
  if (drag) {
    const x = (e.clientX - drag.x) / 400, y = (e.clientY - drag.y) / 400, lim = (a, m) => Math.max(-m, Math.min(m, a));
    // On a tall screen the cable stands upright, so the two directions trade places.
    v.dragYaw = lim(drag.yaw + (v.tall ? y : x), 0.55);
    v.dragPitch = lim(drag.pitch + (v.tall ? x : y), 0.7);
  }
  dirty = true;
});
for (const n of ['pointerup', 'pointercancel']) board.addEventListener(n, () => { drag = null; });
board.addEventListener('pointerleave', () => { pointer = null; dirty = true; });
addEventListener('online', report);
addEventListener('offline', report);

/* Start */

translate();
let fallen = false;
try {
  scene3 = createScene(board, { still });
  scene3.onLost(() => location.reload());
  layout();
  new ResizeObserver(layout).observe(document.body);
  document.fonts.ready.then(() => { for (const e of pool) e.size = null; dirty = true; });
  requestAnimationFrame(frame);
} catch (e) {
  console.info('3D is not available:', e.message);
  fallen = true;
}
if (fallen) flat();

watch(s => {
  // A lost probe has no latency, so the shape keeps the last one it knew.
  s.level = s.ms ?? samples.at(-1)?.level ?? 0;
  samples.push(s);
  while (samples[0].at < Date.now() - LONGEST - 5000) samples.shift();
  report();
  dirty = true;
});

export { samples };   // for trying out shapes by hand
