// ─────────────────────────────────────────────────────────────
//  ПИК-ПИК 3D: симуляция матча 5×5 (юниты, снаряды, башни,
//  миньоны, способности, зоны, уровни). Без рендера и DOM.
// ─────────────────────────────────────────────────────────────
import type { Ability, CharacterDef, Effect, MapDef } from './data';
import { CHARACTERS } from './data';
import { buildLayout, lanePoint, laneNearest, type Lane, type LaneId, type Layout, type Structure, type Vec2 } from './layout';
import { RNG, TAU, angleDiff, clamp, dist } from './core';

export type Team = 0 | 1;
export type UnitKind = 'hero' | 'minion' | 'summon' | 'dummy';

export interface Stats {
  hp: number;
  speed: number;
  dmg: number;
  range: number;
  attackCd: number;
  armor: number;
  radius: number;
  attackType: 'melee' | 'ranged';
}

export interface DashState {
  t: number;
  dur: number;
  speed: number;
  dmg: number;
  kb: number;
  dx: number;
  dz: number;
  hit: Set<number>;
  color: string;
  left: number;
  interval: number;
  invis: number;
  steal: number;
}
export interface ConeState {
  t: number;
  hits: number;
  interval: number;
  timer: number;
  range: number;
  angle: number;
  dmg: number;
  kb: number;
  blind: number;
  color: string;
  dx: number;
  dz: number;
}

export interface AiState {
  lane: LaneId;
  laneT: number;
  mode: 'push' | 'fight' | 'retreat' | 'defend' | 'wander';
  targetId: number | null;
  decideT: number;
  strafe: number;
  strafeT: number;
  stuckT: number;
  lastX: number;
  lastZ: number;
  avoidX: number;
  avoidZ: number;
  avoidT: number;
  abilityBias: number;
  homeX: number;
  homeZ: number;
  skill: number; // 0..1 — качество принятия решений
  destX: number;
  destZ: number;
  attack: boolean;
  cast: -1 | 0 | 1;
  wanderT: number;
}

export interface Unit {
  id: number;
  kind: UnitKind;
  team: Team;
  name: string;
  tag: string;
  def: CharacterDef | null;
  stats: Stats;
  x: number;
  z: number;
  y: number;
  facing: number;
  aimX: number;
  aimZ: number;
  hp: number;
  maxHp: number;
  shield: number;
  alive: boolean;
  respawnT: number;
  // движение
  mvx: number;
  mvz: number;
  vx: number;
  vz: number;
  moveX: number;
  moveZ: number;
  // статусы
  speedMul: number;
  speedT: number;
  dmgMul: number;
  dmgT: number;
  invulnT: number;
  invisT: number;
  stunT: number;
  blindT: number;
  fearT: number;
  fearX: number;
  fearZ: number;
  slowT: number;
  slowMul: number;
  hotT: number;
  hotRate: number;
  // атака/способности
  attackT: number;
  cds: number[];
  dash: DashState | null;
  dashWait: number;
  dashQueue: Effect | null;
  dashLeftCount: number;
  cone: ConeState | null;
  spinT: number;
  spinDps: number;
  spinRadius: number;
  spinPull: boolean;
  spinReflect: boolean;
  spinColor: string;
  auraT: number;
  auraRadius: number;
  auraSlow: number;
  auraDps: number;
  auraHeal: number;
  // прочее
  level: number;
  xp: number;
  kills: number;
  deaths: number;
  assists: number;
  dmgDealt: number;
  towers: number;
  lastDamager: number | null;
  lastDamageT: number;
  damagers: Map<number, number>; // кто наносил урон недавно (для ассистов)
  ttl: number;
  owner: number | null;
  isPlayer: boolean;
  isBot: boolean;
  ai: AiState | null;
  // анимация для рендера
  attackAnim: number;
  hitAnim: number;
  castAnim: number;
  castColor: string;
  deathT: number;
  spawnX: number;
  spawnZ: number;
  rating: number;
  summonUnit: 'chick' | 'beetle' | 'spirit' | null;
}

export interface Projectile {
  id: number;
  team: Team;
  owner: number;
  x: number;
  z: number;
  px: number;
  pz: number;
  dx: number;
  dz: number;
  speed: number;
  range: number;
  traveled: number;
  dmg: number;
  aoe: number;
  pierce: boolean;
  pull: boolean;
  slowHit: number;
  leaveZone: { dur: number; radius: number; dps?: number; slow?: number } | null;
  color: string;
  radius: number;
  hit: Set<number>;
  tower: boolean;
  y: number;
  targetId: number | null;
}

export interface DynZone {
  id: number;
  x: number;
  z: number;
  r: number;
  t: number;
  dur: number;
  dps: number;
  slow: number;
  heal: number;
  blind: boolean;
  team: Team;
  owner: number;
  color: string;
}

export interface Tower extends Structure {
  alive: boolean;
  attackT: number;
  underAttackT: number;
  vulnerable: boolean;
  shieldFlash: number;
  anim: number;
}

export type SimEvent =
  | { type: 'hit'; x: number; z: number; y: number; dmg: number; targetId: number; srcTeam: Team; crit: boolean }
  | { type: 'heal'; x: number; z: number; amount: number; unitId: number }
  | { type: 'death'; unitId: number; x: number; z: number; team: Team; hero: boolean; name: string; killerName: string; killerTeam: Team; playerKill: boolean; playerDeath: boolean }
  | { type: 'cast'; unitId: number; x: number; z: number; ability: string; color: string }
  | { type: 'projectileHit'; x: number; z: number; color: string; aoe: number }
  | { type: 'towerShot'; x: number; z: number; tx: number; tz: number; team: Team }
  | { type: 'towerDown'; id: string; team: Team; x: number; z: number; kind: 'tower' | 'core' }
  | { type: 'levelup'; unitId: number; x: number; z: number; level: number }
  | { type: 'summon'; unitId: number; x: number; z: number }
  | { type: 'teleport'; x: number; z: number; fx: number; fz: number; unitId: number }
  | { type: 'dash'; unitId: number; x: number; z: number; color: string }
  | { type: 'wave'; kind: 'waves' | 'storm'; dirX: number; dirZ: number }
  | { type: 'respawn'; unitId: number }
  | { type: 'shieldBlock'; unitId: number; x: number; z: number }
  | { type: 'end'; winner: Team };

export interface PlayerInput {
  moveX: number;
  moveZ: number;
  aimX: number;
  aimZ: number;
  attack: boolean;
  ab1: boolean;
  ab2: boolean;
}

export interface HeroSlot {
  team: Team;
  charId: string;
  name: string;
  tag?: string;
  isPlayer?: boolean;
  rating?: number;
  lane: LaneId;
  skill?: number;
}

export interface MatchConfig {
  map: MapDef;
  mode: 'ranked' | 'training';
  heroes: HeroSlot[];
  seed: number;
}

export const MINION_MELEE: Stats = { hp: 150, speed: 7.5, dmg: 10, range: 1.7, attackCd: 1.0, armor: 1, radius: 0.5, attackType: 'melee' };
export const MINION_RANGED: Stats = { hp: 95, speed: 7.5, dmg: 13, range: 6.5, attackCd: 1.3, armor: 1, radius: 0.45, attackType: 'ranged' };
export const MINION_BRUTE: Stats = { hp: 380, speed: 6.8, dmg: 18, range: 1.9, attackCd: 1.1, armor: 0.8, radius: 0.7, attackType: 'melee' };
export const TOWER_RANGE = 12.5;
export const TOWER_DMG_HERO = 46;
export const TOWER_DMG_MINION = 28;
export const TOWER_CD = 1.0;
export const FOUNTAIN_R = 7;
export const XP_RADIUS = 20;

let nextId = 1;

