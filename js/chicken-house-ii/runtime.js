import * as THREE from '../../vendor/three.module.js';
import { SynthAudio } from '../fps/audio.js';
import { InputController } from '../fps/input.js';
import { deviceProfile } from '../fps/device-profile.js';
import { createPresentation } from '../fps/presentation.js';
import { createChickenHouseIIGame } from './game.js';

function createTouchControls(host, input, { active, onReleaseCharge, onCancelCharge, onPause }) {
  const root = document.createElement('div');
  root.className = 'ch2-touch';
  root.innerHTML = [
    '<div class="ch2-stick ch2-move-stick" role="button" aria-label="移動スティック"><i></i><span>MOVE</span></div>',
    '<div class="ch2-stick ch2-look-stick" role="button" aria-label="照準スティック"><i></i><span>AIM</span></div>',
    '<button type="button" class="ch2-tbtn ch2-tfire" aria-label="射撃">FIRE</button>',
    '<button type="button" class="ch2-tbtn ch2-tcharge" aria-label="チャージ射撃">CHG</button>',
    '<button type="button" class="ch2-tbtn ch2-tjump" aria-label="ジャンプ">JMP</button>',
    '<button type="button" class="ch2-tbtn ch2-tpause" aria-label="一時停止">Ⅱ</button>',
  ].join('');
  host.append(root);

  input.touchMove = { x: 0, y: 0 };
  input.touchLook = { x: 0, y: 0 };
  input.touchFire = false;

  const pointers = new Map();
  const listeners = [];
  const listen = (el, ev, fn) => {
    el.addEventListener(ev, fn, { passive: false });
    listeners.push(() => el.removeEventListener(ev, fn));
  };
  const capture = (el, e) => {
    try {
      el.setPointerCapture(e.pointerId);
    } catch {}
  };

  const axes = {
    move: { value: input.touchMove, knob: root.querySelector('.ch2-move-stick i') },
    look: { value: input.touchLook, knob: root.querySelector('.ch2-look-stick i') },
  };

  const steer = (e, p) => {
    const a = axes[p.kind];
    let x = (e.clientX - p.x) / 42;
    let y = (e.clientY - p.y) / 42;
    const len = Math.hypot(x, y);
    const amt = Math.min(1, Math.max(0, (len - 0.14) / 0.86));
    if (len > 0.14) {
      x = (x / len) * amt;
      y = (y / len) * amt;
    } else {
      x = 0;
      y = 0;
    }
    a.value.x = x;
    a.value.y = y;
    a.knob.style.transform = `translate(${x * 34}px, ${y * 34}px)`;
  };

  for (const [kind, sel] of [
    ['move', '.ch2-move-stick'],
    ['look', '.ch2-look-stick'],
  ]) {
    const el = root.querySelector(sel);
    listen(el, 'pointerdown', (e) => {
      if (!active()) return;
      e.preventDefault();
      capture(el, e);
      const r = el.getBoundingClientRect();
      const p = { kind, x: r.left + r.width / 2, y: r.top + r.height / 2 };
      pointers.set(e.pointerId, p);
      steer(e, p);
    });
  }

  listen(root, 'pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p || !active() || !axes[p.kind]) return;
    e.preventDefault();
    steer(e, p);
  });

  const fireBtn = root.querySelector('.ch2-tfire');
  listen(fireBtn, 'pointerdown', (e) => {
    if (!active()) return;
    e.preventDefault();
    capture(fireBtn, e);
    pointers.set(e.pointerId, { kind: 'fire' });
    input.touchFire = true;
  });

  const chgBtn = root.querySelector('.ch2-tcharge');
  listen(chgBtn, 'pointerdown', (e) => {
    if (!active()) return;
    e.preventDefault();
    capture(chgBtn, e);
    pointers.set(e.pointerId, { kind: 'charge' });
    input.right = true;
  });

  const jmpBtn = root.querySelector('.ch2-tjump');
  listen(jmpBtn, 'pointerdown', (e) => {
    if (!active()) return;
    e.preventDefault();
    input.pressed.add('Space');
  });

  const pauseBtn = root.querySelector('.ch2-tpause');
  listen(pauseBtn, 'pointerdown', (e) => {
    e.preventDefault();
    if (active()) onPause();
  });

  const release = (e, cancelled) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    e.preventDefault();
    pointers.delete(e.pointerId);
    if (axes[p.kind]) {
      axes[p.kind].value.x = 0;
      axes[p.kind].value.y = 0;
      axes[p.kind].knob.style.transform = '';
    } else if (p.kind === 'fire') {
      input.touchFire = false;
    } else if (p.kind === 'charge') {
      const held = input.right;
      input.right = false;
      if (cancelled) onCancelCharge();
      else if (held && active()) onReleaseCharge();
    }
  };
  listen(root, 'pointerup', (e) => release(e, false));
  listen(root, 'pointercancel', (e) => release(e, true));
  listen(root, 'lostpointercapture', (e) => release(e, true));

  return {
    root,
    reset() {
      pointers.clear();
      input.touchFire = false;
      for (const a of Object.values(axes)) {
        a.value.x = 0;
        a.value.y = 0;
        a.knob.style.transform = '';
      }
    },
    dispose() {
      this.reset();
      listeners.forEach((fn) => fn());
      root.remove();
    },
  };
}

