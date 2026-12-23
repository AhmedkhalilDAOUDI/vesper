(() => {
  'use strict';
  const V=window.Vesper;
  const {block:B,halfRoad:R,edge,river,bankN,bankS,landmarks,rng,Geometry,sides,boost}=V;
  const black=[.039,.059,.083], stone=[.118,.157,.2], pewter=[.24,.274,.31];
  const brass=[.51,.365,.203], gold=[1.12,.745,.343], light=[1.43,1.065,.666], white=[1,1,1];
  const red=[1,.16,.09], teal=[.31,.81,.92], bronze=[.265,.194,.125];
  const offset=R+4.25;
  const lots=B-2*offset;
  const intensity=[.87,.64,.9,.62,.91,.81];

  function lamp(g,x,z) {
    g.column(x,.15,z,.255,.19,.66,black);
    g.column(x,.81,z,.2,.115,.12,brass);
    g.column(x,.93,z,.108,.068,3.47,black);
    g.column(x,4.4,z,.16,.31,.22,brass);
    g.column(x,4.62,z,.197,.32,.83,light);
    g.column(x,5.45,z,.395,.096,.35,bronze);
    g.column(x,5.79,z,.088,.012,.32,brass);
    for(const sx of [-1,1]) for(const sz of [-1,1]) {
      g.line(x+sx*.135,4.62,z+sz*.135,x+sx*.225,5.46,z+sz*.225,.036,black);
    }
    g.flare(x,5.06,z,5.6,[1,.62,.24]);
  }

  function tower(g,x,z,w,d,h,random,index,major=false) {
    const style=Math.floor(random()*6);
    const skin = boost(white, intensity[style] + random()*.25);
    const pivot = random() < .5 ? 0 : 1;
    const luminous = random()>.45 || major;
    const narrow = random() < .37;
    const tint = random() < .13 && !major ? [.49,.69,.8] : [.97,.68,.33];
    const capHeight = Math.min(h*.34, 9+random()*19);
    const floor = 9.2 + Math.floor(random()*4)*3.25;
    const tier = Math.max(5, h-floor-capHeight);
    g.mass(x,9.05,z,w,floor-8.8,d,2.6,boost(skin,.84),style,20,24);
    g.mass(x,floor,z,w+.56,.72,d+.56,2.6,stone);
    const tw = w*(narrow?.61:.8), td=d*(narrow?.69:.78);
    const bevel=(random()>.58?.19:.064)*Math.min(tw,td);
    const y0=floor+.6;
    g.mass(x,y0,z,tw,tier,td,bevel,skin,style,style===1?21:17,style===5?21:26);
    // Setback wings and long stone piers catch the moon from one side.
    const wingH=tier*(.35+random()*.32);
    if(index%3!==0) {
      g.mass(x,y0,z,pivot?w*.96:tw*.52,wingH,pivot?td*.52:d*.96,1.7,skin,(style+2)%6,17,25);
    }
    for (const [nx,nz] of sides) {
      const sideWidth=nx ? td : tw, radius=(nx?tw:td)/2;
      const faceX=x+nx*(radius+.09),faceZ=z+nz*(radius+.09);
      const pierWidth=(major?1.16:.59);
      for (const sign of [-1,1]) {
        const away=sign*(sideWidth/2-bevel-.65);
        const px=faceX+away*nz,pz=faceZ-away*nx;
        g.panel(px,y0,pz,nx,nz,pierWidth,tier+1.45,pewter);
        g.panel(px+nx*.015,y0,pz+nz*.015,nx,nz,pierWidth*.32,tier+1.2,bronze);
        if (luminous) {
          const length = tier*(major?.75:.32);
          g.panel(px+nx*.04,y0+tier-length,pz+nz*.04,nx,nz,.16,length+1,boost(tint,.84));
        }
      }
      if(major || style===1 || style===3) {
        const len=tier*.62;
        for(let k=-1;k<=1;k++) {
          g.panel(faceX+nz*k*.62,y0+tier-len,faceZ-nx*k*.62,nx,nz,.26,len,
            luminous?boost(tint,.74):pewter);
        }
      }
    }
    // A family of lantern crowns. Some end in a flat observation deck.
    let y=y0+tier;
    g.mass(x,y,z,tw+.48,.71,td+.48,bevel,stone);
    if(luminous) g.mass(x,y+.63,z,tw+.55,.14,td+.55,bevel,boost(tint,.84));
    const n = major ? 5 : 2 + Math.floor(random()*3);
    for(let s=0;s<n;s++) {
      const k=1-(s+1)*.79/n, a=tw*k,b=td*k,ch=capHeight/n;
      const crown=major || (style%3 && luminous);
      g.mass(x,y+.75,z,a,ch,b,Math.min(a,b)*.125,boost(skin,.93),style,16,23);
      if (crown) {
        for(const [nx,nz] of sides) {
          const rw=(nx?b:a)*.3, depth=(nx?a:b)*.5+.02;
          const cx=x+nx*depth,cz=z+nz*depth;
          for(const f of [-1,0,1]) {
            g.panel(cx+nz*rw*f,y+1,cz-nx*rw*f,nx,nz,Math.min(.66,rw*.45),ch*.85,boost(tint,.96+f*.15));
          }
        }
      }
      y+=ch;
      g.mass(x,y+.51,z,a+.37,.35,b+.37,Math.min(a,b)*.125,stone);
    }
    if(major || random()>.34) {
      const h=major?25:6+random()*12;
      g.column(x,y+.75,z,1.32,.35,h*.47,luminous?brass:stone,8);
      g.column(x,y+h*.45,z,.26,.048,h*.55,luminous?gold:pewter);
      g.flare(x,y+h,z,1.74,red);
      if(luminous) g.flare(x,y+1,z,8,[.48,.29,.13]);
    }
  }

  function marquees(g,stop) {
    const nx=stop.ns?-stop.side:0,nz=stop.ns?0:-stop.side;
    const x=stop.x-nx*offset,z=stop.z-nz*offset;
    const index=landmarks.indexOf(stop);
    const art=12+index;
    const tint=[2,4,6].includes(index)?teal:[1,5].includes(index)?red:gold;
    const beam=(dx,y,out,w,h,d,color) =>
      g.box(x+nz*dx+nx*out,y,z-nx*dx+nz*out,nx?d:w,h,nx?w:d,color,true,true);
    beam(0,.2,.1,20,22,.62,black);
    for(const i of [-1,1]) {
      for (let q=0;q<3;q++) {
        beam((7.38+q*.87)*i,.2,1.1-q*.22,.65,24-q*2.3,.63,bronze);
        beam((7.38+q*.87)*i,4.2,1.44-q*.22,.19,19.5-q*2.3,.07,boost(tint,.78));
      }
    }
    g.panel(x+nx*.55,.2,z+nz*.55,nx,nz,14.3,8.2,boost(white,1.15),index%2?6:9);
    beam(0,5.31,2.2,16,.36,4.5,brass);
    beam(0,5.7,2.2,18,1.74,4.4,black);
    beam(0,7.42,2.22,18.52,.28,4.65,brass);
    for(const y of [5.45,5.73,7.28,7.61]) beam(0,y,4.54,18,.072,.09,tint);
    for(let k=-8;k<=8;k++) beam(k,5.22,2.35,.23,.12,3.72,light);
    for(const s of [-1,0,1]) g.flare(x+nx*4.52+nz*s*5,5.33,z+nz*4.52-nx*s*5,6,boost(tint,.48));
    g.panel(x+nx*4.59,5.79,z+nz*4.59,nx,nz,10,1.46,white,art,.732,.285,.257,.002);
    if(stop.type==='station') {
      g.panel(x+nx*.8,10,z+nz*.8,nx,nz,10,10,white,19);
    } else {
      // Projecting double-sided blade sign, readable from either direction.
      beam(0,7.7,2.54,.87,20,4.65,bronze);
      for(const s of [-1,1]) {
        g.panel(x+nx*2.54+nz*.45*s,7.7,z+nz*2.54-nx*.45*s,nz*s,-nx*s,4.65,20,
          boost(white,1.22),art,.241,.995,.002,.002);
      }
      for(const s of [-1,0,1]) beam(.25*s,8,4.88,.09,19-Math.abs(s),.08,tint);
      g.flare(x+nx*4.96,11,z+nz*4.96,6.5,boost(tint,.5));
      g.flare(x+nx*4.96,24,z+nz*4.96,6.5,boost(tint,.55));
    }
  }

  function sidewalks(g,i,j,random) {
    const cx=(i+.5)*B,cz=(j+.5)*B,w=B-R*2;
    g.mass(cx,0,cz,w,.21,w,2.1,[.22,.255,.286]);
    g.flat(cx,.218,cz,w-.9,w-.9,stone,-2);
    const face=(B/2-offset);
    for (const [nx,nz] of sides) {
      const x=cx+nx*face,z=cz+nz*face;
      for(let k=-2;k<=2;k++) {
        const px=x+k*22*nz+nx*3.36,pz=z-k*22*nx+nz*3.36;
        lamp(g,px,pz);
      }
      for (let k=-3;k<=3;k++) {
        const sx=x+nz*k*12,sz=z-nx*k*12;
        // Pilasters and lamps along the colonnade.
        g.box(sx+nx*.28,.15,sz+nz*.28,nx?.62:.91,9.06,nz?.62:.91,stone);
        g.panel(sx+nx*.62,.26,sz+nz*.62,nx,nz,.2,8.82,bronze);
        if((k+1)%2===0) {
          g.panel(sx+nx*.65,3.29,sz+nz*.65,nx,nz,.31,1.7,light);
          g.flare(sx+nx*.8,4.14,sz+nz*.8,3.51,[.5,.29,.115]);
        }
      }
      if(random()>.32) {
        const a=(random()>.5?-1:1)*24;
        const xx=x+nz*a+nx*1.43,zz=z-nx*a+nz*1.43;
        g.box(xx,4.72,zz,nx?3:10,.63,nz?3:10,black,true,true);
        g.box(xx,5.25,zz,nx?3.1:10.1,.14,nz?3.1:10.1,brass);
        g.panel(xx+nx*1.53,4.86,zz+nz*1.53,nx,nz,9.74,.1,boost(gold,.86));
        g.panel(xx+nx*1.53,5.08,zz+nz*1.53,nx,nz,9.74,.07,boost(gold,.73));
        g.flat(xx,4.7,zz,nx?2.7:8.5,nz?2.7:8.5,boost(gold,.8));
      }
    }
  }

  function cityBlock(i,j,detail) {
    const g=new Geometry(), cx=(i+.5)*B, cz=(j+.5)*B;
    const random=rng((i+90)*34627 ^ (j+436)*7763443);
    const stop=landmarks.find(s=>s.i===i && s.j===j);
    if (detail) {
      sidewalks(g,i,j,random);
      if(stop) marquees(g,stop);
      return g;
    }
    const hFactor = .74+random()*.46;
    const front=6+Math.floor(random()*6);
    g.mass(cx,.16,cz,lots,8.98,lots,2.4,white,front,17,9);
    g.mass(cx,8.83,cz,lots+1,.44,lots+1,2.48,bronze);
    g.mass(cx,9.24,cz,lots+.87,.24,lots+.87,2.4,stone);
    g.mass(cx,9.48,cz,lots+.77,.09,lots+.77,2.4,boost(gold,.61));
    let n=0;
    for(const sx of [-1,1]) for(const sz of [-1,1]) {
      const major=(!!stop && n===1)||(i===-1 && j===-1 && n===2)||(i===0 && j===-3 && n===1);
      const x=cx+sx*lots*.25,z=cz+sz*lots*.25;
      const h=major ? 135+random()*54 : (32+Math.pow(random(),1.88)*108)*hFactor;
      tower(g,x,z,lots*.5-.28,lots*.5-.28,h,random,n++,major);
    }
    // High pedestrian galleries span a few avenues.
    if ((i===1 && j===0) || (i===-2 && j===1) || (i===0 && j===-4) ||
        (i===3 && j===-3) || (i===-3 && j===-1) || (i===2 && j===3)) {
      const x=i*B;
      g.box(x,17.5,cz,54,5.6,6.36,stone,true,true);
      for (const s of [-1,1]) {
        g.panel(x,18,cz+s*3.2,0,s,48,4.5,white,8,4,.97);
        for(const y of [17.7,22.83]) g.panel(x,y,cz+s*3.23,0,s,48,.15,gold);
      }
    }
    return g;
  }

  function parapet(g,x,z,w,d) {
    g.box(x,0,z,w,.44,d,stone);
    g.box(x,.41,z,w,.45,d,black);
    g.box(x,.86,z,w,.12,d,pewter);
    const n=Math.round(Math.max(w,d)/9);
    for(let k=0;k<n;k++) {
      const t=(k+.5)/n-.5;
      const px=x+(w>d?w*t:0),pz=z+(w<d?d*t:0);
      g.box(px,0,pz,.79,1.22,.79,stone);
      g.box(px,1.22,pz,.84,.12,.84,brass);
      if(k%3===0) lamp(g,px,pz);
    }
  }
  function bridge(g,x,n) {
    const mid=(bankS+bankN)*.5, span=bankS-bankN;
    const accent=n===0?gold:n===2?teal:boost(gold,.77);
    const rise=n===0?34:20;
    for(const sign of [-1,1]) {
      const px=x+sign*(R+.62);
      parapet(g,px,mid,1.23,span);
      for(const z of [bankN+9,bankS-9]) {
        g.mass(px,0,z,4.2,4,5,.65,stone);
        g.mass(px,4,z,3.4,rise-6,4.2,.56,pewter);
        for(const side of [-1,1]) {
          g.panel(px,4,z+side*2.12,0,side,1.62,rise-6,stone);
          g.panel(px,4,z+side*2.15,0,side,.245,rise-4,accent);
        }
        for(let k=0;k<4;k++)g.mass(px,rise-2+k*1.3,z,4.2-k*.83,1.32,4.8-k*.88,.44,k%2 ? brass:stone);
        g.column(px,rise+3.2,z,.72,.04,3.6,accent);
        g.flare(px,rise+4,z,5,accent);
        if(sign===1) {
          const y=n===0?18:14;
          g.box(x,y,z,R*2+1,.93,2.63,stone,true,true);
          for(const s of [-1,1]) {
            g.panel(x,y+.28,z+s*1.33,0,s,R*2,.18,accent);
            for(let q=-2;q<=2;q++) {
              g.line(x+q*1.18,y+1,z+s*.8,x+q*3.78,y+4.9-Math.abs(q)*1.45,z+s*.8,.35,brass);
            }
          }
        }
      }
      const spanInner=span-18;
      for (let j=0;j<18;j++) {
        const height=t=>6+(rise-7.2)*((t-9)/9)**2;
        const pz=bankN+9+spanInner*j/18;
        g.line(px,height(j),pz,px,height(j+1),pz+spanInner/18,.32,brass);
        g.line(px,1,pz,px,height(j),pz,.102,pewter);
        g.flare(px,height(j),pz,1.3,boost(accent,.77));
      }
    }
  }
  function boundaries() {
    const pieces=[];
    for(let i=-5;i<5;i++) {
      const g=new Geometry(), m=(i+.5)*B;
      for(const sign of [-1,1]) {
        const line=sign*(edge+R+.37);
        parapet(g,m,line,B+.02,.77);
        if (i!==river) parapet(g,line,m,.77,B+.02);
      }
      for (const bank of [bankN-.04,bankS+.04]) {
        const x=m+(i%2===0 ? 1 : -1)*R*.5;
        parapet(g,x,bank,B-R,.9);
      }
      // Distant waterfront skyline and the ends of the corniche.
      const far=new Geometry(), random=rng(i*185471+1314);
      for (const [nx,nz] of sides) {
        for(let k=-2;k<=2;k++) {
          const x=(m+k*B/5)*nz+nx*(edge+77+random()*132);
          const z=(m+k*B/5)*nx+nz*(edge+83+random()*154);
          const h=random()*155+35;
          const w=random()*16+19;
          far.mass(x,0,z,w,h,w,1.6,boost(white,.7),Math.floor(random()*6));
          far.mass(x,h,z,w*.6,h*.13,w*.6,1.6,boost(white,.57),2);
          if(random()>.5) far.column(x,h*1.12,z,1,.07,16,stone);
        }
      }
      pieces.push(g,far);
    }
    for(let i=-2;i<=2;i++) {
      const g=new Geometry();
      bridge(g,i*B*2,i);
      pieces.push(g);
    }
    return pieces;
  }
  Object.assign(V,{cityBlock,boundaries});
})();
