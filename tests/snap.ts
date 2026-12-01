// ─────────────────────────────────────────────────────────────
//  Тест 3D-снапшот: рендер сцены с персонажами через SVGRenderer
//  → растеризация в PNG через @napi-rs/canvas. Без WebGL/DOM-браузера.
// ─────────────────────────────────────────────────────────────
import { JSDOM } from 'jsdom';

// 1. Настраиваем DOM (SVGRenderer использует document.createElementNS)
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost' });
const { window } = dom;
(globalThis as unknown as Record<string, unknown>).window = window;
(globalThis as unknown as Record<string, unknown>).document = window.document;
(globalThis as unknown as Record<string, unknown>).self = window;
Object.defineProperty(globalThis, 'navigator', { value: window.navigator, configurable: true, writable: true });
(globalThis as unknown as Record<string, unknown>).XMLSerializer = window.XMLSerializer;

// 2. Импортируем three и рендерер
import * as THREE from 'three';
import { SVGRenderer } from 'three/examples/jsm/renderers/SVGRenderer.js';
import { buildCharacter } from '../src/game/models';
import { buildObstacle, buildTower, buildCore } from '../src/game/models';
import { CHARACTERS, MAPS } from '../src/game/data';
import { buildLayout } from '../src/game/layout';
import { loadImage, createCanvas } from '@napi-rs/canvas';
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const OUT = resolve('.cache');
mkdirSync(OUT, { recursive: true });

let failures = 0;
const fail = (m: string) => { failures++; console.error('  ✗ ' + m); };

// ── Сцена-витрина: все 20 персонажей в ряд ───────────────────
function renderShowcase(): string {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#1a2238');

  const camera = new THREE.PerspectiveCamera(45, 2, 0.1, 200);
  camera.position.set(0, 12, 28);
  camera.lookAt(0, 1, 0);

  // свет
  scene.add(new THREE.AmbientLight('#ffffff', 1.0));
  const sun = new THREE.DirectionalLight('#fff2d0', 1.5);
  sun.position.set(10, 20, 10);
  scene.add(sun);
  const hemi = new THREE.HemisphereLight('#7fbde6', '#3a2a1a', 0.6);
  scene.add(hemi);

  // земля
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(40, 32),
    new THREE.MeshStandardMaterial({ color: '#4a7a3a', roughness: 0.95 }),
  );
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  // 20 персонажей в два ряда
  for (let i = 0; i < CHARACTERS.length; i++) {
    const def = CHARACTERS[i];
    const m = buildCharacter(def);
    const col = i % 10;
    const row = Math.floor(i / 10);
    m.root.position.set((col - 4.5) * 4, 0, (row - 0.5) * -6);
    m.root.rotation.y = Math.PI / 2;
    scene.add(m.root);
  }

  // пара препятствий
  const obs = buildObstacle('tree', '#3a6a35', '#4a7a40');
  obs.position.set(-22, 0, -6);
  scene.add(obs);
  const rock = buildObstacle('rock', '#888888', '#aaaaaa');
  rock.position.set(22, 0, -6);
  scene.add(rock);

  // башня и ядро
  const tw = buildTower(0);
  tw.position.set(-24, 0, 4);
  scene.add(tw);
  const core = buildCore(1);
  core.position.set(24, 0, 4);
  scene.add(core);

  const svgRenderer = new SVGRenderer();
  svgRenderer.setSize(800, 400);
  svgRenderer.clear();
  svgRenderer.render(scene, camera);

  const svg = svgRenderer.domElement.outerHTML;
  return svg;
}

