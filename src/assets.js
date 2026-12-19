import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * Exact 21-file Kenney asset manifest using relative paths (subpath safe).
 * If any GLB is missing or invalid, a flat-shaded low-poly placeholder is used.
 */
export const ASSET_MANIFEST = {
  'rally-car':    { path: './assets/kenney/car/rally-car.glb',        targetHeight: 1.55 },
  'pine-1':       { path: './assets/kenney/nature/pine-1.glb',        targetHeight: 9.5  },
  'pine-2':       { path: './assets/kenney/nature/pine-2.glb',        targetHeight: 11.0 },
  'pine-3':       { path: './assets/kenney/nature/pine-3.glb',        targetHeight: 8.2  },
  'rock-1':       { path: './assets/kenney/nature/rock-1.glb',        targetHeight: 1.8  },
  'rock-2':       { path: './assets/kenney/nature/rock-2.glb',        targetHeight: 1.3  },
  'bush-1':       { path: './assets/kenney/nature/bush-1.glb',        targetHeight: 1.4  },
  'arch-start':   { path: './assets/kenney/racing/arch-start.glb',    targetHeight: 6.2  },
  'arch-finish':  { path: './assets/kenney/racing/arch-finish.glb',   targetHeight: 6.2  },
  'chevron':      { path: './assets/kenney/racing/chevron.glb',       targetHeight: 1.85 },
  'barrier':      { path: './assets/kenney/racing/barrier.glb',       targetHeight: 1.05 },
  'tire-stack':   { path: './assets/kenney/racing/tire-stack.glb',    targetHeight: 1.1  },
  'curb':         { path: './assets/kenney/racing/curb.glb',          targetHeight: 0.24 },
  'cottage-1':    { path: './assets/kenney/village/cottage-1.glb',    targetHeight: 6.4  },
  'cottage-2':    { path: './assets/kenney/village/cottage-2.glb',    targetHeight: 7.2  },
  'cottage-3':    { path: './assets/kenney/village/cottage-3.glb',    targetHeight: 6.0  },
  'cottage-4':    { path: './assets/kenney/village/cottage-4.glb',    targetHeight: 6.8  },
  'fence':        { path: './assets/kenney/village/fence.glb',        targetHeight: 1.15 },
  'spectator-1':  { path: './assets/kenney/crowd/spectator-1.glb',    targetHeight: 1.72 },
  'spectator-2':  { path: './assets/kenney/crowd/spectator-2.glb',    targetHeight: 1.66 },
  'spectator-3':  { path: './assets/kenney/crowd/spectator-3.glb',    targetHeight: 1.78 }
};

function flatMat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    flatShading: true,
    roughness: opts.roughness ?? 0.85,
    metalness: opts.metalness ?? 0.05,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0
  });
}

function addShadow(obj) {
  obj.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
  return obj;
}

