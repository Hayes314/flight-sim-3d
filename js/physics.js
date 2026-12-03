import { sim } from './state.js';
import { worldObjects } from './world.js';
import { el } from './dom.js';
import { addLog, updateThrottleUI, showCrashOverlay, hideCrashOverlay, showEventBanner } from './ui.js';
import { startCalibrationSampling } from './sensors.js';
import { updateControlTargets } from './attitude.js';
import { updateFlightModel } from './flightModel.js';
import { configureWeather } from './weather.js';
import { getCarrierDeckContact } from './carrier.js';
import { resetRandomEvents } from './events.js';

export function triggerCrash(reason) {
  if (sim.crashed) return;
  sim.crashed = true;
  sim.crashReason = reason;
  sim.airspeed = 0;
  sim.verticalSpeed = 0;
  sim.throttle = 0;
  updateThrottleUI();

  sim.explosionParticles = [];
  for (let i = 0; i < 45; i++) {
    sim.explosionParticles.push({
      x: sim.posX,
      y: Math.max(1, sim.posY + 2),
      z: sim.posZ,
      vx: (Math.random() - 0.5) * 35,
      vy: 5 + Math.random() * 25,
      vz: (Math.random() - 0.5) * 35,
      color: Math.random() > 0.4 ? '#ff3b5c' : '#ffaa00',
      life: 1.0
    });
  }

  showCrashOverlay(reason);
  addLog(`💥 空難 GAME OVER：${reason}`, 'crit');
}

export function resetToTakeoff() {
  sim.crashed = false;
  sim.crashReason = '';
  sim.mode = 'takeoff';
  sim.environment = 'land';
  sim.combat.active = false;
  sim.carrier.active = false;
  sim.mission.type = 'takeoff';
  sim.mission.name = '跑道起飛';
  sim.mission.complete = false;
  sim.mission.route = [];
  sim.mission.navIndex = 0;
  sim.engineHealth = 1;
  sim.controlRoll = 0;
  sim.controlPitch = 0;
  sim.targetBank = 0;
  sim.targetPitch = 0;
  sim.rollRate = 0;
  sim.pitchRate = 0;
  sim.flightPathAngle = 0;
  sim.lift = 0;
  sim.drag = 0;
  sim.thrust = 0;
  sim.justLiftedOff = false;
  sim.justStalled = false;
  configureWeather('calm');
  resetRandomEvents();
  hideCrashOverlay();

  sim.posX = 0;
  sim.posY = 0;
  sim.posZ = 80;
  sim.pitch = 0;
  sim.roll = 0;
  sim.heading = 0;
  sim.throttle = 0.0;
  sim.airspeed = 0;
  sim.verticalSpeed = 0;
  sim.aoa = 0;
  sim.gLoad = 1.0;

  sim.gearDown = true;
  sim.flapsLevel = 1;
  sim.braking = false;
  sim.onGround = true;
  sim.isStalling = false;
  sim.bounceCount = 0;
  sim.v1Announced = false;
  sim.vrAnnounced = false;

  if (sim.sensorActive) {
    startCalibrationSampling(true);
  }

  el.btnGear.textContent = '🛞 起落架: 放下';
  el.btnFlaps.textContent = '🪽 襟翼: 15°';
  el.simPitchSlider.value = 0;
  el.simPitchTxt.textContent = '0°';
  el.simRollSlider.value = 0;
  el.simRollTxt.textContent = '0°';
  updateThrottleUI();
  addLog('🛫 已就位跑道頭 (09R)：推滿油門加速至 95 kt 後拉桿抬輪起飛', 'good');
}

export function resetToApproach() {
  sim.crashed = false;
  sim.crashReason = '';
  sim.mode = 'approach';
  sim.environment = 'land';
  sim.combat.active = false;
  sim.carrier.active = false;
  sim.mission.type = 'approach';
  sim.mission.name = '進場降落';
  sim.mission.complete = false;
  sim.mission.route = [];
  sim.mission.navIndex = 0;
  sim.engineHealth = 1;
  sim.controlRoll = 0;
  sim.controlPitch = 0;
  sim.targetBank = 0;
  sim.targetPitch = 0;
  sim.rollRate = 0;
  sim.pitchRate = 0;
  sim.flightPathAngle = 0;
  sim.lift = 0;
  sim.drag = 0;
  sim.thrust = 0;
  sim.justLiftedOff = false;
  sim.justStalled = false;
  configureWeather('approach');
  resetRandomEvents();
  hideCrashOverlay();

  sim.posX = 0;
  sim.posY = 180;
  sim.posZ = -1600;
  sim.pitch = -1.5;
  sim.roll = 0;
  sim.heading = 0;
  sim.throttle = 0.42;
  sim.airspeed = 128;
  sim.verticalSpeed = -3.2;
  sim.onGround = false;
  sim.isStalling = false;
  sim.bounceCount = 0;
  sim.gearDown = true;
  sim.flapsLevel = 2;

  if (sim.sensorActive) {
    startCalibrationSampling(true);
  }

  el.btnGear.textContent = '🛞 起落架: 放下';
  el.btnFlaps.textContent = '🪽 襟翼: 30°';
  el.simPitchSlider.value = 0;
  el.simPitchTxt.textContent = '0°';
  el.simRollSlider.value = 0;
  el.simRollTxt.textContent = '0°';
  updateThrottleUI();
  addLog('🛬 已進入最終進場航道 (距離跑道頭 1,600m，高度 590 ft)', 'good');
}

