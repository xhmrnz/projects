/* GLSL for matter.js. three.js supplies the version header, matrices and attributes. */
import { SOIL as soil } from "./plant.js";
import { NUT as nut } from "./neck.js";

const SOIL = soil.toFixed(3), NUT = `(${nut.toFixed(3)})`;

export const SOLVE_FRAG = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;

layout(location = 0) out vec4 outPlace; // position, glow
layout(location = 1) out vec4 outSize;  // size, how much the glow gathers at the top
layout(location = 2) out vec4 outTurn;  // rotation
layout(location = 3) out vec4 outColor;

uniform sampler2D uSeeds;  // four independent random numbers
uniform sampler2D uPlants; // see plantTargets
uniform sampler2D uNecks;  // see neckTargets
uniform sampler2D uWheels; // see zodiacTargets
uniform sampler2D uParts;  // xyz direction, w: body index, -1 disk, <= -2 tail of body (-2 - w)
uniform sampler2D uTiles;  // xyz place inside a tile, w: element index, + .5 on its symbol, -1 dust

float aId;
vec4 aSeed, aPlant, aNeck, aWheel, aBody, aTile;
ivec2 aCell;

uniform float uTime, uMix, uPower, uDensity;
uniform float uSpin;     // clock of the disk, runs faster while a project is highlighted
uniform vec4 uAccent;    // rgb, how far the colour has spread from the inner rail outwards
uniform float uPalette;  // 1: every rail takes the language colour of a repository
uniform int uFrom, uTo;
uniform vec2 uGrid, uRouteSize;
uniform sampler2D uRoute, uBodies;
uniform float uRouteHead, uRouteFrac;
uniform float uBodyCell, uOrbitScale;
uniform sampler2D uLeaves; // per leaf: azimuth, lean, length, how far it has opened
uniform vec2 uPlantCell;   // blocks of the pot, blocks of the marker
uniform vec4 uFingers[3];  // place, press, half its reach
uniform vec4 uStrings[6];  // swing, where it is held, muted
uniform vec2 uNeck;        // size of its blocks, light of the last strum
uniform sampler2D uCubFrom, uCubTo; // blocks of two animals: place, packed colour or -1
uniform vec4 uWheel;      // how far it has turned, way from one animal to the other, hop, squash
uniform vec3 uWheelCells; // size of the blocks of both animals and of the wheel
uniform sampler2D uElements;
uniform vec3 uTile; // width and height of a tile, size of its cubes
uniform vec3 uPointer, uEye;


const float PI = 3.14159265;

// Everything below runs once per block, not once per vertex.
struct Piece { vec3 p; vec3 s; vec4 q; vec3 c; float glow; float top; float lit; };

vec4 turn(vec3 axis, float a) { return vec4(axis * sin(a * .5), cos(a * .5)); }
vec4 qmul(vec4 a, vec4 b) { return vec4(a.w * b.xyz + b.w * a.xyz + cross(a.xyz, b.xyz), a.w * b.w - dot(a.xyz, b.xyz)); }
vec3 qrot(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }

/* Black hole: pieces ride concentric rails, inner rails run faster and hotter. */
Piece diskForm(float k) {
  float rail = floor(pow(aSeed.x, 1.35) * 76.) / 76.;
  float r = 2.05 + rail * 6.4;
  float a = aSeed.y * 2. * PI + uSpin * 1.5 * pow(r, -1.5) + rail * 40.;
  vec3 radial = vec3(cos(a), 0., sin(a));
  vec3 along = vec3(-radial.z, 0., radial.x);
  float lift = (aSeed.z - .5) * (.03 + .05 * rail) + (hash(rail * 76.) - .5) * .05;
  Piece o;
  o.p = radial * r + vec3(0., lift, 0.);
  float len = mix(.1, .34, aSeed.w * aSeed.w) * (.7 + rail * .7);
  o.s = vec3(len, .02 + .05 * hash(aSeed.w * 91.) * rail, .052) * vec3(1., uDensity, uDensity);
  o.q = turn(vec3(0., 1., 0.), -(a + PI * .5));
  float heat = pow(2.05 / r, 2.1);
  vec3 toEye = normalize(uEye - o.p * k);
  float beam = pow(1. + .46 * dot(along, toEye), 3.);
  vec3 ember = mix(vec3(.9, .1, .01), vec3(1., .25, .03), smoothstep(.05, .35, heat));
  ember = mix(ember, vec3(1., .6, .27), smoothstep(.45, 1., heat));
  if (k > .99 && uAccent.w > .001) {
    int pick = int(hash(rail * 76. + 9.) * float(textureSize(uBodies, 0).x));
    vec3 accent = mix(uAccent.rgb, texelFetch(uBodies, ivec2(pick, 1), 0).rgb, uPalette);
    accent = mix(accent, vec3(1.), .55 * smoothstep(.4, 1., heat));
    ember = mix(ember, accent, smoothstep(rail - .12, rail + .12, uAccent.w * 1.24 - .12));
  }
  float streak = .3 + 1.4 * pow(hash(rail * 76. + 3.), 2.);
  o.c = ember;
  o.glow = (heat * 3.4 + .035) * beam * streak * (.5 + aSeed.w);
  o.top = 0.;
  o.lit = .2;
  // The rim frays instead of ending in a clean edge.
  o.s *= step(aSeed.z, 1.25 - smoothstep(.45, 1., rail)) * (1. - .45 * rail * aSeed.w);
  o.p.y += rail * rail * (aSeed.w - .5) * .3;
  o.p *= k;
  o.s *= k;
  return o;
}

