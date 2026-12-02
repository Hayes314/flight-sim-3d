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
  const cx = w / 2 + sim.buffetOffsetX * (window.devicePixelRatio || 1);
  const cy = h / 2 + sim.buffetOffsetY * (window.devicePixelRatio || 1);
  const dpr = window.devicePixelRatio || 1;
  const fov = h * 0.95;

  const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
  skyGrad.addColorStop(0, '#071b34');
  skyGrad.addColorStop(1, '#1a4c85');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  const cam = getActiveCamera();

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

  drawOverlayHUD(w, h, w / 2, h / 2, dpr);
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

  if (sim.onGround && !sim.crashed) {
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
