// The organic line echoes the station's bone-white ceramic masks. Heads and
// mandibles pivot independently of the bounding circle used for navigation.
const sides = [-1, 1],
  PI = Math.PI;
export function buildBrood(k, rig, type) {
  const { pivot, oval, loft, link, curve } = k;
  const spit = type === 'spitter',
    height = spit ? 1.23 : 0.911;
  const thorax = pivot(rig, 0, height, 0),
    skull = pivot(thorax, 0, 0.107, 0.586),
    jaw = pivot(skull, 0, -0.106, 0.097);
  const limbs = [],
    sacs = [];
  loft(
    thorax,
    'hide',
    [
      [-0.967, 0.181, 0.258, -0.125],
      [-0.682, 0.513, 0.546, -0.042],
      [-0.261, 0.473, 0.479, -0.081],
      [0.146, 0.73, 0.718],
      [0.437, 0.526, 0.523, 0.086],
      [0.637, 0.32, 0.274, 0.11],
    ],
    'body',
    0.453,
  );
  for (let j = 0; j < 7; j++) {
    const z = -0.76 + j * 0.191,
      y = 0.208 + j * 0.031;
    oval(thorax, 'carapace', [0, y, z], [0.349, 0.194, 0.327], [-0.29], 'body');
    link(thorax, 'bone', [0, y + 0.06, z], [0, y + 0.278, z - 0.182], 0.084, 0.002, 'armor');
  }
  const tail = pivot(thorax, 0, -0.122, -0.799);
  curve(
    tail,
    'hide',
    [
      [0, 0, 0],
      [0.086, 0.032, -0.341],
      [0.388, 0.102, -0.718],
      [0.512, 0.405, -0.86],
    ],
    0.076,
    'limb',
  );
  link(tail, 'carapace', [0.51, 0.392, -0.858], [0.408, 0.612, -1.064], 0.104, 0.006, 'limb');
  for (const s of sides) {
    for (let j = 0; j < 5; j++) {
      const z = 0.274 - j * 0.185;
      curve(
        thorax,
        j === 0 ? 'bone' : 'carapace',
        [
          [s * 0.09, 0.331, z],
          [s * 0.321, 0.207, z + 0.019],
          [s * 0.341, -0.054, z - 0.061],
          [s * 0.251, -0.189, z - 0.174],
        ],
        0.044,
        'body',
      );
      oval(thorax, 'light', [s * 0.308, 0.136, z - 0.076], [0.08, 0.164, 0.077], [0.51, 0, 0], 'body');
    }
    if (spit) {
      for (let j = 0; j < 3; j++) {
        const pod = pivot(thorax, s * (0.321 + j * 0.053), 0.324 - j * 0.015, 0.253 - 0.374 * j);
        sacs.push(pod);
        oval(pod, 'carapace', [0, 0, 0], [0.44, 0.643, 0.512], [0.46, 0, -s * 0.245], 'body');
        oval(pod, 'light', [s * 0.059, 0.108, 0.07], [0.316, 0.528, 0.435], [0.46, 0, -s * 0.211], 'core');
        for (let i = 0; i < 3; i++)
          link(
            pod,
            'hide',
            [s * 0.201, -0.162, 0.081 - i * 0.09],
            [s * (0.111 - i * 0.028), 0.39, 0.187 - i * 0.089],
            0.034,
            0.015,
            'body',
          );
      }
    }
    for (const fore of [true, false]) {
      const top = pivot(thorax, s * (fore ? 0.32 : 0.225), 0.083, fore ? 0.293 : -0.603),
        sign = fore ? 1 : -1;
      const knee = pivot(top, s * 0.21, -height * 0.387, -sign * 0.268);
      limbs.push({ s, sign, top, knee });
      link(top, 'tendon', [0, 0, 0], [s * 0.21, -height * 0.387, -sign * 0.268], 0.181, 0.093, 'limb');
      oval(top, 'carapace', [s * 0.046, -0.026, 0], [0.316, 0.478, 0.429], [0.26, 0, 0.41 * s], 'limb');
      link(top, 'bone', [s * 0.129, 0.078, 0], [s * 0.264, 0.452, -0.254], 0.101, 0.003, 'armor');
      link(knee, 'carapace', [0, 0, 0], [0, -height * 0.433, sign * 0.285], 0.127, 0.064, 'limb');
      link(
        knee,
        'tendon',
        [s * 0.074, -0.065, 0],
        [s * 0.084, -height * 0.427, sign * 0.282],
        0.065,
        0.023,
        'limb',
      );
      link(
        knee,
        'hide',
        [0, -height * 0.398, sign * 0.253],
        [-s * 0.056, -height * 0.594 - 0.011, sign * 0.277 + 0.067],
        0.072,
        0.099,
        'limb',
      );
      for (let j = -1; j <= 1; j++)
        link(
          knee,
          'bone',
          [j * 0.065 - s * 0.054, -height * 0.594, sign * 0.277 + 0.067],
          [j * 0.109 - s * 0.052, -height * 0.603 - 0.057, sign * 0.277 + 0.242 - 0.026 * Math.abs(j)],
          0.049,
          0.003,
          'limb',
        );
    }
  }
  oval(skull, 'carapace', [0, 0.057, 0.102], [0.64, 0.558, 0.657], [], 'head');
  loft(
    skull,
    'bone',
    [
      [-0.158, 0.347, 0.171, 0.224],
      [0.023, 0.668, 0.248, 0.24],
      [0.277, 0.493, 0.184, 0.177],
      [0.476, 0.174, 0.151, 0.035],
    ],
    'head',
    0.375,
  );
  oval(skull, 'rubber', [0, -0.042, 0.253], [0.45, 0.262, 0.417], [], 'head');
  oval(skull, 'light', [0, -0.048, 0.384], [0.293, 0.153, 0.211], [], 'core');
  oval(jaw, 'hide', [0, -0.026, 0.191], [0.473, 0.146, 0.45], [], 'head');
  for (const s of sides) {
    link(skull, 'bone', [s * 0.197, 0.166, 0.194], [s * 0.485, 0.504, -0.303], 0.122, 0.007, 'head');
    link(skull, 'carapace', [s * 0.259, 0.002, 0.123], [s * 0.527, -0.089, -0.218], 0.114, 0.007, 'head');
    for (let i = 0; i < 3; i++)
      oval(
        skull,
        i === 0 ? 'hot' : 'light',
        [s * (0.116 + i * 0.072), 0.073 + i * 0.023, 0.387 - i * 0.061],
        [0.091 - i * 0.01, 0.067, 0.082],
        [0, 0, s * 0.31],
        'head',
      );
    for (let j = 0; j < 4; j++) {
      const x = s * (0.066 + j * 0.043),
        z = 0.43 - j * 0.038;
      link(
        skull,
        'bone',
        [x, 0.013, z],
        [x + 0.014 * s, j === 2 ? -0.178 : -0.096, z + 0.042],
        0.035,
        0.002,
        'head',
      );
      link(jaw, 'bone', [x, -0.009, z - 0.111], [x, 0.072, z - 0.092], 0.031, 0.002, 'head');
    }
  }
  return (t, phase, walk, alert, hit, kick, strike, state) => {
    const leap = state.state === 'LUNGE' ? 1 : 0;
    thorax.position.y =
      height + 0.021 * Math.sin(t * 3) + 0.042 * walk * Math.cos(phase * 2) - alert * 0.138 + leap * 0.094;
    thorax.rotation.x = 0.043 * walk * Math.sin(phase) + hit * 0.183 - kick * 0.257 - leap * 0.095;
    tail.rotation.y = 0.622 * Math.sin(t * 2.8);
    for (const { s, sign, top, knee } of limbs) {
      const p = phase + (s === sign ? 0 : PI);
      top.rotation.x = walk * Math.sin(p) * 0.471 + sign * (alert * 0.171 - leap * 0.536);
      knee.rotation.x = -sign * (Math.max(0, Math.cos(p)) * walk * 0.643 + alert * 0.394);
    }
    skull.rotation.set(
      -0.064 + Math.sin(t * 3) * 0.061 - alert * 0.306,
      0.137 * Math.sin(t * 1.972),
      0.093 * Math.sin(t * 1.55) + hit * 0.376,
    );
    jaw.rotation.x = 0.168 + 0.066 * Math.sin(t * 3) + 0.645 * alert + leap * 0.307;
    for (const pod of sacs) pod.scale.setScalar(1 + 0.034 * Math.sin(t * 4.7) + alert * 0.233 - kick * 0.133);
  };
}

