// Small, tiling architectural materials, painted once into a WebGL texture array.
(() => {
  'use strict';
  const {rng, landmarks} = window.Vesper;
  const size = 512;
  function materials(gl) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d', {alpha:false});
    const tex = gl.createTexture();
    const target = gl.TEXTURE_2D_ARRAY;
    gl.bindTexture(target, tex);
    gl.texStorage3D(target, 10, gl.RGBA8, size, size, 20);
    function save(layer) {
      gl.texSubImage3D(target, 0, 0, 0, layer, size, size, 1, gl.RGBA, gl.UNSIGNED_BYTE, c);
    }
    const box = (x,y,w,h,fill) => {
      g.fillStyle = fill;
      g.fillRect(x,y,w,h);
    };
    const path = (points, fill, width=1) => {
      g.beginPath();
      for (let i=0;i<points.length;i+=2) g.lineTo(points[i],points[i+1]);
      g.strokeStyle = fill;
      g.lineWidth = width;
      g.stroke();
    };
    const grad = (x,y,w,h,colors) => {
      const f = g.createLinearGradient(x,y,x+w,y+h);
      colors.forEach((color,i) => f.addColorStop(i/(colors.length-1),color));
      return f;
    };
    const beam = (x,y,w,h,col) => {
      const f=g.createRadialGradient(x,y,0,x,y,Math.max(w,h));
      f.addColorStop(0,col); f.addColorStop(1,'#00000000');
      g.save(); g.translate(x,y); g.scale(w/Math.max(w,h),h/Math.max(w,h)); g.translate(-x,-y);
      box(x-w,y-h,w*2,h*2,f); g.restore();
    };
    const stone = ['#263343','#121b25','#202a37','#0c131e','#353d46','#151e29'];
    const metal = ['#251c17','#735337','#d2ae70','#433328','#0b151d'];
    const bright = ['#ffeec5','#ffce83','#c07738'];
    const linen = ['#a37946','#efbf79','#fff0c4','#d39953','#805035'];
    const windowColors = [
      ['#604533','#f6bc6f','#fff3cc'],['#5a3929','#b78052','#efbd70'],
      ['#ffd28b','#79503c','#513726'],['#142530','#4b687a','#90afc1'],
      ['#202a36','#526075','#e8d1a5'],['#e6c48b','#ffdda3','#fff9e5']
    ];
    function tower(variant) {
      const rand = rng(6143 + variant*81);
      const cols = [6,8,5,4,7,5][variant];
      const rows = [9,8,7,9,10,6][variant];
      const dx = size/cols, dy = size/rows;
      const litChance = [.23,.095,.16,.31,.11,.18][variant];
      box(0,0,512,512,['#18202c','#1e2934','#131f2e','#202632','#1d2834','#13202d'][variant]);
      for (let i=0;i<cols;i++) {
        const x = i*dx;
        const edge = dx*(variant%2 ? .18 : .125);
        box(x+2,0,dx-4,512,grad(x,0,dx,0,['#050a10','#0f1b29','#0b151e','#050b12']));
        for (let j=0;j<rows;j++) {
          const y=j*dy, wy=y+dy*.08, wh=dy*(variant===1 ? .52 : .65);
          const lit=rand()<litChance;
          const colors=lit ? windowColors[Math.floor(rand()*windowColors.length)] :
            (rand()<.46 ? ['#0a111b','#1d3143'] : ['#09121b','#0a1723']);
          box(x+edge-2,wy-2,dx-2*edge+4,wh+5,'#050b11');
          box(x+edge,wy,dx-2*edge,wh,grad(x,wy,0,wh,colors));
          if (lit && rand()<.6) {
            box(x+edge+rand()*(dx/3),wy,rand()*dx*.3,wh,'#18213050');
            box(x+edge,wy,dx-2*edge,3,'#fff3b47a');
          }
          const mullion=lit?'#382b26':'#101f2e';
          box(x+dx*.5-1,wy,2,wh,mullion);
          box(x+edge,wy+wh*.28,dx-2*edge,1.7,mullion);
          box(x+edge-2,wy+wh+3,dx-edge*2+4,1.5,'#354251');
          if (variant % 3 === 0) {
            path([x+edge,wy+wh+5,x+dx/2,y+dy-2,x+dx-edge,wy+wh+5],'#39424c',1.3);
          } else {
            box(x+edge,wy+wh+6,dx-2*edge,dy*.09,'#1e2a38');
          }
        }
        const pillar = variant % 2 ? dx*.12 : dx*.17;
        box(x,0,pillar,512,grad(x,0,pillar,0,stone));
        if (i%3===0 && variant%2===0) box(x+1,0,1.3,512,'#867152');
        if (variant === 4) for (let j=0;j<rows;j++) box(0,j*dy+dy*.83,512,3,'#304052');
      }
    }
    function fan(x,y,r,color,dark) {
      g.save(); g.translate(x,y);
      for(let i=-6;i<=6;i++) {
        const a=i*.213;
        const l=r*(1-Math.abs(i)*.032);
        const s=Math.sin(a), co=Math.cos(a);
        path([0,0,l*s,-l*co],color,2.4);
        path([0,0,l*.76*Math.sin(a+.07),-l*.76*Math.cos(a+.07)],dark,2);
      }
      for (const k of [.53,.77,1]) {
        const p=[];
        for(let i=-6;i<=6;i++){
          const a=i*.213,l=r*(1-Math.abs(i)*.032)*k;
          p.push(l*Math.sin(a),-l*Math.cos(a));
        }
        path(p,color,1.7);
      }
      g.restore();
    }
    function lobby(variant) {
      const rand=rng(337+variant);
      const cool=variant===2 || variant===4;
      const glass=cool ? ['#122531','#364656','#9d9679','#253a48'] :
        ['#130f11','#4c3326','#efac59','#875b34','#170f11'];
      const bronze = cool ? '#906e4e' : '#cb9956';
      const base = variant%2?'#15202a':'#0d1823';
      box(0,0,512,512,base);
      for (let j=0;j<512;j+=32) {
        box(0,j,512,1,'#060e19'); box(0,j+2,512,1,'#27303a');
        for(let i=-1;i<6;i++) box(i*96+(j%64),j,1,32,'#090e16');
      }
      for(let i=0;i<4;i++) {
        const x=15+i*123;
        box(x,135,113,337,grad(x,0,113,0,metal));
        box(x+4,139,105,330,'#0c111b');
        box(x+7,145,99,313,grad(x,145,0,313,glass));
        for(let j=0;j<8;j++){
          const a=x+8+j*12;
          box(a,145,8+rand()*4,270,rand()<.6?'#130d0b30':'#fff1d012');
          box(a,330+rand()*70,rand()*14,78,'#1c101353');
        }
        if (variant===1 || variant===4) {
          box(x+7,145,99,313,'#04132486');
        }
        for(let m=0;m<4;m++) {
          box(x+6+m*32.5,145,3.5,313,'#171516');
          box(x+7+m*32.5,145,1,313,'#896439');
        }
        for (const k of [160,230,236,415,432,452]) box(x+4,k,105,5,'#181719');
        if (variant%2===0) {
          fan(x+56,228,62,'#36291d','#d5a45f');
          for(let m=0;m<3;m++) {
            const a=x+23+m*32.5;
            path([a,245,a+12,270,a,302,a-12,270,a,245],'#3a2b20',2);
          }
        }
        for(const side of [x+1,x+107]) box(side,141,4,332,grad(side,0,4,0,metal));
      }
      for(const x of [0,128,256,384,512]) {
        box(x-10,92,20,392,grad(x-10,0,20,0,stone));
        box(x-5,92,2,385,bronze);
        box(x-14,448,28,39,grad(x-14,0,28,0,stone));
        for(let i=0;i<4;i++)box(x-20+i*3,93+i*6,40-i*6,5,grad(x-20,0,40,0,metal));
      }
      box(0,22,512,76,'#101a21');
      for(let i=0;i<8;i++) {
        const x=i*64;
        path([x,29,x+32,78,x+64,29],bronze,2);
        path([x,92,x+32,43,x+64,92],bronze,2);
        path([x+21,62,x+32,35,x+43,62,x+32,89,x+21,62],bronze,2);
      }
      for(const y of [19,24,96,100,120,474,480,493]) box(0,y,512,4,grad(0,y,0,4,metal));
      if(variant===0 || variant===3 || variant===5) {
        for (const x of [128,384]) {
          beam(x,219,95,215,'#ffae427a');
          box(x-7,174,14,87,'#35241a');
          box(x-4,177,8,77,grad(x-5,175,10,0,bright));
          for (const y of [174,180,202,232,252,259])box(x-8,y,16,3,'#4d3923');
        }
      }
    }
    function sign(stop) {
      const glow=stop.color, n=stop.sign.length;
      box(0,0,512,512,'#101620');
      for(const [x,y,w,h] of [[0,0,125,512],[130,0,380,149]]) {
        box(x,y,w,h,grad(x,y,w,0,['#080d19','#283038','#0c111b']));
        for (const k of [4,9,12]) {
          g.lineWidth=k===9?2:1;g.strokeStyle=k===4?glow:'#a77946';
          g.strokeRect(x+k,y+k,w-2*k,h-2*k);
        }
      }
      g.save();g.shadowColor=glow;g.shadowBlur=9;
      g.fillStyle=glow; g.textAlign='center';g.textBaseline='middle';
      g.font='bold 54px Futura, sans-serif';
      for (let i=0;i<n;i++) g.fillText(stop.sign[i],62,46+(i+.5)*420/n,74);
      g.font='bold 59px Futura, sans-serif';
      g.fillText(stop.sign.split('').join(' '),320,77,338);
      g.restore();
      fan(62,41,25,glow,'#ae8551');
      path([44,469,62,499,80,469,62,481,44,469],glow,3);
    }
    for(let i=0;i<6;i++) { tower(i); save(i); lobby(i); save(i+6); }
    landmarks.forEach((s,i)=>{sign(s);save(i+12);});
    box(0,0,512,512,'#0b1219');
    g.save();
    g.translate(256,256);
    g.beginPath();g.arc(0,0,237,0,Math.PI*2);
    g.fillStyle=grad(0,-232,0,456,linen);g.fill();
    g.lineWidth=11;g.strokeStyle='#915f33';g.stroke();
    for(let i=0;i<60;i++){
      g.rotate(Math.PI/30);
      box(-3,-225,6,i%5===0?38:12,'#30231e');
    }
    path([-132,-105,0,0,66,-76],'#191619',16);
    g.restore();
    save(19);
    gl.generateMipmap(target);
    gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    if (aniso) gl.texParameterf(target,aniso.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    return tex;
  }
  window.Vesper.materials = materials;
})();
