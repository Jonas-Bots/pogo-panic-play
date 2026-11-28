// BUILT FILE: edit game/src/*.js then run tools/build.py
// POGO PANIC - one-button pogo climber. Vanilla canvas, no deps.
(() => {
'use strict';
const B = window.BAL;
const TAU = Math.PI * 2;
const cv = document.getElementById('c');          // display canvas (WebGL post, or 2D fallback)
const scv = document.createElement('canvas');    // the 2D scene is drawn here, then post-processed
let ctx = scv.getContext('2d');
const Q = new URLSearchParams(location.search);
const TEST = Q.has('test');
let VW = B.VW, VH = B.VH, SC = 1;

// ---------- utils ----------
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const wrap = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
let rng = mulberry32(1);
const rr = (a, b) => a + (b - a) * rng();
const pick = arr => arr[Math.floor(rng() * arr.length)];
const hash = (i, j = 0) => { let h = Math.imul(i * 374761393 + j * 668265263, 1274126177); h ^= h >>> 13; h = Math.imul(h, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const fx = Math.random; // cosmetic randomness (not seeded)
const store = { get(k, d) { try { const v = localStorage.getItem('pogopanic.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('pogopanic.' + k, JSON.stringify(v)); } catch (e) {} } };

// ---------- resize / letterbox ----------
let DPRCAP = 2;
function resize() {
  const W = innerWidth, H = innerHeight;
  const dpr = Math.min(DPRCAP, window.devicePixelRatio || 1);
  let cssW, cssH;
  const vh = 720 * H / W;
  if (vh < B.VH) { VH = B.VH; cssH = H; cssW = H * 720 / VH; }
  else { VH = Math.min(B.VHMax, vh); cssW = W; cssH = W * VH / 720; }
  VH = Math.round(VH);
  cv.style.width = cssW + 'px'; cv.style.height = cssH + 'px';
  cv.style.left = ((W - cssW) / 2) + 'px'; cv.style.top = ((H - cssH) / 2) + 'px';
  cv.width = scv.width = Math.round(cssW * dpr); cv.height = scv.height = Math.round(cssH * dpr);
  if (window.__postResize) window.__postResize();
  SC = cv.width / VW;
}
addEventListener('resize', resize);
resize();


// ---------- palette / biomes / story ----------
const PAL = { outline: '#140a0b', sil: '#1c100e', sil2: '#0d0607', rim: '#f2b06a', carve: '#ffe2b0', wood: '#2a1512', wood2: '#170b0a', cloth: '#a8333f' };
// each zone: sky stops (top, mid, low, horizon), sun tint, rim light, haze, silhouette tint, grading (gain/lift)
// palette follows Jonas's reference: violet/plum top -> red-orange band, pale yellow sun, brown-black foreground
const BIOMES = [
  { name: 'LOW DUNES', sky: ['#3a1a4e', '#8a3560', '#e2603e', '#f8a650'], sun: '#fff6c4', rim: '#f6b672', haze: '#f0904c', sil: '#1c100e', gain: [1.04, 1.0, .96], lift: [.012, .002, .006], shimmer: 1 },
  { name: 'CANYON WALLS', sky: ['#321648', '#7a2e5c', '#d8553a', '#f29a48'], sun: '#fff0b0', rim: '#f2a862', haze: '#e5834a', sil: '#1a0e0d', gain: [1.04, .98, .96], lift: [.012, .002, .006], shimmer: .6 },
  { name: 'HIGH MESA', sky: ['#26113e', '#642658', '#c94838', '#ea8a44'], sun: '#ffe8a0', rim: '#ee9a5a', haze: '#d87444', sil: '#180c0c', gain: [1.0, .95, .98], lift: [.014, .002, .01], shimmer: .3 },
  { name: 'THE MESA TOP', sky: ['#160a2c', '#45204e', '#a83c3a', '#de7440'], sun: '#ffd890', rim: '#ea8e5a', haze: '#b45c44', sil: '#140a0b', gain: [.97, .92, 1.03], lift: [.016, .002, .016], shimmer: 0 },
];
const biomeAt = alt => alt < B.biomeAlt[0] ? 0 : alt < B.biomeAlt[1] ? 1 : alt < B.summitM ? 2 : 3;
const TRAIL_NOTE = ["You'll climb this one", 'day, kiddo.  - Dad'];
const NOTES = [
  { alt: 25, lines: ['Bend your knees.', 'Trust the spring. - Dad'] },
  { alt: 90, lines: ["Don't look down.", 'Look up. - Dad'] },
  { alt: 152, lines: ["Wind's picking up, kiddo.", 'Keep bouncing. - Dad'] },
  { alt: 218, lines: ['See that flagpole?', "It's yours. - Dad"] },
];
const CAMPS = [
  { name: 'CAMP 1', lines: ['My old pogo gave out', "here. Yours won't. - Dad"], prop: 'oldpogo' },
  { name: 'CAMP 2', lines: ['My old scarf. Keep the', 'sand out of your eyes. - Dad'], prop: 'scarf' },
  { name: 'CAMP 3', lines: ['I always knew you would', 'go further than me. - Dad'], prop: 'carving' },
];

// ---------- state ----------
const G = { t: 0, mode: 'start', rects: [], coins: [], parts: [], texts: [], path: [], pathS: [], birds: [], pickups: [], weeds: [], props: [], rocks: [], spawners: [], ripples: [],
  cam: { x: -360, y: 0, shake: 0 }, storm: { s: -2000, x: -2000, y: 0, sp: 0 }, stormT: 0, stormNear: 0,
  score: 0, trick: 0, maxH: 0, combo: 1, best: store.get('best', 0), bestScore: store.get('bestScore', 0), summits: store.get('summits', 0),
  hitStop: 0, ca: 0, sunVis: 0, deadT: 0, why: '', seed: 1, coinsGot: 0, runs: 0, events: [], flash: 0,
  campReached: 0, campStart: 0, summitDone: false, summitT: -1, runT: 0, noteGlow: null, riderS: 0,
  hints: store.get('hints', { charge: false, lean: false, kick: false, spin: false }), hintA: { charge: 0, lean: 0, kick: 0, spin: 0 },
  newBest: false };
const R = { p: { x: 0, y: 0 }, v: { x: 0, y: 0 }, th: 0, om: 0, rot: 0, state: 'ground', c: 0, stored: 0, storeHold: 0,
  tip: { x: 0, y: 0 }, ground: null, takeoff: null, gt: 0, catch: false, refX: 0, refY: 0, th0: 0, impact: 0, passiveC: 0,
  airT: 0, kicks: 0, kickCd: 0, timingPerfect: false, squash: 0, trail: [], rag: null, launches: 0, lastLaunchC: 0, lastLaunchTh: 0,
  lastGroundY: 0, super: false, superAir: false, stomps: 0, bumpCd: 0 };
const I = { down: false, x: 0, y: 0, ax: 0, ay: 0, pressT: -99, justPressed: false, airRefX: 0 };

// ---------- mountain generation (seeded, deterministic) ----------
let gen = null;
let rid = 0;
function addRect(r) { r.type = 'plat'; r.active = true; r.vy = 0; r.fallT = -1; r.id = ++rid; r.alt = -r.y / B.pxPerM; r.bi = biomeAt(r.alt); r.hv = hash(rid, 77); G.rects.push(r); return r; }
const diffAt = alt => clamp(alt / B.summitM, 0, 1.3);
function pathAdd(r, opts = {}) {
  r.n = gen.count++;
  const prev = G.path[G.path.length - 1];
  const wp = { x: r.x + r.w / 2, y: r.y, n: r.n };
  G.path.push(wp); G.pathS.push(G.pathS[G.pathS.length - 1] + Math.hypot(wp.x - prev.x, wp.y - prev.y));
  r.pi = G.path.length - 1;
  const alt = r.alt;
  if (gen.noteI < NOTES.length && alt >= NOTES[gen.noteI].alt && r.w >= 140 && !r.camp && !opts.noNote) r.note = NOTES[gen.noteI++];
  if ((r.kind === 'ledge' || r.kind === 'outcrop') && alt > B.crumbleStart && rng() < Math.min(B.crumbleMax, B.crumbleChance + (alt - B.crumbleStart) * B.crumbleRamp)) r.crumble = true;
  const dx = wp.x - prev.x;
  if (Math.abs(dx) > 150 && rng() < B.coinChance) {
    for (let i = 0; i < 3; i++) { const t = (i + 1) / 4; G.coins.push({ x: lerp(prev.x, wp.x, t), y: lerp(prev.y, wp.y, t) - 150 - Math.sin(t * Math.PI) * 60, taken: false, ph: fx() * TAU }); }
  }
  if (Math.abs(dx) > 200 && Math.abs(wp.y - prev.y) < 160 && !opts.noBird && alt > B.birdStart && rng() < B.birdChance) G.birds.push({ x0: (prev.x + wp.x) / 2, y0: Math.min(prev.y, wp.y) - rr(170, 240), amp: rr(50, 110), ph: rng() * TAU, x: 0, y: 0, alive: true, dead: 0, vy: 0 });
  if (alt > B.superStart && r.w >= 140 && rng() < B.superChance && !r.crumble) G.pickups.push({ x: wp.x + rr(-30, 30), y: r.y - 120, taken: false, ph: fx() * TAU });
  gen.last = r;
  return r;
}
function segTraverse(count) {
  for (let i = 0; i < count; i++) {
    const a = gen.last, alt = -a.y / B.pxPerM, d = diffAt(alt), bi = biomeAt(alt);
    const gap = rr(B.gapMin, B.gapMax) + d * B.gapGrow;
    const dy = rng() < .15 ? rr(20, 70) : -rr(40, 170);
    let w = Math.max(B.pillarWMin - 20, rr(B.pillarWMin, B.pillarWMax) - d * 60);
    const x = a.x + a.w + gap, y = a.y + dy;
    { const pl = roofPlan(rid + 1, -y / B.pxPerM, biomeAt(-y / B.pxPerM)); w += (pl.sag ? 110 : 0) + (pl.bould ? 170 : 0); }
    const r = addRect({ x, y, w, h: B.pillarH, kind: 'pillar' });
    pathAdd(r);
    dressRoof(r);
    // overhang over the gap: a head-bonk risk when you jump too high
    if (i > 0 && dy >= -60 && rng() < B.overhangChance * (.6 + d)) { const ow = rr(130, 190); addRect({ x: a.x + a.w + gap / 2 - ow / 2, y: Math.min(a.y, y) - rr(340, 380) - 44, w: ow, h: 44, kind: 'overhang' }); }
    // bouncy pad down in the gap: a springy branch (forest/crags) or a snow drift (snow+) - saves short jumps
    if (gap > 120) {
      if (bi < 2 && rng() < B.branchChance) addRect({ x: x - 92, y: y + rr(120, 230), w: 92, h: 16, kind: 'cactus', bouncy: true, side: -1 });
      else if (bi >= 2 && rng() < B.driftChance) addRect({ x: a.x + a.w + 8, y: Math.max(a.y, y) + rr(160, 260), w: gap - 16, h: 40, kind: 'awning', bouncy: true });
    }
  }
}
function segChimney(open) {
  const a = gen.last, alt = -a.y / B.pxPerM, d = diffAt(alt);
  const T = 150, TR = open ? 240 : 170;
  const W = open ? rr(470, 540) : rr(330, 390);
  const H = rr(B.chimMin, B.chimMax) + d * 200;
  const gap = rr(90, 160);
  const x0 = a.x + a.w + gap, fy = a.y - rr(0, 70);
  const porch = open ? 170 : T;
  const floor = addRect({ x: x0, y: fy, w: porch + W + TR, h: B.pillarH, kind: 'pillar' });
  floor.chim = true; pathAdd(floor);
  const inX = x0 + porch;
  if (!open) addRect({ x: x0, y: fy - H - 600, w: T, h: H + 600 - 400, kind: 'cliff' });
  const lw = open ? 150 : Math.min(130, W * .36);
  const ledges = [];
  for (let j = 1; j < 40; j++) {
    const y = fy - H + B.ledgeStep * j, side = j % 2 ? -1 : 1;
    const h = side < 0 && open ? rr(60, 100) : 34;
    if (y + h > fy - 330) break;
    ledges.push({ y, side, h });
  }
  for (let k = ledges.length - 1; k >= 0; k--) {
    const L = ledges[k];
    let r;
    if (L.side < 0) r = open ? addRect({ x: inX - 60 + rr(0, 30), y: L.y, w: 150, h: L.h, kind: 'outcrop' }) : addRect({ x: inX - 10, y: L.y, w: lw + 10, h: 34, kind: 'ledge', side: -1 });
    else r = addRect({ x: inX + W - lw, y: L.y, w: lw + 10, h: 34, kind: 'ledge', side: 1 });
    r.chim = true; pathAdd(r);
  }
  if (!open && -fy / B.pxPerM > B.rockStart) G.spawners.push({ x0: inX + lw + 14, x1: inX + W - lw - 14, yTop: fy - H, yBot: fy, t: rr(.5, 2), per: rr(B.rockPerMin, B.rockPerMax) });
  const rw = addRect({ x: inX + W, y: fy - H, w: TR, h: H, kind: 'cliff' });
  pathAdd(rw);
}
function segCamp(i) {
  const a = gen.last;
  const r = addRect({ x: a.x + a.w + rr(110, 160), y: a.y - rr(40, 100), w: 440, h: B.pillarH, kind: 'pillar', camp: i });
  pathAdd(r, { noNote: true });
}
function segSummit() {
  const a = gen.last;
  const r = addRect({ x: a.x + a.w + 150, y: Math.min(a.y - 140, -B.summitM * B.pxPerM), w: 640, h: B.pillarH + 600, kind: 'summit', summit: true });
  pathAdd(r, { noNote: true });
  gen.summit = true;
}
function genSegment() {
  const alt = -gen.last.y / B.pxPerM, bi = biomeAt(alt);
  if (!gen.summit && alt >= B.summitM - 12) { segSummit(); return; }
  if (gen.campI < B.campsAt.length && alt >= B.campsAt[gen.campI]) { segCamp(gen.campI++); return; }
  const wt = [[.55, .2, .25], [.35, .35, .3], [.4, .3, .3], [.4, .3, .3]][bi];
  let k = rng(), type = k < wt[0] ? 'trav' : k < wt[0] + wt[1] ? 'chim' : 'cliff';
  if (gen.segs < 1) type = 'trav';
  if (type !== 'trav' && gen.lastSeg !== 'trav' && rng() < .7) type = 'trav';
  if (type === 'trav') segTraverse(Math.floor(rr(B.travMin, B.travMax + 1)));
  else segChimney(type === 'cliff');
  gen.lastSeg = type; gen.segs++;
}
function ensureLevel() {
  for (let g = 0; g < 30; g++) { const lp = G.path[G.path.length - 1]; if (lp.x < G.cam.x + VW + 1500 || lp.y > G.cam.y - 1500) genSegment(); else break; }
  if (G.rects.length > 160) { const cx = G.cam.x - 2000, cy = G.cam.y + VH + 2600; G.rects = G.rects.filter(r => r.keep || (r.x + r.w > cx && r.y < cy)); }
  if (G.coins.length > 80) G.coins = G.coins.filter(c => c.x > G.cam.x - 1500);
  if (G.birds.length > 30) G.birds = G.birds.filter(b => b.x0 > G.cam.x - 1500);
  if (G.props.length > 80) G.props = G.props.filter(p => p.x > G.cam.x - 1500);
  if (G.spawners.length > 12) G.spawners = G.spawners.filter(p => p.x1 > G.cam.x - 1500);
  if (G.pickups.length > 20) G.pickups = G.pickups.filter(p => p.x > G.cam.x - 1500);
}
function pathPos(s) {
  const P = G.path, S = G.pathS;
  if (s <= 0) { const a = P[0], b = P[1] || { x: a.x + 1, y: a.y }; const l = Math.hypot(b.x - a.x, b.y - a.y) || 1; return { x: a.x + (b.x - a.x) / l * s, y: a.y + (b.y - a.y) / l * s }; }
  let i = clamp(G.storm.i || 0, 0, S.length - 2);
  while (i > 0 && S[i] > s) i--;
  while (i < S.length - 2 && S[i + 1] < s) i++;
  G.storm.i = i;
  const t = clamp((s - S[i]) / ((S[i + 1] - S[i]) || 1), 0, 1);
  return { x: lerp(P[i].x, P[i + 1].x, t), y: lerp(P[i].y, P[i + 1].y, t) };
}

// ---------- run reset ----------
function reset(seed, fromCamp = 0) {
  G.seed = seed != null ? seed : B.mountainSeed;
  rng = mulberry32(G.seed); rid = 0;
  G.rects = []; G.coins = []; G.parts = []; G.texts = []; G.events = []; G.path = []; G.pathS = [0]; G.birds = []; G.pickups = []; G.weeds = []; G.rocks = []; G.spawners = []; G.ripples = []; G.props = []; G.weedT = 2;
  gen = { count: 0, last: null, noteI: 0, campI: 0, summit: false, segs: 0, lastSeg: '' };
  const start = addRect({ x: -900, y: 0, w: 1300, h: B.pillarH, kind: 'pillar', trailhead: true, keep: true });
  G.path.push({ x: 250, y: 0, n: -1 }); start.pi = 0;
  gen.last = start;
  let spawn = start, sx = 0;
  if (fromCamp > 0) {
    for (let g = 0; g < 600 && !G.rects.some(r => r.camp === fromCamp - 1); g++) genSegment();
    spawn = G.rects.find(r => r.camp === fromCamp - 1); sx = spawn.x + 110;
  }
  G.mode = 'start'; G.t = 0; G.score = 0; G.trick = 0; G.combo = 1; G.coinsGot = 0; G.newBest = false; G.runT = 0;
  G.maxH = Math.max(0, -spawn.y / B.pxPerM); G.campStart = fromCamp;
  G.deadT = 0; G.hitStop = 0; G.why = ''; G.flash = 0; G.noteGlow = null; G.stormT = 0;
  G.summitDone = false; G.summitT = -1; G.lastPi = spawn.pi || 0; G.biomeShown = biomeAt(G.maxH); G.biomeToast = 0;
  Object.assign(R, { p: { x: sx, y: spawn.y }, v: { x: 0, y: 0 }, th: 0, om: 0, rot: 0, state: 'ground', c: 0, stored: 0, storeHold: 0,
    ground: spawn, takeoff: spawn, gt: 0, catch: false, impact: 0, passiveC: .25, airT: 0, kicks: 0, kickCd: 0, timingPerfect: false,
    squash: 0, trail: [], rag: null, launches: 0, lastGroundY: spawn.y, super: false, superAir: false, stomps: 0, bumpCd: 0 });
  R.tip = { x: sx, y: spawn.y };
  placeOnTip();
  G.riderS = G.pathS[spawn.pi] || 0;
  G.storm.i = 0; G.storm.s = G.riderS - B.stormBehind - (fromCamp ? 0 : 500); const sp = pathPos(G.storm.s); G.storm.x = sp.x; G.storm.y = sp.y;
  G.cam.x = R.p.x - VW / 2; G.cam.y = R.p.y - VH * 0.62;
  ensureLevel();
  G.runs++;
  I.down = false; I.justPressed = false;
}

// ---------- Modelr props with physics: saguaro hazards (AABBs) + boulders (landable top segments) ----------
// Placement uses hash(r.id) (not the level rng) so the mountain geometry stays identical.
const PROPS = {
  sag: { // per-tube AABBs relative to the base-centre pivot (x0,y0,x1,y1), 1x
    saguaro_a: [[-59.2, -235.0, -11.5, -118.5], [12.2, -256.0, 54.2, -159.2], [11.5, -139.5, 39.8, -90.0], [-24.0, -316.0, 24.0, -1.8]],
    saguaro_b: [[11.2, -179.5, 49.8, -91.8], [-20.0, -228.5, 20.0, -1.8]],
    saguaro_c: [[-75.0, -213.0, -9.2, -134.0], [17.5, -222.0, 58.2, -141.0], [-26.0, -280.5, 26.0, -1.0]],
  },
  rock: { // landable tops merged from Modelr's landable_segments (x0, x1, y) -> flat rects down to the base, plus a core block for the steep sides
    boulder_slab: { segs: [[-88, 60, -73], [66, 85, -55]], core: [-100, 98, -40], half: 104 },
    boulder_angular: { segs: [[-16, 50, -102]], core: [-66, 66, -62], half: 77 },
    boulder_pile: { segs: [[-71, 4, -104], [16, 88, -90]], core: [-104, 102, -58], half: 110 },
  },
};
function addProp(p) { G.props.push(p); return p; }
function placeSaguaro(r, k, x, sc) {
  const p = addProp({ k, x, y: r.y, sc, on: r, kind: 'saguaro' });
  for (const a of PROPS.sag[k]) { const h = addRect({ x: x + a[0] * sc, y: r.y + a[1] * sc, w: (a[2] - a[0]) * sc, h: (a[3] - a[1]) * sc, kind: 'spike', hazard: true }); h.type = 'haz'; h.prop = p; }
}
function placeBoulder(r, k, x) {
  const R0 = PROPS.rock[k], p = addProp({ k, x, y: r.y, sc: 1, on: r, kind: 'boulder' });
  for (const s of R0.segs.concat([R0.core])) { const b = addRect({ x: x + s[0], y: r.y + s[2], w: s[1] - s[0], h: -s[2] + 2, kind: 'boulder' }); b.prop = p; b.boulder = true; }
}
// which props a roof will get (decided before the roof exists, so it can be widened to fit them)
function roofPlan(id, alt, bi) {
  if (alt < 4) return { sag: false, bould: false };
  const h1 = hash(id, 501), h2 = hash(id, 502);
  return { sag: !!B.saguaros && bi < 2 && h1 < B.saguaroChance, bould: !!B.boulders && h2 < B.boulderChance };
}
// dress a traverse roof: saguaro at the arrival (left) end in the low zones, boulder step at the far end
function dressRoof(r) {
  if (r.camp != null || r.summit || r.chim) return;
  const pl = roofPlan(r.id, r.alt, r.bi), h1 = hash(r.id, 501), h2 = hash(r.id, 502), h3 = hash(r.id, 503);
  if (pl.sag) { const k = ['saguaro_a', 'saguaro_b', 'saguaro_c'][(h3 * 3) | 0], sc = B.saguaroScale * (.9 + h2 * .2); placeSaguaro(r, k, r.x + 78 * sc + 6, sc); }
  if (pl.bould) { const k = ['boulder_slab', 'boulder_pile', 'boulder_angular'][(h1 * 3) | 0]; placeBoulder(r, k, r.x + r.w - PROPS.rock[k].half - 4); }
  // small rocks: scenery only (no collision)
  if (h3 > .45 && r.w > 160) addProp({ k: ['rock_small_a', 'rock_small_b', 'rock_small_d'][(h2 * 3) | 0], x: r.x + r.w * (.35 + h1 * .3), y: r.y, sc: 1, on: r, kind: 'deco' });
}

// ---------- rider geometry ----------
function dir() { return { x: -Math.sin(R.th), y: Math.cos(R.th) }; }
function tipLen() { return B.tipLen - Math.min(1, R.c) * B.compressLen; }
function tipPos() { const d = dir(), L = R.state === 'ground' ? tipLen() : B.tipLen; return { x: R.p.x + d.x * L, y: R.p.y + d.y * L }; }
function headPos() { const d = dir(); return { x: R.p.x - d.x * B.headLen, y: R.p.y - d.y * B.headLen }; }
function placeOnTip() { const d = dir(), L = tipLen(); R.p.x = R.tip.x - d.x * L; R.p.y = R.tip.y - d.y * L; }
const inRect = (p, r) => p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h;
function circRect(c, rad, r) { const nx = clamp(c.x, r.x, r.x + r.w), ny = clamp(c.y, r.y, r.y + r.h); const dx = c.x - nx, dy = c.y - ny; return dx * dx + dy * dy < rad * rad ? { nx, ny, dx, dy } : null; }
function solids() { const x0 = R.p.x - 900, x1 = R.p.x + 900, y0 = R.p.y - 1100, y1 = R.p.y + 1100; return G.rects.filter(r => r.active && r.x < x1 && r.x + r.w > x0 && r.y < y1 && r.y + r.h > y0); }

// ---------- effects ----------
function puff(x, y, n, col, sp = 160, up = 0) { for (let i = 0; i < n; i++) { const a = fx() * TAU; G.parts.push({ x, y, vx: Math.cos(a) * sp * fx(), vy: Math.sin(a) * sp * fx() * .5 - up * fx(), life: .35 + fx() * .35, max: .7, s: 6 + fx() * 10, col, t: 'dust' }); } }
function sparks(x, y, n, col) { for (let i = 0; i < n; i++) { const a = fx() * TAU, s = 200 + fx() * 400; G.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: .25 + fx() * .25, max: .5, s: 3 + fx() * 3, col, t: 'spark' }); } }
function float(x, y, text, col = '#fff', size = 46, life = 1.1) { G.texts.push({ x, y, text, col, size, life, max: life }); }
function shake(a) { G.cam.shake = Math.max(G.cam.shake, a); }
function ev(e) { G.events.push(Object.assign({ t: +G.t.toFixed(3) }, e)); if (G.events.length > 400) G.events.shift(); fxHook(e); }
// screen-space shader FX triggered by gameplay events (ripples, chromatic aberration pulses)
function ripple(x, y, s) { G.ripples.push({ x, y, t: 0, s }); if (G.ripples.length > 4) G.ripples.shift(); }
function fxHook(e) {
  if (e.e === 'kick') { ripple(R.tip.x, R.tip.y, .9); G.ca = Math.max(G.ca, .45); }
  else if (e.e === 'land' && e.grade === 'perfect') ripple(R.tip.x, R.tip.y, .55 + Math.min(.5, (e.mult || 1) * .05));
  else if (e.e === 'stomp' || e.e === 'super' || e.e === 'bounce') ripple(R.p.x, R.p.y, .5);
  else if (e.e === 'die') { G.ca = 1.2; ripple(R.p.x, R.p.y - 40, 1); }
  else if (e.e === 'bump' || e.e === 'rockhit') G.ca = Math.max(G.ca, .8);
  else if (e.e === 'summit') { ripple(R.p.x, R.p.y - 200, 1); G.ca = .6; }
}

// ---------- core sim ----------
function launch(c, perfect, passive) {
  const cc = Math.min(1, c), over = Math.max(0, c - 1);
  let sp = B.vMin + (B.vMax - B.vMin) * Math.pow(cc, B.chargeCurve) + over * B.vOver;
  if (perfect) sp *= B.perfectBoost;
  if (R.super && !passive) { sp *= B.superMul; R.super = false; R.superAir = true; float(R.p.x, R.p.y - 160, 'SUPER SPRING!', '#7dfcff', 46, 1); AU.superBoing(); shake(10); }
  else if (!passive) R.superAir = false;
  const d = dir();
  R.v.x = -d.x * sp; R.v.y = -d.y * sp;
  // spring extends: lift the body so the full-length tip starts on the roof, not inside it
  R.p.x = R.tip.x - d.x * (B.tipLen + 1); R.p.y = R.tip.y - d.y * (B.tipLen + 1);
  R.state = 'air'; R.om = 0; R.rot = 0; R.airT = 0; R.kicks = 0; R.takeoff = R.ground; R.c = 0; R.lastBounce = null;
  R.squash = -0.35 - 0.3 * cc; R.lastLaunchC = c; R.lastLaunchTh = R.th; if (!passive) R.launches++;
  I.airRefX = I.x;
  if (passive) { AU.boing(0, .35); return; }
  AU.boing(cc);
  puff(R.tip.x, R.tip.y, 6 + (cc * 8 | 0), '#ffffff', 140 + cc * 160);
  if (G.mode === 'start') { G.mode = 'play'; G.stormT = 0; }
  if (cc > .3) G.hints.charge = true;
  if (Math.abs(R.th) > .28 && R.launches > 1) G.hints.lean = true;
  ev({ e: 'launch', c: +c.toFixed(3), th: +R.th.toFixed(3), sp: Math.round(sp), perfect: !!perfect });
}
function land(r, tip) {
  const a = Math.abs(wrap(R.th));
  R.th = wrap(R.th);
  const impact = Math.max(0, R.v.y);
  R.tip.x = tip.x; R.tip.y = r.y;
  if (a > (r.kind === 'awning' ? B.driftOk : B.okAngle)) { die('wipeout', r); return; }
  R.lastGroundY = r.y;
  story(r);
  const flips = Math.floor((Math.abs(R.rot) + 0.8) / TAU);
  const hop = r === R.takeoff && R.airT < B.hopMinAir && R.kicks === 0 && flips === 0;
  R.state = 'ground'; R.ground = r; R.gt = 0; R.impact = impact; R.om = 0;
  R.v.x = 0; R.v.y = 0;
  const pressedAgo = G.t - I.pressT;
  R.timingPerfect = I.down && pressedAgo <= B.perfectWindowBefore && pressedAgo >= 0;
  R.stored = clamp(impact / B.vMax, 0, 1) * (R.timingPerfect ? B.storeFracPerfect : B.storeFrac);
  R.storeHold = R.timingPerfect ? B.storeHoldPerfect : 0;
  R.passiveC = clamp(impact / 2200, .15, .8);
  if (I.down) startCatch(); else R.catch = false;
  R.squash = 0.25 + Math.min(.35, impact / 5000);
  placeOnTip();
  if (r.crumble && r.fallT < 0) { r.fallT = B.crumbleDelay; }
  const big = impact > 900;
  puff(tip.x, r.y, big ? 12 : 5, '#ffffff', big ? 240 : 120);
  if (r.bouncy) r.boing = 1;
  if (hop) { if (r.bouncy) bounce(r, impact); else AU.thunk(.4); return; }
  // grade + score
  let pts = 0, label, col;
  const perfect = a <= B.perfectAngle;
  if (perfect) { label = 'PERFECT!'; col = '#ffe14d'; pts += B.perfectPts; }
  else { label = 'OK'; col = '#ffd9b0'; pts += B.okPts; }
  const tricks = [];
  if (flips > 0) { const front = (R.rot > 0) === (R.v.x >= 0 || R.lastVX >= 0); tricks.push((flips > 1 ? flips + 'x ' : '') + (front ? 'FRONTFLIP' : 'BACKFLIP')); pts += flips * B.flipPts * (flips > 1 ? 1.5 : 1); G.hints.spin = true; }
  if (R.kicks > 0) { tricks.push(R.kicks > 1 ? R.kicks + 'x WALL KICK' : 'WALL KICK'); pts += B.kickPts * R.kicks * (R.kicks + 1) / 2; }
  if (R.airT > 1.1) { pts += Math.round((R.airT - 1) * B.airPts); }
  if (R.timingPerfect) { tricks.push('REBOUND'); pts += B.reboundPts; }
  const mult = perfect ? G.combo : 1;
  if (perfect) G.combo = Math.min(B.comboMax, G.combo + 1); else G.combo = 1;
  pts = Math.round(pts * mult);
  G.trick += pts;
  if (!(r.summit && !G.summitDone)) {
    float(tip.x, r.y - 150, label, col, perfect ? 58 : 44);
    let yy = r.y - 98;
    for (const t of tricks) { float(tip.x, yy, t, '#ffffff', 34, 1.3); yy += 36; }
    float(tip.x, yy + 4, '+' + pts + (mult > 1 ? '  x' + mult : ''), '#ffd36a', 32, 1.2);
  }
  if (perfect) { G.hitStop = B.hitStopPerfect; AU.perfect(G.combo); sparks(tip.x, r.y, 14, '#ffe14d'); }
  AU.thunk(perfect ? .7 : .5);
  shake(B.shakeLand + Math.min(10, impact / 300));
  ev({ e: 'land', grade: perfect ? 'perfect' : 'ok', a: +a.toFixed(3), flips, kicks: R.kicks, pts, mult, timing: R.timingPerfect, rect: r.n, stomps: R.stomps });
  R.stomps = 0;
  if (r.summit && !G.summitDone) summitReached(r);
  if (r.bouncy) bounce(r, impact);
}
function bounce(r, impact) {
  const d = dir();
  const fresh = R.lastBounce !== r || R.timingPerfect; R.lastBounce = r;
  let sp = Math.min(impact * (r.kind === 'awning' ? B.driftRest : B.bounceRest) * (R.timingPerfect ? 1.12 : 1) + (fresh && r.kind !== 'awning' ? B.bounceKick : 0), B.bounceMax);
  if (sp < B.bounceSettle) return false;
  R.p.x = R.tip.x - d.x * (B.tipLen + 1); R.p.y = R.tip.y - d.y * (B.tipLen + 1);
  R.v.x = -d.x * sp; R.v.y = -d.y * sp;
  R.state = 'air'; R.rot = 0; R.airT = 0; R.kicks = 0; R.takeoff = r; R.c = 0; R.catch = false; R.squash = -.5; R.om = 0;
  I.airRefX = I.x;
  AU.boing(.55, .8); if (r.kind === 'cactus') AU.twang(); else puff(R.tip.x, r.y, 10, '#ffffff', 200);
  ev({ e: 'bounce', kind: r.kind, sp: Math.round(sp) });
  return true;
}
function startCatch() { R.catch = true; R.refX = I.x; R.refY = I.y; R.th0 = R.th; }
function kick(r, n, tip) {
  const d = dir();
  const sp = Math.max(B.kickMin, Math.hypot(R.v.x, R.v.y) * B.kickKeep);
  R.v.x = -d.x * sp; R.v.y = -d.y * sp - B.kickUpBias;
  // push the tip out of the face
  const pen = n.x ? (n.x > 0 ? (r.x + r.w - tip.x) : (tip.x - r.x)) : (n.y > 0 ? (r.y + r.h - tip.y) : (tip.y - r.y));
  R.p.x += n.x * (pen + 2); R.p.y += n.y * (pen + 2);
  R.kickCd = B.kickCooldown; R.kicks++;
  R.squash = 0.3;
  const hx = tip.x + n.x * pen, hy = tip.y + n.y * pen;
  sparks(hx, hy, 12, '#fff6a8'); puff(hx, hy, 6, '#ffffff', 160);
  shake(B.shakeKick);
  AU.kick(R.kicks);
  float(hx + n.x * 60, hy - 40, R.kicks > 1 ? 'KICK x' + R.kicks : 'KICK!', '#ffd2f0', 38, .8);
  G.hints.kick = true;
  ev({ e: 'kick', n: R.kicks, nx: n.x, ny: n.y, sp: Math.round(sp) });
}
function faceOf(prev, tip, r) {
  const mx = tip.x - prev.x, my = tip.y - prev.y;
  let best = null, bt = -1;
  if (prev.y <= r.y && my > 0) { const t = (r.y - prev.y) / my; if (t > bt) { bt = t; best = { x: 0, y: -1, top: true }; } }
  if (prev.y >= r.y + r.h && my < 0) { const t = (r.y + r.h - prev.y) / my; if (t > bt) { bt = t; best = { x: 0, y: 1 }; } }
  if (prev.x <= r.x && mx > 0) { const t = (r.x - prev.x) / mx; if (t > bt) { bt = t; best = { x: -1, y: 0 }; } }
  if (prev.x >= r.x + r.w && mx < 0) { const t = (r.x + r.w - prev.x) / mx; if (t > bt) { bt = t; best = { x: 1, y: 0 }; } }
  if (best) return best;
  const pens = [[tip.y - r.y, { x: 0, y: -1, top: true }], [r.y + r.h - tip.y, { x: 0, y: 1 }], [tip.x - r.x, { x: -1, y: 0 }], [r.x + r.w - tip.x, { x: 1, y: 0 }]];
  pens.sort((a, b) => a[0] - b[0]);
  return pens[0][1];
}
// input mapping (inversion + air-spin deadzone/curve); the inverse helpers are used by the test bot
const leanFromDx = dx => dx * B.groundLean * (B.aimInvert ? -1 : 1);
const dxForLean = dth => dth / B.groundLean * (B.aimInvert ? -1 : 1);
function spinFromDx(dx) { const d = dx * (B.airSpinInvert ? -1 : 1), m = Math.max(0, Math.abs(d) - B.airSpinDead); return Math.sign(d) * B.airSpinMax * Math.pow(Math.min(1, m / B.airSpinRange), B.airSpinCurve); }
function dxForSpin(rate) { const u = clamp(Math.abs(rate) / B.airSpinMax, 0, 1); const d = Math.sign(rate) * (u > 0 ? B.airSpinDead + B.airSpinRange * Math.pow(u, 1 / B.airSpinCurve) : 0); return d * (B.airSpinInvert ? -1 : 1); }
function airStep(dt, S) {
  if (I.down && G.mode !== 'start') {
    const tgt = spinFromDx(I.x - I.airRefX);
    R.om += (tgt - R.om) * (1 - Math.exp(-B.airSpinResp * dt));
    R.om *= Math.exp(-B.airSpinHoldDamp * dt);
  } else R.om *= Math.exp(-B.airSpinDamp * dt);
  R.v.y = Math.min(R.v.y + B.gravity * dt, B.maxFall);
  const prev = tipPos();
  R.lastVX = R.v.x;
  R.p.x += R.v.x * dt; R.p.y += R.v.y * dt; R.th += R.om * dt; R.rot += R.om * dt;
  R.airT += dt; R.kickCd -= dt;
  let tip = tipPos();
  for (const r of S) {
    if (r === R.takeoff && R.airT < 0.06) continue;
    if (!inRect(tip, r)) continue;
    if (r.hazard) { die('cactus', r, null); return; }
    const n = faceOf(prev, tip, r);
    if (n.top) {
      if (R.v.y > -80) { land(r, tip); return; }
      continue;
    }
    const d = dir();
    const into = -(d.x * n.x + d.y * n.y);
    if (R.kickCd <= 0 && into > B.kickMinDot) { kick(r, n, tip); tip = tipPos(); }
    else if (n.x && tip.y - r.y < B.cornerHelp) {
      // corner forgiveness: a tip clipping the top corner of a ledge pops up onto it instead of losing speed
      R.p.y -= (tip.y - r.y) + 1;
      if (R.v.y > 0) { tip = tipPos(); tip.y = r.y; land(r, tip); return; }
      tip = tipPos();
    }
    else {
      const pen = n.x ? (n.x > 0 ? (r.x + r.w - tip.x) : (tip.x - r.x)) : (r.y + r.h - tip.y);
      R.p.x += n.x * (pen + .5); R.p.y += n.y * (pen + .5);
      const vn = R.v.x * n.x + R.v.y * n.y; if (vn < 0) { R.v.x -= vn * n.x; R.v.y -= vn * n.y; }
      tip = tipPos();
    }
  }
  // body push-out (torso brushing a ledge is not fatal)
  const bc = { x: R.p.x - dir().x * 20, y: R.p.y - dir().y * 20 };
  for (const r of S) {
    const h = circRect(bc, B.bodyR, r); if (!h) continue;
    if (r.hazard) { die('cactus', r, h); return; }
    let dl = Math.hypot(h.dx, h.dy);
    let nx, ny;
    if (dl < 1e-3) { nx = 0; ny = -1; dl = 0; } else { nx = h.dx / dl; ny = h.dy / dl; }
    // ledge forgiveness: torso dropping onto a roof edge with the tip just off it -> step onto the roof
    if (r.type === 'plat' && R.v.y > 0 && ny < -0.5 && Math.abs(wrap(R.th)) < B.okAngle) {
      const t0 = tipPos(); const ex = t0.x < r.x ? r.x + 6 : t0.x > r.x + r.w ? r.x + r.w - 6 : t0.x;
      if (Math.abs(ex - t0.x) < B.edgeHelp) { R.p.x += ex - t0.x; R.p.y -= (t0.y - r.y); const t1 = tipPos(); t1.y = r.y; land(r, t1); return; }
    }
    const push = B.bodyR - dl; R.p.x += nx * push; R.p.y += ny * push;
    const vn = R.v.x * nx + R.v.y * ny; if (vn < 0) { R.v.x -= vn * nx; R.v.y -= vn * ny; }
  }
  checkHead(S);
}
function checkHead(S) {
  const h = headPos();
  for (const r of S) { const c = circRect(h, B.headR, r); if (c) { die(r.hazard ? 'cactus' : 'bonk', r, c); return true; } }
  return false;
}
function groundStep(dt, S) {
  R.gt += dt;
  const r = R.ground;
  if (!r.active) { R.state = 'air'; R.v.x = 0; R.v.y = r.vy || 0; R.rot = 0; R.airT = 0; R.kicks = 0; R.takeoff = null; R.catch = false; return; }
  R.tip.y = r.y;
  if (!R.catch && I.down && I.justPressed) {
    if (R.gt <= B.perfectWindowAfter && R.impact > 600) { R.timingPerfect = true; R.stored = clamp(R.impact / B.vMax, 0, 1) * B.storeFracPerfect; R.storeHold = B.storeHoldPerfect; }
    startCatch();
  }
  if (R.catch) {
    const cd = clamp((I.y - R.refY) / B.chargePx, 0, 1);
    if (R.storeHold > 0) R.storeHold -= dt; else R.stored *= Math.pow(0.5, dt / B.storeHalfLife);
    R.c = Math.min(B.maxCharge, cd + R.stored);
    R.th = clamp(R.th0 + leanFromDx(I.x - R.refX), -B.leanMax, B.leanMax);
    AU.charge(Math.min(1, R.c), true);
    if (!I.down) { AU.charge(0, false); placeOnTip(); launch(R.c, R.timingPerfect && R.gt < 0.6); return; }
  } else {
    const T = B.passiveTime, k = Math.min(1, R.gt / T);
    R.c = Math.sin(Math.PI * k) * R.passiveC;
    R.th = lerp(R.th, R.th * B.passiveRight, Math.min(1, dt / T));
    if (R.gt >= T) {
      R.c = 0; placeOnTip();
      const sp = clamp(R.impact * B.passiveRest, B.vMin, B.passiveMax);
            launch(0, false, true);
      const d = dir(); R.v.x = -d.x * sp; R.v.y = -d.y * sp;
      return;
    }
  }
  placeOnTip();
  checkHead(S);
}
function die(why, r, c) {
  if (R.state === 'dead') return;
  AU.charge(0, false);
  R.state = 'dead'; G.mode = 'dead'; G.deadT = 0; G.why = why;
  const d = dir();
  const h = headPos();
  let px = 0, py = -1;
  if (c) { const l = Math.hypot(c.dx, c.dy) || 1; px = c.dx / l; py = c.dy / l; if (!c.dx && !c.dy) { px = 0; py = 1; } }
  const bv = { x: R.v.x * .35 + px * 380, y: R.v.y * .35 + py * 380 - 520 };
  R.rag = {
    body: { x: R.p.x, y: R.p.y, vx: bv.x, vy: bv.y, th: R.th, om: (fx() < .5 ? -1 : 1) * (7 + fx() * 6) },
    stick: { x: R.p.x + d.x * 20, y: R.p.y + d.y * 20, vx: R.v.x * .5 - bv.x * .4, vy: -700 - fx() * 300, th: R.th, om: (fx() < .5 ? -1 : 1) * (10 + fx() * 8) },
  };
  if (why === 'bonk') {
    float(h.x, h.y - 70, 'BONK!', '#ff6a5e', 72, 1.4); sparks(h.x, h.y, 18, '#fff'); stars(h.x, h.y);
    shake(B.shakeBonk); G.hitStop = .14; AU.bonk();
  } else if (why === 'cactus') {
    float(h.x, h.y - 70, 'OUCH! CACTUS!', '#ff6a5e', 56, 1.4); sparks(h.x, h.y, 16, '#ffd59a'); stars(h.x, h.y);
    shake(B.shakeBonk); G.hitStop = .14; AU.bonk();
  } else if (why === 'rock') {
    float(h.x, h.y - 70, 'ROCK ON THE HEAD!', '#ff6a5e', 50, 1.4); sparks(h.x, h.y, 18, '#ffd59a'); stars(h.x, h.y);
    shake(B.shakeBonk); G.hitStop = .14; AU.bonk();
  } else if (why === 'wipeout') {
    float(R.p.x, R.p.y - 120, 'WIPEOUT!', '#ff9d4d', 64, 1.4); puff(R.tip.x, R.tip.y, 14, '#fff', 260); shake(14); AU.bonk(.7);
  } else if (why === 'storm') {
    float(R.p.x, R.p.y - 120, 'BURIED IN SAND!', '#ffb46a', 56, 1.4); AU.thunder(); shake(16); G.flash = .35;
  } else if (why === 'fell') {
    float(R.p.x, R.p.y - 160, 'AAAAA!', '#fff', 60, 1.2); AU.fall();
  }
  G.combo = 1;
  const hm = Math.floor(G.maxH);
  G.score = G.trick + hm * B.heightPts;
  if (hm > G.best) { G.best = hm; G.newBest = true; store.set('best', G.best); }
  if (G.score > G.bestScore) { G.bestScore = G.score; store.set('bestScore', G.bestScore); }
  store.set('hints', G.hints);
  ev({ e: 'die', why, h: hm, score: G.score });
}
function stars(x, y) { for (let i = 0; i < 5; i++) G.parts.push({ x, y, vx: 0, vy: 0, life: 1.6, max: 1.6, s: 14, col: '#ffe14d', t: 'star', ph: i / 5 * TAU, cx: x, cy: y }); }
function ragStep(dt, S) {
  const g = R.rag; if (!g) return;
  for (const o of [g.body, g.stick]) {
    o.vy += B.gravity * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.th += o.om * dt;
    if (G.why === 'storm') { o.vx += (o.x > G.storm.x ? 900 : -900) * dt; o.vy -= 1800 * dt; }
    for (const r of S) { if (inRect(o, r) && o.vy > 0 && o.y - o.vy * dt <= r.y + 2) { o.y = r.y; o.vy *= -.35; o.vx *= .7; o.om *= .6; } }
  }
}


// ---------- story beats (in-world, never blocking) ----------
function story(r) {
  if (r.pi != null) G.riderS = Math.max(G.riderS, G.pathS[r.pi] || 0);
  if (r.note && !r.noteSeen) { r.noteSeen = true; G.noteGlow = { r, t: 0 }; AU.chime(); ev({ e: 'note', alt: Math.round(r.alt) }); }
  if (r.camp != null && G.campReached <= r.camp) {
    G.campReached = r.camp + 1; G.noteGlow = { r, t: 0 };
    float(r.x + r.w / 2, r.y - 260, CAMPS[r.camp].name + ' REACHED', '#ffd37a', 46, 2.2);
    float(r.x + r.w / 2, r.y - 212, 'retry from here', '#ffffff', 28, 2.2);
    G.trick += B.campPts; AU.chime(true);
    G.storm.s = Math.min(G.storm.s, G.riderS - B.stormBehind);
    ev({ e: 'camp', i: r.camp });
  }
}
function summitReached(r) {
  G.summitDone = true; G.summitT = 0; r.flagT = 0;
  G.trick += B.summitPts; G.summits++; store.set('summits', G.summits);
  const cx = r.x + r.w / 2;
  const mm = Math.floor(G.runT / 60), ss = Math.floor(G.runT % 60);
  G.summitMsg = 'summit in ' + mm + ':' + (ss < 10 ? '0' : '') + ss + (G.campStart ? ' from camp ' + G.campStart : '') + '  -  keep going!';
  G.noteGlow = null;
  for (let i = 0; i < 70; i++) { const a = -Math.PI / 2 + (fx() - .5) * 2.2, s = 500 + fx() * 900; G.parts.push({ x: cx + 60, y: r.y - 200, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1.8 + fx(), max: 2.8, s: 8 + fx() * 6, col: ['#ff5a4a', '#ffd23f', '#ff9a3c', '#ffe9cc', '#c94d8a'][i % 5], t: 'confetti', rot: fx() * 6 }); }
  G.storm.s = Math.min(G.storm.s, G.riderS - B.stormBehind * 2);
  G.hitStop = .25; AU.fanfare(); shake(8);
  ev({ e: 'summit', t: +G.runT.toFixed(1) });
}

// ---------- per-tick update ----------
function nextWaypoint() { if (R.ground && R.ground.pi != null) G.lastPi = R.ground.pi; return G.path[Math.min((G.lastPi || 0) + 1, G.path.length - 1)]; }
function birdPos(b, t) { return { x: b.x0 + Math.sin(t * .9 + b.ph) * b.amp, y: b.y0 + Math.sin(t * 3.1 + b.ph) * 12 }; }
function step(dt) {
  G.t += dt;
  const S = solids();
  for (const r of G.rects) {
    if (r.fallT >= 0) { r.fallT -= dt; if (r.fallT < 0 && r.active) { r.active = false; r.fallen = true; r.vy = 0; puff(r.x + r.w / 2, r.y + r.h, 16, '#d9c3a0', 260); AU.crumble(); } }
    if (r.fallen) { r.vy += B.gravity * .7 * dt; r.y += r.vy * dt; }
    if (r.boing) r.boing = Math.max(0, r.boing - dt * 2.5);
  }
  if (R.state === 'air') { for (let i = 0; i < 2 && R.state === 'air'; i++) airStep(dt / 2, S); }
  else if (R.state === 'ground') groundStep(dt, S);
  else ragStep(dt, S);
  I.justPressed = false;
  // birds
  for (const b of G.birds) {
    if (!b.alive) { b.dead += dt; b.vy += 1800 * dt; b.y += b.vy * dt; b.rot = (b.rot || 0) + (b.spin || 1.5) * dt; continue; }
    const bp = birdPos(b, G.t); b.x = bp.x; b.y = bp.y; b.face = Math.cos(G.t * .9 + b.ph) >= 0 ? 1 : -1;
  }
  R.bumpCd -= dt;
  if (R.state === 'air') {
    const tp = tipPos(), hp = headPos();
    for (const b of G.birds) {
      if (!b.alive) continue;
      // Modelr vulture colliders: per-frame stomp line (tip crossing it while falling) + hurt box (wings are cosmetic)
      const f = vultFrame(b, G.t), fc = b.face || 1, ly = b.y + VULT.stompY[f];
      const lx0 = b.x + Math.min(VULT.sx0 * fc, VULT.sx1 * fc) - B.vultStompPad, lx1 = b.x + Math.max(VULT.sx0 * fc, VULT.sx1 * fc) + B.vultStompPad;
      const prevTy = tp.y - R.v.y * dt * 1.5;
      if (R.v.y > 0 && tp.x > lx0 && tp.x < lx1 && tp.y >= ly - 10 && prevTy <= ly + 6) {
        b.alive = false; b.vy = -200; b.spin = (fx() - .5) * 3; R.v.y = -B.stompV; R.v.x *= .85; R.stomps++; R.kickCd = 0;
        G.trick += B.stompPts * G.combo; float(b.x, b.y - 60, 'STOMP! +' + B.stompPts * G.combo, '#fff3a8', 38, .9);
        for (let i = 0; i < 10; i++) G.parts.push({ x: b.x, y: b.y, vx: (fx() - .5) * 400, vy: (fx() - .7) * 400, life: .9, max: .9, s: 7, col: '#f4f1ea', t: 'feather', rot: fx() * 6 });
        AU.stomp(); shake(6); ev({ e: 'stomp' });
        continue;
      }
      const h = VULT.hurt[f], bx0 = b.x + Math.min(h[0] * fc, h[2] * fc), bx1 = b.x + Math.max(h[0] * fc, h[2] * fc), by0 = b.y + h[1], by1 = b.y + h[3];
      const cbox = (x, y, rr) => { const qx = clamp(x, bx0, bx1), qy = clamp(y, by0, by1); return (x - qx) ** 2 + (y - qy) ** 2 < rr * rr; };
      if (R.bumpCd <= 0 && (cbox(hp.x, hp.y, B.headR) || cbox(R.p.x, R.p.y - 20, B.bodyR) || cbox(tp.x, tp.y, 6))) {
        const s = R.p.x >= b.x ? 1 : -1; R.v.x = s * 260; R.v.y = Math.min(R.v.y, -B.bumpUp); R.om += s * 4; R.bumpCd = .6; b.vx0 = -s;
        float(b.x, b.y - 50, 'SQUAWK!', '#ffffff', 32, .7); AU.squawk(); shake(5); ev({ e: 'bump' });
      }
    }
    if (R.p.y > R.lastGroundY + B.fallDepth) die('fell');
  }
  stepWeeds(dt, S); stepRocks(dt); scarfStep(dt);
  for (const r of G.ripples) r.t += dt / .9; G.ripples = G.ripples.filter(r => r.t < 1);
  G.ca = Math.max(0, G.ca - dt * 2.2);
  // super spring pickups
  if (R.state !== 'dead') for (const p of G.pickups) {
    if (p.taken) continue;
    const dx = p.x - R.p.x, dy = p.y - (R.p.y - 20);
    if (dx * dx + dy * dy < 56 * 56) { p.taken = true; R.super = true; AU.power(); sparks(p.x, p.y, 16, '#7dfcff'); float(p.x, p.y - 50, 'SUPER SPRING!', '#7dfcff', 38, 1.2); float(p.x, p.y - 12, 'next jump goes huge', '#ffffff', 24, 1.2); ev({ e: 'super' }); }
  }
  // coins
  if (R.state !== 'dead') for (const c of G.coins) {
    if (c.taken) continue;
    const dx = c.x - R.p.x, dy = c.y - (R.p.y - 20);
    if (dx * dx + dy * dy < 52 * 52) { c.taken = true; G.coinsGot++; G.trick += B.coinPts; AU.coin(); sparks(c.x, c.y, 8, '#ffd84d'); float(c.x, c.y - 30, '+' + B.coinPts, '#ffe14d', 28, .6); ev({ e: 'coin' }); }
  }
  // storm chaser follows the trail
  if (G.mode === 'play') {
    G.runT += dt; G.stormT += dt;
    if (G.summitT >= 0) G.summitT += dt;
    const celebrating = G.summitT >= 0 && G.summitT < 4;
    if (G.stormT > B.stormDelay && !celebrating) {
      const alt = Math.max(0, -R.lastGroundY / B.pxPerM);
      let sp = Math.min(B.stormMax, B.stormBase + alt * B.stormRamp);
      const lag = G.riderS - G.storm.s;
      if (lag > B.stormLag) sp += (lag - B.stormLag) * B.stormCatch;
      G.storm.s += sp * dt; G.storm.sp = sp;
    }
    const sp = pathPos(G.storm.s); G.storm.x = sp.x; G.storm.y = sp.y;
    const d = Math.hypot(R.p.x - G.storm.x, R.p.y - G.storm.y);
    G.stormNear = clamp(1 - (d - B.stormR) / 900, 0, 1);
    if (R.state !== 'dead' && d < B.stormR * B.stormKill) die('storm');
    G.maxH = Math.max(G.maxH, -R.tip.y / B.pxPerM);
    G.score = G.trick + Math.floor(G.maxH) * B.heightPts;
  } else if (G.mode === 'start') { const sp = pathPos(G.storm.s); G.storm.x = sp.x; G.storm.y = sp.y; G.stormNear = 0; }
  if (G.mode === 'dead') G.deadT += dt;
  AU.storm(G.mode === 'play' ? G.stormNear : 0);
  if (G.noteGlow) { G.noteGlow.t += dt; if (G.noteGlow.t > 5) G.noteGlow = null; }
  G.flash = Math.max(0, G.flash - dt * 2.5);
  if (G.mode === 'play' && G.stormNear > .35 && fx() < dt * 0.5 * G.stormNear) { AU.thunder(.25 * G.stormNear); }
  // dusty plume trailing the rider
  if (R.state === 'air' && G.mode !== 'dead') { const sp = Math.hypot(R.v.x, R.v.y); if (sp > 250 && fx() < dt * 100) { const tp = tipPos(); G.parts.push({ x: lerp(tp.x, R.p.x, fx()) + (fx() - .5) * 10, y: lerp(tp.y, R.p.y, fx()), vx: -R.v.x * .12 + (fx() - .5) * 40, vy: -R.v.y * .12 + (fx() - .5) * 40, life: .6 + fx() * .5, max: 1.1, s: 7 + fx() * 7, t: 'smoke' }); } }
  // particles / texts
  for (const p of G.parts) {
    p.life -= dt;
    if (p.t === 'star') { p.ph += dt * 5; p.x = p.cx + Math.cos(p.ph) * 34; p.y = p.cy - 50 + Math.sin(p.ph) * 10; if (R.rag) { p.cx = R.rag.body.x; p.cy = R.rag.body.y - 40; } continue; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.t === 'smoke') { p.vx *= Math.exp(-2.5 * dt); p.vy = p.vy * Math.exp(-2.5 * dt) - 20 * dt; continue; }
    if (p.t === 'dust') { p.vx *= Math.exp(-4 * dt); p.vy *= Math.exp(-4 * dt); p.vy -= 30 * dt; }
    else if (p.t === 'confetti' || p.t === 'feather') { p.vx *= Math.exp(-2 * dt); p.vy = p.vy * Math.exp(-2 * dt) + 500 * dt; p.rot += dt * 8; }
    else p.vy += 1400 * dt;
  }
  G.parts = G.parts.filter(p => p.life > 0);
  if (G.parts.length > 400) G.parts.splice(0, G.parts.length - 400);
  for (const t of G.texts) { t.life -= dt; t.y -= 40 * dt; }
  G.texts = G.texts.filter(t => t.life > 0);
  if (R.state === 'air') { R.trail.push({ x: R.p.x, y: R.p.y }); if (R.trail.length > 14) R.trail.shift(); }
  else if (R.trail.length) R.trail.shift();
  R.squash *= Math.exp(-10 * dt);
  G.hintT = G.hintT || {};
  for (const k in G.hintA) { const want = hintWanted(k); if (want && G.mode === 'play') { G.hintT[k] = (G.hintT[k] || 0) + dt; if (G.hintT[k] > 7) G.hints[k] = true; } G.hintA[k] = clamp(G.hintA[k] + (want ? dt * 3 : -dt * 3), 0, 1); }
  // camera: both axes, leads toward motion and the next waypoint
  let fxp = R.p.x, fyp = R.p.y;
  if (R.state === 'dead' && R.rag) { fxp = R.rag.body.x; fyp = Math.min(R.rag.body.y, R.lastGroundY + 400); }
  let lx = 0, ly = 0;
  if (R.state === 'air') { lx = clamp(R.v.x * 0.2, -170, 170); ly = clamp(R.v.y * 0.12, -180, 140); }
  else if (R.state === 'ground') { const w = nextWaypoint(); lx = clamp((w.x - R.p.x) * .3, -170, 170); ly = clamp((w.y - R.p.y) * .3, -220, 60); }
  let tx = fxp + lx - VW / 2, ty = fyp + ly - VH * 0.58;
  if (G.mode === 'start' && !G.campStart) { tx = R.p.x - VW / 2 + 10; ty = R.p.y - VH * 0.64; }
  const k = 1 - Math.exp(-4.5 * dt);
  G.cam.x += (tx - G.cam.x) * k; G.cam.y += (ty - G.cam.y) * k;
  G.cam.shake *= Math.exp(-9 * dt);
  ensureLevel();
}
function hintWanted(k) {
  if (G.hints[k]) return false;
  if (k === 'charge') return G.mode === 'start' || (R.state === 'ground' && G.mode === 'play' && R.gt > .3);
  if (k === 'lean') return G.hints.charge && R.state === 'ground' && G.mode === 'play' && R.gt > .25;
  if (k === 'kick') return G.hints.lean && R.state === 'air' && G.mode === 'play' && R.takeoff && R.takeoff.chim;
  if (k === 'spin') return G.hints.kick && R.state === 'air' && G.mode === 'play' && R.airT > .25;
  return false;
}

// ---------- tumbleweeds: blow in from the left (the storm side), bounce over the rocks ----------
function knock(dirx, up) {
  if (R.state === 'ground') { R.state = 'air'; R.rot = 0; R.airT = 0; R.kicks = 0; R.takeoff = R.ground; R.c = 0; R.catch = false; I.airRefX = I.x; AU.charge(0, false); }
  R.v.x = dirx; R.v.y = Math.min(R.v.y, -up); R.om += Math.sign(dirx) * 3; R.bumpCd = .6;
}
function stepWeeds(dt, S) {
  const alt = -R.lastGroundY / B.pxPerM;
  if (B.weeds && G.mode === 'play' && alt > B.weedStart && alt < B.weedEnd) {
    G.weedT -= dt;
    if (G.weedT <= 0) { G.weedT = B.weedPerMin + fx() * (B.weedPerMax - B.weedPerMin); G.weeds.push({ x: G.cam.x - 60, y: G.cam.y + VH * (.25 + fx() * .35), vx: B.weedV * (.8 + fx() * .4), vy: 0, rot: 0, alive: true, dead: 0 }); }
  }
  const tp = tipPos(), hp = headPos();
  for (const w of G.weeds) {
    if (!w.alive) { w.dead += dt; w.vy += 1400 * dt; w.y += w.vy * dt; w.x += w.vx * dt * .3; continue; }
    w.vy = Math.min(w.vy + B.gravity * .55 * dt, 1500); w.x += w.vx * dt; w.y += w.vy * dt; w.rot += w.vx * dt * B.weedSpin;
    for (const r of S) { if (!r.active) continue; if (w.x > r.x - 6 && w.x < r.x + r.w + 6 && w.y + B.weedGround > r.y && w.y < r.y + 30 && w.vy > 0) { w.y = r.y - B.weedGround; w.vy = -(420 + fx() * 380); } }
    if (R.state === 'dead') continue;
    const dx = tp.x - w.x, dy = tp.y - w.y;
    if (R.state === 'air' && R.v.y > 0 && dx * dx + dy * dy < (B.weedR + 10) ** 2 && tp.y < w.y + 4) {
      w.alive = false; w.vy = -300; R.v.y = -B.stompV * .9; R.stomps++; R.kickCd = 0;
      G.trick += B.stompPts * G.combo; float(w.x, w.y - 60, 'TUMBLE! +' + B.stompPts * G.combo, 'warm', 36, .9);
      puff(w.x, w.y, 10, '#e0b07a', 220); AU.stomp(); shake(5); ev({ e: 'stomp', what: 'weed' }); continue;
    }
    const bx = R.p.x - w.x, by = R.p.y - 20 - w.y, hx = hp.x - w.x, hy = hp.y - w.y;
    if (R.bumpCd <= 0 && (bx * bx + by * by < (B.weedR + B.bodyR) ** 2 || hx * hx + hy * hy < (B.weedR + B.headR) ** 2)) {
      knock(Math.max(280, w.vx * .9), 420); w.vx *= -.4;
      float(w.x, w.y - 50, 'WHUMP!', 'warm', 32, .7); AU.squawk(); shake(5); ev({ e: 'bump', what: 'weed' });
    }
  }
  G.weeds = G.weeds.filter(w => (w.alive || w.dead < 1.5) && w.x < G.cam.x + VW + 400 && w.y < G.cam.y + VH + 600);
}
// ---------- falling rocks: chimneys shed stones (dust trickle warns first) ----------
function stepRocks(dt) {
  if (G.mode === 'play') for (const sp of G.spawners) {
    const inside = R.p.x > sp.x0 - 260 && R.p.x < sp.x1 + 260 && R.p.y < sp.yBot + 50 && R.p.y > sp.yTop - 200;
    if (!inside) continue;
    sp.t -= dt;
    if (sp.t <= B.rockWarn && !sp.warn) { sp.warn = true; sp.wx = sp.x0 + fx() * (sp.x1 - sp.x0); }
    if (sp.warn && fx() < dt * 30) G.parts.push({ x: sp.wx + (fx() - .5) * 20, y: G.cam.y - 10, vx: 0, vy: 300 + fx() * 200, life: .8, max: .8, s: 4, col: '#d9a46a', t: 'grain' });
    if (sp.t <= 0) { sp.t = sp.per; sp.warn = false; { const v = fx() < .5 ? 0 : 1, sc = .85 + fx() * .35; G.rocks.push({ x: sp.wx, y: G.cam.y - 60, vy: 200, rot: fx() * 6, om: (fx() - .5) * 8, k: v ? 'rock_fall_b' : 'rock_fall_a', sc, s: (v ? 21.0 : 24.4) * sc, alive: true }); } AU.crumble(); }
  }
  const hp = headPos();
  for (const k of G.rocks) {
    if (!k.alive) continue;
    k.vy = Math.min(k.vy + B.gravity * .8 * dt, 2200); k.y += k.vy * dt; k.rot += k.om * dt;
    for (const r of G.rects) if (r.active && k.x > r.x && k.x < r.x + r.w && k.y + k.s > r.y && k.y < r.y + r.h && k.y - k.vy * dt + k.s <= r.y + 2) { k.alive = false; puff(k.x, r.y, 10, '#c99a6a', 220); AU.thunk(.25); break; }
    if (!k.alive || R.state === 'dead') continue;
    const hx = hp.x - k.x, hy = hp.y - k.y, bx = R.p.x - k.x, by = R.p.y - 20 - k.y;
    if (hx * hx + hy * hy < (k.s + B.headR) ** 2) { k.alive = false; ev({ e: 'rockhit', head: true }); die('rock'); }
    else if (R.bumpCd <= 0 && bx * bx + by * by < (k.s + B.bodyR) ** 2) { k.alive = false; knock(R.p.x >= k.x ? 300 : -300, 200); R.v.y = Math.max(R.v.y, 300); puff(k.x, k.y, 12, '#c99a6a', 260); shake(8); AU.bonk(.5); ev({ e: 'rockhit', head: false }); }
  }
  G.rocks = G.rocks.filter(k => k.alive && k.y < G.cam.y + VH + 400);
}

// ---------- input ----------
function toLogical(e) { const b = cv.getBoundingClientRect(); return { x: (e.clientX - b.left) * VW / b.width, y: (e.clientY - b.top) * VH / b.height }; }
let activeId = null;
function onDown(e) {
  e.preventDefault();
  AU.unlock();
  const p = toLogical(e);
  if (p.x > VW - 90 && p.y < 90) { AU.toggle(); return; }
  if (activeId !== null) return;
  activeId = e.pointerId;
  try { cv.setPointerCapture(e.pointerId); } catch (_) {}
  pressAt(p.x, p.y);
}
function pressAt(x, y) {
  if (G.mode === 'dead') { if (G.deadT > .7) { reset(G.seedArg, G.campReached); } else return; }
  I.down = true; I.x = I.ax = x; I.y = I.ay = y; I.pressT = G.t; I.justPressed = true; I.airRefX = x;
  if (R.state === 'ground' && R.catch) { R.refX = x; R.refY = y; R.th0 = R.th; }
}
function moveTo(x, y) { if (!I.down) return; I.x = x; I.y = y; }
function releaseAt() { I.down = false; }
function onMove(e) { if (e.pointerId !== activeId) return; e.preventDefault(); const p = toLogical(e); moveTo(p.x, p.y); }
function onUp(e) { if (e.pointerId !== activeId) return; e.preventDefault(); activeId = null; releaseAt(); }
cv.addEventListener('pointerdown', onDown, { passive: false });
cv.addEventListener('pointermove', onMove, { passive: false });
cv.addEventListener('pointerup', onUp, { passive: false });
cv.addEventListener('pointercancel', onUp, { passive: false });
for (const ev2 of ['touchstart', 'touchmove', 'touchend', 'gesturestart', 'dblclick']) document.addEventListener(ev2, e => e.preventDefault(), { passive: false });
document.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('blur', () => { if (I.down) { activeId = null; releaseAt(); } });


// ---------- audio (WebAudio synth) ----------
const AU = (() => {
  let ac = null, master = null, sfxG = null, musG = null, nbuf = null, muted = store.get('muted', false);
  let chO = null, chG = null, stG = null, musicOn = false, nextT = 0, stepI = 0, timer = null;
  function unlock() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    ac = new C();
    master = ac.createGain(); master.gain.value = muted ? 0 : 0.8; master.connect(ac.destination);
    sfxG = ac.createGain(); sfxG.gain.value = 0.9; sfxG.connect(master);
    musG = ac.createGain(); musG.gain.value = 0.22; musG.connect(master);
    nbuf = ac.createBuffer(1, ac.sampleRate * 1, ac.sampleRate);
    const d = nbuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    chO = ac.createOscillator(); chO.type = 'sawtooth'; chG = ac.createGain(); chG.gain.value = 0;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700;
    chO.connect(lp); lp.connect(chG); chG.connect(sfxG); chO.start();
    const ns = ac.createBufferSource(); ns.buffer = nbuf; ns.loop = true; const nl = ac.createBiquadFilter(); nl.type = 'lowpass'; nl.frequency.value = 220;
    stG = ac.createGain(); stG.gain.value = 0; ns.connect(nl); nl.connect(stG); stG.connect(sfxG); ns.start();
    startMusic();
  }
  function tone(type, f0, f1, dur, vol, when = 0, dest) {
    if (!ac) return; const t = ac.currentTime + when;
    const o = ac.createOscillator(), g = ac.createGain(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || sfxG); o.start(t); o.stop(t + dur + .02);
  }
  function noise(dur, vol, f, when = 0, type = 'lowpass', dest, f1) {
    if (!ac) return; const t = ac.currentTime + when;
    const s = ac.createBufferSource(); s.buffer = nbuf; const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t);
    if (f1) fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ac.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(dest || sfxG); s.start(t, Math.random() * .5); s.stop(t + dur + .02);
  }
  // music: tiny upbeat loop
  const BPM = 124, SPB = 60 / BPM / 4;
  const prog = [[48, 55, 60, 64], [45, 52, 57, 60], [41, 48, 53, 57], [43, 50, 55, 59]];
  const mel = [72, 0, 76, 0, 79, 0, 76, 74, 72, 0, 69, 0, 72, 74, 0, 0, 69, 0, 72, 0, 77, 0, 76, 72, 74, 0, 71, 0, 74, 76, 0, 0];
  const mf = m => 440 * Math.pow(2, (m - 69) / 12);
  function schedule() {
    if (!ac) return;
    while (nextT < ac.currentTime + 0.15) {
      const i = stepI % 64, bar = Math.floor(i / 16), ch = prog[bar], s16 = i % 16, when = nextT - ac.currentTime;
      if (s16 % 4 === 0) noise(.06, .5, 120, when, 'lowpass', musG);
      if (s16 % 4 === 2) noise(.03, .35, 7000, when, 'highpass', musG);
      if (s16 % 8 === 4) noise(.09, .3, 1800, when, 'bandpass', musG);
      if (s16 % 2 === 0) tone('triangle', mf(ch[0] - 12 + (s16 % 8 === 6 ? 12 : 0)), mf(ch[0] - 12 + (s16 % 8 === 6 ? 12 : 0)), .16, .5, when, musG);
      if (s16 === 2 || s16 === 6 || s16 === 10 || s16 === 14) for (let k = 1; k < 4; k++) tone('square', mf(ch[k]), mf(ch[k]), .07, .045, when, musG);
      const m = mel[(stepI >> 1) % 32]; if (stepI % 2 === 0 && m && Math.floor(stepI / 64) % 2 === 1) tone('triangle', mf(m), mf(m), .14, .16, when, musG);
      nextT += SPB; stepI++;
    }
  }
  function startMusic() { if (musicOn) return; musicOn = true; nextT = ac.currentTime + .1; timer = setInterval(schedule, 40); }
  return {
    unlock,
    toggle() { muted = !muted; store.set('muted', muted); if (master) master.gain.value = muted ? 0 : 0.8; },
    get muted() { return muted; },
    boing(c, v = 1) { tone('triangle', 150 + c * 90, 480 + c * 700, .2 + c * .15, .5 * v); tone('sine', 300 + c * 200, 900 + c * 900, .12 + c * .1, .2 * v, .02); },
    thunk(v = .5) { noise(.08, v, 700); tone('sine', 150, 55, .12, v * .9); },
    perfect(n) { const b = 660 * Math.pow(1.06, Math.min(8, n)); tone('triangle', b, b, .09, .25); tone('triangle', b * 1.26, b * 1.26, .09, .22, .06); tone('triangle', b * 1.5, b * 1.5, .16, .22, .12); },
    kick(n) { noise(.05, .6, 2600, 0, 'bandpass'); tone('square', 260 + n * 40, 760 + n * 90, .13, .16); tone('triangle', 200, 600, .2, .3); },
    bonk(v = 1) { tone('square', 880, 110, .28, .22 * v); tone('sine', 240, 70, .35, .5 * v); noise(.12, .5 * v, 1500); tone('triangle', 1400, 1350, .5, .1 * v, .05); },
    coin() { tone('square', 988, 988, .05, .09); tone('square', 1319, 1319, .14, .09, .05); },
    splash(v = 1) { noise(.6, .7 * v, 2500, 0, 'lowpass', null, 300); tone('sine', 300, 80, .3, .25 * v); },
    crumble() { noise(.4, .45, 600, 0, 'lowpass', null, 150); },
    chime(big) { const n = big ? [72, 76, 79, 84] : [79, 84]; n.forEach((m, i) => tone('triangle', mf(m), mf(m), .5, .18, i * .09)); },
    superBoing() { tone('triangle', 200, 1400, .45, .4); tone('sine', 400, 2200, .35, .2, .05); noise(.3, .2, 4000, 0, 'highpass'); },
    twang() { tone('sawtooth', 110, 90, .35, .12); tone('triangle', 220, 180, .3, .2); },
    thunder(v = 1) { noise(1.2, .6 * v, 400, 0, 'lowpass', null, 60); noise(.15, .4 * v, 3000, 0, 'bandpass'); },
    fall() { tone('sine', 900, 200, 1.2, .2); },
    squawk() { tone('square', 1200, 700, .12, .1); tone('square', 1000, 600, .12, .1, .12); },
    stomp() { tone('square', 500, 1500, .12, .14); noise(.06, .4, 3000, 0, 'bandpass'); },
    power() { [0, 4, 7, 12, 16].forEach((k, i) => tone('square', mf(72 + k), mf(72 + k), .08, .08, i * .05)); },
    fanfare() { [[60, 0], [64, .15], [67, .3], [72, .45], [67, .75], [72, .9]].forEach(([m, t]) => { tone('triangle', mf(m), mf(m), .35, .3, t); tone('square', mf(m + 12), mf(m + 12), .2, .05, t); }); },
    storm(level) { if (!ac || !stG) return; stG.gain.setTargetAtTime(level * .35, ac.currentTime, .2); },
    charge(c, on) { if (!ac || !chG) return; const t = ac.currentTime; chO.frequency.setTargetAtTime(70 + c * 160, t, .03); chG.gain.setTargetAtTime(on && c > .02 ? .035 + c * .05 : 0, t, .03); },
  };
})();


// ---------- render helpers ----------
const shadeCache = {}; const sh = (h, k) => shadeCache[h + k] || (shadeCache[h + k] = shade(h, k));
function rrect(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
const pcol = c => { if (c[0] === '#') { const n = parseInt(c.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; } return c.slice(c.indexOf('(') + 1, -1).split(',').map(Number); };
function shade(hex, k) { let [r, g, b] = pcol(hex); if (k < 0) { r *= 1 + k; g *= 1 + k; b *= 1 + k; } else { r += (255 - r) * k; g += (255 - g) * k; b += (255 - b) * k; } return 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')'; }
function mix(a, b, t) { const A = pcol(a), C = pcol(b); return 'rgb(' + (A[0] + (C[0] - A[0]) * t | 0) + ',' + (A[1] + (C[1] - A[1]) * t | 0) + ',' + (A[2] + (C[2] - A[2]) * t | 0) + ')'; }
const rgba = (c, a) => { const A = pcol(c); return 'rgba(' + (A[0] | 0) + ',' + (A[1] | 0) + ',' + (A[2] | 0) + ',' + a + ')'; };
// warm vertical text gradients for UI: 'warm' (cream -> amber), 'hot' (amber -> coral), or any colour (white -> colour)
function tgrad(fill, y, size) {
  if (typeof fill !== 'string') return fill;
  const g = ctx.createLinearGradient(0, y - size * .45, 0, y + size * .45);
  if (fill === 'warm') { g.addColorStop(0, '#fff8de'); g.addColorStop(.55, '#ffd58a'); g.addColorStop(1, '#ff9d4a'); }
  else if (fill === 'hot') { g.addColorStop(0, '#ffe7a0'); g.addColorStop(1, '#ff6a4a'); }
  else if (fill === 'carve') { g.addColorStop(0, '#ffe7b8'); g.addColorStop(1, '#f0a868'); }
  else { g.addColorStop(0, mix('#ffffff', fill, .35)); g.addColorStop(1, fill); }
  return g;
}
function text(t, x, y, size, fill, stroke = PAL.outline, lw = 0, align = 'center') {
  ctx.font = size + 'px Lilita, "Arial Black", sans-serif'; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round'; ctx.lineWidth = lw || size * .22; ctx.strokeStyle = stroke; if (ctx.lineWidth > 0.5) ctx.strokeText(t, x, y); ctx.fillStyle = tgrad(fill, y, size); ctx.fillText(t, x, y);
}
// The nomad: one silhouette shape drawn in a single colour (called twice: rim light offset, then the dark body).
// soft-shadow cream HUD text (minimal, top-left)
function htext(t, x, y, size, a = 1, align = 'left', col = '#fff1dc') {
  ctx.save(); ctx.globalAlpha *= a; ctx.font = size + 'px Lilita, "Arial Black", sans-serif'; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(30,8,16,.65)'; ctx.shadowBlur = size * .35; ctx.shadowOffsetY = size * .06; ctx.fillStyle = col; ctx.fillText(t, x, y); ctx.restore();
}
function drawRider(x, y, th, c, sq, part = 'all', col = PAL.sil, glint = false) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(th);
  ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const tl = B.tipLen - c * B.compressLen;
  if (part !== 'body') {
    ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(0, 22); ctx.stroke();
    const s0 = 22, s1 = tl - 16;
    ctx.lineWidth = 4.5; ctx.beginPath(); ctx.moveTo(0, s0);
    for (let i = 0; i <= 10; i++) ctx.lineTo(i % 2 ? 9 : -9, lerp(s0, s1, i / 10)); ctx.lineTo(0, s1); ctx.stroke();
    ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(0, s1); ctx.lineTo(0, tl - 6); ctx.stroke();
    rrect(-7, tl - 13, 14, 14, 5); ctx.fill();
    rrect(-19, 14, 38, 7, 3); ctx.fill();
    ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(-19, -30); ctx.lineTo(19, -30); ctx.stroke();
  }
  if (part !== 'stick') {
    const s = 1 + sq; ctx.scale(1 / Math.sqrt(Math.max(.4, s)), s);
    const k = c * 9;
    for (const sd of [-1, 1]) { ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(sd * 8, -8); ctx.lineTo(sd * (15 + k), 4); ctx.lineTo(sd * 12, 14); ctx.stroke(); rrect(sd * 12 - 8 + sd * 2, 11, 16, 7, 3); ctx.fill(); }
    // backpack + bedroll
    rrect(-25, -50, 13, 32, 5); ctx.fill(); ctx.beginPath(); ctx.ellipse(-19, -52, 9, 5.5, 0, 0, TAU); ctx.fill();
    // flowing robe
    const flap = Math.sin(G.t * 9) * 2.5;
    ctx.beginPath(); ctx.moveTo(-13, -48); ctx.lineTo(13, -48); ctx.lineTo(20 + flap, -2); ctx.lineTo(4, 2); ctx.lineTo(-6, -2 + flap * .5); ctx.lineTo(-21, -1); ctx.closePath(); ctx.fill();
    for (const sd of [-1, 1]) { ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(sd * 11, -42); ctx.lineTo(sd * 21, -35); ctx.lineTo(sd * 16, -30); ctx.stroke(); }
    // head + wrapped headcloth (turban knot + veil)
    const hy = -B.headLen;
    ctx.beginPath(); ctx.arc(0, hy, B.headR, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-1, hy - 8, B.headR + 3, B.headR * .72, -.12, Math.PI * .95, Math.PI * 2.05); ctx.fill();
    ctx.beginPath(); ctx.arc(-9, hy - 15, 7, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-B.headR, hy + 2); ctx.quadraticCurveTo(0, hy + 26, B.headR, hy + 2); ctx.fill();
    if (glint) { // eyes glinting through the wrap
      const dead = R.state === 'dead' && part === 'body';
      ctx.fillStyle = '#ffdca0'; ctx.strokeStyle = '#ffdca0';
      if (dead) { ctx.lineWidth = 2.2; ctx.beginPath(); for (const ex of [-6, 6]) { ctx.moveTo(ex - 3, hy - 1); ctx.lineTo(ex + 3, hy + 5); ctx.moveTo(ex + 3, hy - 1); ctx.lineTo(ex - 3, hy + 5); } ctx.stroke(); }
      else { const sq2 = c > .5 ? 1 : 2.2; ctx.beginPath(); ctx.ellipse(-6, hy + 2, 3.2, sq2, 0, 0, TAU); ctx.ellipse(6, hy + 2, 3.2, sq2, 0, 0, TAU); ctx.fill(); }
    }
  }
  ctx.restore();
}
function drawHand(x, y, lift) {
  ctx.save(); ctx.translate(x, y); ctx.scale(1.2, 1.2);
  ctx.fillStyle = '#fff1d6'; ctx.strokeStyle = PAL.outline; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(0, lift ? -8 : 0, 15, 0, TAU); ctx.fill(); ctx.stroke();
  rrect(-6, (lift ? -8 : 0) - 44, 12, 40, 6); ctx.fill(); ctx.stroke();
  if (!lift) { ctx.strokeStyle = 'rgba(255,230,190,.85)'; ctx.beginPath(); ctx.arc(0, -46, 20 + (G.t * 40 % 14), 0, TAU); ctx.stroke(); }
  ctx.restore();
}
function drawStar(x, y, s, col, a) { ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); ctx.fillStyle = col; ctx.strokeStyle = PAL.outline; ctx.lineWidth = 3; ctx.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? s * .45 : s; const an = i / 10 * TAU - Math.PI / 2; ctx.lineTo(Math.cos(an) * r, Math.sin(an) * r); } ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); }
function drawPreview() {
  const d = dir(); const c = Math.min(1, R.c), over = Math.max(0, R.c - 1);
  let sp = B.vMin + (B.vMax - B.vMin) * Math.pow(c, B.chargeCurve) + over * B.vOver;
  if (R.timingPerfect && R.gt < .6) sp *= B.perfectBoost;
  if (R.super) sp *= B.superMul;
  let x = R.p.x, y = R.p.y, vx = -d.x * sp, vy = -d.y * sp;
  ctx.fillStyle = 'rgba(255,236,200,.9)';
  for (let i = 0; i < 14; i++) { for (let k = 0; k < 3; k++) { vy += B.gravity / 120; x += vx / 120; y += vy / 120; } if (i > 1) { ctx.beginPath(); ctx.arc(x, y, 6 - i * .3, 0, TAU); ctx.fill(); } }
}
function drawHint(k, x, y, label, anim) {
  const a = G.hintA[k]; if (a <= 0.01) return;
  ctx.save(); ctx.globalAlpha = a;
  const t = (G.t % 1.6) / 1.6;
  if (anim === 'down') { const hy = y + lerp(0, 150, Math.min(1, t * 1.4)); drawHand(x, hy, t > .75); ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.setLineDash([10, 10]); ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 160); ctx.stroke(); ctx.setLineDash([]); }
  if (anim === 'side') { const hx = x + Math.sin(G.t * 3) * 110; drawHand(hx, y, false); }
  text(label, R.p.x, y - 80, 38, 'warm');
  ctx.restore();
}

// ---------- sprite atlas: Modelr's hand-drawn silhouettes; code art is the fallback per object ----------
// assets/spr/manifest.json: { "_atlas": "atlas.png", "<name>": { sx, sy, sw, sh (atlas px, 2x), w, h, px, py (1x world px) } }
// The atlas is alpha-only; every draw is tinted (rim pass, dark pass) and the post shader adds a sun-side edge rim.
const SPR = { man: null, atlas: null, ok: {}, tints: {} };
(function loadSprites() {
  if (Q.has('nospr') || typeof fetch !== 'function') return;
  fetch('assets/spr/manifest.json').then(r => r.ok ? r.json() : null).then(m => {
    if (!m || !m._atlas) return;
    const im = new Image(); im.onload = () => { SPR.man = m; SPR.atlas = im; for (const k in m) if (k[0] !== '_' && !m[k].c) SPR.ok[k] = true; }; im.src = 'assets/spr/' + m._atlas;
    if (m._atlas_c) { const ic = new Image(); ic.onload = () => { SPR.man = SPR.man || m; SPR.catlas = ic; for (const k in m) if (m[k].c) SPR.ok[k] = true; }; ic.src = 'assets/spr/' + m._atlas_c; }
  }).catch(() => {});
})();
function sprTint(k, col) {
  const key = k + col; let c = SPR.tints[key]; if (c) return c;
  const m = SPR.man[k]; c = document.createElement('canvas'); c.width = m.sw; c.height = m.sh;
  const g = c.getContext('2d'); g.drawImage(SPR.atlas, m.sx, m.sy, m.sw, m.sh, 0, 0, m.sw, m.sh);
  g.globalCompositeOperation = 'source-in'; g.fillStyle = col; g.fillRect(0, 0, m.sw, m.sh);
  SPR.tints[key] = c; return c;
}
// draw sprite k with its pivot at (x,y); false = not loaded (caller draws code art)
function spr(k, x, y, rot = 0, sx = 1, sy = sx, col = '#1a0e14') {
  if (!SPR.ok[k]) return false;
  const m = SPR.man[k];
  ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot); ctx.scale(sx, sy);
  ctx.drawImage(sprTint(k, col), -m.px, -m.py, m.w, m.h); ctx.restore(); return true;
}
// colour sprite (drawn as authored, no tint)
function sprC(k, x, y, rot = 0, sx = 1, sy = sx) {
  if (!SPR.ok[k] || !SPR.catlas) return false;
  const m = SPR.man[k];
  ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot); ctx.scale(sx, sy);
  ctx.drawImage(SPR.catlas, m.sx, m.sy, m.sw, m.sh, -m.px, -m.py, m.w, m.h); ctx.restore(); return true;
}
// two-pass silhouette draw: rim tint offset toward the sun, then the dark tint
function sprSil(k, x, y, rot, sx, sy, P, o = 1.8) { if (!SPR.ok[k]) return false; spr(k, x + o, y - o, rot, sx, sy, qcol(P.rim)); spr(k, x, y, rot, sx, sy, qcol(P.sil)); return true; }
// Modelr vulture: uneven flap timing (ms), per-frame hurt box + stomp line (1x, about the pivot, facing right)
const VULT = { ms: [130, 70, 60, 80, 110, 90],
  hurt: [[-36, -10.4, 42.0, 15.7], [-36, -9.4, 42.5, 16.6], [-36, -12.7, 40.5, 13.5], [-36, -15.9, 41.5, 10.5], [-36, -14.6, 40.2, 11.5], [-36, -11.5, 42.0, 14.6]],
  stompY: [-12.4, -11.4, -14.7, -17.9, -16.6, -13.5], sx0: -18, sx1: 14 };
