import { sim } from './state.js';
import { userCfg } from './config.js';
import { wrapAngle, clamp } from './utils.js';

const MAX_INPUT_DEG = 45;
const MAX_COMMAND_BANK = 55;
const MAX_COMMAND_PITCH = 32;

export function getCalibratedTilt() {
  return {
    pitch: wrapAngle(sim.rawPitch - sim.zeroPitch),
    roll: wrapAngle(sim.rawRoll - sim.zeroRoll)
  };
}

const inputFilter = { roll: 0, pitch: 0, initialized: false };

export function resetTiltFilter() {
  inputFilter.initialized = false;
}

function applyDeadzone(value, deadzone) {
  const abs = Math.abs(value);
  if (abs <= deadzone) return 0;
  return value - Math.sign(value) * deadzone;
}

function shapeAxis(angle, deadzone, sensitivity, invert) {
  const trimmed = applyDeadzone(angle, deadzone);
  const normalised = clamp(trimmed / MAX_INPUT_DEG, -1, 1);
  const curved = userCfg.curveMode === 'expo'
    ? 0.65 * normalised + 0.35 * normalised * normalised * normalised
    : normalised;
  const scaled = clamp(curved * sensitivity, -1, 1);
  return invert ? -scaled : scaled;
}

/**
 * Gyro input is a PILOT COMMAND, not the aircraft attitude.
 * This function converts the calibrated phone tilt into target bank/pitch
 * commands. The actual aircraft attitude is integrated by the aerodynamic
 * model in flightModel.js, so the camera only follows the aircraft.
 */
export function updateControlTargets(dt = 1 / 60) {
  let pitchAngle = 0;
  let rollAngle = 0;

  if (sim.sensorActive && sim.autoCalibrated) {
    const physical = getCalibratedTilt();
    pitchAngle = physical.pitch;
    rollAngle = physical.roll;
  } else {
    pitchAngle = sim.rawPitch;
    rollAngle = sim.rawRoll;
  }

  let targetRoll = shapeAxis(rollAngle, userCfg.deadzone, userCfg.rollSens, userCfg.invertRoll);
  let targetPitch = shapeAxis(pitchAngle, userCfg.deadzone, userCfg.pitchSens, userCfg.invertPitch);

  if (sim.isDraggingStick) {
    targetRoll += clamp(sim.stickOffsetX / 120, -1, 1);
    targetPitch += clamp(-sim.stickOffsetY / 120, -1, 1);
  }

  if (sim.keys['ArrowRight'] || sim.keys['KeyD']) targetRoll += 0.55;
  if (sim.keys['ArrowLeft'] || sim.keys['KeyA']) targetRoll -= 0.55;
  if (sim.keys['ArrowUp'] || sim.keys['KeyW']) targetPitch += 0.65;
  if (sim.keys['ArrowDown'] || sim.keys['KeyS']) targetPitch -= 0.65;

  targetRoll = clamp(targetRoll, -1, 1);
  targetPitch = clamp(targetPitch, -1, 1);

  const step = Math.max(0.001, Math.min(0.05, dt));
  if (!inputFilter.initialized) {
    inputFilter.roll = targetRoll;
    inputFilter.pitch = targetPitch;
    inputFilter.initialized = true;
  } else {
    const alpha = 1 - Math.exp(-(2 + userCfg.smooth * 20) * step);
    inputFilter.roll += (targetRoll - inputFilter.roll) * alpha;
    inputFilter.pitch += (targetPitch - inputFilter.pitch) * alpha;
  }

  sim.controlRoll = inputFilter.roll;
  sim.controlPitch = inputFilter.pitch;
  sim.targetBank = sim.controlRoll * MAX_COMMAND_BANK;
  sim.targetPitch = sim.controlPitch * MAX_COMMAND_PITCH;
  return true;
}
