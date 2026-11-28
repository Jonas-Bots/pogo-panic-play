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
function resize() {
  const W = innerWidth, H = innerHeight;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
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

// ---------- palette ----------
const PAL = {
  facades: ['#f08a5d', '#e8607a', '#6fb3a8', '#7c8fd6', '#b784d1', '#f2b84b', '#5fa8d3', '#e07b53'],
  outline: '#2b2d5c', roof: '#fff1d0', win: '#38406e', lit: '#ffe38a',
  crumble: '#d9a36a', girder: '#ff8a3d', water1: '#4fd1e0', water2: '#1d5fa6',
};

// ---------- state ----------
const G = { t: 0, mode: 'start', rects: [], coins: [], parts: [], texts: [], sections: [],
  cam: { y: 0, shake: 0, sx: 0, sy: 0 }, floodY: B.floodStart, floodOn: false, floodT: 0,
  score: 0, trick: 0, maxH: 0, combo: 1, best: store.get('best', 0), bestScore: store.get('bestScore', 0),
  hitStop: 0, deadT: 0, why: '', seed: 1, coinsGot: 0, runs: 0, events: [],
  hints: store.get('hints', { charge: false, lean: false, kick: false, spin: false }), hintA: { charge: 0, lean: 0, kick: 0, spin: 0 },
  newBest: false };
const R = { p: { x: 0, y: 0 }, v: { x: 0, y: 0 }, th: 0, om: 0, rot: 0, state: 'ground', c: 0, stored: 0, storeHold: 0,
  tip: { x: 0, y: 0 }, ground: null, takeoff: null, gt: 0, catch: false, refX: 0, refY: 0, th0: 0, impact: 0, passiveC: 0,
  airT: 0, kicks: 0, kickCd: 0, timingPerfect: false, squash: 0, trail: [], rag: null, launches: 0, lastLaunchC: 0, lastLaunchTh: 0 };
const I = { down: false, x: 0, y: 0, ax: 0, ay: 0, pressT: -99, justPressed: false, airRefX: 0 };

// ---------- level generation ----------
let gen = null;
function addRect(r) { r.active = true; r.vy = 0; r.fallT = -1; r.id = G.rects.length + G.events.length * 0 + Math.floor(fx() * 1e9); G.rects.push(r); return r; }
function wallX(side, y0, y1) { // innermost wall x over a y-range
  let v = side < 0 ? 0 : 720;
  for (const s of G.sections) { if (s.bot < y0 || s.top > y1) continue; v = side < 0 ? Math.max(v, s.L) : Math.min(v, s.R); }
  return v;
}
function genWalls(toY) {
  while (gen.wallTop > toY) {
    const first = G.sections.length === 0;
    const h = first ? rr(950, 1100) : rr(520, 980), top = gen.wallTop - h;
    const opts = first ? [0, 30, 60] : [0, 30, 60, 90, 120];
    let L = pick(opts), Rw = pick(opts);
    if (720 - L - Rw < 480) Rw = Math.max(0, 720 - L - 480);
    const col = PAL.facades[gen.colorIdx++ % PAL.facades.length];
    const col2 = PAL.facades[gen.colorIdx++ % PAL.facades.length];
    addRect({ x: -500, y: top, w: 500 + L, h, type: 'wall', side: -1, col });
    addRect({ x: 720 - Rw, y: top, w: 500 + Rw, h, type: 'wall', side: 1, col: col2 });
    G.sections.push({ top, bot: top + h, L, R: 720 - Rw });
    gen.wallTop = top;
  }
}
function genPlat() {
  const hm = -gen.platY / B.pxPerM;
  const step = Math.min(B.stepCap, rr(B.stepMin, B.stepMax) + hm * B.stepGrow);
  const last = gen.last;
  const y = gen.platY - step;
  genWalls(y - 1400);
  const L = wallX(-1, y - 10, y + 400), Rw = wallX(1, y - 10, y + 400);
  const canyon = Rw - L;
  let w = Math.max(B.platWFloor, rr(B.platWMin, B.platWMax) - hm * B.platShrink);
  const lx0 = Math.max(L, last.x), lx1 = Math.min(Rw, last.x + last.w);
  const lastMid = gen.lastSide === 0;
  const plats = G.rects.filter(o => o.type === 'plat' && o.kind !== 'start');
  const lowestAbove = (yy, x0, x1) => { let m = 1e9; for (const o of plats) if (o.y > yy && o.x < x1 && o.x + o.w > x0) m = Math.min(m, o.y); return m; };
  let r = null;
  if (gen.count > 1 && !lastMid && rng() < B.midChance) {
    const gw = Math.min(w, 190), lo = L + 70, hi = Rw - 70;
    const a0 = gen.lastSide < 0 ? Math.max(lo, lx1 + B.sideGap) : lo, a1 = gen.lastSide < 0 ? hi : Math.min(hi, lx0 - B.sideGap);
    if (a1 - a0 >= gw) {
      const x = rr(a0, a1 - gw);
      let gy = y; const below = lowestAbove(gy, x - 30, x + gw + 30); if (below - (gy + 30) < B.headroom) gy = below - B.headroom - 30;
      r = addRect({ x, y: gy, w: gw, h: 30, type: 'plat', kind: 'girder' });
      gen.lastSide = 0;
    }
  }
  if (!r) {
    let side, room;
    if (lastMid) { const roomL = lx0 - B.sideGap - L, roomR = Rw - (lx1 + B.sideGap); side = roomL > roomR ? -1 : 1; room = Math.max(roomL, roomR); }
    else { side = -gen.lastSide; room = canyon - (lx1 - lx0) - B.sideGap; }
    w = Math.min(w, room, canyon * 0.45);
    let py = y, th = rng() < B.blockChance ? rr(140, 320) : 34;
    // don't sit just under a wall overhang on this side
    for (const sct of G.sections) {
      const lower = wallX(side, sct.bot + 1, sct.bot + 2);
      const over = side < 0 ? sct.L > lower : sct.R < lower;
      if (over && sct.bot < py && sct.bot > py - B.headroom) py = sct.bot - 40;
    }
    const wx = wallX(side, py - 10, py + th);
    // stacked over an older ledge on this side: stay narrower so you can hop out from under it
    for (const o of plats) {
      if (o.y <= py || o.y - (py + th) >= B.stackGap) continue;
      if (side < 0 && o.x < 0) w = Math.min(w, o.x + o.w - wx - B.stackInset);
      if (side > 0 && o.x + o.w > 720) w = Math.min(w, wx - o.x - B.stackInset);
    }
    w = Math.max(w, B.platWFloor * 0.75);
    const x0 = side < 0 ? -40 : wx - w, x1 = side < 0 ? wx + w : 760;
    const below = lowestAbove(py, x0 - 20, x1 + 20);
    if (below - (py + th) < B.headroom) { th = below - B.headroom - py; if (th < 34) { th = 34; py = below - B.headroom - th; } }
    r = addRect({ x: x0, y: py, w: x1 - x0, h: th, type: 'plat', kind: th > 60 ? 'block' : 'slab', side });
    gen.lastSide = side;
  }
  r.col = PAL.facades[(gen.count * 3 + 1) % PAL.facades.length];
  r.n = gen.count;
  const cc = Math.min(B.crumbleMax, B.crumbleChance + (hm - B.crumbleStart) * B.crumbleRamp);
  if (hm > B.crumbleStart && rng() < cc) r.crumble = true;
  if (rng() < B.coinChance) {
    const ax = clamp(lx0 + (lx1 - lx0) / 2, 60, 660), bx = clamp(Math.max(L, r.x) + (Math.min(Rw, r.x + r.w) - Math.max(L, r.x)) / 2, 60, 660);
    for (let i = 0; i < 3; i++) {
      const t = (i + 1) / 4;
      G.coins.push({ x: lerp(ax, bx, t), y: lerp(last.y, r.y, t) - 120 - Math.sin(t * Math.PI) * 60, taken: false, ph: fx() * TAU });
    }
  }
  gen.last = r; gen.platY = Math.min(y, r.y); gen.count++;
}
function ensureLevel() {
  while (gen.platY > G.cam.y - 1500) genPlat();
  // cull far below the flood
  const cut = Math.max(G.floodY, G.cam.y + VH) + 1400;
  if (G.rects.length > 80) G.rects = G.rects.filter(r => r.y < cut || r.keep);
  if (G.coins.length > 60) G.coins = G.coins.filter(c => c.y < cut);
  if (G.sections.length > 40) G.sections = G.sections.filter(s => s.top < cut);
}

// ---------- run reset ----------
function reset(seed) {
  G.seed = seed != null ? seed : (Math.random() * 1e9) | 0;
  rng = mulberry32(G.seed);
  G.rects = []; G.coins = []; G.parts = []; G.texts = []; G.sections = []; G.events = [];
  gen = { wallTop: 0, platY: 0, colorIdx: Math.floor(rng() * 8), count: 0, lastSide: rng() < .5 ? -1 : 1, last: null };
  const start = addRect({ x: -500, y: 0, w: 1720, h: 1400, type: 'plat', kind: 'start', col: '#f08a5d', keep: true });
  genWalls(-1600);
  // hand-made intro: a roof up-right, then one up-left, both clear of the straight-up path
  const w1 = wallX(1, -400, -320);
  const p1x = Math.max(440, w1 - 230);
  const p1 = addRect({ x: p1x, y: -360, w: 760 - p1x, h: 34, type: 'plat', kind: 'slab', side: 1, col: PAL.facades[2], n: 0 });
  const p2 = addRect({ x: -40, y: -650, w: wallX(-1, -700, -460) + 40 + 150, h: 180, type: 'plat', kind: 'block', side: -1, col: PAL.facades[4], n: 1 });
  gen.platY = -650; gen.lastSide = -1; gen.last = p2; gen.count = 2;
  ensureLevelInit();
  G.mode = 'start'; G.t = 0; G.score = 0; G.trick = 0; G.maxH = 0; G.combo = 1; G.coinsGot = 0; G.newBest = false;
  G.floodY = B.floodStart; G.floodOn = false; G.floodT = 0; G.deadT = 0; G.hitStop = 0; G.why = '';
  Object.assign(R, { p: { x: 250, y: 0 }, v: { x: 0, y: 0 }, th: 0, om: 0, rot: 0, state: 'ground', c: 0, stored: 0, storeHold: 0,
    ground: start, takeoff: start, gt: 0, catch: false, impact: 0, passiveC: .25, airT: 0, kicks: 0, kickCd: 0, timingPerfect: false,
    squash: 0, trail: [], rag: null, launches: 0 });
  R.tip = { x: 250, y: 0 };
  placeOnTip();
  G.cam.y = R.p.y - VH * 0.62;
  G.runs++;
  I.down = false; I.justPressed = false;
}
function ensureLevelInit() { G.cam.y = -VH; while (gen.platY > -2600) genPlat(); }

// ---------- rider geometry ----------
function dir() { return { x: -Math.sin(R.th), y: Math.cos(R.th) }; }
function tipLen() { return B.tipLen - Math.min(1, R.c) * B.compressLen; }
function tipPos() { const d = dir(), L = R.state === 'ground' ? tipLen() : B.tipLen; return { x: R.p.x + d.x * L, y: R.p.y + d.y * L }; }
function headPos() { const d = dir(); return { x: R.p.x - d.x * B.headLen, y: R.p.y - d.y * B.headLen }; }
function placeOnTip() { const d = dir(), L = tipLen(); R.p.x = R.tip.x - d.x * L; R.p.y = R.tip.y - d.y * L; }
const inRect = (p, r) => p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h;
function circRect(c, rad, r) { const nx = clamp(c.x, r.x, r.x + r.w), ny = clamp(c.y, r.y, r.y + r.h); const dx = c.x - nx, dy = c.y - ny; return dx * dx + dy * dy < rad * rad ? { nx, ny, dx, dy } : null; }
function solids() { return G.rects.filter(r => r.active); }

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
  const d = dir();
  R.v.x = -d.x * sp; R.v.y = -d.y * sp;
  // spring extends: lift the body so the full-length tip starts on the roof, not inside it
  R.p.x = R.tip.x - d.x * (B.tipLen + 1); R.p.y = R.tip.y - d.y * (B.tipLen + 1);
  R.state = 'air'; R.om = 0; R.rot = 0; R.airT = 0; R.kicks = 0; R.takeoff = R.ground; R.c = 0;
  R.squash = -0.35 - 0.3 * cc; R.lastLaunchC = c; R.lastLaunchTh = R.th; if (!passive) R.launches++;
  I.airRefX = I.x;
  if (passive) { AU.boing(0, .35); return; }
  AU.boing(cc);
  puff(R.tip.x, R.tip.y, 6 + (cc * 8 | 0), '#ffffff', 140 + cc * 160);
  if (G.mode === 'start') { G.mode = 'play'; G.floodT = 0; }
  if (cc > .3) G.hints.charge = true;
  if (Math.abs(R.th) > .28 && R.launches > 1) G.hints.lean = true;
  ev({ e: 'launch', c: +c.toFixed(3), th: +R.th.toFixed(3), sp: Math.round(sp), perfect: !!perfect });
}
function land(r, tip) {
  const a = Math.abs(wrap(R.th));
  R.th = wrap(R.th);
  const impact = Math.max(0, R.v.y);
  R.tip.x = tip.x; R.tip.y = r.y;
  if (a > B.okAngle) { die('wipeout', r); return; }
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
  if (hop) { AU.thunk(.4); return; }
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
  ev({ e: 'land', grade: perfect ? 'perfect' : 'ok', a: +a.toFixed(3), flips, kicks: R.kicks, pts, mult, timing: R.timingPerfect, rect: r.n });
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
  } else if (why === 'splash') {
    float(R.p.x, G.floodY - 120, 'SPLASH!', '#bff6ff', 64, 1.4); AU.splash(); shake(10);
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
    if (o.y > G.floodY + 10) { if (!o.wet) { o.wet = true; splashFx(o.x); if (o === g.body && G.why !== 'splash') AU.splash(.6); } o.vy *= .9; o.vx *= .95; o.vy = Math.min(o.vy, 120); o.om *= .96; if (o.y > G.floodY + 30) o.vy -= 2600 * dt; }
    for (const r of S) { if (inRect(o, r) && o.vy > 0 && o.y - o.vy * dt <= r.y + 2) { o.y = r.y; o.vy *= -.35; o.vx *= .7; o.om *= .6; } }
    if (o.x < 20 || o.x > 700) o.vx *= -.6;
  }
}
function splashFx(x) { for (let i = 0; i < 18; i++) G.parts.push({ x: x + (fx() - .5) * 40, y: G.floodY, vx: (fx() - .5) * 420, vy: -300 - fx() * 600, life: .7, max: .7, s: 5 + fx() * 6, col: '#c9f6ff', t: 'drop' }); }

