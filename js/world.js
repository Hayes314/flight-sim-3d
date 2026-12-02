export const worldObjects = [];
export const worldMountains = [];

export function generate3DWorld() {
  worldObjects.length = 0;
  worldMountains.length = 0;

  // 機場控制塔台 (位於跑道右側 +X)
  worldObjects.push({
    type: 'tower',
    name: '機場控制塔台',
    x: 95, y: 0, z: 1150,
    w: 24, h: 68, d: 24,
    wallColor: '#8da2b8', roofColor: '#00e5ff'
  });

  // 機庫 (位於跑道左側 -X)
  worldObjects.push({
    type: 'hangar',
    name: '1號維修機庫',
    x: -110, y: 0, z: 850,
    w: 55, h: 24, d: 70,
    wallColor: '#5c6f85', roofColor: '#ffaa00'
  });

  worldObjects.push({
    type: 'hangar',
    name: '2號貨運機庫',
    x: -110, y: 0, z: 1450,
    w: 55, h: 24, d: 70,
    wallColor: '#5c6f85', roofColor: '#3b82f6'
  });

  const houseColors = ['#b85d43', '#c9a66b', '#7c8d9e', '#9c6b53', '#6b8e78'];
  const roofColors = ['#4a2518', '#334155', '#7f1d1d', '#1e3a5f'];

  let seed = 42;
  function rand() {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  }

  for (let i = 0; i < 105; i++) {
    const z = 2750 + rand() * 12000;
    let x = (rand() - 0.5) * 2800;
    if (Math.abs(x) < 48 && z < 3450) {
      x += x >= 0 ? 80 : -80;
    }

    const isSkyscraper = rand() > 0.78 && z > 3600;
    const w = isSkyscraper ? (36 + rand() * 34) : (18 + rand() * 22);
    const d = isSkyscraper ? (36 + rand() * 34) : (18 + rand() * 22);
    const h = isSkyscraper ? (75 + rand() * 145) : (12 + rand() * 24);

    worldObjects.push({
      type: isSkyscraper ? 'skyscraper' : 'house',
      name: isSkyscraper ? '高層商業大樓' : '民宅房屋',
      x, y: 0, z, w, h, d,
      wallColor: isSkyscraper ? '#475569' : houseColors[Math.floor(rand() * houseColors.length)],
      roofColor: isSkyscraper ? '#0ea5e9' : roofColors[Math.floor(rand() * roofColors.length)]
    });
  }

  for (let z = 100; z <= 2500; z += 150) {
    worldObjects.push({
      type: 'tree',
      name: '防風林樹木',
      x: -58 - rand() * 30, y: 0, z,
      w: 10, h: 16, d: 10,
      wallColor: '#4a3219', roofColor: '#2d6a4f'
    });
    worldObjects.push({
      type: 'tree',
      name: '防風林樹木',
      x: 58 + rand() * 30, y: 0, z,
      w: 10, h: 16, d: 10,
      wallColor: '#4a3219', roofColor: '#2d6a4f'
    });
  }

  const mountainRingCount = 24;
  const mountainRadius = 19000;
  for (let i = 0; i < mountainRingCount; i++) {
    const angle = (i / mountainRingCount) * Math.PI * 2;
    const mx = Math.sin(angle) * mountainRadius;
    const mz = 2500 + Math.cos(angle) * mountainRadius;
    const baseHalf = 2200 + rand() * 1400;
    const peakH = 900 + rand() * 1400;
    worldMountains.push({
      x: mx,
      z: mz,
      baseHalf,
      peakH,
      colorLeft: '#1e354d',
      colorRight: '#15273b'
    });
  }
}
