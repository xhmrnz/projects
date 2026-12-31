// Sample route for the demo. Addresses come from the ranges reserved for documentation (RFC 5737).
export const HOPS = [
  { name: 'you', ip: '192.168.1.23', ms: 0 },
  { name: 'router.lan', ip: '192.168.1.1', ms: 0.8 },
  { name: 'gw1.isp.example', ip: '203.0.113.1', ms: 4.1 },
  { name: 'core2.isp.example', ip: '203.0.113.9', ms: 5.2 },
  { name: 'ix3.transit.example', ip: '198.51.100.4', ms: 9.6, quiet: 38 },
  { name: 'edge7.transit.example', ip: '198.51.100.21', ms: 11.4 },
  { name: 'www.example.com', ip: '192.0.2.10', ms: 12.3 },
];

/** from = first hop where it goes wrong, lost = percent, more = extra latency from there on, wobble = its spread. */
export const SCENES = {
  fine: { lost: 0, more: 0, wobble: 0.05 },
  isp: { from: 2, lost: 12, more: 6, wobble: 0.25 },
  wifi: { from: 1, lost: 7, more: 22, wobble: 0.8 },
  full: { from: 2, lost: 0, more: 86, wobble: 0.22 },
};

/** What each hop shows. Hop 4 rarely answers, yet everything behind it does: that is harmless. */
export function hops(scene) {
  const s = SCENES[scene];
  return HOPS.map((h, i) => {
    const hit = s.from !== undefined && i >= s.from;
    return {
      ...h,
      ms: h.ms + (hit ? s.more : 0),
      lost: Math.max(h.quiet ?? 0, hit ? s.lost : 0),
      state: s.from === i ? 'cause' : h.quiet ? 'quiet' : hit ? 'after' : 'ok',
    };
  });
}
