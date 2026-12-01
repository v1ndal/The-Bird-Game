// ─────────────────────────────────────────────────────────────
//  ПИК-ПИК 3D: сцена — окружение по биому, освещение, камера,
//  пресеты качества. Без игровой логики.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import type { Biome, MapDef } from './data';
import type { Layout } from './layout';
import { buildObstacle, buildCore, buildFountainRing, buildTower } from './models';
import { lanePoint } from './layout';
import { RNG, mixHex } from './core';

export type Quality = 'low' | 'medium' | 'high';

export interface QualityPreset {
  pixelRatio: number;
  shadows: boolean;
  shadowMapSize: number;
  fog: boolean;
  decorDensity: number;
  toneMapping: THREE.ToneMapping;
}

export const QUALITY_PRESETS: Record<Quality, QualityPreset> = {
  low: { pixelRatio: 0.65, shadows: false, shadowMapSize: 512, fog: false, decorDensity: 0.4, toneMapping: THREE.NoToneMapping },
  medium: { pixelRatio: 1, shadows: true, shadowMapSize: 1024, fog: true, decorDensity: 0.7, toneMapping: THREE.ACESFilmicToneMapping },
  high: { pixelRatio: 1.5, shadows: true, shadowMapSize: 2048, fog: true, decorDensity: 1.0, toneMapping: THREE.ACESFilmicToneMapping },
};

export interface SceneRig {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  sun: THREE.DirectionalLight;
  ground: THREE.Mesh;
  decorGroup: THREE.Group;
  towerMeshes: THREE.Group[];
  coreMeshes: THREE.Group[];
  fountainRings: THREE.Mesh[];
  quality: QualityPreset;
  dispose(): void;
  resize(): void;
}