VULT.total = VULT.ms.reduce((a, b) => a + b, 0);
function vultFrame(b, t) { let ms = ((t + b.ph * 0.3) * 1000) % VULT.total; for (let i = 0; i < 6; i++) { if (ms < VULT.ms[i]) return i; ms -= VULT.ms[i]; } return 0; }
const hasSpr = k => !!SPR.ok[k];
// quantize a colour for the tint cache (biome blends would otherwise mint endless canvases)
const qcol = c => 'rgb(' + pcol(c).map(v => Math.min(255, Math.round(v / 16) * 16)).join(',') + ')';
// ---- Modelr rider: state machine -> body frame, spring scale, visual hip drop ----
function riderAnim() {
  const physC = R.state === 'ground' ? Math.min(1, R.c) : 0, physDrop = physC * B.compressLen;
  let k, s = 1, drop = 0;
  if (R.state === 'ground' && G.summitDone && R.ground && R.ground.summit && G.summitT < 8 && !(R.catch && physC > .03)) k = 'r_summit' + (Math.floor(G.t * 8) % 4);
  else if (R.state === 'air') k = 'r_air' + (Math.floor(G.t * 12) % 6);
  else if (R.catch && physC > .03) { k = 'r_charge' + Math.round(physC * 3); s = 1 - .5 * physC; drop = 16 * physC; }
  else if (R.gt < .28 && R.impact > 150) { const f = R.gt < .07 ? 0 : R.gt < .19 ? 1 : 2; s = [.72, .5, .86][f]; drop = 32 * (1 - s); k = 'r_land' + f; }
  else k = 'r_idle' + (Math.floor(G.t * 8) % 4);
  return { k, s: Math.max(.5, s), extra: Math.max(0, drop - physDrop) };
}
function riderFace() {
  if (R.state === 'air') { if (Math.abs(R.v.x) > 60) R.face = Math.sign(R.v.x); }
  else if (R.state === 'ground' && R.catch && Math.abs(R.th) > .06) R.face = Math.sign(R.th);
  return R.face || 1;
}
// draw the sprite rider in one colour (called for the rim pass, then the dark pass)
function drawRiderSprite(x, y, th, an, face, col) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(th); ctx.translate(0, an.extra); ctx.scale(face, 1);
  spr('r_b_shaft', 0, 48, 0, 1, 1, col); spr('r_c1_pegs', 0, 48, 0, 1, 1, col); spr('r_c2_spring', 0, 52, 0, 1, an.s, col);
  spr(an.k, -22, 0, 0, 1, 1, col);
  ctx.restore();
}
// hurt tumble: two pieces about their centres of mass (offsets from the hips, rider frame)
function drawRiderHurt(g, face, col, ox = 0, oy = 0) {
  const place = (o, th) => ({ x: Math.cos(th) * o[0] - Math.sin(th) * o[1], y: Math.sin(th) * o[0] + Math.cos(th) * o[1] });
  const pb = place([face * (-22 - 4.9), -32.06], g.body.th), ps = place([0, 32.97], g.stick.th);
  spr('r_hurt_stick', g.stick.x + ps.x + ox, g.stick.y + ps.y + oy, g.stick.th, face, 1, col);
  spr('r_hurt_body', g.body.x + pb.x + ox, g.body.y + pb.y + oy, g.body.th, face, 1, col);
}

