// ─────────────────────────────────────────────────────────────
//  ПИК-ПИК 3D: ИИ ботов (герои, миньоны, призывы, манекены)
// ─────────────────────────────────────────────────────────────
import { TOWER_RANGE, type Sim, type Unit } from './sim';
import { laneNearest, lanePoint } from './layout';
import { TAU, clamp, dist } from './core';

export function think(sim: Sim, u: Unit, h: number) {
  switch (u.kind) {
    case 'hero':
      return heroThink(sim, u, h);
    case 'minion':
      return minionThink(sim, u, h);
    case 'summon':
      return summonThink(sim, u, h);
    default:
      return dummyThink(sim, u, h);
  }
}

/** видимые враги (невидимки — только вплотную) */
function visibleEnemies(sim: Sim, u: Unit): Unit[] {
  return sim.units.filter((e) => e.alive && e.team !== u.team && (e.invisT <= 0 || dist(u.x, u.z, e.x, e.z) < 3.5));
}

function abilityRange(u: Unit, idx: 0 | 1): number {
  if (!u.def) return 0;
  const ab = u.def.abilities[idx];
  let r = 0;
  for (const ef of ab.effects) {
    switch (ef.t) {
      case 'projectile':
        r = Math.max(r, ef.range);
        break;
      case 'cone':
        r = Math.max(r, ef.range);
        break;
      case 'dash':
        r = Math.max(r, ef.speed * ef.dur * (ef.repeat ?? 1) + 0.5);
        break;
      case 'teleport':
        r = Math.max(r, 6);
        break;
      case 'nova':
      case 'spin':
      case 'aura':
        r = Math.max(r, ef.radius);
        break;
      case 'zone':
        r = Math.max(r, ef.atSelf ? ef.radius : 12);
        break;
      case 'summon':
        r = Math.max(r, 4);
        break;
      case 'buff':
        r = -1; // селф-бафф: дистанция не важна
        break;
    }
  }
  return r;
}

function moveTo(u: Unit, x: number, z: number, stopDist = 0.4) {
  const dx = x - u.x;
  const dz = z - u.z;
  const l = Math.hypot(dx, dz);
  if (l < stopDist) {
    u.moveX = 0;
    u.moveZ = 0;
    return;
  }
  u.moveX = dx / l;
  u.moveZ = dz / l;
}

function applyAvoid(sim: Sim, u: Unit, h: number) {
  const ai = u.ai!;
  // застревание
  const moved = dist(u.x, u.z, ai.lastX, ai.lastZ);
  if (moved < 0.08 && (Math.abs(u.moveX) > 0.1 || Math.abs(u.moveZ) > 0.1)) ai.stuckT += h;
  else ai.stuckT = Math.max(0, ai.stuckT - h * 2);
  ai.lastX = u.x;
  ai.lastZ = u.z;
  if (ai.avoidT > 0) {
    ai.avoidT -= h;
    const l = Math.hypot(u.moveX, u.moveZ);
    if (l > 0.01) {
      // поворачиваем вектор на 90° в сторону обхода
      const s = ai.avoidX;
      const mx = u.moveX;
      const mz = u.moveZ;
      u.moveX = -mz * s;
      u.moveZ = mx * s;
    }
  } else if (ai.stuckT > 0.5) {
    ai.stuckT = 0;
    ai.avoidT = 0.7 + Math.random() * 0.4;
    ai.avoidX = Math.random() < 0.5 ? 1 : -1;
  }
}

