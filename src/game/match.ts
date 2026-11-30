// ─────────────────────────────────────────────────────────────
//  ПИК-ПИК: матч — игровой цикл, HUD, конец матча
// ─────────────────────────────────────────────────────────────
import { audio, clamp, fmtTime, pick, rand, randInt, TAU, type Input, type InputState } from './core';
import { BOT_NAMES, BOT_TAGS, CHARACTERS, MAPS, charById, mapById } from './data';
import { Renderer, drawCreature } from './render';
import { World, type Fighter, type FighterConfig } from './world';
import type { Mode } from '../profile';

export interface MatchOptions {
  mode: Mode;
  mapId: string;
  charId: string;
  playerName: string;
  rating: number;
  canvas: HTMLCanvasElement;
  hud: HTMLElement;
  input: Input;
  onEnd: (r: MatchResult) => void;
  onExit: () => void;
  shake: boolean;
  roster?: { name: string; charId: string; rating: number; skill: number }[];
}

export interface Standing {
  name: string;
  charId: string;
  kos: number;
  deaths: number;
  damage: number;
  rating: number;
  isLocal: boolean;
}

export interface MatchResult {
  mode: Mode;
  mapId: string;
  mapName: string;
  place: number;
  players: number;
  kos: number;
  deaths: number;
  damage: number;
  win: boolean;
  standings: Standing[];
  oppRatings: number[];
}

const MODE_LABEL: Record<Mode, string> = { ffa: 'КАЖДЫЙ ЗА СЕБЯ', duel: 'ДУЭЛЬ 1×1', training: 'ТРЕНИРОВКА' };

export class Match {
  world: World;
  renderer: Renderer;
  input: Input;
  hudEl: HTMLElement;
  opts: MatchOptions;
  state: 'countdown' | 'playing' | 'paused' | 'over' = 'countdown';
  countdown = 3.4;
  timeLeft: number;
  koLimit: number;
  raf = 0;
  last = 0;
  acc = 0;
  prevAbility = false;
  killfeed: { killer: string; victim: string; color: string; t: number }[] = [];
  bannerT = 0;
  endT = 0;
  result: MatchResult | null = null;
  private hud!: {
    timer: HTMLElement;
    hp: HTMLElement;
    hpText: HTMLElement;
    kos: HTMLElement;
    board: HTMLElement;
    feed: HTMLElement;
    abilityFill: HTMLElement;
    abilityRing: HTMLElement;
    abilityName: HTMLElement;
    banner: HTMLElement;
    pause: HTMLElement;
    meName: HTMLElement;
    meKo: HTMLElement;
    modeLabel: HTMLElement;
    center: HTMLElement;
  };

  constructor(opts: MatchOptions) {
    this.opts = opts;
    const map = mapById(opts.mapId);
    const playersCount = opts.mode === 'duel' ? 2 : 4;
    this.timeLeft = opts.mode === 'duel' ? 120 : 150;
    this.koLimit = opts.mode === 'duel' ? 6 : 12;
    if (opts.mode === 'training') {
      this.timeLeft = 999;
      this.koLimit = 12;
    }

    const used = new Set<string>();
    const configs: FighterConfig[] = [
      { name: opts.playerName, charId: opts.charId, rating: opts.rating, isBot: false, skill: 1, local: true },
    ];
    const roster = opts.roster ?? [];
    for (let i = 1; i < playersCount; i++) {
      const preset = roster[i - 1];
      if (preset) {
        configs.push({ name: preset.name, charId: preset.charId, rating: preset.rating, isBot: true, skill: preset.skill });
        continue;
      }
      const rating = Math.round(clamp(opts.rating + rand(-190, 190), 350, 2400));
      let name = '';
      for (let k = 0; k < 40; k++) {
        name = Math.random() < 0.3 ? `${pick(BOT_TAGS)} ${pick(BOT_NAMES)}` : pick(BOT_NAMES);
        if (!used.has(name) && name !== opts.playerName) break;
      }
      used.add(name);
      const charId = pick(CHARACTERS).id;
      configs.push({
        name,
        charId,
        rating,
        isBot: true,
        skill: clamp(0.3 + (rating - 800) * 0.0009 + rand(-0.06, 0.06), 0.3, 1),
      });
    }

    this.world = new World(map, configs);
    this.renderer = new Renderer(opts.canvas);
    this.input = opts.input;
    this.hudEl = opts.hud;
    this.buildHud();
    if (!opts.shake) this.world.shake = 0;
  }

