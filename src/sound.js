(() => {
  'use strict';
  const V=window.Vesper;
  const $=s=>document.querySelector(s);
  const tracks={nocturne:'audio/nocturne.m4a',midnight:'audio/midnight.m4a'};
  const prompt='Your file plays on this device for this session.';
  function setting(key,fallback) {
    try { return JSON.parse(localStorage.getItem('vesper.'+key)) ?? fallback; }
    catch { return fallback; }
  }
  function remember(key,value) {
    try {localStorage.setItem('vesper.'+key,JSON.stringify(value));} catch { /* Private browsing. */ }
  }
  class Sound {
    constructor() {
      this.on=setting('sound',true);
      this.music=setting('music',.65);
      this.effects=setting('effects',.65);
      this.driving=false;
      this.active=false;
      this.lastHit=0;
      this.audio=new Audio();
      this.audio.playsInline=true;
      this.audio.loop=true;
      this.audio.preload='none';
      this.audio.src=tracks.nocturne;
      this.audio.addEventListener('error',()=>{
        if(this.custom) {
          this.select('nocturne');
          $('#audioHint').textContent='This format could not play. Try an MP3 or M4A file.';
        } else if(this.active) {
          $('#audioHint').textContent='Music unavailable. You can choose a local audio file.';
        }
      });
      document.querySelectorAll('.sound').forEach(button=>button.addEventListener('click',()=>{
        this.on=!this.on;
        remember('sound',this.on);
        if(this.on)this.start();
        this.refresh();
      }));
      for(const name of ['effects','music']) {
        const range=$('#'+name+'Volume');
        range.value=Math.round(this[name]*100);
        range.oninput=()=>{
          this[name]=Number(range.value)/100;
          remember(name,this[name]);
          this.start();
          this.refresh();
        };
      }
      $('#choose').onclick=()=>$('#file').click();
      $('#file').onchange=event=>{
        const track=event.target.files[0];
        if(track) this.select('file',track);
        event.target.value='';
      };
      document.querySelectorAll('[data-song]').forEach(button=>{
        button.onclick=()=>this.select(button.dataset.song);
      });
      this.refresh();
    }
    select(track,file=null) {
      this.audio.pause();
      if(this.custom) URL.revokeObjectURL(this.custom);
      this.custom=file ? URL.createObjectURL(file) : null;
      this.audio.src=this.custom || tracks[track];
      for (const button of document.querySelectorAll('[data-song]')) {
        button.setAttribute('aria-pressed',String(track===button.dataset.song));
      }
      $('#trackName').hidden=!file;
      $('#trackName').textContent=file ? file.name.replace(/\.[^.]+$/,'') : '';
      $('#audioHint').textContent=prompt;
      this.start();
    }
    connect() {
      const AudioEngine=window.AudioContext||window.webkitAudioContext;
      if(!AudioEngine)return;
      const ctx=this.ctx=new AudioEngine();
      const gain=(out,value=0)=>{
        const n=ctx.createGain();
        n.gain.value=value;
        n.connect(out);
        return n;
      };
      const filter=(out,type,hz,q=.5)=>{
        const n=ctx.createBiquadFilter();
        n.type=type;n.frequency.value=hz;n.Q.value=q;n.connect(out);
        return n;
      };
      this.mix=gain(ctx.destination,0);
      if(location.protocol!=='file:' || tracks.nocturne.startsWith('data:')) {
        this.channel=gain(ctx.destination,0);
        ctx.createMediaElementSource(this.audio).connect(this.channel);
      }
      const noiseBuffer=ctx.createBuffer(2,ctx.sampleRate*4,ctx.sampleRate);
      for(let side=0;side<2;side++) {
        const ch=noiseBuffer.getChannelData(side);
        let drops=0;
        for(let i=0;i<ch.length;i++) {
          if(Math.random()<.00064)drops=.5+Math.random();
          drops*=.995;
          ch[i]=(Math.random()*2-1)*(.44+drops*.48);
        }
      }
      const noise=ctx.createBufferSource();
      noise.buffer=noiseBuffer;
      noise.loop=true;
      this.rain=gain(this.mix,.115);
      noise.connect(filter(this.rain,'lowpass',3150));
      noise.connect(filter(gain(this.mix,.15),'bandpass',382,.37));
      this.tires=gain(this.mix);
      noise.connect(filter(this.tires,'bandpass',2260,.47));
      this.impact=gain(this.mix);
      noise.connect(filter(this.impact,'lowpass',210));
      noise.start();
      // A low, slightly uneven firing order, with harmonics following throttle load.
      const wave=ctx.createPeriodicWave(new Float32Array(13),
        new Float32Array([0,.69,.31,.2,.48,.08,.11,.02,.128,.021,.03,.01,.057]));
      this.motor=gain(this.mix);
      this.muffle=filter(this.motor,'lowpass',280,.78);
      this.crank=ctx.createOscillator();
      this.crank.setPeriodicWave(wave);
      this.crank.frequency.value=36;
      this.crank.connect(this.muffle);
      this.crank.start();
      this.hum=ctx.createOscillator();
      this.hum.type='triangle';
      this.hum.frequency.value=74;
      this.hum.connect(gain(this.muffle,.29));
      this.hum.start();
    }
    start() {
      this.active=true;
      if(!this.on)return;
      if(!this.ctx) {
        try {this.connect();} catch(e) {console.warn('Audio effects unavailable',e.message);}
      }
      if(this.ctx && this.ctx.state!=='running')this.ctx.resume().catch(()=>{});
      if(this.audio.paused) this.audio.play().catch(e=>{
        if(e.name==='NotAllowedError')$('#audioHint').textContent='Tap the sound control to start playback.';
      });
      this.refresh();
    }
    setDrive(active) {
      this.driving=active;
      if(!active && this.motor) {
        this.motor.gain.setTargetAtTime(0,this.ctx.currentTime,.16);
        this.tires.gain.setTargetAtTime(0,this.ctx.currentTime,.15);
      }
      this.refresh();
    }
    sleep() {
      this.audio.pause();
      if(this.ctx)this.ctx.suspend().catch(()=>{});
    }
    refresh() {
      for(const button of document.querySelectorAll('.sound')) {
        button.setAttribute('aria-pressed',String(this.on));
        button.setAttribute('aria-label',this.on?'Mute sound':'Enable sound');
        button.title=this.on?'Mute sound':'Enable sound';
        button.querySelector('use').setAttribute('href',this.on?'#speaker':'#silent');
        const label=button.querySelector('span');
        if(label) label.textContent=this.on?'Sound on':'Sound off';
      }
      const volume=this.on ? this.music*(this.driving?.73:.58) : 0;
      if(this.channel) this.channel.gain.setTargetAtTime(volume,this.ctx.currentTime,.048);
      else this.audio.volume=volume;
      if(this.mix)this.mix.gain.setTargetAtTime(this.on?this.effects*(this.driving?1:.47):0,this.ctx.currentTime,.06);
      if(!this.on)this.audio.pause();
    }
    update(car) {
      if(!this.on || !this.motor)return;
      const t=this.ctx.currentTime;
      const v=Math.abs(car.speed);
      const gear=v<9?0:v<17?1:v<27?2:3;
      const gas=car.throttle;
      const rate=33+v*[7.6,4.89,3.72,2.98][gear]+gas*6.3+Math.sin(t*4.7)*.8;
      this.crank.frequency.setTargetAtTime(rate,t,.09);
      this.hum.frequency.setTargetAtTime(rate*2.015,t,.112);
      this.muffle.frequency.setTargetAtTime(155+gas*246+v*3,t,.086);
      this.motor.gain.setTargetAtTime(.078+gas*.076+v*.00093,t,.12);
      this.tires.gain.setTargetAtTime(Math.min(.29,v*.0032+car.slip*.021),t,.06);
      if(car.bump>.27 && t-this.lastHit>.55) {
        this.lastHit=t;
        this.impact.gain.cancelScheduledValues(t);
        this.impact.gain.setValueAtTime(car.bump*.91,t);
        this.impact.gain.exponentialRampToValueAtTime(.0001,t+.31);
      }
    }
    chime(complete) {
      if(!this.on||!this.ctx||!this.mix)return;
      const notes=complete ? [523.25,622.25,783.99,1046.5]:[523.25,783.99];
      notes.forEach((hz,i)=>{
        const t=this.ctx.currentTime+i*.135;
        const osc=this.ctx.createOscillator(), gain=this.ctx.createGain();
        osc.frequency.value=hz;
        gain.gain.setValueAtTime(.0001,t);
        gain.gain.exponentialRampToValueAtTime(.052,t+.035);
        gain.gain.exponentialRampToValueAtTime(.0001,t+1.5);
        osc.connect(gain);gain.connect(this.mix);
        osc.start(t);osc.stop(t+1.58);
      });
    }
  }
  Object.assign(V,{Sound,setting,remember});
})();
