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
let DPRCAP = Q.has('dpr') ? +Q.get('dpr') : 1.5; // 1.5x scene res looks crisp on phones at a fraction of 2x/3x fill cost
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
const TRAIL_NOTE = [];
const NOTES = [
  { alt: 25, lines: ['Higher.'] },
  { alt: 90, lines: ['He rested here.'] },
  { alt: 152, lines: ['The wind remembers.'] },
  { alt: 218, lines: ['\u2014 1987 \u2014'] },
];
const CAMPS = [
  { name: 'CAMP I', lines: ['Old iron, still holding.'], prop: 'pitons' },
  { name: 'CAMP II', lines: ['The same weave.'], prop: 'scarf' },
  { name: 'CAMP III', lines: ['Not far now.'], prop: 'staff' },
];

// ---------- state ----------
const G = { t: 0, mode: 'start', rects: [], coins: [], parts: [], texts: [], path: [], pathS: [], birds: [], pickups: [], weeds: [], props: [], caps: [], rocks: [], spawners: [], ripples: [],
  cam: { x: -360, y: 0, shake: 0 }, storm: { s: -2000, x: -2000, y: 0, sp: 0 }, stormT: 0, stormNear: 0,
  score: 0, trick: 0, maxH: 0, combo: 1, best: store.get('best', 0), bestScore: store.get('bestScore', 0), summits: store.get('summits', 0),
  hitStop: 0, ca: 0, sunVis: 0, deadT: 0, why: '', seed: 1, coinsGot: 0, runs: 0, events: [], flash: 0,
  flow: 0, flowS: 0, slowT: 0, zoom: 1, apexArm: false, gust: { ph: 0, t: 8, dir: 1 }, gustI: 0, rec: [], recT: 0, ghost: null, ghostH: 0,
  campReached: 0, campStart: 0, summitDone: false, summitT: -1, runT: 0, noteGlow: null, riderS: 0,
  hints: store.get('hints', { charge: false, lean: false, kick: false, spin: false }), hintA: { charge: 0, lean: 0, kick: 0, spin: 0, peak: 0 },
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
  else if (!gen.scarf && alt >= 196 && r.w >= 120 && r.camp == null && !opts.noNote) { r.scarf = true; gen.scarf = true; }
  if ((r.kind === 'ledge' || r.kind === 'outcrop') && !r.chim && alt > B.crumbleStart && rng() < Math.min(B.crumbleMax, B.crumbleChance + (alt - B.crumbleStart) * B.crumbleRamp)) r.crumble = true;
  const dx = wp.x - prev.x;
  if (Math.abs(dx) > 150 && rng() < B.coinChance) {
    for (let i = 0; i < 3; i++) { const t = (i + 1) / 4; G.coins.push({ x: lerp(prev.x, wp.x, t), y: lerp(prev.y, wp.y, t) - 150 - Math.sin(t * Math.PI) * 60, taken: false, ph: fx() * TAU }); }
  }
  if (Math.abs(dx) > 200 && Math.abs(wp.y - prev.y) < 160 && !opts.noBird && alt > B.birdStart && rng() < B.birdChance) G.birds.push({ x0: (prev.x + wp.x) / 2, y0: Math.min(prev.y, wp.y) - rr(280, 350), amp: rr(50, 110), ph: rng() * TAU, x: 0, y: 0, alive: true, dead: 0, vy: 0 });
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
    { const pl = roofPlan(rid + 1, -y / B.pxPerM, biomeAt(-y / B.pxPerM)); w += (pl.sag ? 170 : 0) + (pl.bould ? 240 : 0) + (pl.arch ? 440 : 0); }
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
  floor.chim = true; floor.chimFloor = true; floor.chimDir = 1; pathAdd(floor); // chimneys open to the left at floor level: on the floor you face the far wall
  const inX = x0 + porch;
  addRect({ x: x0, y: fy - H - 1300, w: T, h: H + 1300 - 400, kind: 'cliff' }); // M7: both sides walled - walls are the only way to turn around
  const lw = open ? 150 : Math.min(130, W * .36);
  const ledges = [];
  for (let j = 1; j < 40; j++) {
    const y = fy - H + B.ledgeStep * j - 80, side = j % 2 ? -1 : 1; // M9: top ledge 170 below the exit (lower jumps)
    const h = side < 0 && open ? rr(60, 100) : 34;
    if (y + h > fy - 330) break;
    ledges.push({ y, side, h });
  }
  // M9 lower jumps: the first ledge must be reachable from the floor
  while (ledges.length && ledges[ledges.length - 1].y < fy - 480) { const L = ledges[ledges.length - 1]; ledges.push({ y: L.y + B.ledgeStep, side: -L.side, h: -L.side < 0 && open ? rr(60, 100) : 34 }); }
  if (ledges.length && ledges[ledges.length - 1].side > 0) for (const L of ledges) { L.side = -L.side; L.h = L.side < 0 && open ? rr(60, 100) : 34; } // lowest ledge on the entrance side: bounce off the far wall up onto it
  for (let k = ledges.length - 1; k >= 0; k--) {
    const L = ledges[k];
    let r;
    if (L.side < 0) r = open ? addRect({ x: x0 + T + rr(0, 20), y: L.y, w: 150, h: L.h, kind: 'outcrop' }) : addRect({ x: inX, y: L.y, w: lw, h: 34, kind: 'ledge', side: -1 }); // M9: never inside the left wall (it used to pop you onto its top)
    else r = addRect({ x: inX + W - lw, y: L.y, w: lw, h: 34, kind: 'ledge', side: 1 });
    r.chim = true; pathAdd(r);
  }
  if (!open && -fy / B.pxPerM > B.rockStart) G.spawners.push({ x0: inX + lw + 14, x1: inX + W - lw - 14, yTop: fy - H, yBot: fy, t: rr(.5, 2), per: rr(B.rockPerMin, B.rockPerMax) });
  const rw = addRect({ x: inX + W, y: fy - H, w: TR, h: H, kind: 'cliff' });
  pathAdd(rw);
}
// M9 (Jonas t76u): rolling ground - a run of touching roof segments whose heights follow a smooth wave (steps <= 26 px,
// small enough to hop over), climbing overall. Fewer pits; drawn as one smooth hill line. Sometimes a low ceiling (bonk risk).
function segRoll() {
  const a = gen.last, alt = -a.y / B.pxPerM, d = diffAt(alt);
  const n = Math.floor(rr(B.rollMin, B.rollMax + 1)), ph = rng() * TAU, A = rr(10, 20), trend = -rr(9, 18) - d * 6, fq = rr(.55, .9);
  let x = a.x + a.w + rr(90, 140), y = a.y - rr(0, 40), prev = null; const segs = [];
  for (let i = 0; i < n; i++) {
    const w = rr(95, 135), dy = clamp(trend + A * Math.sin(ph + i * fq) * 1.6, -26, 22);
    if (i) y += dy;
    const r = addRect({ x, y, w, h: B.pillarH, kind: 'pillar', roll: true });
    if (prev) { r.rollPrev = prev; prev.rollNext = r; }
    pathAdd(r, { noNote: i !== Math.floor(n / 2) }); segs.push(r); prev = r; x += w;
    if (r.w > 100 && hash(r.id, 503) > .7) addProp({ k: ['rock_small_a', 'rock_small_b', 'pebbles_a', 'pebbles_b', 'rock_small_c'][(gen.rotS = (gen.rotS || 0) + 1) % 5], x: r.x + r.w * .5, y: r.y, sc: 1, on: r, kind: 'deco' });
  }
  // a low ceiling over the hill: you pass under with normal hops; a hard jump straight up bonks
  if (n >= 7 && alt > B.rollCeilStart && rng() < B.rollCeilChance) {
    const k = Math.floor(rr(2, n - 3)), s0 = segs[k], s1 = segs[k + 1], ow = rr(190, 240), cx = s1.x;
    const gy = Math.min(s0.y, s1.y, (segs[k - 1] || s0).y, (segs[k + 2] || s1).y);
    addRect({ x: cx - ow / 2, y: gy - rr(B.rollCeilMin, B.rollCeilMax) - 44, w: ow, h: 44, kind: 'overhang', lowCeil: true });
  }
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
  placeCairn(r, r.x + r.w - 130, B.cairnScale); // Dad's memorial cairn: a landable perch right of the flag (counts as the summit)
  gen.summit = true;
}
function genSegment() {
  const alt = -gen.last.y / B.pxPerM, bi = biomeAt(alt);
  if (!gen.summit && alt >= B.summitM - 12) { segSummit(); return; }
  if (gen.campI < B.campsAt.length && alt >= B.campsAt[gen.campI]) { segCamp(gen.campI++); return; }
  const wt = [[.3, .4, .12, .18], [.22, .33, .25, .2], [.25, .3, .25, .2], [.3, .3, .2, .2]][bi];
  let k = rng(), type = k < wt[0] ? 'trav' : k < wt[0] + wt[1] ? 'roll' : k < wt[0] + wt[1] + wt[2] ? 'chim' : 'cliff';
  if (gen.segs < 1) type = 'trav';
  const flat = t => t === 'trav' || t === 'roll';
  if (!flat(type) && !flat(gen.lastSeg) && rng() < .7) type = rng() < .5 ? 'roll' : 'trav';
  if (type === 'roll' && gen.lastSeg === 'roll') type = 'trav';
  if (type === 'trav') segTraverse(Math.floor(rr(B.travMin, B.travMax + 1)));
  else if (type === 'roll') segRoll();
  else segChimney(type === 'cliff');
  gen.lastSeg = type; gen.segs++;
}
function ensureLevel() {
  for (let g = 0; g < 30; g++) { const lp = G.path[G.path.length - 1]; if (lp.x < G.cam.x + VW + 1500 || lp.y > G.cam.y - 1500) genSegment(); else break; }
  if (G.rects.length > 160) { const cx = G.cam.x - 2000, cy = G.cam.y + VH + 2600; G.rects = G.rects.filter(r => r.keep || (r.x + r.w > cx && r.y < cy)); }
  if (G.coins.length > 80) G.coins = G.coins.filter(c => c.x > G.cam.x - 1500);
  if (G.birds.length > 30) G.birds = G.birds.filter(b => b.x0 > G.cam.x - 1500);
  if (G.props.length > 80) G.props = G.props.filter(p => p.x > G.cam.x - 1500);
  if (G.caps.length > 200) G.caps = G.caps.filter(c => c.x1 > G.cam.x - 1500);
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
  G.rects = []; G.coins = []; G.parts = []; G.texts = []; G.events = []; G.path = []; G.pathS = [0]; G.birds = []; G.pickups = []; G.weeds = []; G.rocks = []; G.spawners = []; G.ripples = []; G.props = []; G.caps = []; G.weedT = 2;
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
  G.summitDone = false; G.summitT = -1; G.flow = 0; G.flowS = 0; G.slowT = 0; G.gust = { ph: 0, t: rr(B.gustEveryMin, B.gustEveryMax), dir: 1 }; G.rec = []; G.recT = 0; G.lastPi = spawn.pi || 0; G.biomeShown = biomeAt(G.maxH); G.biomeToast = 0;
  Object.assign(R, { p: { x: sx, y: spawn.y }, v: { x: 0, y: 0 }, th: 0, om: 0, rot: 0, state: 'ground', c: 0, stored: 0, storeHold: 0,
    ground: spawn, takeoff: spawn, gt: 0, catch: false, impact: 0, passiveC: .25, airT: 0, kicks: 0, kickCd: 0, wall: null, wallCd: 0, holdT: 0, lastPi: null, stumbleT: 0, face: 1, dir: 1, swipe: 0, timingPerfect: false,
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

// GENERATED by tools/atlas.py from Modelr props.json: hazard AABBs + landable steps (x0, x1, ytop), 1x about the base pivot
const PROPDATA = {"haz":{"saguaro_a":[[-59.2,-235.0,-11.5,-118.5],[12.2,-256.0,54.2,-159.2],[11.5,-139.5,39.8,-90.0],[-24.0,-316.0,24.0,-1.8]],"saguaro_b":[[11.2,-179.5,49.8,-91.8],[-20.0,-228.5,20.0,-1.8]],"saguaro_c":[[-75.0,-213.0,-9.2,-134.0],[17.5,-222.0,58.2,-141.0],[-26.0,-280.5,26.0,-1.0]],"barrel":[[-30.8,-82.0,34.2,0.0],[-44.0,-20.8,-28.0,0]],"cholla":[[-7.2,-60.5,7.2,0],[-58.2,-137.8,59.0,-50.0],[-35.5,-98.0,31.8,-44.8]],"organpipe":[[-25.0,-15.0,25.0,0.0]],"ocotillo":[[-15.0,-8.0,15.0,0.0]],"saguaro_cluster":[[-23.0,-297.0,23.0,0],[-53.2,-244.0,-11.0,-139.2],[11.5,-207.5,49.8,-107.8],[-80.0,-208.0,-44.0,0],[-101.5,-166.0,-73.0,-101.5],[44.0,-101.5,72.0,0.0],[69.0,-84.0,89.8,-45.8]],"saguaro_tiny":[[-11.5,-63.5,11.8,0.0]]},"land":{"saguaro_fallen":[[-121.8,73.0,-42.5]],"boulder_slab":[[-87.9,-61.9,-64.5],[-61.9,-12.9,-73.5],[-12.9,38.6,-75.0],[38.6,60.1,-71.6],[66.1,85.1,-55.0]],"boulder_angular":[[-15.9,21.1,-103.5],[21.1,50.1,-99.4]],"boulder_balanced":[[-35.9,-6.4,-179.2],[-6.4,24.1,-179.0]],"boulder_pile":[[-70.9,-30.4,-102.0],[-30.4,4.1,-105.4],[16.1,30.6,-84.1],[30.6,61.6,-92.6],[61.6,87.6,-90.1]],"rock_small_a":[[-17.9,2.1,-24.0],[2.1,17.6,-23.1]],"rock_small_b":[[-10.9,7.6,-13.5]],"rock_small_d":[[-20.9,-6.9,-17.5],[6.1,19.6,-21.0]],"hoodoo_mushroom":[[-34.9,-4.4,-124.2],[-4.4,28.1,-125.5],[28.1,51.6,-118.1]],"arch":[[-127.9,-89.4,-235.1],[-89.4,-40.4,-249.1],[-40.4,7.1,-255.0],[7.1,60.1,-253.0],[60.1,99.6,-243.1]],"boulder_split":[[-36.4,-8.4,-121.9],[3.1,30.1,-125.5],[30.1,59.6,-116.1]],"ledge_overhang":[[-103.4,-59.9,-149.7],[-59.9,2.1,-154.8],[2.1,59.1,-154.1],[59.1,109.6,-149.0],[109.6,133.6,-140.7]],"slab_ramp":[[-116.4,96.1,-49.4]],"rubble_stack":[[-73.9,-58.9,-38.8],[-51.9,-29.9,-66.0],[-29.9,-16.9,-70.2],[-11.9,6.1,-93.0],[6.1,21.6,-94.1]],"mesa_platform":[[-169.9,-150.4,-18.9],[-130.4,-63.9,-108.9],[-63.9,10.1,-109.5],[10.1,100.6,-109.5],[100.6,130.1,-108.0]],"rock_small_e":[[-23.9,-3.9,-15.5],[0.6,18.1,-14.5]]},"solid":{"boulder_slab":[[-105,-99,-19.6,-5.6],[-99,-93,-47.1,0],[-93,-81,-55.3,0],[-81,-63,-63.0,0],[-63,63,-69.2,0],[63,99,-42.8,0],[99,105,-25.0,-13.3]],"boulder_angular":[[-77,-71,-31.0,-12.6],[-71,-65,-49.0,0],[-65,-59,-59.4,0],[-59,-53,-68.2,0],[-53,-47,-77.1,0],[-47,-35,-84.2,0],[-35,-23,-91.4,0],[-23,13,-98.6,0],[13,55,-90.0,0],[55,61,-81.0,0],[61,67,-72.0,0],[67,73,-58.9,0],[73,79,-37.6,-27.2]],"boulder_balanced":[[-66,-60,-150.0,-134.0],[-60,-48,-162.2,-123.6],[-48,-42,-170.9,-8.0],[-42,-12,-175.3,0],[-12,42,-166.0,0],[42,48,-162.0,-7.0],[48,54,-153.2,-133.0]],"boulder_pile":[[-111,-105,-39.0,-15.0],[-105,-99,-57.0,0],[-99,-93,-69.1,0],[-93,-87,-75.3,0],[-87,-81,-81.5,0],[-81,-75,-87.8,0],[-75,-57,-94.0,0],[-57,-39,-101.0,0],[-39,9,-98.3,0],[9,15,-87.3,0],[15,27,-81.1,0],[27,51,-88.0,0],[51,93,-79.6,0],[93,99,-69.5,0],[99,105,-59.4,0],[105,111,-30.4,-19.2]],"rock_small_a":[[-27,-21,-14.0,0],[-21,21,-20.0,0],[21,27,-11.0,0]],"rock_small_b":[[-21,21,-8.1,0]],"rock_small_c":[[-16,-10,-16.0,0],[-10,8,-28.0,0],[8,14,-20.0,0]],"rock_small_d":[[-31,5,-11.7,0],[5,29,-14.8,0]],"hoodoo_mushroom":[[-64,-58,-98.0,-86.0],[-58,-46,-108.6,-79.5],[-46,-34,-116.3,-77.3],[-34,32,-122.5,0],[32,56,-110.4,-76.3],[56,62,-100.8,-89.0]],"spire_tall":[[-34,-28,-26.2,-4.5],[-28,-22,-71.0,0],[-22,-16,-117.0,0],[-16,-10,-170.0,0],[-10,8,-219.0,0],[8,14,-176.6,0],[14,20,-127.4,0],[20,26,-76.9,0],[26,32,-32.2,0],[32,38,-6.0,0]],"arch":[[-156,-150,-45.0,-15.0],[-150,-144,-130.0,0],[-144,-138,-200.0,0],[-138,-132,-212.0,0],[-132,-120,-224.0,0],[-120,-102,-231.2,0],[-102,-84,-239.7,0],[-84,-60,-245.8,0],[-60,-48,-250.6,-196.9],[-48,-18,-253.0,-203.3],[-18,42,-252.5,-209.8],[42,54,-251.1,-203.3],[54,66,-248.9,-196.9],[66,132,-217.9,0],[132,138,-211.8,0],[138,144,-203.5,0],[144,150,-143.7,0],[150,156,-47.5,-8.5]],"boulder_split":[[-94,-88,-38.8,-13.0],[-88,-82,-61.7,0],[-82,-76,-71.9,0],[-76,-70,-82.1,0],[-70,-58,-92.3,0],[-58,-46,-102.8,0],[-46,-34,-112.4,0],[-34,2,-119.4,0],[2,62,-108.5,0],[62,68,-102.1,0],[68,74,-95.0,0],[74,80,-87.9,0],[80,86,-79.2,0],[86,92,-62.2,-4.5]],"ledge_overhang":[[-114,-108,-37.7,-6.5],[-108,-90,-142.1,0],[-90,-30,-148.6,0],[-30,84,-149.4,0],[84,114,-145.2,-104.8],[114,132,-137.4,-112.2]],"slab_ramp":[[-120,-102,-6.4,0],[-102,-84,-13.7,0],[-84,-66,-21.0,0],[-66,-48,-28.2,0],[-48,-30,-35.5,0],[-30,-12,-42.8,0],[-12,6,-49.7,0],[6,24,-57.0,0],[24,42,-64.4,0],[42,60,-71.7,0],[60,78,-79.1,0],[78,108,-86.4,0],[108,114,-76.2,0],[114,120,-25.0,0]],"rubble_stack":[[-88,-82,-23.9,-5.0],[-82,-76,-31.6,0],[-76,-58,-38.1,0],[-58,-52,-51.0,0],[-52,-40,-61.6,0],[-40,-16,-68.2,0],[-16,-10,-84.0,0],[-10,2,-90.8,0],[2,20,-92.5,0],[20,26,-85.0,0],[26,50,-63.8,0],[50,56,-41.0,0],[56,80,-18.7,0],[80,86,-4.0,0]],"mesa_platform":[[-180,-174,-4.2,0],[-174,-162,-12.6,0],[-162,-150,-19.5,0],[-150,-144,-28.8,0],[-144,-138,-38.4,0],[-138,-96,-103.0,0],[-96,138,-101.0,0],[138,144,-38.3,0],[144,180,-8.7,0],[180,186,-1.3,0]],"rock_small_e":[[-32,28,-10.6,0]]},"caps":{"organpipe":[[[[-14.0,-6.0],[-28.9,-9.4],[-39.7,-15.9],[-49.4,-26.9],[-57.7,-43.3],[-64.3,-66.1],[-68.0,-88.0],[-71.7,-146.0]],8.0],[[[-9.0,-6.0],[-18.3,-11.6],[-25.1,-21.1],[-31.1,-36.4],[-36.3,-59.1],[-42.7,-120.5],[-45.0,-200.0]],9.0],[[[-4.0,-6.0],[-9.5,-24.5],[-13.4,-69.6],[-16.4,-236.0]],9.6],[[[1.0,-6.0],[4.2,-22.2],[6.5,-62.6],[8.2,-212.0]],10.1],[[[5.0,-6.0],[12.7,-12.9],[18.3,-24.1],[23.4,-42.1],[27.6,-68.5],[33.0,-139.8],[34.9,-232.0]],9.6],[[[9.0,-6.0],[22.0,-10.9],[31.5,-19.4],[40.0,-33.2],[47.2,-53.8],[56.2,-109.7],[59.5,-182.0]],9.0],[[[13.0,-6.0],[29.7,-9.1],[41.9,-15.2],[52.9,-25.5],[62.2,-40.9],[69.6,-62.5],[73.7,-83.2],[77.9,-138.0]],7.9]],"ocotillo":[[[[-4.8,-3.0],[-27.2,-26.1],[-67.2,-82.8],[-88.7,-105.7]],1.7],[[[-3.7,-3.0],[-9.2,-20.1],[-21.1,-43.8],[-78.5,-127.9],[-93.7,-156.0]],1.8],[[[-2.9,-3.0],[-18.2,-33.4],[-46.3,-107.3],[-61.0,-137.0]],1.7],[[[-2.0,-3.0],[-5.3,-24.6],[-13.0,-54.4],[-47.7,-152.7],[-59.6,-195.1]],1.7],[[[-1.0,-3.0],[-10.6,-42.1],[-17.4,-136.4],[-24.5,-174.3]],1.7],[[[-0.4,-3.0],[-0.4,-59.5],[-9.7,-167.3],[-11.2,-213.7]],1.7],[[[0.5,-3.0],[2.2,-51.8],[13.0,-185.6]],1.7],[[[1.1,-3.0],[12.3,-48.9],[23.4,-159.2],[32.2,-203.5]],1.7],[[[2.0,-3.0],[3.4,-19.8],[8.9,-43.0],[37.9,-119.8],[46.8,-153.0]],1.8],[[[2.6,-3.0],[22.8,-43.8],[55.2,-142.2],[73.4,-181.7]],1.7],[[[4.0,-3.0],[26.8,-45.1],[91.5,-140.9]],1.8],[[[5.2,-3.0],[25.7,-23.2],[66.6,-73.3],[87.3,-93.6]],1.7]]}};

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
// landmarks: stepped landable stones (x0, x1, ytop) about the base-centre pivot, 1x, from Modelr's polygons
PROPS.cairn = [[-12, 20, -104], [-24, 28, -84], [-34, 30, -64], [-40, 40, -45], [-50, 47, -26]];
PROPS.marker = [[-10, 13, -105], [-23, 31, -88]];
function placeSteps(r, steps, x, s, extra) { for (const a of steps) { const b = addRect({ x: x + a[0] * s, y: r.y + a[2] * s, w: (a[1] - a[0]) * s, h: -a[2] * s + 2, kind: 'boulder' }); b.boulder = true; Object.assign(b, extra); } }
function placeCairn(r, x, s) { placeSteps(r, PROPS.cairn, x, s, { summitPart: r }); r.cairnX = x; r.cairnS = s; }
function placeMarker(r, x, s) { addProp({ k: 'marker_sign', x, y: r.y, sc: s, on: r, kind: 'marker' }); placeSteps(r, PROPS.marker, x, s, {}); }
function addProp(p) { G.props.push(p); return p; }
function placeSaguaro(r, k, x, sc) {
  const p = addProp({ k, x, y: r.y, sc, on: r, kind: 'saguaro' });
  for (const a of (PROPS.sag[k] || PROPDATA.haz[k])) { const h = addRect({ x: x + a[0] * sc, y: r.y + a[1] * sc, w: (a[2] - a[0]) * sc, h: (a[3] - a[1]) * sc, kind: 'spike', hazard: true }); h.type = 'haz'; h.prop = p; }
}
// capsule hazards (ocotillo canes, organ-pipe columns): segments + radius, checked against tip/head/body in step
function placeCapsCactus(r, k, x, sc) {
  const p = addProp({ k, x, y: r.y, sc, on: r, kind: 'saguaro' });
  for (const [pl, rad] of PROPDATA.caps[k]) for (let i = 0; i < pl.length - 1; i++) {
    const a = pl[i], b = pl[i + 1], c = { ax: x + a[0] * sc, ay: r.y + a[1] * sc, bx: x + b[0] * sc, by: r.y + b[1] * sc, r: Math.max(2.5, rad * sc + 1), on: r, prop: p };
    c.x0 = Math.min(c.ax, c.bx) - c.r; c.x1 = Math.max(c.ax, c.bx) + c.r; c.y0 = Math.min(c.ay, c.by) - c.r; c.y1 = Math.max(c.ay, c.by) + c.r; G.caps.push(c);
  }
  for (const a of PROPDATA.haz[k] || []) { const h = addRect({ x: x + a[0] * sc, y: r.y + a[1] * sc, w: (a[2] - a[0]) * sc, h: (a[3] - a[1]) * sc, kind: 'spike', hazard: true }); h.type = 'haz'; h.prop = p; }
}
function capHit(x, y, rr) { for (const c of G.caps) { if (x < c.x0 - rr || x > c.x1 + rr || y < c.y0 - rr || y > c.y1 + rr || (c.on && !c.on.active)) continue;
  const dx = c.bx - c.ax, dy = c.by - c.ay, t = clamp(((x - c.ax) * dx + (y - c.ay) * dy) / (dx * dx + dy * dy || 1), 0, 1), qx = c.ax + dx * t - x, qy = c.ay + dy * t - y; if (qx * qx + qy * qy < (c.r + rr) ** 2) return c; } return null; }
// solid rock from Modelr's polygons (columns merged into rects; overhangs stop at the ceiling so openings stay open). fx = -1 mirrors.
function placeSolid(r, k, x, sc = 1, fx = 1, extra) {
  const p = addProp({ k, x, y: r.y, sc, fx, on: r, kind: 'boulder' });
  for (const a of PROPDATA.solid[k]) { const x0 = fx > 0 ? a[0] : -a[1], x1 = fx > 0 ? a[1] : -a[0];
    const b = addRect({ x: x + x0 * sc, y: r.y + a[2] * sc, w: (x1 - x0) * sc, h: (a[3] - a[2]) * sc + (a[3] >= 0 ? 2 : 0), kind: 'boulder' }); b.prop = p; b.boulder = true; if (a[3] < 0) b.ceil = true; if (extra) Object.assign(b, extra); }
  return p;
}
function placeBoulder(r, k, x) {
  if (!PROPS.rock[k]) { const L = LANDK[k] || { sc: 1, fx: 1 }; return PROPDATA.solid[k] ? placeSolid(r, k, x, L.sc, L.fx || 1) : null; }
  const R0 = PROPS.rock[k], p = addProp({ k, x, y: r.y, sc: 1, on: r, kind: 'boulder' });
  for (const s of R0.segs.concat([R0.core])) { const b = addRect({ x: x + s[0], y: r.y + s[2], w: s[1] - s[0], h: -s[2] + 2, kind: 'boulder' }); b.prop = p; b.boulder = true; }
}
function placeFallen(r, x, sc) { const a = PROPDATA.land.saguaro_fallen[0], p = addProp({ k: 'saguaro_fallen', x, y: r.y, sc, on: r, kind: 'boulder' }); const b = addRect({ x: x + a[0] * sc, y: r.y + a[2] * sc, w: (a[1] - a[0]) * sc, h: -a[2] * sc + 2, kind: 'boulder' }); b.prop = p; b.boulder = true; }
// cactus + rock variants (Modelr). sc = scale on top of B.saguaroScale for cacti; half = half width at that scale (1x px before saguaroScale for cacti)
const CACTK = { saguaro_a: { sc: 1, half: 78 }, saguaro_b: { sc: 1, half: 55 }, saguaro_c: { sc: 1, half: 78 }, barrel: { sc: 1.35, half: 46 }, cholla: { sc: 1.3, half: 62 }, saguaro_cluster: { sc: .95, half: 104 },
  organpipe: { sc: 1.05, half: 86, caps: true }, ocotillo: { sc: 1.0, half: 96, caps: true } };
const CACT_BY_BIOME = [['saguaro_a', 'saguaro_b', 'saguaro_c', 'barrel', 'cholla', 'organpipe', 'ocotillo'], ['saguaro_a', 'saguaro_c', 'cholla', 'saguaro_cluster', 'barrel', 'organpipe'], ['barrel', 'cholla', 'ocotillo']];
// far-end features: landable steps, plus head-bonk risks (hoodoo cap, mirrored ledge overhang reaching back over the roof, a spire to clear)
const LANDK = { boulder_split: { sc: .85, half: 82 }, rubble_stack: { sc: .9, half: 80 }, slab_ramp: { sc: .7, half: 86, fx: -1 }, hoodoo_mushroom: { sc: 1, half: 66 },
  spire_tall: { sc: .62, half: 24 }, ledge_overhang: { sc: .7, half: 92, fx: -1 }, saguaro_fallen: { sc: .7, half: 86 }, mesa_platform: { sc: .62, half: 116 }, boulder_balanced: { sc: .85, half: 56 } };
const FAR_BY_BIOME = [['boulder_slab', 'boulder_pile', 'boulder_angular', 'boulder_split', 'rubble_stack', 'saguaro_fallen', 'slab_ramp', 'mesa_platform'],
  ['boulder_pile', 'boulder_split', 'hoodoo_mushroom', 'spire_tall', 'ledge_overhang', 'rubble_stack', 'boulder_angular', 'mesa_platform'],
  ['hoodoo_mushroom', 'spire_tall', 'ledge_overhang', 'boulder_slab', 'boulder_split', 'boulder_balanced'], ['boulder_angular', 'boulder_pile']];
// every variant shows up on a climb: one rotation through all of them (order mixes sizes)
const CACT_ALL = ['saguaro_b', 'barrel', 'saguaro_c', 'organpipe', 'cholla', 'saguaro_cluster', 'ocotillo', 'saguaro_a'];
const FAR_ALL = ['boulder_pile', 'slab_ramp', 'boulder_split', 'saguaro_fallen', 'rubble_stack', 'mesa_platform', 'boulder_angular', 'ledge_overhang', 'spire_tall', 'hoodoo_mushroom', 'boulder_slab', 'boulder_balanced'];
// which props a roof will get (decided before the roof exists, so it can be widened to fit them)
function roofPlan(id, alt, bi) {
  const h1 = hash(id, 501), h2 = hash(id, 502), h4 = hash(id, 504); // tuned by feel: first 12 m stay clean (learn the bounce), cacti thin out up high
  const sc = bi < 2 ? B.saguaroChance : bi === 2 ? B.saguaroChanceHigh : 0;
  const arch = !!B.arches && bi >= 1 && bi <= 2 && alt >= B.archStartM && h4 < B.archChance;
  return { sag: !arch && !!B.saguaros && alt >= B.saguaroStartM && h1 < sc, bould: !!B.boulders && alt >= B.boulderStartM && h2 < B.boulderChance, arch };
}
// dress a traverse roof: a cactus (or a stone arch) mid-roof, a feature at the far end. The departure side always keeps
// open sky above it (no traps): overhangs only reach back over the roof, and arches leave 120+ px clear on both sides.
function dressRoof(r) {
  if (r.camp != null || r.summit || r.chim) return;
  const pl = roofPlan(r.id, r.alt, r.bi), h1 = hash(r.id, 501), h2 = hash(r.id, 502), h3 = hash(r.id, 503), bi = Math.min(2, r.bi | 0);
  if (pl.arch && r.w >= 300 + 316 + (pl.bould ? 170 : 0)) placeSolid(r, 'arch', r.x + 150 + 158, 1);
  else if (pl.sag) { const L = CACT_ALL, k = L[(gen.rotC = (gen.rotC || 0) + 1) % L.length] || 'saguaro_a', C = CACTK[k], sc = B.saguaroScale * C.sc * (.9 + h2 * .2), x = r.x + Math.max(C.half * sc + 90, r.w * .42);
    const fits = (cx, hw) => cx - hw >= r.x + B.cactusEdge && cx + hw <= r.x + r.w - B.cactusEdge; // M9: only on solid roof, clear of the gap edges
    if (fits(x, C.half * sc)) { if (C.caps) placeCapsCactus(r, k, x, sc); else placeSaguaro(r, k, x, sc);
      if (bi < 2 && h2 > .8 && !C.caps && PROPDATA.haz.saguaro_tiny && fits(x + C.half * sc + 26, 30)) placeSaguaro(r, 'saguaro_tiny', x + C.half * sc + 26, B.saguaroScale * 1.25); } } // a seedling on the far side: widens the hazard a little // mid-roof: land short of it or clear it
  if (r.note && B.markers) { placeMarker(r, r.x + r.w - 34, B.markerScale); }
  else if (pl.bould) { const L = r.bi >= 3 ? FAR_BY_BIOME[3] : FAR_ALL, k = L[(gen.rotF = (gen.rotF || 0) + 1) % L.length], half = PROPS.rock[k] ? PROPS.rock[k].half : LANDK[k].half * (LANDK[k].sc > 0 ? 1 : 1);
    if (k === 'saguaro_fallen') placeFallen(r, r.x + r.w - half - 4, LANDK[k].sc); else placeBoulder(r, k, r.x + r.w - half - 4); }
  // small rocks: scenery only (no collision)
  if (h3 > .45 && r.w > 160) addProp({ k: ['rock_small_a', 'rock_small_b', 'rock_small_d', 'rock_small_c', 'rock_small_e', 'pebbles_a', 'pebbles_b'][(gen.rotS = (gen.rotS || 0) + 1) % 7], x: r.x + r.w * (.35 + h1 * .3), y: r.y, sc: 1, on: r, kind: 'deco' });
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
// M7 (Jonas t73u): hold time = power (height, a bit of distance); sideways swipe distance = distance, always in the travel direction
// M8 (Jonas t74u): the jump bar goes up and down while you hold; release = the bar's current value (a timing meter)
function barAt(t) { return .5 - .5 * Math.cos(TAU * Math.max(0, t) / B.barPeriod); } // M9: smooth sine rise/fall, eases at both ends
function launchVel(holdT, swipeDx, perfect) {
  const u = barAt(holdT), s = clamp(Math.abs(swipeDx) / B.swipePx, 0, 1), peak = u >= B.barPerfect;
  let vy = lerp(B.vyMin, B.vyMax, u), vx = lerp(B.vxMin, B.vxMax, s) * lerp(1, B.holdVxMul, u);
  if (peak) { vy *= B.barPeakBoost; vx *= B.barPeakBoost; }
  if (perfect) { vy *= B.perfectBoost; vx *= B.perfectBoost; }
  return { vx: R.dir * vx, vy: -vy, u, s, peak };
}
function launch(c, perfect, passive, V) {
  const cc = Math.min(1, c);
  let sp = Math.hypot(V.vx, V.vy), k = 1;
  if (R.super && !passive) { k = B.superMul; R.super = false; R.superAir = true; float(R.p.x, R.p.y - 160, 'SPRING', '#bff3ff', 34, 1); AU.superBoing(); shake(10); }
  else if (!passive) R.superAir = false;
  R.th = Math.atan2(V.vx, -V.vy) * .6; const d = dir();
  R.v.x = V.vx * k; R.v.y = V.vy * k; sp *= k;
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
  if (V.s > .35 && R.launches > 1) G.hints.lean = true;
  fxLaunch(c);
  R.barRel = { u: V.u, peak: !!V.peak, t: G.t };
  if (V.peak) { G.hints.peak = true; G.flash = Math.max(G.flash || 0, .12); G.barFlash = 1; G.trick += B.barPeakPts; AU.peak(); sparks(R.tip.x, R.tip.y, 14, '#ffe27a'); float(R.p.x, R.p.y - 150, 'PEAK', '#ffe27a', 34, .9); ev({ e: 'peak' }); }
  ev({ e: 'launch', c: +c.toFixed(3), th: +R.th.toFixed(3), sp: Math.round(sp), perfect: !!perfect });
}
function land(r, tip) {
  const a = Math.abs(wrap(R.th));
  R.th = wrap(R.th);
  const impact = Math.max(0, R.v.y);
  R.tip.x = tip.x; R.tip.y = r.y;
  if (a > (r.kind === 'awning' ? B.driftOk : B.okAngle)) { stumble(r, tip); return; }
  R.lastGroundY = r.y; if (r.pi != null) R.lastPi = r.pi;
  story(r);
  const flips = Math.floor((Math.abs(R.rot) + 0.8) / TAU);
  const hop = r === R.takeoff && R.airT < B.hopMinAir && R.kicks === 0 && flips === 0;
  if (r.chimFloor && !hop) R.dir = r.chimDir; else if (!r.chim && !hop) R.dir = routeFace(); // open ground: you face up the route again; inside a chimney the wall-bounce direction is kept
  R.state = 'ground'; R.ground = r; R.gt = 0; R.impact = impact; R.om = 0; R.face = R.dir;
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
  fxLand(r, impact, a <= B.perfectAngle);
  const big = impact > 900;
  puff(tip.x, r.y, big ? 12 : 5, '#ffffff', big ? 240 : 120);
  if (r.bouncy) r.boing = 1;
  if (hop) { if (r.bouncy) bounce(r, impact); else AU.thunk(.4); return; }
  // grade + score
  let pts = 0, label, col;
  const perfect = a <= B.perfectAngle;
  if (perfect) { label = 'PERFECT'; col = '#ffe2a8'; pts += B.perfectPts; }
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
  if (!((r.summit || r.summitPart) && !G.summitDone)) {
    if (label) float(tip.x, r.y - 150, label, col, perfect ? 46 : 36, 1.3);
    let yy = r.y - 98;
    for (const t of tricks) { float(tip.x, yy, t, '#fff1dc', 28, 1.3); yy += 30; }
    if (pts > 0) float(tip.x, yy + 2, pts + (mult > 1 ? '  \u00d7' + mult : ''), '#e8c9a0', 24, 1.2);
  }
  if (perfect) { G.hitStop = B.hitStopPerfect; AU.perfect(G.combo); sparks(tip.x, r.y, 14, '#ffe14d'); }
  AU.land(r.kind === 'awning' ? 'cloth' : r.bouncy ? 'pad' : r.boulder || r.prop ? 'rock' : r.camp != null || r.trailhead ? 'wood' : 'sand', perfect ? .7 : .5);
  shake(B.shakeLand + Math.min(10, impact / 300));
  ev({ e: 'land', grade: perfect ? 'perfect' : 'ok', a: +a.toFixed(3), flips, kicks: R.kicks, pts, mult, timing: R.timingPerfect, rect: r.n, stomps: R.stomps });
  R.stomps = 0;
  if ((r.summit || r.summitPart) && !G.summitDone) summitReached(r.summitPart || r);
  if (r.bouncy) bounce(r, impact);
}
// a really bad landing angle: stumble back upright with a little hop (no death); costs the combo and a beat of control
function stumble(r, tip) {
  const s = Math.sign(wrap(R.th)) || 1;
  R.lastGroundY = r.y; story(r); if (r.pi != null) R.lastPi = r.pi; if (r.chimFloor) R.dir = r.chimDir; else if (!r.chim) R.dir = routeFace();
  R.p.y = r.y - B.tipLen - 2; R.p.x = tip.x; R.state = 'air'; R.takeoff = r; R.airT = 0; R.kicks = 0; R.rot = 0; R.c = 0; R.catch = false;
  R.v.x = -s * B.stumbleKick; R.v.y = -B.stumbleHop; R.om = 0; R.stumbleT = B.stumbleTime; R.squash = .4;
  G.combo = 1; fxBreak(); float(tip.x, r.y - 120, 'STUMBLE', '#ffd9b0', 30, .9); AU.thunk(.6); AU.bonk(.25); shake(6); puff(tip.x, r.y, 10, '#e0b07a', 200);
  ev({ e: 'stumble', a: +Math.abs(wrap(R.th)).toFixed(2) });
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
// ---- M7 walls: any side contact in the air bounces you back the other way; the new direction sticks (momentum kept)
const isWall = r => !r.hazard && r.h > 60; // M9: tall boulders/props also turn you around (else a tall rock pins you: you only move forward) // rock faces only: boulders and props just block, they never turn you around
function wallBounce(r, nx, vIn) {
  R.dir = nx; R.face = nx; R.wallCd = B.wallBounceCd; R.kicks++;
  R.v.x = nx * Math.max(B.wallBounceMin, Math.abs(vIn) * B.wallRest); R.v.y = Math.max(R.v.y - B.wallBounceUp, -B.vyMax); if (r.boulder || r.prop) R.v.y = Math.min(R.v.y, -B.wallHopUp); // always pops you up and back a bit (no pinning against a rock)
  R.squash = .3;
  const hx = R.p.x - nx * B.bodyR, hy = R.p.y - 10; puff(hx, hy, 8, '#e0b07a', 200); sparks(hx, hy, 6, '#ffe2b0');
  AU.thunk(.5); AU.boing(.45, .9); shake(4); ripple(hx, hy, .5);
  G.hints.kick = true; ev({ e: 'wall' }); ev({ e: 'kick', n: R.kicks, nx, sp: Math.round(Math.abs(R.v.x)) });
}
// ---- (M6 cling, unused in M7) walls: touch a wall in the air -> cling and slide; a swipe (any direction away from the rock) launches you that way
function startWall(r, nx) {
  R.dive = 0;
  R.wall = { r, nx, t: 0 }; R.v.x = 0; R.v.y = Math.min(Math.max(R.v.y, -120), B.wallSlide); R.om = 0; R.face = nx; R.wallHold = I.down; R.wallPress = false;
  R.p.x = nx > 0 ? r.x + r.w + B.bodyR + 2 : r.x - B.bodyR - 2;
  AU.thunk(.25); puff(R.p.x - nx * B.bodyR, R.p.y, 6, '#e0b07a', 120); ev({ e: 'wall' });
}
function wallStep(dt, S) {
  const W = R.wall, r = W.r; W.t += dt;
  R.th += (W.nx * B.wallLean - R.th) * Math.min(1, dt * 12); R.om = 0;
  R.v.x = 0; R.v.y = Math.min(R.v.y + B.gravity * .5 * dt, B.wallSlide); R.p.y += R.v.y * dt;
  // a press that began before touching the wall must be released first; then press-drag-release = swipe
  if (R.wallHold) { if (!I.down) R.wallHold = false; }
  else if (I.down && !R.wallPress) { R.wallPress = true; W.ax = I.x; W.ay = I.y; }
  else if (!I.down && R.wallPress) { wallLaunch(I.x - W.ax, I.y - W.ay); return; }
  const tip = tipPos(); R.airT += dt;
  // slid off the bottom of the wall, or the wall crumbled: let go
  if (!r.active || R.p.y - B.headLen > r.y + r.h) { R.wall = null; R.wallCd = .25; return; }
  // feet reach a ledge/roof below while sliding: land on it
  for (const q of S) if (q !== r && !q.hazard && inRect(tip, q) && tip.y - q.y < 24) { R.wall = null; tip.y = q.y; land(q, tip); return; }
  if (R.p.y > R.lastGroundY + B.fallDepth) die('fell');
}
function wallSwipeVel(dx, dy) {
  const W = R.wall; let len = Math.hypot(dx, dy);
  if (len < B.wallTapPx) { dx = W.nx; dy = -1.2; len = 0; } // a tap = small hop up and away
  let ux = dx / (Math.hypot(dx, dy) || 1), uy = dy / (Math.hypot(dx, dy) || 1);
  if (ux * W.nx < .2) { ux = W.nx * Math.max(.2, Math.abs(ux)); const k = Math.hypot(ux, uy); ux /= k; uy /= k; } // always away from the rock
  const p = clamp(len / B.wallSwipePx, 0, 1), sp = lerp(B.wallVMin, B.wallVMax, Math.pow(p, B.chargeCurve));
  return { vx: ux * sp, vy: uy * sp, p };
}
function wallLaunch(dx, dy) {
  const v = wallSwipeVel(dx, dy), nx = R.wall.nx;
  R.v.x = v.vx; R.v.y = v.vy; R.wall = null; R.wallCd = B.wallCd; R.kicks++; R.airT = 0; R.face = Math.sign(v.vx) || nx;
  R.th = Math.atan2(v.vx, -v.vy) * .5; R.om = 0; R.takeoff = null;
  AU.boing(.5 + v.p * .4); AU.thunk(.5); puff(R.p.x - nx * B.bodyR, R.p.y, 10, '#e0b07a', 220); shake(4);
  G.hints.kick = true; ev({ e: 'kick', p: +v.p.toFixed(2) });
}
function startCatch() { R.catch = true; R.refX = I.x; R.refY = I.y; R.th0 = R.th; R.holdT = 0; }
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
// ground control (M5, Jonas): drag-down distance = power, HOLD TIME = launch angle. A quick swipe leaves at a shallow,
// far angle in the facing direction; holding rotates the rider upright toward a super-high jump (eased over holdTime).
const leanAt = t => { const u = clamp(t / B.holdTime, 0, 1), e = 1 - Math.pow(1 - u, B.holdCurve); return lerp(B.leanFar, B.leanHigh, e); };
const holdForLean = l => { const e = clamp((B.leanFar - l) / (B.leanFar - B.leanHigh), 0, 1); return B.holdTime * (1 - Math.pow(1 - e, 1 / B.holdCurve)); };
// facing: toward the next waypoint of the route (so the climb reads sideways-and-up with one input); kept when it's straight up
function routeFace() {
  const i = R.lastPi != null ? R.lastPi : -1, nx = G.path[i + 1]; if (!nx) return R.face || 1;
  const dx = nx.x - (R.tip ? R.tip.x : R.p.x); return Math.abs(dx) < 40 ? (R.face || 1) : Math.sign(dx);
}
// boxed in on the route side (a rock right against you)? face the open side instead
function pickFace(S) { const f = routeFace(); if (R.state !== 'ground') return f; const a = Math.abs(safeLean(f * B.leanFar, S)), b = Math.abs(safeLean(-f * B.leanFar, S));
  return a < B.leanFar * .45 && b > a + .2 ? -f : f; }
const dxForLean = () => 0; const leanFromDx = () => 0; // (legacy exports)
function spinFromDx(dx) { const d = dx * (B.airSpinInvert ? -1 : 1), m = Math.max(0, Math.abs(d) - B.airSpinDead); return Math.sign(d) * B.airSpinMax * Math.pow(Math.min(1, m / B.airSpinRange), B.airSpinCurve); }
function dxForSpin(rate) { const u = clamp(Math.abs(rate) / B.airSpinMax, 0, 1); const d = Math.sign(rate) * (u > 0 ? B.airSpinDead + B.airSpinRange * Math.pow(u, 1 / B.airSpinCurve) : 0); return d * (B.airSpinInvert ? -1 : 1); }
function airStep(dt, S) {
  if (R.stumbleT > 0) R.stumbleT -= dt;
  if (R.wall) { wallStep(dt, S); return; }
  // one input: the air is hands-off; the rider rights himself (head bumps are soft now)
  R.th = wrap(R.th); R.om += (-R.th * B.uprightK - R.om) * (1 - Math.exp(-B.uprightResp * dt));
  // Jonas (t70u): holding the touch in the air drops you faster (and that's the only air input)
  const dive = I.down && R.airT > B.airHoldDelay; R.dive = (R.dive || 0) + ((dive ? 1 : 0) - (R.dive || 0)) * Math.min(1, dt * 10);
  gustPush(dt);
  R.v.y = Math.min(R.v.y + B.gravity * (dive ? B.airHoldGravityMul : 1) * dt, B.maxFall * (dive ? B.airHoldGravityMul : 1));
  const prev = tipPos();
  R.lastVX = R.v.x;
  R.p.x += R.v.x * dt; R.p.y += R.v.y * dt; R.th += R.om * dt; R.rot += R.om * dt;
  R.airT += dt; R.kickCd -= dt; R.wallCd -= dt;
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
    if (n.x && tip.y - r.y < B.cornerHelp) {
      // corner forgiveness: a tip clipping the top corner of a ledge pops up onto it instead of losing speed
      R.p.y -= (tip.y - r.y) + 1;
      if (R.v.y > 0) { tip = tipPos(); tip.y = r.y; land(r, tip); return; }
      tip = tipPos();
    }
    else {
      const pen = n.x ? (n.x > 0 ? (r.x + r.w - tip.x) : (tip.x - r.x)) : (r.y + r.h - tip.y), vIn = R.v.x;
      R.p.x += n.x * (pen + .5); R.p.y += n.y * (pen + .5);
      const vn = R.v.x * n.x + R.v.y * n.y; if (vn < 0) { R.v.x -= vn * n.x; R.v.y -= vn * n.y; }
      tip = tipPos();
      if (n.x && R.wallCd <= 0 && isWall(r) && vIn * n.x < -30) { wallBounce(r, n.x, vIn); return; }
    }
  }
  // body push-out (torso brushing a ledge is not fatal)
  const bc = { x: R.p.x - dir().x * 20, y: R.p.y - dir().y * 20 };
  for (const r of S) {
    const h = circRect(bc, B.bodyR, r); if (!h) continue;
    if (r.hazard) { die('cactus', r, h); return; }
    let dl = Math.hypot(h.dx, h.dy);
    let nx, ny;
    if (dl < 1e-3) { const o = insideOut(bc, r); nx = o.nx; ny = o.ny; dl = -o.d; } else { nx = h.dx / dl; ny = h.dy / dl; } // M9: centre inside a rock -> out the nearest side (it used to shove you up and over tall walls)
    // ledge forgiveness: torso dropping onto a roof edge with the tip just off it -> step onto the roof
    if (r.type === 'plat' && R.v.y > 0 && ny < -0.5 && Math.abs(wrap(R.th)) < B.okAngle) {
      const t0 = tipPos(); const ex = t0.x < r.x ? r.x + 6 : t0.x > r.x + r.w ? r.x + r.w - 6 : t0.x;
      if (Math.abs(ex - t0.x) < B.edgeHelp) { R.p.x += ex - t0.x; R.p.y -= (t0.y - r.y); const t1 = tipPos(); t1.y = r.y; land(r, t1); return; }
    }
    const push = B.bodyR - dl, vIn = R.v.x; R.p.x += nx * push; R.p.y += ny * push;
    const vn = R.v.x * nx + R.v.y * ny; if (vn < 0) { R.v.x -= vn * nx; R.v.y -= vn * ny; }
    if (Math.abs(nx) > .8 && R.wallCd <= 0 && isWall(r) && vIn * nx < -30) { wallBounce(r, Math.sign(nx), vIn); return; }
  }
  checkHead(S);
}
// the head is a soft body (t67u) except for a hard near-vertical ceiling hit (t73u: 'you can still hit your head, it's just harder'). Cacti still prick.
function insideOut(p, r) { const c = [[p.x - r.x, -1, 0], [r.x + r.w - p.x, 1, 0], [p.y - r.y, 0, -1], [r.y + r.h - p.y, 0, 1]].sort((a, b) => a[0] - b[0])[0]; return { d: c[0], nx: c[1], ny: c[2] }; }
function checkHead(S) {
  const h = headPos();
  for (const r of S) { const c = circRect(h, B.headR, r); if (!c) continue;
    if (r.hazard) { die('cactus', r, c); return true; }
    if (R.state !== 'air') continue; // on the ground the lean is clamped so the head never reaches a wall (see safeLean)
    let dl = Math.hypot(c.dx, c.dy), nx = 0, ny = 1; if (dl > 1e-3) { nx = c.dx / dl; ny = c.dy / dl; } else { const o = insideOut(h, r); nx = o.nx; ny = o.ny; dl = -o.d; }
    const push = B.headR - dl; R.p.x += nx * push; R.p.y += ny * push;
    if (Math.abs(nx) > .7 && R.wallCd <= 0 && isWall(r) && R.v.x * nx < -30) { wallBounce(r, Math.sign(nx), R.v.x); continue; } // head against a wall side = a wall bounce too
    const vn = R.v.x * nx + R.v.y * ny;
    if (ny > .5 && -R.v.y > B.bonkV && Math.abs(R.v.x) < B.bonkVert * -R.v.y) { die('bonk', r, c); return true; } // M7: bonks are back, but only a hard, near-vertical hit
    if (vn < 0) { R.v.x -= vn * nx * 1.25; R.v.y -= vn * ny * 1.25; // stop motion into the rock, tiny rebound
      if (ny > .5) R.v.y = Math.max(R.v.y, B.headBumpDown);       // ceiling: upward motion ends with a light bump
      if (R.bonkCd <= 0 && -vn > 160) { R.bonkCd = .35; AU.bonk(.3); shake(4); R.om += (nx || (fx() - .5)) * 2;
        for (let i = 0; i < 4; i++) G.parts.push({ x: h.x, y: h.y, vx: (fx() - .5) * 260, vy: -fx() * 200, life: .7, max: .7, s: 16, col: '#ffe14d', t: 'star' });
        ev({ e: 'headbump', ceil: ny > .5 }); } }
  }
  return false;
}
// largest lean (toward the wanted side) whose head and torso clear the rocks: over-leaning just stops there
function safeLean(want, S) {
  const ok = th => { const d = { x: -Math.sin(th), y: Math.cos(th) }, L = tipLen(), px = R.tip.x - d.x * L, py = R.tip.y - d.y * L;
    const h = { x: px - d.x * B.headLen, y: py - d.y * B.headLen }, b = { x: px - d.x * 20, y: py - d.y * 20 };
    for (const r of S) { if (r === R.ground) continue; const m = r.hazard ? 6 : 0; if (circRect(h, B.headR + 1 + m, r) || circRect(b, B.bodyR - 4 + m, r)) return false; }
    if (G.caps.length && (capHit(h.x, h.y, B.headR + 6) || capHit(b.x, b.y, B.bodyR + 2))) return false; return true; };
  if (ok(want)) return want;
  let lo = 0, hi = want; if (!ok(lo)) return R.th; // already touching upright (e.g. under a hoodoo cap): leave it
  for (let i = 0; i < 10; i++) { const m = (lo + hi) / 2; if (ok(m)) lo = m; else hi = m; }
  return lo;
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
    const p0 = (R.holdT / B.barPeriod) % 1; R.holdT += dt; R.face = R.dir; const p1 = (R.holdT / B.barPeriod) % 1;
    if (p0 < .5 && p1 >= .5) { AU.tick(); G.barFlash = Math.max(G.barFlash || 0, .6); } // the bar touches the top
    const pf = R.timingPerfect && R.gt < 0.6, V = launchVel(R.holdT, I.x - R.refX, pf);
    R.c = V.u; R.swipe = V.s;
    R.th = safeLean(Math.atan2(V.vx, -V.vy) * .6, S);
    AU.charge(V.u, true);
    if (!I.down) { AU.charge(0, false); placeOnTip(); launch(V.u, pf, false, V); return; }
  } else {
    const T = B.idleDelay, k = Math.min(1, R.gt / T);
    R.c = Math.sin(Math.PI * k) * .25; R.face = R.dir;
    R.th = lerp(R.th, 0, Math.min(1, dt * 10));
    if (R.gt >= T) { R.c = 0; placeOnTip(); launch(0, false, true, { vx: (G.mode === 'play' ? R.dir * B.idleVx : 0), vy: -B.idleVy, u: 0, s: 0 }); return; }
  }
  placeOnTip();
  checkHead(S);
}
function die(why, r, c) {
  if (R.state === 'dead') return;
  fxBreak(); ghostSave();
  AU.charge(0, false);
  R.state = 'dead'; G.mode = 'dead'; G.deadT = 0; G.why = why; G.whyRect = r ? { kind: r.kind, boulder: !!r.boulder, k: r.prop && r.prop.k, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w) } : null;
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
    sparks(h.x, h.y, 18, '#fff'); G.flash = .2;
    shake(B.shakeBonk); G.hitStop = .14; AU.bonk();
  } else if (why === 'cactus') {
    sparks(h.x, h.y, 16, '#ffd59a'); stars(h.x, h.y);
    shake(B.shakeBonk); G.hitStop = .14; AU.bonk();
  } else if (why === 'rock') {
    sparks(h.x, h.y, 18, '#ffd59a'); stars(h.x, h.y);
    shake(B.shakeBonk); G.hitStop = .14; AU.bonk();
  } else if (why === 'wipeout') {
    float(R.p.x, R.p.y - 120, 'WIPEOUT!', '#ff9d4d', 64, 1.4); puff(R.tip.x, R.tip.y, 14, '#fff', 260); shake(14); AU.bonk(.7);
  } else if (why === 'storm') {
    AU.thunder(); shake(16); G.flash = .35;
  } else if (why === 'fell') {
    AU.fall();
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
    float(r.x + r.w / 2, r.y - 260, CAMPS[r.camp].name, '#ffe2b0', 40, 2.4);
    float(r.x + r.w / 2, r.y - 222, 'you will return here', '#fff1dc', 20, 2.4);
    G.trick += B.campPts; AU.chime(true);
    G.storm.s = Math.min(G.storm.s, G.riderS - B.stormBehind);
    ev({ e: 'camp', i: r.camp });
  }
}
function summitReached(r) {
  G.summitDone = true; G.summitT = 0; r.flagT = 0; ghostSave();
  G.trick += B.summitPts; G.summits++; store.set('summits', G.summits);
  const cx = r.x + r.w / 2;
  const mm = Math.floor(G.runT / 60), ss = Math.floor(G.runT % 60);
  G.summitMsg = mm + ':' + (ss < 10 ? '0' : '') + ss + '   \u00b7   ' + (G.score + B.summitPts);
  G.noteGlow = null;
  for (let i = 0; i < 40; i++) { const a = -Math.PI / 2 + (fx() - .5) * 2.8, sp = 60 + fx() * 160; G.parts.push({ x: (r.cairnX || cx) + (fx() - .5) * 60, y: r.y - 60 - fx() * 80, vx: Math.cos(a) * sp + 80, vy: Math.sin(a) * sp, life: 2.5 + fx() * 2, max: 4.5, s: 2 + fx() * 3, col: '#ffe6b8', t: 'mote' }); } // drifting motes in the light
  G.storm.s = Math.min(G.storm.s, G.riderS - B.stormBehind * 2);
  G.hitStop = .12; AU.summit(); G.summitLight = 1;
  ev({ e: 'summit', t: +G.runT.toFixed(1) });
}

// ---------- per-tick update ----------
function nextWaypoint() { if (R.ground && R.ground.pi != null) G.lastPi = R.ground.pi; return G.path[Math.min((G.lastPi || 0) + 1, G.path.length - 1)]; }
function birdPos(b, t) { return { x: b.x0 + Math.sin(t * .9 + b.ph) * b.amp, y: b.y0 + Math.sin(t * 3.1 + b.ph) * 12 }; }
function step(dt) {
  G.t += dt; if (G.biomeToast > 0) G.biomeToast -= dt;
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
  // capsule cacti (ocotillo canes, organ-pipe columns): any touch pricks
  if ((R.state === 'air' || R.state === 'ground') && G.caps.length) { const tp = tipPos(), hp = headPos();
    if (capHit(tp.x, tp.y, 4) || capHit(hp.x, hp.y, B.headR) || capHit(R.p.x, R.p.y - 20, B.bodyR)) die('cactus'); }
  // birds
  for (const b of G.birds) {
    if (!b.alive) { b.dead += dt; b.vy += 1800 * dt; b.y += b.vy * dt; b.rot = (b.rot || 0) + (b.spin || 1.5) * dt; continue; }
    const bp = birdPos(b, G.t); b.x = bp.x; b.y = bp.y; b.face = Math.cos(G.t * .9 + b.ph) >= 0 ? 1 : -1;
  }
  R.bumpCd -= dt; R.bonkCd = (R.bonkCd || 0) - dt;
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
        G.trick += B.stompPts * G.combo; float(b.x, b.y - 60, 'STOMP', '#fff1dc', 28, .9);
        for (let i = 0; i < 10; i++) G.parts.push({ x: b.x, y: b.y, vx: (fx() - .5) * 400, vy: (fx() - .7) * 400, life: .9, max: .9, s: 7, col: '#f4f1ea', t: 'feather', rot: fx() * 6 });
        AU.stomp(); shake(6); ev({ e: 'stomp' });
        continue;
      }
      const h = VULT.hurt[f], bx0 = b.x + Math.min(h[0] * fc, h[2] * fc), bx1 = b.x + Math.max(h[0] * fc, h[2] * fc), by0 = b.y + h[1], by1 = b.y + h[3];
      const cbox = (x, y, rr) => { const qx = clamp(x, bx0, bx1), qy = clamp(y, by0, by1); return (x - qx) ** 2 + (y - qy) ** 2 < rr * rr; };
      if (R.bumpCd <= 0 && (cbox(hp.x, hp.y, B.headR) || cbox(R.p.x, R.p.y - 20, B.bodyR) || cbox(tp.x, tp.y, 6))) {
        const s = R.p.x >= b.x ? 1 : -1; R.v.x = s * 260; R.v.y = Math.min(R.v.y, -B.bumpUp); R.om += s * 4; R.bumpCd = .6; b.vx0 = -s;
        AU.squawk(); shake(5); ev({ e: 'bump' });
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
    if (dx * dx + dy * dy < 56 * 56) { p.taken = true; R.super = true; AU.power(); sparks(p.x, p.y, 16, '#7dfcff'); float(p.x, p.y - 50, 'SPRING', '#bff3ff', 30, 1.2); float(p.x, p.y - 12, 'next jump goes huge', '#ffffff', 24, 1.2); ev({ e: 'super' }); }
  }
  // coins
  if (R.state !== 'dead') for (const c of G.coins) {
    if (c.taken) continue;
    const dx = c.x - R.p.x, dy = c.y - (R.p.y - 20);
    if (dx * dx + dy * dy < 52 * 52) { c.taken = true; G.coinsGot++; G.trick += B.coinPts; AU.coin(); sparks(c.x, c.y, 8, '#ffd84d'); ev({ e: 'coin' }); }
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
    if (p.t === 'mote') { p.vx *= Math.exp(-.8 * dt); p.vy = p.vy * Math.exp(-.8 * dt) - 12 * dt; continue; }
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
  G.cam.shake *= Math.exp(-9 * dt); if (G.barFlash) G.barFlash = Math.max(0, G.barFlash - dt * 3);
  fxStep(dt);
  ensureLevel();
}
function hintWanted(k) {
  if (G.hints[k]) return false;
  if (k === 'charge') return G.mode === 'start' || (R.state === 'ground' && G.mode === 'play' && R.gt > .3);
  if (k === 'lean') return G.hints.charge && R.state === 'ground' && G.mode === 'play' && R.catch && R.holdT > .2;
  if (k === 'kick') return G.hints.lean && R.state === 'ground' && G.mode === 'play' && routeFace() !== R.dir;
  if (k === 'peak') return G.hints.charge && R.state === 'ground' && G.mode === 'play' && R.catch;
  if (k === 'spin') return false;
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
      G.trick += B.stompPts * G.combo; float(w.x, w.y - 60, 'TUMBLEWEED', 'warm', 26, .9);
      puff(w.x, w.y, 10, '#e0b07a', 220); AU.stomp(); shake(5); ev({ e: 'stomp', what: 'weed' }); continue;
    }
    const bx = R.p.x - w.x, by = R.p.y - 20 - w.y, hx = hp.x - w.x, hy = hp.y - w.y;
    if (R.bumpCd <= 0 && (bx * bx + by * by < (B.weedR + B.bodyR) ** 2 || hx * hx + hy * hy < (B.weedR + B.headR) ** 2)) {
      knock(Math.max(280, w.vx * .9), 420); w.vx *= -.4;
      AU.squawk(); shake(5); ev({ e: 'bump', what: 'weed' });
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

// ---------- M6 subsystems: flow, wind gusts, ghost of your best climb, camera breath, apex slow-mo, impact dust ----------
// FLOW: chain jumps without stopping. Each quick re-launch (short ground time) fills it; standing still drains it.
// It shows as a warm aura + a light trail off the scarf, raises a soft music layer, and adds a little to landing points.
function fxLaunch(c) {
  if (R.gt < B.flowWindow && R.launches > 1) G.flow = Math.min(1, G.flow + B.flowGain * (R.timingPerfect ? 1.6 : 1));
  G.apexArm = R.th * R.th < .03 && c > .75; // a near-vertical big launch: slow-mo at the apex
}
function fxLand(r, impact, perfect) {
  if (perfect) G.flow = Math.min(1, G.flow + B.flowGain * .5);
  // dust sized by the impact, a ground ripple on big hits, footfall-coloured puffs (sand vs stone)
  const k = clamp((impact - 500) / 1600, 0, 1), sand = !(r.boulder || r.prop || r.kind === 'awning');
  if (k > .05) {
    const n = 4 + Math.round(k * 16), col = sand ? '#e6b98a' : '#cfa889';
    for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1, sp = (120 + fx() * 380) * (.5 + k); G.parts.push({ x: R.tip.x + s * fx() * 10, y: r.y - 2, vx: s * sp, vy: -fx() * 140 * (.4 + k), life: .5 + fx() * .5 * (1 + k), max: 1 + k * .5, s: 5 + fx() * 9 * (.6 + k), col, t: 'dust' }); }
    if (k > .45) { ripple(R.tip.x, r.y, .35 + k * .5); G.cam.shake = Math.max(G.cam.shake, 6 + k * 10); }
  }
}
function fxBreak() { G.flow = 0; }
function fxStep(dt) {
  // flow drains while you stand still
  if (R.state === 'ground' && R.gt > B.flowWindow) G.flow = Math.max(0, G.flow - dt * B.flowDrain);
  if (R.state === 'dead') G.flow = 0;
  G.flowS += (G.flow - G.flowS) * Math.min(1, dt * 3);
  AU.flow(G.mode === 'play' ? Math.pow(G.flowS, 1.3) : 0);
  // apex slow-mo (visual only: the main loop scales real time; tests step at full rate)
  if (G.apexArm && R.state === 'air' && R.v.y > -60) { G.apexArm = false; G.slowT = B.apexSlow; }
  G.slowT = Math.max(0, G.slowT - dt);
  // camera breath: pull back on big airtime, settle in on the ground
  const high = R.state === 'air' ? clamp((R.lastGroundY - R.p.y - 260) / 700, 0, 1) : 0, fast = clamp((Math.hypot(R.v.x, R.v.y) - 1300) / 900, 0, 1);
  const zt = 1 - B.zoomOut * Math.max(high, fast * .6);
  G.zoom += (zt - G.zoom) * Math.min(1, dt * (zt < G.zoom ? 1.6 : 1.1));
  // WIND GUSTS (above gustStart): telegraphed by sand streaks for gustWarn s, then they push you sideways in the air
  const alt = -R.lastGroundY / B.pxPerM;
  if (B.gusts && G.mode === 'play' && alt > B.gustStart && !G.summitDone) {
    const g = G.gust; g.t -= dt;
    if (g.ph === 0 && g.t <= 0) { g.ph = 1; g.t = B.gustWarn; g.dir = fx() < .5 ? -1 : 1; ev({ e: 'gustwarn', dir: g.dir }); }
    else if (g.ph === 1 && g.t <= 0) { g.ph = 2; g.t = B.gustTime; AU.thunk(.15); ev({ e: 'gust', dir: g.dir }); }
    else if (g.ph === 2 && g.t <= 0) { g.ph = 0; g.t = rr(B.gustEveryMin, B.gustEveryMax); }
  } else if (G.gust.ph) { G.gust.ph = 0; G.gust.t = rr(B.gustEveryMin, B.gustEveryMax); }
  const gi = G.gust.ph === 2 ? Math.sin(Math.PI * clamp(1 - G.gust.t / B.gustTime, 0, 1)) : G.gust.ph === 1 ? .25 * (1 - G.gust.t / B.gustWarn) : 0;
  G.gustI = gi;
  AU.wind(clamp(alt / B.summitM, 0, 1), gi + G.stormNear * .6);
  // ghost: record your climb (every 0.1 s), keep the best one
  if (G.mode === 'play' && R.state !== 'dead') { G.recT -= dt; if (G.recT <= 0) { G.recT = .1; G.rec.push(Math.round(R.p.x), Math.round(R.p.y), Math.round(R.th * 100)); if (G.rec.length > 9000) G.rec.length = 9000; } }
}
function gustPush(dt) { if (G.gust.ph === 2 && !R.wall) R.v.x += G.gust.dir * B.gustAcc * G.gustI * dt; }
function ghostSave() { // called when a run ends: keep it if it climbed higher than the stored ghost
  if (!G.rec.length) return; const h = Math.floor(G.maxH);
  if (h > (G.ghostH || 0)) { G.ghost = G.rec.slice(); G.ghostH = h; try { localStorage.setItem('pp_ghost', JSON.stringify({ h, d: G.ghost, c: G.campStart })); } catch (e) {} }
}
function ghostLoad() { try { const o = JSON.parse(localStorage.getItem('pp_ghost') || 'null'); if (o && o.d) { G.ghost = o.d; G.ghostH = o.h; G.ghostC = o.c || 0; } } catch (e) {} }
function drawGhost(P) { // a faint figure retracing your best climb, a step ahead or behind
  const d = G.ghost; if (!d || !d.length || G.mode !== 'play' || (G.ghostC || 0) !== G.campStart) return;
  const i = Math.floor(G.runT / .1) * 3; if (i + 2 >= d.length) return;
  const f = (G.runT / .1) % 1, j = Math.min(d.length - 3, i + 3), x = lerp(d[i], d[j], f), y = lerp(d[i + 1], d[j + 1], f), th = lerp(d[i + 2], d[j + 2], f) / 100;
  if (Math.abs(x - R.p.x) < 60 && Math.abs(y - R.p.y) < 60) return; // don't sit on top of you
  ctx.save(); ctx.globalAlpha = .22; ctx.globalCompositeOperation = 'lighter';
  if (hasSpr('r_air0')) spr('r_air0', x, y, th, 1, 1, '#ffd9b0'); else { ctx.fillStyle = '#ffd9b0'; ctx.beginPath(); ctx.arc(x, y - 40, 14, 0, TAU); ctx.fill(); }
  ctx.restore();
}
// smear: a few fading after-images on very fast flight
function drawSmear() {
  const sp = Math.hypot(R.v.x, R.v.y); if (R.state !== 'air' || sp < 1500 || !hasSpr('r_air0')) return;
  const a = clamp((sp - 1500) / 900, 0, 1) * .16;
  ctx.save(); for (let k = 1; k <= 3; k++) { ctx.globalAlpha = a * (1 - k / 4); spr('r_air0', R.p.x - R.v.x * k * .012, R.p.y - R.v.y * k * .012, R.th, 1, 1.04, '#2a1420'); } ctx.restore();
}
// flow aura + scarf light trail
function drawFlow() {
  const f = G.flowS; if (f < .05 || R.state === 'dead') return;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(R.p.x, R.p.y - 30, 0, R.p.x, R.p.y - 30, 90 + f * 40); g.addColorStop(0, 'rgba(255,190,120,' + (f * .28).toFixed(3) + ')'); g.addColorStop(1, 'rgba(255,140,90,0)');
  ctx.fillStyle = g; ctx.fillRect(R.p.x - 140, R.p.y - 170, 280, 280);
  const P = SCARF.pts; if (P && f > .3) { ctx.lineCap = 'round'; for (let i = 1; i < P.length; i++) { ctx.strokeStyle = 'rgba(255,214,150,' + ((f - .3) * .7 * (1 - i / P.length)).toFixed(3) + ')'; ctx.lineWidth = 6 * (1 - i / P.length) + 1; ctx.beginPath(); ctx.moveTo(P[i - 1].x, P[i - 1].y); ctx.lineTo(P[i].x, P[i].y); ctx.stroke(); } }
  ctx.restore();
}
// gust telegraph: long sand ribbons sweeping across the screen in the gust direction (screen space)
function drawGust() {
  const g = G.gust; if (!g.ph) return; const I0 = g.ph === 1 ? (1 - g.t / B.gustWarn) : 1, a = (g.ph === 2 ? G.gustI : I0 * .8);
  ctx.save(); ctx.lineCap = 'round';
  { const ux = g.dir > 0 ? 0 : VW, sg = ctx.createLinearGradient(ux, 0, VW - ux, 0); sg.addColorStop(0, 'rgba(232,168,110,' + (a * .22).toFixed(3) + ')'); sg.addColorStop(.6, 'rgba(232,168,110,0)'); ctx.fillStyle = sg; ctx.fillRect(0, 0, VW, VH); }
  for (let i = 0; i < 22; i++) {
    const y = VH * (.15 + hash(i, 91) * .75) + Math.sin(G.t * 2 + i) * 14, L = 120 + hash(i, 92) * 220, sp = 900 + hash(i, 93) * 700;
    const x = g.dir > 0 ? wrap2(hash(i, 94) * VW * 2 + G.t * sp, -L, VW + L) : VW - wrap2(hash(i, 94) * VW * 2 + G.t * sp, -L, VW + L);
    const gr = ctx.createLinearGradient(x - g.dir * L, 0, x, 0); gr.addColorStop(0, 'rgba(240,190,140,0)'); gr.addColorStop(1, 'rgba(252,214,170,' + (a * .75).toFixed(3) + ')');
    ctx.strokeStyle = gr; ctx.lineWidth = 2.5 + hash(i, 95) * 4; ctx.beginPath(); ctx.moveTo(x - g.dir * L, y); ctx.quadraticCurveTo(x - g.dir * L * .5, y - 8 * Math.sin(G.t * 3 + i), x, y); ctx.stroke();
  }
  ctx.restore();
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
    musG = ac.createGain(); musG.gain.value = 0.3; musG.connect(master);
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
  // music (M5 tone): slow, wistful desert. A low drone (D + A, breathing lowpass), a sparse plucked oud-like line,
  // and a breathy flute phrase now and then, through a long echo. A 'flow' layer (soft shaker + high fifth) rises when you chain jumps.
  const BPM = 66, SPB = 60 / BPM / 2; // eighth notes
  const mf = m => 440 * Math.pow(2, (m - 69) / 12);
  // D phrygian dominant-ish (D Eb F# G A Bb C): dusty, not bright
  const PL = [50, 0, 57, 0, 55, 0, 54, 51, 50, 0, 0, 57, 58, 0, 57, 0, 50, 0, 55, 0, 54, 0, 51, 0, 50, 0, 0, 0, 45, 0, 50, 0];
  const FL = [[0, 74, 3], [3, 75, 1], [4, 74, 2], [6, 72, 2], [8, 69, 5], [16, 70, 2], [18, 69, 2], [20, 67, 2], [22, 66, 3], [25, 62, 6]];
  let dr = null, echo = null, flowG = null, flowV = 0, windG = null, windF = null;
  function pluck(m, v, when) { const f = mf(m); tone('triangle', f, f * .995, 1.6, v, when, echo); tone('sine', f * 2, f * 2, .5, v * .35, when, echo); noise(.03, v * .5, f * 3, when, 'bandpass', echo); }
  function flute(m, dur, v, when) {
    if (!ac) return; const t = ac.currentTime + when, f = mf(m), o = ac.createOscillator(), g = ac.createGain(), vib = ac.createOscillator(), vg = ac.createGain();
    o.type = 'sine'; o.frequency.value = f; vib.frequency.value = 5.2; vg.gain.value = f * .006; vib.connect(vg); vg.connect(o.frequency);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .18); g.gain.setValueAtTime(v, t + dur * .7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(echo); o.start(t); vib.start(t); o.stop(t + dur + .05); vib.stop(t + dur + .05);
    noise(Math.min(.25, dur), v * .25, f * 2, when, 'bandpass', echo); // breath
  }
  function musicBus() {
    // echo: ~3/8 delay with lowpassed feedback (a canyon)
    echo = ac.createGain(); const dl = ac.createDelay(1.5), fb = ac.createGain(), lp = ac.createBiquadFilter();
    dl.delayTime.value = SPB * 3; fb.gain.value = .38; lp.type = 'lowpass'; lp.frequency.value = 1800;
    echo.connect(musG); echo.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(musG);
    // drone: D1/D2 + A2, slow breathing filter
    const dlp = ac.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 260; dlp.Q.value = 2;
    const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = .07; lg.gain.value = 140; lfo.connect(lg); lg.connect(dlp.frequency); lfo.start();
    dr = ac.createGain(); dr.gain.value = .0; dlp.connect(dr); dr.connect(musG);
    [[38, 'sawtooth', .16], [38.06, 'sawtooth', .12], [45, 'triangle', .22], [26, 'sine', .4]].forEach(([m, ty, v]) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = ty; o.frequency.value = mf(m); g.gain.value = v; o.connect(g); g.connect(dlp); o.start(); });
    dr.gain.setTargetAtTime(.5, ac.currentTime, 3);
    flowG = ac.createGain(); flowG.gain.value = 0; flowG.connect(musG);
    // wind ambience: band-passed noise, louder and higher with altitude, plus gusts
    const ns = ac.createBufferSource(); ns.buffer = nbuf; ns.loop = true; windF = ac.createBiquadFilter(); windF.type = 'bandpass'; windF.frequency.value = 500; windF.Q.value = .7;
    windG = ac.createGain(); windG.gain.value = 0; ns.connect(windF); windF.connect(windG); windG.connect(sfxG); ns.start();
  }
  function schedule() {
    if (!ac) return;
    while (nextT < ac.currentTime + 0.2) {
      const i = stepI % 32, phr = Math.floor(stepI / 32), when = nextT - ac.currentTime;
      const m = PL[i]; if (m && phr % 4 !== 3) pluck(m + (phr % 4 === 2 && i > 15 ? 2 : 0), .2, when);
      if (phr % 2 === 1) for (const [st, n, d] of FL) if (st === i) flute(n, d * SPB * 1.1, .07, when);
      if (flowV > .05) { // flow layer: soft shaker on 8ths + a high open fifth swell
        noise(.05, .12 * flowV, 6000, when, 'highpass', flowG);
        if (i % 8 === 0) { tone('sine', mf(81), mf(81), SPB * 7, .05 * flowV, when, flowG); tone('sine', mf(86), mf(86), SPB * 7, .035 * flowV, when, flowG); }
      }
      nextT += SPB; stepI++;
    }
  }
  function startMusic() { if (musicOn) return; musicOn = true; musicBus(); nextT = ac.currentTime + .1; timer = setInterval(schedule, 40); }
  return {
    unlock,
    toggle() { muted = !muted; store.set('muted', muted); if (master) master.gain.value = muted ? 0 : 0.8; },
    get muted() { return muted; },
    boing(c, v = 1) { tone('triangle', 150 + c * 90, 480 + c * 700, .2 + c * .15, .5 * v); tone('sine', 300 + c * 200, 900 + c * 900, .12 + c * .1, .2 * v, .02); },
    thunk(v = .5) { noise(.08, v, 700); tone('sine', 150, 55, .12, v * .9); },
    perfect(n) { const b = mf(74 + [0, 3, 7, 10, 12, 15, 19][Math.min(6, n - 1 < 0 ? 0 : n - 1)]); tone('sine', b, b, .9, .16, 0, echo); tone('triangle', b * 1.5, b * 1.5, .6, .06, .04, echo); }, // a soft bell, rising with the streak
    kick(n) { noise(.05, .6, 2600, 0, 'bandpass'); tone('square', 260 + n * 40, 760 + n * 90, .13, .16); tone('triangle', 200, 600, .2, .3); },
    bonk(v = 1) { tone('square', 880, 110, .28, .22 * v); tone('sine', 240, 70, .35, .5 * v); noise(.12, .5 * v, 1500); tone('triangle', 1400, 1350, .5, .1 * v, .05); },
    tick() { tone('square', 1760, 1700, .05, .05); tone('sine', mf(91), mf(91), .12, .06); },
    peak() { tone('triangle', mf(79), mf(91), .25, .16); tone('sine', mf(86), mf(98), .45, .1, .05, echo); noise(.12, .15, 5000, 0, 'highpass'); },
    coin() { tone('sine', mf(86), mf(86), .25, .07, 0, echo); tone('sine', mf(93), mf(93), .35, .05, .05, echo); },
    splash(v = 1) { noise(.6, .7 * v, 2500, 0, 'lowpass', null, 300); tone('sine', 300, 80, .3, .25 * v); },
    crumble() { noise(.4, .45, 600, 0, 'lowpass', null, 150); },
    chime(big) { const n = big ? [62, 69, 74, 81] : [74, 81]; n.forEach((m, i) => tone('sine', mf(m), mf(m), 1.4, .12, i * .14, echo)); },
    superBoing() { tone('triangle', 200, 1400, .45, .4); tone('sine', 400, 2200, .35, .2, .05); noise(.3, .2, 4000, 0, 'highpass'); },
    twang() { tone('sawtooth', 110, 90, .35, .12); tone('triangle', 220, 180, .3, .2); },
    thunder(v = 1) { noise(1.2, .6 * v, 400, 0, 'lowpass', null, 60); noise(.15, .4 * v, 3000, 0, 'bandpass'); },
    fall() { tone('sine', 900, 200, 1.2, .2); },
    squawk() { tone('square', 1200, 700, .12, .1); tone('square', 1000, 600, .12, .1, .12); },
    stomp() { tone('square', 500, 1500, .12, .14); noise(.06, .4, 3000, 0, 'bandpass'); },
    power() { [0, 4, 7, 12, 16].forEach((k, i) => tone('square', mf(72 + k), mf(72 + k), .08, .08, i * .05)); },
    // summit: no fanfare. The drone opens up, a long flute line, wind swells.
    summit() { if (!ac) return; const t = ac.currentTime; dr.gain.setTargetAtTime(.9, t, 1.5); dr.gain.setTargetAtTime(.5, t + 6, 3); windG.gain.setTargetAtTime(.22, t, 1); [[74, 0, 1.2], [76, 1.1, .8], [77, 1.8, 1.4], [74, 3.1, 2.6]].forEach(([m, w, d]) => flute(m, d, .1, w)); [50, 57, 62].forEach((m, i) => pluck(m, .18, i * .5)); },
    flow(v) { flowV = v; if (flowG && ac) flowG.gain.setTargetAtTime(v, ac.currentTime, .4); },
    wind(alt, gust) { if (!ac || !windG) return; const t = ac.currentTime; windG.gain.setTargetAtTime(Math.min(.3, .03 + alt * .1 + gust * .18), t, .3); windF.frequency.setTargetAtTime(350 + alt * 500 + gust * 600, t, .3); },
    land(kind, v = .5) { // surface-specific footfalls
      if (kind === 'sand') { noise(.22, v * .7, 900, 0, 'lowpass', null, 200); tone('sine', 120, 50, .14, v * .6); }
      else if (kind === 'cloth') { noise(.18, v * .5, 500, 0, 'lowpass', null, 120); tone('sine', 90, 60, .2, v * .7); }
      else if (kind === 'pad') { tone('sine', 220, 90, .18, v * .6); noise(.08, v * .4, 1400, 0, 'bandpass'); }
      else if (kind === 'wood') { tone('triangle', 300, 180, .1, v * .5); noise(.05, v * .5, 2000, 0, 'bandpass'); }
      else { noise(.07, v * .8, 1600, 0, 'bandpass'); tone('sine', 160, 55, .12, v * .9); noise(.03, v * .4, 5000, 0, 'highpass'); } // rock
    },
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
// M5 tone: no cartoon outlines. Clean carved caps (Cinzel) with a soft warm glow, ~70% of the old sizes.
const TCOL = { warm: '#ffe6c4', hot: '#fff1d6', carve: null };
function text(t, x, y, size, fill, stroke, lw, align = 'center') {
  if (fill === 'carve') return carve(t, x, y, size * .8, align);
  const col = typeof fill === 'string' && fill[0] === '#' ? fill : TCOL[fill] || '#fff1dc';
  htext(t, x, y, Math.round(size * .7), 1, align, col);
}
// a quiet line in a book face (Cormorant italic), cached like htext
function ltext(t, x, y, size, a = 1) {
  const k = 'L' + t + '|' + size + '|' + SC; let c = HTC.get(k);
  if (!c) { if (HTC.size > 160) HTC.clear(); const s = Math.max(1, SC), f = 'italic 500 ' + size + 'px Cormorant, Georgia, serif', pad = Math.ceil(size * .7);
    ctx.save(); ctx.font = f; const w = Math.ceil(ctx.measureText(t).width); ctx.restore();
    c = document.createElement('canvas'); c.width = Math.ceil((w + pad * 2) * s); c.height = Math.ceil((size * 1.4 + pad * 2) * s);
    const g = c.getContext('2d'); g.scale(s, s); g.font = f; g.textBaseline = 'middle'; g.shadowColor = 'rgba(20,6,12,.75)'; g.shadowBlur = size * .4 * s; g.fillStyle = '#fbe7cf'; g.fillText(t, pad, pad + size * .7);
    c.w = w; c.pad = pad; c.hh = size * .7; HTC.set(k, c); }
  const ga = ctx.globalAlpha; ctx.globalAlpha = ga * a; ctx.drawImage(c, x - c.w / 2 - c.pad, y - c.hh - c.pad, c.width / Math.max(1, SC), c.height / Math.max(1, SC)); ctx.globalAlpha = ga;
}
// engraved letters: dark cut with a light lower lip (no shadowBlur)
function carve(t, x, y, size, align = 'center', a = .9) {
  ctx.save(); ctx.font = '600 ' + size + 'px Cinzel, Georgia, serif'; ctx.textAlign = align; ctx.textBaseline = 'middle'; try { ctx.letterSpacing = (size * .12) + 'px'; } catch (e) {}
  ctx.globalAlpha *= a; ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillText(t, x, y - 1.2); ctx.fillStyle = 'rgba(255,212,170,.62)'; ctx.fillText(t, x, y); ctx.restore(); // cut into dark stone: lit lower lip
}
// The nomad: one silhouette shape drawn in a single colour (called twice: rim light offset, then the dark body).
// soft-shadow cream HUD text (minimal, top-left)
// soft-shadow HUD text, rendered once per (text,size,colour) into a cached canvas (shadowBlur is slow on mobile)
const HTC = new Map();
function htext(t, x, y, size, a = 1, align = 'left', col = '#fff1dc') {
  const k = t + '|' + size + '|' + col + '|' + SC; let c = HTC.get(k);
  if (!c) {
    if (HTC.size > 160) HTC.clear();
    const s = Math.max(1, SC), f = '600 ' + size + 'px Cinzel, Georgia, serif', pad = Math.ceil(size * .8), ls = size * .1;
    ctx.save(); ctx.font = f; try { ctx.letterSpacing = ls + 'px'; } catch (e) {} const w = Math.ceil(ctx.measureText(t).width); ctx.restore();
    c = document.createElement('canvas'); c.width = Math.ceil((w + pad * 2) * s); c.height = Math.ceil((size * 1.3 + pad * 2) * s);
    const g = c.getContext('2d'); g.scale(s, s); g.font = f; g.textBaseline = 'middle'; g.textAlign = 'left';
    try { g.letterSpacing = ls + 'px'; } catch (e) {}
    g.shadowColor = 'rgba(255,150,90,.45)'; g.shadowBlur = size * .7 * s; g.fillStyle = col; g.fillText(t, pad, pad + size * .65); // soft warm glow
    g.shadowColor = 'rgba(24,6,14,.7)'; g.shadowBlur = size * .25 * s; g.shadowOffsetY = size * .04 * s; g.fillText(t, pad, pad + size * .65);
    c.w = w; c.pad = pad; c.hh = size * .65; HTC.set(k, c);
  }
  const ox = align === 'center' ? c.w / 2 : align === 'right' ? c.w : 0, ga = ctx.globalAlpha;
  ctx.globalAlpha = ga * a; ctx.drawImage(c, x - ox - c.pad, y - c.hh - c.pad, c.width / Math.max(1, SC), c.height / Math.max(1, SC)); ctx.globalAlpha = ga;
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
// wall swipe preview: an arrow along the launch direction, length = power
function drawWallArrow() {
  const v = wallSwipeVel(I.x - R.wall.ax, I.y - R.wall.ay), sp = Math.hypot(v.vx, v.vy) || 1, ux = v.vx / sp, uy = v.vy / sp, L = 50 + v.p * 120, x0 = R.p.x, y0 = R.p.y - 20;
  ctx.strokeStyle = 'rgba(255,236,200,.85)'; ctx.fillStyle = 'rgba(255,236,200,.85)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x0 + ux * 30, y0 + uy * 30); ctx.lineTo(x0 + ux * L, y0 + uy * L); ctx.stroke();
  const hx = x0 + ux * (L + 12), hy = y0 + uy * (L + 12); ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx - ux * 18 - uy * 10, hy - uy * 18 + ux * 10); ctx.lineTo(hx - ux * 18 + uy * 10, hy - uy * 18 - ux * 10); ctx.closePath(); ctx.fill();
}
// M8 jump bar: world-space meter beside the rider; fills and drains while you hold, gold PEAK zone at the top
let barA = 0, barU = 0, barT = 0, barX = 0, barY = 0;
function drawJumpBar() {
  const live = R.state === 'ground' && R.catch && G.mode !== 'dead', dtR = Math.min(.1, Math.max(0, G.t - barT)); barT = G.t;
  if (live) { barU = R.c; barX = R.p.x - R.dir * 82; barY = R.p.y + 30; }
  else if (R.barRel && G.t - R.barRel.t < .5) barU = R.barRel.u;
  barA = clamp(barA + (live ? dtR * 10 : -dtR * 3.5), 0, 1); if (barA <= .01) return;
  const H = 200, W = 28, x = barX - W / 2, y = barY - H, u = clamp(barU, 0, 1), inPk = u >= B.barPerfect, fl = G.barFlash || 0, pulse = inPk ? 1 + .06 * Math.sin(G.t * 40) : 1;
  ctx.save(); ctx.globalAlpha = barA; ctx.translate(barX, barY - H / 2); ctx.scale(pulse, pulse); ctx.translate(-barX, -(barY - H / 2));
  const rr = (x0, y0, w, h, r) => { ctx.beginPath(); ctx.moveTo(x0 + r, y0); ctx.arcTo(x0 + w, y0, x0 + w, y0 + h, r); ctx.arcTo(x0 + w, y0 + h, x0, y0 + h, r); ctx.arcTo(x0, y0 + h, x0, y0, r); ctx.arcTo(x0, y0, x0 + w, y0, r); ctx.closePath(); };
  rr(x - 5, y - 5, W + 10, H + 10, 12); ctx.fillStyle = 'rgba(24,10,18,.62)'; ctx.fill();
  const pz = H * (1 - B.barPerfect); // gold PEAK zone
  ctx.fillStyle = 'rgba(255,214,90,' + (.22 + .25 * fl) + ')'; ctx.fillRect(x, y, W, pz);
  const fh = u * H;
  if (fh > 1) {
    const g = ctx.createLinearGradient(0, y + H, 0, y); g.addColorStop(0, '#d9482e'); g.addColorStop(.5, '#ff9a3c'); g.addColorStop(.85, '#ffd35a'); g.addColorStop(1, '#fff6c8');
    if (u > .7) { ctx.shadowColor = '#ffd36b'; ctx.shadowBlur = 26 * (u - .7) / .3 + 14 * fl; }
    rr(x, y + H - fh, W, fh, 8); ctx.fillStyle = g; ctx.fill(); ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(x + 4, y + H - fh + 3, 4, Math.max(0, fh - 6));
  }
  ctx.strokeStyle = inPk ? '#ffe27a' : 'rgba(255,240,220,.85)'; ctx.lineWidth = inPk ? 4 : 3; rr(x - 5, y - 5, W + 10, H + 10, 12); ctx.stroke();
  ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - 3, y + pz); ctx.lineTo(x + W + 3, y + pz); ctx.stroke();
  // level pointer
  const ly = y + H - fh; ctx.fillStyle = inPk ? '#fff6c8' : '#ffffff'; ctx.beginPath(); ctx.moveTo(x + W + 8, ly); ctx.lineTo(x + W + 20, ly - 8); ctx.lineTo(x + W + 20, ly + 8); ctx.closePath(); ctx.fill();
  if (fl > .01) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,240,180,' + (fl * .7).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(barX, y + 4, 26 + 30 * (1 - fl), 0, TAU); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; }
  ctx.globalAlpha = barA * (inPk ? 1 : .75); text('PEAK', barX, y - 20, 20, 'warm');
  ctx.restore();
}
function drawPreview() {
  const V = launchVel(R.holdT, I.x - R.refX, R.timingPerfect && R.gt < .6), k = R.super ? B.superMul : 1;
  let x = R.p.x, y = R.p.y, vx = V.vx * k, vy = V.vy * k;
  ctx.fillStyle = 'rgba(255,236,200,.9)';
  for (let i = 0; i < 14; i++) { for (let k = 0; k < 3; k++) { vy += B.gravity / 120; x += vx / 120; y += vy / 120; } if (i > 1) { ctx.beginPath(); ctx.arc(x, y, 6 - i * .3, 0, TAU); ctx.fill(); } }
}
function hintX(label, size) { const hw = Math.min(VW / 2 - 10, label.length * size * .37 + 16); return clamp(R.p.x, G.cam.x + hw, G.cam.x + VW - hw); }
function drawHint(k, x, y, label, anim) {
  const a = G.hintA[k]; if (a <= 0.01) return;
  ctx.save(); ctx.globalAlpha = a;
  const t = (G.t % 1.6) / 1.6;
  if (anim === 'down') { const hy = y + lerp(0, 150, Math.min(1, t * 1.4)); drawHand(x, hy, t > .75); ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.setLineDash([10, 10]); ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 160); ctx.stroke(); ctx.setLineDash([]); }
  if (anim === 'side') { const u = (G.t % 1.6) / 1.6, sx = x + lerp(-60, 90, Math.min(1, u * 1.3)); drawHand(sx, y, true); ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.setLineDash([10, 10]); ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x - 60, y); ctx.lineTo(x + 100, y); ctx.stroke(); ctx.setLineDash([]); }
  if (anim === 'hold') { const u = (G.t % 2) / 2; drawHand(x, y, true); ctx.strokeStyle = 'rgba(255,240,220,.8)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x, y, 34, -Math.PI / 2, -Math.PI / 2 + TAU * u); ctx.stroke(); }
  htext(label, hintX(label, 26), y - 80, 26, 1, 'center');
  ctx.restore();
}

