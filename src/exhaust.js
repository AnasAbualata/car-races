import * as THREE from 'three';

function fireTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(32, 32, 1, 32, 32, 31);
  gradient.addColorStop(0, '#fffbe1');
  gradient.addColorStop(0.22, '#ffdc63');
  gradient.addColorStop(0.54, 'rgba(255,105,12,.88)');
  gradient.addColorStop(0.8, 'rgba(235,38,4,.32)');
  gradient.addColorStop(1, 'rgba(235,38,4,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function flameLevel(previous, requested, dt) {
  const rate = requested > previous ? 6 : 4.5;
  return THREE.MathUtils.damp(previous, requested, rate, dt);
}

export function createExhaust(parent) {
  const group = new THREE.Group();
  group.position.set(-2.33, 0.45, 0);
  parent.add(group);

  const texture = fireTexture();
  const light = new THREE.PointLight(0xff6416, 0, 3, 2);
  light.position.x = -0.48;
  group.add(light);

  const particles = [];
  for (const side of [-1, 1]) {
    for (let index = 0; index < 18; index++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthWrite: false, toneMapped: false }));
      sprite.visible = false;
      group.add(sprite);
      particles.push({ sprite, side, phase: index / 18, rate: 2.9 + Math.random() * 1.6, drift: Math.random() - 0.5 });
    }
  }

  function render(time, intensity) {
    group.visible = intensity > 0.002;
    if (!group.visible) return;

    light.intensity = intensity ** 1.6 * (7 + Math.sin(time * 36) * 1.2);
    for (const { sprite, side, phase, rate, drift } of particles) {
      const age = (phase + time * rate) % 1;
      const distance = age * (.10 + intensity * 1.55);
      const width = (.07 + .26 * Math.sin(age * Math.PI) * intensity) * (1 - age * .50);
      sprite.visible = true;
      sprite.position.set(-distance, age ** 2 * (0.21 + drift * 0.12), side * 0.52 + drift * age * 0.43);
      sprite.scale.set(width * (1.12 + intensity * 0.68), width, 1);
      sprite.material.opacity = intensity ** 1.45 * (1 - age) ** .82 * (.76 + .19 * Math.sin(time * 25 + phase * 17));
      sprite.material.rotation = side * drift;
    }
  }
  render.setMount = (halfLength, halfWidth, height) => {
    group.position.set(-halfLength - .045, height * .25, 0);
    group.scale.z = halfWidth / 1.10;
  };
  return render;
}
