import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

const trim = new T.MeshStandardMaterial({color:0x191c23, roughness:.42});
const glass = new T.MeshPhysicalMaterial({color:0x26343e, roughness:.23, clearcoat:1});
const rubber = new T.MeshStandardMaterial({color:0x141418,roughness:.94});
const alloy = new T.MeshStandardMaterial({color:0x9098a9,metalness:.48,roughness:.37});
const red = new T.MeshStandardMaterial({color:0xff223f,emissive:0xe20c25,emissiveIntensity:1.2});
const white = new T.MeshStandardMaterial({color:0xe8f9ff,emissive:0xb2dfff,emissiveIntensity:.85});

function part(parent, geometry, material, x=0,y=0,z=0) {
  const mesh = new T.Mesh(geometry, material);
  mesh.position.set(x,y,z);
  parent.add(mesh);
  return mesh;
}
function box(parent, material, size, pos, radius=.03) {
  return part(parent,new RoundedBoxGeometry(...size,2,radius),material,...pos);
}
// Cross sections run from the rear to the nose.
function shell(parent, material, sections) {
  const points=[], indices=[];
  for (const [x, bottom, top, width, roof] of sections) {
    const shoulder = top-(top-bottom)*.29;
    points.push(x,bottom,-width*.8,x,bottom,width*.8,x,shoulder,width,x,top,roof,
      x,top,-roof,x,shoulder,-width);
  }
  for (let i=0;i<sections.length-1;i++) {
    for (let j=0;j<6;j++) {
      const a=i*6+j,b=i*6+(j+1)%6;
      indices.push(a,a+6,b,b,a+6,b+6);
    }
  }
  const end=(sections.length-1)*6;
  for(let j=1;j<5;j++) indices.push(0,j,j+1,end,end+j+1,end+j);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  part(parent,geometry,material);
}

export function createCar(color) {
  const car=new T.Group(),body=new T.Group(),wheels=[];
  car.add(body);
  const paint=new T.MeshPhysicalMaterial({color,metalness:.24,roughness:.31,clearcoat:.86});
  shell(body,paint,[[-2.25,.44,.84,.76,.66],[-2.06,.28,.93,.94,.8],[-1.43,.27,1.01,.99,.82],[-.8,.26,1.02,.9,.79],[.7,.26,.97,.89,.76],[1.45,.27,.89,.98,.81],[2.08,.33,.72,.9,.76],[2.22,.43,.65,.77,.65]]);
  shell(body,glass,[[-1.57,.94,1.03,.69,.58],[-.73,.98,1.49,.75,.54],[-.48,.98,1.57,.75,.56],[.16,.95,1.52,.73,.53],[.91,.91,.98,.71,.57]]);
  shell(body,paint,[[-.74,1.43,1.49,.58,.54],[-.46,1.51,1.59,.58,.53],[.13,1.47,1.55,.57,.52],[.31,1.39,1.43,.55,.50]]);
  box(body,trim,[.23,.27,1.48],[-2.13,.49,0],.07);
  box(body,trim,[.25,.14,1.55],[2.12,.42,0]);
  box(body,trim,[.34,.075,1.96],[-1.99,1.26,0]);
  for(const side of [-1,1]) {
    box(body,trim,[.12,.32,.07],[-1.94,1.09,side*.57]);
    box(body,trim,[1.59,.08,.12],[0,.31,side*.84]);
    box(body,paint,[.23,.11,.23],[.52,1.03,side*.83]);
    box(body,red,[.075,.075,.45],[-2.23,.75,side*.51]);
    box(body,white,[.082,.061,.37],[2.13,.64,side*.55]);
    box(body,trim,[.60,.025,.14],[1.31,.91,side*.25]).rotation.z=-.105;
    part(body,new T.TorusGeometry(.094,.027,8,18),alloy,-2.24,.45,side*.52).rotation.y=Math.PI/2;
    for(const x of [-1.43,1.43]) {
      const steering=new T.Group();
      steering.position.set(x,.43,side*.94);
      car.add(steering);
      const spin=new T.Group();
      steering.add(spin);
      part(spin,new T.CylinderGeometry(.43,.43,.31,24),rubber).rotation.x=Math.PI/2;
      part(spin,new T.RingGeometry(.275,.33,24),alloy,0,0,side*.157).rotation.y=side<0?Math.PI:0;
      for(let i=0;i<6;i++) {
        const angle=i*Math.PI/3;
        box(spin,alloy,[.27,.045,.023],[.15*Math.cos(angle),.15*Math.sin(angle),side*.157],.01).rotation.z=angle;
      }
      wheels.push({steering,spin,front:x>0});
    }
  }
  return {car, animateWheels(angle,distance) {
    for(const wheel of wheels) {
      if(wheel.front) wheel.steering.rotation.y=-angle;
      wheel.spin.rotation.z-=distance/.43;
    }
  }};
}