function heroThink(sim: Sim, u: Unit, h: number) {
  const ai = u.ai!;
  const enemyTeam = (u.team === 0 ? 1 : 0) as 0 | 1;
  const hpFrac = u.hp / u.maxHp;
  const enemies = visibleEnemies(sim, u);
  const fountain = sim.layout.fountains[u.team];

  // ── решения раз в тик ──
  ai.decideT -= h;
  if (ai.decideT <= 0) {
    ai.decideT = 0.16 + (1 - ai.skill) * 0.2;
    ai.attack = false;
    ai.cast = -1;

    // ближайший враг (герои приоритетнее)
    let target: Unit | null = null;
    let bestScore = Infinity;
    for (const e of enemies) {
      const d = dist(u.x, u.z, e.x, e.z);
      if (d > 17) continue;
      const score = d - (e.kind === 'hero' ? 5 : 0) - (e.kind === 'summon' ? 2 : 0) + (e.hp / e.maxHp < 0.35 ? -3 : 0);
      if (score < bestScore) {
        bestScore = score;
        target = e;
      }
    }
    const tower = sim.ownTowerThreat(u.x, u.z, u.team);
    const alliedMinionsNearTower = tower ? sim.units.filter((m) => m.alive && m.team === u.team && m.kind === 'minion' && dist(m.x, m.z, tower.x, tower.z) < 9).length : 0;
    const towerDanger = !!tower && alliedMinionsNearTower < 2;

    // отступление
    if (ai.mode === 'retreat') {
      if (hpFrac > 0.8) ai.mode = 'push';
    } else if (hpFrac < 0.28 && (!target || target.hp / target.maxHp > hpFrac + 0.15)) {
      ai.mode = 'retreat';
    }
    // селф-лечение при отступлении
    if (ai.mode === 'retreat' && u.def) {
      for (let i = 0 as 0 | 1; i < 2; i = (i + 1) as 0 | 1) {
        if (u.cds[i] > 0) continue;
        const ab = u.def.abilities[i];
        if (ab.effects.some((ef) => ef.t === 'buff' && (ef.heal || ef.shield || ef.hot))) {
          ai.cast = i;
          break;
        }
      }
    }

    if (ai.mode === 'retreat') {
      moveTo(u, fountain.x, fountain.z);
      ai.destX = fountain.x;
      ai.destZ = fountain.z;
      applyAvoid(sim, u, h);
      return;
    }

    // ── ВСЁ НА ЯДРО: если вражеское ядро уязвимо — бежим к нему ──
    const enemyCore = sim.towers.find((t) => t.alive && t.kind === 'core' && t.team !== u.team && t.vulnerable);
    if (enemyCore && hpFrac > 0.15) {
      ai.mode = 'push';
      const dCore = dist(u.x, u.z, enemyCore.x, enemyCore.z);
      const tr = 2.8 + u.stats.radius;
      // по пути бьём ближайшего врага, но не останавливаемся
      if (target && dist(u.x, u.z, target.x, target.z) < u.stats.range + target.stats.radius + 0.5) {
        u.aimX = target.x;
        u.aimZ = target.z;
        ai.attack = true;
      } else {
        u.aimX = enemyCore.x;
        u.aimZ = enemyCore.z;
        if (dCore <= u.stats.range + tr + 0.3) ai.attack = true;
      }
      // способности по дороге
      for (let i = 0 as 0 | 1; i < 2; i = (i + 1) as 0 | 1) {
        if (u.cds[i] > 0 || !u.def) continue;
        const r = abilityRange(u, i);
        if ((r < 0 && hpFrac < 0.6) || (r >= 0 && target && dist(u.x, u.z, target.x, target.z) <= r)) {
          if (Math.random() < ai.abilityBias) {
            ai.cast = i;
            break;
          }
        }
      }
      moveTo(u, enemyCore.x, enemyCore.z, u.stats.range + tr);
      ai.destX = enemyCore.x;
      ai.destZ = enemyCore.z;
      applyAvoid(sim, u, h);
      return;
    }

    // защита своей башни
    let defend: { x: number; z: number } | null = null;
    for (const t of sim.towers) {
      if (t.alive && t.team === u.team && t.underAttackT > 0 && dist(u.x, u.z, t.x, t.z) < 42) {
        defend = { x: t.x, z: t.z };
        break;
      }
    }
    if (defend && !target) {
      ai.mode = 'defend';
      moveTo(u, defend.x, defend.z, 3);
      applyAvoid(sim, u, h);
      return;
    }

    if (target) {
      ai.mode = 'fight';
      ai.targetId = target.id;
      const d = dist(u.x, u.z, target.x, target.z);
      const range = u.stats.attackType === 'ranged' ? u.stats.range : u.stats.range;
      // держим дистанцию
      if (u.stats.attackType === 'ranged') {
        if (d > range * 0.85) moveTo(u, target.x, target.z, range * 0.8);
        else if (d < range * 0.45 && !towerDanger) {
          // отходим назад, стрейфим
          moveTo(u, u.x - (target.x - u.x), u.z - (target.z - u.z), 0.1);
        } else {
          // стрейф
          ai.strafeT -= 0.2;
          if (ai.strafeT <= 0) {
            ai.strafeT = 0.8 + Math.random();
            ai.strafe = Math.random() < 0.5 ? 1 : -1;
          }
          const dx = target.x - u.x;
          const dz = target.z - u.z;
          const l = Math.hypot(dx, dz) || 1;
          u.moveX = (-dz / l) * ai.strafe * 0.7;
          u.moveZ = (dx / l) * ai.strafe * 0.7;
        }
      } else {
        if (d > range * 0.8) moveTo(u, target.x, target.z, range * 0.7);
        else {
          ai.strafeT -= 0.2;
          if (ai.strafeT <= 0) {
            ai.strafeT = 0.7 + Math.random();
            ai.strafe = Math.random() < 0.5 ? 1 : -1;
          }
          const dx = target.x - u.x;
          const dz = target.z - u.z;
          const l = Math.hypot(dx, dz) || 1;
          u.moveX = (-dz / l) * ai.strafe * 0.6;
          u.moveZ = (dx / l) * ai.strafe * 0.6;
        }
      }
      // прицел с упреждением
      const lead = u.stats.attackType === 'ranged' ? d / 30 : 0;
      u.aimX = target.x + target.mvx * lead;
      u.aimZ = target.z + target.mvz * lead;
      if (d <= range + target.stats.radius + 0.3) ai.attack = true;
      // способности
      for (let i = 0 as 0 | 1; i < 2; i = (i + 1) as 0 | 1) {
        if (u.cds[i] > 0 || !u.def) continue;
        const r = abilityRange(u, i);
        const ok = r < 0 ? hpFrac < 0.75 : d <= r;
        if (ok && Math.random() < ai.abilityBias) {
          ai.cast = i;
          break;
        }
      }
      applyAvoid(sim, u, h);
      return;
    }

    // ── пуш по линии ──
    ai.mode = 'push';
    const lane = sim.lane(ai.lane);
    const near = laneNearest(lane, u.x, u.z);
    const dir = u.team === 0 ? 1 : -1;
    const obj = sim.objectiveFor(u);
    let dest: { x: number; z: number } | null = null;
    if (obj) {
      const dObj = dist(u.x, u.z, obj.x, obj.z);
      // уязвимое ядро — всегда идём к нему; уязвимую/близкую башню тоже бьём
      if (obj.kind === 'core' && obj.vulnerable) dest = { x: obj.x, z: obj.z };
      else if (obj.vulnerable && dObj < 35) dest = { x: obj.x, z: obj.z };
      else if (dObj < 9) dest = { x: obj.x, z: obj.z };
    }
    if (!dest) {
      const t = clamp(near.t + dir * 0.07, 0.01, 0.99);
      dest = lanePoint(lane, t);
      // если цель на другой линии далеко — переходим к ближайшей точке своей линии
      if (near.d > 12) dest = { x: near.px, z: near.pz };
    }
    // не заходим под вражескую башню без миньонов
    if (towerDanger && obj && !obj.vulnerable) {
      const dx = u.x - tower!.x;
      const dz = u.z - tower!.z;
      const l = Math.hypot(dx, dz) || 1;
      dest = { x: tower!.x + (dx / l) * (TOWER_RANGE + 3), z: tower!.z + (dz / l) * (TOWER_RANGE + 3) };
    }
    ai.destX = dest.x;
    ai.destZ = dest.z;
    moveTo(u, dest.x, dest.z, obj && dist(u.x, u.z, obj.x, obj.z) < 6 ? 0.2 : 0.6);
    // атакуем структуру, если в радиусе
    if (obj && obj.vulnerable) {
      const dObj = dist(u.x, u.z, obj.x, obj.z);
      const tr = obj.kind === 'core' ? 2.8 : 1.9;
      if (dObj <= u.stats.range + tr + 0.3) {
        u.aimX = obj.x;
        u.aimZ = obj.z;
        ai.attack = true;
      }
    }
    applyAvoid(sim, u, h);
    return;
  }

  // между решениями — продолжаем движение к цели и атакуем
  if (ai.mode === 'fight') {
    const t = ai.targetId !== null ? sim.byId(ai.targetId) : undefined;
    if (t && t.alive) {
      const d = dist(u.x, u.z, t.x, t.z);
      const r = u.stats.range + t.stats.radius;
      const lead = u.stats.attackType === 'ranged' ? d / 30 : 0;
      u.aimX = t.x + t.mvx * lead;
      u.aimZ = t.z + t.mvz * lead;
      if (d <= r + 0.3) ai.attack = true;
    }
  } else if (ai.mode === 'retreat') {
    // движение уже задано на прошлом тике (moveX/moveZ), не трогаем
  } else {
    moveTo(u, ai.destX, ai.destZ, 0.5);
    applyAvoid(sim, u, h);
  }
  void enemyTeam;
}

