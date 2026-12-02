import { sim } from './state.js';
import { userCfg } from './config.js';
import { worldObjects, worldMountains } from './world.js';
import { el, ctx } from './dom.js';

export function resizeCanvas() {
  const rect = el.hudWrap.getBoundingClientRect();
  el.simCanvas.width = rect.width * window.devicePixelRatio;
  el.simCanvas.height = rect.height * window.devicePixelRatio;
}

// ================= 統一 3D 軟體透視投影引擎 =================
// 世界座標系：
// +X = 右方 (東方, 塔台位於 x = +95)
// +Y = 上方 (高度)
// +Z = 前方 (北方, heading = 0°)
// 螢幕座標：sx = cx + fx * scale (+fx 為螢幕右側)，sy = cy - fy * scale (+fy 為螢幕上方)
//
// 畫面左右方向約定：
// - +roll = 向右滾轉（右翼下沉、飛機右轉）
// - 攝影機跟著向右滾轉時，世界（地平線）在畫面上會逆時針旋轉：
//   地平線右端升高、左端降低（right side up）。
// 感測器輸入的正負號保持不變；這裡只修正「世界→相機」的 roll 旋轉方向。
export function worldToCameraSpace(wx, wy, wz, cam) {
  const dx = wx - cam.x;
  const dy = wy - cam.y;
  const dz = wz - cam.z;

  // 1. Yaw (偏航)
  const cosY = Math.cos(cam.yaw);
  const sinY = Math.sin(cam.yaw);
  const rx = dx * cosY - dz * sinY;
  const rz = dx * sinY + dz * cosY;

  // 2. Pitch (俯仰)
  const cosP = Math.cos(cam.pitch);
  const sinP = Math.sin(cam.pitch);
  const py = dy * cosP - rz * sinP;
  const pz = dy * sinP + rz * cosP;

  // 3. Roll (滾轉)
  // 相機向右滾轉 (+roll) 時，右側地平線應在畫面中升高。
  // 舊式用了相反的旋轉方向，會讓滾轉畫面左右顛倒。
  const cosR = Math.cos(cam.roll);
  const sinR = Math.sin(cam.roll);
  const fx = rx * cosR - py * sinR;
  const fy = rx * sinR + py * cosR;

  return { x: fx, y: fy, z: pz };
}

export function project3DPoint(wx, wy, wz, cam, fov, cx, cy) {
  const p = worldToCameraSpace(wx, wy, wz, cam);
  if (p.z <= 1.5) return null;
  const scale = fov / p.z;
  return {
    x: cx + p.x * scale,
    y: cy - p.y * scale,
    z: p.z,
    scale
  };
}

function drawClipped3DPolygon(worldVerts, cam, fov, cx, cy, fillStyle, strokeStyle = null, lineWidth = 1) {
  const nearZ = 2.0;
  const camVerts = worldVerts.map((v) => worldToCameraSpace(v[0], v[1], v[2], cam));
  const clipped = [];

  for (let i = 0; i < camVerts.length; i++) {
    const curr = camVerts[i];
    const prev = camVerts[(i + camVerts.length - 1) % camVerts.length];
    const currIn = curr.z >= nearZ;
    const prevIn = prev.z >= nearZ;

    if (currIn !== prevIn) {
      const t = (nearZ - prev.z) / (curr.z - prev.z);
      clipped.push({
        x: prev.x + (curr.x - prev.x) * t,
        y: prev.y + (curr.y - prev.y) * t,
        z: nearZ
      });
    }
    if (currIn) {
      clipped.push(curr);
    }
  }

  if (clipped.length < 3) return;

  ctx.beginPath();
  for (let i = 0; i < clipped.length; i++) {
    const s = fov / clipped[i].z;
    const sx = cx + clipped[i].x * s;
    const sy = cy - clipped[i].y * s;
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  }
  ctx.closePath();

  if (fillStyle) {
    ctx.fillStyle = fillStyle;
    ctx.fill();
  }
  if (strokeStyle) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function drawProjectedQuad(pts, fillStyle, strokeStyle = null, lineWidth = 1) {
  if (pts.some((p) => p === null)) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].x, pts[i].y);
  }
  ctx.closePath();
  if (fillStyle) {
    ctx.fillStyle = fillStyle;
    ctx.fill();
  }
  if (strokeStyle) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function draw3DGroundAndHorizon(cam, fov, cx, cy, dpr) {
  const horizonDist = 24000;
  const gVerts = [
    [cam.x - horizonDist, 0, cam.z - horizonDist],
    [cam.x + horizonDist, 0, cam.z - horizonDist],
    [cam.x + horizonDist, 0, cam.z + horizonDist],
    [cam.x - horizonDist, 0, cam.z + horizonDist]
  ];
  drawClipped3DPolygon(gVerts, cam, fov, cx, cy, '#192b1a', '#00ff88', 1.4 * dpr);

  const gridStep = 500;
  const gridRange = 5000;
  const startX = Math.floor((cam.x - gridRange) / gridStep) * gridStep;
  const endX = Math.floor((cam.x + gridRange) / gridStep) * gridStep;
  const startZ = Math.floor((cam.z - gridRange) / gridStep) * gridStep;
  const endZ = Math.floor((cam.z + gridRange) / gridStep) * gridStep;

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1 * dpr;

  for (let gx = startX; gx <= endX; gx += gridStep) {
    const p1 = worldToCameraSpace(gx, 0.02, startZ, cam);
    const p2 = worldToCameraSpace(gx, 0.02, endZ, cam);
    drawClipped3DLine(p1, p2, fov, cx, cy);
  }
  for (let gz = startZ; gz <= endZ; gz += gridStep) {
    const p1 = worldToCameraSpace(startX, 0.02, gz, cam);
    const p2 = worldToCameraSpace(endX, 0.02, gz, cam);
    drawClipped3DLine(p1, p2, fov, cx, cy);
  }

  for (let i = 0; i < worldMountains.length; i++) {
    const m = worldMountains[i];
    const b = m.baseHalf;
    drawClipped3DPolygon(
      [[m.x - b, 0, m.z], [m.x, 0, m.z - b], [m.x, m.peakH, m.z]],
      cam, fov, cx, cy, m.colorLeft
    );
    drawClipped3DPolygon(
      [[m.x, 0, m.z - b], [m.x + b, 0, m.z], [m.x, m.peakH, m.z]],
      cam, fov, cx, cy, m.colorRight
    );
  }
}