  // ── HUD ─────────────────────────────────────────────────────
  private buildHud() {
    const map = this.world.map;
    const me = this.world.local!;
    this.hudEl.innerHTML = `
      <div class="hud-top">
        <div class="me-card">
          <canvas class="me-portrait" width="112" height="112"></canvas>
          <div class="me-info">
            <div class="me-name"></div>
            <div class="hp-wrap"><div class="hp-fill"></div><span class="hp-text"></span></div>
            <div class="me-stats"><span class="me-ko">0</span> нокаутов</div>
          </div>
        </div>
        <div class="hud-center">
          <div class="mode-label"></div>
          <div class="timer">0:00</div>
        </div>
        <div class="scoreboard"></div>
      </div>
      <div class="killfeed"></div>
      <div class="ability-bar">
        <div class="ability-ring"><div class="ability-fill"></div><div class="ability-key">SPACE</div></div>
        <div class="ability-text"><div class="ability-name"></div><div class="ability-hint">ЛКМ / J — клюнуть · ПКМ / SPACE — спек</div></div>
      </div>
      <div class="touch-ui">
        <div class="tbtn tbtn-peck" data-touch="peck">ПИК</div>
        <div class="tbtn tbtn-ab" data-touch="ability">СПЕК</div>
      </div>
      <div class="banner"></div>
      <div class="pause-overlay">
        <div class="pause-card">
          <h2>ПАУЗА</h2>
          <p>Матч приостановлен</p>
          <div class="pause-btns">
            <button class="btn primary" data-act="resume">ПРОДОЛЖИТЬ</button>
            <button class="btn ghost" data-act="leave">ВЫЙТИ ИЗ МАТЧА</button>
          </div>
        </div>
      </div>
    `;
    const q = <T extends HTMLElement>(s: string) => this.hudEl.querySelector(s) as T;
    this.hud = {
      timer: q('.timer'),
      hp: q('.hp-fill'),
      hpText: q('.hp-text'),
      kos: q('.me-ko'),
      board: q('.scoreboard'),
      feed: q('.killfeed'),
      abilityFill: q('.ability-fill'),
      abilityRing: q('.ability-ring'),
      abilityName: q('.ability-name'),
      banner: q('.banner'),
      pause: q('.pause-overlay'),
      meName: q('.me-name'),
      meKo: q('.me-ko'),
      modeLabel: q('.mode-label'),
      center: q('.hud-center'),
    };
    this.hud.meName.textContent = me.name;
    this.hud.modeLabel.textContent = `${MODE_LABEL[this.opts.mode]} · ${map.name}`;
    this.hud.abilityName.textContent = me.def.abilityName;
    const portrait = q<HTMLCanvasElement>('.me-portrait');
    const pc = portrait.getContext('2d')!;
    pc.scale(2, 2);
    drawCreature(pc, me.def, { x: 28, y: 30, facing: -0.35, wing: 1.2, scale: 1.15 });

    this.renderBoard();
    this.hud.pause.addEventListener('click', (e) => {
      const act = (e.target as HTMLElement).dataset.act;
      if (act === 'resume') this.togglePause();
      if (act === 'leave') this.opts.onExit();
    });
  }

  private renderBoard() {
    const sorted = [...this.world.fighters].sort((a, b) => b.kos - a.kos || a.deaths - b.deaths);
    this.hud.board.innerHTML = '';
    for (const f of sorted) {
      const row = document.createElement('div');
      row.className = `sb-row${f.local ? ' me' : ''}${f.alive ? '' : ' dead'}`;
      const cv = document.createElement('canvas');
      cv.width = 52;
      cv.height = 52;
      cv.className = 'sb-portrait';
      const c = cv.getContext('2d')!;
      c.scale(2, 2);
      drawCreature(c, f.def, { x: 13, y: 14, facing: -0.4, wing: 0.6, scale: 0.72 });
      const info = document.createElement('div');
      info.className = 'sb-info';
      info.innerHTML = `<div class="sb-name">${escapeHtml(f.name)}</div><div class="sb-sub">${f.kos} КО · ${f.deaths} см.</div>`;
      const ko = document.createElement('div');
      ko.className = 'sb-ko';
      ko.textContent = String(f.kos);
      row.append(cv, info, ko);
      this.hud.board.appendChild(row);
    }
  }

  private pushFeed(e: { killer: string; victim: string; color: string }) {
    this.killfeed.unshift({ ...e, t: 6 });
    if (this.killfeed.length > 5) this.killfeed.pop();
    this.renderFeed();
  }

