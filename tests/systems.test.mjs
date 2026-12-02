import assert from 'node:assert/strict';
import { sim } from '../js/state.js';
import { configureWeather, updateWeather, triggerWeatherEvent } from '../js/weather.js';
import { configureCarrier, updateCarrier, getCarrierDeckContact } from '../js/carrier.js';

// Weather presets produce a real wind vector and turbulence field.
configureWeather('storm');
sim.posY = 200;
sim.mode = 'point';
updateWeather(1 / 60, performance.now());
assert.ok(sim.weather.windKt > 20, 'storm wind should be strong');
assert.ok(Math.hypot(sim.weather.windX, sim.weather.windZ) > 10, 'wind vector should drift the aircraft');
assert.ok(sim.weather.turbulenceLevel > 0.45, 'storm turbulence should be high');
assert.ok(sim.weather.rain > 0.4, 'storm should have rain');

// Gust front raises turbulence and shear warning.
configureWeather('calm');
triggerWeatherEvent('gustFront');
updateWeather(1 / 60, performance.now());
assert.ok(sim.weather.gustDelta > 5, 'gust front should add gust');
assert.equal(sim.weather.shearWarning, true);

// Carrier movement and deck hit-testing.
configureCarrier({ z: 3200, speed: 5 });
assert.equal(sim.carrier.active, true);
const initialZ = sim.carrier.z;
updateCarrier(1);
assert.ok(sim.carrier.z > initialZ, 'carrier should advance');
const onDeck = getCarrierDeckContact(sim.carrier.x, sim.carrier.z);
assert.equal(onDeck.overDeck, true);
assert.equal(onDeck.deckY, sim.carrier.deckY);
const offDeck = getCarrierDeckContact(sim.carrier.x + 500, sim.carrier.z);
assert.equal(offDeck.overDeck, false);

console.log('system tests passed');
