'use strict';
const $ = s => document.querySelector(s);
const all = s => [...document.querySelectorAll(s)];
const scene = $('#room'), world = $('#world'), plane = $('#photoplane'), layer = $('#interact');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const size = 1672, imageHeight = 941, radius = size / 2, rad = Math.PI / 180;
const lights = new Map(all('.light-btn').map(b=>[b.dataset.light,true]));
const opened = new Set();
const lightNames = {ivory:'白金圣诞树',ruby:'酒红圣诞树',hearth:'壁炉',canopy:'星幕灯',reading:'阅读灯'};
const contents = ['玻璃雪景球','金色星星挂饰','小熊玩偶'];
// Positions are in pixels of the photographic front plane, with feet on the floor.
const settings = {
  salon:{
    image:'salon.webp', lights:{ivory:[230,328],ruby:[1138,389],hearth:[538,529],canopy:[883,136],reading:[1578,466]},
    gifts:[[0,0,161,701,67],[1,1,236,710,84],[2,0,323,698,72],[3,2,1078,571,46],[4,1,1134,584,60],[5,2,1193,577,55]],
    dog:[545,1065,837], fire:[542,545]
  },
  ivory:{
    image:'ivory-room.webp', lights:{ivory:[1310,300],hearth:[393,572],canopy:[824,84]},
    gifts:[[0,0,1179,696,80],[1,1,1294,719,109],[2,0,1400,705,96]],
    dog:[1140,1515,833], fire:[393,584]
  }
};
let node='salon', yaw=0, pitch=0, focal=650, viewW=1, viewH=1, zoom=1;
let cameraMove=null, gesture=null, petState='run', petStart=0, petFrom=0, petX=0, petY=0;
let effectCanvas, effectContext, windowClip, snow=1, clock=0, last=0, frame=0, noticeTimeout;
let objects=[], currentGifts=[], petButton, dogArt;
const rearCanvases=[];
function el(tag,cls,parent){const item=document.createElement(tag);if(cls)item.className=cls;if(parent)parent.append(item);return item;}
function picture(src,cls,parent){const im=el('img',cls,parent);im.alt='';im.draggable=false;im.src=src;return im;}
function announce(text){const m=$('#message');m.textContent=text;m.classList.add('on');$('.scene-hint').classList.add('quiet');clearTimeout(noticeTimeout);noticeTimeout=setTimeout(()=>m.classList.remove('on'),2350);}
const wrap=a=>((a+180)%360+360)%360-180;
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
function updateNav(){
  const selected=Math.abs(wrap(yaw-180))<50?'gallery':Math.abs(wrap(yaw))<54?node:'';
  all('[data-view]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.view===selected));
  $('#heading').textContent=String(Math.round((yaw+3600)%360)%360).padStart(3,'0')+'°';
}
function project(x,y){
  const px=x-radius,py=y-imageHeight/2,ay=yaw*rad,ax=pitch*rad;
  const vx=Math.cos(ay)*px-radius*Math.sin(ay);
  const z=-Math.sin(ay)*px-radius*Math.cos(ay);
  const vy=py*Math.cos(ax)-z*Math.sin(ax),depth=-(py*Math.sin(ax)+z*Math.cos(ax));
  if(depth<5)return null;
  const s=focal/depth;
  return {x:viewW/2+s*vx,y:viewH/2+s*vy,s};
}
function place(obj){
  const p=project(obj.x,obj.y),btn=obj.btn;
  if(!p||p.x<-50||p.x>viewW+50||p.y<0||p.y>viewH+65){btn.hidden=true;return;}
  btn.hidden=false;btn.style.left=p.x+'px';btn.style.top=p.y+'px';
  if(obj.width){btn.style.width=Math.max(obj.pet?32:18,obj.width*p.s)+'px';btn.style.height=Math.max(20,obj.height*p.s)+'px';}
}
function paintCamera(){
  yaw=wrap(yaw);pitch=clamp(pitch,-20,22);
  world.style.transform='translateZ('+focal+'px) rotateX('+pitch+'deg) rotateY('+yaw+'deg)';
  objects.forEach(place);updateNav();
}
function resize(){
  viewW=scene.clientWidth;viewH=scene.clientHeight;
  focal=(viewW/viewH<1.45?viewH*.86:Math.min(viewW*.505,viewH*.99))*zoom;
  scene.style.setProperty('--f',focal+'px');paintCamera();
}
function turn(toYaw,toPitch=0){
  const delta=wrap(toYaw-yaw);
  if(reduced.matches){yaw=toYaw;pitch=toPitch;cameraMove=null;paintCamera();return;}
  cameraMove={from:yaw,delta,fromP:pitch,toP:toPitch,start:performance.now(),duration:Math.min(900,360+Math.abs(delta)*3)};
  wake();
}
function lookAt(x,y){const dx=x-radius;turn(Math.atan2(dx,radius)/rad,Math.atan2(imageHeight/2-y,Math.hypot(radius,dx))/rad);}
function aimIfOutside(x,y){
  const p=project(x,y);
  if(!p||p.x<viewW*.1||p.x>viewW*.9||p.y<25||p.y>viewH-25)lookAt(x,y);
}
function skyPath(view){
  const path=new Path2D();
  const polys=view==='salon'?[
    [[38,0],[106,0],[106,85],[38,70]],[[39,91],[106,107],[106,333],[65,412],[38,483]],
    [[125,14],[177,26],[161,101],[125,89]],[[722,176],[788,197],[788,247],[723,233]],
    [[724,249],[787,264],[787,550],[758,554],[758,502],[727,501],[752,410],[752,367],[725,366]],
    [[802,201],[890,220],[890,268],[802,251]],[[802,265],[890,281],[890,512],[857,520],[833,548],[803,552]],
    [[906,226],[982,244],[982,283],[906,270]],[[906,281],[982,295],[982,516],[961,518],[938,508],[907,520]],
    [[994,247],[1062,264],[1062,292],[995,279]],[[995,294],[1062,309],[1062,396],[1040,448],[1016,510],[995,513]],
    [[1247,351],[1340,365],[1340,447],[1247,462]],[[1395,355],[1439,350],[1439,385],[1396,404]]
  ]:[
    [[788,0],[872,0],[872,194],[788,202]],[[891,0],[993,0],[993,181],[891,193]],
    [[1010,0],[1113,0],[1113,173],[1010,183]],[[1132,0],[1220,0],[1220,156],[1132,173]],
    [[1390,0],[1480,0],[1480,141],[1420,144]],[[1500,0],[1640,0],[1640,119],[1500,138]],
    [[808,220],[872,215],[872,346],[807,354]],[[893,212],[993,206],[993,341],[894,347]],
    [[1010,205],[1114,195],[1114,339],[1010,343]],[[1132,194],[1211,185],[1204,276],[1184,331],[1132,338]],
    [[1500,161],[1640,149],[1640,321],[1500,325]],[[807,379],[874,376],[874,587],[809,583]],
    [[894,375],[993,373],[993,584],[894,588]],[[1011,372],[1113,370],[1113,629],[1011,625]],
    [[1132,369],[1182,368],[1157,464],[1132,495]],[[1506,349],[1640,345],[1640,645],[1524,642]]
  ];
  for(const poly of polys){path.moveTo(...poly[0]);poly.slice(1).forEach(p=>path.lineTo(...p));path.closePath();}
  return path;
}
function target(type,label,x,y,w,h,action){
  const btn=el('button',type,layer);btn.type='button';btn.setAttribute('aria-label',label);btn.onclick=action;
  const o={btn,x,y,width:w,height:h};objects.push(o);return o;
}
function refreshPresents(){
  for(const g of currentGifts){const isOpen=opened.has(g.id);g.sprite.classList.toggle('open',isOpen);g.button.setAttribute('aria-expanded',isOpen);g.button.setAttribute('aria-label',isOpen?'合上礼盒：'+contents[g.variant]:'打开'+(g.id<3?'白金树':'酒红树')+'下的第'+(g.id%3+1)+'份礼盒');}
  $('#gifts-count').textContent='礼盒 '+opened.size+' / 6';
}
function setLight(key,fromControl=false){
  if(fromControl&&!settings[node].lights[key])mount('salon');
  const on=!lights.get(key);lights.set(key,on);
  all('[data-light="'+key+'"]').forEach(b=>b.setAttribute('aria-pressed',on));
  all('[data-emitter="'+key+'"]').forEach(im=>im.classList.toggle('off',!on));
  if(fromControl)aimIfOutside(...settings[node].lights[key]);
  $('#count').textContent=[...lights.values()].filter(Boolean).length+' / 5 已点亮';
  $('#status').textContent=lightNames[key]+(on?'渐亮':'渐熄');
  if(key==='hearth'&&typeof audioCtx!=='undefined'&&audioCtx)fireGain.gain.setTargetAtTime(on?.13:0,audioCtx.currentTime,.63);
  wake();
}
function mount(next){
  node=next;const view=settings[next];plane.replaceChildren();layer.replaceChildren();objects=[];currentGifts=[];
  $('#front').style.backgroundImage='url('+next+'-surround.webp)';
  picture(view.image,'room-photo',plane);
  for(const [key,rect] of Object.entries(lightLayers[next])){
    const im=picture(next+'-'+key+'.webp','local-layer',plane);im.dataset.emitter=key;
    const [x,y,w,h]=rect;Object.assign(im.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});
    im.classList.toggle('off',!lights.get(key));
  }
  effectCanvas=el('canvas','effects',plane);effectCanvas.width=size;effectCanvas.height=imageHeight;effectContext=effectCanvas.getContext('2d');windowClip=skyPath(next);
  for(const [key,[x,y]] of Object.entries(view.lights)){
    const o=target('hotspot',lightNames[key],x,y,0,0,()=>setLight(key));o.btn.dataset.light=key;o.btn.setAttribute('aria-pressed',lights.get(key));
    o.btn.innerHTML='<svg class="icon" aria-hidden="true"><use href="#i-spark"/></svg><span>'+lightNames[key]+'</span>';
  }
  for(const [id,variant,x,y,w] of view.gifts){
    const h=w*208/220,sprite=el('div','present',plane);
    Object.assign(sprite.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});sprite.style.setProperty('--sprite-x',variant*50+'%');el('i','',sprite);el('b','',sprite);
    const o=target('gift-hit','打开礼盒',x,y,w,h,()=>{
      if(opened.has(id)){opened.delete(id);announce('礼盒已合上');}
      else{opened.add(id);announce('拆到了'+contents[variant]+'！');}
      refreshPresents();
    });
    o.btn.dataset.gift=id;currentGifts.push({id,variant,sprite,button:o.btn});
  }
  const d=target('pet-hit','呼唤小博美',0,0,125,100,interactPet);d.pet=true;petButton=d;dogArt=el('i','dog-art',d.btn);
  petState='run';petStart=clock;tickDog();refreshPresents();paintCamera();
}
function chooseView(view){
  if(view==='gallery'){turn(180,2);return;}
  if(node!==view)mount(view);turn(0,0);
}
all('[data-view]').forEach(b=>b.onclick=()=>chooseView(b.dataset.view));
all('.light-btn').forEach(b=>b.onclick=()=>setLight(b.dataset.light,true));
function interactPet(){
  if(petState==='sit'||petState==='love'){
    petState='love';petStart=clock;announce('小博美蹭了蹭你的手');
  }else if(petState!=='approach'){
    petFrom=petX;petState='approach';petStart=clock;announce('小博美向你跑来了');
    lookAt((settings[node].dog[0]+settings[node].dog[1])*.5,settings[node].dog[2]-70);
  }
  wake();
}
$('#call-pet').onclick=()=>{if(Math.abs(yaw)>58)lookAt(petX,petY-70);interactPet();};
function tickDog(){
  if(!petButton)return;
  const [lo,hi,y]=settings[node].dog,mid=(lo+hi)/2,age=clock-petStart;
  let col=0,row=0,dir=1,w=122;
  if(petState==='run'){
    const t=clock*.55,walk=reduced.matches?.55:(1+Math.sin(t))*.5;
    petX=lo+(hi-lo)*walk;petY=y+10*Math.sin(walk*Math.PI);
    dir=Math.cos(t)>=0?1:-1;
    const f=reduced.matches?0:Math.floor(clock*8)%4;col=f%3;row=Math.floor(f/3);
  }else if(petState==='approach'){
    const t=reduced.matches?1:clamp(age/1.35,0,1),ease=t*(2-t);
    petX=petFrom+(mid-petFrom)*ease;petY=y+44*ease;
    w=122+49*ease;col=1;row=1;
    if(t>=1){petState='sit';petStart=clock;announce('点小博美，摸摸它');}
  }else{
    petX=mid;petY=y+44;w=171;col=2;row=1;
    if(age>(petState==='love'?2.3:8)){petState='run';petStart=clock;}
  }
  dogArt.style.backgroundPosition=(col*50)+'% '+(row*100)+'%';dogArt.style.setProperty('--direction',dir);
  petButton.x=petX;petButton.y=petY;petButton.width=w;petButton.height=w*190/238;
  petButton.btn.classList.toggle('loved',petState==='love');
  petButton.btn.setAttribute('aria-label',petState==='sit'||petState==='love'?'摸摸小博美':'呼唤小博美');place(petButton);
}
for(const name of ['east','gallery','west']){
  const panel=$('.face.'+name),im=picture(name+'-lights.webp','rear-lights',panel);im.dataset.emitter='canopy';
  const c=el('canvas','rear-twinkles',panel);c.width=size;c.height=680;c.style.height='680px';
  rearCanvases.push({ctx:c.getContext('2d'),points:rearStars[name],angle:{east:90,gallery:180,west:-90}[name]});
}
const flakes=Array.from({length:780},()=>({x:Math.random()*size,y:Math.random()*imageHeight,d:.5+Math.random(),phase:Math.random()*6.28}));
let glow=1,fire=1;
function stars(ctx,points){
  if(!ctx||glow<.003)return;
  for(const [x,y,p] of points){
    const wave=reduced.matches?.45:Math.pow(.5+.5*Math.sin(clock*(1.1+p*.17)+p*9),3);
    const a=glow*(.12+wave*.74);ctx.fillStyle='rgba(255,241,191,'+a+')';ctx.beginPath();ctx.arc(x,y,.75+wave*1.45,0,Math.PI*2);ctx.fill();
    if(wave>.82){const l=(wave-.82)*25;ctx.fillRect(x-l,y-.35,2*l,.7);ctx.fillRect(x-.35,y-l,.7,2*l);}
  }
}
function atmosphere(dt){
  const ctx=effectContext;if(!ctx)return;
  const toward=(v,k)=>v+(Number(lights.get(k))-v)*Math.min(1,dt*1.8);
  glow=toward(glow,'canopy');fire=toward(fire,'hearth');
  if(Math.abs(yaw)<110){
    ctx.clearRect(0,0,size,imageHeight);
    if(snow){ctx.save();ctx.clip(windowClip);
      for(let i=0;i<(snow===1?300:780);i++){const f=flakes[i];
        if(!reduced.matches){f.y=(f.y+dt*(16+f.d*27)*(snow===2?1.3:1))%imageHeight;f.x=(f.x+dt*(9+Math.sin(clock*.45+f.phase)*7))%size;}
        ctx.fillStyle='rgba(255,253,250,'+(.32+f.d*.29)+')';ctx.beginPath();ctx.ellipse(f.x,f.y,f.d*1.4,f.d*1.8,-.23,0,Math.PI*2);ctx.fill();
      }ctx.restore();
    }
    stars(ctx,ceilingPoints[node]);
    if(fire>.005&&!reduced.matches){const [x,y]=settings[node].fire,g=ctx.createRadialGradient(x,y,0,x,y,48);
      g.addColorStop(0,'rgba(255,205,96,'+(fire*(.073+.04*Math.sin(clock*8)))+')');g.addColorStop(1,'transparent');ctx.fillStyle=g;ctx.fillRect(x-48,y-48,96,96);}
  }
  for(const panel of rearCanvases){if(Math.abs(wrap(yaw-panel.angle))>105||!panel.ctx)continue;panel.ctx.clearRect(0,0,size,680);stars(panel.ctx,panel.points);}
}
all('[data-snow]').forEach(b=>b.onclick=()=>{snow=Number(b.dataset.snow);all('[data-snow]').forEach(s=>s.setAttribute('aria-pressed',Number(s.dataset.snow)===snow));wake();});
function wake(){if(!frame&&!document.hidden)frame=requestAnimationFrame(tick);}
function tick(now){
  frame=0;if(document.hidden)return;
  if(cameraMove){const m=cameraMove,t=clamp((now-m.start)/m.duration,0,1),e=t*t*(3-2*t);
    yaw=m.from+m.delta*e;pitch=m.fromP+(m.toP-m.fromP)*e;paintCamera();if(t===1)cameraMove=null;}
  if(now-last>=32||!last){const dt=last?Math.min(.08,(now-last)/1000):.033;last=now;clock+=dt;atmosphere(dt);tickDog();}
  wake();
}
scene.addEventListener('pointerdown',e=>{
  if(e.button!==0||e.target.closest('button'))return;
  cameraMove=null;gesture={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch};scene.setPointerCapture(e.pointerId);scene.classList.add('dragging');
});
scene.addEventListener('pointermove',e=>{if(!gesture||e.pointerId!==gesture.id)return;
  yaw=gesture.yaw-(e.clientX-gesture.x)*56/focal;pitch=gesture.pitch+(e.clientY-gesture.y)*48/focal;
  $('.scene-hint').classList.add('quiet');paintCamera();
});
for(const ev of ['pointerup','pointercancel','lostpointercapture'])scene.addEventListener(ev,e=>{if(gesture?.id===e.pointerId){gesture=null;scene.classList.remove('dragging');}});
scene.addEventListener('wheel',e=>{if(!e.ctrlKey&&!e.shiftKey)return;e.preventDefault();
  if(e.shiftKey){yaw+=e.deltaY*.1;paintCamera();}else{zoom=clamp(zoom-e.deltaY*.0015,.85,1.48);resize();}
},{passive:false});
scene.addEventListener('keydown',e=>{if(e.target!==scene)return;const keys=['ArrowRight','ArrowLeft','ArrowUp','ArrowDown','Home'];if(!keys.includes(e.key))return;e.preventDefault();
  if(e.key==='Home')turn(0,0);else{cameraMove=null;yaw+=e.key==='ArrowRight'?9:e.key==='ArrowLeft'?-9:0;pitch+=e.key==='ArrowUp'?5:e.key==='ArrowDown'?-5:0;paintCamera();}});
function leave(){if(!document.body.classList.contains('immersive'))return;document.body.classList.remove('immersive');if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});resize();$('#immerse').focus();}
$('#immerse').onclick=async()=>{document.body.classList.add('immersive');resize();$('#leave').focus();try{await document.documentElement.requestFullscreen?.();}catch{}};
$('#leave').onclick=leave;document.addEventListener('keydown',e=>{if(e.key==='Escape')leave();});document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement)leave();});
document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(frame);frame=0;}else{last=0;wake();}if(typeof audioCtx!=='undefined'&&audioCtx&&audioEnabled)(document.hidden?audioCtx.suspend():audioCtx.resume()).catch(()=>{});});
mount('salon');resize();new ResizeObserver(resize).observe(scene);wake();

