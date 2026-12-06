import { frame, length, railSpacing, trackRails } from './world.js';

export const lapCount = 1;
export const raceDistance = length * lapCount;

const divisions = Math.ceil(length);
const spacing = length / divisions;
const center = Array.from({length: divisions}, (_, i) => frame(i * spacing).p);
const wrap = index => (index % divisions + divisions) % divisions;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

function project(x, z, previousDistance) {
  const previous = Math.floor(previousDistance / spacing);
  let best;
  // Search around the last segment to keep progress continuous through the start line.
  for (let index = previous - 7; index <= previous + 7; index++) {
    const a = center[wrap(index)];
    const b = center[wrap(index + 1)];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const along = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
    const offsetX = x - a.x - along * dx;
    const offsetZ = z - a.z - along * dz;
    const error = offsetX * offsetX + offsetZ * offsetZ;
    if (!best || error < best.error) {
      const span = Math.hypot(dx, dz);
      best = {error, d: (index + along) * spacing, lane: (dx * offsetZ - dz * offsetX) / span};
    }
  }
  return best;
}

function touchingRail(rail, x, z, fx, fz, halfLength, halfWidth) {
  const ax = rail.a.x - x, az = rail.a.z - z;
  const bx = rail.b.x - x, bz = rail.b.z - z;
  const aLong = ax * fx + az * fz;
  const bLong = bx * fx + bz * fz;
  if (Math.min(aLong,bLong) > halfLength || Math.max(aLong,bLong) < -halfLength) return 0;

  const aSide = -ax * fz + az * fx;
  const bSide = -bx * fz + bz * fx;
  if (Math.min(aSide,bSide) > halfWidth || Math.max(aSide,bSide) < -halfWidth) return 0;

  const margin = halfLength * Math.abs(rail.nx * fx + rail.nz * fz)
    + halfWidth * Math.abs(-rail.nx * fz + rail.nz * fx);
  const inward = -(ax * rail.nx + az * rail.nz);
  if (inward < -margin || inward >= margin) return 0;
  return margin - inward;
}

function roadPose(car, x, z) {
  const next = project(x, z, car.d);
  const cell = Math.floor(next.d / railSpacing);
  const size = trackRails[0].length;
  const halfLength = car.halfLength ?? 2.24;
  const halfWidth = car.halfWidth ?? 1.12;
  const fx = Math.cos(car.yaw);
  const fz = -Math.sin(car.yaw);
  let wall = null;

  // Read the same segments used to draw the barriers, including their ends.
  for (const rails of trackRails) {
    for (let i = cell - 2; i <= cell + 2; i++) {
      const rail = rails[(i % size + size) % size];
      const depth = touchingRail(rail, x, z, fx, fz, halfLength, halfWidth);
      if (depth > 0 && (!wall || depth > wall.depth)) wall = {nx:rail.nx,nz:rail.nz,depth};
    }
  }
  if (!wall) return {x,z,d:next.d,lane:next.lane,wall};
  x += wall.nx * (wall.depth + .01);
  z += wall.nz * (wall.depth + .01);
  const corrected = project(x,z,next.d);
  return {x,z,d:corrected.d,lane:corrected.lane,wall};
}

export function drive(car, input, dt, braking = false) {
  const driftGrip = braking ? clamp((car.v - 5) / 11, 0, 1) : 0;
  const turnLimit = .58 / (1 + Math.abs(car.v) * .095);
  car.steer += (input * turnLimit - car.steer) * (1 - Math.exp(-11 * dt));
  const yawRate = -car.v * Math.tan(car.steer) / (car.wheelbase ?? 2.85);
  car.yaw += yawRate * (1 + driftGrip * .16) * dt;
  const targetSlip = clamp(-yawRate * driftGrip * .26, -.46, .46);
  const slipRate = driftGrip > 0 ? 5 : 8;
  car.slip = targetSlip + ((car.slip ?? 0) - targetSlip) * Math.exp(-slipRate * dt);
  const distance = car.v * dt;
  const travelYaw = car.yaw + car.slip;
  const forwardX = Math.cos(travelYaw);
  const forwardZ = -Math.sin(travelYaw);
  const x = car.x + forwardX * distance + (car.reboundX ?? 0) * dt;
  const z = car.z + forwardZ * distance + (car.reboundZ ?? 0) * dt;
  const next = roadPose(car, x, z);
  Object.assign(car, next);
  const decay = Math.exp(-6 * dt);
  car.reboundX = (car.reboundX ?? 0) * decay;
  car.reboundZ = (car.reboundZ ?? 0) * decay;
  if (!next.wall) return distance;

  const {nx:normalX,nz:normalZ} = next.wall;
  const impact = Math.max(0, -(forwardX * normalX + forwardZ * normalZ) * car.v);
  if (impact > 1.3) {
    const kick = clamp(impact * .43, 0, 7.5);
    car.reboundX = normalX * kick;
    car.reboundZ = normalZ * kick;
    car.slip *= .35;
    car.v *= 1 - .94 * Math.min(1, impact / Math.abs(car.v));
  }
  return car.v * dt;
}

