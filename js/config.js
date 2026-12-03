export const STORAGE_KEY = 'flight_sim_full3d_cfg_v7';

export const defaultConfig = {
  gripMode: 'auto',
  randomEvents: true,
  curveMode: 'expo',
  invertPitch: false,
  invertRoll: false,
  pitchSens: 1.0,
  rollSens: 1.0,
  deadzone: 1.5,
  smooth: 0.25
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
