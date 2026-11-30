// ─────────────────────────────────────────────────────────────
//  ПИК-ПИК 3D: рендер — связывает Sim с Three.js сценой.
//  Юниты, снаряды, зоны, эффекты, полоски HP, миникарта.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import type { Sim, Unit, Projectile, DynZone } from './sim';
import type { SceneRig } from './scene';
import { OrbitCam } from './scene';
import { buildCharacter, type CharModel } from './models';
import { CHARACTERS, charById } from './data';
import { drawLayoutSchematic } from './layout';
import { clamp, hexToRgb } from './core';

const TEAM_COLOR = [0x4fa3ff, 0xff5a5a];

function makeHpBar(): { group: THREE.Group; fg: THREE.Mesh; bg: THREE.Mesh } {
  const group = new THREE.Group();
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.16), new THREE.MeshBasicMaterial({ color: 0x222230 }));
  const fg = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.16), new THREE.MeshBasicMaterial({ color: 0x4fff6f }));
  fg.position.z = 0.01;
  group.add(bg);
  group.add(fg);
  return { group, fg, bg };
}

interface UnitView {
  unit: Unit;
  model?: CharModel;
  group: THREE.Group;
  hp: ReturnType<typeof makeHpBar>;
  ring?: THREE.Mesh;
  visible: boolean;
}

export class Renderer {
  rig: SceneRig;
  cam: OrbitCam;
  views = new Map<number, UnitView>();
  projectileMeshes = new Map<number, THREE.Mesh>();
  zoneMeshes: THREE.Mesh[] = [];
  effectGroup: THREE.Group;
  sim: Sim;
  mapSize: number;
  minimap: HTMLCanvasElement;
  mmCtx: CanvasRenderingContext2D;
  modelCache = new Map<string, CharModel>();

  constructor(rig: SceneRig, sim: Sim, minimap: HTMLCanvasElement) {
    this.rig = rig;
    this.sim = sim;
    this.mapSize = sim.layout.S;
    this.minimap = minimap;
    this.mmCtx = minimap.getContext('2d')!;
    this.cam = new OrbitCam(rig.camera);
    this.effectGroup = new THREE.Group();
    rig.scene.add(this.effectGroup);
    // пред-создаём модели для всех персонажей (клонируем)
    for (const def of CHARACTERS) {
      const m = buildCharacter(def);
      m.root.visible = false;
      rig.scene.add(m.root);
      this.modelCache.set(def.id, m);
    }
  }

  getOrCreateView(u: Unit): UnitView {
    let v = this.views.get(u.id);
    if (v) return v;
    const group = new THREE.Group();
    const hp = makeHpBar();
    group.add(hp.group);
    this.rig.scene.add(group);
    v = { unit: u, group, hp, visible: false };
    this.views.set(u.id, v);
    // для героев — кольцо под ногами
    if (u.kind === 'hero' || u.kind === 'dummy') {
      const ringGeo = new THREE.RingGeometry(u.stats.radius * 0.9, u.stats.radius * 1.3, 16);
      const ringMat = new THREE.MeshBasicMaterial({ color: u.isPlayer ? 0xffe066 : TEAM_COLOR[u.team], transparent: true, opacity: 0.5, side: THREE.DoubleSide });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      v.ring = ring;
      group.add(ring);
    }
    return v;
  }

