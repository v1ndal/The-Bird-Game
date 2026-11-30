// ─────────────────────────────────────────────────────────────
//  Процедурная планировка карты: 3 линии (MOBA), башни, ядра,
//  родники, джунгли (препятствия), зоны механики, точки арены.
//  Симметрия относительно центра — обе команды в равных условиях.
// ─────────────────────────────────────────────────────────────
import { RNG, TAU } from './core';
import type { MapDef, ObstacleKind, ZoneKind } from './data';

export interface Vec2 {
  x: number;
  z: number;
}
export type LaneId = 'top' | 'mid' | 'bot';
export interface Lane {
  id: LaneId;
  pts: Vec2[];
  cum: number[];
  len: number;
}
export interface Structure {
  id: string;
  kind: 'tower' | 'core';
  team: 0 | 1;
  lane: LaneId | null;
  tier: 1 | 2 | 0;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
}
export interface Obstacle {
  x: number;
  z: number;
  r: number;
  h: number;
  kind: ObstacleKind;
  seed: number;
}
export interface ZoneDef {
  kind: ZoneKind;
  x: number;
  z: number;
  r: number;
  dirX: number;
  dirZ: number;
}
export interface Layout {
  map: MapDef;
  S: number;
  bases: [Vec2, Vec2];
  fountains: [Vec2, Vec2];
  lanes: Lane[];
  structures: Structure[];
  obstacles: Obstacle[];
  zones: ZoneDef[];
  arenaSpawns: Vec2[];
  wholeMapZone: ZoneKind | null;
}

const makeLane = (id: LaneId, pts: Vec2[]): Lane => {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
  }
  return { id, pts, cum, len: cum[cum.length - 1] };
};

/** Точка на линии, t ∈ [0,1] от первой точки к последней */
export function lanePoint(lane: Lane, t: number): Vec2 {
  const d = Math.max(0, Math.min(1, t)) * lane.len;
  for (let i = 1; i < lane.pts.length; i++) {
    if (d <= lane.cum[i]) {
      const seg = lane.cum[i] - lane.cum[i - 1] || 1;
      const k = (d - lane.cum[i - 1]) / seg;
      return { x: lane.pts[i - 1].x + (lane.pts[i].x - lane.pts[i - 1].x) * k, z: lane.pts[i - 1].z + (lane.pts[i].z - lane.pts[i - 1].z) * k };
    }
  }
  return { ...lane.pts[lane.pts.length - 1] };
}

/** Кратчайшее расстояние от точки до полилинии + параметр t ближайшей точки */
export function laneNearest(lane: Lane, x: number, z: number): { d: number; t: number; px: number; pz: number } {
  let best = { d: Infinity, t: 0, px: lane.pts[0].x, pz: lane.pts[0].z };
  for (let i = 1; i < lane.pts.length; i++) {
    const a = lane.pts[i - 1];
    const b = lane.pts[i];
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    const l2 = abx * abx + abz * abz || 1;
    let k = ((x - a.x) * abx + (z - a.z) * abz) / l2;
    k = Math.max(0, Math.min(1, k));
    const px = a.x + abx * k;
    const pz = a.z + abz * k;
    const d = Math.hypot(x - px, z - pz);
    if (d < best.d) {
      const t = (lane.cum[i - 1] + Math.sqrt(l2) * k) / lane.len;
      best = { d, t, px, pz };
    }
  }
  return best;
}

