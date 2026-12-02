// Shared mutable runtime state for the flight simulator.
// Kept deliberately close to the original single-file global object.
export const sim = {
  cameraMode: 'fpv',
  sensorActive: false,
  hasGravityMotion: false,
  calibrationSamples: [],
  autoCalibrated: false,
  rawPitch: 0,
  rawRoll: 0,
  filteredPitch: 0,
  filteredRoll: 0,
  zeroPitch: 0,
  zeroRoll: 0,

  posX: 0,
  posY: 0,
  posZ: 80,

  pitch: 0,   // +抬頭仰角 / -低頭俯衝
  roll: 0,    // +向右滾轉 / -向左滾轉
  heading: 0, // 0° 朝向 +Z，90° 朝向 +X (右側塔台方向)，270° 朝向 -X (左側機庫方向)
  throttle: 0.0,
  airspeed: 0,
  verticalSpeed: 0,
  aoa: 0,
  gLoad: 1.0,

  gearDown: true,
  flapsLevel: 1,
  braking: false,
  onGround: true,
  crashed: false,
  crashReason: '',
  explosionParticles: [],

  isStalling: false,
  stallWingDropDir: 1,
  buffetOffsetX: 0,
  buffetOffsetY: 0,
  bounceCount: 0,
  gearCompression: 0,
  tireSmokeTimer: 0,
  v1Announced: false,
  vrAnnounced: false,
  nearestObjDist: 9999,

  isDraggingStick: false,
  stickCenterX: 0,
  stickCenterY: 0,
  stickOffsetX: 0,
  stickOffsetY: 0,
  keys: {}
};
