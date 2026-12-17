import * as THREE from '../../vendor/three.module.js';
import { ARENA_HALF, DINER_BOUNDS } from './simulation.js';

function makeCheckerTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const size = 64;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#e7dec9' : '#263038';
      ctx.fillRect(x * size, y * size, size, size);
      ctx.strokeStyle = '#19202633';
      ctx.strokeRect(x * size + 0.5, y * size + 0.5, size - 1, size - 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeAsphaltTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1b222a';
  ctx.fillRect(0, 0, 256, 256);
  let seed = 4049;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 2400; i++) {
    const v = 24 + Math.floor(rnd() * 24);
    ctx.fillStyle = `rgb(${v},${v + 4},${v + 9})`;
    ctx.fillRect(rnd() * 256, rnd() * 256, 2, 2);
  }
  ctx.strokeStyle = '#33404e';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 254, 254);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(24, 24);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBuildingTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#101824';
  ctx.fillRect(0, 0, 256, 512);
  let seed = 9187;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let row = 0; row < 28; row++) {
    for (let col = 0; col < 10; col++) {
      const lit = rnd();
      if (lit > 0.42) {
        ctx.fillStyle = lit > 0.85 ? '#ffd485' : lit > 0.65 ? '#75d9ff' : '#355068';
        ctx.fillRect(10 + col * 24, 10 + row * 18, 14, 10);
      } else {
        ctx.fillStyle = '#091019';
        ctx.fillRect(10 + col * 24, 10 + row * 18, 14, 10);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeNeonSignTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1d0d12';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#ff5738';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 112);
  ctx.fillStyle = '#ffdf78';
  ctx.font = '900 46px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CHICKEN HOUSE II', 256, 52);
  ctx.fillStyle = '#62ecff';
  ctx.font = '700 20px ui-monospace, monospace';
  ctx.fillText('GROW TO BREAK OUT  //  SIZE-SHIFT FPS', 256, 94);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createArenaScene(scene, colliders, { quality = 'high' } = {}) {
  const root = new THREE.Group();
  root.name = 'chicken-house-ii-arena';
  scene.add(root);

  const geometries = [];
  const materials = [];
  const textures = [];
  const trackGeo = (g) => (geometries.push(g), g);
  const trackMat = (m) => (materials.push(m), m);
  const trackTex = (t) => (textures.push(t), t);

  const checkerTex = trackTex(makeCheckerTexture());
  const asphaltTex = trackTex(makeAsphaltTexture());
  const buildingTex = trackTex(makeBuildingTexture());
  const signTex = trackTex(makeNeonSignTexture());

  // Ground: Outdoor Asphalt Plaza + Indoor Diner Checkered Floor
  const plazaMat = trackMat(new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.88, metalness: 0.1 }));
  const plaza = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(ARENA_HALF * 2.2, ARENA_HALF * 2.2)), plazaMat);
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.y = -0.01;
  plaza.receiveShadow = true;
  root.add(plaza);

  const dinerW = DINER_BOUNDS.maxX - DINER_BOUNDS.minX;
  const dinerD = DINER_BOUNDS.maxZ - DINER_BOUNDS.minZ;
  const dinerFloorMat = trackMat(new THREE.MeshStandardMaterial({ map: checkerTex, roughness: 0.42, metalness: 0.08 }));
  const dinerFloor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(dinerW, dinerD)), dinerFloorMat);
  dinerFloor.rotation.x = -Math.PI / 2;
  dinerFloor.position.set(0, 0.005, 0);
  dinerFloor.receiveShadow = true;
  root.add(dinerFloor);

  // Plaza road markings for clear scale reference when giant
  const stripeMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xe8c76b }));
  const stripeGeo = trackGeo(new THREE.BoxGeometry(1, 0.02, 1));
  for (let z = -15; z >= -58; z -= 6.5) {
    const dash = new THREE.Mesh(stripeGeo, stripeMat);
    dash.scale.set(0.42, 1, 3.2);
    dash.position.set(0, 0.01, z);
    root.add(dash);
  }
  const bossRingGeo = trackGeo(new THREE.RingGeometry(10.5, 11.4, 48));
  const bossRingMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xff3b5c, side: THREE.DoubleSide, transparent: true, opacity: 0.45 }),
  );
  const bossRing = new THREE.Mesh(bossRingGeo, bossRingMat);
  bossRing.rotation.x = -Math.PI / 2;
  bossRing.position.set(0, 0.02, -48);
  root.add(bossRing);

  // Material palette for colliders
  const matTemplates = {
    wood: new THREE.MeshStandardMaterial({ color: 0xb66a3c, roughness: 0.55, metalness: 0.08 }),
    counter: new THREE.MeshStandardMaterial({ color: 0xd9cdb6, roughness: 0.32, metalness: 0.16 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x708291, roughness: 0.35, metalness: 0.78 }),
    'glass-wall': new THREE.MeshStandardMaterial({
      color: 0x62d4f0,
      emissive: 0x0c3442,
      emissiveIntensity: 0.35,
      roughness: 0.14,
      metalness: 0.25,
      transparent: true,
      opacity: 0.34,
    }),
    'diner-wall': new THREE.MeshStandardMaterial({ color: 0xc9b492, roughness: 0.72, metalness: 0.12 }),
    roof: new THREE.MeshStandardMaterial({ color: 0x3f4c59, roughness: 0.68, metalness: 0.34 }),
    canopy: new THREE.MeshStandardMaterial({ color: 0xd99b26, roughness: 0.48, metalness: 0.3 }),
    container: new THREE.MeshStandardMaterial({ color: 0x2d6882, roughness: 0.58, metalness: 0.45 }),
    boundary: new THREE.MeshStandardMaterial({ map: buildingTex, color: 0x7d92a8, roughness: 0.78, metalness: 0.2 }),
    concrete: new THREE.MeshStandardMaterial({ color: 0x5c6975, roughness: 0.85, metalness: 0.1 }),
  };
  Object.values(matTemplates).forEach(trackMat);

  // Build meshes 1:1 from simulation colliders
  const unitBox = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const colliderMeshes = new Map();
  for (const box of colliders) {
    const sx = box.maxX - box.minX;
    const sy = box.maxY - box.minY;
    const sz = box.maxZ - box.minZ;
    const baseMat = matTemplates[box.materialKind] || matTemplates.concrete;
    const mat = box.destructible ? trackMat(baseMat.clone()) : baseMat;
    const mesh = new THREE.Mesh(unitBox, mat);
    mesh.scale.set(sx, sy, sz);
    mesh.position.set((box.minX + box.maxX) * 0.5, (box.minY + box.maxY) * 0.5, (box.minZ + box.maxZ) * 0.5);
    mesh.castShadow = quality === 'high' && box.kind !== 'boundary' && box.materialKind !== 'glass-wall';
    mesh.receiveShadow = true;
    mesh.name = box.id;
    root.add(mesh);

    // Add thin metallic window frame trim on glass storefront panels so glass reads unmistakably
    if (box.materialKind === 'glass-wall') {
      const frame = new THREE.Mesh(unitBox, matTemplates.metal);
      frame.scale.set(1.0, 0.06, 1.35);
      frame.position.set(0, -0.47, 0);
      mesh.add(frame);
      const topBar = new THREE.Mesh(unitBox, matTemplates.metal);
      topBar.scale.set(1.0, 0.06, 1.35);
      topBar.position.set(0, 0.47, 0);
      mesh.add(topBar);
    }

    colliderMeshes.set(box.id, { mesh, box, mat });
  }

  // Decorative Chicken House II Neon Sign mounted on North fascia (drops when front wall/roof shatters)
  const signMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: signTex,
      emissiveMap: signTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.85,
      roughness: 0.3,
    }),
  );
  const neonSign = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.5, 1.9, 0.35)), signMat);
  neonSign.position.set(0, DINER_BOUNDS.roofY + 1.3, DINER_BOUNDS.minZ - 0.15);
  root.add(neonSign);

  // Indoor warm ceiling lights
  const dinerLight = new THREE.PointLight(0xffdfb0, 26, 22, 1.5);
  dinerLight.position.set(0, 3.35, 0);
  root.add(dinerLight);

  // Outdoor streetlamps (scale reference poles ~6.5m tall)
  const poleMat = matTemplates.metal;
  const lampBulbMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xffe49e, toneMapped: false }),
  );
  const poleGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.18, 6.5, 8));
  const bulbGeo = trackGeo(new THREE.SphereGeometry(0.32, 8, 6));
  const lampCoords = [
    [-16, -15],
    [16, -15],
    [-26, -30],
    [26, -30],
    [-26, -48],
    [26, -48],
    [-16, 18],
    [16, 18],
  ];
  for (const [lx, lz] of lampCoords) {
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.set(lx, 3.25, lz);
    root.add(pole);
    const bulb = new THREE.Mesh(bulbGeo, lampBulbMat);
    bulb.position.set(lx, 6.6, lz);
    root.add(bulb);
  }

  // City skyline silhouette outside the arena perimeter for dramatic giant-scale framing
  const skylineMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: buildingTex,
      emissiveMap: buildingTex,
      emissive: 0x6ca8d9,
      emissiveIntensity: 0.45,
      roughness: 0.72,
      metalness: 0.25,
    }),
  );
  let skySeed = 7731;
  const skyRnd = () => ((skySeed = (Math.imul(skySeed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const ringDist = ARENA_HALF + 16;
  for (let i = 0; i < 36; i++) {
    const angle = (i / 36) * Math.PI * 2;
    const dist = ringDist + skyRnd() * 24;
    const bw = 11 + skyRnd() * 14;
    const bd = 11 + skyRnd() * 14;
    const bh = 26 + skyRnd() * 58;
    const bldg = new THREE.Mesh(unitBox, skylineMat);
    bldg.scale.set(bw, bh, bd);
    bldg.position.set(Math.cos(angle) * dist, bh * 0.5, Math.sin(angle) * dist);
    root.add(bldg);
  }

  // Pooled Shatter Debris Cubes
  const debrisCap = quality === 'low' ? 72 : 160;
  const debrisGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const debrisMat = trackMat(new THREE.MeshStandardMaterial({ roughness: 0.65, metalness: 0.2 }));
  const debrisInst = new THREE.InstancedMesh(debrisGeo, debrisMat, debrisCap);
  debrisInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  debrisInst.frustumCulled = false;
  root.add(debrisInst);

  const debrisPool = Array.from({ length: debrisCap }, () => ({
    life: 0,
    maxLife: 1,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    rx: 0,
    ry: 0,
    rz: 0,
    vrx: 0,
    vry: 0,
    size: 0.2,
  }));
  let debrisCursor = 0;
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  for (let i = 0; i < debrisCap; i++) {
    dummy.scale.setScalar(0);
    dummy.updateMatrix();
    debrisInst.setMatrixAt(i, dummy.matrix);
    debrisInst.setColorAt(i, color.setHex(0xc9b492));
  }

  let debrisSeed = 31337;
  const dRnd = () => ((debrisSeed = (Math.imul(debrisSeed, 1664525) + 1013904223) >>> 0) / 4294967296);

  function spawnDebris(event) {
    const tintByKind = {
      'furniture-top': 0xb66a3c,
      'furniture-leg': 0x708291,
      'diner-wall': 0x9cdff0,
      'diner-roof': 0x4b5c6e,
      'outdoor-canopy': 0xd99b26,
      'outdoor-cover': 0x2d6882,
    };
    const hex = tintByKind[event.kind] || 0xb4a088;
    const count = event.kind === 'diner-roof' || event.kind === 'diner-wall' ? 16 : 10;
    const baseSize = Math.min(0.95, Math.max(0.18, Math.max(event.sx, event.sy, event.sz) * 0.14));
    for (let i = 0; i < count; i++) {
      const slot = debrisPool[debrisCursor];
      slot.life = 1.2 + dRnd() * 1.1;
      slot.maxLife = slot.life;
      slot.x = event.x + (dRnd() - 0.5) * event.sx * 0.8;
      slot.y = Math.max(0.15, event.y + (dRnd() - 0.5) * event.sy * 0.7);
      slot.z = event.z + (dRnd() - 0.5) * event.sz * 0.8;
      slot.vx = (dRnd() - 0.5) * 14;
      slot.vy = 4.5 + dRnd() * 10;
      slot.vz = (dRnd() - 0.5) * 14;
      slot.rx = dRnd() * Math.PI;
      slot.ry = dRnd() * Math.PI;
      slot.rz = dRnd() * Math.PI;
      slot.vrx = (dRnd() - 0.5) * 9;
      slot.vry = (dRnd() - 0.5) * 9;
      slot.size = baseSize * (0.55 + dRnd() * 0.85);
      debrisInst.setColorAt(debrisCursor, color.setHex(hex));
      debrisCursor = (debrisCursor + 1) % debrisCap;
    }
    if (debrisInst.instanceColor) debrisInst.instanceColor.needsUpdate = true;
  }

  function syncColliders(currentColliders) {
    let intactFront = 0;
    let intactRoof = 0;
    for (const box of currentColliders) {
      const entry = colliderMeshes.get(box.id);
      if (!entry) continue;
      entry.box = box;
      entry.mesh.visible = box.intact;
      if (box.intact && box.destructible && box.maxHp < Infinity) {
        const dmgRatio = 1 - Math.max(0, box.hp) / box.maxHp;
        if (entry.mat.emissive && box.materialKind !== 'glass-wall') {
          entry.mat.emissive.setHex(0xff5a36);
          entry.mat.emissiveIntensity = dmgRatio * 0.65;
        }
      }
      if (box.intact && box.id.startsWith('diner-wall-north')) intactFront++;
      if (box.intact && box.kind === 'diner-roof') intactRoof++;
    }
    neonSign.visible = intactFront > 0 || intactRoof > 6;
    dinerLight.intensity = intactRoof > 0 ? 24 : 8;
  }

  function update(dt) {
    for (let i = 0; i < debrisCap; i++) {
      const d = debrisPool[i];
      if (d.life > 0) {
        d.life -= dt;
        d.vy -= 22 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;
        if (d.y < d.size * 0.5) {
          d.y = d.size * 0.5;
          d.vy = Math.abs(d.vy) * 0.25;
          d.vx *= 0.72;
          d.vz *= 0.72;
        }
        d.rx += d.vrx * dt;
        d.ry += d.vry * dt;
        const fade = Math.min(1, d.life / (d.maxLife * 0.35));
        dummy.position.set(d.x, d.y, d.z);
        dummy.rotation.set(d.rx, d.ry, d.rz);
        dummy.scale.setScalar(d.size * fade);
      } else {
        dummy.scale.setScalar(0);
      }
      dummy.updateMatrix();
      debrisInst.setMatrixAt(i, dummy.matrix);
    }
    debrisInst.instanceMatrix.needsUpdate = true;
  }

  function dispose() {
    scene.remove(root);
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
    root.clear();
  }

  return {
    root,
    spawnDebris,
    syncColliders,
    update,
    dispose,
  };
}
