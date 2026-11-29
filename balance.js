// POGO PANIC - every tuning knob lives here.
window.BAL = {
  // view
  VW: 720, VH: 1280, VHMax: 1560,
  // physics
  gravity: 2500,           // px/s^2
  vMin: 560,               // launch speed at zero charge (small hop)
  vMax: 2050,              // launch speed at full charge
  vOver: 900,              // extra speed per unit of over-charge (stored rebound energy above 1)
  chargeCurve: 0.85,       // charge -> speed curve exponent
  chargePx: 210,           // drag-down distance (logical px) for full charge
  maxCharge: 1.3,          // charge + stored rebound energy cap
  // ground control (M5): drag-down distance = power; hold time = angle. lean (from vertical) eases leanFar -> leanHigh over holdTime
  holdTime: 1.0,           // s from a quick swipe (far) to a fully upright super-high jump
  holdCurve: 1.6,          // ease-out exponent (>1: tilts up quickly at first, settles near vertical)
  leanFar: 1.0,            // rad from vertical at the instant you press (~33 deg above horizontal: long, far)
  leanHigh: -0.12,         // rad from vertical after holdTime: passes straight up (~0.85 s) and tips slightly back, for ledges right overhead
  // M7 controls (Jonas t73u): HOLD TIME = power (mostly height, a bit of distance); SIDEWAYS SWIPE distance = horizontal distance,
  // always in the travel direction (the swipe's side doesn't matter). Direction only flips on a wall bounce. No input = small hops forward.
  powHold: 0.9,            // (bot search range) = half a bar cycle
  barPeriod: 1.8,
  rollMin: 7, rollMax: 11, rollCeilStart: 15, rollCeilChance: 0.4, rollCeilMin: 270, rollCeilMax: 310, cactusEdge: 50,          // M8: s for the jump bar to go min -> max -> min while holding
  barPerfect: 0.97,         // bar >= this on release = PEAK (gold zone)
  barPeakBoost: 1.07,      // PEAK release: x jump speed
  barPeakPts: 150,
  powCurve: 1.35,          // ease-out exponent on hold -> power
  vyMin: 640, vyMax: 1600, // vertical launch speed: quick tap .. full hold
  vxMin: 170, vxMax: 860,  // horizontal speed: no swipe .. full swipe
  swipePx: 190,            // sideways swipe distance (logical px) for full distance
  holdVxMul: 1.3,          // a full hold also carries 30% further
  idleDelay: 0.14, idleVx: 230, idleVy: 600, // no input after landing: auto-hop forward
  wallRest: 0.78, wallBounceMin: 280, wallBounceUp: 140, wallHopUp: 520, wallBounceCd: 0.12, // wall contact: bounce back the other way, momentum kept
  bonkV: 1250, bonkVert: 0.6, // head bonk (death) only on a ceiling hit faster than bonkV upward with |vx| < bonkVert*|vy|
  airHoldGravityMul: 1.3,  // t70u: hold in the air = fall 30% faster
  airHoldDelay: 0.06,      // s after leaving the ground before a held touch counts (the launch release)
  // M6 subsystems
  flowWindow: 0.35, flowGain: 0.12, flowDrain: 0.6, // flow: re-launch within flowWindow s of landing to build it
  apexSlow: 0.32, apexSlowScale: 0.45,               // slow-mo at the apex of a near-vertical big jump (real time only)
  zoomOut: 0.16,                                     // camera pulls back up to 16% on big airtime
  gusts: true, gustStart: 70, gustEveryMin: 18, gustEveryMax: 28, gustWarn: 1.6, gustTime: 1.4, gustAcc: 200,
  uprightK: 9, uprightResp: 10, // air: the rider rights himself (no air spin input)
  // walls: cling + slide; swipe (press-drag-release) launches in the swipe direction, distance = power
  wallSlide: 230, wallLean: 0.3, wallTapPx: 14, wallSwipePx: 220, wallVMin: 700, wallVMax: 1900, wallCd: 0.2,
  leanMax: 1.13,           // rad (~65 deg) hard cap; walls/rocks clamp it earlier so the head never touches
  headBumpDown: 60,        // ceiling bump: upward speed is replaced by this small downward speed
  stumbleHop: 380, stumbleKick: 110, stumbleTime: 0.45, // bad landing angle -> stumble hop (no death)
  // air spin (M3: much gentler). rate = sign * airSpinMax * (max(0,|dx|-airSpinDead)/airSpinRange)^airSpinCurve
  airSpinMax: 6.5,         // rad/s cap (was 13) - a full flip needs about a second of a long drag
  airSpinDead: 18,         // px of sideways drag ignored (deadzone)
  airSpinRange: 230,       // px of drag beyond the deadzone to reach max spin
  airSpinCurve: 1.6,       // >1 = eased: small drags turn gently
  airSpinResp: 6,          // how fast spin follows the thumb (lower = smoother)
  airSpinHoldDamp: 0.6,    // extra angular damping while holding
  airSpinDamp: 3.0,        // spin decay when not touching
  aimInvert: true,         // slingshot ground aim: drag left -> lean/aim right
  airSpinInvert: true,     // same inversion for air spin
  rimShader: 0.55,         // post-shader sun-side edge rim on dark silhouettes (works for flat sprite art)
  maxFall: 2600,
  // rider geometry (from hips)
  tipLen: 84, compressLen: 16, headLen: 62, headR: 19, bodyR: 20,
  // landing
  perfectAngle: 0.21,      // rad (~12 deg)
  okAngle: 0.85,           // rad (~41 deg); beyond = wipeout
  perfectWindowBefore: 0.16, perfectWindowAfter: 0.09, // re-press timing around touchdown
  perfectBoost: 1.1,
  storeFrac: 0.45, storeFracPerfect: 0.8, storeHalfLife: 0.22, storeHoldPerfect: 0.3,
  passiveRest: 0.5, passiveMax: 950, passiveTime: 0.085, passiveRight: 0.6,
  hopMinAir: 0.55,         // landings on the same roof shorter than this are just hops (no grade)
  // wall kick
  kickMinDot: 0.28,        // stick must point at least this much into the wall
  kickMin: 1250, kickKeep: 0.92, kickCooldown: 0.14, kickUpBias: 260, cornerHelp: 40, edgeHelp: 46, headroom: 330, stackGap: 520, stackInset: 70, sideGap: 70,
  // scoring
  pxPerM: 50, heightPts: 10, perfectPts: 50, okPts: 10, flipPts: 300, kickPts: 120,
  airPts: 40,              // per second of airtime over 1s
  reboundPts: 60, comboMax: 9, coinPts: 25,
  // mountain + story
  mountainSeed: 20261128, summitM: 250, biomeAlt: [60, 130], campsAt: [60, 120, 185],
  pillarH: 2200, gapMin: 80, gapMax: 170, gapGrow: 50, pillarWMin: 170, pillarWMax: 280,
  overhangChance: 0.14, branchChance: 0, driftChance: 0.45,
  chimMin: 760, chimMax: 1150, ledgeStep: 250, travMin: 2, travMax: 4,
  crumbleStart: 25, crumbleChance: 0.06, crumbleRamp: 0.0015, crumbleMax: 0.18, crumbleDelay: 0.55,
  coinChance: 0.5, summitPts: 5000, campPts: 500,
  // bouncy pads (springy branches, snow drifts)
  bounceRest: 0.8, bounceKick: 300, bounceMax: 1900, bounceSettle: 600, driftRest: 0.72, driftOk: 0.95,
  // birds + pickups
  birdStart: 40, birdChance: 0.14, stompV: 1350, stompPts: 150, birdR: 30, vultStompPad: 14, bumpUp: 650,
  // tumbleweeds blow in from the storm side; falling rocks drop down chimneys
  saguaros: true, saguaroChance: 0.15, saguaroChanceHigh: 0.08, saguaroStartM: 12, boulderStartM: 6, saguaroScale: 0.42,   // Modelr saguaros on low-zone roofs (arrival end): any touch = PRICKED
  boulders: true, arches: false, archChance: 0.12, archStartM: 60, markers: true, markerScale: 0.9, cairnScale: 1.15, boulderChance: 0.25,                        // Modelr boulders at the far end of roofs (landable steps)
  // physics scarf (verlet chain; code rider now, Modelr scarf-less frames later)
  stripScale: 1.35,        // Modelr v2b strips drawn at 1.35x (1440x400 @1x) for presence on a portrait screen
  skyStrips: true, // Modelr skyline strips (haze/far/mid/near) instead of the procedural layers
  scarfPhys: true, scarfSub: 3, scarfIters: 12, scarfGrav: 1700, scarfDrag: 5.5, scarfBreeze: 160, scarfWind: 90, scarfFlutter: 220, scarfBend: 1.9,
  weeds: true, weedStart: 8, weedEnd: 150, weedPerMin: 6, weedPerMax: 10, weedR: 30.4, weedGround: 33.4, weedSpin: 0.03, weedV: 300,
  rockStart: 60, rockPerMin: 5.5, rockPerMax: 8, rockR: 20, rockWarn: 1.0,
  superChance: 0.07, superStart: 15, superMul: 1.3,
  // storm chaser (follows the trail)
  stormDelay: 5, stormBase: 95, stormRamp: 0.3, stormMax: 200, stormR: 520, stormKill: 0.72,
  stormLag: 1600, stormCatch: 0.5, stormBehind: 1300, fallDepth: 1500,
  // juice
  hitStopPerfect: 0.055, shakeKick: 9, shakeBonk: 22, shakeLand: 4,
};
