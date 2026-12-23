(() => {
  'use strict';
  const boost = (color, k) => [color[0]*k, color[1]*k, color[2]*k];
  const sides = [[0,1], [1,0], [0,-1], [-1,0]];
  const shade = [1, .79, .89, .68];

  // The city is static. All faces in each block share a buffer and a material atlas.
  class Geometry {
    constructor() {
      this.vertices = [];
      this.indices = [];
      this.flares = [];
    }
    flare(x,y,z,r,color) {
      this.flares.push(x,y,z,r,...color);
    }
    quad(a,b,c,d,color,mat=-1,u=1,v=1,u0=0,v0=0) {
      const vs=this.vertices, i=vs.length/9;
      vs.push(...a,u0,v0,...color,mat,...b,u0+u,v0,...color,mat,
        ...c,u0+u,v0+v,...color,mat,...d,u0,v0+v,...color,mat);
      this.indices.push(i,i+1,i+2, i,i+2,i+3);
    }
    // Anchored at the bottom middle of the surface, front normal (nx,0,nz).
    panel(x,y,z,nx,nz,w,h,...material) {
      const a=nz*w*.5, b=-nx*w*.5;
      this.quad([x-a,y+h,z-b],[x+a,y+h,z+b],[x+a,y,z+b],[x-a,y,z-b], ...material);
    }
    flat(x,y,z,w,d,color,mat=-1,u=1,v=1) {
      const l=x-w*.5,r=x+w*.5,b=z+d*.5,t=z-d*.5;
      this.quad([l,y,t],[r,y,t],[r,y,b],[l,y,b],color,mat,u,v);
    }
    box(x,y,z,w,h,d,color,top=true,bottom=false) {
      this.panel(x,y,z+d*.5,0,1,w,h,color);
      this.panel(x+w*.5,y,z,1,0,d,h,boost(color,.79));
      this.panel(x,y,z-d*.5,0,-1,w,h,boost(color,.89));
      this.panel(x-w*.5,y,z,-1,0,d,h,boost(color,.67));
      if (top) this.flat(x,y+h,z,w,d,boost(color,1.22));
      if (bottom) this.flat(x,y,z,w,d,boost(color,.55));
    }
    // A stepped outline with clipped corners. Translate tile widths into whole bays.
    mass(x,y,z,w,h,d,bevel,color,mat=-1,tw=19,th=26) {
      const l=x-w/2,r=x+w/2,b=z+d/2,t=z-d/2;
      const pts=[[l+bevel,b],[r-bevel,b],[r,b-bevel],[r,t+bevel],
        [r-bevel,t],[l+bevel,t],[l,t+bevel],[l,b-bevel]];
      for (let k=0;k<8;k++) {
        const [ax,az]=pts[k], [bx,bz]=pts[(k+1)%8];
        const dark=shade[k>>1]+(k%2?.11:0);
        const narrow=k%2 && bevel<3.6;
        this.quad([ax,y+h,az],[bx,y+h,bz],[bx,y,bz],[ax,y,az],
          boost(narrow && mat>=0?[.135,.167,.196]:color,dark),narrow?-1:mat,
          Math.max(1,Math.round(Math.hypot(bx-ax,bz-az)/tw)),Math.max(.4,Math.round(h/th)));
      }
      const k=this.vertices.length/9;
      for (const [px,pz] of pts) this.vertices.push(px,y+h,pz,0,0,.115,.147,.18,-1);
      for (let j=1;j<7;j++) this.indices.push(k,k+j,k+j+1);
    }
    column(x,y,z,r1,r2,h,color,n=6) {
      for (let j=0;j<n;j++) {
        const a=j*Math.PI*2/n,b=(j+1)*Math.PI*2/n;
        const sx=Math.sin(a),sz=Math.cos(a),tx=Math.sin(b),tz=Math.cos(b);
        this.quad([x+r2*sx,y+h,z+r2*sz],[x+r2*tx,y+h,z+r2*tz],
          [x+r1*tx,y,z+r1*tz],[x+r1*sx,y,z+r1*sz],boost(color,.77+Math.cos(a+.55)*.29));
      }
    }
    line(x,y,z,xx,yy,zz,w,color) {
      let a=zz-z, b=x-xx, l=Math.hypot(a,b);
      if (l<.0001) {a=1;b=0;l=1;}
      a*=w/l*.5;b*=w/l*.5;
      this.quad([x-a,y,z-b],[x+a,y,z+b],[xx+a,yy,zz+b],[xx-a,yy,zz-b],color);
      const dy=(Math.abs(yy-y)/l)<3 ? w*.5 : 0;
      const dx=dy?0:b, dz=dy?0:-a;
      this.quad([x+dx,y+dy,z+dz],[x-dx,y-dy,z-dz],
        [xx-dx,yy-dy,zz-dz],[xx+dx,yy+dy,zz+dz],color);
    }
  }
  Object.assign(window.Vesper,{Geometry,boost,sides});
})();
