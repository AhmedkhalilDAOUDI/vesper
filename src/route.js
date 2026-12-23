(() => {
  'use strict';
  const V = window.Vesper;
  const {block, edge, validRoad, clamp} = V;
  const roads = [], nodes = [], links = [];
  const at = (x,z) => nodes.find(n => n.x === x && n.z === z);
  for (let z=-edge; z<=edge; z+=block) {
    for (let x=-edge; x<=edge; x+=block) {
      const b = {x, z, id:nodes.length, neighbors:[]};
      for (const a of [at(x-block,z), at(x,z-block)]) {
        if (!a || !validRoad((a.x+x)/2, (a.z+z)/2)) continue;
        roads.push([a.x,a.z,x,z]);
        links.push([a,b]);
        a.neighbors.push(b);
        b.neighbors.push(a);
      }
      nodes.push(b);
    }
  }

  // Blocks are all the same length. One breadth-first traversal per junction
  // caches the distance in blocks, leaving only the two partial streets to price.
  const distances = nodes.map(start => {
    const steps = new Int16Array(nodes.length).fill(-1);
    const queue = [start];
    steps[start.id] = 0;
    for (const n of queue) {
      for (const next of n.neighbors) {
        if (steps[next.id] !== -1) continue;
        steps[next.id] = steps[n.id]+1;
        queue.push(next);
      }
    }
    return steps;
  });
  function project({x,z,heading=0}) {
    const northSouth = Math.abs(Math.cos(heading)) > Math.abs(Math.sin(heading));
    let best = Infinity, result;
    for (const link of links) {
      const [a,b] = link;
      const px = clamp(x,a.x,b.x), pz = clamp(z,a.z,b.z);
      const d = (px-x)**2 + (pz-z)**2;
      if (d < best || (d === best && (a.x === b.x) === northSouth)) {
        best = d;
        result = {x:px, z:pz, link};
      }
    }
    return result;
  }
  const length = (a,b) => Math.abs(a.x-b.x) + Math.abs(a.z-b.z);
  function route(car, stop) {
    const start = project(car), end = project(stop);
    const points = [[start.x,start.z]];
    const add = ({x,z}) => {
      const last = points[points.length-1], prev = points[points.length-2];
      if (last[0] === x && last[1] === z) return;
      if (prev && ((prev[0] === x && last[0] === x) || (prev[1] === z && last[1] === z))) points.pop();
      points.push([x,z]);
    };
    if (start.link === end.link) {
      add(stop);
      return {points, meters:length(start,stop)};
    }
    let meters = Infinity, current, goal;
    for (const a of start.link) for (const b of end.link) {
      const d = length(start,a) + distances[b.id][a.id]*block + length(b,end);
      if (d < meters) {
        meters = d;
        current = a;
        goal = b;
      }
    }
    const steps = distances[goal.id];
    let dx = Math.sin(car.heading || 0), dz = -Math.cos(car.heading || 0);
    add(current);
    while (current !== goal) {
      // Among equally short paths favour continuing straight to limit turns.
      let next, best = -Infinity;
      for (const n of current.neighbors) {
        if (steps[n.id] !== steps[current.id]-1) continue;
        const alignment = dx*(n.x-current.x) + dz*(n.z-current.z);
        if (alignment > best) { best = alignment; next = n; }
      }
      dx = next.x-current.x;
      dz = next.z-current.z;
      current = next;
      add(current);
    }
    add(stop);
    return {points, meters};
  }
  Object.assign(V,{roads,route});
})();