/* Pingcardia: columns are time, rows belong to one of 12 hops, height is latency. */
Piece routeForm() {
  float col = mod(aId, uGrid.x);
  float row = floor(aId / uGrid.x);
  float perHop = uGrid.y / 12.;
  float hop = floor(row / perHop);
  float v = (row - hop * perHop + .5) / perHop;
  vec2 cell = uRouteSize / uGrid;
  float ms = texelFetch(uRoute, ivec2(int(mod(col + uRouteHead, uGrid.x)), int(hop)), 0).r;
  float profile = exp(-pow(abs(v - .5) * 2.9, 2.4));
  float h = .03 + (1. - exp(-ms / 105.)) * 2.7 * profile;
  float x = (col + .5 - uRouteFrac) / uGrid.x;
  float edge = smoothstep(0., .1, x) * smoothstep(1., .985, x);
  vec3 at = vec3((x - .5) * uRouteSize.x, 0., uRouteSize.y * .5 - (row + .5) * cell.y);
  vec2 d = at.xz - uPointer.xz;
  h += .42 * exp(-dot(d, d) * 2.2) * min(uPower, 1.) * profile;
  h *= edge;
  Piece o;
  o.p = at + vec3(0., h * .5, 0.);
  o.s = vec3(cell.x * .8 * edge, max(h, .001), cell.y * .74);
  o.q = vec4(0., 0., 0., 1.);
  float warm = ms / 200.;
  vec3 c = mix(vec3(.006, .035, .16), vec3(.018, .2, .75), smoothstep(0., .16, warm));
  c = mix(c, vec3(.42, .72, 1.), smoothstep(.16, .34, warm));
  c = mix(c, vec3(1., .2, .02), smoothstep(.36, .62, warm));
  o.c = c;
  o.glow = (.12 + 1.35 * profile * profile * smoothstep(0., .5, warm + .16)) * mix(1., .8, smoothstep(.3, .7, warm));
  o.glow += 1.6 * smoothstep(.95, .985, x) * profile * edge;
  o.top = 1.;
  o.lit = 1.;
  return o;
}

