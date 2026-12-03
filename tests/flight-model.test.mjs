import assert from 'node:assert/strict';
import { sim } from '../js/state.js';
import { userCfg, defaultConfig } from '../js/config.js';
import { updateControlTargets, resetTiltFilter } from '../js/attitude.js';
import { updateFlightModel } from '../js/flightModel.js';

const DT = 1 / 60;

function resetState(overrides = {}) {
  Object.assign(userCfg, defaultConfig);
  Object.assign(sim, {
    crashed: false,
    onGround: true,
    posX: 0,
    posY: 0,
    posZ: 100,
    pitch: 0,
    roll: 0,
    heading: 0,
    airspeed: 0,
    verticalSpeed: 0,
    throttle: 0,
    braking: false,
    gearDown: true,
    flapsLevel: 1,
    isStalling: false,
    engineHealth: 1,
    controlRoll: 0,
    controlPitch: 0,
    targetBank: 0,
    targetPitch: 0,
    rollRate: 0,
    pitchRate: 0,
    flightPathAngle: 0,
    aoa: 0,
    lift: 0,
    drag: 0,
    thrust: 0,
    rawPitch: 0,
    rawRoll: 0,
    zeroPitch: 0,
    zeroRoll: 0,
    sensorActive: false,
    autoCalibrated: false,
    keys: {},
    isDraggingStick: false,
    mode: 'takeoff',
    environment: 'land',
    ...overrides
  });
  resetTiltFilter();
}

function step(seconds, callback) {
  const frames = Math.round(seconds / DT);
  for (let i = 0; i < frames; i++) {
    if (callback) callback(i * DT);
    updateControlTargets(DT);
    updateFlightModel(DT);
    if (!sim.onGround) sim.posY += sim.verticalSpeed * DT;
  }
}

// 1) Ground + brakes at zero speed: sensor tilt must not bank or turn the view.
resetState({ braking: true, throttle: 0, rawRoll: 35, rawPitch: 20 });
const headingBefore = sim.heading;
step(2);
assert.equal(sim.roll, 0);
assert.equal(sim.heading, headingBefore);
assert.equal(sim.airspeed, 0);


// 2) Ground friction: idle at 80 kt must decelerate noticeably.
resetState({ onGround: true, airspeed: 80, throttle: 0, braking: false, gearDown: true, flapsLevel: 1 });
const frictionStart = sim.airspeed;
step(3);
assert.ok(sim.airspeed < frictionStart - 3, `ground friction should slow the aircraft, got ${sim.airspeed.toFixed(1)} kt`);

// 2) Sensor tilt is a command, not an immediate attitude. The aircraft starts
// rolling only after aerodynamic control authority is applied.
resetState({ onGround: false, posY: 1000, airspeed: 120, throttle: 0.6, rawRoll: 45, gearDown: false, flapsLevel: 0 });
step(0.05);
assert.ok(sim.targetBank > 15, 'sensor should create a bank command');
assert.ok(Math.abs(sim.roll) < sim.targetBank * 0.5, 'aircraft should lag behind the sensor command');
step(1.2);
assert.ok(sim.roll > 20, 'aircraft should eventually bank');

// 3) Ground takeoff: zero bank, positive pitch command, gradually gains lift.
resetState({ throttle: 1, rawPitch: 15, rawRoll: 0 });
let liftedOff = false;
step(12, () => { if (!sim.onGround) liftedOff = true; });
assert.equal(liftedOff, true, 'aircraft should lift off');
assert.equal(sim.roll, 0, 'takeoff roll should not bank');

// 4) Stall: low speed / high AoA loses lift and cannot sustain level flight.
resetState({ onGround: false, posY: 2000, airspeed: 35, throttle: 0.1, rawPitch: 45, verticalSpeed: -5, gearDown: false, flapsLevel: 0 });
let stalled = false;
const startAlt = sim.posY;
step(4, () => { if (sim.isStalling) stalled = true; });
assert.equal(stalled, true, 'low-speed high-AoA state should stall');
assert.ok(sim.posY < startAlt, 'stalled aircraft should lose altitude');

// 5) Vertical climb is impossible; flight path stays below vertical.
resetState({ onGround: false, posY: 2000, airspeed: 140, throttle: 1, rawPitch: 45, gearDown: false, flapsLevel: 0 });
let maxGamma = 0;
step(4, () => { maxGamma = Math.max(maxGamma, Math.abs(sim.flightPathAngle)); });
assert.ok(maxGamma < 60, `flight path should not become vertical, got ${maxGamma.toFixed(1)}°`);
assert.ok(sim.airspeed < 230, 'speed should remain bounded');


// 6) Sustained full-aft input at cruise must produce a real stall and bleed
//    speed, not silently turn into an infinite vertical climb.
resetState({ onGround: false, posY: 3000, airspeed: 150, throttle: 0.6, rawPitch: 45, gearDown: false, flapsLevel: 0 });
const cruiseStartSpeed = sim.airspeed;
step(5);
assert.equal(sim.isStalling, true, 'sustained full aft at cruise should stall');
assert.ok(sim.airspeed < cruiseStartSpeed, 'stalled aircraft should lose speed');
assert.ok(Math.abs(sim.flightPathAngle) < 75, 'flight path should not become vertical');

console.log('flight dynamics tests passed');