export function createScene(map: MapDef, layout: Layout, canvas: HTMLCanvasElement, quality: Quality): SceneRig {
  const preset = QUALITY_PRESETS[quality];
  const biome = map.biome;
  const rng = new RNG(map.seed * 7 + 1);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality !== 'low', powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(preset.pixelRatio, window.devicePixelRatio * 0.75 + 0.25));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.shadowMap.enabled = preset.shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = preset.toneMapping;
  renderer.toneMappingExposure = biome.night ? 1.4 : 1.0;

  const scene = new THREE.Scene();
  // небо: градиент через туман + фон
  scene.background = new THREE.Color(biome.night ? mixHex(biome.sky, '#0a0a1a', 0.6) : biome.sky);
  if (preset.fog) {
    scene.fog = new THREE.Fog(biome.fog, map.size * 0.6, map.size * 1.6);
  }

  // освещение
  const ambient = new THREE.AmbientLight(biome.night ? '#3a4a6a' : '#ffffff', biome.ambient);
  scene.add(ambient);
  const hemi = new THREE.HemisphereLight(biome.sky, biome.ground2, biome.night ? 0.3 : 0.45);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(biome.sun, biome.sunIntensity);
  sun.position.set(map.size * 0.5, map.size * 0.9, map.size * 0.3);
  if (preset.shadows) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
    sun.shadow.camera.left = -map.size;
    sun.shadow.camera.right = map.size;
    sun.shadow.camera.top = map.size;
    sun.shadow.camera.bottom = -map.size;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = map.size * 2.5;
    sun.shadow.bias = -0.0005;
  }
  scene.add(sun);
  scene.add(sun.target);

  if (biome.night) {
    // луна
    const moon = new THREE.Mesh(new THREE.SphereGeometry(4, 12, 8), new THREE.MeshBasicMaterial({ color: '#e8e8f0' }));
    moon.position.set(-map.size * 0.6, map.size * 0.7, -map.size * 0.4);
    scene.add(moon);
    // звёзды
    const starGeo = new THREE.BufferGeometry();
    const starPos: number[] = [];
    for (let i = 0; i < 200; i++) {
      const a = rng.range(0, Math.PI * 2);
      const r = rng.range(map.size * 0.8, map.size * 1.5);
      starPos.push(Math.cos(a) * r, rng.range(map.size * 0.5, map.size * 1.2), Math.sin(a) * r);
    }
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
    scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: '#ffffff', size: 0.8, sizeAttenuation: true })));
  }

  // земля: большое плоское поле с цветом биома
  const S = layout.S;
  const groundGeo = new THREE.PlaneGeometry(S * 2.4, S * 2.4, 1, 1);
  const groundMat = new THREE.MeshStandardMaterial({ color: biome.ground, roughness: 0.95, metalness: 0 });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // лоскуты земли второго цвета (текстурная пестрота)
  const patchMat = new THREE.MeshStandardMaterial({ color: biome.ground2, roughness: 0.95 });
  for (let i = 0; i < 40; i++) {
    const px = rng.range(-S, S);
    const pz = rng.range(-S, S);
    const pr = rng.range(2, 6);
    const patch = new THREE.Mesh(new THREE.CircleGeometry(pr, 8), patchMat);
    patch.rotation.x = -Math.PI / 2;
    patch.position.set(px, 0.02, pz);
    patch.receiveShadow = true;
    scene.add(patch);
  }

  // дорожки линий
  const pathMat = new THREE.MeshStandardMaterial({ color: biome.path, roughness: 0.9 });
  for (const lane of layout.lanes) {
    const pts = lane.pts.map((p) => new THREE.Vector3(p.x, 0.03, p.z));
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 60, 2.2, 6, false), pathMat);
    tube.receiveShadow = true;
    scene.add(tube);
  }

  // зоны
  const zoneMats: Record<string, THREE.MeshStandardMaterial> = {};
  for (const z of layout.zones) {
    const col = biome.zoneColor;
    const key = z.kind;
    if (!zoneMats[key]) {
      const zm = new THREE.MeshStandardMaterial({
        color: col,
        roughness: 0.6,
        transparent: true,
        opacity: 0.5,
        emissive: col,
        emissiveIntensity: 0.2,
      });
      if (z.kind === 'lava' || z.kind === 'electric' || z.kind === 'poison') zm.emissiveIntensity = 0.4;
      zoneMats[key] = zm;
    }
    const disc = new THREE.Mesh(new THREE.CircleGeometry(z.r, 24), zoneMats[key]);
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(z.x, 0.05, z.z);
    scene.add(disc);
  }
  if (layout.wholeMapZone === 'ice') {
    const ice = new THREE.Mesh(new THREE.PlaneGeometry(S * 2, S * 2), new THREE.MeshStandardMaterial({ color: biome.zoneColor, roughness: 0.15, metalness: 0.3, transparent: true, opacity: 0.85 }));
    ice.rotation.x = -Math.PI / 2;
    ice.position.y = 0.04;
    ice.receiveShadow = true;
    scene.add(ice);
  }

  // декор: препятствия (инстанс-группы для производительности)
  const decorGroup = new THREE.Group();
  const count = Math.floor(layout.obstacles.length * preset.decorDensity);
  for (let i = 0; i < count; i++) {
    const o = layout.obstacles[i];
    const mesh = buildObstacle(o.kind, biome.obstacleColor, biome.obstacleColor2);
    mesh.position.set(o.x, 0, o.z);
    mesh.rotation.y = rng.range(0, Math.PI * 2);
    mesh.scale.setScalar(rng.range(0.85, 1.15));
    decorGroup.add(mesh);
  }
  scene.add(decorGroup);

  // дополнительные декорации из decor[]
  for (const dk of biome.decor) {
    if (dk === biome.obstacle) continue;
    const extra = Math.floor(15 * preset.decorDensity);
    for (let i = 0; i < extra; i++) {
      const x = rng.range(-S + 4, S - 4);
      const z = rng.range(-S + 4, S - 4);
      // не ставить на линиях/структурах
      let near = false;
      for (const lane of layout.lanes) {
        if (lanePointDistance(lane, x, z) < 3) { near = true; break; }
      }
      if (near) continue;
      const mesh = buildObstacle(dk, biome.obstacleColor, biome.obstacleColor2);
      mesh.position.set(x, 0, z);
      mesh.rotation.y = rng.range(0, Math.PI * 2);
      mesh.scale.setScalar(rng.range(0.7, 1.1));
      decorGroup.add(mesh);
    }
  }

  // башни и ядра
  const towerMeshes: THREE.Group[] = [];
  const coreMeshes: THREE.Group[] = [];
  for (const s of layout.structures) {
    if (s.kind === 'core') {
      const m = buildCore(s.team as 0 | 1);
      m.position.set(s.x, 0, s.z);
      scene.add(m);
      coreMeshes.push(m);
    } else {
      const m = buildTower(s.team as 0 | 1);
      m.position.set(s.x, 0, s.z);
      scene.add(m);
      towerMeshes.push(m);
    }
  }

  // кольца фонтанов
  const fountainRings: THREE.Mesh[] = [];
  for (const f of layout.fountains) {
    const ring = buildFountainRing((layout.fountains.indexOf(f) === 0 ? 0 : 1) as 0 | 1);
    ring.position.set(f.x, 0.1, f.z);
    scene.add(ring);
    fountainRings.push(ring);
  }

  // камера: обзорная, вид сверху-сбоку
  const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, map.size * 3);
  camera.position.set(0, map.size * 0.7, map.size * 0.55);
  camera.lookAt(0, 0, 0);

  const rig: SceneRig = {
    scene,
    camera,
    renderer,
    sun,
    ground,
    decorGroup,
    towerMeshes,
    coreMeshes,
    fountainRings,
    quality: preset,
    dispose() {
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry?.dispose();
          if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
          else o.material?.dispose();
        }
      });
      renderer.dispose();
    },
    resize() {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight, false);
    },
  };
  return rig;
}