const unitFromStats = (kind: UnitKind, team: Team, name: string, stats: Stats, x: number, z: number): Unit => ({
  id: nextId++,
  kind,
  team,
  name,
  tag: '',
  def: null,
  stats,
  x,
  z,
  y: 0,
  facing: team === 0 ? -Math.PI / 4 : (3 * Math.PI) / 4,
  aimX: x,
  aimZ: z,
  hp: stats.hp,
  maxHp: stats.hp,
  shield: 0,
  alive: true,
  respawnT: 0,
  mvx: 0,
  mvz: 0,
  vx: 0,
  vz: 0,
  moveX: 0,
  moveZ: 0,
  speedMul: 1,
  speedT: 0,
  dmgMul: 1,
  dmgT: 0,
  invulnT: 0,
  invisT: 0,
  stunT: 0,
  blindT: 0,
  fearT: 0,
  fearX: 0,
  fearZ: 0,
  slowT: 0,
  slowMul: 1,
  hotT: 0,
  hotRate: 0,
  attackT: 0,
  cds: [0, 0],
  dash: null,
  dashWait: 0,
  dashQueue: null,
  dashLeftCount: 0,
  cone: null,
  spinT: 0,
  spinDps: 0,
  spinRadius: 0,
  spinPull: false,
  spinReflect: false,
  spinColor: '#ffffff',
  auraT: 0,
  auraRadius: 0,
  auraSlow: 0,
  auraDps: 0,
  auraHeal: 0,
  level: 1,
  xp: 0,
  kills: 0,
  deaths: 0,
  assists: 0,
  dmgDealt: 0,
  towers: 0,
  lastDamager: null,
  lastDamageT: -999,
  damagers: new Map(),
  ttl: 0,
  owner: null,
  isPlayer: false,
  isBot: false,
  ai: null,
  attackAnim: 0,
  hitAnim: 0,
  castAnim: 0,
  castColor: '#ffffff',
  deathT: 0,
  spawnX: x,
  spawnZ: z,
  rating: 1000,
  summonUnit: null,
});

export class Sim {
  cfg: MatchConfig;
  layout: Layout;
  map: MapDef;
  rng: RNG;
  units: Unit[] = [];
  projectiles: Projectile[] = [];
  zones: DynZone[] = [];
  towers: Tower[] = [];
  events: SimEvent[] = [];
  time = 0;
  ended = false;
  winner: Team | null = null;
  endTime = 0;
  kills: [number, number] = [0, 0];
  towersDown: [number, number] = [0, 0];
  player: Unit | null = null;
  input: PlayerInput = { moveX: 0, moveZ: 0, aimX: 0, aimZ: 0, attack: false, ab1: false, ab2: false };
  waveT = 12;
  waveN = 0;
  mechanicT = 0;
  mechanicDir: [number, number] = [1, 0];
  mechanicActive = 0;
  mechanicKind: 'none' | 'waves' | 'storm' = 'none';
  countdown = 3;
  nextZoneId = 1;
  version = 0;

  constructor(cfg: MatchConfig) {
    this.cfg = cfg;
    this.map = cfg.map;
    this.rng = new RNG(cfg.seed);
    this.layout = buildLayout(cfg.map);
    for (const s of this.layout.structures) {
      this.towers.push({ ...s, alive: true, attackT: 0, underAttackT: 0, vulnerable: s.tier === 1, shieldFlash: 0, anim: 0 });
    }
    this.updateVulnerability();
    for (const slot of cfg.heroes) {
      this.spawnHero(slot);
    }
    this.mechanicKind = cfg.map.mechanic === 'waves' || cfg.map.mechanic === 'storm' ? cfg.map.mechanic : 'none';
    this.mechanicT = this.mechanicKind === 'waves' ? 15 : 12;
    if (cfg.mode === 'training') this.countdown = 1;
  }

  // ── создание юнитов ────────────────────────────────────────
  spawnHero(slot: HeroSlot) {
    const def = CHARACTERS.find((c) => c.id === slot.charId) ?? CHARACTERS[0];
    const f = this.layout.fountains[slot.team];
    const u = unitFromStats('hero', slot.team, slot.name, {
      hp: def.hp,
      speed: def.speed,
      dmg: def.dmg,
      range: def.range,
      attackCd: def.attackCd,
      armor: def.armor,
      radius: def.radius,
      attackType: def.attackType,
    }, f.x + this.rng.range(-3, 3), f.z + this.rng.range(-3, 3));
    u.def = def;
    u.tag = slot.tag ?? '';
    u.isPlayer = !!slot.isPlayer;
    u.isBot = !slot.isPlayer && this.cfg.mode !== 'training' || slot.team === 1 && this.cfg.mode !== 'training';
    u.rating = slot.rating ?? 1000;
    u.ai = {
      lane: slot.lane,
      laneT: slot.team === 0 ? 0 : 1,
      mode: 'push',
      targetId: null,
      decideT: this.rng.range(0, 0.3),
      strafe: 1,
      strafeT: 0,
      stuckT: 0,
      lastX: u.x,
      lastZ: u.z,
      avoidX: 0,
      avoidZ: 0,
      avoidT: 0,
      abilityBias: this.rng.range(0.35, 0.75),
      homeX: f.x,
      homeZ: f.z,
      skill: slot.skill ?? this.rng.range(0.4, 0.9),
      destX: f.x,
      destZ: f.z,
      attack: false,
      cast: -1,
      wanderT: 0,
    };
    if (slot.isPlayer) this.player = u;
    this.units.push(u);
    return u;
  }

  spawnDummy(x: number, z: number, team: Team = 1) {
    const u = unitFromStats('dummy', team, 'Манекен', { hp: 400, speed: 2.5, dmg: 0, range: 0, attackCd: 1, armor: 1, radius: 0.9, attackType: 'melee' }, x, z);
    u.isBot = true;
    u.ai = { lane: 'mid', laneT: 0.5, mode: 'wander', targetId: null, decideT: 0, strafe: 1, strafeT: 0, stuckT: 0, lastX: x, lastZ: z, avoidX: 0, avoidZ: 0, avoidT: 0, abilityBias: 0, homeX: x, homeZ: z, skill: 0, destX: x, destZ: z, attack: false, cast: -1, wanderT: 0 };
    u.spawnX = x;
    u.spawnZ = z;
    this.units.push(u);
    return u;
  }

  spawnMinion(team: Team, laneId: LaneId, stats: Stats, name: string) {
    const lane = this.lane(laneId);
    const p0 = lanePoint(lane, team === 0 ? 0.02 : 0.98);
    const u = unitFromStats('minion', team, name, stats, p0.x + this.rng.range(-2, 2), p0.z + this.rng.range(-2, 2));
    u.isBot = true;
    u.ai = { lane: laneId, laneT: team === 0 ? 0.02 : 0.98, mode: 'push', targetId: null, decideT: 0, strafe: 1, strafeT: 0, stuckT: 0, lastX: u.x, lastZ: u.z, avoidX: 0, avoidZ: 0, avoidT: 0, abilityBias: 0, homeX: p0.x, homeZ: p0.z, skill: 0, destX: p0.x, destZ: p0.z, attack: false, cast: -1, wanderT: 0 };
    this.units.push(u);
    return u;
  }

  spawnSummon(owner: Unit, unit: 'chick' | 'beetle' | 'spirit', dmg: number, hp: number, ttl: number) {
    const base = unit === 'chick' ? { speed: 11, range: 1.6, attackCd: 0.8, radius: 0.42 } : unit === 'beetle' ? { speed: 9, range: 1.8, attackCd: 0.9, radius: 0.55 } : { speed: 12, range: 6, attackCd: 1.0, radius: 0.5 };
    const u = unitFromStats('summon', owner.team, unit === 'chick' ? 'Цыплёнок' : unit === 'beetle' ? 'Жук' : 'Дух', {
      hp,
      speed: base.speed,
      dmg,
      range: base.range,
      attackCd: base.attackCd,
      armor: 1,
      radius: base.radius,
      attackType: unit === 'spirit' ? 'ranged' : 'melee',
    }, owner.x + this.rng.range(-1.5, 1.5), owner.z + this.rng.range(-1.5, 1.5));
    u.isBot = true;
    u.owner = owner.id;
    u.ttl = ttl;
    u.summonUnit = unit;
    u.ai = { lane: 'mid', laneT: 0.5, mode: 'wander', targetId: null, decideT: 0, strafe: 1, strafeT: 0, stuckT: 0, lastX: u.x, lastZ: u.z, avoidX: 0, avoidZ: 0, avoidT: 0, abilityBias: 0, homeX: owner.x, homeZ: owner.z, skill: 0, destX: owner.x, destZ: owner.z, attack: false, cast: -1, wanderT: 0 };
    this.units.push(u);
    this.events.push({ type: 'summon', unitId: u.id, x: u.x, z: u.z });
    return u;
  }

