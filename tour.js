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
const giftContents = [0,1,2,2,1,0];
const asset = filename => filename+'?rev=3';
// Routes follow the photographed floor between the furniture. The first point is where the pet sits.
const settings = {
  salon:{
    image:'salon.webp', lights:{ivory:[230,328],ruby:[1138,389],hearth:[538,529],canopy:[883,136],reading:[1578,466]},
    walk:[[727,895],[694,864],[652,839],[610,821],[578,806],[553,788],[535,766],[519,743],[508,718],[533,700],[594,680],[650,665],[711,644]], fire:[542,545]
  },
  ivory:{
    image:'ivory-room.webp', lights:{ivory:[1310,300],hearth:[393,572],canopy:[824,84]},
    walk:[[1083,903],[1151,878],[1220,855],[1288,831],[1357,809],[1430,789],[1492,773],[1550,753]], fire:[392,584]
  }
};
let node='salon', yaw=0, pitch=0, focal=650, viewW=1, viewH=1, zoom=1;
let cameraMove=null, gesture=null, petState='run', petStart=0, petX=0, petY=0;
let route=[], routeLength=0, traveled=0, stride=0, towardEnd=1, petContext;
const atlas=new Image();atlas.src=asset('pomeranian.webp');
let effectCanvas, effectContext, windowClip, snow=1, clock=0, last=0, frame=0, noticeTimeout;
let objects=[], currentGifts=[], petButton;
const rearCanvases=[];
function el(tag,cls,parent){const item=document.createElement(tag);if(cls)item.className=cls;if(parent)parent.append(item);return item;}
function picture(src,cls,parent){const im=el('img',cls,parent);im.alt='';im.draggable=false;im.src=asset(src);return im;}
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
  focal=Math.max(viewH*radius/imageHeight,viewW*.5)*zoom;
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
  $('#front').style.backgroundImage='url('+asset(next+'-surround.webp')+')';
  const upper=$('#upper-plate');upper.src=asset(next+'-upper-lights.webp');upper.classList.toggle('off',!lights.get('canopy'));
  for(const p of rearCanvases){
    const source=(next==='ivory'&&p.name!=='gallery'?'ivory-':'')+p.name;
    p.panel.style.backgroundImage='url('+asset(source+'.webp')+')';
    if(p.dim){p.dim.src=asset(source+'-lights.webp');p.dim.classList.toggle('off',!lights.get('canopy'));}
    if(p.ctx)p.points=rearStars[source];
    if(p.flurry)p.flurry.style.maskImage='url('+asset(source+'-snow.webp')+')';
  }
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
  for(const [id,l,t,r,b,x,y,w,h] of giftViews[next]){
    const variant=giftContents[id],sprite=picture(next+'-gift-'+id+'.webp','gift-exposure',plane);
    Object.assign(sprite.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});
    const o=target('gift-hit','打开礼盒',(l+r)/2,b,r-l,b-t,()=>{
      if(opened.has(id)){opened.delete(id);announce('礼盒已合上');}
      else{opened.add(id);announce('拆到了'+contents[variant]+'！');}
      refreshPresents();
    });
    o.btn.dataset.gift=id;currentGifts.push({id,variant,sprite,button:o.btn});
  }
  const petCanvas=el('canvas','pet-plane',plane);petCanvas.width=size;petCanvas.height=imageHeight;petContext=petCanvas.getContext('2d');
  petButton=target('pet-hit','呼唤小博美',0,0,80,65,interactPet);petButton.pet=true;
  routeLength=0;route=view.walk.map(([x,y],i,points)=>{
    if(i)routeLength+=Math.hypot(x-points[i-1][0],y-points[i-1][1]);
    return {x,y,at:routeLength};
  });
  traveled=routeLength*.56;towardEnd=1;petState='run';petStart=clock;tickDog(0);refreshPresents();paintCamera();
}
function chooseView(view){
  if(view==='gallery'){turn(180,2);return;}
  if(node!==view)mount(view);
  turn(view==='ivory'&&viewW<viewH*1.2?20:0,0);
}
all('[data-view]').forEach(b=>b.onclick=()=>chooseView(b.dataset.view));
all('.light-btn').forEach(b=>b.onclick=()=>setLight(b.dataset.light,true));
function interactPet(){
  if(petState==='sit'||petState==='love'){
    petState='love';petStart=clock;announce('小博美蹭了蹭你的手');
  }else if(petState!=='approach'){
    petState='approach';towardEnd=-1;petStart=clock;announce('小博美向你跑来了');
    const angle=Math.atan2(route[0].x-radius,radius)/rad;
    turn(angle*.72,-9);
  }
  wake();
}
$('#call-pet').onclick=interactPet;
function foregroundPath(polygons){
  const path=new Path2D();path.rect(0,0,size,imageHeight);
  for(const shape of polygons){
    path.moveTo(...shape[0]);for(const point of shape.slice(1))path.lineTo(...point);path.closePath();
  }
  return path;
}
const chairOutline=[[0,661],[72,649],[117,653],[152,673],[173,698],[177,735],[212,726],[253,727],[298,741],[377,755],[449,776],[529,799],[582,821],[617,840],[642,856],[657,878],[662,941],[0,941]];
const tableOutline=[[581,744],[682,716],[684,702],[701,698],[704,674],[714,670],[717,641],[733,638],[733,622],[758,622],[762,638],[785,633],[787,620],[812,620],[817,644],[832,626],[866,602],[866,570],[893,589],[898,532],[918,554],[936,526],[952,543],[958,516],[977,536],[990,521],[992,553],[1012,543],[1023,574],[1060,567],[1056,589],[1078,584],[1082,598],[1101,601],[1106,626],[1126,627],[1129,650],[1208,659],[1245,684],[1245,718],[1006,827],[1004,849],[960,854],[682,818],[682,802],[581,784]];
const foreground={chair:foregroundPath([chairOutline]),table:foregroundPath([chairOutline,tableOutline])};
function groundShadow(ctx,x,y,rx,ry,strength){
  ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);
  const shade=ctx.createRadialGradient(0,0,0,0,0,1);
  shade.addColorStop(0,'rgba(65,38,23,'+strength+')');
  shade.addColorStop(.52,'rgba(61,37,25,'+(strength*.64)+')');shade.addColorStop(1,'rgba(55,30,17,0)');
  ctx.fillStyle=shade;ctx.fillRect(-1,-1,2,2);ctx.restore();
}
let oldDogBounds;
function tickDog(dt){
  if(!petButton||!route.length)return;
  const ctx=petContext;if(!ctx)return;
  if(oldDogBounds)ctx.clearRect(...oldDogBounds);
  let moving=petState==='run'||petState==='approach';
  if(!moving&&clock-petStart>(petState==='love'?3:10)){petState='run';towardEnd=1;moving=true;}
  let furWidth=clamp((petY-442)*.265,53,125);
  if(moving){
    const speed=(petState==='approach'?1.65:1.28)*furWidth;
    const advance=reduced.matches?(petState==='approach'?traveled:0):dt*speed;
    traveled=clamp(traveled+towardEnd*advance,0,routeLength);
    stride+=advance/Math.max(12,furWidth*.22);
    if(traveled===0&&petState==='approach'){
      petState='sit';petStart=clock;moving=false;announce('点小博美，摸摸它');
    }else if(traveled===routeLength)towardEnd=-1;
    else if(traveled===0)towardEnd=1;
  }
  let index=route.findIndex((point,i)=>i>0&&point.at>=traveled);
  if(index<1)index=route.length-1;
  const from=route[index-1],to=route[index],t=(traveled-from.at)/(to.at-from.at);
  petX=from.x+(to.x-from.x)*t;petY=from.y+(to.y-from.y)*t;
  furWidth=clamp((petY-442)*.265,53,125);
  const pose=moving?(reduced.matches?1:Math.floor(stride)%4):5;
  const signing=towardEnd*(to.x-from.x)>=0?1:-1;
  const facing=moving?signing:1, width=furWidth,height=width*224/272;
  oldDogBounds=[petX-width*.65-4,petY-height-4,width*1.3+8,height+18];
  if(atlas.complete&&atlas.naturalWidth){
    ctx.save();
    if(node==='salon')ctx.clip(petY<797?foreground.table:foreground.chair,'evenodd');
    groundShadow(ctx,petX+width*.035,petY+height*.009,width*(moving?.42:.29),height*.06,.42);
    for(const footX of pawContacts[pose]){
      groundShadow(ctx,petX+facing*(footX-.5)*width,petY-.7,width*.074,Math.max(1.45,height*.025),.60);
    }
    ctx.translate(petX,petY);ctx.scale(facing,1);
    ctx.drawImage(atlas,pose%3*272,Math.floor(pose/3)*224,272,224,-width/2,-height,width,height);
    ctx.restore();
  }
  petButton.x=petX;petButton.y=petY;petButton.width=width*.85;petButton.height=height*.89;
  petButton.btn.classList.toggle('loved',petState==='love');
  petButton.btn.setAttribute('aria-label',moving?'呼唤小博美':'摸摸小博美');place(petButton);
}
const upperPlate=picture('salon-upper-lights.webp','upper-lights',$('#front'));upperPlate.id='upper-plate';upperPlate.dataset.emitter='canopy';
for(const name of ['east','gallery','west','ceiling','floor']){
  const panel=$('.face.'+name);
  const dim=name==='floor'?null:picture(name+'-lights.webp',name==='ceiling'?'upper-lights whole':'rear-lights',panel);
  if(dim)dim.dataset.emitter='canopy';
  const entry={name,panel,dim,angle:{east:90,gallery:180,west:-90}[name]};
  if(['east','gallery','west'].includes(name)){
    const c=el('canvas','rear-twinkles',panel);c.width=size;c.height=680;c.style.height='680px';
    Object.assign(entry,{ctx:c.getContext('2d'),points:rearStars[name]});
    if(name!=='gallery'){
      entry.flurry=el('canvas','side-snow',panel);entry.flurry.width=640;entry.flurry.height=640;
      entry.snowContext=entry.flurry.getContext('2d');
    }
  }
  rearCanvases.push(entry);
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
  if(snow&&!reduced.matches){
    for(let i=0;i<(snow===1?300:780);i++){
      const f=flakes[i];f.y=(f.y+dt*(16+f.d*27)*(snow===2?1.3:1))%imageHeight;
      f.x=(f.x+dt*(9+Math.sin(clock*.45+f.phase)*7))%size;
    }
  }
  if(Math.abs(yaw)<110){
    ctx.clearRect(0,0,size,imageHeight);
    if(snow){ctx.save();ctx.clip(windowClip);
      for(let i=0;i<(snow===1?300:780);i++){const f=flakes[i];
        ctx.fillStyle='rgba(255,253,250,'+(.32+f.d*.29)+')';ctx.beginPath();ctx.ellipse(f.x,f.y,f.d*1.4,f.d*1.8,-.23,0,Math.PI*2);ctx.fill();
      }ctx.restore();
    }
    stars(ctx,ceilingPoints[node]);
    if(fire>.005&&!reduced.matches){const [x,y]=settings[node].fire,g=ctx.createRadialGradient(x,y,0,x,y,48);
      g.addColorStop(0,'rgba(255,205,96,'+(fire*(.073+.04*Math.sin(clock*8)))+')');g.addColorStop(1,'transparent');ctx.fillStyle=g;ctx.fillRect(x-48,y-48,96,96);}
  }
  for(const panel of rearCanvases){
    if(!panel.ctx||Math.abs(wrap(yaw-panel.angle))>105)continue;
    panel.ctx.clearRect(0,0,size,680);stars(panel.ctx,panel.points);
    const s=panel.snowContext;
    if(s){s.clearRect(0,0,640,640);
      if(snow){s.fillStyle='rgba(255,250,247,.8)';s.beginPath();
        for(let i=0;i<(snow===1?300:780);i++){
          const f=flakes[i],x=f.x/size*640,y=f.y/imageHeight*640,r=f.d*.7;
          s.moveTo(x+r,y);s.arc(x,y,r,0,Math.PI*2);
        }
        s.fill();
      }
    }
  }
}
all('[data-snow]').forEach(b=>b.onclick=()=>{snow=Number(b.dataset.snow);all('[data-snow]').forEach(s=>s.setAttribute('aria-pressed',Number(s.dataset.snow)===snow));wake();});
function wake(){if(!frame&&!document.hidden)frame=requestAnimationFrame(tick);}
function tick(now){
  frame=0;if(document.hidden)return;
  if(cameraMove){const m=cameraMove,t=clamp((now-m.start)/m.duration,0,1),e=t*t*(3-2*t);
    yaw=m.from+m.delta*e;pitch=m.fromP+(m.toP-m.fromP)*e;paintCamera();if(t===1)cameraMove=null;}
  if(now-last>=32||!last){const dt=last?Math.min(.08,(now-last)/1000):.033;last=now;clock+=dt;atmosphere(dt);tickDog(dt);}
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

