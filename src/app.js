(() => {
  'use strict';
  const V=window.Vesper;
  const $=s=>document.querySelector(s);
  const $$=s=>document.querySelectorAll(s);
  const canvas=$('#world'),title=$('#title'),hud=$('#hud'),panel=$('#panel');
  const car=new V.Car();
  const touch=matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints>0;
  const reduce=matchMedia('(prefers-reduced-motion:reduce)');
  document.body.classList.toggle('touch',touch);
  const sound=new V.Sound();
  const hudView=new V.Instruments(car,sound,resume);
  let renderer,loading=null,mode='title',page='',back='',startTime=0;
  let last=0,stepTime=0,frames=0,frameSeconds=0,pendingResize=false;
  const keys=new Set(), fingers=new Map();
  const driveKeys={KeyW:'gas',ArrowUp:'gas',KeyS:'brake',ArrowDown:'brake',
    KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',Space:'hand'};
  const controls=Array.from($$('#touch [data-key]'));
  const titles={paused:'Paused',controls:'Controls',audio:'Audio settings',map:'City map'};
  const viewNames=['Chase','Low chase','Hood'];
  const waitFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve));

  // The title painting stays still. Raindrops and small impact rings fall independently.
  function rainLayer() {
    const surface=$('#weather'),g=surface.getContext('2d');
    const random=V.rng(99264), streaks=[];
    let w=0,h=0,time=0;
    function resize() {
      w=surface.clientWidth;h=surface.clientHeight;
      if(!w||!h)return;
      const scale=Math.min(window.devicePixelRatio||1,1.4);
      surface.width=Math.round(w*scale);surface.height=Math.round(h*scale);
      g.setTransform(scale,0,0,scale,0,0);
      streaks.length=0;
      const n=Math.min(425,Math.round(w*h/2850));
      for(let i=0;i<n;i++)streaks.push([random(),random(),.26+random()*.74,random()]);
    }
    function paint(ms) {
      if(mode!=='title'||document.hidden||reduce.matches||ms-time<33)return;
      time=ms;
      if(w!==surface.clientWidth || h!==surface.clientHeight)resize();
      g.clearRect(0,0,w,h);
      const t=ms*.001;
      for(const [a,b,k,phase] of streaks) {
        const drift=t*(.56+.82*k),fall=b+drift;
        const x=(a-drift*.061+1+Math.ceil(drift))%1*w;
        const y=(fall%1)*(h+42)-42;
        const len=(5+24*k*k)*Math.min(h/700,1.4);
        g.strokeStyle='rgba(168,204,222,'+(.04+.175*k*k*phase)+')';
        g.lineWidth=.46+.48*k;
        g.beginPath();
        g.moveTo(x,y);g.lineTo(x-len*.095,y+len);g.stroke();
        if(phase>.6) {
          const life=(fall*1.5)%1,rx=life*8*k;
          const py=h*(.896+b*.103);
          g.strokeStyle='rgba(202,221,225,'+(.14*(1-life))+')';
          g.beginPath();g.ellipse(a*w,py,rx,rx*.15,0,0,Math.PI*2);g.stroke();
        }
      }
    }
    reduce.addEventListener('change',resize);
    return paint;
  }
  const rain=rainLayer();
  function resetInputs() {
    keys.clear();fingers.clear();
    for(const button of controls)button.classList.remove('pressed');
    if(renderer)renderer.camera.dragging=false;
  }
  function pressed(action) {
    for(const code of keys)if(driveKeys[code]===action)return true;
    for(const value of fingers.values())if(value===action)return true;
    return false;
  }
  function input() {
    return {gas:+pressed('gas'),brake:+pressed('brake'),hand:+pressed('hand'),steer:+pressed('right')- +pressed('left')};
  }
  function refreshPedals() {
    for(const b of controls)b.classList.toggle('pressed',pressed(b.dataset.key));
  }
  for(const b of controls) {
    b.addEventListener('pointerdown',e=>{
      e.preventDefault();
      if(mode!=='drive')return;
      b.setPointerCapture(e.pointerId);
      fingers.set(e.pointerId,b.dataset.key);
      refreshPedals();
    });
    b.addEventListener('pointermove',e=>{
      if(!fingers.has(e.pointerId) || !b.closest('.rocker'))return;
      const over=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-key]');
      if(over && over.parentElement===b.parentElement) {
        fingers.set(e.pointerId,over.dataset.key);refreshPedals();
      }
    });
    const release=e=>{fingers.delete(e.pointerId);refreshPedals();};
    for(const event of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(event,release);
  }
  let drag=null;
  canvas.addEventListener('pointerdown',e=>{
    if(mode!=='drive'||renderer.camera.mode===2||renderer.camera.dragging)return;
    drag={x:e.clientX,y:e.clientY,id:e.pointerId};
    renderer.camera.dragging=true;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove',e=>{
    if(!drag || drag.id!==e.pointerId || mode!=='drive')return;
    renderer.camera.turn(e.clientX-drag.x,e.clientY-drag.y);
    drag.x=e.clientX;drag.y=e.clientY;
  });
  canvas.addEventListener('lostpointercapture',e=>{
    if(drag && drag.id===e.pointerId) {renderer.camera.dragging=false; drag=null;}
  });
  $('#game').addEventListener('contextmenu',e=>e.preventDefault());
  function showPanel(next,previous='') {
    if(mode==='drive') {
      mode='paused';resetInputs();sound.setDrive(false);hudView.hide();
    }
    page=next;back=previous;
    panel.dataset.screen=page;
    $('#heading').textContent=titles[page];
    $('#previous').hidden=!back;
    for(const k of Object.keys(titles))$('#'+k).hidden=k!==page;
    if(page==='map')hudView.open();
    if(!panel.open)panel.showModal();
    panel.scrollTop=0;
    const first=page==='paused'?$('#resume'):page==='map'?$('#navigate'):$('#dismiss');
    first.focus({preventScroll:true});
  }
  function closePanel() {
    if(panel.open)panel.close();
    page='';back='';
  }
  function resume() {
    closePanel();
    if(mode!=='paused')return;
    mode='drive';last=0;frameSeconds=frames=0;
    resetInputs();
    sound.start();sound.setDrive(true);
    if(document.activeElement instanceof HTMLElement)document.activeElement.blur();
  }
  function cancelPage() {
    if(back)showPanel(back);
    else resume();
  }
  panel.addEventListener('cancel',e=>{e.preventDefault();cancelPage();});
  panel.addEventListener('click',e=>{
    if(e.target!==panel)return;
    const b=panel.getBoundingClientRect();
    if(e.clientX<b.left || e.clientX>b.right || e.clientY<b.top || e.clientY>b.bottom)cancelPage();
  });
  $('#previous').onclick=cancelPage;
  $('#dismiss').onclick=resume;
  $('#resume').onclick=resume;
  $('#hold').onclick=()=>showPanel('paused');
  $$('[data-open]').forEach(b=>b.onclick=()=>showPanel(b.dataset.open,panel.open?page:''));
  $('#home').onclick=()=>{
    closePanel();mode='title';resetInputs();sound.setDrive(false);
    title.hidden=false;hud.hidden=true;hudView.hide();
    hudView.active=-1;
    $('#start').focus({preventScroll:true});
  };
  function reset() {
    car.reset();renderer.camera.snap(car);
    resetInputs();
    if(mode==='paused')resume();
    hudView.show('Back on the road',V.street(car.x,car.z),1450);
  }
  $('#reset').onclick=reset;
  function view() {
    const cam=renderer.camera;
    cam.mode=(cam.mode+1)%viewNames.length;
    cam.snap(car);
    hudView.show('Camera',viewNames[cam.mode],1120);
  }
  $('#view').onclick=view;
  function fullLabel() {
    const active=!!document.fullscreenElement;
    for(const b of $$('.full')) {
      b.hidden=!document.fullscreenEnabled;
      b.setAttribute('aria-label',active?'Exit full screen':'Enter full screen');
      if(b.querySelector('use'))b.querySelector('use').setAttribute('href',active?'#shrink':'#expand');
      else b.textContent=active?'Exit full screen':'Full screen';
    }
  }
  for(const b of $$('.full'))b.onclick=()=>{
    const p=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
    p.catch(fullLabel);
  };
  document.addEventListener('fullscreenchange',fullLabel);
  fullLabel();

  function failed(error) {
    console.error(error);
    mode='error';
    sound.sleep();
    $('#loading').hidden=true;hud.hidden=true;
    $('#errorMessage').textContent='Vesper needs WebGL 2. Open the game in a current version of Safari or Chrome with hardware acceleration enabled.';
    $('#error').hidden=false;
  }
  function prepare() {
    if(!loading)loading=(async()=>{
      canvas.hidden=false;
      await waitFrame();
      const r=new V.Renderer(canvas,car,touch);
      await r.build();
      r.resize();
      r.render(0);
      renderer=r;
    })();
    return loading;
  }
  async function start() {
    if(mode!=='title'||panel.open)return;
    mode='starting';
    sound.start();
    if(!renderer)$('#loading').hidden=false;
    try {
      await prepare();
      car.spawn();
      renderer.camera.mode=0;renderer.camera.snap(car);
      renderer.resize();
      hudView.hide();
      hudView.timeToMap=0;
      hudView.update(0);
      title.hidden=true;$('#loading').hidden=true;hud.hidden=false;
      sound.setDrive(true);
      last=frames=frameSeconds=stepTime=0;
      startTime=performance.now();
      mode='drive';
      if(document.hidden)blur();
    } catch(e) {failed(e);}
  }
  $('#start').onclick=start;
  $('#retry').onclick=()=>location.reload();
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();
    resetInputs();sound.sleep();
    if(mode==='drive')showPanel('paused');
    $('#loading').hidden=false;
  });
  canvas.addEventListener('webglcontextrestored',async()=>{
    loading=renderer=null;
    try{await prepare();$('#loading').hidden=true;}catch(e){failed(e);}
  });
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey)return;
    if(panel.open) {
      if(!e.repeat && e.code==='KeyM' && page==='map') {e.preventDefault();cancelPage();}
      return;
    }
    const key=e.code;
    if(mode==='title' && !e.repeat && (key==='Enter'||key==='KeyW'||key==='ArrowUp')) {
      if(key==='Enter'&&document.activeElement instanceof HTMLButtonElement)return;
      e.preventDefault();start();
    }
    if(mode!=='drive' && mode!=='starting')return;
    if(driveKeys[key]) {e.preventDefault();keys.add(key);refreshPedals();return;}
    if(e.repeat||mode!=='drive')return;
    if(key==='Escape'||key==='KeyP')showPanel('paused');
    if(key==='KeyR')reset();
    if(key==='KeyM')showPanel('map');
    if(key==='KeyC')view();
  });
  window.addEventListener('keyup',e=>{keys.delete(e.code);refreshPedals();});
  function blur() {
    resetInputs();drag=null;
    if(mode==='drive')showPanel('paused');
    if(document.hidden)sound.sleep();
  }
  window.addEventListener('blur',blur);
  window.addEventListener('pagehide',blur);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)blur();
    else if(sound.active && mode!=='paused')sound.start();
  });
  window.addEventListener('resize',()=>{pendingResize=true;});
  // On slower GPUs, reduce the pixel count before sacrificing simulation accuracy.
  function adaptive(dt) {
    if(dt<=0||performance.now()-startTime<1400)return;
    frameSeconds+=Math.min(.2,dt);frames++;
    if(frameSeconds<2.8)return;
    const fps=frames/frameSeconds;
    const limit=touch?.61:.66;
    if(fps<38 && renderer.quality>limit) {
      renderer.quality=Math.max(limit,renderer.quality-.17);
      pendingResize=true;
    }
    frameSeconds=frames=0;
  }
  function tick(ms) {
    requestAnimationFrame(tick);
    if(mode==='title') {rain(ms);return;}
    if(!renderer)return;
    if(pendingResize) {
      renderer.resize();
      if(mode==='paused')renderer.render(0);
      pendingResize=false;
    }
    if(mode!=='drive'||document.hidden)return;
    const elapsed=last?(ms-last)*.001:0;
    last=ms;
    const dt=Math.min(.10,elapsed);
    adaptive(elapsed);
    stepTime+=dt;
    const state=input();
    while(stepTime>=1/120) {
      car.step(1/120,state);
      stepTime-=1/120;
    }
    renderer.render(dt);
    hudView.update(dt);
    sound.update(car);
  }
  requestAnimationFrame(tick);
  // Warm the city behind the title so a later tap can enter immediately.
  setTimeout(()=>{if(!document.hidden && mode==='title')prepare().catch(()=>{});},420);
})();