function step(dt) {
  G.t += dt;
  I.justPressedFrame = I.justPressed;
  const S = solids();
  // crumbling roofs
  for (const r of G.rects) {
    if (r.fallT >= 0) { r.fallT -= dt; if (r.fallT < 0 && r.active) { r.active = false; r.fallen = true; r.vy = 0; puff(r.x + r.w / 2, r.y + r.h, 16, '#e8c08a', 260); AU.crumble(); } }
    if (r.fallen) { r.vy += B.gravity * .7 * dt; r.y += r.vy * dt; }
  }
  if (R.state === 'air') { const n = 2; for (let i = 0; i < n && R.state === 'air'; i++) airStep(dt / n, S); }
  else if (R.state === 'ground') groundStep(dt, S);
  else ragStep(dt, S);
  I.justPressed = false;
  // flood
  if (G.mode === 'play') {
    G.floodT += dt;
    if (G.floodT > B.floodDelay) {
      let sp = Math.min(B.floodMax, B.floodBase + G.maxH * B.floodRamp);
      const lag = G.floodY - (G.cam.y + VH);
      if (lag > B.floodLag) sp += (lag - B.floodLag) * B.floodCatch * 0.1 + 60;
      G.floodY -= sp * dt;
    }
    if (R.state !== 'dead' && R.p.y > G.floodY + 10) { die('splash'); splashFx(R.p.x); }
    G.maxH = Math.max(G.maxH, -R.tip.y / B.pxPerM, -R.p.y / B.pxPerM - 2);
    G.maxH = Math.max(0, G.maxH);
    G.score = G.trick + Math.floor(G.maxH) * B.heightPts;
  }
  if (G.mode === 'dead') G.deadT += dt;
  // coins
  if (R.state !== 'dead') for (const c of G.coins) {
    if (c.taken) continue;
    const dx = c.x - R.p.x, dy = c.y - (R.p.y - 20);
    if (dx * dx + dy * dy < 52 * 52) { c.taken = true; G.coinsGot++; G.trick += B.coinPts; AU.coin(); sparks(c.x, c.y, 8, '#ffd84d'); float(c.x, c.y - 30, '+' + B.coinPts, '#ffe14d', 28, .6); ev({ e: 'coin' }); }
  }
  // particles / texts
  for (const p of G.parts) {
    p.life -= dt;
    if (p.t === 'star') { p.ph += dt * 5; p.x = p.cx + Math.cos(p.ph) * 34; p.y = p.cy - 50 + Math.sin(p.ph) * 10; if (R.rag) { p.cx = R.rag.body.x; p.cy = R.rag.body.y - 40; } continue; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.t === 'dust') { p.vx *= Math.exp(-4 * dt); p.vy *= Math.exp(-4 * dt); p.vy -= 30 * dt; }
    else p.vy += 1400 * dt;
  }
  G.parts = G.parts.filter(p => p.life > 0);
  for (const t of G.texts) { t.life -= dt; t.y -= 40 * dt; }
  G.texts = G.texts.filter(t => t.life > 0);
  // trail
  if (R.state === 'air') { R.trail.push({ x: R.p.x, y: R.p.y }); if (R.trail.length > 14) R.trail.shift(); }
  else if (R.trail.length) R.trail.shift();
  R.squash *= Math.exp(-10 * dt);
  // hints fade
  for (const k in G.hintA) { const want = hintWanted(k); G.hintA[k] = clamp(G.hintA[k] + (want ? dt * 3 : -dt * 3), 0, 1); }
  // camera
  let fy = R.state === 'dead' && R.rag ? R.rag.body.y : R.p.y;
  let lead = R.state === 'air' ? clamp(-R.v.y * 0.14, -120, 200) : 0;
  let target = fy - VH * 0.6 - lead;
  target = Math.min(target, G.floodY + 260 - VH);
  G.cam.y += (target - G.cam.y) * (1 - Math.exp(-5 * dt));
  G.cam.shake *= Math.exp(-9 * dt);
  ensureLevel();
}
function hintWanted(k) {
  if (G.hints[k]) return false;
  if (k === 'charge') return G.mode === 'start' || (R.state === 'ground' && G.mode === 'play' && R.gt > .3);
  if (k === 'lean') return G.hints.charge && R.state === 'ground' && G.mode === 'play' && R.gt > .25;
  if (k === 'kick') return G.hints.lean && R.state === 'air' && G.mode === 'play' && G.maxH > 3;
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
  if (G.mode === 'dead') { if (G.deadT > .7) { reset(); } else return; }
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
  let chO = null, chG = null, musicOn = false, nextT = 0, stepI = 0, timer = null;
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
    charge(c, on) { if (!ac || !chG) return; const t = ac.currentTime; chO.frequency.setTargetAtTime(70 + c * 160, t, .03); chG.gain.setTargetAtTime(on && c > .02 ? .035 + c * .05 : 0, t, .03); },
  };
})();

