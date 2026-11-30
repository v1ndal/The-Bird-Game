// Визуальный снимок игры: рендерит реальные кадры в PNG через @napi-rs/canvas.
// Запуск: npx esbuild tests/snap.ts --bundle --format=esm --platform=node --external:@napi-rs/canvas --outfile=.cache/snap.mjs && node .cache/snap.mjs
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { writeFileSync, mkdirSync } from 'node:fs';

const g = globalThis as unknown as Record<string, unknown>;
g.window = { innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1 };
g.document = { createElement: () => createCanvas(4, 4) };
for (const [path, name] of [
  ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 'Rubik'],
  ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 'Russo One'],
]) {
  try {
    GlobalFonts.registerFromPath(path, name);
  } catch {
    /* нет шрифта — будет системный фолбэк */
  }
}

const { World } = await import('../src/game/world');
const { Renderer, drawCreature, drawMapPreview } = await import('../src/game/render');
const { MAPS, CHARACTERS } = await import('../src/game/data');
const { TAU } = await import('../src/game/core');

mkdirSync('.cache', { recursive: true });

function gameplayShot(mapId: string, out: string, seconds = 11) {
  const map = MAPS.find((m) => m.id === mapId)!;
  const w = new World(map, [
    { name: 'Вы', charId: 'chicken', rating: 1000, isBot: false, skill: 1, local: true },
    { name: 'Ворон', charId: 'raven', rating: 1000, isBot: true, skill: 0.8 },
    { name: 'Пингвин', charId: 'penguin', rating: 1000, isBot: true, skill: 0.8 },
    { name: 'Енот', charId: 'raccoon', rating: 1000, isBot: true, skill: 0.8 },
  ]);
  // немного «поиграем» — пусть боты разбегутся и подерутся
  for (let i = 0; i < 60 * seconds; i++) {
    const t = i / 60;
    const me = w.fighters[0];
    const tgt = w.fighters[1];
    me.input = { mx: Math.cos(t * 0.6), my: Math.sin(t * 0.8), aimX: tgt.x, aimY: tgt.y, peck: true, ability: i % 240 === 0, pause: false, touch: false };
    w.update(1 / 60);
    w.events.length = 0;
  }
  const cv = createCanvas(1280, 720);
  const r = new Renderer(cv as unknown as HTMLCanvasElement);
  r.w = 1280;
  r.h = 720;
  r.updateCamera(w, 0.016, w.local!.x + 60, w.local!.y - 40);
  r.draw(w, 0.016, { x: 900, y: 320 });
  writeFileSync(out, cv.toBuffer('image/png'));
  console.log('кадр сохранён:', out);
}

function charLineup(out: string) {
  const cols = 6;
  const cell = 190;
  const rows = Math.ceil(CHARACTERS.length / cols);
  const cv = createCanvas(cols * cell, rows * cell);
  const c = cv.getContext('2d');
  const grad = c.createLinearGradient(0, 0, 0, cv.height);
  grad.addColorStop(0, '#141d38');
  grad.addColorStop(1, '#0a0f21');
  c.fillStyle = grad;
  c.fillRect(0, 0, cv.width, cv.height);
  CHARACTERS.forEach((def, i) => {
    const x = (i % cols) * cell + cell / 2;
    const y = Math.floor(i / cols) * cell + cell / 2 - 12;
    c.fillStyle = 'rgba(255,255,255,0.05)';
    c.beginPath();
    c.arc(x, y + 12, 66, 0, TAU);
    c.fill();
    drawCreature(c, def, { x, y, facing: -0.25, wing: i * 1.3, scale: 1.5, attack: i % 3 === 0 ? 0.7 : 0 });
    c.fillStyle = '#fff';
    c.font = '700 16px Rubik, sans-serif';
    c.textAlign = 'center';
    c.fillText(def.name, x, y + 78);
    c.fillStyle = '#ffc53d';
    c.font = '400 12px Rubik, sans-serif';
    c.fillText(def.abilityName, x, y + 96);
  });
  writeFileSync(out, cv.toBuffer('image/png'));
  console.log('ростер сохранён:', out);
}

function mapShots(out: string) {
  const w = 400;
  const h = Math.round((w * 1300) / 2000);
  const cv = createCanvas(w * MAPS.length, h + 34);
  const c = cv.getContext('2d');
  c.fillStyle = '#0a0f21';
  c.fillRect(0, 0, cv.width, cv.height);
  MAPS.forEach((m, i) => {
    const tmp = createCanvas(4, 4);
    drawMapPreview(tmp as unknown as HTMLCanvasElement, m, w, h);
    c.drawImage(tmp, i * w, 0, w, h);
    c.fillStyle = '#fff';
    c.font = '700 18px Rubik, sans-serif';
    c.textAlign = 'center';
    c.fillText(`${m.name} · ${m.mechanicName}`, i * w + w / 2, h + 24);
  });
  writeFileSync(out, cv.toBuffer('image/png'));
  console.log('карты сохранены:', out);
}

gameplayShot('farm', '.cache/snap-farm.png');
gameplayShot('lava', '.cache/snap-lava.png');
gameplayShot('ice', '.cache/snap-ice.png');
charLineup('.cache/snap-chars.png');
mapShots('.cache/snap-maps.png');
console.log('готово');
