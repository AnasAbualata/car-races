import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const cars = [
  { folder: 'concept037', rotation: -Math.PI / 2, metersPerUnit: 1 },
  { folder: 'concept038', rotation: Math.PI / 2, metersPerUnit: .01 },
  { folder: 'golden', rotation: Math.PI / 2, metersPerUnit: 1 },
];

export async function installLocalCars(drivers, renderer) {
  const base = import.meta.env.BASE_URL + 'local-cars/';
  const manifest = await fetch(base + 'manifest.json');
  if (!manifest.ok || !manifest.headers.get('content-type')?.includes('json')) return;
  const {models} = await manifest.json();
  if (!Array.isArray(models) || !cars.some(({folder}) => models.includes(folder))) return;
  const environment = new RoomEnvironment();
  const generator = new T.PMREMGenerator(renderer);
  const reflection = generator.fromScene(environment).texture;
  environment.dispose();
  generator.dispose();

  const loader = new GLTFLoader();
  const results = await Promise.allSettled(cars.map(({folder}) => models.includes(folder) ? loader.loadAsync(base + folder + '/scene.gltf') : null));
  results.forEach((result, index) => {
    if (result.status !== 'fulfilled') {
      console.warn('Could not load the local car', cars[index].folder, result.reason);
      return;
    }
    if (!result.value) return;
    const {model, dimensions} = fitCar(result.value.scene, cars[index]);
    const wheels = prepareWheels(model);
    model.traverse(object => {
      if (!object.isMesh) return;
      const material = object.material;
      if (!material.isMeshStandardMaterial) return;
      if (material.name.startsWith('edge_color')) {
        object.visible = false;
        return;
      }
      material.envMap = reflection;
      material.envMapIntensity = .44;
      if (index === 0 && material.name.startsWith('body_color')) {
        material.color.set(0x171a22);
        material.roughness = Math.min(.38, material.roughness);
      }
    });

    const driver = drivers[index];
    for (const child of driver.originalCarParts) driver.car.remove(child);
    driver.car.add(model);
    driver.halfLength = dimensions.x / 2;
    driver.halfWidth = dimensions.z / 2;
    const front = wheels.find(wheel => wheel.center.x > 0);
    const rear = wheels.find(wheel => wheel.center.x < 0);
    driver.wheelbase = front && rear ? front.center.x - rear.center.x : dimensions.x * .63;
    driver.rearAxleX = rear?.center.x ?? -driver.wheelbase / 2;
    driver.rearTrackHalf = rear ? Math.abs(rear.center.z) : dimensions.z * .42;
    driver.fire.setMount(driver.halfLength, driver.halfWidth, dimensions.y);
    driver.animateWheels = (angle, distance) => {
      for (const { pivot, spinner, center, radius } of wheels) {
        if (center.x > 0) pivot.rotation.y = -angle;
        spinner.rotation.z -= distance / radius;
      }
    };
  });
}

function fitCar(source, {rotation, metersPerUnit}) {
  const model = new T.Group();
  model.add(source);
  source.rotation.y = rotation;
  const bounds = new T.Box3().setFromObject(source, true);
  const scale = metersPerUnit;
  const center = bounds.getCenter(new T.Vector3());
  source.scale.multiplyScalar(scale);
  source.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
  model.updateMatrixWorld(true);
  return {model, dimensions: bounds.getSize(new T.Vector3()).multiplyScalar(scale)};
}

function prepareWheels(model) {
  const corners = new Map();
  model.traverse(object => {
    if (!object.isMesh || !/rubber.*tires|tireProtector|(^|_)rim(s|1)|inner_rim/i.test(object.material.name)) return;
    const bounds = new T.Box3().setFromObject(object, true);
    const size = bounds.getSize(new T.Vector3());
    if (size.x > 1.2 || size.z > .8) return;
    const center = bounds.getCenter(new T.Vector3());
    const key = (center.x > 0 ? 'front' : 'rear') + (center.z > 0 ? '-right' : '-left');
    if (!corners.has(key)) corners.set(key, {bounds: new T.Box3(), meshes: []});
    const corner = corners.get(key);
    corner.meshes.push(object);
    corner.bounds.union(bounds);
  });

  return [...corners.values()].map(({bounds, meshes}) => {
    const center = bounds.getCenter(new T.Vector3());
    const radius = Math.max(.2, (bounds.max.y - bounds.min.y) / 2);
    const pivot = new T.Group();
    const spinner = new T.Group();
    pivot.position.copy(center);
    pivot.add(spinner);
    model.add(pivot);
    for (const mesh of meshes) spinner.attach(mesh);
    return {pivot, spinner, center, radius};
  });
}