// ---- physics scarf: 8-segment verlet chain (14 px links) pinned at the neck ----
// Driven by the rider's motion (the pin moves, the chain lags), rotation (pin swings with R.th), gravity and a little wind.
// Drawn on the code rider now; when Modelr's scarf-less body frames + per-frame neck anchors land (r_ns_*, neck in the
// manifest) it switches to those frames and pins to the frame's anchor.
const SCARF = { n: 8, len: 14, pts: null };
function scarfNeck() {
  if (R.state === 'dead' && R.rag) { const b = R.rag.body; return { x: b.x + Math.sin(b.th) * (B.headLen - 14), y: b.y - Math.cos(b.th) * (B.headLen - 14) }; }
  const an = SPR.man && hasSpr('r_ns_idle0') ? riderAnim() : null, nk = an && SPR.man[an.k.replace('r_', 'r_ns_')] && SPR.man[an.k.replace('r_', 'r_ns_')].neck;
  const f = R.face || 1, lx = nk ? (-22 + (nk[0] - SPR.man[an.k.replace('r_', 'r_ns_')].px)) * f : -6 * f, ly = nk ? nk[1] - SPR.man[an.k.replace('r_', 'r_ns_')].py : -(B.headLen - 14);
  const c = Math.cos(R.th), s = Math.sin(R.th); return { x: R.p.x + c * lx - s * ly, y: R.p.y + s * lx + c * ly };
}
function scarfStep(dt) {
  if (!B.scarfPhys) return;
  const a = scarfNeck();
  if (!SCARF.pts || Math.hypot(SCARF.pts[0].x - a.x, SCARF.pts[0].y - a.y) > 300) { SCARF.pts = []; for (let i = 0; i <= SCARF.n; i++) SCARF.pts.push({ x: a.x - i * SCARF.len * (R.face || 1), y: a.y + i * 3, px: a.x - i * SCARF.len * (R.face || 1), py: a.y + i * 3 }); }
  const P = SCARF.pts, wind = B.scarfWind * (1 + .35 * Math.sin(G.t * 2.3)) + (G.storm && G.storm.intensity ? G.storm.intensity * 200 : 0);
  P[0].x = a.x; P[0].y = a.y; P[0].px = a.x; P[0].py = a.y;
  for (let i = 1; i < P.length; i++) { const p = P[i], vx = (p.x - p.px) * B.scarfDamp, vy = (p.y - p.py) * B.scarfDamp; p.px = p.x; p.py = p.y;
    p.x += vx + wind * dt * dt + Math.sin(G.t * 9 - i * .8) * 6 * dt * i / P.length * 6; p.y += vy + B.scarfGrav * dt * dt; }
  for (let it = 0; it < 4; it++) for (let i = 1; i < P.length; i++) { const p0 = P[i - 1], p1 = P[i], dx = p1.x - p0.x, dy = p1.y - p0.y, d = Math.hypot(dx, dy) || 1, k = (d - SCARF.len) / d;
    if (i === 1) { p1.x -= dx * k; p1.y -= dy * k; } else { p0.x += dx * k * .5; p0.y += dy * k * .5; p1.x -= dx * k * .5; p1.y -= dy * k * .5; } }
}
// tapered ribbon along the chain (drawn rim pass then dark)
function drawScarf(col, ox = 0, oy = 0, w0 = 9) {
  const P = SCARF.pts; if (!P) return;
  ctx.save(); ctx.translate(ox, oy); ctx.fillStyle = col; ctx.beginPath();
  const L = [], Rr = [];
  for (let i = 0; i < P.length; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, w = w0 * (1 - i / P.length * .55) / 2;
    L.push([P[i].x - dy / d * w, P[i].y + dx / d * w]); Rr.push([P[i].x + dy / d * w, P[i].y - dx / d * w]); }
  L.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); for (let i = Rr.length - 1; i >= 0; i--) ctx.lineTo(Rr[i][0], Rr[i][1]);
  ctx.closePath(); ctx.fill(); ctx.restore();
}

