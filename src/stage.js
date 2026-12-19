import * as THREE from 'three';
import { cloneAsset } from './assets.js';

// Deterministic PRNG so the stage layout is identical every run
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeHayBaleMesh() {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xe6bd52,
    flatShading: true,
    roughness: 0.95
  });
  const bandMat = new THREE.MeshStandardMaterial({
    color: 0x8a5a2b,
    flatShading: true,
    roughness: 0.95
  });
  const g = new THREE.Group();
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 1.35, 9), mat);
  cyl.rotation.z = Math.PI / 2;
  cyl.position.y = 0.82;
  cyl.castShadow = true;
  cyl.receiveShadow = true;
  g.add(cyl);

  [-0.36, 0.36].forEach((x) => {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.87, 0.87, 0.08, 9), bandMat);
    band.rotation.z = Math.PI / 2;
    band.position.set(x, 0.82, 0);
    g.add(band);
  });
  return g;
}

/**
 * Generates the single ~1.35 km European point-to-point stage across 4 sectors:
 * 1. Village Start (cobble -> tight Right 90 onto dirt)
 * 2. Forest Hairpins (mud, tall pines, two switchbacks, chevrons, cheering bank)
 * 3. Meadow Crest (rolling bright dirt fields, fences, hay bales, crest jump)
 * 4. Downhill Sprint (fast S-bends, pine tunnel, wide mud puddle splash, finish arch)
 */
