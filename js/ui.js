import { sim } from './state.js';
import { userCfg } from './config.js';
import { el } from './dom.js';
import { getActiveCamera } from './renderer.js';
import { getCalibratedTilt } from './attitude.js';
import { getCurrentStallSpeed } from './utils.js';

export function addLog(msg, level = 'normal') {
  const div = document.createElement('div');
  if (level === 'warn') div.className = 'log-warn';
  if (level === 'crit') div.className = 'log-crit';
  if (level === 'good') div.className = 'log-good';
  const timeStr = new Date().toTimeString().slice(0, 8);
  div.textContent = `[${timeStr}] ${msg}`;
  el.eventLog.prepend(div);
  if (el.eventLog.children.length > 40) {
    el.eventLog.removeChild(el.eventLog.lastChild);
  }
}

export function updateThrottleUI() {
  const pct = Math.round(sim.throttle * 100);
  el.throttleFill.style.height = `${pct}%`;
  el.throttleKnob.style.bottom = `${pct}%`;
  el.throttleValText.textContent = `${pct}%`;
}

export function updateThrottleFromClientY(clientY) {
  const rect = el.throttleTrack.getBoundingClientRect();
  sim.throttle = 1 - Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
  updateThrottleUI();
}

export function syncConfigToUI() {
  el.cfgGripMode.value = userCfg.gripMode;
  el.cfgDirectTilt.checked = userCfg.directTilt;
  el.cfgCurveMode.value = userCfg.curveMode;
  el.cfgInvertPitch.checked = userCfg.invertPitch;
  el.cfgInvertRoll.checked = userCfg.invertRoll;
  el.cfgPitchSens.value = userCfg.pitchSens;
  el.cfgRollSens.value = userCfg.rollSens;
  el.cfgDeadzone.value = userCfg.deadzone;
  el.cfgSmooth.value = userCfg.smooth;

  el.lblPitchSens.textContent = `${userCfg.pitchSens.toFixed(1)}x`;
  el.lblRollSens.textContent = `${userCfg.rollSens.toFixed(1)}x`;
  el.lblDeadzone.textContent = `${userCfg.deadzone.toFixed(1)}°`;
  el.lblSmooth.textContent = userCfg.smooth.toFixed(2);
  syncTiltModeUI();
}

export function syncTiltModeUI() {
  const direct = userCfg.directTilt;
  const controls = [
    el.cfgCurveMode,
    el.cfgPitchSens,
    el.cfgRollSens,
    el.cfgDeadzone,
    el.cfgSmooth
  ];

  for (const control of controls) {
    if (!control) continue;
    control.disabled = direct;
    const row = control.closest('.cfg-row');
    if (row) row.classList.toggle('is-disabled', direct);
  }

  if (el.directTiltNote) {
    el.directTiltNote.classList.toggle('is-off', !direct);
    el.directTiltNote.textContent = direct
      ? '啟用中：真實、機體與畫面傾角共用同一個變數；下方靈敏度／曲線／死區／平滑暫不套用。'
      : '已停用：使用下方靈敏度／曲線／死區與舊版平滑手感。';
  }
}

export function showCrashOverlay(reason) {
  el.crashReasonText.textContent = reason;
  el.crashOverlay.classList.add('visible');
}

export function hideCrashOverlay() {
  el.crashOverlay.classList.remove('visible');
}

export function updateTelemetryUI() {
  const stallSpd = Math.round(getCurrentStallSpeed());
  el.valAirspeed.textContent = `${Math.round(sim.airspeed)} / ${sim.onGround ? '95(Vr)' : stallSpd + '(Vs)'} kt`;
  el.valAirspeed.className = sim.isStalling ? 'val red' : 'val';

  const altFt = Math.round(sim.posY * 3.28084);
  el.valAltitude.textContent = `${altFt.toLocaleString()} ft`;
  el.valPitchAoa.textContent = `${sim.pitch >= 0 ? '+' : ''}${sim.pitch.toFixed(1)}° / ${sim.aoa.toFixed(1)}°`;
  el.valRoll.textContent = `${sim.roll >= 0 ? '+' : ''}${sim.roll.toFixed(1)}° / ${String(Math.round(sim.heading)).padStart(3, '0')}°`;
  // Canonical attitude: the same sim.pitch / sim.roll that flight and camera use.
  el.valRawGrav.textContent = `${sim.pitch >= 0 ? '+' : ''}${sim.pitch.toFixed(1)}° / ${sim.roll >= 0 ? '+' : ''}${sim.roll.toFixed(1)}°`;

  if (sim.autoCalibrated) {
    el.valZeroPoint.textContent = `${sim.zeroPitch.toFixed(1)}° / ${sim.zeroRoll.toFixed(1)}°`;
  }

  const vsiFpm = Math.round((sim.verticalSpeed * 196.85) / 10) * 10;
  el.valVsi.textContent = `${vsiFpm >= 0 ? '+' : ''}${vsiFpm} fpm`;
  el.valNearestObj.textContent = `${Math.round(sim.nearestObjDist)} m`;
  el.valNearestObj.className = sim.nearestObjDist < 65 ? 'val red' : 'val cyan';

  if (el.valAlignRoll) {
    const real = getCalibratedTilt();
    const screenRoll = getActiveCamera().roll * (180 / Math.PI);
    const fmt = (value) => `${value >= 0 ? '+' : ''}${value.toFixed(1)}°`;
    el.valAlignRoll.textContent = sim.sensorActive && sim.autoCalibrated
      ? `${fmt(real.roll)} / ${fmt(sim.roll)} / ${fmt(screenRoll)}`
      : `-- / ${fmt(sim.roll)} / ${fmt(screenRoll)}`;
    el.valAlignRoll.className = sim.sensorActive && sim.autoCalibrated
      ? 'val'
      : 'val amber';
  }

  if (sim.crashed) {
    el.phaseBadge.textContent = 'CRASHED';
    el.phaseBadge.style.color = 'var(--hud-red)';
    el.flightAlertText.textContent = '💥 AIRCRAFT CRASHED';
    el.flightAlertText.style.color = 'var(--hud-red)';
  } else if (sim.isStalling) {
    el.phaseBadge.textContent = 'STALLING';
    el.phaseBadge.style.color = 'var(--hud-red)';
    el.flightAlertText.textContent = '⚠️ STALL WARNING';
    el.flightAlertText.style.color = 'var(--hud-red)';
  } else if (sim.onGround) {
    el.phaseBadge.textContent = sim.airspeed > 5 ? 'TAKEOFF ROLL' : 'RUNWAY IDLE';
    el.phaseBadge.style.color = 'var(--hud-amber)';
    el.flightAlertText.textContent = sim.airspeed >= 95 ? '🛫 ROTATE (Vr)' : 'GROUND OPS';
    el.flightAlertText.style.color = 'var(--hud-green)';
  } else {
    el.phaseBadge.textContent = 'AIRBORNE 3D';
    el.phaseBadge.style.color = 'var(--hud-cyan)';
    el.flightAlertText.textContent = 'NORMAL FLIGHT';
    el.flightAlertText.style.color = 'var(--hud-green)';
  }
}
