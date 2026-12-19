import * as THREE from 'three';

const SURFACE_GRIP = {
  cobble: 1.0,
  dirt: 0.90,
  mud: 0.72,
  puddle: 0.64
};

const SURFACE_DRAG = {
  cobble: 0.0,
  dirt: 0.05,
  mud: 0.16,
  puddle: 0.24
};

/**
 * Arcade-fake rally car controller with drift-friendly lateral slip,
 * mud surface grip/spray, crest-jump vertical momentum, and simultaneous
 * Keyboard + PlayStation DualShock 4 / DualSense (Gamepad API) input.
 */
export class RallyCar {
  constructor(scene, model, stage) {
    this.scene = scene;
    this.stage = stage;

    // Root moves in world space; model sits inside bodyPivot for pitch/roll/bounce
    this.group = new THREE.Group();
    this.bodyPivot = new THREE.Group();
    this.modelPivot = new THREE.Group();
    // Fallback rally car front is -Z; rotate PI so local +Z is forward along yaw
    this.modelPivot.rotation.y = Math.PI;
    this.modelPivot.add(model);
    this.bodyPivot.add(this.modelPivot);
    this.group.add(this.bodyPivot);
    this.scene.add(this.group);

    this.wheels = model.userData?.wheels || null;
    this.wheelSpin = 0;

    // Physics state
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.vy = 0;
    this.grounded = true;
    this.bounceY = 0;
    this.bounceVel = 0;
    this.roll = 0;
    this.pitch = 0;
    this.lastRoadY = 0;
    this.lastS = stage.startS;
    this.surface = 'cobble';
    this.speed = 0; // signed forward speed (m/s)
    this.slip = 0;  // lateral slip speed (m/s)
    this.currentSteer = 0;
    this.particleAccum = 0;

    // Keyboard state
    this.keys = new Set();
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);

    // Edge-triggered action queues
    this.pendingRestart = false;
    this.pendingWeather = false;
    this.prevPad = { options: false, cross: false, triangle: false };

