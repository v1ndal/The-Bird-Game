// ─────────────────────────────────────────────────────────────
//  ПИК-ПИК: симуляция мира (без DOM) — бойцы, физика, способности,
//  снаряды, предметы, частицы
// ─────────────────────────────────────────────────────────────
import {
  TAU,
  clamp,
  lerp,
  rand,
  randInt,
  pick,
  dist,
  dist2,
  angleTo,
  angleDiff,
  circleRectOverlap,
  resolveCircleRect,
  rayRect,
  type Rect,
  type InputState,
} from './core';
import { charById, type AbilityId, type CharacterDef, type MapDef, type Zone } from './data';
import { BotBrain } from './ai';

export interface FighterConfig {
  name: string;
  charId: string;
  rating: number;
  isBot: boolean;
  skill: number;
  local?: boolean;
}

export type WorldEvent =
  | { type: 'hit'; x: number; y: number; dmg: number; crit: boolean }
  | { type: 'ko'; x: number; y: number; killer: string; victim: string; color: string }
  | { type: 'pickup'; x: number; y: number; kind: string }
  | { type: 'ability'; x: number; y: number; kind: AbilityId | 'peck'; name: string }
  | { type: 'spawn'; x: number; y: number }
  | { type: 'respawn'; x: number; y: number };

export interface Projectile {
  kind: 'egg' | 'tongue';
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  owner: Fighter;
  life: number;
  dmg: number;
  travelled: number;
  maxDist: number;
  spin: number;
}

export interface Pickup {
  kind: 'worm' | 'bolt' | 'shield';
  x: number;
  y: number;
  life: number;
  age: number;
  phase: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  kind: 'dot' | 'feather' | 'ring' | 'spark' | 'puff';
  rot: number;
  vr: number;
  grav: number;
}

export interface DmgNumber {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  max: number;
  scale: number;
}

export interface Dash {
  t: number;
  dur: number;
  dx: number;
  dy: number;
  speed: number;
  kind: 'slide' | 'claw' | 'steal';
  hit: Set<number>;
  dmg: number;
  kb: number;
}

export class Fighter {
  id: number;
  name: string;
  def: CharacterDef;
  isBot: boolean;
  local: boolean;
  rating: number;
  brain: BotBrain | null = null;

  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  facing = 0;
  hp: number;
  maxHp: number;
  alive = true;
  respawnT = 0;
  spawnProt = 0;

  peckCd = 0;
  abilityCd = 0;

  kos = 0;
  deaths = 0;
  damageDealt = 0;
  streak = 0;
  bestStreak = 0;

  // статусы
  stunT = 0;
  blindT = 0;
  fearT = 0;
  fearX = 0;
  fearY = 0;
  invulnT = 0;
  invisibleT = 0;
  slowT = 0;
  speedBuffT = 0;
  shield = 0;
  zenT = 0;
  spinT = 0;
  spinTick = 0;
  dash: Dash | null = null;
  drumShots = 0;
  drumT = 0;
  clawShots = 0;
  clawT = 0;
  graceT = 0;
  healPerSec = 0;

  // анимация
  wing = rand(0, TAU);
  bob = rand(0, TAU);
  squash = 1;
  flashT = 0;
  attackT = 0;
  hurtT = 0;
  stepT = 0;
  trailT = 0;

  input: InputState = { mx: 0, my: 0, aimX: 0, aimY: 0, peck: false, ability: false, pause: false, touch: false };
  lastHitBy: Fighter | null = null;
  deathCause = '';

  constructor(id: number, cfg: FighterConfig) {
    this.id = id;
    this.name = cfg.name;
    this.def = charById(cfg.charId);
    this.isBot = cfg.isBot;
    this.local = !!cfg.local;
    this.rating = cfg.rating;
    this.maxHp = this.def.hp;
    this.hp = this.def.hp;
    if (this.isBot) this.brain = new BotBrain(cfg.skill);
  }

  get r() {
    return this.def.radius;
  }
}

export interface ZoneSample {
  slow: number;
  ice: boolean;
  lava: boolean;
  windX: number;
  windY: number;
}

export class World {
  map: MapDef;
  fighters: Fighter[] = [];
  projectiles: Projectile[] = [];
  pickups: Pickup[] = [];
  particles: Particle[] = [];
  dmg: DmgNumber[] = [];
  events: WorldEvent[] = [];
  tongues: { x1: number; y1: number; x2: number; y2: number; t: number; color: string }[] = [];

  time = 0;
  hitstop = 0;
  shake = 0;
  flash = 0;
  pickupTimer = 4;
  waveT = 12;
  wavePushT = 0;
  local: Fighter | null = null;
  over = false;

  constructor(map: MapDef, configs: FighterConfig[]) {
    this.map = map;
    configs.forEach((c, i) => {
      const f = new Fighter(i, c);
      if (c.local) this.local = f;
      this.fighters.push(f);
    });
    this.spawnAll();
  }

  private spawnAll() {
    const sp = [...this.map.spawns];
    // раскидываем по разным точкам
    for (let i = sp.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [sp[i], sp[j]] = [sp[j], sp[i]];
    }
    this.fighters.forEach((f, i) => {
      const p = sp[i % sp.length];
      f.x = p.x + rand(-20, 20);
      f.y = p.y + rand(-20, 20);
      f.facing = angleTo(f.x, f.y, this.map.w / 2, this.map.h / 2);
      f.hp = f.maxHp;
      f.alive = true;
      f.respawnT = 0;
      f.spawnProt = 1.2;
    });
  }

