import assert from 'node:assert/strict';
import { sim } from '../js/state.js';
import { userCfg, defaultConfig } from '../js/config.js';
import { applyDirectTilt, getCalibratedTilt } from '../js/attitude.js';

function resetState() {
  Object.assign(userCfg, defaultConfig);
  sim.sensorActive = true;
  sim.autoCalibrated = true;
  sim.zeroPitch = 0;
  sim.zeroRoll = 0;
  sim.rawPitch = 0;
  sim.rawRoll = 0;
}

// 1) The calibrated physical tilt becomes the single canonical attitude.
resetState();
sim.rawPitch = 12;
sim.rawRoll = 27;
assert.deepEqual(getCalibratedTilt(), { pitch: 12, roll: 27 });
assert.equal(applyDirectTilt(), true);
assert.equal(sim.pitch, 12);
assert.equal(sim.roll, 27);

// 2) Sensitivity/expo/deadzone must not turn the screen/game angle into
//    a different value from the physical angle.
userCfg.pitchSens = 3.5;
userCfg.rollSens = 3.5;
userCfg.deadzone = 8;
userCfg.curveMode = 'expo';
sim.rawPitch = 10;
sim.rawRoll = 20;
assert.equal(applyDirectTilt(), true);
assert.equal(sim.pitch, 10);
assert.equal(sim.roll, 20);

// 3) Invert toggles still intentionally flip both game and screen via the
//    same canonical variable.
userCfg.invertRoll = true;
userCfg.invertPitch = true;
sim.rawPitch = -15;
sim.rawRoll = -30;
assert.equal(applyDirectTilt(), true);
assert.equal(sim.pitch, 15);
assert.equal(sim.roll, 30);

// 4) Zero calibration is applied exactly once.
resetState();
sim.zeroPitch = 90;
sim.zeroRoll = -90;
sim.rawPitch = 100;
sim.rawRoll = -70;
assert.equal(applyDirectTilt(), true);
assert.equal(sim.pitch, 10);
assert.equal(sim.roll, 20);

// 5) Direct mode is bypassed when disabled or before calibration.
userCfg.directTilt = false;
assert.equal(applyDirectTilt(), false);
userCfg.directTilt = true;
sim.autoCalibrated = false;
assert.equal(applyDirectTilt(), false);

console.log('alignment tests passed');