// ── Сцена сверху: вид как в игре (проверка глаз) ─────────────
function renderTopDown(): string {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#2a3554');

  // камера как в игре: круто сверху (~76°)
  const camera = new THREE.PerspectiveCamera(55, 1.5, 0.1, 200);
  camera.position.set(0, 15, 4);
  camera.lookAt(0, 0, -2);

  scene.add(new THREE.AmbientLight('#ffffff', 1.1));
  const sun = new THREE.DirectionalLight('#fff2d0', 1.8);
  sun.position.set(8, 20, 8);
  scene.add(sun);
  scene.add(new THREE.HemisphereLight('#7fbde6', '#3a2a1a', 0.7));

  const ground = new THREE.Mesh(new THREE.CircleGeometry(20, 32), new THREE.MeshStandardMaterial({ color: '#4a7a3a', roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  // 6 персонажей в ряд, лицом на север
  const picks = ['chicken', 'owl', 'parrot', 'cat', 'penguin', 'phoenix'];
  for (let i = 0; i < picks.length; i++) {
    const def = CHARACTERS.find((c) => c.id === picks[i])!;
    const m = buildCharacter(def);
    m.root.position.set((i - 2.5) * 4, 0, 0);
    m.root.rotation.y = -Math.PI / 2;
    scene.add(m.root);
  }

  const svgRenderer = new SVGRenderer();
  svgRenderer.setSize(600, 400);
  svgRenderer.clear();
  svgRenderer.render(scene, camera);
  return svgRenderer.domElement.outerHTML;
}

// ── Сцена карты: расстановка по layout ───────────────────────
function renderMap(idx: number): string {
  const map = MAPS[idx];
  const layout = buildLayout(map);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(map.biome.sky);

  const camera = new THREE.PerspectiveCamera(50, 1.5, 0.1, 300);
  camera.position.set(layout.S * 0.6, layout.S * 0.8, layout.S * 0.6);
  camera.lookAt(0, 0, 0);

  scene.add(new THREE.AmbientLight('#ffffff', map.biome.ambient));
  const sun = new THREE.DirectionalLight(map.biome.sun, map.biome.sunIntensity);
  sun.position.set(layout.S * 0.5, layout.S, layout.S * 0.3);
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(map.biome.sky, map.biome.ground2, 0.4));

  // земля
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(layout.S * 2.4, layout.S * 2.4),
    new THREE.MeshStandardMaterial({ color: map.biome.ground, roughness: 0.95 }),
  );
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  // дорожки
  for (const lane of layout.lanes) {
    const pts = lane.pts.map((p) => new THREE.Vector3(p.x, 0.03, p.z));
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 40, 1.8, 5, false),
      new THREE.MeshStandardMaterial({ color: map.biome.path }),
    );
    scene.add(tube);
  }

  // препятствия
  const n = Math.min(20, layout.obstacles.length);
  for (let i = 0; i < n; i++) {
    const o = layout.obstacles[i];
    const mesh = buildObstacle(o.kind, map.biome.obstacleColor, map.biome.obstacleColor2);
    mesh.position.set(o.x, 0, o.z);
    scene.add(mesh);
  }

  // башни и ядра
  for (const s of layout.structures) {
    const m = s.kind === 'core' ? buildCore(s.team as 0 | 1) : buildTower(s.team as 0 | 1);
    m.position.set(s.x, 0, s.z);
    scene.add(m);
  }

  // зоны
  for (const z of layout.zones) {
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(z.r, 16),
      new THREE.MeshBasicMaterial({ color: map.biome.zoneColor, transparent: true, opacity: 0.5 }),
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(z.x, 0.05, z.z);
    scene.add(disc);
  }

  // пара персонажей для масштаба
  const hero0 = buildCharacter(CHARACTERS[0]);
  hero0.root.position.set(layout.fountains[0].x, 0, layout.fountains[0].z);
  scene.add(hero0.root);
  const hero1 = buildCharacter(CHARACTERS[1]);
  hero1.root.position.set(layout.fountains[1].x, 0, layout.fountains[1].z);
  scene.add(hero1.root);

  const svgRenderer = new SVGRenderer();
  svgRenderer.setSize(600, 400);
  svgRenderer.clear();
  svgRenderer.render(scene, camera);

  return svgRenderer.domElement.outerHTML;
}

// ── Конвертация SVG → PNG ────────────────────────────────────
async function svgToPng(svg: string, w: number, h: number, outPath: string): Promise<void> {
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1a2238';
  ctx.fillRect(0, 0, w, h);
  // @napi-rs/canvas loadImage умеет читать SVG
  const img = await loadImage(Buffer.from(svg, 'utf-8'));
  ctx.drawImage(img, 0, 0, w, h);
  writeFileSync(outPath, canvas.toBuffer('image/png'));
}

async function main() {
  console.log('ПИК-ПИК 3D — тест 3D-снапшот');

  // проверяем, что все модели строятся без исключений
  for (const c of CHARACTERS) {
    try {
      const m = buildCharacter(c);
      if (!m.root.children.length) fail(`${c.id}: пустая модель`);
    } catch (e) {
      fail(`${c.id}: ошибка построения модели: ${(e as Error).message}`);
    }
  }

  // проверяем препятствия
  const kinds = ['tree', 'pine', 'palm', 'rock', 'crate', 'hay', 'crystal', 'cactus', 'pillar', 'mushroom', 'coral', 'neon', 'bone'] as const;
  for (const k of kinds) {
    try {
      const m = buildObstacle(k, '#aaaaaa', '#bbbbbb');
      if (!m.children.length) fail(`препятствие ${k}: пустое`);
    } catch (e) {
      fail(`препятствие ${k}: ${(e as Error).message}`);
    }
  }

  // башни/ядра
  try {
    const t = buildTower(0);
    const c = buildCore(1);
    if (!t.children.length || !c.children.length) fail('башня/ядро: пустое');
  } catch (e) {
    fail(`башня/ядро: ${(e as Error).message}`);
  }

  // рендер витрины
  console.log('  рендерю витрину персонажей…');
  const showcaseSvg = renderShowcase();
  if (!showcaseSvg || showcaseSvg.length < 100) fail('витрина: пустой SVG');
  await svgToPng(showcaseSvg, 800, 400, resolve(OUT, 'showcase.png'));
  console.log(`  ✓ showcase.png (${(showcaseSvg.length / 1024).toFixed(0)}КБ SVG)`);

  // рендер сверху (как в игре)
  console.log('  рендерю вид сверху…');
  const topSvg = renderTopDown();
  if (!topSvg || topSvg.length < 100) fail('вид сверху: пустой SVG');
  await svgToPng(topSvg, 600, 400, resolve(OUT, 'topdown.png'));
  console.log('  ✓ topdown.png');

  // рендер нескольких карт
  for (const idx of [0, 4, 6]) {
    console.log(`  рендерю карту ${MAPS[idx].id}…`);
    const mapSvg = renderMap(idx);
    if (!mapSvg || mapSvg.length < 100) fail(`${MAPS[idx].id}: пустой SVG`);
    await svgToPng(mapSvg, 600, 400, resolve(OUT, `map-${MAPS[idx].id}.png`));
    console.log(`  ✓ map-${MAPS[idx].id}.png`);
  }

  if (failures) {
    console.error(`\n✗ ПРОВАЛЕНО: ${failures}`);
    process.exit(1);
  } else {
    console.log('\n✅ 3D-СНАПШОТ ПРОЙДЕН');
  }
}

main().catch((e) => {
  console.error('Фатальная ошибка:', e);
  process.exit(1);
});