  sync() {
    const sim = this.sim;
    const alive = new Set<number>();
    for (const u of sim.units) {
      alive.add(u.id);
      const v = this.getOrCreateView(u);
      v.unit = u;
      v.visible = true;
      // модель
      if (u.def) {
        const base = this.modelCache.get(u.def.id);
        if (base) {
          if (!v.model) v.model = base;
        }
      } else if (u.kind === 'minion' || u.kind === 'summon') {
        // простая модель миньона/призыва
      }
      const g = v.group;
      g.position.set(u.x, 0, u.z);
      g.visible = true;
      // модель
      if (v.model) {
        v.model.root.position.set(u.x, u.y, u.z);
        v.model.root.rotation.y = -u.facing + Math.PI / 2;
        v.model.root.visible = u.alive;
        if (u.kind === 'hero') {
          const s = u.def?.look.scale ?? 1;
          v.model.root.scale.setScalar(s);
        } else if (u.kind === 'minion') {
          v.model.root.scale.setScalar(0.55);
        } else if (u.kind === 'summon') {
          v.model.root.scale.setScalar(0.4);
        }
        // анимация покачивания
        v.model.bobT += 0.1;
        const moving = Math.hypot(u.mvx, u.mvz) > 0.5;
        const bob = moving ? Math.sin(v.model.bobT * 2) * 0.08 : 0;
        if (v.model.body) v.model.body.position.y = 0.4 * (u.def?.look.scale ?? 1) + bob;
        // взмах крыльев
        if (moving && v.model.leftWing) {
          v.model.leftWing.rotation.z = 0.3 + Math.sin(v.model.bobT * 2) * 0.2;
          v.model.rightWing.rotation.z = -0.3 - Math.sin(v.model.bobT * 2) * 0.2;
        }
        // затемнение при невидимости
        if (u.invisT > 0 && u.kind === 'hero') {
          v.model.root.traverse((o) => {
            if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) {
              o.material.transparent = true;
              o.material.opacity = 0.25;
            }
          });
        } else if (v.model.root.visible) {
          v.model.root.traverse((o) => {
            if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) {
              o.material.transparent = false;
              o.material.opacity = 1;
            }
          });
        }
        // подсветка каста
        if (u.castAnim > 0 && v.model.body) {
          const c = new THREE.Color(u.castColor);
          (v.model.body.material as THREE.MeshStandardMaterial).emissive.lerp(c, 0.3);
        }
      }
      // полоска HP
      if (u.alive) {
        v.hp.group.visible = u.kind === 'hero' || u.kind === 'dummy' || u.kind === 'minion';
        const yOff = (u.def ? 1.6 * (u.def.look.scale) : u.kind === 'minion' ? 1.2 : 1.0) + 0.6;
        v.hp.group.position.set(u.x, yOff, u.z);
        v.hp.group.lookAt(this.rig.camera.position);
        const frac = clamp(u.hp / u.maxHp, 0, 1);
        v.hp.fg.scale.x = Math.max(0.001, frac);
        v.hp.fg.position.x = -(1 - frac) * 0.7;
        const col = u.team === 0 ? 0x4fa3ff : 0xff5a5a;
        if (u.isPlayer) (v.hp.fg.material as THREE.MeshBasicMaterial).color.setHex(0xffe066);
        else (v.hp.fg.material as THREE.MeshBasicMaterial).color.setHex(col);
        // щит
        if (u.shield > 0) {
          (v.hp.bg.material as THREE.MeshBasicMaterial).color.setHex(0xaaaaff);
        } else {
          (v.hp.bg.material as THREE.MeshBasicMaterial).color.setHex(0x222230);
        }
      } else {
        v.hp.group.visible = false;
      }
      if (v.ring) {
        v.ring.visible = u.alive;
        const col = u.isPlayer ? 0xffe066 : u.team === 0 ? 0x4fa3ff : 0xff5a5a;
        (v.ring.material as THREE.MeshBasicMaterial).color.setHex(col);
        if (u.stunT > 0) (v.ring.material as THREE.MeshBasicMaterial).color.setHex(0xffee44);
      }
    }
    // скрыть мёртвые/удалённые
    for (const [id, v] of this.views) {
      if (!alive.has(id)) {
        v.group.visible = false;
        if (v.model) v.model.root.visible = false;
        v.hp.group.visible = false;
        v.visible = false;
      }
    }
    // снаряды
    this.syncProjectiles();
    // зоны
    this.syncZones();
    // башни: анимация
    for (let i = 0; i < this.rig.towerMeshes.length; i++) {
      const t = sim.towers[i];
      const m = this.rig.towerMeshes[i];
      if (t) {
        m.visible = t.alive;
        if (t.anim > 0) {
          m.position.y = Math.sin(t.anim * 20) * 0.15;
        } else {
          m.position.y = 0;
        }
      }
    }
    for (let i = 0; i < this.rig.coreMeshes.length; i++) {
      const m = this.rig.coreMeshes[i];
      m.rotation.y += 0.005;
      const core = sim.towers.find((t) => t.kind === 'core' && Math.abs(t.x - m.position.x) < 0.1);
      if (core && !core.alive) m.visible = false;
    }
    for (const ring of this.rig.fountainRings) ring.rotation.z += 0.01;
  }

  private syncProjectiles() {
    const sim = this.sim;
    const alive = new Set<number>();
    for (const p of sim.projectiles) {
      alive.add(p.id);
      let m = this.projectileMeshes.get(p.id);
      if (!m) {
        const geo = p.aoe > 0 ? new THREE.SphereGeometry(p.radius * 2, 8, 6) : new THREE.SphereGeometry(p.radius, 8, 6);
        const mMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(p.color) });
        m = new THREE.Mesh(geo, mMat);
        if (p.tower) {
          // след для башенных снарядов
          m.add(new THREE.Mesh(new THREE.SphereGeometry(p.radius * 1.6, 6, 4), new THREE.MeshBasicMaterial({ color: p.color, transparent: true, opacity: 0.3 })));
        }
        this.rig.scene.add(m);
        this.projectileMeshes.set(p.id, m);
      }
      m.position.set(p.x, p.y, p.z);
      m.visible = true;
    }
    for (const [id, m] of this.projectileMeshes) {
      if (!alive.has(id)) {
        m.visible = false;
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
        this.rig.scene.remove(m);
        this.projectileMeshes.delete(id);
      }
    }
  }

  private syncZones() {
    const sim = this.sim;
    // динамические зоны (от способностей)
    while (this.zoneMeshes.length < sim.zones.length) {
      const m = new THREE.Mesh(new THREE.CircleGeometry(1, 24), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.35, side: THREE.DoubleSide }));
      m.rotation.x = -Math.PI / 2;
      this.rig.scene.add(m);
      this.zoneMeshes.push(m);
    }
    for (let i = 0; i < this.zoneMeshes.length; i++) {
      const m = this.zoneMeshes[i];
      const z = sim.zones[i];
      if (z) {
        m.visible = true;
        m.position.set(z.x, 0.06, z.z);
        m.scale.setScalar(z.r);
        (m.material as THREE.MeshBasicMaterial).color.set(new THREE.Color(z.color));
        const fade = 1 - z.t / z.dur;
        (m.material as THREE.MeshBasicMaterial).opacity = 0.35 * fade;
      } else {
        m.visible = false;
      }
    }
  }

  // обработка событий из sim (визуальные эффекты)
  consumeEvents() {
    const sim = this.sim;
    for (const ev of sim.events) {
      if (ev.type === 'hit' && ev.dmg > 0) {
        this.spawnHitFx(ev.x, ev.y, ev.z, ev.crit ? '#ffdd44' : '#ffffff', ev.crit ? 0.6 : 0.3);
      } else if (ev.type === 'projectileHit' && ev.aoe > 0) {
        this.spawnHitFx(ev.x, 1.2, ev.z, ev.color, 0.8, ev.aoe);
      } else if (ev.type === 'death') {
        this.spawnHitFx(ev.x, 1.0, ev.z, ev.hero ? '#ff3333' : '#888888', 1.0, 2);
      } else if (ev.type === 'cast') {
        this.spawnHitFx(ev.x, 1.2, ev.z, ev.color, 0.5, 1.5);
      } else if (ev.type === 'towerDown') {
        this.spawnHitFx(ev.x, 3, ev.z, '#ffaa33', 1.5, 4);
      }
    }
    sim.events.length = 0;
  }

  private spawnHitFx(x: number, y: number, z: number, color: string, scale: number, radius = 0) {
    if (radius > 0) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.3, radius, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(color), transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(x, y, z);
      this.effectGroup.add(ring);
      ring.userData.life = 0.5;
      ring.userData.expand = radius * 2;
    }
    const flash = new THREE.Mesh(new THREE.SphereGeometry(scale, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(color), transparent: true, opacity: 0.7 }));
    flash.position.set(x, y, z);
    this.effectGroup.add(flash);
    flash.userData.life = 0.3;
    flash.userData.shrink = scale;
  }

  updateEffects(dt: number) {
    for (let i = this.effectGroup.children.length - 1; i >= 0; i--) {
      const o = this.effectGroup.children[i] as THREE.Mesh;
      o.userData.life -= dt;
      if (o.userData.life <= 0) {
        this.effectGroup.remove(o);
        o.geometry?.dispose();
        (o.material as THREE.Material)?.dispose();
        continue;
      }
      const mat = o.material as THREE.MeshBasicMaterial;
      if (o.userData.shrink) {
        o.scale.setScalar(Math.max(0.01, o.userData.life / 0.3));
        mat.opacity = (o.userData.life / 0.3) * 0.7;
      } else if (o.userData.expand) {
        const t = 1 - o.userData.life / 0.5;
        o.scale.setScalar(1 + t * o.userData.expand);
        mat.opacity = (1 - t) * 0.8;
      }
    }
  }

  render() {
    this.rig.renderer.render(this.rig.scene, this.rig.camera);
  }

  drawMinimap() {
    const ctx = this.mmCtx;
    const w = this.minimap.width;
    const h = this.minimap.height;
    ctx.clearRect(0, 0, w, h);
    // фон
    ctx.fillStyle = '#1a1a22';
    ctx.fillRect(0, 0, w, h);
    // схема карты
    drawLayoutSchematic(ctx, this.sim.map, w, h);
    const S = this.sim.layout.S;
    const toX = (x: number) => ((x / S) * 0.5 + 0.5) * w;
    const toY = (z: number) => ((z / S) * 0.5 + 0.5) * h;
    // юниты
    for (const u of this.sim.units) {
      if (!u.alive) continue;
      if (u.kind === 'summon') continue;
      ctx.fillStyle = u.isPlayer ? '#ffe066' : u.team === 0 ? '#4fa3ff' : '#ff5a5a';
      const r = u.kind === 'hero' || u.kind === 'dummy' ? 3 : 1.5;
      if (u.invisT > 0 && u.kind === 'hero' && !u.isPlayer) continue;
      ctx.beginPath();
      ctx.arc(toX(u.x), toY(u.z), r, 0, Math.PI * 2);
      ctx.fill();
    }
    // башни
    for (const t of this.sim.towers) {
      if (!t.alive) continue;
      ctx.fillStyle = t.team === 0 ? '#4fa3ff' : '#ff5a5a';
      ctx.fillRect(toX(t.x) - 2, toY(t.z) - 2, 4, 4);
      if (t.kind === 'core') {
        ctx.strokeStyle = t.vulnerable ? '#ff3333' : '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(toX(t.x) - 4, toY(t.z) - 4, 8, 8);
      }
    }
    // камера-фокус
    if (this.sim.player) {
      ctx.strokeStyle = '#ffe066';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(toX(this.cam.target.x), toY(this.cam.target.z), 6, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  dispose() {
    for (const [, v] of this.views) {
      if (v.model) v.model.root.visible = false;
      this.rig.scene.remove(v.group);
    }
    this.views.clear();
    for (const [, m] of this.projectileMeshes) {
      this.rig.scene.remove(m);
      m.geometry.dispose();
    }
    this.projectileMeshes.clear();
    for (const m of this.zoneMeshes) this.rig.scene.remove(m);
    this.zoneMeshes = [];
  }
}

export { charById };