function carContact(a, b) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const reach = car => Math.hypot(car.halfLength ?? 2.24, car.halfWidth ?? 1.10);
  if (dx * dx + dz * dz > (reach(a) + reach(b)) ** 2) return null;

  const axesA = [{x: Math.cos(a.yaw), z: -Math.sin(a.yaw)}, {x: Math.sin(a.yaw), z: Math.cos(a.yaw)}];
  const axesB = [{x: Math.cos(b.yaw), z: -Math.sin(b.yaw)}, {x: Math.sin(b.yaw), z: Math.cos(b.yaw)}];
  const radius = (axis, axes, car) => (car.halfLength ?? 2.24) * Math.abs(axis.x * axes[0].x + axis.z * axes[0].z)
    + (car.halfWidth ?? 1.10) * Math.abs(axis.x * axes[1].x + axis.z * axes[1].z);

  let contact = null;
  for (const axis of [...axesA, ...axesB]) {
    const offset = dx * axis.x + dz * axis.z;
    const depth = radius(axis, axesA, a) + radius(axis, axesB, b) - Math.abs(offset);
    if (depth <= 0) return null;
    if (!contact || depth < contact.depth) {
      const sign = offset < 0 ? -1 : 1;
      contact = { depth, x: axis.x * sign, z: axis.z * sign };
    }
  }
  return contact;
}

export function resolveCarContacts(drivers) {
  // Revisit contacts because separating one pair can move a car into the next pair.
  for (let pass = 0; pass < 4; pass++) {
    for (let i = 0; i < drivers.length - 1; i++) {
      const a = drivers[i];
      for (let j = i + 1; j < drivers.length; j++) {
        const b = drivers[j];
        if (a.finish && b.finish) continue;
        const contact = carContact(a, b);
        if (!contact) continue;

        const { x, z, depth } = contact;
        const share = a.finish || b.finish ? 1 : .5;
        const amount = (depth + .012) * share;
        const alongA = Math.cos(a.yaw) * x - Math.sin(a.yaw) * z;
        const alongB = Math.cos(b.yaw) * x - Math.sin(b.yaw) * z;
        const closing = (a.finish ? 0 : a.v * alongA) - (b.finish ? 0 : b.v * alongB);
        const impulse = Math.max(0, closing) * .62 * share;
        const poseA = a.finish ? null : roadPose(a, a.x - x * amount, a.z - z * amount);
        const poseB = b.finish ? null : roadPose(b, b.x + x * amount, b.z + z * amount);
        // If a barrier blocks one car, apply the remaining separation to the other.
        if (poseA?.wall && poseB && !poseB.wall) {
          const extra = Math.max(0, amount - ((a.x - poseA.x) * x + (a.z - poseA.z) * z));
          Object.assign(poseB, roadPose(b, poseB.x + x * extra, poseB.z + z * extra));
        } else if (poseB?.wall && poseA && !poseA.wall) {
          const extra = Math.max(0, amount - ((poseB.x - b.x) * x + (poseB.z - b.z) * z));
          Object.assign(poseA, roadPose(a, poseA.x - x * extra, poseA.z - z * extra));
        }
        if (poseA) {
          Object.assign(a, poseA);
          a.v -= impulse * alongA;
        }
        if (poseB) {
          Object.assign(b, poseB);
          b.v += impulse * alongB;
        }
      }
    }
  }
}

const rivalPace = {
  easy: { cruise: 28, boost: 39 },
  normal: { cruise: 37, boost: 49 },
  hard: { cruise: 44, boost: 55 },
};

export function rivalTargetSpeed(car, rivalIndex, difficulty) {
  const pace = rivalPace[difficulty];
  if (car.slow) return 10;
  if (car.boost) return pace.boost;
  return pace.cruise + rivalIndex * 2 + Math.sin(car.d * .09 + rivalIndex) * 3;
}

export function playerSpeed(car, { forward, reverse, boost, brake, steering = false }, dt) {
  const direction = Number(forward) - Number(reverse);
  const forwardLimit = car.slow ? 10 : car.boost ? 66 : boost ? 58 : 50;
  const target = direction < 0 ? -7 : direction * forwardLimit;
  const changingDirection = Math.sign(car.v) === -direction && Math.abs(car.v) > .15;
  const slowing = brake || changingDirection;
  const speed = slowing ? 0 : target;
  let rate = changingDirection ? 2.4 : direction ? .77 : .39;
  if (brake) {
    const fast = clamp((Math.abs(car.v) - 2.5) / 4, 0, 1);
    const drifting = steering && car.v > 5;
    rate = 2.4 + ((drifting ? .54 : .9) - 2.4) * fast;
  }
  const next = car.v + (speed - car.v) * (1 - Math.exp(-rate * dt));
  return speed === 0 && Math.abs(next) < .08 ? 0 : next;
}

export function currentLap(distance) {
  return clamp(Math.floor(Math.max(0, distance) / length) + 1, 1, lapCount);
}

export function placement(drivers, driver) {
  return 1 + drivers.filter(rival => rival !== driver && (
    rival.finish ? !driver.finish || rival.finish < driver.finish :
      !driver.finish && rival.d > driver.d
  )).length;
}




