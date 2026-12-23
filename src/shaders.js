(() => {
  'use strict';
  const V = window.Vesper;
  const header = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DArray;
uniform mat4 uVP;
uniform vec3 uEye;
uniform vec2 uSize;
uniform float uMirror;
uniform float uTime;
uniform vec4 uCar;
uniform float uBrake;
uniform sampler2D uNoise;
`;
  const fragment = header + `
out vec4 pixel;
float noise(vec2 p) {return texture(uNoise,p/256.).x;}
float square(float x){return x*x;}
vec3 atmosphere(vec3 pos,vec3 c) {
  vec3 rel=pos-uEye*vec3(1.,uMirror,1.);
  float d=length(rel);
  float haze=1.-exp2(-d*(.00365+d*.000015));
  float horizon=exp(-max(0.,pos.y-8.)*.014);
  vec3 fog=mix(vec3(.048,.104,.169),vec3(.195,.292,.37),horizon);
  fog+=vec3(.058,.063,.063)*max(0.,-rel.z/max(d,.1))*horizon;
  return mix(c,fog,clamp(haze,0.,1.));
}
vec2 relative(vec3 p) {
  vec2 q=p.xz-uCar.xy;
  return vec2(dot(q,uCar.wz),dot(q,vec2(uCar.z,-uCar.w)));
}
vec3 headlamp(vec2 p,float y) {
  float d=p.y-1.85;
  vec2 lane=vec2(abs(p.x)-.73,y-.78+.053*d);
  float spread=max(.25,d*.245+.21);
  float radial=dot(lane*vec2(1.,1.75),lane*vec2(1.,1.75))/(spread*spread);
  float hot=exp2(-radial*2.)*.29+exp2(-radial*.51)*.16;
  float fade=smoothstep(0.,1.,d)*(1.-smoothstep(5.,32.,d));
  return vec3(1.,.86,.61)*hot*fade;
}
`;
  const full = header + `
out vec2 uv;
void main() {
  uv=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
  gl_Position=vec4(uv*2.-1.,0.,1.);
}`;
  const sky = fragment + `
in vec2 uv;
uniform mat3 uRays;
float cloud(vec2 p) {
  return noise(p)*.52+noise(p*2.4)*.26+noise(p*5.1)*.14+noise(p*11.8)*.08;
}
void main() {
  vec3 d=normalize(uRays*vec3(uv*2.-1.,1.));
  d.y*=uMirror;
  vec3 moon=normalize(vec3(-.004,.236,-1.));
  float r=length(d-moon);
  float h=max(0.,d.y);
  vec2 p=d.xz/(h+.15);
  float n=cloud(p*3.45+vec2(uTime*.029,-uTime*.008));
  float mist=smoothstep(.25,.72,n);
  float fade=exp2(-h*5.6);
  vec3 c=mix(vec3(.019,.045,.083),vec3(.225,.321,.415),fade);
  c+=vec3(.026,.054,.079)*(n*2.-.63);
  float halo=.39*exp(-r*8.)+.38*exp(-r*30.);
  c+=vec3(.89,.904,.95)*halo*(1.23-.65*mist);
  c+=vec3(.31,.35,.4)*exp(-r*11.)*smoothstep(.42,.675,n);
  vec2 disk=(d.xy-moon.xy)*24.;
  float craters=cloud(disk*6.);
  vec3 diskColor=vec3(1.,.96,.835)*(.665+craters*.375);
  c=mix(c,diskColor,1.-smoothstep(.0438,.0455,r));
  c=mix(c,vec3(.18,.26,.355),.54*smoothstep(.565,.78,n)*smoothstep(.02,.21,h));
  // Searchlights pivot slowly about the distant rooftops.
  for(int k=0;k<3;k++) {
    float f=float(k);
    float shift=.28*sin(uTime*.114+f*3.1)+.12;
    float a=atan(d.x,-d.z)-(-.24+f*.23)-(h-.085)*shift;
    c+=vec3(.10,.13,.145)*exp(-abs(a)/(.002+.032*h))*smoothstep(.082,.17,h)*(1.-smoothstep(.15,.54,h));
  }
  if(d.y<0.) c=mix(c,vec3(.027,.05,.076),smoothstep(0.,.16,-d.y));
  pixel=vec4(c,1.);
}
`;
  const cityVS = header + `
layout(location=0) in vec3 pos;
layout(location=1) in vec2 tc;
layout(location=2) in vec3 tint;
layout(location=3) in float material;
out vec3 world;
out vec2 uv;
flat out vec3 col;
flat out float mat;
void main() {
  world=pos; uv=tc; col=tint; mat=material;
  gl_Position=uVP*vec4(pos*vec3(1.,uMirror,1.),1.);
}`;
  const cityFS = fragment + `
in vec3 world;
in vec2 uv;
flat in vec3 col;
flat in float mat;
uniform sampler2DArray uFacade;
void main() {
  vec3 c=col;
  if(mat>=0.) {
    vec3 s=texture(uFacade,vec3(uv,mat)).rgb;
    c*=s;
    if(mat<6.) {
      float bay=fract(sin(dot(floor(uv),vec2(23.724,6.627)))*2454.3);
      c*=mix(.82,1.16,bay);
    }
  }
  if(mat< -1.5) {
    vec2 grid=fract(world.xz*vec2(.65,.88));
    float lines=smoothstep(.015,.032,min(grid.x,grid.y));
    c*= .69+.22*lines+.26*noise(world.xz*3.);
  }
  float lum=max(max(c.r,c.g),c.b);
  float high=smoothstep(.27,.96,lum);
  c=mix(c*vec3(.66,.725,.808),c*1.13,high);
  c+=vec3(.009,.017,.026)*smoothstep(10.,40.,world.y);
  if(world.y<10.) {
    vec2 p=abs(mod(world.xz+58.,116.)-58.);
    float across=min(p.x,p.y), along=max(p.x,p.y);
    float alongLamp=mod(along-3.,22.)-11.;
    float dist=length(vec3(across-11.5,alongLamp,world.y-5.));
    vec3 amber=vec3(.42,.239,.094)*exp(-dist*.45);
    c+=(1.-high)*(amber+headlamp(relative(world),world.y)*1.34);
  }
  pixel=vec4(atmosphere(world,c),1.);
}
`;
  const roadVS = header + `
out vec3 world;
void main(){
  vec2 corner=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
  world=vec3(uEye.x,0.,uEye.z)+vec3((corner.x*2.-1.)*950.,0.,(corner.y*2.-1.)*950.);
  gl_Position=uVP*vec4(world,1.);
}`;
  const roadFS = fragment + `
in vec3 world;
uniform sampler2D uReflect;
float streak(float x,float w,float blur){return 1.-smoothstep(w-blur,w+blur,abs(x));}
void main() {
  vec2 p=world.xz;
  vec2 g=abs(mod(p+58.,116.)-58.);
  bool isWater=(p.y<${V.bankS.toFixed(2)} && p.y>${V.bankN.toFixed(2)} &&
    (abs(mod(p.x+116.,232.)-116.)>10.63 || abs(p.x)>490.)) || max(abs(p.x),abs(p.y))>590.7;
  float d=length(world-uEye);
  float distFade=1.-smoothstep(35.,108.,d);
  vec2 coord=gl_FragCoord.xy/uSize;
  vec2 ripple=p*4.;
  float gritty=noise(p*47.);
  float wet=noise(p*.61)*.45+noise(p*2.43)*.36+noise(p*12.72)*.19;
  float speckle=textureLod(uNoise,p*.19,0.).r;
  float lightNoise=noise(p*vec2(9.,17.)+uTime*.84);
  float roughness=.16+.84*smoothstep(.27,.72,wet);
  float f=1.-clamp(uEye.y/d,0.,1.);
  vec2 distortion=vec2(noise(ripple*2.)-.5,noise(ripple*4.1)-.5)+vec2(noise(ripple*15.),lightNoise)*.35-.175;
  distortion+=vec2((speckle-.5)*.14,(gritty-.5)*.49);
  distortion*=vec2(.018,.105)*roughness*(.16+.84*distFade);
  if(isWater) distortion+=vec2(.014,.08)*(noise(p*vec2(.48,3.5)+vec2(0.,uTime))-.5);
  vec2 spread=vec2(.00035,.0055)*roughness;
  vec3 reflected=texture(uReflect,coord+distortion).rgb*.50;
  reflected+=texture(uReflect,coord+distortion+spread).rgb*.25;
  reflected+=texture(uReflect,coord+distortion-spread).rgb*.25;
  float reflectionWeight=(.17+.68*pow(f,1.57))*(1.16-.45*roughness);
  if(isWater) {
    pixel=vec4(atmosphere(world,vec3(.014,.039,.061)+reflected*.78),1.);
    return;
  }
  float aggregate=mix(.6,1.28,gritty)*(.7+.63*wet);
  vec3 c=vec3(.035,.061,.091)*aggregate;
  float across=min(g.x,g.y),along=max(g.x,g.y);
  float aa=clamp(fwidth(across)*.7,.008,.35);
  float crossAA=clamp(fwidth(along),.008,.3);
  float inside=smoothstep(12.46,12.55,along);
  float stripe=streak(across-.143,.046,aa)*inside;
  float dash=streak(across-5.29,.067,aa)*smoothstep(.1,.2,fract(along*.117))*(1.-smoothstep(.65,.75,fract(along*.117)))*inside;
  float edgeLine=streak(across-9.74,.071,aa)*smoothstep(10.8,11.1,along);
  float crossing=smoothstep(10.85,10.93,along)*(1.-smoothstep(12.23,12.31,along))*
    (1.-smoothstep(8.9,9.1,across))*streak(mod(across+.59,1.18)-.59,.29,aa);
  float stops=streak(along-12.72,.088,crossAA)*smoothstep(.29,.4,across)*(1.-smoothstep(9.,9.1,across));
  float lines=min(1.,crossing*.54+dash+stops*.8+edgeLine*.66);
  float wear=(.28+.72*smoothstep(.15,.59,noise(p*23.)))*(.38+.62*distFade);
  c+=wear*(lines*vec3(.25,.265,.274)+stripe*vec3(.43,.298,.15));
  float lampX=abs(across-11.5),lampZ=mod(along-3.,22.)-11.;
  float lightPool=exp2(-.041*(lampX*lampX+lampZ*lampZ));
  c+=vec3(.17,.107,.042)*lightPool*aggregate;
  vec2 local=relative(world);
  c+=headlamp(local,0.)*(.5+.64*aggregate);
  c+=reflected*reflectionWeight*(.86+speckle*.29);
  // Scattered taillight highlights break up on patches of wet aggregate.
  float trail=-local.y-2.08;
  float radius=.23+.102*clamp(trail,0.,8.);
  float shine=exp2(-square((abs(local.x)+distortion.x*20.-.81)/radius));
  shine*=smoothstep(-.39,.15,trail)*exp2(-max(trail,0.)*.76);
  c+=vec3(.92,.029,.008)*shine*(.36+.77*uBrake)*(.23+speckle*.72+gritty*.14);
  vec2 shadow=max(abs(local)-vec2(.86,2.06),0.);
  c*=.13+.87*smoothstep(.04,.77,length(shadow));
  pixel=vec4(atmosphere(world,c),1.);
}
`;
  const coachVS=header + `
layout(location=0) in vec3 pos;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 tint;
layout(location=3) in float material;
uniform vec4 uWheel;
uniform vec4 uMotion;
out vec3 world;
out vec3 norm;
flat out vec3 base;
flat out float mat;
mat2 rot(float a) {float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
vec3 transform(vec3 p,bool point) {
  if(uWheel.w!=0.) {
    p.x*=uWheel.w;
    p.yz=rot(-uMotion.w)*p.yz;
    if (uWheel.z<0.) p.xz=rot(uMotion.z)*p.xz;
    if(point) p+=uWheel.xyz;
  } else {
    if(point) p.y-=.57;
    p.xy=rot(uMotion.x)*p.xy;
    p.yz=rot(uMotion.y)*p.yz;
    if(point) p.y+=.57;
  }
  p.xz=mat2(uCar.w,uCar.z,-uCar.z,uCar.w)*p.xz;
  if(point) p.xz+=uCar.xy;
  return p;
}
void main() {
  world=transform(pos,true);
  norm=transform(normal,false);
  base=tint; mat=material;
  gl_Position=uVP*vec4(world*vec3(1.,uMirror,1.),1.);
}`;

  const coachFS=fragment + `
in vec3 world;
in vec3 norm;
flat in vec3 base;
flat in float mat;
uniform samplerCube uEnv;
void main() {
  vec3 n=normalize(norm);
  vec3 v=normalize(uEye*vec3(1.,uMirror,1.)-world);
  vec3 r=reflect(-v,n);
  float fres=pow(1.-abs(dot(n,v)),3.);
  vec3 env=texture(uEnv,r).rgb;
  float sky=smoothstep(-.12,.62,r.y);
  vec3 sheen=vec3(.19,.27,.36)*sky;
  float highlight=smoothstep(.24,.67,dot(env,vec3(.33,.51,.16)));
  vec3 mirror=env*(.63+highlight*.95)+sheen*.26;
  vec3 c=base*(.42+.37*n.y);
  if(mat==1.) {
    c=base*(.4+n.y*.37)+mirror*(.19+fres*.71+highlight*.32);
    c+=sheen*(.12+fres*.20);
  } else if(mat==2. || mat==6.) {
    c=base*(mirror*1.37+.129+fres*.28+smoothstep(.0,.6,r.y)*.09);
    c+=base*.38*exp(-abs(r.y-.1)*14.);
    if(mat==6.) c+=base*.33;
  } else if(mat==3.) {
    c=vec3(.018,.036,.055)+mirror*(.27+.45*fres)+sheen*.16;
  } else if(mat==4.) {
    c=vec3(1.,.044,.016)+vec3(.21,.18,.095)*(uBrake+.7*max(n.y,0.));
  } else if(mat==5.) {
    c=vec3(1.,.964,.787);
  }
  if(mat>0. && mat<4.) {
    float sparkle=textureLod(uNoise,world.xy*.54+world.zz*.341,0.).r;
    c+=smoothstep(.93,.994,sparkle)*(.051+.23*highlight)*max(n.y,.1);
  }
  if(mat!=4. && mat!=5.) {
    vec2 l=relative(world);
    float gap=length(vec3(abs(l.x)-.81,world.y-.69,l.y+2.31));
    c+=vec3(.72,.021,.006)*exp(-gap*5.)*(.48+uBrake*.72);
    c*=smoothstep(-.11,.39,world.y);
  }
  pixel=vec4(c,1.);
}
`;
  // Camera-facing flares are quads to avoid the hardware point-size limit.
  const flareVS=header + `
layout(location=0) in vec3 pos;
layout(location=1) in float radius;
layout(location=2) in vec3 tint;
uniform float uFocal;
out vec2 uv;
out vec3 col;
void main() {
  int n=gl_VertexID;
  uv=vec2(float(n&1),float((n>>1)&1))*2.-1.;
  vec4 clip=uVP*vec4(pos*vec3(1.,uMirror,1.),1.);
  float distance=max(clip.w,.01);
  col=tint*(1.-smoothstep(52.,255.,distance));
  clip.xy+=uv*max(uFocal*radius*.5,4.*distance)/uSize*2.;
  clip.z-=min(.003,.024/max(.1,distance));
  gl_Position=clip;
}`;
  const flareFS=fragment + `
in vec2 uv;
in vec3 col;
void main() {
  float r=length(uv);
  float haze=exp(-r*5.5)*.31+exp(-r*15.)*.55+exp(-r*39.)*.86;
  float streak=exp(-abs(uv.y)*155.-abs(uv.x)*5.)*.23;
  pixel=vec4(col*(haze+streak)*(1.-smoothstep(.64,1.,r)),0.);
}`;
  const rainVS=header + `
uniform vec2 uVelocity;
out float opacity;
float rand(float n) {return fract(sin(n*12.351)*43758.5453);}
void main() {
  float id=float(gl_VertexID/2)+1.;
  float end=float(gl_VertexID&1);
  vec3 a=vec3(rand(id),rand(id+168.),rand(id+3546.));
  vec3 vel=vec3(-1.57,-18.-a.z*5.8,.4);
  vec3 extent=vec3(29.,16.,29.);
  vec3 p=mod(a*extent+vel*uTime-uEye,extent)-extent*.5+uEye;
  p+=(vel-vec3(uVelocity.x,0.,uVelocity.y))*(end*(.014+a.x*.025));
  vec4 clip=uVP*vec4(p,1.);
  opacity=(.06+.24*a.y)*smoothstep(.48,2.6,clip.w)*(1.-smoothstep(4.,15.,clip.w))*smoothstep(0.,.14,p.y)*(.3+end*.7);
  gl_Position=clip;
}`;
  const rainFS=fragment + `
in float opacity;
void main() {pixel=vec4(.53,.686,.812,opacity);}`;

  const blur=fragment + `
uniform sampler2D uImage;
uniform vec2 uOffset;
uniform float uExtract;
in vec2 uv;
vec3 tap(vec2 uv) {
  vec3 s=texture(uImage,uv).rgb;
  return s*mix(1.,smoothstep(.46,.965,max(max(s.r,s.g),s.b)),uExtract);
}
void main() {
  vec2 d=uOffset;
  vec3 c=.227027*tap(uv);
  c+=.316216*(tap(uv+d*1.384615)+tap(uv-d*1.384615));
  c+=.07027*(tap(uv+d*3.230769)+tap(uv-d*3.230769));
  pixel=vec4(c,1.);
}
`;
  const finish=fragment + `
uniform sampler2D uImage;
uniform sampler2D uBloom;
in vec2 uv;
void main() {
  vec3 c=texture(uImage,uv).rgb;
  vec3 bloom=texture(uBloom,uv).rgb;
  c+=bloom*(.67-.45*smoothstep(.62,.98,c.g));
  vec2 v=uv-.5;
  float vignette=1.-.87*dot(v,v);
  c*=.16+.84*vignette;
  c=(c-.142)*1.077+.142;
  c+=vec3(.003,.006,.012);
  float grain=texture(uNoise,(gl_FragCoord.xy+floor(uTime*19.)*vec2(8.,18.))/256.).r-.5;
  c+=grain*.031;
  pixel=vec4(c,1.);
}
`;
  V.programs={sky:[full,sky],city:[cityVS,cityFS],road:[roadVS,roadFS],coach:[coachVS,coachFS],
    flare:[flareVS,flareFS],rain:[rainVS,rainFS],blur:[full,blur],finish:[full,finish]};
})();
