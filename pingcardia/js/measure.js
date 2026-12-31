// Real measurements: how long this website's own server takes to answer, straight from the visitor's browser.

const TIMEOUT = 4000;
const wait = ms => new Promise(r => setTimeout(r, ms));
let serial = 0;

// Where GitHub Pages answers from, by the airport code its network puts in every reply.
const CITIES = {
  AMS: 'Amsterdam', BKK: 'Bangkok', BNE: 'Brisbane', BOM: 'Mumbai', BOS: 'Boston', CDG: 'Paris', CGK: 'Jakarta', CHI: 'Chicago',
  DEL: 'Delhi', DFW: 'Dallas', DUB: 'Dublin', DXB: 'Dubai', EWR: 'New York', FRA: 'Frankfurt', GRU: 'São Paulo', HKG: 'Hong Kong',
  HND: 'Tokyo', HYD: 'Hyderabad', IAD: 'Washington', ICN: 'Seoul', ITM: 'Osaka', JNB: 'Johannesburg', KUL: 'Kuala Lumpur', LAX: 'Los Angeles',
  LCY: 'London', LGA: 'New York', LHR: 'London', LIN: 'Milan', MAA: 'Chennai', MAD: 'Madrid', MEL: 'Melbourne', MIA: 'Miami',
  MNL: 'Manila', MUC: 'Munich', NRT: 'Tokyo', PAO: 'Palo Alto', PAR: 'Paris', PER: 'Perth', QPG: 'Singapore', SEA: 'Seattle',
  SIN: 'Singapore', SJC: 'San Jose', SYD: 'Sydney', TYO: 'Tokyo', WAW: 'Warsaw', XSP: 'Singapore', YUL: 'Montreal', YYZ: 'Toronto',
};
export const place = { city: undefined };

export function cityOf(servedBy) {
  const code = servedBy?.match(/-([A-Z]{3})$/)?.[1];
  return code && (CITIES[code] ?? code);
}

/** Round trip in ms, null when nothing came back, undefined when the server answered but turned us away. */
export async function probe(again = true) {
  const url = new URL(`ok.txt?r=${Date.now().toString(36)}${(serial++).toString(36)}`, document.baseURI).href, t = performance.now();
  try {
    const r = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT) });
    await r.text();
    const wall = performance.now() - t;
    if (!r.ok) return undefined;
    place.city ??= cityOf(r.headers.get('x-served-by'));
    // Now and then the nearest server first has to fetch the file from far away. That says nothing about this line.
    if (again && /MISS$/.test(r.headers.get('x-cache') ?? '')) return probe(false);
    // The browser's own clock for the request, not delayed by drawing.
    await wait(0);
    const own = performance.getEntriesByName(url)[0]?.duration;
    performance.clearResourceTimings();
    return own > 0 ? Math.min(own, wall) : wall;
  } catch {
    return null;
  }
}

/** Calls each(sample) about once per second, and rests while the tab is hidden. */
export function watch(each) {
  (async () => {
    await probe();   // the first request also opens the connection, so it does not count
    for (;;) {
      if (document.hidden) {
        await new Promise(r => document.addEventListener('visibilitychange', r, { once: true }));
        await probe();
        continue;
      }
      const at = Date.now(), ms = await probe();
      if (ms === undefined) await wait(15000);
      else if (!document.hidden) each({ at: ms === null ? at : Date.now(), ms });
      await wait(Math.max(50, 1000 - (Date.now() - at)));
    }
  })();
}
