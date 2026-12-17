import * as THREE from '../../vendor/three.module.js';
import { createWeaponModel } from '../fps/armory.js';
import { createCombatRobot } from '../fps/combat-robots.js';
import { createEffects } from '../fps/effects.js';
import {
  CAMERA_MODE,
  MIN_HEIGHT,
  MAX_HEIGHT,
  UNDER_FURNITURE_HEIGHT,
  ROOF_BREAK_HEIGHT,
  BOSS_HEIGHT,
  clamp,
  createSimulation,
  resetSimulation,
  stepSimulation,
  getCameraPose,
  getMissionSummary,
  firePlayerShot,
  isEyeObstructed,
} from './simulation.js';
import { createArenaScene } from './arena.js';

// Native approximate visual heights of createCombatRobot rigs so each enemy scales accurately to enemy.height.
const NATIVE_RIG_HEIGHT = {
  drone: 1.55,
  guard: 1.75,
  soldier: 2.05,
  guardian: 2.20,
  heavy: 3.05,
  director: 4.35,
};

export function createChickenHouseIIGame({
  scene,
  camera,
  input,
  touch = null,
  audio,
  touchMode = false,
  getQuality = () => 'high',
  getMotion = () => true,
  onStatusChange = () => {},
}) {
  let sim = createSimulation({ seed: 2026 });
  let arena = null;
  let effects = null;
  let weapon = null;
  let weaponLevel = 0;
  let visualHeight = sim.player.height;
  let recoilPitch = 0;
  let cameraShake = 0;
  let hitMarkerTimer = 0;
  let hitMarkerKind = 'normal';
  let toastText = '';
  let toastTone = 'info';
  let toastTimer = 0;
  let chargeAmount = 0;
  let stepAccumulator = 0;
  let lastStatus = sim.status;
  let disposed = false;

  const enemyModels = new Map();
  const muzzleWorld = new THREE.Vector3();
  const shotEnd = new THREE.Vector3();
  const shotNormal = new THREE.Vector3(0, 1, 0);
  const dummy = new THREE.Object3D();
  const projColor = new THREE.Color();

  // Instanced scaled enemy plasma projectiles (visually scales from tiny indoor bolts to huge boss blasts)
  const PROJ_CAP = 96;
  const projGeo = new THREE.SphereGeometry(1, 10, 8);
  const projMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const projMesh = new THREE.InstancedMesh(projGeo, projMat, PROJ_CAP);
  projMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  projMesh.frustumCulled = false;
  projMesh.count = 0;
  scene.add(projMesh);

  const projHaloGeo = new THREE.SphereGeometry(1.65, 8, 6);
  const projHaloMat = new THREE.MeshBasicMaterial({
    color: 0xff3b2f,
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const projHaloMesh = new THREE.InstancedMesh(projHaloGeo, projHaloMat, PROJ_CAP);
  projHaloMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  projHaloMesh.frustumCulled = false;
  projHaloMesh.count = 0;
  scene.add(projHaloMesh);

  const muzzleLight = new THREE.PointLight(0x4dd8ff, 0, 14, 1.5);
  scene.add(muzzleLight);

  function showToast(text, tone = 'info', duration = 2.2) {
    toastText = text;
    toastTone = tone;
    toastTimer = duration;
  }

  function poseWeapon() {
    if (!weapon) return;
    const narrow = camera.aspect < 1;
    weapon.root.position.set(narrow ? 0.19 : 0.46, narrow ? -0.44 : -0.39, narrow ? -1.35 : -1.18);
    weapon.root.scale.setScalar(narrow ? 0.72 : 0.92);
    weapon.root.rotation.set(0.025, narrow ? 0.09 : 0.12, -0.05);
  }

  function ensureWeaponTier(level) {
    if (weapon && weaponLevel === level) return;
    const quality = getQuality();
    const next = createWeaponModel(level, { quality });
    next.root.traverse((o) => o.layers.set(1));
    camera.add(next.root);
    if (weapon) {
      camera.remove(weapon.root);
      weapon.dispose();
    }
    weapon = next;
    weaponLevel = level;
    poseWeapon();
  }

  function ensureEnemyModel(enemy) {
    let entry = enemyModels.get(enemy.id);
    if (entry) return entry;
    const quality = getQuality();
    const model = createCombatRobot(enemy.type, { quality, seed: 2026 + enemyModels.size * 17 });
    const nativeH = NATIVE_RIG_HEIGHT[enemy.type] || 2.0;
    const scale = enemy.height / nativeH;
    model.root.scale.setScalar(scale);
    model.root.position.set(enemy.x, enemy.y, enemy.z);
    model.root.traverse((o) => {
      if (o.isMesh && !o.userData.contact && !o.material.transparent) {
        o.castShadow = quality === 'high';
        o.receiveShadow = true;
      }
    });
    scene.add(model.root);
    entry = { model, scale };
    enemyModels.set(enemy.id, entry);
    return entry;
  }

  function clearWorldEntities() {
    for (const entry of enemyModels.values()) {
      scene.remove(entry.model.root);
      entry.model.dispose();
    }
    enemyModels.clear();
    if (arena) {
      arena.dispose();
      arena = null;
    }
    if (effects) {
      effects.dispose();
      effects = null;
    }
    projMesh.count = 0;
    projHaloMesh.count = 0;
    muzzleLight.intensity = 0;
  }

  function build({ seed = 2026 } = {}) {
    clearWorldEntities();
    resetSimulation(sim, seed);
    visualHeight = sim.player.height;
    recoilPitch = 0;
    cameraShake = 0;
    hitMarkerTimer = 0;
    chargeAmount = 0;
    stepAccumulator = 0;
    lastStatus = sim.status;
    toastText = '';
    toastTimer = 0;

    const quality = getQuality();
    arena = createArenaScene(scene, sim.colliders, { quality });
    effects = createEffects(scene, quality);
    ensureWeaponTier(sim.player.tier.weaponLevel);
    for (const enemy of sim.enemies) {
      ensureEnemyModel(enemy);
    }
    arena.syncColliders(sim.colliders);
    syncCamera(0);
    showToast('撃破で巨大化＋火力増 / 被弾で縮小！ まずは店内ロボを倒せ', 'info', 3.4);
  }

  function look(dx, dy) {
    if (sim.status !== 'playing') return;
    const sensitivity = 0.0022;
    sim.player.yaw -= dx * sensitivity;
    sim.player.pitch = clamp(sim.player.pitch - dy * sensitivity, -1.42, 1.42);
  }

  function releaseCharge() {
    if (sim.status !== 'playing') {
      chargeAmount = 0;
      audio?.charge?.(0);
      return;
    }
    if (chargeAmount >= 0.35) {
      firePlayerShot(sim, { charged: true });
    }
    chargeAmount = 0;
    audio?.charge?.(0);
  }

  function cancelCharge() {
    chargeAmount = 0;
    audio?.charge?.(0);
  }

  function syncCamera(dt) {
    const pose = getCameraPose(sim);
    // Smoothly approach logical height for visceral visual scaling while preventing occlusion
    if (dt > 0) {
      const rate = 1 - Math.exp(-11 * dt);
      visualHeight += (sim.player.height - visualHeight) * rate;
      if (Math.abs(visualHeight - sim.player.height) < 0.005) visualHeight = sim.player.height;
    } else {
      visualHeight = sim.player.height;
    }

    const eyeY = sim.player.footY + visualHeight * 0.88;
    const shakeScale = getMotion() ? cameraShake * Math.max(0.03, visualHeight * 0.025) : 0;
    const sx = shakeScale ? Math.sin(sim.time * 55) * shakeScale : 0;
    const sy = shakeScale ? Math.cos(sim.time * 63) * shakeScale : 0;

    camera.near = pose.near;
    camera.far = pose.far;
    camera.updateProjectionMatrix();
    camera.position.set(pose.x + sx, eyeY + sy, pose.z);
    camera.rotation.order = 'YXZ';
    camera.rotation.set(clamp(pose.pitch + recoilPitch, -1.45, 1.45), pose.yaw, 0);
  }

  function handleSimulationEvents() {
    while (sim.events.length > 0) {
      const ev = sim.events.shift();
      if (ev.type === 'player-shot') {
        const power = clamp(sim.player.firepowerMultiplier * (ev.charged ? 1.5 : 0.85), 0.7, 3.8);
        weapon?.fire(power);
        recoilPitch = Math.min(0.11, recoilPitch + (ev.charged ? 0.055 : 0.024));
        cameraShake = Math.max(cameraShake, ev.charged ? 0.65 : 0.22);
        muzzleLight.intensity = 6 + sim.player.height * 0.6;

        // Compute world-space muzzle origin scaled to the player's real height so mini/giant beams align cleanly
        camera.updateMatrixWorld(true);
        const forwardVec = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
        const rightVec = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
        const upVec = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
        const scaleRef = clamp(sim.player.height, MIN_HEIGHT, MAX_HEIGHT);
        muzzleWorld
          .copy(camera.position)
          .addScaledVector(forwardVec, Math.max(0.18, scaleRef * 0.34))
          .addScaledVector(rightVec, Math.max(0.05, scaleRef * 0.12))
          .addScaledVector(upVec, -Math.max(0.04, scaleRef * 0.09));
        muzzleWorld.y = Math.max(0.06, muzzleWorld.y);
        shotEnd.set(ev.hitPos.x, ev.hitPos.y, ev.hitPos.z);
        const beamPower = clamp(0.65 + sim.player.height * 0.22 * (ev.charged ? 1.55 : 1), 0.6, 3.8);
        effects?.beam(muzzleWorld, shotEnd, beamPower);
        if (ev.hitType !== 'miss') {
          effects?.impact(shotEnd, shotNormal, beamPower * 0.75);
        }

        // Size-scaled gunfire audio (deeper and heavier as you grow!)
        const pitchFactor = clamp(1.35 - (sim.player.height / MAX_HEIGHT) * 0.65, 0.55, 1.45);
        audio?.tone(92 * pitchFactor, 0.22, 0.48, 'sine', 26 * pitchFactor);
        audio?.tone(1450 * pitchFactor, 0.12, 0.12, 'sawtooth', 140 * pitchFactor);
        audio?.noise(0.11, 0.28, 3200 * pitchFactor);

        if (ev.hitType === 'enemy' || ev.hitType === 'weakpoint') {
          hitMarkerTimer = 0.18;
          hitMarkerKind = ev.weakpoint ? 'weakpoint' : 'enemy';
          audio?.hit();
        }
      } else if (ev.type === 'enemy-killed') {
        effects?.explode(new THREE.Vector3(ev.x, ev.y, ev.z), clamp(0.8 + ev.heightScale * 0.35, 0.9, 3.6));
        audio?.destroy(ev.isBoss || ev.heightScale > 3);
        audio?.tone(320, 0.28, 0.18, 'triangle', 680);
        cameraShake = Math.max(cameraShake, ev.isBoss ? 1.4 : 0.45);
        ensureWeaponTier(sim.player.tier.weaponLevel);
        const deltaStr = ev.deltaHeight > 0.01 ? `+${ev.deltaHeight.toFixed(2)}m` : 'MAX SIZE';
        showToast(
          `${ev.name} 撃破！ ${deltaStr} → ${ev.height.toFixed(2)}m (火力 ${sim.player.firepowerMultiplier.toFixed(1)}x)`,
          'grow',
          2.6,
        );
      } else if (ev.type === 'player-hit') {
        audio?.hurt();
        audio?.tone(420, 0.24, 0.16, 'sawtooth', 140);
        cameraShake = Math.max(cameraShake, 0.7);
        ensureWeaponTier(sim.player.tier.weaponLevel);
        const deltaStr = ev.deltaHeight < -0.01 ? `${ev.deltaHeight.toFixed(2)}m` : 'MIN SIZE';
        const hint =
          sim.player.height < UNDER_FURNITURE_HEIGHT
            ? ' — テーブル下に逃げ込める！'
            : '';
        showToast(`被弾縮小！ ${deltaStr} → ${ev.height.toFixed(2)}m${hint}`, 'shrink', 2.4);
      } else if (ev.type === 'shatter') {
        arena?.spawnDebris(ev);
        effects?.explode(new THREE.Vector3(ev.x, ev.y, ev.z), ev.kind === 'diner-roof' || ev.kind === 'diner-wall' ? 1.8 : 1.0);
        audio?.destroy(ev.kind === 'diner-roof' || ev.kind === 'diner-wall');
        cameraShake = Math.max(cameraShake, 0.75);
        if (ev.kind === 'diner-roof' && sim.roofBroken === 1) {
          showToast('屋根を突き破った！ 外壁を破って屋外の巨大ロボへ挑め！', 'breach', 3.0);
        } else if (ev.kind === 'diner-wall' && sim.wallsBroken === 1) {
          showToast('外壁突破！ 屋外アリーナ開放！', 'breach', 2.8);
        }
      } else if (ev.type === 'outdoors') {
        showToast('屋外到達！ 中型ロボを倒して12m級巨大ボスと同じ目線へ！', 'breach', 3.2);
      } else if (ev.type === 'enemy-spawn') {
        ensureEnemyModel(ev.enemy);
      } else if (ev.type === 'enemy-shoot') {
        audio?.tone(ev.isBoss ? 140 : 520, 0.14, ev.isBoss ? 0.22 : 0.08, 'sawtooth', ev.isBoss ? 65 : 220);
      } else if (ev.type === 'victory') {
        audio?.tone(440, 0.22, 0.2, 'triangle', 660);
        audio?.tone(660, 0.45, 0.22, 'triangle', 880);
        showToast('VICTORY! 巨大ロボを完全撃破！', 'grow', 6.0);
      } else if (ev.type === 'defeat') {
        audio?.tone(220, 0.55, 0.24, 'sawtooth', 70);
        showToast('DEFEAT — 即リトライで再挑戦！', 'shrink', 6.0);
      }
    }
  }

  function update(dt) {
    if (disposed) return;

    // Collect PC + Touch controls
    let forward = 0;
    let strafe = 0;
    if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) forward += 1;
    if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) forward -= 1;
    if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) strafe += 1;
    if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) strafe -= 1;

    if (touch && input.touchMove) {
      strafe += input.touchMove.x;
      forward -= input.touchMove.y;
    }
    if (touch && input.touchLook) {
      if (Math.abs(input.touchLook.x) > 0.01 || Math.abs(input.touchLook.y) > 0.01) {
        sim.player.yaw -= input.touchLook.x * dt * 2.4;
        sim.player.pitch = clamp(sim.player.pitch - input.touchLook.y * dt * 1.9, -1.42, 1.42);
      }
    }

    const sprint = input.keys.has('ShiftLeft') || input.keys.has('ShiftRight');
    const jump = input.take('Space');

    if (input.right && sim.status === 'playing') {
      chargeAmount = Math.min(1, chargeAmount + dt * 1.4);
      audio?.charge?.(chargeAmount);
    }

    const prevX = sim.player.x;
    const prevZ = sim.player.z;

    stepSimulation(sim, dt, {
      forward,
      strafe,
      sprint,
      jump,
      fire: input.left || Boolean(input.touchFire),
    });

    handleSimulationEvents();

    // Footsteps scaled to stride length
    const movedDist = Math.hypot(sim.player.x - prevX, sim.player.z - prevZ);
    if (movedDist > 0.001 && sim.player.grounded) {
      stepAccumulator += movedDist;
      const stride = Math.max(0.85, sim.player.height * 0.95);
      if (stepAccumulator >= stride) {
        stepAccumulator = 0;
        const stepFreq = clamp(160 - (sim.player.height / MAX_HEIGHT) * 110, 42, 165);
        audio?.tone(stepFreq, 0.08, 0.09, 'triangle', stepFreq * 0.55);
      }
    }

    // Update arena & debris
    arena?.syncColliders(sim.colliders);
    arena?.update(dt);

    // Update enemy 3D models
    for (const enemy of sim.enemies) {
      const entry = ensureEnemyModel(enemy);
      entry.model.root.visible = enemy.alive;
      if (!enemy.alive) continue;
      entry.model.root.position.set(enemy.x, enemy.y, enemy.z);
      entry.model.root.rotation.y = enemy.facing;
      entry.model.update(dt, sim.time, {
        moving: enemy.moving,
        telegraph: enemy.telegraph,
        firing: enemy.firing > 0,
        stagger: enemy.stagger,
      });
    }

    // Update instanced enemy projectiles
    const projCount = Math.min(PROJ_CAP, sim.projectiles.length);
    for (let i = 0; i < projCount; i++) {
      const p = sim.projectiles[i];
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(p.radius);
      dummy.updateMatrix();
      projMesh.setMatrixAt(i, dummy.matrix);
      projHaloMesh.setMatrixAt(i, dummy.matrix);
      projColor.setHex(p.isBoss ? 0xff4590 : 0xffb85c);
      projMesh.setColorAt(i, projColor);
    }
    projMesh.count = projCount;
    projHaloMesh.count = projCount;
    if (projCount > 0) {
      projMesh.instanceMatrix.needsUpdate = true;
      projHaloMesh.instanceMatrix.needsUpdate = true;
      if (projMesh.instanceColor) projMesh.instanceColor.needsUpdate = true;
    }

    // Update camera, weapon viewmodel, and combat VFX
    recoilPitch *= Math.exp(-15 * dt);
    cameraShake = Math.max(0, cameraShake - dt * 2.2);
    hitMarkerTimer = Math.max(0, hitMarkerTimer - dt);
    toastTimer = Math.max(0, toastTimer - dt);
    muzzleLight.intensity *= Math.exp(-22 * dt);

    syncCamera(dt);
    muzzleLight.position.copy(camera.position);

    const speed = dt > 0 ? movedDist / dt : 0;
    weapon?.update(dt, {
      time: sim.time,
      charge: chargeAmount,
      energy: 100,
      reload: -1,
      deploy: 1,
      speed,
      sprinting: sprint,
      grounded: sim.player.grounded,
      reducedMotion: !getMotion(),
    });
    effects?.update(dt, sim.time);

    if (sim.status !== lastStatus) {
      lastStatus = sim.status;
      onStatusChange(sim.status, sim);
    }
  }

  function updateHud(q) {
    const p = sim.player;
    const mission = getMissionSummary(sim);
    const boss = sim.enemies.find((e) => e.isBoss);

    const setText = (sel, val) => {
      const el = q(sel);
      if (el) el.textContent = val;
    };

    setText('[data-hud="height"]', `${p.height.toFixed(2)} m`);
    setText('[data-hud="tier"]', p.tier.label);
    const heightBar = q('[data-hud="heightbar"]');
    if (heightBar) {
      const pct = clamp(((p.height - MIN_HEIGHT) / (MAX_HEIGHT - MIN_HEIGHT)) * 100, 0, 100);
      heightBar.style.width = `${pct.toFixed(1)}%`;
      heightBar.style.background = p.tier.color;
    }

    setText('[data-hud="power"]', `${p.firepowerMultiplier.toFixed(1)}x`);
    setText('[data-hud="damage"]', `${p.shotDamage} DMG`);
    setText('[data-hud="speed"]', `${p.moveSpeed.toFixed(1)} m/s`);
    setText('[data-hud="eye"]', `${p.eyeHeight.toFixed(2)} m`);

    setText('[data-hud="hp"]', `${Math.ceil(p.hp)}`);
    const hpBar = q('[data-hud="hpbar"]');
    if (hpBar) hpBar.value = p.hp;
    const invulnEl = q('[data-hud="invuln"]');
    if (invulnEl) invulnEl.hidden = p.invulnTimer <= 0;

    setText('[data-hud="phase"]', mission.title);
    setText('[data-hud="objective"]', mission.objective);
    setText('[data-hud="kills"]', `KILLS ${p.kills} · BREAK ${sim.brokenCount}`);

    const coverBadge = q('[data-hud="cover"]');
    if (coverBadge) coverBadge.hidden = !p.underFurniture;

    const bossPanel = q('[data-hud="boss-panel"]');
    if (bossPanel && boss) {
      const showBoss = boss.alive && (p.breachedOutdoors || sim.wallsBroken > 0 || sim.roofBroken > 0 || boss.hp < boss.maxHp);
      bossPanel.hidden = !showBoss;
      if (showBoss) {
        setText('[data-hud="boss-hp"]', `${Math.ceil(boss.hp)} / ${boss.maxHp}`);
        setText('[data-hud="boss-height"]', `BOSS ${BOSS_HEIGHT.toFixed(1)}m / YOU ${p.height.toFixed(1)}m`);
        const bossBar = q('[data-hud="boss-bar"]');
        if (bossBar) bossBar.value = (boss.hp / boss.maxHp) * 100;
      }
    }

    const hitEl = q('.ch2-hit');
    if (hitEl) {
      hitEl.hidden = hitMarkerTimer <= 0;
      hitEl.dataset.kind = hitMarkerKind;
    }

    const damageOverlay = q('.ch2-damage');
    if (damageOverlay) {
      damageOverlay.hidden = p.hurtFlash <= 0;
      damageOverlay.style.opacity = String(clamp(p.hurtFlash * 2.2, 0, 1));
    }

    const growthOverlay = q('.ch2-growth-aura');
    if (growthOverlay) {
      growthOverlay.hidden = p.growFlash <= 0;
      growthOverlay.style.opacity = String(clamp(p.growFlash * 1.4, 0, 1));
    }

    const toastEl = q('[data-hud="toast"]');
    if (toastEl) {
      toastEl.hidden = toastTimer <= 0 || !toastText;
      toastEl.textContent = toastText;
      toastEl.dataset.tone = toastTone;
    }

    const cross = q('.ch2-crosshair');
    if (cross) {
      cross.style.setProperty('--charge', chargeAmount.toFixed(2));
    }
  }

  function resize() {
    poseWeapon();
  }

  function stats() {
    const boss = sim.enemies.find((e) => e.isBoss);
    return {
      cameraMode: CAMERA_MODE,
      weaponEquipped: true,
      weaponLevel,
      status: sim.status,
      endReason: sim.endReason,
      time: Number(sim.time.toFixed(2)),
      player: {
        x: Number(sim.player.x.toFixed(2)),
        z: Number(sim.player.z.toFixed(2)),
        footY: Number(sim.player.footY.toFixed(2)),
        height: Number(sim.player.height.toFixed(2)),
        eyeHeight: Number(sim.player.eyeHeight.toFixed(2)),
        radius: Number(sim.player.radius.toFixed(2)),
        moveSpeed: Number(sim.player.moveSpeed.toFixed(2)),
        firepowerMultiplier: Number(sim.player.firepowerMultiplier.toFixed(2)),
        shotDamage: sim.player.shotDamage,
        hp: sim.player.hp,
        invulnTimer: Number(sim.player.invulnTimer.toFixed(2)),
        tier: sim.player.tier.id,
        underFurniture: sim.player.underFurniture,
        breachedOutdoors: sim.player.breachedOutdoors,
        eyeObstructed: isEyeObstructed(sim),
        kills: sim.player.kills,
        hitsTaken: sim.player.hitsTaken,
        maxHeightReached: Number(sim.player.maxHeightReached.toFixed(2)),
      },
      arena: {
        brokenCount: sim.brokenCount,
        wallsBroken: sim.wallsBroken,
        roofBroken: sim.roofBroken,
        furnitureBroken: sim.furnitureBroken,
        roofBreakHeight: ROOF_BREAK_HEIGHT,
      },
      boss: boss
        ? {
            name: boss.name,
            alive: boss.alive,
            hp: boss.hp,
            maxHp: boss.maxHp,
            height: boss.height,
          }
        : null,
      aliveEnemies: sim.enemies.filter((e) => e.alive).length,
    };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    clearWorldEntities();
    if (weapon) {
      camera.remove(weapon.root);
      weapon.dispose();
      weapon = null;
    }
    scene.remove(projMesh);
    scene.remove(projHaloMesh);
    scene.remove(muzzleLight);
    projGeo.dispose();
    projMat.dispose();
    projHaloGeo.dispose();
    projHaloMat.dispose();
  }

  return {
    get sim() {
      return sim;
    },
    get weapon() {
      return weapon;
    },
    build,
    update,
    updateHud,
    look,
    releaseCharge,
    cancelCharge,
    resize,
    stats,
    dispose,
  };
}
