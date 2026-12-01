// ─────────────────────────────────────────────────────────────
//  ПИК-ПИК 3D: главный модуль — меню, очередь, пик, голосование,
//  матч, результаты, настройки, тренировка. UI на русском.
// ─────────────────────────────────────────────────────────────
import './style.css';
import { CHARACTERS, MAPS, BOT_NAMES, BOT_TAGS, charById, mapById, rankOf, rankInfo, RANKS } from './game/data';
import { clamp, fmtTime, loadSettings, saveSettings, keyLabel, type Settings, Input, audio, type Quality } from './game/core';
import { drawLayoutSchematic, buildLayout } from './game/layout';
import { Sim, type HeroSlot, type MatchConfig } from './game/sim';
import { think } from './game/ai';
import { createScene, type SceneRig } from './game/scene';
import { Renderer } from './game/render';
import { loadProfile, saveProfile, recordMatch, eloDelta, defaultProfile, type Profile, winRate, kd } from './profile';

type Screen = 'menu' | 'settings' | 'queue' | 'pick' | 'mapvote' | 'loading' | 'match' | 'results' | 'training-pick' | 'leaderboard' | 'history';

let profile: Profile = loadProfile();
let settings: Settings = loadSettings();
let input: Input = new Input(settings);
let current: Screen = 'menu';
let appEl: HTMLElement;
let canvas: HTMLCanvasElement;
let minimapCanvas: HTMLCanvasElement;
let rig: SceneRig | null = null;
let renderer: Renderer | null = null;
let sim: Sim | null = null;
let lastTime = 0;
let rafId = 0;
let paused = false;
let pickTimer = 30;
let pickSelected = 'chicken';
let mapVotes: Record<string, number> = {};
let myMapVote: string | null = null;
let queueT = 0;
let matchResult: ReturnType<Sim['result']> | null = null;
let resultDelta = 0;
let prevRating = 0;
let trainingCharId = 'chicken';
let trainingMapId = 'farm';

// ── утилиты DOM ──────────────────────────────────────────────
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}
function clearApp() {
  appEl.innerHTML = '';
}
function btn(label: string, cls = '', onClick: () => void): HTMLButtonElement {
  const b = el('button', `btn ${cls}`, label);
  b.addEventListener('click', () => { audio.play('ui'); onClick(); });
  return b;
}

// ── АУДИО: инициализируем при первом взаимодействии ─────────
function ensureAudio() {
  audio.init();
  audio.setMusicVolume(settings.music);
  audio.setSfxVolume(settings.sfx);
}

// ── ЭКРАН: главное меню ──────────────────────────────────────
function showMenu() {
  current = 'menu';
  clearApp();
  const rank = rankInfo(profile.rating);
  const wrap = el('div', 'screen menu');
  const title = el('div', 'game-title', 'ПИК-ПИК');
  const subtitle = el('div', 'game-subtitle', 'Птичья арена 3D');
  wrap.append(title, subtitle);
  const card = el('div', 'menu-card');
  const rankLine = el('div', 'rank-line');
  const rankBadge = el('span', 'rank-badge');
  rankBadge.style.background = rank.rank.color;
  rankBadge.textContent = rank.label;
  const ratingTxt = el('span', '', `${profile.rating} XP`);
  rankLine.append(rankBadge, ratingTxt);
  card.append(rankLine);
  const nameLine = el('div', 'name-line', profile.name);
  card.append(nameLine);
  const statsLine = el('div', 'stats-line', `${profile.wins}/${profile.games} побед · ${winRate(profile)}% · K/D ${kd(profile)}`);
  card.append(statsLine);
  wrap.append(card);
  const buttons = el('div', 'menu-buttons');
  buttons.append(
    btn('Рейтинговая игра 5×5', 'primary', () => startQueue()),
    btn('Тренировка', '', () => showTrainingPick()),
    btn('Настройки', '', () => showSettings()),
    btn('Лидерборд', '', () => showLeaderboard()),
    btn('История матчей', '', () => showHistory()),
  );
  wrap.append(buttons);
  const footer = el('div', 'menu-footer', 'WASD — движение · мышь — прицел · Space — атака · Q/E — способности · колёсико — зум · Esc — пауза');
  wrap.append(footer);
  appEl.append(wrap);
  input.endFrame();
}

