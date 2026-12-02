import { sim } from './state.js';

const PRESETS = {
  calm:     { from: 280, baseKt: 4,  gustKt: 2,  turbulence: 0.07, rain: 0,    storm: false },
  approach: { from: 250, baseKt: 7,  gustKt: 3,  turbulence: 0.12, rain: 0,    storm: false },
  coastal:  { from: 240, baseKt: 13, gustKt: 7,  turbulence: 0.24, rain: 0.12, storm: false },
  point:    { from: 300, baseKt: 9,  gustKt: 5,  turbulence: 0.16, rain: 0,    storm: false },
  combat:   { from: 285, baseKt: 10, gustKt: 6,  turbulence: 0.2,  rain: 0,    storm: false },
  carrier:  { from: 210, baseKt: 16, gustKt: 8,  turbulence: 0.32, rain: 0.15, storm: false },
  storm:    { from: 230, baseKt: 24, gustKt: 14, turbulence: 0.62, rain: 0.8,  storm: true }
};

const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);

export function configureWeather(preset = 'calm') {
  const p = PRESETS[preset] || PRESETS.calm;
  const w = sim.weather;
  w.preset = preset;
  w.baseFrom = p.from;
  w.baseKt = p.baseKt;
  w.gustKt = p.gustKt;
  w.baseTurbulence = p.turbulence;
  w.baseRain = p.rain;
  w.storm = p.storm;
  w.eventGust = 0;
  w.eventTurb = 0;
  w.eventRain = 0;
  w.eventUntil = 0;
  w.shearUntil = 0;
}

export function triggerWeatherEvent(kind) {
  const w = sim.weather;
  const now = performance.now();
  if (kind === 'gustFront') {
    w.eventGust = Math.max(w.eventGust, 12);
    w.eventTurb = Math.max(w.eventTurb, 0.5);
    w.eventRain = Math.max(w.eventRain, 0.3);
    w.eventUntil = Math.max(w.eventUntil, now + 16000);
    w.shearUntil = now + 9000;
  } else if (kind === 'stormCell') {
    w.eventGust = Math.max(w.eventGust, 16);
    w.eventTurb = Math.max(w.eventTurb, 0.55);
    w.eventRain = Math.max(w.eventRain, 0.85);
    w.eventUntil = Math.max(w.eventUntil, now + 30000);
    w.storm = true;
  } else if (kind === 'microburst') {
    w.eventGust = Math.max(w.eventGust, 20);
    w.eventTurb = Math.max(w.eventTurb, 0.8);
    w.eventRain = Math.max(w.eventRain, 0.5);
    w.eventUntil = Math.max(w.eventUntil, now + 9000);
    w.shearUntil = now + 9000;
  } else if (kind === 'clear') {
    w.eventGust = 0;
    w.eventTurb = 0;
    w.eventRain = 0;
    w.eventUntil = 0;
    w.shearUntil = 0;
    w.storm = false;
  }
}

export function updateWeather(dt, now) {
  const w = sim.weather;
  const t = now / 1000;
  const eventActive = now < w.eventUntil;

  if (!eventActive) {
    w.eventGust = 0;
    w.eventTurb = 0;
    w.eventRain = 0;
  }

  const gustWave =
    Math.sin(t * 0.73) * 0.45 +
    Math.sin(t * 1.91 + 0.8) * 0.3 +
    Math.sin(t * 4.17 + 1.7) * 0.15;
  const gust = Math.max(0, w.gustKt * (0.35 + Math.abs(gustWave)) + w.eventGust * 0.55);
  const windKt = clamp(w.baseKt + gust + (eventActive ? w.eventGust * 0.35 : 0), 0, 70);
  const fromDeg = (w.baseFrom + Math.sin(t * 0.11) * 9 + Math.sin(t * 0.31) * 4 + 360) % 360;
  const speedMs = windKt * 0.51444;
  const towardRad = (fromDeg + 180) * Math.PI / 180;

  w.fromDeg = fromDeg;
  w.windKt = windKt;
  w.gustDelta = gust;
  w.windX = Math.sin(towardRad) * speedMs;
  w.windZ = Math.cos(towardRad) * speedMs;

  const altFt = Math.max(0, sim.posY) * 3.28084;
  const lowAltFactor = clamp(1 - altFt / 900, 0, 1) * 0.16;
  const carrierWake = sim.mode === 'carrier' && sim.posY < 160 ? 0.18 : 0;
  w.turbulenceLevel = clamp(
    (w.baseTurbulence || 0.1) + w.eventTurb + lowAltFactor + carrierWake +
    (w.storm ? 0.1 : 0),
    0,
    1.2
  );

  const turb = w.turbulenceLevel;
  const verticalWave =
    Math.sin(t * 2.3 + 0.4) * 0.55 +
    Math.sin(t * 4.8 + 2.2) * 0.3 +
    Math.sin(t * 7.1 + 1.1) * 0.15;

  w.verticalGust = verticalWave * (1.2 + turb * 5.5) + (eventActive ? Math.sin(t * 3.1) * w.eventTurb * 3 : 0);
  // Camera shake only becomes noticeable in genuinely rough air; calm
  // conditions and ground operations should not look like a vibration bug.
  const shakeStrength = Math.max(0, turb - 0.18) * 7.0 * (sim.onGround ? 0.15 : 1);
  w.shakeX = (Math.sin(t * 13.1) * 0.7 + Math.sin(t * 21.7) * 0.3) * shakeStrength;
  w.shakeY = (Math.sin(t * 17.3 + 1.2) * 0.65 + Math.sin(t * 27.9) * 0.35) * shakeStrength * 0.75;
  w.rain = clamp((w.baseRain || 0) + w.eventRain + (w.storm ? 0.15 : 0), 0, 1);
  w.storm = (w.storm || eventActive) && (w.eventRain > 0.2 || w.baseRain > 0.4);
  w.shearWarning = now < w.shearUntil || (altFt < 700 && windKt > 24);
  w.preset = w.preset || 'calm';
}
