'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {runInNewContext} = require('node:vm');
const window = {};
for (const name of ['drive','route']) {
  runInNewContext(readFileSync(require.resolve('../src/'+name+'.js'),'utf8'), {window});
}
const {roads,route,landmarks,block:B,count,validRoad,river} = window.Vesper;

test('all intersections are connected and all five bridge segments are present', () => {
  const connected = new Set(['0,0']);
  for (let i=0; i<count*4; i++) {
    for (const [x,z,u,v] of roads) {
      const a=[x,z].join(), b=[u,v].join();
      if (connected.has(a)) connected.add(b);
      if (connected.has(b)) connected.add(a);
    }
  }
  assert.equal(connected.size, (count*2+1)**2);
  assert.equal(new Set(roads.map(r=>r.join())).size,roads.length);
  assert.equal(roads.filter(([x,z,u,v])=>x===u && z===river*B && v===z+B).length,5);
  for (const [x,z,u,v] of roads) {
    assert.equal(Math.abs(u-x)+Math.abs(v-z),B);
    assert.ok(validRoad((x+u)/2,(z+v)/2));
  }
});

test('a partial street projects from either lane and can end at the current point', () => {
  const stop=landmarks[0];
  for (const offset of [-17,0,23]) {
    const {meters,points}=route({x:3.5,z:stop.z+offset},stop);
    assert.equal(meters,Math.abs(offset));
    assert.equal(points.length,offset?2:1);
    assert.equal(points[0][0],0);
    assert.equal(points[0][1],stop.z+offset);
  }
});

test('heading selects the road if the car is equally close to two centerlines', () => {
  const first=heading=>Array.from(route({x:3,z:3,heading},landmarks[0]).points[0]);
  assert.deepEqual(first(0),[0,3]);
  assert.deepEqual(first(Math.PI/2),[3,0]);
});

test('a blocked approach takes the shortest possible detour over an adjacent bridge', () => {
  const start={x:B,z:-B/2}, stop={x:B,z:-2.5*B};
  const {points,meters}=route(start,stop);
  assert.equal(meters,4*B);
  assert.ok(points.some(([x])=>x===0 || x===2*B));
});

test('every landmark pair has a symmetric route with only legal, necessary turns', () => {
  for (const start of landmarks) for (const stop of landmarks) {
    const {points,meters}=route(start,stop);
    assert.equal(meters,route(stop,start).meters);
    assert.deepEqual(Array.from(points[0]),[start.x,start.z]);
    assert.deepEqual(Array.from(points.at(-1)),[stop.x,stop.z]);
    let total=0, prior;
    for(let i=1;i<points.length;i++) {
      const [x,z]=points[i-1], [u,v]=points[i];
      const horizontal=z===v;
      assert.notEqual(x===u,horizontal);
      assert.notEqual(horizontal,prior);
      prior=horizontal;
      const length=Math.abs(u-x)+Math.abs(v-z);
      total+=length;
      for(let d=0;d<length;d+=5) assert.ok(validRoad(x+(u-x)*d/length,z+(v-z)*d/length));
    }
    assert.equal(total,meters);
  }
});
