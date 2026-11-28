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
  groundLean: 0.0058,      // rad per px of sideways drag while on a roof (absolute)
  leanMax: 2.0,            // rad (~115 deg) far past safe; head hits the roof near ~80 deg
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
  okAngle: 0.72,           // rad (~41 deg); beyond = wipeout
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
  pillarH: 2200, gapMin: 90, gapMax: 200, gapGrow: 90, pillarWMin: 140, pillarWMax: 260,
  overhangChance: 0.28, branchChance: 0.3, driftChance: 0.45,
  chimMin: 760, chimMax: 1150, ledgeStep: 250, travMin: 3, travMax: 5,
  crumbleStart: 25, crumbleChance: 0.12, crumbleRamp: 0.003, crumbleMax: 0.35, crumbleDelay: 0.55,
  coinChance: 0.5, summitPts: 5000, campPts: 500,
  // bouncy pads (springy branches, snow drifts)
  bounceRest: 0.8, bounceKick: 300, bounceMax: 1900, bounceSettle: 600, driftRest: 0.72, driftOk: 0.95,
  // birds + pickups
  birdStart: 22, birdChance: 0.35, stompV: 1350, stompPts: 150, birdR: 30, vultStompPad: 14, bumpUp: 650,
  // tumbleweeds blow in from the storm side; falling rocks drop down chimneys
  saguaros: true, saguaroChance: 0.3, saguaroScale: 0.42,   // Modelr saguaros on low-zone roofs (arrival end): any touch = PRICKED
  boulders: true, boulderChance: 0.22,                        // Modelr boulders at the far end of roofs (landable steps)
  // physics scarf (verlet chain; code rider now, Modelr scarf-less frames later)
  scarfPhys: true, scarfWind: 520, scarfGrav: 380, scarfDamp: 0.95,
  weeds: true, weedStart: 8, weedEnd: 150, weedPerMin: 3.2, weedPerMax: 6, weedR: 30.4, weedGround: 33.4, weedSpin: 0.03, weedV: 300,
  rockStart: 40, rockPerMin: 2.4, rockPerMax: 3.6, rockR: 20, rockWarn: 1.0,
  superChance: 0.07, superStart: 15, superMul: 1.3,
  // storm chaser (follows the trail)
  stormDelay: 3.5, stormBase: 130, stormRamp: 0.45, stormMax: 270, stormR: 520, stormKill: 0.72,
  stormLag: 1600, stormCatch: 0.5, stormBehind: 1300, fallDepth: 1500,
  // juice
  hitStopPerfect: 0.055, shakeKick: 9, shakeBonk: 22, shakeLand: 4,
};
