import { sim } from './state.js';
import { userCfg } from './config.js';
import { wrapAngle, clamp } from './utils.js';

/**
 * Calibrated sensor tilt: the physical tilt relative to the sampled zero pose.
 * This is the raw input, not a second display variable.
 */
export function getCalibratedTilt() {
  return {
    pitch: wrapAngle(sim.rawPitch - sim.zeroPitch),
    roll: wrapAngle(sim.rawRoll - sim.zeroRoll)
  };
}

/**
 * Apply the one canonical attitude used by ALL consumers.
 *
 * When direct-tilt mode is enabled and a calibrated sensor is driving:
 *   physical tilt -> sim.pitch / sim.roll -> flight model -> camera -> HUD
 *
 * There is no second target roll, no camera-only roll, and no sensitivity
 * scaling in this path. This is what keeps the three angles aligned.
 *
 * Returns true when direct sensor tilt drove the attitude this frame.
 */
export function applyDirectTilt() {
  if (!userCfg.directTilt || !sim.sensorActive || !sim.autoCalibrated) return false;

  let { pitch, roll } = getCalibratedTilt();
  if (userCfg.invertPitch) pitch = -pitch;
  if (userCfg.invertRoll) roll = -roll;

  // Single source of truth for physical + game + screen attitude.
  sim.pitch = clamp(pitch, -75, 75);
  sim.roll = clamp(roll, -135, 135);

  // Keep the legacy filters warm so switching back to the old feel mode
  // starts from the current sensor sample instead of a stale value.
  sim.filteredPitch = sim.rawPitch;
  sim.filteredRoll = sim.rawRoll;
  return true;
}