// ---------- world rendering: sunset desert mesa, silhouettes against layered gradients ----------
function biomeBlend(alt) {
  const edges = [B.biomeAlt[0], B.biomeAlt[1], B.summitM];
  for (let i = 0; i < 3; i++) { const e = edges[i]; if (alt < e - 15) return { a: BIOMES[i], b: BIOMES[i], t: 0 }; if (alt < e + 15) return { a: BIOMES[i], b: BIOMES[i + 1], t: (alt - e + 15) / 30 }; }
  return { a: BIOMES[3], b: BIOMES[3], t: 0 };
}
const bk = (bb, k) => bb.t <= 0 ? bb.a[k] : mix(bb.a[k], bb.b[k], bb.t);
const bkA = (bb, k, i) => bb.t <= 0 ? bb.a[k][i] : mix(bb.a[k][i], bb.b[k][i], bb.t);
const bkN = (bb, k) => bb.a[k].map((v, i) => lerp(v, bb.b[k][i], bb.t));
const bkS = (bb, k) => bb.t <= 0 ? bb.a[k] : lerp(bb.a[k], bb.b[k], bb.t);
function pnoise(u, cells, seed) { const x = u * cells, i = Math.floor(x), f = x - i, s2 = f * f * (3 - 2 * f); return lerp(hash(((i % cells) + cells) % cells, seed), hash((((i + 1) % cells) + cells) % cells, seed), s2); }
// per-frame view info (sun, layers) shared with the occlusion test and post uniforms
const VIEW = { sunX: 0, sunY: 0, sunR: 104, bb: null, lay: [], lastT: 0, sunVisSoft: 0 };
// ---- parallax layers (after Jonas's reference): chunky mesas, buttes and hoodoo spires that step back in
// haze; each layer is dark at the skyline and fades into glowing haze at its feet. Cached gradient strips.
const RW = 1440, LAYERS = [
  { f: .008, base: .585, amp: 120, kind: 'mesa', depth: .08, seed: 30 },
  { f: .016, base: .62, amp: 170, kind: 'mesa', depth: .18, seed: 31 },
  { f: .028, base: .665, amp: 220, kind: 'butte', depth: .3, seed: 32 },
  { f: .045, base: .715, amp: 270, kind: 'mesa', depth: .43, seed: 33 },
  { f: .068, base: .77, amp: 250, kind: 'hoodoo', depth: .55, seed: 34 },
  { f: .095, base: .83, amp: 130, kind: 'dune', depth: .64, seed: 35 },
  { f: .13, base: .88, amp: 230, kind: 'butte', depth: .76, seed: 36 },
  { f: .18, base: .955, amp: 100, kind: 'dune', depth: .88, seed: 37 },
];
const layCache = LAYERS.map(() => ({}));
// skyline profiles built from features (wraps every RW px); stored as a 4-px height table
function buildLayer(L) {
  const n = RW / 4, T = new Float32Array(n), H = (x, v) => { const i = ((Math.round(x / 4) % n) + n) % n; if (v > T[i]) T[i] = v; };
  const rnd = (k) => hash(L.seed * 131 + k, L.seed);
  if (L.kind === 'dune') { for (let i = 0; i < n; i++) { const u = i * 4 / RW; T[i] = L.amp * (.35 + .35 * Math.pow(Math.sin(u * TAU * 3 + L.seed) * .5 + .5, 1.6) + .3 * Math.pow(Math.sin(u * TAU * 7 + L.seed * 2) * .5 + .5, 2)); } L.T = T; return; }
  for (let i = 0; i < n; i++) T[i] = L.amp * (.1 + .08 * (Math.sin(i * 4 / RW * TAU * 5 + L.seed) * .5 + .5)); // low ridge
  let x = 0, k = 0;
  while (x < RW && k < 60) {
    const r = rnd(k++), gap = 30 + rnd(k++) * (L.kind === 'hoodoo' ? 60 : 140);
    if (L.kind === 'hoodoo' || (L.kind === 'butte' && r < .3)) { // a cluster of spires with knobbly caps
      const m = 2 + (rnd(k++) * 4 | 0); for (let s2 = 0; s2 < m; s2++) { const cx = x + s2 * (14 + rnd(k++) * 16), h = L.amp * (.45 + rnd(k++) * .55), w = 5 + rnd(k++) * 7;
        for (let dx = -w - 6; dx <= w + 6; dx += 2) { const a = Math.abs(dx); H(cx + dx, a <= w ? h - (a > w - 3 ? 3 : 0) : h * (1 - (a - w) / 6) * .5); } H(cx, h + 6); }
      x += m * 26 + gap; continue;
    }
    // mesa / butte: flat caprock, short vertical cliff with a ledge step, then a talus slope
    const big = L.kind === 'mesa', hw = big ? 60 + rnd(k++) * 150 : 22 + rnd(k++) * 40, h = L.amp * (big ? .55 + rnd(k++) * .45 : .6 + rnd(k++) * .4);
    const cliff = h * (big ? .3 : .45), talus = big ? 40 + rnd(k++) * 50 : 26 + rnd(k++) * 30, step = rnd(k++) < .6;
    const cx = x + hw + talus;
    for (let dx = -(hw + talus + 12); dx <= hw + talus + 12; dx += 2) {
      const a = Math.abs(dx); let v;
      if (a <= hw) v = h - (step && a > hw * .7 ? h * .06 : 0);
      else if (a <= hw + 6) v = h - cliff * (a - hw) / 6;
      else v = (h - cliff) * Math.max(0, 1 - Math.pow((a - hw - 6) / talus, .8));
      H(cx + dx, v);
    }
    x = cx + hw + talus + gap;
  }
  L.T = T;
}
LAYERS.forEach(buildLayer);
function layerH(L, x) { const n = L.T.length, f = x / 4, i = Math.floor(f), t = f - i, a = L.T[((i % n) + n) % n], b = L.T[(((i + 1) % n) + n) % n]; return a + (b - a) * t; }
function layerStrip(li, cTop, cBot, rim, arches) {
  const L = LAYERS[li], C = layCache[li], key = cTop + cBot + rim + arches;
  if (C.key === key) return C.cv;
  const H = Math.ceil(L.amp * 1.15 + 40), cv2 = C.cv || document.createElement('canvas'); cv2.width = RW; cv2.height = H;
  const g = cv2.getContext('2d'); g.clearRect(0, 0, RW, H);
  const gr = g.createLinearGradient(0, H - L.amp * 1.05, 0, H); gr.addColorStop(0, cTop); gr.addColorStop(.55, mix(cTop, cBot, .45)); gr.addColorStop(1, cBot);
  g.fillStyle = gr; g.beginPath(); g.moveTo(0, H);
  for (let x = 0; x <= RW; x += 2) g.lineTo(x, H - layerH(L, x)); g.lineTo(RW, H); g.closePath(); g.fill();
  if (L.kind === 'dune') { // sun-lit crests
    g.strokeStyle = rim; g.lineWidth = 3; g.beginPath(); for (let x = 0; x <= RW; x += 4) { const y = H - layerH(L, x) + 1.5; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
    g.fillStyle = cTop; for (let x = 60; x < RW; x += 170 + (x % 110)) { const y = H - layerH(L, x), s = .6 + L.depth * .5; g.fillRect(x - 2 * s, y - 40 * s, 4 * s, 42 * s); g.fillRect(x - 11 * s, y - 26 * s, 9 * s, 3.5 * s); g.fillRect(x - 11 * s, y - 34 * s, 3.5 * s, 10 * s); g.fillRect(x + 2 * s, y - 21 * s, 8 * s, 3.5 * s); g.fillRect(x + 7 * s, y - 30 * s, 3.5 * s, 10 * s); }
  } else { g.strokeStyle = rim; g.lineWidth = 1.5; g.beginPath(); for (let x = 0; x <= RW; x += 2) { const y = H - layerH(L, x) + .8; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
  if (arches) { g.globalCompositeOperation = 'destination-out';
    for (let k = 0; k < 2; k++) { const ax = 300 + k * 720, h = layerH(L, ax); if (h < L.amp * .5) continue; g.beginPath(); g.ellipse(ax, H - h * .2, 26, h * .38, 0, Math.PI, TAU); g.fill(); }
    g.globalCompositeOperation = 'source-over'; }
  C.key = key; C.cv = cv2; return cv2;
}
function drawSky() {
  const cam = G.cam, alt = -(cam.y + VH * .6) / B.pxPerM, bb = biomeBlend(alt); VIEW.bb = bb;
  const prog = clamp(-cam.y / B.pxPerM / B.summitM, 0, 1.4);
  // the sun sinks as you climb: golden hour at the dunes, dusk on the mesa top
  const sunX = VW * .7 - clamp(cam.x * .0015, -40, 40), sunY = VH * lerp(.5, .62, Math.min(1, prog)) + Math.max(0, prog - 1) * VH * .3;
  VIEW.sunX = sunX; VIEW.sunY = sunY;
  const s0 = bkA(bb, 'sky', 0), s1 = bkA(bb, 'sky', 1), s2 = bkA(bb, 'sky', 2), s3 = bkA(bb, 'sky', 3);
  const gr = ctx.createLinearGradient(0, 0, 0, VH);
  const hz = clamp(sunY / VH, .3, .8);
  gr.addColorStop(0, s0); gr.addColorStop(hz * .5, s1); gr.addColorStop(hz - .04, s2); gr.addColorStop(Math.min(.97, hz + .1), s3); gr.addColorStop(1, s2);
  ctx.fillStyle = gr; ctx.fillRect(0, 0, VW, VH);
  // stars + a crescent moon in the violet top (always a few, more at dusk)
  const night = .45 + .55 * clamp((alt - B.biomeAlt[1] - 50) / 120, 0, 1);
  ctx.fillStyle = '#fff3e0'; for (let i = 0; i < 60; i++) { const x = hash(i, 1) * VW, y = wrap2(hash(i, 2) * VH * hz * .75 - cam.y * .004, 0, VH * hz * .75); ctx.globalAlpha = night * (.25 + .75 * Math.abs(Math.sin(G.t * 1.1 + i * 1.7))) * (1 - y / (VH * hz * .8)) * (hash(i, 9) < .5 ? .6 : 1); const z = hash(i, 8) < .15 ? 3.2 : 2; ctx.fillRect(x, y, z, z); } ctx.globalAlpha = 1;
  { const mx = VW * .2, my = VH * .1, mr = 26; const mg = ctx.createRadialGradient(mx, my, 0, mx, my, mr * 4); mg.addColorStop(0, 'rgba(255,236,210,.22)'); mg.addColorStop(1, 'rgba(255,236,210,0)'); ctx.fillStyle = mg; ctx.fillRect(mx - mr * 4, my - mr * 4, mr * 8, mr * 8);
    ctx.save(); ctx.beginPath(); ctx.arc(mx, my, mr, 0, TAU); ctx.clip(); ctx.fillStyle = '#fff0d8'; ctx.fillRect(mx - mr, my - mr, mr * 2, mr * 2); ctx.fillStyle = s0; ctx.beginPath(); ctx.arc(mx + mr * .55, my - mr * .3, mr * .95, 0, TAU); ctx.fill(); ctx.restore(); }
  // sun: huge soft glow + disc
  const sc = bk(bb, 'sun');
  let g = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, 620); g.addColorStop(0, rgba(sc, .32)); g.addColorStop(.18, rgba(mix(sc, s3, .5), .18)); g.addColorStop(.5, rgba(s3, .07)); g.addColorStop(1, rgba(s3, 0));
  ctx.fillStyle = g; ctx.fillRect(sunX - 620, sunY - 620, 1240, 1240);
  g = ctx.createRadialGradient(sunX, sunY, VIEW.sunR * .9, sunX, sunY, VIEW.sunR * 1.6); g.addColorStop(0, rgba(sc, .4)); g.addColorStop(1, rgba(sc, 0));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sunX, sunY, VIEW.sunR * 1.6, 0, TAU); ctx.fill();
  g = ctx.createRadialGradient(sunX, sunY - 14, 0, sunX, sunY, VIEW.sunR); g.addColorStop(0, '#fffbe6'); g.addColorStop(.7, sc); g.addColorStop(1, mix(sc, '#ffc070', .5));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sunX, sunY, VIEW.sunR, 0, TAU); ctx.fill();
  // gradient clouds lit from below
  for (let i = 0; i < 7; i++) {
    const f = .015 + i * .008, w = 220 + hash(i, 5) * 260, h = 16 + hash(i, 6) * 18;
    const x = wrap2(hash(i, 3) * 1600 - cam.x * f + G.t * (5 + i * 2), -w, VW + w), y = wrap2(hash(i, 4) * 1400 - cam.y * f * 1.5, -60, VH * hz);
    const cg = ctx.createLinearGradient(0, y - h, 0, y + h); cg.addColorStop(0, rgba(s1, .55)); cg.addColorStop(.6, rgba(mix(s2, '#ffffff', .2), .7)); cg.addColorStop(1, rgba(s3, .85));
    ctx.fillStyle = cg; ctx.beginPath(); ctx.ellipse(x, y, w, h, 0, 0, TAU); ctx.ellipse(x + w * .35, y - h * .5, w * .45, h * .8, 0, 0, TAU); ctx.fill();
  }
  // parallax layers with haze
  const haze = bk(bb, 'haze'), sil = bk(bb, 'sil'), rim = bk(bb, 'rim');
  const tq = Math.round(bb.t * 6) / 6, bq = { a: bb.a, b: bb.b, t: tq };
  const hazeQ = bk(bq, 'haze'), silQ = bk(bq, 'sil'), rimQ = bk(bq, 'rim'), s3Q = bkA(bq, 'sky', 3);
  VIEW.lay = [];
  LAYERS.forEach((L, li) => {
    const oy = VH * L.base + Math.min(-cam.y * L.f * .55, VH * (.12 + L.depth * .3));
    const off = ((cam.x * L.f) % RW + RW) % RW;
    VIEW.lay.push({ L, oy, off });
    if (oy - L.amp > VH) return;
    // stepped aerial perspective: far = pale haze-orange, near = dark; feet always fade into haze
    const dk = Math.pow(L.depth, .7), hz2 = mix(mix(s3Q, hazeQ, .5), bkA(bq, 'sky', 2), .25);
    const cTop = L.kind === 'dune' ? mix(mix(hazeQ, bk(bq, 'sun'), .15), silQ, dk * .72) : mix(hz2, silQ, .08 + dk * .9);
    const cBot = mix(cTop, mix(hazeQ, s3Q, .3), .32 + .3 * (1 - L.depth));
    const st = layerStrip(li, qcol(cTop), qcol(cBot), rgba(rimQ, .1 + L.depth * .45), L.kind === 'butte' && bb.a === BIOMES[1]);
    ctx.drawImage(st, -off, oy - st.height + 1); ctx.drawImage(st, RW - off, oy - st.height + 1);
    ctx.fillStyle = qcol(cBot); ctx.fillRect(0, oy, VW, VH - oy + 2);
    // haze shelf above the next layer
    const hg = ctx.createLinearGradient(0, oy - L.amp * .35, 0, oy + 4); hg.addColorStop(0, rgba(haze, 0)); hg.addColorStop(1, rgba(haze, .14 * (1 - L.depth * .5)));
    ctx.fillStyle = hg; ctx.fillRect(0, oy - L.amp * .35, VW, L.amp * .35 + 4);
  });
  return { haze, sil, rim };
}
const wrap2 = (v, a, b) => { const r = b - a; return ((v - a) % r + r) % r + a; };
// ---- sun occlusion (9 samples across the disc vs. layers, terrain, rider, sandstorm) ----
function sunOcclusion() {
  const cam = G.cam, S = VIEW; let lit = 0, n = 0;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const sx = S.sunX + i * S.sunR * .62, sy = S.sunY + j * S.sunR * .62; n++;
    let hit = false;
    for (const l of S.lay) { const u = ((sx + l.off) % RW + RW) % RW; if (sy > l.oy - layerH(l.L, u)) { hit = true; break; } }
    if (!hit) { const wx = cam.x + sx, wy = cam.y + sy; for (const r of G.rects) if (r.active && wx > r.x - 4 && wx < r.x + r.w + 4 && wy > r.y && wy < r.y + r.h) { hit = true; break; } }
    if (!hit) { const wx = cam.x + sx, wy = cam.y + sy; if (Math.hypot(wx - R.p.x, wy - (R.p.y - 30)) < 46) hit = true; if (Math.hypot(wx - G.storm.x, wy - G.storm.y) < B.stormR * 1.1) hit = true; }
    if (!hit) lit++;
  }
  return lit / n;
}
// ---- foreground terrain: silhouettes with a sun-side rim light ----
let TG = null;
function drawRock(r, top, bot, P) {
  if (r.hazard || r.boulder) return; // drawn as Modelr props
  const y0 = Math.max(r.y - 30, top), y1 = Math.min(r.y + r.h, bot);
  if (y1 <= y0) return;
  let ox = 0;
  if (r.fallT >= 0 && r.active) ox = Math.sin(G.t * 70) * 3;
  ctx.save(); ctx.translate(ox, 0);
  const tall = r.kind === 'pillar' || r.kind === 'cliff' || r.kind === 'summit';
  if (tall) {
    const ys = Math.max(r.y, top);
    ctx.fillStyle = TG; ctx.fillRect(r.x, ys, r.w, y1 - ys);
    // silhouette edge: sandstone ledges stepping out on the shadow side
    for (let k = Math.floor((ys - r.y) / 52) + 1, n = 0; n < 40; k++, n++) { const yy = r.y + k * 52; if (yy > y1) break; const a1 = hash(r.id * 7, k); if (a1 > .4) ctx.fillRect(r.x - 4 - a1 * 7, yy, 6 + a1 * 7, 16 + a1 * 22); if (hash(r.id * 7 + 1, k) > .55) ctx.fillRect(r.x + r.w - 2, yy + 12, 4 + a1 * 5, 14 + a1 * 18); }
    // faint strata
    ctx.fillStyle = 'rgba(255,170,110,.05)';
    for (let k = Math.floor((ys - r.y) / 70); k * 70 + r.y < y1; k++) if (k >= 0) ctx.fillRect(r.x + 4, r.y + 36 + k * 70, r.w - 10, 3);
    // rim light on the sun side + top
    if (r.y > top - 40) {
      const rg = ctx.createLinearGradient(0, r.y, 0, r.y + Math.min(r.h, 520)); rg.addColorStop(0, rgba(P.rim, .95)); rg.addColorStop(1, rgba(P.rim, 0));
      ctx.fillStyle = rg; ctx.fillRect(r.x + r.w - 4, r.y, 4, Math.min(r.h, 520));
      ctx.fillStyle = P.rim; ctx.fillRect(r.x, r.y - 2, r.w, 3);
      ctx.fillStyle = rgba(P.rim, .25); ctx.fillRect(r.x, r.y + 1, r.w, 5);
    } else { ctx.fillStyle = rgba(P.rim, .35); ctx.fillRect(r.x + r.w - 3, ys, 3, y1 - ys); }
  } else if (r.kind === 'cactus') {
    if (hasSpr('cactus_pricklypear')) { // Modelr's prickly pear: its bounce line (y -86, x +-44) sits on the rect top
      const sc = r.w / 88, b = r.boing || 0, sy = sc * (1 - Math.sin(G.t * 40) * b * .12), cx = r.x + r.w / 2, by = r.y + 86 * sc;
      if (hasSpr('rock_small_d')) { spr('rock_small_d', cx + r.side * 30 + 1.5, by + 6 - 1.5, 0, 1, 1, qcol(P.rim)); spr('rock_small_d', cx + r.side * 30, by + 6, 0, 1, 1, qcol(P.sil)); }
      ctx.save(); ctx.translate(cx, by); ctx.scale(1, sy / sc); spr('cactus_pricklypear', 1.5, -1.5, 0, sc, sc, qcol(P.rim)); spr('cactus_pricklypear', 0, 0, 0, sc, sc, qcol(P.sil)); ctx.restore();
      ctx.restore(); return;
    }
    // prickly-pear pads: springy, but the spines will bonk your head
    const b = r.boing || 0, wob = Math.sin(G.t * 40) * b * 14;
    const ax = r.side < 0 ? r.x + r.w : r.x, ex = r.side < 0 ? r.x : r.x + r.w, my = r.y + r.h / 2;
    ctx.fillStyle = PAL.sil;
    for (let i = 0; i < 3; i++) { const t = i / 2, px = lerp(ax, ex, .2 + t * .7), py = my + wob * t - i * 2; ctx.beginPath(); ctx.ellipse(px, py, 22 - i * 2, 14, (r.side || 1) * .3 * (i - 1), 0, TAU); ctx.fill(); }
    ctx.strokeStyle = P.rim; ctx.lineWidth = 2;
    ctx.beginPath(); for (let i = 0; i < 3; i++) { const t = i / 2, px = lerp(ax, ex, .2 + t * .7), py = my + wob * t - i * 2; ctx.ellipse(px, py, 22 - i * 2, 14, (r.side || 1) * .3 * (i - 1), Math.PI * 1.1, Math.PI * 1.9); } ctx.stroke();
    ctx.strokeStyle = rgba(P.rim, .7); ctx.lineWidth = 1.5; ctx.beginPath(); for (let i = 0; i < 9; i++) { const px = lerp(ax, ex, .1 + i * .1), py = my - 12 + wob * i / 9; ctx.moveTo(px, py); ctx.lineTo(px + (hash(r.id, i) - .5) * 6, py - 8); } ctx.stroke();
    ctx.restore(); return;
  } else if (r.kind === 'awning') {
    if (hasSpr('awning_rest')) { // Modelr souk awning: bounce line (-74,-111.2)-(74,-103.8) on the rect top; sag 50ms -> deep 90 -> rebound 60 -> rest
      const sx = r.w / 160, sy = clamp(sx, .8, 1.25), t = (1 - (r.boing || 0)) / 2.5, cx = r.x + r.w / 2, by = r.y + 108 * sy;
      const k = !r.boing ? 'awning_rest' : t < .05 ? 'awning_sag' : t < .14 ? 'awning_deep' : t < .2 ? 'awning_rebound' : 'awning_rest';
      sprSil(k, cx, by, 0, sx, sy, P, 2); ctx.restore(); return;
    }
    // nomad canvas stretched between poles: a trampoline
    const b = r.boing || 0, sag = 10 + Math.sin(b * Math.PI) * 26;
    ctx.fillStyle = P.sil; ctx.fillRect(r.x - 3, r.y - 18, 6, 140); ctx.fillRect(r.x + r.w - 3, r.y - 18, 6, 140);
    const cg = ctx.createLinearGradient(0, r.y, 0, r.y + sag + 18); cg.addColorStop(0, '#d8774f'); cg.addColorStop(1, '#5a2238');
    ctx.fillStyle = cg; ctx.beginPath(); ctx.moveTo(r.x, r.y - 12); ctx.quadraticCurveTo(r.x + r.w / 2, r.y + sag, r.x + r.w, r.y - 12); ctx.lineTo(r.x + r.w, r.y - 2); ctx.quadraticCurveTo(r.x + r.w / 2, r.y + sag + 14, r.x, r.y - 2); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,230,190,.35)'; ctx.lineWidth = 5; ctx.beginPath(); for (let k = 1; k < 6; k++) { const xx = r.x + r.w * k / 6, yy = r.y - 12 + Math.sin(k / 6 * Math.PI) * (sag + 6); ctx.moveTo(xx, yy); ctx.lineTo(xx, yy + 10); } ctx.stroke();
    ctx.strokeStyle = P.rim; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(r.x, r.y - 12); ctx.quadraticCurveTo(r.x + r.w / 2, r.y + sag, r.x + r.w, r.y - 12); ctx.stroke();
    ctx.restore(); return;
  } else {
    const jag = r.kind === 'ledge' ? 16 : 30;
    ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(r.x, r.y); ctx.lineTo(r.x + r.w, r.y); ctx.lineTo(r.x + r.w, r.y + r.h);
    const n = Math.max(2, Math.round(r.w / 40)); for (let i = n; i >= 0; i--) { const xx = r.x + r.w * i / n, d = (i % 2 ? jag : 0) * (.5 + hash(r.id, i) * .7); ctx.lineTo(xx, r.y + r.h + d); } ctx.closePath();
    ctx.fillStyle = TG; ctx.fill();
    if (r.crumble) { const p = .55 + .35 * Math.sin(G.t * 6 + r.id); ctx.strokeStyle = 'rgba(255,140,70,' + p + ')'; ctx.lineWidth = 2.5; ctx.beginPath(); for (let i = 1; i < 4; i++) { const xx = r.x + r.w * i / 4; ctx.moveTo(xx, r.y + 3); ctx.lineTo(xx + 8, r.y + r.h * .5); ctx.lineTo(xx - 4, r.y + r.h + 6); } ctx.stroke(); }
    ctx.fillStyle = r.kind === 'overhang' ? rgba(P.rim, .5) : P.rim; ctx.fillRect(r.x, r.y - 2, r.w, 3);
    ctx.fillStyle = rgba(P.rim, .6); ctx.fillRect(r.x + r.w - 3, r.y, 3, r.h);
  }
  ctx.restore();
}
// ---- silhouette props (one shape fn, drawn rim-offset then dark) ----
function silh(fn, P, ox = 2.5, oy = -2) { ctx.save(); ctx.translate(ox, oy); fn(P.rim); ctx.restore(); fn(P.sil); }
function saguaro(x, y, h, P) {
  if (hasSpr('saguaro_a')) { const k = ['saguaro_a', 'saguaro_b', 'saguaro_c'][(Math.abs(x | 0) >> 3) % 3], sc = h / SPR.man[k].h; spr(k, x + 2, y - 2, 0, sc, sc, qcol(P.rim)); spr(k, x, y, 0, sc, sc, qcol(P.sil)); return; } silh(c => { ctx.fillStyle = c; rrect(x - 7, y - h, 14, h, 7); ctx.fill(); rrect(x - 22, y - h * .62, 10, h * .32, 5); ctx.fill(); ctx.fillRect(x - 22, y - h * .36, 18, 9); rrect(x + 12, y - h * .78, 10, h * .3, 5); ctx.fill(); ctx.fillRect(x + 4, y - h * .52, 18, 9); }, P); }