// ---------- sprite atlas: Modelr's hand-drawn silhouettes; code art is the fallback per object ----------
// assets/spr/manifest.json: { "_atlas": "atlas.png", "<name>": { sx, sy, sw, sh (atlas px, 2x), w, h, px, py (1x world px) } }
// The atlas is alpha-only; every draw is tinted (rim pass, dark pass) and the post shader adds a sun-side edge rim.
const SPR = { man: null, atlas: null, ok: {}, tints: {}, nt: 0, bg: {} };
(function loadSprites() {
  if (Q.has('nospr') || typeof fetch !== 'function') return;
  fetch('assets/spr/manifest.json').then(r => r.ok ? r.json() : null).then(m => {
    if (!m || !m._atlas) return;
    const im = new Image(); im.onload = () => { SPR.man = m; SPR.atlas = im; for (const k in m) if (k[0] !== '_' && !m[k].c) SPR.ok[k] = true; }; im.src = 'assets/spr/' + m._atlas;
    if (m._bg) for (const k of m._bg) { const ib = new Image(); ib.onload = () => { // skyline strip: keep the image + a 4 px height table (1x) for sun occlusion
      const c = document.createElement('canvas'); c.width = ib.width; c.height = ib.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(ib, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data, sx = ib.width / 1440, sy = ib.height / 400, T = [];
      for (let x = 0; x < 1440; x += 4) { const px = Math.min(c.width - 1, Math.round(x * sx)); let y = 0; while (y < c.height && d[(y * c.width + px) * 4 + 3] < 128) y++; T.push(372 - y / sy); }
      SPR.bg[k] = { img: ib, T, cache: {} }; }; ib.src = 'assets/spr/bg_' + k + '.png'; }
    if (m._atlas_c) { const ic = new Image(); ic.onload = () => { SPR.man = SPR.man || m; SPR.catlas = ic; for (const k in m) if (m[k].c) SPR.ok[k] = true; }; ic.src = 'assets/spr/' + m._atlas_c; }
  }).catch(() => {});
})();
function sprTint(k, col) {
  const key = k + col; let c = SPR.tints[key]; if (c) return c;
  if (++SPR.nt > 400) { SPR.tints = {}; SPR.nt = 0; } // bound memory on long runs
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
  if (R.state === 'ground' && G.summitDone && R.ground && (R.ground.summit || R.ground.summitPart) && G.summitT < 8 && !(R.catch && physC > .03)) k = 'r_summit' + (Math.floor(G.t * 8) % 4);
  else if (R.state === 'air') k = 'r_air' + (Math.floor(G.t * 12) % 6);
  else if (R.catch && physC > .03) { k = 'r_charge' + Math.round(physC * 3); s = 1 - .5 * physC; drop = 16 * physC; }
  else if (R.gt < .28 && R.impact > 150) { const f = R.gt < .07 ? 0 : R.gt < .19 ? 1 : 2; s = [.72, .5, .86][f]; drop = 32 * (1 - s); k = 'r_land' + f; }
  else k = 'r_idle' + (Math.floor(G.t * 8) % 4);
  return { k, s: Math.max(.5, s), extra: Math.max(0, drop - physDrop) };
}
function riderFace() {
  if (R.state === 'air' && !R.wall) { if (Math.abs(R.v.x) > 60) R.face = Math.sign(R.v.x); }
  else if (R.state === 'ground' && !R.catch && R.gt > .15) R.face = routeFace();
  return R.face || 1;
}
// draw the sprite rider in one colour (called for the rim pass, then the dark pass)
function drawRiderSprite(x, y, th, an, face, col) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(th); ctx.translate(0, an.extra); { const dv = R.state === 'air' ? (R.dive || 0) : 0; ctx.scale(face * (1 - .05 * dv), 1 + .08 * dv); }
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

// ---- physics scarf: Modelr's 8-segment chain (14 px joints), verlet, pinned at the body frame's neck anchor ----
// Modelr's sim: 6 substeps per 60 Hz frame (3 per 120 Hz step), 12 iterations, gravity 1000, drag 6.5/s against a 160 px/s
// breeze blowing opposite the facing, bend limit (p[i]..p[i+2] >= 1.9 L, about 36 deg per joint), joint 1 nudged backwards
// off the neck. Plus our gusty wind and the storm. Segments are never mirrored; only the anchor x flips with facing.
const SCARF = { n: 8, len: 14, pts: null };
function scarfNeck() {
  const f = R.face || 1;
  if (R.state === 'dead' && R.rag) {
    const g = R.rag.body, m = SPR.man && SPR.man.r_hurt_body, nk = m && m.neck || [-2.29, -14.77];
    const c0 = Math.cos(g.th), s0 = Math.sin(g.th), pb = { x: c0 * f * (-26.9) - s0 * (-32.06), y: s0 * f * (-26.9) + c0 * (-32.06) };
    const cx = g.x + pb.x, cy = g.y + pb.y; return { x: cx + c0 * f * nk[0] - s0 * nk[1], y: cy + s0 * f * nk[0] + c0 * nk[1], th: g.th };
  }
  let lx = -6 * f, ly = -(B.headLen - 14);
  if (hasSpr('r_idle0')) { const an = riderAnim(), m = SPR.man[an.k], nk = m && m.neck || [6, -46]; lx = f * (-22 + nk[0]); ly = nk[1] + an.extra; }
  const c = Math.cos(R.th), s = Math.sin(R.th); return { x: R.p.x + c * lx - s * ly, y: R.p.y + s * lx + c * ly, th: R.th };
}
function scarfStep(dt) {
  if (!B.scarfPhys) return;
  const a = scarfNeck(), L = SCARF.len, f = R.face || 1;
  if (!SCARF.pts || Math.hypot(SCARF.pts[0].x - a.x, SCARF.pts[0].y - a.y) > 300) { SCARF.pts = []; for (let i = 0; i <= SCARF.n; i++) SCARF.pts.push({ x: a.x - i * L * f, y: a.y + i * 2, px: a.x - i * L * f, py: a.y + i * 2 }); }
  const P = SCARF.pts, sub = B.scarfSub, h = dt / sub;
  const st = G.storm && G.storm.intensity ? G.storm.intensity : 0;
  const windX = -f * B.scarfBreeze + B.scarfWind * (.6 + .4 * Math.sin(G.t * 2.3) + .25 * Math.sin(G.t * 5.7)) + st * 260;
  const gy = R.state === 'ground' && R.ground ? R.ground.y - 2 : 1e9, gx0 = R.ground ? R.ground.x : 0, gx1 = R.ground ? R.ground.x + R.ground.w : 0;
  const ca = Math.cos(a.th), sa = Math.sin(a.th), hx = a.x + ca * (-f * L) - sa * 2, hy = a.y + sa * (-f * L) + ca * 2;
  for (let k = 0; k < sub; k++) {
    P[0].x = a.x; P[0].y = a.y; P[0].px = a.x; P[0].py = a.y;
    for (let i = 1; i < P.length; i++) { const p = P[i]; let vx = (p.x - p.px) / h, vy = (p.y - p.py) / h; p.px = p.x; p.py = p.y;
      const flut = Math.sin(G.t * 11 - i * .9) * B.scarfFlutter * i / P.length;
      vx += (-(vx - windX) * B.scarfDrag) * h; vy += (B.scarfGrav * (1 - 1.6 * (R.dive || 0)) - vy * B.scarfDrag + flut) * h;
      p.x += vx * h; p.y += vy * h; }
    P[1].x += (hx - P[1].x) * .1; P[1].y += (hy - P[1].y) * .1;
    for (let it = 0; it < B.scarfIters; it++) {
      for (let i = 1; i < P.length; i++) { const p0 = P[i - 1], p1 = P[i], dx = p1.x - p0.x, dy = p1.y - p0.y, d = Math.hypot(dx, dy) || 1, e = (d - L) / d;
        if (i === 1) { p1.x -= dx * e; p1.y -= dy * e; } else { p0.x += dx * e * .5; p0.y += dy * e * .5; p1.x -= dx * e * .5; p1.y -= dy * e * .5; } }
      for (let i = 2; i < P.length; i++) { const p0 = P[i - 2], p2 = P[i], dx = p2.x - p0.x, dy = p2.y - p0.y, d = Math.hypot(dx, dy) || 1, mn = B.scarfBend * L; // soft bend limit
        if (d < mn) { const e = (d - mn) / d * .5; if (i === 2) { p2.x -= dx * e * 2; p2.y -= dy * e * 2; } else { p0.x += dx * e; p0.y += dy * e; p2.x -= dx * e; p2.y -= dy * e; } } }
      for (let i = 1; i < P.length; i++) { const p = P[i]; if (p.y > gy && p.x > gx0 && p.x < gx1) p.y = gy; }
    }
  }
}
// segments behind the body, tip first; segment i rotated to point at joint i+1
function drawScarfSpr(col, ox = 0, oy = 0) {
  const P = SCARF.pts; if (!P) return;
  for (let i = SCARF.n - 1; i >= 0; i--) spr('scarf' + i, P[i].x + ox, P[i].y + oy, Math.atan2(P[i + 1].y - P[i].y, P[i + 1].x - P[i].x), 1, 1, col);
}
// code-art fallback: tapered ribbon along the chain
function drawScarf(col, ox = 0, oy = 0, w0 = 12) {
  const P = SCARF.pts; if (!P) return;
  if (hasSpr('scarf0')) { drawScarfSpr(col, ox, oy); return; }
  ctx.save(); ctx.translate(ox, oy); ctx.fillStyle = col; ctx.beginPath();
  const Lp = [], Rr = [];
  for (let i = 0; i < P.length; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, w = w0 * (1 - i / P.length * .58) / 2;
    Lp.push([P[i].x - dy / d * w, P[i].y + dx / d * w]); Rr.push([P[i].x + dy / d * w, P[i].y - dx / d * w]); }
  Lp.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); for (let i = Rr.length - 1; i >= 0; i--) ctx.lineTo(Rr[i][0], Rr[i][1]);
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
  const L = LAYERS[li], C = layCache[li], key = cTop + cBot + rim + arches + !!SPR.atlas;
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
  if (SPR.atlas && L.depth > .25 && L.depth < .9) { // Modelr silhouettes standing on the ridge, tinted like the layer
    const pool = L.kind === 'dune' ? ['organpipe', 'ocotillo', 'saguaro_cluster'] : L.kind === 'hoodoo' ? ['spire_tall', 'hoodoo_mushroom'] : ['spire_tall', 'hoodoo_mushroom', 'arch', 'organpipe'];
    for (let x = 90 + hash(li, 41) * 200, n = 0; x < RW - 60 && n < 6; x += 260 + hash(li, x | 0) * 420, n++) {
      const k = pool[(hash(li * 13, x | 0) * pool.length) | 0], m = SPR.man && SPR.man[k]; if (!m || !SPR.ok[k]) continue;
      const s = (.22 + L.depth * .38) * (/^(organpipe|ocotillo|saguaro)/.test(k) ? .7 : 1), hx = Math.min(layerH(L, x - m.w * s * .3), layerH(L, x), layerH(L, x + m.w * s * .3));
      g.save(); g.translate(x, H - hx + 3); g.scale(s, s); g.drawImage(sprTint(k, cTop), -m.px, -m.py, m.w, m.h); g.restore();
    }
  }
  if (arches) { g.globalCompositeOperation = 'destination-out';
    for (let k = 0; k < 2; k++) { const ax = 300 + k * 720, h = layerH(L, ax); if (h < L.amp * .5) continue; g.beginPath(); g.ellipse(ax, H - h * .2, 26, h * .38, 0, Math.PI, TAU); g.fill(); }
    g.globalCompositeOperation = 'source-over'; }
  C.key = key; C.cv = cv2; return cv2;
}
// Modelr skyline strips (back to front), tinted top->bottom with the biome haze ramp; procedural layers fill in when missing
// ---- sky + Modelr v2b skyline (one 6deg red hue; layers recede by saturation/value; bases dissolve into fog; sun bleeds into far layers) ----
const BG2 = {
  sky: [[0, '#2a1240'], [.28, '#4e1c5a'], [.50, '#9a3456'], [.68, '#dc5f48'], [.82, '#f69050'], [.92, '#ffb066'], [1, '#ffcf86']],
  dusk: [[0, '#0f0820'], [.28, '#24103e'], [.50, '#5a1d4c'], [.68, '#a2384a'], [.82, '#d0603f'], [.92, '#ea8448'], [1, '#f6a663']],
  fog: '#f7a594', fogDusk: '#b8607a',
  L: { haze: { top: '#c7867f', base: '#e4998c', yTop: 282, hold: .15, bloom: .45 }, far: { top: '#ad625a', base: '#d6877a', yTop: 264, hold: .20, bloom: .25 },
       mid: { top: '#80362e', base: '#b6685c', yTop: 176, hold: .25, bloom: .08 }, near: { top: '#4c1711', base: '#783c33', yTop: 182.5, hold: .35, bloom: 0 } },
};
const STRIPS = [
  { k: 'haze', fx: .10, f: .010, base: .585, depth: .10, amp: 90 },
  { k: 'far', fx: .25, f: .022, base: .625, depth: .30, amp: 108 },
  { k: 'mid', fx: .50, f: .040, base: .690, depth: .55, amp: 196 },
  { k: 'near', fx: .75, f: .070, base: .760, depth: .80, amp: 188 },
];
// tinted strip: the README formula mix(top, base, clamp((y - y_hold) / (372 - y_hold))) baked once per (layer, dusk step)
function stripCanvas(S, cTop, cBot) {
  const bg = SPR.bg[S.k], key = cTop + cBot; let c = bg.cache[key]; if (c) return c;
  if (Object.keys(bg.cache).length > 24) bg.cache = {};
  const D = BG2.L[S.k], yh = D.yTop + D.hold * (372 - D.yTop);
  c = document.createElement('canvas'); c.width = bg.img.width; c.height = bg.img.height; const g = c.getContext('2d');
  g.drawImage(bg.img, 0, 0); g.globalCompositeOperation = 'source-in';
  const sy = c.height / 400, gr = g.createLinearGradient(0, yh * sy, 0, 372 * sy); gr.addColorStop(0, cTop); gr.addColorStop(1, cBot);
  g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height); bg.cache[key] = c; return c;
}
let BLC = null, GLC = null; const BLK = {};
function skyGrad(stops, y0, y1) { const g = ctx.createLinearGradient(0, y0, 0, y1); for (const [t, c] of stops) g.addColorStop(t, c); return g; }
function drawSky() {
  const cam = G.cam, alt = -(cam.y + VH * .6) / B.pxPerM, bb = biomeBlend(alt); VIEW.bb = bb;
  const prog = clamp(-cam.y / B.pxPerM / B.summitM, 0, 1.4), dusk = Math.round(clamp(prog * 1.05, 0, 1) * 8) / 8; // quantised so tint caches stay small
  const useStrips = B.skyStrips && STRIPS.every(S => SPR.bg[S.k]);
  const oyOf = L => VH * L.base + Math.min(-cam.y * L.f * .55, VH * (.12 + L.depth * .3));
  const hazeOy = oyOf(STRIPS[0]), horizon = hazeOy - 20;
  // the sun sits low behind the haze ridge and sinks further as you climb
  VIEW.sunR = 70;
  const sunX = VW * .66 - clamp(cam.x * .0015, -40, 40), sunY = hazeOy - 62 + prog * 28;
  VIEW.sunX = sunX; VIEW.sunY = sunY;
  // sky: Modelr stops mapped t = y / horizon, blended toward a deeper dusk set with altitude
  const stops = BG2.sky.map(([t, c], i) => [t, mix(c, BG2.dusk[i][1], dusk)]);
  ctx.fillStyle = skyGrad(stops, 0, Math.max(200, horizon)); ctx.fillRect(0, 0, VW, VH);
  const s0 = stops[0][1], s3 = stops[5][1];
  // stars + a crescent moon; more of them, brighter, as dusk deepens near the summit
  const hz = clamp(horizon / VH, .3, .8), night = .25 + .75 * clamp((prog - .35) / .6, 0, 1);
  ctx.fillStyle = '#fff3e0'; for (let i = 0; i < 70; i++) { const x = hash(i, 1) * VW, y = wrap2(hash(i, 2) * VH * hz * .8 - cam.y * .004, 0, VH * hz * .8); ctx.globalAlpha = night * (.25 + .75 * Math.abs(Math.sin(G.t * 1.1 + i * 1.7))) * (1 - y / (VH * hz * .8)); const r = hash(i, 3) < .12 ? 2.2 : 1.2; ctx.fillRect(x - r / 2, y - r / 2, r, r); }
  ctx.globalAlpha = 1;
  { const mx = VW * .2, my = VH * .1, mr = 24; const mg = ctx.createRadialGradient(mx, my, 0, mx, my, mr * 4); mg.addColorStop(0, 'rgba(255,236,210,.2)'); mg.addColorStop(1, 'rgba(255,236,210,0)'); ctx.fillStyle = mg; ctx.fillRect(mx - mr * 4, my - mr * 4, mr * 8, mr * 8);
    ctx.save(); ctx.beginPath(); ctx.arc(mx, my, mr, 0, TAU); ctx.clip(); ctx.fillStyle = '#fff0d8'; ctx.fillRect(mx - mr, my - mr, mr * 2, mr * 2); ctx.fillStyle = s0; ctx.beginPath(); ctx.arc(mx + mr * .55, my - mr * .3, mr * .95, 0, TAU); ctx.fill(); ctx.restore(); }
  // sun glows (gaussian, y squashed x1.25): outer #ffb066 R405 a.35, inner #ffe39a R180 a.70; then the disc #fff4c8
  const gauss = (R, col, a) => { ctx.save(); ctx.translate(sunX, sunY); ctx.scale(1, 1 / 1.25); const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 1.8); for (let k = 0; k <= 6; k++) { const r = k / 6 * 1.8; g.addColorStop(k / 6, rgba(col, a * Math.exp(-r * r))); } ctx.fillStyle = g; ctx.fillRect(-R * 1.8, -R * 1.8, R * 3.6, R * 3.6); ctx.restore(); };
  if (!GLC) { // both glows baked once into a small canvas (smooth, so it scales up cleanly)
    GLC = document.createElement('canvas'); GLC.width = GLC.height = 256; const g = GLC.getContext('2d'), R0 = 405 * 1.8, s = 128 / R0;
    for (const [R, col, a] of [[405, '#ffb066', .35], [180, '#ffe39a', .70]]) { const gr = g.createRadialGradient(128, 128, 0, 128, 128, R * 1.8 * s); for (let k = 0; k <= 8; k++) { const r = k / 8 * 1.8; gr.addColorStop(k / 8, rgba(col, a * Math.exp(-r * r))); } g.fillStyle = gr; g.fillRect(0, 0, 256, 256); } }
  { const R0 = 405 * 1.8; ctx.drawImage(GLC, sunX - R0, sunY - R0 / 1.25, R0 * 2, R0 * 2 / 1.25); }
  ctx.fillStyle = '#fff4c8'; ctx.beginPath(); ctx.arc(sunX, sunY, VIEW.sunR, 0, TAU); ctx.fill();
  // a few high, thin clouds lit from below
  for (let i = 0; i < 5; i++) {
    const f = .015 + i * .008, w = 240 + hash(i, 5) * 260, h = 8 + hash(i, 6) * 10;
    const x = wrap2(hash(i, 3) * 1600 - cam.x * f + G.t * (4 + i * 2), -w, VW + w), y = wrap2(hash(i, 4) * 1400 - cam.y * f * 1.5, -60, horizon * .8);
    const cg = ctx.createLinearGradient(0, y - h, 0, y + h); cg.addColorStop(0, rgba(stops[2][1], .0)); cg.addColorStop(1, rgba(mix(s3, '#ffffff', .15), .45));
    ctx.fillStyle = cg; ctx.beginPath(); ctx.ellipse(x, y, w, h, 0, 0, TAU); ctx.fill();
  }
  const haze = bk(bb, 'haze'), sil = bk(bb, 'sil'), rim = bk(bb, 'rim');
  VIEW.lay = [];
  if (!useStrips) { // fallback: the old procedural layers
    LAYERS.forEach((L, li) => { const oy = VH * L.base + Math.min(-cam.y * L.f * .55, VH * (.12 + L.depth * .3)), off = ((cam.x * L.f) % RW + RW) % RW; VIEW.lay.push({ L, oy, off });
      const st = layerStrip(li, qcol(mix(haze, sil, L.depth)), qcol(mix(haze, sil, L.depth * .7)), rgba(rim, .2), false); ctx.drawImage(st, -off, oy - st.height + 1); ctx.drawImage(st, RW - off, oy - st.height + 1); ctx.fillStyle = qcol(mix(haze, sil, L.depth * .7)); ctx.fillRect(0, oy, VW, VH - oy); });
    return { haze, sil, rim };
  }
  const fog = mix(BG2.fog, BG2.fogDusk, dusk), dk = '#2a1426';
  STRIPS.forEach((S, ii) => {
    const D = BG2.L[S.k], oy = oyOf(S), Z = B.stripScale, PW = RW * Z, off = ((cam.x * S.fx) % PW + PW) % PW;
    const L = { T: SPR.bg[S.k].T, f: S.f, base: S.base, depth: S.depth, amp: S.amp * Z, kind: 'strip', s: Z };
    VIEW.lay.push({ L, oy, off });
    if (oy - S.amp * Z > VH) return;
    const cTop = qcol(mix(D.top, dk, dusk * .45)), cBot = qcol(mix(mix(D.base, fog, .15), dk, dusk * .35));
    const st = stripCanvas(S, cTop, cBot);
    // sun bleed onto this layer's own pixels: mix toward #ffe39a by k*exp(-(r/330)^2), masked by the strip alpha (scratch canvas)
    const k = D.bloom * (1 - dusk * .5);
    if (k > .1 && Math.abs(sunY - (oy - 60)) < 500) {
      const w = Math.ceil(VW * SC), h = Math.ceil(400 * Z * SC), sy0 = (sunY - (oy - 372 * Z)) * 1.25, key = Math.round(off) + '|' + Math.round(sy0) + '|' + Math.round(sunX) + '|' + k.toFixed(2) + cTop + cBot;
      let E = BLK[S.k]; if (!E || E.c.width !== w || E.c.height !== h) { E = BLK[S.k] = { c: document.createElement('canvas'), key: '' }; E.c.width = w; E.c.height = h; }
      const BLC = E.c;
      if (E.key !== key) { E.key = key;
      const g = BLC.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'copy'; g.drawImage(st, -off * SC, 0, PW * SC, h); g.globalCompositeOperation = 'source-over'; g.drawImage(st, (PW - off) * SC, 0, PW * SC, h);
      g.globalCompositeOperation = 'source-atop'; g.setTransform(SC, 0, 0, SC / 1.25, 0, 0);
      const sy = (sunY - (oy - 372 * Z)) * 1.25, gr = g.createRadialGradient(sunX, sy, 0, sunX, sy, 330 * 1.8); for (let q = 0; q <= 6; q++) { const r = q / 6 * 1.8; gr.addColorStop(q / 6, rgba('#ffe39a', k * Math.exp(-r * r))); }
      g.fillStyle = gr; g.fillRect(0, 0, VW, 400 * Z * 1.25); }
      ctx.drawImage(BLC, 0, oy - 372 * Z, VW, 400 * Z);
    } else { ctx.drawImage(st, -off, oy - 372 * Z, PW, 400 * Z); ctx.drawImage(st, PW - off, oy - 372 * Z, PW, 400 * Z); }
    // fill only down to the next layer's baseline (it covers everything below itself)
    const nx = STRIPS[ii + 1], noy = nx ? oyOf(nx) : VH + 2;
    ctx.fillStyle = cBot; ctx.fillRect(0, oy + 26 * Z, VW, Math.max(0, Math.min(VH, noy + 2) - oy - 26 * Z));
    // fog shelf: each layer's feet dissolve into the warm haze before the next
    const hg = ctx.createLinearGradient(0, oy - L.amp * .3, 0, oy + 6); hg.addColorStop(0, rgba(fog, 0)); hg.addColorStop(1, rgba(fog, .12 * (1 - S.depth * .6)));
    ctx.fillStyle = hg; ctx.fillRect(0, oy - L.amp * .3, VW, L.amp * .3 + 6);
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
    for (const l of S.lay) { const z = l.L.s || 1, u = (((sx + l.off) / z) % RW + RW) % RW; if (sy > l.oy - layerH(l.L, u) * z) { hit = true; break; } }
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
  if (tall && r.roll) { // M9 rolling ground: one smooth hill line across touching segments
    const pv = r.rollPrev, nx = r.rollNext, yL = pv ? (pv.y + r.y) / 2 : r.y, yR = nx ? (nx.y + r.y) / 2 : r.y, yb = Math.max(r.y, yL, yR) + 2, ys = Math.max(yb, top);
    ctx.fillStyle = TG; ctx.fillRect(r.x - .5, ys, r.w + 1, y1 - ys);
    ctx.beginPath(); ctx.moveTo(r.x - .5, yL); ctx.quadraticCurveTo(r.x + r.w / 2, r.y * 2 - (yL + yR) / 2, r.x + r.w + .5, yR); ctx.lineTo(r.x + r.w + .5, yb + 1); ctx.lineTo(r.x - .5, yb + 1); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,170,110,.05)'; for (let k = 1; k * 70 + r.y < y1 && k < 30; k++) if (r.y + 36 + k * 70 > ys) ctx.fillRect(r.x, r.y + 36 + k * 70, r.w, 3);
    ctx.strokeStyle = P.rim; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(r.x - .5, yL); ctx.quadraticCurveTo(r.x + r.w / 2, r.y * 2 - (yL + yR) / 2, r.x + r.w + .5, yR); ctx.stroke();
    if (!pv) { ctx.fillStyle = TG; for (let k = 1; k < 30; k++) { const yy = r.y + k * 52; if (yy > y1) break; const a1 = hash(r.id * 7, k); if (a1 > .4) ctx.fillRect(r.x - 4 - a1 * 7, yy, 6 + a1 * 7, 16 + a1 * 22); } }
    ctx.restore(); return;
  }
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
    if (hasSpr('pricklypear')) { // Modelr's prickly pear: its bounce line (y -86, x +-44) sits on the rect top
      const sc = r.w / 88, b = r.boing || 0, sy = sc * (1 - Math.sin(G.t * 40) * b * .12), cx = r.x + r.w / 2, by = r.y + 86 * sc;
      if (hasSpr('rock_small_d')) { spr('rock_small_d', cx + r.side * 30 + 1.5, by + 6 - 1.5, 0, 1, 1, qcol(P.rim)); spr('rock_small_d', cx + r.side * 30, by + 6, 0, 1, 1, qcol(P.sil)); }
      const alt = hasSpr('pricklypear_b') && hash(r.id, 77) < .5, k = alt ? 'pricklypear_b' : 'pricklypear', sc2 = alt ? r.w / 80 : sc, by2 = alt ? r.y + 116 * sc2 : by, ox2 = alt ? -15 * sc2 : 0;
      ctx.save(); ctx.translate(cx + ox2, by2); ctx.scale(1, 1 - Math.sin(G.t * 40) * b * .12); spr(k, 1.5, -1.5, 0, sc2, sc2, qcol(P.rim)); spr(k, 0, 0, 0, sc2, sc2, qcol(P.sil)); ctx.restore();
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
  // a weathered wooden marker: one leaning post, a split plank, the name cut into it. No subtitle.
  silh(c => { ctx.fillStyle = c; ctx.save(); ctx.translate(-150, y); ctx.rotate(-.04); ctx.fillRect(-9, -330, 18, 330); ctx.restore();
    ctx.save(); ctx.translate(-140, y - 262); ctx.rotate(-.05); ctx.beginPath(); ctx.moveTo(-190, -34); ctx.lineTo(176, -40); ctx.lineTo(196, -6); ctx.lineTo(182, 34); ctx.lineTo(-184, 38); ctx.lineTo(-198, 4); ctx.closePath(); ctx.fill(); ctx.restore(); }, P);
  ctx.save(); ctx.translate(-140, y - 262); ctx.rotate(-.05);
  ctx.strokeStyle = 'rgba(255,200,150,.1)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-170, -14); ctx.lineTo(160, -18); ctx.moveTo(-160, 22); ctx.lineTo(150, 18); ctx.stroke(); // grain
  carve('POGO PANIC', 0, 2, 38, 'center', .95);
  ctx.restore();
  // a small stone further on: how high, and your best
  const lines = [B.summitM + ' M']; if (G.best > 0) lines.push('BEST ' + G.best);
  tablet(300, y - 6, 120, lines.length > 1 ? 74 : 54, lines, 15, 0, P);
  saguaro(-560, y, 150, P); saguaro(-760, y, 110, P); scrub(-650, y, 1.2, P); scrub(-420, y, .9, P);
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
  if (c.prop === 'pitons') { piton(px - 30, y - 60, 1.3, -1, P); piton(px + 10, y - 110, 1.3, 1, P); silh(col => { ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(px, y - 2, 46, 40, 0, Math.PI, TAU); ctx.fill(); }, P); }
  else if (c.prop === 'scarf') { // a faded strip tied to a weathered post: the same weave as yours
    silh(col => { ctx.fillStyle = col; ctx.save(); ctx.translate(px, y); ctx.rotate(.08); ctx.fillRect(-3, -130, 6, 130); ctx.restore(); }, P);
    ctx.save(); ctx.translate(px + 8, y - 122); ctx.globalAlpha = .8; for (let i = 1; i < 8; i++) { const a = Math.sin(G.t * 2.4 - i * .7) * .22 + .25, k = 'scarf' + i; if (hasSpr(k)) spr(k, (i - 1) * 12.5, (i - 1) * 4 + Math.sin(G.t * 2.4 - i * .7) * 3 * i / 7, a, .9, .9, '#8f5149'); } ctx.restore();
  } else { // a walking staff leaning on a stone, wrapped where a hand held it
    silh(col => { ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(px + 14, y - 2, 40, 30, 0, Math.PI, TAU); ctx.fill(); ctx.save(); ctx.translate(px - 8, y); ctx.rotate(.22); ctx.fillRect(-3.5, -170, 7, 170); ctx.fillRect(-5.5, -120, 11, 26); ctx.beginPath(); ctx.arc(0, -172, 6, 0, TAU); ctx.fill(); ctx.restore(); }, P); }
  const g = G.noteGlow && G.noteGlow.r === r ? Math.max(0, 1 - G.noteGlow.t / 4) : 0;
  tablet(r.x + r.w / 2 + 20, y - 150, 220, 70, [c.name, ...c.lines], 16, g, P);
}
function drawSummit(r, P) {
  const cx = r.x + r.w / 2 + 60, y = r.y, kx = r.cairnX != null ? r.cairnX : cx - 120, ks = r.cairnS || 1.15;
  if (G.summitDone) { // light swells around the cairn
    const L = clamp(G.summitT / 2, 0, 1) * (G.summitT < 10 ? 1 : Math.max(.35, 1 - (G.summitT - 10) / 6));
    const g = ctx.createRadialGradient(kx, y - 120, 0, kx, y - 120, 420); g.addColorStop(0, 'rgba(255,214,150,' + (.38 * L).toFixed(3) + ')'); g.addColorStop(1, 'rgba(255,170,110,0)');
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.fillRect(kx - 420, y - 540, 840, 560); ctx.globalCompositeOperation = 'source-over';
  }
  if (!dadCairn(kx, y, ks, P)) cairn(kx, y, 1.6, P);
  if (G.summitDone) {
    // the stone you carried, settling on top
    const t = clamp((G.summitT - .5) / .6, 0, 1), sy = lerp(y - 230 * ks, y - 112 * ks, t * t);
    if (G.summitT > .5) silh(c => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(kx + 4, sy - 7, 15, 9, -.1, 0, TAU); ctx.fill(); }, P);
    if (t >= 1 && !r.stoneDown) { r.stoneDown = true; AU.land('rock', .4); puff(kx, y - 112 * ks, 5, '#e0b07a', 60); }
    // your scarf, tied beside the faded one: vivid, catching the wind
    const u = clamp((G.summitT - 1.4) / 1, 0, 1);
    if (u > 0) { ctx.save(); ctx.translate(kx + 30 * ks, y - 128 * ks); ctx.globalAlpha = u; for (let i = 1; i < 8; i++) { const a = Math.sin(G.t * 3 - i * .7) * .25 + .15, k = 'scarf' + i; if (hasSpr(k)) spr(k, (i - 1) * 12.5 * u, (i - 1) * 3 + Math.sin(G.t * 3 - i * .7) * 4 * i / 7, a, 1, 1, '#b33a35'); } ctx.restore(); }
  } else carve('SUMMIT', cx, y + 40, 18, 'center', .6);
}
// ---- traces of an older climb (never explained): pitons with frayed rope, worn handholds, a snagged scarf ----
function piton(x, y, s, side, P) {
  ctx.save(); ctx.translate(x, y); ctx.scale(side * s, s);
  silh(c => { ctx.fillStyle = c; ctx.strokeStyle = c; ctx.lineWidth = 2.5; ctx.fillRect(-2, -2.5, 14, 5); ctx.beginPath(); ctx.arc(15, 0, 5, 0, TAU); ctx.stroke();
    ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(17, 4); ctx.quadraticCurveTo(22 + Math.sin(G.t * 1.7 + x) * 3, 22, 18 + Math.sin(G.t * 2.1 + x) * 5, 40); ctx.stroke();
    ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(18 + Math.sin(G.t * 2.1 + x) * 5, 40); ctx.lineTo(15 + Math.sin(G.t * 2.4 + x) * 6, 47); ctx.moveTo(18 + Math.sin(G.t * 2.1 + x) * 5, 40); ctx.lineTo(21 + Math.sin(G.t * 2 + x) * 6, 46); ctx.stroke(); }, P);
  ctx.restore();
}
function handholds(x, y, n, P) { for (let i = 0; i < n; i++) { const yy = y + i * 46, xx = x + (i % 2 ? 9 : -9); ctx.fillStyle = 'rgba(8,2,6,.6)'; ctx.beginPath(); ctx.ellipse(xx, yy, 7, 3.5, 0, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(255,190,140,.14)'; ctx.fillRect(xx - 6, yy + 3, 12, 1.5); } }
function relics(r, P) {
  if (r.kind === 'start') return; const h = hash(Math.round(r.x), 77);
  if ((r.kind === 'pillar' || r.kind === 'cliff') && r.w > 90 && h < .38) { const L = h < .19, x = L ? r.x : r.x + r.w; piton(x, r.y + 70 + h * 300, 1, L ? -1 : 1, P); if (h < .1) piton(x, r.y + 240 + h * 300, 1, L ? -1 : 1, P); }
  if (r.chim && h > .5) handholds(r.x + (h > .75 ? 14 : r.w - 14), r.y + 40, 4, P);
  if (r.scarf) { const x = r.x + r.w - 6, y = r.y + 30; piton(x, y, 1, 1, P);
    ctx.save(); ctx.translate(x + 15, y + 3); ctx.globalAlpha = .75; for (let i = 1; i < 8; i++) { const a = Math.sin(G.t * 2.2 - i * .7) * .2 + 1.1, k = 'scarf' + i; if (hasSpr(k)) spr(k, 0, (i - 1) * 12, a, .9, .9, '#8a4a42'); } ctx.restore(); }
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
  if (r.note) { const g = G.noteGlow && G.noteGlow.r === r ? Math.max(0, 1 - G.noteGlow.t / 5) : 0, cx = r.x + r.w / 2, cy = r.y + 46;
    if (g > 0) { const gg = ctx.createRadialGradient(cx, cy, 0, cx, cy, 120); gg.addColorStop(0, 'rgba(255,190,120,' + (g * .35).toFixed(3) + ')'); gg.addColorStop(1, 'rgba(255,150,90,0)'); ctx.fillStyle = gg; ctx.fillRect(cx - 130, cy - 70, 260, 140); }
    carve(r.note.lines[0], cx, cy, 17, 'center', .55 + g * .4); if (!hasSpr('marker_sign')) cairn(r.x + 16, r.y, .6, P); }
  relics(r, P);
}
// ---- hazards / pickups ----
const GLOW = 'rgba(255,140,70,.6)';
function drawProps(P, x0, x1, top, bot) {
  const rc = qcol(P.rim), sc2 = qcol(P.sil);
  for (const p of G.props) {
    if (p.x < x0 - 260 || p.x > x1 + 260 || p.y < top - 40 || p.y > bot + 400 || (p.on && !p.on.active)) continue;
    if (!hasSpr(p.k)) { if (p.kind === 'saguaro') saguaro(p.x, p.y, 300 * p.sc, P); continue; }
    if (p.kind === 'saguaro') { const g = ctx.createRadialGradient(p.x, p.y - 150 * p.sc, 0, p.x, p.y - 150 * p.sc, 170 * p.sc); g.addColorStop(0, 'rgba(255,120,70,.16)'); g.addColorStop(1, 'rgba(255,120,70,0)'); ctx.fillStyle = g; ctx.fillRect(p.x - 170 * p.sc, p.y - 320 * p.sc, 340 * p.sc, 340 * p.sc); }
    spr(p.k, p.x + 1.8, p.y - 1.8, 0, p.sc * (p.fx || 1), p.sc, rc); spr(p.k, p.x, p.y + .5, 0, p.sc * (p.fx || 1), p.sc, sc2);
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
  if (R.state === 'air' && R.dive > .08) { // dive streaks trailing upward
    ctx.save(); ctx.globalAlpha = .35 * R.dive; ctx.strokeStyle = '#ffe9cc'; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.beginPath();
    for (let i = 0; i < 5; i++) { const ox = (i - 2) * 14 + Math.sin(i * 7.1) * 5, ph = (G.t * 3.2 + i * .37) % 1, y0 = R.p.y - 70 - ph * 90; ctx.moveTo(R.p.x + ox, y0); ctx.lineTo(R.p.x + ox, y0 - 26 - R.dive * 20); }
    ctx.stroke(); ctx.restore(); }
  const useSpr = hasSpr('r_idle0'), face = riderFace(), rimC = qcol(P.rim);
  const sdx = VIEW.sunX - (R.p.x - G.cam.x), sdy = VIEW.sunY - (R.p.y - 40 - G.cam.y), sdl = Math.hypot(sdx, sdy) || 1, rox = sdx / sdl * 1.7, roy = sdy / sdl * 1.7;
  if (useSpr && R.state === 'dead' && R.rag) { if (SCARF.pts) { drawScarf(rimC, rox, roy); drawScarf(PAL.sil2); } drawRiderHurt(R.rag, face, rimC, rox, roy); drawRiderHurt(R.rag, face, PAL.sil2); return; }
  if (R.state === 'dead' && R.rag) { const g = R.rag;
    drawRider(g.stick.x + 2.5, g.stick.y - 2, g.stick.th, 0, 0, 'stick', P.rim); drawRider(g.body.x + 2.5, g.body.y - 2, g.body.th, 0, 0, 'body', P.rim);
    drawRider(g.stick.x, g.stick.y, g.stick.th, 0, 0, 'stick', PAL.sil2); drawRider(g.body.x, g.body.y, g.body.th, 0, 0, 'body', PAL.sil2, true); return; }
  // warm backlight so the silhouette reads against dark rock
  const hl = ctx.createRadialGradient(R.p.x, R.p.y - 30, 0, R.p.x, R.p.y - 30, 95); hl.addColorStop(0, rgba(P.rim, .28)); hl.addColorStop(1, rgba(P.rim, 0)); ctx.fillStyle = hl; ctx.fillRect(R.p.x - 95, R.p.y - 125, 190, 190);
  if (R.super) { const g = ctx.createRadialGradient(R.p.x, R.p.y - 20, 0, R.p.x, R.p.y - 20, 80); g.addColorStop(0, 'rgba(150,255,255,.45)'); g.addColorStop(1, 'rgba(80,200,255,0)'); ctx.fillStyle = g; ctx.fillRect(R.p.x - 80, R.p.y - 100, 160, 160); }
  if (useSpr) { const an = riderAnim(); if (B.scarfPhys && SCARF.pts) { drawScarf(rimC, rox, roy); drawScarf(PAL.sil2); } drawRiderSprite(R.p.x + rox, R.p.y + roy, R.th, an, face, rimC); drawRiderSprite(R.p.x, R.p.y, R.th, an, face, PAL.sil2); return; }
  // the long wrap: verlet scarf chain
  if (B.scarfPhys && SCARF.pts) { drawScarf(P.rim, 2.5, -2); drawScarf(PAL.sil2); }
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
  const Z = G.zoom || 1; ctx.save(); ctx.translate(VW / 2, VH * .58); ctx.scale(Z, Z); ctx.translate(-VW / 2, -VH * .58); ctx.translate(-cam.x + sx, -cam.y + sy);
  TG = ctx.createLinearGradient(0, cam.y, 0, cam.y + VH); TG.addColorStop(0, mix(bk(VIEW.bb, 'sil'), P.haze, .08)); TG.addColorStop(1, PAL.sil2);
  const mx = (1 / Z - 1) * VW / 2 + 80, my = (1 / Z - 1) * VH * .58 + 80, x0 = cam.x - mx, x1 = cam.x + VW + mx, top = cam.y - my, bot = cam.y + VH + my * 1.3;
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
  drawJumpBar();
  if (R.wall && R.wallPress && I.down && G.mode !== 'dead') drawWallArrow();
  drawGhost(P); drawSmear(); drawFlow();
  drawRiderFull(P);
  for (const p of G.parts) {
    const a = clamp(p.life / p.max, 0, 1);
    if (p.t === 'smoke') continue;
    if (p.t === 'mote') { const m = Math.min(1, (p.max - p.life) * 2) * a; ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,220,160,' + (m * .5).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(p.x, p.y, p.s * 2.2, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(255,245,215,' + (m * .9).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(p.x, p.y, p.s * .7, 0, TAU); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; continue; }
    if (p.t === 'dust') { ctx.fillStyle = 'rgba(214,150,104,' + a * .7 + ')'; ctx.beginPath(); ctx.arc(p.x, p.y, p.s * (1.6 - a * .6), 0, TAU); ctx.fill(); }
    else if (p.t === 'star') drawStar(p.x, p.y, p.s, p.col, a);
    else if (p.t === 'confetti' || p.t === 'feather') { ctx.save(); ctx.globalAlpha = a; ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.t === 'feather' ? PAL.sil : p.col; ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); ctx.restore(); }
    else { ctx.fillStyle = p.col; ctx.globalAlpha = a; ctx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s); ctx.globalAlpha = 1; }
  }
  if (G.mode !== 'start' || G.storm.x > x0 - 800) drawStorm();
  for (const t of G.texts) { const a = clamp(t.life / t.max * 2.5, 0, 1); const pop = 1; ctx.globalAlpha = a; const hw = Math.min(VW / 2 - 10, t.text.length * t.size * .28 + 20); text(t.text, clamp(t.x, cam.x + hw, cam.x + VW - hw), t.y, t.size * pop, t.col === '#fff' || t.col === '#ffffff' ? 'warm' : t.col); ctx.globalAlpha = 1; }
  const hx = R.p.x - (R.dir > 0 ? 190 : -190);
  drawHint('charge', hx, (R.state === 'ground' ? R.p.y : R.tip.y - 84) - 60, 'HOLD  \u00b7  LET GO WHEN THE BAR IS HIGH', 'hold');
  if (G.hintA.peak > .01) { ctx.globalAlpha = G.hintA.peak; text('LET GO IN THE GOLD = PEAK JUMP', hintX('LET GO IN THE GOLD = PEAK JUMP', 24), R.p.y - 260, 24, 'warm'); ctx.globalAlpha = 1; }
  drawHint('lean', R.p.x, R.p.y + 140, 'SLIDE SIDEWAYS WHILE HOLDING = FARTHER', 'side');
  if (G.hintA.kick > .01) { ctx.globalAlpha = G.hintA.kick; text('BOUNCE OFF A WALL TO TURN BACK', hintX('BOUNCE OFF A WALL TO TURN BACK', 26), R.p.y + 150, 26, 'warm'); ctx.globalAlpha = 1; }
  ctx.restore();
  drawMotes(P); drawGust();
  if (G.stormNear > 0 && G.mode !== 'start') {
    const sxs = G.storm.x - cam.x, sys = G.storm.y - cam.y;
    const off = sxs < -100 || sxs > VW + 100 || sys < -100 || sys > VH + 100;
    if (off && G.mode === 'play' && G.stormNear > .2) { const ax = clamp(sxs, 40, VW - 40), ay = clamp(sys, 220, VH - 60); ctx.globalAlpha = Math.min(1, G.stormNear * 1.6) * (.6 + .4 * Math.sin(G.t * 10)); text('SANDSTORM', ax + (ax < VW / 2 ? 90 : -90), ay, 28, 'hot', PAL.outline, 7); ctx.globalAlpha = 1; }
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
  if (G.biomeToast > 0) { ctx.globalAlpha = clamp(G.biomeToast, 0, 1); htext(BIOMES[bnow].name, VW / 2, 200, 30, 1, 'center'); ctx.globalAlpha = 1; }
  // summit: one word, spaced wide, then time and score small. No confetti.
  if (G.summitDone && G.summitT > 1 && G.summitT < 9 && G.mode === 'play') {
    const a = clamp(Math.min((G.summitT - 1) / 1.2, (9 - G.summitT) / 1.5), 0, 1);
    ctx.globalAlpha = a;
    const lg = ctx.createLinearGradient(VW / 2 - 200, 0, VW / 2 + 200, 0); lg.addColorStop(0, 'rgba(255,230,190,0)'); lg.addColorStop(.5, 'rgba(255,230,190,.6)'); lg.addColorStop(1, 'rgba(255,230,190,0)');
    htext('S U M M I T', VW / 2, 330, 52, 1, 'center', '#fff3dc');
    ctx.fillStyle = lg; ctx.fillRect(VW / 2 - 200, 372, 400, 1.5);
    htext(G.summitMsg || '', VW / 2, 404, 22, .85, 'center', '#f2d6b4');
    ctx.globalAlpha = 1;
  }
  // a carved line, read once: small, centred high, fades. No box, never blocks.
  if (G.noteGlow && G.mode === 'play' && !(G.summitDone && G.summitT < 9)) {
    const r = G.noteGlow.r, t = G.noteGlow.t, lines = r.note ? r.note.lines : r.camp != null ? CAMPS[r.camp].lines : null;
    if (lines) {
      const a = clamp(Math.min(t / .8, (5 - t) / 1.2), 0, 1) * .9;
      lines.forEach((l, i) => ltext(l, VW / 2, 270 + i * 34 - (1 - a) * 6, 30, a));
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
    const dg = ctx.createLinearGradient(0, y - 260, 0, y + 360); dg.addColorStop(0, 'rgba(20,8,20,0)'); dg.addColorStop(.3, 'rgba(20,8,20,.62)'); dg.addColorStop(.7, 'rgba(20,8,20,.62)'); dg.addColorStop(1, 'rgba(20,8,20,0)'); ctx.fillStyle = dg; ctx.fillRect(0, y - 260, VW, 620);
    const why = { storm: 'TAKEN BY THE SANDSTORM', fell: 'THE MOUNTAIN LET YOU GO', rock: 'STRUCK BY FALLING STONE', cactus: 'CAUGHT ON THE THORNS', bonk: 'THE STONE DID NOT GIVE' }[G.why] || 'FALLEN';
    htext(why, VW / 2, y - 120, 26, .9, 'center', '#f2d6b4');
    htext(Math.floor(G.maxH) + ' M', VW / 2, y - 10, 84, 1, 'center', '#fff3dc');
    htext(G.score + '', VW / 2, y + 70, 26, .75, 'center', '#e8c9a0');
    if (G.newBest) htext('A NEW HEIGHT', VW / 2, y + 120, 24, 1, 'center', '#ffd9a0');
    const p = .5 + .5 * Math.sin(G.t * 2.5);
    htext('TAP TO RISE AGAIN', VW / 2, y + 220, 26, .6 + .4 * p, 'center', '#fff1dc');
    ltext(G.campReached > 0 ? 'from ' + CAMPS[G.campReached - 1].name : 'from the trailhead', VW / 2, y + 262, 26, .8);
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
      f+=mix(sunCol,vec3(.75,.8,1.),.35)*exp(-abs(p.y-s.y)*140.)*exp(-abs(p.x-s.x)*1.6)*.8;f+=sunCol*exp(-abs(p.y-s.y)*40.)*exp(-abs(p.x-s.x)*3.)*.18;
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
      if(useBloom>.5){col+=texture2D(bl,u).rgb*bloomAmt;
        vec3 an=vec3(0.);for(int k=1;k<=3;k++){float o=float(k)*.055;an+=(texture2D(bl,u+vec2(o,0.)).rgb+texture2D(bl,u-vec2(o,0.)).rgb)*(1.-float(k)/4.);}
        col+=an*vec3(.85,.8,1.)*.12*bloomAmt;} // anamorphic streaks on every highlight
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
      // drop order: god rays -> scene resolution -> shimmer/bloom size -> composite only
      if (P.tier === 2 && DPRCAP > 1 && (window.devicePixelRatio || 1) > 1) { DPRCAP = 1; resize(); }
      else if (P.tier > 0) P.setTier(P.tier - 1);
      P.cool = 2.5; P.fEma = 1 / 60;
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
  if (G.hitStop > 0) { G.hitStop -= dt; } else { acc += dt * (G.slowT > 0 ? B.apexSlowScale : 1); while (acc >= DT) { step(DT); acc -= DT; } }
  render();
  POST.tick(dt);
  requestAnimationFrame(frame);
}
ghostLoad();
G.seedArg = Q.has('seed') ? +Q.get('seed') : undefined;
reset(G.seedArg, Q.has('camp') ? +Q.get('camp') : 0);
// ---------- test / debug API ----------
window.PP = {
  G, R, I, B, reset, render, step, pathPos, POST, VIEW, birdPos, placeSaguaro, placeBoulder, placeCairn, placeMarker, placeSolid, placeCapsCactus, capHit, SPR, SCARF,
  run(sec) { const n = Math.max(1, Math.round(sec / DT)); for (let i = 0; i < n; i++) { if (G.hitStop > 0) { G.hitStop -= DT; } else step(DT); if (PP.hook) PP.hook(); } },
  press(x, y) { pressAt(x, y); }, move: moveTo, release: releaseAt,
  tip: tipPos, head: headPos, solids, launch, dir, dxForLean, dxForSpin, routeFace, pickFace, ensureLevel, leanAt, holdForLean, wallSwipeVel, launchVel, barAt, spinFromDx, leanFromDx,
  setAir(o) { R.state = 'air'; Object.assign(R.p, o.p || {}); Object.assign(R.v, o.v || {}); if (o.th != null) R.th = o.th; R.om = o.om || 0; R.rot = 0; R.airT = 0; R.kicks = 0; R.kickCd = 0; R.takeoff = null; G.mode = 'play'; },
  addRect(r) { return addRect(Object.assign({ kind: 'ledge' }, r)); },
  platforms() { return G.rects.filter(r => r.active).map(r => ({ x: r.x, y: r.y, w: r.w, h: r.h, n: r.n, pi: r.pi, kind: r.kind, active: r.active, bouncy: !!r.bouncy, camp: r.camp, summit: !!r.summit })); },
};
if (!TEST) { document.fonts && Promise.all([document.fonts.load('40px Cinzel'), document.fonts.load('italic 30px Cormorant')]).finally(() => requestAnimationFrame(frame)); }
else { document.fonts && Promise.all([document.fonts.load('40px Cinzel'), document.fonts.load('italic 30px Cormorant')]); }

})();
