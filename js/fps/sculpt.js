// Rigid assemblies are baked by pivot and hit region, not by colour.
// Finish (roughness, metalness, emission) travels with each vertex.
import * as T from '../../vendor/three.module.js';

export const finishes = {
  enamel: [0xe6e3d9, 0.35, 0.18],
  frost: [0xaebbc2, 0.4, 0.32],
  titanium: [0x83919d, 0.31, 0.73],
  black: [0x121723, 0.58, 0.26],
  rubber: [0x11121a, 0.86, 0.02],
  steel: [0x344355, 0.33, 0.74],
  night: [0x202633, 0.45, 0.57],
  brass: [0xca8a53, 0.29, 0.65],
  vermilion: [0xf34c19, 0.4, 0.25],
  bone: [0xffe1b6, 0.49, 0.08],
  hide: [0x722e45, 0.46, 0.08],
  tendon: [0xb95747, 0.33, 0.1],
  carapace: [0x352637, 0.24, 0.42],
  lens: [0x051322, 0.16, 0.57],
  light: [0xffffff, 0.22, 0.1, 1],
  hot: [0xffffff, 0.2, 0.1, 2],
  amber: [0xff7127, 0.3, 0.1, 3],
};
export function sculpt(quality, emission) {
  const low = quality === 'low',
    root = new T.Group(),
    hitMeshes = [],
    bins = new Map(),
    owned = new Set();
  const uniforms = {
    plasma: { value: new T.Color(emission) },
    chargePower: { value: 1 },
    impact: { value: 0 },
  };
  const material = new T.MeshStandardMaterial({ vertexColors: true });
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader =
      'attribute vec3 alloy; varying vec3 finishV,localV;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nfinishV=alloy;localV=position;',
      );
    s.fragmentShader =
      'varying vec3 finishV,localV; uniform vec3 plasma;uniform float chargePower,impact;\n' +
      s.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nroughnessFactor=finishV.x;',
        )
        .replace(
          '#include <metalnessmap_fragment>',
          '#include <metalnessmap_fragment>\nmetalnessFactor=finishV.y;',
        )
        .replace(
          '#include <opaque_fragment>',
          `
    // Broad overhead panels and a narrow warm kicker reflected by polished edges.
    vec3 eye=normalize(vViewPosition),r=reflect(-eye,normal);
    float fres=pow(1.-saturate(dot(normal,eye)),3.);
    float key=smoothstep(.53,.85,r.y)+.62*smoothstep(.83,.99,-r.x);
    float strip=1.-smoothstep(.015,.025+roughnessFactor*.23,abs(r.y-.26+r.x*.21));
    float gloss=pow(1.-roughnessFactor,2.);
    vec3 metalTint=mix(vec3(.53),diffuseColor.rgb,metalnessFactor*.65);
    outgoingLight+=vec3(.67,.85,1.)*metalTint*gloss*(key*.85+strip*.56+fres);
    outgoingLight+=vec3(1.,.54,.28)*smoothstep(.71,1.,r.x)*gloss*.37;
    outgoingLight+=diffuseColor.rgb*(.22+.19*normal.y);
    float grain=fract(52.982*fract(dot(floor(localV*860.),vec3(.06711,.00584,.1294))));
    outgoingLight*=.95+.1*grain;
    // Roll highlights off before bloom. Close targets are lit by both the
    // player's light and the overhead bars, so compress by peak to preserve hue.
    float peak=max(max(outgoingLight.r,outgoingLight.g),outgoingLight.b);
    outgoingLight/=1.+.98*max(0.,peak-.22);
    if(finishV.z>.5){
     vec3 tint=finishV.z>2.5?vec3(1.,.19,.028):plasma;
     outgoingLight=tint*(1.36+chargePower*.57);
     if(finishV.z>1.5&&finishV.z<2.5)outgoingLight+=chargePower*(tint*1.13+vec3(.31));
    }
    outgoingLight+=impact*vec3(1.,.32,.14)*(.3+fres);
    #include <opaque_fragment>`,
        );
  };
  owned.add(material);
  const geometries = new Map(),
    colors = new Map(),
    v = new T.Vector3(),
    matrix = new T.Matrix4(),
    normal = new T.Matrix3(),
    quat = new T.Quaternion(),
    angles = new T.Euler();
  function geometry(key, make) {
    if (!geometries.has(key)) geometries.set(key, make());
    return geometries.get(key);
  }
  function pivot(parent = root, x = 0, y = 0, z = 0) {
    const o = new T.Group();
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  }
  function add(p, geo, finish, xyz, scale, rot = [], part = '') {
    let parts = bins.get(p);
    if (!parts) {
      parts = new Map();
      bins.set(p, parts);
    }
    let data = parts.get(part);
    if (!data) {
      data = { pos: [], nor: [], rgb: [], spec: [], indices: [] };
      parts.set(part, data);
    }
    const [c, rough, metal, emit = 0] = finishes[finish] || [finish, 0.5, 0.24];
    if (!colors.has(c)) colors.set(c, new T.Color(c));
    const color = colors.get(c);
    if (rot.isQuaternion) quat.copy(rot);
    else quat.setFromEuler(angles.set(rot[0] || 0, rot[1] || 0, rot[2] || 0));
    matrix.compose(new T.Vector3(...xyz), quat, new T.Vector3(...scale));
    normal.getNormalMatrix(matrix);
    const { position, normal: n } = geo.attributes,
      offset = data.pos.length / 3;
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(matrix);
      data.pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).applyNormalMatrix(normal);
      data.nor.push(v.x, v.y, v.z);
      data.rgb.push(color.r, color.g, color.b);
      data.spec.push(rough, metal, emit);
    }
    if (geo.index) {
      for (const i of geo.index.array) data.indices.push(i + offset);
    } else for (let i = 0; i < position.count; i++) data.indices.push(i + offset);
  }
  // A loft follows local Z. Each station gives depth, width, height, Y and X.
  function loft(p, c, sections, part = '', round = 0.16, offset = [0, 0, 0], rot = []) {
    const verts = [],
      indices = [],
      per = low ? 2 : 4,
      N = 4 * per;
    for (const [z, w, h, y = 0, x = 0] of sections) {
      const rad = Math.min(w, h) * round;
      for (let q = 0; q < 4; q++)
        for (let i = 0; i < per; i++) {
          const theta = ((q + i / (per - 1)) * Math.PI) / 2;
          verts.push(
            x + (q === 0 || q === 3 ? 1 : -1) * (w / 2 - rad) + Math.cos(theta) * rad,
            y + (q < 2 ? 1 : -1) * (h / 2 - rad) + Math.sin(theta) * rad,
            z,
          );
        }
    }
    for (let j = 1; j < sections.length; j++)
      for (let i = 0; i < N; i++) {
        const a = (j - 1) * N + i,
          b = (j - 1) * N + ((i + 1) % N);
        indices.push(a, b, a + N, b, b + N, a + N);
      }
    for (const end of [0, 1]) {
      const k = verts.length / 3,
        from = end ? (sections.length - 1) * N * 3 : 0;
      verts.push(...verts.slice(from, from + N * 3));
      for (let i = 1; i < N - 1; i++)
        if (end) indices.push(k, k + i, k + i + 1);
        else indices.push(k, k + i + 1, k + i);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    add(p, g, c, offset, [1, 1, 1], rot, part);
    g.dispose();
  }
  function block(p, c, xyz, size, rot = [], part = '', bevel = 0.1) {
    if (bevel === 0)
      return add(
        p,
        geometry('box', () => new T.BoxGeometry()),
        c,
        xyz,
        size,
        rot,
        part,
      );
    const [w, h, d] = size,
      b = Math.min(...size) * bevel;
    loft(
      p,
      c,
      [
        [-d / 2, w - b, h - b],
        [-d / 2 + b * 0.5, w, h],
        [d / 2 - b * 0.5, w, h],
        [d / 2, w - b, h - b],
      ],
      part,
      bevel,
      xyz,
      rot,
    );
  }
  function oval(p, c, xyz, size, rot = [], part = '') {
    add(
      p,
      geometry('sphere', () => new T.SphereGeometry(0.5, low ? 9 : 16, low ? 6 : 11)),
      c,
      xyz,
      size,
      rot,
      part,
    );
  }
  function drum(
    p,
    c,
    xyz,
    r,
    length,
    rot = [Math.PI / 2, 0, 0],
    part = '',
    taper = 1,
    sides = low ? 12 : 24,
  ) {
    add(
      p,
      geometry('d' + taper + '/' + sides, () => new T.CylinderGeometry(taper, 1, 1, sides)),
      c,
      xyz,
      [r, length, r],
      rot,
      part,
    );
  }
  function ring(p, c, xyz, r, t, rot = [], part = '') {
    const key = 'r' + (t / r).toFixed(3);
    add(
      p,
      geometry(key, () => new T.TorusGeometry(1, t / r, low ? 5 : 8, low ? 20 : 40)),
      c,
      xyz,
      [r, r, r],
      rot,
      part,
    );
  }
  function link(p, c, a, b, r, r2 = r, part = '', sides = low ? 7 : 10) {
    const dir = new T.Vector3(...b).sub(new T.Vector3(...a)),
      h = dir.length();
    if (h < 1e-6) return;
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
    drum(
      p,
      c,
      a.map((x, i) => (x + b[i]) / 2),
      r,
      h,
      q,
      part,
      r2 / r,
      sides,
    );
  }
  function curve(p, c, points, r, part = '') {
    const g = new T.TubeGeometry(
      new T.CatmullRomCurve3(points.map((v) => new T.Vector3(...v))),
      low ? 7 : 14,
      r,
      low ? 5 : 8,
      false,
    );
    add(p, g, c, [0, 0, 0], [1, 1, 1], [], part);
    g.dispose();
  }
  function bake(multipliers = {}) {
    for (const [parent, parts] of bins)
      for (const [part, d] of parts) {
        const g = new T.BufferGeometry();
        owned.add(g);
        for (const [name, values] of [
          ['position', d.pos],
          ['normal', d.nor],
          ['color', d.rgb],
          ['alloy', d.spec],
        ])
          g.setAttribute(name, new T.Float32BufferAttribute(values, 3));
        g.setIndex(d.indices);
        g.computeBoundingSphere();
        const mesh = new T.Mesh(g, material);
        parent.add(mesh);
        if (part) {
          mesh.userData = { part, multiplier: multipliers[part] || 1 };
          hitMeshes.push(mesh);
        }
      }
    bins.clear();
    for (const g of geometries.values()) g.dispose();
    geometries.clear();
  }
  let dead = false;
  function dispose() {
    if (dead) return;
    dead = true;
    root.removeFromParent();
    for (const o of owned) o.dispose();
    root.clear();
  }
  return {
    low,
    root,
    owned,
    uniforms,
    pivot,
    block,
    loft,
    oval,
    drum,
    ring,
    link,
    curve,
    bake,
    hitMeshes,
    dispose,
  };
}
