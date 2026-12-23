// All distances are metres. North is -Z. Headings increase clockwise.
(() => {
  'use strict';
  const V = window.Vesper = window.Vesper || {};
  const block = 116, halfRoad = 10.6, count = 5, edge = block * count;
  const river = -2, bankN = river * block + halfRoad, bankS = (river + 1) * block - halfRoad;
  const clamp = (x, low, high) => Math.max(low, Math.min(high, x));
  const approach = (x, target, change) => x + clamp(target - x, -change, change);
  const mix = (a, b, t) => a + (b - a) * t;
  const angleDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
  const rng = seed => () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const streets = ['Marine Drive', 'Mercer Street', 'Atlas Street', 'North Quay', 'South Quay',
    'Aurora Street', 'Lyric Street', 'Westmore Street', 'Crown Street', 'Pearl Street', 'Marine Drive'];
  const avenues = ['Marine Drive', 'Argent Avenue', 'Orchid Avenue', 'Kingsway', 'Rialto Avenue',
    'Vesper Avenue', 'Cobalt Avenue', 'Grand Avenue', 'Park Avenue', 'Eastgate Avenue', 'Marine Drive'];
  const landmarks = [
    { name: 'The Meridian', sign: 'MERIDIAN', x: 0, z: 58, side: 1, type: 'hotel', color: '#ffd18b' },
    { name: 'Atlas Theatre', sign: 'ATLAS', x: 290, z: 116, side: -1, type: 'theatre', color: '#ff8971' },
    { name: 'Orpheum Club', sign: 'ORPHEUM', x: -232, z: -58, side: -1, type: 'club', color: '#88ebef' },
    { name: 'Grand Central', sign: 'CENTRAL', x: 174, z: -348, side: 1, type: 'station', color: '#ffcf7e' },
    { name: 'The Imperial', sign: 'IMPERIAL', x: -406, z: -464, side: -1, type: 'palace', color: '#ffc99b' },
    { name: 'Pacific Radio', sign: 'PACIFIC', x: -348, z: 406, side: 1, type: 'radio', color: '#ff9976' },
    { name: 'Luna Pavilion', sign: 'LUNA', x: 464, z: 290, side: -1, type: 'pavilion', color: '#9fdcfb' },
  ];
  for (const stop of landmarks) {
    stop.ns = stop.x % block === 0;
    stop.i = Math.floor((stop.x + (stop.ns ? stop.side : 0)) / block);
    stop.j = Math.floor((stop.z + (stop.ns ? 0 : stop.side)) / block);
  }
  function nearestBridge(x) {
    return clamp(Math.round(x / (2 * block)), -2, 2) * block * 2;
  }
  function district(x, z) {
    if (z <= bankN - 26) return x < -110 ? 'North Heights' : 'Central Station';
    if (z <= bankS + 26) return z < bankN ? 'North Quay' : z > bankS ? 'South Quay' : 'The Straits';
    if (z > 282) return x > 110 ? 'Luna Park' : 'Radio District';
    return x < -135 ? 'Old Town' : x > 140 ? 'Theatre District' : 'City Centre';
  }
  function street(x, z) {
    if (z > bankN && z < bankS) return ['West Bridge','Kings Bridge','Vesper Bridge','Grand Bridge','East Bridge'][2 + Math.round(nearestBridge(x) / (2 * block))];
    const i = Math.round(x / block), j = Math.round(z / block);
    return Math.abs(x - i * block) <= Math.abs(z - j * block) ? avenues[count + i] : streets[count + j];
  }

  // For each potential block, the nearest point of its rectangle gives a
  // rounded contact at intersections. Two discs approximate the wheelbase.
  function obstacle(x, z) {
    const i = Math.floor(x / block), j = Math.floor(z / block);
    if (i < -count || i >= count || j < -count || j >= count) return null;
    const left = i * block + (j === river && i % 2 !== 0 ? 0 : halfRoad);
    const right = (i + 1) * block - (j === river && i % 2 === 0 ? 0 : halfRoad);
    return [left, j * block + halfRoad, right, (j + 1) * block - halfRoad];
  }
  function validRoad(x, z, r = 0) {
    if (Math.max(Math.abs(x), Math.abs(z)) > edge + halfRoad - r) return false;
    if (z > bankN - r && z < bankS + r && Math.abs(x - nearestBridge(x)) > halfRoad - r) return false;
    return Math.abs(x % block) <= halfRoad - r || block - Math.abs(x % block) <= halfRoad - r ||
      Math.abs(z % block) <= halfRoad - r || block - Math.abs(z % block) <= halfRoad - r;
  }
  function resolve(car, x, z, r) {
    const boundary = edge + halfRoad - r;
    let dx = clamp(x, -boundary, boundary) - x, dz = clamp(z, -boundary, boundary) - z;
    const box = obstacle(x, z);
    if (box) {
      const sx = x - clamp(x, box[0], box[2]), sz = z - clamp(z, box[1], box[3]);
      const d2 = sx*sx + sz*sz;
      if (d2 < r * r && d2 > 0) {
        const push = r / Math.sqrt(d2) - 1;
        dx += sx * push;
        dz += sz * push;
      }
    } else if (Math.abs(x) >= edge && z > bankN - r && z < bankS + r) {
      dz = (z < (bankN + bankS) / 2 ? bankN - r : bankS + r) - z;
    }
    const distance = Math.hypot(dx, dz);
    if (distance < 1e-6) return;
    car.x += dx;
    car.z += dz;
    const nx = dx / distance, nz = dz / distance;
    const impact = -(car.vx * nx + car.vz * nz);
    if (impact <= 0) return;
    car.bump = Math.max(car.bump, Math.min(1, impact / 11));
    car.vx += (1.17 * impact) * nx;
    car.vz += (1.17 * impact) * nz;
    car.contact = 0.22;
  }
  class Car {
    constructor() {
      this.spawn();
    }
    spawn(x = 3.5, z = 96, heading = 0) {
      Object.assign(this, {x, z, heading, vx:0, vz:0, speed:0, steer:0, yaw:0, roll:0, pitch:0,
        brake:0, slip:0, travel:0, bump:0, reverseDelay:0, contact:0, throttle:0});
    }
    reset() {
      const i = Math.round(this.x / block), j = Math.round(this.z / block);
      const ns = Math.abs(this.x - i*block) < Math.abs(this.z - j*block);
      const north = Math.cos(this.heading) >= 0, east = Math.sin(this.heading) >= 0;
      if (ns && (i % 2 === 0 || this.z < bankN || this.z > bankS)) {
        this.spawn(i*block + (north ? 3.5 : -3.5), clamp(this.z, -edge, edge), north ? 0 : Math.PI);
      } else {
        this.spawn(clamp(this.x, -edge, edge), j*block + (east ? 3.5 : -3.5), east ? Math.PI/2 : -Math.PI/2);
      }
    }
    step(dt, keys) {
      // A single contact sample must not skip past a curb at high speed.
      if (dt > 1/60) {
        const steps = Math.ceil(dt * 60);
        for (let i=0; i<steps; i++) this.step(dt / steps, keys);
        return;
      }
      const oldHeading = this.heading, fX = Math.sin(oldHeading), fZ = -Math.cos(oldHeading);
      let v = this.vx * fX + this.vz * fZ, lateral = -this.vx * fZ + this.vz * fX;
      const before = v, a = Math.abs(v);
      const throttle = keys.gas || 0, stop = keys.brake || 0, hand = keys.hand || 0;
      this.throttle = mix(this.throttle, throttle, Math.min(1, dt*5));
      this.brake = stop || hand || (throttle && v < -0.2) ? 1 : 0;
      this.steer = approach(this.steer, keys.steer || 0, dt * (keys.steer ? 3.6 : 5.5));
      if (stop) {
        if (v > .1) {
          v = approach(v, 0, 16.5 * dt);
          this.reverseDelay = .23;
        } else if (this.reverseDelay > 0) {
          this.reverseDelay -= dt;
          v = approach(v, 0, 12 * dt);
        } else {
          v -= 6.5 * stop * dt;
        }
      } else {
        this.reverseDelay = 0;
        v += (v < -.1 ? 15.6 : 8.9 * (1 - Math.max(0,v) / 57)) * throttle * dt;
      }
      v = approach(v, 0, dt * (.68 + a*a*.00155 + (throttle || stop ? 0 : .65) + (hand ? 12 : 0)));
      v = clamp(v, -10, 42);
      const steering = this.steer * (.53 / (1 + a*.032)) * (hand ? 1.38 : 1);
      let targetYaw = clamp(v * Math.tan(steering) / 3.35, -1.65, 1.65);
      if (this.contact > 0 && Math.abs(v) < 2 && (stop || throttle)) {
        targetYaw = this.steer * (stop ? -1.1 : 1.1);
      }
      this.yaw = mix(this.yaw, targetYaw, 1 - Math.exp(-dt * 10));
      this.heading += this.yaw * dt;
      // Reproject velocity after steering. A handbrake turn temporarily
      // lowers lateral grip and allows the rear axle to swing wide.
      const angle = this.heading - oldHeading;
      lateral = (lateral * Math.cos(angle) - v * Math.sin(angle)) *
        Math.exp(-dt * (hand ? 2.8 : 11.2 + Math.max(0, 15-a)*.7));
      v *= Math.cos(angle);
      const fx = Math.sin(this.heading), fz = -Math.cos(this.heading);
      this.vx = v * fx - lateral * fz;
      this.vz = v * fz + lateral * fx;
      this.bump = Math.max(0, this.bump - dt*3);
      this.contact = Math.max(0, this.contact - dt);
      this.x += this.vx * dt;
      this.z += this.vz * dt;
      for (const offset of [1.32, -1.32]) resolve(this, this.x + fx*offset, this.z + fz*offset, 1.145);
      this.speed = this.vx * fx + this.vz * fz;
      this.travel += this.speed * dt;
      this.roll = mix(this.roll, clamp(this.yaw * v * .0019, -.055, .055), dt*6);
      this.pitch = mix(this.pitch, clamp((this.speed - before) / dt * .0028, -.052, .028), dt*6);
      this.slip = Math.abs(lateral);
    }
  }
  Object.assign(V, {block, halfRoad, count, edge, river, bankN, bankS, landmarks, clamp, mix,
    angleDiff, rng, nearestBridge, district, street, obstacle, validRoad, Car});
})();