  lane(id: LaneId): Lane {
    return this.layout.lanes.find((l) => l.id === id)!;
  }

  // ── доступ ─────────────────────────────────────────────────
  aliveUnits(team?: Team): Unit[] {
    return this.units.filter((u) => u.alive && (team === undefined || u.team === team));
  }
  byId(id: number | null): Unit | undefined {
    if (id === null) return undefined;
    return this.units.find((u) => u.id === id);
  }
  enemiesOf(team: Team, includeStructures = true): { units: Unit[]; towers: Tower[] } {
    const other = (team === 0 ? 1 : 0) as Team;
    return {
      units: this.units.filter((u) => u.alive && u.team === other && u.kind !== 'dummy'),
      towers: includeStructures ? this.towers.filter((t) => t.alive && t.team === other) : [],
    };
  }
  objectiveFor(u: Unit): Tower | null {
    // ближайшая вражеская структура, которую можно бить (или к которой идти)
    const enemy = this.towers.filter((t) => t.alive && t.team !== u.team);
    let best: Tower | null = null;
    let bd = Infinity;
    for (const t of enemy) {
      const d = dist(u.x, u.z, t.x, t.z);
      // уязвимое ядро — высший приоритет; неуязвимое ядро игнорируем
      let score: number;
      if (t.kind === 'core') score = t.vulnerable ? d - 60 : d + 9999;
      else score = d + (t.vulnerable ? 0 : 35);
      if (score < bd) {
        bd = score;
        best = t;
      }
    }
    return best;
  }
  ownTowerThreat(x: number, z: number, team: Team): Tower | null {
    let best: Tower | null = null;
    let bd = Infinity;
    for (const t of this.towers) {
      if (!t.alive || t.team === team) continue;
      const d = dist(x, z, t.x, t.z);
      if (d < TOWER_RANGE + 1.5 && d < bd) {
        bd = d;
        best = t;
      }
    }
    return best;
  }
  inFountain(x: number, z: number, team: Team) {
    const f = this.layout.fountains[team];
    return dist(x, z, f.x, f.z) < FOUNTAIN_R;
  }

  // ── урон ───────────────────────────────────────────────────
  hurt(t: Unit, amount: number, src: Unit | null, opts: { kb?: number; kbX?: number; kbZ?: number; tower?: boolean } = {}): number {
    if (!t.alive || t.invulnT > 0 || this.ended) return 0;
    let dmg = amount * t.stats.armor;
    if (t.shield > 0) {
      const absorbed = Math.min(t.shield, dmg);
      t.shield -= absorbed;
      dmg -= absorbed;
      if (absorbed > 0) this.events.push({ type: 'shieldBlock', unitId: t.id, x: t.x, z: t.z });
    }
    t.hp -= dmg;
    t.hitAnim = 1;
    t.lastDamageT = this.time;
    if (src) {
      src.dmgDealt += dmg;
      t.damagers.set(src.id, this.time);
      if (src.kind === 'hero') t.lastDamager = src.id;
      else if (src.owner !== null) t.lastDamager = src.owner;
      else if (src.kind === 'minion' && t.lastDamager === null) t.lastDamager = src.id;
    }
    this.events.push({ type: 'hit', x: t.x, z: t.z, y: t.y + 1.6, dmg: Math.round(dmg), targetId: t.id, srcTeam: src ? src.team : (1 - t.team) as Team, crit: dmg >= 35 });
    if (opts.kb && opts.kb > 0) {
      const kx = opts.kbX ?? (src ? t.x - src.x : 0);
      const kz = opts.kbZ ?? (src ? t.z - src.z : 0);
      const l = Math.hypot(kx, kz) || 1;
      t.vx += (kx / l) * opts.kb;
      t.vz += (kz / l) * opts.kb;
    }
    if (t.hp <= 0) this.kill(t, src);
    return dmg;
  }

  heal(t: Unit, amount: number) {
    if (!t.alive || amount <= 0) return;
    const a = Math.min(amount, t.maxHp - t.hp);
    if (a <= 0) return;
    t.hp += a;
    this.events.push({ type: 'heal', x: t.x, z: t.z, amount: Math.round(a), unitId: t.id });
  }

  kill(t: Unit, killer: Unit | null) {
    if (!t.alive) return;
    t.alive = false;
    t.hp = 0;
    t.deathT = 0;
    t.dash = null;
    t.cone = null;
    t.spinT = 0;
    t.auraT = 0;
    t.shield = 0;
    t.deaths += 1;
    // credit
    let credited = killer;
    if (!credited || credited.kind === 'minion' || credited.kind === 'summon') {
      if (t.lastDamager !== null) credited = this.byId(t.lastDamager) ?? killer;
    }
    if (credited && credited.kind === 'hero' && credited.team !== t.team) {
      if (t.kind === 'hero' || t.kind === 'dummy') credited.kills += 1;
      // ассисты
      for (const [id, tm] of t.damagers) {
        const a = this.byId(id);
        if (a && a.team === credited.team && a.id !== credited.id && a.kind === 'hero' && this.time - tm < 10) a.assists += 1;
      }
      // опыт
      const xp = t.kind === 'hero' ? 130 : t.kind === 'minion' ? 32 : t.kind === 'summon' ? 12 : 60;
      for (const a of this.units) {
        if (a.alive && a.kind === 'hero' && a.team === credited.team && dist(a.x, a.z, t.x, t.z) < XP_RADIUS) this.gainXp(a, a.id === credited.id ? xp : xp * 0.5);
      }
    }
    if (t.kind === 'hero') {
      this.kills[t.team === 0 ? 1 : 0] += 1;
      t.respawnT = clamp(6 + t.level * 1.4, 6, 24);
      this.events.push({
        type: 'death',
        unitId: t.id,
        x: t.x,
        z: t.z,
        team: t.team,
        hero: true,
        name: t.name,
        killerName: credited && credited.kind === 'hero' ? credited.name : credited ? credited.name : '',
        killerTeam: credited ? credited.team : ((1 - t.team) as Team),
        playerKill: !!credited?.isPlayer,
        playerDeath: t.isPlayer,
      });
    } else if (t.kind === 'dummy') {
      t.respawnT = 4;
      this.events.push({ type: 'death', unitId: t.id, x: t.x, z: t.z, team: t.team, hero: false, name: t.name, killerName: '', killerTeam: 0, playerKill: !!credited?.isPlayer, playerDeath: false });
    }
    this.damagersReset(t);
  }
  private damagersReset(t: Unit) {
    t.damagers.clear();
    t.lastDamager = null;
  }

  gainXp(u: Unit, amount: number) {
    if (u.kind !== 'hero') return;
    u.xp += amount;
    while (u.level < 15 && u.xp >= this.xpForLevel(u.level)) {
      u.xp -= this.xpForLevel(u.level);
      u.level += 1;
      const newMax = this.heroMaxHp(u);
      u.hp = Math.min(newMax, u.hp + newMax * 0.25 + (newMax - u.maxHp));
      u.maxHp = newMax;
      this.events.push({ type: 'levelup', unitId: u.id, x: u.x, z: u.z, level: u.level });
    }
  }
  xpForLevel(level: number) {
    return 110 + 45 * (level - 1);
  }
  heroMaxHp(u: Unit) {
    return Math.round(u.stats.hp * (1 + 0.07 * (u.level - 1)));
  }
  heroDmg(u: Unit) {
    return u.stats.dmg * (1 + 0.06 * (u.level - 1)) * (u.dmgT > 0 ? u.dmgMul : 1);
  }

