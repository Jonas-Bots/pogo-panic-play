// BUILT FILE: edit game/src/*.js then run tools/build.py
// POGO PANIC - one-button pogo climber. Vanilla canvas, no deps.
(() => {
'use strict';
const B = window.BAL;
const TAU = Math.PI * 2;
const cv = document.getElementById('c');
const ctx = cv.getContext('2d');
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
  cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr);
  SC = cv.width / VW;
}
addEventListener('resize', resize);
resize();


// ---------- palette / biomes / story ----------
const PAL = { outline: '#2b2d5c', lit: '#ffe38a', wood: '#a86b3c', wood2: '#7a4a26', carve: '#fff1d0' };
const BIOMES = [
  { name: 'FOOTHILL FOREST', rock: '#a07656', rock2: '#7c5940', cap: '#72c74c', cap2: '#4f9c36', skyT: '#5fb4ff', skyB: '#dff6ff', r1: '#8fc2e8', r2: '#6aa0cf', r3: '#4f8a6a' },
  { name: 'ROCKY CRAGS', rock: '#948e9c', rock2: '#706a7a', cap: '#d8b97e', cap2: '#ab8c57', skyT: '#ff9568', skyB: '#ffe3ba', r1: '#e0b0a8', r2: '#b88a96', r3: '#8a6c7c' },
  { name: 'SNOWFIELDS', rock: '#8296bb', rock2: '#63779d', cap: '#ffffff', cap2: '#d3e3fb', skyT: '#74a2df', skyB: '#f0f7ff', r1: '#c6d6ee', r2: '#9fb5da', r3: '#7d95c2' },
  { name: 'BEYOND THE SUMMIT', rock: '#615e93', rock2: '#48457b', cap: '#eef3ff', cap2: '#c9d3f5', skyT: '#1b1b55', skyB: '#8c6fcb', r1: '#5a4f9e', r2: '#463e86', r3: '#352f6e' },
];
const biomeAt = alt => alt < B.biomeAlt[0] ? 0 : alt < B.biomeAlt[1] ? 1 : alt < B.summitM ? 2 : 3;
const TRAIL_NOTE = ["You'll climb this one", 'day, kiddo.  - Dad'];
const NOTES = [
  { alt: 25, lines: ['Bend your knees.', 'Trust the spring. - Dad'] },
  { alt: 90, lines: ["Don't look down.", 'Look up. - Dad'] },
  { alt: 152, lines: ['Cold up here, kiddo.', 'Keep bouncing. - Dad'] },
  { alt: 218, lines: ['See that flagpole?', "It's yours. - Dad"] },
];
const CAMPS = [
  { name: 'CAMP 1', lines: ['My old pogo gave out', "here. Yours won't. - Dad"], prop: 'oldpogo' },
  { name: 'CAMP 2', lines: ['You and me.', 'Year one. - Dad'], prop: 'photo' },
  { name: 'CAMP 3', lines: ['I always knew you would', 'go further than me. - Dad'], prop: 'carving' },
];