function lanePointDistance(lane: { pts: { x: number; z: number }[] }, x: number, z: number): number {
  let min = Infinity;
  const pts = lane.pts;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2));
    const cx = a.x + dx * t;
    const cz = a.z + dz * t;
    const d = Math.hypot(x - cx, z - cz);
    if (d < min) min = d;
  }
  return min;
}

// ── камера: фикс-вид сверху-сзади, следует за игроком ─────────
export class OrbitCam {
  target = new THREE.Vector3(0, 1, 0);
  // фиксированный угол: круто сверху, как в MOBA
  pitch = 1.32; // ~76° — почти вертикально, но видно вперед
  dist = 16;
  minDist = 9;
  maxDist = 26;
  sensitivity = 1;
  constructor(private camera: THREE.PerspectiveCamera) {}
  setSensitivity(s: number) { this.sensitivity = s; }
  follow(x: number, z: number, y = 1) {
    this.target.set(x, y, z);
  }
  // мышь больше не вращает камеру — вид зафиксирован сверху
  drag(_dx: number, _dz: number) { /* no-op */ }
  zoom(d: number) {
    this.dist = Math.max(this.minDist, Math.min(this.maxDist, this.dist + d));
  }
  apply() {
    // камера ровно над игроком, чуть смещена назад по Z для глубины
    const x = this.target.x;
    const y = this.target.y + Math.sin(this.pitch) * this.dist;
    const z = this.target.z + Math.cos(this.pitch) * this.dist;
    this.camera.position.set(x, y, z);
    this.camera.lookAt(this.target.x, this.target.y, this.target.z - 2);
  }
  worldFromScreen(ndcX: number, ndcY: number, groundY: number, mapSize: number): { x: number; z: number } {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    const dy = ray.ray.direction.y;
    if (Math.abs(dy) < 1e-4) return { x: this.target.x, z: this.target.z };
    const t = (groundY - ray.ray.origin.y) / dy;
    const x = ray.ray.origin.x + ray.ray.direction.x * t;
    const z = ray.ray.origin.z + ray.ray.direction.z * t;
    return { x: Math.max(-mapSize, Math.min(mapSize, x)), z: Math.max(-mapSize, Math.min(mapSize, z)) };
  }
}

export { lanePoint };