    this.reset();
  }

  _onKeyDown = (e) => {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }
    if (!e.repeat) {
      if (code === 'KeyR') this.pendingRestart = true;
      if (code === 'KeyT') this.pendingWeather = true;
    }
    this.keys.add(code);
  };

  _onKeyUp = (e) => {
    this.keys.delete(e.code);
  };

  reset() {
    const start = this.stage.sampleAtS(this.stage.startS);
    this.pos.copy(start.pos);
    this.pos.y += 0.06;
    this.vel.set(0, 0, 0);
    this.yaw = Math.atan2(start.tangent.x, start.tangent.z);
    this.vy = 0;
    this.grounded = true;
    this.bounceY = 0;
    this.bounceVel = 0;
    this.roll = 0;
    this.pitch = 0;
    this.lastRoadY = start.pos.y;
    this.lastS = this.stage.startS;
    this.surface = start.surface;
    this.speed = 0;
    this.slip = 0;
    this.currentSteer = 0;
    this.particleAccum = 0;

    this.group.position.copy(this.pos);
    this.group.rotation.set(0, this.yaw, 0);
    this.bodyPivot.position.set(0, 0, 0);
    this.bodyPivot.rotation.set(0, 0, 0);
  }

  readInput(finished) {
    // Keyboard axes
    let kbThrottle = (this.keys.has('KeyW') || this.keys.has('ArrowUp')) ? 1 : 0;
    let kbBrake = (this.keys.has('KeyS') || this.keys.has('ArrowDown')) ? 1 : 0;
    let kbSteer = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kbSteer += 1;  // left = +yaw
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kbSteer -= 1; // right = -yaw

    // PlayStation Controller (standard mapping via Gamepad API)
    let gpThrottle = 0;
    let gpBrake = 0;
    let gpSteer = 0;

    let optionsNow = false;
    let crossNow = false;
    let triangleNow = false;

    const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (let i = 0; i < gamepads.length; i++) {
      const gp = gamepads[i];
      if (!gp || !gp.connected) continue;

      const rawX = gp.axes[0] ?? 0;
      const deadzone = 0.15;
      if (Math.abs(rawX) > deadzone) {
        const mag = (Math.abs(rawX) - deadzone) / (1 - deadzone);
        // Pushing stick left (negative rawX) turns left (+yaw)
        gpSteer = -Math.sign(rawX) * Math.min(1, mag);
      }

      gpThrottle = Math.max(gpThrottle, gp.buttons[7]?.value ?? 0); // R2 analog throttle
      gpBrake = Math.max(gpBrake, gp.buttons[6]?.value ?? 0);       // L2 analog brake/reverse

      optionsNow = optionsNow || !!(gp.buttons[9]?.pressed);        // Options
      crossNow = crossNow || !!(gp.buttons[0]?.pressed);            // Cross
      triangleNow = triangleNow || !!(gp.buttons[3]?.pressed);      // Triangle
    }

    // Edge-triggered actions
    let restartPressed = this.pendingRestart;
    let weatherPressed = this.pendingWeather;
    this.pendingRestart = false;
    this.pendingWeather = false;

    if (optionsNow && !this.prevPad.options) restartPressed = true;
    if (finished && crossNow && !this.prevPad.cross) restartPressed = true;
    if (triangleNow && !this.prevPad.triangle) weatherPressed = true;

    this.prevPad.options = optionsNow;
    this.prevPad.cross = crossNow;
    this.prevPad.triangle = triangleNow;

    const throttle = Math.max(kbThrottle, gpThrottle);
    const brake = Math.max(kbBrake, gpBrake);
    const steer = Math.abs(gpSteer) > 0.01 ? gpSteer : kbSteer;

    return { throttle, brake, steer, restartPressed, weatherPressed };
  }

  update(dt, input, weatherPreset, particles) {
    const { throttle, brake, steer } = input;
    const prevGroundY = this.lastRoadY;

    // Query road under car
    const road = this.stage.queryNearest(this.pos.x, this.pos.z, this.lastS);
    this.lastS = road.s;
    this.surface = road.surface;
    const groundY = road.pos.y + 0.06;

    // Combined grip (surface * weather preset: rainy = flat 15% reduction)
    const grip = (SURFACE_GRIP[this.surface] ?? 0.9) * weatherPreset.gripMultiplier;
    const surfDrag = SURFACE_DRAG[this.surface] ?? 0;

    // Forward & right unit vectors from current yaw
    const fwdX = Math.sin(this.yaw);
    const fwdZ = Math.cos(this.yaw);
    const rgtX = -fwdZ;
    const rgtZ = fwdX;

    // Project horizontal velocity
    let vFwd = this.vel.x * fwdX + this.vel.z * fwdZ;
    let vLat = this.vel.x * rgtX + this.vel.z * rgtZ;

    // Smooth steering visual + yaw rate
    this.currentSteer = THREE.MathUtils.lerp(this.currentSteer, steer, Math.min(1, dt * 11));
    const speedFactor = THREE.MathUtils.clamp(Math.abs(vFwd) / 6.5, 0, 1);
    const highSpeedTame = THREE.MathUtils.lerp(1.0, 0.72, Math.min(1, Math.abs(vFwd) / 31));
    const dirSign = vFwd >= -0.4 ? 1 : -1;

    if (this.grounded) {
      const turnRate = 2.55 * highSpeedTame * (0.85 + 0.25 * (1 - grip));
      this.yaw += this.currentSteer * turnRate * speedFactor * dirSign * dt;

      // Acceleration / brake / reverse
      const maxSpeed = 31.5 * (1 - surfDrag * 0.42);
      const accel = 18.8;
      const brakePower = 26.0;

      if (throttle > 0.02) {
        const taper = 1 - Math.pow(Math.max(0, vFwd) / maxSpeed, 2.2) * 0.85;
        vFwd += accel * throttle * Math.max(0.15, taper) * dt;
      }
      if (brake > 0.02) {
        if (vFwd > 0.8) {
          vFwd -= brakePower * brake * dt;
        } else {
          vFwd = Math.max(-10.5, vFwd - 11.5 * brake * dt);
        }
      }

      // Gentle rolling resistance + surface mud drag
      const drag = 0.55 + surfDrag * 1.4;
      vFwd *= Math.max(0, 1 - drag * dt);
      vFwd = THREE.MathUtils.clamp(vFwd, -10.5, maxSpeed);

      // Gentle slope push for authentic uphill/downhill feel
      const slopeFwd = road.tangent.y * (fwdX * road.tangent.x + fwdZ * road.tangent.z);
      vFwd -= slopeFwd * 6.5 * dt;

      // Recompute basis after yaw update and damp lateral slip (drift-friendly!)
      const nFwdX = Math.sin(this.yaw);
      const nFwdZ = Math.cos(this.yaw);
      const nRgtX = -nFwdZ;
      const nRgtZ = nFwdX;

      // Induce subtle arcade tail-out slide when cornering briskly
      if (Math.abs(this.currentSteer) > 0.25 && vFwd > 11) {
        vLat += -this.currentSteer * vFwd * (1.15 - grip * 0.72) * 0.85 * dt;
      }

      const latDamp = 3.2 + grip * 5.2;
      vLat *= Math.max(0, 1 - latDamp * dt);

      this.vel.x = nFwdX * vFwd + nRgtX * vLat;
      this.vel.z = nFwdZ * vFwd + nRgtZ * vLat;
    } else {
      // Airborne: preserve horizontal momentum with slight air drag
      this.vel.x *= Math.max(0, 1 - 0.14 * dt);
      this.vel.z *= Math.max(0, 1 - 0.14 * dt);
    }

    // Advance horizontal position
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;

    // Soft barrier / shoulder containment so player never flies off world
    const afterRoad = this.stage.queryNearest(this.pos.x, this.pos.z, this.lastS);
    this.lastS = afterRoad.s;
    const maxLat = afterRoad.halfWidth + 1.55;
    if (Math.abs(afterRoad.lateral) > maxLat) {
      const sign = Math.sign(afterRoad.lateral);
      const overshoot = Math.abs(afterRoad.lateral) - maxLat;
      this.pos.x -= afterRoad.right.x * sign * overshoot;
      this.pos.z -= afterRoad.right.z * sign * overshoot;

      // Reflect outward velocity gently and scrub a touch of speed
      const vOut = this.vel.x * afterRoad.right.x + this.vel.z * afterRoad.right.z;
      if (vOut * sign > 0) {
        this.vel.x -= afterRoad.right.x * vOut * 1.25;
        this.vel.z -= afterRoad.right.z * vOut * 1.25;
        this.vel.x *= 0.86;
        this.vel.z *= 0.86;
        this.bounceVel -= 1.2;
      }
    }

    // Vertical crest jump physics ("the bounce")
    const newGroundY = afterRoad.pos.y + 0.06;
    const slopeRate = (newGroundY - prevGroundY) / Math.max(0.008, dt);

    if (this.grounded) {
      this.pos.y = newGroundY;
      // Launch if crest drops quickly beneath car at speed!
      if (this.vy > slopeRate + 2.8 && vFwd > 15) {
        this.grounded = false;
      } else {
        this.vy = Math.min(11.5, Math.max(-6, slopeRate));
      }
    } else {
      this.vy -= 21.5 * dt; // Arcade gravity
      this.pos.y += this.vy * dt;
      if (this.pos.y <= newGroundY) {
        const impact = Math.abs(this.vy);
        this.pos.y = newGroundY;
        this.vy = 0;
        this.grounded = true;
        // Landing spring bounce + puff burst
        this.bounceVel = -Math.min(2.6, impact * 0.24);
        if (impact > 4.2 && particles) {
          this._emitLandingBurst(particles, weatherPreset);
        }
      }
    }

    this.lastRoadY = newGroundY;
    this.speed = vFwd;
    this.slip = vLat;

    // Visual spring bounce decay
    this.bounceVel += (-this.bounceY * 62 - this.bounceVel * 9) * dt;
    this.bounceY += this.bounceVel * dt;

    // Visual chassis pitch & roll
    const roadPitch = -Math.asin(THREE.MathUtils.clamp(afterRoad.tangent.y * (fwdX * afterRoad.tangent.x + fwdZ * afterRoad.tangent.z), -0.45, 0.45));
    const airPitch = this.grounded ? 0 : THREE.MathUtils.clamp(-this.vy * 0.025, -0.28, 0.22);
    const accelPitch = (throttle - brake) * -0.042;
    const targetPitch = roadPitch + airPitch + accelPitch;
    const targetRoll = THREE.MathUtils.clamp(this.currentSteer * Math.min(1, Math.abs(vFwd) / 18) * 0.085 + vLat * 0.011, -0.14, 0.14);

    this.pitch = THREE.MathUtils.lerp(this.pitch, targetPitch, Math.min(1, dt * 8));
    this.roll = THREE.MathUtils.lerp(this.roll, targetRoll, Math.min(1, dt * 9));

    this.group.position.copy(this.pos);
    this.group.rotation.set(0, this.yaw, 0);
    this.bodyPivot.position.y = this.bounceY;
    this.bodyPivot.rotation.set(this.pitch, 0, this.roll);

    // Wheel spin & steering visual (modelPivot rotated PI, so -X rolls forward)
    this.wheelSpin += (this.speed / 0.36) * dt;
    if (this.wheels) {
      for (let i = 0; i < this.wheels.length; i++) {
        const w = this.wheels[i];
        if (!w) continue;
        if (w.front) w.pivot.rotation.y = this.currentSteer * 0.48;
        w.spin.rotation.x = -this.wheelSpin;
      }
    }

    // Rear tire particles (dust puffs on sunny dirt/cobble; brown mud spray on mud or rainy; splash in puddle)
    if (this.grounded && Math.abs(vFwd) > 3.5 && particles) {
      const rate = (Math.abs(vLat) > 2.2 || this.surface === 'puddle') ? 48 : 24;
      this.particleAccum += rate * dt;
      while (this.particleAccum >= 1) {
        this.particleAccum -= 1;
        this._emitRearTireParticle(particles, weatherPreset, fwdX, fwdZ, rgtX, rgtZ);
      }
    }

    return afterRoad;
  }

  _emitRearTireParticle(particles, weatherPreset, fwdX, fwdZ, rgtX, rgtZ) {
    const isRainy = weatherPreset.id === 'rainy';
    const isMud = this.surface === 'mud';
    const isPuddle = this.surface === 'puddle';

    let colorHex = 0xd6b588; // tan dust puff (Sunny)
    let scale = 0.72;
    let gravity = -0.8;
    let upSpeed = 1.4 + Math.random() * 1.2;

    if (isPuddle) {
      colorHex = Math.random() > 0.45 ? 0x6b4f35 : 0x7ca2b8; // splash burst!
      scale = 1.05;
      gravity = -9.5;
      upSpeed = 3.8 + Math.random() * 2.4;
    } else if (isRainy || isMud) {
      colorHex = Math.random() > 0.35 ? 0x5c3d22 : 0x432b16; // brown mud spray
      scale = 0.68;
      gravity = -7.5;
      upSpeed = 2.0 + Math.random() * 1.5;
    } else if (this.surface === 'cobble') {
      colorHex = 0xc7c2b6; // subtle light cobble dust
      scale = 0.5;
    }

    const side = Math.random() > 0.5 ? 0.92 : -0.92;
    const spawn = new THREE.Vector3(
      this.pos.x - fwdX * 1.55 + rgtX * side,
      this.pos.y + 0.25,
      this.pos.z - fwdZ * 1.55 + rgtZ * side
    );
    const vel = new THREE.Vector3(
      -fwdX * (2.5 + Math.random() * 2.5) + rgtX * (side * (Math.random() * 1.8)),
      upSpeed,
      -fwdZ * (2.5 + Math.random() * 2.5) + rgtZ * (side * (Math.random() * 1.8))
    );
    particles.emit(spawn, vel, colorHex, {
      scale: scale * (0.75 + Math.random() * 0.5),
      grow: isPuddle ? 1.4 : 1.9,
      life: isPuddle ? 0.48 : 0.52,
      gravity
    });
  }

  _emitLandingBurst(particles, weatherPreset) {
    const colorHex = (weatherPreset.id === 'rainy' || this.surface === 'mud') ? 0x5c3d22 : 0xd6b588;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const spawn = new THREE.Vector3(this.pos.x + Math.cos(a) * 1.1, this.pos.y + 0.2, this.pos.z + Math.sin(a) * 1.1);
      const vel = new THREE.Vector3(Math.cos(a) * 4.5, 1.8 + Math.random() * 1.4, Math.sin(a) * 4.5);
      particles.emit(spawn, vel, colorHex, { scale: 0.95, life: 0.55, gravity: -3.2 });
    }
  }
}
