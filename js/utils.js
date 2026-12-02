import { sim } from './state.js';

export function wrapAngle(deg) {
  return ((deg + 180) % 360 + 360) % 360 - 180;
}

export function getCurrentStallSpeed() {
  const flapReduction = sim.flapsLevel * 10;
  const loadFactor = 1 / Math.max(0.4, Math.cos(Math.min(1.15, Math.abs(sim.roll) * Math.PI / 180)));
  return (108 - flapReduction) * Math.sqrt(loadFactor);
}