  private renderFeed() {
    this.hud.feed.innerHTML = this.killfeed
      .map(
        (k) =>
          `<div class="feed-row" style="opacity:${clamp(k.t / 1.5, 0, 1)}"><span class="fk">${escapeHtml(k.killer)}</span><span class="ficon">✖</span><span class="fv" style="color:${k.color}">${escapeHtml(k.victim)}</span></div>`,
      )
      .join('');
  }

  banner(text: string, cls = '') {
    this.hud.banner.textContent = text;
    this.hud.banner.className = `banner show ${cls}`;
    this.bannerT = 2.2;
  }

  togglePause() {
    if (this.state === 'playing') {
      this.state = 'paused';
      this.hud.pause.classList.add('show');
    } else if (this.state === 'paused') {
      this.state = 'playing';
      this.hud.pause.classList.remove('show');
      this.last = performance.now();
    }
  }

  // ── цикл ────────────────────────────────────────────────────
  start() {
    this.last = performance.now();
    const loop = (ts: number) => {
      this.raf = requestAnimationFrame(loop);
      const dt = clamp((ts - this.last) / 1000, 0, 0.05);
      this.last = ts;
      this.frame(dt);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.hudEl.innerHTML = '';
  }

  private frame(dt: number) {
    const local = this.world.local!;
    const st = this.input.read((x, y) => this.renderer.screenToWorld(x, y));

    if (this.state === 'countdown') {
      const prev = Math.ceil(this.countdown);
      this.countdown -= dt;
      const now = Math.ceil(this.countdown);
      if (now !== prev && now > 0) {
        audio.play('countdown');
        this.banner(String(now), 'count');
        this.bannerT = 0.9;
      }
      if (this.countdown <= 0) {
        this.state = 'playing';
        audio.play('start');
        this.banner('В БОЙ!', 'go');
      }
    } else if (this.state === 'playing') {
      this.applyInput(local, st);
      this.acc += dt;
      const step = 1 / 60;
      let n = 0;
      while (this.acc >= step && n < 5) {
        this.world.update(step);
        this.acc -= step;
        n++;
      }
      this.timeLeft -= dt;
      this.checkEnd();
    } else if (this.state === 'over') {
      this.acc += dt;
      const step = 1 / 60;
      while (this.acc >= step) {
        this.world.update(step);
        this.acc -= step;
      }
      this.endT -= dt;
      if (this.endT <= 0 && this.result) {
        const r = this.result;
        this.result = null;
        this.opts.onEnd(r);
        return;
      }
    }

    // события мира → звук/киллфид
    for (const ev of this.world.events) {
      if (ev.type === 'hit') {
        if (dist2f(local, ev.x, ev.y) < 900 * 900) audio.play(ev.crit ? 'hit' : 'hit');
      } else if (ev.type === 'ko') {
        audio.play('ko');
        this.pushFeed({ killer: ev.killer, victim: ev.victim, color: ev.color });
        if (ev.killer === local.name) {
          this.banner(`НОКАУТ! ${local.streak > 1 ? `СЕРИЯ ×${local.streak}` : ''}`.trim(), 'ko');
          if (local.streak === 3) this.banner('СЕРИЯ ×3 — ОТЛИЧНО!', 'streak');
          if (local.streak === 5) this.banner('НЕУДЕРЖИМЫЙ! ×5', 'streak');
        } else if (ev.victim === local.name) {
          audio.play('lose');
        }
      } else if (ev.type === 'pickup') {
        audio.play('pickup');
      } else if (ev.type === 'ability') {
        if (ev.kind !== 'peck') audio.play('ability');
      } else if (ev.type === 'respawn') {
        audio.play('countdown');
      }
    }
    this.world.events.length = 0;

    // звук клевка локального игрока
    if (local.peckCd > 0 && local.attackT > 0.14 && !this.peckedThisFrame) {
      audio.play('peck');
      this.peckedThisFrame = true;
    }
    if (local.attackT <= 0.14) this.peckedThisFrame = false;

    // таймер банера и киллфида
    if (this.bannerT > 0) {
      this.bannerT -= dt;
      if (this.bannerT <= 0) this.hud.banner.className = 'banner';
    }
    let dirty = false;
    for (const k of this.killfeed) {
      k.t -= dt;
      if (k.t <= 0) dirty = true;
    }
    this.killfeed = this.killfeed.filter((k) => k.t > 0);
    if (dirty) this.renderFeed();

    this.renderer.updateCamera(this.world, dt, local.input.aimX, local.input.aimY);
    this.renderer.draw(this.world, dt, st.touch ? null : { x: this.input.mouse.x, y: this.input.mouse.y });

    this.updateHud(local, st);
    this.input.endFrame();
  }
  private peckedThisFrame = false;

  private applyInput(local: Fighter, st: InputState) {
    let aimX = st.aimX;
    let aimY = st.aimY;
    if (st.touch || (!this.input.mouse.inside && !st.touch)) {
      // автонаведение для тача
      let best: Fighter | null = null;
      let bd = 520 * 520;
      for (const o of this.world.fighters) {
        if (o === local || !o.alive) continue;
        const d = (o.x - local.x) ** 2 + (o.y - local.y) ** 2;
        if (d < bd) {
          bd = d;
          best = o;
        }
      }
      if (best) {
        aimX = best.x;
        aimY = best.y;
      } else {
        aimX = local.x + Math.cos(local.facing) * 120;
        aimY = local.y + Math.sin(local.facing) * 120;
      }
    }
    const abilityPressed = st.ability && !this.prevAbility;
    this.prevAbility = st.ability;
    local.input = {
      mx: st.mx,
      my: st.my,
      aimX,
      aimY,
      peck: st.peck,
      ability: abilityPressed,
      pause: false,
      touch: st.touch,
    };
  }

  private updateHud(local: Fighter, st: InputState) {
    const hud = this.hud;
    hud.timer.textContent = this.opts.mode === 'training' ? '∞' : fmtTime(Math.max(0, this.timeLeft));
    hud.timer.classList.toggle('low', this.timeLeft < 20 && this.opts.mode !== 'training');
    const hpT = clamp(local.hp / local.maxHp, 0, 1);
    hud.hp.style.width = `${hpT * 100}%`;
    hud.hp.style.background = hpT > 0.55 ? 'linear-gradient(180deg,#7be08a,#3fae52)' : hpT > 0.28 ? 'linear-gradient(180deg,#ffd23f,#e0a020)' : 'linear-gradient(180deg,#ff7a6b,#d63a2c)';
    hud.hpText.textContent = `${Math.max(0, Math.ceil(local.hp))} / ${local.maxHp}`;
    hud.kos.textContent = String(local.kos);
    // способность
    const cd = local.def.abilityCd;
    const t = cd > 0 ? clamp(local.abilityCd / cd, 0, 1) : 0;
    hud.abilityFill.style.height = `${(1 - t) * 100}%`;
    hud.abilityRing.classList.toggle('ready', local.abilityCd <= 0);
    hud.abilityRing.classList.toggle('hidden', st.touch);
    if (!local.alive) hud.center.classList.add('dead');
    else hud.center.classList.remove('dead');
    // пересчёт таблицы раз в 0.25 сек
    this.boardT -= 1 / 60;
    if (this.boardT <= 0) {
      this.boardT = 0.25;
      this.renderBoard();
    }
  }
  private boardT = 0;

  private checkEnd() {
    if (this.state !== 'playing') return;
    let over = false;
    if (this.opts.mode !== 'training' && this.timeLeft <= 0) over = true;
    for (const f of this.world.fighters) if (f.kos >= this.koLimit) over = true;
    if (!over) return;
    this.state = 'over';
    this.endT = 2.6;
    const standings = this.world.standings();
    const place = standings.findIndex((f) => f.local) + 1;
    const win = place === 1;
    const oppRatings = this.world.fighters.filter((f) => !f.local).map((f) => f.rating);
    this.result = {
      mode: this.opts.mode,
      mapId: this.opts.mapId,
      mapName: this.world.map.name,
      place,
      players: this.world.fighters.length,
      kos: this.world.local!.kos,
      deaths: this.world.local!.deaths,
      damage: Math.round(this.world.local!.damageDealt),
      win,
      standings: standings.map((f) => ({
        name: f.name,
        charId: f.def.id,
        kos: f.kos,
        deaths: f.deaths,
        damage: Math.round(f.damageDealt),
        rating: f.rating,
        isLocal: f.local,
      })),
      oppRatings,
    };
    audio.play(win ? 'win' : 'lose');
    this.banner(win ? 'ПОБЕДА!' : place === 2 ? 'ВТОРОЕ МЕСТО' : `МЕСТО ${place}`, win ? 'win' : 'lose');
    this.bannerT = 2.6;
  }

  dispose() {
    cancelAnimationFrame(this.raf);
  }
}

const dist2f = (f: Fighter, x: number, y: number) => (f.x - x) ** 2 + (f.y - y) ** 2;

export const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

export { MAPS, charById, TAU };
