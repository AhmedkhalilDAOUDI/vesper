// Coachwork in metres. The front of the car points along -Z.
(() => {
  'use strict';
  const V = window.Vesper = window.Vesper || {};
  const { PI, cos, sin, sqrt, abs } = Math, tau = 2 * PI;
  const mix = (a,b,t) => a + t*(b-a);
  const add = (a,b) => a.map((v,i) => v+b[i]);
  const sub = (a,b) => a.map((v,i) => v-b[i]);
  const scale = (a,k) => a.map(v => v*k);
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit = a => scale(a,1/(Math.hypot(...a)||1));
  const paint = [.047,.086,.129,1], chrome = [.81,.87,.93,2], glass = [.039,.086,.133,3];
  const gold = [1,.72,.35,6], red = [1,.036,.018,4], lamp = [1,.90,.65,5];
  const black = [.018,.022,.031,0], tyre = [.05,.054,.062,0], wall = [.73,.68,.55,0];
  const X = [1,0,0], Y = [0,1,0], Z = [0,0,1];

  // Cubic interpolation between stations of the coachbuilder's longitudinal profile.
  function loft(stations) {
    const last = stations.length-1;
    return z => {
      let i = 0;
      while (i < last-1 && z > stations[i+1][0]) i++;
      const a = stations[Math.max(i-1,0)], b = stations[i];
      const c = stations[i+1], d = stations[Math.min(last,i+2)];
      const span = c[0]-b[0], t = (z-b[0])/span;
      return b.slice(1).map((v,j) => {
        const k = j+1;
        const m = span*(c[k]-a[k])/(c[0]-a[0]), n = span*(d[k]-v)/(d[0]-b[0]);
        return mix(v,c[k],t*t*(3-2*t)) + t*(1-t)*((1-t)*m-t*n);
      });
    };
  }

  V.makeCoupe = function makeCoupe() {
    const body = [], wheel = [], centers = [], tailLights = [], headLights = [];
    let out = body;

    // A regular patch with smooth normals and optional reversed winding.
    function patch(n,m,mat,point,flip=false) {
      const verts = [];
      for (let j=0;j<=m;j++) for (let i=0;i<=n;i++) {
        const u=i/n, v=j/m, e=.0001, p=point(u,v);
        const du = sub(point(Math.min(1,u+e),v),point(Math.max(0,u-e),v));
        const dv = sub(point(u,Math.min(1,v+e)),point(u,Math.max(0,v-e)));
        const normal = unit(flip ? cross(dv,du) : cross(du,dv));
        const index = verts.push([...p,...normal,...mat])-1;
        if (i && j) {
          const a=verts[index-n-2], b=verts[index-n-1], c=verts[index], d=verts[index-1];
          if (flip) out.push(...a,...d,...c,...a,...c,...b);
          else out.push(...a,...b,...c,...a,...c,...d);
        }
      }
    }
    // Small metal mouldings follow a 3D centreline in a local tangent frame.
    function bead(curve,r,mat=chrome,n=12,sides=4,up=Y) {
      const frames = [];
      for (let i=0;i<=n;i++) {
        const t=i/n, p=curve(t);
        const tangent = unit(sub(curve(Math.min(1,t+.001)),curve(Math.max(0,t-.001))));
        const a = unit(cross(up,tangent)), b = cross(tangent,a);
        frames.push([p,a,b]);
      }
      patch(sides,n,mat,(u,v) => {
        const k=Math.min(n-1,Math.floor(v*n)), f=v*n-k;
        const at = ([p,a,b]) => add(p,add(scale(a,r*cos(tau*u)),scale(b,r*sin(tau*u))));
        const s = at(frames[k]), e = at(frames[k+1]);
        return s.map((x,i) => mix(x,e[i],f));
      });
    }
    function rod(a,b,r,mat=chrome,sides=5) {
      bead(t=>a.map((x,i)=>mix(x,b[i],t)),r,mat,1,sides,abs(a[1]-b[1])>Math.hypot(a[0]-b[0],a[2]-b[2])?Z:Y);
    }
    function oval(pos,radii,mat,n=12,m=6,tilt=0) {
      patch(n,m,mat,(u,v) => {
        const lat = (v-.5)*(PI-.001);
        const x = radii[0]*cos(lat)*sin(tau*u), y=radii[1]*sin(lat), z=radii[2]*cos(lat)*cos(tau*u);
        return add(pos,[x,y*cos(tilt)-z*sin(tilt),z*cos(tilt)+y*sin(tilt)]);
      });
    }
    function panel(pos,width,height,mat) {
      patch(1,1,mat,(u,v) => add(pos,[(u-.5)*width,(v-.5)*height,0]));
    }

    // z, half breadth, waist, crown. A single skin from bonnet to boot
    // avoids a visible joint in the long curved roof reflection.
    const profile = loft([
      [-2.42,.19,.53,.79],[-2.35,.34,.63,.94],[-2.1,.47,.74,1.01],
      [-1.44,.55,.83,1.065],[-.93,.67,.91,1.11],[-.81,.72,.95,1.15],
      [-.46,.758,.98,1.532],[-.25,.764,.982,1.62],[.10,.771,.98,1.655],
      [.48,.769,.96,1.632],[.78,.756,.945,1.55],[1.15,.732,.917,1.346],
      [1.49,.696,.874,1.131],[1.92,.638,.773,.959],[2.21,.608,.65,.782],
      [2.34,.562,.516,.606],[2.39,.53,.386,.41]
    ]);
    function skin(a,z,h=0) {
      const [w,y,top] = profile(z);
      const x=sin(a), c=cos(a), rise=sqrt(Math.max(0,1+x*x*.69));
      return [(w+h)*x, y + ((top-y)*rise+h)*c, z];
    }
    patch(24,46,paint,(u,v)=>skin(PI*(u-.5),mix(-2.42,2.39,v)),true);
    const sides=[-1,1];
    for (const s of sides) {
      patch(3,32,paint,(u,v)=>{
        const z=mix(-2.42,2.39,v), [w,y]=profile(z);
        return [s*w*(1-.102*u*u),mix(y,.24,u),z];
      },s===1);
      bead(t=>skin(s*1.54,mix(-2.19,2.31,t),.007),.014,chrome,27);
      bead(t=>skin(s*1.50,mix(-1.98,2.21,t),.006),.004,gold,24,4);
    }
    patch(1,1,black,(u,v)=>[1.2*(u-.5),.235,(v-.5)*4.51]);
    for (const s of sides) {
      const z=s===1?2.39:-2.42, [w,y,p]=profile(z);
      patch(12,1,paint,(u,v)=>[w*sin((u-.5)*PI),mix(.235,y+(p-y)*cos((u-.5)*PI),v),z],s<0);
    }
    // A slight offset and rounded corners let the glass and its surround
    // sit directly on the doubly curved roof.
    function light(point,n,m,flip) {
      function frame(u,v) {
        const a=2*u-1, b=2*v-1;
        return point(.5+.5*a*(1-.061*b**8),.5+.5*b*(1-.107*a**8));
      }
      patch(n,m,glass,frame,flip);
      for(const k of [0,1]) {
        bead(t=>frame(t,k),.012,chrome,n,4,Z);
        bead(t=>frame(k,t),.012,chrome,m,4,X);
      }
    }
    for (const s of sides) {
      light((u,v)=>skin(s*mix(.027,.93,u),mix(.86+.041*u*u,1.314-.07*u*u,v),.015),10,6,s===1);
      light((u,v)=>skin(s*mix(.021,.907,u),mix(-.803+.069*u*u,-.414+.028*u*u,v),.016),8,5,s===1);
      const sideWindow = (u,v) => skin(s*mix(1.487,.951,v),mix(-.725+.344*v,.51-.066*v,u),.015);
      light(sideWindow,10,6,s>0);
      light((u,v)=>skin(s*mix(1.48,.965,v),mix(.565-.066*v,1.23-.45*v,u),.016),7,5,s>0);

      // Door shut lines, handles and rear view mirrors.
      for (const z of [-.735,.55]) {
        bead(t=>[s*(profile(z)[0]*(1-.102*t*t)+.003),mix(profile(z)[1],.29,t),z+.04*t],.006,black,5,4,Z);
      }
      rod([s*.79,.898,.28],[s*.79,.898,.46],.016);
      oval([s*.775,.898,.44],[.031,.027,.032],chrome,7,4);
      rod([s*.743,1.005,-.649],[s*.903,1.132,-.702],.013);
      oval([s*.91,1.153,-.691],[.082,.077,.037],chrome);
      oval([s*.91,1.153,-.677],[.069,.066,.031],glass,10,5);
      for(let i=0;i<9;i++) {
        const z=-1.36+i*.044;
        rod(skin(s*1.37,z,.006),skin(s*1.105,z+.038,.006),.011,black,4);
      }
    }
    for (const [a,b] of [[-2.385,-.795],[1.348,2.388]]) {
      bead(t=>skin(0,mix(a,b,t),.006),.009,chrome,17);
    }

    // Swept, separate wings with a sculpted outer lip around each tyre.
    for (const s of sides) {
      for (const front of [true,false]) {
        const cz=front?-1.53:1.48;
        centers.push([s*.863,.39,cz]);
        const wing = loft(front ? [
          [-.86,.116,.62,.43,.57],[-.69,.218,.729,.589,.873],
          [-.38,.269,.766,.741,1.045],[-.06,.278,.777,.776,1.087],
          [.33,.27,.778,.675,.988],[.71,.243,.772,.454,.711],
          [1.05,.212,.765,.326,.45],[1.41,.139,.775,.274,.298]
        ] : [
          [-1.12,.122,.798,.274,.303],[-.85,.228,.801,.414,.601],
          [-.50,.263,.794,.657,.946],[-.16,.284,.788,.761,1.077],
          [.16,.284,.777,.768,1.075],[.54,.264,.765,.636,.891],
          [.784,.225,.746,.466,.654],[.91,.157,.699,.308,.391]
        ]);
        const start=front?-.86:-1.12, end=front?1.41:.91;
        const lip = z => .28+sqrt(Math.max(0,.55**2-(z*1.20)**2));
        const skirt = (u,z) => {
          const [r,x,y,h] = wing(z), bottom = lip(z);
          const waist=Math.max(y,bottom+.018);
          if (u<0) return [s*(x+r*(1-.051*u*u)),mix(waist,bottom,-u),cz+z];
          const t=PI*u;
          return [s*(x+r*cos(t)),waist+(h-waist)*sin(t),cz+z];
        };
        patch(10,23,paint,(u,v)=>skirt(u,mix(start,end,v)),s<0);
        // Close the leading and trailing faces and shade the wheel housings.
        for (const z of [start,end]) {
          patch(12,1,paint,(u,v)=>{
            const [x,y] = skirt(u,z);
            return [x,mix(.28,y,v),cz+z];
          },(z===end)===(s===1));
        }
        patch(1,18,black,(u,v)=>{
          const z=mix(start,end,v), [x,y]=skirt(-1,z);
          return [mix(x,s*.45,u),y-.002,cz+z];
        },s>0);
        patch(1,18,paint,(u,v)=>{
          const z=mix(start,end,v), [x,y]=skirt(1,z);
          return [x,mix(.278,y,u),cz+z];
        },s>0);
        const stations = [start,(start-.46)/2,-.46,-.45,-.421,-.379,-.314,-.22,-.11,0,
          .11,.22,.314,.379,.421,.45,.46,(.46+end)/2,end];
        for(let i=1;i<stations.length;i++) {
          patch(1,1,paint,(u,v)=>skirt(u-1,mix(stations[i-1],stations[i],v)),s<0);
        }
        bead(t=>skirt(-1,.4584*sin(PI*(t-.5))),.012,chrome,16,4,X);
        bead(t=>skirt(.31,mix(start+.065,end-.029,t)),.009,chrome,17,4);
      }
      oval([s*.443,.452,-1.843],[.299,.19,.559],paint,12,6);
      oval([s*.588,.484,1.854],[.28,.231,.479],paint,12,6);
      oval([s*.803,.276,-.025],[.185,.053,1.405],paint,16,5);
      for(const y of [.247,.291]) rod([s*.975,y,-.813],[s*.975,y,.775],.013);
      const rear=[s*.81,.647,2.255], front=[s*.74,.778,-2.228];
      oval(rear,[.088,.153,.077],chrome,10,6,-.67);
      const lens=add(rear,[0,.033,.045]);
      oval(lens,[.067,.124,.058],red,10,6,-.67);
      tailLights.push(add(lens,[0,.019,.063]));
      oval(front,[.172,.172,.133],chrome,12,6);
      oval(add(front,[0,0,-.057]),[.145,.145,.101],lamp,12,6);
      headLights.push(add(front,[0,0,-.16]));
      const pipe=[s*.59,.205,2.429];
      rod(add(pipe,[0,0,-.32]),pipe,.05,chrome,8);
      oval(pipe,[.041,.041,.006],black,8,3);
    }

    // Double edge bumpers, grille, V mascot and winged maker's badge.
    for (const s of sides) {
      const bar=(t,y,r=0)=>[t*1.007,y,s*(2.475-.224*t**4+r)];
      patch(24,1,chrome,(u,v)=>bar(u*2-1,.286+.102*v),s<0);
      for (const y of [.288,.385]) bead(t=>bar(t*2-1,y),.022,chrome,15);
      bead(t=>bar(t*2-1,.335,.002),.011,black,15,4);
      for (const k of sides) {
        oval(bar(k*.479,.352,.023),[.038,.161,.047],chrome,8,5);
        oval(bar(k*.479,.352,.063),[.017,.122,.014],black,7,4);
      }
    }
    oval([0,.676,-2.381],[.263,.356,.091],chrome,16,8);
    oval([0,.676,-2.398],[.234,.335,.084],black,16,8);
    for(let i=-7;i<=7;i++) {
      const x=i*.028, f=sqrt(1-(x/.235)**2);
      bead(t=>{
        const a=mix(-1.35,1.35,t);
        return [x,.676+.331*f*sin(a),-2.404-.084*f*cos(a)];
      },i===0?.012:.005,chrome,6,4,X);
    }
    rod([0,.984,-2.18],[0,1.109,-2.22],.011,gold);
    for(const s of sides) {
      for(let i=0;i<3;i++) {
        rod([0,1.065+i*.014,-2.22],[s*(.046+i*.021),1.094+i*.021,-2.16+i*.028],.009,gold);
      }
      for(let j=0;j<3;j++) {
        const a=2.265-j*.024;
        rod(skin(s*.025,a,.01),skin(s*(.122+.076*j),a-.035,.01),.007,gold,5);
      }
    }
    oval(skin(0,2.236,.012),[.035,.065,.022],gold,10,6,-.86);
    oval(skin(0,2.236,.031),[.023,.042,.016],paint,10,5,-.86);
    panel([0,.464,2.394],.37,.115,chrome);
    panel([0,.464,2.396],.351,.096,black);
    // Small enamel plate in raised brass lettering.
    const glyphs=['072','2068 35','203586','60253','2068 35','60253 48'];
    glyphs.forEach((path,i)=>{
      const p=k=>[(i-2.5)*.054+(k%3-1)*.018,.464+(1-Math.floor(k/3))*.031,2.40];
      for (const stroke of path.split(' ')) {
        for(let j=1;j<stroke.length;j++) rod(p(+stroke[j-1]),p(+stroke[j]),.004,gold,4);
      }
    });

    // One shared spinning wheel. Mirror on X for the driver's side.
    out=wheel;
    const lathe=(rings,mat,n=22)=>{
      for(let i=1;i<rings.length;i++) {
        const [a,b]=rings[i-1], [c,d]=rings[i];
        patch(n,1,mat,(u,v)=>[mix(a,c,v),mix(b,d,v)*cos(tau*u),mix(b,d,v)*sin(tau*u)]);
      }
    };
    lathe([[-.111,.001],[-.111,.32],[-.09,.376],[-.062,.39],[.062,.39],[.105,.363],[.116,.317],[.11,.235]],tyre);
    lathe([[.117,.321],[.117,.27]],wall);
    lathe([[.111,.252],[.129,.242],[.126,.224],[.111,.211]],chrome);
    lathe([[.11,.216],[.115,.172],[.148,.138]],paint);
    lathe([[.133,.167],[.162,.157],[.18,.113],[.19,.052]],chrome);
    lathe([[.19,.052],[.195,.042],[.196,.001]],gold,14);
    return {body:new Float32Array(body),wheel:new Float32Array(wheel),centers,tailLights,headLights};
  };
})();
