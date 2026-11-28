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
  airSpin: 0.085,          // rad/s per px of sideways drag in the air
  airSpinMax: 13,          // rad/s cap
  airSpinResp: 14,         // how fast spin follows the thumb
  airSpinDamp: 2.2,        // spin decay when not touching
  maxFall: 2600,
  // rider geometry (from hips)
  tipLen: 84, compressLen: 34, headLen: 62, headR: 19, bodyR: 20,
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
  // flood
  floodStart: 950, floodDelay: 1.5, floodBase: 42, floodRamp: 0.9, floodMax: 210,
  floodLag: 720, floodCatch: 3.2,
  // level gen
  stepMin: 175, stepMax: 285, stepGrow: 0.35, stepCap: 360,
  platWMin: 170, platWMax: 300, platShrink: 0.25, platWFloor: 120,
  sideSwap: 1.0, midChance: 0.18, blockChance: 0.35,
  crumbleStart: 25, crumbleChance: 0.12, crumbleRamp: 0.004, crumbleMax: 0.4, crumbleDelay: 0.55,
  coinChance: 0.55,
  // juice
  hitStopPerfect: 0.055, shakeKick: 9, shakeBonk: 22, shakeLand: 4,
};