  // ── способности ────────────────────────────────────────────
  cast(u: Unit, idx: 0 | 1): boolean {
    if (!u.alive || !u.def || u.stunT > 0 || u.fearT > 0 || this.ended || u.cds[idx] > 0 || this.countdown > 0) return false;
    const ab: Ability = u.def.abilities[idx];
    u.cds[idx] = ab.cd;
    u.castAnim = 1;
    const col = ab.effects[0] && 'color' in ab.effects[0] ? (ab.effects[0].color as string) : '#ffffff';
    u.castColor = col || u.def.look.accent;
    this.events.push({ type: 'cast', unitId: u.id, x: u.x, z: u.z, ability: ab.id, color: u.castColor });
    for (const ef of ab.effects) this.applyEffect(u, ef, ab);
    return true;
  }

  applyEffect(u: Unit, ef: Effect, ab: Ability) {
    const tx = ab.target === 'self' ? u.x : u.aimX;
    const tz = ab.target === 'self' ? u.z : u.aimZ;
    let dx = tx - u.x;
    let dz = tz - u.z;
    const l = Math.hypot(dx, dz);
    if (l > 0.01) {
      dx /= l;
      dz /= l;
    } else {
      dx = Math.cos(u.facing);
      dz = Math.sin(u.facing);
    }
    u.facing = Math.atan2(dz, dx);
    switch (ef.t) {
      case 'dash':
        this.startDash(u, ef, dx, dz);
        break;
      case 'teleport': {
        const fx = u.x;
        const fz = u.z;
        const S = this.layout.S - 2;
        let nx = clamp(u.x + dx * ef.dist, -S, S);
        let nz = clamp(u.z + dz * ef.dist, -S, S);
        // не телепортируемся внутрь препятствий
        for (const o of this.layout.obstacles) {
          const d = dist(nx, nz, o.x, o.z);
          if (d < o.r + u.stats.radius) {
            const push = o.r + u.stats.radius - d + 0.1;
            const ax = nx - o.x;
            const az = nz - o.z;
            const al = Math.hypot(ax, az) || 1;
            nx += (ax / al) * push;
            nz += (az / al) * push;
          }
        }
        u.x = nx;
        u.z = nz;
        u.invisT = Math.max(u.invisT, ef.invis);
        this.events.push({ type: 'teleport', x: u.x, z: u.z, fx, fz, unitId: u.id });
        break;
      }
      case 'projectile': {
        const count = ef.count ?? 1;
        const spread = ef.spread ?? 0;
        for (let i = 0; i < count; i++) {
          const a = Math.atan2(dz, dx) + (count > 1 ? (i / (count - 1) - 0.5) * spread : 0);
          this.fireProjectile(u, Math.cos(a), Math.sin(a), ef);
        }
        break;
      }
      case 'cone':
        u.cone = { t: 0, hits: ef.hits, interval: ef.interval, timer: 0, range: ef.range, angle: ef.angle, dmg: ef.dmg, kb: ef.kb, blind: ef.blind ?? 0, color: ef.color ?? '#ffffff', dx, dz };
        break;
      case 'nova':
        this.nova(u, ef);
        break;
      case 'spin':
        u.spinT = ef.dur;
        u.spinDps = ef.dps;
        u.spinRadius = ef.radius;
        u.spinPull = !!ef.pull;
        u.spinReflect = !!ef.reflect;
        u.spinColor = ef.color ?? '#ffffff';
        break;
      case 'buff':
        u.speedT = ef.dur;
        u.speedMul = 1 + (ef.speed ?? 0) / 100;
        u.dmgT = ef.dur;
        u.dmgMul = ef.dmgMul ?? 1;
        if (ef.invuln) u.invulnT = Math.max(u.invulnT, ef.invuln);
        if (ef.shield) u.shield += ef.shield;
        if (ef.heal) this.heal(u, ef.heal);
        if (ef.hot) {
          u.hotT = ef.dur;
          u.hotRate = ef.hot;
        }
        break;
      case 'aura':
        u.auraT = ef.dur;
        u.auraRadius = ef.radius;
        u.auraSlow = ef.slow ?? 0;
        u.auraDps = ef.dps ?? 0;
        u.auraHeal = ef.healAllies ?? 0;
        break;
      case 'zone': {
        const zx = ef.atSelf ? u.x : u.aimX;
        const zz = ef.atSelf ? u.z : u.aimZ;
        this.zones.push({ id: this.nextZoneId++, x: zx, z: zz, r: ef.radius, t: 0, dur: ef.dur, dps: ef.dps ?? 0, slow: ef.slow ?? 0, heal: ef.heal ?? 0, blind: !!ef.blind, team: u.team, owner: u.id, color: ef.color });
        break;
      }
      case 'summon':
        for (let i = 0; i < ef.count; i++) this.spawnSummon(u, ef.unit, ef.dmg, ef.hp, ef.dur);
        break;
    }
  }

  startDash(u: Unit, ef: Extract<Effect, { t: 'dash' }>, dx: number, dz: number) {
    u.dash = { t: 0, dur: ef.dur, speed: ef.speed, dmg: ef.dmg, kb: ef.kb, dx, dz, hit: new Set(), color: ef.color ?? '#ffffff', left: (ef.repeat ?? 1) - 1, interval: ef.interval ?? 0.15, invis: ef.invis ?? 0, steal: ef.steal ?? 0 };
    u.mvx = 0;
    u.mvz = 0;
    this.events.push({ type: 'dash', unitId: u.id, x: u.x, z: u.z, color: u.dash.color });
  }

  fireProjectile(u: Unit, dx: number, dz: number, ef: Extract<Effect, { t: 'projectile' }>) {
    this.projectiles.push({
      id: nextId++,
      team: u.team,
      owner: u.id,
      x: u.x + dx * (u.stats.radius + 0.3),
      z: u.z + dz * (u.stats.radius + 0.3),
      px: u.x,
      pz: u.z,
      dx,
      dz,
      speed: ef.speed,
      range: ef.range,
      traveled: 0,
      dmg: ef.dmg,
      aoe: ef.aoe ?? 0,
      pierce: !!ef.pierce,
      pull: !!ef.pull,
      slowHit: ef.slowHit ?? 0,
      leaveZone: ef.leaveZone ?? null,
      color: ef.color,
      radius: ef.aoe ? 0.5 : 0.32,
      hit: new Set(),
      tower: false,
      y: 1.1,
      targetId: null,
    });
  }

  fireBasic(u: Unit, dx: number, dz: number) {
    this.projectiles.push({
      id: nextId++,
      team: u.team,
      owner: u.id,
      x: u.x + dx * (u.stats.radius + 0.3),
      z: u.z + dz * (u.stats.radius + 0.3),
      px: u.x,
      pz: u.z,
      dx,
      dz,
      speed: 30,
      range: u.stats.range + 3,
      traveled: 0,
      dmg: this.heroDmg(u),
      aoe: 0,
      pierce: false,
      pull: false,
      slowHit: 0,
      leaveZone: null,
      color: u.def ? u.def.look.accent : '#ffffff',
      radius: 0.28,
      hit: new Set(),
      tower: false,
      y: 1.1,
      targetId: null,
    });
  }

  nova(u: Unit, ef: Extract<Effect, { t: 'nova' }>) {
    for (const e of this.units) {
      if (!e.alive || e.team === u.team) continue;
      const d = dist(u.x, u.z, e.x, e.z);
      if (d > ef.radius + e.stats.radius) continue;
      this.hurt(e, ef.dmg, u, { kb: ef.kb, kbX: ef.pull ? u.x - e.x : e.x - u.x, kbZ: ef.pull ? u.z - e.z : e.z - u.z });
      if (ef.blind) e.blindT = Math.max(e.blindT, ef.blind);
      if (ef.slow) {
        e.slowT = Math.max(e.slowT, 2);
        e.slowMul = Math.min(e.slowT > 0 ? e.slowMul : 1, 1 - ef.slow / 100);
      }
      if (ef.stun) e.stunT = Math.max(e.stunT, ef.stun);
      if (ef.fear) {
        e.fearT = Math.max(e.fearT, ef.fear);
        e.fearX = u.x;
        e.fearZ = u.z;
      }
    }
    this.events.push({ type: 'projectileHit', x: u.x, z: u.z, color: ef.color ?? '#ffffff', aoe: ef.radius });
  }