function scrub(x, y, s, P) {
  if (spr('scrub', x, y, 0, s, s, qcol(P.sil))) return; ctx.fillStyle = P.sil; ctx.beginPath(); ctx.ellipse(x, y, 22 * s, 12 * s, 0, Math.PI, TAU); ctx.fill(); ctx.strokeStyle = P.sil; ctx.lineWidth = 2; ctx.beginPath(); for (let i = 0; i < 6; i++) { ctx.moveTo(x, y - 4); ctx.lineTo(x + (i - 2.5) * 9 * s, y - 20 * s - hash(i, x | 0) * 8); } ctx.stroke(); }
function cairn(x, y, s, P) {
  if (hasSpr('cairn')) { spr('cairn', x + 2.5, y - 2, 0, s, s, qcol(P.rim)); spr('cairn', x, y, 0, s, s, qcol(P.sil)); return; } silh(c => { ctx.fillStyle = c; [[0, -10, 18], [-3, -28, 14], [3, -43, 10], [0, -54, 6]].forEach(([dx, dy, r]) => { ctx.beginPath(); ctx.ellipse(x + dx * s, y + dy * s, r * s, r * .7 * s, 0, 0, TAU); ctx.fill(); }); }, P); }
// Dad's memorial cairn: stones + walking stick, cloth strip (8 fps) knotted at (-36,-134)
function dadCairn(x, y, s, P) {
  if (!hasSpr('cairn_dad')) return false;
  sprSil('cairn_dad', x, y, 0, s, s, P, 2);
  const f = Math.floor(G.t * 8) % 4, kx = x - 36 * s, ky = y - 134 * s;
  spr('cairn_cloth' + f, kx + 1.5, ky - 1.5, 0, s, s, qcol(P.rim)); spr('cairn_cloth' + f, kx, ky, 0, s, s, '#8a2a34');
  return true;
}
function marker(x, y, s, P) { return sprSil('marker_sign', x, y, 0, s, s, P, 2); }
function tablet(cx, by, w, h, lines, size, glow, P) {
  if (glow > 0) { const g = ctx.createRadialGradient(cx, by - h / 2, 0, cx, by - h / 2, w * .8); g.addColorStop(0, 'rgba(255,190,110,' + glow * .45 + ')'); g.addColorStop(1, 'rgba(255,150,90,0)'); ctx.fillStyle = g; ctx.fillRect(cx - w, by - h - w * .4, w * 2, h + w * .8); }
  silh(c => { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(cx - w / 2, by); ctx.lineTo(cx - w / 2, by - h + 14); ctx.quadraticCurveTo(cx, by - h - 12, cx + w / 2, by - h + 14); ctx.lineTo(cx + w / 2, by); ctx.closePath(); ctx.fill(); }, P);
  lines.forEach((l, i) => text(l, cx, by - h + 8 + (h - 8) / (lines.length + 1) * (i + 1), size, 'carve', 'rgba(0,0,0,0)', 0.1));
}
function drawTrailhead(r, P) {
  const y = r.y;
  // big carved trail sign on two posts
  silh(c => { ctx.fillStyle = c; ctx.fillRect(-246, y - 470, 22, 470); ctx.fillRect(224, y - 470, 22, 470); ctx.save(); ctx.translate(0, y - 390); ctx.rotate(-.025); rrect(-268, -74, 536, 148, 20); ctx.fill(); ctx.restore(); }, P);
  ctx.save(); ctx.translate(0, y - 390); ctx.rotate(-.025);
  text('POGO PANIC', 0, -10, 80, 'warm', '#5a2410', 12);
  text(TRAIL_NOTE.join(' ').replace(/\s+/g, ' '), 0, 42, 24, 'carve', 'rgba(0,0,0,0)', .1);
  ctx.restore();
  // summit / best marker
  const lines = ['SUMMIT', B.summitM + 'm \u2192']; if (G.best > 0) lines.push('BEST ' + G.best + 'm');
  tablet(300, y - 6, 150, lines.length > 2 ? 96 : 70, lines, 19, 0, P);
  saguaro(-560, y, 150, P); saguaro(-760, y, 110, P); scrub(-650, y, 1.2, P); scrub(-420, y, .9, P);
  // nomad tent at the trailhead
  drawTent(-860, y, 1, P, true);
}
function drawTent(x, y, s, P, lit) {
  if (hasSpr('tent')) { spr('tent', x + 2.5, y - 2, 0, s, s, qcol(P.rim)); spr('tent', x, y, 0, s, s, qcol(P.sil)); if (!lit) return; }
  else
  silh(c => { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x - 90 * s, y); ctx.lineTo(x - 70 * s, y - 62 * s); ctx.lineTo(x - 20 * s, y - 92 * s); ctx.lineTo(x + 40 * s, y - 70 * s); ctx.lineTo(x + 95 * s, y); ctx.closePath(); ctx.fill(); ctx.fillRect(x - 22 * s, y - 112 * s, 4, 30 * s); ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - 20 * s, y - 108 * s); ctx.lineTo(x - 130 * s, y); ctx.moveTo(x - 20 * s, y - 108 * s); ctx.lineTo(x + 130 * s, y); ctx.stroke(); }, P);
  if (lit) { const g = ctx.createRadialGradient(x, y - 20, 0, x, y - 20, 50); g.addColorStop(0, 'rgba(255,190,110,.65)'); g.addColorStop(1, 'rgba(255,140,80,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - 14, y); ctx.lineTo(x, y - 40); ctx.lineTo(x + 18, y); ctx.fill(); }
}
function campfire(x, y, lit, P) {
  ctx.fillStyle = P.sil; ctx.save(); ctx.translate(x, y - 6); ctx.rotate(.4); ctx.fillRect(-24, -5, 48, 10); ctx.rotate(-.8); ctx.fillRect(-24, -5, 48, 10); ctx.restore();
  if (!lit) return;
  const f = 1 + Math.sin(G.t * 18) * .12;
  let g = ctx.createRadialGradient(x, y - 24, 0, x, y - 24, 120); g.addColorStop(0, 'rgba(255,170,80,.45)'); g.addColorStop(1, 'rgba(255,120,60,0)'); ctx.fillStyle = g; ctx.fillRect(x - 120, y - 144, 240, 240);
  g = ctx.createLinearGradient(0, y - 60, 0, y); g.addColorStop(0, '#fff3c0'); g.addColorStop(1, '#ff7a2a');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - 17, y - 8); ctx.quadraticCurveTo(x - 6, y - 40 * f, x, y - 62 * f); ctx.quadraticCurveTo(x + 6, y - 40 * f, x + 17, y - 8); ctx.fill();
}
function drawCamp(r, P) {
  const c = CAMPS[r.camp], y = r.y;
  drawTent(r.x + 95, y, .85, P, G.campReached > r.camp);
  campfire(r.x + 215, y, G.campReached > r.camp, P);
  const px = r.x + r.w - 58;
  if (c.prop === 'oldpogo') silh(col => { ctx.save(); ctx.translate(px, y); ctx.rotate(.5); ctx.fillStyle = col; ctx.fillRect(-4, -112, 8, 112); ctx.fillRect(-20, -42, 40, 8); ctx.fillRect(-18, -106, 36, 7); ctx.strokeStyle = col; ctx.lineWidth = 4; ctx.beginPath(); for (let i = 0; i < 4; i++) { ctx.moveTo(-9, -26 + i * 6); ctx.lineTo(9, -23 + i * 6); } ctx.stroke(); ctx.restore(); }, P);
  else if (c.prop === 'scarf') {
    silh(col => { ctx.fillStyle = col; ctx.fillRect(px - 3, y - 130, 6, 130); }, P);
    const sg = ctx.createLinearGradient(px, 0, px + 90, 0); sg.addColorStop(0, '#c23a3a'); sg.addColorStop(1, '#6a1f35');
    ctx.fillStyle = sg; ctx.beginPath(); ctx.moveTo(px, y - 124); for (let i = 0; i <= 8; i++) ctx.lineTo(px + i * 12, y - 124 + Math.sin(G.t * 6 - i * .7) * 6 * i / 8 + i * 2); for (let i = 8; i >= 0; i--) ctx.lineTo(px + i * 12, y - 110 + Math.sin(G.t * 6 - i * .7) * 6 * i / 8 + i * 3); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = P.rim; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(px, y - 124); for (let i = 0; i <= 8; i++) ctx.lineTo(px + i * 12, y - 124 + Math.sin(G.t * 6 - i * .7) * 6 * i / 8 + i * 2); ctx.stroke();
  } else { silh(col => { ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(px, y - 2, 52, 44, 0, Math.PI, TAU); ctx.fill(); }, P); text('D + KID', px, y - 22, 18, 'carve', 'rgba(0,0,0,0)', .1); }
  const g = G.noteGlow && G.noteGlow.r === r ? Math.max(0, 1 - G.noteGlow.t / 4) : 0;
  tablet(r.x + r.w / 2 + 20, y - 150, 270, 96, [c.name, ...c.lines], 20, g, P);
}
function drawSummit(r, P) {
  const cx = r.x + r.w / 2 + 60, y = r.y;
  if (!dadCairn(cx - 120, y, 1.15, P)) cairn(cx - 110, y, 1.6, P);
  silh(c => { ctx.fillStyle = c; ctx.fillRect(cx - 4, y - 300, 8, 300); ctx.beginPath(); ctx.arc(cx, y - 302, 8, 0, TAU); ctx.fill(); }, P);
  if (G.summitDone) {
    const t = clamp(G.summitT / 1.6, 0, 1), fy = lerp(y - 30, y - 290, 1 - Math.pow(1 - t, 3));
    ctx.save(); ctx.translate(cx + 4, fy);
    const fg = ctx.createLinearGradient(0, 0, 120, 80); fg.addColorStop(0, '#e2453f'); fg.addColorStop(1, '#7a1f3a');
    ctx.fillStyle = fg; ctx.beginPath(); for (let i = 0; i <= 8; i++) ctx.lineTo(i * 15, Math.sin(G.t * 7 - i * .8) * 7 * i / 8); for (let i = 8; i >= 0; i--) ctx.lineTo(i * 15, 78 + Math.sin(G.t * 7 - i * .8) * 7 * i / 8); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ffd29a'; ctx.lineWidth = 3; ctx.beginPath(); for (let i = 0; i <= 8; i++) ctx.lineTo(i * 15, Math.sin(G.t * 7 - i * .8) * 7 * i / 8); ctx.stroke();
    text('DAD', 58, 40 + Math.sin(G.t * 7 - 3) * 3, 28, 'warm', '#4a1020', 5);
    ctx.restore();
  } else text('SUMMIT', cx, y - 336, 38, 'warm', PAL.outline, 8);
}
function drawDecor(r, top, bot, P) {
  if (r.y < top - 480 || r.y > bot + 40 || !r.active && r.fallen) return;
  if (r.trailhead) { drawTrailhead(r, P); return; }
  if (r.camp != null) { drawCamp(r, P); return; }
  if (r.summit) { drawSummit(r, P); return; }
  if (r.kind === 'pillar' && r.w > 150) {
    if (r.bi === 0) { if (r.hv > .35) saguaro(r.x + 30, r.y, 90 + r.hv * 50, P); if (r.hv > .6) scrub(r.x + r.w - 34, r.y, 1, P); }
    else if (r.bi === 1 && r.hv > .45) { scrub(r.x + 28, r.y, .9, P); if (r.hv > .75) silh(c => { ctx.strokeStyle = c; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(r.x + r.w - 40, r.y); ctx.lineTo(r.x + r.w - 44, r.y - 60); ctx.lineTo(r.x + r.w - 66, r.y - 84); ctx.moveTo(r.x + r.w - 44, r.y - 50); ctx.lineTo(r.x + r.w - 22, r.y - 76); ctx.stroke(); }, P); }
    else if (r.bi >= 2 && r.hv > .55) cairn(r.x + 30, r.y, .8, P);
  }
  if (r.note) { const g = G.noteGlow && G.noteGlow.r === r ? Math.max(0, 1 - G.noteGlow.t / 4) : 0; tablet(r.x + r.w / 2, r.y, Math.min(240, r.w + 60), 74, r.note.lines, 19, g, P); if (!marker(r.x + 4, r.y, .62, P)) cairn(r.x + 16, r.y, .6, P); }
}
// ---- hazards / pickups ----
const GLOW = 'rgba(255,140,70,.6)';
function drawProps(P, x0, x1, top, bot) {
  const rc = qcol(P.rim), sc2 = qcol(P.sil);
  for (const p of G.props) {
    if (p.x < x0 - 260 || p.x > x1 + 260 || p.y < top - 40 || p.y > bot + 400 || (p.on && !p.on.active)) continue;
    if (!hasSpr(p.k)) { if (p.kind === 'saguaro') saguaro(p.x, p.y, 300 * p.sc, P); continue; }
    if (p.kind === 'saguaro') { const g = ctx.createRadialGradient(p.x, p.y - 150 * p.sc, 0, p.x, p.y - 150 * p.sc, 170 * p.sc); g.addColorStop(0, 'rgba(255,120,70,.16)'); g.addColorStop(1, 'rgba(255,120,70,0)'); ctx.fillStyle = g; ctx.fillRect(p.x - 170 * p.sc, p.y - 320 * p.sc, 340 * p.sc, 340 * p.sc); }
    spr(p.k, p.x + 1.8, p.y - 1.8, 0, p.sc, p.sc, rc); spr(p.k, p.x, p.y + .5, 0, p.sc, p.sc, sc2);
  }
}
function drawVulture(b, P) {
  if (hasSpr('vult0')) {
    const fc = b.face || 1;
    if (b.alive) { const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, 80); g.addColorStop(0, 'rgba(255,140,80,.18)'); g.addColorStop(1, 'rgba(255,140,80,0)'); ctx.fillStyle = g; ctx.fillRect(b.x - 80, b.y - 80, 160, 160); sprSil('vult' + vultFrame(b, G.t), b.x, b.y, 0, fc, 1, P, 2); }
    else { ctx.save(); ctx.globalAlpha = clamp(1.2 - b.dead, 0, 1); sprSil('vult_stomp', b.x, b.y, b.rot || 0, fc, 1, P, 2); ctx.restore(); }
    return;
  }
  ctx.save(); ctx.translate(b.x, b.y);
  if (!b.alive) { ctx.rotate(b.dead * 9); ctx.globalAlpha = clamp(1 - b.dead, 0, 1); }
  ctx.scale(b.face || 1, 1);
  const flap = Math.sin(G.t * 9 + b.ph);
  const shape = (c, lw) => { ctx.fillStyle = c; ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(-34, 0); ctx.quadraticCurveTo(0, -16, 30, -4); ctx.quadraticCurveTo(0, 14, -34, 0); ctx.fill(); if (lw) ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-6, -4); ctx.lineTo(-38, -10 - flap * 34); ctx.lineTo(-58, -4 - flap * 40); ctx.lineTo(-30, 4); ctx.closePath(); ctx.fill(); if (lw) ctx.stroke();
    ctx.beginPath(); ctx.moveTo(6, -4); ctx.lineTo(26, -14 - flap * 28); ctx.lineTo(44, -8 - flap * 32); ctx.lineTo(20, 4); ctx.closePath(); ctx.fill(); if (lw) ctx.stroke();
    ctx.beginPath(); ctx.arc(34, -10, 8, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.moveTo(40, -12); ctx.lineTo(50, -6); ctx.lineTo(40, -4); ctx.fill(); };
  shape(GLOW, 6); shape(P.sil, 0);
  ctx.fillStyle = '#ffcf6a'; ctx.beginPath(); ctx.arc(36, -12, 2.4, 0, TAU); ctx.fill();
  ctx.restore();
}
function drawWeed(w, P) {
  if (hasSpr('tumbleweed')) { ctx.save(); if (!w.alive) ctx.globalAlpha = clamp(1 - w.dead, 0, 1); const g = ctx.createRadialGradient(w.x, w.y, 0, w.x, w.y, 70); g.addColorStop(0, 'rgba(255,150,80,.28)'); g.addColorStop(1, 'rgba(255,150,80,0)'); ctx.fillStyle = g; ctx.fillRect(w.x - 70, w.y - 70, 140, 140); spr('tumbleweed', w.x + 2, w.y - 2, w.rot, 1, 1, qcol(P.rim)); spr('tumbleweed', w.x, w.y, w.rot, 1, 1, PAL.sil); ctx.restore(); return; }
  ctx.save(); ctx.translate(w.x, w.y); ctx.rotate(w.rot); if (!w.alive) ctx.globalAlpha = clamp(1 - w.dead, 0, 1);
  const R0 = B.weedR;
  for (const [c, lw] of [[GLOW, 6], [P.sil, 3]]) { ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(0, 0, R0, 0, TAU); for (let i = 0; i < 7; i++) { const a = i * 2.4; ctx.moveTo(Math.cos(a) * R0, Math.sin(a) * R0); ctx.quadraticCurveTo(Math.cos(a + 1) * R0 * .2, Math.sin(a + 1) * R0 * .2, Math.cos(a + 2.2) * R0, Math.sin(a + 2.2) * R0); } ctx.stroke(); }
  ctx.restore();
}
function drawRockFalling(k, P) {
  if (k.k && hasSpr(k.k)) {
    ctx.strokeStyle = 'rgba(255,190,130,.35)'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(k.x, k.y - k.s); ctx.lineTo(k.x, k.y - k.s - Math.min(140, k.vy * .08)); ctx.stroke();
    spr(k.k, k.x + 2.5, k.y - 2.5, k.rot, k.sc, k.sc, '#ffa060'); spr(k.k, k.x, k.y, k.rot, k.sc, k.sc, qcol(P.sil)); return;
  }
  ctx.save(); ctx.translate(k.x, k.y); ctx.rotate(k.rot);
  const poly = () => { ctx.beginPath(); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, rr2 = k.s * (.8 + hash(i, (k.s * 10) | 0) * .35); ctx.lineTo(Math.cos(a) * rr2, Math.sin(a) * rr2); } ctx.closePath(); };
  poly(); ctx.strokeStyle = 'rgba(255,120,60,.75)'; ctx.lineWidth = 7; ctx.stroke(); ctx.fillStyle = P.sil; ctx.fill();
  ctx.restore();
  // speed streak
  ctx.strokeStyle = 'rgba(255,190,130,.35)'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(k.x, k.y - k.s); ctx.lineTo(k.x, k.y - k.s - Math.min(140, k.vy * .08)); ctx.stroke();
}
function drawCoin(c) {
  if (hasSpr('coin0') && SPR.catlas) { // Modelr gold coin: 6-frame half-turn at 12 fps, staggered, slow bob
    const f = Math.floor(G.t * 12 + c.ph * 3) % 6, y = c.y + Math.sin(G.t * 5.2 + c.ph) * 3;
    const g = ctx.createRadialGradient(c.x, y, 0, c.x, y, 34); g.addColorStop(0, 'rgba(255,210,110,.35)'); g.addColorStop(1, 'rgba(255,190,90,0)'); ctx.fillStyle = g; ctx.fillRect(c.x - 34, y - 34, 68, 68);
    sprC('coin' + f, c.x, y, 0, 1.1, 1.1); return;
  }
  const s = Math.abs(Math.cos(G.t * 4 + c.ph));
  ctx.fillStyle = PAL.outline; ctx.beginPath(); ctx.ellipse(c.x, c.y, 16 * s + 4, 18, 0, 0, TAU); ctx.fill();
  const g = ctx.createLinearGradient(0, c.y - 15, 0, c.y + 15); g.addColorStop(0, '#fff6c8'); g.addColorStop(.5, '#ffc84a'); g.addColorStop(1, '#e0801e');
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(c.x, c.y, 12 * s + 2, 14, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#fffbe8'; ctx.fillRect(c.x - 2 * s, c.y - 8, 4 * s, 16);
}
function drawPickup(p) {
  const bob = Math.sin(G.t * 3 + p.ph) * 8, x = p.x, y = p.y + bob;
  const g = ctx.createRadialGradient(x, y, 0, x, y, 54); g.addColorStop(0, 'rgba(150,255,255,.55)'); g.addColorStop(1, 'rgba(80,200,255,0)'); ctx.fillStyle = g; ctx.fillRect(x - 54, y - 54, 108, 108);
  ctx.lineCap = 'round';
  const coil = () => { ctx.beginPath(); for (let i = 0; i <= 24; i++) { const t = i / 24; ctx.lineTo(x + Math.sin(t * TAU * 3) * 16, y + 22 - t * 44); } ctx.stroke(); };
  ctx.strokeStyle = PAL.outline; ctx.lineWidth = 10; coil(); ctx.strokeStyle = '#a8ffff'; ctx.lineWidth = 5; coil();
}
// ---- the haboob: a towering wall of sand rolling up the trail ----
function drawStorm() {
  const s = G.storm, R0 = B.stormR;
  const pts = [0, -420, -840, -1260].map(o => pathPos(s.s + o));
  const top = Math.min(...pts.map(p => p.y)) - R0 * 1.6;
  const gg = ctx.createLinearGradient(0, top, 0, s.y + R0 * 1.2); gg.addColorStop(0, '#f0a868'); gg.addColorStop(.35, '#b9643e'); gg.addColorStop(1, '#4a2230');
  ctx.fillStyle = gg;
  ctx.beginPath();
  for (let k = pts.length - 1; k >= 0; k--) { const p = pts[k]; for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + G.t * .5 + k, rr2 = R0 * (.42 + hash(i + k * 7, 6) * .22) * (1 + Math.sin(G.t * 1.7 + i) * .07); const cx = p.x + Math.cos(a) * R0 * .55, cy = p.y - 60 + Math.sin(a) * R0 * .5; ctx.moveTo(cx + rr2, cy); ctx.arc(cx, cy, rr2, 0, TAU); } }
  ctx.fill();
  // the wall: everything behind the front is buried
  const back = pathPos(s.s - 1700);
  ctx.fillRect(Math.min(back.x, pts[3].x) - 2400, top + R0 * .6, Math.max(0, pts[3].x - Math.min(back.x, pts[3].x) + 2400), 6000);
  // lit billows along the top edge
  ctx.fillStyle = 'rgba(255,200,140,.25)';
  ctx.beginPath(); for (let i = 0; i < 6; i++) { const p = pts[i % 4], cx = p.x + (hash(i, 8) - .5) * R0, cy = p.y - R0 * .7 + Math.sin(G.t * 2 + i) * 10; ctx.moveTo(cx + 80, cy); ctx.arc(cx, cy, 80 + hash(i, 9) * 60, 0, TAU); } ctx.fill();
  // grumpy glowing eyes
  ctx.fillStyle = 'rgba(255,210,120,.9)'; const ex = s.x + 90, ey = s.y - 120, bl = Math.max(.15, Math.abs(Math.sin(G.t * .9)));
  ctx.beginPath(); ctx.ellipse(ex - 40, ey, 18, 7 * bl + 2, -.25, 0, TAU); ctx.ellipse(ex + 40, ey, 18, 7 * bl + 2, .25, 0, TAU); ctx.fill();
  // flying sand
  ctx.strokeStyle = 'rgba(255,200,140,.4)'; ctx.lineWidth = 2; ctx.beginPath();
  for (let i = 0; i < 26; i++) { const x = s.x + R0 * .3 + ((G.t * 900 + hash(i, 11) * 1200) % 1200), y = s.y - R0 + hash(i, 12) * R0 * 1.8 + Math.sin(G.t * 3 + i) * 20; ctx.moveTo(x, y); ctx.lineTo(x + 30, y + 3); } ctx.stroke();
}
function drawRiderFull(P) {
  const useSpr = hasSpr('r_idle0'), face = riderFace(), rimC = qcol(P.rim);
  const sdx = VIEW.sunX - (R.p.x - G.cam.x), sdy = VIEW.sunY - (R.p.y - 40 - G.cam.y), sdl = Math.hypot(sdx, sdy) || 1, rox = sdx / sdl * 1.7, roy = sdy / sdl * 1.7;
  if (useSpr && R.state === 'dead' && R.rag) { drawRiderHurt(R.rag, face, rimC, rox, roy); drawRiderHurt(R.rag, face, PAL.sil2); return; }
  if (R.state === 'dead' && R.rag) { const g = R.rag;
    drawRider(g.stick.x + 2.5, g.stick.y - 2, g.stick.th, 0, 0, 'stick', P.rim); drawRider(g.body.x + 2.5, g.body.y - 2, g.body.th, 0, 0, 'body', P.rim);
    drawRider(g.stick.x, g.stick.y, g.stick.th, 0, 0, 'stick', PAL.sil2); drawRider(g.body.x, g.body.y, g.body.th, 0, 0, 'body', PAL.sil2, true); return; }
  // warm backlight so the silhouette reads against dark rock
  const hl = ctx.createRadialGradient(R.p.x, R.p.y - 30, 0, R.p.x, R.p.y - 30, 95); hl.addColorStop(0, rgba(P.rim, .28)); hl.addColorStop(1, rgba(P.rim, 0)); ctx.fillStyle = hl; ctx.fillRect(R.p.x - 95, R.p.y - 125, 190, 190);
  if (R.super) { const g = ctx.createRadialGradient(R.p.x, R.p.y - 20, 0, R.p.x, R.p.y - 20, 80); g.addColorStop(0, 'rgba(150,255,255,.45)'); g.addColorStop(1, 'rgba(80,200,255,0)'); ctx.fillStyle = g; ctx.fillRect(R.p.x - 80, R.p.y - 100, 160, 160); }
  if (useSpr) { const an = riderAnim(); drawRiderSprite(R.p.x + rox, R.p.y + roy, R.th, an, face, rimC); drawRiderSprite(R.p.x, R.p.y, R.th, an, face, PAL.sil2); return; }
  // the long wrap: verlet scarf chain
  if (B.scarfPhys && SCARF.pts) { drawScarf(P.rim, 2.5, -2, 10); drawScarf(PAL.sil2, 0, 0, 9); }
  const c = R.state === 'ground' ? Math.min(1, R.c) : 0, sq = R.state === 'air' ? clamp(Math.hypot(R.v.x, R.v.y) / 9000, 0, .18) : -R.squash * .6;
  drawRider(R.p.x + 2.5, R.p.y - 2, R.th, c, sq, 'all', P.rim);
  drawRider(R.p.x, R.p.y, R.th, c, sq, 'all', PAL.sil2, true);
}
// ---- screen-space light: dust motes + blowing sand ----
function drawMotes(P) {
  const cam = G.cam, wind = .4 + G.stormNear * 1.6;
  ctx.fillStyle = 'rgba(255,230,180,.8)';
  for (let i = 0; i < 45; i++) { const x = wrap2(hash(i, 31) * VW + G.t * (8 + hash(i, 32) * 14) - cam.x * .5, 0, VW), y = wrap2(hash(i, 33) * VH + Math.sin(G.t * .7 + i) * 30 - cam.y * .5, 0, VH); const near = 1 - clamp(Math.hypot(x - VIEW.sunX, y - VIEW.sunY) / 700, 0, 1); ctx.globalAlpha = .25 + .6 * near * (.5 + .5 * Math.sin(G.t * 2 + i)); ctx.beginPath(); ctx.arc(x, y, 1.2 + hash(i, 34) * 2.2, 0, TAU); ctx.fill(); }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(255,205,150,.32)'; ctx.lineWidth = 1.6; ctx.beginPath();
  const n = Math.round(20 + 40 * G.stormNear);
  for (let i = 0; i < n; i++) { const x = wrap2(hash(i, 41) * VW + G.t * (420 + hash(i, 42) * 300) * wind, -40, VW + 40), y = wrap2(VH * (.45 + hash(i, 43) * .55) - cam.y * .2, VH * .3, VH); ctx.moveTo(x, y); ctx.lineTo(x + 22 * wind, y + 1.5); }
  ctx.stroke();
}
function render() {
  const cam = G.cam;
  const sx = (fx() - .5) * cam.shake, sy = (fx() - .5) * cam.shake;
  ctx.setTransform(SC, 0, 0, SC, 0, 0);
  const P = drawSky();
  P.sil = PAL.sil;
  ctx.save(); ctx.translate(-cam.x + sx, -cam.y + sy);
  TG = ctx.createLinearGradient(0, cam.y, 0, cam.y + VH); TG.addColorStop(0, mix(bk(VIEW.bb, 'sil'), P.haze, .08)); TG.addColorStop(1, PAL.sil2);
  const x0 = cam.x - 80, x1 = cam.x + VW + 80, top = cam.y - 80, bot = cam.y + VH + 80;
  const vis = G.rects.filter(r => r.x < x1 + 300 && r.x + r.w > x0 - 300 && r.y < bot + 400 && r.y + r.h > top);
  if (G.best > 0 && G.best < B.summitM) { const by = -G.best * B.pxPerM; if (by > top && by < bot) { ctx.strokeStyle = 'rgba(255,220,170,.5)'; ctx.lineWidth = 3; ctx.setLineDash([16, 14]); ctx.beginPath(); ctx.moveTo(x0, by); ctx.lineTo(x1, by); ctx.stroke(); ctx.setLineDash([]); text('BEST ' + G.best + 'm', cam.x + VW - 110, by - 20, 24, 'warm'); } }
  for (const r of vis) if (r.kind === 'pillar' || r.kind === 'cliff' || r.kind === 'summit') drawRock(r, top, bot, P);
  for (const r of vis) if (!(r.kind === 'pillar' || r.kind === 'cliff' || r.kind === 'summit')) drawRock(r, top, bot, P);
  drawProps(P, x0, x1, top, bot);
  for (const r of vis) drawDecor(r, top, bot, P);
  for (const c of G.coins) if (!c.taken && c.y > top && c.y < bot && c.x > x0 && c.x < x1) drawCoin(c);
  for (const p of G.pickups) if (!p.taken && p.x > x0 && p.x < x1 && p.y > top && p.y < bot) drawPickup(p);
  for (const b of G.birds) if (b.x > x0 && b.x < x1 && b.y > top && b.y < bot && b.dead < 1.2) drawVulture(b, P);
  for (const w of G.weeds) if (w.x > x0 - 40 && w.x < x1) drawWeed(w, P);
  for (const k of G.rocks) drawRockFalling(k, P);
  for (const sp of G.spawners) if (sp.warn) { const wx = sp.wx; ctx.globalAlpha = .6 + .4 * Math.sin(G.t * 20); text('!', wx, cam.y + 40, 44, 'hot'); ctx.globalAlpha = 1; }
  for (const p of G.parts) if (p.t === 'smoke') { const a = clamp(p.life / p.max, 0, 1); ctx.fillStyle = 'rgba(46,24,22,' + (a * a * .26).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(p.x, p.y, p.s * (2.2 - a * 1.2), 0, TAU); ctx.fill(); }
  if (R.superAir && R.trail.length > 2) { ctx.lineCap = 'round'; for (let i = 1; i < R.trail.length; i++) { const a = R.trail[i - 1], b2 = R.trail[i]; ctx.strokeStyle = R.superAir ? 'rgba(150,255,255,' + (i / R.trail.length * .7) + ')' : 'rgba(255,215,160,' + (i / R.trail.length * .4) + ')'; ctx.lineWidth = i * (R.superAir ? 2.4 : 1.5); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b2.x, b2.y); ctx.stroke(); } }
  if (R.state === 'ground' && R.catch && R.c > .05 && G.mode !== 'dead') drawPreview();
  drawRiderFull(P);
  for (const p of G.parts) {
    const a = clamp(p.life / p.max, 0, 1);
    if (p.t === 'smoke') continue;
    if (p.t === 'dust') { ctx.fillStyle = 'rgba(214,150,104,' + a * .7 + ')'; ctx.beginPath(); ctx.arc(p.x, p.y, p.s * (1.6 - a * .6), 0, TAU); ctx.fill(); }
    else if (p.t === 'star') drawStar(p.x, p.y, p.s, p.col, a);
    else if (p.t === 'confetti' || p.t === 'feather') { ctx.save(); ctx.globalAlpha = a; ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.t === 'feather' ? PAL.sil : p.col; ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); ctx.restore(); }
    else { ctx.fillStyle = p.col; ctx.globalAlpha = a; ctx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s); ctx.globalAlpha = 1; }
  }
  if (G.mode !== 'start' || G.storm.x > x0 - 800) drawStorm();
  for (const t of G.texts) { const a = clamp(t.life / t.max * 2.5, 0, 1); const pop = 1 + Math.max(0, (t.life - t.max + .12) / .12) * .5; ctx.globalAlpha = a; const hw = Math.min(VW / 2 - 10, t.text.length * t.size * .28 + 20); text(t.text, clamp(t.x, cam.x + hw, cam.x + VW - hw), t.y, t.size * pop, t.col === '#fff' || t.col === '#ffffff' ? 'warm' : t.col); ctx.globalAlpha = 1; }
  const hx = R.p.x - 130;
  drawHint('charge', hx, (R.state === 'ground' ? R.p.y : R.tip.y - 84) - 60, 'DRAG DOWN, LET GO', 'down');
  drawHint('lean', R.p.x, R.p.y + 140, B.aimInvert ? 'PULL THE OTHER WAY TO AIM' : 'DRAG SIDEWAYS TO LEAN', 'side');
  if (G.hintA.kick > .01) { ctx.globalAlpha = G.hintA.kick; text('TILT YOUR STICK INTO WALLS', R.p.x, R.p.y + 150, 34, 'warm'); text('TO KICK OFF THEM!', R.p.x, R.p.y + 190, 34, 'warm'); ctx.globalAlpha = 1; }
  if (G.hintA.spin > .01) { ctx.globalAlpha = G.hintA.spin; text('HOLD + DRAG FAR IN THE AIR', R.p.x, R.p.y + 150, 32, 'warm'); text(B.airSpinInvert ? 'TO FLIP (PULL OPPOSITE)' : 'TO FLIP', R.p.x, R.p.y + 188, 28, 'warm'); ctx.globalAlpha = 1; }
  ctx.restore();
  drawMotes(P);
  if (G.stormNear > 0 && G.mode !== 'start') {
    const sxs = G.storm.x - cam.x, sys = G.storm.y - cam.y;
    const off = sxs < -100 || sxs > VW + 100 || sys < -100 || sys > VH + 100;
    if (off && G.mode === 'play' && G.stormNear > .2) { const ax = clamp(sxs, 40, VW - 40), ay = clamp(sys, 220, VH - 60); ctx.globalAlpha = Math.min(1, G.stormNear * 1.6) * (.6 + .4 * Math.sin(G.t * 10)); text('SANDSTORM!', ax + (ax < VW / 2 ? 90 : -90), ay, 28, 'hot', PAL.outline, 7); ctx.globalAlpha = 1; }
  }
  if (!POST.gl && G.flash > 0) { ctx.fillStyle = 'rgba(255,240,220,' + G.flash * .5 + ')'; ctx.fillRect(0, 0, VW, VH); }
  drawHUD();
  // ---- post uniforms
  const dtR = clamp(G.t - VIEW.lastT, 0, .1); VIEW.lastT = G.t;
  const vis2 = sunOcclusion();
  G.sunVis += (vis2 - G.sunVis) * (dtR > 0 ? Math.min(1, dtR * 7) : 1);
  VIEW.sunVisSoft += (G.sunVis - VIEW.sunVisSoft) * (dtR > 0 ? Math.min(1, dtR * 3) : 1);
  const bb = VIEW.bb, sunC = pcol(bk(bb, 'sun')).map(v => v / 255);
  const camLow = clamp(1 - (-cam.y / B.pxPerM) / 80, 0, 1);
  POST.present({
    sun: [VIEW.sunX / VW, 1 - VIEW.sunY / VH], sunVis: G.sunVis * .9, sunVisSoft: .25 + .75 * VIEW.sunVisSoft, sunCol: sunC,
    rays: .24, bloom: .38, shimmer: (bkS(bb, 'shimmer') * .6 + camLow * .5), ca: G.ca, grain: .045, flash: G.flash * .45,
    gain: bkN(bb, 'gain'), lift: bkN(bb, 'lift'),
    storm: [(G.storm.x - cam.x) / VW, 1 - (G.storm.y - cam.y) / VH, G.mode === 'start' ? 0 : G.stormNear],
    rip: G.ripples.map(r => [(r.x - cam.x) / VW, 1 - (r.y - cam.y) / VH, r.t, r.s]),
  });
}

