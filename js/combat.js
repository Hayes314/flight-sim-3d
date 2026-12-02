import { sim } from './state.js';
import { addLog, showEventBanner } from './ui.js';
import { triggerCrash } from './physics.js';

const rand = (min, max) => min + Math.random() * (max - min);
const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);
const wrap = (deg) => ((deg + 180) % 360 + 360) % 360 - 180;

function makeEnemy(index) {
  const angle = (-0.75 + index * 0.5) + sim.heading * Math.PI / 180;
  const distance = 1500 + index * 420;
  return {
    id: sim.combat.nextEnemyId++,
    x: sim.posX + Math.sin(angle) * distance,
    y: Math.max(900, sim.posY + 150 + index * 90),
    z: sim.posZ + Math.cos(angle) * distance,
    heading: (sim.heading + 180 + (Math.random() - 0.5) * 40 + 360) % 360,
    speed: 118 + Math.random() * 18,
    hp: 60,
    maxHp: 60,
    alive: true,
    lastFireAt: 0,
    phase: Math.random() * Math.PI * 2
  };
}

export function startCombat() {
  const c = sim.combat;
  c.active = true;
  c.health = 100;
  c.maxHealth = 100;
  c.score = 0;
  c.enemies = [];
  c.missiles = [];
  c.tracers = [];
  c.effects = [];
  c.target = null;
  c.targetLocked = false;
  c.missileCount = 6;
  c.gunHeat = 0;
  c.gunHeld = false;
  c.victory = false;
  c.damageFlash = 0;
  c.nextEnemyId = 1;
  c.lastShotAt = 0;

  for (let i = 0; i < 4; i++) {
    const enemy = makeEnemy(i);
    // Give the player a few seconds before the first hostile burst.
    enemy.lastFireAt = performance.now() + 3000 + i * 1100;
    c.enemies.push(enemy);
  }
  addLog('⚔️ 戰鬥空域已進入：4 架敵機接近，鎖定目標後開火', 'crit');
  showEventBanner('敵機接近 · F 飛彈 / 按住 G 機砲', 'crit', 6200);
}

export function stopCombat() {
  sim.combat.active = false;
  sim.combat.gunHeld = false;
}

function spawnEffect(x, y, z, size = 16, color = '#ffaa00') {
  sim.combat.effects.push({
    x, y, z,
    life: 0.85,
    maxLife: 0.85,
    size,
    color
  });
}

function damageEnemy(enemy, amount) {
  if (!enemy || !enemy.alive) return;
  enemy.hp -= amount;
  if (enemy.hp <= 0) {
    enemy.alive = false;
    sim.combat.score += 100;
    spawnEffect(enemy.x, enemy.y, enemy.z, 32, '#ffaa00');
    addLog(`💥 擊落敵機！目前分數 ${sim.combat.score}`, 'good');
    if (sim.combat.enemies.every((e) => !e.alive)) {
      sim.combat.victory = true;
      addLog('🏆 空域已淨空：所有敵機已擊落！', 'good');
      showEventBanner('任務成功：空域已淨空', 'good', 8000);
    }
  } else {
    spawnEffect(enemy.x, enemy.y, enemy.z, 7, '#ff5d7a');
  }
}

function hitPlayer(amount, source) {
  const c = sim.combat;
  if (c.health <= 0) return;
  c.health = Math.max(0, c.health - amount);
  c.damageFlash = 0.55;
  addLog(`⚠️ 遭 ${source} 命中！機體結構 ${Math.round(c.health)}%`, 'crit');
  if (c.health <= 0) {
    triggerCrash('遭敵機火力擊落，機體結構失效。');
  }
}

export function fireGun() {
  const c = sim.combat;
  if (!c.active || sim.crashed) return;
  const target = c.target;
  const targetVec = target && target.alive
    ? { x: target.x - sim.posX, y: target.y - sim.posY, z: target.z - sim.posZ }
    : null;
  const headingRad = sim.heading * Math.PI / 180;
  const forward = { x: Math.sin(headingRad), y: 0, z: Math.cos(headingRad) };
  const end = targetVec
    ? { x: target.x, y: target.y, z: target.z }
    : { x: sim.posX + forward.x * 600, y: sim.posY, z: sim.posZ + forward.z * 600 };

  c.tracers.push({
    x1: sim.posX, y1: sim.posY + 1.5, z1: sim.posZ,
    x2: end.x, y2: end.y, z2: end.z,
    life: 0.12, maxLife: 0.12
  });

  if (targetVec) {
    const distance = Math.hypot(targetVec.x, targetVec.z);
    const dot = (targetVec.x * forward.x + targetVec.z * forward.z) / (distance || 1);
    if (distance < 850 && dot > 0.97) damageEnemy(target, 4 + Math.random() * 3);
  }
  c.gunHeat = Math.min(1, c.gunHeat + 0.08);
}