/* TilikTunas: leaves are curved sheets of blocks. A scan line climbs the plant, as in the app. */
Piece plantForm() {
  Piece o;
  o.lit = 1.;
  o.top = 0.;
  o.glow = 0.;
  o.q = vec4(0., 0., 0., 1.);
  float kind = aPlant.w;
  float scan = -1.1 + 4.6 * abs(fract(uTime * .085) * 2. - 1.);
  if (kind < -.5) {
    o.p = aPlant.xyz;
    o.s = vec3(uPlantCell.x * .94);
    if (kind > -1.5) {
      o.q = turn(vec3(0., 1., 0.), -atan(o.p.z, o.p.x));
      o.c = vec3(.62, .56, .48);
    } else if (kind > -2.5) {
      o.s *= .6 + .8 * aSeed.x;
      o.q = turn(normalize(aSeed.xyz - .4999), aSeed.w * 6.);
      o.c = mix(vec3(.05, .028, .016), vec3(.14, .08, .045), aSeed.y);
    } else if (kind > -4.5) {
      o.s = vec3(uPlantCell.y * .96, .05, uPlantCell.y * .96);
      o.c = kind > -3.5 ? vec3(.95) : vec3(.004);
      o.glow = kind > -3.5 ? .16 : 0.;
    } else {
      o.p.y += sin(uTime * .5 + aSeed.x * 6.3) * .25;
      o.s = vec3(.022) * step(.93, aSeed.y);
      o.c = vec3(.5, .9, .2);
      o.glow = .7 * aSeed.w;
      return o;
    }
  } else {
    vec4 L = texelFetch(uLeaves, ivec2(int(kind + .5), 0), 0);
    float u = aPlant.x, v = aPlant.y, len = L.z;
    float lean = L.y + .035 * sin(uTime * .9 + L.x * 2.) * L.w;
    float a = lean * .55, k = lean * .75, th = a + k * u;
    vec2 curve = len * vec2(cos(a) - cos(th), sin(th) - sin(a)) / k; // outwards, up
    float x6 = u * u * u * u * u * u;
    float wide = len * .46 * (.15 + .85 * smoothstep(0., .6, u)) * sqrt(1. - .9 * x6);
    vec3 out1 = vec3(cos(L.x), 0., sin(L.x)), side = vec3(-out1.z, 0., out1.x);
    vec3 normal = vec3(0., sin(th), 0.) - out1 * cos(th);
    float edge = max(abs(v), smoothstep(.72, 1., u));
    float ruffle = sin(u * 15. + sign(v) * 1.3 + L.x) * sin(v * 9. + L.x * 3.) * .09 * edge * edge + .2 * v * v * u;
    o.p = out1 * curve.x + vec3(0., curve.y + (${SOIL}), 0.) + side * v * wide + normal * ruffle * len;
    o.q = qmul(turn(vec3(0., 1., 0.), -L.x), turn(vec3(0., 0., 1.), PI * .5 - th));
    o.s = vec3(len * aPlant.z * 1.3, .06 * smoothstep(0., .4, L.w), wide * aPlant.z * 2.9);
    vec3 away = o.p - uPointer;
    o.p += normalize(away + .001) * exp(-dot(away, away) * 1.6) * uPower * .3 * u;
    float young = kind / 24.;
    vec3 blade = mix(vec3(.05, .3, .025), vec3(.3, .62, .07), clamp(young * .7 + .35 * edge + .2 * (aSeed.x - .5), 0., 1.));
    float rib = smoothstep(.1, .03, abs(v)) * (1. - u * .8);
    float vein = smoothstep(.86, 1., sin((u - abs(v) * .45) * 34.)) * .35 * (1. - edge);
    o.c = mix(blade, vec3(.62, .8, .38), clamp(rib + vein + .55 * smoothstep(.3, 0., u), 0., 1.));
    o.glow = .06 + .05 * edge;
  }
  float line = exp(-pow((o.p.y - scan) * 11., 2.));
  o.c = mix(o.c, vec3(.5, 1., .28), line * .8);
  o.glow += line * (kind < -.5 ? .5 : 1.5);
  return o;
}

/* Strumdante: strings swing between the finger that holds them and a bridge far to the right. */
Piece neckForm() {
  Piece o;
  o.lit = 1.;
  o.top = 0.;
  o.glow = 0.;
  o.q = vec4(0., 0., 0., 1.);
  o.p = aNeck.xyz;
  int kind = int(aNeck.w + .5);
  float d = uNeck.x;
  o.s = vec3(d * .97);
  if (kind >= 30) {
    o.p.y += sin(uTime * .5 + aSeed.x * 6.3) * .2;
    o.s = vec3(.022) * step(.93, aSeed.y);
    o.c = vec3(1., .55, .2);
    o.glow = .6 * aSeed.w;
    return o;
  }
  float fade = smoothstep(9.6, 7.6, o.p.x);
  if (kind >= 20) {
    int f = kind - 20;
    vec4 F = uFingers[f];
    o.p = vec3(F.x + o.p.x, .24 + o.p.y + (1. - F.z) * .55, F.y + o.p.z * (1. + F.w / .27));
    o.s = vec3(d, d, d * (1. + F.w / .27));
    o.c = f == 0 ? vec3(.76, .09, .025) : f == 1 ? vec3(.008, .37, .31) : vec3(.87, .42, .013);
    o.glow = .16 + 1.1 * uNeck.y;
    return o;
  }
  if (kind >= 10) {
    int s = kind - 10;
    vec4 S = uStrings[s];
    float thick = mix(.052, .024, float(s) / 5.);
    float free = clamp((o.p.x - S.y) / (20.2 - S.y), 0., 1.);
    float swing = S.x * (sin(free * PI) * sin(uTime * (31. + float(s) * 5.)) + .45 * sin(free * PI * 3.) * sin(uTime * (57. + float(s) * 7.)));
    o.p.z += swing * .11;
    o.p.y += swing * .05;
    float press = S.y > ${NUT} + .1 ? exp(-pow((o.p.x - S.y + .3) * 1.6, 2.)) : 0.;
    o.p.y -= press * .07;
    o.s = vec3(d * 1.55, thick, thick);
    o.c = s < 3 ? vec3(.8, .5, .2) : vec3(.72, .72, .75);
    o.c = mix(o.c, vec3(1., .62, .24), min(1., S.x));
    o.glow = mix(.2, .04, S.z) + 1.3 * S.x * step(S.y - .1, o.p.x);
    o.s *= fade;
    return o;
  }
  float grain = hash(floor(o.p.z / d) * 3.7 + floor(o.p.x * .8 + hash(floor(o.p.z / d)) * 5.) * 11.3);
  if (kind == 1) { o.c = vec3(.62, .58, .5); o.s *= vec3(.8, 1.3, 1.); o.glow = .04; }
  else if (kind == 2) { o.c = vec3(.86, .8, .66); o.s.y *= 1.12; o.glow = .1; }
  else if (kind == 5) { o.c = vec3(.75, .7, .6); o.s = vec3(.06, .1, .06); }
  else if (kind == 3) o.c = mix(vec3(.2, .062, .022), vec3(.31, .105, .038), grain);
  else if (kind == 4) o.c = mix(vec3(.3, .1, .03), vec3(.42, .16, .05), grain);
  else o.c = mix(vec3(.075, .022, .01), vec3(.17, .055, .022), grain);
  if (kind == 0 || kind > 2) {
    o.lit = .5;
    o.glow += .32;
  }
  // The wood catches a little of the light from the strings.
  vec2 off = o.p.xz - uPointer.xz;
  o.p.y += .1 * exp(-dot(off, off) * 5.) * min(uPower, 1.) * float(kind == 0);
  o.glow += .1 * uNeck.y;
  o.s *= fade;
  return o;
}