// ---------- state ----------
const G = { t: 0, mode: 'start', rects: [], coins: [], parts: [], texts: [], path: [], pathS: [], birds: [], pickups: [],
  cam: { x: -360, y: 0, shake: 0 }, storm: { s: -2000, x: -2000, y: 0, sp: 0 }, stormT: 0, stormNear: 0,
  score: 0, trick: 0, maxH: 0, combo: 1, best: store.get('best', 0), bestScore: store.get('bestScore', 0), summits: store.get('summits', 0),
  hitStop: 0, deadT: 0, why: '', seed: 1, coinsGot: 0, runs: 0, events: [], flash: 0,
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
    const w = Math.max(B.pillarWMin - 20, rr(B.pillarWMin, B.pillarWMax) - d * 60);
    const x = a.x + a.w + gap, y = a.y + dy;
    const r = addRect({ x, y, w, h: B.pillarH, kind: 'pillar' });
    pathAdd(r);
    // overhang over the gap: a head-bonk risk when you jump too high
    if (i > 0 && dy >= -60 && rng() < B.overhangChance * (.6 + d)) { const ow = rr(130, 190); addRect({ x: a.x + a.w + gap / 2 - ow / 2, y: Math.min(a.y, y) - rr(340, 380) - 44, w: ow, h: 44, kind: 'overhang' }); }
    // bouncy pad down in the gap: a springy branch (forest/crags) or a snow drift (snow+) - saves short jumps
    if (gap > 120) {
      if (bi < 2 && rng() < B.branchChance) addRect({ x: x - 92, y: y + rr(120, 230), w: 92, h: 16, kind: 'branch', bouncy: true, side: -1 });
      else if (bi >= 2 && rng() < B.driftChance) addRect({ x: a.x + a.w + 8, y: Math.max(a.y, y) + rr(160, 260), w: gap - 16, h: 40, kind: 'drift', bouncy: true });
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
  G.rects = []; G.coins = []; G.parts = []; G.texts = []; G.events = []; G.path = []; G.pathS = [0]; G.birds = []; G.pickups = [];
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
function ev(e) { G.events.push(Object.assign({ t: +G.t.toFixed(3) }, e)); if (G.events.length > 400) G.events.shift(); }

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
  if (a > (r.kind === 'drift' ? B.driftOk : B.okAngle)) { die('wipeout', r); return; }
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
  else { label = 'OK'; col = '#bfe9ff'; pts += B.okPts; }
  const tricks = [];
  if (flips > 0) { const front = (R.rot > 0) === (R.v.x >= 0 || R.lastVX >= 0); tricks.push((flips > 1 ? flips + 'x ' : '') + (front ? 'FRONTFLIP' : 'BACKFLIP')); pts += flips * B.flipPts * (flips > 1 ? 1.5 : 1); G.hints.spin = true; }
  if (R.kicks > 0) { tricks.push(R.kicks > 1 ? R.kicks + 'x WALL KICK' : 'WALL KICK'); pts += B.kickPts * R.kicks * (R.kicks + 1) / 2; }
  if (R.airT > 1.1) { pts += Math.round((R.airT - 1) * B.airPts); }
  if (R.timingPerfect) { tricks.push('REBOUND'); pts += B.reboundPts; }
  const mult = perfect ? G.combo : 1;
  if (perfect) G.combo = Math.min(B.comboMax, G.combo + 1); else G.combo = 1;
  pts = Math.round(pts * mult);
  G.trick += pts;
  float(tip.x, r.y - 150, label, col, perfect ? 58 : 44);
  let yy = r.y - 98;
  for (const t of tricks) { float(tip.x, yy, t, '#ffffff', 34, 1.3); yy += 36; }
  float(tip.x, yy + 4, '+' + pts + (mult > 1 ? '  x' + mult : ''), '#9dffb0', 32, 1.2);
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
  let sp = Math.min(impact * (r.kind === 'drift' ? B.driftRest : B.bounceRest) * (R.timingPerfect ? 1.12 : 1) + (fresh && r.kind !== 'drift' ? B.bounceKick : 0), B.bounceMax);
  if (sp < B.bounceSettle) return false;
  R.p.x = R.tip.x - d.x * (B.tipLen + 1); R.p.y = R.tip.y - d.y * (B.tipLen + 1);
  R.v.x = -d.x * sp; R.v.y = -d.y * sp;
  R.state = 'air'; R.rot = 0; R.airT = 0; R.kicks = 0; R.takeoff = r; R.c = 0; R.catch = false; R.squash = -.5; R.om = 0;
  I.airRefX = I.x;
  AU.boing(.55, .8); if (r.kind === 'branch') AU.twang(); else puff(R.tip.x, r.y, 10, '#ffffff', 200);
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
function airStep(dt, S) {
  if (I.down && G.mode !== 'start') {
    const tgt = clamp((I.x - I.airRefX) * B.airSpin, -B.airSpinMax, B.airSpinMax);
    R.om += (tgt - R.om) * (1 - Math.exp(-B.airSpinResp * dt));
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
  for (const r of S) { const c = circRect(h, B.headR, r); if (c) { die('bonk', r, c); return true; } }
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
    R.th = clamp(R.th0 + (I.x - R.refX) * B.groundLean, -B.leanMax, B.leanMax);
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
    float(h.x, h.y - 70, 'BONK!', '#ff5d73', 72, 1.4); sparks(h.x, h.y, 18, '#fff'); stars(h.x, h.y);
    shake(B.shakeBonk); G.hitStop = .14; AU.bonk();
  } else if (why === 'wipeout') {
    float(R.p.x, R.p.y - 120, 'WIPEOUT!', '#ff9d4d', 64, 1.4); puff(R.tip.x, R.tip.y, 14, '#fff', 260); shake(14); AU.bonk(.7);
  } else if (why === 'storm') {
    float(R.p.x, R.p.y - 120, 'SWEPT AWAY!', '#d7d2ff', 60, 1.4); AU.thunder(); shake(16); G.flash = 1;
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
  float(cx, r.y - 330, 'YOU MADE IT, KIDDO.', '#ffe9a8', 54, 4.5);
  float(cx, r.y - 270, '+' + B.summitPts + ' SUMMIT', '#9dffb0', 36, 3.5);
  const mm = Math.floor(G.runT / 60), ss = Math.floor(G.runT % 60);
  float(cx, r.y - 226, 'summit in ' + mm + ':' + (ss < 10 ? '0' : '') + ss + (G.campStart ? ' from camp ' + G.campStart : '') + '  -  keep going!', '#ffffff', 26, 4);
  for (let i = 0; i < 70; i++) { const a = -Math.PI / 2 + (fx() - .5) * 2.2, s = 500 + fx() * 900; G.parts.push({ x: cx + 60, y: r.y - 200, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1.8 + fx(), max: 2.8, s: 8 + fx() * 6, col: ['#ff4d5e', '#ffd23f', '#20c997', '#7c8fd6', '#fff'][i % 5], t: 'confetti', rot: fx() * 6 }); }
  G.storm.s = Math.min(G.storm.s, G.riderS - B.stormBehind * 2);
  G.hitStop = .25; AU.fanfare(); shake(8);
  ev({ e: 'summit', t: +G.runT.toFixed(1) });
}

// ---------- per-tick update ----------
function nextWaypoint() { if (R.ground && R.ground.pi != null) G.lastPi = R.ground.pi; return G.path[Math.min((G.lastPi || 0) + 1, G.path.length - 1)]; }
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
    if (!b.alive) { b.dead += dt; b.vy += 1800 * dt; b.y += b.vy * dt; continue; }
    b.x = b.x0 + Math.sin(G.t * .9 + b.ph) * b.amp; b.y = b.y0 + Math.sin(G.t * 3.1 + b.ph) * 12; b.face = Math.cos(G.t * .9 + b.ph) >= 0 ? 1 : -1;
  }
  R.bumpCd -= dt;
  if (R.state === 'air') {
    const tp = tipPos(), hp = headPos();
    for (const b of G.birds) {
      if (!b.alive) continue;
      const dx = tp.x - b.x, dy = tp.y - b.y;
      if (R.v.y > 0 && dx * dx + dy * dy < (B.birdR + 8) ** 2 && tp.y < b.y + 6) {
        b.alive = false; b.vy = -200; R.v.y = -B.stompV; R.v.x *= .85; R.stomps++; R.kickCd = 0;
        G.trick += B.stompPts * G.combo; float(b.x, b.y - 60, 'STOMP! +' + B.stompPts * G.combo, '#fff3a8', 38, .9);
        for (let i = 0; i < 10; i++) G.parts.push({ x: b.x, y: b.y, vx: (fx() - .5) * 400, vy: (fx() - .7) * 400, life: .9, max: .9, s: 7, col: '#f4f1ea', t: 'feather', rot: fx() * 6 });
        AU.stomp(); shake(6); ev({ e: 'stomp' });
        continue;
      }
      const hx = hp.x - b.x, hy = hp.y - b.y, bx = R.p.x - b.x, by = R.p.y - 20 - b.y;
      if (R.bumpCd <= 0 && (hx * hx + hy * hy < (B.birdR + B.headR) ** 2 || bx * bx + by * by < (B.birdR + B.bodyR) ** 2)) {
        const s = R.p.x >= b.x ? 1 : -1; R.v.x = s * 260; R.v.y = Math.min(R.v.y, -B.bumpUp); R.om += s * 4; R.bumpCd = .6; b.vx0 = -s;
        float(b.x, b.y - 50, 'SQUAWK!', '#ffffff', 32, .7); AU.squawk(); shake(5); ev({ e: 'bump' });
      }
    }
    if (R.p.y > R.lastGroundY + B.fallDepth) die('fell');
  }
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
  if (G.mode === 'play' && G.stormNear > .35 && fx() < dt * 0.5 * G.stormNear) { G.flash = .5 * G.stormNear; AU.thunder(.4 * G.stormNear); }
  // particles / texts
  for (const p of G.parts) {
    p.life -= dt;
    if (p.t === 'star') { p.ph += dt * 5; p.x = p.cx + Math.cos(p.ph) * 34; p.y = p.cy - 50 + Math.sin(p.ph) * 10; if (R.rag) { p.cx = R.rag.body.x; p.cy = R.rag.body.y - 40; } continue; }
    p.x += p.vx * dt; p.y += p.vy * dt;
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
  for (const k in G.hintA) { const want = hintWanted(k); G.hintA[k] = clamp(G.hintA[k] + (want ? dt * 3 : -dt * 3), 0, 1); }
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
function shade(hex, k) { const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = n >> 8 & 255, b = n & 255; if (k < 0) { r *= 1 + k; g *= 1 + k; b *= 1 + k; } else { r += (255 - r) * k; g += (255 - g) * k; b += (255 - b) * k; } return 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')'; }
function text(t, x, y, size, fill, stroke = PAL.outline, lw = 0, align = 'center') {
  ctx.font = size + 'px Lilita, "Arial Black", sans-serif'; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round'; ctx.lineWidth = lw || size * .22; ctx.strokeStyle = stroke; ctx.strokeText(t, x, y); ctx.fillStyle = fill; ctx.fillText(t, x, y);
}
function drawRider(x, y, th, c, sq, part = 'all', alpha = 1) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(th);
  const tl = B.tipLen - c * B.compressLen;
  if (part !== 'body') {
    // stick
    ctx.lineCap = 'round';
    ctx.strokeStyle = PAL.outline; ctx.lineWidth = 14; ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(0, 22); ctx.stroke();
    ctx.strokeStyle = '#ff4d5e'; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(0, 22); ctx.stroke();
    // spring
    const s0 = 22, s1 = tl - 16;
    ctx.strokeStyle = PAL.outline; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(0, s0);
    const coils = 5; for (let i = 0; i <= coils * 2; i++) { const yy = lerp(s0, s1, i / (coils * 2)); ctx.lineTo(i % 2 ? 10 : -10, yy); } ctx.lineTo(0, s1); ctx.stroke();
    ctx.strokeStyle = '#dfe7ff'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(0, s0);
    for (let i = 0; i <= coils * 2; i++) { const yy = lerp(s0, s1, i / (coils * 2)); ctx.lineTo(i % 2 ? 10 : -10, yy); } ctx.lineTo(0, s1); ctx.stroke();
    // piston + rubber tip
    ctx.strokeStyle = PAL.outline; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(0, s1); ctx.lineTo(0, tl - 6); ctx.stroke();
    ctx.fillStyle = '#2b2d5c'; rrect(-8, tl - 14, 16, 16, 6); ctx.fill();
    // pegs
    ctx.fillStyle = PAL.outline; rrect(-20, 14, 40, 9, 4); ctx.fill();
    // handlebar
    ctx.strokeStyle = PAL.outline; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(-20, -30); ctx.lineTo(20, -30); ctx.stroke();
    ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(-20, -30); ctx.lineTo(-11, -30); ctx.moveTo(11, -30); ctx.lineTo(20, -30); ctx.stroke();
  }
  if (part !== 'stick') {
    const s = 1 + sq; ctx.scale(1 / Math.sqrt(Math.max(.4, s)), s);
    const k = c * 9; // knee bend
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // legs
    for (const sd of [-1, 1]) {
      ctx.strokeStyle = PAL.outline; ctx.lineWidth = 15; ctx.beginPath(); ctx.moveTo(sd * 8, -6); ctx.lineTo(sd * (15 + k), 5); ctx.lineTo(sd * 12, 14); ctx.stroke();
      ctx.strokeStyle = '#3b5bdb'; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(sd * 8, -6); ctx.lineTo(sd * (15 + k), 5); ctx.lineTo(sd * 12, 14); ctx.stroke();
      ctx.fillStyle = PAL.outline; rrect(sd * 12 - 9 + sd * 2, 10, 18, 10, 5); ctx.fill();
      ctx.fillStyle = '#ff6b3d'; rrect(sd * 12 - 7 + sd * 2, 11.5, 14, 6, 3); ctx.fill();
    }
    // torso
    ctx.fillStyle = PAL.outline; rrect(-19, -46, 38, 44, 15); ctx.fill();
    ctx.fillStyle = '#20c997'; rrect(-15, -42, 30, 37, 12); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillRect(-15, -26, 30, 6);
    // arms to grips
    for (const sd of [-1, 1]) {
      ctx.strokeStyle = PAL.outline; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(sd * 13, -38); ctx.lineTo(sd * 22, -34); ctx.lineTo(sd * 16, -30); ctx.stroke();
      ctx.strokeStyle = '#20c997'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(sd * 13, -38); ctx.lineTo(sd * 22, -34); ctx.stroke();
      ctx.fillStyle = '#ffcf9e'; ctx.beginPath(); ctx.arc(sd * 16, -30, 5, 0, TAU); ctx.fill();
    }
    // head
    const hy = -B.headLen;
    ctx.fillStyle = PAL.outline; ctx.beginPath(); ctx.arc(0, hy, B.headR + 4, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffcf9e'; ctx.beginPath(); ctx.arc(0, hy, B.headR, 0, TAU); ctx.fill();
    // helmet
    ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(0, hy - 2, B.headR + 1, Math.PI * 1.02, Math.PI * 1.98); ctx.lineTo(B.headR + 3, hy + 1); ctx.lineTo(-B.headR - 3, hy + 1); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = PAL.outline; ctx.lineWidth = 3.5; ctx.stroke();
    ctx.fillStyle = '#ff4d5e'; ctx.fillRect(-3, hy - B.headR - 1, 6, B.headR);
    // face
    const dead = R.state === 'dead' && part === 'body';
    ctx.fillStyle = PAL.outline;
    if (dead) { ctx.lineWidth = 3; ctx.beginPath(); for (const ex of [-7, 7]) { ctx.moveTo(ex - 4, hy + 5); ctx.lineTo(ex + 4, hy + 13); ctx.moveTo(ex + 4, hy + 5); ctx.lineTo(ex - 4, hy + 13); } ctx.stroke(); }
    else { ctx.beginPath(); ctx.ellipse(-7, hy + 8, 3.2, 4.2, 0, 0, TAU); ctx.ellipse(7, hy + 8, 3.2, 4.2, 0, 0, TAU); ctx.fill(); }
    ctx.fillStyle = 'rgba(255,110,110,.5)'; ctx.beginPath(); ctx.arc(-13, hy + 13, 4, 0, TAU); ctx.arc(13, hy + 13, 4, 0, TAU); ctx.fill();
    ctx.strokeStyle = PAL.outline; ctx.lineWidth = 2.5; ctx.beginPath();
    if (dead) { ctx.ellipse(0, hy + 16, 4, 3, 0, 0, TAU); } else if (c > .5) { ctx.moveTo(-4, hy + 16); ctx.lineTo(4, hy + 16); } else ctx.arc(0, hy + 13, 5, .2, Math.PI - .2);
    ctx.stroke();
  }
  ctx.restore();
}
function drawHint(k, x, y, label, anim) {
  const a = G.hintA[k]; if (a <= 0.01) return;
  ctx.save(); ctx.globalAlpha = a;
  const t = (G.t % 1.6) / 1.6;
  if (anim === 'down') { const hy = y + lerp(0, 150, Math.min(1, t * 1.4)); drawHand(x, hy, t > .75); ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.setLineDash([10, 10]); ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 160); ctx.stroke(); ctx.setLineDash([]); }
  if (anim === 'side') { const hx = x + Math.sin(G.t * 3) * 110; drawHand(hx, y, false); }
  text(label, R.p.x, y - 80, 38, '#fff');
  ctx.restore();
}
function drawHand(x, y, lift) {
  ctx.save(); ctx.translate(x, y); ctx.scale(1.2, 1.2);
  ctx.fillStyle = '#fff'; ctx.strokeStyle = PAL.outline; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(0, lift ? -8 : 0, 15, 0, TAU); ctx.fill(); ctx.stroke();
  rrect(-6, (lift ? -8 : 0) - 44, 12, 40, 6); ctx.fill(); ctx.stroke();
  if (!lift) { ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.beginPath(); ctx.arc(0, -46, 20 + (G.t * 40 % 14), 0, TAU); ctx.stroke(); }
  ctx.restore();
}
function drawStar(x, y, s, col, a) { ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); ctx.fillStyle = col; ctx.strokeStyle = PAL.outline; ctx.lineWidth = 3; ctx.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? s * .45 : s; const an = i / 10 * TAU - Math.PI / 2; ctx.lineTo(Math.cos(an) * r, Math.sin(an) * r); } ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); }
function drawPreview() {
  const d = dir(); const c = Math.min(1, R.c), over = Math.max(0, R.c - 1);
  let sp = B.vMin + (B.vMax - B.vMin) * Math.pow(c, B.chargeCurve) + over * B.vOver;
  if (R.timingPerfect && R.gt < .6) sp *= B.perfectBoost;
  let x = R.p.x, y = R.p.y, vx = -d.x * sp, vy = -d.y * sp;
  ctx.fillStyle = 'rgba(255,255,255,.85)';
  for (let i = 0; i < 14; i++) { for (let k = 0; k < 3; k++) { vy += B.gravity / 120; x += vx / 120; y += vy / 120; } if (i > 1) { ctx.beginPath(); ctx.arc(x, y, 6 - i * .3, 0, TAU); ctx.fill(); } }
}