  // ── атака ──────────────────────────────────────────────────
  attack(u: Unit) {
    if (u.attackT > 0 || !u.alive || u.stunT > 0 || u.fearT > 0 || this.countdown > 0 || this.ended) return;
    let dx = u.aimX - u.x;
    let dz = u.aimZ - u.z;
    const l = Math.hypot(dx, dz);
    if (l < 0.01) {
      dx = Math.cos(u.facing);
      dz = Math.sin(u.facing);
    } else {
      dx /= l;
      dz /= l;
    }
    u.facing = Math.atan2(dz, dx);
    u.attackT = u.stats.attackCd;
    u.attackAnim = 1;
    const dmg = u.kind === 'hero' ? this.heroDmg(u) : u.stats.dmg;
    if (u.stats.attackType === 'melee') {
      // конус перед собой
      const range = u.stats.range;
      const coneCos = Math.cos(1.05);
      let hitAny = false;
      for (const e of this.units) {
        if (!e.alive || e.team === u.team) continue;
        const d = dist(u.x, u.z, e.x, e.z);
        if (d > range + e.stats.radius) continue;
        const ang = angleDiff(u.facing, Math.atan2(e.z - u.z, e.x - u.x));
        if (Math.cos(ang) < coneCos) continue;
        this.hurt(e, dmg, u, { kb: 3.5 });
        hitAny = true;
      }
      for (const t of this.towers) {
        if (!t.alive || t.team === u.team || !t.vulnerable) continue;
        const d = dist(u.x, u.z, t.x, t.z);
        const tr = t.kind === 'core' ? 2.8 : 1.9;
        if (d > range + tr) continue;
        const ang = angleDiff(u.facing, Math.atan2(t.z - u.z, t.x - u.x));
        if (Math.cos(ang) < coneCos) continue;
        this.damageTower(t, dmg, u);
        hitAny = true;
      }
      if (hitAny) this.events.push({ type: 'hit', x: u.x + dx * range * 0.7, z: u.z + dz * range * 0.7, y: 1.2, dmg: 0, targetId: -1, srcTeam: u.team, crit: false });
    } else {
      // лёгкое автонаведение для игрока
      if (u.isPlayer) {
        let best: Unit | null = null;
        let bestScore = Infinity;
        for (const e of this.units) {
          if (!e.alive || e.team === u.team) continue;
          const d = dist(u.x, u.z, e.x, e.z);
          if (d > u.stats.range + 2) continue;
          const ang = Math.abs(angleDiff(u.facing, Math.atan2(e.z - u.z, e.x - u.x)));
          if (ang > 0.45) continue;
          const score = ang * 10 + d * 0.2 - (e.kind === 'hero' ? 1 : 0);
          if (score < bestScore) {
            bestScore = score;
            best = e;
          }
        }
        if (best) {
          const ax = best.x - u.x;
          const az = best.z - u.z;
          const al = Math.hypot(ax, az) || 1;
          dx = ax / al;
          dz = az / al;
          u.facing = Math.atan2(dz, dx);
        }
      }
      this.fireBasic(u, dx, dz);
    }
  }

  damageTower(t: Tower, amount: number, src: Unit | null) {
    if (!t.alive || !t.vulnerable) {
      if (t.alive) t.shieldFlash = 1;
      return;
    }
    const dmg = amount;
    t.hp -= dmg;
    t.underAttackT = 3;
    t.anim = 1;
    if (src) {
      src.dmgDealt += dmg;
      t.underAttackT = 3;
    }
    this.events.push({ type: 'hit', x: t.x, z: t.z, y: t.kind === 'core' ? 4 : 5.5, dmg: Math.round(dmg), targetId: -2, srcTeam: src ? src.team : ((1 - t.team) as Team), crit: false });
    if (t.hp <= 0) {
      t.hp = 0;
      t.alive = false;
      this.towersDown[t.team === 0 ? 1 : 0] += 1;
      if (src && src.kind === 'hero') src.towers += 1;
      this.events.push({ type: 'towerDown', id: t.id, team: t.team, x: t.x, z: t.z, kind: t.kind });
      this.updateVulnerability();
      if (t.kind === 'core') this.end((t.team === 0 ? 1 : 0) as Team);
    }
  }

  updateVulnerability() {
    for (const t of this.towers) {
      if (t.tier === 1) t.vulnerable = true;
      else if (t.tier === 2) {
        const t1 = this.towers.find((x) => x.team === t.team && x.lane === t.lane && x.tier === 1);
        t.vulnerable = !!t1 && !t1.alive;
      } else {
        // ядро уязвимо, когда все башни команды уничтожены
        const teamTowers = this.towers.filter((x) => x.team === t.team && x.kind === 'tower');
        t.vulnerable = teamTowers.every((x) => !x.alive);
      }
    }
  }

  end(winner: Team) {
    if (this.ended) return;
    this.ended = true;
    this.winner = winner;
    this.endTime = this.time;
    this.events.push({ type: 'end', winner });
  }