// ---------- HUD (tiny, in-corner) ----------
function drawHUD() {
  if (G.noHud) return;
  ctx.setTransform(SC, 0, 0, SC, 0, 0);
  if (G.mode !== 'start') {
    htext(Math.floor(G.maxH) + 'm', 26, 46, 46);
    htext(G.score + ' pts', 28, 84, 22, .9);
    if (G.combo > 1) htext('combo x' + G.combo, 28, 110, 20, .85, 'left', '#ffd9a0');
    htext('best ' + G.best + 'm' + (G.campStart > 0 ? '  ·  from camp ' + G.campStart : ''), 28, G.combo > 1 ? 134 : 110, 17, .7);
  }
  // altitude track to the summit (right edge)
  const tx = VW - 34, ty0 = 110, ty1 = Math.min(VH * .5, 560), yAt = m => lerp(ty1, ty0, clamp(m / B.summitM, 0, 1));
  ctx.globalAlpha = .7;
  ctx.strokeStyle = 'rgba(30,10,16,.35)'; ctx.lineCap = 'round'; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(tx, ty0); ctx.lineTo(tx, ty1); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,240,220,.35)'; ctx.lineWidth = 4; ctx.stroke();
  const tgr = ctx.createLinearGradient(0, ty1, 0, ty0); tgr.addColorStop(0, '#ff8a4a'); tgr.addColorStop(1, '#ffe7a0'); ctx.strokeStyle = tgr; ctx.beginPath(); ctx.moveTo(tx, ty1); ctx.lineTo(tx, yAt(G.maxH)); ctx.stroke();
  B.campsAt.forEach((m, i) => { ctx.fillStyle = G.campReached > i ? '#ff8a3d' : '#ffe9cc'; ctx.strokeStyle = PAL.outline; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(tx - 10, yAt(m) + 6); ctx.lineTo(tx, yAt(m) - 8); ctx.lineTo(tx + 10, yAt(m) + 6); ctx.closePath(); ctx.fill(); ctx.stroke(); });
  if (G.best > 0) { ctx.fillStyle = '#fff'; ctx.fillRect(tx - 14, yAt(G.best) - 2, 28, 4); }
  ctx.fillStyle = PAL.outline; ctx.fillRect(tx - 2, ty0 - 34, 4, 34); ctx.fillStyle = G.summitDone || G.summits ? '#e2453f' : '#ffe9cc'; ctx.beginPath(); ctx.moveTo(tx + 2, ty0 - 34); ctx.lineTo(tx + 22, ty0 - 27); ctx.lineTo(tx + 2, ty0 - 20); ctx.fill();
  const ry = yAt(Math.max(0, -R.p.y / B.pxPerM)); ctx.fillStyle = '#ffd36a'; ctx.strokeStyle = PAL.outline; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(tx, ry, 9, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.globalAlpha = 1;
  // biome toast
  const bnow = Math.min(G.summitDone ? 3 : 2, biomeAt(Math.max(0, -R.lastGroundY / B.pxPerM)));
  if (bnow > G.biomeShown && (bnow < 3 || G.summitT > 5)) { G.biomeShown = bnow; G.biomeToast = 2.6; }
  if (G.biomeToast > 0) { G.biomeToast -= 1 / 60; ctx.globalAlpha = clamp(G.biomeToast, 0, 1); htext(BIOMES[bnow].name, VW / 2, 200, 30, 1, 'center'); ctx.globalAlpha = 1; }
  // summit title card (screen space so it never collides with the flag or notes)
  if (G.summitDone && G.summitT < 5.5 && G.mode === 'play') {
    const a = clamp(Math.min(G.summitT / .25, (5.5 - G.summitT) / .8), 0, 1), k = 1 + .25 * Math.max(0, 1 - G.summitT * 4);
    ctx.globalAlpha = a;
    text('YOU MADE IT, KIDDO.', VW / 2, 330, 58 * k, 'hot', PAL.outline, 14);
    text('+' + B.summitPts + ' SUMMIT', VW / 2, 392, 38, '#ffd36a', PAL.outline, 9);
    text(G.summitMsg || '', VW / 2, 436, 26, 'warm', PAL.outline, 7);
    ctx.globalAlpha = 1;
  }
  // dad's note, read aloud as a fading carved card (never blocks input)
  if (G.noteGlow && G.mode === 'play' && !(G.summitDone && G.summitT < 5.5)) {
    const r = G.noteGlow.r, t = G.noteGlow.t, lines = r.note ? r.note.lines : r.camp != null ? CAMPS[r.camp].lines : null;
    if (lines) {
      const a = clamp(Math.min(t / .3, (4.6 - t) / .6), 0, 1), y = 300 + (1 - a) * 14;
      ctx.globalAlpha = a;
      const cg = ctx.createLinearGradient(0, y, 0, y + 100); cg.addColorStop(0, 'rgba(70,30,60,.88)'); cg.addColorStop(1, 'rgba(30,12,36,.92)');
      ctx.fillStyle = cg; rrect(VW / 2 - 256, y, 512, 100, 16); ctx.fill();
      ctx.strokeStyle = 'rgba(255,180,110,.8)'; ctx.lineWidth = 2.5; ctx.stroke();
      text(lines[0], VW / 2, y + 30, 30, 'carve', 'rgba(0,0,0,0)', .1); text(lines[1], VW / 2, y + 72, 30, 'carve', 'rgba(0,0,0,0)', .1);
      ctx.globalAlpha = 1;
    }
  }
  // mute icon
  ctx.save(); ctx.translate(VW - 46, 44); ctx.globalAlpha = .8;
  ctx.fillStyle = '#ffe9cc'; ctx.strokeStyle = PAL.outline; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(-16, -7); ctx.lineTo(-7, -7); ctx.lineTo(4, -16); ctx.lineTo(4, 16); ctx.lineTo(-7, 7); ctx.lineTo(-16, 7); ctx.closePath(); ctx.stroke(); ctx.fill();
  ctx.beginPath(); if (AU.muted) { ctx.moveTo(10, -8); ctx.lineTo(24, 8); ctx.moveTo(24, -8); ctx.lineTo(10, 8); ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; } else { ctx.arc(6, 0, 12, -.9, .9); ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; } ctx.stroke();
  ctx.restore();
  if (G.mode === 'dead' && G.deadT > .7) {
    const a = clamp((G.deadT - .7) * 3, 0, 1); ctx.globalAlpha = a;
    const y = VH * .42;
    const dg = ctx.createLinearGradient(0, y - 190, 0, y + 300); dg.addColorStop(0, 'rgba(90,34,60,.82)'); dg.addColorStop(1, 'rgba(24,10,32,.9)'); ctx.fillStyle = dg; rrect(60, y - 190, VW - 120, 490, 36); ctx.fill(); ctx.strokeStyle = 'rgba(255,170,100,.7)'; ctx.lineWidth = 3; ctx.stroke();
    const why = { bonk: 'HEAD BONKED', wipeout: 'WIPED OUT', storm: 'BURIED BY THE SANDSTORM', fell: 'TOOK A TUMBLE', rock: 'FALLING ROCK!', cactus: 'PRICKED BY A CACTUS' }[G.why] || 'OUCH';
    text(why, VW / 2, y - 120, why.length > 18 ? 40 : why.length > 14 ? 46 : 60, 'warm', PAL.outline, 14);
    text(Math.floor(G.maxH) + 'm', VW / 2, y, 120, 'hot', PAL.outline, 20);
    text(G.score + ' pts', VW / 2, y + 90, 46, 'warm', PAL.outline, 10);
    if (G.newBest) text('NEW BEST!', VW / 2, y + 150, 48, '#ffd36a', PAL.outline, 10);
    const p = .5 + .5 * Math.sin(G.t * 5);
    text('TAP TO GO AGAIN', VW / 2, y + 232 + p * 6, 44, 'warm', PAL.outline, 10);
    text(G.campReached > 0 ? 'from ' + CAMPS[G.campReached - 1].name.toLowerCase() : 'from the trailhead', VW / 2, y + 278, 28, '#ffd37a', PAL.outline, 7);
    ctx.globalAlpha = 1;
  }
}