export function buildLayout(map: MapDef): Layout {
  const S = map.size;
  const rng = new RNG(map.seed * 7919 + 13);
  const baseA: Vec2 = { x: -S + 12, z: S - 12 };
  const baseB: Vec2 = { x: S - 12, z: -S + 12 };
  const fountains: [Vec2, Vec2] = [
    { x: -S + 3, z: S - 3 },
    { x: S - 3, z: -S + 3 },
  ];

  const lanes: Lane[] = [
    makeLane('top', [baseA, { x: -S + 12, z: -S + 26 }, { x: -S + 26, z: -S + 12 }, { x: S - 26, z: -S + 12 }, { x: S - 12, z: -S + 26 }, baseB]),
    makeLane('mid', [baseA, { x: -S / 4, z: S / 4 }, { x: S / 4, z: -S / 4 }, baseB]),
    makeLane('bot', [baseA, { x: -S + 26, z: S - 12 }, { x: S - 26, z: S - 12 }, { x: S - 12, z: S - 26 }, baseB]),
  ];

  // ── структуры: ядро + 1 башня на линию (симметрично) ──
  const structures: Structure[] = [];
  const mirror = (p: Vec2): Vec2 => ({ x: -p.x, z: -p.z });
  structures.push({ id: 'core0', kind: 'core', team: 0, lane: null, tier: 0, x: baseA.x, z: baseA.z, hp: 1500, maxHp: 1500 });
  structures.push({ id: 'core1', kind: 'core', team: 1, lane: null, tier: 0, x: baseB.x, z: baseB.z, hp: 1500, maxHp: 1500 });
  for (const lane of lanes) {
    // одна башня на линию на t=0.28 от своей базы
    const p = lanePoint(lane, 0.28);
    const m = mirror(p);
    structures.push({ id: `t0-${lane.id}-1`, kind: 'tower', team: 0, lane: lane.id, tier: 1, x: p.x, z: p.z, hp: 1100, maxHp: 1100 });
    structures.push({ id: `t1-${lane.id}-1`, kind: 'tower', team: 1, lane: lane.id, tier: 1, x: m.x, z: m.z, hp: 1100, maxHp: 1100 });
  }

  const distToLanes = (x: number, z: number) => Math.min(...lanes.map((l) => laneNearest(l, x, z).d));
  const distToStruct = (x: number, z: number) => Math.min(...structures.map((s) => Math.hypot(s.x - x, s.z - z)));

  // ── зоны механики ──
  const zones: ZoneDef[] = [];
  const zoneKind = map.mechanic as ZoneKind;
  const nZones = ['waves', 'storm'].includes(map.mechanic) ? 2 : map.zoneCount;
  for (let i = 0; i < nZones * 6 && zones.length < nZones; i++) {
    const x = rng.range(-S + 10, S - 10);
    const z = rng.range(-S + 10, S - 10);
    if (distToLanes(x, z) < 4.5) continue;
    if (distToStruct(x, z) < 9) continue;
    if (zones.some((zn) => Math.hypot(zn.x - x, zn.z - z) < 12)) continue;
    const ang = rng.range(0, TAU);
    zones.push({ kind: zoneKind, x, z, r: rng.range(4.2, 6.5), dirX: Math.cos(ang), dirZ: Math.sin(ang) });
  }
  if (map.mechanic === 'ice') {
    // полыньи
    for (let i = 0; i < 3; i++) {
      const x = rng.range(-S + 14, S - 14);
      const z = rng.range(-S + 14, S - 14);
      if (distToLanes(x, z) < 6 || distToStruct(x, z) < 10) continue;
      zones.push({ kind: 'water', x, z, r: rng.range(3.5, 5), dirX: 0, dirZ: 0 });
    }
  }

  // ── джунгли: препятствия ──
  const obstacles: Obstacle[] = [];
  const target = Math.round(30 * map.jungleDensity);
  for (let i = 0; i < target * 8 && obstacles.length < target; i++) {
    const x = rng.range(-S + 4, S - 4);
    const z = rng.range(-S + 4, S - 4);
    if (distToLanes(x, z) < 5.5) continue;
    if (distToStruct(x, z) < 7.5) continue;
    if (Math.hypot(x - baseA.x, z - baseA.z) < 14 || Math.hypot(x - baseB.x, z - baseB.z) < 14) continue;
    if (zones.some((zn) => Math.hypot(zn.x - x, zn.z - z) < zn.r + 2)) continue;
    if (obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 3.2)) continue;
    const kind: ObstacleKind = rng.next() < 0.72 ? map.biome.obstacle : rng.pick(map.biome.decor);
    const r = kind === 'rock' || kind === 'crate' || kind === 'hay' ? rng.range(1.4, 2.2) : rng.range(1.0, 1.8);
    obstacles.push({ x, z, r, h: rng.range(2.5, 5.5), kind, seed: rng.int(1, 1e6) });
  }

  const arenaSpawns: Vec2[] = [
    { x: -S + 14, z: -S + 14 },
    { x: S - 14, z: S - 14 },
    { x: -S + 14, z: S - 14 },
    { x: S - 14, z: -S + 14 },
  ];

  return {
    map,
    S,
    bases: [baseA, baseB],
    fountains,
    lanes,
    structures,
    obstacles,
    zones,
    arenaSpawns,
    wholeMapZone: map.mechanic === 'ice' ? 'ice' : null,
  };
}

/** Схема карты для 2D-превью (голосование, меню карт) */
export function drawLayoutSchematic(ctx: CanvasRenderingContext2D, map: MapDef, w: number, h: number) {
  const L = buildLayout(map);
  const s = Math.min(w, h) / (L.S * 2 + 8);
  const cx = w / 2;
  const cy = h / 2;
  const X = (x: number) => cx + x * s;
  const Z = (z: number) => cy + z * s;
  ctx.fillStyle = map.biome.ground2;
  ctx.fillRect(0, 0, w, h);
  // джунгли
  ctx.fillStyle = map.biome.ground;
  ctx.globalAlpha = 0.5;
  ctx.beginPath();
  ctx.rect(X(-L.S), Z(-L.S), L.S * 2 * s, L.S * 2 * s);
  ctx.fill();
  ctx.globalAlpha = 1;
  // зоны
  for (const z of L.zones) {
    ctx.fillStyle = z.kind === 'lava' ? '#ff6a1c' : z.kind === 'ice' ? '#cfe9ff' : z.kind === 'heal' ? '#7fffd4' : z.kind === 'poison' ? '#8ad44a' : z.kind === 'electric' ? '#4ff0ff' : '#5aa0d8';
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.arc(X(z.x), Z(z.z), z.r * s, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // линии
  ctx.strokeStyle = map.biome.path;
  ctx.lineWidth = 5 * s * 2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const lane of L.lanes) {
    ctx.beginPath();
    lane.pts.forEach((p, i) => (i ? ctx.lineTo(X(p.x), Z(p.z)) : ctx.moveTo(X(p.x), Z(p.z))));
    ctx.stroke();
  }
  // препятствия
  for (const o of L.obstacles) {
    ctx.fillStyle = map.biome.obstacleColor;
    ctx.beginPath();
    ctx.arc(X(o.x), Z(o.z), Math.max(1.5, o.r * s), 0, TAU);
    ctx.fill();
  }
  // башни и ядра
  for (const st of L.structures) {
    const col = st.team === 0 ? '#4fa3ff' : '#ff5a5a';
    ctx.fillStyle = col;
    ctx.strokeStyle = '#0b1020';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(X(st.x), Z(st.z), (st.kind === 'core' ? 6 : 3.5) * s * 2, 0, TAU);
    ctx.fill();
    ctx.stroke();
  }
}