/* Zodicub: the sign at the front of the wheel sends its animal to the middle. */
vec3 cubInk(float ink, out float glow) {
  float n = max(ink, 0.);
  glow = mod(n, 8.) / 7.;
  vec3 c = vec3(floor(n / 131072.), mod(floor(n / 1024.), 128.), mod(floor(n / 8.), 128.)) / 127.;
  return pow(c, vec3(2.2));
}
Piece zodiacForm() {
  Piece o;
  o.lit = 1.;
  o.top = 0.;
  o.glow = 0.;
  o.q = vec4(0., 0., 0., 1.);
  o.p = aWheel.xyz;
  int kind = int(aWheel.w + .5);
  float d = uWheelCells.z;
  o.s = vec3(d * .97);
  if (kind >= 100) {
    vec4 A = texelFetch(uCubFrom, aCell, 0), B = texelFetch(uCubTo, aCell, 0);
    float ga, gb;
    vec3 ca = cubInk(A.w, ga), cb = cubInk(B.w, gb);
    // The old animal comes apart from the ears down, the new one is laid from the feet up.
    float cue = aSeed.w * .18 + .3 * clamp(1. - A.y / 4.4, 0., 1.);
    float t = clamp((uWheel.y - cue) / .5, 0., 1.);
    t = t * t * (3. - 2. * t);
    float air = sin(t * PI);
    vec3 m = mix(A.xyz, B.xyz, t);
    float swirl = air * (1.1 + aSeed.x * 1.6);
    m.xz = mat2(cos(swirl), sin(swirl), -sin(swirl), cos(swirl)) * m.xz * (1. + air * .35 * aSeed.y);
    m.y += air * (.3 + aSeed.z * 1.1);
    float sway = .3 * sin(uTime * .32);
    float breath = 1. + .008 * sin(uTime * 2.1);
    m.y = (m.y - .42) * uWheel.w * breath + .42 + uWheel.z;
    m.xz *= 2. - uWheel.w;
    m.xz = mat2(cos(sway), -sin(sway), sin(sway), cos(sway)) * m.xz;
    o.p = m + vec3(0., 0., .5);
    o.q = turn(vec3(0., 1., 0.), sway);
    if (air > .001) o.q = qmul(turn(normalize(aSeed.xyz - .4999), air * 3.), o.q);
    float whole = mix(uWheelCells.x * step(-.5, A.w), uWheelCells.y * step(-.5, B.w), t);
    o.s = vec3(mix(whole, .03, air * .85));
    o.c = mix(ca, cb, t);
    o.c = mix(vec3(dot(o.c, vec3(.3, .55, .15))), o.c, 1.22);
    o.c = max(o.c, 0.);
    o.glow = .06 + .5 * mix(ga, gb, t) + air * .5;
    return o;
  }
  if (kind >= 70) {
    o.p.y += sin(uTime * .5 + aSeed.x * 6.3) * .25;
    o.s = vec3(.022) * step(.93, aSeed.y);
    o.c = vec3(1., .62, .55);
    o.glow = .7 * aSeed.w;
    return o;
  }
  bool turns = kind != 62 && kind != 63;
  float a = atan(o.p.x, o.p.z);
  if (kind < 60) a = float(kind % 20) * PI / 6.;
  if (turns) {
    float c = cos(uWheel.x), s = sin(uWheel.x);
    o.p.xz = vec2(o.p.x * c + o.p.z * s, o.p.z * c - o.p.x * s);
    a += uWheel.x;
  }
  o.q = turn(vec3(0., 1., 0.), a);
  // The plate that reaches the front lights up and rises a little.
  float front = smoothstep(.965, .998, cos(a));
  vec3 gold = vec3(.72, .33, .06);
  if (kind < 60) {
    int element = (kind % 20) % 4;
    vec3 enamel = element == 0 ? vec3(.34, .006, .022) : element == 1 ? vec3(.004, .12, .045) : element == 2 ? vec3(.09, .22, .6) : vec3(.0, .07, .15);
    if (kind < 20) {
      o.c = enamel;
      o.glow = .1 + .38 * front;
    } else {
      bool star = kind < 40;
      float twinkle = .8 + .2 * sin(uTime * (1.5 + aSeed.x * 2.) + aSeed.y * 6.3);
      o.s = star ? vec3(o.p.y) : vec3(.05, .024, .024);
      o.p.y = star ? .13 : .1;
      if (star) o.q = qmul(o.q, qmul(turn(vec3(0., 1., 0.), PI * .25), turn(vec3(1., 0., 0.), PI * .25)));
      o.c = star ? vec3(1., .9, .74) : vec3(1., .78, .5);
      o.glow = star ? (.75 + 1.7 * front) * twinkle : .3 + .7 * front;
    }
    o.p.y += .1 * front;
  } else if (kind == 60) {
    float near = smoothstep(.93, .985, cos(atan(o.p.x, o.p.z))) * step(0., o.p.z);
    o.s *= vec3(.8);
    o.c = gold;
    o.glow = .14 + .3 * near;
    o.p.y += .1 * near;
  } else if (kind == 61) {
    o.c = gold;
    o.glow = .14;
  } else if (kind == 62) {
    o.c = vec3(.15, .02, .085);
    o.glow = .12;
  } else if (kind == 63) {
    float r = length(o.p.xz);
    o.c = mix(vec3(.24, .035, .12), vec3(.1, .014, .062), smoothstep(.4, 2.7, r));
    o.glow = .12 + .3 * uWheel.y * (1. - uWheel.y);
  } else {
    o.c = vec3(.03, .01, .045);
    o.glow = .2;
  }
  vec2 off = o.p.xz - uPointer.xz;
  o.p.y += .12 * exp(-dot(off, off) * 2.5) * min(uPower, 1.) * float(turns);
  return o;
}

