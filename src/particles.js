import * as THREE from 'three';

/**
 * Pooled flat-shaded low-poly particles for tan dust puffs, brown mud spray,
 * and mud puddle splash bursts behind the rear tires.
 */
export class ParticleSystem {
  constructor(scene, maxParticles = 180) {
    this.max = maxParticles;
    this.geo = new THREE.DodecahedronGeometry(0.28, 0);
    this.mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      flatShading: true,
      roughness: 0.95,
      metalness: 0.0,
      transparent: true,
      opacity: 0.85
    });

    this.mesh = new THREE.InstancedMesh(this.geo, this.mat, maxParticles);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;

    const white = new THREE.Color(0xffffff);
    for (let i = 0; i < maxParticles; i++) {
      this.mesh.setColorAt(i, white);
    }
    this.scene = scene;
    this.scene.add(this.mesh);

    this.pool = [];
    for (let i = 0; i < maxParticles; i++) {
      this.pool.push({
        active: false,
        life: 0,
        maxLife: 1,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        scale: 1,
        grow: 1,
        gravity: 0
      });
    }
    this.cursor = 0;
    this.dummy = new THREE.Object3D();
    this.colorTmp = new THREE.Color();
  }

  emit(pos, vel, colorHex, opts = {}) {
    const idx = this.cursor;
    const p = this.pool[idx];
    this.cursor = (this.cursor + 1) % this.max;

    p.active = true;
    p.life = 0;
    p.maxLife = opts.life ?? 0.55;
    p.pos.copy(pos);
    p.vel.copy(vel);
    p.scale = opts.scale ?? 0.8;
    p.grow = opts.grow ?? 1.8;
    p.gravity = opts.gravity ?? -3.5;

    this.colorTmp.setHex(colorHex);
    this.mesh.setColorAt(idx, this.colorTmp);
    if (this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
    }
  }

  update(dt) {
    let anyChanged = false;
    for (let i = 0; i < this.max; i++) {
      const p = this.pool[i];
      if (!p.active) {
        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this.dummy.matrix);
        anyChanged = true;
        continue;
      }

      const t = p.life / p.maxLife;
      p.vel.y += p.gravity * dt;
      p.pos.addScaledVector(p.vel, dt);

      const s = p.scale * (t < 0.35 ? 1 + t * p.grow : (1 + 0.35 * p.grow) * (1 - (t - 0.35) / 0.65));
      this.dummy.position.copy(p.pos);
      this.dummy.rotation.set(p.life * 2.1, p.life * 1.4, 0);
      this.dummy.scale.setScalar(Math.max(0.01, s));
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      anyChanged = true;
    }

    if (anyChanged || true) {
      this.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  clear() {
    for (let i = 0; i < this.max; i++) {
      this.pool[i].active = false;
      this.dummy.scale.setScalar(0);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