// ---------- rendering ----------
function rrect(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function shade(hex, k) { const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = n >> 8 & 255, b = n & 255; if (k < 0) { r *= 1 + k; g *= 1 + k; b *= 1 + k; } else { r += (255 - r) * k; g += (255 - g) * k; b += (255 - b) * k; } return 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')'; }
const shadeCache = {}; const sh = (h, k) => shadeCache[h + k] || (shadeCache[h + k] = shade(h, k));
function text(t, x, y, size, fill, stroke = PAL.outline, lw = 0, align = 'center') {
  ctx.font = size + 'px Lilita, "Arial Black", sans-serif'; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round'; ctx.lineWidth = lw || size * .22; ctx.strokeStyle = stroke; ctx.strokeText(t, x, y); ctx.fillStyle = fill; ctx.fillText(t, x, y);
}
function skyColors(h) {
  const k = clamp(h / 220, 0, 1);
  const top = [lerp(0x5b, 0x1d, k), lerp(0x7c, 0x1f, k), lerp(0xff, 0x5c, k)];
  const bot = [lerp(0xff, 0x7a, k), lerp(0xc2, 0x4a, k), lerp(0x9e, 0xb0, k)];
  return ['rgb(' + top.map(v => v | 0) + ')', 'rgb(' + bot.map(v => v | 0) + ')'];
}
function drawBackground(cy) {
  const h = -cy / B.pxPerM;
  const [a, b] = skyColors(h);
  const g = ctx.createLinearGradient(0, 0, 0, VH); g.addColorStop(0, a); g.addColorStop(1, b);
  ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  // stars at height
  const sk = clamp((h - 60) / 120, 0, 1);
  if (sk > 0) { ctx.fillStyle = 'rgba(255,255,255,' + (.8 * sk) + ')'; for (let i = 0; i < 40; i++) { const x = hash(i, 7) * VW, y = ((hash(i, 9) * 2000 - cy * .05) % VH + VH) % VH; ctx.fillRect(x, y, 3, 3); } }
  // sun / moon
  ctx.fillStyle = 'rgba(255,240,200,.85)'; ctx.beginPath(); ctx.arc(560, 260 + clamp(-cy * .02, 0, 300), 70, 0, TAU); ctx.fill();
  // clouds
  for (let i = 0; i < 6; i++) {
    const per = 2600, y = ((hash(i, 3) * per - cy * .15) % per + per) % per - 300;
    const x = ((hash(i, 4) * 900 + G.t * (8 + i * 3)) % 1000) - 150;
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.beginPath(); ctx.ellipse(x, y, 90, 26, 0, 0, TAU); ctx.ellipse(x + 50, y - 16, 55, 30, 0, 0, TAU); ctx.ellipse(x - 45, y - 8, 45, 22, 0, 0, TAU); ctx.fill();
  }
  // distant towers (2 parallax layers)
  for (const [f, colA, wid] of [[.18, 'rgba(70,60,140,.35)', 90], [.32, 'rgba(60,50,120,.45)', 120]]) {
    const off = -cy * f;
    for (let i = 0; i < 9; i++) {
      const x = i * 90 + hash(i, wid) * 40 - 40, w = wid * (0.6 + hash(i, 2) * .5);
      const baseY = VH + 200 + off * 0 - 0;
      const topY = 300 + hash(i, wid + 1) * 700 + off;
      ctx.fillStyle = colA; ctx.fillRect(x, Math.min(topY, VH), w, VH + 400);
    }
  }
}
function drawWindows(r, x0, x1, y0, y1, seed, col) {
  const cw = 58, rh = 76;
  const c0 = Math.floor(x0 / cw), c1 = Math.ceil(x1 / cw), r0 = Math.floor(y0 / rh), r1 = Math.ceil(y1 / rh);
  for (let i = c0; i < c1; i++) for (let j = r0; j < r1; j++) {
    const wx = i * cw + 14, wy = j * rh + 18;
    if (wx < x0 + 6 || wx + 30 > x1 - 6 || wy < y0 + 10 || wy + 40 > y1 - 6) continue;
    const hv = hash(i + seed * 13, j);
    ctx.fillStyle = hv < .3 ? PAL.lit : sh(col, -.45);
    ctx.fillRect(wx, wy, 30, 40);
    ctx.fillStyle = sh(col, .25); ctx.fillRect(wx - 3, wy + 40, 36, 5);
  }
}
function drawWall(r, cy) {
  const y0 = Math.max(r.y, cy - 10), y1 = Math.min(r.y + r.h, cy + VH + 10);
  if (y1 <= y0) return;
  const x0 = Math.max(r.x, -10), x1 = Math.min(r.x + r.w, 730);
  if (x1 <= x0) return;
  ctx.fillStyle = r.col; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  drawWindows(r, x0, x1, y0, y1, r.side + 5, r.col);
  // inner face trim (kickable)
  const fxp = r.side < 0 ? r.x + r.w : r.x;
  ctx.fillStyle = sh(r.col, -.25); ctx.fillRect(r.side < 0 ? fxp - 14 : fxp, y0, 14, y1 - y0);
  ctx.fillStyle = PAL.outline; ctx.fillRect(r.side < 0 ? fxp - 4 : fxp, y0, 4, y1 - y0);
  // section top / bottom edges
  if (r.y > cy - 10) { ctx.fillStyle = PAL.roof; ctx.fillRect(x0, r.y, x1 - x0, 10); ctx.fillStyle = PAL.outline; ctx.fillRect(x0, r.y - 2, x1 - x0, 3); }
  if (r.y + r.h < cy + VH + 10) { ctx.fillStyle = PAL.outline; ctx.fillRect(x0, r.y + r.h - 4, x1 - x0, 4); }
}
function drawPlat(r) {
  const shakeX = r.fallT >= 0 && !r.fallen ? Math.sin(G.t * 90) * 2.5 : 0;
  ctx.save(); ctx.translate(shakeX, 0);
  const x0 = Math.max(r.x, -10), x1 = Math.min(r.x + r.w, 730), w = x1 - x0;
  if (r.kind === 'girder') {
    ctx.strokeStyle = 'rgba(43,45,92,.7)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(r.x + 16, r.y); ctx.lineTo(r.x + r.w / 2, r.y - 900); ctx.lineTo(r.x + r.w - 16, r.y); ctx.stroke();
    ctx.fillStyle = r.crumble ? PAL.crumble : PAL.girder; rrect(r.x, r.y, r.w, r.h, 6); ctx.fill();
    ctx.strokeStyle = sh(PAL.girder, -.35); ctx.lineWidth = 4; ctx.beginPath();
    for (let x = r.x + 8; x < r.x + r.w - 20; x += 28) { ctx.moveTo(x, r.y + r.h - 6); ctx.lineTo(x + 14, r.y + 6); ctx.lineTo(x + 28, r.y + r.h - 6); }
    ctx.stroke();
    ctx.lineWidth = 4; ctx.strokeStyle = PAL.outline; rrect(r.x, r.y, r.w, r.h, 6); ctx.stroke();
  } else {
    const col = r.crumble ? PAL.crumble : r.col;
    ctx.fillStyle = col; ctx.fillRect(x0, r.y, w, r.h);
    if (r.kind === 'block' || r.kind === 'start') drawWindows(r, x0, x1, r.y + 30, Math.min(r.y + r.h, G.cam.y + VH + 20), r.n || 3, col);
    else { ctx.fillStyle = sh(col, -.3); ctx.fillRect(x0, r.y + r.h - 10, w, 10); }
    // roof cap
    ctx.fillStyle = PAL.roof; ctx.fillRect(x0, r.y, w, 12);
    ctx.fillStyle = PAL.outline; ctx.fillRect(x0, r.y - 3, w, 4); ctx.fillRect(x0, r.y + 12, w, 3);
    if (r.kind !== 'start') { ctx.fillRect(x0, r.y + r.h - 4, w, 4); const ex = r.side < 0 ? r.x + r.w - 4 : r.x; ctx.fillRect(ex, r.y, 4, r.h); }
    if (r.crumble) { ctx.strokeStyle = sh(PAL.crumble, -.5); ctx.lineWidth = 3; ctx.beginPath(); const cx = (r.side < 0 ? x1 - 60 : x0 + 60); ctx.moveTo(cx, r.y + 12); ctx.lineTo(cx - 12, r.y + 24); ctx.lineTo(cx + 6, r.y + 32); ctx.moveTo(cx + 40, r.y + 14); ctx.lineTo(cx + 30, r.y + 30); ctx.stroke(); }
  }
  ctx.restore();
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
function drawFlood(cy) {
  const y = G.floodY - cy;
  if (y > VH + 40) return;
  const g = ctx.createLinearGradient(0, y, 0, y + 600); g.addColorStop(0, 'rgba(79,209,224,.88)'); g.addColorStop(1, 'rgba(29,95,166,.97)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, VH + 10);
  for (let x = 0; x <= VW; x += 20) ctx.lineTo(x, y + Math.sin(x * .02 + G.t * 3) * 9 + Math.sin(x * .05 - G.t * 2) * 4);
  ctx.lineTo(VW, VH + 10); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 6; ctx.beginPath();
  for (let x = 0; x <= VW; x += 20) { const yy = y + Math.sin(x * .02 + G.t * 3) * 9 + Math.sin(x * .05 - G.t * 2) * 4; x ? ctx.lineTo(x, yy) : ctx.moveTo(x, yy); }
  ctx.stroke();
  // floating junk
  for (let i = 0; i < 5; i++) { const x = (hash(i, 11) * VW + G.t * 20 * (i % 2 ? 1 : -1) + 2000) % VW; const yy = y + 18 + Math.sin(G.t * 2 + i) * 5; ctx.fillStyle = ['#ffd23f', '#ff4d5e', '#fff'][i % 3]; ctx.save(); ctx.translate(x, yy); ctx.rotate(Math.sin(G.t + i) * .3); rrect(-12, -8, 24, 16, 5); ctx.fill(); ctx.restore(); }
}
function drawHint(k, x, y, label, anim) {
  const a = G.hintA[k]; if (a <= 0.01) return;
  ctx.save(); ctx.globalAlpha = a;
  const t = (G.t % 1.6) / 1.6;
  if (anim === 'down') { const hy = y + lerp(0, 150, Math.min(1, t * 1.4)); drawHand(x, hy, t > .75); ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.setLineDash([10, 10]); ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 160); ctx.stroke(); ctx.setLineDash([]); }
  if (anim === 'side') { const hx = x + Math.sin(G.t * 3) * 110; drawHand(hx, y, false); }
  text(label, VW / 2, y - 80, 40, '#fff');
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
function render() {
  const cam = G.cam;
  const sx = (fx() - .5) * cam.shake, sy = (fx() - .5) * cam.shake;
  ctx.setTransform(SC, 0, 0, SC, 0, 0);
  drawBackground(cam.y);
  ctx.save(); ctx.translate(sx, -cam.y + sy);
  const top = cam.y - 40, bot = cam.y + VH + 40;
  const vis = G.rects.filter(r => r.y < bot && r.y + r.h > top);
  // best line
  if (G.best > 0) { const by = -G.best * B.pxPerM; if (by > top && by < bot) { ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 4; ctx.setLineDash([18, 14]); ctx.beginPath(); ctx.moveTo(0, by); ctx.lineTo(VW, by); ctx.stroke(); ctx.setLineDash([]); text('BEST ' + G.best + 'm', VW / 2, by - 22, 28, '#fff'); } }
  for (const r of vis) if (r.type === 'plat' && r.kind !== 'start') drawPlat(r);
  for (const r of vis) if (r.type === 'wall') drawWall(r, cam.y);
  for (const r of vis) if (r.kind === 'start') { drawPlat(r); drawTitle(r); }
  // height markers on left wall
  for (let m = 10; ; m += 10) { const y = -m * B.pxPerM; if (y < top) break; if (y > bot) continue; const L = wallX(-1, y - 1, y + 1); text(m + 'm', L + 8, y, 22, 'rgba(255,255,255,.9)', PAL.outline, 5, 'left'); }
  // coins
  for (const c of G.coins) { if (c.taken || c.y < top || c.y > bot) continue; const s = Math.cos(G.t * 4 + c.ph); ctx.fillStyle = PAL.outline; ctx.beginPath(); ctx.ellipse(c.x, c.y, 17 * Math.abs(s) + 4, 19, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#ffd84d'; ctx.beginPath(); ctx.ellipse(c.x, c.y, 13 * Math.abs(s) + 2, 15, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#fff6c2'; ctx.fillRect(c.x - 2 * Math.abs(s), c.y - 8, 4 * Math.abs(s), 16); }
  // trail
  if (R.trail.length > 2) { ctx.lineCap = 'round'; for (let i = 1; i < R.trail.length; i++) { const a = R.trail[i - 1], b2 = R.trail[i]; ctx.strokeStyle = 'rgba(255,255,255,' + (i / R.trail.length * .45) + ')'; ctx.lineWidth = i * 1.6; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b2.x, b2.y); ctx.stroke(); } }
  // trajectory preview while charging
  if (R.state === 'ground' && R.catch && R.c > .05 && G.mode !== 'dead') drawPreview();
  // rider
  if (R.state === 'dead' && R.rag) { const g = R.rag; drawRider(g.stick.x, g.stick.y, g.stick.th, 0, 0, 'stick'); drawRider(g.body.x, g.body.y, g.body.th, 0, 0, 'body'); }
  else drawRider(R.p.x, R.p.y, R.th, R.state === 'ground' ? Math.min(1, R.c) : 0, R.state === 'air' ? clamp(Math.hypot(R.v.x, R.v.y) / 9000, 0, .18) : -R.squash * .6);
  // particles
  for (const p of G.parts) {
    const a = clamp(p.life / p.max, 0, 1);
    if (p.t === 'dust') { ctx.fillStyle = 'rgba(255,255,255,' + a * .8 + ')'; ctx.beginPath(); ctx.arc(p.x, p.y, p.s * (1.6 - a * .6), 0, TAU); ctx.fill(); }
    else if (p.t === 'star') { drawStar(p.x, p.y, p.s, p.col, a); }
    else { ctx.fillStyle = p.col; ctx.globalAlpha = a; ctx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s); ctx.globalAlpha = 1; }
  }
  ctx.restore();
  ctx.save(); ctx.translate(sx, sy); drawFlood(cam.y); ctx.restore();
  ctx.save(); ctx.translate(sx, -cam.y + sy);
  for (const t of G.texts) { const a = clamp(t.life / t.max * 2.5, 0, 1); const pop = 1 + Math.max(0, (t.life - t.max + .12) / .12) * .5; ctx.globalAlpha = a; text(t.text, t.x < 140 ? 140 : t.x > 580 ? 580 : t.x, t.y, t.size * pop, t.col); ctx.globalAlpha = 1; }
  // hints (world-anchored near rider)
  const hx = clamp(R.p.x + 120, 160, 600);
  drawHint('charge', hx, (R.state === 'ground' ? R.p.y : R.tip.y - 84) - 60, 'DRAG DOWN, LET GO', 'down');
  drawHint('lean', R.p.x, R.p.y + 140, 'DRAG SIDEWAYS TO LEAN', 'side');
  if (G.hintA.kick > .01) { ctx.globalAlpha = G.hintA.kick; text('TILT YOUR STICK INTO WALLS', VW / 2, R.p.y + 150, 34, '#ffd2f0'); text('TO KICK OFF THEM!', VW / 2, R.p.y + 190, 34, '#ffd2f0'); ctx.globalAlpha = 1; }
  if (G.hintA.spin > .01) { ctx.globalAlpha = G.hintA.spin; text('HOLD + DRAG IN THE AIR TO FLIP', VW / 2, R.p.y + 150, 32, '#fff'); ctx.globalAlpha = 1; }
  ctx.restore();
  drawHUD();
}
function drawStar(x, y, s, col, a) { ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); ctx.fillStyle = col; ctx.strokeStyle = PAL.outline; ctx.lineWidth = 3; ctx.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? s * .45 : s; const an = i / 10 * TAU - Math.PI / 2; ctx.lineTo(Math.cos(an) * r, Math.sin(an) * r); } ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); }
function drawTitle(r) {
  // rooftop billboard with the title (in-world, no menu)
  const x = 440, y = r.y - 236, w = 250, h = 172;
  ctx.fillStyle = PAL.outline; ctx.fillRect(x + 40, y + h, 12, r.y - y - h); ctx.fillRect(x + w - 52, y + h, 12, r.y - y - h);
  ctx.fillStyle = PAL.outline; rrect(x - 8, y - 8, w + 16, h + 16, 22); ctx.fill();
  ctx.fillStyle = '#ffd23f'; rrect(x, y, w, h, 16); ctx.fill();
  ctx.save(); ctx.translate(x + w / 2, y + 58); ctx.rotate(-.06); text('POGO', 0, 0, 74, '#ff4d5e', PAL.outline, 15); ctx.restore();
  ctx.save(); ctx.translate(x + w / 2, y + 124); ctx.rotate(.05); text('PANIC!', 0, 0, 68, '#20c997', PAL.outline, 15); ctx.restore();
  if (G.best > 0 && G.mode === 'start') text('BEST ' + G.best + 'm', x + w / 2, y - 34, 30, '#fff');
}
function drawPreview() {
  const d = dir(); const c = Math.min(1, R.c), over = Math.max(0, R.c - 1);
  let sp = B.vMin + (B.vMax - B.vMin) * Math.pow(c, B.chargeCurve) + over * B.vOver;
  if (R.timingPerfect && R.gt < .6) sp *= B.perfectBoost;
  let x = R.p.x, y = R.p.y, vx = -d.x * sp, vy = -d.y * sp;
  ctx.fillStyle = 'rgba(255,255,255,.85)';
  for (let i = 0; i < 14; i++) { for (let k = 0; k < 3; k++) { vy += B.gravity / 120; x += vx / 120; y += vy / 120; } if (i > 1) { ctx.beginPath(); ctx.arc(x, y, 6 - i * .3, 0, TAU); ctx.fill(); } }
}
function drawHUD() {
  ctx.setTransform(SC, 0, 0, SC, 0, 0);
  if (G.mode !== 'start') {
    const hm = Math.floor(G.maxH);
    text(hm + 'm', VW / 2, 74, 84, '#fff', PAL.outline, 16);
    text(G.score + ' pts', VW / 2, 136, 36, '#ffe14d', PAL.outline, 9);
    if (G.combo > 1) text('COMBO x' + G.combo, VW / 2, 180, 32, '#9dffb0', PAL.outline, 8);
    text('BEST ' + G.best + 'm', 22, 40, 28, 'rgba(255,255,255,.95)', PAL.outline, 7, 'left');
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
    ctx.fillStyle = 'rgba(43,45,92,.55)'; rrect(60, y - 190, VW - 120, 470, 36); ctx.fill();
    text(G.why === 'bonk' ? 'HEAD BONKED' : G.why === 'wipeout' ? 'WIPED OUT' : 'WASHED AWAY', VW / 2, y - 120, 60, '#fff', PAL.outline, 14);
    text(Math.floor(G.maxH) + 'm', VW / 2, y, 120, '#ffd23f', PAL.outline, 20);
    text(G.score + ' pts', VW / 2, y + 90, 46, '#fff', PAL.outline, 10);
    if (G.newBest) text('NEW BEST!', VW / 2, y + 150, 48, '#9dffb0', PAL.outline, 10);
    const p = .5 + .5 * Math.sin(G.t * 5);
    text('TAP TO GO AGAIN', VW / 2, y + 240 + p * 6, 44, '#fff', PAL.outline, 10);
    ctx.globalAlpha = 1;
  }
}

