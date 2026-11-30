// Headless-прогон всего интерфейса: меню → выбор птицы → матчмейкинг → матч → результаты.
// Сборка: npx esbuild tests/dom-smoke.ts --bundle --format=esm --platform=node --loader:.css=empty --external:jsdom --outfile=.cache/dom-smoke.mjs
// Запуск:  node .cache/dom-smoke.mjs
import { errors } from './setup-dom';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (cond: boolean, msg: string) => {
  if (!cond) {
    failures++;
    console.error('  ✗ FAIL:', msg);
  } else {
    console.log('  ✓', msg);
  }
};
const $ = (s: string) => document.querySelector(s) as HTMLElement | null;
const $$ = (s: string) => Array.from(document.querySelectorAll(s)) as HTMLElement[];
const click = (el: Element | null) => {
  if (!el) throw new Error('click: элемент не найден');
  el.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
};
const text = () => document.getElementById('ui')?.textContent ?? '';
const key = (code: string, type: 'keydown' | 'keyup' = 'keydown') =>
  window.dispatchEvent(new window.KeyboardEvent(type, { code, bubbles: true }));

async function main() {
  // динамический импорт — чтобы setup-dom выполнился раньше
  await import('../src/main');
  // в jsdom window !== globalThis, поэтому хук читаем через window
  const g = window as unknown as { __pikpik: { match: () => any; profile: () => any } };
  const waitPlaying = async () => {
    for (let i = 0; i < 120; i++) {
      if (g.__pikpik.match()?.state === 'playing') return true;
      await sleep(100);
    }
    return false;
  };

  await sleep(150);
  console.log('\n1) Главное меню');
  check(text().includes('ПИК-ПИК'), 'меню отрисовано');
  check(!!$('#hero-bird'), 'анимированный талисман на месте');
  check((g.__pikpik.profile()?.name ?? '').length > 1, 'ник сгенерирован: ' + g.__pikpik.profile().name);
  check(text().includes('WASD'), 'подсказка управления показана');

  console.log('\n2) Экраны меню');
  click($('[data-go="maps"]'));
  await sleep(80);
  check($$('.map-card').length === 5, 'карт: ' + $$('.map-card').length);
  check($$('canvas[data-mapprev]').length === 5, 'превью карт отрисованы');
  click($('[data-maptoggle="farm"]'));
  await sleep(80);
  check(g.__pikpik.profile().preferredMaps.includes('farm'), 'предпочтительная карта сохранилась');

  click($('[data-go="menu"]'));
  await sleep(80);
  click($('[data-go="lb"]'));
  await sleep(80);
  check($$('.lb-row').length >= 20, 'строк в лидерборде: ' + $$('.lb-row').length);
  check(text().includes('это ты'), 'игрок отмечен в таблице');

  click($('[data-go="menu"]'));
  await sleep(80);
  click($('[data-go="history"]'));
  await sleep(80);
  check(text().includes('ИСТОРИЯ'), 'экран истории открыт');

  click($('[data-go="menu"]'));
  await sleep(80);
  click($('[data-go="settings"]'));
  await sleep(80);
  check(!!$('#name-input'), 'поле ника есть');
  click($('[data-set="music"]'));
  await sleep(80);
  check(g.__pikpik.profile().settings.music === false, 'переключатель музыки работает');
  click($('[data-set="music"]'));
  await sleep(60);

  console.log('\n3) Выбор персонажа');
  click($('[data-go="menu"]'));
  await sleep(80);
  click($('[data-go="select"]'));
  await sleep(100);
  check($$('.char-card').length === 12, 'персонажей в ростере: ' + $$('.char-card').length);
  check($$('canvas[data-portrait]').length === 12, 'портреты отрисованы');
  click($('.char-card[data-char="raven"]'));
  await sleep(100);
  check(text().includes('Ворон'), 'панель персонажа обновилась');
  check(text().includes('Шаг в тени'), 'описание способности показано');
  click($('[data-mode="duel"]'));
  await sleep(80);
  check(!!$('.mode-toggle button.on[data-mode="duel"]'), 'режим дуэли выбран');

  console.log('\n4) Матчмейкинг');
  click($('[data-fight]'));
  await sleep(120);
  check(text().includes('ПОИСК СОПЕРНИКОВ'), 'экран поиска показан');
  await sleep(4200);
  check(text().includes('МАТЧ НАЙДЕН'), 'лобби найдено');
  check($$('.lobby-card').length === 2, 'в дуэли 2 участника: ' + $$('.lobby-card').length);
  check(!!$('canvas[data-mapprev]'), 'карта показана в лобби');
  await sleep(3200);

  console.log('\n5) Матч');
  check(!document.getElementById('stage')!.classList.contains('hidden'), 'игровая сцена показана');
  check(document.getElementById('ui')!.classList.contains('hidden'), 'меню скрыто');
  check(!!$('.timer'), 'HUD: таймер');
  check(!!$('.ability-ring'), 'HUD: индикатор способности');
  check($$('.sb-row').length === 2, 'HUD: таблица счёта на 2 игроков');
  check(!!g.__pikpik.match(), 'объект матча создан');
  check(g.__pikpik.match().world.fighters.length === 2, 'в мире 2 бойца');
  check(g.__pikpik.match().world.local.def.id === 'raven', 'играем за ворона');
  check(g.__pikpik.match().state === 'countdown', 'обратный отсчёт идёт');

  check(await waitPlaying(), 'матч перешёл в состояние playing');
  await sleep(1200);
  const w = g.__pikpik.match().world;
  check(w.time > 0.8, 'симуляция идёт (t=' + w.time.toFixed(2) + ')');
  check(w.fighters.every((f: any) => Number.isFinite(f.x) && Number.isFinite(f.y)), 'позиции бойцов корректны');

  // движение
  const local = w.local;
  const x0 = local.x;
  const y0 = local.y;
  key('KeyD');
  await sleep(700);
  key('KeyD', 'keyup');
  check(Math.hypot(local.x - x0, local.y - y0) > 8, `игрок двигается (сдвиг ${Math.hypot(local.x - x0, local.y - y0).toFixed(0)} px)`);

  // способность по SPACE
  const cdBefore = local.abilityCd;
  key('Space');
  await sleep(200);
  key('Space', 'keyup');
  check(local.abilityCd > 0 || cdBefore > 0, 'способность сработала по SPACE (кулдаун=' + local.abilityCd.toFixed(1) + ')');

  // пауза
  key('Escape');
  await sleep(150);
  check(!!$('.pause-overlay.show'), 'пауза по ESC открылась');
  check(g.__pikpik.match().state === 'paused', 'состояние paused');
  click($('[data-act="resume"]'));
  await sleep(150);
  check(g.__pikpik.match().state === 'playing', 'пауза закрыта, матч продолжен');

  console.log('\n6) Конец матча и результаты');
  g.__pikpik.match().timeLeft = 0.05;
  await sleep(600);
  check(g.__pikpik.match().state === 'over', 'матч завершён по таймеру');
  await sleep(3400);
  check(!document.getElementById('ui')!.classList.contains('hidden'), 'экран результатов показан');
  check($$('.res-row').length === 2, 'таблица результатов: 2 строки');
  check(g.__pikpik.profile().games === 1, 'матч записан в профиль (games=' + g.__pikpik.profile().games + ')');
  check(g.__pikpik.profile().history.length === 1, 'история матчей пополнилась');
  check(g.__pikpik.profile().history[0].mode === 'duel', 'в истории указан режим дуэли');
  check(g.__pikpik.profile().history[0].charId === 'raven', 'в истории указан персонаж');
  const saved = JSON.parse(localStorage.getItem('pikpik.profile.v1') || '{}');
  check(saved.games === 1 && saved.history?.length === 1, 'профиль сохранён в localStorage');

  console.log('\n7) Тренировка');
  click($('[data-go="menu"]'));
  await sleep(120);
  click($('[data-train]'));
  await sleep(400);
  check(!document.getElementById('stage')!.classList.contains('hidden'), 'тренировка запустилась');
  check(g.__pikpik.match().world.fighters.length === 4, 'в тренировке 4 бойца');
  check(await waitPlaying(), 'тренировка: состояние playing');
  await sleep(800);
  check(g.__pikpik.match().world.time > 0.5, 'тренировка идёт (t=' + g.__pikpik.match().world.time.toFixed(2) + ')');
  const gamesBefore = g.__pikpik.profile().games;

  console.log('\n8) Выход из матча');
  key('Escape');
  await sleep(150);
  click($('[data-act="leave"]'));
  await sleep(200);
  check(!document.getElementById('ui')!.classList.contains('hidden'), 'возврат в меню после выхода');
  check(text().includes('ПИК-ПИК'), 'меню снова показано');
  check(g.__pikpik.profile().games === gamesBefore, 'рейтинг не изменился после выхода');

  await sleep(300);
  console.log('\nОшибки времени выполнения:', errors.length);
  for (const e of errors.slice(0, 12)) console.error('   ', e.split('\n').slice(0, 5).join('\n    '));
  if (errors.length) failures++;

  console.log(failures === 0 ? '\n✅ UI-ПРОГОН ПРОЙДЕН' : `\n❌ ПРОВАЛЕНО: ${failures}`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error('КРИТИЧЕСКАЯ ОШИБКА:', e);
  for (const er of errors.slice(0, 8)) console.error('   ', er.split('\n').slice(0, 6).join('\n    '));
  process.exit(1);
});