/* Atomipedia: 118 tiles of cubes. Each one slumps when its element melts and drifts off when it boils. */
Piece tableForm() {
  Piece o;
  o.lit = 1.;
  o.top = 0.;
  o.q = vec4(0., 0., 0., 1.);
  if (aTile.w < -.5) {
    o.p = vec3((aSeed.x - .5) * 18., .3 + aSeed.y * 3.4 + sin(uTime * .4 + aSeed.z * 6.3) * .2, (aSeed.z - .5) * 11.);
    o.s = vec3(.022);
    o.c = vec3(.1, .75, .6);
    o.glow = .5 * aSeed.w;
    return o;
  }
  int id = int(aTile.w);
  vec4 A = texelFetch(uElements, ivec2(id, 0), 0); // place, how far it is lifted, how certain its state is
  vec4 B = texelFetch(uElements, ivec2(id, 1), 0); // colour, share that has melted
  float molten = B.w, gas = texelFetch(uElements, ivec2(id, 2), 0).x;
  bool symbol = fract(aTile.w) > .25;
  vec3 l = aTile.xyz;
  vec3 at = vec3(A.x, 0., A.y);

  vec3 solid = vec3(l.x * uTile.x, l.y * uTile.y, l.z * uTile.x);
  vec2 disc = l.xz * max(abs(l.x), abs(l.z)) / max(length(l.xz), .001); // square to disc
  float wave = sin(uTime * 2.3 + A.x * 2.1 + A.y * 1.7 + l.x * 5.) * .035;
  vec3 pool = vec3(disc.x * uTile.x * 1.3, l.y * (uTile.y * .62 * (1. - 1.7 * dot(disc, disc)) + wave), disc.y * uTile.x * 1.3);
  float m = smoothstep(aSeed.x * .35, .65 + aSeed.x * .35, molten);
  o.p = mix(solid, pool, m);
  o.s = vec3(uTile.z * .95) * mix(vec3(1.), vec3(1.16, .72, 1.16), m);

  float g = smoothstep(aSeed.w * .6, .4 + aSeed.w * .6, gas);
  if (g > 0.) {
    float rise = fract(aSeed.x + uTime * (.045 + .06 * aSeed.y));
    float swirl = aSeed.z * 6.3 + uTime * .5 + rise * 3.;
    float wide = uTile.x * (.3 + rise * .75) * sqrt(aSeed.w);
    vec3 cloud = vec3(cos(swirl) * wide, .05 + rise * (1.1 + aSeed.y * .6), sin(swirl) * wide);
    o.p = mix(o.p, cloud, g);
    o.s = mix(o.s, vec3(uTile.z * (.3 + .6 * aSeed.z) * smoothstep(0., .12, rise) * smoothstep(1., .55, rise)), g);
    o.q = turn(normalize(aSeed.xyz - .4999), g * (uTime * (.4 + aSeed.w) + aSeed.x * 6.));
  }
  o.p += at;
  o.p.y += A.z * .42 * (1. - g);
  o.c = mix(B.rgb * mix(.22, .5, l.y * l.y), B.rgb, max(g, m * .5));
  o.c = mix(vec3(dot(o.c, vec3(.3))) + .02, o.c, A.w);
  o.glow = .05 + .3 * m * (1. - g) + .75 * g + 2.2 * molten * (1. - molten) + A.z * .28;
  if (symbol) {
    float ink = 1. - max(m, g);
    o.c = mix(o.c, mix(B.rgb, vec3(1.), .55), ink);
    o.glow += ink * mix(.3, .8, A.w);
  }
  return o;
}