export function check3DBuildingCollisions() {
  const planeHalfW = 8.5;
  const planeHalfH = 2.4;
  const planeHalfD = 6.5;

  let minDist = 99999;

  for (let i = 0; i < worldObjects.length; i++) {
    const obj = worldObjects[i];
    const dx = Math.abs(sim.posX - obj.x);
    const dz = Math.abs(sim.posZ - obj.z);
    const dist2D = Math.hypot(dx, dz);
    if (dist2D < minDist) minDist = dist2D;

    if (dx > obj.w * 0.5 + planeHalfW + 30 || dz > obj.d * 0.5 + planeHalfD + 30) continue;

    const overlapX = dx < (obj.w * 0.5 + planeHalfW);
    const overlapZ = dz < (obj.d * 0.5 + planeHalfD);
    const overlapY = (sim.posY - planeHalfH) < (obj.y + obj.h) && (sim.posY + planeHalfH) > obj.y;

    if (overlapX && overlapZ && overlapY) {
      triggerCrash(`空中撞擊「${obj.name}」(高度 ${Math.round(sim.posY * 3.28084)} ft，空速 ${Math.round(sim.airspeed)} kt)`);
      return;
    }
  }
  sim.nearestObjDist = minDist;
}

let lastTime = performance.now();

export function updatePhysics(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (sim.crashed) {
    for (const p of sim.explosionParticles) {
      p.x += p.vx * dt;
      p.y = Math.max(0, p.y + p.vy * dt);
      p.z += p.vz * dt;
      p.vy -= 18 * dt;
      p.life = Math.max(0, p.life - 0.35 * dt);
    }
    return;
  }

  if (sim.keys['ShiftLeft']) { sim.throttle = Math.min(1, sim.throttle + 0.45 * dt); updateThrottleUI(); }
  if (sim.keys['ControlLeft']) { sim.throttle = Math.max(0, sim.throttle - 0.45 * dt); updateThrottleUI(); }

  if (sim.onGround && sim.throttle > 0.7) {
    if (!sim.v1Announced && sim.airspeed >= 80) {
      sim.v1Announced = true;
      addLog('📢 V1 (80 kt) — 決定起飛速度');
    }
    if (!sim.vrAnnounced && sim.airspeed >= 95) {
      sim.vrAnnounced = true;
      addLog('📢 Vr (95 kt) — 請向後拉桿抬起機鼻離地！', 'good');
    }
  }

  const wasStalling = sim.isStalling;
  const wasOnGround = sim.onGround;

  updateControlTargets(dt);
  updateFlightModel(dt);

  if (!wasOnGround && sim.onGround) {
    addLog('🛬 接地 · 進入地面滾行', 'good');
  }
  if (sim.justLiftedOff) {
    addLog(`🛫 離地起飛成功！(Liftoff at ${Math.round(sim.airspeed)} kt)`, 'good');
  }

  // Vertical position is integrated after the flight model has produced a
  // physical climb rate. The landing/carrier checks below then see a coherent
  // altitude and vertical speed.
  if (!sim.onGround) {
    sim.posY += sim.verticalSpeed * dt;
  }

  if (sim.isStalling) {
    if (!wasStalling || sim.justStalled) {
      sim.stallWingDropDir = Math.random() < 0.5 ? -1 : 1;
      addLog(`⚠️ 氣動失速警告！AoA ${sim.aoa.toFixed(1)}°，空速 ${Math.round(sim.airspeed)} kt，請推桿低頭增速`, 'crit');
    }
    sim.buffetOffsetX = (Math.random() - 0.5) * 8;
    sim.buffetOffsetY = (Math.random() - 0.5) * 8;
  } else {
    sim.buffetOffsetX *= 0.7;
    sim.buffetOffsetY *= 0.7;
  }

  if (!sim.onGround && sim.environment === 'sea') {
    const contact = getCarrierDeckContact(sim.posX, sim.posZ);
    const sinkRateFpm = Math.abs(sim.verticalSpeed * 196.85);

    if (contact.overDeck && sim.posY <= contact.deckY + 1.0) {
      if (!sim.gearDown) {
        triggerCrash(`未放下起落架撞擊航艦甲板 (下降率 ${Math.round(sinkRateFpm)} fpm)！`);
        return;
      }
      if (Math.abs(sim.roll) > 20) {
        triggerCrash(`艦上降落翼尖擦地 (Roll ${sim.roll.toFixed(1)}°)！`);
        return;
      }
      if (sinkRateFpm > 1050) {
        triggerCrash(`重著艦結構崩潰 (${Math.round(sinkRateFpm)} fpm)！`);
        return;
      }
      if (Math.abs(contact.localX) > 22) {
        triggerCrash('偏離甲板中心線，撞上航艦結構！');
        return;
      }

      sim.posY = contact.deckY;
      sim.verticalSpeed = 0;
      sim.onGround = true;
      sim.gearCompression = 0.75;
      sim.tireSmokeTimer = 0.8;
      // Arresting wire: the aircraft is brought to a complete stop on deck.
      sim.airspeed = 0;
      sim.throttle = 0;
      sim.braking = false;
      sim.carrier.landed = true;
      updateThrottleUI();
      addLog(`🛩️ 成功著艦！下降率 ${Math.round(sinkRateFpm)} fpm，阻攔索捕捉，速度歸零`, 'good');
      showEventBanner('成功著艦 · 阻攔索已捕捉', 'good', 6500);
      addLog('🚢 減速並滑行至甲板停機區', 'good');
    } else if (sim.posY <= 0.3) {
      triggerCrash('墜入海中！航艦甲板未對準。');
      return;
    }
  }

  if (!sim.onGround && sim.environment !== 'sea' && sim.posY <= 0) {
    const sinkRateFpm = Math.abs(sim.verticalSpeed * 196.85);
    const onRunwaySurface = Math.abs(sim.posX) <= 28 && sim.posZ >= -50 && sim.posZ <= 2550;

    if (!sim.gearDown) {
      triggerCrash(`未放下起落架直接觸地 (下降率 ${Math.round(sinkRateFpm)} fpm)，機腹高速磨擦解體！`);
      return;
    }
    if (Math.abs(sim.roll) > 22) {
      triggerCrash(`機翼大角度傾斜觸地 (Roll ${sim.roll.toFixed(1)}°)，翼尖擦地導致翻覆墜毀！`);
      return;
    }
    if (sinkRateFpm > 1250) {
      triggerCrash(`重著陸結構崩潰！垂直下降率高達 ${Math.round(sinkRateFpm)} fpm，起落架折斷墜毀！`);
      return;
    }
    if (!onRunwaySurface && sim.airspeed > 65) {
      triggerCrash(`偏離跑道在野外崎嶇地形高速迫降 (${Math.round(sim.airspeed)} kt)！`);
      return;
    }

    if (sinkRateFpm > 480 || sim.pitch < -2.0) {
      sim.bounceCount += 1;
      const restitution = Math.min(0.68, 0.38 + (sinkRateFpm - 480) / 1600);
      sim.verticalSpeed = Math.abs(sim.verticalSpeed) * restitution;
      sim.posY = 0.4;
      sim.onGround = false;
      sim.gearCompression = 1.0;
      sim.tireSmokeTimer = 0.7;
      sim.pitch = Math.min(14, sim.pitch + 3.2);
      addLog(`⚠️ 落地彈跳 (Bounced Landing #${sim.bounceCount})！下降率 ${Math.round(sinkRateFpm)} fpm`, 'warn');
    } else {
      sim.posY = 0;
      sim.verticalSpeed = 0;
      sim.onGround = true;
      sim.gearCompression = 0.65;
      sim.tireSmokeTimer = 0.7;
      addLog(`🛬 主輪平穩接地！下降率 ${Math.round(sinkRateFpm)} fpm，請按煞車減速`, 'good');
    }
  }

  sim.gearCompression *= Math.pow(0.05, dt);
  if (sim.tireSmokeTimer > 0) sim.tireSmokeTimer = Math.max(0, sim.tireSmokeTimer - dt);

  const currentSpeedMps = sim.airspeed * 0.5144;
  const hdgRad = sim.heading * (Math.PI / 180);
  const wind = sim.weather;
  sim.posX += (Math.sin(hdgRad) * currentSpeedMps + (wind?.windX || 0)) * dt;
  sim.posZ += (Math.cos(hdgRad) * currentSpeedMps + (wind?.windZ || 0)) * dt;

  if (!sim.onGround && wind) {
    sim.posY += (wind.verticalGust || 0) * dt;
    sim.verticalSpeed += (wind.verticalGust || 0) * 0.06 * dt;
  }

  if (sim.environment === 'sea') {
    if (sim.onGround && sim.mode === 'carrier') {
      sim.posZ += sim.carrier.speed * dt;
      sim.posY = sim.carrier.deckY;
    }
    sim.nearestObjDist = Math.abs(sim.carrier.z - sim.posZ);
  } else {
    check3DBuildingCollisions();
  }
}

function processAxisInput(rawVal, zeroVal, deadzone, sensitivity, invert, curveMode) {
  let delta = wrapAngle(rawVal - zeroVal);
  if (Math.abs(delta) <= deadzone) return 0;
  delta = delta - Math.sign(delta) * deadzone;
  if (curveMode === 'expo') {
    const norm = Math.max(-1, Math.min(1, delta / 45));
    delta = (0.65 * norm + 0.35 * Math.pow(norm, 3)) * 45;
  }
  let result = delta * sensitivity;
  return invert ? -result : result;
}
