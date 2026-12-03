import { sim } from './state.js';
import { clamp, wrapAngle } from './utils.js';

export const KTS_TO_MPS = 0.514444;
export const G = 9.80665;

const MASS = 1200;
const WING_AREA = 16;
const RHO = 1.225;
const WEIGHT = MASS * G;
const CL0 = 0.18;
const CL_ALPHA = 5.0;
const CL_MAX = 1.55;
const ALPHA_STALL_DEG = 15.5;
const CD0 = 0.028;
const K_INDUCED = 0.045;
const MAX_THRUST = 11000;
const MAX_SPEED_MPS = 230;

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;

function flapLiftFactor(level) {
  return 1 + level * 0.03;
}

function flapDragFactor(level) {
  return level * 0.018;
}

function gearDragFactor() {
  return sim.gearDown ? 0.012 : 0;
}

function engineThrust() {
  return sim.throttle * MAX_THRUST * clamp(sim.engineHealth ?? 1, 0, 1);
}

function stallSpeedMps(bankDeg) {
  const load = 1 / Math.max(0.32, Math.cos(clamp(Math.abs(bankDeg), 0, 75) * D2R));
  return Math.sqrt((2 * WEIGHT * load) / (RHO * WING_AREA * CL_MAX * flapLiftFactor(sim.flapsLevel)));
}

function updateGround(dt, velocity) {
  const qS = 0.5 * RHO * velocity * velocity * WING_AREA;
  const drag = qS * (CD0 + flapDragFactor(sim.flapsLevel) + (sim.gearDown ? 0 : 0.004));
  const thrust = engineThrust();
  const rolling = velocity > 0.1 ? WEIGHT * 0.02 : 0;
  const brakeForce = sim.braking ? WEIGHT * 0.38 : 0;
  let nextV = velocity + ((thrust - drag - rolling - brakeForce) / MASS) * dt;
  nextV = clamp(nextV, 0, MAX_SPEED_MPS);

  if (nextV < 0.6 && thrust < rolling + brakeForce + 120) nextV = 0;
  if (sim.braking && nextV < 1.2) nextV = 0;

  // Nosewheel steering only when actually rolling. At zero speed the
  // aircraft cannot yaw just because the phone is tilted.
  const speedSteer = clamp(nextV / 9, 0, 1);
  if (nextV > 1) {
    const steering = sim.controlRoll * 16 * speedSteer * (sim.braking ? 0.45 : 1);
    sim.heading = (sim.heading + steering * dt + 360) % 360;
  }

  // Wings are level while taxiing; a pilot does not bank a taxiing aircraft
  // with the ailerons. Roll input is used for nosewheel steering only.
  sim.roll = 0;
  sim.rollRate = 0;

  const rotateAuthority = clamp((nextV - 24) / 18, 0, 1);
  const groundPitchTarget = clamp(sim.targetPitch * rotateAuthority, -1.5, 12);
  const pitchRateTarget = clamp((groundPitchTarget - sim.pitch) * 1.6, -12, 12);
  sim.pitchRate += (pitchRateTarget - sim.pitchRate) * 5 * dt;
  sim.pitch = clamp(sim.pitch + sim.pitchRate * dt, -2, 13);

  sim.airspeed = nextV / KTS_TO_MPS;
  sim.verticalSpeed = 0;
  sim.flightPathAngle = 0;
  sim.aoa = sim.pitch;
  sim.gLoad = 1;
  sim.justLiftedOff = false;

  const alphaRad = clamp(sim.pitch, -2, 13) * D2R;
  const cl = clamp(CL0 + CL_ALPHA * alphaRad + sim.flapsLevel * 0.04, 0, CL_MAX);
  const lift = qS * cl * flapLiftFactor(sim.flapsLevel);

  if (nextV > 30 && sim.pitch > 2.5 && lift > WEIGHT * 1.03) {
    sim.onGround = false;
    sim.verticalSpeed = 1.8;
    sim.posY = Math.max(0.6, sim.posY);
    sim.isStalling = false;
    sim.justLiftedOff = true;
    sim.pitchRate = Math.min(sim.pitchRate, 6);
  } else {
    const groundLevel = sim.mode === 'carrier' ? sim.carrier.deckY : 0;
    sim.posY = groundLevel;
    sim.isStalling = false;
  }
}

