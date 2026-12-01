// ─────────────────────────────────────────────────────────────
//  ПИК-ПИК 3D: процедурные модели персонажей, препятствий, башен.
//  Каждый персонаж собирается из примитивов по Look.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import type { CharacterDef, Look, ObstacleKind } from './data';

export interface CharModel {
  root: THREE.Group;
  body: THREE.Mesh;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  head: THREE.Group;
  leftLeg?: THREE.Mesh;
  rightLeg?: THREE.Mesh;
  bobT: number;
}

const mat = (color: string, opts: { flat?: boolean; emissive?: string; emissiveIntensity?: number; rough?: number } = {}) => {
  const m = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    roughness: opts.rough ?? 0.65,
    metalness: 0.05,
    flatShading: opts.flat ?? false,
    emissive: opts.emissive ? new THREE.Color(opts.emissive) : new THREE.Color(0, 0, 0),
    emissiveIntensity: opts.emissiveIntensity ?? 0,
  });
  return m;
};

const sphereGeo = (rx: number, ry: number, rz: number, seg = 24) => {
  const g = new THREE.SphereGeometry(1, seg, Math.max(10, Math.floor(seg * 0.7)));
  g.scale(rx, ry, rz);
  return g;
};

/** форма тела → пропорции эллипсоида */
function bodyDims(look: Look): [number, number, number] {
  switch (look.shape) {
    case 'round': return [1.0, 1.1, 1.0];
    case 'tall': return [0.85, 1.5, 0.85];
    case 'wide': return [1.35, 0.95, 1.1];
    case 'long': return [1.5, 0.8, 0.85];
  }
}

function makeEyes(head: THREE.Group, look: Look, headR: number) {
  const eyeR = 0.17 * look.eyeSize;
  const whiteMat = mat('#ffffff', { rough: 0.25 });
  const pupilMat = mat('#101018', { rough: 0.15 });
  // глаза на верхне-передней части головы — видны сверху
  const off = headR * 0.62;
  const ey = headR * 0.55;
  const ez = headR * 0.62;
  for (const sx of [-1, 1]) {
    // белок — чуть сплюснутая полусфера, торчит наружу
    const wGeo = new THREE.SphereGeometry(eyeR, 16, 10);
    const w = new THREE.Mesh(wGeo, whiteMat);
    w.position.set(sx * off, ey, ez);
    w.scale.set(1, 1.05, 0.8);
    head.add(w);
    // зрачок — тёмный, спереди белка
    const p = new THREE.Mesh(new THREE.SphereGeometry(eyeR * 0.62, 12, 8), pupilMat);
    p.position.set(sx * off, ey, ez + eyeR * 0.55);
    head.add(p);
    // блик-подсветка (маленький белый шарик на зрачке)
    const shine = new THREE.Mesh(new THREE.SphereGeometry(eyeR * 0.2, 6, 5), mat('#ffffff', { rough: 0 }));
    shine.position.set(sx * off - eyeR * 0.18, ey + eyeR * 0.22, ez + eyeR * 0.7);
    head.add(shine);
  }
}

function makeBeak(head: THREE.Group, look: Look, headR: number) {
  if (look.kind === 'beast') {
    // морда-нос: маленький шарик спереди
    const nose = new THREE.Mesh(sphereGeo(0.22, 0.18, 0.22, 12), mat(look.beak));
    nose.position.set(0, -0.05 * headR, headR * 1.05);
    head.add(nose);
    return;
  }
  const g = new THREE.ConeGeometry(0.18, 0.55, 8);
  g.rotateX(Math.PI / 2);
  const beak = new THREE.Mesh(g, mat(look.beak, { rough: 0.4 }));
  beak.position.set(0, -0.05 * headR, headR * 1.1);
  head.add(beak);
  // нижняя часть клюва
  const g2 = new THREE.ConeGeometry(0.16, 0.4, 8);
  g2.rotateX(Math.PI / 2);
  const lower = new THREE.Mesh(g2, mat(look.beak, { rough: 0.45 }));
  lower.position.set(0, -0.18 * headR, headR * 1.0);
  lower.scale.y = 0.6;
  head.add(lower);
}