  // ── шаг симуляции ──────────────────────────────────────────
  update(dt: number, botThink: (sim: Sim, u: Unit, h: number) => void) {
    const steps = Math.min(4, Math.max(1, Math.round(dt / (1 / 60))));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) this.step(h, botThink);
  }

  step(h: number, botThink: (sim: Sim, u: Unit, h: number) => void) {
    if (this.ended) return;
    this.time += h;
    this.version++;
    if (this.countdown > 0) {
      this.countdown -= h;
      // во время отсчёта можно двигаться, но не атаковать
    }
    // игрок
    if (this.player && this.player.alive) {
      const p = this.player;
      p.moveX = this.input.moveX;
      p.moveZ = this.input.moveZ;
      p.aimX = this.input.aimX;
      p.aimZ = this.input.aimZ;
      if (this.countdown <= 0) {
        if (this.input.ab1) this.cast(p, 0);
        if (this.input.ab2) this.cast(p, 1);
        if (this.input.attack) this.attack(p);
      }
      this.input.ab1 = false;
      this.input.ab2 = false;
    }
    // механика карты
    this.updateMechanic(h);
    // боты
    for (const u of this.units) {
      if (!u.alive || !u.isBot || !u.ai) continue;
      u.ai.decideT -= h;
      botThink(this, u, h);
    }
    // юниты
    for (const u of this.units) {
      if (u.alive && u.isBot && u.ai && !u.isPlayer) {
        if (this.countdown > 0) {
          u.moveX = 0;
          u.moveZ = 0;
        } else {
          if (u.ai.cast >= 0) {
            this.cast(u, u.ai.cast as 0 | 1);
            u.ai.cast = -1;
          }
          if (u.ai.attack) this.attack(u);
          u.ai.attack = false;
        }
      }
      this.updateUnit(u, h);
    }
    // снаряды
    this.updateProjectiles(h);
    // башни
    for (const t of this.towers) this.updateTower(t, h);
    // зоны
    this.updateZones(h);
    // миньоны
    if (this.cfg.mode !== 'training') {
      this.waveT -= h;
      if (this.waveT <= 0) {
        this.waveT = 20;
        this.waveN++;
        for (const lane of ['top', 'mid', 'bot'] as LaneId[]) {
          for (const team of [0, 1] as Team[]) {
            const n = 3 + (this.waveN % 3 === 0 ? 1 : 0);
            for (let i = 0; i < n; i++) this.spawnMinion(team, lane, this.waveN % 3 === 0 && i === 0 ? MINION_BRUTE : MINION_MELEE, i === 0 && this.waveN % 3 === 0 ? 'Громила' : 'Миньон');
            this.spawnMinion(team, lane, MINION_RANGED, 'Стрелок');
          }
        }
      }
    }
    // уборка: мёртвые миньоны и призывы не воскрешаются — удаляем
    this.units = this.units.filter((u) => !(!u.alive && (u.kind === 'minion' || u.kind === 'summon')));
    this.projectiles = this.projectiles.filter((p) => p.traveled < p.range && p.hit.size < (p.pierce ? 99 : 1));
    this.zones = this.zones.filter((z) => z.t < z.dur);
    for (const u of this.units) {
      if (u.damagers.size) for (const [k, v] of u.damagers) if (this.time - v > 12) u.damagers.delete(k);
    }
  }

  updateMechanic(h: number) {
    if (this.mechanicKind === 'none') return;
    this.mechanicT -= h;
    if (this.mechanicT <= 0 && this.mechanicActive <= 0) {
      this.mechanicActive = this.mechanicKind === 'waves' ? 1.6 : 2.2;
      this.mechanicT = this.mechanicKind === 'waves' ? 15 : 12;
      if (this.mechanicKind === 'waves') this.mechanicDir = [0, 0];
      else {
        const a = this.rng.range(0, TAU);
        this.mechanicDir = [Math.cos(a), Math.sin(a)];
      }
      this.events.push({ type: 'wave', kind: this.mechanicKind, dirX: this.mechanicDir[0], dirZ: this.mechanicDir[1] });
    }
    if (this.mechanicActive > 0) {
      this.mechanicActive -= h;
      const k = Math.min(1, this.mechanicActive / 0.5);
      for (const u of this.units) {
        if (!u.alive) continue;
        if (this.mechanicKind === 'waves') {
          const l = Math.hypot(u.x, u.z) || 1;
          u.vx += (-u.x / l) * 22 * h * k;
          u.vz += (-u.z / l) * 22 * h * k;
        } else {
          u.vx += this.mechanicDir[0] * 20 * h * k;
          u.vz += this.mechanicDir[1] * 20 * h * k;
        }
      }
    }
  }

  updateUnit(u: Unit, h: number) {
    // таймеры
    if (!u.alive) {
      u.deathT += h;
      if (u.kind === 'hero' || u.kind === 'dummy') {
        u.respawnT -= h;
        if (u.respawnT <= 0) this.respawn(u);
      }
      return;
    }
    u.attackT = Math.max(0, u.attackT - h);
    u.cds[0] = Math.max(0, u.cds[0] - h);
    u.cds[1] = Math.max(0, u.cds[1] - h);
    u.speedT = Math.max(0, u.speedT - h);
    u.dmgT = Math.max(0, u.dmgT - h);
    u.invulnT = Math.max(0, u.invulnT - h);
    u.invisT = Math.max(0, u.invisT - h);
    u.stunT = Math.max(0, u.stunT - h);
    u.blindT = Math.max(0, u.blindT - h);
    u.fearT = Math.max(0, u.fearT - h);
    u.slowT = Math.max(0, u.slowT - h);
    u.attackAnim = Math.max(0, u.attackAnim - h * 4);
    u.hitAnim = Math.max(0, u.hitAnim - h * 5);
    u.castAnim = Math.max(0, u.castAnim - h * 2.5);
    if (u.ttl > 0) {
      u.ttl -= h;
      if (u.ttl <= 0) {
        this.kill(u, null);
        return;
      }
    }
    if (u.hotT > 0) {
      u.hotT -= h;
      this.heal(u, u.hotRate * h);
    }
    if (u.kind === 'hero') u.maxHp = this.heroMaxHp(u);

    // источник: лечение своим, урон чужим
    if (u.kind !== 'summon' && this.inFountain(u.x, u.z, u.team)) {
      this.heal(u, u.maxHp * 0.12 * h);
    } else if (this.cfg.mode !== 'training') {
      for (const team of [0, 1] as Team[]) {
        if (team === u.team) continue;
        if (this.inFountain(u.x, u.z, team)) this.hurt(u, 70 * h, null);
      }
    }

    // скорость
    let speed = u.stats.speed * (u.speedT > 0 ? u.speedMul : 1);
    if (u.slowT > 0) speed *= u.slowMul;
    if (u.fearT > 0) speed *= 1.25;
    // зоны карты
    const zoneMod = this.mapZoneEffect(u);
    speed *= zoneMod.slow;
    u.vx += zoneMod.pushX * h;
    u.vz += zoneMod.pushZ * h;

    // движение
    let mx = u.moveX;
    let mz = u.moveZ;
    if (u.fearT > 0) {
      const ax = u.x - u.fearX;
      const az = u.z - u.fearZ;
      const al = Math.hypot(ax, az) || 1;
      mx = ax / al;
      mz = az / al;
    }
    if (u.dash) {
      const d = u.dash;
      d.t += h;
      const step = d.speed * h;
      const nx = u.x + d.dx * step;
      const nz = u.z + d.dz * step;
      if (this.blocked(nx, nz, u)) {
        d.t = d.dur;
      } else {
        u.x = nx;
        u.z = nz;
      }
      u.facing = Math.atan2(d.dz, d.dx);
      for (const e of this.units) {
        if (!e.alive || e.team === u.team || d.hit.has(e.id)) continue;
        if (dist(u.x, u.z, e.x, e.z) < u.stats.radius + e.stats.radius + 0.6) {
          d.hit.add(e.id);
          this.hurt(e, d.dmg, u, { kb: d.kb });
          if (d.steal) this.heal(u, d.steal);
        }
      }
      if (d.t >= d.dur) {
        const invis = d.invis;
        const left = d.left;
        const interval = d.interval;
        const q: Effect = { t: 'dash', speed: d.speed, dur: d.dur, dmg: d.dmg, kb: d.kb, repeat: 1, invis: d.invis, steal: d.steal, color: d.color };
        u.dash = null;
        if (invis) u.invisT = Math.max(u.invisT, invis);
        if (left > 0) {
          u.dashQueue = q;
          u.dashWait = interval;
          u.dashLeftCount = left;
        }
      }
    } else if (u.dashWait > 0) {
      u.dashWait -= h;
      if (u.dashWait <= 0 && u.dashQueue) {
        const left = u.dashLeftCount ?? 1;
        let dx = u.aimX - u.x;
        let dz = u.aimZ - u.z;
        const l = Math.hypot(dx, dz) || 1;
        dx /= l;
        dz /= l;
        const q = u.dashQueue;
        u.dashQueue = null;
        const ef = q as Extract<Effect, { t: 'dash' }>;
        this.startDash(u, { ...ef, repeat: 1 }, dx, dz);
        if (u.dash) (u.dash as { left: number }).left = left - 1;
      }
    } else {
      const canMove = u.stunT <= 0;
      const accel = this.map.mechanic === 'ice' ? 7 : 42;
      const tvx = canMove ? mx * speed : 0;
      const tvz = canMove ? mz * speed : 0;
      const k = Math.min(1, accel * h);
      u.mvx += (tvx - u.mvx) * k;
      u.mvz += (tvz - u.mvz) * k;
      if (canMove && (Math.abs(mx) > 0.01 || Math.abs(mz) > 0.01) && u.cone === null && u.spinT <= 0) {
        u.facing = Math.atan2(mz, mx);
      }
      const nx = u.x + u.mvx * h;
      const nz = u.z + u.mvz * h;
      if (!this.blocked(nx, nz, u)) {
        u.x = nx;
        u.z = nz;
      } else if (!this.blocked(nx, u.z, u)) {
        u.x = nx;
        u.mvz *= 0.3;
      } else if (!this.blocked(u.x, nz, u)) {
        u.z = nz;
        u.mvx *= 0.3;
      } else {
        u.mvx *= 0.2;
        u.mvz *= 0.2;
      }
    }
    // отброс
    u.x += u.vx * h;
    u.z += u.vz * h;
    const fr = Math.max(0, 1 - 5 * h);
    u.vx *= fr;
    u.vz *= fr;
    // границы
    const S = this.layout.S - 1;
    u.x = clamp(u.x, -S, S);
    u.z = clamp(u.z, -S, S);
    this.resolveCollisions(u);

    // конус (серия ударов)
    if (u.cone) {
      const c = u.cone;
      c.t += h;
      c.timer += h;
      u.attackAnim = Math.max(u.attackAnim, 0.6);
      if (c.timer >= c.interval) {
        c.timer = 0;
        c.hits -= 1;
        const facing = Math.atan2(c.dz, c.dx);
        u.facing = facing;
        for (const e of this.units) {
          if (!e.alive || e.team === u.team) continue;
          const d = dist(u.x, u.z, e.x, e.z);
          if (d > c.range + e.stats.radius) continue;
          const ang = angleDiff(facing, Math.atan2(e.z - u.z, e.x - u.x));
          if (Math.abs(ang) > c.angle / 2) continue;
          this.hurt(e, c.dmg, u, { kb: c.kb });
          if (c.blind) e.blindT = Math.max(e.blindT, c.blind);
        }
        for (const t of this.towers) {
          if (!t.alive || t.team === u.team || !t.vulnerable) continue;
          const d = dist(u.x, u.z, t.x, t.z);
          if (d > c.range + (t.kind === 'core' ? 2.8 : 1.9)) continue;
          const ang = angleDiff(facing, Math.atan2(t.z - u.z, t.x - u.x));
          if (Math.abs(ang) > c.angle / 2 + 0.2) continue;
          this.damageTower(t, c.dmg, u);
        }
        this.events.push({ type: 'hit', x: u.x + c.dx * c.range * 0.6, z: u.z + c.dz * c.range * 0.6, y: 1.2, dmg: 0, targetId: -1, srcTeam: u.team, crit: false });
        u.attackAnim = 1;
        if (c.hits <= 0) u.cone = null;
      }
    }
    // вращение
    if (u.spinT > 0) {
      u.spinT -= h;
      u.facing += h * 14;
      const dps = u.spinDps;
      for (const e of this.units) {
        if (!e.alive || e.team === u.team) continue;
        const d = dist(u.x, u.z, e.x, e.z);
        if (d > u.spinRadius + e.stats.radius) continue;
        this.hurt(e, dps * h, u, {});
        if (u.spinPull && d > u.stats.radius + e.stats.radius + 0.3) {
          const ax = u.x - e.x;
          const az = u.z - e.z;
          const al = Math.hypot(ax, az) || 1;
          e.vx += (ax / al) * 9 * h * 10;
          e.vz += (az / al) * 9 * h * 10;
        }
      }
      if (u.spinReflect) {
        for (const p of this.projectiles) {
          if (p.team === u.team || p.tower) continue;
          if (dist(u.x, u.z, p.x, p.z) < u.spinRadius) {
            p.team = u.team;
            p.owner = u.id;
            p.dx = -p.dx;
            p.dz = -p.dz;
            p.hit.clear();
            p.traveled = 0;
            p.range = 14;
          }
        }
      }
      this.resolveCollisions(u);
    }
    // аура
    if (u.auraT > 0) {
      u.auraT -= h;
      for (const e of this.units) {
        if (!e.alive) continue;
        const d = dist(u.x, u.z, e.x, e.z);
        if (d > u.auraRadius) continue;
        if (e.team === u.team) {
          if (u.auraHeal && e.kind === 'hero') this.heal(e, u.auraHeal * h);
        } else {
          if (u.auraSlow) {
            e.slowT = Math.max(e.slowT, 0.2);
            e.slowMul = Math.min(e.slowMul, 1 - u.auraSlow / 100);
          }
          if (u.auraDps) this.hurt(e, u.auraDps * h, u);
        }
      }
    }
  }

  mapZoneEffect(u: Unit): { slow: number; pushX: number; pushZ: number } {
    let slow = 1;
    let pushX = 0;
    let pushZ = 0;
    for (const z of this.layout.zones) {
      const d = dist(u.x, u.z, z.x, z.z);
      if (d > z.r) continue;
      switch (z.kind) {
        case 'mud':
          slow = Math.min(slow, 0.55);
          break;
        case 'water':
          slow = Math.min(slow, 0.7);
          break;
        case 'ice':
          slow = Math.min(slow, 1);
          break;
        case 'wind':
          pushX += z.dirX * 16;
          pushZ += z.dirZ * 16;
          break;
        case 'lava':
          this.hurt(u, 14 * (1 / 60), null);
          break;
        case 'heal':
          if (u.kind !== 'summon') this.heal(u, 10 / 60);
          break;
        case 'poison':
          this.hurt(u, 8 / 60, null);
          slow = Math.min(slow, 0.6);
          break;
        case 'sand':
          slow = Math.min(slow, 0.6);
          pushX += z.dirX * 7;
          pushZ += z.dirZ * 7;
          break;
        case 'electric':
          this.hurt(u, 10 / 60, null);
          slow = Math.min(slow, 0.7);
          break;
      }
    }
    for (const z of this.zones) {
      const d = dist(u.x, u.z, z.x, z.z);
      if (d > z.r) continue;
      if (z.team === u.team) {
        if (z.heal) this.heal(u, z.heal / 60);
      } else {
        if (z.dps) this.hurt(u, z.dps / 60, this.byId(z.owner) ?? null);
        if (z.slow) {
          slow = Math.min(slow, 1 - z.slow / 100);
          if (z.blind) u.blindT = Math.max(u.blindT, 0.3);
        } else if (z.blind) u.blindT = Math.max(u.blindT, 0.3);
      }
    }
    return { slow, pushX, pushZ };
  }

  blocked(x: number, z: number, u: Unit): boolean {
    const S = this.layout.S - 1;
    if (x < -S || x > S || z < -S || z > S) return true;
    for (const o of this.layout.obstacles) {
      if (dist(x, z, o.x, o.z) < o.r + u.stats.radius * 0.6) return true;
    }
    for (const t of this.towers) {
      if (!t.alive) continue;
      const tr = (t.kind === 'core' ? 2.6 : 1.6) + u.stats.radius * 0.6;
      if (dist(x, z, t.x, t.z) < tr) return true;
    }
    return false;
  }

  resolveCollisions(u: Unit) {
    // мягкое расталкивание юнитов
    for (const o of this.units) {
      if (o === u || !o.alive) continue;
      const d = dist(u.x, u.z, o.x, o.z);
      const min = (u.stats.radius + o.stats.radius) * 0.9;
      if (d < min && d > 0.001) {
        const push = (min - d) * 0.5;
        const ax = (u.x - o.x) / d;
        const az = (u.z - o.z) / d;
        u.x += ax * push;
        u.z += az * push;
        if (!this.blocked(o.x - ax * push, o.z - az * push, o)) {
          o.x -= ax * push;
          o.z -= az * push;
        }
      }
    }
    // препятствия
    for (const o of this.layout.obstacles) {
      const d = dist(u.x, u.z, o.x, o.z);
      const min = o.r + u.stats.radius * 0.6;
      if (d < min) {
        const ax = d > 0.001 ? (u.x - o.x) / d : 1;
        const az = d > 0.001 ? (u.z - o.z) / d : 0;
        u.x = o.x + ax * min;
        u.z = o.z + az * min;
      }
    }
    for (const t of this.towers) {
      if (!t.alive) continue;
      const min = (t.kind === 'core' ? 2.6 : 1.6) + u.stats.radius * 0.6;
      const d = dist(u.x, u.z, t.x, t.z);
      if (d < min) {
        const ax = d > 0.001 ? (u.x - t.x) / d : 1;
        const az = d > 0.001 ? (u.z - t.z) / d : 0;
        u.x = t.x + ax * min;
        u.z = t.z + az * min;
      }
    }
  }

  respawn(u: Unit) {
    u.alive = true;
    u.hp = u.maxHp;
    u.shield = 0;
    u.stunT = 0;
    u.fearT = 0;
    u.slowT = 0;
    u.blindT = 0;
    u.vx = u.vz = 0;
    u.mvx = u.mvz = 0;
    u.dash = null;
    u.cone = null;
    u.spinT = 0;
    u.auraT = 0;
    u.cds = [Math.min(u.cds[0], 3), Math.min(u.cds[1], 3)];
    if (u.kind === 'dummy') {
      u.x = u.spawnX;
      u.z = u.spawnZ;
    } else {
      const f = this.layout.fountains[u.team];
      u.x = f.x + this.rng.range(-3, 3);
      u.z = f.z + this.rng.range(-3, 3);
    }
    this.events.push({ type: 'respawn', unitId: u.id });
  }

  updateProjectiles(h: number) {
    for (const p of this.projectiles) {
      const step = p.speed * h;
      p.px = p.x;
      p.pz = p.z;
      p.x += p.dx * step;
      p.z += p.dz * step;
      p.traveled += step;
      if (p.traveled >= p.range) {
        this.projectileExplode(p, null);
        continue;
      }
      // цель (для башенных снарядов)
      if (p.targetId !== null) {
        const t = this.byId(p.targetId);
        if (!t || !t.alive) {
          p.traveled = p.range;
          continue;
        }
        const ax = t.x - p.x;
        const az = t.z - p.z;
        const al = Math.hypot(ax, az) || 1;
        p.dx = ax / al;
        p.dz = az / al;
      }
      // попадания по юнитам
      let consumed = false;
      for (const e of this.units) {
        if (!e.alive || e.team === p.team || p.hit.has(e.id)) continue;
        if (e.invisT > 0 && e.kind === 'hero') continue;
        const r = e.stats.radius + p.radius;
        // расстояние от отрезка (px,pz)-(x,z) до цели
        const sx = p.x - p.px;
        const sz = p.z - p.pz;
        const sl = sx * sx + sz * sz || 1;
        const k = clamp(((e.x - p.px) * sx + (e.z - p.pz) * sz) / sl, 0, 1);
        const cx = p.px + sx * k;
        const cz = p.pz + sz * k;
        if (dist(cx, cz, e.x, e.z) > r) continue;
        p.hit.add(e.id);
        const owner = this.byId(p.owner) ?? null;
        if (p.dmg > 0) {
          this.hurt(e, p.dmg, owner, { kb: p.pull ? -6 : p.tower ? 2 : 4, kbX: p.pull ? p.dx : e.x - p.px, kbZ: p.pull ? p.dz : e.z - p.pz });
          if (p.slowHit) {
            e.slowT = Math.max(e.slowT, 2.5);
            e.slowMul = Math.min(e.slowT > 0 ? e.slowMul : 1, 1 - p.slowHit / 100);
          }
        }
        this.events.push({ type: 'projectileHit', x: e.x, z: e.z, color: p.color, aoe: p.aoe });
        if (p.aoe > 0) this.explodeAt(p.x, p.z, p.aoe, p.dmg, p.team, owner, p.color);
        if (!p.pierce) {
          consumed = true;
          break;
        }
      }
      if (consumed) {
        p.traveled = p.range;
        continue;
      }
      // попадания по башням
      for (const t of this.towers) {
        if (!t.alive || t.team === p.team) continue;
        const tr = (t.kind === 'core' ? 2.6 : 1.6) + p.radius;
        if (dist(p.x, p.z, t.x, t.z) > tr) continue;
        const owner = this.byId(p.owner) ?? null;
        if (p.dmg > 0) this.damageTower(t, p.dmg, owner);
        this.events.push({ type: 'projectileHit', x: p.x, z: p.z, color: p.color, aoe: p.aoe });
        if (p.aoe > 0) this.explodeAt(p.x, p.z, p.aoe, p.dmg, p.team, owner, p.color);
        p.traveled = p.range;
        consumed = true;
        break;
      }
      if (consumed) continue;
    }
  }

  projectileExplode(p: Projectile, _t: Tower | null) {
    if (p.aoe > 0) this.explodeAt(p.x, p.z, p.aoe, p.dmg, p.team, this.byId(p.owner) ?? null, p.color);
    else this.events.push({ type: 'projectileHit', x: p.x, z: p.z, color: p.color, aoe: 0 });
    if (p.leaveZone) {
      this.zones.push({ id: this.nextZoneId++, x: p.x, z: p.z, r: p.leaveZone.radius, t: 0, dur: p.leaveZone.dur, dps: p.leaveZone.dps ?? 0, slow: p.leaveZone.slow ?? 0, heal: 0, blind: false, team: p.team, owner: p.owner, color: p.color });
    }
  }

  explodeAt(x: number, z: number, r: number, dmg: number, team: Team, owner: Unit | null, color: string) {
    this.events.push({ type: 'projectileHit', x, z, color, aoe: r });
    for (const e of this.units) {
      if (!e.alive || e.team === team) continue;
      if (dist(x, z, e.x, e.z) > r + e.stats.radius) continue;
      this.hurt(e, dmg, owner, { kb: 5, kbX: e.x - x, kbZ: e.z - z });
    }
    for (const t of this.towers) {
      if (!t.alive || t.team === team) continue;
      if (dist(x, z, t.x, t.z) > r + (t.kind === 'core' ? 2.6 : 1.6)) continue;
      this.damageTower(t, dmg * 0.6, owner);
    }
  }

  updateTower(t: Tower, h: number) {
    if (!t.alive) return;
    t.attackT = Math.max(0, t.attackT - h);
    t.underAttackT = Math.max(0, t.underAttackT - h);
    t.shieldFlash = Math.max(0, t.shieldFlash - h * 2);
    t.anim = Math.max(0, t.anim - h * 3);
    if (this.cfg.mode === 'training' && t.team === 1) return; // в тренировке вражеские башни спят
    if (t.kind === 'core') return; // ядро не атакует (как древний в Dota)
    if (t.attackT > 0 || this.countdown > 0) return;
    // приоритет: миньоны, затем герои
    let best: Unit | null = null;
    let bd = Infinity;
    for (const u of this.units) {
      if (!u.alive || u.team === t.team) continue;
      if (u.invisT > 0) continue;
      const d = dist(t.x, t.z, u.x, u.z);
      if (d > TOWER_RANGE) continue;
      const score = d + (u.kind === 'minion' ? -8 : u.kind === 'summon' ? -6 : 0);
      if (score < bd) {
        bd = score;
        best = u;
      }
    }
    if (!best) return;
    t.attackT = TOWER_CD;
    t.anim = 1;
    const dmg = best.kind === 'hero' || best.kind === 'dummy' ? TOWER_DMG_HERO : TOWER_DMG_MINION;
    this.projectiles.push({
      id: nextId++,
      team: t.team,
      owner: -1,
      x: t.x,
      z: t.z,
      px: t.x,
      pz: t.z,
      dx: 0,
      dz: 0,
      speed: 34,
      range: TOWER_RANGE + 6,
      traveled: 0,
      dmg,
      aoe: 0,
      pierce: false,
      pull: false,
      slowHit: 0,
      leaveZone: null,
      color: t.team === 0 ? '#4fa3ff' : '#ff5a5a',
      radius: 0.35,
      hit: new Set(),
      tower: true,
      y: 5.5,
      targetId: best.id,
    });
    this.events.push({ type: 'towerShot', x: t.x, z: t.z, tx: best.x, tz: best.z, team: t.team });
  }

  updateZones(h: number) {
    for (const z of this.zones) z.t += h;
    void h;
  }

  // ── итоги ──────────────────────────────────────────────────
  result() {
    const win = this.winner === 0;
    const p = this.player;
    const enemies = this.units.filter((u) => u.kind === 'hero' && u.team === 1);
    return {
      win,
      winner: this.winner,
      duration: this.endTime,
      kills: p?.kills ?? 0,
      deaths: p?.deaths ?? 0,
      assists: p?.assists ?? 0,
      dmg: Math.round(p?.dmgDealt ?? 0),
      towers: p?.towers ?? 0,
      level: p?.level ?? 1,
      enemyRatings: enemies.map((e) => e.rating),
      score: [...this.kills] as [number, number],
      towersDown: [...this.towersDown] as [number, number],
    };
  }
}

export const isEnemy = (a: Team, b: Team) => a !== b;
export { CHARACTERS };
export type { Vec2 };
