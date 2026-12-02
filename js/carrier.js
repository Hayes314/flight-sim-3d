import { sim } from './state.js';

export function configureCarrier(options = {}) {
  const c = sim.carrier;
  c.active = true;
  c.x = options.x ?? 0;
  c.y = 0;
  c.z = options.z ?? 2600;
  c.heading = options.heading ?? 0;
  c.speed = options.speed ?? 4.5;
  c.deckY = options.deckY ?? 18;
  c.length = options.length ?? 320;
  c.width = options.width ?? 64;
  c.landed = false;
}

export function updateCarrier(dt) {
  const c = sim.carrier;
  if (!c.active) return;
  c.z += c.speed * dt;
}

export function getCarrierDeckContact(x, z) {
  const c = sim.carrier;
  const localX = x - c.x;
  const localZ = z - c.z;
  return {
    localX,
    localZ,
    overDeck: Math.abs(localX) <= c.width * 0.5 && Math.abs(localZ) <= c.length * 0.5,
    deckY: c.deckY
  };
}