// ── ЭКРАН: настройки ─────────────────────────────────────────
function showSettings() {
  current = 'settings';
  clearApp();
  const wrap = el('div', 'screen settings-screen');
  wrap.append(el('h2', 'screen-title', 'Настройки'));
  const card = el('div', 'settings-card');
  // управление
  const ctrlSec = el('div', 'settings-section');
  ctrlSec.append(el('h3', '', 'Управление'));
  const rebindRow = (label: string, key: keyof Settings, code: string): HTMLElement => {
    const row = el('div', 'rebind-row');
    row.append(el('span', 'rebind-label', label));
    const keyBtn = el('button', 'key-btn', keyLabel(code));
    keyBtn.addEventListener('click', () => {
      keyBtn.textContent = 'Нажмите клавишу…';
      keyBtn.classList.add('capturing');
      input.capture = (c: string) => {
        input.capture = null;
        keyBtn.classList.remove('capturing');
        settings[key] = c as never;
        keyBtn.textContent = keyLabel(c);
        saveSettings(settings);
        audio.play('ui');
      };
    });
    row.append(keyBtn);
    return row;
  };
  ctrlSec.append(rebindRow('Атака', 'attack', settings.attack));
  ctrlSec.append(rebindRow('Способность 1', 'ability1', settings.ability1));
  ctrlSec.append(rebindRow('Способность 2', 'ability2', settings.ability2));
  card.append(ctrlSec);
  // графика
  const gfxSec = el('div', 'settings-section');
  gfxSec.append(el('h3', '', 'Графика'));
  const qRow = el('div', 'quality-row');
  for (const q of ['low', 'medium', 'high'] as Quality[]) {
    const b = el('button', `quality-btn ${settings.quality === q ? 'active' : ''}`, q === 'low' ? 'Низкое' : q === 'medium' ? 'Среднее' : 'Высокое');
    b.addEventListener('click', () => {
      settings.quality = q;
      saveSettings(settings);
      gfxSec.querySelectorAll('.quality-btn').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      audio.play('ui');
    });
    qRow.append(b);
  }
  gfxSec.append(qRow);
  card.append(gfxSec);
  // звук
  const sndSec = el('div', 'settings-section');
  sndSec.append(el('h3', '', 'Звук'));
  const musicRow = el('div', 'slider-row');
  musicRow.append(el('span', 'slider-label', 'Музыка'));
  const musicSlider = el('input', 'slider') as HTMLInputElement;
  musicSlider.type = 'range';
  musicSlider.min = '0';
  musicSlider.max = '1';
  musicSlider.step = '0.05';
  musicSlider.value = String(settings.music);
  musicSlider.addEventListener('input', () => {
    settings.music = parseFloat(musicSlider.value);
    audio.setMusicVolume(settings.music);
  });
  musicSlider.addEventListener('change', () => saveSettings(settings));
  musicRow.append(musicSlider);
  sndSec.append(musicRow);
  const sfxRow = el('div', 'slider-row');
  sfxRow.append(el('span', 'slider-label', 'Звуковые эффекты'));
  const sfxSlider = el('input', 'slider') as HTMLInputElement;
  sfxSlider.type = 'range';
  sfxSlider.min = '0';
  sfxSlider.max = '1';
  sfxSlider.step = '0.05';
  sfxSlider.value = String(settings.sfx);
  sfxSlider.addEventListener('input', () => {
    settings.sfx = parseFloat(sfxSlider.value);
    audio.setSfxVolume(settings.sfx);
    audio.play('hit');
  });
  sfxSlider.addEventListener('change', () => saveSettings(settings));
  sfxRow.append(sfxSlider);
  sndSec.append(sfxRow);
  card.append(sndSec);
  // камера
  const camSec = el('div', 'settings-section');
  camSec.append(el('h3', '', 'Камера'));
  const sensRow = el('div', 'slider-row');
  sensRow.append(el('span', 'slider-label', 'Чувствительность'));
  const sensSlider = el('input', 'slider') as HTMLInputElement;
  sensSlider.type = 'range';
  sensSlider.min = '0.5';
  sensSlider.max = '2';
  sensSlider.step = '0.1';
  sensSlider.value = String(settings.sens);
  sensSlider.addEventListener('input', () => {
    settings.sens = parseFloat(sensSlider.value);
  });
  sensSlider.addEventListener('change', () => saveSettings(settings));
  sensRow.append(sensSlider);
  camSec.append(sensRow);
  card.append(camSec);
  wrap.append(card);
  wrap.append(btn('Назад', 'back-btn', () => showMenu()));
  appEl.append(wrap);
}

