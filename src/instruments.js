(() => {
  'use strict';
  const V=window.Vesper, $=s=>document.querySelector(s);
  const {roads,edge,bankS,bankN,landmarks,route,setting,remember}=V;
  const span=1350;
  const blue='#0a1722', gold='#efcb88', ivory='#fff1c7', jade='#8ae1d1';
  function setText(element,value) {
    if(element.textContent!==value)element.textContent=value;
  }
  function path(g,points,stroke,w) {
    g.beginPath();
    for(const [x,z] of points)g.lineTo(x,z);
    g.lineWidth=w; g.strokeStyle=stroke; g.stroke();
  }
  function diamond(g,x,z,r,fill,stroke,w=3) {
    g.beginPath();
    g.moveTo(x,z-r);g.lineTo(x+r,z);g.lineTo(x,z+r);g.lineTo(x-r,z);g.closePath();
    g.fillStyle=fill;g.fill();g.strokeStyle=stroke;g.lineWidth=w;g.stroke();
  }
  function drawMap(canvas,car,visited,active,way,mini) {
    const g=canvas.getContext('2d'), size=canvas.width,mid=size*.5;
    const area=mini?375+Math.abs(car.speed)*2:span;
    const px=area/size;
    g.setTransform(1,0,0,1,0,0);
    g.clearRect(0,0,size,size);
    g.fillStyle=mini?'#07111bc9':blue;g.fillRect(0,0,size,size);
    g.save();
    g.translate(mid,mid);
    g.scale(1/px,1/px);
    if(mini) {
      g.rotate(-car.heading);
      g.translate(-car.x,-car.z);
    }
    g.fillStyle='#1e394e';g.fillRect(-span,bankN,span*2,bankS-bankN);
    g.lineCap='round';g.lineJoin='round';
    g.beginPath();
    for(const [x,z,a,b] of roads) {
      g.moveTo(x,z);g.lineTo(a,b);
    }
    g.lineWidth=mini?15:17;g.strokeStyle=mini?'#53636d':'#304452';g.stroke();
    g.lineWidth=mini?11:12;g.strokeStyle=mini?'#243541':'#172833';g.stroke();
    if(!mini) {
      g.lineWidth=1.75;g.strokeStyle='#65727b';g.stroke();
      g.fillStyle='#95b8c8';g.textAlign='center';g.font='500 17px sans-serif';
      g.fillText('T H E   S T R A I T S',-116,(bankN+bankS)*.5+7);
      g.fillStyle='#b8a17a';
      for(let j=-5;j<=5;j++){
        path(g,[[j*116,-606],[j*116,-618]],'#7e724f',1.6);
        path(g,[[-606,j*116],[-618,j*116]],'#7e724f',1.6);
      }
    }
    if(way) {
      path(g,way.points,'#141a1e',mini?8:14);
      path(g,way.points,gold,mini?4.5:7);
    }
    landmarks.forEach((s,i)=>{
      const take=active===i,seen=visited.has(i);
      const color=take?ivory:seen?jade:gold;
      const radius=mini?(take?15:10):(take?43:36);
      if(take) {
        g.save();
        g.shadowBlur=mini?12:23;g.shadowColor=gold;
        diamond(g,s.x,s.z,radius+6,blue,gold,2);
        g.restore();
      }
      diamond(g,s.x,s.z,radius,take?gold:blue,color,mini?2.8:3.8);
      if(mini)diamond(g,s.x,s.z,4,take?blue:color,color,1);
      else {
        g.fillStyle=take?blue:color;
        g.font='bold 29px Georgia,serif';
        g.textAlign='center';g.textBaseline='middle';
        g.fillText(String(i+1),s.x,s.z+2);
      }
    });
    g.save();
    g.translate(car.x,car.z);
    g.rotate(car.heading);
    g.scale(px,px);
    const a=mini?16:14;
    g.beginPath();
    g.moveTo(0,-a*1.64);g.lineTo(a,a);g.lineTo(0,a*.5);g.lineTo(-a,a);g.closePath();
    g.strokeStyle='#081221';g.lineWidth=mini?7:5;g.stroke();
    g.fillStyle=ivory;g.fill();
    g.restore();
    g.restore();
    g.translate(mid,mid);
    g.textAlign='center';g.textBaseline='middle';
    if(mini) {
      g.font='bold 26px sans-serif';
      g.fillStyle=ivory;
      const x=-Math.sin(car.heading)*174, y=-Math.cos(car.heading)*174;
      g.lineWidth=8;g.strokeStyle='#121d26';
      g.strokeText('N',x,y);g.fillText('N',x,y);
      for(let j=0;j<36;j++){
        const q=j*Math.PI/18;
        const x=Math.sin(q),y=Math.cos(q);
        path(g,[[x*199,y*199],[x*192,y*192]],'#d3c19e',1.55);
      }
    } else {
      g.font='600 21px sans-serif';g.fillStyle=gold;
      g.fillText('N',0,-mid+25);
      for(const n of [-1,1])path(g,[[n*414,-mid+25],[n*22,-mid+25]],'#816941',1);
      path(g,[[-409,431],[-409,420],[-330,420],[-330,431]],gold,2);
      g.font='18px sans-serif';g.textAlign='left';g.fillText('116 m',-315,423);
    }
  }
  class Instruments {
    constructor(car,sound,resume) {
      this.car=car;
      this.sound=sound;
      this.speed=$('#speed');this.sweep=$('#sweep');this.unit=$('#unit');
      this.location=$('#street');this.district=$('#district');this.radar=$('#radar canvas');
      this.chart=$('#chart');
      this.visited=new Set(setting('landmarks',[]));
      this.selected=-1;
      this.active=-1;
      this.message=$('#message');
      this.destination=$('#destination');
      this.timeToMap=0;this.timeToRoute=0;
      this.buttons=landmarks.map((s,i)=>{
        const button=document.createElement('button');
        const number=document.createElement('i');
        const status=document.createElement('span');
        number.textContent=i+1;
        button.append(number,document.createTextNode(s.name),status);
        $('#places').append(button);
        button.onclick=()=>this.select(i);
        return button;
      });
      this.chart.onclick=e=>{
        const rect=this.chart.getBoundingClientRect();
        const x=((e.clientX-rect.left)/rect.width-.5)*span, z=((e.clientY-rect.top)/rect.height-.5)*span;
        const i=landmarks.findIndex(s=>Math.hypot(s.x-x,s.z-z)<62);
        if(i>=0)this.select(i);
      };
      $('#navigate').onclick=()=>{
        this.active=this.active===this.selected?-1:this.selected;
        this.timeToRoute=this.timeToMap=0;
        this.hide();
        resume();
      };
    }
    open() {
      const unvisited=landmarks.findIndex((_,i)=>!this.visited.has(i));
      this.select(this.active>=0?this.active:Math.max(0,unvisited));
    }
    select(index) {
      this.selected=index;
      const selected=landmarks[index];
      const way=route(this.car,selected);
      this.buttons.forEach((button,i)=>{
        button.setAttribute('aria-pressed',String(index===i));
        button.lastChild.textContent=this.visited.has(i)?'✓':'';
        button.setAttribute('aria-label',landmarks[i].name+(this.visited.has(i)?', visited':''));
      });
      $('#found').textContent=this.visited.size+' / '+landmarks.length+' landmarks visited';
      const go=$('#navigate');
      go.firstChild.textContent=index===this.active?'Clear route':way.meters<20?'At landmark':'Set route';
      if(index!==this.active && way.meters<20)go.firstChild.textContent='Return to car';
      drawMap(this.chart,this.car,this.visited,index,way,false);
    }
    show(subtitle,text,ms=2550) {
      clearTimeout(this.expiry);
      this.message.querySelector('small').textContent=subtitle;
      this.message.querySelector('strong').textContent=text;
      this.message.hidden=false;
      this.expiry=setTimeout(()=>this.hide(),ms);
    }
    hide() {
      clearTimeout(this.expiry);
      this.message.hidden=true;
    }
    update(dt) {
      const car=this.car,kmh=Math.abs(Math.round(car.speed*3.6));
      const speed=String(kmh);
      if(this.speed.textContent!==speed) {
        this.speed.textContent=speed;
        this.sweep.style.strokeDashoffset=String(Math.max(0,100-kmh/1.6));
      }
      setText(this.unit,car.speed<-.28?'R  ·  km/h':'km/h');
      this.timeToMap-=dt;
      this.timeToRoute-=dt;
      if(this.timeToMap>0)return;
      this.timeToMap=.04;
      setText(this.location,V.street(car.x,car.z));
      setText(this.district,V.district(car.x,car.z));
      landmarks.forEach((s,i)=>{
        if(Math.hypot(s.x-car.x,s.z-car.z)>17)return;
        const destination=this.active===i;
        if(destination)this.active=-1;
        if(!this.visited.has(i)){
          this.visited.add(i);
          remember('landmarks',[...this.visited]);
          const complete=this.visited.size===landmarks.length;
          this.show(complete?'All seven landmarks visited':'Landmark '+this.visited.size+' of '+landmarks.length,s.name,3000);
          this.sound.chime(complete);
        }else if(destination) {
          this.show('Arrived',s.name);
          this.sound.chime(false);
        }
      });
      if(this.active>=0 && this.timeToRoute<=0) {
        this.way=route(car,landmarks[this.active]);
        setText($('#target'),landmarks[this.active].name);
        setText($('#distance'),Math.round(this.way.meters)+' m');
        this.timeToRoute=.145;
      }
      this.destination.hidden=this.active<0;
      drawMap(this.radar,car,this.visited,this.active,this.active>=0?this.way:null,true);
    }
  }
  V.Instruments=Instruments;
})();