function minionThink(sim: Sim, u: Unit, h: number) {
  const ai = u.ai!;
  const lane = sim.lane(ai.lane);
  const dir = u.team === 0 ? 1 : -1;
  ai.decideT -= h;
  // цель: ближайший враг
  let target: Unit | null = null;
  let bd = 9;
  for (const e of sim.units) {
    if (!e.alive || e.team === u.team || e.invisT > 0) continue;
    const d = dist(u.x, u.z, e.x, e.z);
    const score = d - (e.kind === 'hero' ? 1.5 : 0);
    if (score < bd) {
      bd = score;
      target = e;
    }
  }
  if (target) {
    const d = dist(u.x, u.z, target.x, target.z);
    const r = u.stats.range + target.stats.radius;
    if (d > r * 0.85) moveTo(u, target.x, target.z, r * 0.8);
    else {
      u.moveX = 0;
      u.moveZ = 0;
    }
    u.aimX = target.x;
    u.aimZ = target.z;
    if (d <= r + 0.2) ai.attack = true;
    return;
  }
  // структура
  for (const t of sim.towers) {
    if (!t.alive || t.team === u.team || !t.vulnerable) continue;
    const d = dist(u.x, u.z, t.x, t.z);
    if (d < 8) {
      const tr = (t.kind === 'core' ? 2.8 : 1.9) + u.stats.radius;
      if (d > tr + u.stats.range * 0.8) moveTo(u, t.x, t.z, tr + u.stats.range * 0.7);
      else {
        u.moveX = 0;
        u.moveZ = 0;
      }
      u.aimX = t.x;
      u.aimZ = t.z;
      if (d <= tr + u.stats.range + 0.2) ai.attack = true;
      return;
    }
  }
  // путь по линии
  if (ai.decideT <= 0) {
    ai.decideT = 0.4;
    const near = laneNearest(lane, u.x, u.z);
    ai.laneT = near.t;
  }
  const t = clamp(ai.laneT + dir * 0.05, 0.005, 0.995);
  const p = lanePoint(lane, t);
  moveTo(u, p.x, p.z, 0.5);
}