// ---------- main loop ----------
const DT = 1 / 120;
let acc = 0, last = 0;
function frame(ts) {
  const dt = Math.min(.05, (ts - last) / 1000 || 0); last = ts;
  if (G.hitStop > 0) { G.hitStop -= dt; } else { acc += dt; while (acc >= DT) { step(DT); acc -= DT; } }
  render();
  requestAnimationFrame(frame);
}
reset(Q.has('seed') ? +Q.get('seed') : undefined);
// ---------- test / debug API ----------
window.PP = {
  G, R, I, B, reset, render, step,
  run(sec) { const n = Math.max(1, Math.round(sec / DT)); for (let i = 0; i < n; i++) { if (G.hitStop > 0) { G.hitStop -= DT; } else step(DT); if (PP.hook) PP.hook(); } },
  press(x, y) { AU.unlock && 0; pressAt(x, y); }, move: moveTo, release: releaseAt,
  tip: tipPos, head: headPos, solids, launch, dir,
  setAir(o) { R.state = 'air'; Object.assign(R.p, o.p || {}); Object.assign(R.v, o.v || {}); if (o.th != null) R.th = o.th; R.om = o.om || 0; R.rot = 0; R.airT = 0; R.kicks = 0; R.kickCd = 0; R.takeoff = null; G.mode = 'play'; },
  addRect(r) { return addRect(Object.assign({ type: 'plat', kind: 'slab', col: '#7c8fd6' }, r)); },
  platforms() { return G.rects.filter(r => r.type === 'plat').map(r => ({ x: r.x, y: r.y, w: r.w, h: r.h, n: r.n, kind: r.kind, active: r.active })); },
};
if (!TEST) { document.fonts && document.fonts.load('40px Lilita').finally(() => requestAnimationFrame(frame)); }
else { document.fonts && document.fonts.load('40px Lilita'); }
})();
