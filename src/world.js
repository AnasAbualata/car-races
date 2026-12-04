import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ovalPoints, ovalSurface } from './indy-route.js';
import { ovalEdges } from './indy-edges.js';

export const curve = new T.CatmullRomCurve3(ovalPoints.map(([x, z]) =>
  new T.Vector3((x - 550) * 1800 / 1100, 0, (z - 550) * 1800 / 1100)), true);
curve.arcLengthDivisions = 4000;
export const length = curve.getLength();
export const halfWidth = 6.5;

function loopFraction(distance) {
  const turns = distance / length;
  return turns - Math.floor(turns);
}

export function roadEdges(distance) {
  const sample = loopFraction(distance) * ovalEdges.length;
  const index = Math.floor(sample);
  const a = ovalEdges[index];
  const b = ovalEdges[(index + 1) % ovalEdges.length];
  return {
    left: T.MathUtils.lerp(a[0], b[0], sample - index),
    right: T.MathUtils.lerp(a[1], b[1], sample - index),
  };
}

export function roadHeight(distance, lane = 0) {
  const sample = loopFraction(distance) * ovalSurface.length;
  const index = Math.floor(sample);
  const a = ovalSurface[index];
  const b = ovalSurface[(index + 1) % ovalSurface.length];
  const fraction = sample - index;
  const edge = lane < 0 ? 0 : 2;
  const center = T.MathUtils.lerp(a[1], b[1], fraction);
  const side = T.MathUtils.lerp(a[edge], b[edge], fraction);
  return T.MathUtils.lerp(center, side, Math.abs(lane) / 5);
}

export function frame(distance, lane = 0) {
  const fraction = loopFraction(distance);
  const p = curve.getPointAt(fraction);
  const tangent = curve.getTangentAt(fraction);
  p.x -= tangent.z * lane;
  p.z += tangent.x * lane;
  p.y = roadHeight(distance, lane);
  return {p, yaw: -Math.atan2(tangent.z, tangent.x)};
}

const railCount = Math.ceil(length / 4);
export const railSpacing = length / railCount;
export const trackRails = [-1,1].map(side => {
  const points = Array.from({length: railCount}, (_, i) => {
    const distance = i * railSpacing;
    const edge = roadEdges(distance);
    return frame(distance, side * (side < 0 ? edge.left : edge.right)).p;
  });
  return points.map((a,i) => {
    const b = points[(i + 1) % railCount];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const span = Math.hypot(dx,dz);
    return {a,b, nx: side * dz / span, nz: -side * dx / span};
  });
});

export function surfaceUnderCar(car, x, z, roadYaw = frame(car.d).yaw) {
  const angle = car.yaw - roadYaw;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return roadHeight(car.d + x * c + z * s, car.lane - x * s + z * c);
}

export async function world(scene, maxAnisotropy = 4) {
  scene.background = new T.Color(0xa3bcda);
  scene.fog = new T.FogExp2(0xc1cad9, .00075);
  scene.add(new T.HemisphereLight(0xe5f3ff, 0xa39a88, 1.9));
  const sunlight = new T.DirectionalLight(0xffeed9, 1.45);
  sunlight.position.set(-175, 390, 240);
  scene.add(sunlight);

  const url = import.meta.env.BASE_URL + 'tracks/indianapolis/scene.gltf';
  const {scene: venue} = await new GLTFLoader().loadAsync(url);
  venue.name = 'Indianapolis Motor Speedway';
  venue.traverse(object => {
    if (object.isMesh && object.material.map) {
      object.material.map.anisotropy = Math.min(maxAnisotropy, 8);
    }
  });
  scene.add(venue);
  showTrackEdges(scene);
  startLine(scene, maxAnisotropy);
}