/* Repositories: spheres of blocks plus the debris trailing along their orbits. */
Piece orbitForm() {
  if (aBody.w > -1.5 && aBody.w < -.5) return diskForm(uOrbitScale);
  Piece o;
  o.lit = 1.;
  bool tail = aBody.w < -1.5;
  int id = int(tail ? -2. - aBody.w + .5 : aBody.w + .5);
  vec4 A = texelFetch(uBodies, ivec2(id, 0), 0);
  vec4 B = texelFetch(uBodies, ivec2(id, 1), 0);
  float level = B.w;
  float lit = min(level, 1.), over = clamp(level - 1., 0., 1.);
  o.c = B.rgb;
  o.top = 0.;
  if (tail) {
    vec4 C = texelFetch(uBodies, ivec2(id, 2), 0);
    float back = pow(aBody.x, 1.5);
    float a = C.w - back * (1.5 + over * 3.) - A.w / C.x;
    float r = C.x + (aBody.y - .5) * A.w * (.25 + back * .8);
    o.p = vec3(cos(a) * r, sin(a - C.z) * C.y * C.x + (aBody.z - .5) * A.w * .5, sin(a) * r);
    o.s = vec3(.07, .016, .022) * (1. - back * .75) * (.5 + aSeed.w) * uDensity;
    o.q = turn(vec3(0., 1., 0.), -(a + PI * .5));
    o.glow = (1. - back) * (.26 + over * 1.1) * lit;
    return o;
  }
  vec3 n = aBody.xyz;
  float spin = uTime * .25 + float(id);
  n.xz = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * n.xz;
  float open = over * (.06 + .5 * pow(aSeed.x, 3.) * (.7 + .3 * sin(uTime * 2. + aSeed.y * 6.3)));
  o.p = A.xyz + n * A.w * (1. + open + .05 * aSeed.x);
  o.s = vec3(uBodyCell, uBodyCell * (.8 + aSeed.x), uBodyCell) * (1. - .12 * over);
  o.q = normalize(vec4(n.z, 0., -n.x, 1.0001 + n.y));
  o.glow = (.1 + .08 * over + (.35 + .9 * over) * step(.9, aSeed.y)) * lit;
  o.c *= mix(.1, 1., lit);
  return o;
}

Piece form(int id) {
  if (id == 0) return diskForm(1.);
  if (id == 1) return routeForm();
  if (id == 2) return plantForm();
  if (id == 3) return tableForm();
  if (id == 4) return neckForm();
  if (id == 5) return zodiacForm();
  return orbitForm();
}