export function mountChickenHouseII(host) {
  const touchMode =
    window.matchMedia?.('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
  let storedQuality = 'high';
  try {
    storedQuality = localStorage.getItem('chicken-house-ii-quality') || 'high';
  } catch {}
  let profile = deviceProfile({ coarse: touchMode, requested: storedQuality });
  let qualityMode = profile.quality;
  let motionEnabled = !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const q = (sel) => host.querySelector(sel);
  const stage = q('.ch2-stage');
  const overlay = q('.ch2-overlay');
  const fallbackBox = q('.ch2-fallback');
  if (touchMode) host.classList.add('ch2-is-touch');

  // Initialize Three.js renderer
  const canvas = document.createElement('canvas');
  const ctxOpts = { antialias: qualityMode === 'high', powerPreference: 'high-performance', alpha: false };
  const gl = canvas.getContext('webgl2', ctxOpts) || canvas.getContext('webgl', ctxOpts);
  if (!gl) {
    if (fallbackBox) fallbackBox.hidden = false;
    if (overlay) overlay.hidden = true;
    return null;
  }

  const renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: qualityMode === 'high', powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, profile.maxDpr));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = qualityMode === 'high';
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.24;
  renderer.info.autoReset = false;
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', 'Chicken House II 一人称シューティング画面');
  stage.append(canvas);

  let presentation = createPresentation(renderer, { quality: qualityMode });

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0c1421);
  scene.fog = new THREE.FogExp2(0x101c2d, 0.0085);

  // Sky / Reflection Environment
  const envCanvas = document.createElement('canvas');
  envCanvas.width = 512;
  envCanvas.height = 256;
  const envCtx = envCanvas.getContext('2d');
  const grad = envCtx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#0a1224');
  grad.addColorStop(0.45, '#1d2f4a');
  grad.addColorStop(0.55, '#614145');
  grad.addColorStop(1, '#121822');
  envCtx.fillStyle = grad;
  envCtx.fillRect(0, 0, 512, 256);
  envCtx.fillStyle = '#ffd58a';
  envCtx.fillRect(60, 108, 120, 22);
  envCtx.fillStyle = '#58d6ff';
  envCtx.fillRect(320, 96, 95, 32);
  const envTex = new THREE.CanvasTexture(envCanvas);
  envTex.colorSpace = THREE.SRGBColorSpace;
  envTex.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromEquirectangular(envTex);
  scene.environment = envRT.texture;
  envTex.dispose();
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(76, window.innerWidth / window.innerHeight, 0.04, 300);
  camera.rotation.order = 'YXZ';
  scene.add(camera);

  const hemi = new THREE.HemisphereLight(0xaad4ff, 0x262028, 1.15);
  hemi.layers.enable(1);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffdfc2, 1.55);
  sun.position.set(28, 48, 22);
  sun.castShadow = qualityMode === 'high';
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -45;
  sun.shadow.camera.right = 45;
  sun.shadow.camera.top = 45;
  sun.shadow.camera.bottom = -45;
  sun.shadow.camera.near = 4;
  sun.shadow.camera.far = 140;
  sun.layers.enable(1);
  scene.add(sun);

  const rim = new THREE.DirectionalLight(0x52c8ff, 0.65);
  rim.position.set(-24, 18, -32);
  rim.layers.enable(1);
  scene.add(rim);

  const audio = new SynthAudio(0.45);
  let paused = true;
  let disposed = false;
  let raf = 0;
  let lastTime = 0;
  let elapsed = 0;

  const listeners = [];
  const listen = (target, type, fn, opts) => {
    target.addEventListener(type, fn, opts);
    listeners.push(() => target.removeEventListener(type, fn, opts));
  };

  let game = null;

  const input = new InputController(canvas, {
    active: () => !paused && !disposed && game?.sim.status === 'playing',
    onPause: () => pauseGame(),
    onRelease: () => game?.releaseCharge(),
    onLook: (dx, dy) => game?.look(dx, dy),
    onLockChange: (locked) => {
      if (!locked && !paused && !input.fallback && game?.sim.status === 'playing') {
        pauseGame();
      }
    },
  });

  const touch = touchMode
    ? createTouchControls(host, input, {
        active: () => !paused && !disposed && game?.sim.status === 'playing',
        onReleaseCharge: () => game?.releaseCharge(),
        onCancelCharge: () => game?.cancelCharge(),
        onPause: () => pauseGame(),
      })
    : null;

  function showOverlay(kind) {
    if (!overlay) return;
    const title = q('[data-overlay="title"]');
    const desc = q('[data-overlay="desc"]');
    const statsEl = q('[data-overlay="stats"]');
    const startBtn = q('[data-action="start"]');
    const dragBtn = q('[data-action="drag"]');
    const retryBtn = q('[data-action="retry"]');

    const s = game.stats();
    if (kind === 'start') {
      title.textContent = 'CHICKEN HOUSE II';
      desc.textContent =
        '常に一人称照準の身長変動FPS。敵を倒すたび巨大化＋火力増、被弾で縮小＋弱体。小さくなったら家具の下へ逃げ込んで撃ち返し、成長して壁と屋根を突き破り、屋外の12m級巨大ロボと同じ目線で撃ち合え！';
      statsEl.hidden = true;
      startBtn.hidden = false;
      startBtn.textContent = touchMode ? 'タッチ操作で出撃' : 'マウス照準で出撃';
      dragBtn.hidden = touchMode;
      retryBtn.hidden = true;
    } else if (kind === 'pause') {
      title.textContent = 'PAUSED';
      desc.textContent = `現在身長 ${s.player.height.toFixed(2)}m / 火力 ${s.player.firepowerMultiplier.toFixed(1)}x — 再開するか、即リトライできます。`;
      statsEl.hidden = true;
      startBtn.hidden = false;
      startBtn.textContent = touchMode ? '戦闘を再開' : 'マウス照準で再開';
      dragBtn.hidden = touchMode;
      retryBtn.hidden = false;
    } else if (kind === 'victory') {
      title.textContent = 'VICTORY // 巨大ロボ撃破！';
      desc.textContent = s.endReason || '屋外決戦に勝利しました。';
      statsEl.hidden = false;
      statsEl.textContent = `TIME ${s.time.toFixed(1)}s · MAX HEIGHT ${s.player.maxHeightReached.toFixed(2)}m · KILLS ${s.player.kills} · HITS ${s.player.hitsTaken}`;
      startBtn.hidden = true;
      dragBtn.hidden = true;
      retryBtn.hidden = false;
    } else if (kind === 'defeat') {
      title.textContent = 'DEFEAT // 戦闘不能';
      desc.textContent = `${s.endReason || '被弾により戦闘不能'}。テーブル下での退避や連続撃破で逆転を狙おう！`;
      statsEl.hidden = false;
      statsEl.textContent = `TIME ${s.time.toFixed(1)}s · MAX HEIGHT ${s.player.maxHeightReached.toFixed(2)}m · KILLS ${s.player.kills}`;
      startBtn.hidden = true;
      dragBtn.hidden = true;
      retryBtn.hidden = false;
    }

    overlay.dataset.kind = kind;
    overlay.hidden = false;
    (retryBtn.hidden ? startBtn : retryBtn).focus();
  }

  function pauseGame() {
    if (disposed || paused || game?.sim.status !== 'playing') return;
    paused = true;
    input.clear();
    touch?.reset();
    game?.cancelCharge();
    audio.pause();
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    showOverlay('pause');
  }

  async function startGame(useDrag = false) {
    if (disposed) return;
    if (game.sim.status !== 'playing') {
      game.build({ seed: 2026 });
    }
    input.fallback = useDrag || touchMode;
    input.clear();
    await audio.resume().catch(() => {});
    if (!input.fallback) {
      try {
        await canvas.requestPointerLock();
      } catch {
        // Fallback seamlessly to drag look if pointer lock is blocked
        input.fallback = true;
      }
    }
    paused = false;
    overlay.hidden = true;
    canvas.focus();
  }

  function retryGame() {
    if (disposed) return;
    const useDrag = input.fallback || touchMode;
    game.build({ seed: 2026 });
    game.updateHud(q);
    void startGame(useDrag);
  }

  game = createChickenHouseIIGame({
    scene,
    camera,
    input,
    touch,
    audio,
    touchMode,
    getQuality: () => qualityMode,
    getMotion: () => motionEnabled,
    onStatusChange(status) {
      if (status === 'victory' || status === 'defeat') {
        paused = true;
        input.clear();
        touch?.reset();
        game.cancelCharge();
        if (document.pointerLockElement === canvas) document.exitPointerLock();
        showOverlay(status);
      }
    },
  });

  game.build({ seed: 2026 });
  game.updateHud(q);
  showOverlay('start');

  // Two-pass rendering: world on layer 0, always-held 1st-person weapon on layer 1 (cleared depth)
  const drawWorld = () => {
    camera.layers.set(0);
    renderer.render(scene, camera);
  };
  const drawWeapon = () => {
    if (!game.weapon) return;
    const bg = scene.background;
    const prevNear = camera.near;
    const prevFar = camera.far;
    renderer.autoClear = false;
    renderer.shadowMap.autoUpdate = false;
    scene.background = null;
    camera.near = 0.04;
    camera.far = 24;
    camera.updateProjectionMatrix();
    camera.layers.set(1);
    renderer.clearDepth();
    try {
      renderer.render(scene, camera);
    } finally {
      camera.layers.set(0);
      camera.near = prevNear;
      camera.far = prevFar;
      camera.updateProjectionMatrix();
      scene.background = bg;
      renderer.autoClear = true;
      renderer.shadowMap.autoUpdate = true;
    }
  };

  function renderFrame() {
    renderer.info.reset();
    presentation.render(scene, camera, {
      drawWorld,
      drawWeapon,
      time: elapsed,
      stress: motionEnabled ? Math.min(1, game.sim.player.hurtFlash * 2.1) : 0,
    });
  }

  function frame(now) {
    if (disposed) return;
    raf = requestAnimationFrame(frame);
    const raw = lastTime ? (now - lastTime) / 1000 : 0;
    lastTime = now;
    const dt = Math.min(raw, 0.05);
    if (!paused && !document.hidden) {
      elapsed += dt;
      game.update(dt);
      game.updateHud(q);
    }
    renderFrame();
  }
  raf = requestAnimationFrame(frame);

  // Bind UI buttons & shortcuts
  listen(q('[data-action="start"]'), 'click', () => void startGame(false));
  listen(q('[data-action="drag"]'), 'click', () => void startGame(true));
  listen(q('[data-action="retry"]'), 'click', () => retryGame());
  listen(q('[data-action="hud-retry"]'), 'click', () => retryGame());
  listen(q('[data-action="hud-pause"]'), 'click', () => {
    if (paused) void startGame(input.fallback);
    else pauseGame();
  });

  const muteBox = q('[data-setting="mute"]');
  if (muteBox) {
    listen(muteBox, 'change', (e) => audio.setMuted(e.target.checked));
  }
  const motionBox = q('[data-setting="motion"]');
  if (motionBox) {
    motionBox.checked = motionEnabled;
    listen(motionBox, 'change', (e) => {
      motionEnabled = e.target.checked;
    });
  }
  const qualitySel = q('[data-setting="quality"]');
  if (qualitySel) {
    qualitySel.value = qualityMode;
    listen(qualitySel, 'change', (e) => {
      profile = deviceProfile({ coarse: touchMode, requested: e.target.value });
      qualityMode = profile.quality;
      e.target.value = qualityMode;
      try {
        localStorage.setItem('chicken-house-ii-quality', qualityMode);
      } catch {}
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, profile.maxDpr));
      renderer.shadowMap.enabled = qualityMode === 'high';
      sun.castShadow = qualityMode === 'high';
      presentation.dispose();
      presentation = createPresentation(renderer, { quality: qualityMode });
    });
  }

  listen(document, 'keydown', (e) => {
    if (disposed) return;
    if (e.code === 'KeyR' && (game.sim.status === 'victory' || game.sim.status === 'defeat')) {
      e.preventDefault();
      retryGame();
    }
  });

  listen(window, 'resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    presentation.resize();
    game.resize();
  });

  const api = {
    stats: () => game.stats(),
    retry: () => retryGame(),
    start: (drag = true) => startGame(drag),
    pause: () => pauseGame(),
    get sim() {
      return game.sim;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(raf);
      listeners.forEach((fn) => fn());
      input.dispose();
      touch?.dispose();
      audio.dispose();
      game.dispose();
      envRT.dispose();
      presentation.dispose();
      renderer.dispose();
      canvas.remove();
      delete window.CHICKEN_HOUSE_II;
    },
  };

  window.CHICKEN_HOUSE_II = api;
  return api;
}

if (typeof document !== 'undefined') {
  const host = document.getElementById('ch2-root');
  if (host) {
    mountChickenHouseII(host);
  }
}