function drawClipped3DLine(p1, p2, fov, cx, cy) {
  const nearZ = 2.0;
  if (p1.z < nearZ && p2.z < nearZ) return;
  let a = p1, b = p2;
  if (a.z < nearZ) {
    const t = (nearZ - a.z) / (b.z - a.z);
    a = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: nearZ };
  } else if (b.z < nearZ) {
    const t = (nearZ - b.z) / (a.z - b.z);
    b = { x: b.x + (a.x - b.x) * t, y: b.y + (a.y - b.y) * t, z: nearZ };
  }
  const s1 = fov / a.z;
  const s2 = fov / b.z;
  ctx.beginPath();
  ctx.moveTo(cx + a.x * s1, cy - a.y * s1);
  ctx.lineTo(cx + b.x * s2, cy - b.y * s2);
  ctx.stroke();
}

function draw3DBuilding(obj, cam, fov, cx, cy, dpr) {
  const hw = obj.w * 0.5;
  const hd = obj.d * 0.5;
  const x0 = obj.x - hw, x1 = obj.x + hw;
  const y0 = obj.y,      y1 = obj.y + obj.h;
  const z0 = obj.z - hd, z1 = obj.z + hd;

  const p000 = project3DPoint(x0, y0, z0, cam, fov, cx, cy);
  const p100 = project3DPoint(x1, y0, z0, cam, fov, cx, cy);
  const p110 = project3DPoint(x1, y1, z0, cam, fov, cx, cy);
  const p010 = project3DPoint(x0, y1, z0, cam, fov, cx, cy);

  const p001 = project3DPoint(x0, y0, z1, cam, fov, cx, cy);
  const p101 = project3DPoint(x1, y0, z1, cam, fov, cx, cy);
  const p111 = project3DPoint(x1, y1, z1, cam, fov, cx, cy);
  const p011 = project3DPoint(x0, y1, z1, cam, fov, cx, cy);

  const stroke = 'rgba(15, 23, 42, 0.65)';
  if (cam.z < z0) {
    drawProjectedQuad([p000, p100, p110, p010], obj.wallColor, stroke, dpr);
  } else if (cam.z > z1) {
    drawProjectedQuad([p101, p001, p011, p111], obj.wallColor, stroke, dpr);
  }

  if (cam.x < x0) {
    drawProjectedQuad([p001, p000, p010, p011], shadeColor(obj.wallColor, -18), stroke, dpr);
  } else if (cam.x > x1) {
    drawProjectedQuad([p100, p101, p111, p110], shadeColor(obj.wallColor, -18), stroke, dpr);
  }

  if (cam.y > y1) {
    drawProjectedQuad([p010, p110, p111, p011], obj.roofColor, stroke, dpr);
  }

  if (obj.type === 'house') {
    const ridgeY = y1 + obj.h * 0.38;
    const rFront = project3DPoint(obj.x, ridgeY, z0, cam, fov, cx, cy);
    const rBack  = project3DPoint(obj.x, ridgeY, z1, cam, fov, cx, cy);
    if (rFront && rBack) {
      if (cam.z < z0 && p010 && p110) {
        drawProjectedQuad([p010, p110, rFront], obj.roofColor, stroke, dpr);
      }
      if (cam.x < x0 && p010 && p011) {
        drawProjectedQuad([p011, p010, rFront, rBack], shadeColor(obj.roofColor, -12), stroke, dpr);
      } else if (cam.x > x1 && p110 && p111) {
        drawProjectedQuad([p110, p111, rBack, rFront], shadeColor(obj.roofColor, -12), stroke, dpr);
      }
    }
  }

  if (obj.type === 'skyscraper' || obj.type === 'tower') {
    const beacon = project3DPoint(obj.x, y1 + 3, obj.z, cam, fov, cx, cy);
    if (beacon) {
      const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 220);
      ctx.fillStyle = `rgba(255, 59, 92, ${0.4 + pulse * 0.6})`;
      ctx.beginPath();
      ctx.arc(beacon.x, beacon.y, Math.max(2 * dpr, 4 * beacon.scale), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function shadeColor(hex, percent) {
  const num = parseInt(hex.replace('#', ''), 16);
  const r = Math.min(255, Math.max(0, (num >> 16) + percent));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 0x00FF) + percent));
  const b = Math.min(255, Math.max(0, (num & 0x0000FF) + percent));
  return `rgb(${r}, ${g}, ${b})`;
}