export function fireMissile() {
  const c = sim.combat;
  const target = c.target;
  const now = performance.now();
  if (!c.active || sim.crashed || !target || !target.alive) return false;
  if (c.missileCount <= 0 || now - c.lastShotAt < 1400) return false;

  c.missileCount -= 1;
  c.lastShotAt = now;
  c.missiles.push({
    x: sim.posX,
    y: sim.posY + 1.2,
    z: sim.posZ,
    vx: Math.sin(sim.heading * Math.PI / 180) * 80,
    vy: 0,
    vz: Math.cos(sim.heading * Math.PI / 180) * 80,
    targetId: target.id,
    life: 0,
    trail: []
  });
  addLog(`🚀 飛彈發射（剩餘 ${c.missileCount} 枚）`);
  return true;
}

export function updateCombat(dt, now) {
  const c = sim.combat;
  if (!c.active) return;

  c.damageFlash = Math.max(0, c.damageFlash - dt);
  c.gunHeat = Math.max(0, c.gunHeat - dt * 0.35);

  if (c.gunHeld && now - (c.lastGunAt || 0) > 80) {
    c.lastGunAt = now;
    fireGun();
  }

  let nearest = null;
  let nearestDot = -2;

  for (const enemy of c.enemies) {
    if (!enemy.alive) continue;
    if (!sim.crashed) {
      const dx = sim.posX - enemy.x;
      const dz = sim.posZ - enemy.z;
      const distance = Math.hypot(dx, dz);
      const desiredHeading = Math.atan2(dx, dz) * 180 / Math.PI;
      const turn = clamp(wrap(desiredHeading - enemy.heading), -24 * dt, 24 * dt);
      enemy.heading = (enemy.heading + turn + 360) % 360;

      const desiredAlt = sim.posY + Math.sin(now / 1100 + enemy.phase) * 90;
      const targetSpeed = distance > 380 ? enemy.speed : enemy.speed * 0.75;
      const hdg = enemy.heading * Math.PI / 180;
      enemy.x += Math.sin(hdg) * targetSpeed * dt;
      enemy.z += Math.cos(hdg) * targetSpeed * dt;
      enemy.y += clamp(desiredAlt - enemy.y, -9, 9) * dt;

      if (distance < 1500 && distance > 180 && now - enemy.lastFireAt > rand(3500, 6200)) {
        enemy.lastFireAt = now;
        c.tracers.push({
          x1: enemy.x, y1: enemy.y, z1: enemy.z,
          x2: sim.posX, y2: sim.posY, z2: sim.posZ,
          life: 0.16, maxLife: 0.16,
          hostile: true
        });
        if (Math.random() < 0.42) hitPlayer(rand(4, 11), '敵機機砲');
        else addLog('⚠️ 敵機開火，彈道從機身附近掠過！', 'warn');
      }

      const toEnemyX = enemy.x - sim.posX;
      const toEnemyZ = enemy.z - sim.posZ;
      const forwardX = Math.sin(sim.heading * Math.PI / 180);
      const forwardZ = Math.cos(sim.heading * Math.PI / 180);
      const dist = Math.hypot(toEnemyX, toEnemyZ);
      const dot = (toEnemyX * forwardX + toEnemyZ * forwardZ) / (dist || 1);
      if (dot > nearestDot && dot > 0.35 && dist < 3200) {
        nearest = enemy;
        nearestDot = dot;
      }
    }
  }

  c.target = nearest;
  c.targetLocked = !!nearest && Math.hypot(nearest.x - sim.posX, nearest.z - sim.posZ) < 1500 && nearestDot > 0.93;

  for (const missile of c.missiles) {
    missile.life += dt;
    const target = c.enemies.find((e) => e.id === missile.targetId && e.alive);
    if (target) {
      const dx = target.x - missile.x;
      const dy = target.y - missile.y;
      const dz = target.z - missile.z;
      const distance = Math.hypot(dx, dy, dz);
      const speed = 300;
      missile.vx += (dx / (distance || 1) * speed - missile.vx) * 4 * dt;
      missile.vy += (dy / (distance || 1) * speed - missile.vy) * 4 * dt;
      missile.vz += (dz / (distance || 1) * speed - missile.vz) * 4 * dt;
      if (distance < 38) {
        missile.life = 99;
        damageEnemy(target, 80);
        spawnEffect(target.x, target.y, target.z, 28, '#ff3b5c');
      }
    }
    missile.x += missile.vx * dt;
    missile.y += missile.vy * dt;
    missile.z += missile.vz * dt;
    missile.trail.push({ x: missile.x, y: missile.y, z: missile.z });
    if (missile.trail.length > 8) missile.trail.shift();
  }
  c.missiles = c.missiles.filter((m) => m.life < 8);

  for (const tracer of c.tracers) tracer.life -= dt;
  c.tracers = c.tracers.filter((t) => t.life > 0);

  for (const effect of c.effects) effect.life -= dt;
  c.effects = c.effects.filter((e) => e.life > 0);
}
