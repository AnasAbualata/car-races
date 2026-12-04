import * as T from 'three';

export const skidLifetime = 3;

export function createSkidMarks(scene) {
  const limit = 1800;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 32;
  const ctx = canvas.getContext('2d');
  const ink = ctx.createLinearGradient(0, 0, 0, canvas.height);
  ink.addColorStop(0, '#000');
  ink.addColorStop(.24, '#ddd');
  ink.addColorStop(.76, '#ddd');
  ink.addColorStop(1, '#000');
  ctx.fillStyle = ink;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const material = new T.MeshBasicMaterial({
    color: 0x080911, alphaMap: new T.CanvasTexture(canvas), transparent: true,
    depthWrite: false, opacity: .82,
  });
  const times = new T.InstancedBufferAttribute(new Float32Array(limit), 1);
  times.setUsage(T.DynamicDrawUsage);
  const clock = {value: 0};
  const geometry = new T.PlaneGeometry();
  geometry.setAttribute('skidBorn', times);
  material.onBeforeCompile = shader => {
    shader.uniforms.skidNow = clock;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float skidBorn;\nvarying float vSkidBorn;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkidBorn = skidBorn;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float skidNow;\nvarying float vSkidBorn;')
      .replace('#include <alphamap_fragment>', `
        #include <alphamap_fragment>
        float skidAge = skidNow - vSkidBorn;
        if (skidAge >= ${skidLifetime.toFixed(1)}) discard;
        diffuseColor.a *= 1.0 - smoothstep(1.0, ${skidLifetime.toFixed(1)}, skidAge);
      `);
  };
  const mesh = new T.InstancedMesh(geometry, material, limit);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(mesh);

  const pose = new T.Object3D();
  let previous = null;
  let cursor = 0;
  let latest = -Infinity;
  function advance(time) {
    clock.value = time;
    if (time - latest >= skidLifetime) {
      mesh.count = 0;
      cursor = 0;
    }
  }
  function update(car, braking, time) {
    if (!braking) {
      previous = null;
      return;
    }

    const forwardX = Math.cos(car.yaw);
    const forwardZ = -Math.sin(car.yaw);
    const contacts = [-.94, .94].map(side => ({
      x: car.x - forwardX * 1.43 - forwardZ * side,
      z: car.z - forwardZ * 1.43 + forwardX * side,
    }));
    if (previous && Math.hypot(contacts[0].x-previous[0].x, contacts[0].z-previous[0].z) < .26) return;
    if (previous) {
      contacts.forEach(({x,z}, i) => {
        const old = previous[i];
        const dx = x - old.x;
        const dz = z - old.z;
        pose.position.set((x + old.x) / 2, .023, (z + old.z) / 2);
        pose.rotation.set(-Math.PI / 2, 0, Math.atan2(-dz, dx));
        pose.scale.set(Math.hypot(dx,dz) + .01, .27, 1);
        pose.updateMatrix();
        mesh.setMatrixAt(cursor, pose.matrix);
        times.setX(cursor, time);
        latest = time;
        cursor = (cursor + 1) % limit;
        mesh.count = Math.min(mesh.count + 1, limit);
      });
      mesh.instanceMatrix.needsUpdate = true;
      times.needsUpdate = true;
    }
    previous = contacts;
  }
  function reset() {
    previous = null;
    cursor = 0;
    latest = -Infinity;
    mesh.count = 0;
  }
  return { update, advance, reset };
}
