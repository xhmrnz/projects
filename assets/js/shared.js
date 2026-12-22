/* Shared by both pages: repository data, pointer wiring, motion control. */

const USER = "xhmrnz";
const HIDDEN = ["xhmrnz", "xhmrnz.github.io", "projects"];
const CACHE_KEY = "ham-repositories-v3";
const CACHE_MS = 15 * 60 * 1000;

export const LANGUAGES = {
  Rust: "#ff6b2c", Java: "#f0ad3d", Kotlin: "#a97bff", JavaScript: "#efe04e", TypeScript: "#4f9bff",
  HTML: "#ff4f56", CSS: "#5b7dff", PHP: "#8c93ff", Dart: "#2fc4e6", Python: "#57b87b",
};
export const OTHER = "Other";
export const colorOf = (language) => LANGUAGES[language] || "#b5b0a6";

function tidy(list) {
  return list
    .filter((r) => !r.fork && !r.archived && !HIDDEN.includes(r.name))
    .map((r) => ({
      name: r.name,
      description: r.description || "",
      url: r.html_url,
      homepage: /^https?:\/\//i.test(r.homepage || "") ? r.homepage : "",
      language: r.language || OTHER,
      color: colorOf(r.language),
      size: r.size || 0,
      stars: r.stargazers_count || 0,
      created: r.created_at,
      pushed: r.pushed_at || r.created_at,
    }))
    .sort((a, b) => new Date(b.pushed) - new Date(a.pushed));
}

/* GitHub first, within a short wait. The saved copy covers rate limits and offline. */
export async function loadRepositories() {
  try {
    const cached = JSON.parse(sessionStorage.getItem(CACHE_KEY));
    if (cached && Date.now() - cached.at < CACHE_MS) return tidy(cached.list);
  } catch { /* unreadable cache: fetch again */ }
  try {
    const response = await fetch(`https://api.github.com/users/${USER}/repos?per_page=100&sort=pushed`, { signal: AbortSignal.timeout(1800) });
    if (!response.ok) throw new Error(String(response.status));
    const keep = ["name", "description", "html_url", "homepage", "language", "size", "stargazers_count", "created_at", "pushed_at", "fork", "archived"];
    const list = (await response.json()).map((r) => Object.fromEntries(keep.map((k) => [k, r[k]])));
    try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), list })); } catch { /* storage full or blocked */ }
    return tidy(list);
  } catch {
    return tidy(await (await fetch("assets/data/repositories.json")).json());
  }
}

export const prefersStill = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/* Drag, wake and click on the scene, without stealing text selection or page scroll. */
export function wirePointer(matter, { onClick, onMove } = {}) {
  const busy = (target) => target.closest?.("a, button, input, select, label, .panel, .ledger, .intro, .top, .foot");
  let down = null;
  addEventListener("pointermove", (e) => {
    if (down && e.pointerId === down.id) {
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      down.travel += Math.abs(dx) + Math.abs(dy);
      if (down.travel > 5) {
        matter.drag(dx, e.pointerType === "mouse" ? dy : 0);
        document.documentElement.classList.add("is-dragging");
      }
      down.x = e.clientX;
      down.y = e.clientY;
    }
    if (e.pointerType === "mouse" || down) {
      const free = !busy(e.target);
      if (free || down) matter.movePointer(e.clientX, e.clientY); else matter.leavePointer();
      onMove?.(e, free);
    }
  }, { passive: true });
  addEventListener("pointerdown", (e) => {
    if (e.button || busy(e.target)) return;
    down = { id: e.pointerId, x: e.clientX, y: e.clientY, travel: 0 };
    matter.movePointer(e.clientX, e.clientY);
  });
  const end = (e) => {
    if (!down || e.pointerId !== down.id) return;
    const tapped = e.type === "pointerup" && down.travel < 6;
    down = null;
    matter.release();
    document.documentElement.classList.remove("is-dragging");
    if (tapped) onClick?.(e);
    if (e.pointerType !== "mouse") matter.leavePointer();
  };
  addEventListener("pointerup", end);
  addEventListener("pointercancel", end);
  document.documentElement.addEventListener("pointerleave", () => matter.leavePointer());
}

export function wireMotion(matter, still) {
  const button = document.getElementById("motion");
  if (still) return;
  button.hidden = false;
  button.addEventListener("click", () => {
    const next = !matter.paused;
    matter.setPaused(next);
    button.setAttribute("aria-pressed", String(next));
    document.documentElement.classList.toggle("is-paused", next);
    button.textContent = next ? "Resume motion" : "Pause motion";
  });
}

export function showTag(tag, x, y, title, detail, gap = 18) {
  if (tag.dataset.key !== title + detail) {
    tag.dataset.key = title + detail;
    tag.replaceChildren(Object.assign(document.createElement("b"), { textContent: title }), document.createTextNode(detail));
  }
  tag.hidden = false;
  const flip = x > innerWidth - 220;
  tag.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(${flip ? `calc(-100% - ${gap}px)` : `${gap}px`}, -50%)`;
}