function makeBannerTexture(mode) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');

  if (mode === 'finish') {
    const sq = 32;
    for (let y = 0; y < c.height; y += sq) {
      for (let x = 0; x < c.width; x += sq) {
        ctx.fillStyle = ((x / sq + y / sq) % 2 === 0) ? '#f8fafc' : '#0f172a';
        ctx.fillRect(x, y, sq, sq);
      }
    }
    ctx.fillStyle = 'rgba(239,68,68,0.92)';
    ctx.fillRect(146, 26, 220, 76);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 48px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FINISH', 256, 66);
  } else {
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 0, c.width, 14);
    ctx.fillRect(0, c.height - 14, c.width, 14);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 58px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('START', 256, 66);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeChevronTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.moveTo(24, 0);
  ctx.lineTo(66, 0);
  ctx.lineTo(116, 64);
  ctx.lineTo(66, 128);
  ctx.lineTo(24, 128);
  ctx.lineTo(74, 64);
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildFallbackCar() {
  const g = new THREE.Group();
  const blue = flatMat(0x1f5fd6, { roughness: 0.45, metalness: 0.25 });
  const white = flatMat(0xf8fafc, { roughness: 0.5, metalness: 0.1 });
  const yellow = flatMat(0xfacc15, { roughness: 0.35, emissive: 0xca8a04, emissiveIntensity: 0.25 });
  const glass = flatMat(0x1e293b, { roughness: 0.25, metalness: 0.65 });
  const trim = flatMat(0x111827, { roughness: 0.85 });
  const tail = flatMat(0xef4444, { emissive: 0x991b1b, emissiveIntensity: 0.55 });
  const tireMat = flatMat(0x18181b, { roughness: 0.92 });
  const rimMat = flatMat(0xf1f5f9, { roughness: 0.4, metalness: 0.4 });
  const flapMat = flatMat(0xdc2626, { roughness: 0.9 });

  // Lower chassis (front points along -Z)
  const lower = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.58, 4.08), blue);
  lower.position.y = 0.58;
  g.add(lower);

  // Center rally livery stripe
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 4.06), white);
  stripe.position.y = 0.88;
  g.add(stripe);

  // Boxy European hatchback cabin
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.56, 2.2), blue);
  cabin.position.set(0, 1.12, 0.18);
  g.add(cabin);

  // Roof white cap + scoop
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.08, 2.08), white);
  roof.position.set(0, 1.42, 0.18);
  g.add(roof);

  const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.56), trim);
  scoop.position.set(0, 1.5, -0.2);
  g.add(scoop);

  // Windshield & rear/side windows
  const wind = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.4, 2.24), glass);
  wind.position.set(0, 1.1, 0.18);
  g.add(wind);

  const pillarMid = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.44, 0.18), trim);
  pillarMid.position.set(0, 1.1, 0.12);
  g.add(pillarMid);

  // Bumpers
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.22, 0.26), trim);
  frontBumper.position.set(0, 0.36, -2.02);
  g.add(frontBumper);

  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.22, 0.24), trim);
  rearBumper.position.set(0, 0.38, 2.02);
  g.add(rearBumper);

  // Quad yellow rally fog lights & headlights on front (-Z)
  [-0.68, 0.68].forEach((x) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.08), white);
    hl.position.set(x, 0.64, -2.04);
    g.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.08), tail);
    tl.position.set(x, 0.66, 2.04);
    g.add(tl);
  });
  [-0.28, 0.28].forEach((x) => {
    const fog = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.09, 8), yellow);
    fog.rotation.x = Math.PI / 2;
    fog.position.set(x, 0.56, -2.07);
    g.add(fog);
  });

  // Rear rally wing/spoiler
  const wing = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.09, 0.38), yellow);
  wing.position.set(0, 1.46, 1.72);
  wing.rotation.x = -0.14;
  g.add(wing);
  [-0.66, 0.66].forEach((x) => {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.56, 0.22), trim);
    strut.position.set(x, 1.14, 1.7);
    g.add(strut);
  });

  // Rear red mud flaps
  [-0.86, 0.86].forEach((x) => {
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.26, 0.05), flapMat);
    flap.position.set(x, 0.24, 1.72);
    g.add(flap);
  });

  // Exhaust tip
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.28, 6), rimMat);
  exhaust.rotation.x = Math.PI / 2;
  exhaust.position.set(-0.56, 0.28, 2.1);
  g.add(exhaust);

  // 4 Wheels (pivots for steering/spin)
  const wheelCoords = [
    { x: -0.96, y: 0.36, z: -1.32, front: true },
    { x:  0.96, y: 0.36, z: -1.32, front: true },
    { x: -0.96, y: 0.36, z:  1.3,  front: false },
    { x:  0.96, y: 0.36, z:  1.3,  front: false }
  ];
  const wheels = [];
  wheelCoords.forEach((wc) => {
    const pivot = new THREE.Group();
    pivot.position.set(wc.x, wc.y, wc.z);
    const spin = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.28, 10), tireMat);
    tire.rotation.z = Math.PI / 2;
    spin.add(tire);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.3, 6), rimMat);
    rim.rotation.z = Math.PI / 2;
    spin.add(rim);
    pivot.add(spin);
    g.add(pivot);
    wheels.push({ pivot, spin, front: wc.front });
  });
  g.userData.wheels = wheels;

  return addShadow(g);
}