// ---------- world rendering ----------
const pcol = c => { if (c[0] === '#') { const n = parseInt(c.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; } return c.slice(4, -1).split(',').map(Number); };
function mix(a, b, t) { const A = pcol(a), C = pcol(b); return 'rgb(' + (A[0] + (C[0] - A[0]) * t | 0) + ',' + (A[1] + (C[1] - A[1]) * t | 0) + ',' + (A[2] + (C[2] - A[2]) * t | 0) + ')'; }
function biomeBlend(alt) {
  const edges = [B.biomeAlt[0], B.biomeAlt[1], B.summitM];
  for (let i = 0; i < 3; i++) { const e = edges[i]; if (alt < e - 15) return { a: BIOMES[i], b: BIOMES[i], t: 0 }; if (alt < e + 15) return { a: BIOMES[i], b: BIOMES[i + 1], t: (alt - e + 15) / 30 }; }
  return { a: BIOMES[3], b: BIOMES[3], t: 0 };
}
const bk = (bb, k) => bb.t <= 0 ? bb.a[k] : mix(bb.a[k], bb.b[k], bb.t);
function vnoise(x) { const i = Math.floor(x), f = x - i, s = f * f * (3 - 2 * f); return lerp(hash(i, 5), hash(i + 1, 5), s); }
const skyCv = document.createElement('canvas'); skyCv.width = 2; skyCv.height = 128; let skyKey = '';
const peakCv = document.createElement('canvas'); peakCv.width = 860; peakCv.height = 720; let peakKey = '';
const RW = 1440, ridgeCache = [{}, {}, {}];
function pnoise(u, cells, seed) { const x = u * cells, i = Math.floor(x), f = x - i, s2 = f * f * (3 - 2 * f); return lerp(hash(((i % cells) + cells) % cells, seed), hash((((i + 1) % cells) + cells) % cells, seed), s2); }
function ridgeStrip(li, col, amp, forest) {
  const key = col + forest, C = ridgeCache[li];
  if (C.key === key) return C.cv;
  const H = Math.ceil(amp * 1.4 + 70), cv2 = C.cv || document.createElement('canvas'); cv2.width = RW; cv2.height = H;
  const g = cv2.getContext('2d'); g.clearRect(0, 0, RW, H); g.fillStyle = col;
  const hAt = x => vnP(x / RW, li) * amp + pnoise(x / RW, 27, 40 + li) * amp * .35;
  g.beginPath(); g.moveTo(0, H);
  for (let x = 0; x <= RW; x += 24) g.lineTo(x, H - hAt(x));
  g.lineTo(RW, H); g.closePath(); g.fill();
  if (forest) { g.fillStyle = shade(BIOMES[0].r3, -.15); for (let x = 0; x < RW; x += 46) { const h = hAt(x), th = 40 + hash(x, 9) * 30; g.beginPath(); g.moveTo(x - 16, H - h + 8); g.lineTo(x, H - h - th); g.lineTo(x + 16, H - h + 8); g.fill(); } }
  C.key = key; C.cv = cv2; return cv2;
}
const vnP = (u, li) => pnoise(u, 9, 30 + li);
function drawSky() {
  const cam = G.cam, alt = -(cam.y + VH * .6) / B.pxPerM, bb = biomeBlend(alt);
  const c0 = bk(bb, 'skyT'), c1 = bk(bb, 'skyB'), key = c0 + c1;
  if (skyKey !== key) { skyKey = key; const g = skyCv.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, c0); gr.addColorStop(1, c1); g.fillStyle = gr; g.fillRect(0, 0, 2, 128); }
  ctx.imageSmoothingEnabled = true; ctx.drawImage(skyCv, 0, 0, 2, 128, 0, 0, VW, VH);
  // stars up high
  const night = clamp((alt - B.biomeAlt[1] - 40) / 120, 0, 1);
  if (night > 0) { ctx.fillStyle = '#fff'; for (let i = 0; i < 60; i++) { const x = hash(i, 1) * VW, y = hash(i, 2) * VH * .7; ctx.globalAlpha = night * (.4 + .6 * Math.abs(Math.sin(G.t * 1.5 + i))); ctx.fillRect(x, y, 3, 3); } ctx.globalAlpha = 1; }
  // the summit: always visible far away, grows as you climb
  const prog = clamp(G.maxH / B.summitM, 0, 1), camAlt = clamp(-cam.y / B.pxPerM / B.summitM, 0, 1.2);
  const px = clamp(480 - cam.x * .004, 230, 560), apex = lerp(330, 150, camAlt) + Math.max(0, camAlt - 1) * 900, sc = lerp(.85, 1.5, camAlt);
  const pa = clamp(1 - (camAlt - .93) * 12, 0, 1);
  if (pa > 0) {
  const pcol2 = mix(bk({ a: bb.a, b: bb.b, t: Math.round(bb.t * 8) / 8 }, 'r1'), bk({ a: bb.a, b: bb.b, t: Math.round(bb.t * 8) / 8 }, 'skyT'), .35);
  if (peakKey !== pcol2) { peakKey = pcol2; const g = peakCv.getContext('2d'); g.clearRect(0, 0, 860, 720); g.translate(430, 10);
    g.fillStyle = pcol2; g.beginPath(); g.moveTo(-420, 700); g.lineTo(-170, 260); g.lineTo(-110, 290); g.lineTo(-40, 90); g.lineTo(0, 0); g.lineTo(50, 110); g.lineTo(120, 70); g.lineTo(260, 330); g.lineTo(430, 700); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.moveTo(-40, 90); g.lineTo(0, 0); g.lineTo(50, 110); g.lineTo(20, 95); g.lineTo(0, 120); g.lineTo(-20, 100); g.closePath(); g.fill(); g.setTransform(1, 0, 0, 1, 0, 0); }
  ctx.save(); if (pa < 1) ctx.globalAlpha = pa; ctx.translate(px, apex); ctx.scale(sc, sc);
  ctx.drawImage(peakCv, -430, -10);
  ctx.strokeStyle = 'rgba(43,45,92,.6)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -46); ctx.stroke();
  if (G.summitDone || G.summits > 0) { ctx.fillStyle = '#ff4d5e'; ctx.beginPath(); ctx.moveTo(0, -46); ctx.lineTo(26 + Math.sin(G.t * 6) * 3, -38); ctx.lineTo(0, -30); ctx.fill(); }
  ctx.restore();
  }
  // parallax ridges
  const L = [[.03, 'r1', .62, 150], [.07, 'r2', .74, 130], [.12, 'r3', .86, 110]];
  const tq = Math.round(bb.t * 8) / 8, bq = { a: bb.a, b: bb.b, t: tq };
  L.forEach(([f, k, base, amp], li) => {
    const col = bk(bq, k), forest = li === 2 && bb.a === BIOMES[0] && tq < .5;
    const oy = VH * base + Math.min(-cam.y * f, VH);
    if (oy - amp * 1.4 > VH) return;
    const st = ridgeStrip(li, col, amp, forest);
    const off = ((cam.x * f) % RW + RW) % RW;
    ctx.drawImage(st, -off, oy - st.height + 2); ctx.drawImage(st, RW - off, oy - st.height + 2);
    ctx.fillStyle = col; ctx.fillRect(0, oy, VW, VH - oy + 4);
  });
  // clouds
  ctx.fillStyle = 'rgba(255,255,255,.6)';
  for (let i = 0; i < 5; i++) {
    const f = .05 + i * .02, x = wrap(hash(i, 3) * 1400 - cam.x * f + G.t * (8 + i * 3), -200, VW + 200), y = wrap(hash(i, 4) * 1600 - cam.y * f * 2, -100, VH * .7);
    ctx.beginPath(); ctx.ellipse(x, y, 90, 26, 0, 0, TAU); ctx.ellipse(x + 50, y - 16, 60, 26, 0, 0, TAU); ctx.ellipse(x - 50, y - 6, 50, 20, 0, 0, TAU); ctx.fill();
  }
}
function capCol(r, k) { return BIOMES[r.bi][k]; }
function drawRock(r, top, bot) {
  const bi = BIOMES[r.bi], y0 = Math.max(r.y - 30, top), y1 = Math.min(r.y + r.h, bot);
  if (y1 <= y0) return;
  let ox = 0;
  if (r.fallT >= 0 && r.active) ox = Math.sin(G.t * 70) * 3;
  ctx.save(); ctx.translate(ox, 0);
  const tall = r.kind === 'pillar' || r.kind === 'cliff' || r.kind === 'summit';
  if (tall) {
    const ys = Math.max(r.y, top);
    ctx.fillStyle = PAL.outline; ctx.fillRect(r.x - 4, ys, r.w + 8, y1 - ys);
    ctx.fillStyle = sh(bi.rock, (r.hv - .5) * .12); ctx.fillRect(r.x, ys, r.w, y1 - ys);
    ctx.fillStyle = PAL.outline;
    for (let k = Math.floor((ys - r.y) / 46) + 1, n = 0; n < 40; k++, n++) { const yy = r.y + k * 46; if (yy > y1) break; const a1 = hash(r.id * 7, k), a2 = hash(r.id * 7 + 1, k); if (a1 > .45) ctx.fillRect(r.x, yy, 4 + a1 * 8, 18 + a2 * 20); if (a2 > .45) ctx.fillRect(r.x + r.w - 4 - a2 * 8, yy + 10, 4 + a2 * 8, 18 + a1 * 20); }
    ctx.fillStyle = sh(bi.rock2, 0); ctx.fillRect(r.x + r.w - 20, ys, 14, y1 - ys);
    ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fillRect(r.x + 6, ys, 14, y1 - ys);
    // strata + cracks
    ctx.fillStyle = 'rgba(0,0,0,.09)';
    const k0 = Math.max(0, Math.floor((ys - r.y) / 90)), k1 = Math.ceil((y1 - r.y) / 90);
    for (let k = k0; k <= k1; k++) { const yy = r.y + 50 + k * 90, w = r.w * (.3 + hash(r.id * 31 + k, 2) * .6), xx = r.x + hash(r.id * 31 + k, 3) * (r.w - w); ctx.fillRect(xx, yy, w, 8); if (hash(r.id + k, 8) > .6) { ctx.fillRect(xx + w * .5, yy, 6, 34); } }
  } else if (r.kind === 'branch') {
    const b = r.boing || 0, wob = Math.sin(G.t * 40) * b * 18;
    const ax = r.side < 0 ? r.x + r.w : r.x, ex = r.side < 0 ? r.x : r.x + r.w, my = r.y + r.h / 2;
    ctx.strokeStyle = PAL.outline; ctx.lineCap = 'round'; ctx.lineWidth = 22; ctx.beginPath(); ctx.moveTo(ax, my); ctx.quadraticCurveTo((ax + ex) / 2, my + wob * .5, ex, my + wob); ctx.stroke();
    ctx.strokeStyle = PAL.wood; ctx.lineWidth = 14; ctx.stroke();
    ctx.fillStyle = r.bi === 0 ? '#5dbb4a' : '#b5a55c'; ctx.strokeStyle = PAL.outline; ctx.lineWidth = 4;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(ex + (ax - ex) * i * .25, my + wob - 14 - i * 3, 22, 13, 0, 0, TAU); ctx.fill(); ctx.stroke(); }
    ctx.restore(); return;
  } else if (r.kind === 'drift') {
    const b = r.boing || 0, sq = 1 - Math.sin(b * Math.PI) * .35;
    ctx.fillStyle = PAL.outline; ctx.beginPath(); ctx.ellipse(r.x + r.w / 2, r.y + r.h, r.w / 2 + 6, (r.h + 14) * sq, 0, Math.PI, TAU); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(r.x + r.w / 2, r.y + r.h, r.w / 2, (r.h + 8) * sq, 0, Math.PI, TAU); ctx.fill();
    ctx.fillStyle = '#cfe0fb'; ctx.beginPath(); ctx.ellipse(r.x + r.w / 2 + 10, r.y + r.h, r.w / 2 - 14, (r.h - 6) * sq * .6, 0, Math.PI, TAU); ctx.fill();
    ctx.restore(); return;
  } else {
    // floating slab: ledge / outcrop / overhang with jagged underside
    const jag = r.kind === 'ledge' ? 16 : 30, col = r.kind === 'overhang' ? bi.rock2 : bi.rock;
    const poly = () => { ctx.beginPath(); ctx.moveTo(r.x, r.y); ctx.lineTo(r.x + r.w, r.y); ctx.lineTo(r.x + r.w, r.y + r.h); const n = Math.max(2, Math.round(r.w / 40)); for (let i = n; i >= 0; i--) { const xx = r.x + r.w * i / n, d = (i % 2 ? jag : 0) * (.5 + hash(r.id, i) * .7); ctx.lineTo(xx, r.y + r.h + d); } ctx.closePath(); };
    ctx.lineJoin = 'round'; poly(); ctx.strokeStyle = PAL.outline; ctx.lineWidth = 8; ctx.stroke();
    ctx.fillStyle = r.crumble ? sh(col, .18) : sh(col, (r.hv - .5) * .1); ctx.fill();
    if (r.crumble) { ctx.strokeStyle = 'rgba(43,45,92,.55)'; ctx.lineWidth = 3; ctx.beginPath(); for (let i = 1; i < 4; i++) { const xx = r.x + r.w * i / 4; ctx.moveTo(xx, r.y + 4); ctx.lineTo(xx + 8, r.y + r.h * .5); ctx.lineTo(xx - 4, r.y + r.h + 6); } ctx.stroke(); }
    if (r.kind === 'overhang' && r.bi >= 2) { ctx.fillStyle = '#e8f4ff'; ctx.strokeStyle = PAL.outline; ctx.lineWidth = 3; for (let i = 0; i < 4; i++) { const xx = r.x + 20 + i * (r.w - 40) / 3; ctx.beginPath(); ctx.moveTo(xx - 7, r.y + r.h); ctx.lineTo(xx, r.y + r.h + 20 + hash(r.id, i) * 16); ctx.lineTo(xx + 7, r.y + r.h); ctx.closePath(); ctx.fill(); ctx.stroke(); } }
    if (r.kind === 'overhang') { ctx.restore(); return; }
  }
  // cap (grass / dirt / snow)
  if (r.y > top - 30 && r.y < bot) {
    ctx.fillStyle = PAL.outline; rrect(r.x - 6, r.y - 6, r.w + 12, 24, 10); ctx.fill();
    ctx.fillStyle = r.crumble ? sh(bi.cap, .2) : bi.cap; rrect(r.x - 2, r.y - 2, r.w + 4, 16, 7); ctx.fill();
    ctx.fillStyle = bi.cap2;
    if (r.bi === 0) { for (let x = r.x + 6; x < r.x + r.w - 6; x += 18) { ctx.beginPath(); ctx.moveTo(x, r.y + 14); ctx.lineTo(x + 6, r.y + 24 + hash(r.id, x) * 6); ctx.lineTo(x + 12, r.y + 14); ctx.fill(); } }
    else if (r.bi >= 2) { ctx.fillStyle = '#ffffff'; for (let x = r.x + 10; x < r.x + r.w - 10; x += 30) { ctx.beginPath(); ctx.arc(x, r.y + 13, 6 + hash(r.id, x) * 5, 0, Math.PI); ctx.fill(); } }
  }
  ctx.restore();
}
// --- decorations & story props ---
function pine(x, y, h, snowy) {
  ctx.fillStyle = PAL.outline; ctx.fillRect(x - 6, y - 20, 12, 22);
  for (let i = 0; i < 3; i++) {
    const w = (40 - i * 9) * h / 100, yy = y - 14 - i * h * .26;
    ctx.beginPath(); ctx.moveTo(x - w - 4, yy + 4); ctx.lineTo(x, yy - h * .42 - 4); ctx.lineTo(x + w + 4, yy + 4); ctx.closePath(); ctx.fillStyle = PAL.outline; ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - w, yy); ctx.lineTo(x, yy - h * .42); ctx.lineTo(x + w, yy); ctx.closePath(); ctx.fillStyle = i % 2 ? '#3f8f3a' : '#4fa848'; ctx.fill();
    if (snowy) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(x - w * .4, yy - h * .25); ctx.lineTo(x, yy - h * .42); ctx.lineTo(x + w * .4, yy - h * .25); ctx.fill(); }
  }
}
function plank(cx, by, w, h, lines, size, glow) {
  ctx.fillStyle = PAL.outline; ctx.fillRect(cx - 7, by - 4, 14, 74); // post
  ctx.fillStyle = PAL.wood2; ctx.fillRect(cx - 4, by, 8, 70);
  if (glow > 0) { ctx.fillStyle = 'rgba(255,230,140,' + glow * .5 + ')'; rrect(cx - w / 2 - 16, by - h - 16, w + 32, h + 32, 20); ctx.fill(); }
  ctx.fillStyle = PAL.outline; rrect(cx - w / 2 - 5, by - h - 5, w + 10, h + 10, 10); ctx.fill();
  ctx.fillStyle = PAL.wood; rrect(cx - w / 2, by - h, w, h, 8); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,.12)'; ctx.fillRect(cx - w / 2 + 6, by - h / 2 - 1, w - 12, 3);
  lines.forEach((l, i) => text(l, cx, by - h + h / (lines.length + 1) * (i + 1) + 1, size, PAL.carve, '#5a3518', 0));
}
function drawCamp(r) {
  const c = CAMPS[r.camp], y = r.y;
  // tent
  const tx = r.x + 80;
  ctx.fillStyle = PAL.outline; ctx.beginPath(); ctx.moveTo(tx - 66, y + 2); ctx.lineTo(tx, y - 92); ctx.lineTo(tx + 66, y + 2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ff8a3d'; ctx.beginPath(); ctx.moveTo(tx - 58, y); ctx.lineTo(tx, y - 84); ctx.lineTo(tx + 58, y); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#5a2c1a'; ctx.beginPath(); ctx.moveTo(tx - 14, y); ctx.lineTo(tx, y - 44); ctx.lineTo(tx + 14, y); ctx.fill();
  // campfire
  const fx2 = r.x + 205, lit = G.campReached > r.camp;
  ctx.fillStyle = PAL.wood2; ctx.save(); ctx.translate(fx2, y - 6); ctx.rotate(.4); ctx.fillRect(-24, -5, 48, 10); ctx.rotate(-.8); ctx.fillRect(-24, -5, 48, 10); ctx.restore();
  if (lit) { const f = 1 + Math.sin(G.t * 18) * .12; ctx.fillStyle = '#ff9e2c'; ctx.beginPath(); ctx.moveTo(fx2 - 16, y - 8); ctx.quadraticCurveTo(fx2, y - 56 * f, fx2 + 16, y - 8); ctx.fill(); ctx.fillStyle = '#ffe14d'; ctx.beginPath(); ctx.moveTo(fx2 - 8, y - 8); ctx.quadraticCurveTo(fx2, y - 32 * f, fx2 + 8, y - 8); ctx.fill(); ctx.fillStyle = 'rgba(255,180,80,.15)'; ctx.beginPath(); ctx.arc(fx2, y - 20, 70, 0, TAU); ctx.fill(); }
  // prop
  const px = r.x + r.w - 60;
  if (c.prop === 'oldpogo') { ctx.save(); ctx.translate(px, y); ctx.rotate(.5); ctx.fillStyle = PAL.outline; ctx.fillRect(-6, -110, 12, 110); ctx.fillStyle = '#9a7a6a'; ctx.fillRect(-3, -106, 6, 102); ctx.fillStyle = PAL.outline; ctx.fillRect(-22, -40, 44, 10); ctx.fillRect(-18, -104, 36, 9); ctx.strokeStyle = '#a06040'; ctx.lineWidth = 3; ctx.beginPath(); for (let i = 0; i < 4; i++) { ctx.moveTo(-9, -24 + i * 6); ctx.lineTo(9, -21 + i * 6); } ctx.stroke(); ctx.restore(); }
  else if (c.prop === 'photo') { ctx.fillStyle = PAL.outline; ctx.fillRect(px - 4, y - 70, 8, 70); ctx.save(); ctx.translate(px, y - 100); ctx.rotate(-.08); ctx.fillStyle = PAL.outline; ctx.fillRect(-40, -38, 80, 84); ctx.fillStyle = '#fffaf0'; ctx.fillRect(-36, -34, 72, 76); ctx.fillStyle = '#8ec9ff'; ctx.fillRect(-30, -28, 60, 50); ctx.fillStyle = '#6a9a5a'; ctx.fillRect(-30, 8, 60, 14); ctx.fillStyle = PAL.outline; ctx.beginPath(); ctx.arc(-10, -6, 9, 0, TAU); ctx.fill(); ctx.fillRect(-16, 2, 12, 18); ctx.beginPath(); ctx.arc(12, 2, 6, 0, TAU); ctx.fill(); ctx.fillRect(8, 7, 8, 13); ctx.restore(); }
  else { ctx.fillStyle = PAL.outline; ctx.beginPath(); ctx.ellipse(px, y - 30, 52, 38, 0, Math.PI, TAU); ctx.fill(); ctx.fillStyle = '#9b97a8'; ctx.beginPath(); ctx.ellipse(px, y - 30, 46, 33, 0, Math.PI, TAU); ctx.fill(); ctx.fillRect(px - 46, y - 31, 92, 31); text('D + KID', px, y - 34, 18, '#5b566a', '#5b566a', 0); ctx.fillStyle = '#ff4d5e'; ctx.beginPath(); ctx.arc(px - 5, y - 16, 4, 0, TAU); ctx.arc(px + 5, y - 16, 4, 0, TAU); ctx.moveTo(px - 9, y - 15); ctx.lineTo(px, y - 6); ctx.lineTo(px + 9, y - 15); ctx.fill(); }
  const g = G.noteGlow && G.noteGlow.r === r ? Math.max(0, 1 - G.noteGlow.t / 4) : 0;
  plank(r.x + r.w / 2 + 30, y - 150, 260, 92, [c.name, ...c.lines], 21, g);
}
function drawTrailhead(r) {
  // carved wooden title arch over the trailhead
  const L = -235, Rr = 235, y = r.y;
  ctx.fillStyle = PAL.outline; ctx.fillRect(L - 12, y - 470, 24, 470); ctx.fillRect(Rr - 12, y - 470, 24, 470);
  ctx.fillStyle = PAL.wood2; ctx.fillRect(L - 7, y - 466, 14, 466); ctx.fillRect(Rr - 7, y - 466, 14, 466);
  ctx.save(); ctx.translate(0, y - 390); ctx.rotate(-.025);
  ctx.fillStyle = PAL.outline; rrect(-262, -70, 524, 140, 22); ctx.fill();
  ctx.fillStyle = PAL.wood; rrect(-254, -62, 508, 124, 16); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,.12)'; for (let i = 0; i < 3; i++) ctx.fillRect(-240, -30 + i * 30, 480, 3);
  text('POGO PANIC', 0, -8, 78, '#ffd23f', PAL.outline, 14);
  text(TRAIL_NOTE.join(' ').replace(/\s+/g, ' '), 0, 40, 24, PAL.carve, '#5a3518', 0);
  ctx.restore();
  // little hanging best plank
  if (G.best > 0 && G.mode === 'start') { ctx.strokeStyle = PAL.outline; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-60, y - 320); ctx.lineTo(-60, y - 300); ctx.moveTo(60, y - 320); ctx.lineTo(60, y - 300); ctx.stroke(); ctx.fillStyle = PAL.outline; rrect(-90, y - 303, 180, 40, 8); ctx.fill(); ctx.fillStyle = PAL.wood; rrect(-86, y - 299, 172, 32, 6); ctx.fill(); text('BEST ' + G.best + 'm' + (G.summits ? '  \u2691' + G.summits : ''), 0, y - 282, 22, PAL.carve, '#5a3518', 0); }
  plank(292, y - 70, 140, 56, ['SUMMIT', B.summitM + 'm \u2192'], 20, 0);
  pine(-560, y, 120, false); pine(-470, y, 90, false); pine(-760, y, 140, false); pine(-680, y, 100, false);
}
function drawSummit(r) {
  const cx = r.x + r.w / 2 + 60, y = r.y;
  // cairn
  ctx.fillStyle = PAL.outline; [[0, -14, 34], [-8, -40, 26], [6, -62, 20]].forEach(([dx, dy, s]) => { ctx.beginPath(); ctx.ellipse(cx + dx - 100, y + dy, s + 4, s * .7 + 4, 0, 0, TAU); ctx.fill(); });
  ctx.fillStyle = '#a3a0b5'; [[0, -14, 34], [-8, -40, 26], [6, -62, 20]].forEach(([dx, dy, s]) => { ctx.beginPath(); ctx.ellipse(cx + dx - 100, y + dy, s, s * .7, 0, 0, TAU); ctx.fill(); });
  ctx.fillStyle = PAL.outline; ctx.fillRect(cx - 6, y - 300, 12, 300); ctx.fillStyle = '#d9d9e6'; ctx.fillRect(cx - 3, y - 297, 6, 297);
  ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(cx, y - 302, 9, 0, TAU); ctx.fill();
  if (G.summitDone) {
    const t = clamp(G.summitT / 1.6, 0, 1), fy = lerp(y - 30, y - 290, 1 - Math.pow(1 - t, 3));
    ctx.save(); ctx.translate(cx + 4, fy);
    ctx.fillStyle = PAL.outline; ctx.beginPath(); ctx.moveTo(-2, -4); for (let i = 0; i <= 8; i++) ctx.lineTo(i * 15, Math.sin(G.t * 7 - i * .8) * 7 * i / 8 - 4); for (let i = 8; i >= 0; i--) ctx.lineTo(i * 15, 82 + Math.sin(G.t * 7 - i * .8) * 7 * i / 8 + 4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff4d5e'; ctx.beginPath(); for (let i = 0; i <= 8; i++) ctx.lineTo(i * 15, Math.sin(G.t * 7 - i * .8) * 7 * i / 8); for (let i = 8; i >= 0; i--) ctx.lineTo(i * 15, 78 + Math.sin(G.t * 7 - i * .8) * 7 * i / 8); ctx.closePath(); ctx.fill();
    text('DAD', 58, 40 + Math.sin(G.t * 7 - 3) * 3, 28, '#fff', PAL.outline, 6);
    ctx.restore();
  } else { text('SUMMIT', cx, y - 330, 40, '#fff', PAL.outline, 10); }
}
function drawDecor(r, top, bot) {
  if (r.y < top - 400 || r.y > bot + 40 || !r.active && r.fallen) return;
  if (r.trailhead) { drawTrailhead(r); return; }
  if (r.camp != null) { drawCamp(r); return; }
  if (r.summit) { drawSummit(r); return; }
  if (r.kind === 'pillar' && r.w > 150) {
    if (r.bi === 0) { if (r.hv > .3) pine(r.x + 26, r.y, 80 + r.hv * 40, false); if (r.hv > .55) pine(r.x + r.w - 30, r.y, 70 + r.hv * 30, false); }
    else if (r.bi === 1 && r.hv > .45) { ctx.fillStyle = PAL.outline; ctx.beginPath(); ctx.ellipse(r.x + 30, r.y - 14, 26, 20, 0, Math.PI, TAU); ctx.fill(); ctx.fillStyle = '#b3aabb'; ctx.beginPath(); ctx.ellipse(r.x + 30, r.y - 14, 22, 16, 0, Math.PI, TAU); ctx.fill(); ctx.fillRect(r.x + 8, r.y - 15, 44, 15); }
    else if (r.bi === 2 && r.hv > .5) pine(r.x + 28, r.y, 70 + r.hv * 30, true);
  }
  if (r.note) { const g = G.noteGlow && G.noteGlow.r === r ? Math.max(0, 1 - G.noteGlow.t / 4) : 0; plank(r.x + r.w / 2, r.y - 74, 236, 70, r.note.lines, 19, g); }
}
function drawBird(b) {
  ctx.save(); ctx.translate(b.x, b.y);
  if (!b.alive) { ctx.rotate(b.dead * 9); ctx.globalAlpha = clamp(1 - b.dead, 0, 1); }
  ctx.scale(b.face || 1, 1);
  const flap = Math.sin(G.t * 16 + b.ph);
  ctx.fillStyle = PAL.outline; ctx.beginPath(); ctx.ellipse(0, 0, 30, 21, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#e9edf5'; ctx.beginPath(); ctx.ellipse(0, 0, 26, 17, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ff9e2c'; ctx.beginPath(); ctx.moveTo(22, -6); ctx.lineTo(40, 0); ctx.lineTo(22, 6); ctx.fill();
  ctx.fillStyle = PAL.outline; ctx.beginPath(); ctx.arc(12, -6, 4, 0, TAU); ctx.fill();
  ctx.fillStyle = '#c2c9d8'; ctx.strokeStyle = PAL.outline; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(-6, -4); ctx.lineTo(-30, -6 - flap * 30); ctx.lineTo(8, -8); ctx.closePath(); ctx.fill(); ctx.stroke();
  if (!b.alive) { ctx.strokeStyle = PAL.outline; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(8, -10); ctx.lineTo(16, -2); ctx.moveTo(16, -10); ctx.lineTo(8, -2); ctx.stroke(); }
  ctx.restore();
}
function drawPickup(p) {
  const bob = Math.sin(G.t * 3 + p.ph) * 8, x = p.x, y = p.y + bob;
  ctx.fillStyle = 'rgba(125,252,255,' + (.25 + .15 * Math.sin(G.t * 6)) + ')'; ctx.beginPath(); ctx.arc(x, y, 40, 0, TAU); ctx.fill();
  ctx.strokeStyle = PAL.outline; ctx.lineWidth = 10; ctx.lineCap = 'round';
  const coil = () => { ctx.beginPath(); for (let i = 0; i <= 24; i++) { const t = i / 24; ctx.lineTo(x + Math.sin(t * TAU * 3) * 16, y + 22 - t * 44); } ctx.stroke(); };
  coil(); ctx.strokeStyle = '#7dfcff'; ctx.lineWidth = 5; coil();
}
function drawStorm() {
  const s = G.storm;
  const blob = (x, y, r, col) => { ctx.fillStyle = col; ctx.beginPath(); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + G.t * .3, rr2 = r * (.45 + hash(i, 6) * .2); ctx.moveTo(x + Math.cos(a) * r * .6 + rr2, y + Math.sin(a) * r * .45); ctx.arc(x + Math.cos(a) * r * .6, y + Math.sin(a) * r * .45, rr2 * (1 + Math.sin(G.t * 2 + i) * .06), 0, TAU); } ctx.fill(); };
  const pts = [0, -380, -760, -1140].map(o => pathPos(s.s + o));
  // rain
  ctx.strokeStyle = 'rgba(160,170,230,.5)'; ctx.lineWidth = 3;
  ctx.beginPath(); for (const p of pts) for (let i = 0; i < 14; i++) { const x = p.x - 300 + hash(i, 11) * 600 + ((G.t * 300 + i * 40) % 80), y = p.y + 100 + ((G.t * 1400 + hash(i, 12) * 900) % 900); ctx.moveTo(x, y); ctx.lineTo(x - 14, y + 44); } ctx.stroke();
  for (let k = pts.length - 1; k >= 0; k--) { const p = pts[k]; blob(p.x, p.y - 40, B.stormR * 1.15, '#2b2d5c'); blob(p.x, p.y - 60, B.stormR * 1.0, '#4a4570'); }
  blob(s.x, s.y - 80, B.stormR * .7, '#5d5888');
  // eyes: the storm is a grumpy thing
  ctx.fillStyle = '#ffe14d'; const ex = s.x + 90, ey = s.y - 110;
  ctx.beginPath(); ctx.ellipse(ex - 40, ey, 18, 10 + Math.max(0, Math.sin(G.t * 1.3)) * 4, -.2, 0, TAU); ctx.ellipse(ex + 40, ey, 18, 10 + Math.max(0, Math.sin(G.t * 1.3)) * 4, .2, 0, TAU); ctx.fill();
  ctx.fillStyle = PAL.outline; ctx.fillRect(ex - 66, ey - 24, 50, 8); ctx.fillRect(ex + 16, ey - 24, 50, 8);
  if (G.flash > .15) { ctx.strokeStyle = '#fff7b0'; ctx.lineWidth = 7; ctx.beginPath(); let x = s.x + (hash(Math.floor(G.t * 3), 13) - .5) * 300, y = s.y; ctx.moveTo(x, y); for (let i = 0; i < 6; i++) { x += (hash(Math.floor(G.t * 3) + i, 14) - .5) * 120; y += 90; ctx.lineTo(x, y); } ctx.stroke(); }
}
function drawRiderFull() {
  if (R.state === 'dead' && R.rag) { const g = R.rag; drawRider(g.stick.x, g.stick.y, g.stick.th, 0, 0, 'stick'); drawRider(g.body.x, g.body.y, g.body.th, 0, 0, 'body'); return; }
  // dad's red scarf trailing behind
  const d = dir(), nx = R.p.x + d.x * -4 - Math.sin(R.th) * 0, ny = R.p.y - 46 * Math.cos(R.th);
  const nxx = R.p.x - (-Math.sin(R.th)) * 46;
  let vx = R.state === 'air' ? -R.v.x : -30, vy = R.state === 'air' ? -R.v.y : 10; const vl = Math.hypot(vx, vy) || 1; vx /= vl; vy /= vl;
  ctx.strokeStyle = PAL.outline; ctx.lineCap = 'round'; ctx.lineWidth = 13;
  const sc2 = () => { ctx.beginPath(); ctx.moveTo(nxx, ny); for (let i = 1; i <= 4; i++) { const w = Math.sin(G.t * 14 - i) * 6 * i / 4; ctx.lineTo(nxx + vx * i * 13 - vy * w, ny + vy * i * 13 + vx * w + i * 2); } ctx.stroke(); };
  sc2(); ctx.strokeStyle = '#ff4d5e'; ctx.lineWidth = 7; sc2();
  if (R.super) { ctx.fillStyle = 'rgba(125,252,255,' + (.25 + .1 * Math.sin(G.t * 10)) + ')'; ctx.beginPath(); ctx.arc(R.p.x, R.p.y - 20, 70, 0, TAU); ctx.fill(); }
  drawRider(R.p.x, R.p.y, R.th, R.state === 'ground' ? Math.min(1, R.c) : 0, R.state === 'air' ? clamp(Math.hypot(R.v.x, R.v.y) / 9000, 0, .18) : -R.squash * .6);
}
function render() {
  const cam = G.cam;
  const sx = (fx() - .5) * cam.shake, sy = (fx() - .5) * cam.shake;
  ctx.setTransform(SC, 0, 0, SC, 0, 0);
  drawSky();
  ctx.save(); ctx.translate(-cam.x + sx, -cam.y + sy);
  const x0 = cam.x - 80, x1 = cam.x + VW + 80, top = cam.y - 80, bot = cam.y + VH + 80;
  const vis = G.rects.filter(r => r.x < x1 + 300 && r.x + r.w > x0 - 300 && r.y < bot + 400 && r.y + r.h > top);
  // best altitude marker
  if (G.best > 0 && G.best < B.summitM) { const by = -G.best * B.pxPerM; if (by > top && by < bot) { ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 4; ctx.setLineDash([18, 14]); ctx.beginPath(); ctx.moveTo(x0, by); ctx.lineTo(x1, by); ctx.stroke(); ctx.setLineDash([]); text('BEST ' + G.best + 'm', cam.x + VW - 110, by - 20, 26, '#fff'); } }
  for (const r of vis) if (r.kind === 'pillar' || r.kind === 'cliff' || r.kind === 'summit') drawRock(r, top, bot);
  for (const r of vis) if (!(r.kind === 'pillar' || r.kind === 'cliff' || r.kind === 'summit')) drawRock(r, top, bot);
  for (const r of vis) drawDecor(r, top, bot);
  for (const c of G.coins) { if (c.taken || c.y < top || c.y > bot || c.x < x0 || c.x > x1) continue; const s = Math.cos(G.t * 4 + c.ph); ctx.fillStyle = PAL.outline; ctx.beginPath(); ctx.ellipse(c.x, c.y, 17 * Math.abs(s) + 4, 19, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#ffd84d'; ctx.beginPath(); ctx.ellipse(c.x, c.y, 13 * Math.abs(s) + 2, 15, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#fff6c2'; ctx.fillRect(c.x - 2 * Math.abs(s), c.y - 8, 4 * Math.abs(s), 16); }
  for (const p of G.pickups) if (!p.taken && p.x > x0 && p.x < x1 && p.y > top && p.y < bot) drawPickup(p);
  for (const b of G.birds) if (b.x > x0 && b.x < x1 && b.y > top && b.y < bot && b.dead < 1.2) drawBird(b);
  if (R.trail.length > 2) { ctx.lineCap = 'round'; for (let i = 1; i < R.trail.length; i++) { const a = R.trail[i - 1], b2 = R.trail[i]; ctx.strokeStyle = R.superAir ? 'rgba(125,252,255,' + (i / R.trail.length * .7) + ')' : 'rgba(255,255,255,' + (i / R.trail.length * .45) + ')'; ctx.lineWidth = i * (R.superAir ? 2.4 : 1.6); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b2.x, b2.y); ctx.stroke(); } }
  if (R.state === 'ground' && R.catch && R.c > .05 && G.mode !== 'dead') drawPreview();
  drawRiderFull();
  for (const p of G.parts) {
    const a = clamp(p.life / p.max, 0, 1);
    if (p.t === 'dust') { ctx.fillStyle = 'rgba(255,255,255,' + a * .8 + ')'; ctx.beginPath(); ctx.arc(p.x, p.y, p.s * (1.6 - a * .6), 0, TAU); ctx.fill(); }
    else if (p.t === 'star') drawStar(p.x, p.y, p.s, p.col, a);
    else if (p.t === 'confetti' || p.t === 'feather') { ctx.save(); ctx.globalAlpha = a; ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.col; ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); ctx.restore(); }
    else { ctx.fillStyle = p.col; ctx.globalAlpha = a; ctx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s); ctx.globalAlpha = 1; }
  }
  if (G.mode !== 'start' || G.storm.x > x0 - 800) drawStorm();
  for (const t of G.texts) { const a = clamp(t.life / t.max * 2.5, 0, 1); const pop = 1 + Math.max(0, (t.life - t.max + .12) / .12) * .5; ctx.globalAlpha = a; const hw = Math.min(VW / 2 - 10, t.text.length * t.size * .28 + 20); text(t.text, clamp(t.x, cam.x + hw, cam.x + VW - hw), t.y, t.size * pop, t.col); ctx.globalAlpha = 1; }
  const hx = R.p.x - 130;
  drawHint('charge', hx, (R.state === 'ground' ? R.p.y : R.tip.y - 84) - 60, 'DRAG DOWN, LET GO', 'down');
  drawHint('lean', R.p.x, R.p.y + 140, 'DRAG SIDEWAYS TO LEAN', 'side');
  if (G.hintA.kick > .01) { ctx.globalAlpha = G.hintA.kick; text('TILT YOUR STICK INTO WALLS', R.p.x, R.p.y + 150, 34, '#ffd2f0'); text('TO KICK OFF THEM!', R.p.x, R.p.y + 190, 34, '#ffd2f0'); ctx.globalAlpha = 1; }
  if (G.hintA.spin > .01) { ctx.globalAlpha = G.hintA.spin; text('HOLD + DRAG IN THE AIR TO FLIP', R.p.x, R.p.y + 150, 32, '#fff'); ctx.globalAlpha = 1; }
  ctx.restore();
  // screen-space weather
  const alt = -(cam.y + VH * .6) / B.pxPerM;
  if (alt > B.biomeAlt[1] - 10) { ctx.fillStyle = 'rgba(255,255,255,.85)'; const n = alt > B.summitM ? 25 : 60; for (let i = 0; i < n; i++) { const x = wrap(hash(i, 21) * VW + Math.sin(G.t + i) * 30 - cam.x * .3, 0, VW), y = wrap(hash(i, 22) * VH + G.t * (60 + hash(i, 23) * 80) - cam.y * .3, 0, VH); ctx.beginPath(); ctx.arc(x, y, 2 + hash(i, 24) * 3, 0, TAU); ctx.fill(); } }
  if (G.stormNear > 0 && G.mode !== 'start') {
    const sxs = G.storm.x - cam.x, sys = G.storm.y - cam.y, ang = Math.atan2(sys - VH / 2, sxs - VW / 2);
    const ex2 = VW / 2 + Math.cos(ang) * VW * .7, ey2 = VH / 2 + Math.sin(ang) * VH * .7;
    const gr = ctx.createRadialGradient(ex2, ey2, 0, ex2, ey2, VH * .8); gr.addColorStop(0, 'rgba(30,26,60,' + G.stormNear * .75 + ')'); gr.addColorStop(1, 'rgba(30,26,60,0)');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, VW, VH);
    const off = sxs < -100 || sxs > VW + 100 || sys < -100 || sys > VH + 100;
    if (off && G.mode === 'play' && G.stormNear > .2) { const ax = clamp(sxs, 40, VW - 40), ay = clamp(sys, 220, VH - 60); ctx.globalAlpha = Math.min(1, G.stormNear * 1.6) * (.6 + .4 * Math.sin(G.t * 10)); text('STORM!', ax + (ax < VW / 2 ? 50 : -50), ay, 30, '#ffe14d', PAL.outline, 8); ctx.globalAlpha = 1; }
  }
  if (G.flash > 0) { ctx.fillStyle = 'rgba(255,255,240,' + G.flash * .6 + ')'; ctx.fillRect(0, 0, VW, VH); }
  drawHUD();
}