void main() {
  ivec2 cell = ivec2(gl_FragCoord.xy);
  aCell = cell;
  aId = float(cell.y) * uGrid.x + float(cell.x);
  aSeed = texelFetch(uSeeds, cell, 0);
  aPlant = texelFetch(uPlants, cell, 0);
  aNeck = texelFetch(uNecks, cell, 0);
  aWheel = texelFetch(uWheels, cell, 0);
  aBody = texelFetch(uParts, cell, 0);
  aTile = texelFetch(uTiles, cell, 0);
  Piece o = form(uFrom);
  if (uMix > .0001 && uFrom != uTo) {
    Piece b = form(uTo);
    // Each block leaves on its own cue: a front sweeps through, seeds roughen it.
    float cue = clamp(.5 + o.p.x * .045, 0., 1.) * .3 + aSeed.w * .22;
    float t = clamp((uMix - cue) / .48, 0., 1.);
    t = t * t * t * (t * (t * 6. - 15.) + 10.);
    float air = sin(t * PI);
    vec3 m = mix(o.p, b.p, t);
    vec3 f = m * .55 + aSeed.xyz * .7;
    m += air * vec3(sin(f.y * 1.9 + 1.3) + cos(f.z * 1.3), 1.1 * sin(f.x * 1.1 + f.z) + .5, sin(f.x * 1.6) + cos(f.y * 1.7 + .4)) * .85;
    vec4 bq = dot(o.q, b.q) < 0. ? -b.q : b.q;
    vec4 q = normalize(mix(o.q, bq, t) + vec4(0., 0., 0., 1e-4));
    o.q = qmul(turn(normalize(aSeed.xyz - .4999), air * (2. + 4. * aSeed.w)), q);
    vec3 cube = vec3(.055 * uDensity);
    o.p = m;
    o.s = mix(mix(o.s, b.s, t), cube, air * .8);
    o.c = mix(o.c, b.c, t);
    o.glow = mix(o.glow, b.glow, t) + air * .22;
    o.top = mix(o.top, b.top, t);
    o.lit = mix(o.lit, b.lit, t);
  }

  // Pointer wake: loose pieces lift off the disk around the cursor.
  if (uFrom == 0 || uFrom == 6) {
    vec3 away = o.p - uPointer;
    float near = exp(-dot(away, away) * 1.5) * uPower * (1. - uMix);
    if (uFrom == 6) near *= .3;
    o.p.y += near * (.1 + 1.3 * aSeed.z * aSeed.z);
    o.q = qmul(turn(normalize(aSeed.xyz - .4999), near * 3. * aSeed.w), o.q);
    o.glow *= 1. + near * .8;
  }

  outPlace = vec4(o.p, o.glow);
  outSize = vec4(o.s, o.top);
  outTurn = o.q;
  outColor = vec4(o.c, o.lit);
}
`;

export const VERT = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;

uniform sampler2D tPlace, tSize, tTurn, tColor;
uniform int uColumns;
uniform float uLens, uImage;
uniform vec3 uHole;

varying vec3 vWorld, vLocal, vFace;
flat varying vec4 vTurn;
flat varying vec3 vSize;
flat varying vec4 vColor; // rgb, share of the studio light it takes
flat varying vec2 vGlow;

vec3 qrot(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }

void main() {
  ivec2 cell = ivec2(gl_InstanceID % uColumns, gl_InstanceID / uColumns);
  vec4 place = texelFetch(tPlace, cell, 0);
  vec4 size = texelFetch(tSize, cell, 0);
  vec4 q = texelFetch(tTurn, cell, 0);

  // Only three faces of a box can face the eye, so the mesh has three and mirrors them into view.
  vec3 eye = qrot(vec4(-q.xyz, q.w), cameraPosition - place.xyz);
  vec3 side = vec3(eye.x < 0. ? -1. : 1., eye.y < 0. ? -1. : 1., eye.z < 0. ? -1. : 1.);
  vec3 local = position * side;
  vec3 world = place.xyz + qrot(q, local * size.xyz);
  vec4 view = viewMatrix * vec4(world, 1.);

  /* Gravitational lens. For a point mass the image of a source at impact b lands at
     (b +- sqrt(b^2 + 4E)) / 2, where E grows with the distance behind the lens. */
  float behind = uHole.z - view.z;
  if (uLens > 0. && behind > 0.) {
    float s = uHole.z / view.z;
    vec2 off = view.xy * s - uHole.xy;
    float beta = max(length(off), 1e-4);
    float E = uLens * behind / (1. + behind / 7.);
    float root = sqrt(beta * beta + 4. * E);
    float m = (uImage < .5 ? beta + root : beta - root) / (2. * beta);
    view.xy = (uHole.xy + off * m) / s;
  }
  gl_Position = projectionMatrix * view;
  if (uImage > .5 && (behind < .4 || uLens <= 0.)) gl_Position = vec4(2., 2., 2., 1.);

  vWorld = world;
  vLocal = local;
  vFace = normal * side;
  vTurn = q;
  vSize = size.xyz;
  vColor = texelFetch(tColor, cell, 0);
  vGlow = vec2(place.w * (uImage > .5 ? .55 : 1.), size.w);
}
`;

