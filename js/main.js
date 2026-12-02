import { sim } from './state.js';
import { userCfg, defaultConfig, loadSavedConfig, saveConfig } from './config.js';
import { el } from './dom.js';
import { generate3DWorld } from './world.js';
import { enableFlightSensors, startCalibrationSampling, autoAttachSensors } from './sensors.js';
import { updatePhysics, resetToTakeoff, resetToApproach } from './physics.js';
import { resizeCanvas, render3DScene } from './renderer.js';
import { resetTiltFilter } from './attitude.js';
import { updateWeather } from './weather.js';
import { updateEvents } from './events.js';
import { updateCombat, fireMissile } from './combat.js';
import { updateMission, startPointMission, startWarMission, startCarrierMission, retryCurrentMission } from './missions.js';
import { updateCarrier } from './carrier.js';
import {
  addLog,
  syncConfigToUI,
  updateThrottleFromClientY,
  updateTelemetryUI,
  syncTiltModeUI
} from './ui.js';

function bindConfigListeners() {
  el.cfgGripMode.addEventListener('change', () => {
    userCfg.gripMode = el.cfgGripMode.value;
    if (sim.sensorActive) startCalibrationSampling(false);
  });
  el.cfgDirectTilt.addEventListener('change', () => {
    userCfg.directTilt = el.cfgDirectTilt.checked;
    resetTiltFilter();
    syncTiltModeUI();
    addLog(
      userCfg.directTilt
        ? '已啟用 1:1 對位模式 (真實 = 機體 = 畫面)'
        : '已切換舊手感模式 (靈敏度/曲線/死區/平滑生效)',
      'good'
    );
  });
  el.cfgCurveMode.addEventListener('change', () => { userCfg.curveMode = el.cfgCurveMode.value; });
  el.cfgInvertPitch.addEventListener('change', () => { userCfg.invertPitch = el.cfgInvertPitch.checked; });
  el.cfgInvertRoll.addEventListener('change', () => { userCfg.invertRoll = el.cfgInvertRoll.checked; });
  el.cfgRandomEvents.addEventListener('change', () => {
    userCfg.randomEvents = el.cfgRandomEvents.checked;
    sim.events.enabled = userCfg.randomEvents;
    sim.events.nextAt = performance.now() + 12000;
    addLog(userCfg.randomEvents ? '已啟用隨機突發事件' : '已停用隨機突發事件');
  });

  el.cfgPitchSens.addEventListener('input', () => {
    userCfg.pitchSens = parseFloat(el.cfgPitchSens.value);
    el.lblPitchSens.textContent = `${userCfg.pitchSens.toFixed(1)}x`;
  });
  el.cfgRollSens.addEventListener('input', () => {
    userCfg.rollSens = parseFloat(el.cfgRollSens.value);
    el.lblRollSens.textContent = `${userCfg.rollSens.toFixed(1)}x`;
  });
  el.cfgDeadzone.addEventListener('input', () => {
    userCfg.deadzone = parseFloat(el.cfgDeadzone.value);
    el.lblDeadzone.textContent = `${userCfg.deadzone.toFixed(1)}°`;
  });
  el.cfgSmooth.addEventListener('input', () => {
    userCfg.smooth = parseFloat(el.cfgSmooth.value);
    el.lblSmooth.textContent = userCfg.smooth.toFixed(2);
  });

  el.btnSaveCfg.addEventListener('click', () => {
    saveConfig();
    addLog('已儲存裝置手動設定', 'good');
  });

  el.btnDefaultCfg.addEventListener('click', () => {
    Object.assign(userCfg, defaultConfig);
    syncConfigToUI();
    addLog('已恢復預設裝置參數');
  });
}

function bindCameraTabs() {
  document.querySelectorAll('.cam-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.cam-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      sim.cameraMode = btn.dataset.cam;
    });
  });
}

function bindThrottle() {
  let draggingThrottle = false;

  el.throttleTrack.addEventListener('pointerdown', (e) => {
    draggingThrottle = true;
    el.throttleTrack.setPointerCapture(e.pointerId);
    updateThrottleFromClientY(e.clientY);
  });
  el.throttleTrack.addEventListener('pointermove', (e) => {
    if (draggingThrottle) updateThrottleFromClientY(e.clientY);
  });
  el.throttleTrack.addEventListener('pointerup', (e) => {
    draggingThrottle = false;
    el.throttleTrack.releasePointerCapture(e.pointerId);
  });
}

function bindStickDrag() {
  el.hudWrap.addEventListener('pointerdown', (e) => {
    if (sim.crashed) return;
    sim.isDraggingStick = true;
    el.hudWrap.setPointerCapture(e.pointerId);
    sim.stickCenterX = e.clientX;
    sim.stickCenterY = e.clientY;
    sim.stickOffsetX = 0;
    sim.stickOffsetY = 0;
  });
  el.hudWrap.addEventListener('pointermove', (e) => {
    if (!sim.isDraggingStick) return;
    sim.stickOffsetX = Math.max(-120, Math.min(120, e.clientX - sim.stickCenterX));
    sim.stickOffsetY = Math.max(-120, Math.min(120, e.clientY - sim.stickCenterY));
  });
  el.hudWrap.addEventListener('pointerup', (e) => {
    sim.isDraggingStick = false;
    sim.stickOffsetX = 0;
    sim.stickOffsetY = 0;
    el.hudWrap.releasePointerCapture(e.pointerId);
  });
}