// ---------- HUD (tiny, in-corner) ----------
function drawHUD() {
  ctx.setTransform(SC, 0, 0, SC, 0, 0);
  if (G.mode !== 'start') {
    const hm = Math.floor(G.maxH);
    text(hm + 'm', VW / 2, 74, 84, '#fff', PAL.outline, 16);
    text(G.score + ' pts', VW / 2, 136, 36, '#ffe14d', PAL.outline, 9);
    if (G.combo > 1) text('COMBO x' + G.combo, VW / 2, 180, 32, '#9dffb0', PAL.outline, 8);
    text('BEST ' + G.best + 'm', 22, 40, 28, 'rgba(255,255,255,.95)', PAL.outline, 7, 'left');
    if (G.campStart > 0) text('FROM CAMP ' + G.campStart, 22, 74, 22, '#ffd37a', PAL.outline, 6, 'left');
  }
  // altitude track to the summit (right edge)
  const tx = VW - 34, ty0 = 110, ty1 = Math.min(VH * .5, 560), yAt = m => lerp(ty1, ty0, clamp(m / B.summitM, 0, 1));
  ctx.globalAlpha = .9;
  ctx.strokeStyle = PAL.outline; ctx.lineCap = 'round'; ctx.lineWidth = 14; ctx.beginPath(); ctx.moveTo(tx, ty0); ctx.lineTo(tx, ty1); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 7; ctx.stroke();
  ctx.strokeStyle = '#ffd23f'; ctx.beginPath(); ctx.moveTo(tx, ty1); ctx.lineTo(tx, yAt(G.maxH)); ctx.stroke();
  B.campsAt.forEach((m, i) => { ctx.fillStyle = G.campReached > i ? '#ff8a3d' : '#fff'; ctx.strokeStyle = PAL.outline; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(tx - 10, yAt(m) + 6); ctx.lineTo(tx, yAt(m) - 8); ctx.lineTo(tx + 10, yAt(m) + 6); ctx.closePath(); ctx.fill(); ctx.stroke(); });
  if (G.best > 0) { ctx.fillStyle = '#fff'; ctx.fillRect(tx - 14, yAt(G.best) - 2, 28, 4); }
  ctx.fillStyle = PAL.outline; ctx.fillRect(tx - 2, ty0 - 34, 4, 34); ctx.fillStyle = G.summitDone || G.summits ? '#ff4d5e' : '#fff'; ctx.beginPath(); ctx.moveTo(tx + 2, ty0 - 34); ctx.lineTo(tx + 22, ty0 - 27); ctx.lineTo(tx + 2, ty0 - 20); ctx.fill();
  const ry = yAt(Math.max(0, -R.p.y / B.pxPerM)); ctx.fillStyle = '#ff4d5e'; ctx.strokeStyle = PAL.outline; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(tx, ry, 9, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.globalAlpha = 1;
  // biome toast
  const bnow = Math.min(G.summitDone ? 3 : 2, biomeAt(Math.max(0, -R.lastGroundY / B.pxPerM)));
  if (bnow > G.biomeShown && (bnow < 3 || G.summitT > 5)) { G.biomeShown = bnow; G.biomeToast = 2.6; }
  if (G.biomeToast > 0) { G.biomeToast -= 1 / 60; ctx.globalAlpha = clamp(G.biomeToast, 0, 1); text(BIOMES[bnow].name, VW / 2, 236, 38, '#fff', PAL.outline, 9); ctx.globalAlpha = 1; }
  // dad's note, read aloud as a fading carved card (never blocks input)
  if (G.noteGlow && G.mode === 'play') {
    const r = G.noteGlow.r, t = G.noteGlow.t, lines = r.note ? r.note.lines : r.camp != null ? CAMPS[r.camp].lines : null;
    if (lines) {
      const a = clamp(Math.min(t / .3, (4.6 - t) / .6), 0, 1), y = 300 + (1 - a) * 14;
      ctx.globalAlpha = a;
      ctx.fillStyle = PAL.outline; rrect(VW / 2 - 262, y - 6, 524, 112, 18); ctx.fill();
      ctx.fillStyle = PAL.wood; rrect(VW / 2 - 256, y, 512, 100, 14); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,.12)'; ctx.fillRect(VW / 2 - 240, y + 49, 480, 3);
      text(lines[0], VW / 2, y + 30, 30, PAL.carve, '#5a3518', 0); text(lines[1], VW / 2, y + 72, 30, PAL.carve, '#5a3518', 0);
      ctx.globalAlpha = 1;
    }
  }
  // mute icon
  ctx.save(); ctx.translate(VW - 46, 44); ctx.globalAlpha = .8;
  ctx.fillStyle = '#fff'; ctx.strokeStyle = PAL.outline; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(-16, -7); ctx.lineTo(-7, -7); ctx.lineTo(4, -16); ctx.lineTo(4, 16); ctx.lineTo(-7, 7); ctx.lineTo(-16, 7); ctx.closePath(); ctx.stroke(); ctx.fill();
  ctx.beginPath(); if (AU.muted) { ctx.moveTo(10, -8); ctx.lineTo(24, 8); ctx.moveTo(24, -8); ctx.lineTo(10, 8); ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; } else { ctx.arc(6, 0, 12, -.9, .9); ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; } ctx.stroke();
  ctx.restore();
  if (G.mode === 'dead' && G.deadT > .7) {
    const a = clamp((G.deadT - .7) * 3, 0, 1); ctx.globalAlpha = a;
    const y = VH * .42;
    ctx.fillStyle = 'rgba(43,45,92,.6)'; rrect(60, y - 190, VW - 120, 490, 36); ctx.fill();
    const why = { bonk: 'HEAD BONKED', wipeout: 'WIPED OUT', storm: 'CAUGHT BY THE STORM', fell: 'TOOK A TUMBLE' }[G.why] || 'OUCH';
    text(why, VW / 2, y - 120, why.length > 14 ? 46 : 60, '#fff', PAL.outline, 14);
    text(Math.floor(G.maxH) + 'm', VW / 2, y, 120, '#ffd23f', PAL.outline, 20);
    text(G.score + ' pts', VW / 2, y + 90, 46, '#fff', PAL.outline, 10);
    if (G.newBest) text('NEW BEST!', VW / 2, y + 150, 48, '#9dffb0', PAL.outline, 10);
    const p = .5 + .5 * Math.sin(G.t * 5);
    text('TAP TO GO AGAIN', VW / 2, y + 232 + p * 6, 44, '#fff', PAL.outline, 10);
    text(G.campReached > 0 ? 'from ' + CAMPS[G.campReached - 1].name.toLowerCase() : 'from the trailhead', VW / 2, y + 278, 28, '#ffd37a', PAL.outline, 7);
    ctx.globalAlpha = 1;
  }
}