function buildFallbackPine(variant) {
  const g = new THREE.Group();
  const trunkH = 2.0 + variant * 0.4;
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.42, trunkH, 6),
    flatMat(0x5c3a21)
  );
  trunk.position.y = trunkH * 0.5;
  g.add(trunk);

  const colors = [
    [0x1e5631, 0x266c3d, 0x2e8249],
    [0x1b4d3e, 0x23634f, 0x2b7960],
    [0x2d5a27, 0x3b7232, 0x4b8a3f]
  ][variant % 3];

  const tiers = variant === 1 ? 4 : 3;
  for (let i = 0; i < tiers; i++) {
    const r = (2.6 - i * 0.58) * (variant === 2 ? 0.92 : 1.0);
    const h = 3.2 - i * 0.35;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), flatMat(colors[i % colors.length]));
    cone.position.y = trunkH + 0.9 + i * 2.05;
    cone.rotation.y = i * 0.45;
    g.add(cone);
  }
  return addShadow(g);
}

function buildFallbackRock(variant) {
  const geo = variant === 0
    ? new THREE.DodecahedronGeometry(1.05, 0)
    : new THREE.IcosahedronGeometry(0.85, 0);
  const mesh = new THREE.Mesh(geo, flatMat(variant === 0 ? 0x7c858e : 0x6b7280, { roughness: 0.95 }));
  mesh.scale.set(1.25, 0.82, 1.0);
  mesh.position.y = 0.55;
  const g = new THREE.Group();
  g.add(mesh);
  return addShadow(g);
}

function buildFallbackBush() {
  const g = new THREE.Group();
  const mat1 = flatMat(0x3f7a38);
  const mat2 = flatMat(0x4f8f41);
  const puffs = [
    [0, 0.55, 0, 0.68, mat1],
    [-0.5, 0.4, 0.25, 0.48, mat2],
    [0.52, 0.42, -0.2, 0.52, mat2]
  ];
  puffs.forEach(([x, y, z, r, m]) => {
    const p = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), m);
    p.position.set(x, y, z);
    g.add(p);
  });
  return addShadow(g);
}

function buildFallbackArch(mode) {
  const g = new THREE.Group();
  const postMat = flatMat(mode === 'finish' ? 0x111827 : 0x1e3a8a, { metalness: 0.25, roughness: 0.5 });
  const span = 12.2;
  const height = 6.2;

  [-span / 2, span / 2].forEach((x) => {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.65, height, 0.65), postMat);
    pillar.position.set(x, height / 2, 0);
    g.add(pillar);
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.45, 1.15), flatMat(0xfacc15));
    base.position.set(x, 0.22, 0);
    g.add(base);
  });

  const bannerTex = makeBannerTexture(mode);
  const bannerMat = new THREE.MeshStandardMaterial({
    map: bannerTex,
    roughness: 0.6,
    metalness: 0.05
  });
  const banner = new THREE.Mesh(new THREE.BoxGeometry(span + 0.65, 1.65, 0.36), bannerMat);
  banner.position.set(0, height - 0.55, 0);
  g.add(banner);
  return addShadow(g);
}

function buildFallbackChevron() {
  const g = new THREE.Group();
  const postMat = flatMat(0x334155);
  [-0.36, 0.36].forEach((x) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.65, 0.1), postMat);
    post.position.set(x, 0.82, 0);
    g.add(post);
  });
  const tex = makeChevronTexture();
  const signMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 });
  const sign = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.92, 0.08), signMat);
  sign.position.set(0, 1.38, 0.04);
  g.add(sign);
  return addShadow(g);
}

function buildFallbackBarrier() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.52, 0.48), flatMat(0xe5e7eb));
  base.position.y = 0.26;
  g.add(base);
  const mid = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.26, 0.4), flatMat(0xdc2626));
  mid.position.y = 0.65;
  g.add(mid);
  const top = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.24, 0.3), flatMat(0xf8fafc));
  top.position.y = 0.9;
  g.add(top);
  return addShadow(g);
}