// ── ЭКРАН: рейтинговая очередь ───────────────────────────────
function startQueue() {
  current = 'queue';
  queueT = 0;
  clearApp();
  const wrap = el('div', 'screen queue-screen');
  wrap.append(el('h2', 'screen-title', 'Поиск игры 5×5'));
  const status = el('div', 'queue-status', 'Поиск противников…');
  wrap.append(status);
  const dots = el('div', 'queue-dots');
  wrap.append(dots);
  const timer = el('div', 'queue-timer', '0:00');
  wrap.append(timer);
  const cancel = btn('Отмена', 'back-btn', () => showMenu());
  wrap.append(cancel);
  appEl.append(wrap);
  audio.play('tick');
  // анимация поиска
  const duration = 4000 + Math.random() * 3000;
  const start = performance.now();
  const tick = () => {
    if (current !== 'queue') return;
    const t = performance.now() - start;
    queueT = t / 1000;
    timer.textContent = fmtTime(queueT);
    const n = Math.floor(t / 400) % 4;
    dots.textContent = '●'.repeat(n) + '○'.repeat(3 - n);
    if (t >= duration) {
      status.textContent = 'Игра найдена!';
      status.classList.add('found');
      audio.play('found');
      setTimeout(() => {
        if (current === 'queue') startPick();
      }, 800);
      return;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

// ── ЭКРАН: выбор персонажа (30 сек) ──────────────────────────
function startPick() {
  current = 'pick';
  pickTimer = 30;
  pickSelected = profile.charId || 'chicken';
  clearApp();
  const wrap = el('div', 'screen pick-screen');
  const header = el('div', 'pick-header');
  header.append(el('h2', '', 'Выбор героя'));
  const timerEl = el('div', 'pick-timer', '30');
  header.append(timerEl);
  wrap.append(header);
  const info = el('div', 'pick-info');
  wrap.append(info);
  const grid = el('div', 'char-grid');
  wrap.append(grid);
  const confirm = btn('Подтвердить', 'primary confirm-btn', () => { if (current === 'pick') confirmPick(); });
  confirm.style.opacity = '0.5';
  wrap.append(confirm);
  appEl.append(wrap);
  renderCharInfo(pickSelected, info);
  const renderGrid = () => {
    grid.innerHTML = '';
    for (const c of CHARACTERS) {
      const card = el('div', `char-card ${pickSelected === c.id ? 'selected' : ''}`);
      card.dataset.id = c.id;
      const portrait = el('div', 'char-portrait');
      portrait.style.background = `linear-gradient(135deg, ${c.look.body}, ${c.look.accent})`;
      portrait.style.borderColor = pickSelected === c.id ? c.look.accent : '';
      card.append(portrait);
      card.append(el('div', 'char-name', c.name));
      card.append(el('div', `char-role role-${c.role.toLowerCase()}`, c.role));
      card.addEventListener('click', () => {
        audio.play('ui');
        pickSelected = c.id;
        renderCharInfo(c.id, info);
        grid.querySelectorAll('.char-card').forEach((x) => x.classList.remove('selected'));
        card.classList.add('selected');
        confirm.style.opacity = '1';
      });
      grid.append(card);
    }
  };
  renderGrid();
  audio.play('countdown');
  const tick = () => {
    if (current !== 'pick') return;
    pickTimer -= 0.1;
    timerEl.textContent = String(Math.ceil(Math.max(0, pickTimer)));
    if (pickTimer <= 5) timerEl.classList.add('urgent');
    if (pickTimer <= 0) {
      confirmPick();
      return;
    }
    setTimeout(tick, 100);
  };
  setTimeout(tick, 100);
}

function renderCharInfo(id: string, container: HTMLElement) {
  const c = charById(id);
  container.innerHTML = '';
  const left = el('div', 'char-info-left');
  const portrait = el('div', 'char-info-portrait');
  portrait.style.background = `linear-gradient(135deg, ${c.look.body}, ${c.look.accent})`;
  left.append(portrait);
  left.append(el('div', 'char-info-name', c.name));
  left.append(el('div', 'char-info-title', c.title));
  left.append(el('div', `char-role role-${c.role.toLowerCase()}`, c.role));
  left.append(el('div', 'char-kind', c.kind));
  container.append(left);
  const right = el('div', 'char-info-right');
  const originBox = el('div', 'origin-box');
  originBox.append(el('div', 'origin-label', 'Происхождение'));
  originBox.append(el('div', 'origin-text', c.origin));
  right.append(originBox);
  right.append(el('div', 'char-desc', c.desc));
  // статы
  const stats = el('div', 'char-stats');
  const stars = c.stars;
  const statRow = (label: string, val: number) => {
    const r = el('div', 'stat-row');
    r.append(el('span', 'stat-label', label));
    const bar = el('div', 'stat-bar');
    for (let i = 0; i < 5; i++) {
      bar.append(el('span', `star ${i < val ? 'filled' : ''}`, '★'));
    }
    r.append(bar);
    return r;
  };
  stats.append(statRow('Сила', stars.power));
  stats.append(statRow('Скорость', stars.speed));
  stats.append(statRow('Защита', stars.defense));
  stats.append(statRow('Сложность', stars.difficulty));
  right.append(stats);
  // способности
  const abBox = el('div', 'abilities-box');
  abBox.append(el('div', 'origin-label', 'Способности'));
  for (const ab of c.abilities) {
    const abItem = el('div', 'ability-item');
    abItem.append(el('div', 'ability-name', `${ab.name} · КД ${ab.cd}с`));
    abItem.append(el('div', 'ability-desc', ab.desc));
    abBox.append(abItem);
  }
  right.append(abBox);
  container.append(right);
}

function confirmPick() {
  if (current !== 'pick') return;
  profile.charId = pickSelected;
  saveProfile(profile);
  audio.play('ui');
  startMapVote();
}

// ── ЭКРАН: голосование за карту ──────────────────────────────
function startMapVote() {
  current = 'mapvote';
  mapVotes = {};
  myMapVote = null;
  clearApp();
  const wrap = el('div', 'screen mapvote-screen');
  const header = el('div', 'mapvote-header');
  header.append(el('h2', '', 'Голосование за карту'));
  const timerEl = el('div', 'pick-timer', '15');
  header.append(timerEl);
  wrap.append(header);
  const grid = el('div', 'map-grid');
  wrap.append(grid);
  appEl.append(wrap);
  // боты голосуют
  const botVotes = ['farm', 'ice', 'lava', 'forest', 'beach', 'desert', 'sky', 'swamp', 'neon', 'junk'];
  for (let i = 0; i < 9; i++) {
    const pick = botVotes[Math.floor(Math.random() * botVotes.length)];
    mapVotes[pick] = (mapVotes[pick] ?? 0) + 1;
  }
  const renderMaps = () => {
    grid.innerHTML = '';
    for (const m of MAPS) {
      const card = el('div', `map-card ${myMapVote === m.id ? 'voted' : ''}`);
      const preview = el('canvas', 'map-preview') as HTMLCanvasElement;
      preview.width = 200;
      preview.height = 120;
      const ctx = preview.getContext('2d')!;
      drawLayoutSchematic(ctx, m, 200, 120);
      card.append(preview);
      card.append(el('div', 'map-name', m.name));
      card.append(el('div', 'map-mech', m.mechanicName));
      const votes = el('div', 'map-votes', ` Голосов: ${mapVotes[m.id] ?? 0}`);
      card.append(votes);
      card.addEventListener('click', () => {
        if (myMapVote) {
          mapVotes[myMapVote] = Math.max(0, (mapVotes[myMapVote] ?? 0) - 1);
        }
        myMapVote = m.id;
        mapVotes[m.id] = (mapVotes[m.id] ?? 0) + 1;
        audio.play('ui');
        renderMaps();
      });
      grid.append(card);
    }
  };
  renderMaps();
  let vt = 15;
  const tick = () => {
    if (current !== 'mapvote') return;
    vt -= 0.1;
    timerEl.textContent = String(Math.ceil(Math.max(0, vt)));
    if (vt <= 5) timerEl.classList.add('urgent');
    if (vt <= 0) {
      finishMapVote();
      return;
    }
    setTimeout(tick, 100);
  };
  setTimeout(tick, 100);
}

function finishMapVote() {
  // выбираем карту с максимумом голосов
  let best = 'farm';
  let max = -1;
  for (const m of MAPS) {
    const v = mapVotes[m.id] ?? 0;
    if (v > max) { max = v; best = m.id; }
  }
  if (myMapVote) best = myMapVote; // свой голос всегда учитывается
  startLoading(mapById(best));
}

// ── ЭКРАН: загрузка ──────────────────────────────────────────
function startLoading(map: typeof MAPS[0]) {
  current = 'loading';
  clearApp();
  const wrap = el('div', 'screen loading-screen');
  wrap.append(el('h2', '', 'Загрузка…'));
  wrap.append(el('div', 'loading-map', map.name));
  const bar = el('div', 'loading-bar');
  const fill = el('div', 'loading-fill');
  bar.append(fill);
  wrap.append(bar);
  appEl.append(wrap);
  // создаём матч
  setTimeout(() => startRankedMatch(map), 600);
}

// ── запуск рейтингового матча ────────────────────────────────
function startRankedMatch(map: typeof MAPS[0]) {
  const heroes: HeroSlot[] = [];
  const lanes = ['top', 'mid', 'bot', 'top', 'bot'] as const;
  const myChar = charById(profile.charId);
  // игрок в команде 0
  heroes.push({ team: 0, charId: myChar.id, name: profile.name, isPlayer: true, rating: profile.rating, lane: 'mid' });
  // союзники-боты
  for (let i = 1; i < 5; i++) {
    const c = CHARACTERS[(i * 3 + map.seed) % 20];
    heroes.push({ team: 0, charId: c.id, name: BOT_NAMES[i], rating: profile.rating + Math.floor(Math.random() * 200 - 100), lane: lanes[i], skill: 0.65 });
  }
  // противники
  for (let i = 0; i < 5; i++) {
    const c = CHARACTERS[(i * 5 + map.seed + 7) % 20];
    heroes.push({ team: 1, charId: c.id, name: BOT_NAMES[i + 5], tag: BOT_TAGS[i], rating: profile.rating + Math.floor(Math.random() * 200 - 100), lane: lanes[i], skill: 0.65 });
  }
  const cfg: MatchConfig = { map, mode: 'ranked', heroes, seed: Date.now() % 999999 };
  startMatch(cfg);
}

// ── ЭКРАН: тренировка (выбор карты и героя) ──────────────────
function showTrainingPick() {
  current = 'training-pick';
  trainingCharId = profile.charId || 'chicken';
  clearApp();
  const wrap = el('div', 'screen training-screen');
  wrap.append(el('h2', 'screen-title', 'Тренировка'));
  const left = el('div', 'training-left');
  left.append(el('h3', '', 'Выберите карту'));
  const mapGrid = el('div', 'map-grid small');
  for (const m of MAPS) {
    const card = el('div', `map-card ${trainingMapId === m.id ? 'voted' : ''}`);
    const preview = el('canvas', 'map-preview') as HTMLCanvasElement;
    preview.width = 160;
    preview.height = 96;
    drawLayoutSchematic(preview.getContext('2d')!, m, 160, 96);
    card.append(preview);
    card.append(el('div', 'map-name', m.name));
    card.addEventListener('click', () => { trainingMapId = m.id; audio.play('ui'); showTrainingPick(); });
    mapGrid.append(card);
  }
  left.append(mapGrid);
  wrap.append(left);
  const right = el('div', 'training-right');
  right.append(el('h3', '', 'Выберите героя'));
  const charGrid = el('div', 'char-grid small');
  for (const c of CHARACTERS) {
    const card = el('div', `char-card ${trainingCharId === c.id ? 'selected' : ''}`);
    const portrait = el('div', 'char-portrait');
    portrait.style.background = `linear-gradient(135deg, ${c.look.body}, ${c.look.accent})`;
    card.append(portrait);
    card.append(el('div', 'char-name', c.name));
    card.addEventListener('click', () => { trainingCharId = c.id; audio.play('ui'); showTrainingPick(); });
    charGrid.append(card);
  }
  right.append(charGrid);
  wrap.append(right);
  const start = btn('Начать тренировку', 'primary', () => startTrainingMatch());
  wrap.append(start);
  wrap.append(btn('Назад', 'back-btn', () => showMenu()));
  appEl.append(wrap);
}

function startTrainingMatch() {
  const map = mapById(trainingMapId);
  const c = charById(trainingCharId);
  const heroes: HeroSlot[] = [
    { team: 0, charId: c.id, name: profile.name, isPlayer: true, rating: profile.rating, lane: 'mid' },
  ];
  // 2 союзных бота для атмосферы
  heroes.push({ team: 0, charId: CHARACTERS[3].id, name: 'Тренер', rating: 1000, lane: 'top', skill: 0.5 });
  // 3 манекена + 2 пассивных бота
  for (let i = 0; i < 3; i++) {
    heroes.push({ team: 1, charId: CHARACTERS[(i + 5) % 20].id, name: 'Бот-' + (i + 1), rating: 1000, lane: (['mid', 'top', 'bot'] as const)[i], skill: 0.3 });
  }
  const cfg: MatchConfig = { map, mode: 'training', heroes, seed: Date.now() % 999999 };
  startMatch(cfg);
}

// ── запуск матча (общий) ─────────────────────────────────────
function startMatch(cfg: MatchConfig) {
  current = 'match';
  paused = false;
  clearApp();
  const canvasWrap = el('div', 'canvas-wrap');
  canvas = el('canvas', 'game-canvas') as HTMLCanvasElement;
  canvasWrap.append(canvas);
  minimapCanvas = el('canvas', 'minimap') as HTMLCanvasElement;
  minimapCanvas.width = 180;
  minimapCanvas.height = 180;
  const hud = buildHud();
  appEl.append(canvasWrap, minimapCanvas, hud);
  // инициализируем аудио
  ensureAudio();
  // переиспользуем уже привязанный к окну ввод (attach был в init),
  // просто синхронизируем настройки и сбрасываем накопленные нажатия
  input.settings = settings;
  input.flush();
  // сцена
  rig = createScene(cfg.map, buildLayoutCached(cfg.map), canvas, settings.quality);
  sim = new Sim(cfg);
  renderer = new Renderer(rig, sim, minimapCanvas);
  if (renderer.cam) renderer.cam.setSensitivity(settings.sens);
  lastTime = performance.now();
  audio.play('start');
  cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(matchLoop);
}

let layoutCache: { mapId: string; layout: ReturnType<typeof buildLayout> } | null = null;
function buildLayoutCached(map: typeof MAPS[0]) {
  if (!layoutCache || layoutCache.mapId !== map.id) {
    layoutCache = { mapId: map.id, layout: buildLayout(map) };
  }
  return layoutCache.layout;
}

// ── HUD ──────────────────────────────────────────────────────
function buildHud(): HTMLElement {
  const hud = el('div', 'hud');
  // верхняя панель: счёт, таймер
  const topBar = el('div', 'hud-top');
  const scoreL = el('div', 'score score-blue', '0');
  const timerEl = el('div', 'hud-timer', '0:00');
  const scoreR = el('div', 'score score-red', '0');
  topBar.append(scoreL, timerEl, scoreR);
  hud.append(topBar);
  // башни
  const towersBar = el('div', 'hud-towers');
  hud.append(towersBar);
  // нижняя панель: способности
  const bottom = el('div', 'hud-bottom');
  const hpBar = el('div', 'hp-bar');
  const hpFill = el('div', 'hp-fill');
  hpBar.append(hpFill);
  const hpText = el('div', 'hp-text', '');
  hpBar.append(hpText);
  bottom.append(hpBar);
  const abBox = el('div', 'ability-box');
  bottom.append(abBox);
  hud.append(bottom);
  // подсказка
  const hint = el('div', 'hud-hint', 'WASD движение · мышь прицел · Space атака · Q/E способности · колёсико зум · Esc пауза');
  hud.append(hint);
  return hud;
}

function updateHud() {
  if (!sim || !renderer) return;
  const topBar = appEl.querySelector('.hud-top') as HTMLElement;
  if (topBar) {
    (topBar.children[0] as HTMLElement).textContent = String(sim.kills[0]);
    (topBar.children[1] as HTMLElement).textContent = fmtTime(sim.time);
    (topBar.children[2] as HTMLElement).textContent = String(sim.kills[1]);
  }
  // башни
  const towersBar = appEl.querySelector('.hud-towers') as HTMLElement;
  if (towersBar) {
    towersBar.innerHTML = '';
    const t0 = sim.towers.filter((t) => t.team === 0);
    const t1 = sim.towers.filter((t) => t.team === 1);
    const renderTeam = (team: typeof t0, color: string, side: string) => {
      const col = el('div', `towers-col ${side}`);
      for (const t of team) {
        const ic = el('div', `tower-ic ${t.kind}${t.alive ? '' : ' dead'}${t.vulnerable ? ' vuln' : ''}`);
        ic.style.color = color;
        ic.title = `${t.kind === 'core' ? 'Ядро' : 'Башня'} ${Math.round(t.hp)}/${t.maxHp}`;
        col.append(ic);
      }
      towersBar.append(col);
    };
    renderTeam(t0, '#4fa3ff', 'left');
    towersBar.append(el('div', 'towers-vs', 'vs'));
    renderTeam(t1, '#ff5a5a', 'right');
  }
  // способности
  const abBox = appEl.querySelector('.ability-box') as HTMLElement;
  if (abBox && sim.player && sim.player.def) {
    abBox.innerHTML = '';
    const p = sim.player;
    const def = p.def!;
    const keys = [keyLabel(settings.attack), keyLabel(settings.ability1), keyLabel(settings.ability2)];
    const cds = [0, p.cds[0], p.cds[1]];
    const labels = ['Атака', def.abilities[0].name, def.abilities[1].name];
    const maxCds = [p.stats.attackCd, def.abilities[0].cd, def.abilities[1].cd];
    const colors = ['#ffffff', def.abilities[0].effects[0] && 'color' in def.abilities[0].effects[0] ? def.abilities[0].effects[0].color : '#fff', def.abilities[1].effects[0] && 'color' in def.abilities[1].effects[0] ? def.abilities[1].effects[0].color : '#fff'];
    for (let i = 0; i < 3; i++) {
      const ab = el('div', 'ability-slot');
      const icon = el('div', 'ability-icon');
      icon.style.borderColor = colors[i] || '#fff';
      icon.style.background = i > 0 ? `${colors[i]}22` : '';
      icon.textContent = labels[i][0];
      ab.append(icon);
      const key = el('div', 'ability-key', keys[i]);
      ab.append(key);
      if (cds[i] > 0) {
        const overlay = el('div', 'ability-cd');
        overlay.style.height = `${(cds[i] / maxCds[i]) * 100}%`;
        ab.append(overlay);
        const cdTxt = el('div', 'ability-cd-txt', cds[i] >= 1 ? String(Math.ceil(cds[i])) : '');
        ab.append(cdTxt);
      }
      abBox.append(ab);
    }
  }
  // HP
  const hpFill = appEl.querySelector('.hp-fill') as HTMLElement;
  const hpText = appEl.querySelector('.hp-text') as HTMLElement;
  if (hpFill && hpText && sim.player) {
    const p = sim.player;
    const frac = clamp(p.hp / p.maxHp, 0, 1);
    hpFill.style.width = `${frac * 100}%`;
    if (!p.alive) {
      hpFill.style.width = '0%';
      hpText.textContent = `Возрождение через ${Math.ceil(p.respawnT)}с`;
      hpFill.style.background = '#666';
    } else {
      hpText.textContent = `${Math.round(p.hp)} / ${Math.round(p.maxHp)}`;
      hpFill.style.background = p.shield > 0 ? '#aaf' : '#4fff6f';
    }
  }
}

// ── игровой цикл ─────────────────────────────────────────────
function matchLoop(now: number) {
  rafId = requestAnimationFrame(matchLoop);
  if (current !== 'match' || !sim || !renderer || !rig) return;
  let dt = (now - lastTime) / 1000;
  lastTime = now;
  if (paused) {
    renderer.render();
    return;
  }
  dt = Math.min(dt, 0.05);
  // ввод
  const p = sim.player;
  const wasAttackT = p ? p.attackT : 0;
  if (p && p.alive) {
    const axis = input.moveAxis();
    // камера зафиксирована сверху: экранные оси = мировые
    // W (axis.y+) → -z (вверх по экрану), D (axis.x+) → +x (вправо)
    sim.input.moveX = axis.x;
    sim.input.moveZ = -axis.y;
    // прицел мышью на землю (как в доте: куда указываешь — туда бьёшь)
    const aim = renderer.cam.worldFromScreen(input.mouseX * 2 - 1, -(input.mouseY * 2 - 1), 0, sim.layout.S);
    sim.input.aimX = aim.x;
    sim.input.aimZ = aim.z;
    sim.input.attack = input.isDown('attack');
    if (input.justPressed('ab1')) sim.input.ab1 = true;
    if (input.justPressed('ab2')) sim.input.ab2 = true;
  } else {
    sim.input.moveX = 0;
    sim.input.moveZ = 0;
    sim.input.attack = false;
  }
  // пауза
  if (input.justPressed('pause')) {
    togglePause();
  }
  // камера: только зум колёсиком, вид зафиксирован сверху над игроком
  if (input.wheel !== 0) {
    renderer.cam.zoom(input.wheel);
  }
  if (p) {
    renderer.cam.follow(p.x, p.z, 1.2);
  }
  renderer.cam.apply();
  // симуляция
  if (!paused) {
    sim.update(dt, think);
    // звук: только связанный с игроком, чтобы не захлёбывался от миньонов
    const pid = p ? p.id : -1;
    for (const ev of sim.events) {
      if (ev.type === 'hit') {
        if (ev.targetId === pid) audio.play('hurt');
      } else if (ev.type === 'death' && ev.hero) {
        if (ev.playerKill || ev.playerDeath) audio.play('ko');
      } else if (ev.type === 'cast') {
        if (ev.unitId === pid) audio.play('ability');
      } else if (ev.type === 'towerDown') {
        audio.play('tower');
      } else if (ev.type === 'levelup') {
        if (ev.unitId === pid) audio.play('levelup');
      } else if (ev.type === 'projectileHit' && ev.aoe > 0) {
        // взрывы только рядом с игроком
        if (p && dist2(ev.x, ev.z, p.x, p.z) < 400) audio.play('boom');
      }
    }
    // звук своей атаки: attackT резко вырос → только что выстрелил
    if (p && p.alive && p.attackT > wasAttackT + 0.01) {
      audio.play(p.stats.attackType === 'ranged' ? 'shoot' : 'peck');
    }
    renderer.consumeEvents();
    renderer.updateEffects(dt);
    renderer.sync();
    renderer.render();
    renderer.drawMinimap();
    updateHud();
    if (sim.ended) {
      endMatch();
      return;
    }
  }
  input.endFrame();
}

function dist2(ax: number, az: number, bx: number, bz: number): number {
  const dx = ax - bx;
  const dz = az - bz;
  return dx * dx + dz * dz;
}

function togglePause() {
  paused = !paused;
  if (paused) {
    audio.play('uiBack');
    const overlay = el('div', 'pause-overlay');
    overlay.append(el('h2', '', 'Пауза'));
    overlay.append(btn('Продолжить', 'primary', () => { overlay.remove(); togglePause(); }));
    overlay.append(btn('Настройки', '', () => { showSettings(); overlay.remove(); }));
    overlay.append(btn('Выйти в меню', 'back-btn', () => { overlay.remove(); exitMatch(); }));
    appEl.append(overlay);
  } else {
    audio.play('ui');
    appEl.querySelector('.pause-overlay')?.remove();
    lastTime = performance.now();
  }
}

function exitMatch() {
  cancelAnimationFrame(rafId);
  paused = false;
  if (renderer) renderer.dispose();
  if (rig) rig.dispose();
  renderer = null;
  rig = null;
  sim = null;
  showMenu();
}

// ── завершение матча ─────────────────────────────────────────
function endMatch() {
  if (!sim) return;
  cancelAnimationFrame(rafId);
  matchResult = sim.result();
  const isRanked = sim.cfg.mode === 'ranked';
  if (isRanked) {
    prevRating = profile.rating;
    resultDelta = eloDelta(profile, matchResult.enemyRatings, matchResult.win);
    const newProfile = recordMatch(profile, {
      mode: 'ranked',
      mapId: sim.cfg.map.id,
      mapName: sim.cfg.map.name,
      win: matchResult.win,
      kills: matchResult.kills,
      deaths: matchResult.deaths,
      assists: matchResult.assists,
      dmg: matchResult.dmg,
      towers: matchResult.towers,
      delta: resultDelta,
      charId: profile.charId,
      duration: Math.round(matchResult.duration),
    });
    // подставим delta в запись
    profile = newProfile;
    saveProfile(profile);
    audio.play(matchResult.win ? 'win' : 'lose');
  } else {
    audio.play(matchResult.win ? 'win' : 'lose');
  }
  showResults();
}

function showResults() {
  current = 'results';
  if (renderer) renderer.dispose();
  if (rig) rig.dispose();
  renderer = null;
  rig = null;
  clearApp();
  const r = matchResult!;
  const wrap = el('div', 'screen results-screen');
  const verdict = el('div', `results-verdict ${r.win ? 'win' : 'lose'}`, r.win ? 'ПОБЕДА!' : 'ПОРАЖЕНИЕ');
  wrap.append(verdict);
  const card = el('div', 'results-card');
  if (sim && sim.cfg.mode === 'ranked') {
    const ratingBox = el('div', 'rating-box');
    ratingBox.append(el('div', 'rating-old', `${prevRating} XP`));
    const deltaEl = el('div', `rating-delta ${resultDelta >= 0 ? 'pos' : 'neg'}`, `${resultDelta >= 0 ? '+' : ''}${resultDelta}`);
    ratingBox.append(deltaEl);
    const newRank = rankInfo(profile.rating);
    const badge = el('span', 'rank-badge');
    badge.style.background = newRank.rank.color;
    badge.textContent = newRank.label;
    const newRatingEl = el('div', 'rating-new', `${profile.rating} XP`);
    newRatingEl.append(badge);
    ratingBox.append(newRatingEl);
    card.append(ratingBox);
  }
  const stats = el('div', 'results-stats');
  const statLine = (l: string, v: string) => stats.append(el('div', 'result-stat', `<b>${l}</b> ${v}`));
  statLine('Фраги', String(r.kills));
  statLine('Смерти', String(r.deaths));
  statLine('Помощь', String(r.assists));
  statLine('Урон', String(r.dmg));
  statLine('Башни', String(r.towers));
  statLine('Уровень', String(r.level));
  statLine('Длительность', fmtTime(r.duration));
  card.append(stats);
  wrap.append(card);
  const btns = el('div', 'menu-buttons');
  btns.append(
    btn('Ещё игру', 'primary', () => startQueue()),
    btn('В меню', '', () => showMenu()),
  );
  wrap.append(btns);
  appEl.append(wrap);
}

// ── ЭКРАН: лидерборд ─────────────────────────────────────────
function showLeaderboard() {
  current = 'leaderboard';
  updateLeaderboardLive();
  clearApp();
  const wrap = el('div', 'screen leaderboard-screen');
  wrap.append(el('h2', 'screen-title', 'Лидерборд'));
  const list = el('div', 'leaderboard-list');
  for (let i = 0; i < profile.leaderboard.length; i++) {
    const e = profile.leaderboard[i];
    const row = el('div', `leader-row ${e.you ? 'you' : ''}`);
    row.append(el('span', 'lb-rank', `#${i + 1}`));
    row.append(el('span', 'lb-name', e.name + (e.you ? ' (вы)' : '')));
    row.append(el('span', 'lb-rating', `${e.rating} XP`));
    row.append(el('span', 'lb-wr', `${e.wins}/${e.games}`));
    list.append(row);
  }
  wrap.append(list);
  wrap.append(btn('Назад', 'back-btn', () => showMenu()));
  appEl.append(wrap);
}
function updateLeaderboardLive() {
  // дрейф рейтинга ботов
  for (const e of profile.leaderboard) {
    if (!e.you) {
      e.rating = clamp(e.rating + Math.floor(Math.random() * 40 - 20), 100, 2300);
    }
  }
  profile.leaderboard.sort((a, b) => b.rating - a.rating);
  saveProfile(profile);
}

// ── ЭКРАН: история ───────────────────────────────────────────
function showHistory() {
  current = 'history';
  clearApp();
  const wrap = el('div', 'screen history-screen');
  wrap.append(el('h2', 'screen-title', 'История матчей'));
  const list = el('div', 'history-list');
  if (profile.history.length === 0) {
    list.append(el('div', 'empty', 'Матчей пока нет. Сыграйте первую игру!'));
  }
  for (const m of profile.history) {
    const row = el('div', `history-row ${m.win ? 'win' : 'lose'}`);
    row.append(el('span', 'hist-result', m.win ? 'Победа' : 'Поражение'));
    row.append(el('span', 'hist-map', m.mapName));
    row.append(el('span', 'hist-char', charById(m.charId).name));
    row.append(el('span', 'hist-kda', `${m.kills}/${m.deaths}/${m.assists}`));
    if (m.mode === 'ranked') {
      row.append(el('span', `hist-delta ${m.delta >= 0 ? 'pos' : 'neg'}`, `${m.delta >= 0 ? '+' : ''}${m.delta}`));
    }
    list.append(row);
  }
  wrap.append(list);
  wrap.append(btn('Назад', 'back-btn', () => showMenu()));
  appEl.append(wrap);
}

// ── ИНИЦИАЛИЗАЦИЯ ────────────────────────────────────────────
function init() {
  appEl = document.getElementById('app')!;
  input = new Input(settings);
  input.attach();
  window.addEventListener('resize', () => {
    if (rig) rig.resize();
  });
  // сброс профиля при ошибке
  try {
    profile = loadProfile();
  } catch {
    profile = defaultProfile();
  }
  showMenu();
}

// экспортируем для тестов
export { init, Sim, think, Renderer, createScene, loadProfile, saveProfile, recordMatch, CHARACTERS, MAPS, buildHud, matchLoop };
export type { Screen };
export { audio, Input, loadSettings, saveSettings, keyLabel, type Settings };
export { rankOf, rankInfo, RANKS };

// запуск
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