// ---------- WebGL post-processing: bloom, god rays, lens flare, shimmer, ripples, CA, grading, vignette, grain ----------
// The scene is drawn with Canvas2D into `scv`, uploaded as a texture, then run through these passes.
// Performance tiers auto-drop: 3 = everything, 2 = no god rays, 1 = no shimmer + 1/8 bloom, 0 = composite only.
// Without WebGL the 2D scene is blitted with a cheap 2D vignette + flare.
const POST = (() => {
  let gl = null;
  try { if (!Q.has('nogl')) gl = cv.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, preserveDrawingBuffer: TEST, powerPreference: 'high-performance' }); } catch (e) { gl = null; }
  const P = { gl: !!gl, tier: Q.has('tier') ? +Q.get('tier') : 3, fEma: 1 / 60, cool: 0, frames: 0 };
  if (!gl) {
    const d2 = cv.getContext('2d');
    P.present = (U) => {
      d2.setTransform(1, 0, 0, 1, 0, 0); d2.drawImage(scv, 0, 0);
      const W = cv.width, H = cv.height;
      if (U.sunVis > .02) { // cheap 2D flare
        const sx = U.sun[0] * W, sy = (1 - U.sun[1]) * H, cx = W / 2, cy = H / 2;
        d2.globalCompositeOperation = 'lighter';
        for (const [k, r, a] of [[.4, .05, .25], [.8, .09, .15], [1.3, .04, .3], [1.7, .12, .1]]) { const x = sx + (cx - sx) * k * 2, y = sy + (cy - sy) * k * 2; const g = d2.createRadialGradient(x, y, 0, x, y, r * W); g.addColorStop(0, 'rgba(255,190,120,' + a * U.sunVis + ')'); g.addColorStop(1, 'rgba(255,120,80,0)'); d2.fillStyle = g; d2.fillRect(x - r * W, y - r * W, r * W * 2, r * W * 2); }
        d2.globalCompositeOperation = 'source-over';
      }
      const g = d2.createRadialGradient(W / 2, H / 2, H * .3, W / 2, H / 2, H * .75); g.addColorStop(0, 'rgba(20,8,30,0)'); g.addColorStop(1, 'rgba(20,8,30,.55)'); d2.fillStyle = g; d2.fillRect(0, 0, W, H);
    };
    P.resize = () => {};
    window.__postResize = P.resize;
    return P;
  }
  const VS = 'attribute vec2 p;varying vec2 uv;void main(){uv=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
  const HDR = 'precision mediump float;varying vec2 uv;';
  const FS_BRIGHT = HDR + `uniform sampler2D t;uniform vec2 px;uniform float th;
    void main(){vec3 c=(texture2D(t,uv+px*vec2(-1.,-1.)).rgb+texture2D(t,uv+px*vec2(1.,-1.)).rgb+texture2D(t,uv+px*vec2(-1.,1.)).rgb+texture2D(t,uv+px*vec2(1.,1.)).rgb)*.25;
    float l=dot(c,vec3(.299,.587,.114));gl_FragColor=vec4(c*smoothstep(th,th+.22,l),1.);}`;
  const FS_BLUR = HDR + `uniform sampler2D t;uniform vec2 d;
    void main(){vec3 c=texture2D(t,uv).rgb*.227;c+=(texture2D(t,uv+d).rgb+texture2D(t,uv-d).rgb)*.1946;c+=(texture2D(t,uv+d*2.).rgb+texture2D(t,uv-d*2.).rgb)*.1216;
    c+=(texture2D(t,uv+d*3.).rgb+texture2D(t,uv-d*3.).rgb)*.054;c+=(texture2D(t,uv+d*4.).rgb+texture2D(t,uv-d*4.).rgb)*.0162;gl_FragColor=vec4(c,1.);}`;
  const FS_RAYS = HDR + `uniform sampler2D t;uniform vec2 sun;
    void main(){vec2 dl=(uv-sun)*(1./28.)*.92;vec2 c=uv;float il=1.;vec3 acc=vec3(0.);
    for(int i=0;i<28;i++){c-=dl;acc+=texture2D(t,c).rgb*il;il*=.95;}gl_FragColor=vec4(acc*(1./14.),1.);}`;
  const FS_COMP = HDR + `uniform sampler2D t,bl,ry;uniform float time,asp,sunVis,rayAmt,bloomAmt,shimmer,ca,grain,flash,useRays,useBloom,rimAmt;
    uniform vec2 sun,res;uniform vec3 sunCol,gain,lift,storm;uniform vec4 rip0,rip1,rip2,rip3;
    float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    vec2 ripple(vec2 u,vec4 r){if(r.w<=0.)return vec2(0.);vec2 dv=u-r.xy;dv.x*=asp;float d=length(dv);float f=d-r.z*.7;
      float w=sin(f*70.)*exp(-abs(f)*22.)*r.w*(1.-r.z);return normalize(dv+1e-5)*w*.014*vec2(1./asp,1.);}
    float disc(vec2 p,vec2 c,float r){return smoothstep(r,r*.35,length(p-c));}
    vec3 flare(vec2 q){vec2 p=q-.5,s=sun-.5;p.x*=asp;s.x*=asp;float ds=length(p-s);vec3 f=vec3(0.);
      f+=sunCol*(.18*exp(-ds*8.)+.05*exp(-ds*2.));
      f+=sunCol*exp(-abs(p.y-s.y)*110.)*exp(-abs(p.x-s.x)*2.2)*.4;
      float an=atan(p.y-s.y,p.x-s.x);f+=sunCol*pow(max(0.,cos(an*7.+time*.07)),36.)*exp(-ds*3.5)*.4;
      f+=vec3(1.,.55,.3)*disc(p,-s*.35,.045)*.22;f+=vec3(.9,.4,.6)*disc(p,-s*.7,.08)*.13;f+=vec3(1.,.8,.4)*disc(p,-s*1.05,.03)*.28;
      f+=vec3(.6,.4,1.)*disc(p,-s*1.45,.11)*.08;f+=vec3(1.,.6,.3)*disc(p,s*.45,.02)*.25;
      float rg=length(p+s*.2);f+=vec3(1.,.5,.6)*smoothstep(.02,0.,abs(rg-.42))*.07;return f;}
    void main(){vec2 u=uv;u+=ripple(uv,rip0)+ripple(uv,rip1)+ripple(uv,rip2)+ripple(uv,rip3);
      float sm=shimmer*smoothstep(.42,0.,uv.y);u.x+=(sin(uv.y*150.+time*7.)*.0017+sin(uv.y*57.-time*3.3)*.001)*sm;u.y+=sin(uv.x*90.+time*5.)*.0007*sm;
      vec2 sv=u-storm.xy;sv.x*=asp;float sa=storm.z*smoothstep(.85,0.,length(sv));u+=vec2(sin(u.y*42.+time*9.),cos(u.x*37.+time*7.))*.007*sa;
      vec2 cd=(u-.5)*ca*.014;vec3 col=vec3(texture2D(t,u+cd).r,texture2D(t,u).g,texture2D(t,u-cd).b);
      vec2 rd=normalize((sun-u)*res+1e-4);vec2 ro=rd*(2.6*res.y/1280.)/res;
      vec3 lw=vec3(.3,.59,.11);float l0=dot(col,lw),l1=dot(texture2D(t,u+ro).rgb,lw);
      col+=sunCol*vec3(1.,.72,.45)*smoothstep(.06,.3,l1-l0)*(1.-smoothstep(.1,.24,l0))*rimAmt;
      if(useBloom>.5)col+=texture2D(bl,u).rgb*bloomAmt;
      if(useRays>.5)col+=texture2D(ry,uv).rgb*rayAmt*sunCol;
      col+=flare(uv)*sunVis;
      col=mix(col,vec3(.62,.36,.2),sa*.4);
      col=col*gain+lift;
      vec2 vv=uv-.5;vv.x*=asp*1.1;float vg=smoothstep(.9,.28,length(vv));col=mix(col*vec3(.42,.26,.4),col,vg);
      col+=(h(uv*res+fract(time)*91.)-.5)*grain;col+=vec3(flash);
      gl_FragColor=vec4(col,1.);}`;
  function sh(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
  function prog(fs) { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const U = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); U[a.name] = gl.getUniformLocation(p, a.name); } return { p, U }; }
  function tex() { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; }
  function fbo(w, h) { const t = tex(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return { t, f, w, h }; }
  let PB, PBL, PR, PC, sceneT, A, Bf, Cf, div = 4;
  try {
    PB = prog(FS_BRIGHT); PBL = prog(FS_BLUR); PR = prog(FS_RAYS); PC = prog(FS_COMP);
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    sceneT = tex(); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  } catch (e) { console.warn('post disabled', e); P.gl = false; }
  P.resize = () => {
    if (!P.gl) return;
    div = P.tier >= 2 ? 4 : 8;
    const w = Math.max(8, Math.round(cv.width / div)), h = Math.max(8, Math.round(cv.height / div));
    for (const F of [A, Bf, Cf]) if (F) { gl.deleteTexture(F.t); gl.deleteFramebuffer(F.f); }
    A = fbo(w, h); Bf = fbo(w, h); Cf = fbo(w, h);
  };
  window.__postResize = P.resize; P.resize();
  function pass(pr, F, set) { gl.bindFramebuffer(gl.FRAMEBUFFER, F ? F.f : null); gl.viewport(0, 0, F ? F.w : cv.width, F ? F.h : cv.height); gl.useProgram(pr.p); set(pr.U); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  function bindT(unit, t, loc) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(loc, unit); }
  P.setTier = (t) => { t = clamp(t, 0, 3); if (t === P.tier) return; P.tier = t; P.resize(); };
  // auto tier: called once per real frame with the frame time
  P.tick = (dt) => {
    if (TEST || Q.has('tier')) return;
    P.fEma = P.fEma * .95 + dt * .05; P.frames++; P.cool -= dt;
    if (P.frames > 120 && P.cool <= 0 && P.fEma > 0.022) {
      if (P.tier > 0) { P.setTier(P.tier - 1); P.cool = 2.5; P.fEma = 1 / 60; }
      else if (DPRCAP > 1 && (window.devicePixelRatio || 1) > 1) { DPRCAP = 1; resize(); P.cool = 2.5; P.fEma = 1 / 60; }
    }
  };
  P.present = (U) => {
    if (!P.gl) return;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sceneT);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, scv);
    const T = P.tier, useBloom = T >= 1, useRays = T >= 3;
    if (useBloom) {
      pass(PB, A, u => { bindT(0, sceneT, u.t); gl.uniform2f(u.px, 1 / cv.width * div * .5, 1 / cv.height * div * .5); gl.uniform1f(u.th, .82); });
      pass(PBL, Bf, u => { bindT(0, A.t, u.t); gl.uniform2f(u.d, 1.4 / A.w, 0); });
      pass(PBL, A, u => { bindT(0, Bf.t, u.t); gl.uniform2f(u.d, 0, 1.4 / A.h); });
      if (useRays) pass(PR, Cf, u => { bindT(0, A.t, u.t); gl.uniform2f(u.sun, U.sun[0], U.sun[1]); });
    }
    pass(PC, null, u => {
      bindT(0, sceneT, u.t); bindT(1, A.t, u.bl); bindT(2, Cf.t, u.ry);
      gl.uniform1f(u.time, G.t); gl.uniform1f(u.asp, cv.width / cv.height); gl.uniform2f(u.res, cv.width, cv.height);
      gl.uniform2f(u.sun, U.sun[0], U.sun[1]); gl.uniform1f(u.sunVis, U.sunVis); gl.uniform3fv(u.sunCol, U.sunCol);
      gl.uniform1f(u.rayAmt, U.rays * U.sunVisSoft); gl.uniform1f(u.bloomAmt, U.bloom); gl.uniform1f(u.shimmer, T >= 2 ? U.shimmer : 0);
      gl.uniform1f(u.ca, U.ca); gl.uniform1f(u.grain, U.grain); gl.uniform1f(u.flash, U.flash); gl.uniform1f(u.rimAmt, U.rimAmt == null ? B.rimShader : U.rimAmt);
      gl.uniform1f(u.useRays, useRays ? 1 : 0); gl.uniform1f(u.useBloom, useBloom ? 1 : 0);
      gl.uniform3fv(u.gain, U.gain); gl.uniform3fv(u.lift, U.lift); gl.uniform3fv(u.storm, U.storm);
      for (let i = 0; i < 4; i++) gl.uniform4fv(u['rip' + i], U.rip[i] || [0, 0, 0, 0]);
    });
  };
  return P;
})();