  // ── зоны ────────────────────────────────────────────────────
  sampleZone(x: number, y: number): ZoneSample {
    const out: ZoneSample = { slow: 1, ice: false, lava: false, windX: 0, windY: 0 };
    for (const z of this.map.zones) {
      if (!this.inZone(z, x, y)) continue;
      if (z.kind === 'water' || z.kind === 'mud') out.slow = Math.min(out.slow, 0.55);
      else if (z.kind === 'ice') out.ice = true;
      else if (z.kind === 'lava') out.lava = true;
      else if (z.kind === 'wind') {
        out.windX += (z.dirX ?? 0) * (z.power ?? 250);
        out.windY += (z.dirY ?? 0) * (z.power ?? 250);
      }
    }
    return out;
  }

  inZone(z: Zone, x: number, y: number) {
    if (z.round) {
      const cx = z.x + z.w / 2;
      const cy = z.y + z.h / 2;
      const rx = z.w / 2;
      const ry = z.h / 2;
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      return dx * dx + dy * dy <= 1;
    }
    return x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h;
  }

  blocked(x: number, y: number, r: number) {
    for (const o of this.map.obstacles) if (circleRectOverlap(x, y, r, o)) return true;
    return false;
  }

  hasLOS(ax: number, ay: number, bx: number, by: number) {
    const dx = bx - ax;
    const dy = by - ay;
    const d = Math.hypot(dx, dy) || 1;
    // нормализованное направление: rayRect возвращает дистанцию до входа в препятствие
    const nx = dx / d;
    const ny = dy / d;
    for (const o of this.map.obstacles) {
      const t = rayRect(ax, ay, nx, ny, o);
      if (t < d) return false;
    }
    return true;
  }

  randomFreePoint(margin = 70) {
    for (let i = 0; i < 40; i++) {
      const x = rand(margin, this.map.w - margin);
      const y = rand(margin, this.map.h - margin);
      if (this.blocked(x, y, 26)) continue;
      const s = this.sampleZone(x, y);
      if (s.lava) continue;
      return { x, y };
    }
    return { x: this.map.w / 2, y: this.map.h / 2 };
  }

  // ── главный апдейт ──────────────────────────────────────────
  update(dt: number) {
    if (this.over) return;
    if (this.hitstop > 0) {
      this.hitstop -= dt;
      this.updateFx(dt * 0.25);
      return;
    }
    this.time += dt;
    this.shake = Math.max(0, this.shake - dt * 22);
    this.flash = Math.max(0, this.flash - dt * 3);

    // механика «прилив»
    if (this.map.mechanic === 'waves') {
      this.waveT -= dt;
      if (this.waveT <= 0) {
        this.waveT = 14;
        this.wavePushT = 1.6;
        this.events.push({ type: 'ability', x: this.map.w / 2, y: this.map.h / 2, kind: 'quack', name: 'Волна!' });
        this.ring(this.map.w / 2, this.map.h / 2, 300, '#bfefff', 1.2);
      }
    }
    if (this.wavePushT > 0) this.wavePushT -= dt;

    for (const f of this.fighters) this.updateFighter(f, dt);
    this.updateProjectiles(dt);
    this.updatePickups(dt);
    this.updateFx(dt);
  }

