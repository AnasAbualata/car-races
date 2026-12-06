import * as T from 'three';
import {createCar} from './car.js';
import {installLocalCars} from './local-cars.js';
import {createExhaust,flameLevel} from './exhaust.js';
import {createSkidMarks} from './skids.js';
import {length,frame,roadHeight,surfaceUnderCar,world} from './world.js';
import {drive,resolveCarContacts,playerSpeed,rivalTargetSpeed,currentLap,placement,lapCount,raceDistance} from './driving.js';
import {createRaceAudio} from './race-audio.js';
import './style.css';
const $=s=>document.querySelector(s),scene=new T.Scene(),camera=new T.PerspectiveCamera(48,1,.15,2600);
const renderer=new T.WebGLRenderer({canvas:$('#view'),antialias:true});world(scene,renderer.capabilities.getMaxAnisotropy()).then(()=>{
 $('#summary').textContent='One lap. Three drivers.';
 $('#start').disabled=false;
}).catch(error=>{
 console.error('Could not load Indianapolis Motor Speedway',error);
 $('#summary').textContent='The speedway could not load. Refresh to try again.';
});
const skidMarks=createSkidMarks(scene);
const drivers=[0xf7f8ff,0x227ce2,0xe3a421].map((color,i)=>{
 const {car,animateWheels}=createCar(color);
 scene.add(car);
 return {car,animateWheels,originalCarParts:[...car.children],fire:createExhaust(car),lane:[0,-3.55,3.55][i],d:0,v:0,shield:0,boost:0,slow:0};
});
installLocalCars(drivers,renderer).catch(error=>console.warn("Local car setup failed",error));
const player=drivers[0],colors=[0xff9a33,0x59dfff,0xfb449d];
const pickups=Array.from({length:24},(_,i)=>{
 const type=i%3,d=(i+1)*length/25,lane=[0,-3.55,3.55,0,3.55,-3.55][i%6];
 const mesh=new T.Mesh(new T.OctahedronGeometry(.75),new T.MeshBasicMaterial({color:colors[type],wireframe:true}));
 mesh.add(new T.Mesh(new T.OctahedronGeometry(.42),new T.MeshBasicMaterial({color:colors[type]})));mesh.position.copy(frame(d,lane).p);scene.add(mesh);return {type,d,lane,mesh,readyAt:0};
});
const barrier=new T.Mesh(new T.SphereGeometry(2.65,18,10),new T.MeshBasicMaterial({color:0x62eaff,transparent:true,opacity:.20,wireframe:true}));barrier.scale.y=.65;player.car.add(barrier);
let state='menu',clock=0,elapsed=0,last=0,raceVisualTime=0,pausedFrom=null,keys=new Set(),muted=false,notice='',until=0;
const audio = createRaceAudio();
const pauseMenu = $('#pause-menu');
const pauseToggle = $('#pause-toggle');
const difficultySelect = $('#difficulty');
let difficulty = difficultySelect.value;
const touchControls = new Map();
const touchDevice = matchMedia('(any-pointer: coarse)');
const fullscreen = $('#fullscreen');
fullscreen.hidden = !document.fullscreenEnabled;
fullscreen.onclick = async () => {
 try {
  if (document.fullscreenElement) {
   await document.exitFullscreen();
   return;
  }
  await document.documentElement.requestFullscreen();
  if (touchDevice.matches) await screen.orientation?.lock?.('landscape');
 } catch {
  // Rotation and fullscreen support vary by browser. Manual rotation still works.
 }
};
document.addEventListener('fullscreenchange', () => {
 fullscreen.textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
});
function clearInputs() {
 keys.clear();
 touchControls.clear();
}

