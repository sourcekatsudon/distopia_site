import * as T from '../../vendor/three.module.js';
import { sculpt } from './sculpt.js';
import { buildBrood, buildDirector } from './brood.js';
import { COMBATANTS, ENEMY_DEFS } from './combat.js';

const PI = Math.PI,
  sides = [-1, 1];
const colors = {
  sniper: 0xff2645,
  soldier: 0xff3411,
  guardian: 0x12bcff,
  assassin: 0xff1952,
  drone: 0xff4019,
  guard: 0xff8c18,
  turret: 0xff4322,
  heavy: 0xff5412,
  hound: 0xff3257,
  spitter: 0x99ff12,
  director: 0xff135b,
};

// All actors face +Z. Rig transforms are shared by the visible geometry and ray tests.
export function createCombatRobot(type, { quality = 'high', seed = 1 } = {}) {
  if (!COMBATANTS[type]) type = 'soldier';
  const kit = sculpt(quality, colors[type]);
  const { root, uniforms, bake, hitMeshes, owned } = kit;
  root.name = COMBATANTS[type].name;
  const size = type === 'heavy' ? 1.52 : type === 'guard' ? 0.88 : type === 'guardian' ? 1.08 : 1;
  const rig = kit.pivot(root);
  rig.scale.setScalar(size);
  const fly = type === 'drone',
    machine = !!ENEMY_DEFS[type];
  const animate =
    type === 'director'
      ? buildDirector(kit, rig)
      : type === 'spitter' || type === 'hound'
        ? buildBrood(kit, rig, type)
        : fly || type === 'turret'
          ? buildProbe(kit, rig, fly)
          : buildSuit(kit, rig, type);
  bake(machine ? { head: 2, core: 2.2, limb: 0.8 } : { head: 1.7, core: 1.55, limb: 0.8 });
  // A soft projected contact patch anchors feet even when shadows are disabled.
  const patchGeo = new T.PlaneGeometry(1, 1),
    patchMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader:
        'varying vec2 p;void main(){p=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:
        'varying vec2 p;void main(){gl_FragColor=vec4(0.,.006,.012,.72*(1.-smoothstep(.03,.5,length(p))));}',
    });
  owned.add(patchGeo);
  owned.add(patchMat);
  const shadow = new T.Mesh(patchGeo, patchMat);
  shadow.rotation.x = -PI / 2;
  shadow.position.y = 0.018;
  shadow.userData.contact = true;
  const footprint = type === 'director' ? 3.8 : fly ? 1.38 : 1.78;
  shadow.scale.set(footprint, type === 'hound' || type === 'spitter' ? 2.56 : footprint * 0.69, 1);
  rig.add(shadow);
  let stride,
    walk,
    alert,
    kick,
    swing,
    dead = false;
  const offset = (seed * 2.39996) % (PI * 2);
  function update(dt, t, state = {}) {
    if (dead) return;
    const moving = state.moving ? 1 : 0;
    walk += (moving - walk) * (1 - Math.exp(-12 * dt));
    stride += dt * (type === 'assassin' || type === 'hound' ? 12 : type === 'heavy' ? 4 : 7.2) * walk;
    alert += ((state.telegraph > 0 ? 1 : 0) - alert) * (1 - Math.exp(-9 * dt));
    kick = state.firing ? 1 : kick * Math.exp(-dt * 13);
    swing = state.strike ? 1 : Math.max(0, swing - dt * 4);
    const hit = Math.min(1, Math.max(0, state.stagger || 0) * 6.25);
    uniforms.impact.value = hit * hit * 0.95;
    uniforms.plasma.value.setHex(state.hacked ? 0x25ffbe : colors[type]);
    uniforms.chargePower.value = 0.38 + alert * (3.6 + Math.cos(t * 26) * 1.2) + kick * 3.8;
    animate(t + offset, stride, walk, alert, hit, kick, Math.sin(swing * 2.37), state);
  }
  function reset() {
    if (dead) return;
    stride = offset;
    walk = alert = kick = swing = 0;
    for (const m of hitMeshes) {
      m.visible = true;
      delete m.userData.enemy;
    }
    root.visible = true;
    root.rotation.set(0, 0, 0);
    update(0, 0);
  }
  reset();
  return {
    root,
    hitMeshes,
    update,
    reset,
    dispose() {
      if (dead) return;
      dead = true;
      kit.dispose();
    },
  };
}