// ---------- main loop ----------
const DT = 1 / 120;
let acc = 0, last = 0, fEma = 1 / 60, fN = 0;
function frame(ts) {
  const dt = Math.min(.05, (ts - last) / 1000 || 0); last = ts;
  if (G.hitStop > 0) { G.hitStop -= dt; } else { acc += dt; while (acc >= DT) { step(DT); acc -= DT; } }
  render();
  POST.tick(dt);
  requestAnimationFrame(frame);
}
G.seedArg = Q.has('seed') ? +Q.get('seed') : undefined;
reset(G.seedArg, Q.has('camp') ? +Q.get('camp') : 0);
// ---------- test / debug API ----------
window.PP = {
  G, R, I, B, reset, render, step, pathPos, POST, VIEW, birdPos, placeSaguaro, placeBoulder, SPR,
  run(sec) { const n = Math.max(1, Math.round(sec / DT)); for (let i = 0; i < n; i++) { if (G.hitStop > 0) { G.hitStop -= DT; } else step(DT); if (PP.hook) PP.hook(); } },
  press(x, y) { pressAt(x, y); }, move: moveTo, release: releaseAt,
  tip: tipPos, head: headPos, solids, launch, dir, dxForLean, dxForSpin, spinFromDx, leanFromDx,
  setAir(o) { R.state = 'air'; Object.assign(R.p, o.p || {}); Object.assign(R.v, o.v || {}); if (o.th != null) R.th = o.th; R.om = o.om || 0; R.rot = 0; R.airT = 0; R.kicks = 0; R.kickCd = 0; R.takeoff = null; G.mode = 'play'; },
  addRect(r) { return addRect(Object.assign({ kind: 'ledge' }, r)); },
  platforms() { return G.rects.filter(r => r.active).map(r => ({ x: r.x, y: r.y, w: r.w, h: r.h, n: r.n, pi: r.pi, kind: r.kind, active: r.active, bouncy: !!r.bouncy, camp: r.camp, summit: !!r.summit })); },
};
if (!TEST) { document.fonts && document.fonts.load('40px Lilita').finally(() => requestAnimationFrame(frame)); }
else { document.fonts && document.fonts.load('40px Lilita'); }

})();
