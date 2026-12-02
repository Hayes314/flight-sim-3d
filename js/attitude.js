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
 * Sensor noise from accelerationIncludingGravity is significant. Without a
 * filter the camera/game bank jitters even when the phone is held still.
 * The filtered attitude is still ONE value used by every consumer.
 */
const tiltFilter = {
  pitch: 0,
  roll: 0,
  initialized: false
};

export function resetTiltFilter() {
  tiltFilter.initialized = false;
}

/**
 * Apply the one canonical attitude used by ALL consumers.
 *
 *   physical tilt -> calibrated -> low-pass/deadband -> sim.pitch / sim.roll
 *                                                        -> flight + camera + HUD
 *
 * A short, intentional tilt is tracked quickly; micro-noise is heavily
 * suppressed. There is still only one attitude variable downstream.
 */
export function applyDirectTilt(dt = 1 / 60) {
  if (!userCfg.directTilt || !sim.sensorActive || !sim.autoCalibrated) return false;

  let target = getCalibratedTilt();
  if (userCfg.invertPitch) target.pitch = -target.pitch;
  if (userCfg.invertRoll) target.roll = -target.roll;

  if (!tiltFilter.initialized) {
    tiltFilter.pitch = target.pitch;
    tiltFilter.roll = target.roll;
    tiltFilter.initialized = true;
  } else {
    const dp = wrapAngle(target.pitch - tiltFilter.pitch);
    const dr = wrapAngle(target.roll - tiltFilter.roll);
    const movement = Math.hypot(dp, dr);

    // Tiny movements are sensor noise: ignore entirely (deadband).
    if (movement > 0.08) {
      // Slow, stable response for small corrections; much faster response
      // once the player intentionally tilts the device.
      const engagement = clamp((movement - 0.5) / 5.0, 0, 1);
      const rate = 2.2 + engagement * 12.0;
      const alpha = 1 - Math.exp(-rate * Math.max(0.001, dt));
      tiltFilter.pitch += dp * alpha;
      tiltFilter.roll += dr * alpha;
    }
  }

  // Single source of truth for physical + game + screen attitude.
  sim.pitch = clamp(tiltFilter.pitch, -75, 75);
  sim.roll = clamp(tiltFilter.roll, -135, 135);

  // Keep the legacy filters warm so switching back to the old feel mode
  // starts from the current sensor sample instead of a stale value.
  sim.filteredPitch = sim.rawPitch;
  sim.filteredRoll = sim.rawRoll;
  return true;
}