function initAudio(){audio.resume().catch(error=>console.warn('Audio could not start',error))}
function tone(frequency){audio.cue(frequency,muted)}
$('#sound').onclick=()=>{muted=!muted;$('#sound').textContent=muted?'Sound off':'Sound on';if(!muted)initAudio()};
function reset(){
 drivers.forEach((r,i)=>{
  const lane=[0,-3.55,3.55][i];
  const {p,yaw}=frame(0,lane);
  Object.assign(r,{d:0,v:0,lane,x:p.x,z:p.z,yaw,shield:0,boost:0,slow:0,finish:0,steer:0,slip:0,flame:0,reboundX:0,reboundZ:0,previousDistance:0});
  r.animateWheels(0,0);
 });
 pickups.forEach(p=>{p.mesh.visible=true;p.readyAt=0});
 skidMarks.reset();
 clearInputs();elapsed=0;raceVisualTime=0;notice='';until=0;
}
function closePause(){
 pausedFrom=null;
 if(pauseMenu.open) pauseMenu.close();
}
function start(){
 closePause();
 difficulty = difficultySelect.value;
 initAudio();
 reset();
 clock=3;state='count';
 $('#menu').hidden=true;$('.track-credit').hidden=true;
 $('#hud').hidden=false;$('nav').hidden=false;pauseToggle.hidden=false;
 tone(330);
}
function returnToMenu(){
 closePause();
 reset();
 state='menu';
 $('#summary').textContent='One lap. Three drivers.';
 $('#start').textContent='Start a race ↗';
 showMainMenu();
 $('#start').focus();
}
function showMainMenu(){
 $('#menu').hidden=false;$('.track-credit').hidden=false;
 $('#hud').hidden=true;$('nav').hidden=true;pauseToggle.hidden=true;
 clearInputs();
}
function togglePause(){
 if(state==='paused'){
  state=pausedFrom;
  closePause();
  return;
 }
 if(state!=='count'&&state!=='race') return;
 pausedFrom=state;
 state='paused';
 clearInputs();
 audio.update({speed:0,throttle:false,enabled:false});
 pauseMenu.showModal();
}
$('#start').onclick=start;
pauseToggle.onclick=togglePause;
$('#resume').onclick=togglePause;
$('#restart').onclick=start;
$('#quit').onclick=returnToMenu;
pauseMenu.addEventListener('cancel',event=>{event.preventDefault();togglePause()});
window.addEventListener('keydown',event=>{
 if(event.code!=='Escape'||!['race','count','paused'].includes(state)) return;
 event.preventDefault();
 if(!event.repeat) togglePause();
});
const bindings={KeyW:'forward',KeyS:'reverse',ShiftLeft:'boost',ShiftRight:'boost',Space:'brake',ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right'};
for(const type of ['keydown','keyup'])window.addEventListener(type,e=>{const k=bindings[e.code];if(!k||!['race','count'].includes(state))return;e.preventDefault();if(type==='keydown')keys.add(e.code);else keys.delete(e.code)});
for (const button of document.querySelectorAll('[data-key]')) {
 button.addEventListener('pointerdown', event => {
  if (event.button !== 0 || !['race', 'count'].includes(state)) return;
  button.setPointerCapture(event.pointerId);
  touchControls.set(event.pointerId, button.dataset.key);
 });
 for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  button.addEventListener(type, event => touchControls.delete(event.pointerId));
 }
}
window.addEventListener('blur', clearInputs);
document.addEventListener('visibilitychange', () => {
 if (document.hidden) clearInputs();
});
const held = action => Object.keys(bindings).some(code => bindings[code] === action && keys.has(code))
 || Array.from(touchControls.values()).includes(action);
function apply(r,p){p.mesh.visible=false;p.readyAt=elapsed+9;const type=p.type;if(type===0)r.boost=2.4;if(type===1)r.shield=7;
 if(type===2){const target=drivers.filter(other=>other!==r&&!other.finish).sort((a,b)=>Math.abs(a.d-r.d)-Math.abs(b.d-r.d))[0];if(target){if(target.shield>0)target.shield=0;else target.slow=1.6}}
 if(r===player){notice=['Boost engaged','Shield active','Trap hit rival'][type];until=elapsed+1.8;tone([740,990,470][type])}}