function makeCrest(head: THREE.Group, look: Look) {
  switch (look.crest) {
    case 'comb': {
      const g = new THREE.BoxGeometry(0.16, 0.4, 0.5);
      const c = new THREE.Mesh(g, mat(look.accent));
      c.position.set(0, 0.95, 0.05);
      c.rotation.x = -0.15;
      head.add(c);
      break;
    }
    case 'feather': {
      for (let i = -1; i <= 1; i++) {
        const g = new THREE.ConeGeometry(0.08, 0.5, 6);
        const f = new THREE.Mesh(g, mat(look.accent));
        f.position.set(i * 0.12, 0.9, -0.05);
        f.rotation.z = i * 0.25;
        head.add(f);
      }
      break;
    }
    case 'crown': {
      for (let i = 0; i < 5; i++) {
        const a = (i / 4 - 0.5) * 1.4;
        const g = new THREE.ConeGeometry(0.07, 0.35, 5);
        const spike = new THREE.Mesh(g, mat(look.accent, { emissive: look.accent, emissiveIntensity: 0.15 }));
        spike.position.set(Math.sin(a) * 0.3, 0.9, Math.cos(a) * 0.05);
        spike.rotation.z = -a * 0.5;
        head.add(spike);
      }
      break;
    }
  }
}

function makeEars(head: THREE.Group, look: Look, headR: number) {
  if (look.ears === 'none') return;
  const off = headR * 0.78;
  switch (look.ears) {
    case 'cat':
      for (const sx of [-1, 1]) {
        const g = new THREE.ConeGeometry(0.16, 0.45, 6);
        const e = new THREE.Mesh(g, mat(look.body));
        e.position.set(sx * off, headR * 0.95, -0.1 * headR);
        e.rotation.z = sx * 0.4;
        head.add(e);
      }
      break;
    case 'round':
      for (const sx of [-1, 1]) {
        const e = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), mat(look.body));
        e.position.set(sx * off, headR * 0.8, -0.05 * headR);
        e.scale.y = 0.7;
        head.add(e);
      }
      break;
    case 'tuft':
      for (const sx of [-1, 1]) {
        const g = new THREE.ConeGeometry(0.1, 0.4, 6);
        const e = new THREE.Mesh(g, mat(look.accent));
        e.position.set(sx * off, headR * 0.95, 0);
        e.rotation.z = sx * 0.5;
        head.add(e);
      }
      break;
    case 'horns':
      for (const sx of [-1, 1]) {
        const g = new THREE.ConeGeometry(0.08, 0.5, 6);
        const e = new THREE.Mesh(g, mat(look.beak, { rough: 0.3 }));
        e.position.set(sx * 0.6 * headR, headR * 0.85, -0.15 * headR);
        e.rotation.z = sx * 0.7;
        head.add(e);
      }
      break;
  }
}

function makeTail(root: THREE.Group, look: Look) {
  const z = -0.9;
  switch (look.tail) {
    case 'fan': {
      const g = new THREE.ConeGeometry(0.6, 0.3, 5);
      g.rotateX(-Math.PI / 2);
      const t = new THREE.Mesh(g, mat(look.accent));
      t.position.set(0, 0, z);
      t.scale.set(1, 0.3, 1);
      root.add(t);
      break;
    }
    case 'short': {
      const t = new THREE.Mesh(sphereGeo(0.35, 0.2, 0.35, 8), mat(look.accent));
      t.position.set(0, 0, z);
      root.add(t);
      break;
    }
    case 'bushy': {
      const t = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6), mat(look.accent, { rough: 0.95 }));
      t.position.set(0, -0.05, z);
      t.scale.set(1, 0.8, 1.2);
      root.add(t);
      break;
    }
    case 'long': {
      const g = new THREE.ConeGeometry(0.25, 1.0, 5);
      const t = new THREE.Mesh(g, mat(look.accent));
      t.position.set(0, -0.05, z - 0.3);
      t.rotation.x = -Math.PI / 2 - 0.3;
      root.add(t);
      break;
    }
    case 'fluffy': {
      const t = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), mat(look.accent, { rough: 1 }));
      t.position.set(0, 0, z - 0.1);
      t.scale.set(1, 1, 1.3);
      root.add(t);
      break;
    }
    case 'flat': {
      const g = new THREE.BoxGeometry(0.6, 0.08, 0.5);
      const t = new THREE.Mesh(g, mat(look.accent));
      t.position.set(0, 0.1, z);
      root.add(t);
      break;
    }
    case 'none': break;
  }
}