function showTrackEdges(scene) {
  const materials = [
    new T.MeshStandardMaterial({color:0xa7adb7,roughness:.8,side:T.DoubleSide}),
    new T.MeshBasicMaterial({color:0xffd073,side:T.DoubleSide}),
    new T.MeshBasicMaterial({color:0xf5f1df,side:T.DoubleSide}),
  ];
  const build = [[],[],[]];
  function moved(point, rail, inset, height) {
    return new T.Vector3(point.x + rail.nx * inset, point.y + height, point.z + rail.nz * inset);
  }
  function quad(buffer, a, b, c, d) {
    for (const p of [a,b,c,b,d,c]) buffer.push(p.x,p.y,p.z);
  }
  for (const rails of trackRails) {
    for (const rail of rails) {
      const {a,b} = rail;
      quad(build[0],moved(a,rail,0,-.22),moved(a,rail,0,.92),
        moved(b,rail,0,-.22),moved(b,rail,0,.92));
      quad(build[1],moved(a,rail,0,.92),moved(a,rail,-.23,.92),
        moved(b,rail,0,.92),moved(b,rail,-.23,.92));
      quad(build[1],moved(a,rail,0,.78),moved(a,rail,0,.92),
        moved(b,rail,0,.78),moved(b,rail,0,.92));
      quad(build[2],moved(a,rail,.42,.09),moved(a,rail,.23,.09),
        moved(b,rail,.42,.09),moved(b,rail,.23,.09));
    }
  }
  build.forEach((vertices,i) => {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geometry.computeVertexNormals();
    scene.add(new T.Mesh(geometry,materials[i]));
  });
}

function startLine(scene, maxAnisotropy) {
  const tile = .45;
  const count = 28;
  const geometry = new T.PlaneGeometry(tile, tile);
  const tiles = new T.InstancedMesh(geometry, new T.MeshBasicMaterial(), count * 2);
  const marker = new T.Object3D();
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < count; col++) {
      const distance = (row - .5) * tile;
      const lane = (col - (count - 1) / 2) * tile;
      const {p, yaw} = frame(distance, lane);
      marker.position.copy(p);
      marker.position.y += .045;
      marker.rotation.set(-Math.PI / 2, yaw, 0, 'YXZ');
      marker.updateMatrix();
      const index = row * count + col;
      tiles.setMatrixAt(index, marker.matrix);
      tiles.setColorAt(index, new T.Color((row + col) % 2 ? 0xe8e5de : 0x1b1c23));
    }
  }
  scene.add(tiles);

  const {p, yaw} = frame(8);
  const portal = new T.Group();
  portal.position.copy(p);
  portal.rotation.y = yaw;
  const steel = new T.MeshStandardMaterial({color: 0x29354a, metalness: .38, roughness: .5});
  const block = (w, h, d, x, y, z) => {
    const part = new T.Mesh(new T.BoxGeometry(w,h,d), steel);
    part.position.set(x,y,z);
    portal.add(part);
    return part;
  };
  for (const side of [-1, 1]) {
    const z = side * (halfWidth + .85);
    block(.6,6.25,.43,0,3,z);
    block(1.12,.38,.86,0,.15,z);
  }
  block(.62,.46,halfWidth * 2 + 2,0,6.25,0);
  block(.6,1.45,12.1,0,5.65,0);
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0c1527';
  ctx.fillRect(0,0,2048,256);
  ctx.strokeStyle = '#65ffde';
  ctx.lineWidth = 8;
  ctx.strokeRect(13,13,2022,230);
  ctx.fillStyle = '#fff9eb';
  ctx.font = '900 145px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('START | FINISH',1024,135);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = Math.min(maxAnisotropy, 8);
  for (const side of [-1, 1]) {
    const panel = new T.Mesh(new T.PlaneGeometry(12,1.40),new T.MeshBasicMaterial({map:texture}));
    panel.position.set(side * .31,5.65,0);
    panel.rotation.y = side * Math.PI / 2;
    portal.add(panel);
  }
  scene.add(portal);
}
