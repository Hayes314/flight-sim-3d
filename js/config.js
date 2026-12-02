export const STORAGE_KEY = 'flight_sim_full3d_cfg_v6';

export const defaultConfig = {
  gripMode: 'auto',
  directTilt: true,
  randomEvents: true,
  curveMode: 'expo',
  invertPitch: false,
  invertRoll: false,
  pitchSens: 1.5,
  rollSens: 1.6,
  deadzone: 2.0,
  smooth: 0.22
};

export const userCfg = { ...defaultConfig };

export function loadSavedConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) Object.assign(userCfg, JSON.parse(raw));
  } catch (e) {
    // Unreadable storage simply falls back to defaults.
  }
  return userCfg;
}

export function saveConfig() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(userCfg));
    return true;
  } catch (e) {
    return false;
  }
}