function makeWings(root: THREE.Group, look: Look): [THREE.Mesh, THREE.Mesh] {
  const size = look.wing === 'tiny' ? 0.5 : look.wing === 'big' ? 1.0 : 0.75;
  const g = new THREE.SphereGeometry(1, 8, 6);
  g.scale(0.18, size * 0.5, size * 0.7);
  const lw = new THREE.Mesh(g, mat(look.accent, { rough: 0.55 }));
  lw.position.set(-0.85, 0.15, -0.1);
  lw.rotation.z = 0.3;
  root.add(lw);
  const rw = lw.clone();
  rw.position.x = 0.85;
  rw.rotation.z = -0.3;
  root.add(rw);
  return [lw, rw];
}

function makeLegs(root: THREE.Group, look: Look): [THREE.Mesh, THREE.Mesh] | [] {
  if (look.kind === 'beast') {
    const len = look.legs === 'long' ? 0.7 : 0.45;
    const g = new THREE.CylinderGeometry(0.12, 0.1, len, 6);
    const lm = new THREE.Mesh(g, mat(look.beak, { rough: 0.4 }));
    lm.position.set(-0.25, -len / 2 - 0.3, 0);
    root.add(lm);
    const rm = new THREE.Mesh(g, mat(look.beak, { rough: 0.4 }));
    rm.position.set(0.25, -len / 2 - 0.3, 0);
    root.add(rm);
    return [lm, rm];
  }
  const len = look.legs === 'long' ? 0.6 : 0.35;
  const g = new THREE.CylinderGeometry(0.07, 0.06, len, 5);
  const lm = new THREE.Mesh(g, mat(look.beak, { rough: 0.4 }));
  lm.position.set(-0.2, -len / 2 - 0.3, 0);
  root.add(lm);
  const rm = new THREE.Mesh(g, mat(look.beak, { rough: 0.4 }));
  rm.position.set(0.2, -len / 2 - 0.3, 0);
  root.add(rm);
  // перепончатые лапки
  const footGeo = new THREE.SphereGeometry(0.13, 6, 4);
  footGeo.scale(1.3, 0.3, 1.6);
  const lf = new THREE.Mesh(footGeo, mat(look.beak));
  lf.position.set(-0.2, -len - 0.32, 0.05);
  root.add(lf);
  const rf = new THREE.Mesh(footGeo, mat(look.beak));
  rf.position.set(0.2, -len - 0.32, 0.05);
  root.add(rf);
  return [lm, rm];
}

export function buildCharacter(def: CharacterDef): CharModel {
  const look = def.look;
  const s = look.scale;
  const root = new THREE.Group();
  const [bx, by, bz] = bodyDims(look);
  // гладкое тело без flat-шейдинга
  const body = new THREE.Mesh(sphereGeo(bx * 0.9 * s, by * 0.75 * s, bz * 0.9 * s, 24), mat(look.body));
  body.position.y = 0.4 * s;
  root.add(body);
  // брюшко
  const belly = new THREE.Mesh(sphereGeo(bx * 0.7 * s, by * 0.55 * s, bz * 0.7 * s, 20), mat(look.belly));
  belly.position.set(0, 0.25 * s, 0.35 * s);
  root.add(belly);
  // голова
  const head = new THREE.Group();
  const headY = look.neck === 'long' ? 1.2 * s : 0.75 * s;
  head.position.set(0, headY, look.shape === 'long' ? 0.6 * s : 0.45 * s);
  const headR = look.kind === 'beast' ? 0.58 * s : 0.52 * s;
  const headMesh = new THREE.Mesh(sphereGeo(headR, headR, headR * 0.95, 22), mat(look.body));
  head.add(headMesh);
  makeEyes(head, look, headR);
  makeBeak(head, look, headR);
  makeCrest(head, look);
  makeEars(head, look, headR);
  if (look.mask) {
    const mask = new THREE.Mesh(sphereGeo(headR * 1.02, headR * 0.6, headR * 1.02, 18), mat(look.accent));
    mask.position.set(0, -0.05 * s, 0.1 * s);
    head.add(mask);
  }
  root.add(head);
  const [lw, rw] = makeWings(root, look);
  const legs = makeLegs(root, look);
  makeTail(root, look);
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return { root, body, leftWing: lw, rightWing: rw, head, leftLeg: legs[0], rightLeg: legs[1], bobT: 0 };
}

