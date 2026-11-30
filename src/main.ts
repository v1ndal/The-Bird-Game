// ─────────────────────────────────────────────────────────────
//  ПИК-ПИК: Птичья арена — интерфейс и экраны
// ─────────────────────────────────────────────────────────────
import '@fontsource/rubik/400.css';
import '@fontsource/rubik/500.css';
import '@fontsource/rubik/700.css';
import '@fontsource/rubik/900.css';
import '@fontsource/russo-one/400.css';
import './style.css';

import { audio, clamp, pick, rand, randInt, Input, TAU } from './game/core';
import { BOT_NAMES, BOT_TAGS, CHARACTERS, MAPS, charById, mapById, rankInfo, RANKS } from './game/data';
import { drawCreature, drawMapPreview } from './game/render';
import { Match, escapeHtml, type MatchResult } from './game/match';
import {
  applyElo,
  kd,
  loadProfile,
  randomName,
  recordMatch,
  saveProfile,
  scoreForPlace,
  updateLeaderboard,
  winRate,
  type Mode,
  type Profile,
} from './profile';

const ui = document.getElementById('ui') as HTMLElement;
const stage = document.getElementById('stage') as HTMLElement;
const canvas = document.getElementById('game') as HTMLCanvasElement;
const hudEl = document.getElementById('hud') as HTMLElement;

let profile: Profile = loadProfile();
if (!profile.name) {
  profile.name = randomName();
  saveProfile(profile);
}
const input = new Input(stage);
let match: Match | null = null;
input.onPause = () => match?.togglePause();

const isTouch = window.matchMedia('(pointer: coarse)').matches;
if (isTouch) document.body.classList.add('touch');

audio.setSfx(profile.settings.sfx);
audio.setMusic(profile.settings.music);

// ── вспомогательные ───────────────────────────────────────────
const dpr = () => Math.min(window.devicePixelRatio || 1, 2);

function paintPortrait(cv: HTMLCanvasElement, charId: string, size: number, facing = -0.35) {
  const d = dpr();
  cv.width = Math.round(size * d);
  cv.height = Math.round(size * d);
  cv.style.width = `${size}px`;
  cv.style.height = `${size}px`;
  const c = cv.getContext('2d')!;
  c.setTransform(d, 0, 0, d, 0, 0);
  c.clearRect(0, 0, size, size);
  drawCreature(c, charById(charId), {
    x: size / 2,
    y: size / 2 + size * 0.06,
    facing,
    wing: 1.1,
    scale: (size / 104) * 1.0,
  });
}

function paintAll(root: HTMLElement) {
  root.querySelectorAll<HTMLCanvasElement>('canvas[data-portrait]').forEach((cv) => {
    paintPortrait(cv, cv.dataset.portrait ?? 'chicken', Number(cv.dataset.size ?? 92));
  });
}

function toast(text: string) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = text;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2400);
}

function rankBadgeHtml(rating: number, big = false) {
  const info = rankInfo(rating);
  return `<div class="rank-badge" style="background:linear-gradient(160deg, ${info.rank.color}, ${info.rank.color}99)">${big ? info.rank.name.slice(0, 2).toUpperCase() : info.rank.name.slice(0, 1)}</div>`;
}

function showStage(on: boolean) {
  stage.classList.toggle('hidden', !on);
  ui.classList.toggle('hidden', on);
}

function setScreen(html: string) {
  showStage(false);
  ui.innerHTML = html;
  ui.scrollTop = 0;
}

// ── ГЛАВНОЕ МЕНЮ ─────────────────────────────────────────────
let heroRaf = 0;
function stopHero() {
  if (heroRaf) cancelAnimationFrame(heroRaf);
  heroRaf = 0;
}

