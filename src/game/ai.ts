// ─────────────────────────────────────────────────────────────
//  ПИК-ПИК: мозг ботов. Навык (0.3–1) влияет на реакцию, точность
//  прицела и частоту использования способностей.
// ─────────────────────────────────────────────────────────────
import { angleTo, chance, clamp, dist, dist2, rand, type InputState } from './core';
import type { Fighter, World } from './world';

export class BotBrain {
  skill: number;
  private thinkT = 0;
  private dirX = 0;
  private dirY = 0;
  private strafe = 1;
  private wantPeck = false;
  private wantAbility = false;
  private aimX = 0;
  private aimY = 0;
  private wanderX = 1000;
  private wanderY = 650;
  private wanderT = 0;
  private dodgeT = 0;
  private dodgeX = 0;
  private dodgeY = 0;
  private aggro = 0.5;

  constructor(skill: number) {
    this.skill = clamp(skill, 0.25, 1);
    this.aggro = rand(0.35, 0.85);
  }

  think(world: World, me: Fighter, dt: number): InputState {
    this.thinkT -= dt;
    this.dodgeT = Math.max(0, this.dodgeT - dt);
    this.wanderT -= dt;

    if (this.thinkT <= 0) {
      this.thinkT = 0.07 + (1 - this.skill) * 0.26;
      this.plan(world, me);
    }

    // цель прицела — с упреждением
    let ax = this.aimX;
    let ay = this.aimY;
    const target = this.findTarget(world, me);
    if (target) {
      const lead = 0.08 + (1 - this.skill) * 0.12;
      ax = target.x + target.vx * lead;
      ay = target.y + target.vy * lead;
      const err = (1 - this.skill) * 0.42 + (me.blindT > 0 ? 0.5 : 0);
      const a = angleTo(me.x, me.y, ax, ay) + rand(-err, err);
      const d = dist(me.x, me.y, ax, ay);
      ax = me.x + Math.cos(a) * d;
      ay = me.y + Math.sin(a) * d;
    }

    let mx = this.dirX;
    let my = this.dirY;
    if (this.dodgeT > 0) {
      mx = this.dodgeX;
      my = this.dodgeY;
    }
    // лёгкое «дыхание», чтобы боты не выглядели роботами
    mx += Math.sin(world.time * 1.7 + me.id * 2.1) * 0.12;
    my += Math.cos(world.time * 1.3 + me.id * 1.7) * 0.12;
    const l = Math.hypot(mx, my);
    if (l > 1) {
      mx /= l;
      my /= l;
    }

    const out: InputState = {
      mx,
      my,
      aimX: ax,
      aimY: ay,
      peck: this.wantPeck,
      ability: this.wantAbility,
      pause: false,
      touch: false,
    };
    // одиночные нажатия — чтобы не спамить каждый кадр
    this.wantAbility = false;
    this.wantPeck = this.wantPeck && chance(0.6);
    return out;
  }

  private findTarget(world: World, me: Fighter): Fighter | null {
    let best: Fighter | null = null;
    let bestD = Infinity;
    for (const o of world.fighters) {
      if (o === me || !o.alive) continue;
      const d2v = dist2(me.x, me.y, o.x, o.y);
      if (o.invisibleT > 0 && d2v > 150 * 150) continue;
      if (o.spawnProt > 0 && d2v > 200 * 200) continue;
      const score = Math.sqrt(d2v) * (o.hp / o.maxHp < 0.4 ? 0.7 : 1);
      if (score < bestD) {
        bestD = score;
        best = o;
      }
    }
    return best;
  }