// ── препятствия ──────────────────────────────────────────────
const obstacleCache = new Map<string, THREE.BufferGeometry>();
function cached(key: string, geo: THREE.BufferGeometry): THREE.BufferGeometry {
  obstacleCache.set(key, geo);
  return geo;
}

export function buildObstacle(kind: ObstacleKind, color: string, color2: string): THREE.Group {
  const g = new THREE.Group();
  const m1 = mat(color, { rough: 0.8 });
  const m2 = mat(color2, { rough: 0.8 });
  switch (kind) {
    case 'tree': {
      const trunk = new THREE.Mesh(cached('tree-trunk', new THREE.CylinderGeometry(0.28, 0.4, 2.4, 6)), mat('#6b4a2a', { rough: 0.9 }));
      trunk.position.y = 1.2;
      g.add(trunk);
      for (let i = 0; i < 3; i++) {
        const r = 1.8 - i * 0.4;
        const cone = new THREE.Mesh(cached('tree-c' + i, new THREE.ConeGeometry(r, 1.6, 7)), i === 0 ? m1 : m2);
        cone.position.y = 2.2 + i * 0.9;
        g.add(cone);
      }
      break;
    }
    case 'pine': {
      const trunk = new THREE.Mesh(cached('pine-trunk', new THREE.CylinderGeometry(0.22, 0.32, 1.8, 5)), mat('#5a3d22'));
      trunk.position.y = 0.9;
      g.add(trunk);
      for (let i = 0; i < 4; i++) {
        const cone = new THREE.Mesh(cached('pine-c' + i, new THREE.ConeGeometry(1.4 - i * 0.3, 1.3, 6)), m1);
        cone.position.y = 1.4 + i * 0.7;
        g.add(cone);
      }
      break;
    }
    case 'palm': {
      const trunk = new THREE.Mesh(cached('palm-trunk', new THREE.CylinderGeometry(0.2, 0.35, 3.5, 6)), mat('#8a6a3a'));
      trunk.position.y = 1.75;
      trunk.rotation.z = 0.1;
      g.add(trunk);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const leaf = new THREE.Mesh(cached('palm-l', new THREE.ConeGeometry(0.3, 2.0, 4)), m1);
        leaf.position.set(Math.cos(a) * 0.8, 3.4, Math.sin(a) * 0.8);
        leaf.rotation.z = Math.PI / 2 - 0.3;
        leaf.rotation.y = a;
        g.add(leaf);
      }
      break;
    }
    case 'rock': {
      const r = new THREE.Mesh(cached('rock', new THREE.DodecahedronGeometry(1.0, 0)), m1);
      r.position.y = 0.6;
      r.scale.set(1.2, 0.8, 1.1);
      g.add(r);
      break;
    }
    case 'crate': {
      const c = new THREE.Mesh(cached('crate', new THREE.BoxGeometry(1.3, 1.3, 1.3)), m1);
      c.position.y = 0.65;
      g.add(c);
      const edge = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.12, 1.4), m2);
      edge.position.y = 0.65;
      g.add(edge);
      break;
    }
    case 'hay': {
      const h = new THREE.Mesh(cached('hay', new THREE.CylinderGeometry(1.1, 1.1, 1.4, 8)), m1);
      h.position.y = 0.7;
      g.add(h);
      break;
    }
    case 'crystal': {
      const c = new THREE.Mesh(cached('crystal', new THREE.OctahedronGeometry(0.9, 0)), mat(color, { emissive: color, emissiveIntensity: 0.4, rough: 0.2 }));
      c.position.y = 1.0;
      c.scale.set(0.7, 1.4, 0.7);
      g.add(c);
      const c2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0), mat(color2, { emissive: color2, emissiveIntensity: 0.3 }));
      c2.position.set(0.6, 0.5, 0.3);
      g.add(c2);
      break;
    }
    case 'cactus': {
      const body = new THREE.Mesh(cached('cactus', new THREE.CylinderGeometry(0.4, 0.45, 2.5, 6)), m1);
      body.position.y = 1.25;
      g.add(body);
      for (const sx of [-1, 1]) {
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.28, 1.0, 5), m1);
        arm.position.set(sx * 0.5, 1.4, 0);
        arm.rotation.z = sx * 0.9;
        g.add(arm);
      }
      break;
    }
    case 'pillar': {
      const p = new THREE.Mesh(cached('pillar', new THREE.CylinderGeometry(0.5, 0.55, 3.5, 8)), m1);
      p.position.y = 1.75;
      g.add(p);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.3, 1.3), m2);
      cap.position.y = 3.5;
      g.add(cap);
      break;
    }
    case 'mushroom': {
      const stem = new THREE.Mesh(cached('mushroom-s', new THREE.CylinderGeometry(0.22, 0.28, 1.2, 6)), mat('#e8e0d0'));
      stem.position.y = 0.6;
      g.add(stem);
      const cap = new THREE.Mesh(cached('mushroom-c', new THREE.SphereGeometry(0.7, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2)), m1);
      cap.position.y = 1.2;
      cap.scale.set(1, 0.7, 1);
      g.add(cap);
      break;
    }
    case 'coral': {
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const branch = new THREE.Mesh(new THREE.ConeGeometry(0.2, 1.5, 5), i % 2 ? m1 : m2);
        branch.position.set(Math.cos(a) * 0.3, 0.75, Math.sin(a) * 0.3);
        branch.rotation.z = Math.cos(a) * 0.3;
        branch.rotation.x = Math.sin(a) * 0.3;
        g.add(branch);
      }
      break;
    }
    case 'neon': {
      const p = new THREE.Mesh(cached('neon', new THREE.CylinderGeometry(0.15, 0.2, 4, 6)), mat('#1a1a2e', { rough: 0.3 }));
      p.position.y = 2;
      g.add(p);
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6), mat(color, { emissive: color, emissiveIntensity: 0.8, rough: 0.1 }));
      glow.position.y = 3.8;
      g.add(glow);
      break;
    }
    case 'bone': {
      const skull = new THREE.Mesh(cached('bone', new THREE.SphereGeometry(0.6, 8, 6)), mat('#e8e0d0', { rough: 0.95 }));
      skull.position.y = 0.5;
      skull.scale.set(1, 0.8, 1.2);
      g.add(skull);
      break;
    }
  }
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}