export const FRAG = /* glsl */ `
precision highp float;
uniform float uLens;
varying vec3 vWorld, vLocal, vFace;
flat varying vec4 vTurn;
flat varying vec3 vSize;
flat varying vec4 vColor; // rgb, share of the studio light it takes
flat varying vec2 vGlow; // strength, gather at top

vec3 qrot(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }

void main() {
  // Round the edges in the normal instead of the mesh: 12 triangles, bevelled highlights.
  // Multisampling can extrapolate past the face, hence the clamp.
  vec3 at = clamp(vLocal, -.5, .5);
  vec3 size = abs(vSize);
  float w = .22 * min(size.x, min(size.y, size.z)) + 1e-5;
  vec3 rim = 1. - clamp((.5 - abs(at)) * size / w, 0., 1.);
  vec3 n = normalize(vFace + sign(at) * rim * rim * .9 * (1. - abs(vFace)));
  n = normalize(qrot(vTurn, n));

  vec3 v = normalize(cameraPosition - vWorld);
  vec3 key = normalize(vec3(-.45, .85, .5));
  float lit = max(dot(n, key), 0.);
  float spec = pow(max(dot(n, normalize(key + v)), 0.), 46.);
  float fres = pow(1. - clamp(dot(n, v), 0., 1.), 4.);
  float fill = .5 + .5 * n.y;

  vec3 albedo = mix(vec3(.045), vColor.rgb, .8);
  float shade = mix(1., .14 + .86 * smoothstep(-.5, .5, at.y), vGlow.y);
  vec3 c = albedo * (lit * 1.05 + fill * .12) * shade;
  c += (spec * .5 + fres * .16) * mix(vec3(1.), vColor.rgb, .35) * shade;

  // The disk itself is the lamp near the hole.
  vec3 toHole = -vWorld;
  float d2 = dot(toHole, toHole);
  c += vec3(1., .33, .07) * max(dot(n, toHole / sqrt(d2 + .001)), 0.) * albedo * uLens * 5. / (1. + d2 * .35);

  c *= vColor.a;
  c += vColor.rgb * vGlow.x * mix(1., pow(at.y + .5, 2.5), vGlow.y);
  gl_FragColor = vec4(min(c, 24.), 1.);
}
`;

export const RING_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uStrength;
void main() {
  float r = length(vUv - .5) * 8.; // 1 = edge of the shadow
  float line = exp(-pow((r - 1.035) * 60., 2.)) * 1.5;
  float halo = exp(-max(r - 1.02, 0.) * 3.2) * .12 * smoothstep(.98, 1.06, r);
  gl_FragColor = vec4(vec3(1., .55, .24) * line + vec3(1., .26, .05) * halo, 1.) * min(1., uStrength * 1.6);
}
`;

export const QUAD_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }
`;

export const DOWN_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tMap;
uniform vec2 uTexel;
uniform float uFirst;
vec3 tap(vec2 o) {
  vec3 c = texture2D(tMap, vUv + o * uTexel).rgb;
  if (uFirst > .5) {
    float l = max(c.r, max(c.g, c.b));
    c *= max(l - .55, 0.) / (l + .001);
    c /= 1. + l * .12; // keep single hot pixels from flickering
  }
  return c;
}
void main() {
  vec3 c = tap(vec2(0.)) * .2;
  c += (tap(vec2(1., 1.)) + tap(vec2(-1., 1.)) + tap(vec2(1., -1.)) + tap(vec2(-1., -1.))) * .2;
  gl_FragColor = vec4(c, 1.);
}
`;

export const UP_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tMap;
uniform vec2 uTexel;
void main() {
  vec3 c = texture2D(tMap, vUv).rgb * .25;
  vec2 t = uTexel;
  c += (texture2D(tMap, vUv + vec2(t.x, 0.)).rgb + texture2D(tMap, vUv - vec2(t.x, 0.)).rgb
     + texture2D(tMap, vUv + vec2(0., t.y)).rgb + texture2D(tMap, vUv - vec2(0., t.y)).rgb) * .125;
  c += (texture2D(tMap, vUv + t).rgb + texture2D(tMap, vUv - t).rgb
     + texture2D(tMap, vUv + vec2(t.x, -t.y)).rgb + texture2D(tMap, vUv + vec2(-t.x, t.y)).rgb) * .0625;
  gl_FragColor = vec4(c * .82, 1.);
}
`;

export const FINAL_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tMap, tBloom;
uniform float uTime, uShift, uAspect, uFade;
uniform vec3 uTint;
uniform vec2 uCenter;
uniform vec3 uShadow; // centre and radius of the hole on screen
float noise(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + uTime * 7.13) * 43758.5453); }
void main() {
  vec2 d = vUv - .5;
  vec2 split = d * dot(d, d) * (.004 + .02 * uShift);
  vec3 c = vec3(texture2D(tMap, vUv + split).r, texture2D(tMap, vUv).g, texture2D(tMap, vUv - split).b);
  // Glow scatters in the lens of the camera, but the hole itself has to stay black.
  float dark = 1. - .86 * smoothstep(uShadow.z * 1.02, uShadow.z * .8, length((vUv - uShadow.xy) * vec2(uAspect, 1.)));
  c += texture2D(tBloom, vUv).rgb * .32 * dark;
  vec2 e = (vUv - uCenter) * vec2(uAspect, 1.);
  c += uTint * exp(-dot(e, e) * 3.2) * dark;
  c = 1. - exp(-c * 1.25);
  c = mix(c, c * c * (3. - 2. * c), .3);
  c *= 1. - dot(d, d) * .55;
  c = mix(12.92 * c, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c));
  vec3 paper = vec3(.031, .031, .033);
  c = paper + c * (1. - paper);
  c += (noise(gl_FragCoord.xy) - .5) * .022;
  gl_FragColor = vec4(mix(paper, c, uFade), 1.);
}
`;