  private updateFx(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      p.vx *= 1 - 1.6 * dt;
      p.vy *= 1 - 1.6 * dt;
    }
    if (this.particles.length > 700) this.particles.splice(0, this.particles.length - 700);
    for (let i = this.dmg.length - 1; i >= 0; i--) {
      const d = this.dmg[i];
      d.life -= dt;
      d.y += d.vy * dt;
      d.vy *= 1 - 3 * dt;
      if (d.life <= 0) this.dmg.splice(i, 1);
    }
    for (let i = this.tongues.length - 1; i >= 0; i--) {
      this.tongues[i].t -= dt;
      if (this.tongues[i].t <= 0) this.tongues.splice(i, 1);
    }
  }

  // ── боец ────────────────────────────────────────────────────
  private updateFighter(f: Fighter, dt: number) {
    // таймеры
    f.peckCd = Math.max(0, f.peckCd - dt);
    f.abilityCd = Math.max(0, f.abilityCd - dt);
    f.stunT = Math.max(0, f.stunT - dt);
    f.blindT = Math.max(0, f.blindT - dt);
    f.fearT = Math.max(0, f.fearT - dt);
    f.invulnT = Math.max(0, f.invulnT - dt);
    f.invisibleT = Math.max(0, f.invisibleT - dt);
    f.slowT = Math.max(0, f.slowT - dt);
    f.speedBuffT = Math.max(0, f.speedBuffT - dt);
    f.spawnProt = Math.max(0, f.spawnProt - dt);
    f.zenT = Math.max(0, f.zenT - dt);
    f.flashT = Math.max(0, f.flashT - dt);
    f.attackT = Math.max(0, f.attackT - dt);
    f.hurtT = Math.max(0, f.hurtT - dt);
    f.squash = lerp(f.squash, 1, 1 - Math.exp(-12 * dt));
    f.wing += dt * 9;
    f.bob += dt * 5;

    if (!f.alive) {
      f.respawnT -= dt;
      if (f.respawnT <= 0) this.respawn(f);
      return;
    }

    // регенерация от Грации
    if (f.healPerSec > 0 && f.graceT > 0) {
      f.graceT -= dt;
      f.hp = Math.min(f.maxHp, f.hp + f.healPerSec * dt);
      if (Math.random() < dt * 14) this.spark(f.x + rand(-16, 16), f.y + rand(-16, 16), '#ffe9a8', 1);
      if (f.graceT <= 0) f.healPerSec = 0;
    }

    // аура Дзен
    if (f.zenT > 0) {
      for (const o of this.fighters) {
        if (o === f || !o.alive) continue;
        if (dist2(f.x, f.y, o.x, o.y) < 220 * 220) o.slowT = Math.max(o.slowT, 0.25);
      }
    }

    // барабанная дробь
    if (f.drumShots > 0) {
      f.drumT -= dt;
      if (f.drumT <= 0) {
        f.drumT = 0.13;
        f.drumShots--;
        f.attackT = 0.09;
        this.coneHit(f, 96, 0.8, f.def.damage * 0.85, 150, 'drum');
      }
    }
    // тройной удар
    if (f.clawShots > 0) {
      f.clawT -= dt;
      if (f.clawT <= 0 && !f.dash) {
        f.clawShots--;
        f.clawT = 0.34;
        f.dash = {
          t: 0.17,
          dur: 0.17,
          dx: Math.cos(f.facing),
          dy: Math.sin(f.facing),
          speed: 950,
          kind: 'claw',
          hit: new Set(),
          dmg: 15,
          kb: 280,
        };
        f.attackT = 0.15;
        this.events.push({ type: 'ability', x: f.x, y: f.y, kind: 'claw', name: 'Тройной удар' });
      }
    }

    if (f.brain && f.isBot) f.input = f.brain.think(this, f, dt);

    const inp = f.input;
    const zs = this.sampleZone(f.x, f.y);

    // ── рывок ──
    if (f.dash) {
      const d = f.dash;
      d.t -= dt;
      f.vx = d.dx * d.speed;
      f.vy = d.dy * d.speed;
      f.facing = Math.atan2(d.dy, d.dx);
      f.attackT = Math.max(f.attackT, 0.06);
      if (d.kind !== 'steal' || true) {
        for (const o of this.fighters) {
          if (o === f || !o.alive || d.hit.has(o.id)) continue;
          if (dist2(f.x, f.y, o.x, o.y) < (f.r + o.r + 12) ** 2) {
            d.hit.add(o.id);
            this.applyDamage(f, o, d.dmg, d.kb, d.kind === 'steal' ? 120 : 300);
            if (d.kind === 'steal') {
              const stolen = Math.min(30, o.hp);
              o.hp -= stolen;
              f.hp = Math.min(f.maxHp, f.hp + stolen);
              this.dmg.push({ x: f.x, y: f.y - 40, vy: -40, text: `+${Math.round(stolen)}`, color: '#7CFC9A', life: 0.9, max: 0.9, scale: 1.1 });
              this.events.push({ type: 'hit', x: o.x, y: o.y, dmg: stolen, crit: true });
            }
            if (d.kind === 'slide') {
              this.hitstop = Math.max(this.hitstop, 0.07);
              this.shake = Math.max(this.shake, 9);
            }
            this.checkDeath(o, f);
          }
        }
      }
      if (Math.random() < dt * 40) {
        this.particles.push({
          x: f.x + rand(-10, 10),
          y: f.y + rand(-6, 10),
          vx: -d.dx * rand(20, 80),
          vy: -d.dy * rand(20, 80),
          life: 0.4,
          max: 0.4,
          size: rand(3, 7),
          color: d.kind === 'slide' ? '#eaf6ff' : d.kind === 'claw' ? '#ffd9ae' : '#9aa4b2',
          kind: 'puff',
          rot: 0,
          vr: 0,
          grav: 0,
        });
      }
      if (d.t <= 0) {
        f.dash = null;
        if (d.kind === 'steal') f.invulnT = Math.max(f.invulnT, 0.1);
      }
      this.moveWithCollisions(f, dt);
      return;
    }

    // ── управление ──
    let mx = inp.mx;
    let my = inp.my;
    if (f.stunT > 0) {
      mx = 0;
      my = 0;
    }
    if (f.fearT > 0) {
      // паника: управление инвертировано
      mx = -mx;
      my = -my;
    }

    let speed = f.def.speed;
    if (f.speedBuffT > 0) speed *= 1.38;
    if (f.slowT > 0) speed *= 0.6;
    if (zs.slow < 1) speed *= zs.slow;
    if (f.spinT > 0) speed *= 0.55;
    if (f.graceT > 0) speed *= 1.15;

    const k = zs.ice ? 2.4 : 13;
    const a = 1 - Math.exp(-k * dt);
    f.vx = lerp(f.vx, mx * speed, a);
    f.vy = lerp(f.vy, my * speed, a);

    // ветер
    if (zs.windX || zs.windY) {
      f.vx += zs.windX * dt * 2.2;
      f.vy += zs.windY * dt * 2.2;
    }
    // прилив
    if (this.wavePushT > 0) {
      const dx = this.map.w / 2 - f.x;
      const dy = this.map.h / 2 - f.y;
      const d = Math.hypot(dx, dy) || 1;
      const force = 780 * Math.min(1, this.wavePushT / 1.2);
      f.vx += (dx / d) * force * dt;
      f.vy += (dy / d) * force * dt;
      if (Math.random() < dt * 12) this.spark(f.x + rand(-20, 20), f.y + rand(-14, 14), '#bfefff', 0.7);
    }

    // лавa
    if (zs.lava) {
      f.hp -= 16 * dt;
      f.hurtT = Math.max(f.hurtT, 0.08);
      if (Math.random() < dt * 22) {
        this.particles.push({
          x: f.x + rand(-14, 14),
          y: f.y + rand(-10, 10),
          vx: rand(-20, 20),
          vy: rand(-90, -30),
          life: 0.6,
          max: 0.6,
          size: rand(3, 7),
          color: pick(['#ff9a3c', '#ffd23f', '#ff5a2c']),
          kind: 'spark',
          rot: 0,
          vr: 0,
          grav: -40,
        });
      }
      if (f.hp <= 0 && f.alive) this.kill(f, f.lastHitBy, 'лава');
    }

    // анимация ходьбы
    const sp = Math.hypot(f.vx, f.vy);
    if (sp > 30) {
      f.stepT += dt * sp * 0.05;
      if (Math.random() < dt * 3) {
        this.particles.push({
          x: f.x + rand(-8, 8),
          y: f.y + f.r * 0.7,
          vx: rand(-14, 14),
          vy: rand(-24, -6),
          life: 0.45,
          max: 0.45,
          size: rand(2.5, 5),
          color: this.map.mechanic === 'ice' ? '#ffffff' : this.map.mechanic === 'lava' ? '#8a6a52' : zs.slow < 1 ? '#6b5335' : '#ffffff',
          kind: 'puff',
          rot: 0,
          vr: 0,
          grav: 0,
        });
      }
    }

    // взгляд
    if (f.spinT > 0) {
      f.spinT -= dt;
      f.facing += dt * 22;
      f.spinTick -= dt;
      if (f.spinTick <= 0) {
        f.spinTick = 0.15;
        for (const o of this.fighters) {
          if (o === f || !o.alive) continue;
          if (dist2(f.x, f.y, o.x, o.y) < 175 * 175) this.applyDamage(f, o, 6, 60, 160);
        }
      }
      for (const o of this.fighters) {
        if (o === f || !o.alive) continue;
        const d2 = dist2(f.x, f.y, o.x, o.y);
        if (d2 < 200 * 200) {
          const d = Math.sqrt(d2) || 1;
          const pull = 340 * dt;
          o.vx += ((f.x - o.x) / d) * pull * 8;
          o.vy += ((f.y - o.y) / d) * pull * 8;
        }
      }
      // отбиваем снаряды
      for (const p of this.projectiles) {
        if (p.owner === f) continue;
        if (dist2(f.x, f.y, p.x, p.y) < 190 * 190) {
          const d = Math.hypot(p.x - f.x, p.y - f.y) || 1;
          p.vx = ((p.x - f.x) / d) * 620;
          p.vy = ((p.y - f.y) / d) * 620;
          p.owner = f;
          p.travelled = 0;
          p.maxDist = 900;
        }
      }
    } else if (f.attackT <= 0 && f.stunT <= 0) {
      const want = Math.atan2(inp.aimY - f.y, inp.aimX - f.x);
      f.facing = angleDiff(want, f.facing) * (1 - Math.exp(-18 * dt)) + f.facing;
    }

    // атака и способность
    if (f.stunT <= 0) {
      if (inp.peck && f.peckCd <= 0 && !f.dash && f.spinT <= 0) this.doPeck(f);
      if (inp.ability && f.abilityCd <= 0 && !f.dash && f.spinT <= 0) this.doAbility(f);
    }

    this.moveWithCollisions(f, dt);

    // предметы
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      if (dist2(f.x, f.y, pk.x, pk.y) < (f.r + 20) ** 2) {
        this.pickups.splice(i, 1);
        if (pk.kind === 'worm') {
          f.hp = Math.min(f.maxHp, f.hp + 35);
          this.dmg.push({ x: f.x, y: f.y - 44, vy: -46, text: '+35', color: '#7CFC9A', life: 1, max: 1, scale: 1.15 });
        } else if (pk.kind === 'bolt') {
          f.speedBuffT = 6;
          this.dmg.push({ x: f.x, y: f.y - 44, vy: -46, text: 'СКОРОСТЬ', color: '#ffe066', life: 1, max: 1, scale: 1 });
        } else {
          f.shield = 40;
          this.dmg.push({ x: f.x, y: f.y - 44, vy: -46, text: 'ЩИТ', color: '#8fd3ff', life: 1, max: 1, scale: 1 });
        }
        this.ring(f.x, f.y, 34, pk.kind === 'worm' ? '#7CFC9A' : pk.kind === 'bolt' ? '#ffe066' : '#8fd3ff', 0.4);
        this.events.push({ type: 'pickup', x: pk.x, y: pk.y, kind: pk.kind });
      }
    }

    if (f.hp <= 0 && f.alive) this.kill(f, f.lastHitBy, 'урон');
  }

  private moveWithCollisions(f: Fighter, dt: number) {
    f.x += f.vx * dt;
    f.y += f.vy * dt;

    // стены арены
    const m = 26;
    if (f.x < m) {
      f.x = m;
      f.vx = Math.abs(f.vx) * 0.3;
    }
    if (f.x > this.map.w - m) {
      f.x = this.map.w - m;
      f.vx = -Math.abs(f.vx) * 0.3;
    }
    if (f.y < m) {
      f.y = m;
      f.vy = Math.abs(f.vy) * 0.3;
    }
    if (f.y > this.map.h - m) {
      f.y = this.map.h - m;
      f.vy = -Math.abs(f.vy) * 0.3;
    }

    // препятствия
    for (const o of this.map.obstacles) {
      const c = { x: f.x, y: f.y, r: f.r };
      if (resolveCircleRect(c, o)) {
        f.x = c.x;
        f.y = c.y;
        f.vx *= 0.6;
        f.vy *= 0.6;
      }
    }

    // расталкивание бойцов
    for (const o of this.fighters) {
      if (o === f || !o.alive) continue;
      const d2 = dist2(f.x, f.y, o.x, o.y);
      const min = f.r + o.r;
      if (d2 < min * min && d2 > 0.0001) {
        const d = Math.sqrt(d2);
        const push = (min - d) / 2;
        const nx = (f.x - o.x) / d;
        const ny = (f.y - o.y) / d;
        f.x += nx * push;
        f.y += ny * push;
        o.x -= nx * push;
        o.y -= ny * push;
      }
    }
  }

  // ── атака ───────────────────────────────────────────────────
  private doPeck(f: Fighter) {
    f.peckCd = f.def.peckCd;
    f.attackT = 0.16;
    f.squash = 0.78;
    // рывок корпусом при клевке — даёт «вес» удару
    const lunge = f.def.lunge * 1.85;
    f.vx += Math.cos(f.facing) * lunge;
    f.vy += Math.sin(f.facing) * lunge;
    const hitSomething = this.coneHit(f, f.def.range + 14, 0.72, f.def.damage, 300, 'peck');
    if (!hitSomething) this.events.push({ type: 'ability', x: f.x, y: f.y, kind: 'peck', name: '' });
    // частицы клюва
    const bx = f.x + Math.cos(f.facing) * (f.r + 6);
    const by = f.y + Math.sin(f.facing) * (f.r + 6);
    for (let i = 0; i < 3; i++) {
      this.particles.push({
        x: bx,
        y: by,
        vx: Math.cos(f.facing) * rand(60, 160) + rand(-40, 40),
        vy: Math.sin(f.facing) * rand(60, 160) + rand(-40, 40),
        life: 0.25,
        max: 0.25,
        size: rand(2, 4),
        color: '#ffffff',
        kind: 'spark',
        rot: 0,
        vr: 0,
        grav: 0,
      });
    }
  }

  /** Удар конусом перед бойцом. Возвращает true, если хоть кто-то получил урон. */
  private coneHit(f: Fighter, range: number, cone: number, dmg: number, kb: number, cause: string) {
    let hitAny = false;
    for (const o of this.fighters) {
      if (o === f || !o.alive) continue;
      const d = dist(f.x, f.y, o.x, o.y);
      if (d > range + o.r) continue;
      const ang = angleTo(f.x, f.y, o.x, o.y);
      if (Math.abs(angleDiff(ang, f.facing)) > cone) continue;
      if (!this.hasLOS(f.x, f.y, o.x, o.y)) continue;
      this.applyDamage(f, o, dmg, kb, 200);
      hitAny = true;
      this.checkDeath(o, f);
    }
    if (!hitAny && cause === 'peck') {
      // попадание по препятствию — искры
      const bx = f.x + Math.cos(f.facing) * (f.r + 8);
      const by = f.y + Math.sin(f.facing) * (f.r + 8);
      if (this.blocked(bx, by, 4)) {
        for (let i = 0; i < 6; i++) {
          this.particles.push({
            x: bx,
            y: by,
            vx: rand(-160, 160),
            vy: rand(-160, 160),
            life: 0.3,
            max: 0.3,
            size: rand(2, 4),
            color: '#ffe066',
            kind: 'spark',
            rot: 0,
            vr: 0,
            grav: 200,
          });
        }
      }
    }
    return hitAny;
  }

  applyDamage(from: Fighter, to: Fighter, dmg: number, kb: number, kbAngle: number) {
    if (!to.alive || to.invulnT > 0 || to.spawnProt > 0) return;
    let d = dmg;
    if (to.def.armor < 1) d *= to.def.armor;
    if (to.zenT > 0) d *= 0.8;
    if (to.shield > 0) {
      const absorbed = Math.min(to.shield, d);
      to.shield -= absorbed;
      d -= absorbed;
      if (absorbed > 0) this.ring(to.x, to.y, 30, '#8fd3ff', 0.3);
    }
    if (d <= 0) return;
    to.hp -= d;
    to.flashT = 0.14;
    to.hurtT = 0.25;
    to.squash = 1.22;
    to.lastHitBy = from;
    from.damageDealt += d;

    const ang = angleTo(from.x, from.y, to.x, to.y);
    to.vx += Math.cos(ang) * kb;
    to.vy += Math.sin(ang) * kb;
    if (kbAngle > 250) to.squash = 1.3;

    const crit = d >= 30;
    this.dmg.push({
      x: to.x + rand(-8, 8),
      y: to.y - to.r - 6,
      vy: -70,
      text: String(Math.round(d)),
      color: crit ? '#ffd23f' : '#ffffff',
      life: 0.75,
      max: 0.75,
      scale: crit ? 1.35 : 1,
    });
    this.events.push({ type: 'hit', x: to.x, y: to.y, dmg: d, crit });
    for (let i = 0; i < (crit ? 12 : 7); i++) {
      this.particles.push({
        x: to.x,
        y: to.y,
        vx: Math.cos(ang + rand(-0.9, 0.9)) * rand(80, 300),
        vy: Math.sin(ang + rand(-0.9, 0.9)) * rand(80, 300),
        life: rand(0.25, 0.5),
        max: 0.5,
        size: rand(2.5, 6),
        color: pick([crit ? '#ffd23f' : '#ffffff', to.def.look.body, '#ffe066']),
        kind: 'feather',
        rot: rand(0, TAU),
        vr: rand(-12, 12),
        grav: 260,
      });
    }
    if (from.local) {
      this.hitstop = Math.max(this.hitstop, crit ? 0.055 : 0.03);
      this.shake = Math.max(this.shake, crit ? 8 : 4);
    }
    if (to.local) {
      this.shake = Math.max(this.shake, 6);
      this.flash = Math.max(this.flash, 0.35);
    }
  }

  private checkDeath(victim: Fighter, killer: Fighter | null) {
    if (victim.hp > 0 || !victim.alive) return;
    this.kill(victim, killer, 'клюв');
  }

  kill(victim: Fighter, killer: Fighter | null, cause: string) {
    if (!victim.alive) return;
    victim.alive = false;
    victim.hp = 0;
    victim.respawnT = 2.6;
    victim.deaths++;
    victim.streak = 0;
    victim.dash = null;
    victim.spinT = 0;
    victim.drumShots = 0;
    victim.clawShots = 0;
    victim.deathCause = cause;
    if (killer && killer !== victim) {
      killer.kos++;
      killer.streak++;
      killer.bestStreak = Math.max(killer.bestStreak, killer.streak);
    }
    // взрыв перьев
    for (let i = 0; i < 26; i++) {
      this.particles.push({
        x: victim.x,
        y: victim.y,
        vx: Math.cos(rand(0, TAU)) * rand(60, 380),
        vy: Math.sin(rand(0, TAU)) * rand(60, 380),
        life: rand(0.5, 1.1),
        max: 1.1,
        size: rand(3, 9),
        color: pick([victim.def.look.body, victim.def.look.belly, victim.def.look.accent, '#ffffff']),
        kind: 'feather',
        rot: rand(0, TAU),
        vr: rand(-14, 14),
        grav: 320,
      });
    }
    this.ring(victim.x, victim.y, 60, '#ffffff', 0.5);
    this.shake = Math.max(this.shake, 12);
    this.events.push({
      type: 'ko',
      x: victim.x,
      y: victim.y,
      killer: killer ? killer.name : cause,
      victim: victim.name,
      color: victim.def.look.accent,
    });
  }

  respawn(f: Fighter) {
    // точка возрождения подальше от врагов
    let best = this.map.spawns[0];
    let bestScore = -1;
    for (const s of this.map.spawns) {
      let minD = Infinity;
      for (const o of this.fighters) {
        if (o === f || !o.alive) continue;
        minD = Math.min(minD, dist(s.x, s.y, o.x, o.y));
      }
      if (minD > bestScore) {
        bestScore = minD;
        best = s;
      }
    }
    f.x = best.x + rand(-14, 14);
    f.y = best.y + rand(-14, 14);
    f.vx = 0;
    f.vy = 0;
    f.hp = f.maxHp;
    f.alive = true;
    f.spawnProt = 1.4;
    f.invulnT = 0.4;
    f.shield = 0;
    f.stunT = 0;
    f.fearT = 0;
    f.blindT = 0;
    f.slowT = 0;
    f.peckCd = 0.3;
    this.ring(f.x, f.y, 46, '#ffffff', 0.5);
    this.events.push({ type: 'respawn', x: f.x, y: f.y });
  }

  // ── способности ─────────────────────────────────────────────
  private doAbility(f: Fighter) {
    f.abilityCd = f.def.abilityCd;
    const id = f.def.ability;
    const ang = f.facing;
    switch (id) {
      case 'egg': {
        this.projectiles.push({
          kind: 'egg',
          x: f.x + Math.cos(ang) * (f.r + 6),
          y: f.y + Math.sin(ang) * (f.r + 6),
          vx: Math.cos(ang) * 520,
          vy: Math.sin(ang) * 520,
          r: 13,
          owner: f,
          life: 1.7,
          dmg: 40,
          travelled: 0,
          maxDist: 900,
          spin: 0,
        });
        f.squash = 0.85;
        break;
      }
      case 'shadow': {
        const step = 240;
        let tx = f.x + Math.cos(ang) * step;
        let ty = f.y + Math.sin(ang) * step;
        // не телепортируемся в стену — ищем ближайшую свободную точку
        for (let i = 0; i < 12 && this.blocked(tx, ty, f.r + 4); i++) {
          tx -= Math.cos(ang) * 22;
          ty -= Math.sin(ang) * 22;
        }
        for (let i = 0; i < 18; i++) {
          this.particles.push({
            x: f.x + rand(-16, 16),
            y: f.y + rand(-16, 16),
            vx: rand(-40, 40),
            vy: rand(-60, -10),
            life: rand(0.4, 0.8),
            max: 0.8,
            size: rand(5, 14),
            color: '#3b4162',
            kind: 'puff',
            rot: 0,
            vr: 0,
            grav: -20,
          });
        }
        f.x = clamp(tx, 30, this.map.w - 30);
        f.y = clamp(ty, 30, this.map.h - 30);
        f.invisibleT = 0.75;
        this.ring(f.x, f.y, 40, '#6f7bb8', 0.45);
        break;
      }
      case 'slide': {
        f.dash = { t: 0.5, dur: 0.5, dx: Math.cos(ang), dy: Math.sin(ang), speed: 640, kind: 'slide', hit: new Set(), dmg: 26, kb: 560 };
        f.squash = 0.7;
        break;
      }
      case 'veil': {
        for (const o of this.fighters) {
          if (o === f || !o.alive) continue;
          if (dist2(f.x, f.y, o.x, o.y) < 400 * 400) {
            o.blindT = 2.4;
            this.ring(o.x, o.y, 30, '#2b2f45', 0.5);
          }
        }
        this.ring(f.x, f.y, 400, '#2b2f45', 0.9);
        this.flash = Math.max(this.flash, 0.5);
        break;
      }
      case 'cyclone': {
        f.spinT = 1.0;
        f.spinTick = 0;
        this.ring(f.x, f.y, 175, '#ffd23f', 0.7);
        break;
      }
      case 'quack': {
        for (const o of this.fighters) {
          if (o === f || !o.alive) continue;
          if (dist2(f.x, f.y, o.x, o.y) < 285 * 285) {
            o.fearT = 1.5;
            o.fearX = f.x;
            o.fearY = f.y;
            this.applyDamage(f, o, 12, 320, 240);
            this.checkDeath(o, f);
          }
        }
        this.ring(f.x, f.y, 285, '#ffd23f', 0.6);
        this.ring(f.x, f.y, 160, '#fff3c4', 0.45);
        break;
      }
      case 'drum': {
        f.drumShots = 6;
        f.drumT = 0;
        f.squash = 0.8;
        break;
      }
      case 'grace': {
        f.invulnT = 1.8;
        f.graceT = 1.8;
        f.healPerSec = 35 / 1.8;
        f.speedBuffT = Math.max(f.speedBuffT, 1.8);
        this.ring(f.x, f.y, 60, '#ffc2d6', 0.8);
        break;
      }
      case 'zen': {
        f.hp = Math.min(f.maxHp, f.hp + 30);
        f.zenT = 2.6;
        f.squash = 1.2;
        this.dmg.push({ x: f.x, y: f.y - 46, vy: -40, text: '+30', color: '#7CFC9A', life: 1, max: 1, scale: 1.1 });
        this.ring(f.x, f.y, 220, '#c9f0a0', 1);
        break;
      }
      case 'steal': {
        f.dash = { t: 0.32, dur: 0.32, dx: Math.cos(ang), dy: Math.sin(ang), speed: 900, kind: 'steal', hit: new Set(), dmg: 12, kb: 200 };
        break;
      }
      case 'claw': {
        f.clawShots = 3;
        f.clawT = 0;
        break;
      }
      case 'tongue': {
        this.projectiles.push({
          kind: 'tongue',
          x: f.x,
          y: f.y,
          vx: Math.cos(ang) * 1000,
          vy: Math.sin(ang) * 1000,
          r: 12,
          owner: f,
          life: 0.5,
          dmg: 18,
          travelled: 0,
          maxDist: 330,
          spin: 0,
        });
        f.squash = 0.85;
        break;
      }
    }
    this.events.push({ type: 'ability', x: f.x, y: f.y, kind: id, name: f.def.abilityName });
  }

  // ── снаряды ─────────────────────────────────────────────────
  private updateProjectiles(dt: number) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      const stepX = p.vx * dt;
      const stepY = p.vy * dt;
      p.x += stepX;
      p.y += stepY;
      p.travelled += Math.hypot(stepX, stepY);
      p.spin += dt * 12;

      let boom = false;
      if (p.kind === 'egg') {
        if (p.life <= 0 || p.travelled >= p.maxDist) boom = true;
        if (this.blocked(p.x, p.y, p.r)) boom = true;
        if (!boom) {
          for (const o of this.fighters) {
            if (o === p.owner || !o.alive) continue;
            if (dist2(p.x, p.y, o.x, o.y) < (p.r + o.r) ** 2) {
              boom = true;
              break;
            }
          }
        }
      } else {
        // язык
        if (p.travelled >= p.maxDist || p.life <= 0) {
          this.tongues.push({ x1: p.owner.x, y1: p.owner.y, x2: p.x, y2: p.y, t: 0.12, color: '#e86a8a' });
          this.projectiles.splice(i, 1);
          continue;
        }
        for (const o of this.fighters) {
          if (o === p.owner || !o.alive) continue;
          if (dist2(p.x, p.y, o.x, o.y) < (p.r + o.r) ** 2) {
            this.tongues.push({ x1: p.owner.x, y1: p.owner.y, x2: o.x, y2: o.y, t: 0.22, color: '#e86a8a' });
            this.applyDamage(p.owner, o, p.dmg, 60, 0);
            // притягиваем к хозяину языка
            const ang = angleTo(o.x, o.y, p.owner.x, p.owner.y);
            o.vx = Math.cos(ang) * 720;
            o.vy = Math.sin(ang) * 720;
            o.stunT = Math.max(o.stunT, 0.35);
            this.checkDeath(o, p.owner);
            boom = true;
            break;
          }
        }
        if (boom) {
          this.projectiles.splice(i, 1);
          continue;
        }
      }

      if (p.kind === 'egg' && Math.random() < dt * 20) {
        this.particles.push({
          x: p.x,
          y: p.y,
          vx: rand(-20, 20),
          vy: rand(-20, 20),
          life: 0.4,
          max: 0.4,
          size: rand(2, 4),
          color: '#fff8e0',
          kind: 'puff',
          rot: 0,
          vr: 0,
          grav: 0,
        });
      }

      if (boom && p.kind === 'egg') {
        this.explode(p);
        this.projectiles.splice(i, 1);
      } else if (p.life <= 0 && p.kind === 'egg') {
        this.explode(p);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private explode(p: Projectile) {
    const R = 118;
    for (const o of this.fighters) {
      if (!o.alive) continue;
      const d = dist(p.x, p.y, o.x, o.y);
      if (d > R + o.r) continue;
      const falloff = 1 - clamp(d / (R + o.r), 0, 1) * 0.45;
      this.applyDamage(p.owner, o, p.dmg * falloff, 460, 320);
      this.checkDeath(o, p.owner);
    }
    for (let i = 0; i < 30; i++) {
      const a = rand(0, TAU);
      const s = rand(80, 420);
      this.particles.push({
        x: p.x,
        y: p.y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: rand(0.3, 0.7),
        max: 0.7,
        size: rand(3, 11),
        color: pick(['#ffd23f', '#ff9a3c', '#fff8e0', '#ff5a2c']),
        kind: i % 3 === 0 ? 'puff' : 'spark',
        rot: rand(0, TAU),
        vr: rand(-10, 10),
        grav: 120,
      });
    }
    this.ring(p.x, p.y, R, '#ffd23f', 0.55);
    this.ring(p.x, p.y, R * 0.55, '#ffffff', 0.35);
    this.shake = Math.max(this.shake, 14);
    this.events.push({ type: 'ability', x: p.x, y: p.y, kind: 'egg', name: 'Бум!' });
  }

  // ── предметы ────────────────────────────────────────────────
  private updatePickups(dt: number) {
    this.pickupTimer -= dt;
    if (this.pickupTimer <= 0 && this.pickups.length < 5) {
      this.pickupTimer = rand(4, 7);
      const kind = pick<Pickup['kind']>(['worm', 'worm', 'bolt', 'shield']);
      const p = this.randomFreePoint(90);
      this.pickups.push({ kind, x: p.x, y: p.y, life: 26, age: 0, phase: rand(0, TAU) });
      this.ring(p.x, p.y, 26, '#ffffff', 0.5);
    }
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.life -= dt;
      p.age += dt;
      p.phase += dt * 3;
      if (p.life <= 0) this.pickups.splice(i, 1);
    }
  }

  // ── эффекты ─────────────────────────────────────────────────
  ring(x: number, y: number, r: number, color: string, life: number) {
    this.particles.push({ x, y, vx: 0, vy: 0, life, max: life, size: r, color, kind: 'ring', rot: 0, vr: 0, grav: 0 });
  }
  spark(x: number, y: number, color: string, scale: number) {
    this.particles.push({
      x,
      y,
      vx: rand(-30, 30),
      vy: rand(-70, -20),
      life: rand(0.3, 0.6),
      max: 0.6,
      size: rand(2, 4) * scale,
      color,
      kind: 'spark',
      rot: 0,
      vr: 0,
      grav: 40,
    });
  }

  // ── вспомогательное для ИИ и интерфейса ────────────────────
  enemiesOf(f: Fighter) {
    return this.fighters.filter((o) => o !== f && o.alive);
  }

  /** Жив ли ещё кто-то, кроме f (для дуэлей) */
  aliveCount() {
    return this.fighters.filter((f) => f.alive).length;
  }

  standings(): Fighter[] {
    return [...this.fighters].sort((a, b) => b.kos - a.kos || a.deaths - b.deaths || b.damageDealt - a.damageDealt);
  }
}

export const emptyInput = (): InputState => ({ mx: 0, my: 0, aimX: 0, aimY: 0, peck: false, ability: false, pause: false, touch: false });
export type { Rect };
