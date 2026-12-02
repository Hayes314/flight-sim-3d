import { sim } from './state.js';
import { userCfg } from './config.js';
import { el } from './dom.js';
import { addLog } from './ui.js';
import { resetTiltFilter } from './attitude.js';

export function startCalibrationSampling(isAuto = false) {
  sim.calibrationSamples = [];
  sim.autoCalibrated = false;
  if (sim.sensorActive) {
    el.valZeroPoint.textContent = '採樣校準中...';
  }
  resetTiltFilter();
  if (!isAuto && sim.sensorActive) {
    sim.zeroPitch = sim.rawPitch;
    sim.zeroRoll = sim.rawRoll;
    sim.filteredPitch = sim.rawPitch;
    sim.filteredRoll = sim.rawRoll;
  }
}

function feedCalibrationSample(pitch, roll, isAuto = true) {
  if (sim.autoCalibrated) return;
  sim.calibrationSamples.push({ pitch, roll });
  if (sim.calibrationSamples.length >= 8) {
    let sumP = 0, sumR = 0;
    for (const s of sim.calibrationSamples) {
      sumP += s.pitch;
      sumR += s.roll;
    }
    sim.zeroPitch = sumP / sim.calibrationSamples.length;
    sim.zeroRoll = sumR / sim.calibrationSamples.length;
    sim.filteredPitch = sim.zeroPitch;
    sim.filteredRoll = sim.zeroRoll;
    sim.autoCalibrated = true;
    el.valZeroPoint.textContent = `${sim.zeroPitch.toFixed(1)}° / ${sim.zeroRoll.toFixed(1)}°`;
    addLog(
      `${isAuto ? '🎯 開局自動校準水平零點完成' : '🎯 手動重新校準水平零點完成'} (P0: ${sim.zeroPitch.toFixed(1)}°, R0: ${sim.zeroRoll.toFixed(1)}°)`,
      'good'
    );
  }
}

export function getScreenOrientationAngle() {
  if (window.screen && window.screen.orientation && typeof window.screen.orientation.angle === 'number') {
    return window.screen.orientation.angle;
  }
  if (typeof window.orientation === 'number') {
    return (window.orientation + 360) % 360;
  }
  return window.innerWidth > window.innerHeight ? 90 : 0;
}

export function isLandscape() {
  if (userCfg.gripMode === 'landscape') return true;
  if (userCfg.gripMode === 'portrait') return false;
  const angle = getScreenOrientationAngle();
  if (angle === 90 || angle === 270) return true;
  return window.innerWidth > window.innerHeight;
}

export async function enableFlightSensors() {
  try {
    if (typeof DeviceMotionEvent !== 'undefined' &&
        typeof DeviceMotionEvent.requestPermission === 'function') {
      const res = await DeviceMotionEvent.requestPermission();
      if (res !== 'granted') return;
    }
    if (typeof DeviceOrientationEvent !== 'undefined' &&
        typeof DeviceOrientationEvent.requestPermission === 'function') {
      await DeviceOrientationEvent.requestPermission();
    }
    startCalibrationSampling(true);
    window.addEventListener('devicemotion', onDeviceMotion, true);
    window.addEventListener('deviceorientation', onDeviceOrientationFallback, true);
    sim.sensorActive = true;
    el.sensorDot.classList.add('active');
    el.sensorStatusText.textContent = '三軸正交重力向量感測器運作中';
  } catch (err) {
    el.sensorStatusText.textContent = '無法存取感測器 (請確認 HTTPS 或使用測試滑桿)';
  }
}

export function onDeviceMotion(e) {
  const ag = e.accelerationIncludingGravity;
  if (!ag || ag.x === null || ag.y === null || ag.z === null) return;

  sim.hasGravityMotion = true;
  sim.sensorActive = true;
  el.sensorDot.classList.add('active');

  const gx = ag.x;
  const gy = ag.y;
  const gz = ag.z;

  const land = isLandscape();
  let pitchDeg = 0;
  let rollDeg = 0;

  if (land) {
    const angle = getScreenOrientationAngle();
    const is270 = (angle === 270 || window.orientation === -90);
    const upAxis = is270 ? gx : -gx;
    const rightAxis = is270 ? gy : -gy;

    rollDeg = Math.atan2(rightAxis, Math.hypot(upAxis, gz)) * (180 / Math.PI);
    pitchDeg = Math.atan2(gz, Math.abs(upAxis) + 0.001) * (180 / Math.PI);
  } else {
    rollDeg = Math.atan2(-gx, Math.hypot(gy, gz)) * (180 / Math.PI);
    pitchDeg = Math.atan2(gz, Math.abs(gy) + 0.001) * (180 / Math.PI);
  }

  sim.rawPitch = pitchDeg;
  sim.rawRoll = rollDeg;
  feedCalibrationSample(pitchDeg, rollDeg, true);
}

export function onDeviceOrientationFallback(e) {
  if (sim.hasGravityMotion) return;
  if (e.beta === null && e.gamma === null) return;
  sim.sensorActive = true;
  el.sensorDot.classList.add('active');

  const land = isLandscape();
  let pitchDeg = 0;
  let rollDeg = 0;
  if (land) {
    const is270 = (getScreenOrientationAngle() === 270 || window.orientation === -90);
    const sign = is270 ? -1 : 1;
    rollDeg = (e.beta || 0) * sign;
    pitchDeg = -(e.gamma || 0) * sign;
  } else {
    rollDeg = e.gamma || 0;
    pitchDeg = (e.beta || 45);
  }

  sim.rawPitch = pitchDeg;
  sim.rawRoll = rollDeg;
  feedCalibrationSample(pitchDeg, rollDeg, true);
}

// Original boot behaviour: browsers without an explicit permission prompt
// can attach listeners immediately.
export function autoAttachSensors() {
  if (typeof DeviceMotionEvent !== 'undefined' &&
      typeof DeviceMotionEvent.requestPermission !== 'function') {
    startCalibrationSampling(true);
    window.addEventListener('devicemotion', onDeviceMotion, true);
    window.addEventListener('deviceorientation', onDeviceOrientationFallback, true);
  }
}