function bindKeyboard() {
  window.addEventListener('keydown', (e) => {
    sim.keys[e.code] = true;
    if (e.code === 'Space') sim.braking = true;
    if (sim.mode === 'war') {
      if (e.code === 'KeyF' && !e.repeat) fireMissile();
      if (e.code === 'KeyG') sim.combat.gunHeld = true;
    }
  });
  window.addEventListener('keyup', (e) => {
    sim.keys[e.code] = false;
    if (e.code === 'Space') sim.braking = false;
    if (e.code === 'KeyG') sim.combat.gunHeld = false;
  });
}

function bindButtons() {
  el.btnStartSensor.addEventListener('click', enableFlightSensors);
  el.btnCalibrate.addEventListener('click', () => startCalibrationSampling(false));

  el.btnTakeoffReset.addEventListener('click', resetToTakeoff);
  el.btnApproachReset.addEventListener('click', resetToApproach);
  el.btnOverlayTakeoff.addEventListener('click', resetToTakeoff);
  el.btnOverlayApproach.addEventListener('click', resetToApproach);
  el.btnOverlayRetry.addEventListener('click', retryCurrentMission);
  el.btnPointMission.addEventListener('click', startPointMission);
  el.btnWarMission.addEventListener('click', startWarMission);
  el.btnCarrierMission.addEventListener('click', startCarrierMission);

  el.btnFireMissile.addEventListener('click', fireMissile);
  el.btnFireGun.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    sim.combat.gunHeld = true;
  });
  const stopGun = () => { sim.combat.gunHeld = false; };
  el.btnFireGun.addEventListener('pointerup', stopGun);
  el.btnFireGun.addEventListener('pointercancel', stopGun);
  el.btnFireGun.addEventListener('pointerleave', stopGun);

  el.btnGear.addEventListener('click', () => {
    if (sim.onGround) {
      addLog('地面狀態無法收起起落架！', 'crit');
      return;
    }
    sim.gearDown = !sim.gearDown;
    el.btnGear.textContent = sim.gearDown ? '🛞 起落架: 放下' : '🛞 起落架: 收起';
    addLog(sim.gearDown ? '起落架已放下' : '起落架已收起 (減少飛行阻力)');
  });

  el.btnFlaps.addEventListener('click', () => {
    sim.flapsLevel = (sim.flapsLevel + 1) % 3;
    const degs = ['0°', '15°', '30°'];
    el.btnFlaps.textContent = `🪽 襟翼: ${degs[sim.flapsLevel]}`;
    addLog(`襟翼設定為 ${degs[sim.flapsLevel]}`);
  });

  el.btnBrake.addEventListener('pointerdown', () => { sim.braking = true; });
  el.btnBrake.addEventListener('pointerup', () => { sim.braking = false; });
  el.btnClearLog.addEventListener('click', () => { el.eventLog.innerHTML = ''; });
}

function bindSimSliders() {
  el.simPitchSlider.addEventListener('input', () => {
    const v = parseFloat(el.simPitchSlider.value);
    el.simPitchTxt.textContent = `${v}°`;
    if (!sim.sensorActive) sim.rawPitch = v;
  });
  el.simRollSlider.addEventListener('input', () => {
    const v = parseFloat(el.simRollSlider.value);
    el.simRollTxt.textContent = `${v}°`;
    if (!sim.sensorActive) sim.rawRoll = v;
  });
}

function bindWindowEvents() {
  window.addEventListener('resize', resizeCanvas);
  window.addEventListener('orientationchange', () => {
    if (sim.sensorActive) {
      setTimeout(() => startCalibrationSampling(true), 250);
    }
  });
}

let lastFrameTime = performance.now();

function mainLoop(now) {
  const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
  lastFrameTime = now;

  updateWeather(dt, now);
  updateEvents(dt, now);
  updateCombat(dt, now);
  updateCarrier(dt);
  updatePhysics(now);
  updateMission(dt, now);
  render3DScene();
  updateTelemetryUI();
  requestAnimationFrame(mainLoop);
}

function init() {
  generate3DWorld();
  loadSavedConfig();
  syncConfigToUI();

  resizeCanvas();
  bindCameraTabs();
  bindThrottle();
  bindStickDrag();
  bindKeyboard();
  bindButtons();
  bindSimSliders();
  bindConfigListeners();
  bindWindowEvents();

  resetToTakeoff();

  autoAttachSensors();

  requestAnimationFrame(mainLoop);
}

init();
