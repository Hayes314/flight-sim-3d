// DOM references used across the simulator.
export const el = {
  sensorDot: document.getElementById('sensorDot'),
  sensorStatusText: document.getElementById('sensorStatusText'),
  flightAlertText: document.getElementById('flightAlertText'),
  phaseBadge: document.getElementById('phaseBadge'),
  hudWrap: document.getElementById('hudWrap'),
  simCanvas: document.getElementById('simCanvas'),
  crashOverlay: document.getElementById('crashOverlay'),
  crashReasonText: document.getElementById('crashReasonText'),

  throttleTrack: document.getElementById('throttleTrack'),
  throttleFill: document.getElementById('throttleFill'),
  throttleKnob: document.getElementById('throttleKnob'),
  throttleValText: document.getElementById('throttleValText'),

  btnStartSensor: document.getElementById('btnStartSensor'),
  btnCalibrate: document.getElementById('btnCalibrate'),
  btnTakeoffReset: document.getElementById('btnTakeoffReset'),
  btnApproachReset: document.getElementById('btnApproachReset'),
  btnOverlayTakeoff: document.getElementById('btnOverlayTakeoff'),
  btnOverlayApproach: document.getElementById('btnOverlayApproach'),
  btnGear: document.getElementById('btnGear'),
  btnFlaps: document.getElementById('btnFlaps'),
  btnBrake: document.getElementById('btnBrake'),
  btnSaveCfg: document.getElementById('btnSaveCfg'),
  btnDefaultCfg: document.getElementById('btnDefaultCfg'),
  btnClearLog: document.getElementById('btnClearLog'),
  eventLog: document.getElementById('eventLog'),

  cfgGripMode: document.getElementById('cfgGripMode'),
  cfgDirectTilt: document.getElementById('cfgDirectTilt'),
  directTiltNote: document.getElementById('directTiltNote'),
  cfgCurveMode: document.getElementById('cfgCurveMode'),
  cfgInvertPitch: document.getElementById('cfgInvertPitch'),
  cfgInvertRoll: document.getElementById('cfgInvertRoll'),
  cfgPitchSens: document.getElementById('cfgPitchSens'),
  cfgRollSens: document.getElementById('cfgRollSens'),
  cfgDeadzone: document.getElementById('cfgDeadzone'),
  cfgSmooth: document.getElementById('cfgSmooth'),

  lblPitchSens: document.getElementById('lblPitchSens'),
  lblRollSens: document.getElementById('lblRollSens'),
  lblDeadzone: document.getElementById('lblDeadzone'),
  lblSmooth: document.getElementById('lblSmooth'),

  valAirspeed: document.getElementById('valAirspeed'),
  valAltitude: document.getElementById('valAltitude'),
  valPitchAoa: document.getElementById('valPitchAoa'),
  valRoll: document.getElementById('valRoll'),
  valZeroPoint: document.getElementById('valZeroPoint'),
  valRawGrav: document.getElementById('valRawGrav'),
  valVsi: document.getElementById('valVsi'),
  valNearestObj: document.getElementById('valNearestObj'),
  valAlignRoll: document.getElementById('valAlignRoll'),

  simPitchSlider: document.getElementById('simPitchSlider'),
  simPitchTxt: document.getElementById('simPitchTxt'),
  simRollSlider: document.getElementById('simRollSlider'),
  simRollTxt: document.getElementById('simRollTxt')
};

export const ctx = el.simCanvas.getContext('2d');
