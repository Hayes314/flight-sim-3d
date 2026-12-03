import { sim } from './state.js';

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function wrapAngle(deg) {
  return ((deg + 180) % 360 + 360) % 360 - 180;
}

export function getCurrentStallSpeed() {
  // Aerodynamic stall speed for the simplified 1200 kg / 16 m² aircraft.
  const loadFactor = 1 / Math.max(0.32, Math.cos(Math.min(75, Math.abs(sim.roll)) * Math.PI / 180));
  const flapLift = 1 + sim.flapsLevel * 0.03;
  const speedMps = Math.sqrt((2 * 1200 * 9.80665 * loadFactor) / (1.225 * 16 * 1.55 * flapLift));
  return speedMps / 0.514444;
}