export function buildStage(scene, bank) {
  const rand = mulberry32(90210);
  const up = new THREE.Vector3(0, 1, 0);

  // Carefully spaced control points (~1,360 m arc length, ~90 sec target drive)
  const controlPoints = [
    // Sector 1: Village Start (heading -Z)
    new THREE.Vector3(0, 2.0, 10),
    new THREE.Vector3(0, 2.0, -45),
    new THREE.Vector3(0, 2.2, -105),
    new THREE.Vector3(0, 2.8, -155),
    // Tight 90-degree Right onto dirt
    new THREE.Vector3(10, 3.0, -182),
    new THREE.Vector3(38, 3.8, -190),
    new THREE.Vector3(88, 5.2, -190),
    new THREE.Vector3(135, 7.0, -190),

    // Sector 2: Forest Hairpins (climbing mud switchbacks)
    new THREE.Vector3(182, 9.2, -194),
    new THREE.Vector3(212, 11.2, -206),
    // Left Hairpin #1
    new THREE.Vector3(226, 12.8, -234),
    new THREE.Vector3(210, 14.4, -262),
    new THREE.Vector3(172, 16.0, -268),
    new THREE.Vector3(120, 17.8, -268),
    new THREE.Vector3(78, 19.4, -274),
    // Right Hairpin #2
    new THREE.Vector3(60, 21.0, -300),
    new THREE.Vector3(74, 22.8, -330),
    new THREE.Vector3(114, 24.4, -338),
    new THREE.Vector3(168, 25.8, -338),

    // Sector 3: Meadow Crest (fast open fields + crest jump "the bounce")
    new THREE.Vector3(222, 27.2, -338),
    new THREE.Vector3(276, 29.5, -340),
    new THREE.Vector3(322, 34.8, -340), // steep climb to crest
    new THREE.Vector3(352, 37.8, -340), // CREST PEAK ("the bounce")
    new THREE.Vector3(384, 31.8, -340), // crisp drop into valley view
    new THREE.Vector3(436, 28.0, -342),

    // Sector 4: Downhill Sprint (S-bends -> tree tunnel -> mud puddle -> finish)
    new THREE.Vector3(486, 24.2, -356),
    new THREE.Vector3(524, 20.0, -388),
    new THREE.Vector3(566, 16.0, -408),
    new THREE.Vector3(612, 12.4, -396),
    new THREE.Vector3(660, 9.6, -382),
    // Wide mud puddle splash zone
    new THREE.Vector3(715, 7.6, -380),
    new THREE.Vector3(772, 6.8, -380),
    // Flat-out finish sprint
    new THREE.Vector3(835, 6.5, -380),
    new THREE.Vector3(900, 6.5, -380)
  ];

  const curve = new THREE.CatmullRomCurve3(controlPoints, false, 'centripetal', 0.45);
  const totalLength = curve.getLength();
  const sampleCount = 1200;
  const ds = totalLength / sampleCount;

  // Precompute arc-length samples
  const samples = [];
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;

  for (let i = 0; i <= sampleCount; i++) {
    const s = i * ds;
    const t = Math.min(1, s / totalLength);
    const pos = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();
    const right = new THREE.Vector3().crossVectors(tangent, up).normalize();
    const normal = new THREE.Vector3().crossVectors(right, tangent).normalize();
    const f = s / totalLength;

    // Sector & surface tags
    let sector = 'village';
    let surface = 'dirt';
    let halfWidth = 4.9;

    if (f < 0.21) {
      sector = 'village';
      surface = f < 0.145 ? 'cobble' : 'dirt';
      halfWidth = 5.0;
    } else if (f < 0.49) {
      sector = 'forest';
      surface = 'mud';
      halfWidth = 4.8;
    } else if (f < 0.69) {
      sector = 'meadow';
      surface = 'dirt';
      halfWidth = 5.2;
    } else {
      sector = 'downhill';
      const inPuddle = f > 0.805 && f < 0.875;
      surface = inPuddle ? 'puddle' : 'dirt';
      halfWidth = inPuddle ? 6.0 : 5.0;
    }

    // Curvature sign (for automatic chevrons & apex curbs)
    const prevT = Math.max(0, t - 0.008);
    const nextT = Math.min(1, t + 0.008);
    const t0 = curve.getTangentAt(prevT);
    const t1 = curve.getTangentAt(nextT);

    // Signed yaw change: dot(t1 - t0, right) > 0 means turning right
    const dtVec = new THREE.Vector3().subVectors(t1, t0);
    const turnAmount = dtVec.dot(right);

    samples.push({ s, t, f, pos, tangent, right, normal, sector, surface, halfWidth, turnAmount });
    if (pos.x < minX) minX = pos.x;
    if (pos.x > maxX) maxX = pos.x;
    if (pos.z < minZ) minZ = pos.z;
    if (pos.z > maxZ) maxZ = pos.z;
  }

  // Compute precise key landmark positions using spline closest-point lookup
  function findClosestS(targetX, targetZ) {
    let bestS = 0;
    let bestD2 = Infinity;
    for (let i = 0; i < samples.length; i++) {
      const p = samples[i].pos;
      const dx = p.x - targetX;
      const dz = p.z - targetZ;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestS = samples[i].s;
      }
    }
    return bestS;
  }

  function sampleAtS(s) {
    const clamped = Math.max(0, Math.min(totalLength, s));
    const idxF = clamped / ds;
    const i0 = Math.min(samples.length - 2, Math.floor(idxF));
    const alpha = idxF - i0;
    const a = samples[i0];
    const b = samples[i0 + 1];
    return {
      s: clamped,
      f: clamped / totalLength,
      pos: new THREE.Vector3().lerpVectors(a.pos, b.pos, alpha),
      tangent: new THREE.Vector3().lerpVectors(a.tangent, b.tangent, alpha).normalize(),
      right: new THREE.Vector3().lerpVectors(a.right, b.right, alpha).normalize(),
      normal: new THREE.Vector3().lerpVectors(a.normal, b.normal, alpha).normalize(),
      sector: a.sector,
      surface: a.surface,
      halfWidth: THREE.MathUtils.lerp(a.halfWidth, b.halfWidth, alpha),
      turnAmount: THREE.MathUtils.lerp(a.turnAmount, b.turnAmount, alpha)
    };
  }

  const startS = 14;
  const finishS = totalLength - 28;
  const right90S = findClosestS(10, -182);
  const hairpin1S = findClosestS(226, -234);
  const hairpin2S = findClosestS(60, -300);
  const crestPeakS = findClosestS(352, -340);
  const sBendsS = findClosestS(524, -388);
  const puddleStartS = totalLength * 0.805;
  const puddleEndS = totalLength * 0.875;

  // --- 1. Build Road Ribbon Mesh ---
  const roadVerts = [];
  const roadColors = [];
  const roadUvs = [];
  const roadIndices = [];
  const colorTmp = new THREE.Color();

  const surfaceColor = (surf, sideFactor, i) => {
    const stripe = Math.sin(i * 0.45) * 0.025;
    if (surf === 'cobble') {
      colorTmp.setHex(sideFactor > 0.78 ? 0x9b9588 : 0x8a8780).offsetHSL(0, 0, stripe);
    } else if (surf === 'mud' || surf === 'puddle') {
      colorTmp.setHex(sideFactor > 0.8 ? 0x5c4128 : 0x4b3421).offsetHSL(0, 0, stripe);
    } else {
      colorTmp.setHex(sideFactor > 0.8 ? 0x9c7b52 : 0xb59160).offsetHSL(0, 0, stripe);
    }
    return colorTmp;
  };

  for (let i = 0; i <= sampleCount; i++) {
    const smp = samples[i];
    const hw = smp.halfWidth;
    const edgeW = hw + 1.0;

    // 4-point cross section: left shoulder drop, left road, right road, right shoulder drop
    const p0 = smp.pos.clone().addScaledVector(smp.right, -edgeW).addScaledVector(up, -0.22);
    const p1 = smp.pos.clone().addScaledVector(smp.right, -hw).addScaledVector(up, 0.06);
    const p2 = smp.pos.clone().addScaledVector(smp.right,  hw).addScaledVector(up, 0.06);
    const p3 = smp.pos.clone().addScaledVector(smp.right,  edgeW).addScaledVector(up, -0.22);

    roadVerts.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z);
    const vCoord = smp.s * 0.12;
    roadUvs.push(0, vCoord, 0.12, vCoord, 0.88, vCoord, 1, vCoord);

    const cOut = surfaceColor(smp.surface, 1.0, i).clone();
    const cIn = surfaceColor(smp.surface, 0.0, i).clone();
    roadColors.push(
      cOut.r, cOut.g, cOut.b,
      cIn.r, cIn.g, cIn.b,
      cIn.r, cIn.g, cIn.b,
      cOut.r, cOut.g, cOut.b
    );

    if (i < sampleCount) {
      const a = i * 4;
      const b = a + 4;
      // 3 quads across
      for (let q = 0; q < 3; q++) {
        roadIndices.push(a + q, a + q + 1, b + q);
        roadIndices.push(a + q + 1, b + q + 1, b + q);
      }
    }
  }

  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadVerts, 3));
  roadGeo.setAttribute('color', new THREE.Float32BufferAttribute(roadColors, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUvs, 2));
  roadGeo.setIndex(roadIndices);
  roadGeo.computeVertexNormals();

  const roadMaterial = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.92,
    metalness: 0.04
  });
  const roadMesh = new THREE.Mesh(roadGeo, roadMaterial);
  roadMesh.receiveShadow = true;
  scene.add(roadMesh);

  // Subtle center-line cobble / dirt ruts detail strip for speed sensation
  const trackGeoVerts = [];
  const trackGeoIdx = [];
  for (let i = 0; i <= sampleCount; i++) {
    const smp = samples[i];
    const rOff = 1.65;
    [-rOff, rOff].forEach((lane) => {
      const pl = smp.pos.clone().addScaledVector(smp.right, lane - 0.34).addScaledVector(up, 0.085);
      const pr = smp.pos.clone().addScaledVector(smp.right, lane + 0.34).addScaledVector(up, 0.085);
      trackGeoVerts.push(pl.x, pl.y, pl.z, pr.x, pr.y, pr.z);
    });
    if (i < sampleCount) {
      const a = i * 4;
      const b = a + 4;
      trackGeoIdx.push(a, a + 1, b, a + 1, b + 1, b);
      trackGeoIdx.push(a + 2, a + 3, b + 2, a + 3, b + 3, b + 2);
    }
  }
  const rutsGeo = new THREE.BufferGeometry();
  rutsGeo.setAttribute('position', new THREE.Float32BufferAttribute(trackGeoVerts, 3));
  rutsGeo.setIndex(trackGeoIdx);
  rutsGeo.computeVertexNormals();
  const rutsMat = new THREE.MeshStandardMaterial({
    color: 0x3b2c1f,
    transparent: true,
    opacity: 0.22,
    flatShading: true,
    depthWrite: false
  });
  scene.add(new THREE.Mesh(rutsGeo, rutsMat));

  // --- 2. Mud Puddle Splash Zone Surface (Sector 4) ---
  const pVerts = [];
  const pIdx = [];
  const pStartIdx = Math.floor(puddleStartS / ds);
  const pEndIdx = Math.min(sampleCount, Math.ceil(puddleEndS / ds));
  let pi = 0;
  for (let i = pStartIdx; i <= pEndIdx; i++) {
    const smp = samples[i];
    const taper = Math.sin(((i - pStartIdx) / Math.max(1, pEndIdx - pStartIdx)) * Math.PI);
    const pw = 2.8 + taper * 3.0;
    const pl = smp.pos.clone().addScaledVector(smp.right, -pw).addScaledVector(up, 0.14);
    const pr = smp.pos.clone().addScaledVector(smp.right,  pw).addScaledVector(up, 0.14);
    pVerts.push(pl.x, pl.y, pl.z, pr.x, pr.y, pr.z);
    if (i < pEndIdx) {
      const a = pi * 2;
      pIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    pi++;
  }
  const puddleGeo = new THREE.BufferGeometry();
  puddleGeo.setAttribute('position', new THREE.Float32BufferAttribute(pVerts, 3));
  puddleGeo.setIndex(pIdx);
  puddleGeo.computeVertexNormals();
  const puddleMaterial = new THREE.MeshStandardMaterial({
    color: 0x4b636e,
    roughness: 0.12,
    metalness: 0.55,
    transparent: true,
    opacity: 0.65
  });
  const puddleMesh = new THREE.Mesh(puddleGeo, puddleMaterial);
  puddleMesh.receiveShadow = true;
  scene.add(puddleMesh);

  // --- 3. Low-Poly Terrain Heightfield (with road-corridor clearance) ---
  const pad = 160;
  const tMinX = minX - pad;
  const tMaxX = maxX + pad;
  const tMinZ = minZ - pad;
  const tMaxZ = maxZ + pad;
  const cellSize = 18;
  const segX = Math.max(40, Math.min(92, Math.round((tMaxX - tMinX) / cellSize)));
  const segZ = Math.max(40, Math.min(72, Math.round((tMaxZ - tMinZ) / cellSize)));

  // Spatial bucket index over spline samples for fast terrain lookup
  const bucketSize = 35;
  const buckets = new Map();
  for (let i = 0; i < samples.length; i += 2) {
    const p = samples[i].pos;
    const bx = Math.floor(p.x / bucketSize);
    const bz = Math.floor(p.z / bucketSize);
    const key = `${bx},${bz}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(samples[i]);
  }

  function nearestRoadSample(x, z) {
    const bx = Math.floor(x / bucketSize);
    const bz = Math.floor(z / bucketSize);
    let best = null;
    let bestD2 = Infinity;
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        const list = buckets.get(`${bx + dx},${bz + dz}`);
        if (!list) continue;
        for (let k = 0; k < list.length; k++) {
          const smp = list[k];
          const rx = x - smp.pos.x;
          const rz = z - smp.pos.z;
          const d2 = rx * rx + rz * rz;
          if (d2 < bestD2) {
            bestD2 = d2;
            best = smp;
          }
        }
      }
    }
    return { sample: best, dist: Math.sqrt(bestD2) };
  }

  const tVerts = [];
  const tColors = [];
  const tIndices = [];

  for (let iz = 0; iz <= segZ; iz++) {
    const z = tMinZ + (iz / segZ) * (tMaxZ - tMinZ);
    for (let ix = 0; ix <= segX; ix++) {
      const x = tMinX + (ix / segX) * (tMaxX - tMinX);
      const nearest = nearestRoadSample(x, z);

      // Gentle rolling European hills
      const hills =
        Math.sin(x * 0.017) * Math.cos(z * 0.015) * 14 +
        Math.sin(x * 0.041 + 1.2) * Math.sin(z * 0.036 + 0.5) * 4.5 +
        Math.cos((x + z) * 0.008) * 9;

      let y = 8 + hills;
      let sector = 'meadow';

      if (nearest.sample) {
        const smp = nearest.sample;
        sector = smp.sector;
        const d = nearest.dist;
        const roadY = smp.pos.y;
        const inner = smp.halfWidth + 1.6;
        const blendOut = sector === 'forest' ? 28 : sector === 'meadow' ? 36 : 30;

        if (d <= inner) {
          y = roadY - 0.55;
        } else if (d < blendOut) {
          const k = (d - inner) / (blendOut - inner);
          const smooth = k * k * (3 - 2 * k);
          // Forest banks rise slightly; meadow crest valley drops away nicely
          let bankTarget = roadY + hills * 0.55 + (sector === 'forest' ? 5.5 : -2.5);
          if (sector === 'meadow') {
            bankTarget = roadY - 6.0 + Math.sin(x * 0.02) * 5.0;
          }
          y = THREE.MathUtils.lerp(roadY - 0.35, bankTarget, smooth);
        } else {
          // Far hillside gently elevated around forest and lowered below meadow view
          const farBias = sector === 'meadow' ? -9 : sector === 'forest' ? 9 : 2;
          y = roadY + farBias + hills * 0.95;
        }
      }

      tVerts.push(x, y, z);

      // Stylized flat-shaded biome colors
      const jitter = (Math.sin(x * 0.13) * Math.cos(z * 0.17)) * 0.03;
      if (sector === 'village') {
        colorTmp.setHex(0x6da14f).offsetHSL(0.01, -0.04, jitter);
      } else if (sector === 'forest') {
        colorTmp.setHex(0x3f6b3a).offsetHSL(-0.01, 0.02, jitter);
      } else if (sector === 'meadow') {
        colorTmp.setHex(0x88b849).offsetHSL(0.03, 0.05, jitter);
      } else {
        colorTmp.setHex(0x5d8d46).offsetHSL(0.0, 0.0, jitter);
      }
      tColors.push(colorTmp.r, colorTmp.g, colorTmp.b);
    }
  }

  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iz * (segX + 1) + ix;
      const b = a + 1;
      const c = a + (segX + 1);
      const d = c + 1;
      tIndices.push(a, c, b, b, c, d);
    }
  }

  const terrainGeo = new THREE.BufferGeometry();
  terrainGeo.setAttribute('position', new THREE.Float32BufferAttribute(tVerts, 3));
  terrainGeo.setAttribute('color', new THREE.Float32BufferAttribute(tColors, 3));
  terrainGeo.setIndex(tIndices);
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.96,
    metalness: 0.0
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);

  // --- 4. Prop Placement Helper ---
  const propsGroup = new THREE.Group();
  scene.add(propsGroup);
  const spectators = [];

  function placeOnRoad(key, s, lateral, yawOffset = 0, scale = 1, yOffset = 0) {
    const smp = sampleAtS(s);
    const obj = cloneAsset(bank, key);
    const pos = smp.pos.clone().addScaledVector(smp.right, lateral);
    pos.y += yOffset;
    obj.position.copy(pos);
    const baseYaw = Math.atan2(smp.tangent.x, smp.tangent.z);
    obj.rotation.y = baseYaw + yawOffset;
    if (typeof scale === 'number') {
      obj.scale.setScalar(scale);
    } else {
      obj.scale.set(scale.x, scale.y, scale.z);
    }
    propsGroup.add(obj);
    return obj;
  }

  function placeSpectator(s, lateral, variant) {
    const key = `spectator-${(variant % 3) + 1}`;
    const smp = sampleAtS(s);
    const obj = cloneAsset(bank, key);
    const pos = smp.pos.clone().addScaledVector(smp.right, lateral);
    pos.y += 0.04;
    obj.position.copy(pos);
    // Face toward the road
    obj.rotation.y = Math.atan2(-smp.right.x * Math.sign(lateral), -smp.right.z * Math.sign(lateral));
    propsGroup.add(obj);
    spectators.push({
      mesh: obj,
      baseY: pos.y,
      phase: rand() * Math.PI * 2,
      speed: 6.5 + rand() * 3.0,
      amp: 0.42 + rand() * 0.22
    });
  }

  // Start & Finish Arches
  placeOnRoad('arch-start', startS + 6, 0, 0, 1.0, 0);
  placeOnRoad('arch-finish', finishS, 0, 0, 1.0, 0);

  // Checkered finish strip flush on the road under the finish arch
  const chkCanvas = document.createElement('canvas');
  chkCanvas.width = 256;
  chkCanvas.height = 64;
  const ctx = chkCanvas.getContext('2d');
  for (let y = 0; y < 64; y += 16) {
    for (let x = 0; x < 256; x += 16) {
      ctx.fillStyle = ((x / 16 + y / 16) % 2 === 0) ? '#f8fafc' : '#0f172a';
      ctx.fillRect(x, y, 16, 16);
    }
  }
  const chkTex = new THREE.CanvasTexture(chkCanvas);
  chkTex.colorSpace = THREE.SRGBColorSpace;
  const finishLine = new THREE.Mesh(
    new THREE.PlaneGeometry(10.2, 2.5),
    new THREE.MeshStandardMaterial({ map: chkTex, roughness: 0.7 })
  );
  const fSmp = sampleAtS(finishS);
  finishLine.position.copy(fSmp.pos).addScaledVector(up, 0.11);
  finishLine.rotation.order = 'YXZ';
  finishLine.rotation.y = Math.atan2(fSmp.tangent.x, fSmp.tangent.z);
  finishLine.rotation.x = -Math.PI / 2;
  scene.add(finishLine);

  // --- SECTOR 1: Village Start (5 cottages, stone fences, curbs, cheering crowd at Right 90) ---
  const cottageSpecs = [
    { s: 28, lat: -10.8, key: 'cottage-1', yaw: Math.PI / 2 },
    { s: 56, lat:  11.2, key: 'cottage-2', yaw: -Math.PI / 2 },
    { s: 86, lat: -11.0, key: 'cottage-3', yaw: Math.PI / 2 },
    { s: 118, lat: 11.4, key: 'cottage-4', yaw: -Math.PI / 2 },
    { s: 146, lat: -10.6, key: 'cottage-2', yaw: Math.PI / 2 }
  ];
  cottageSpecs.forEach((c) => placeOnRoad(c.key, c.s, c.lat, c.yaw, 1.0 + rand() * 0.12, -0.1));

  // Stone walls / low fences flanking the village cobbled lane
  for (let s = 18; s < right90S - 18; s += 8.5) {
    placeOnRoad('fence', s, -6.3, Math.PI / 2, 1.0, -0.05);
    placeOnRoad('fence', s,  6.3, Math.PI / 2, 1.0, -0.05);
  }

  // Tight Right 90° turn curbs, chevron signs, tire stacks, and jumping spectators
  for (let s = right90S - 18; s <= right90S + 26; s += 4.2) {
    placeOnRoad('curb', s, 4.9, 0, 1.0, -0.02);
  }
  for (let s = right90S - 12; s <= right90S + 22; s += 7.5) {
    placeOnRoad('chevron', s, -6.6, Math.PI, 1.05, 0);
    placeOnRoad('barrier', s + 3.2, -6.2, Math.PI / 2, 0.95, 0);
  }
  placeOnRoad('tire-stack', right90S - 2, -5.8, 0, 1.1, 0);
  placeOnRoad('tire-stack', right90S + 14, -5.8, 0, 1.05, 0);

  for (let i = 0; i < 10; i++) {
    placeSpectator(right90S - 8 + i * 3.4, -7.8 - (rand() * 1.4), i);
  }

  // --- SECTOR 2: Forest Hairpins (tall overhanging pines, rocks, bushes, switchback chevrons, crowd) ---
  const forestStart = right90S + 55;
  const forestEnd = crestPeakS - 135;

  // Hairpin #1 (Left) outer bank chevrons, barriers, tires, cheering crowd
  for (let s = hairpin1S - 24; s <= hairpin1S + 26; s += 7.0) {
    placeOnRoad('chevron', s, 6.4, Math.PI, 1.1, 0);
    placeOnRoad('barrier', s + 3.0, 6.0, Math.PI / 2, 0.95, 0);
    if (s % 14 < 7) placeOnRoad('curb', s, -4.6, 0, 1.0, -0.02);
  }
  placeOnRoad('tire-stack', hairpin1S - 6, 5.6, 0, 1.15, 0);
  placeOnRoad('tire-stack', hairpin1S + 10, 5.6, 0, 1.15, 0);
  for (let i = 0; i < 8; i++) {
    placeSpectator(hairpin1S - 14 + i * 4.4, 7.6 + rand() * 1.5, i + 1);
  }

  // Hairpin #2 (Right) outer bank chevrons, barriers, tires, cheering crowd
  for (let s = hairpin2S - 24; s <= hairpin2S + 26; s += 7.0) {
    placeOnRoad('chevron', s, -6.4, Math.PI, 1.1, 0);
    placeOnRoad('barrier', s + 3.0, -6.0, Math.PI / 2, 0.95, 0);
    if (s % 14 < 7) placeOnRoad('curb', s, 4.6, 0, 1.0, -0.02);
  }
  placeOnRoad('tire-stack', hairpin2S - 6, -5.6, 0, 1.15, 0);
  placeOnRoad('tire-stack', hairpin2S + 10, -5.6, 0, 1.15, 0);
  for (let i = 0; i < 7; i++) {
    placeSpectator(hairpin2S - 12 + i * 4.2, -7.8 - rand() * 1.5, i + 2);
  }

  // Dense randomized forest pines, rocks, and bushes
  for (let s = forestStart; s < forestEnd; s += 6.5) {
    [-1, 1].forEach((side) => {
      const dist1 = 7.4 + rand() * 4.2;
      const pineKey = `pine-${1 + Math.floor(rand() * 3)}`;
      const sc = 0.85 + rand() * 0.65;
      placeOnRoad(pineKey, s + (rand() - 0.5) * 4, side * dist1, rand() * Math.PI * 2, sc, -0.2);

      // Second deeper row for lush forest density
      if (rand() > 0.25) {
        const dist2 = 14.5 + rand() * 10;
        const pineKey2 = `pine-${1 + Math.floor(rand() * 3)}`;
        placeOnRoad(pineKey2, s + (rand() - 0.5) * 6, side * dist2, rand() * Math.PI * 2, 0.95 + rand() * 0.75, -0.4);
      }

      if (rand() > 0.62) {
        const rockOrBush = rand() > 0.5 ? `rock-${1 + Math.floor(rand() * 2)}` : 'bush-1';
        placeOnRoad(rockOrBush, s + rand() * 3, side * (6.2 + rand() * 3.0), rand() * Math.PI * 2, 0.8 + rand() * 0.55, -0.15);
      }
    });
  }

  // --- SECTOR 3: Meadow Crest (open rolling fields, wooden fences, hay bales, vista) ---
  const meadowStart = forestEnd;
  const meadowEnd = sBendsS - 45;
  for (let s = meadowStart; s < meadowEnd; s += 11) {
    placeOnRoad('fence', s, -7.0, Math.PI / 2, 1.0, -0.05);
    placeOnRoad('fence', s,  7.0, Math.PI / 2, 1.0, -0.05);
    if (rand() > 0.52) {
      const side = rand() > 0.5 ? 1 : -1;
      const bale = makeHayBaleMesh();
      const smp = sampleAtS(s + rand() * 4);
      bale.position.copy(smp.pos).addScaledVector(smp.right, side * (9.5 + rand() * 8));
      bale.rotation.y = rand() * Math.PI;
      propsGroup.add(bale);
    }
    if (rand() > 0.72) {
      const side = rand() > 0.5 ? 1 : -1;
      placeOnRoad('bush-1', s, side * (12 + rand() * 14), rand() * Math.PI * 2, 0.9 + rand() * 0.6, -0.2);
    }
  }
  // Marker tire stacks & yellow apex warning at the crest jump take-off
  [-6.0, 6.0].forEach((lat) => {
    placeOnRoad('tire-stack', crestPeakS - 6, lat, 0, 1.15, 0);
    placeOnRoad('chevron', crestPeakS - 10, lat * 1.08, Math.PI, 1.05, 0);
  });

  // --- SECTOR 4: Downhill Sprint (S-bends, pine tree tunnel, mud splash zone, finish crowd) ---
  for (let s = meadowEnd; s < finishS - 20; s += 6.2) {
    const inTunnel = s > sBendsS - 35 && s < puddleStartS + 10;
    const density = inTunnel ? 1.0 : 0.65;
    [-1, 1].forEach((side) => {
      if (rand() < density) {
        const lat = (inTunnel ? 6.8 : 8.2) + rand() * 4.5;
        const pineKey = `pine-${1 + Math.floor(rand() * 3)}`;
        placeOnRoad(pineKey, s + (rand() - 0.5) * 3, side * lat, rand() * Math.PI * 2, 0.95 + rand() * 0.65, -0.2);
      }
      if (inTunnel && rand() > 0.35) {
        const pineKey2 = `pine-${1 + Math.floor(rand() * 3)}`;
        placeOnRoad(pineKey2, s, side * (13 + rand() * 8), rand() * Math.PI * 2, 1.05 + rand() * 0.7, -0.35);
      }
    });
  }

  // S-bend apex curbs & chevrons
  for (let s = sBendsS - 14; s < sBendsS + 48; s += 7.5) {
    const smp = sampleAtS(s);
    if (Math.abs(smp.turnAmount) > 0.04) {
      const outside = smp.turnAmount > 0 ? -6.2 : 6.2;
      placeOnRoad('chevron', s, outside, Math.PI, 1.0, 0);
    }
  }

  // Finish sprint barriers & cheering crowd
  for (let s = finishS - 36; s < finishS + 12; s += 7.5) {
    placeOnRoad('barrier', s, -6.2, Math.PI / 2, 1.0, 0);
    placeOnRoad('barrier', s,  6.2, Math.PI / 2, 1.0, 0);
  }
  for (let i = 0; i < 8; i++) {
    placeSpectator(finishS - 20 + i * 4.5, i % 2 === 0 ? -7.8 : 7.8, i);
  }

  // Scatter a few light background pines near village edges for framing
  for (let i = 0; i < 20; i++) {
    const s = 18 + rand() * (right90S - 10);
    const side = i % 2 === 0 ? -1 : 1;
    placeOnRoad(`pine-${1 + (i % 3)}`, s, side * (22 + rand() * 18), rand() * Math.PI * 2, 1.0 + rand() * 0.6, -0.4);
  }

  // --- 5. Navigator Pace-Note Triggers (80–100 m ahead of turns/crests) ---
  const paceNotes = [
    { id: 'right-90',   triggerS: Math.max(25, right90S - 90),    label: 'Right 90',     icon: 'right-90',   severity: 'warn',   fired: false },
    { id: 'hairpin-l',  triggerS: Math.max(25, hairpin1S - 92),   label: 'Left Hairpin', icon: 'hairpin-l',  severity: 'danger', fired: false },
    { id: 'hairpin-r',  triggerS: Math.max(25, hairpin2S - 92),   label: 'Right Hairpin',icon: 'hairpin-r',  severity: 'danger', fired: false },
    { id: 'crest-jump', triggerS: Math.max(25, crestPeakS - 95),  label: 'Crest Jump',   icon: 'crest-jump', severity: 'warn',   fired: false },
    { id: 's-bends',    triggerS: Math.max(25, sBendsS - 90),     label: 'Fast S-Bends', icon: 's-bends',    severity: 'warn',   fired: false },
    { id: 'mud-splash', triggerS: Math.max(25, puddleStartS - 85),label: 'Mud Splash',   icon: 'mud-splash', severity: 'info',   fired: false },
    { id: 'finish',     triggerS: Math.max(25, finishS - 92),     label: 'Finish Arch',  icon: 'finish',     severity: 'finish', fired: false }
  ];

  /**
   * Fast O(1)-ish nearest spline point search around hintS.
   */
  function queryNearest(x, z, hintS = 0) {
    const centerIdx = Math.max(0, Math.min(sampleCount, Math.round(hintS / ds)));
    const window = 55;
    const startIdx = Math.max(0, centerIdx - window);
    const endIdx = Math.min(sampleCount, centerIdx + window);

    let bestIdx = centerIdx;
    let bestD2 = Infinity;
    for (let i = startIdx; i <= endIdx; i++) {
      const p = samples[i].pos;
      const dx = x - p.x;
      const dz = z - p.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestIdx = i;
      }
    }

    // Fallback global scan if car jumped far away
    if (bestD2 > 900) {
      for (let i = 0; i <= sampleCount; i++) {
        const p = samples[i].pos;
        const dx = x - p.x;
        const dz = z - p.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestIdx = i;
        }
      }
    }

    const smp = samples[bestIdx];
    const relX = x - smp.pos.x;
    const relZ = z - smp.pos.z;
    const lateral = relX * smp.right.x + relZ * smp.right.z;

    return {
      ...smp,
      lateral,
      dist: Math.sqrt(bestD2)
    };
  }

  function updateSpectators(elapsed, carPos) {
    const rangeSq = 35 * 35;
    for (let i = 0; i < spectators.length; i++) {
      const sp = spectators[i];
      const dx = sp.mesh.position.x - carPos.x;
      const dz = sp.mesh.position.z - carPos.z;
      if (dx * dx + dz * dz <= rangeSq) {
        const bob = Math.abs(Math.sin(elapsed * sp.speed + sp.phase)) * sp.amp;
        sp.mesh.position.y = sp.baseY + bob;
      } else {
        sp.mesh.position.y = sp.baseY;
      }
    }
  }

  function resetTriggers() {
    for (let i = 0; i < paceNotes.length; i++) {
      paceNotes[i].fired = false;
    }
  }

  return {
    totalLength,
    startS,
    finishS,
    samples,
    sampleAtS,
    queryNearest,
    updateSpectators,
    paceNotes,
    resetTriggers,
    roadMaterial,
    puddleMaterial
  };
}
