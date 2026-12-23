'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');

const window = {};
runInNewContext(readFileSync(require.resolve('../src/drive.js'), 'utf8'), {window});
const { Car, block, edge, count, halfRoad, bankN, bankS, district, street, validRoad, landmarks, rng } = window.Vesper;
const dt = 1 / 60;
const middle = (bankN + bankS) / 2;

function drive(car, keys, seconds) {
  for (let i = 0; i < seconds / dt; i++) car.step(dt, keys);
}

test('idle stays still and forward follows the clockwise compass', () => {
  for (const [heading, dx, dz] of [[0,0,-1], [Math.PI / 2,1,0], [Math.PI,0,1], [-Math.PI / 2,-1,0]]) {
    const car = new Car();
    car.spawn(0, 0, heading);
    drive(car, {}, 1);
    assert.equal(Math.hypot(car.x, car.z), 0);
    drive(car, {gas: 1}, 2);
    assert.ok(car.x * dx + car.z * dz > 0);
    assert.ok(Math.abs(car.x * dz - car.z * dx) < 1e-6);
  }
});

test('steering left and right produces opposite turns while moving', () => {
  for (const steer of [-1, 1]) {
    const car = new Car();
    car.spawn(0, 0, 0);
    drive(car, {gas: 1, steer}, 1);
    assert.ok(car.heading * steer > 0 && car.x * steer > 0 && car.z < 0);
  }
});

test('braking slows a moving car, pauses, then reverses while held', () => {
  const car = new Car();
  drive(car, {gas: 1}, 2);
  const speed = car.speed;
  drive(car, {brake: 1}, 0.25);
  assert.ok(car.speed > 0 && car.speed < speed);
  for (let i = 0; i < 180 && car.speed > 0; i++) car.step(dt, {brake: 1});
  assert.equal(car.speed, 0);
  const stopZ = car.z;
  drive(car, {brake: 1}, 1);
  assert.ok(car.speed < 0 && car.z > stopZ);
});

test('the handbrake stops without selecting reverse', () => {
  const car = new Car();
  drive(car, {gas: 1}, 1);
  drive(car, {hand: 1}, 3);
  assert.equal(car.speed, 0);
});

test('reset stops motion and returns to a drivable lane on both axes and bridges', () => {
  for (const [x, z, heading] of [[5, 50, 0.2], [50, 5, -1.4], [0, middle, 3], [block, middle, 0]]) {
    const car = new Car();
    car.spawn(x, z, heading);
    drive(car, {gas: 1, steer: 1}, 0.3);
    car.reset();
    assert.ok(validRoad(car.x, car.z, 2));
    assert.equal(Math.hypot(car.vx, car.vz, car.speed, car.yaw), 0);
    assert.ok(Math.abs(Math.sin(2 * car.heading)) < 1e-6);
    const atReset = [car.x, car.z];
    drive(car, {}, 1);
    assert.deepEqual([car.x, car.z], atReset);
  }
});

test('every unique landmark is reachable and its frontage adjoins the intended block', () => {
  assert.ok(landmarks.length > 0);
  assert.equal(new Set(landmarks.map(s => s.name)).size, landmarks.length);
  for (const s of landmarks) {
    assert.ok(validRoad(s.x, s.z, 2), s.name);
    assert.ok(street(s.x, s.z) && district(s.x, s.z), s.name);
    const offset = (halfRoad + 1) * s.side;
    const x = s.x + (s.ns ? offset : 0), z = s.z + (s.ns ? 0 : offset);
    assert.ok(!validRoad(x, z), s.name);
    assert.equal(Math.floor(x / block), s.i);
    assert.equal(Math.floor(z / block), s.j);
  }
});

test('only the five named bridges cross the river and other approaches stop at the bank', () => {
  const names = new Set();
  for (let i = -count; i <= count; i++) {
    const x = i * block;
    const bridge = i % 2 === 0;
    assert.equal(validRoad(x, middle), bridge);
    if (bridge) {
      const name = street(x, middle);
      assert.match(name, /Bridge$/);
      names.add(name);
    }
    for (const fromSouth of [true, false]) {
      const car = new Car();
      car.spawn(x, fromSouth ? bankS + 50 : bankN - 50, fromSouth ? 0 : Math.PI);
      drive(car, {gas: 1}, 9);
      if (bridge) assert.ok(fromSouth ? car.z < bankN : car.z > bankS);
      else assert.ok(fromSouth ? car.z > bankS : car.z < bankN);
    }
  }
  assert.equal(names.size, 5);
});

test('building fronts and the city perimeter stop the car and allow reversing away', () => {
  for (const [x, z] of [[0, block / 2], [0, 0]]) {
    const car = new Car();
    car.spawn(x, z, Math.PI / 2);
    drive(car, {gas: 1}, 32);
    const limit = (z === 0 ? edge : 0) + halfRoad;
    assert.ok(car.x < limit && car.x > limit - halfRoad);
    const stopped = car.x;
    drive(car, {brake: 1}, 2);
    assert.ok(car.x < stopped && validRoad(car.x, car.z));
  }
});

test('seeded drives stay on the map through sustained steering, impacts and reversals', () => {
  const rand = rng(77312);
  for (const x of [-edge, -block, 0, 2 * block, edge]) {
    const car = new Car();
    car.spawn(x, -block, 0);
    for (let k = 0; k < 300; k++) {
      const keys = {
        gas: rand() > .15, brake: rand() < .16, hand: rand() < .08,
        steer: rand() > .5 ? rand() * 2 - 1 : 0,
      };
      const ticks = 5 + Math.floor(rand() * 110);
      for (let tick = 0; tick < ticks; tick++) {
        car.step(dt, keys);
        if (!validRoad(car.x, car.z) || !Number.isFinite(car.speed + car.heading)) {
          assert.fail(`Off road or invalid at start x=${x}, input ${k}, tick ${tick}: ${car.x}, ${car.z}`);
        }
      }
    }
  }
});

test('slower rendering cannot skip a bank between contact samples', () => {
  for (const hz of [15, 24, 30, 60, 120]) {
    const car = new Car();
    car.spawn(block, 102.75, 0);
    for (let i = 0; i < 10 * hz; i++) {
      car.step(1 / hz, {gas: 1});
      assert.ok(car.z > bankS && validRoad(car.x, car.z), `Crossed at ${hz} Hz`);
    }
  }
});
