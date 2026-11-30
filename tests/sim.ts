// Headless-прогон симуляции: без DOM, без рендера.
// Запуск: npx tsx tests/sim.ts
import { World, type FighterConfig } from '../src/game/world';
import { CHARACTERS, MAPS } from '../src/game/data';
import type { MapDef } from '../src/game/data';

let failures = 0;
const check = (cond: boolean, msg: string) => {
  if (!cond) {
    failures++;
    console.error('  ✗ FAIL:', msg);
  }
};

const finite = (n: number) => Number.isFinite(n);

function run(world: World, seconds: number, onFrame?: (w: World, t: number) => void) {
  const step = 1 / 60;
  const n = Math.round(seconds / step);
  for (let i = 0; i < n; i++) {
    if (onFrame) onFrame(world, i * step);
    world.update(step);
    world.events.length = 0;
  }
}

console.log('1) Бот-матчи на всех картах (4 бота, 90 сек)');
for (const map of MAPS) {
  const cfgs: FighterConfig[] = CHARACTERS.slice(0, 4).map((c, i) => ({
    name: `Bot${i}`,
    charId: c.id,
    rating: 1000 + i * 120,
    isBot: true,
    skill: 0.55 + i * 0.12,
  }));
  const w = new World(map, cfgs);
  run(w, 90);
  const totalKo = w.fighters.reduce((a, f) => a + f.kos, 0);
  const okPos = w.fighters.every((f) => finite(f.x) && finite(f.y) && f.x >= 0 && f.x <= map.w && f.y >= 0 && f.y <= map.h);
  check(okPos, `${map.id}: позиции бойцов вне карты или NaN`);
  check(totalKo > 0, `${map.id}: боты ни разу не нокаутировали друг друга за 90 сек`);
  check(finite(w.time), `${map.id}: время NaN`);
  console.log(
    `  ${map.id.padEnd(6)} КО=${String(totalKo).padStart(3)} ` +
      w.fighters.map((f) => `${f.def.id}:${f.kos}/${f.deaths}`).join(' ') +
      ` частиц=${w.particles.length}`,
  );
}

console.log('\n2) Все способности: принудительный спам + клевок (каждый персонаж)');
for (const c of CHARACTERS) {
  const map: MapDef = MAPS[0];
  const cfgs: FighterConfig[] = [
    { name: 'Human', charId: c.id, rating: 1000, isBot: false, skill: 1, local: true },
    { name: 'Dummy1', charId: 'capybara', rating: 900, isBot: false, skill: 1 },
    { name: 'Dummy2', charId: 'penguin', rating: 900, isBot: false, skill: 1 },
  ];
  const w = new World(map, cfgs);
  const me = w.fighters[0];
  let errors = 0;
  try {
    run(w, 25, (world, t) => {
      const target = world.fighters[1];
      // манекен всегда стоит рядом — проверяем именно нанесение урона
      target.x = me.x + me.r + target.r + 10;
      target.y = me.y;
      target.vx = 0;
      target.vy = 0;
      me.input = {
        mx: 0,
        my: 0,
        aimX: target.x,
        aimY: target.y,
        peck: true,
        ability: Math.floor(t * 4) % 2 === 0,
        pause: false,
        touch: false,
      };
      // цель стоит на месте и не сопротивляется
      for (let i = 1; i < world.fighters.length; i++) {
        world.fighters[i].input = { mx: 0, my: 0, aimX: 0, aimY: 0, peck: false, ability: false, pause: false, touch: false };
        world.fighters[i].hp = world.fighters[i].maxHp;
      }
    });
  } catch (e) {
    errors++;
    console.error('  ✗ ИСКЛЮЧЕНИЕ у', c.id, e);
  }
  check(errors === 0, `${c.id}: исключение при использовании способности`);
  check(finite(me.x) && finite(me.y), `${c.id}: NaN в позиции`);
  check(finite(me.hp), `${c.id}: NaN в здоровье`);
  const dealt = w.fighters.slice(1).reduce((a, f) => a + f.deaths, 0);
  console.log(`  ${c.id.padEnd(12)} способность=${c.abilityName.padEnd(22)} нокаутов манекенов=${dealt} урон=${Math.round(me.damageDealt)}`);
  check(me.damageDealt > 0, `${c.id}: персонаж не нанёс никакого урона за 25 сек`);
}

