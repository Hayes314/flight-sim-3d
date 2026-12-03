// Shared mutable runtime state for the flight simulator.
// Kept deliberately close to the original single-file global object.
export const sim = {
  mode: 'takeoff',
  environment: 'land',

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

  pitch: 0,   // +抬頭仰角 / -低頭俯衝 (aircraft attitude)
  roll: 0,    // +向右滾轉 / -向左滾轉 (aircraft attitude)
  heading: 0, // 0° 朝向 +Z，90° 朝向 +X (右側塔台方向)，270° 朝向 -X (左側機庫方向)

  // Pilot input (normalised -1..1) and the resulting commanded attitude.
  controlRoll: 0,
  controlPitch: 0,
  targetBank: 0,
  targetPitch: 0,
  rollRate: 0,
  pitchRate: 0,
  flightPathAngle: 0,
  lift: 0,
  drag: 0,
  thrust: 0,
  justLiftedOff: false,
  justStalled: false,
  throttle: 0.0,
  airspeed: 0,
  verticalSpeed: 0,
  aoa: 0,
  gLoad: 1.0,
  engineHealth: 1,
  controlHealth: 1,

  // Filled by the weather system every frame.
  weather: {
    preset: 'calm',
    fromDeg: 270,
    baseKt: 0,
    windKt: 0,
    gustKt: 0,
    gustDelta: 0,
    turbulence: 0,
    turbulenceLevel: 0,
    windX: 0,
    windZ: 0,
    verticalGust: 0,
    shakeX: 0,
    shakeY: 0,
    rain: 0,
    storm: false,
    shearWarning: false
  },

  // Active mission / navigation data.
  mission: {
    type: 'takeoff',
    name: '跑道起飛',
    complete: false,
    route: [],
    navIndex: 0,
    navDistance: 0,
    navBearing: 0,
    startTime: 0,
    progress: 0
  },

  // Combat / target data for war mode.
  combat: {
    active: false,
    health: 100,
    maxHealth: 100,
    score: 0,
    enemies: [],
    missiles: [],
    tracers: [],
    effects: [],
    target: null,
    targetLocked: false,
    missileCount: 6,
    gunHeat: 0,
    gunHeld: false,
    victory: false,
    damageFlash: 0,
    nextEnemyId: 1,
    lastShotAt: 0
  },

  // Carrier data for the sea landing mode.
  carrier: {
    active: false,
    x: 0,
    y: 0,
    z: 2600,
    heading: 0,
    speed: 4.5,
    deckY: 18,
    length: 320,
    width: 64,
    landed: false
  },

  // Random emergency event scheduler.
  events: {
    enabled: true,
    nextAt: 0,
    active: null,
    bannerUntil: 0,
    engineUntil: 0,
    stormUntil: 0
  },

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