function draw3DAircraft(cam, fov, cx, cy, dpr) {
  const pCenter = project3DPoint(sim.posX, sim.posY + 1.8 - sim.gearCompression * 0.5, sim.posZ, cam, fov, cx, cy);
  if (!pCenter) return;

  const isFront = sim.cameraMode === 'tpv_front';
  ctx.save();
  ctx.translate(pCenter.x + sim.buffetOffsetX * dpr, pCenter.y + sim.buffetOffsetY * dpr);

  // In 1:1 mode the camera rolls with the aircraft, so the aircraft is
  // level relative to the camera frame and the horizon conveys the bank.
  const visualRoll = userCfg.directTilt ? 0 : (isFront ? -sim.roll : sim.roll);
  ctx.rotate(visualRoll * Math.PI / 180);

  const s = Math.max(0.6, pCenter.scale * 0.14);
  ctx.scale(s, s);

  ctx.fillStyle = '#dce6f2';
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-125, 2);
  ctx.lineTo(-20, -6);
  ctx.lineTo(20, -6);
  ctx.lineTo(125, 2);
  ctx.lineTo(125, 8);
  ctx.lineTo(20, 4);
  ctx.lineTo(-20, 4);
  ctx.lineTo(-125, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (sim.flapsLevel > 0) {
    ctx.fillStyle = '#ffaa00';
    ctx.fillRect(-75, 5, 45, sim.flapsLevel * 4.5);
    ctx.fillRect(30, 5, 45, sim.flapsLevel * 4.5);
  }

  ctx.fillStyle = '#b6c4d6';
  ctx.beginPath();
  ctx.moveTo(-44, -14);
  ctx.lineTo(44, -14);
  ctx.lineTo(38, -9);
  ctx.lineTo(-38, -9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0ea5e9';
  ctx.beginPath();
  ctx.moveTo(-3, -6);
  ctx.lineTo(0, -46);
  ctx.lineTo(3, -6);
  ctx.closePath();
  ctx.fill();

  if (sim.gearDown) {
    const strut = 20 - sim.gearCompression * 7;
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-28, 5); ctx.lineTo(-28, 5 + strut);
    ctx.moveTo(28, 5);  ctx.lineTo(28, 5 + strut);
    ctx.moveTo(0, 8);   ctx.lineTo(0, 8 + strut * 0.9);
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-33, 3 + strut, 10, 11);
    ctx.fillRect(23, 3 + strut, 10, 11);
    ctx.fillRect(-4, 6 + strut * 0.9, 8, 9);
  }

  ctx.fillStyle = '#f1f5f9';
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (isFront) {
    ctx.fillStyle = '#0f2942';
    ctx.beginPath();
    ctx.ellipse(0, -6, 12, 6, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#ff3b5c';
    ctx.beginPath();
    ctx.arc(0, 2, 5.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const flameR = 2.5 + sim.throttle * 6;
    ctx.fillStyle = sim.throttle > 0.85 ? '#00e5ff' : '#ffaa00';
    ctx.beginPath();
    ctx.arc(-20, 3, flameR, 0, Math.PI * 2);
    ctx.arc(20, 3, flameR, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Camera pose used by the renderer.
 *
 * In 1:1 alignment mode cam.pitch / cam.roll are exactly sim.pitch / sim.roll.
 * That is the single canonical attitude: sensor -> flight -> camera -> HUD.
 */
export function getActiveCamera() {
  const hdgRad = sim.heading * (Math.PI / 180);
  const pitchRad = sim.pitch * (Math.PI / 180);
  const rollRad = sim.roll * (Math.PI / 180);
  const direct = userCfg.directTilt;

  if (sim.cameraMode === 'tpv_rear') {
    return {
      x: sim.posX - Math.sin(hdgRad) * 26,
      y: sim.posY + 6.8,
      z: sim.posZ - Math.cos(hdgRad) * 26,
      yaw: hdgRad,
      pitch: direct ? pitchRad : pitchRad * 0.45 - 0.06,
      roll: direct ? rollRad : rollRad * 0.25
    };
  }

  if (sim.cameraMode === 'tpv_front') {
    return {
      x: sim.posX + Math.sin(hdgRad) * 24,
      y: sim.posY + 5.8,
      z: sim.posZ + Math.cos(hdgRad) * 24,
      yaw: hdgRad + Math.PI,
      pitch: direct ? pitchRad : -0.05,
      roll: direct ? rollRad : -rollRad * 0.2
    };
  }

  return {
    x: sim.posX,
    y: sim.posY + 2.4,
    z: sim.posZ,
    yaw: hdgRad,
    pitch: pitchRad,
    roll: rollRad
  };
}

export function render3DScene() {
  const w = el.simCanvas.width;
  const h = el.simCanvas.height;
  const dpr = window.devicePixelRatio || 1;
  const fov = h * 0.95;
  const wth = sim.weather || {};
  const shakeX = wth.shakeX || 0;
  const shakeY = wth.shakeY || 0;
  const cx = w / 2 + (sim.buffetOffsetX + shakeX) * dpr;
  const cy = h / 2 + (sim.buffetOffsetY + shakeY) * dpr;
  const sea = sim.environment === 'sea';

  const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
  if (sea) {
    skyGrad.addColorStop(0, wth.storm ? '#081018' : '#071624');
    skyGrad.addColorStop(0.55, wth.storm ? '#182a36' : '#14364f');
    skyGrad.addColorStop(1, wth.storm ? '#2b3f49' : '#42718c');
  } else {
    skyGrad.addColorStop(0, wth.storm ? '#0b1118' : '#071b34');
    skyGrad.addColorStop(1, wth.storm ? '#22333f' : '#1a4c85');
  }
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  const cam = getActiveCamera();

  if (sea) {
    draw3DSeaAndHorizon(cam, fov, cx, cy, dpr);
    draw3DCarrier(cam, fov, cx, cy, dpr);
  } else {
    draw3DGroundAndHorizon(cam, fov, cx, cy, dpr);

    const rwHalfW = 24;
    for (let z = 0; z < 2500; z += 100) {
      const zNext = z + 100;
      drawClipped3DPolygon(
        [[-rwHalfW, 0.05, z], [rwHalfW, 0.05, z], [rwHalfW, 0.05, zNext], [-rwHalfW, 0.05, zNext]],
        cam, fov, cx, cy, '#282f38', 'rgba(255,255,255,0.22)', dpr
      );

      drawClipped3DPolygon(
        [[-0.8, 0.08, z + 15], [0.8, 0.08, z + 15], [0.8, 0.08, z + 70], [-0.8, 0.08, z + 70]],
        cam, fov, cx, cy, 'rgba(255,255,255,0.85)'
      );

      const lLight = project3DPoint(-rwHalfW - 1, 0.4, z, cam, fov, cx, cy);
      const rLight = project3DPoint(rwHalfW + 1, 0.4, z, cam, fov, cx, cy);
      if (lLight) {
        ctx.fillStyle = z > 2000 ? '#ff3b5c' : '#00ff88';
        ctx.beginPath(); ctx.arc(lLight.x, lLight.y, Math.max(1.5, 2.5 * lLight.scale), 0, Math.PI * 2); ctx.fill();
      }
      if (rLight) {
        ctx.fillStyle = z > 2000 ? '#ff3b5c' : '#00ff88';
        ctx.beginPath(); ctx.arc(rLight.x, rLight.y, Math.max(1.5, 2.5 * rLight.scale), 0, Math.PI * 2); ctx.fill();
      }
    }

    const sortedObjects = worldObjects
      .map((obj) => ({
        obj,
        distSq: Math.pow(obj.x - cam.x, 2) + Math.pow(obj.z - cam.z, 2)
      }))
      .filter((item) => item.distSq < 16000 * 16000)
      .sort((a, b) => b.distSq - a.distSq);

    for (let i = 0; i < sortedObjects.length; i++) {
      draw3DBuilding(sortedObjects[i].obj, cam, fov, cx, cy, dpr);
    }

    drawWaypointMarkers(cam, fov, cx, cy, dpr);
  }

  if (sim.mode === 'war') {
    drawCombatScene(cam, fov, cx, cy, dpr);
  }

  if (sim.cameraMode === 'tpv_rear' || sim.cameraMode === 'tpv_front') {
    draw3DAircraft(cam, fov, cx, cy, dpr);
  }

  if (sim.crashed) {
    for (const p of sim.explosionParticles) {
      const pp = project3DPoint(p.x, p.y, p.z, cam, fov, cx, cy);
      if (pp && p.life > 0) {
        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.life;
        ctx.beginPath();
        ctx.arc(pp.x, pp.y, Math.max(4, 18 * pp.scale), 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
  }

  drawWeatherOverlay(w, h, dpr);
  drawOverlayHUD(w, h, w / 2, h / 2, dpr);
  drawMissionHUD(w, h, dpr);
}

function drawOverlayHUD(w, h, cx, cy, dpr) {
  const color = sim.isStalling ? '#ff3b5c' : '#00ff88';
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.8 * dpr;

  if (sim.cameraMode === 'fpv') {
    const wingSpan = 36 * dpr;
    ctx.beginPath();
    ctx.moveTo(cx - wingSpan, cy);
    ctx.lineTo(cx - 14 * dpr, cy);
    ctx.lineTo(cx - 7 * dpr, cy + 7 * dpr);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + 7 * dpr, cy + 7 * dpr);
    ctx.lineTo(cx + 14 * dpr, cy);
    ctx.lineTo(cx + wingSpan, cy);
    ctx.stroke();
  }

  const tapeW = 54 * dpr;
  const tapeH = h * 0.48;
  const tapeTop = cy - tapeH / 2;
  ctx.strokeRect(14 * dpr, tapeTop, tapeW, tapeH);
  ctx.font = `bold ${13 * dpr}px Consolas, monospace`;
  ctx.textAlign = 'center';
  ctx.fillText(`${Math.round(sim.airspeed)}`, 14 * dpr + tapeW / 2, cy + 5 * dpr);
  ctx.font = `${9.5 * dpr}px Consolas, monospace`;
  ctx.fillText('IAS KT', 14 * dpr + tapeW / 2, tapeTop - 5 * dpr);

  const rightX = w - 14 * dpr - tapeW;
  const altFt = Math.round(sim.posY * 3.28084);
  ctx.strokeRect(rightX, tapeTop, tapeW, tapeH);
  ctx.font = `bold ${13 * dpr}px Consolas, monospace`;
  ctx.fillText(`${altFt}`, rightX + tapeW / 2, cy + 5 * dpr);
  ctx.font = `${9.5 * dpr}px Consolas, monospace`;
  ctx.fillText('ALT FT', rightX + tapeW / 2, tapeTop - 5 * dpr);

  if (sim.mode === 'takeoff' && sim.onGround && !sim.crashed) {
    ctx.fillStyle = sim.airspeed >= 95 ? '#00ff88' : '#00e5ff';
    ctx.font = `bold ${13 * dpr}px Consolas, monospace`;
    const hint = sim.airspeed >= 95
      ? 'ROTATE NOW! (向後拉桿抬起機鼻離地)'
      : (sim.throttle < 0.5 ? 'PUSH THROTTLE UP TO TAKEOFF (推高油門起飛)' : `ACCELERATING... (${Math.round(sim.airspeed)} / 95 KT)`);
    ctx.fillText(hint, cx, h - 22 * dpr);
  }

  if (sim.isStalling && !sim.crashed) {
    ctx.fillStyle = '#ff3b5c';
    ctx.font = `bold ${17 * dpr}px Consolas, monospace`;
    ctx.fillText('⚠️ STALL - PUSH NOSE DOWN', cx, cy - 48 * dpr);
  }
}

/* ============================================================
   Sea / carrier environment
   ============================================================ */

function draw3DSeaAndHorizon(cam, fov, cx, cy, dpr) {
  const R = 24000;
  const time = performance.now() / 1000;
  drawClipped3DPolygon(
    [
      [cam.x - R, 0, cam.z - R],
      [cam.x + R, 0, cam.z - R],
      [cam.x + R, 0, cam.z + R],
      [cam.x - R, 0, cam.z + R]
    ],
    cam, fov, cx, cy, '#0a3044', 'rgba(95, 220, 255, 0.35)', 1.2 * dpr
  );

  ctx.lineWidth = Math.max(1, dpr * 0.8);

  // Moving wave bands.
  const gridStartX = Math.floor((cam.x - 5000) / 500) * 500;
  const gridStartZ = Math.floor((cam.z - 5000) / 500) * 500;
  ctx.strokeStyle = 'rgba(100, 210, 245, 0.09)';
  for (let gx = gridStartX; gx <= gridStartX + 10000; gx += 500) {
    drawClipped3DLine(
      worldToCameraSpace(gx, 0.1, gridStartZ, cam),
      worldToCameraSpace(gx, 0.1, gridStartZ + 10000, cam),
      fov, cx, cy
    );
  }
  for (let gz = gridStartZ; gz <= gridStartZ + 10000; gz += 500) {
    drawClipped3DLine(
      worldToCameraSpace(gridStartX, 0.1, gz, cam),
      worldToCameraSpace(gridStartX + 10000, 0.1, gz, cam),
      fov, cx, cy
    );
  }

  // Sparkling wave crests.
  ctx.strokeStyle = 'rgba(200, 245, 255, 0.2)';
  for (let i = 0; i < 90; i++) {
    const seed = i * 937.13;
    const wx = cam.x + ((seed % 7000) - 3500);
    const wz = cam.z + ((seed * 1.7) % 7000) - 3500 + ((time * 9 + i * 37) % 500);
    const wave = Math.sin(time * 1.7 + i) * 6;
    const p1 = worldToCameraSpace(wx + wave, 0.5, wz, cam);
    const p2 = worldToCameraSpace(wx + 22 + wave, 0.5, wz + 4, cam);
    drawClipped3DLine(p1, p2, fov, cx, cy);
  }
}

function drawCarrierBox(x0, x1, y0, y1, z0, z1, cam, fov, cx, cy, dpr, sideColor, topColor) {
  drawClipped3DPolygon([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], cam, fov, cx, cy, sideColor);
  drawClipped3DPolygon([[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], cam, fov, cx, cy, sideColor);
  drawClipped3DPolygon([[x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1]], cam, fov, cx, cy, sideColor);
  drawClipped3DPolygon([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], cam, fov, cx, cy, topColor);
}

function drawEscortShip(x, z, scale, cam, fov, cx, cy, dpr) {
  const hw = 16 * scale;
  const hl = 70 * scale;
  drawCarrierBox(
    x - hw, x + hw, 0, 9 * scale, z - hl, z + hl,
    cam, fov, cx, cy, dpr, '#4d5b66', '#657481'
  );
  drawCarrierBox(
    x - 7 * scale, x + 3 * scale, 9 * scale, 21 * scale, z - 8 * scale, z + 8 * scale,
    cam, fov, cx, cy, dpr, '#8a99a3', '#a7b4bc'
  );
  drawClipped3DPolygon(
    [[x - 2 * scale, 0, z - hl], [x + 2 * scale, 0, z - hl], [x, 0, z - hl - 90 * scale]],
    cam, fov, cx, cy, 'rgba(190, 240, 255, 0.12)'
  );
}

function draw3DCarrier(cam, fov, cx, cy, dpr) {
  const c = sim.carrier;
  if (!c.active) return;

  const halfW = c.width * 0.5;
  const halfL = c.length * 0.5;
  const x0 = c.x - halfW;
  const x1 = c.x + halfW;
  const z0 = c.z - halfL;
  const z1 = c.z + halfL;
  const deck = c.deckY;
  const now = performance.now() / 1000;

  // Wake.
  drawClipped3DPolygon(
    [[x0 + 4, 0.25, z0], [x1 - 4, 0.25, z0], [c.x + 10, 0.25, z0 - 420], [c.x - 10, 0.25, z0 - 420]],
    cam, fov, cx, cy, 'rgba(185, 240, 255, 0.11)'
  );
  drawClipped3DPolygon(
    [[c.x - 8, 0.3, z0], [c.x + 8, 0.3, z0], [c.x + 2, 0.3, z0 - 1100], [c.x - 2, 0.3, z0 - 1100]],
    cam, fov, cx, cy, 'rgba(225, 252, 255, 0.12)'
  );

  // Escort fleet.
  drawEscortShip(c.x - 260, c.z + 380, 0.85, cam, fov, cx, cy, dpr);
  drawEscortShip(c.x + 290, c.z - 260, 0.7, cam, fov, cx, cy, dpr);

  // Hull.
  drawCarrierBox(x0, x1, 0, deck, z0, z1, cam, fov, cx, cy, dpr, '#46525c', '#2e363d');

  // Deck surface and landing markings.
  drawClipped3DPolygon(
    [[x0, deck + 0.1, z0], [x1, deck + 0.1, z0], [x1, deck + 0.1, z1], [x0, deck + 0.1, z1]],
    cam, fov, cx, cy, '#2d353d', 'rgba(193, 224, 238, 0.24)', dpr
  );
  drawClipped3DPolygon(
    [[-15 + c.x, deck + 0.2, z0 + 26], [15 + c.x, deck + 0.2, z0 + 26], [15 + c.x, deck + 0.2, z1 - 22], [-15 + c.x, deck + 0.2, z1 - 22]],
    cam, fov, cx, cy, 'rgba(28, 35, 42, 0.9)', 'rgba(255, 255, 255, 0.3)', dpr
  );

  for (let z = z0 + 30; z < z1 - 20; z += 38) {
    drawClipped3DPolygon(
      [[c.x - 0.9, deck + 0.3, z], [c.x + 0.9, deck + 0.3, z], [c.x + 0.9, deck + 0.3, z + 19], [c.x - 0.9, deck + 0.3, z + 19]],
      cam, fov, cx, cy, 'rgba(255, 255, 255, 0.82)'
    );
  }
  for (let z = z0 + 38; z < z0 + 116; z += 26) {
    drawClipped3DLine(
      worldToCameraSpace(x0 + 5, deck + 0.35, z, cam),
      worldToCameraSpace(x1 - 5, deck + 0.35, z, cam),
      fov, cx, cy
    );
  }

  // Island / superstructure.
  const islandX0 = c.x + 22;
  const islandX1 = c.x + 44;
  drawCarrierBox(
    islandX0, islandX1, deck, deck + 27, c.z - 60, c.z + 18,
    cam, fov, cx, cy, dpr, '#8b9aa5', '#aebbc3'
  );
  drawCarrierBox(
    islandX0 + 3, islandX1 - 4, deck + 27, deck + 37, c.z - 34, c.z + 4,
    cam, fov, cx, cy, dpr, '#657581', '#8fa0aa'
  );
  const mast = project3DPoint(c.x + 28, deck + 54, c.z - 6, cam, fov, cx, cy);
  const mastTop = project3DPoint(c.x + 28, deck + 76, c.z - 6, cam, fov, cx, cy);
  if (mast && mastTop) {
    ctx.strokeStyle = 'rgba(210, 230, 240, 0.8)';
    ctx.lineWidth = Math.max(1, dpr);
    ctx.beginPath();
    ctx.moveTo(mast.x, mast.y);
    ctx.lineTo(mastTop.x, mastTop.y);
    ctx.stroke();
  }

  // Deck edge lights.
  for (let z = z0 + 20; z <= z1 - 20; z += 34) {
    const lp = project3DPoint(x0 + 1, deck + 1.2, z, cam, fov, cx, cy);
    const rp = project3DPoint(x1 - 1, deck + 1.2, z, cam, fov, cx, cy);
    if (lp) {
      ctx.fillStyle = 'rgba(255, 170, 0, 0.9)';
      ctx.beginPath(); ctx.arc(lp.x, lp.y, Math.max(1.2, Math.min(5 * dpr, 2.2 * lp.scale)), 0, Math.PI * 2); ctx.fill();
    }
    if (rp) {
      ctx.fillStyle = 'rgba(0, 255, 136, 0.9)';
      ctx.beginPath(); ctx.arc(rp.x, rp.y, Math.max(1.2, Math.min(5 * dpr, 2.2 * rp.scale)), 0, Math.PI * 2); ctx.fill();
    }
  }

  // Pulsing rear ramp guidance.
  const rear = project3DPoint(c.x, deck + 2.5, z0 + 3, cam, fov, cx, cy);
  if (rear) {
    const pulse = 0.5 + 0.5 * Math.sin(now * 4);
    ctx.fillStyle = `rgba(255, 225, 120, ${0.45 + pulse * 0.5})`;
    ctx.beginPath();
    ctx.arc(rear.x, rear.y, Math.max(2, Math.min(8 * dpr, 5 * rear.scale)), 0, Math.PI * 2);
    ctx.fill();
  }
}

/* ============================================================
   Navigation / waypoint markers
   ============================================================ */

function drawWaypointMarkers(cam, fov, cx, cy, dpr) {
  if (sim.mode !== 'point') return;
  const route = sim.mission.route;
  if (!route || !route.length) return;

  for (let i = 0; i < route.length; i++) {
    const wp = route[i];
    const active = i === sim.mission.navIndex;
    if (i < sim.mission.navIndex) continue;
    const p = project3DPoint(wp.x, wp.y, wp.z, cam, fov, cx, cy);
    const base = project3DPoint(wp.x, 0, wp.z, cam, fov, cx, cy);
    if (!p) continue;

    ctx.save();
    if (base) {
      ctx.strokeStyle = active ? 'rgba(100, 230, 255, 0.42)' : 'rgba(137, 211, 240, 0.13)';
      ctx.lineWidth = active ? 1.2 * dpr : 0.7 * dpr;
      ctx.setLineDash([4 * dpr, 5 * dpr]);
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const radius = active ? Math.max(7, 15 * p.scale / 12) * dpr : Math.max(4, 8 * p.scale / 12) * dpr;
    const pulse = 0.75 + 0.25 * Math.sin(performance.now() / 240);
    ctx.strokeStyle = active ? `rgba(100, 230, 255, ${0.65 + pulse * 0.3})` : 'rgba(137, 211, 240, 0.22)';
    ctx.lineWidth = (active ? 1.8 : 1) * dpr;
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - radius * 1.6);
    ctx.lineTo(p.x + radius * 0.55, p.y);
    ctx.lineTo(p.x, p.y + radius * 1.6);
    ctx.lineTo(p.x - radius * 0.55, p.y);
    ctx.closePath();
    ctx.stroke();

    if (active) {
      ctx.font = `bold ${10 * dpr}px Consolas, monospace`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#9bf4ff';
      ctx.shadowColor = '#00e5ff';
      ctx.shadowBlur = 9 * dpr;
      const distanceNm = (Math.hypot(wp.x - sim.posX, wp.z - sim.posZ) / 1852).toFixed(1);
      ctx.fillText(`${wp.name} · ${distanceNm} NM`, p.x, p.y - radius * 2.4);
      ctx.shadowBlur = 0;
    }
    ctx.restore();
  }
}

/* ============================================================
   Combat scene
   ============================================================ */

function drawCombatScene(cam, fov, cx, cy, dpr) {
  const combat = sim.combat;
  if (!combat.active) return;

  for (const enemy of combat.enemies) {
    if (!enemy.alive) continue;
    const p = project3DPoint(enemy.x, enemy.y, enemy.z, cam, fov, cx, cy);
    if (!p) continue;
    const size = Math.max(4, Math.min(30, p.scale * 18));
    const isTarget = combat.target && combat.target.id === enemy.id;

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.fillStyle = isTarget ? '#ff3b5c' : '#b34050';
    ctx.strokeStyle = 'rgba(255, 160, 175, 0.8)';
    ctx.lineWidth = Math.max(0.8, dpr);
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.75);
    ctx.lineTo(size * 1.15, size * 0.35);
    ctx.lineTo(size * 0.2, size * 0.18);
    ctx.lineTo(0, size * 0.55);
    ctx.lineTo(-size * 0.2, size * 0.18);
    ctx.lineTo(-size * 1.15, size * 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    if (isTarget) {
      ctx.save();
      ctx.strokeStyle = combat.targetLocked ? '#ff3b5c' : '#ffaa00';
      ctx.lineWidth = 1.4 * dpr;
      const box = Math.max(12, size * 1.8) * dpr;
      ctx.strokeRect(p.x - box, p.y - box, box * 2, box * 2);
      ctx.font = `bold ${9 * dpr}px Consolas, monospace`;
      ctx.fillStyle = ctx.strokeStyle;
      ctx.textAlign = 'center';
      ctx.fillText(combat.targetLocked ? 'LOCK' : 'TRACK', p.x, p.y - box - 5 * dpr);
      ctx.restore();
    }
  }

  for (const missile of combat.missiles) {
    const trail = missile.trail.map((p) => project3DPoint(p.x, p.y, p.z, cam, fov, cx, cy)).filter(Boolean);
    if (!trail.length) continue;
    ctx.save();
    ctx.strokeStyle = 'rgba(150, 242, 255, 0.65)';
    ctx.lineWidth = 1.5 * dpr;
    ctx.beginPath();
    ctx.moveTo(trail[0].x, trail[0].y);
    for (const p of trail.slice(1)) ctx.lineTo(p.x, p.y);
    ctx.stroke();
    const last = trail[trail.length - 1];
    ctx.fillStyle = '#eaffff';
    ctx.beginPath();
    ctx.arc(last.x, last.y, 2.5 * dpr, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  for (const tracer of combat.tracers) {
    const a = project3DPoint(tracer.x1, tracer.y1, tracer.z1, cam, fov, cx, cy);
    const b = project3DPoint(tracer.x2, tracer.y2, tracer.z2, cam, fov, cx, cy);
    if (!a || !b) continue;
    const alpha = Math.max(0, tracer.life / tracer.maxLife);
    ctx.strokeStyle = tracer.hostile
      ? `rgba(255, 70, 95, ${alpha})`
      : `rgba(190, 255, 210, ${alpha})`;
    ctx.lineWidth = (tracer.hostile ? 1.2 : 1.7) * dpr;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  for (const effect of combat.effects) {
    const p = project3DPoint(effect.x, effect.y, effect.z, cam, fov, cx, cy);
    if (!p) continue;
    const progress = 1 - effect.life / effect.maxLife;
    ctx.save();
    ctx.globalAlpha = Math.max(0, effect.life / effect.maxLife);
    ctx.fillStyle = effect.color;
    ctx.shadowColor = effect.color;
    ctx.shadowBlur = 16 * dpr;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(3, effect.size * progress * p.scale * 0.5), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/* ============================================================
   Weather overlay
   ============================================================ */

function drawWeatherOverlay(w, h, dpr) {
  const weather = sim.weather;
  const rain = weather?.rain || 0;
  if (rain < 0.15) return;
  const time = performance.now() / 1000;
  const count = Math.floor(30 + rain * 110);
  ctx.save();
  ctx.strokeStyle = `rgba(160, 215, 255, ${0.12 + rain * 0.16})`;
  ctx.lineWidth = Math.max(0.8, dpr);
  for (let i = 0; i < count; i++) {
    const seed = i * 197.31;
    const x = (seed * 3.7 + time * 190) % (w + 160) - 80;
    const y = (seed * 11.3 + time * 520) % (h + 100) - 50;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 4 * dpr, y + 18 * dpr);
    ctx.stroke();
  }
  ctx.fillStyle = `rgba(4, 14, 24, ${rain * 0.12})`;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

/* ============================================================
   Mission / combat HUD
   ============================================================ */

function drawMissionHUD(w, h, dpr) {
  const weather = sim.weather;
  const centerX = w / 2;
  const font = (size) => `${Math.max(1, Math.round(size * dpr))}px Consolas, monospace`;

  // Wind and turbulence datablock.
  ctx.save();
  ctx.textAlign = 'left';
  ctx.font = font(9);
  ctx.fillStyle = 'rgba(140, 220, 245, 0.75)';
  ctx.fillText(
    `WIND ${String(Math.round(weather.fromDeg || 0)).padStart(3, '0')}° / ${Math.round(weather.windKt || 0)} KT`,
    78 * dpr,
    20 * dpr
  );
  ctx.fillStyle = weather.turbulenceLevel > 0.45 ? '#ffaa00' : 'rgba(140, 220, 245, 0.65)';
  ctx.fillText(
    `TURB ${Math.round((weather.turbulenceLevel || 0) * 100)}%${weather.shearWarning ? ' · SHEAR' : ''}`,
    78 * dpr,
    33 * dpr
  );
  ctx.restore();

  if (sim.mode === 'point' && sim.mission.route[sim.mission.navIndex]) {
    const wp = sim.mission.route[sim.mission.navIndex];
    const relative = ((sim.mission.navBearing - sim.heading + 540) % 360) - 180;
    const distance = Math.hypot(wp.x - sim.posX, wp.z - sim.posZ);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = font(10);
    ctx.fillStyle = 'rgba(155, 244, 255, 0.92)';
    ctx.fillText(
      `NAV ${sim.mission.navIndex + 1}/${sim.mission.route.length}   ${wp.name}   ${(distance / 1852).toFixed(1)} NM   ${String(Math.round(sim.mission.navBearing)).padStart(3, '0')}°`,
      centerX,
      20 * dpr
    );
    ctx.strokeStyle = 'rgba(100, 230, 255, 0.8)';
    ctx.lineWidth = 1.6 * dpr;
    ctx.beginPath();
    ctx.arc(centerX, 46 * dpr, 17 * dpr, -Math.PI / 2 - 0.5, -Math.PI / 2 + 0.5);
    ctx.stroke();
    const dir = relative * Math.PI / 180;
    ctx.beginPath();
    ctx.moveTo(centerX + Math.sin(dir) * 16 * dpr, 46 * dpr - Math.cos(dir) * 16 * dpr);
    ctx.lineTo(centerX + Math.sin(dir) * 27 * dpr, 46 * dpr - Math.cos(dir) * 27 * dpr);
    ctx.stroke();
    ctx.restore();
  }

  if (sim.mode === 'carrier') {
    const distance = Math.hypot(sim.carrier.x - sim.posX, sim.carrier.z - sim.posZ);
    const height = Math.max(0, sim.posY - sim.carrier.deckY);
    const glide = height - distance * 0.0524; // ~3 degree glideslope
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = font(10);
    ctx.fillStyle = 'rgba(160, 235, 255, 0.9)';
    ctx.fillText(`CARRIER ${Math.round(distance)} m · DECK ${Math.round(sim.carrier.deckY)} m`, centerX, 20 * dpr);
    ctx.fillStyle = Math.abs(glide) < 12 ? '#00ff88' : '#ffaa00';
    ctx.fillText(`GLIDESLOPE ${glide >= 0 ? '+' : ''}${glide.toFixed(0)} m (3°)`, centerX, 34 * dpr);
    ctx.restore();
  }

  if (sim.mode === 'war') {
    const c = sim.combat;
    const hw = Math.min(170 * dpr, w * 0.3);
    ctx.save();
    ctx.fillStyle = 'rgba(8, 16, 24, 0.75)';
    ctx.fillRect(centerX - hw / 2, 14 * dpr, hw, 11 * dpr);
    ctx.fillStyle = c.health > 45 ? '#00ff88' : '#ff3b5c';
    ctx.fillRect(centerX - hw / 2, 14 * dpr, hw * Math.max(0, c.health) / 100, 11 * dpr);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(centerX - hw / 2, 14 * dpr, hw, 11 * dpr);
    ctx.font = font(9);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e8f8ff';
    ctx.fillText(`HULL ${Math.round(c.health)}% · HOSTILES ${c.enemies.filter((e) => e.alive).length}`, centerX, 36 * dpr);
    ctx.restore();
  }

  if (sim.combat.damageFlash > 0) {
    ctx.save();
    ctx.fillStyle = `rgba(255, 30, 60, ${Math.min(0.18, sim.combat.damageFlash * 0.25)})`;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}
