import { sim } from './state.js';
import { addLog, showEventBanner } from './ui.js';
import { triggerWeatherEvent } from './weather.js';

const rand = (min, max) => min + Math.random() * (max - min);
const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);

function schedule(now, delay) {
  sim.events.nextAt = now + delay;
}

export function resetRandomEvents(now = performance.now()) {
  sim.events.active = null;
  sim.events.engineUntil = 0;
  sim.events.stormUntil = 0;
  sim.events.nextAt = now + rand(18000, 28000);
  sim.engineHealth = 1;
}

function chooseEvent() {
  const altFt = Math.max(0, sim.posY) * 3.28084;
  const options = [
    { id: 'radio', weight: 22 },
    { id: 'gustFront', weight: 20 },
    { id: 'stormCell', weight: 9 },
    { id: 'microburst', weight: altFt < 2200 ? 14 : 0 },
    { id: 'engineFailure', weight: 8 },
    { id: 'birdStrike', weight: altFt < 1800 ? 9 : 2 },
    { id: 'windShear', weight: altFt < 1100 ? 10 : 0 }
  ];

  if (sim.mode === 'war') {
    options.push({ id: 'radio', weight: 10 });
  }
  if (sim.mode === 'carrier') {
    options.push({ id: 'gustFront', weight: 8 });
  }

  const total = options.reduce((sum, item) => sum + item.weight, 0);
  let roll = Math.random() * total;
  for (const item of options) {
    roll -= item.weight;
    if (roll <= 0) return item.id;
  }
  return 'radio';
}

export function triggerRandomEvent(type, options = {}) {
  if (sim.crashed) return;
  const now = performance.now();

  switch (type) {
    case 'gustFront': {
      triggerWeatherEvent('gustFront');
      sim.events.active = 'gustFront';
      sim.events.stormUntil = now + 16000;
      addLog('⚠️ 氣象警告：強烈陣風鋒面通過，注意側風與高度變化', 'warn');
      showEventBanner('陣風鋒面來襲 · 請降低速度並修正側風', 'warn', 5600);
      break;
    }
    case 'stormCell': {
      triggerWeatherEvent('stormCell');
      sim.events.active = 'stormCell';
      sim.events.stormUntil = now + 30000;
      addLog('⛈️ 氣象雷達：前方有強對流風暴胞，能見度與亂流顯著增加', 'crit');
      showEventBanner('暴風雨胞 · 預期劇烈亂流與大雨', 'crit', 6500);
      break;
    }
    case 'microburst': {
      triggerWeatherEvent('microburst');
      sim.events.active = 'microburst';
      sim.events.stormUntil = now + 9000;
      addLog('🚨 低空風切警告：疑似微爆流，立即重飛或增加空速', 'crit');
      showEventBanner('微爆流警告 · 立即增加空速 / 重飛', 'crit', 6500);
      break;
    }
    case 'windShear': {
      triggerWeatherEvent('gustFront');
      sim.events.active = 'windShear';
      sim.events.stormUntil = now + 12000;
      addLog('⚠️ 低空風切：進場航道風速驟變，注意下滑道', 'warn');
      showEventBanner('低空風切 · 注意空速與下滑道', 'warn', 5600);
      break;
    }
    case 'engineFailure': {
      sim.engineHealth = Math.min(sim.engineHealth, 0.35);
      sim.events.active = 'engineFailure';
      sim.events.engineUntil = now + 14000;
      addLog('🔥 發動機故障！推力大幅下降，檢查緊急程序', 'crit');
      showEventBanner('發動機故障 · 推力下降', 'crit', 7000);
      break;
    }
    case 'birdStrike': {
      sim.engineHealth = Math.min(sim.engineHealth, 0.62);
      sim.events.active = 'birdStrike';
      sim.events.engineUntil = now + 9000;
      addLog('🐦 鳥擊！發動機震動，推力受損', 'crit');
      showEventBanner('鳥擊 · 引擎受損', 'crit', 5600);
      break;
    }
    case 'radio':
    default: {
      const messages = [
        '塔台：保持目前航向，航情無異常。',
        '無線電：附近有民航機通過，請保持高度。',
        '塔台：氣壓 1013 hPa，風向多變，請注意。',
        '機艙：系統檢查完成，一切正常。'
      ];
      addLog(`📻 ${messages[Math.floor(Math.random() * messages.length)]}`);
      break;
    }
  }

  sim.events.nextAt = now + rand(25000, 46000);
  if (options.reschedule) schedule(now, options.reschedule);
}

export function updateEvents(dt, now) {
  const events = sim.events;
  if (!events.enabled) return;

  if (sim.engineHealth < 1 && now > events.engineUntil) {
    sim.engineHealth = clamp(sim.engineHealth + dt * 0.05, 0, 1);
  }

  if (events.nextAt === 0) {
    events.nextAt = now + rand(20000, 30000);
  }

  if (sim.crashed || now < events.nextAt) return;

  if (sim.onGround && sim.airspeed < 5) {
    schedule(now, 12000);
    return;
  }

  triggerRandomEvent(chooseEvent());
}
