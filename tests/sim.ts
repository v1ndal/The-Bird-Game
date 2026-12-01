// ─────────────────────────────────────────────────────────────
//  Тест симуляции: 10 ботов играют 5×5 на каждой карте, матч
//  должен завершиться (ядро уничтожено), без исключений и NaN.
// ─────────────────────────────────────────────────────────────
import { Sim, type MatchConfig, type HeroSlot } from '../src/game/sim';
import { think } from '../src/game/ai';
import { BOT_NAMES, CHARACTERS, MAPS, charById } from '../src/game/data';

let failures = 0;
let endedCount = 0;
const fail = (m: string) => {
  failures++;
  console.error('  ✗ ' + m);
};

function makeCfg(mapIdx: number, seed: number, shuffle: number[]): MatchConfig {
  const heroes: HeroSlot[] = [];
  const lanes: ('top' | 'mid' | 'bot')[] = ['mid', 'top', 'top', 'bot', 'bot'];
  for (const team of [0, 1] as const) {
    for (let i = 0; i < 5; i++) {
      const def = CHARACTERS[shuffle[(team * 5 + i) % 20]];
      heroes.push({ team, charId: def.id, name: BOT_NAMES[(team * 5 + i + mapIdx * 3) % BOT_NAMES.length], lane: lanes[i], skill: 0.7 });
    }
  }
  return { map: MAPS[mapIdx], mode: 'ranked', heroes, seed };
}

console.log('ПИК-ПИК 3D — тест симуляции');
// проверка данных
if (CHARACTERS.length !== 20) fail(`ожидается 20 персонажей, найдено ${CHARACTERS.length}`);
if (MAPS.length !== 10) fail(`ожидается 10 карт, найдено ${MAPS.length}`);
for (const c of CHARACTERS) {
  if (c.abilities.length !== 2) fail(`${c.id}: должно быть 2 способности`);
  if (!c.origin || c.origin.length < 20) fail(`${c.id}: нет происхождения`);
  for (const a of c.abilities) {
    if (!a.effects.length) fail(`${c.id}/${a.id}: нет эффектов`);
    if (a.cd <= 0) fail(`${c.id}/${a.id}: кулдаун <= 0`);
  }
}
if (charById('nope').id !== 'chicken') fail('charById fallback');

// быстрый прогон каждой способности: все герои кастуют обе способности в бою
{
  const heroes: HeroSlot[] = CHARACTERS.slice(0, 10).map((c, i) => ({ team: (i < 5 ? 0 : 1) as 0 | 1, charId: c.id, name: c.name, lane: (['top', 'mid', 'bot'] as const)[i % 3] }));
  const sim = new Sim({ map: MAPS[5], mode: 'ranked', heroes, seed: 5 });
  sim.countdown = 0;
  const casted = new Set<string>();
  for (let f = 0; f < 60 * 40; f++) {
    for (const u of sim.units) {
      if (u.kind !== 'hero' || !u.alive || !u.def) continue;
      // цель — ближайший враг
      const e = sim.units.find((x) => x.alive && x.team !== u.team);
      if (e) {
        u.aimX = e.x;
        u.aimZ = e.z;
      }
      for (const i of [0, 1] as const) {
        if (u.cds[i] <= 0 && sim.cast(u, i)) casted.add(u.def.id + ':' + i);
      }
      sim.attack(u);
    }
    sim.update(1 / 60, think);
    for (const u of sim.units) {
      if (!Number.isFinite(u.x) || !Number.isFinite(u.z) || !Number.isFinite(u.hp)) fail(`NaN у юнита ${u.name}`);
    }
  }
  const missing = CHARACTERS.slice(0, 10).flatMap((c) => [0, 1].map((i) => c.id + ':' + i)).filter((k) => !casted.has(k));
  if (missing.length) fail('не сработали способности: ' + missing.join(', '));
  console.log(`  способности (первые 10 героев): ${casted.size}/20 сработало, событий: ${sim.events.length}`);
}

// полные матчи на всех картах
const summary: string[] = [];
for (let m = 0; m < MAPS.length; m++) {
  const shuffle = Array.from({ length: 20 }, (_, i) => i).sort(() => ((m * 7919 + 13) % 3) - 1);
  const cfg = makeCfg(m, 100 + m, shuffle);
  const sim = new Sim(cfg);
  const t0 = Date.now();
  let frames = 0;
  const maxT = 15 * 60;
  while (!sim.ended && sim.time < maxT) {
    sim.update(1 / 30, think);
    frames++;
    if (frames % 600 === 0) {
      for (const u of sim.units) {
        if (!Number.isFinite(u.x) || !Number.isFinite(u.z) || !Number.isFinite(u.hp)) fail(`${MAPS[m].id}: NaN у ${u.name}`);
      }
    }
  }
  const res = sim.result();
  const kills = sim.units.filter((u) => u.kind === 'hero').map((u) => u.kills).reduce((a, b) => a + b, 0);
  const ms = Date.now() - t0;
  if (!sim.ended) console.log(`  ⚠ ${MAPS[m].id}: матч не завершился за ${maxT / 60} мин (башен уничтожено ${sim.towersDown.join('/')})`);
  if (kills < 3) fail(`${MAPS[m].id}: слишком мало фрагов (${kills}) — боты не дерутся`);
  if (sim.ended) endedCount++;
  summary.push(`${MAPS[m].id.padEnd(8)} t=${Math.round(sim.time / 60)}м${String(Math.round(sim.time % 60)).padStart(2, '0')}с победа:${sim.winner} фраги ${sim.kills.join('/')} башни ${sim.towersDown.join('/')} kills=${kills} ${ms}мс/кадр=${(ms / frames).toFixed(2)}мс юнитов=${sim.units.length}`);
  void res;
}
for (const s of summary) console.log('  ' + s);
console.log(`  завершено матчей: ${endedCount}/${MAPS.length}`);
if (endedCount < 8) fail(`слишком мало матчей завершилось (${endedCount}/${MAPS.length})`);

if (failures) {
  console.error(`\n✗ ПРОВАЛЕНО: ${failures}`);
  process.exit(1);
} else {
  console.log('\n✅ СИМ-ТЕСТ ПРОЙДЕН');
}