// ── башни и ядро ─────────────────────────────────────────────
export function buildTower(team: 0 | 1): THREE.Group {
  const g = new THREE.Group();
  const col = team === 0 ? '#4fa3ff' : '#ff5a5a';
  const col2 = team === 0 ? '#2a5a99' : '#992a2a';
  // основание
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.1, 0.8, 8), mat('#3a3a44', { rough: 0.9 }));
  base.position.y = 0.4;
  g.add(base);
  // ствол
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.4, 4.5, 8), mat(col2, { rough: 0.6 }));
  shaft.position.y = 3.05;
  g.add(shaft);
  // верхушка
  const top = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.0, 1.0, 8), mat(col, { rough: 0.4, emissive: col, emissiveIntensity: 0.2 }));
  top.position.y = 5.6;
  g.add(top);
  // кристалл-наверху
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.6, 0), mat(col, { emissive: col, emissiveIntensity: 0.6, rough: 0.2 }));
  crystal.position.y = 6.6;
  g.add(crystal);
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}

export function buildCore(team: 0 | 1): THREE.Group {
  const g = new THREE.Group();
  const col = team === 0 ? '#4fa3ff' : '#ff5a5a';
  // основание
  const base = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.8, 1.2, 8), mat('#2a2a34', { rough: 0.9 }));
  base.position.y = 0.6;
  g.add(base);
  // кольца
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.2 - i * 0.4, 0.12, 6, 16), mat(col, { emissive: col, emissiveIntensity: 0.4, rough: 0.3 }));
    ring.position.y = 1.5 + i * 0.8;
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
  }
  // центральный кристалл
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.4, 0), mat(col, { emissive: col, emissiveIntensity: 0.7, rough: 0.15 }));
  crystal.position.y = 3.2;
  g.add(crystal);
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}

export function buildFountainRing(team: 0 | 1): THREE.Mesh {
  const col = team === 0 ? '#4fa3ff' : '#ff5a5a';
  const ring = new THREE.Mesh(new THREE.TorusGeometry(6, 0.3, 8, 24), mat(col, { emissive: col, emissiveIntensity: 0.5, rough: 0.2 }));
  ring.rotation.x = Math.PI / 2;
  return ring;
}