function showMenu() {
  stopHero();
  const info = rankInfo(profile.rating);
  setScreen(`
    <div class="screen">
      <div class="topbar">
        <div class="logo">
          <div class="logo-mark">🐥</div>
          <div>
            <div class="logo-title">ПИК-ПИК</div>
            <div class="logo-sub">Птичья арена</div>
          </div>
        </div>
        <div class="profile-chip">
          ${rankBadgeHtml(profile.rating)}
          <div>
            <div class="pc-name">${escapeHtml(profile.name)} <button class="btn ghost small" data-go="settings" style="padding:2px 8px;font-size:11px">✎</button></div>
            <div class="pc-sub">${info.label} · ${profile.games} ${pluralGames(profile.games)} · ${winRate(profile)}% побед</div>
          </div>
          <div class="pc-rating">${profile.rating}</div>
        </div>
      </div>

      <div class="hero">
        <canvas id="hero-bird" width="180" height="180" style="width:180px;height:180px;margin:0 auto 6px;display:block"></canvas>
        <h1>ПИК-ПИК</h1>
        <p class="tagline">Клюй. Прокачивай спеки. Забирай рейтинг.<br>
          <b>${CHARACTERS.length} персонажей</b> · <b>${MAPS.length} арен</b> · <b>рейтинг ELO</b> и таблица лидеров</p>

        <div class="menu-actions">
          <button class="btn primary big" data-go="select">▶ В БОЙ</button>
          <div class="menu-row">
            <button class="btn mint" data-train="1">ТРЕНИРОВКА</button>
            <button class="btn" data-go="chars">ПЕРСОНАЖИ</button>
            <button class="btn" data-go="maps">КАРТЫ</button>
            <button class="btn" data-go="lb">РЕЙТИНГ</button>
            <button class="btn" data-go="history">ИСТОРИЯ</button>
            <button class="btn" data-go="settings">НАСТРОЙКИ</button>
          </div>
        </div>

        <div class="stat-cards">
          <div class="stat-card"><div class="v">${profile.rating}</div><div class="k">Рейтинг</div></div>
          <div class="stat-card"><div class="v">${profile.wins}<span style="font-size:14px;color:var(--muted)"> / ${profile.games}</span></div><div class="k">Победы</div></div>
          <div class="stat-card"><div class="v">${profile.kos}</div><div class="k">Нокауты</div></div>
          <div class="stat-card"><div class="v">${kd(profile)}</div><div class="k">K/D</div></div>
          <div class="stat-card"><div class="v">${profile.peak}</div><div class="k">Пик рейтинга</div></div>
        </div>

        <p class="hint" style="margin-top:22px">
          ${isTouch ? 'Левая половина экрана — джойстик · кнопки ПИК и СПЕК справа · прицел автоматический' : '<b>WASD</b> — движение · <b>мышь</b> — прицел · <b>ЛКМ / J</b> — клюнуть · <b>ПКМ / SPACE</b> — спек · <b>ESC</b> — пауза'}
        </p>
      </div>
    </div>
  `);
  // анимированный «талисман» меню
  const cv = document.getElementById('hero-bird') as HTMLCanvasElement | null;
  if (cv) {
    const d = dpr();
    cv.width = 180 * d;
    cv.height = 180 * d;
    const c = cv.getContext('2d')!;
    const def = charById(profile.charId);
    const t0 = performance.now();
    const loop = (t: number) => {
      heroRaf = requestAnimationFrame(loop);
      const time = (t - t0) / 1000;
      c.setTransform(d, 0, 0, d, 0, 0);
      c.clearRect(0, 0, 180, 180);
      // мягкое свечение
      const g = c.createRadialGradient(90, 100, 10, 90, 100, 80);
      g.addColorStop(0, 'rgba(255,197,61,0.20)');
      g.addColorStop(1, 'rgba(255,197,61,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, 180, 180);
      drawCreature(c, def, {
        x: 90,
        y: 104 + Math.sin(time * 2.2) * 5,
        facing: -0.3 + Math.sin(time * 0.7) * 0.18,
        wing: time * 7,
        squash: 1 + Math.sin(time * 2.2) * 0.03,
        scale: 1.5,
        attack: Math.max(0, Math.sin(time * 1.6)) * 0.7,
      });
      // перышки вокруг
      for (let i = 0; i < 6; i++) {
        const a = time * 0.5 + (i / 6) * TAU;
        const rr2 = 74 + Math.sin(time * 1.4 + i) * 8;
        c.save();
        c.translate(90 + Math.cos(a) * rr2, 96 + Math.sin(a) * rr2 * 0.6);
        c.rotate(a * 2);
        c.globalAlpha = 0.4;
        c.fillStyle = i % 2 ? '#ffd76a' : '#7fe3d4';
        c.beginPath();
        c.ellipse(0, 0, 7, 3, 0, 0, TAU);
        c.fill();
        c.restore();
      }
    };
    heroRaf = requestAnimationFrame(loop);
  }
}

const pluralGames = (n: number) => {
  const d = n % 10;
  const h = n % 100;
  if (d === 1 && h !== 11) return 'матч';
  if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return 'матча';
  return 'матчей';
};

// ── ВЫБОР ПЕРСОНАЖА ───────────────────────────────────────────
let selChar = profile.charId;
let selMode: 'ffa' | 'duel' = profile.mode;
let previewRaf = 0;

function starBar(v: number) {
  let out = '<div class="stat-bar">';
  for (let i = 1; i <= 5; i++) out += `<i style="flex:1" class="${i <= v ? '' : 'off'}"></i>`;
  return out + '</div>';
}

function panelHtml() {
  const def = charById(selChar);
  const cs = profile.charStats[def.id];
  return `
    <div class="panel sel-panel">
      <canvas class="sel-preview" id="sel-preview" width="340" height="168"></canvas>
      <div class="sel-name">${def.name}</div>
      <div class="sel-title">${def.kind} · ${def.title}</div>
      <p class="sel-desc">${def.desc}</p>
      <div class="ability-box">
        <div class="ab-name">✦ ${def.abilityName}</div>
        <div class="ab-desc">${def.abilityDesc}</div>
        <div class="ab-cd">Перезарядка: ${def.abilityCd} сек · ${isTouch ? 'кнопка СПЕК' : 'ПКМ или SPACE'}</div>
      </div>
      <div class="stat-row"><span class="lbl">Сила</span>${starBar(def.stars.power)}</div>
      <div class="stat-row"><span class="lbl">Скорость</span>${starBar(def.stars.speed)}</div>
      <div class="stat-row"><span class="lbl">Защита</span>${starBar(def.stars.defense)}</div>
      <div class="stat-row"><span class="lbl">Сложность</span>${starBar(def.stars.difficulty)}</div>
      <div class="stat-row"><span class="lbl">Здоровье</span><b>${def.hp}</b></div>
      ${cs ? `<div class="stat-row"><span class="lbl">Твой опыт</span><span class="hint">${cs.games} матчей · ${cs.kos} нокаутов · ${cs.wins} побед</span></div>` : ''}
      <div class="mode-toggle">
        <button data-mode="ffa" class="${selMode === 'ffa' ? 'on' : ''}">4 ИГРОКА</button>
        <button data-mode="duel" class="${selMode === 'duel' ? 'on' : ''}">ДУЭЛЬ 1×1</button>
      </div>
      <button class="btn primary" data-fight="1" style="width:100%">НАЙТИ МАТЧ</button>
    </div>`;
}

function showSelect() {
  stopHero();
  setScreen(`
    <div class="screen">
      <div class="topbar">
        <button class="btn ghost small" data-go="menu">← НАЗАД</button>
        <div class="logo"><div class="logo-mark">🐥</div><div><div class="logo-title" style="font-size:20px">ВЫБОР ПТИЦЫ</div><div class="logo-sub">Кем будешь пикать?</div></div></div>
        <div class="profile-chip">${rankBadgeHtml(profile.rating)}<div><div class="pc-rating">${profile.rating}</div><div class="pc-sub">${rankInfo(profile.rating).label}</div></div></div>
      </div>
      <div class="select-wrap">
        <div>
          <div class="section-title">Ростер · ${CHARACTERS.length} персонажей</div>
          <div class="char-grid">
            ${CHARACTERS.map(
              (c) => `
              <div class="char-card ${c.id === selChar ? 'sel' : ''}" data-char="${c.id}">
                <canvas data-portrait="${c.id}" data-size="92"></canvas>
                <div class="cc-name">${c.name}</div>
                <div class="cc-kind">${c.kind}</div>
                <div class="cc-ab">${c.abilityName}</div>
              </div>`,
            ).join('')}
          </div>
        </div>
        ${panelHtml()}
      </div>
    </div>
  `);
  paintAll(ui);
  animatePreview();
}

function animatePreview() {
  if (previewRaf) cancelAnimationFrame(previewRaf);
  const cv = document.getElementById('sel-preview') as HTMLCanvasElement | null;
  if (!cv) return;
  const d = dpr();
  const W = 340;
  const H = 168;
  cv.width = W * d;
  cv.height = H * d;
  const c = cv.getContext('2d')!;
  const def = charById(selChar);
  const t0 = performance.now();
  const loop = (t: number) => {
    previewRaf = requestAnimationFrame(loop);
    const time = (t - t0) / 1000;
    c.setTransform(d, 0, 0, d, 0, 0);
    c.clearRect(0, 0, W, H);
    const g = c.createRadialGradient(W / 2, H * 0.62, 6, W / 2, H * 0.62, 120);
    g.addColorStop(0, `${def.look.accent}44`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    drawCreature(c, def, {
      x: W / 2,
      y: H * 0.6 + Math.sin(time * 2.4) * 4,
      facing: -0.25 + Math.sin(time * 0.9) * 0.2,
      wing: time * 8,
      squash: 1 + Math.sin(time * 2.4) * 0.035,
      scale: 1.75,
      attack: Math.max(0, Math.sin(time * 2.0)) * 0.8,
    });
  };
  previewRaf = requestAnimationFrame(loop);
}

function refreshSelect() {
  ui.querySelectorAll<HTMLElement>('.char-card').forEach((el) => el.classList.toggle('sel', el.dataset.char === selChar));
  const panel = ui.querySelector('.sel-panel') as HTMLElement | null;
  if (panel) {
    panel.outerHTML = panelHtml();
    animatePreview();
  }
}

// ── КАРТЫ ─────────────────────────────────────────────────────
function showMaps() {
  stopHero();
  if (previewRaf) cancelAnimationFrame(previewRaf);
  setScreen(`
    <div class="screen">
      <div class="topbar">
        <button class="btn ghost small" data-go="menu">← НАЗАД</button>
        <div class="logo"><div class="logo-mark">🗺️</div><div><div class="logo-title" style="font-size:20px">АРЕНЫ</div><div class="logo-sub">${MAPS.length} карт с механиками</div></div></div>
        <div class="profile-chip"><div class="pc-sub" style="max-width:280px;text-align:right">Отмечай любимые — матчмейкинг будет искать матч именно на них</div></div>
      </div>
      <div class="section-title">Карты</div>
      <div class="map-grid">
        ${MAPS.map((m) => {
          const on = profile.preferredMaps.includes(m.id);
          return `
          <div class="map-card ${on ? 'sel' : ''}" data-map="${m.id}">
            <canvas data-mapprev="${m.id}"></canvas>
            <div class="map-body">
              <div style="display:flex;align-items:center;gap:10px">
                <div class="map-name" style="flex:1">${m.name}</div>
                <button class="btn small ${on ? 'mint' : 'ghost'}" data-maptoggle="${m.id}">${on ? '✓ В ПРЕДПОЧТ.' : 'В ПРЕДПОЧТ.'}</button>
              </div>
              <span class="mech-badge">${m.mechanicName}</span>
              <div class="map-desc">${m.desc}<br><b style="color:var(--mint)">${m.mechanicDesc}</b></div>
              <button class="btn small" data-trainmap="${m.id}" style="margin-top:10px">▶ ТРЕНИРОВКА ЗДЕСЬ</button>
            </div>
          </div>`;
        }).join('')}
      </div>
      <p class="hint" style="margin-top:16px">Если не выбрать ни одной карты — матчмейкинг возьмёт случайную.</p>
    </div>
  `);
  ui.querySelectorAll<HTMLCanvasElement>('canvas[data-mapprev]').forEach((cv) => {
    drawMapPreview(cv, mapById(cv.dataset.mapprev!), 360, 176);
  });
}

// ── ЛИДЕРБОРД ─────────────────────────────────────────────────
function showLeaderboard() {
  stopHero();
  updateLeaderboard(profile);
  saveProfile(profile);
  const rows = profile.leaderboard
    .map((e, i) => {
      const info = rankInfo(e.rating);
      const wr = e.games ? Math.round((e.wins / e.games) * 100) : 0;
      return `
      <div class="lb-row ${e.you ? 'you' : ''}">
        <div class="lb-pos ${i < 3 ? 'top' : ''}">${i + 1}</div>
        ${rankBadgeHtml(e.rating)}
        <div class="lb-main">
          <div class="lb-name">${escapeHtml(e.name)}${e.you ? ' <span style="color:var(--amber)">· это ты</span>' : ''}</div>
          <div class="lb-sub">${charById(e.charId).name} · ${e.wins} побед из ${e.games} · ${wr}%</div>
        </div>
        <div class="lb-rank" style="color:${info.rank.color}">${info.label}</div>
        <div class="lb-rating">${e.rating}</div>
      </div>`;
    })
    .join('');
  setScreen(`
    <div class="screen">
      <div class="topbar">
        <button class="btn ghost small" data-go="menu">← НАЗАД</button>
        <div class="logo"><div class="logo-mark">🏆</div><div><div class="logo-title" style="font-size:20px">ТАБЛИЦА ЛИДЕРОВ</div><div class="logo-sub">Сезон 1 · обновляется после каждого матча</div></div></div>
      </div>
      <div class="section-title">Топ-20</div>
      ${rows}
      <div class="section-title">Ранги</div>
      <div class="stat-cards">
        ${RANKS.map(
          (r) => `<div class="stat-card"><div class="v" style="color:${r.color};font-size:18px">${r.name}</div><div class="k">от ${r.min}</div></div>`,
        ).join('')}
      </div>
    </div>
  `);
}

// ── ИСТОРИЯ ───────────────────────────────────────────────────
function showHistory() {
  stopHero();
  const rows = profile.history.length
    ? profile.history
        .map((h) => {
          const d = new Date(h.t);
          const deltaCls = h.delta > 0 ? 'delta-up' : h.delta < 0 ? 'delta-down' : 'delta-zero';
          const modeName = h.mode === 'duel' ? 'Дуэль' : h.mode === 'training' ? 'Тренировка' : 'FFA';
          return `
          <div class="hist-row">
            <div class="hist-place pos-${h.place <= 3 ? h.place : 'n'}">#${h.place}</div>
            <div class="hist-main">
              <div class="hist-map">${escapeHtml(h.mapName)} <span class="hint">· ${modeName} · ${charById(h.charId).name}</span></div>
              <div class="hist-sub">${d.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} · ${h.players} игрока</div>
            </div>
            <div class="hint">${h.kos} КО · ${h.deaths} смертей</div>
            <div class="hist-delta ${deltaCls}">${h.delta > 0 ? '+' : ''}${h.delta}</div>
            <div class="hint">${h.rating}</div>
          </div>`;
        })
        .join('')
    : '<p class="hint">Пока пусто. Сыграй первый матч — и он появится здесь.</p>';
  setScreen(`
    <div class="screen">
      <div class="topbar">
        <button class="btn ghost small" data-go="menu">← НАЗАД</button>
        <div class="logo"><div class="logo-mark">📜</div><div><div class="logo-title" style="font-size:20px">ИСТОРИЯ МАТЧЕЙ</div><div class="logo-sub">Последние ${profile.history.length} ${pluralGames(profile.history.length)}</div></div></div>
      </div>
      <div class="section-title">Статистика</div>
      <div class="stat-cards">
        <div class="stat-card"><div class="v">${profile.games}</div><div class="k">Матчей</div></div>
        <div class="stat-card"><div class="v">${profile.wins}</div><div class="k">Побед</div></div>
        <div class="stat-card"><div class="v">${winRate(profile)}%</div><div class="k">Винрейт</div></div>
        <div class="stat-card"><div class="v">${profile.kos}</div><div class="k">Нокауты</div></div>
        <div class="stat-card"><div class="v">${profile.deaths}</div><div class="k">Смерти</div></div>
        <div class="stat-card"><div class="v">${profile.peak}</div><div class="k">Пик рейтинга</div></div>
      </div>
      <div class="section-title">Матчи</div>
      ${rows}
    </div>
  `);
}

// ── НАСТРОЙКИ ─────────────────────────────────────────────────
function showSettings() {
  stopHero();
  if (previewRaf) cancelAnimationFrame(previewRaf);
  const s = profile.settings;
  const sw = (k: keyof typeof s, label: string, desc: string) => `
    <div class="settings-row">
      <div><div style="font-weight:700">${label}</div><div class="hint">${desc}</div></div>
      <button class="switch ${s[k] ? 'on' : ''}" data-set="${k}"></button>
    </div>`;
  setScreen(`
    <div class="screen" style="max-width:720px">
      <div class="topbar">
        <button class="btn ghost small" data-go="menu">← НАЗАД</button>
        <div class="logo"><div class="logo-mark">⚙️</div><div><div class="logo-title" style="font-size:20px">НАСТРОЙКИ</div><div class="logo-sub">Профиль и звук</div></div></div>
      </div>
      <div class="section-title">Профиль</div>
      <div class="panel">
        <div class="hint" style="margin-bottom:8px">Никнейм (видят соперники в лобби и таблице лидеров)</div>
        <div style="display:flex;gap:8px">
          <input type="text" id="name-input" maxlength="18" value="${escapeHtml(profile.name)}" />
          <button class="btn small" data-act="savename">СОХРАНИТЬ</button>
        </div>
        <div class="stat-cards">
          <div class="stat-card"><div class="v">${profile.rating}</div><div class="k">Рейтинг</div></div>
          <div class="stat-card"><div class="v">${rankInfo(profile.rating).label}</div><div class="k">Ранг</div></div>
          <div class="stat-card"><div class="v">${profile.games}</div><div class="k">Матчей</div></div>
        </div>
      </div>
      <div class="section-title">Звук и эффекты</div>
      <div class="panel">
        ${sw('sfx', 'Звуковые эффекты', 'Клювы, попадания, нокауты')}
        ${sw('music', 'Музыка', 'Фоновая музыка в меню и матче')}
        ${sw('shake', 'Тряска экрана', 'Отдача при попаданиях и взрывах')}
      </div>
      <div class="section-title">Опасная зона</div>
      <div class="panel">
        <div class="settings-row" style="border:0">
          <div><div style="font-weight:700">Сбросить прогресс</div><div class="hint">Рейтинг, история и таблица лидеров начнутся заново</div></div>
          <button class="btn danger small" data-act="reset">СБРОСИТЬ</button>
        </div>
      </div>
      <p class="hint" style="margin-top:18px">Управление: ${isTouch ? 'джойстик слева, кнопки ПИК/СПЕК справа, автоприцел' : 'WASD — движение, мышь — прицел, ЛКМ/J — клюв, ПКМ/SPACE — способность, ESC — пауза'}</p>
    </div>
  `);
}

// ── МАТЧМЕЙКИНГ ───────────────────────────────────────────────
interface RosterEntry {
  name: string;
  charId: string;
  rating: number;
  skill: number;
}
let searchTimer: number | null = null;
let searchTimeout: number | null = null;
let lobbyTimer: number | null = null;
let currentRoster: RosterEntry[] = [];
let currentMapId = '';

function pickMap(): string {
  const pool = profile.preferredMaps.length ? profile.preferredMaps : MAPS.map((m) => m.id);
  return pick(pool);
}

function makeRoster(mode: Mode): RosterEntry[] {
  const n = mode === 'duel' ? 1 : 3;
  const used = new Set<string>([profile.name]);
  const out: RosterEntry[] = [];
  for (let i = 0; i < n; i++) {
    let name = '';
    for (let k = 0; k < 50; k++) {
      name = Math.random() < 0.3 ? `${pick(BOT_TAGS)} ${pick(BOT_NAMES)}` : pick(BOT_NAMES);
      if (!used.has(name)) break;
    }
    used.add(name);
    const rating = Math.round(clamp(profile.rating + rand(-180, 180), 350, 2400));
    out.push({
      name,
      charId: pick(CHARACTERS).id,
      rating,
      skill: clamp(0.3 + (rating - 800) * 0.0009 + rand(-0.06, 0.06), 0.3, 1),
    });
  }
  return out;
}

function stopTimers() {
  if (searchTimer !== null) clearInterval(searchTimer);
  if (lobbyTimer !== null) clearInterval(lobbyTimer);
  if (searchTimeout !== null) clearTimeout(searchTimeout);
  searchTimer = null;
  lobbyTimer = null;
  searchTimeout = null;
}

function startMatchmaking(mode: 'ffa' | 'duel') {
  stopHero();
  if (previewRaf) cancelAnimationFrame(previewRaf);
  stopTimers();
  selMode = mode;
  profile.mode = mode;
  profile.charId = selChar;
  saveProfile(profile);
  currentRoster = makeRoster(mode);
  currentMapId = pickMap();

  const started = performance.now();
  const duration = rand(1400, 3600);
  setScreen(`
    <div class="screen">
      <div class="mm-card">
        <div class="radar">
          <div class="ring"></div><div class="ring"></div><div class="ring"></div>
          <div class="sweep"></div>
          <div class="dot" style="top:34%;left:62%"></div>
          <div class="dot" style="top:70%;left:28%;animation-delay:.6s"></div>
        </div>
        <div class="mm-title">ПОИСК СОПЕРНИКОВ</div>
        <div class="mm-sub">${mode === 'duel' ? 'Дуэль 1×1' : 'Каждый за себя · 4 игрока'} · диапазон рейтинга ±200</div>
        <div class="mm-timer" id="mm-timer">0:00</div>
        <div class="hint">Ищем птиц твоего уровня…</div>
        <div style="margin-top:22px"><button class="btn ghost" data-go="menu">ОТМЕНА</button></div>
      </div>
    </div>
  `);
  const tick = () => {
    const el = document.getElementById('mm-timer');
    if (!el) return;
    const s = Math.floor((performance.now() - started) / 1000);
    el.textContent = `0:${String(s).padStart(2, '0')}`;
  };
  searchTimer = setInterval(tick, 250);
  searchTimeout = setTimeout(() => {
    if (searchTimer !== null) clearInterval(searchTimer);
    searchTimer = null;
    searchTimeout = null;
    showLobby();
  }, duration);
}

function showLobby() {
  const map = mapById(currentMapId);
  const all = [{ name: profile.name, charId: selChar, rating: profile.rating, you: true }, ...currentRoster.map((r) => ({ ...r, you: false }))];
  setScreen(`
    <div class="screen">
      <div class="mm-card">
        <div class="mm-title" style="color:var(--mint)">МАТЧ НАЙДЕН!</div>
        <div class="mm-sub">${selMode === 'duel' ? 'Дуэль 1×1' : 'Каждый за себя · 4 игрока'}</div>
        <div class="lobby">
          ${all
            .map(
              (p, i) => `
            <div class="lobby-card ${p.you ? 'you' : ''}" style="animation-delay:${i * 0.08}s">
              <canvas data-portrait="${p.charId}" data-size="44"></canvas>
              <div>
                <div class="lc-name">${escapeHtml(p.name)}${p.you ? ' <span style="color:var(--amber)">(ты)</span>' : ''}</div>
                <div class="lc-sub">${charById(p.charId).name} · ${rankInfo(p.rating).label}</div>
              </div>
              <div class="lc-rating">${p.rating}</div>
            </div>`,
            )
            .join('')}
        </div>
        <div class="map-reveal">
          <canvas data-mapprev="${map.id}"></canvas>
          <div style="display:flex;align-items:center;gap:10px;margin-top:8px">
            <div style="flex:1;text-align:left">
              <div style="font-family:var(--display);font-size:16px">${map.name}</div>
              <div class="hint">${map.mechanicName} — ${map.mechanicDesc}</div>
            </div>
          </div>
        </div>
        <div class="mm-countdown" id="mm-count">3</div>
        <div class="hint">Приготовься…</div>
      </div>
    </div>
  `);
  paintAll(ui);
  ui.querySelectorAll<HTMLCanvasElement>('canvas[data-mapprev]').forEach((cv) => drawMapPreview(cv, mapById(cv.dataset.mapprev!), 640, 210));
  let n = 3;
  const el = document.getElementById('mm-count');
  if (el) el.textContent = String(n);
  audio.play('countdown');
  lobbyTimer = setInterval(() => {
    n--;
    if (n <= 0) {
      stopTimers();
      beginMatch(selMode, currentMapId, currentRoster);
      return;
    }
    audio.play('countdown');
    const e2 = document.getElementById('mm-count');
    if (e2) e2.textContent = String(n);
  }, 900);
}

function startTraining(mapId?: string) {
  stopHero();
  if (previewRaf) cancelAnimationFrame(previewRaf);
  stopTimers();
  profile.charId = selChar;
  saveProfile(profile);
  const roster = makeRoster('ffa');
  beginMatch('training', mapId ?? pickMap(), roster);
}

function beginMatch(mode: Mode, mapId: string, roster: RosterEntry[]) {
  stopTimers();
  if (match) {
    match.dispose();
    match = null;
  }
  showStage(true);
  ui.innerHTML = '';
  hudEl.innerHTML = '';
  canvas.width = 1;
  match = new Match({
    mode,
    mapId,
    charId: selChar,
    playerName: profile.name,
    rating: profile.rating,
    canvas,
    hud: hudEl,
    input,
    shake: profile.settings.shake,
    roster,
    onEnd: (r) => onMatchEnd(r),
    onExit: () => {
      match?.dispose();
      match = null;
      showStage(false);
      showMenu();
    },
  });
  match.start();
}

// ── РЕЗУЛЬТАТЫ ───────────────────────────────────────────────
function onMatchEnd(r: MatchResult) {
  match?.dispose();
  match = null;
  showStage(false);
  hudEl.innerHTML = '';

  const isTraining = r.mode === 'training';
  const score = scoreForPlace(r.place, r.players);
  const elo = isTraining ? { delta: 0, rating: profile.rating, expected: 0.5 } : applyElo(profile, r.oppRatings, score);
  const before = profile.rating;
  if (!isTraining) {
    recordMatch(profile, {
      mode: r.mode,
      mapId: r.mapId,
      mapName: r.mapName,
      place: r.place,
      players: r.players,
      kos: r.kos,
      deaths: r.deaths,
      delta: elo.delta,
      rating: elo.rating,
      win: r.win,
    });
  }
  showResults(r, before, elo.rating, elo.delta);
}

function showResults(r: MatchResult, before: number, after: number, delta: number) {
  const isTraining = r.mode === 'training';
  const info = rankInfo(after);
  const placeWord = r.win ? 'ПОБЕДА!' : r.place === 2 ? 'ВТОРОЕ МЕСТО' : r.place === 3 ? 'ТРЕТЬЕ МЕСТО' : 'ПОСЛЕДНЕЕ МЕСТО';
  const deltaCls = delta > 0 ? 'delta-up' : delta < 0 ? 'delta-down' : 'delta-zero';
  setScreen(`
    <div class="screen">
      <div class="res-card">
        <h2 class="res-title ${r.win ? 'win' : 'lose'}">${isTraining ? 'ТРЕНИРОВКА' : placeWord}</h2>
        <div class="res-place">${escapeHtml(r.mapName)} · ${r.mode === 'duel' ? 'дуэль' : 'каждый за себя'} · ${r.kos} нокаутов · ${r.deaths} смертей · ${r.damage} урона</div>

        ${
          isTraining
            ? `<div class="res-rating"><div class="num">${after}</div><div class="hint">рейтинг не меняется<br>в тренировке</div></div>`
            : `<div class="res-rating">
                <div class="num" style="color:var(--muted)">${before}</div>
                <div style="font-size:26px;color:var(--muted)">→</div>
                <div class="num" id="res-rating">${before}</div>
                <div class="res-delta ${deltaCls}">${delta > 0 ? '+' : ''}${delta}</div>
              </div>`
        }
        <div style="display:flex;align-items:center;justify-content:center;gap:10px">
          ${rankBadgeHtml(after)}
          <div style="text-align:left">
            <div style="font-family:var(--display);font-size:17px;color:${info.rank.color}">${info.label}</div>
            <div class="hint">${info.isLegend ? `очков: ${after - info.rank.min}` : `до следующего ранга: ${Math.ceil(info.next!.min - after)}`}</div>
          </div>
        </div>
        <div class="rank-progress"><i id="res-bar" style="width:0%"></i></div>
        <div class="hint">${Math.round(info.progress * 100)}% прогресса ранга</div>

        <div class="res-board">
          ${r.standings
            .map(
              (s, i) => `
            <div class="res-row ${s.isLocal ? 'you' : ''}">
              <div class="res-pos pos-${i + 1 <= 3 ? i + 1 : 'n'}">${i + 1}</div>
              <canvas data-portrait="${s.charId}" data-size="34"></canvas>
              <div class="res-main">
                <div class="res-name">${escapeHtml(s.name)}${s.isLocal ? ' <span style="color:var(--amber)">(ты)</span>' : ''}</div>
                <div class="res-sub">${charById(s.charId).name} · ${s.deaths} смертей · ${s.damage} урона · ${s.rating} рейтинга</div>
              </div>
              <div class="res-kos">${s.kos}</div>
            </div>`,
            )
            .join('')}
        </div>

        <div class="res-actions">
          <button class="btn primary" data-act="again">ЕЩЁ МАТЧ</button>
          <button class="btn" data-go="select">СМЕНИТЬ ПТИЦУ</button>
          <button class="btn ghost" data-go="menu">В МЕНЮ</button>
        </div>
      </div>
    </div>
  `);
  paintAll(ui);

  // анимация рейтинга
  const numEl = document.getElementById('res-rating');
  const barEl = document.getElementById('res-bar');
  if (numEl && !isTraining) {
    const t0 = performance.now();
    const dur = 1100;
    const step = (t: number) => {
      const k = clamp((t - t0) / dur, 0, 1);
      const e = 1 - Math.pow(1 - k, 3);
      numEl.textContent = String(Math.round(before + (after - before) * e));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  if (barEl) {
    requestAnimationFrame(() => {
      barEl.style.width = `${Math.round(info.progress * 100)}%`;
    });
  }
  if (r.win) audio.play('win');
}

// ── обработчики ───────────────────────────────────────────────
ui.addEventListener('click', (e) => {
  const target = (e.target as HTMLElement).closest<HTMLElement>('[data-go],[data-char],[data-mode],[data-fight],[data-train],[data-trainmap],[data-maptoggle],[data-set],[data-act]');
  if (!target) return;
  audio.init();
  audio.play('ui');
  const d = target.dataset;

  if (d.char) {
    selChar = d.char;
    refreshSelect();
    return;
  }
  if (d.mode) {
    selMode = d.mode as 'ffa' | 'duel';
    refreshSelect();
    return;
  }
  if (d.maptoggle) {
    const id = d.maptoggle;
    const i = profile.preferredMaps.indexOf(id);
    if (i >= 0) profile.preferredMaps.splice(i, 1);
    else profile.preferredMaps.push(id);
    saveProfile(profile);
    showMaps();
    return;
  }
  if (d.trainmap) {
    startTraining(d.trainmap);
    return;
  }
  if (d.train) {
    startTraining();
    return;
  }
  if (d.fight) {
    startMatchmaking(selMode);
    return;
  }
  if (d.set) {
    const k = d.set as 'sfx' | 'music' | 'shake';
    profile.settings[k] = !profile.settings[k];
    saveProfile(profile);
    if (k === 'sfx') audio.setSfx(profile.settings.sfx);
    if (k === 'music') audio.setMusic(profile.settings.music);
    showSettings();
    return;
  }
  if (d.act === 'savename') {
    const inp = document.getElementById('name-input') as HTMLInputElement | null;
    const v = (inp?.value ?? '').trim().slice(0, 18);
    if (v.length < 2) {
      toast('Ник должен быть хотя бы из 2 символов');
      return;
    }
    profile.name = v;
    saveProfile(profile);
    toast('Ник сохранён');
    showSettings();
    return;
  }
  if (d.act === 'reset') {
    if (!confirm('Точно сбросить весь прогресс? Рейтинг вернётся к 1000.')) return;
    profile = loadProfile();
    const keepName = profile.name;
    const fresh = { ...profile, rating: 1000, peak: 1000, wins: 0, games: 0, kos: 0, deaths: 0, history: [], charStats: {}, name: keepName };
    profile = fresh;
    updateLeaderboard(profile);
    saveProfile(profile);
    toast('Прогресс сброшен');
    showMenu();
    return;
  }
  if (d.act === 'again') {
    startMatchmaking(selMode);
    return;
  }
  if (d.go) {
    stopTimers();
    switch (d.go) {
      case 'menu':
        showMenu();
        break;
      case 'select':
      case 'chars':
        showSelect();
        break;
      case 'maps':
        showMaps();
        break;
      case 'lb':
        showLeaderboard();
        break;
      case 'history':
        showHistory();
        break;
      case 'settings':
        showSettings();
        break;
    }
  }
});

window.addEventListener('resize', () => {
  match?.renderer.resize();
});
window.addEventListener('pointerdown', () => audio.init(), { once: false });
window.addEventListener('keydown', () => audio.init(), { once: false });

// ── старт ─────────────────────────────────────────────────────
// служебный хук для автотестов (на игру не влияет)
;(window as unknown as { __pikpik: unknown }).__pikpik = {
  match: () => match,
  profile: () => profile,
};

showMenu();