function summonThink(sim: Sim, u: Unit, h: number) {
  const ai = u.ai!;
  const owner = u.owner !== null ? sim.byId(u.owner) : undefined;
  if (!owner || !owner.alive) {
    // владелец мёртв — просто ищем врагов рядом
  }
  ai.decideT -= h;
  let target: Unit | null = null;
  let bd = owner ? 9 : 6;
  for (const e of sim.units) {
    if (!e.alive || e.team === u.team || e.invisT > 0) continue;
    const d = dist(u.x, u.z, e.x, e.z);
    if (d < bd) {
      bd = d;
      target = e;
    }
  }
  if (target) {
    const d = dist(u.x, u.z, target.x, target.z);
    const r = u.stats.range + target.stats.radius;
    if (d > r * 0.85) moveTo(u, target.x, target.z, r * 0.8);
    else {
      u.moveX = 0;
      u.moveZ = 0;
    }
    u.aimX = target.x;
    u.aimZ = target.z;
    if (d <= r + 0.2) ai.attack = true;
    return;
  }
  if (owner && owner.alive) {
    const d = dist(u.x, u.z, owner.x, owner.z);
    if (d > 2.8) moveTo(u, owner.x + Math.cos(u.id) * 1.5, owner.z + Math.sin(u.id) * 1.5, 1.2);
    else {
      u.moveX = 0;
      u.moveZ = 0;
    }
  } else {
    u.moveX = 0;
    u.moveZ = 0;
  }
}

function dummyThink(sim: Sim, u: Unit, h: number) {
  const ai = u.ai!;
  ai.decideT -= h;
  ai.wanderT -= h;
  if (ai.wanderT <= 0) {
    ai.wanderT = 2 + Math.random() * 2;
    const a = Math.random() * TAU;
    const r = Math.random() * 4;
    ai.destX = ai.homeX + Math.cos(a) * r;
    ai.destZ = ai.homeZ + Math.sin(a) * r;
  }
  const S = sim.layout.S - 2;
  moveTo(u, clamp(ai.destX, -S, S), clamp(ai.destZ, -S, S), 0.3);
  // манекен слегка проворачивается к игроку, если тот рядом
  const p = sim.player;
  if (p && p.alive && dist(u.x, u.z, p.x, p.z) < 8) {
    u.facing = Math.atan2(p.z - u.z, p.x - u.x);
    u.moveX = 0;
    u.moveZ = 0;
  }
}
