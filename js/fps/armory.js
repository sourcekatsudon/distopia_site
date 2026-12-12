import { sculpt } from './sculpt.js';
import { weaponDefinition } from './weapon-defs.js';

const PI = Math.PI,
  clamp = (x) => Math.min(1, Math.max(0, x));
const accents = [0, 0x10ebff, 0x48ffbf, 0x17caff, 0x5799ff, 0xb18cff];

// Ceramic ARC series. All five silhouettes share a rotating light well, floating
// outer petals and a powered gauntlet. Nothing here determines damage or timing.
export function createWeaponModel(request = 1, { quality = 'high' } = {}) {
  const { level, id, capacity, charge: canCharge } = weaponDefinition(request);
  const { root, uniforms, pivot, loft, block, oval, drum, ring, curve, bake, dispose } = sculpt(
    quality,
    accents[level],
  );
  const short = level === 1,
    rapid = level === 2,
    omega = level === 5;
  const front = [0, -0.67, -1.07, -1.4, -1.55, -1.72][level],
    width = short ? 0.81 : rapid ? 0.94 : 1;
  const shell = rapid ? 'frost' : 'enamel',
    trim = omega ? 0xf8ba62 : rapid ? 'vermilion' : 'brass';
  const body = pivot(),
    carriage = pivot(body),
    rotor = pivot(carriage, 0, 0.002, 0.382),
    muzzle = pivot(carriage, 0, 0.025, front - 0.04);
  const cell = pivot(carriage),
    petals = [],
    satellites = [],
    track = pivot(carriage);
  carriage.scale.set(width, width, 1);
  loft(carriage, 'rubber', [
    [-0.24, 0.17, 0.22, -0.1],
    [-0.12, 0.23, 0.38, -0.15],
    [0.09, 0.21, 0.68, -0.26],
    [0.23, 0.2, 0.67, -0.24],
    [0.29, 0.16, 0.33, -0.14],
  ]);
  loft(
    carriage,
    'night',
    [
      [front + 0.05, 0.18, 0.18, 0.025],
      [-0.41, 0.235, 0.25, 0.01],
      [-0.23, 0.32, 0.32],
      [0.225, 0.352, 0.355],
      [0.345, 0.295, 0.284],
    ],
    '',
    0.32,
  );
  // Dorsal blades enclose the plasma channel, leaving a slit of light.
  for (const s of [-1, 1]) {
    const wing = pivot(carriage);
    petals.push({ s, wing });
    const caseStrip = (p, c, stations, round = 0.2) =>
      loft(
        p,
        c,
        stations.map(([z, w, h, y, x]) => [z, w, h, y, s * x]),
        '',
        round,
      );
    caseStrip(wing, 'steel', [
      [front, 0.034, 0.091, 0.04, 0.084],
      [front + 0.038, 0.068, 0.16, 0.04, 0.084],
      [-0.35, 0.087, 0.245, 0.015, 0.106],
      [-0.12, 0.068, 0.29, 0.006, 0.145],
    ]);
    caseStrip(wing, shell, [
      [front + 0.026, 0.042, 0.072, 0.081, 0.089],
      [front + 0.095, 0.083, 0.16, 0.067, 0.096],
      [-0.38, 0.126, 0.201, 0.07, 0.112],
      [-0.195, 0.125, 0.202, 0.052, 0.13],
      [-0.14, 0.07, 0.11, 0.038, 0.14],
    ]);
    caseStrip(wing, 'black', [
      [front + 0.06, 0.036, 0.025, 0.126, 0.092],
      [-0.39, 0.061, 0.035, 0.168, 0.104],
      [-0.225, 0.056, 0.035, 0.159, 0.117],
    ]);
    caseStrip(wing, 'light', [
      [front + 0.086, 0.012, 0.01, 0.141, 0.085],
      [-0.39, 0.014, 0.011, 0.187, 0.095],
      [-0.241, 0.01, 0.009, 0.177, 0.112],
    ]);
    for (let j = 0; j < (short ? 2 : rapid ? 6 : 4); j++) {
      const u = (j + 1) / (short ? 3 : rapid ? 7 : 5),
        x = 0.134 + 0.04 * u;
      block(
        wing,
        rapid ? 'night' : trim,
        [s * x, 0.078, (front + 0.09) * (1 - u) - 0.38 * u],
        [0.013, 0.087, 0.024],
        [0.36],
      );
    }
    // Rear housing with a separate floating cheek and heat shield.
    caseStrip(wing, shell, [
      [-0.226, 0.044, 0.086, 0.121, 0.13],
      [-0.144, 0.116, 0.176, 0.097, 0.13],
      [0.046, 0.134, 0.232, 0.081, 0.133],
      [0.214, 0.118, 0.237, 0.069, 0.134],
      [0.305, 0.083, 0.169, 0.05, 0.125],
      [0.329, 0.054, 0.143, 0.05, 0.119],
    ]);
    caseStrip(wing, 'night', [
      [-0.134, 0.07, 0.023, 0.169, 0.134],
      [0.065, 0.108, 0.024, 0.195, 0.143],
      [0.202, 0.098, 0.024, 0.181, 0.134],
      [0.245, 0.07, 0.018, 0.155, 0.126],
    ]);
    caseStrip(wing, shell, [
      [-0.119, 0.037, 0.032, 0.18, 0.134],
      [0.055, 0.08, 0.035, 0.207, 0.143],
      [0.166, 0.075, 0.03, 0.204, 0.138],
      [0.209, 0.044, 0.017, 0.189, 0.134],
    ]);
    caseStrip(wing, 'light', [
      [-0.202, 0.018, 0.019, 0.113, 0.161],
      [-0.078, 0.018, 0.013, 0.137, 0.193],
      [0.038, 0.015, 0.01, 0.157, 0.195],
    ]);
    caseStrip(wing, 'steel', [
      [-0.196, 0.013, 0.014, 0.121, 0.157],
      [-0.074, 0.01, 0.009, 0.085, 0.196],
      [0.014, 0.01, 0.009, 0.084, 0.202],
    ]);
    for (let i = 0; i < 8; i++)
      block(
        wing,
        'steel',
        [s * 0.201, 0.018, -0.051 + i * 0.012],
        [0.006, 0.019, 0.004 + (i % 3) * 0.001],
        [],
        '',
        0,
      );
    block(wing, 'black', [s * 0.203, 0.063, 0.044], [0.007, 0.086, 0.006], [0.33]);
    block(wing, 'steel', [s * 0.203, 0.038, 0.091], [0.008, 0.006, 0.058]);
    for (const z of [-0.079, 0.155]) {
      drum(wing, 'steel', [s * 0.198, 0.04, z], 0.015, 0.013, [0, 0, PI / 2], '', 1, 8);
      drum(wing, 'rubber', [s * 0.206, 0.04, z], 0.008, 0.004, [0, 0, PI / 2], '', 1, 6);
    }
    for (let j = 0; j < 3; j++)
      block(
        wing,
        omega ? trim : 'vermilion',
        [s * 0.2, 0.104, 0.099 + j * 0.028],
        [0.008, 0.055, 0.014],
        [0.33],
      );
    caseStrip(carriage, 'steel', [
      [-0.42, 0.055, 0.086, -0.11, 0.099],
      [-0.28, 0.136, 0.15, -0.119, 0.133],
      [0.15, 0.15, 0.146, -0.103, 0.133],
      [0.23, 0.092, 0.09, -0.11, 0.128],
    ]);
    caseStrip(carriage, 'black', [
      [-0.38, 0.02, 0.045, -0.093, 0.15],
      [-0.24, 0.022, 0.062, -0.097, 0.196],
      [0.122, 0.021, 0.056, -0.093, 0.2],
    ]);
    for (let i = 0; i < 6; i++)
      block(
        carriage,
        i === 5 ? 'amber' : 'titanium',
        [s * 0.212, -0.094, -0.195 + i * 0.052],
        [0.012, 0.054, 0.024],
        [0.36],
      );
    curve(
      carriage,
      trim,
      [
        [s * 0.13, -0.13, -0.39],
        [s * 0.173, -0.209, -0.25],
        [s * 0.175, -0.197, -0.06],
        [s * 0.12, -0.225, 0.059],
      ],
      0.017,
    );
  }
  // A suspended filament is exposed when the shell opens.
  drum(track, 'light', [0, 0, (front - 0.13) / 2], 0.052, -front - 0.085);
  for (let i = 0; i < 3; i++) {
    const pts = [];
    for (let j = 0; j <= 19; j++) {
      const a = j * 0.48 + (i * 2 * PI) / 3;
      pts.push([0.069 * Math.cos(a), 0.069 * Math.sin(a), front + (j * (-front - 0.18)) / 19]);
    }
    curve(track, i === 0 ? 'hot' : trim, pts, 0.011);
  }
  track.position.y = 0.085;
  for (let i = 0; i < (short ? 2 : 5); i++)
    ring(carriage, 'steel', [0, 0.069, front + 0.077 + i * 0.061], 0.102, 0.017);
  drum(carriage, 'lens', [0, 0.031, front], 0.094, 0.045);
  ring(carriage, 'light', [0, 0.032, front - 0.023], 0.079, 0.009);
  // Recessed rear turbine with a mechanical iris around the illuminated pupil.
  for (const [c, z, r, h] of [
    ['steel', 0.28, 0.189, 0.09],
    ['black', 0.339, 0.182, 0.063],
    [trim, 0.365, 0.169, 0.02],
    ['night', 0.381, 0.158, 0.02],
    ['lens', 0.392, 0.146, 0.016],
  ]) {
    drum(carriage, c, [0, 0, z], r, h, undefined, '', 1, 32);
  }
  for (const [r, t, c] of [
    [0.184, 0.008, 'frost'],
    [0.153, 0.005, 'light'],
    [0.117, 0.006, 'steel'],
    [0.084, 0.006, trim],
    [0.071, 0.006, 'light'],
  ])
    ring(carriage, c, [0, 0, 0.403], r, t);
  for (let i = 0; i < 32; i++) {
    const a = (i * PI) / 16;
    block(
      rotor,
      i % 8 === 0 ? 'hot' : i % 2 ? 'titanium' : 'steel',
      [0.134 * Math.sin(a), 0.134 * Math.cos(a), 0.023],
      [0.012, 0.027, 0.013],
      [0, 0, -a - 0.26],
    );
    if (i % 2 === 0)
      block(
        rotor,
        i % 4 === 0 ? 'light' : 'black',
        [0.099 * Math.sin(a), 0.099 * Math.cos(a), 0.024],
        [0.015, 0.026, 0.015],
        [0, 0, -a + 0.48],
      );
  }
  oval(cell, 'lens', [0, 0, 0.405], [0.134, 0.134, 0.053]);
  ring(cell, 'light', [0, 0, 0.43], 0.04, 0.005);
  oval(cell, 'hot', [0, 0, 0.43], [0.058, 0.058, 0.03]);
  // Enamel spine, contrast seam, small numbered cell display.
  loft(carriage, 'titanium', [
    [-0.276, 0.104, 0.046, 0.158],
    [-0.099, 0.162, 0.08, 0.173],
    [0.183, 0.211, 0.122, 0.186],
    [0.307, 0.197, 0.083, 0.178],
  ]);
  loft(carriage, shell, [
    [-0.239, 0.088, 0.037, 0.172],
    [-0.043, 0.121, 0.058, 0.194],
    [0.105, 0.171, 0.07, 0.207],
    [0.14, 0.17, 0.055, 0.21],
  ]);
  block(carriage, 'vermilion', [0, 0.238, 0.077], [0.165, 0.016, 0.024]);
  block(carriage, 'night', [0, 0.213, 0.246], [0.218, 0.119, 0.152], [-0.34]);
  block(carriage, 'lens', [0, 0.231, 0.309], [0.202, 0.105, 0.047], [-0.34]);
  const bars = pivot(carriage, 0, 0.236, 0.336),
    slots = short ? 6 : rapid ? 12 : 8;
  bars.rotation.x = -0.34;
  const meter = pivot(bars, -0.079, -0.027, 0.001);
  const segments = [];
  for (let i = 0; i < slots; i++) {
    const x = ((i + 0.5) * 0.158) / slots;
    block(bars, 'steel', [x - 0.079, -0.027, 0], [0.12 / slots, 0.012, 0.006], [], '', 0);
    block(meter, 'light', [x, 0, 0.003], [0.12 / slots, 0.012, 0.006], [], '', 0);
  }
  for (let i = 0; i < 3; i++) {
    const digit = pivot(bars, (i - 1) * 0.04, 0.012, 0.004);
    for (const [x, y] of [
      [0, 1],
      [1, 0.5],
      [1, -0.5],
      [0, -1],
      [-1, -0.5],
      [-1, 0.5],
      [0, 0],
    ]) {
      block(
        digit,
        'hot',
        [x * 0.013, y * 0.023, 0],
        x ? [0.005, 0.02, 0.004] : [0.022, 0.005, 0.004],
        [],
        '',
        0,
      );
    }
    segments.push(digit);
  }
  for (const s of [-1, 1]) block(bars, 'amber', [s * 0.077, 0.015, 0], [0.009, 0.023, 0.009]);
  for (let i = 0; i < level - 3; i++) {
    const z = -0.52 - i * 0.465,
      swarm = pivot(carriage, 0, 0.032, z);
    satellites.push(swarm);
    ring(swarm, 'brass', [0, 0, 0], 0.226, 0.014);
    ring(swarm, 'light', [0, 0, 0], 0.211, 0.008);
    for (let j = 0; j < 6; j++) {
      const angle = (j * PI) / 3,
        post = pivot(swarm);
      post.rotation.z = angle;
      loft(post, shell, [
        [-0.238, 0.035, 0.034, 0.221],
        [-0.104, 0.096, 0.075, 0.24],
        [0.044, 0.12, 0.084, 0.242],
        [0.118, 0.094, 0.067, 0.238],
        [0.143, 0.067, 0.042, 0.228],
      ]);
      block(post, 'night', [0, 0.277, 0.011], [0.079, 0.021, 0.149]);
      block(post, 'light', [0, 0.291, 0.019], [0.031, 0.009, 0.107]);
      block(post, trim, [0, 0.28, -0.075], [0.084, 0.021, 0.022]);
    }
  }
  // Gauntlet wraps around the active cell. The support wrist sweeps out on reload.
  const grip = pivot(body, 0.01, -0.29, 0.17);
  loft(
    grip,
    'rubber',
    [
      [-0.151, 0.186, 0.186, -0.04],
      [-0.032, 0.283, 0.316, -0.04],
      [0.173, 0.299, 0.344, -0.058],
      [0.256, 0.266, 0.253, -0.145],
      [0.53, 0.308, 0.367, -0.506, 0.129],
    ],
    '',
    0.38,
  );
  for (let i = 0; i < 3; i++) {
    oval(grip, 'night', [-0.102, -0.006 - i * 0.072, -0.029], [0.106, 0.089, 0.228], [0.046, -0.19, -0.22]);
  }
  oval(grip, 'black', [-0.1, -0.035, 0.105], [0.134, 0.123, 0.261], [0.24, 0.19, -0.19]);
  for (const [z, y, c] of [
    [0.237, -0.155, 'steel'],
    [0.265, -0.194, 'rubber'],
    [0.28, -0.225, trim],
    [0.31, -0.266, 'night'],
  ])
    drum(grip, c, [0.006, y, z], 0.179, 0.049, [2.51, 0, 0.17], '', 1, 14);
  const hand = pivot(body, -0.052, -0.2, short ? -0.175 : -0.466);
  loft(
    hand,
    'night',
    [
      [0.01, 0.194, 0.16, -0.094, -0.064],
      [0.186, 0.24, 0.234, -0.191, -0.157],
      [0.58, 0.28, 0.3, -0.49, -0.424],
    ],
    '',
    0.34,
  );
  for (const [d, c] of [
    [0.195, 'black'],
    [0.234, trim],
    [0.259, 'steel'],
    [0.33, 'night'],
  ]) {
    drum(hand, c, [-0.16 - (d - 0.195) * 0.72, -d, d], 0.147, 0.049, [0.87, 0, -0.56], '', 1, 12);
  }
  oval(hand, 'rubber', [0, -0.056, 0], [0.38, 0.24, 0.38], [-0.35, 0.04, -0.37]);
  oval(hand, 'steel', [-0.127, -0.033, 0.012], [0.13, 0.186, 0.252], [0.05, 0.19, -0.46]);
  for (let j = 0; j < 4; j++) {
    const z = -0.14 + j * 0.072;
    oval(hand, 'black', [0.109, 0.007, z], [0.14, 0.194, 0.084], [0, 0, 0.62]);
    oval(hand, 'night', [0.038, -0.111, z], [0.236, 0.107, 0.079], [0, 0, 0.38]);
  }
  oval(hand, 'rubber', [-0.115, 0.073, -0.085], [0.123, 0.124, 0.287], [-0.39, -0.09, 0.16]);
  oval(hand, 'steel', [-0.123, 0.081, -0.153], [0.12, 0.1, 0.145], [-0.39, -0.09, 0.16]);
  block(hand, 'vermilion', [-0.193, -0.036, 0.023], [0.025, 0.04, 0.106], [0, 0.09, -0.54]);
  if (short) hand.scale.setScalar(0.82);
  bake();
  // A single flowing cell meter, clipped by index count. Digit geometry is batched per display.
  const strip = meter.children[0].geometry;
  const displays = segments.map((o) => {
    const geo = o.children[0].geometry;
    return { geo, original: geo.index.array.slice() };
  });
  const masks = [63, 6, 91, 79, 102, 109, 125, 7, 127, 111];
  let glyphs = slots,
    shown = -1,
    recoil = 0,
    prime = 0,
    state = 'IDLE',
    dead = false,
    phase = 0;
  function update(
    dt,
    {
      time = 0,
      energy = capacity,
      charge = 0,
      reload = -1,
      reducedMotion = false,
      deploy = 1,
      speed = 0,
      sprinting = false,
      grounded = true,
    } = {},
  ) {
    if (dead) return;
    const replacing = reload >= 0,
      c = canCharge ? clamp(charge) : 0,
      swap = replacing ? Math.sin(PI * clamp(reload)) : 0;
    const motion = reducedMotion ? 0 : 1,
      stride = motion * clamp(speed / 5) * (grounded ? 1 : 0),
      dip = 1 - clamp(deploy);
    recoil *= Math.exp(-dt * 14);
    prime *= Math.exp(-dt * 16);
    phase += dt * (1 + 6 * c + recoil * 5) * motion;
    const t = time * motion,
      breath = Math.sin(t * 2) * 0.006;
    body.position.set(
      Math.sin(t * 8) * stride * 0.023 + Math.sin(t * 1.6) * 0.004 - swap * 0.066,
      breath + Math.cos(t * 16) * stride * 0.017 - 0.11 * dip - 0.046 * stride - 0.042 * swap,
      recoil * 0.079 + 0.035 * swap,
    );
    body.rotation.set(
      recoil * 0.082 - 0.23 * dip - 0.084 * stride + (sprinting ? -0.09 * stride : 0) + swap * 0.195,
      -0.25 * swap,
      0.025 * stride * Math.sin(t * 8) - 0.45 * swap - 0.14 * dip,
    );
    cell.position.z = 0.123 * swap;
    rotor.rotation.z = phase * 0.41 + swap * 4;
    track.rotation.z = phase * 2;
    hand.position.y = -0.2 - 0.18 * swap;
    hand.position.z = (short ? -0.175 : -0.466) + 0.42 * swap;
    for (const { s, wing } of petals) {
      wing.position.x = s * (0.057 * c + 0.033 * swap + 0.017 * recoil);
      wing.rotation.z = -s * (0.17 * c + 0.15 * swap);
      wing.rotation.y = -s * c * 0.042;
    }
    for (let i = 0; i < satellites.length; i++) {
      const sat = satellites[i];
      sat.rotation.z = phase * (i ? -0.69 : 0.59);
      sat.scale.x = sat.scale.y = 1 + c * 0.34 + recoil * 0.135;
    }
    uniforms.chargePower.value = 0.73 + c * 2 + prime + recoil + Math.sin(t * 3) * 0.09;
    const amount = replacing ? 0 : Math.max(0, Math.min(capacity, Math.ceil(energy)));
    if (amount !== shown) {
      shown = amount;
      glyphs = Math.ceil((amount / capacity) * slots);
      strip.setDrawRange(0, (glyphs * strip.index.count) / slots);
      for (let i = 0; i < 3; i++) {
        const value = Math.floor(amount / 10 ** (2 - i));
        const bits = value || i === 2 ? masks[value % 10] : 0;
        const { geo, original } = displays[i];
        let count = 0;
        for (let j = 0; j < 7; j++)
          if (bits & (1 << j)) {
            for (let k = 0; k < 36; k++) geo.index.array[count++] = original[j * 36 + k];
          }
        geo.index.needsUpdate = true;
        geo.setDrawRange(0, count);
      }
    }
    state = replacing ? 'RELOADING' : c ? 'CHARGING' : recoil > 0.12 ? 'FIRING' : 'IDLE';
  }
  update(0);
  return {
    root,
    muzzle,
    update,
    prepare() {
      if (!dead) prime = 1;
    },
    fire(power = 1) {
      if (!dead) recoil = Math.min(1.6, Math.sqrt(power));
    },
    inspect: () => ({
      level,
      id,
      capacity,
      glyphs,
      state,
      breathPosition: body.position.toArray(),
      evolution: satellites.length
        ? { totalReactors: 1 + satellites.length, limiterInstances: 6 * satellites.length }
        : null,
    }),
    dispose() {
      dead = true;
      dispose();
    },
  };
}