function buildSuit(k, rig, type) {
  const { pivot, block, loft, oval, link, drum, ring, curve } = k;
  const human = type === 'guard',
    heavy = type === 'heavy',
    shield = type === 'guardian',
    rush = type === 'assassin',
    scope = type === 'sniper';
  const plate = human
    ? 0xcd4021
    : rush
      ? 'carapace'
      : heavy
        ? 0xe4a541
        : scope
          ? 0x728199
          : shield
            ? 0x597fb7
            : 'enamel';
  const fabric = human ? 0x28333f : 'rubber',
    width = heavy ? 1.34 : rush || scope ? 0.85 : 1;
  const hips = pivot(rig, 0, 1.045, 0),
    chest = pivot(hips, 0, 0.06, 0),
    head = pivot(chest, 0, 0.93, 0.08);
  const legs = [],
    arms = [];
  loft(
    hips,
    'night',
    [
      [-0.17, 0.34, 0.22],
      [-0.06, 0.51, 0.24],
      [0.101, 0.48, 0.214],
      [0.174, 0.257, 0.163, -0.045],
    ],
    'body',
    0.35,
  );
  link(chest, fabric, [0, -0.04, 0], [0, 0.61, 0], 0.18, 0.24, 'body');
  for (let j = 0; j < 3; j++)
    block(
      chest,
      human ? 'night' : 'steel',
      [0, 0.117 + j * 0.097, 0.126],
      [0.286 + j * 0.016, 0.076, 0.143],
      [-0.09],
      'body',
      0.24,
    );
  loft(
    chest,
    fabric,
    [
      [-0.216, 0.45, 0.47, 0.478],
      [-0.08, 0.66 * width, 0.52, 0.476],
      [0.139, 0.59 * width, 0.472, 0.492],
      [0.201, 0.41, 0.272, 0.54],
    ],
    'body',
    0.32,
  );
  block(chest, 'steel', [0, 0.5, -0.226], [0.42, 0.487, 0.162], [0.06], 'body', 0.17);
  link(chest, 'black', [0, 0.681, 0], [0, 0.951, 0.083], 0.137, 0.113, 'body');
  drum(chest, 'steel', [0, 0.527, 0.236], 0.109, 0.049, undefined, 'body', 1, 10);
  drum(chest, 'lens', [0, 0.527, 0.267], 0.077, 0.054, undefined, 'core');
  ring(chest, 'light', [0, 0.527, 0.299], 0.057, 0.01, [], 'core');
  drum(chest, 'hot', [0, 0.527, 0.298], 0.029, 0.014, undefined, 'core');
  for (const s of sides) {
    const outer = s * width;
    block(
      chest,
      plate,
      [outer * 0.187, 0.563, 0.186],
      [0.251 * width, 0.218, 0.117],
      [0.07, s * 0.27, s * 0.198],
      'body',
      0.23,
    );
    block(
      chest,
      'night',
      [outer * 0.197, 0.414, 0.18],
      [0.209 * width, 0.107, 0.103],
      [0.16, s * 0.27, s * 0.197],
      'body',
    );
    block(
      chest,
      human ? 'rubber' : 'steel',
      [s * 0.222, 0.682, 0.131],
      [0.071, 0.18, 0.18],
      [0.27, s * 0.13, -s * 0.21],
      'body',
    );
    curve(
      chest,
      'steel',
      [
        [s * 0.242, 0.54, -0.173],
        [s * 0.197, 0.302, -0.176],
        [s * 0.173, 0.223, 0.056],
        [s * 0.161, 0.35, 0.164],
      ],
      0.029,
      'body',
    );
    if (human) {
      block(hips, 'rubber', [s * 0.232, 0.067, 0.112], [0.144, 0.176, 0.163], [0, s * 0.29, 0], 'body');
      block(hips, 'steel', [s * 0.235, 0.102, 0.177], [0.132, 0.069, 0.071], [0, s * 0.29, 0], 'body');
      for (let j = 0; j < 3; j++)
        block(chest, 'night', [s * (0.066 + j * 0.073), 0.296, 0.188], [0.062, 0.146, 0.066], [], 'body');
    }
    if (scope || rush || heavy) {
      const extent = heavy ? 0.68 : scope ? 0.53 : 0.72,
        height = heavy ? 1.23 : scope ? 1.39 : 1.09;
      link(
        chest,
        plate,
        [s * 0.198, 0.463, -0.214],
        [s * extent, height, -0.324],
        heavy ? 0.169 : 0.077,
        heavy ? 0.145 : 0.013,
        'armor',
        6,
      );
      link(chest, 'light', [s * 0.311, 0.682, -0.238], [s * extent, height, -0.305], 0.019, 0.009);
    }
    // Split knee, planted boot, and protective greave.
    const thigh = pivot(hips, s * 0.155, 0, 0),
      calf = pivot(thigh, 0, -0.46, 0);
    legs.push({ s, thigh, calf });
    const r = heavy ? 0.172 : rush ? 0.096 : 0.123;
    link(thigh, fabric, [0, 0.018, 0], [0, -0.448, 0], r, 0.081, 'limb');
    oval(thigh, human ? fabric : 'steel', [0, -0.2, 0], [r * 2.23, 0.413, r * 2.26], [], 'limb');
    block(
      thigh,
      human ? 'night' : plate,
      [s * r * 0.507, -0.214, 0.075],
      [r * 1.26, 0.275, r * 1.18],
      [0.185, s * 0.33, 0],
      'limb',
      0.24,
    );
    if (human) block(thigh, 'steel', [0, -0.311, 0.018], [0.255, 0.049, 0.242], [], 'limb');
    link(calf, 'rubber', [0, 0, 0], [0, -0.478, 0], 0.091, 0.065, 'limb');
    oval(calf, plate, [0, -0.016, 0.082], [0.205, 0.225, 0.149], [], 'limb');
    oval(calf, 'steel', [0, -0.015, 0.13], [0.143, 0.156, 0.086], [], 'limb');
    link(calf, human ? fabric : plate, [0, -0.108, 0.022], [0, -0.413, 0.008], r * 0.9, r * 0.6, 'limb');
    block(calf, 'black', [0, -0.48, 0.066], [r * 1.66, 0.156, 0.332], [], 'limb', 0.26);
    block(calf, 'steel', [0, -0.459, 0.155], [r * 1.66, 0.11, 0.189], [0.12], 'limb', 0.22);
    // Hinged pauldrons are separate removable armour regions.
    const arm = pivot(chest, outer * 0.377, 0.621, -0.024),
      fore = pivot(arm, 0, -0.359, 0);
    arms.push({ s, arm, fore });
    oval(arm, fabric, [0, -0.139, 0], [0.211, 0.473, 0.221], [], 'limb');
    const cap = heavy ? 0.47 : rush ? 0.245 : 0.316;
    loft(
      arm,
      plate,
      [
        [-0.179, 0.199, 0.224],
        [-0.029, cap, cap],
        [0.068, cap, cap * 0.97],
        [0.158, cap * 0.79, cap * 0.629],
      ],
      'armor',
      0.33,
      [s * 0.043, -0.014, 0],
      [0, 0, s * 0.277],
    );
    block(arm, 'night', [s * 0.052, 0.01, 0.154], [cap * 0.674, 0.066, 0.028], [0, 0, s * 0.277], 'armor');
    block(arm, 'light', [s * 0.056, 0.01, 0.169], [cap * 0.415, 0.017, 0.012], [0, 0, s * 0.277], 'armor');
    link(fore, 'night', [0, 0, 0], [0, -0.326, 0], 0.114, 0.078, 'limb');
    link(fore, human ? 'steel' : plate, [0, -0.056, 0], [0, -0.272, 0], r * 1.076, r * 0.81, 'limb', 8);
    oval(fore, 'black', [0, -0.363, 0], [0.168, 0.207, 0.195], [], 'limb');
    for (let j = 0; j < 3; j++)
      block(fore, 'steel', [s * 0.063, -0.314 - j * 0.043, 0.038], [0.074, 0.031, 0.112], [], 'limb');
    if (rush) {
      for (const q of [-1, 1])
        link(fore, 'light', [q * 0.079, -0.199, 0.035], [q * 0.112, -0.74, 0.24], 0.047, 0.002, 'limb', 5);
    } else if (s === -1 || heavy) {
      const pod = pivot(fore, 0, -0.43, 0.119);
      pod.rotation.x = PI / 2;
      const ext = scope ? 0.63 : heavy ? 0.423 : 0.258;
      loft(
        pod,
        'night',
        [
          [-0.262, 0.124, 0.117],
          [0, 0.19, 0.181],
          [ext - 0.04, 0.151, 0.151],
          [ext, 0.128, 0.123],
        ],
        'limb',
        0.24,
      );
      block(pod, 'steel', [0, 0.054, 0.018], [0.203, 0.087, 0.365], [], 'limb');
      ring(pod, 'light', [0, 0, ext + 0.004], 0.045, 0.014, [], 'limb');
      drum(pod, 'lens', [0, 0, ext], 0.039, 0.018, undefined, 'limb');
    }
  }
  // Security staff have a fabric hood, exposed lower face, wraparound optics and headsets.
  if (human) {
    oval(head, 'black', [0, 0, 0], [0.39, 0.458, 0.416], [], 'head');
    oval(head, 0xb77a59, [0, -0.061, 0.079], [0.323, 0.36, 0.337], [], 'head');
    oval(head, 0xc88961, [0, -0.065, 0.231], [0.069, 0.084, 0.067], [-0.26], 'head');
    oval(head, 0x533933, [0, -0.156, 0.143], [0.24, 0.16, 0.178], [], 'head');
    block(head, 0x462f2a, [0, -0.127, 0.235], [0.102, 0.014, 0.009], [], 'head');
    oval(head, 'night', [0, 0.122, -0.019], [0.439, 0.286, 0.491], [], 'head');
    block(head, plate, [0, 0.142, 0.146], [0.415, 0.084, 0.254], [0.12], 'head', 0.31);
    block(head, 'lens', [0, 0.041, 0.164], [0.387, 0.123, 0.141], [0.132], 'head', 0.29);
    for (const s of sides) {
      block(head, 'amber', [s * 0.101, 0.041, 0.236], [0.122, 0.021, 0.009], [0, 0, s * 0.087], 'head');
      drum(head, 'steel', [s * 0.209, 0.012, -0.037], 0.112, 0.073, [0, 0, PI / 2], 'head');
      drum(head, plate, [s * 0.246, 0.012, -0.037], 0.082, 0.032, [0, 0, PI / 2], 'head');
    }
    curve(
      head,
      'black',
      [
        [0.23, 0.006, 0],
        [0.227, -0.092, 0.118],
        [0.126, -0.151, 0.245],
        [0.063, -0.151, 0.259],
      ],
      0.014,
      'head',
    );
  } else {
    oval(head, 'night', [0, 0.028, -0.024], [0.421, 0.495, 0.45], [], 'head');
    loft(
      head,
      plate,
      [
        [-0.206, 0.297, 0.246, 0.078],
        [-0.081, 0.463, 0.356, 0.08],
        [0.094, 0.412, 0.387, 0.053],
        [0.173, 0.321, 0.387, 0.027],
        [0.251, 0.168, 0.271, -0.008],
      ],
      'head',
      0.37,
    );
    loft(
      head,
      'lens',
      [
        [0.127, 0.412, 0.095, 0.071],
        [0.195, 0.36, 0.113, 0.051],
        [0.258, 0.219, 0.09, 0.05],
      ],
      'head',
      0.28,
    );
    for (const s of sides) {
      block(head, 'light', [s * 0.064, 0.05, 0.26], [0.127, 0.026, 0.013], [0, 0, s * 0.212], 'head');
      block(
        head,
        'steel',
        [s * 0.148, -0.094, 0.166],
        [0.051, 0.14, 0.066],
        [0.201, s * 0.474, -s * 0.349],
        'head',
      );
      drum(head, 'steel', [s * 0.211, 0.02, -0.021], 0.123, 0.052, [0, 0, PI / 2], 'head', 1, 8);
    }
    if (scope) {
      drum(head, 'night', [0, 0.048, 0.263], 0.128, 0.175, undefined, 'head');
      ring(head, 'light', [0, 0.048, 0.358], 0.101, 0.013, [], 'head');
      oval(head, 'hot', [0, 0.048, 0.35], [0.101, 0.101, 0.06], [], 'head');
    } else block(head, 'hot', [0, 0.034, 0.265], [0.03, rush ? 0.278 : 0.053, 0.013], [], 'head');
  }
  let barrier;
  if (shield) {
    barrier = pivot(chest, 0.12, 0.143, 0.74);
    for (const s of sides) {
      block(barrier, 'steel', [s * 0.609, 0, 0], [0.077, 1.31, 0.092], [], 'shield');
      block(barrier, 'light', [s * 0.609, 0, 0.051], [0.026, 1.256, 0.012], [], 'shield');
      for (const q of sides) {
        link(barrier, 'light', [s * 0.613, q * 0.64, 0], [s * 0.39, q * 0.915, 0], 0.022, 0.022, 'shield');
        link(barrier, 'light', [s * 0.39, q * 0.915, 0], [0, q * 0.915, 0], 0.022, 0.022, 'shield');
      }
    }
    const geo = new T.PlaneGeometry(1.22, 1.81),
      mat = new T.ShaderMaterial({
        transparent: true,
        side: T.DoubleSide,
        depthWrite: false,
        vertexShader:
          'varying vec2 p;void main(){p=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader:
          'varying vec2 p;void main(){vec2 a=abs(p);if(a.x+a.y*1.48>1.03)discard;float h=smoothstep(.45,.5,max(a.x,a.y));float grid=step(.949,fract((p.x+p.y*1.48)*17.));gl_FragColor=vec4(.025,.61,1.,.12+.37*h+.16*grid);}',
      });
    k.owned.add(geo);
    k.owned.add(mat);
    const field = new T.Mesh(geo, mat);
    field.userData = { part: 'shield', multiplier: 1 };
    k.hitMeshes.push(field);
    barrier.add(field);
  }
  return (t, phase, walk, alert, hit, kick, strike, state) => {
    const bob = Math.sin(t * 2) * 0.013;
    hips.position.y = 1.045 + bob - 0.048 * Math.abs(Math.cos(phase)) * walk - 0.065 * alert;
    hips.rotation.y = Math.sin(phase) * walk * 0.096;
    chest.rotation.set(
      0.078 + walk * 0.096 - hit * 0.28 + alert * 0.07 - kick * 0.057,
      -0.11 + 0.13 * Math.sin(phase) * walk + strike * 0.65,
      hit * -0.1,
    );
    head.rotation.set(-0.083 - alert * 0.13 + hit * 0.33, 0.116 + Math.sin(t * 1.71) * 0.086, 0);
    for (const { s, thigh, calf } of legs) {
      thigh.rotation.set(
        -0.245 + s * (0.122 + Math.sin(phase) * walk * 0.587),
        0,
        s * (0.155 + 0.076 * alert),
      );
      calf.rotation.x = 0.321 + walk * Math.max(0, s * Math.cos(phase)) * 0.66 + 0.17 * alert;
    }
    for (const { s, arm, fore } of arms) {
      const raised = s === -1 || heavy || shield;
      const punch = s === -1 ? strike : 0;
      const draw = state.punch && s === -1 ? alert : 0;
      const wind = rush ? 0.59 * alert : 0;
      arm.rotation.set(
        (rush ? 0.193 : raised ? -0.61 : -0.207) +
          draw * 0.76 -
          wind +
          walk * Math.sin(phase) * s * 0.204 -
          punch * 0.897,
        -s * 0.29,
        s * (0.291 + 0.24 * draw + wind),
      );
      fore.rotation.set(
        (rush ? -0.52 : raised ? -0.78 : -1.22) - 0.142 * alert + kick * 0.189 + punch * 0.716,
        0,
        -s * (raised ? 0.31 : 0.497),
      );
    }
    if (barrier) {
      const visible = state.shieldHP !== 0;
      barrier.visible = visible;
      for (const child of barrier.children) child.visible = visible;
    }
  };
}

