// Pure numbers: no network, no page. Samples are {at: ms, ms: number | null}; null = no answer.

export const median = v => quantile(v, 0.5);

export function quantile(v, q) {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(s.length * q))];
}

export function summary(samples) {
  const ok = samples.filter(s => s.ms !== null).map(s => s.ms);
  let steps = 0, sum = 0;
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1], b = samples[i];
    if (a.ms === null || b.ms === null || b.at - a.at > 4000) continue;
    sum += Math.abs(b.ms - a.ms);
    steps++;
  }
  return {
    count: samples.length,
    lost: samples.length - ok.length,
    median: median(ok),
    p95: quantile(ok, 0.95),
    jitter: steps ? sum / steps : null,
  };
}

/** One word for the last half minute: wait, down, drops, slow, shaky or good. */
export function status(samples) {
  const last = samples.slice(-30);
  if (last.length < 5) return 'wait';
  if (last.slice(-3).every(s => s.ms === null)) return 'down';
  const s = summary(last);
  if (s.lost >= 2) return 'drops';
  if (s.median > 150) return 'slow';
  // One spike is not a pattern, five in half a minute are.
  const off = last.filter(x => x.ms !== null && Math.abs(x.ms - s.median) > Math.max(20, s.median * 0.6));
  if (off.length >= 5) return 'shaky';
  return 'good';
}

/** The round number the chart is drawn against, so that small wobbles are not blown up. */
export function scaleFor(p95) {
  const need = Math.max(20, (p95 ?? 0) * 1.5);
  return [20, 50, 100, 200, 500, 1000, 2000].find(n => n >= need) ?? 4000;
}
