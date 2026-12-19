import * as THREE from 'three';

export const WEATHER_PRESETS = {
  sunny: {
    id: 'sunny',
    label: 'Sunny',
    sky: 0x8fd0f7,
    fogColor: 0xaad8f5,
    fogNear: 75,
    fogFar: 290,
    sunColor: 0xffd79a,
    sunIntensity: 2.35,
    sunPos: new THREE.Vector3(75, 46, -42),
    hemiSky: 0x9bd2f5,
    hemiGround: 0x5c6b45,
    hemiIntensity: 1.05,
    gripMultiplier: 1.0,
    roadRoughness: 0.92,
    puddleOpacity: 0.65,
    rainVisible: false
  },
  rainy: {
    id: 'rainy',
    label: 'Rainy',
    sky: 0x506275,
    fogColor: 0x586b7e,
    fogNear: 38,
    fogFar: 175,
    sunColor: 0xb7cce0,
    sunIntensity: 0.95,
    sunPos: new THREE.Vector3(45, 70, -25),
    hemiSky: 0x6e859c,
    hemiGround: 0x333e44,
    hemiIntensity: 0.85,
    gripMultiplier: 0.85, // Flat 15% grip reduction across the track
    roadRoughness: 0.42,
    puddleOpacity: 0.88,
    rainVisible: true
  }
};

export class WeatherSystem {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    this.current = 'sunny';

    // Directional sun + hemisphere fill
    this.sun = new THREE.DirectionalLight(0xffd79a, 2.35);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 10;
    this.sun.shadow.camera.far = 260;
    const d = 68;
    this.sun.shadow.camera.left = -d;
    this.sun.shadow.camera.right = d;
    this.sun.shadow.camera.top = d;
    this.sun.shadow.camera.bottom = -d;
    this.sun.shadow.bias = -0.0007;
    this.sun.shadow.normalBias = 0.04;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    this.hemi = new THREE.HemisphereLight(0x9bd2f5, 0x5c6b45, 1.05);
    this.scene.add(this.hemi);

    this.fog = new THREE.Fog(0xaad8f5, 75, 290);
    this.scene.fog = this.fog;
    this.scene.background = new THREE.Color(0x8fd0f7);

    // Slanted rain-streak particles parented to the camera
    this.rainCount = 460;
    const positions = new Float32Array(this.rainCount * 6);
    this.rainSeeds = [];
    for (let i = 0; i < this.rainCount; i++) {
      this.rainSeeds.push({
        x: (Math.random() - 0.5) * 44,
        y: (Math.random() - 0.5) * 26,
        z: -Math.random() * 44 - 2,
        speed: 28 + Math.random() * 14,
        len: 1.5 + Math.random() * 0.9
      });
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const rainMat = new THREE.LineBasicMaterial({
      color: 0xd0e6fa,
      transparent: true,
      opacity: 0.52,
      depthWrite: false
    });
    this.rainLines = new THREE.LineSegments(rainGeo, rainMat);
    this.rainLines.visible = false;
    this.rainLines.frustumCulled = false;
    this.camera.add(this.rainLines);
    this.scene.add(this.camera);

    this.apply('sunny');
  }

  getPreset() {
    return WEATHER_PRESETS[this.current];
  }

  apply(presetId, roadMaterial = null, puddleMaterial = null) {
    this.current = presetId === 'rainy' ? 'rainy' : 'sunny';
    const p = WEATHER_PRESETS[this.current];

    this.scene.background.setHex(p.sky);
    this.fog.color.setHex(p.fogColor);
    this.fog.near = p.fogNear;
    this.fog.far = p.fogFar;

    this.sun.color.setHex(p.sunColor);
    this.sun.intensity = p.sunIntensity;
    this.hemi.color.setHex(p.hemiSky);
    this.hemi.groundColor.setHex(p.hemiGround);
    this.hemi.intensity = p.hemiIntensity;

    this.rainLines.visible = p.rainVisible;

    if (roadMaterial) {
      roadMaterial.roughness = p.roadRoughness;
      roadMaterial.needsUpdate = true;
    }
    if (puddleMaterial) {
      puddleMaterial.opacity = p.puddleOpacity;
    }

    return p;
  }

  toggle(roadMaterial = null, puddleMaterial = null) {
    return this.apply(this.current === 'sunny' ? 'rainy' : 'sunny', roadMaterial, puddleMaterial);
  }

  update(dt, targetPos) {
    const p = WEATHER_PRESETS[this.current];

    // Keep shadow frustum centered on the car for crisp toy-diorama shadows
    this.sun.position.copy(targetPos).add(p.sunPos);
    this.sun.target.position.copy(targetPos);

    if (!this.rainLines.visible) return;

    const attr = this.rainLines.geometry.getAttribute('position');
    const arr = attr.array;
    const slantX = -0.26;
    const slantY = -1.0;

    for (let i = 0; i < this.rainCount; i++) {
      const s = this.rainSeeds[i];
      s.x += slantX * s.speed * dt;
      s.y += slantY * s.speed * dt;
      if (s.y < -12 || s.x < -24) {
        s.x = (Math.random() - 0.5) * 44 + 4;
        s.y = 14 + Math.random() * 8;
        s.z = -Math.random() * 44 - 2;
      }
      const idx = i * 6;
      arr[idx] = s.x;
      arr[idx + 1] = s.y;
      arr[idx + 2] = s.z;
      arr[idx + 3] = s.x + slantX * s.len;
      arr[idx + 4] = s.y + slantY * s.len;
      arr[idx + 5] = s.z;
    }
    attr.needsUpdate = true;
  }
}