  private plan(world: World, me: Fighter) {
    const target = this.findTarget(world, me);
    this.wantPeck = false;

    // паника — убегаем от источника страха
    if (me.fearT > 0) {
      const a = angleTo(me.fearX, me.fearY, me.x, me.y);
      this.dirX = Math.cos(a);
      this.dirY = Math.sin(a);
      return;
    }

    // слепота — держимся подальше и стреляем наугад
    if (me.blindT > 0 && chance(0.6)) {
      this.dirX = Math.cos(world.time * 3 + me.id);
      this.dirY = Math.sin(world.time * 2.4 + me.id);
      return;
    }

    // опасная зона (лава) — выбираемся
    const zs = world.sampleZone(me.x, me.y);
    if (zs.lava) {
      let ax = 0;
      let ay = 0;
      for (const z of world.map.zones) {
        if (z.kind !== 'lava' || !world.inZone(z, me.x, me.y)) continue;
        const cx = z.x + z.w / 2;
        const cy = z.y + z.h / 2;
        const a = angleTo(cx, cy, me.x, me.y);
        ax += Math.cos(a);
        ay += Math.sin(a);
      }
      const l = Math.hypot(ax, ay) || 1;
      this.dirX = ax / l;
      this.dirY = ay / l;
      return;
    }

    // предметы, если здоровье просело
    const lowHp = me.hp / me.maxHp < 0.5;
    if (lowHp || chance(0.12)) {
      let bestP: { x: number; y: number } | null = null;
      let bestD = lowHp ? 620 : 380;
      for (const p of world.pickups) {
        if (!lowHp && p.kind !== 'shield') continue;
        const d = dist(me.x, me.y, p.x, p.y);
        if (d < bestD) {
          bestD = d;
          bestP = p;
        }
      }
      if (bestP) {
        this.steerTo(world, me, bestP.x, bestP.y);
        if (target && dist(me.x, me.y, target.x, target.y) < me.def.range + target.r + 14) {
          this.wantPeck = chance(0.5 + this.skill * 0.5);
          this.maybeAbility(world, me, target);
        }
        return;
      }
    }

    if (!target) {
      // бродим
      if (this.wanderT <= 0 || dist(me.x, me.y, this.wanderX, this.wanderY) < 60) {
        const p = world.randomFreePoint(120);
        this.wanderX = p.x;
        this.wanderY = p.y;
        this.wanderT = rand(2, 4);
      }
      this.steerTo(world, me, this.wanderX, this.wanderY);
      return;
    }

    const d = dist(me.x, me.y, target.x, target.y);
    const reach = me.def.range + target.r + 12;

    // уклонение от рывков и замаха
    if (this.dodgeT <= 0 && d < 200 && (target.dash || target.attackT > 0.05) && chance(this.skill * 0.75)) {
      const a = angleTo(target.x, target.y, me.x, me.y) + (chance(0.5) ? 1.2 : -1.2);
      this.dodgeX = Math.cos(a);
      this.dodgeY = Math.sin(a);
      this.dodgeT = 0.28;
    }

    // атака
    const canHit = d < reach + 16 && world.hasLOS(me.x, me.y, target.x, target.y);
    if (canHit && chance(0.45 + this.skill * 0.55)) this.wantPeck = true;
    if (chance(0.3 + this.skill * 0.7)) this.maybeAbility(world, me, target);

    // позиционирование
    const meleeBias = this.aggro;
    if (d > reach * 1.05) {
      this.steerTo(world, me, target.x, target.y);
    } else if (d < reach * 0.6) {
      const a = angleTo(target.x, target.y, me.x, me.y);
      this.dirX = Math.cos(a) * 0.8;
      this.dirY = Math.sin(a) * 0.8;
      this.avoidWalls(world, me);
    } else {
      // кружим вокруг цели
      if (chance(0.12)) this.strafe *= -1;
      const a = angleTo(me.x, me.y, target.x, target.y) + (Math.PI / 2) * this.strafe;
      const push = meleeBias > 0.6 ? 0.25 : -0.1;
      this.dirX = Math.cos(a) + Math.cos(angleTo(me.x, me.y, target.x, target.y)) * push;
      this.dirY = Math.sin(a) + Math.sin(angleTo(me.x, me.y, target.x, target.y)) * push;
      this.avoidWalls(world, me);
      // не стоим в медленных зонах
      const z2 = world.sampleZone(me.x + this.dirX * 60, me.y + this.dirY * 60);
      if (z2.slow < 1 && chance(0.5)) this.strafe *= -1;
    }
  }

  private steerTo(world: World, me: Fighter, tx: number, ty: number) {
    let a = angleTo(me.x, me.y, tx, ty);
    for (let i = 0; i < 5; i++) {
      const px = me.x + Math.cos(a) * (me.r + 44);
      const py = me.y + Math.sin(a) * (me.r + 44);
      const z = world.sampleZone(px, py);
      if (!world.blocked(px, py, me.r) && !z.lava) break;
      a += i % 2 === 0 ? 0.7 : -1.4;
    }
    this.dirX = Math.cos(a);
    this.dirY = Math.sin(a);
  }

  private avoidWalls(world: World, me: Fighter) {
    const px = me.x + this.dirX * (me.r + 40);
    const py = me.y + this.dirY * (me.r + 40);
    if (world.blocked(px, py, me.r)) {
      const a = Math.atan2(this.dirY, this.dirX) + 1.1;
      this.dirX = Math.cos(a);
      this.dirY = Math.sin(a);
    }
  }

  private maybeAbility(world: World, me: Fighter, target: Fighter) {
    if (me.abilityCd > 0) return;
    const d = dist(me.x, me.y, target.x, target.y);
    const hpRatio = me.hp / me.maxHp;
    const near = (min: number, max: number) => d >= min && d <= max;
    let ok = false;
    switch (me.def.ability) {
      case 'egg':
        ok = near(140, 480);
        break;
      case 'shadow':
        ok = d > 280 || (hpRatio < 0.3 && d < 220);
        if (hpRatio < 0.3 && d < 220) {
          // убегаем в тень
          const a = angleTo(target.x, target.y, me.x, me.y);
          this.dirX = Math.cos(a);
          this.dirY = Math.sin(a);
        }
        break;
      case 'slide':
        ok = near(130, 520);
        break;
      case 'veil':
        ok = d < 360;
        break;
      case 'cyclone':
        ok = d < 210;
        break;
      case 'quack':
        ok = d < 260;
        break;
      case 'drum':
        ok = d < 140;
        break;
      case 'grace':
        ok = hpRatio < 0.6 && d < 320;
        break;
      case 'zen':
        ok = hpRatio < 0.7;
        break;
      case 'steal':
        ok = near(150, 330);
        break;
      case 'claw':
        ok = d < 220;
        break;
      case 'tongue':
        ok = near(150, 300);
        break;
    }
    if (ok && chance(0.5 + this.skill * 0.5)) this.wantAbility = true;
    void world;
  }
}
