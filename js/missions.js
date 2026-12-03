import { sim } from './state.js';
import { addLog, showEventBanner, hideCrashOverlay } from './ui.js';
import { configureWeather } from './weather.js';
import { configureCarrier } from './carrier.js';
import { startCombat, stopCombat } from './combat.js';
import { resetRandomEvents } from './events.js';
import { resetToTakeoff, resetToApproach } from './physics.js';

const R2D = 180 / Math.PI;

function resetFlightForMission() {
  sim.crashed = false;
  sim.crashReason = '';
  hideCrashOverlay();
  sim.buffetOffsetX = 0;
  sim.buffetOffsetY = 0;
  sim.isStalling = false;
  sim.stallWingDropDir = 1;
  sim.bounceCount = 0;
  sim.gearCompression = 0;
  sim.tireSmokeTimer = 0;
  sim.gLoad = 1;
  sim.aoa = 0;
  sim.verticalSpeed = 0;
  sim.braking = false;
  sim.explosionParticles = [];
  sim.engineHealth = 1;
  sim.controlHealth = 1;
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
  sim.mission.complete = false;
  sim.mission.navIndex = 0;
  sim.mission.startTime = performance.now();
  sim.mission.progress = 0;
}

function setMode(mode, environment, name) {
  sim.mode = mode;
  sim.environment = environment;
  sim.mission.type = mode;
  sim.mission.name = name;
}

export function startPointMission() {
  resetFlightForMission();
  stopCombat();
  sim.carrier.active = false;
  setMode('point', 'land', '點對點導航');
  sim.posX = 0;
  sim.posY = 1400;
  sim.posZ = 3000;
  sim.heading = 0;
  sim.pitch = 0;
  sim.roll = 0;
  sim.throttle = 0.58;
  sim.airspeed = 135;
  sim.onGround = false;
  sim.gearDown = false;
  sim.flapsLevel = 0;
  sim.mission.route = [
    { name: 'NAV 1', x: 0, y: 1150, z: 6200 },
    { name: 'NAV 2', x: 2200, y: 950, z: 9800 },
    { name: 'DEST', x: -1200, y: 720, z: 14200 }
  ];
  sim.mission.navIndex = 0;
  sim.mission.navDistance = 0;
  sim.mission.navBearing = 0;
  configureWeather('point');
  resetRandomEvents();
  addLog('🧭 點對點任務：依序通過 NAV 1 → NAV 2 → DEST 三個航點', 'good');
  showEventBanner('點對點任務：3 個航點等待通過', 'good', 6500);
}

export function startWarMission() {
  resetFlightForMission();
  sim.carrier.active = false;
  setMode('war', 'land', '戰爭模式');
  sim.posX = 0;
  sim.posY = 1700;
  sim.posZ = 3600;
  sim.heading = 0;
  sim.pitch = 0;
  sim.roll = 0;
  sim.throttle = 0.72;
  sim.airspeed = 180;
  sim.onGround = false;
  sim.gearDown = false;
  sim.flapsLevel = 0;
  sim.mission.route = [];
  sim.mission.navDistance = 0;
  configureWeather('combat');
  resetRandomEvents();
  startCombat();
  addLog('⚔️ 戰爭模式啟動：尋找並擊落 4 架敵機', 'crit');
}

export function startCarrierMission() {
  resetFlightForMission();
  stopCombat();
  setMode('carrier', 'sea', '海上軍艦降落');
  configureCarrier({ z: 3200, speed: 5.5, deckY: 18 });
  sim.posX = 0;
  sim.posY = 190;
  sim.posZ = 1500;
  sim.heading = 0;
  sim.pitch = -1.5;
  sim.roll = 0;
  sim.throttle = 0.42;
  sim.airspeed = 128;
  sim.verticalSpeed = -3.2;
  sim.onGround = false;
  sim.gearDown = true;
  sim.flapsLevel = 2;
  sim.mission.route = [];
  sim.mission.navDistance = Math.max(0, sim.carrier.z - sim.posZ);
  sim.mission.navBearing = 0;
  configureWeather('carrier');
  resetRandomEvents();
  addLog('🚢 海上軍艦降落：對準航艦甲板，保持 3° 下滑道', 'good');
  showEventBanner('海上降落：航艦正在前進，對準甲板中心線', 'warn', 6500);
}

export function updateMission(dt, now) {
  const mission = sim.mission;
  if (sim.mode === 'point' && !mission.complete) {
    const wp = mission.route[mission.navIndex];
    if (!wp) {
      mission.complete = true;
      mission.progress = 1;
      return;
    }
    const dx = wp.x - sim.posX;
    const dz = wp.z - sim.posZ;
    const distance = Math.hypot(dx, dz);
    mission.navDistance = distance;
    mission.navBearing = (Math.atan2(dx, dz) * R2D + 360) % 360;
    if (distance < 280 && Math.abs(sim.posY - wp.y) < 600) {
      addLog(`✅ 通過航點 ${wp.name}`, 'good');
      showEventBanner(`通過 ${wp.name}`, 'good', 3000);
      mission.navIndex += 1;
      mission.progress = mission.navIndex / mission.route.length;
      if (mission.navIndex >= mission.route.length) {
        mission.complete = true;
        mission.progress = 1;
        addLog('🏁 點對點任務完成！所有航點已通過', 'good');
        showEventBanner('點對點任務完成！', 'good', 7500);
      }
    }
  } else if (sim.mode === 'war' && sim.combat.victory && !mission.complete) {
    mission.complete = true;
    mission.progress = 1;
  } else if (sim.mode === 'carrier' && sim.carrier.landed && !mission.complete) {
    mission.complete = true;
    mission.progress = 1;
    addLog('🏁 海上軍艦降落任務完成！', 'good');
    showEventBanner('成功著艦！任務完成', 'good', 7500);
  }

  if (sim.mode === 'point' && mission.route[mission.navIndex]) {
    mission.navDistance = Math.hypot(
      mission.route[mission.navIndex].x - sim.posX,
      mission.route[mission.navIndex].z - sim.posZ
    );
  }
}

export function retryCurrentMission() {
  if (sim.mode === 'point') startPointMission();
  else if (sim.mode === 'war') startWarMission();
  else if (sim.mode === 'carrier') startCarrierMission();
  else if (sim.mode === 'approach') resetToApproach();
  else resetToTakeoff();
}