function updateAir(dt, velocity) {
  const q = 0.5 * RHO * velocity * velocity;
  const qS = q * WING_AREA;
  const previousPitch = sim.pitch;
  const gammaRad = Math.atan2(sim.verticalSpeed, Math.max(8, velocity));
  const gammaDeg = gammaRad * R2D;
  const wasStalling = sim.isStalling;

  const stallBefore = sim.aoa > ALPHA_STALL_DEG || velocity < stallSpeedMps(sim.roll) * 0.98;
  const controlAuthority =
    clamp(q / 1600, 0.18, 1.45) *
    (stallBefore ? 0.35 : 1);

  // Bank: aerodynamic inertia and rate limit, not a direct attitude copy.
  const bankError = wrapAngle(sim.targetBank - sim.roll);
  const desiredBankRate = clamp(bankError * 2.4 - sim.rollRate * 0.18, -125, 125) * controlAuthority;
  sim.rollRate += (desiredBankRate - sim.rollRate) * 4.2 * dt;
  sim.rollRate = clamp(sim.rollRate, -150, 150);
  sim.roll = clamp(sim.roll + sim.rollRate * dt, -75, 75);

  // Pitch input commands angle of attack, not instant body pitch. This is
  // what allows a sustained high-AoA stall and makes the flight path follow
  // lift rather than the pilot's wrist.
  const targetAoA = clamp(0.6 + sim.controlPitch * 19, -8, 24);
  const aoaError = targetAoA - sim.aoa;
  const desiredAoARate = clamp(aoaError * 4.8, -34, 34) * controlAuthority;
  sim.aoa += desiredAoARate * dt;
  sim.aoa = clamp(sim.aoa, -10, 27);

  const aoaRad = clamp(sim.aoa * D2R, -0.35, 0.65);
  const loadFactor = 1 / Math.max(0.32, Math.cos(clamp(sim.roll, -75, 75) * D2R));
  const stallSpeed = stallSpeedMps(sim.roll);
  const stall = sim.aoa > ALPHA_STALL_DEG || velocity < stallSpeed * 0.985;

  let stallSeverity = 0;
  if (stall) {
    stallSeverity = clamp(
      Math.max((sim.aoa - ALPHA_STALL_DEG) / 15, (stallSpeed - velocity) / Math.max(stallSpeed, 1)) + 0.25,
      0.25,
      1
    );
    // Natural stall break: the nose cannot keep tracking the commanded AoA.
    sim.aoa -= 9 * stallSeverity * dt;
    sim.isStalling = !sim.onGround && sim.posY > 2;
  } else {
    sim.isStalling = false;
  }

  const clMax = CL_MAX * flapLiftFactor(sim.flapsLevel);
  let cl = CL0 + CL_ALPHA * aoaRad + sim.flapsLevel * 0.04;
  if (sim.isStalling) cl *= 0.12;
  cl = clamp(cl, -1.0, clMax);

  const groundEffect = sim.posY < 18 ? 1 + 0.12 * Math.exp(-sim.posY / 14) : 1;
  const lift = qS * cl * groundEffect;
  const induced = K_INDUCED * cl * cl;
  const drag = qS * (CD0 + induced + flapDragFactor(sim.flapsLevel) + gearDragFactor() + (sim.isStalling ? 0.34 : 0));

  const thrust = engineThrust();
  const speedAccel =
    (thrust * Math.cos(aoaRad) - drag - WEIGHT * Math.sin(gammaRad)) / MASS;
  let nextV = clamp(velocity + speedAccel * dt, 4, MAX_SPEED_MPS);
  sim.airspeed = nextV / KTS_TO_MPS;

  let verticalAccel =
    (lift * Math.cos(sim.roll * D2R) - WEIGHT * Math.cos(gammaRad)) / MASS;
  verticalAccel = clamp(verticalAccel, -3.2 * G, 2.6 * G);
  if (sim.isStalling) {
    // A stalled wing also dumps vertical energy; this prevents a stalled
    // aircraft from continuing a sustained vertical climb.
    verticalAccel -= 5.5 + stallSeverity * 5.5;
  }
  sim.lift = lift;
  sim.drag = drag;
  sim.thrust = thrust;
  sim.gLoad = lift / WEIGHT;
  sim.verticalSpeed += verticalAccel * dt;
  const maxVs = Math.max(4, nextV * 0.9);
  sim.verticalSpeed = clamp(sim.verticalSpeed, -maxVs, maxVs);
  sim.flightPathAngle = Math.atan2(sim.verticalSpeed, Math.max(8, nextV)) * R2D;

  // Body pitch is the result of flight path + AoA. It is what the camera sees.
  sim.pitch = clamp(sim.flightPathAngle + sim.aoa, -60, 65);
  sim.pitchRate = clamp((sim.pitch - previousPitch) / dt, -100, 100);

  const turnRate = (G * Math.tan(clamp(sim.roll, -70, 70) * D2R)) / Math.max(25, nextV);
  sim.heading = (sim.heading + turnRate * R2D * dt + 360) % 360;

  if (!wasStalling && sim.isStalling && sim.posY > 5) {
    sim.justStalled = true;
  }
  sim.justLiftedOff = false;
}

export function updateFlightModel(dt) {
  sim.justLiftedOff = false;
  sim.justStalled = false;
  const velocity = Math.max(0, sim.airspeed * KTS_TO_MPS);

  if (sim.onGround) {
    updateGround(dt, velocity);
  } else {
    updateAir(dt, Math.max(12, velocity));
  }

  sim.pitch = clamp(sim.pitch, -60, 65);
  sim.roll = clamp(sim.roll, -75, 75);
  sim.targetBank = clamp(sim.targetBank, -55, 55);
  sim.targetPitch = clamp(sim.targetPitch, -32, 32);
}