// The Director is a suspended ceremonial effigy, with independent concentric
// rings and a folding mantle. Only the mask, body and vanes are solid targets.
export function buildDirector(k, rig) {
  const { pivot, loft, oval, block, drum, ring, link, curve } = k;
  const figure = pivot(rig, 0, 2.34, 0),
    crown = pivot(figure, 0, 0.402, -0.423),
    orbit = pivot(figure, 0, 0.402, -0.48);
  const mask = pivot(figure, 0, 0.495, 0.12),
    mantle = [];
  for (const [p, r, c] of [
    [crown, 1.28, 'brass'],
    [crown, 1.22, 'light'],
    [orbit, 1.482, 'brass'],
    [orbit, 1.6, 'light'],
  ])
    ring(p, c, [0, 0, 0], r, c === 'light' ? 0.012 : 0.042);
  for (let j = 0; j < 24; j++) {
    const a = (PI * j) / 12,
      x = Math.sin(a),
      y = Math.cos(a);
    block(
      crown,
      j % 3 ? 'brass' : 'enamel',
      [x * 1.355, y * 1.355, 0],
      [j % 3 ? 0.049 : 0.134, 0.159, 0.085],
      [0, 0, -a],
    );
    if (j % 3 === 0) {
      block(orbit, 'brass', [x * 1.594, y * 1.594, 0.018], [0.247, 0.247, 0.079], [0, 0, -a + 0.785]);
      block(orbit, 'hot', [x * 1.594, y * 1.594, 0.065], [0.135, 0.135, 0.018], [0, 0, -a + 0.785]);
    }
  }
  loft(
    figure,
    'carapace',
    [
      [-0.518, 0.456, 1.28, -0.398],
      [-0.14, 0.98, 1.807, -0.465],
      [0.142, 0.82, 1.632, -0.442],
      [0.41, 0.403, 0.984, -0.468],
    ],
    'body',
    0.387,
  );
  for (const s of sides) {
    for (let j = 0; j < 5; j++) {
      const blade = pivot(figure, s * (0.331 + 0.098 * j), -0.188 - j * 0.125, -0.133 * j);
      mantle.push({ s, j, blade });
      loft(
        blade,
        j % 2 ? 'brass' : 'enamel',
        [
          [-0.336, 0.206, 0.762, -0.244],
          [-0.028, 0.311, 1.072, -0.337],
          [0.246, 0.276, 1.259, -0.421],
          [0.473, 0.127, 1.461, -0.51],
        ],
        'armor',
        0.251,
      );
      link(blade, 'light', [0, 0.113, 0.482], [0, -1.134, 0.482], 0.023, 0.006);
    }
    for (let j = 0; j < 4; j++) {
      const x = s * (0.087 + j * 0.127);
      curve(
        figure,
        j % 2 ? 'brass' : 'hide',
        [
          [x, 0.062, 0.328],
          [x * 1.46, -0.767, 0.379],
          [x * 1.13, -1.343, 0.147],
          [x * 1.52, -1.799 - j * 0.094, -0.077],
        ],
        0.038,
        'limb',
      );
    }
  }
  drum(figure, 'lens', [0, -0.608, 0.442], 0.281, 0.151, undefined, 'core');
  ring(figure, 'brass', [0, -0.608, 0.527], 0.263, 0.037, [], 'core');
  ring(figure, 'light', [0, -0.608, 0.535], 0.189, 0.019, [], 'core');
  oval(figure, 'hot', [0, -0.608, 0.536], [0.165, 0.336, 0.165], [], 'core');
  oval(mask, 'lens', [0, 0, 0], [1.276, 1.581, 1.135], [], 'body');
  for (const s of sides) {
    loft(
      mask,
      'night',
      [
        [-0.25, 0.414, 1.167, 0.117, 0.312 * s],
        [0.064, 0.619, 1.56, 0.017, 0.347 * s],
        [0.319, 0.537, 1.473, -0.017, 0.31 * s],
        [0.531, 0.359, 1.169, -0.071, 0.226 * s],
        [0.621, 0.163, 0.885, -0.021, 0.125 * s],
      ],
      'head',
      0.371,
    );
    link(mask, 'enamel', [s * 0.303, 0.257, 0.55], [s * 0.617, 0.697, 0.058], 0.164, 0.071, 'head', 6);
    link(mask, 'enamel', [s * 0.433, -0.107, 0.486], [s * 0.119, -0.749, 0.291], 0.118, 0.031, 'head', 6);
    link(mask, 'brass', [s * 0.151, 0.36, 0.524], [s * 0.704, 1.18, -0.27], 0.173, 0.013, 'head', 6);
    link(mask, 'enamel', [s * 0.496, 0.064, 0.122], [s * 0.954, 0.685, -0.28], 0.177, 0.007, 'head');
    block(mask, 'lens', [s * 0.317, 0.04, 0.521], [0.601, 0.134, 0.173], [0, s * 0.554, s * 0.176], 'head');
    block(mask, 'light', [s * 0.317, 0.04, 0.626], [0.603, 0.036, 0.072], [0, s * 0.554, s * 0.176], 'head');
    for (let i = 0; i < 3; i++)
      block(
        mask,
        'brass',
        [s * (0.134 + i * 0.061), -0.277, 0.631 - i * 0.029],
        [0.023, 0.326 - i * 0.052, 0.039],
        [0.053, s * 0.24, s * 0.171],
        'head',
      );
  }
  oval(mask, 'light', [0, 0, 0.621], [0.068, 1.14, 0.073], [], 'core');
  ring(mask, 'brass', [0, 0.036, 0.721], 0.171, 0.033, [], 'core');
  oval(mask, 'hot', [0, 0.036, 0.721], [0.201, 0.201, 0.148], [], 'core');
  return (t, phase, walk, alert, hit, kick, strike) => {
    figure.position.y = 2.34 + Math.sin(t * 1.7) * 0.136 + alert * 0.168;
    figure.position.z = strike * 0.461 - kick * 0.231;
    crown.rotation.z = t * 0.124 + alert * 0.47;
    orbit.rotation.z = -t * 0.241 - alert * 0.61;
    orbit.rotation.y = Math.sin(t * 0.874) * 0.291;
    mask.rotation.set(
      0.05 + Math.sin(t * 1.435) * 0.057 + strike * 0.206 - kick * 0.144,
      Math.sin(t * 0.741) * 0.152,
      0.088 * Math.sin(t * 1.16),
    );
    for (const { s, j, blade } of mantle)
      blade.rotation.z =
        s * (0.234 + j * 0.169 + 0.06 * Math.sin(t * 2 + j * 0.61) + alert * 0.553 + strike * 0.281);
  };
}