function buildFallbackTireStack() {
  const g = new THREE.Group();
  const rubber = flatMat(0x1f2937, { roughness: 0.95 });
  const band = flatMat(0xe5e7eb, { roughness: 0.7 });
  for (let i = 0; i < 3; i++) {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.34, 10), i === 1 ? band : rubber);
    t.position.y = 0.17 + i * 0.35;
    g.add(t);
  }
  return addShadow(g);
}

function buildFallbackCurb() {
  const g = new THREE.Group();
  const w = 1.6;
  const red = flatMat(0xdc2626, { roughness: 0.75 });
  const white = flatMat(0xf8fafc, { roughness: 0.75 });
  for (let i = 0; i < 2; i++) {
    const seg = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.22, w), i % 2 === 0 ? red : white);
    seg.position.set(0, 0.11, (i - 0.5) * w);
    g.add(seg);
  }
  return addShadow(g);
}

function buildFallbackCottage(variant) {
  const g = new THREE.Group();
  const palettes = [
    { wall: 0xf6eedb, roof: 0xb94a3e, door: 0x5c3a21 },
    { wall: 0xebd7b2, roof: 0x8f3a2e, door: 0x3b4d36 },
    { wall: 0xe6e0d4, roof: 0x475569, door: 0x6b3f23 },
    { wall: 0xf0dac4, roof: 0x9c4132, door: 0x1e3a5f }
  ];
  const p = palettes[variant % palettes.length];
  const w = 5.4 + (variant % 2) * 1.4;
  const d = 4.6 + ((variant + 1) % 2) * 0.9;
  const h = 3.8 + (variant % 3) * 0.45;

  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), flatMat(p.wall));
  body.position.y = h / 2;
  g.add(body);

  // Pitched prism roof via 4-sided cone rotated 45 deg
  const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.76, 2.55, 4), flatMat(p.roof));
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(w / Math.max(w, d) * 1.06, 1, d / Math.max(w, d) * 1.06);
  roof.position.y = h + 1.24;
  g.add(roof);

  // Chimney
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.5, 0.65), flatMat(0x78716c));
  chimney.position.set(w * 0.25, h + 1.6, -d * 0.16);
  g.add(chimney);

  // Door & glowing cozy windows
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.8, 0.14), flatMat(p.door));
  door.position.set(0, 0.9, d / 2 + 0.04);
  g.add(door);

  const winMat = flatMat(0xfef08a, { emissive: 0xf59e0b, emissiveIntensity: 0.22, roughness: 0.4 });
  [-w * 0.3, w * 0.3].forEach((x) => {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.95, 0.12), winMat);
    win.position.set(x, h * 0.6, d / 2 + 0.04);
    g.add(win);
  });

  return addShadow(g);
}

function buildFallbackFence() {
  const g = new THREE.Group();
  const stone = flatMat(0x9ca3af, { roughness: 0.92 });
  const wall = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.9, 0.42), stone);
  wall.position.y = 0.45;
  g.add(wall);
  [-1.65, 1.65].forEach((x) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.15, 0.56), flatMat(0x78716c));
    post.position.set(x, 0.57, 0);
    g.add(post);
  });
  return addShadow(g);
}

function buildFallbackSpectator(variant) {
  const g = new THREE.Group();
  const jacketColors = [0xef4444, 0xfacc15, 0x06b6d4];
  const pantColors = [0x1e293b, 0x334155, 0x1f2937];
  const skinMat = flatMat(0xf1c27d);
  const jacketMat = flatMat(jacketColors[variant % 3]);
  const pantMat = flatMat(pantColors[variant % 3]);

  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.68, 0.26), pantMat);
  legs.position.y = 0.34;
  g.add(legs);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.62, 0.3), jacketMat);
  torso.position.y = 0.98;
  g.add(torso);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.34), skinMat);
  head.position.y = 1.48;
  g.add(head);

  // Raised cheering arms
  [-0.36, 0.36].forEach((x, idx) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.48, 0.16), jacketMat);
    arm.position.set(x, 1.24, 0);
    arm.rotation.z = idx === 0 ? 0.55 : -0.55;
    g.add(arm);
  });

  // Beanie hat
  const hat = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 0.38), flatMat(jacketColors[(variant + 1) % 3]));
  hat.position.y = 1.68;
  g.add(hat);

  return addShadow(g);
}

