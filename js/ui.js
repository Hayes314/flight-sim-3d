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


let eventBannerTimer = 0;

export function showEventBanner(text, level = 'warn', duration = 5200) {
  if (!el.eventBanner) return;
  el.eventBannerText.textContent = text;
  el.eventBannerIcon.textContent = level === 'crit' ? '💥' : level === 'good' ? '✅' : '⚠️';
  el.eventBanner.className = `event-banner ${level}`;
  el.eventBanner.hidden = false;
  window.clearTimeout(eventBannerTimer);
  eventBannerTimer = window.setTimeout(() => {
    el.eventBanner.hidden = true;
  }, duration);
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
  el.cfgRandomEvents.checked = userCfg.randomEvents;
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
  sim.events.enabled = userCfg.randomEvents;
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



const MODE_LABELS = {
  takeoff: '跑道起飛',
  approach: '進場降落',
  point: '點對點導航',
  war: '戰爭模式',
  carrier: '海上軍艦降落'
};

function turbulenceLabel(level) {
  if (level < 0.12) return '平靜';
  if (level < 0.25) return '輕微';
  if (level < 0.45) return '中度';
  if (level < 0.7) return '強烈';
  return '極強';
}

function formatMissionNav() {
  const m = sim.mission;
  if (sim.mode === 'point') {
    if (!m.route.length || m.complete) return '任務完成';
    return `${String(Math.round(m.navBearing)).padStart(3, '0')}° / ${(m.navDistance / 1852).toFixed(1)} NM`;
  }
  if (sim.mode === 'war') {
    const t = sim.combat.target;
    if (!t) return '搜尋目標中';
    const d = Math.hypot(t.x - sim.posX, t.z - sim.posZ);
    return `${sim.combat.targetLocked ? 'LOCK' : 'TRACK'} / ${Math.round(d)} m`;
  }
  if (sim.mode === 'carrier') {
    const dz = sim.carrier.z - sim.posZ;
    const dx = sim.carrier.x - sim.posX;
    return `${String(Math.round((Math.atan2(dx, dz) * 180 / Math.PI + 360) % 360)).padStart(3, '0')}° / ${Math.round(Math.hypot(dx, dz))} m`;
  }
  return '跑道 09R';
}

export function updateMissionUI() {
  const m = sim.mission;
  const w = sim.weather;
  const label = MODE_LABELS[sim.mode] || '自由飛行';
  el.missionModeBadge.textContent = label;
  el.missionModeBadge.style.color = sim.mode === 'war' ? 'var(--hud-red)' : sim.mode === 'carrier' ? 'var(--hud-cyan)' : 'var(--hud-green)';

  let objective = '跑道起飛';
  let progress = 0;
  if (sim.mode === 'takeoff') {
    objective = sim.airspeed >= 95 && sim.onGround ? '抬輪起飛 (Vr)' : '加速至 95 kt 後抬輪';
    progress = Math.min(1, sim.airspeed / 95);
  } else if (sim.mode === 'approach') {
    objective = sim.onGround ? '已落地 · 減速滑行' : '對準跑道 09R 降落';
    progress = sim.onGround ? 1 : Math.max(0, 1 - sim.posY / 600);
  } else if (sim.mode === 'point') {
    const wp = m.route[m.navIndex];
    objective = m.complete ? '任務完成：所有航點通過' : wp ? `通過 ${wp.name} (${m.navIndex + 1}/${m.route.length})` : '導航完成';
    progress = m.complete ? 1 : m.progress;
  } else if (sim.mode === 'war') {
    const total = sim.combat.enemies.length;
    const killed = sim.combat.enemies.filter((e) => !e.alive).length;
    objective = sim.combat.victory ? '空域淨空 · 任務完成' : `擊落敵機 ${killed}/${total} · 保持機動`;
    progress = total ? killed / total : 0;
  } else if (sim.mode === 'carrier') {
    objective = sim.carrier.landed ? '成功著艦 · 任務完成' : '對準航艦甲板降落';
    progress = sim.carrier.landed ? 1 : Math.max(0, 1 - sim.posY / 220);
  }

  el.missionObjective.textContent = objective;
  el.missionNav.textContent = formatMissionNav();
  el.missionWind.textContent = `${String(Math.round(w.fromDeg)).padStart(3, '0')}° / ${Math.round(w.windKt)} kt`;
  el.missionTurb.textContent = `${turbulenceLabel(w.turbulenceLevel)}${w.storm ? ' · 暴風雨' : ''}${w.rain > 0.2 ? ` · 雨 ${Math.round(w.rain * 100)}%` : ''}`;
  el.missionProgressBar.style.width = `${Math.round(progress * 100)}%`;

  el.combatRow.hidden = sim.mode !== 'war';
  el.combatPanel.hidden = sim.mode !== 'war';
  if (sim.mode === 'war') {
    const c = sim.combat;
    const alive = c.enemies.filter((e) => e.alive).length;
    el.combatHealth.textContent = `${Math.round(c.health)}%`;
    el.combatHealthBar.style.width = `${Math.max(0, c.health)}%`;
    el.combatEnemies.textContent = `${alive}`;
    el.combatMissiles.textContent = `${c.missileCount}`;
    el.combatScore.textContent = `${c.score}`;
    el.weaponStatus.textContent = c.target
      ? `${c.targetLocked ? 'LOCK' : 'TRACK'} · 飛彈 ${c.missileCount} · 機砲 ${Math.round(c.gunHeat * 100)}%`
      : `搜尋目標 · 飛彈 ${c.missileCount}`;
    el.btnFireMissile.disabled = !c.target || c.missileCount <= 0 || sim.crashed;
  } else {
    el.btnFireMissile.disabled = true;
  }

  if (el.damageFlash) {
    el.damageFlash.classList.toggle('active', sim.combat.damageFlash > 0);
  }

  if (el.btnOverlayRetry) {
    el.btnOverlayRetry.textContent = `🔁 重試${label}`;
  }

  el.cfgRandomEvents.checked = sim.events.enabled;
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
  } else if (sim.mission.complete) {
    el.phaseBadge.textContent = sim.mode === 'carrier' && sim.carrier.landed ? 'DECK LANDED' : 'MISSION COMPLETE';
    el.phaseBadge.style.color = 'var(--hud-green)';
    el.flightAlertText.textContent = '✅ MISSION COMPLETE';
    el.flightAlertText.style.color = 'var(--hud-green)';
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

  updateMissionUI();
}
