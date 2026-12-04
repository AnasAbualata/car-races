import * as T from 'three';
export const curve=new T.CatmullRomCurve3([[0,0],[54,0],[68,-13],[58,-36],[45,-49],[51,-70],[38,-78],[5,-66],[-8,-61],[-13,-79],[-36,-72],[-51,-56],[-44,-24],[-65,-13],[-60,-1],[-34,0]].map(([x,z])=>new T.Vector3(x*1.82,0,z*1.82)),true);
curve.arcLengthDivisions=1400;
const length=curve.getLength();
export const halfWidth=12;
export {length};
export function frame(distance,lane=0){
 const u=((distance/length)%1+1)%1, p=curve.getPointAt(u), t=curve.getTangentAt(u);
 p.x-=t.z*lane;p.z+=t.x*lane;
 return {p,yaw:-Math.atan2(t.z,t.x)};
}
export function world(scene, maxAnisotropy = 4){
 scene.background=new T.Color(0x181536);scene.fog=new T.FogExp2(0x211e41,.009);
 const fill=new T.DirectionalLight(0x77baff,1.3);fill.position.set(-4,6,-8);scene.add(fill);
 const light=new T.HemisphereLight(0xd8e5ff,0x68619e,2.35);scene.add(light);
 const key=new T.DirectionalLight(0xffecd8,2.6);key.position.set(5,14,6);scene.add(key);
 const cube=new T.BoxGeometry();
 function block(x,y,z,w,h,d,color,angle=0){
 const o=new T.Mesh(cube,new T.MeshStandardMaterial({color}));o.position.set(x,y,z);o.scale.set(w,h,d);o.rotation.y=angle;scene.add(o);return o;}
 block(0,-.24,-35,800,.3,800,0x121125);
 function strip(a,b,color,height){
 const v=[],idx=[];for(let i=0;i<=480;i++){for(const lane of [a,b]){const {p}=frame(i*length/480,lane);v.push(p.x,height,p.z)}if(i){const n=i*2;idx.push(n-2,n-1,n,n,n-1,n+1)}}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setIndex(idx);scene.add(new T.Mesh(g,new T.MeshBasicMaterial({color,side:T.DoubleSide})))}
 strip(-halfWidth,halfWidth,0x262b3a,.01);
 for(const side of [-1,1]){
  strip(side*(halfWidth-.25),side*(halfWidth-.05),side<0?0xff409b:0x47eddf,.06);
  strip(side*(halfWidth-.85),side*(halfWidth-.75),0xc5bee1,.065);
 }
 function textureFrom(canvas) {
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = Math.min(8, maxAnisotropy);
  return texture;
 }

 function sign(label, x, y, z, width, height, angle, color, startFinish = false) {
  const canvas = document.createElement('canvas');
  canvas.width = startFinish ? 2048 : 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = '#0c1527';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = color;
  ctx.lineWidth = 7;
  ctx.strokeRect(12, 12, w - 24, h - 24);
  ctx.font = startFinish ? '900 146px Arial' : 'italic 800 122px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = startFinish ? '#fff9eb' : color;
  ctx.fillText(label, w / 2, h / 2 + 6, w * .76);
  if (startFinish) {
   ctx.fillStyle = color;
   for (const edge of [48, w - 144]) {
    for (let row = 0; row < 3; row++) {
     for (let col = 0; col < 3; col++) {
      if ((row + col) % 2 === 0) ctx.fillRect(edge + col * 32, 80 + row * 32, 32, 32);
     }
    }
   }
  }
  const material = new T.MeshBasicMaterial({map: textureFrom(canvas)});
  const panel = new T.Mesh(new T.PlaneGeometry(width, height), material);
  panel.position.set(x, y, z);
  panel.rotation.y = angle;
  scene.add(panel);
 }

 const gantryX = 8.5;
 const span = halfWidth * 2 + 2.1;
 for (const side of [-1, 1]) {
  const z = side * (halfWidth + .75);
  block(gantryX, .19, z, 1.5, .38, 1.25, 0x4f5868);
  for (const x of [gantryX - .53, gantryX + .53]) {
   block(x, 3.10, z, .22, 6.2, .24, 0x505e72);
  }
  for (let rung = 1; rung <= 5; rung++) {
   block(gantryX, rung + .38, z, 1.07, .13, .14, 0x626f80);
   block(gantryX, rung + .9, z, 1.40, .13, .14, 0x424f62).rotation.z = (rung % 2 ? 1 : -1) * .74;
  }
 }
 for (const level of [5.82, 6.65]) block(gantryX, level, 0, .82, .19, span, 0x515f73);
 for (let z = -halfWidth; z <= halfWidth; z += 2) {
  block(gantryX, 6.23, z, .44, .95, .12, 0x586779).rotation.x = .55;
 }
 block(gantryX, 6.22, 0, .90, 1.71, 13.6, 0x253144);
 sign('START | FINISH', gantryX - .46, 6.22, 0, 13.35, 1.56, -Math.PI / 2, '#ff8dbb', true);
 sign('START | FINISH', gantryX + .46, 6.22, 0, 13.35, 1.56, Math.PI / 2, '#65ffde', true);
 sign('夜  /  MIDNIGHT',25,5,-16,9,2,0,'#ff75b9');
 sign('SHIBUYA',-32,7,-17,12,2.3,0,'#6affed');
 const batches=new Map(),dummy=new T.Object3D();
 function instance(color,x,y,z,w,h,d,angle=0){dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.set(0,angle,0);dummy.updateMatrix();if(!batches.has(color))batches.set(color,[]);batches.get(color).push(dummy.matrix.clone())}
 for(let s=0;s<length;s+=5){const {p,yaw}=frame(s);instance(0xa2a0ba,p.x,.055,p.z,1.5,.025,.09,yaw)}
 for(let j=0;j<40;j++)for(let k=0;k<2;k++)instance((j+k)%2?0xeee8eb:0x101122,k*.6,.08,(j-19.5)*.58,.60,.02,.58);
 for(let s=10;s<length;s+=15){const {p,yaw}=frame(s,halfWidth+.8);instance(0x66617e,p.x,2,p.z,.13,4,.13);instance(0xb4ffff,p.x,4,p.z,2.5,.12,.26,yaw)}
 let seed=17;function rand(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}
 const facades=[];
 for(let style=0;style<4;style++){
  const tile = document.createElement('canvas');
  tile.width = 512;
  tile.height = 1024;
  const ctx = tile.getContext('2d');
  const w = tile.width;
  const stories = style === 2 ? 4 : 5;
  const columns = style === 1 ? 5 : 4;
  const wall = ctx.createLinearGradient(0, 0, w, 0);
  wall.addColorStop(0, '#374151');
  wall.addColorStop(.46, ['#687282','#6a606c','#526575','#6a6973'][style]);
  wall.addColorStop(1, '#394352');
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, w, tile.height);
  for (let row = 0; row < stories; row++) {
   const step = tile.height / stories;
   const y = row * step;
   ctx.fillStyle = '#353d4a';
   ctx.fillRect(0, y, w, 8);
   ctx.fillStyle = '#85818b';
   ctx.fillRect(0, y + 8, w, 2);
   for (let col = 0; col < columns; col++) {
    const bay = w / columns;
    const x = col * bay + 11;
    const top = y + 28;
    const width = bay - 22;
    const height = step - 63;
    const lit = rand() < .30;
    ctx.fillStyle = '#252c38';
    ctx.fillRect(x - 4, top - 4, width + 8, height + 8);
    const glass = ctx.createLinearGradient(0, top, 0, top + height);
    glass.addColorStop(0, lit ? ['#d5b48a','#a8b9d4','#e3c49b','#9fbfc2'][style] : '#465975');
    glass.addColorStop(1, lit ? '#70677a' : '#263548');
    ctx.fillStyle = glass;
    ctx.fillRect(x, top, width, height);
    ctx.fillStyle = '#303745';
    ctx.fillRect(x + width * .55, top, 3, height);
    ctx.fillRect(x, top + height * .67, width, 3);
    ctx.fillStyle = 'rgba(195,208,229,.26)';
    ctx.fillRect(x + 2, top + 2, width - 4, 2);
    ctx.fillStyle = '#7c8290';
    ctx.fillRect(x - 5, top + height + 5, width + 10, 4);
   }
  }
  ctx.fillStyle = '#383f4d';
  ctx.fillRect(0, 1013, w, 11);
  facades.push({material:new T.MeshLambertMaterial({map:textureFrom(tile)}),matrices:[]});
 }
 const samples=curve.getSpacedPoints(320);
 for(let x=-192;x<195;x+=11)for(let z=-205;z<90;z+=11){
  if(samples.some(p=>Math.hypot(x-p.x,z-p.z)<halfWidth+7))continue;
  const w=6+rand()*3,d=6+rand()*3,floors=1+Math.floor(rand()**1.4*4),style=Math.floor(rand()*4);
  const level=8+rand()*3,h=floors*level;
  for(let tier=0;tier<floors;tier++){
   dummy.position.set(x,(tier+.5)*level,z);dummy.scale.set(w,level,d);dummy.rotation.set(0,0,0);dummy.updateMatrix();facades[style].matrices.push(dummy.matrix.clone());
  }
  instance(0x464853,x,h,z,w+.25,.4,d+.25);
  instance(0x414452,x+.8,h+.9,z,w*.47,1.8,d*.43);
  for(const side of [-1,1]){
   instance(0x555b6a,x,h+.33,z+side*d*.48,w,.30,.14);
   instance(0x555b6a,x+side*w*.48,h+.33,z,.14,.30,d);
  }
  if(rand()<.3){instance(0x767485,x,h+3,z,.08,4,.08);instance(0xfb5268,x,h+5,z,.17,.18,.17)}
  if(rand()<.24)instance(0xbc88a7,x,2.6,z+d*.51,w*.8,.52,.35);
 }
 for(const facade of facades){
  const mesh=new T.InstancedMesh(cube,facade.material,facade.matrices.length);
  facade.matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));scene.add(mesh);
 }
 for(const [color,items] of batches){const mesh=new T.InstancedMesh(cube,new T.MeshBasicMaterial({color}),items.length);items.forEach((m,i)=>mesh.setMatrixAt(i,m));scene.add(mesh)}
}