// ---------- main loop ----------
const DT = 1 / 120;
let acc = 0, last = 0, fEma = 1 / 60, fN = 0;
function frame(ts) {
  const dt = Math.min(.05, (ts - last) / 1000 || 0); last = ts;
  // adaptive quality: if the phone can't keep up, render at 1x pixels
  if (dt > 0) { fEma = fEma * .97 + dt * .03; fN++; if (fN > 180 && fEma > 0.024 && DPRCAP > 1 && (window.devicePixelRatio || 1) > 1) { DPRCAP = 1; resize(); } }
  if (G.hitStop > 0) { G.hitStop -= dt; } else { acc += dt; while (acc >= DT) { step(DT); acc -= DT; } }
  render();
  requestAnimationFrame(frame);
}
G.seedArg = Q.has('seed') ? +Q.get('seed') : undefined;
reset(G.seedArg, Q.has('camp') ? +Q.get('camp') : 0);
// ---------- test / debug API ----------
window.PP = {
  G, R, I, B, reset, render, step, pathPos,
  run(sec) { const n = Math.max(1, Math.round(sec / DT)); for (let i = 0; i < n; i++) { if (G.hitStop > 0) { G.hitStop -= DT; } else step(DT); if (PP.hook) PP.hook(); } },
  press(x, y) { pressAt(x, y); }, move: moveTo, release: releaseAt,
  tip: tipPos, head: headPos, solids, launch, dir,
  setAir(o) { R.state = 'air'; Object.assign(R.p, o.p || {}); Object.assign(R.v, o.v || {}); if (o.th != null) R.th = o.th; R.om = o.om || 0; R.rot = 0; R.airT = 0; R.kicks = 0; R.kickCd = 0; R.takeoff = null; G.mode = 'play'; },
  addRect(r) { return addRect(Object.assign({ kind: 'ledge' }, r)); },
  platforms() { return G.rects.filter(r => r.active).map(r => ({ x: r.x, y: r.y, w: r.w, h: r.h, n: r.n, pi: r.pi, kind: r.kind, active: r.active, bouncy: !!r.bouncy, camp: r.camp, summit: !!r.summit })); },
};
if (!TEST) { document.fonts && document.fonts.load('40px Lilita').finally(() => requestAnimationFrame(frame)); }
else { document.fonts && document.fonts.load('40px Lilita'); }

})();