function buildProbe(k, rig, fly) {
  const { pivot, loft, block, ring, drum, oval, link } = k;
  const hull = pivot(rig),
    wings = [];
  if (!fly) {
    for (let i = 0; i < 3; i++) {
      const leg = pivot(rig);
      leg.rotation.y = (2 * i * PI) / 3;
      link(leg, 'steel', [0, 1.08, 0.112], [0, 0.159, 0.72], 0.121, 0.074, 'limb');
      link(leg, 'brass', [0, 0.64, 0], [0, 0.177, 0.61], 0.066, 0.048, 'limb');
      block(leg, 'black', [0, 0.095, 0.69], [0.296, 0.19, 0.409], [], 'limb');
    }
    drum(rig, 'black', [0, 0.753, 0], 0.215, 0.9, [], 'body');
    for (let j = 0; j < 3; j++)
      drum(rig, j === 1 ? 'vermilion' : 'steel', [0, 0.897 + j * 0.114, 0], 0.332, 0.087, [], 'body');
  }
  oval(hull, 'night', [0, 0, 0], [0.856, 0.743, 0.87], [], 'body');
  loft(
    hull,
    fly ? 'enamel' : 'vermilion',
    [
      [-0.476, 0.346, 0.239, 0.091],
      [-0.21, 0.822, 0.391, 0.176],
      [0.148, 0.743, 0.347, 0.211],
      [0.346, 0.471, 0.193, 0.198],
    ],
    'armor',
    0.31,
  );
  drum(hull, 'steel', [0, 0, 0.292], 0.236, 0.19, undefined, 'head', 1, 12);
  drum(hull, 'lens', [0, 0, 0.378], 0.203, 0.116, undefined, 'core');
  ring(hull, 'light', [0, 0, 0.438], 0.158, 0.022, [], 'core');
  oval(hull, 'hot', [0, 0, 0.436], [0.158, 0.158, 0.094], [], 'core');
  for (const s of sides) {
    const wing = pivot(hull, s * 0.358, 0.073, -0.082);
    wings.push({ s, wing });
    drum(wing, 'steel', [s * 0.079, 0, 0], 0.137, 0.379, [0, 0, PI / 2], 'limb');
    if (fly) {
      const fan = pivot(wing, s * 0.377, 0.064, 0);
      ring(fan, 'night', [0, 0, 0], 0.262, 0.076, [PI / 2, 0, 0], 'limb');
      ring(fan, 'light', [0, 0, 0], 0.204, 0.017, [PI / 2, 0, 0], 'limb');
      for (let i = 0; i < 3; i++) {
        const a = i * 2.0944;
        link(fan, 'titanium', [0, 0, 0], [Math.sin(a) * 0.216, 0, Math.cos(a) * 0.216], 0.039, 0.022, 'limb');
      }
      link(wing, 'enamel', [s * 0.129, -0.025, -0.065], [s * 0.443, 0.453, -0.543], 0.126, 0.017, 'limb', 6);
      link(wing, 'steel', [s * 0.047, -0.09, 0.064], [s * 0.279, -0.379, 0.331], 0.082, 0.026, 'limb', 6);
      block(wing, 'light', [s * 0.27, -0.354, 0.306], [0.071, 0.059, 0.081], [], 'limb');
    } else {
      block(wing, 'steel', [s * 0.106, -0.078, 0], [0.331, 0.57, 0.711], [0, 0, -s * 0.127], 'limb', 0.24);
      for (let j = 0; j < 2; j++) {
        drum(wing, 'black', [s * 0.109, -0.229 + j * 0.255, 0.431], 0.108, 0.303, undefined, 'limb');
        ring(wing, 'light', [s * 0.109, -0.229 + j * 0.255, 0.584], 0.077, 0.016, [], 'limb');
      }
    }
  }
  return (t, phase, walk, alert, hit, kick) => {
    hull.position.set(0, (fly ? 1.68 + 0.081 * Math.sin(t * 2.46) : 1.482) + alert * 0.032, -kick * 0.083);
    hull.rotation.set(
      -0.052 + walk * 0.091 - kick * 0.153,
      Math.sin(t * 1.6) * 0.11,
      hit * 0.28 + (fly ? 0.108 * Math.sin(t * 2) : 0),
    );
    for (const { s, wing } of wings)
      wing.rotation.z = fly ? s * (0.16 + 0.147 * Math.sin(t * 4) + alert * 0.645) : 0;
  };
}