function buildFallback(key) {
  switch (key) {
    case 'rally-car':   return buildFallbackCar();
    case 'pine-1':      return buildFallbackPine(0);
    case 'pine-2':      return buildFallbackPine(1);
    case 'pine-3':      return buildFallbackPine(2);
    case 'rock-1':      return buildFallbackRock(0);
    case 'rock-2':      return buildFallbackRock(1);
    case 'bush-1':      return buildFallbackBush();
    case 'arch-start':  return buildFallbackArch('start');
    case 'arch-finish': return buildFallbackArch('finish');
    case 'chevron':     return buildFallbackChevron();
    case 'barrier':     return buildFallbackBarrier();
    case 'tire-stack':  return buildFallbackTireStack();
    case 'curb':        return buildFallbackCurb();
    case 'cottage-1':   return buildFallbackCottage(0);
    case 'cottage-2':   return buildFallbackCottage(1);
    case 'cottage-3':   return buildFallbackCottage(2);
    case 'cottage-4':   return buildFallbackCottage(3);
    case 'fence':       return buildFallbackFence();
    case 'spectator-1': return buildFallbackSpectator(0);
    case 'spectator-2': return buildFallbackSpectator(1);
    case 'spectator-3': return buildFallbackSpectator(2);
    default:            return buildFallbackRock(0);
  }
}

function normalizeGLTF(scene, key, targetHeight) {
  const wrapper = new THREE.Group();
  // Kenney Car Kit faces +Z; align to fallback's -Z convention (RallyCar rotates PI to +Z)
  if (key === 'rally-car') {
    scene.rotation.y = Math.PI;
  }
  wrapper.add(scene);

  const box = new THREE.Box3().setFromObject(scene);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  if (size.y > 0.001) {
    const s = targetHeight / size.y;
    scene.scale.setScalar(s);
    scene.position.set(-center.x * s, -box.min.y * s, -center.z * s);
  }

  scene.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
      if (child.material) {
        child.material = child.material.clone();
        child.material.flatShading = true;
        if (key === 'rally-car' && !child.material.map && child.name.toLowerCase().includes('body')) {
          child.material.color.setHex(0x1f5fd6);
        }
        child.material.needsUpdate = true;
      }
    }
  });

  return wrapper;
}

async function tryLoadGLB(loader, key, entry) {
  try {
    const res = await fetch(entry.path);
    if (!res.ok) return null;
    const buf = await res.arrayBuffer();
    if (buf.byteLength < 12) return null;
    // Verify binary glTF magic header 'glTF' (0x46546c67) so dev HTML fallbacks never crash parsing
    const magic = new DataView(buf).getUint32(0, true);
    if (magic !== 0x46546c67) return null;

    const resourcePath = entry.path.slice(0, entry.path.lastIndexOf('/') + 1);
    return await new Promise((resolve) => {
      loader.parse(
        buf,
        resourcePath,
        (gltf) => resolve(normalizeGLTF(gltf.scene, key, entry.targetHeight)),
        () => resolve(null)
      );
    });
  } catch {
    return null;
  }
}

/**
 * Loads all 21 models through the single manifest.
 * Falls back gracefully to matching flat-shaded low-poly primitives.
 */
export async function loadAssetBank() {
  const loader = new GLTFLoader();
  const bank = {};
  const keys = Object.keys(ASSET_MANIFEST);

  await Promise.all(
    keys.map(async (key) => {
      const loaded = await tryLoadGLB(loader, key, ASSET_MANIFEST[key]);
      bank[key] = loaded || buildFallback(key);
    })
  );

  return bank;
}

export function cloneAsset(bank, key) {
  const template = bank[key];
  const clone = template.clone(true);
  // Preserve wheel references if cloning fallback rally car
  if (key === 'rally-car' && template.userData.wheels) {
    clone.userData.wheels = template.userData.wheels.map(() => null);
  }
  return clone;
}