function move(dt,time){elapsed+=dt;drivers.forEach((r,i)=>{
 r.previousDistance=r.d;
 if(r.finish)return;
 const braking=i===0&&held('brake');
 const steering=i===0?Number(held('right'))-Number(held('left')):0;
 for(const timer of ['boost','shield','slow'])r[timer]=Math.max(0,r[timer]-dt);
 if(i===0){
  r.v=playerSpeed(r,{
   forward:held('forward'),reverse:held('reverse'),
   boost:held('boost'),brake:braking,steering:steering!==0||Math.abs(r.slip)>.07
  },dt);
 }else{
  const target=rivalTargetSpeed(r, i, difficulty);
  r.v=T.MathUtils.damp(r.v,target,target>r.v?.77:.39,dt);
 }
 const throttle=i===0&&held('forward')&&!held('reverse');
 const boosted=!braking&&r.v>1&&(r.boost>0||(throttle&&held('boost')));
 r.flame=flameLevel(r.flame,boosted?T.MathUtils.smoothstep(r.v,1,12):0,dt);
 const old=r.d;
 if(i===0){
  const rolled=drive(r,steering,dt,braking);
  r.animateWheels(r.steer,rolled);
  skidMarks.update(r,(braking||Math.abs(r.slip)>.10)&&Math.abs(rolled)>.002&&Math.abs(r.v)>2,time);
 }else{
  r.d+=r.v*dt;
  r.lane=T.MathUtils.damp(r.lane,(i===1?-3.55:3.55)+Math.sin(r.d*.045+i)*.52,2.85,dt);
  const {p,yaw}=frame(r.d,r.lane);
  const headingChange=Math.atan2(Math.sin(yaw-r.yaw),Math.cos(yaw-r.yaw));
  r.animateWheels(-Math.atan2((r.wheelbase??2.85)*headingChange,Math.max(.001,r.d-old)),r.d-old);
  Object.assign(r,{x:p.x,z:p.z,yaw});
 }
 });
 resolveCarContacts(drivers);
 for(const r of drivers){
  if(r.finish) continue;
  const old=r.previousDistance;
 for(const p of pickups){
  if(elapsed<p.readyAt) continue;
  const crossing=p.d+Math.ceil((old-p.d-.8)/length)*length;
  if(r.d>old && old<crossing+.8 && r.d>=crossing-.8 && Math.abs(r.lane-p.lane)<1.35) apply(r,p);
 }
 if(old<raceDistance && r.d>=raceDistance){
  r.finish=elapsed-dt*(r.d-raceDistance)/(r.d-old);
  r.d=raceDistance;
 }
 }
 for(const p of pickups) p.mesh.visible=elapsed>=p.readyAt;
 if(player.finish){
  state='result';
  const place=placement(drivers,player);
  $('#summary').textContent='You are in the '+['1st','2nd','3rd'][place-1]+' place';
  $('#start').textContent='Race again ↗';
  showMainMenu();tone(880);
 }
}
function resize() {
 const { clientWidth, clientHeight } = renderer.domElement;
 renderer.setPixelRatio(Math.min(devicePixelRatio, touchDevice.matches ? 1.25 : 1.75));
 renderer.setSize(clientWidth, clientHeight, false);
 camera.aspect = clientWidth / clientHeight;
 camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
touchDevice.addEventListener('change', resize);
resize();
reset();
renderer.setAnimationLoop(ms=>{
 const time=ms/1000,dt=Math.min(.12,time-last);
 last=time;
 if(state==='paused') return;
 raceVisualTime+=dt;
 const t=raceVisualTime;
 if(state==='count'){const old=Math.ceil(clock);clock-=dt;if(clock<=0){state='race';tone(840)}else if(Math.ceil(clock)!==old)tone(420)}
 skidMarks.advance(t);
 if(state==='race'){const steps=Math.max(1,Math.ceil(dt*90));for(let i=0;i<steps&&state==='race';i++)move(dt/steps,t)}
 const racing=state==='race'||state==='count';$('#count').textContent=state==='count'?Math.ceil(clock):state==='race'&&elapsed<.65?'GO':'';
  drivers.forEach(r=>{
  const {p,yaw}=frame(r.d,r.lane);
  const pitch=Math.atan2(surfaceUnderCar(r,1.5,0,yaw)-surfaceUnderCar(r,-1.5,0,yaw),3);
  const roll=-Math.atan2(surfaceUnderCar(r,0,1,yaw)-surfaceUnderCar(r,0,-1,yaw),2);
  r.car.position.set(r.x,p.y+.025,r.z);
  r.car.rotation.set(roll,r.yaw,pitch,'YXZ');
  if(!racing||r.finish)r.flame=flameLevel(r.flame,0,dt);
  r.fire(t,r.flame);
 });
 barrier.visible=player.shield>0&&racing;
 pickups.forEach(({mesh,d,lane},i)=>{mesh.rotation.y=t*1.7;mesh.position.y=roadHeight(d,lane)+1.15+.16*Math.sin(t*2+i)});
 const p=new T.Vector3(player.x,roadHeight(player.d,player.lane),player.z);
 const dir=new T.Vector3(Math.cos(player.yaw),0,-Math.sin(player.yaw)),side=new T.Vector3(-dir.z,0,dir.x);
 if(racing){const chase=p.clone().addScaledVector(dir,-8.2);chase.y+=4.9;camera.position.lerp(chase,state==='count'?1:1-Math.exp(-9*dt));camera.lookAt(p.clone().addScaledVector(dir,6));
 $('#pos').textContent=placement(drivers,player)+' / 3';$('#lap').textContent='LAP '+currentLap(player.d)+' / '+lapCount;$('#speed').textContent=Math.round(Math.abs(player.v)*3.6);$('#effect').textContent=player.slow?'Trapped':elapsed<until?notice:player.shield?'Shield active':player.boost?'Boost engaged':'';
 }else{const narrow=innerWidth<650;camera.position.copy(p).addScaledVector(dir,narrow?12:8.4).addScaledVector(side,narrow?6:5.6);camera.position.y+=narrow?5.3:3.05;const look=p.clone().addScaledVector(side,narrow?0:2.4);look.y+=narrow?-.65:.95;camera.lookAt(look)}
 audio.update({speed:player.v,throttle:held('forward')||held('reverse'),enabled:!muted&&racing});
 renderer.render(scene,camera);
});

