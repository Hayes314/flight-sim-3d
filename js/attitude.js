import { sim } from './state.js';
import { userCfg } from './config.js';
import { wrapAngle, clamp } from './utils.js';

/**
 * Calibrated sensor tilt: the physical tilt relative to the sampled zero pose.
 */
export function getCalibratedTilt() {
  return {
    pitch: wrapAngle(sim.rawPitch - sim.zeroPitch),
    roll: wrapAngle(sim.rawRoll - sim.zeroRoll)
  };
}

/**
 * Aerodynamic attitude model.
 *
 * Sensor tilt is not copied straight into the aircraft. It becomes a target
 * that the aircraft approaches with inertia, rate limits and damping, similar
 * to the way a real control surface / airframe responds. This removes
 * high-frequency gyro jitter while keeping the motion smooth and continuous.
 *
 * All downstream consumers still read the same final sim.pitch / sim.roll.
 */
const aero = {
  pitch: 0,
  roll: 0,
  pitchVel: 0,
  rollVel: 0,
  targetPitch: 0,
  targetRoll: 0,
  initialized: false
};

export function resetTiltFilter() {
  aero.initialized = false;
  aero.pitchVel = 0;
  aero.rollVel = 0;
}

function approachAxis(current, velocity, target, dt, maxRate, omega) {
  const error = wrapAngle(target - current);
  const damping = 2 * 0.92 * omega;
  let accel = omega * omega * error - damping * velocity;
  let nextVel = velocity + accel * dt;
  nextVel = clamp(nextVel, -maxRate, maxRate);
  const next = current + nextVel * dt;
  return { value: next, velocity: nextVel };
}

/**
 * Apply calibration, small deadband, target smoothing and the aerodynamic
 * second-order response. Returns true while direct sensor tilt is active.
 */
export function applyDirectTilt(dt = 1 / 60) {
  if (!userCfg.directTilt || !sim.sensorActive || !sim.autoCalibrated) return false;

  let target = getCalibratedTilt();
  if (userCfg.invertPitch) target.pitch = -target.pitch;
  if (userCfg.invertRoll) target.roll = -target.roll;

  if (!aero.initialized) {
    aero.pitch = target.pitch;
    aero.roll = target.roll;
    aero.targetPitch = target.pitch;
    aero.targetRoll = target.roll;
    aero.pitchVel = 0;
    aero.rollVel = 0;
    aero.initialized = true;
    sim.pitch = clamp(aero.pitch, -75, 75);
    sim.roll = clamp(aero.roll, -135, 135);
    sim.filteredPitch = sim.rawPitch;
    sim.filteredRoll = sim.rawRoll;
    return true;
  }

  const step = Math.max(0.001, Math.min(0.05, dt));

  // Light target smoothing + deadband. This keeps acceleration sensor noise
  // from constantly exciting the spring while still following real input.
  const targetAlpha = 1 - Math.exp(-16 * step);
  const targetMovement = Math.hypot(
    wrapAngle(target.pitch - aero.targetPitch),
    wrapAngle(target.roll - aero.targetRoll)
  );
  if (targetMovement > 0.06) {
    aero.targetPitch = wrapAngle(aero.targetPitch + wrapAngle(target.pitch - aero.targetPitch) * targetAlpha);
    aero.targetRoll = wrapAngle(aero.targetRoll + wrapAngle(target.roll - aero.targetRoll) * targetAlpha);
  }

  const rollError = Math.abs(wrapAngle(aero.targetRoll - aero.roll));
  const pitchError = Math.abs(wrapAngle(aero.targetPitch - aero.pitch));
  const rollEngagement = clamp(rollError / 18, 0, 1);
  const pitchEngagement = clamp(pitchError / 18, 0, 1);

  const rollOmega = 5.2 + rollEngagement * 3.2;
  const pitchOmega = 4.8 + pitchEngagement * 3.0;
  const rollMaxRate = 90 + rollEngagement * 110;
  const pitchMaxRate = 70 + pitchEngagement * 85;

  const rollStep = approachAxis(aero.roll, aero.rollVel, aero.targetRoll, step, rollMaxRate, rollOmega);
  const pitchStep = approachAxis(aero.pitch, aero.pitchVel, aero.targetPitch, step, pitchMaxRate, pitchOmega);
  aero.roll = rollStep.value;
  aero.rollVel = rollStep.velocity;
  aero.pitch = pitchStep.value;
  aero.pitchVel = pitchStep.velocity;

  sim.pitch = clamp(aero.pitch, -75, 75);
  sim.roll = clamp(aero.roll, -135, 135);

  // Keep legacy filters warm in case the user switches back to the old feel.
  sim.filteredPitch = sim.rawPitch;
  sim.filteredRoll = sim.rawRoll;
  return true;
}
