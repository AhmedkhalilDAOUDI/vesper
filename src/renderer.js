(() => {
  'use strict';
  const V=window.Vesper;
  const {clamp, mix, rng, block, count, river, validRoad, angleDiff} = V;
  const {sin,cos,abs,hypot,PI} = Math;
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const scale=(v,k)=>v.map(x=>x*k);
  function lens(eye, f, right, up, tan, aspect) {
    const x=scale(right,1/(tan*aspect)), y=scale(up,1/tan);
    const near=.09,far=1110, a=(far+near)/(far-near), b=-2*far*near/(far-near);
    const m=new Float32Array([
      x[0],y[0],a*f[0],f[0], x[1],y[1],a*f[1],f[1], x[2],y[2],a*f[2],f[2],
      -dot(x,eye),-dot(y,eye),b-a*dot(f,eye),-dot(f,eye),
    ]);
    const rays=new Float32Array([...scale(right,tan*aspect),...scale(up,tan),...f]);
    return {eye,f,right,tan,m,rays,aspect};
  }
  class ChaseCamera {
    constructor(car) {
      this.mode=0;
      this.snap(car);
    }
    snap(car) {
      this.yaw=car.heading;
      this.orbit=0;
      this.lift=0;
      this.rest=0;
      this.dragging=false;
      this.distance=0;
    }
    turn(dx,dy) {
      this.orbit-=dx*.006;
      this.lift=clamp(this.lift+dy*.013,-.78,4.7);
      this.rest=1.6;
    }
    update(car,aspect,dt) {
      if(!this.dragging) {
        this.rest-=dt;
        if(this.rest<=0) {
          this.orbit=angleDiff(this.orbit,0)*Math.exp(-dt*4.2);
          this.lift*=Math.exp(-dt*4.2);
        }
      }
      const hood=this.mode===2,low=this.mode===1;
      const target=car.heading+car.yaw*.067;
      this.yaw+=angleDiff(target,this.yaw)*(1-Math.exp(-dt*(hood?14:6.2)));
      const yaw=this.yaw+this.orbit;
      const s=sin(yaw),c=cos(yaw);
      const narrow=clamp((1.2-aspect)/.76,0,1);
      const velocity=Math.abs(car.speed)*.022;
      let radius=hood ? -.81 : (low?6.75:8.24)+narrow*1.14+velocity*.77;
      let height=hood ? 1.43 : (low?1.82:3.14)+this.lift+narrow*.46;
      if (!hood) {
        // Keep the chase lens outside walls when reversing into a corner.
        let safe=radius;
        for(let d=2.56;d<=radius;d+=.22) {
          if(!validRoad(car.x-s*d,car.z+c*d) && !validRoad(car.x-s*(d-2.8),car.z+c*(d-2.8))) {
            safe=Math.max(3.39,d-.19); break;
          }
        }
        this.distance=this.distance?Math.min(safe,mix(this.distance,radius,1-Math.exp(-dt*5))):safe;
        height+=Math.max(0,5.8-this.distance)*.31;
        radius=this.distance;
      }
      const eye=[car.x-s*radius,height,car.z+c*radius];
      const tan=Math.tan((hood?65:(low?54:57)+narrow*12+velocity*5)*PI/360);
      // Select the pitch from the desired on-screen height of the car.
      const slope=hood?-.042:Math.atan2(.82-height,radius)+Math.atan(tan*(low?.32:.324-narrow*.106));
      const f=[s*cos(slope),sin(slope),-c*cos(slope)];
      const right=[c,0,s], up=[-s*sin(slope),cos(slope),c*sin(slope)];
      return lens(eye,f,right,up,tan,aspect);
    }
  }

  function program(gl,vs,fs,name) {
    const p=gl.createProgram();
    for(const [type,source] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]) {
      const s=gl.createShader(type);
      gl.shaderSource(s,source);
      gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw new Error(name+' shader: '+gl.getShaderInfoLog(s));
      gl.attachShader(p,s);
      gl.deleteShader(s);
    }
    gl.linkProgram(p);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS)) throw new Error(name+': '+gl.getProgramInfoLog(p));
    const info={p};
    gl.useProgram(p);
    const slots={uNoise:0,uFacade:1,uReflect:2,uEnv:3,uImage:4,uBloom:5};
    for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++) {
      const key=gl.getActiveUniform(p,i).name;
      info[key]=gl.getUniformLocation(p,key);
      if(key in slots)gl.uniform1i(info[key],slots[key]);
    }
    return info;
  }
  function vao(gl,vertices,lengths,indices=null,instances=false) {
    const id=gl.createVertexArray();
    gl.bindVertexArray(id);
    const buffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices instanceof Float32Array ? vertices : new Float32Array(vertices),
      instances && vertices.length===28?gl.DYNAMIC_DRAW:gl.STATIC_DRAW);
    const stride=lengths.reduce((a,b)=>a+b);
    let k=0;
    lengths.forEach((size,i)=>{
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,size,gl.FLOAT,false,stride*4,k*4);
      if(instances) gl.vertexAttribDivisor(i,1);
      k+=size;
    });
    if(indices) {
      if(vertices.length/stride>65535) throw new Error('Block vertex budget exceeded');
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
    }
    gl.bindVertexArray(null);
    return {id,buffer,count:indices?indices.length:vertices.length/stride};
  }
  function clampTex(gl,target) {
    gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(target,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(target,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  }
  function target(gl,w,h,depth=false,samples=0,cube=false) {
    const fb=gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    const rb=(fmt,attachment)=>{
      const r=gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER,r);
      if(samples) gl.renderbufferStorageMultisample(gl.RENDERBUFFER,samples,fmt,w,h);
      else gl.renderbufferStorage(gl.RENDERBUFFER,fmt,w,h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,attachment,gl.RENDERBUFFER,r);
      return r;
    };
    let tex=null,color=null;
    if(samples) color=rb(gl.RGBA8,gl.COLOR_ATTACHMENT0);
    else {
      tex=gl.createTexture();
      const kind=cube?gl.TEXTURE_CUBE_MAP:gl.TEXTURE_2D;
      gl.activeTexture(gl.TEXTURE7);
      gl.bindTexture(kind,tex);
      gl.texStorage2D(kind,1,gl.RGBA8,w,h);
      clampTex(gl,kind);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,cube?gl.TEXTURE_CUBE_MAP_POSITIVE_X:kind,tex,0);
    }
    const z=depth?rb(gl.DEPTH_COMPONENT24,gl.DEPTH_ATTACHMENT):null;
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) throw new Error('Framebuffer unavailable');
    return {w,h,tex,fb,dispose(){
      if(tex)gl.deleteTexture(tex);
      if(z)gl.deleteRenderbuffer(z);
      if(color)gl.deleteRenderbuffer(color);
      gl.deleteFramebuffer(fb);
    }};
  }
  function noiseTexture(gl) {
    const tex=gl.createTexture(), random=rng(1738), buf=new Uint8Array(256*256);
    for(let i=0;i<buf.length;i++)buf[i]=random()*256;
    gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,256,256,0,gl.RED,gl.UNSIGNED_BYTE,buf);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    return tex;
  }
  const faces=[
    [[1,0,0],[0,0,-1],[0,-1,0]], [[-1,0,0],[0,0,1],[0,-1,0]],
    [[0,1,0],[1,0,0],[0,0,1]], [[0,-1,0],[1,0,0],[0,0,-1]],
    [[0,0,1],[1,0,0],[0,-1,0]], [[0,0,-1],[-1,0,0],[0,-1,0]],
  ];
  class Renderer {
    constructor(canvas,car,mobile) {
      this.canvas=canvas;
      const gl=this.gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,
        preserveDrawingBuffer:false,powerPreference:'high-performance'});
      if(!gl) throw new Error('WebGL 2 is unavailable');
      this.mobile=mobile;
      this.camera=new ChaseCamera(car);
      this.car=car;
      this.time=0;
      this.programs={};
      this.frame=0;
      for(const [k,pair] of Object.entries(V.programs))this.programs[k]=program(gl,pair[0],pair[1],k);
      gl.activeTexture(gl.TEXTURE0);
      this.noise=noiseTexture(gl);
      gl.activeTexture(gl.TEXTURE1);
      this.facade=V.materials(gl);
      const coupe=this.coupe=V.makeCoupe();
      this.body=vao(gl,coupe.body,[3,3,3,1]);
      this.wheel=vao(gl,coupe.wheel,[3,3,3,1]);
      this.lampData=new Float32Array(28);
      this.lamp=vao(gl,this.lampData,[3,1,3],null,true);
      this.blocks=[];
      this.bounds=[];
      this.env=target(gl,mobile?96:160,mobile?96:160,true,0,true);
      this.envIndex=0;
      this.envBase=null;
      this.textures=[];
      this.quality=1;
      this.resize();
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
    }
    async build() {
      const gl=this.gl;
      let mark=performance.now();
      const section=(g,x,z,detail=false)=>{
        const mesh=vao(gl,g.vertices,[3,2,3,1],g.indices);
        const lights=g.flares.length ? vao(gl,g.flares,[3,1,3],null,true):null;
        return {mesh,lights,x,z,detail};
      };
      for(let i=-count;i<count;i++) for(let j=-count;j<count;j++) {
        if(j===river)continue;
        for(const detail of [false,true]) {
          this.blocks.push(section(V.cityBlock(i,j,detail),(i+.5)*block,(j+.5)*block,detail));
        }
        if(performance.now()-mark>11) {
          await new Promise(resolve=>requestAnimationFrame(resolve));
          mark=performance.now();
        }
      }
      V.boundaries().forEach((g,i)=>{
        const b=section(g,0,0);
        b.index=i;
        this.bounds.push(b);
      });
    }
    resize() {
      const gl=this.gl, canvas=this.canvas;
      const a=Math.max(1,canvas.clientWidth),b=Math.max(1,canvas.clientHeight);
      const budget=this.mobile?900000:2150000;
      const scale=Math.min(window.devicePixelRatio||1,this.mobile?1.8:1.65,Math.sqrt(budget/(a*b)))*this.quality;
      const w=Math.max(2,Math.round(a*scale)),h=Math.max(2,Math.round(b*scale));
      if(canvas.width===w && canvas.height===h && this.textures.length) return;
      for(const tex of this.textures)tex.dispose();
      canvas.width=w; canvas.height=h;
      const samples=!this.mobile && this.quality>.87?Math.min(4,gl.getParameter(gl.MAX_SAMPLES)):0;
      this.default={w,h,fb:null};
      this.color=target(gl,w,h,!samples);
      this.main=samples?target(gl,w,h,true,samples):this.color;
      this.reflect=target(gl,Math.ceil(w*.55),Math.ceil(h*.55),true);
      this.blur1=target(gl,Math.ceil(w/4),Math.ceil(h/4));
      this.blur2=target(gl,this.blur1.w,this.blur1.h);
      this.textures=[...new Set([this.color,this.main,this.reflect,this.blur1,this.blur2])];
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D,this.reflect.tex);
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_CUBE_MAP,this.env.tex);
    }
    visible(cam,range,detailRange) {
      const [x,,z]=cam.eye,[fx,,fz]=cam.f;
      const w=cam.tan*cam.aspect;
      const all=[];
      for(const b of this.blocks) {
        const dx=b.x-x,dz=b.z-z, d2=dx*dx+dz*dz;
        const limit=b.detail?detailRange:range;
        if(d2>limit*limit) continue;
        const ahead=dx*fx+dz*fz, across=Math.abs(dx*cam.right[0]+dz*cam.right[2]);
        if(ahead< -88 || (Math.abs(cam.f[1])<.8 && across>ahead*w+86*Math.sqrt(1+w*w))) continue;
        all.push(b);
      }
      for (const b of this.bounds) {
        if(b.index>=20) {
          const dx=(b.index-22)*block*2-x,dz=(V.bankN+V.bankS)/2-z;
          if(dx*dx+dz*dz<range*range) all.push(b);
        } else {
          const riverDist=Math.abs(z-(V.bankS+V.bankN)*.5);
          const border=V.edge-Math.max(abs(x),abs(z));
          if(border<range || (b.index%2===0 && riverDist<range)) all.push(b);
        }
      }
      return all;
    }
    bind(target) {
      this.out=target;
      this.gl.bindFramebuffer(this.gl.FRAMEBUFFER,target.fb);
      this.gl.viewport(0,0,target.w,target.h);
    }
    use(name,cam,mirror=1) {
      const gl=this.gl,u=this.programs[name],car=this.car;
      gl.useProgram(u.p);
      if(u.uVP)gl.uniformMatrix4fv(u.uVP,false,cam.m);
      if(u.uRays)gl.uniformMatrix3fv(u.uRays,false,cam.rays);
      if(u.uEye)gl.uniform3fv(u.uEye,cam.eye);
      if(u.uSize)gl.uniform2f(u.uSize,this.out.w,this.out.h);
      if(u.uMirror)gl.uniform1f(u.uMirror,mirror);
      if(u.uTime)gl.uniform1f(u.uTime,this.time);
      if(u.uCar)gl.uniform4f(u.uCar,car.x,car.z,sin(car.heading),cos(car.heading));
      if(u.uBrake)gl.uniform1f(u.uBrake,car.brake);
      return u;
    }
    buildings(cam,blocks,mirror) {
      const gl=this.gl;
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST);
      this.use('sky',cam,mirror);
      gl.bindVertexArray(null);
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.enable(gl.DEPTH_TEST);
      this.use('city',cam,mirror);
      for (const b of blocks) {
        gl.bindVertexArray(b.mesh.id);
        gl.drawElements(gl.TRIANGLES,b.mesh.count,gl.UNSIGNED_SHORT,0);
      }
    }
    coach(cam,mirror) {
      const gl=this.gl,car=this.car,u=this.use('coach',cam,mirror);
      gl.uniform4f(u.uMotion,car.roll,car.pitch,car.steer*.41,car.travel/.39);
      gl.uniform4f(u.uWheel,0,0,0,0);
      gl.bindVertexArray(this.body.id);
      gl.drawArrays(gl.TRIANGLES,0,this.body.count);
      gl.bindVertexArray(this.wheel.id);
      for(const [x,y,z] of this.coupe.centers) {
        gl.uniform4f(u.uWheel,x,y,z,Math.sign(x));
        gl.drawArrays(gl.TRIANGLES,0,this.wheel.count);
      }
    }
    lamps(cam,blocks,mirror) {
      const gl=this.gl,u=this.use('flare',cam,mirror),car=this.car;
      gl.uniform1f(u.uFocal,this.out.h/(cam.tan*2));
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE,gl.ONE);
      gl.depthMask(false);
      for(const b of blocks) {
        if(!b.lights)continue;
        gl.bindVertexArray(b.lights.id);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,b.lights.count);
      }
      let j=0;
      const c=cos(car.heading),s=sin(car.heading);
      for(const group of [this.coupe.tailLights,this.coupe.headLights]) {
        for(const [x,y,z] of group) {
          const rear=z>0, distance=z+(rear?.047:-.045);
          this.lampData.set([car.x+c*x-s*distance,y+car.roll*x-car.pitch*z,car.z+s*x+c*distance,
            rear?1.47+car.brake*.85:2.23, rear?.9+car.brake*.68:1.31, rear?.031:.93,rear?.009:.57],j);
          j+=7;
        }
      }
      gl.bindVertexArray(this.lamp.id);
      gl.bindBuffer(gl.ARRAY_BUFFER,this.lamp.buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER,0,this.lampData);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,4);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    // Update one side of the car's environment probe at a time while moving.
    probe() {
      const gl=this.gl,{x,z}=this.car;
      const delta=this.envBase?hypot(x-this.envBase[0],z-this.envBase[1]):Infinity;
      if(delta<.24 && this.envIndex===0)return;
      if(this.envIndex===0) this.envBase=[x,z];
      const passes=delta>45?6:1;
      this.bind(this.env);
      for(let i=0;i<passes;i++) {
        const face=this.envIndex;
        gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_CUBE_MAP_POSITIVE_X+face,this.env.tex,0);
        const view=lens([x,1.12,z],...faces[face],1,1);
        this.buildings(view,this.visible(view,201,124),1);
        this.envIndex=(face+1)%6;
      }
    }
    filter(out,input,dx,dy,extract) {
      const gl=this.gl;
      this.bind(out);
      const u=this.use('blur');
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D,input.tex);
      gl.uniform2f(u.uOffset,dx/out.w,dy/out.h);
      gl.uniform1f(u.uExtract,extract);
      gl.drawArrays(gl.TRIANGLES,0,3);
    }
    render(dt) {
      const gl=this.gl,car=this.car;
      this.time+=dt; this.frame++;
      const cam=this.camera.update(car,this.default.w/this.default.h,dt);
      const blocks=this.visible(cam,490,215);
      this.probe();
      this.bind(this.reflect);
      this.buildings(cam,blocks,-1);
      this.coach(cam,-1);
      this.lamps(cam,blocks,-1);
      this.bind(this.main);
      this.buildings(cam,blocks,1);
      gl.bindVertexArray(null);
      this.use('road',cam);
      gl.drawArrays(gl.TRIANGLES,0,3);
      this.coach(cam,1);
      this.lamps(cam,blocks,1);
      gl.bindVertexArray(null);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      const rain=this.use('rain',cam);
      gl.uniform2f(rain.uVelocity,car.vx,car.vz);
      gl.drawArrays(gl.LINES,0,this.mobile?2800:4900);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);
      if(this.main!==this.color) {
        const {w,h}=this.main;
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,this.color.fb);
        gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT,gl.NEAREST);
      }
      this.filter(this.blur1,this.color,.84,0,1);
      this.filter(this.blur2,this.blur1,0,1.08,0);
      this.bind(this.default);
      this.use('finish');
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D,this.color.tex);
      gl.activeTexture(gl.TEXTURE5);
      gl.bindTexture(gl.TEXTURE_2D,this.blur2.tex);
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.enable(gl.DEPTH_TEST);
    }
  }
  Object.assign(V,{Renderer,ChaseCamera});
})();