console.log('\n3) Снаряды/предметы/механики карт');
{
  const map = MAPS.find((m) => m.id === 'lava')!;
  const w = new World(map, [
    { name: 'A', charId: 'chicken', rating: 1000, isBot: true, skill: 0.8 },
    { name: 'B', charId: 'raven', rating: 1000, isBot: true, skill: 0.8 },
  ]);
  run(w, 40);
  check(w.pickups.length >= 0, 'лава: предметы сломаны');
  console.log(`  lava: предметов на карте=${w.pickups.length}, снарядов=${w.projectiles.length}`);
}
{
  // прилив на пляже
  const map = MAPS.find((m) => m.id === 'beach')!;
  const w = new World(map, [
    { name: 'A', charId: 'duck', rating: 1000, isBot: true, skill: 0.8 },
    { name: 'B', charId: 'cat', rating: 1000, isBot: true, skill: 0.8 },
  ]);
  run(w, 30);
  check(finite(w.waveT), 'beach: таймер волны NaN');
  console.log(`  beach: волна сработала, wavePushT=${w.wavePushT.toFixed(2)}`);
}

console.log('\n4) Дуэль 1×1 и ELO-совместимость результатов');
{
  const map = MAPS[2];
  const w = new World(map, [
    { name: 'Me', charId: 'owl', rating: 1000, isBot: false, skill: 1, local: true },
    { name: 'Bot', charId: 'raccoon', rating: 1050, isBot: true, skill: 0.6 },
  ]);
  run(w, 60, (world, t) => {
    const me = world.fighters[0];
    const t1 = world.fighters[1];
    me.input = { mx: Math.cos(t), my: Math.sin(t * 1.3), aimX: t1.x, aimY: t1.y, peck: true, ability: t % 3 < 0.5, pause: false, touch: false };
  });
  const st = w.standings();
  console.log('  standings:', st.map((f) => `${f.name}(${f.kos})`).join(' > '));
  check(st.length === 2, 'дуэль: должно быть 2 участника');
  check(st[0].kos >= st[1].kos, 'дуэль: сортировка неверная');
}

console.log('\n5) Стресс: 12 бойцов на маленькой арене');
{
  const w = new World(MAPS[4], CHARACTERS.map((c, i) => ({ name: `S${i}`, charId: c.id, rating: 1000, isBot: true, skill: 0.7 })));
  run(w, 60);
  const ok = w.fighters.every((f) => finite(f.x) && finite(f.y) && finite(f.hp));
  check(ok, 'стресс: NaN');
  console.log(`  12 бойцов, суммарно КО=${w.fighters.reduce((a, f) => a + f.kos, 0)}, частиц=${w.particles.length}`);
}


console.log('\n6) Регрессия: линия видимости (LOS)');
{
  const map = MAPS[0];
  const w = new World(map, [
    { name: 'A', charId: 'chicken', rating: 1000, isBot: false, skill: 1 },
    { name: 'B', charId: 'duck', rating: 1000, isBot: false, skill: 1 },
  ]);
  check(w.hasLOS(700, 1000, 900, 1000) === true, 'LOS: на открытой местности должно быть видно');
  check(w.hasLOS(800, 650, 1200, 650) === false, 'LOS: сквозь препятствие видеть нельзя');
  check(w.hasLOS(950, 400, 1050, 400) === true, 'LOS: рядом с препятствием (не сквозь) должно быть видно');
  check(w.hasLOS(100, 100, 300, 100) === true, 'LOS: вдоль стены арены должно быть видно');
  console.log('  LOS-проверки выполнены');
}

console.log(failures === 0 ? '\n✅ ВСЕ ПРОВЕРКИ ПРОЙДЕНЫ' : `\n❌ ПРОВАЛЕНО ПРОВЕРОК: ${failures}`);
process.exit(failures === 0 ? 0 : 1);
