// ─────────────────────────────────────────────────────────────
//  ПИК-ПИК: рендерер. Вся графика рисуется кодом на Canvas 2D.
// ─────────────────────────────────────────────────────────────
import { TAU, clamp, lerp, rgba, shade, mixHex, type Rect } from './core';
import type { CharacterDef, CreatureLook, MapDef, Decor, Zone } from './data';
import type { Fighter, World } from './world';

export interface CreatureOpts {
  x: number;
  y: number;
  facing?: number;
  wing?: number;
  squash?: number;
  flash?: number;
  hurt?: number;
  alpha?: number;
  scale?: number;
  attack?: number;
  walk?: number;
  shield?: boolean;
  spin?: number;
  eyeLook?: number;
}

const rr = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
  const rad = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
};

/** Рисует существо в точке (x,y). Локальная система: +x — вперёд. */
export function drawCreature(ctx: CanvasRenderingContext2D, def: CharacterDef, o: CreatureOpts) {
  const L: CreatureLook = def.look;
  const r = def.radius * L.scale * (o.scale ?? 1);
  const facing = o.facing ?? 0;
  const squash = o.squash ?? 1;
  const alpha = o.alpha ?? 1;
  if (alpha <= 0.01) return;

  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.rotate(facing);
  ctx.scale(1 / squash, squash);
  ctx.globalAlpha = alpha;

  // тень
  ctx.save();
  ctx.rotate(-facing);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(0, r * 0.42, r * 1.02, r * 0.44, 0, 0, TAU);
  ctx.fill();
  ctx.restore();

  const body = L.body;
  const belly = L.belly;
  const accent = L.accent;
  const dark = shade(body, -0.28);
  const light = shade(body, 0.22);

  // ── хвост ──
  ctx.save();
  ctx.translate(-r * 0.86, 0);
  if (L.tail === 'fan') {
    const n = 5;
    for (let i = 0; i < n; i++) {
      const a = (i - (n - 1) / 2) * 0.3;
      ctx.save();
      ctx.rotate(a);
      ctx.fillStyle = i % 2 === 0 ? accent : shade(accent, 0.18);
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.1);
      ctx.lineTo(-r * 0.86, -r * 0.02);
      ctx.lineTo(-r * 0.78, r * 0.12);
      ctx.lineTo(0, r * 0.1);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  } else if (L.tail === 'bushy') {
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.ellipse(-r * 0.42, 0, r * 0.52, r * 0.24, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = shade(accent, -0.35);
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(-r * (0.2 + i * 0.22), 0, r * 0.05, r * 0.22, 0, 0, TAU);
      ctx.fill();
    }
  } else if (L.tail === 'long') {
    ctx.strokeStyle = body;
    ctx.lineWidth = r * 0.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-r * 0.6, -r * 0.5, -r * 1.0, -r * 0.2);
    ctx.stroke();
    ctx.strokeStyle = accent;
    ctx.lineWidth = r * 0.1;
    ctx.beginPath();
    ctx.moveTo(-r * 0.85, -r * 0.28);
    ctx.lineTo(-r * 1.0, -r * 0.2);
    ctx.stroke();
  } else if (L.tail === 'short' || L.tail === 'flat') {
    ctx.fillStyle = L.tail === 'flat' ? accent : dark;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.2);
    ctx.lineTo(-r * 0.5, -r * 0.12);
    ctx.lineTo(-r * 0.5, r * 0.12);
    ctx.lineTo(0, r * 0.2);
    ctx.closePath();
    ctx.fill();
  } else if (L.tail === 'fluffy') {
    ctx.fillStyle = light;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(-r * 0.3 - i * r * 0.08, (i - 1.5) * r * 0.14, r * 0.24, r * 0.13, 0, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();

  // ── крылья ──
  if (L.kind === 'bird') {
    const flap = Math.sin(o.wing ?? 0);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(-r * 0.05, side * r * 0.72);
      ctx.rotate(side * (0.25 + flap * 0.45));
      ctx.scale(1, 1 + flap * 0.12);
      const wg = ctx.createLinearGradient(0, 0, -r * 0.7, side * r * 0.3);
      wg.addColorStop(0, dark);
      wg.addColorStop(1, L.kind === 'bird' && def.id === 'penguin' ? belly : shade(body, -0.05));
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.ellipse(-r * 0.3, side * r * 0.12, r * 0.6, r * 0.26, side * 0.25, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.18)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }
  } else {
    // лапы зверя — по бокам
    const step = Math.sin(o.walk ?? 0) * r * 0.16;
    ctx.fillStyle = dark;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(side * step, side * r * 0.78, r * 0.2, r * 0.13, 0, 0, TAU);
      ctx.fill();
    }
  }

  // ── тело ──
  const bg = ctx.createRadialGradient(r * 0.1, -r * 0.1, r * 0.1, 0, 0, r * 1.05);
  bg.addColorStop(0, light);
  bg.addColorStop(0.65, body);
  bg.addColorStop(1, dark);
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.ellipse(0, 0, r, r * 0.9, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // светлое пятно на спине/груди
  ctx.fillStyle = rgba(belly, 0.85);
  ctx.beginPath();
  ctx.ellipse(r * 0.1, 0, r * 0.6, r * 0.58, 0, 0, TAU);
  ctx.fill();

  // ── шея (фламинго) ──
  if (L.neck === 'long') {
    ctx.strokeStyle = body;
    ctx.lineWidth = r * 0.3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(r * 0.2, 0);
    ctx.quadraticCurveTo(r * 0.75, -r * 0.55, r * 1.15, -r * 0.05);
    ctx.stroke();
    ctx.strokeStyle = light;
    ctx.lineWidth = r * 0.12;
    ctx.stroke();
  }

  // ── голова ──
  const hx = L.neck === 'long' ? r * 1.2 : r * 0.6;
  const hy = L.neck === 'long' ? -r * 0.05 : 0;
  const hr = L.neck === 'long' ? r * 0.42 : r * 0.56;

  // уши / хохолок
  if (L.ears === 'cat') {
    for (const side of [-1, 1]) {
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.moveTo(hx - r * 0.1, side * hr * 0.55);
      ctx.lineTo(hx + r * 0.12, side * hr * 1.35);
      ctx.lineTo(hx + r * 0.42, side * hr * 0.6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = rgba('#e88a9a', 0.75);
      ctx.beginPath();
      ctx.moveTo(hx + r * 0.02, side * hr * 0.72);
      ctx.lineTo(hx + r * 0.14, side * hr * 1.12);
      ctx.lineTo(hx + r * 0.32, side * hr * 0.7);
      ctx.closePath();
      ctx.fill();
    }
  } else if (L.ears === 'round') {
    ctx.fillStyle = dark;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(hx - r * 0.1, side * hr * 0.85, r * 0.16, 0, TAU);
      ctx.fill();
    }
  } else if (L.ears === 'tuft') {
    ctx.fillStyle = accent;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(hx - r * 0.15, side * hr * 0.6);
      ctx.lineTo(hx - r * 0.4, side * hr * 1.25);
      ctx.lineTo(hx + r * 0.15, side * hr * 0.85);
      ctx.closePath();
      ctx.fill();
    }
  }

  const hg = ctx.createRadialGradient(hx + hr * 0.2, -hr * 0.2, hr * 0.1, hx, hy, hr * 1.1);
  hg.addColorStop(0, shade(body, 0.12));
  hg.addColorStop(1, body);
  ctx.fillStyle = hg;
  ctx.beginPath();
  ctx.arc(hx, hy, hr, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // маска енота
  if (L.mask) {
    ctx.fillStyle = rgba('#23262e', 0.9);
    rr(ctx, hx - hr * 0.35, -hr * 1.02, hr * 1.15, hr * 2.04, hr * 0.5);
    ctx.fill();
  }

  // гребешок / хохолок
  if (L.crest) {
    ctx.fillStyle = accent;
    const n = def.id === 'chicken' ? 3 : 2;
    for (let i = 0; i < n; i++) {
      ctx.beginPath();
      ctx.ellipse(hx - r * 0.1 - i * r * 0.16, -r * 0.06 - i * r * 0.02, r * 0.12, r * (0.2 - i * 0.03), -0.4, 0, TAU);
      ctx.fill();
    }
  }

  // ── глаза ──
  const eyeR = hr * 0.34 * L.eyeSize;
  const ex = hx + hr * 0.34;
  const eyOff = L.kind === 'beast' ? hr * 0.44 : hr * 0.4;
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex, side * eyOff, eyeR, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
    const look = clamp(o.eyeLook ?? 0, -1, 1);
    ctx.fillStyle = '#1b1b22';
    ctx.beginPath();
    ctx.arc(ex + eyeR * 0.28 + look * eyeR * 0.2, side * eyOff * 0.94, eyeR * 0.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(ex + eyeR * 0.42, side * eyOff * 0.94 - eyeR * 0.22, eyeR * 0.17, 0, TAU);
    ctx.fill();
  }

  // ── клюв / нос ──
  const ext = 1 + (o.attack ?? 0) * 0.45;
  if (L.kind === 'bird') {
    const bl = hr * 0.85 * ext;
    ctx.fillStyle = L.beak;
    ctx.beginPath();
    ctx.moveTo(hx + hr * 0.6, -hr * 0.26);
    ctx.lineTo(hx + hr * 0.6 + bl, 0);
    ctx.lineTo(hx + hr * 0.6, hr * 0.26);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.fillStyle = rgba('#000000', 0.18);
    ctx.beginPath();
    ctx.moveTo(hx + hr * 0.62, 0);
    ctx.lineTo(hx + hr * 0.6 + bl * 0.9, 0);
    ctx.lineTo(hx + hr * 0.62, hr * 0.1);
    ctx.closePath();
    ctx.fill();
  } else {
    // носик
    ctx.fillStyle = L.beak;
    ctx.beginPath();
    ctx.ellipse(hx + hr * 0.78, 0, hr * 0.16, hr * 0.13, 0, 0, TAU);
    ctx.fill();
    // усы
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 1;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(hx + hr * 0.6, side * hr * 0.1);
      ctx.lineTo(hx + hr * 1.15, side * hr * 0.45);
      ctx.stroke();
    }
  }

  // лапки птицы (видны при ходьбе)
  if (L.kind === 'bird') {
    const step = Math.sin(o.walk ?? 0) * r * 0.18;
    ctx.fillStyle = L.beak;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(-r * 0.05 + step * side, side * r * 0.72, r * 0.17, r * 0.1, side * 0.3, 0, TAU);
      ctx.fill();
    }
  }

  // ── оверлеи состояний ──
  if ((o.hurt ?? 0) > 0) {
    ctx.fillStyle = rgba('#ff3b30', clamp(o.hurt ?? 0, 0, 1) * 0.45);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.02, r * 0.92, 0, 0, TAU);
    ctx.fill();
  }
  if ((o.flash ?? 0) > 0) {
    ctx.fillStyle = rgba('#ffffff', clamp(o.flash ?? 0, 0, 1));
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.02, r * 0.92, 0, 0, TAU);
    ctx.fill();
  }
  if (o.spin) {
    ctx.strokeStyle = rgba('#ffffff', 0.5);
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(0, 0, r * (1.2 + i * 0.22), o.spin * 8 + i * 2, o.spin * 8 + i * 2 + 1.6);
      ctx.stroke();
    }
  }
  if (o.shield) {
    ctx.strokeStyle = rgba('#8fd3ff', 0.75);
    ctx.lineWidth = 3;
    ctx.fillStyle = rgba('#8fd3ff', 0.14);
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.45, 0, TAU);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

// ─────────────────────────────────────────────────────────────
export interface Camera {
  x: number;
  y: number;
  zoom: number;
  shakeX: number;
  shakeY: number;
}

export class Renderer {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  w = 800;
  h = 600;
  dpr = 1;
  cam: Camera = { x: 1000, y: 650, zoom: 1, shakeX: 0, shakeY: 0 };
  private bg: HTMLCanvasElement | null = null;
  private bgMapId = '';
  showNames = true;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.resize();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.dpr = dpr;
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.w = w;
    this.h = h;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.cam.zoom = clamp(Math.min(w / 1460, h / 845), 0.6, 1.45);
  }

  screenToWorld(sx: number, sy: number) {
    const c = this.cam;
    return {
      x: (sx - this.w / 2) / c.zoom + c.x - c.shakeX,
      y: (sy - this.h / 2) / c.zoom + c.y - c.shakeY,
    };
  }

  updateCamera(world: World, dt: number, aimX: number, aimY: number) {
    const c = this.cam;
    let tx = world.map.w / 2;
    let ty = world.map.h / 2;
    const focus = world.local && world.local.alive ? world.local : world.local;
    if (focus) {
      tx = focus.x;
      ty = focus.y;
      const ax = aimX - focus.x;
      const ay = aimY - focus.y;
      const al = Math.hypot(ax, ay) || 1;
      const lead = Math.min(al, 900) * 0.14;
      tx += (ax / al) * lead;
      ty += (ay / al) * lead;
    }
    const k = 1 - Math.exp(-7 * dt);
    c.x = lerp(c.x, tx, k);
    c.y = lerp(c.y, ty, k);
    const halfW = this.w / 2 / c.zoom;
    const halfH = this.h / 2 / c.zoom;
    if (world.map.w > halfW * 2) c.x = clamp(c.x, halfW, world.map.w - halfW);
    else c.x = world.map.w / 2;
    if (world.map.h > halfH * 2) c.y = clamp(c.y, halfH, world.map.h - halfH);
    else c.y = world.map.h / 2;

    const s = world.shake;
    if (s > 0.2) {
      c.shakeX = (Math.random() - 0.5) * s * 2;
      c.shakeY = (Math.random() - 0.5) * s * 2;
    } else {
      c.shakeX = 0;
      c.shakeY = 0;
    }
  }

  // ── статичный слой карты ────────────────────────────────────
  private buildBackground(map: MapDef) {
    const cv = document.createElement('canvas');
    cv.width = map.w;
    cv.height = map.h;
    const g = cv.getContext('2d')!;
    drawMapStatic(g, map);
    this.bg = cv;
    this.bgMapId = map.id;
  }

  // ── кадр ────────────────────────────────────────────────────
  draw(world: World, dt: number, aimScreen: { x: number; y: number } | null) {
    const ctx = this.ctx;
    const c = this.cam;
    if (!this.bg || this.bgMapId !== world.map.id) this.buildBackground(world.map);
    const bg = this.bg as HTMLCanvasElement;
    const map = world.map;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = '#0d1020';
    ctx.fillRect(0, 0, this.w, this.h);

    ctx.save();
    ctx.translate(this.w / 2, this.h / 2);
    ctx.scale(c.zoom, c.zoom);
    ctx.translate(-c.x + c.shakeX, -c.y + c.shakeY);

    // видимая область
    const vw = this.w / c.zoom;
    const vh = this.h / c.zoom;
    const vx = c.x - vw / 2 - 40;
    const vy = c.y - vh / 2 - 40;
    ctx.drawImage(bg, 0, 0);

    // анимированные слои зон
    for (const z of map.zones) {
      if (z.kind === 'lava') this.drawLavaAnim(ctx, z, world.time);
      else if (z.kind === 'water') this.drawWaterAnim(ctx, z, world.time);
      else if (z.kind === 'wind') this.drawWindAnim(ctx, z, world.time);
    }

    // предметы
    for (const p of world.pickups) this.drawPickup(ctx, p, world.time);

    // снаряды
    for (const p of world.projectiles) {
      if (p.kind === 'egg') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.spin);
        ctx.fillStyle = '#fff6e0';
        ctx.beginPath();
        ctx.ellipse(0, 0, p.r * 0.82, p.r, 0, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.25)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        ctx.beginPath();
        ctx.ellipse(-p.r * 0.25, -p.r * 0.3, p.r * 0.22, p.r * 0.3, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }
    // языки
    for (const t of world.tongues) {
      ctx.strokeStyle = t.color;
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.globalAlpha = clamp(t.t * 6, 0, 1);
      ctx.beginPath();
      ctx.moveTo(t.x1, t.y1);
      ctx.lineTo(t.x2, t.y2);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#e86a8a';
      ctx.beginPath();
      ctx.arc(t.x2, t.y2, 8, 0, TAU);
      ctx.fill();
    }

    // бойцы (сортировка по y)
    const sorted = [...world.fighters].sort((a, b) => a.y - b.y);
    for (const f of sorted) {
      if (!f.alive) continue;
      this.drawFighter(ctx, world, f, vx, vy, vw, vh);
    }

    // индикаторы возрождения
    for (const f of world.fighters) {
      if (f.alive) continue;
      ctx.save();
      ctx.globalAlpha = 0.5 + Math.sin(world.time * 6) * 0.2;
      ctx.strokeStyle = f.def.look.accent;
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r + 8, world.time * 2, world.time * 2 + TAU);
      ctx.stroke();
      ctx.restore();
    }

    // частицы
    for (const p of world.particles) {
      const t = p.life / p.max;
      if (p.kind === 'ring') {
        ctx.globalAlpha = t * 0.75;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3 + t * 4;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.15 - t * 0.5), 0, TAU);
        ctx.stroke();
      } else if (p.kind === 'feather') {
        ctx.globalAlpha = t;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.42, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      } else if (p.kind === 'spark') {
        ctx.globalAlpha = t;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * t, 0, TAU);
        ctx.fill();
      } else {
        ctx.globalAlpha = t * 0.8;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.6 + t * 0.6), 0, TAU);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // цифры урона
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const d of world.dmg) {
      const t = d.life / d.max;
      ctx.globalAlpha = clamp(t * 1.6, 0, 1);
      ctx.font = `900 ${Math.round(22 * d.scale)}px Rubik, system-ui, sans-serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0,0,0,0.65)';
      ctx.strokeText(d.text, d.x, d.y);
      ctx.fillStyle = d.color;
      ctx.fillText(d.text, d.x, d.y);
    }
    ctx.globalAlpha = 1;

    ctx.restore();

    // экранные эффекты
    this.drawScreenFx(world);
    if (aimScreen) this.drawCrosshair(aimScreen.x, aimScreen.y, world);
  }

  private drawFighter(ctx: CanvasRenderingContext2D, world: World, f: Fighter, vx: number, vy: number, vw: number, vh: number) {
    if (f.x < vx - 80 || f.x > vx + vw + 80 || f.y < vy - 80 || f.y > vy + vh + 80) return;
    const isLocal = f === world.local;
    const hidden = f.invisibleT > 0 && !isLocal;
    const alpha = hidden ? 0.14 : 1;
    const blink = f.spawnProt > 0 && Math.sin(world.time * 22) > 0 ? 0.55 : 1;

    // след рывка
    if (f.dash) {
      ctx.save();
      ctx.globalAlpha = 0.35;
      for (let i = 1; i <= 3; i++) {
        drawCreature(ctx, f.def, {
          x: f.x - f.dash.dx * i * 22,
          y: f.y - f.dash.dy * i * 22,
          facing: f.facing,
          alpha: 0.18 / i,
          wing: f.wing,
        });
      }
      ctx.restore();
    }

    drawCreature(ctx, f.def, {
      x: f.x,
      y: f.y - Math.abs(Math.sin(f.bob)) * 2,
      facing: f.facing,
      wing: f.wing,
      squash: f.squash,
      flash: f.flashT > 0 ? clamp(f.flashT * 5, 0, 0.9) : 0,
      hurt: f.hurtT > 0 ? clamp(f.hurtT * 2.2, 0, 1) : 0,
      alpha: alpha * blink,
      attack: clamp(f.attackT * 6, 0, 1),
      walk: f.stepT,
      shield: f.shield > 0,
      spin: f.spinT > 0 ? world.time : 0,
    });

    // аура Дзен
    if (f.zenT > 0) {
      ctx.save();
      ctx.globalAlpha = 0.22 + Math.sin(world.time * 5) * 0.06;
      ctx.fillStyle = '#c9f0a0';
      ctx.beginPath();
      ctx.arc(f.x, f.y, 220, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    // дуга удара
    if (f.attackT > 0.02 && f.spinT <= 0) {
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.facing);
      ctx.globalAlpha = clamp(f.attackT * 5, 0, 0.8);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, f.r + 20, -0.85, 0.85);
      ctx.stroke();
      ctx.restore();
    }

    // значки статусов
    if (f.stunT > 0) {
      for (let i = 0; i < 3; i++) {
        const a = world.time * 6 + (i * TAU) / 3;
        ctx.fillStyle = '#ffe066';
        ctx.beginPath();
        ctx.arc(f.x + Math.cos(a) * 22, f.y - f.r - 16 + Math.sin(a) * 7, 4, 0, TAU);
        ctx.fill();
      }
    }
    if (f.fearT > 0) {
      ctx.fillStyle = '#ff6b6b';
      ctx.font = '900 20px Rubik, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('!', f.x, f.y - f.r - 22);
    }

    // имя и здоровье
    if (this.showNames) {
      const label = isLocal ? 'ВЫ' : f.name;
      const bw = 54;
      const by = f.y - f.r - 20;
      ctx.font = `700 ${isLocal ? 14 : 12}px Rubik, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.strokeText(label, f.x, by - 4);
      ctx.fillStyle = isLocal ? '#ffe066' : '#ffffff';
      ctx.fillText(label, f.x, by - 4);
      // полоска
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      rr(ctx, f.x - bw / 2, by, bw, 6, 3);
      ctx.fill();
      const hpT = clamp(f.hp / f.maxHp, 0, 1);
      ctx.fillStyle = hpT > 0.55 ? '#63d471' : hpT > 0.28 ? '#ffc53d' : '#ff5a4e';
      rr(ctx, f.x - bw / 2, by, Math.max(3, bw * hpT), 6, 3);
      ctx.fill();
      if (f.shield > 0) {
        ctx.fillStyle = 'rgba(143,211,255,0.85)';
        rr(ctx, f.x - bw / 2, by - 3, bw * clamp(f.shield / 40, 0, 1), 3, 1.5);
        ctx.fill();
      }
      ctx.textBaseline = 'middle';
    }

    // маркер над локальным игроком
    if (isLocal) {
      ctx.save();
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = '#ffe066';
      const yy = f.y - f.r - 40 + Math.sin(world.time * 4) * 3;
      ctx.beginPath();
      ctx.moveTo(f.x - 7, yy - 8);
      ctx.lineTo(f.x + 7, yy - 8);
      ctx.lineTo(f.x, yy);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  private drawPickup(ctx: CanvasRenderingContext2D, p: { kind: string; x: number; y: number; age: number; life: number; phase: number }, time: number) {
    const pop = clamp(p.age * 4, 0, 1);
    const blinkOut = p.life < 4 && Math.sin(time * 12) < 0;
    if (blinkOut) return;
    ctx.save();
    ctx.translate(p.x, p.y - 6 - Math.sin(p.phase) * 4);
    ctx.scale(pop, pop);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 14, 15, 6, 0, 0, TAU);
    ctx.fill();
    if (p.kind === 'worm') {
      ctx.strokeStyle = '#ff8fa3';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-9, 4);
      ctx.quadraticCurveTo(0, -10, 9, 2);
      ctx.stroke();
      ctx.fillStyle = '#2b2b31';
      ctx.beginPath();
      ctx.arc(7, -1, 1.6, 0, TAU);
      ctx.fill();
    } else if (p.kind === 'bolt') {
      ctx.fillStyle = '#ffe066';
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(3, -13);
      ctx.lineTo(-7, 2);
      ctx.lineTo(-1, 2);
      ctx.lineTo(-4, 13);
      ctx.lineTo(8, -3);
      ctx.lineTo(2, -3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = '#8fd3ff';
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -13);
      ctx.lineTo(11, -7);
      ctx.lineTo(11, 3);
      ctx.quadraticCurveTo(11, 11, 0, 14);
      ctx.quadraticCurveTo(-11, 11, -11, 3);
      ctx.lineTo(-11, -7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawLavaAnim(ctx: CanvasRenderingContext2D, z: Zone, time: number) {
    const cx = z.x + z.w / 2;
    const cy = z.y + z.h / 2;
    ctx.save();
    ctx.globalAlpha = 0.35 + Math.sin(time * 2.4) * 0.12;
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, Math.max(z.w, z.h) * 0.62);
    g.addColorStop(0, 'rgba(255,220,120,0.9)');
    g.addColorStop(1, 'rgba(255,90,30,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, cy, z.w * 0.62, z.h * 0.62, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  private drawWaterAnim(ctx: CanvasRenderingContext2D, z: Zone, time: number) {
    ctx.save();
    ctx.globalAlpha = 0.22;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    const step = 46;
    const x0 = z.round ? z.x : z.x;
    for (let x = x0; x < z.x + z.w; x += step) {
      const ph = time * 2 + x * 0.05;
      const yy = z.y + z.h * (0.3 + 0.4 * (0.5 + 0.5 * Math.sin(ph)));
      ctx.beginPath();
      ctx.moveTo(x, yy);
      ctx.quadraticCurveTo(x + 11, yy - 5, x + 22, yy);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawWindAnim(ctx: CanvasRenderingContext2D, z: Zone, time: number) {
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = '#dff0ff';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([16, 26]);
    ctx.lineDashOffset = -time * 320;
    for (let i = 0; i < 5; i++) {
      const x = z.x + 18 + (i * (z.w - 36)) / 4;
      ctx.beginPath();
      ctx.moveTo(x, z.y + 10);
      ctx.lineTo(x, z.y + z.h - 10);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawScreenFx(world: World) {
    const ctx = this.ctx;
    const c = this.cam;
    const local = world.local;
    // затемнение от «Ночной мглы»
    if (local && local.blindT > 0 && local.alive) {
      const sx = (local.x - c.x + c.shakeX) * c.zoom + this.w / 2;
      const sy = (local.y - c.y + c.shakeY) * c.zoom + this.h / 2;
      const g = ctx.createRadialGradient(sx, sy, 70, sx, sy, Math.max(this.w, this.h) * 0.75);
      const a = clamp(local.blindT, 0, 1) * 0.94;
      g.addColorStop(0, 'rgba(8,8,20,0)');
      g.addColorStop(0.28, `rgba(8,8,20,${a * 0.85})`);
      g.addColorStop(1, `rgba(5,5,14,${a})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, this.w, this.h);
      ctx.fillStyle = '#ffd9f2';
      ctx.font = '900 20px Rubik, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('ВЫ ОСЛЕПЛИ!', this.w / 2, this.h * 0.22);
    }
    // красная вспышка урона
    if (world.flash > 0.01) {
      ctx.fillStyle = `rgba(255,40,40,${world.flash * 0.28})`;
      ctx.fillRect(0, 0, this.w, this.h);
    }
    // виньетка
    const vg = ctx.createRadialGradient(this.w / 2, this.h / 2, Math.min(this.w, this.h) * 0.35, this.w / 2, this.h / 2, Math.max(this.w, this.h) * 0.78);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, this.w, this.h);
    this.drawMinimap(world);
  }

  private drawMinimap(world: World) {
    const ctx = this.ctx;
    const mw = Math.min(190, this.w * 0.22);
    const mh = mw * (world.map.h / world.map.w);
    const x0 = this.w - mw - 16;
    const y0 = this.h - mh - 16;
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = 'rgba(10,12,24,0.72)';
    rr(ctx, x0 - 4, y0 - 4, mw + 8, mh + 8, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    const sx = mw / world.map.w;
    const sy = mh / world.map.h;
    for (const z of world.map.zones) {
      ctx.fillStyle = z.kind === 'lava' ? 'rgba(255,120,40,0.6)' : z.kind === 'water' || z.kind === 'mud' ? 'rgba(60,140,200,0.5)' : 'rgba(255,255,255,0.12)';
      if (z.kind === 'ice' && z.w === world.map.w) ctx.fillRect(x0, y0, mw, mh);
      else {
        ctx.beginPath();
        if (z.round) ctx.ellipse(x0 + (z.x + z.w / 2) * sx, y0 + (z.y + z.h / 2) * sy, (z.w / 2) * sx, (z.h / 2) * sy, 0, 0, TAU);
        else ctx.rect(x0 + z.x * sx, y0 + z.y * sy, z.w * sx, z.h * sy);
        ctx.fill();
      }
    }
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    for (const o of world.map.obstacles) ctx.fillRect(x0 + o.x * sx, y0 + o.y * sy, o.w * sx, o.h * sy);
    for (const p of world.pickups) {
      ctx.fillStyle = p.kind === 'worm' ? '#ff8fa3' : p.kind === 'bolt' ? '#ffe066' : '#8fd3ff';
      ctx.beginPath();
      ctx.arc(x0 + p.x * sx, y0 + p.y * sy, 2.6, 0, TAU);
      ctx.fill();
    }
    for (const f of world.fighters) {
      if (!f.alive) continue;
      const isLocal = f === world.local;
      if (f.invisibleT > 0 && !isLocal) continue;
      ctx.fillStyle = f.def.look.body;
      ctx.beginPath();
      ctx.arc(x0 + f.x * sx, y0 + f.y * sy, isLocal ? 4.5 : 3.4, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = isLocal ? '#ffe066' : 'rgba(0,0,0,0.7)';
      ctx.lineWidth = isLocal ? 2.4 : 1.4;
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawCrosshair(x: number, y: number, world: World) {
    const ctx = this.ctx;
    const local = world.local;
    const ready = local ? local.peckCd <= 0 : true;
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = ready ? 'rgba(255,255,255,0.92)' : 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-15, 0);
    ctx.lineTo(-6, 0);
    ctx.moveTo(6, 0);
    ctx.lineTo(15, 0);
    ctx.moveTo(0, -15);
    ctx.lineTo(0, -6);
    ctx.moveTo(0, 6);
    ctx.lineTo(0, 15);
    ctx.stroke();
    ctx.fillStyle = ready ? '#ffe066' : 'rgba(255,224,102,0.4)';
    ctx.beginPath();
    ctx.arc(0, 0, 2, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

// ── декор ─────────────────────────────────────────────────────
export function drawDecor(g: CanvasRenderingContext2D, d: Decor, map: MapDef) {
  const s = d.s ?? 1;
  g.save();
  g.translate(d.x, d.y);
  if (d.r) g.rotate(d.r);
  g.scale(s, s);
  switch (d.kind) {
    case 'tree': {
      g.fillStyle = 'rgba(0,0,0,0.2)';
      g.beginPath();
      g.ellipse(8, 16, 46, 20, 0, 0, TAU);
      g.fill();
      g.fillStyle = '#7a5230';
      g.beginPath();
      g.ellipse(0, 10, 11, 8, 0, 0, TAU);
      g.fill();
      const cols = ['#3f8f3f', '#4aa04a', '#57b357'];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        g.fillStyle = cols[i % 3];
        g.beginPath();
        g.arc(Math.cos(a) * 22, -12 + Math.sin(a) * 18, 27, 0, TAU);
        g.fill();
      }
      g.fillStyle = '#63c463';
      g.beginPath();
      g.arc(-4, -22, 24, 0, TAU);
      g.fill();
      break;
    }
    case 'pine': {
      g.fillStyle = 'rgba(0,0,0,0.18)';
      g.beginPath();
      g.ellipse(6, 12, 34, 15, 0, 0, TAU);
      g.fill();
      for (let i = 3; i >= 0; i--) {
        g.fillStyle = i % 2 === 0 ? '#2f6b45' : '#3d8256';
        g.beginPath();
        g.arc(0, 0, 14 + i * 11, 0, TAU);
        g.fill();
      }
      g.fillStyle = 'rgba(255,255,255,0.75)';
      g.beginPath();
      g.arc(-6, -8, 12, 0, TAU);
      g.fill();
      break;
    }
    case 'palm': {
      g.fillStyle = 'rgba(0,0,0,0.18)';
      g.beginPath();
      g.ellipse(10, 14, 40, 16, 0, 0, TAU);
      g.fill();
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU + 0.3;
        g.strokeStyle = i % 2 === 0 ? '#2f8f4a' : '#3aa85a';
        g.lineWidth = 12;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(0, 0);
        g.quadraticCurveTo(Math.cos(a) * 26, Math.sin(a) * 26 - 8, Math.cos(a) * 52, Math.sin(a) * 52);
        g.stroke();
      }
      g.fillStyle = '#8a5a34';
      for (let i = 0; i < 3; i++) {
        g.beginPath();
        g.arc(Math.cos(i * 2.1) * 8, Math.sin(i * 2.1) * 8, 6, 0, TAU);
        g.fill();
      }
      break;
    }
    case 'fence': {
      g.fillStyle = 'rgba(0,0,0,0.16)';
      g.fillRect(-120, 6, 240, 12);
      g.fillStyle = '#c9a26a';
      for (let i = -120; i <= 120; i += 40) {
        g.fillRect(i - 6, -26, 12, 46);
      }
      g.fillStyle = '#e0bd85';
      g.fillRect(-126, -14, 252, 8);
      g.fillRect(-126, 6, 252, 8);
      break;
    }
    case 'hay': {
      g.fillStyle = 'rgba(0,0,0,0.18)';
      g.beginPath();
      g.ellipse(4, 20, 60, 20, 0, 0, TAU);
      g.fill();
      g.fillStyle = '#e8c46a';
      rr(g, -58, -34, 116, 70, 14);
      g.fill();
      g.strokeStyle = '#c9a13f';
      g.lineWidth = 3;
      for (let i = -40; i <= 40; i += 20) {
        g.beginPath();
        g.moveTo(i, -32);
        g.lineTo(i, 34);
        g.stroke();
      }
      g.strokeStyle = '#8a6a2a';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(-58, 0);
      g.lineTo(58, 0);
      g.stroke();
      break;
    }
    case 'rock': {
      g.fillStyle = 'rgba(0,0,0,0.18)';
      g.beginPath();
      g.ellipse(4, 10, 38, 16, 0, 0, TAU);
      g.fill();
      g.fillStyle = mixHex(map.obstacleTop, '#9aa4b2', 0.35);
      g.beginPath();
      g.moveTo(-34, 8);
      g.lineTo(-22, -20);
      g.lineTo(6, -28);
      g.lineTo(30, -12);
      g.lineTo(34, 8);
      g.closePath();
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.22)';
      g.beginPath();
      g.moveTo(-20, -16);
      g.lineTo(4, -24);
      g.lineTo(-2, -8);
      g.closePath();
      g.fill();
      break;
    }
    case 'crate': {
      g.fillStyle = 'rgba(0,0,0,0.18)';
      g.fillRect(-26, 14, 56, 14);
      g.fillStyle = '#b98a52';
      rr(g, -28, -28, 56, 56, 6);
      g.fill();
      g.strokeStyle = '#7d5730';
      g.lineWidth = 4;
      g.stroke();
      g.beginPath();
      g.moveTo(-28, -28);
      g.lineTo(28, 28);
      g.moveTo(28, -28);
      g.lineTo(-28, 28);
      g.stroke();
      break;
    }
    case 'barrel': {
      g.fillStyle = 'rgba(0,0,0,0.2)';
      g.beginPath();
      g.ellipse(4, 14, 28, 12, 0, 0, TAU);
      g.fill();
      g.fillStyle = '#4a7fb5';
      g.beginPath();
      g.arc(0, 0, 26, 0, TAU);
      g.fill();
      g.strokeStyle = '#2f5b86';
      g.lineWidth = 4;
      g.stroke();
      g.beginPath();
      g.arc(0, 0, 16, 0, TAU);
      g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.25)';
      g.beginPath();
      g.arc(-8, -8, 7, 0, TAU);
      g.fill();
      break;
    }
    case 'lamp': {
      g.fillStyle = 'rgba(0,0,0,0.2)';
      g.beginPath();
      g.ellipse(2, 8, 10, 5, 0, 0, TAU);
      g.fill();
      g.strokeStyle = '#3b3f4a';
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(0, 6);
      g.lineTo(0, -46);
      g.stroke();
      const gr = g.createRadialGradient(0, -50, 2, 0, -50, 90);
      gr.addColorStop(0, 'rgba(255,236,170,0.55)');
      gr.addColorStop(1, 'rgba(255,236,170,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(0, -50, 90, 0, TAU);
      g.fill();
      g.fillStyle = '#ffe9a8';
      g.beginPath();
      g.arc(0, -50, 9, 0, TAU);
      g.fill();
      break;
    }
    case 'cactus': {
      g.fillStyle = 'rgba(0,0,0,0.18)';
      g.beginPath();
      g.ellipse(4, 12, 26, 11, 0, 0, TAU);
      g.fill();
      g.fillStyle = '#3f8f4a';
      rr(g, -10, -34, 20, 50, 10);
      g.fill();
      rr(g, -28, -18, 16, 26, 8);
      g.fill();
      rr(g, 12, -26, 16, 30, 8);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.18)';
      rr(g, -6, -30, 6, 40, 3);
      g.fill();
      break;
    }
    case 'flower': {
      const cols = ['#ff6b9d', '#ffd23f', '#8fd3ff', '#ffffff'];
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU;
        g.fillStyle = cols[i % 4];
        g.beginPath();
        g.arc(Math.cos(a) * 14, Math.sin(a) * 10, 7, 0, TAU);
        g.fill();
      }
      break;
    }
    case 'grass': {
      g.strokeStyle = shade(map.ground, -0.18);
      g.lineWidth = 3;
      g.lineCap = 'round';
      for (let i = -3; i <= 3; i++) {
        g.beginPath();
        g.moveTo(i * 7, 6);
        g.quadraticCurveTo(i * 9, -6, i * 12, -16);
        g.stroke();
      }
      break;
    }
    case 'snowman': {
      g.fillStyle = 'rgba(0,0,0,0.16)';
      g.beginPath();
      g.ellipse(4, 16, 34, 14, 0, 0, TAU);
      g.fill();
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(0, 6, 22, 0, TAU);
      g.fill();
      g.beginPath();
      g.arc(0, -16, 15, 0, TAU);
      g.fill();
      g.strokeStyle = 'rgba(140,180,210,0.7)';
      g.lineWidth = 2;
      g.stroke();
      g.fillStyle = '#2b2b31';
      g.beginPath();
      g.arc(-5, -19, 2.2, 0, TAU);
      g.arc(5, -19, 2.2, 0, TAU);
      g.fill();
      g.fillStyle = '#f28c28';
      g.beginPath();
      g.moveTo(0, -14);
      g.lineTo(12, -11);
      g.lineTo(0, -9);
      g.closePath();
      g.fill();
      break;
    }
    case 'umbrella': {
      g.fillStyle = 'rgba(0,0,0,0.16)';
      g.beginPath();
      g.ellipse(6, 14, 40, 16, 0, 0, TAU);
      g.fill();
      g.strokeStyle = '#e8e2d4';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(0, 12);
      g.lineTo(0, -22);
      g.stroke();
      for (let i = 0; i < 6; i++) {
        g.fillStyle = i % 2 === 0 ? '#ff6b6b' : '#ffffff';
        g.beginPath();
        g.moveTo(0, -22);
        g.arc(0, -22, 38, (i / 6) * Math.PI, ((i + 1) / 6) * Math.PI);
        g.closePath();
        g.fill();
      }
      break;
    }
    case 'tire': {
      g.fillStyle = 'rgba(0,0,0,0.18)';
      g.beginPath();
      g.ellipse(4, 8, 30, 14, 0, 0, TAU);
      g.fill();
      g.strokeStyle = '#2b2b31';
      g.lineWidth = 13;
      g.beginPath();
      g.arc(0, 0, 20, 0, TAU);
      g.stroke();
      g.strokeStyle = '#4a4a55';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(0, 0, 20, 0, TAU);
      g.stroke();
      break;
    }
    case 'skull': {
      g.fillStyle = 'rgba(0,0,0,0.16)';
      g.beginPath();
      g.ellipse(2, 8, 20, 9, 0, 0, TAU);
      g.fill();
      g.fillStyle = '#efe9dc';
      g.beginPath();
      g.arc(0, -4, 16, 0, TAU);
      g.fill();
      g.fillRect(-9, 4, 18, 10);
      g.fillStyle = '#2b2b31';
      g.beginPath();
      g.arc(-6, -5, 4, 0, TAU);
      g.arc(6, -5, 4, 0, TAU);
      g.fill();
      break;
    }
    case 'puddle': {
      g.fillStyle = 'rgba(80,150,200,0.4)';
      g.beginPath();
      g.ellipse(0, 0, 34, 16, 0, 0, TAU);
      g.fill();
      break;
    }
    case 'sign': {
      g.fillStyle = 'rgba(0,0,0,0.16)';
      g.fillRect(-4, 12, 16, 8);
      g.fillStyle = '#8a5a34';
      g.fillRect(-4, -18, 8, 34);
      g.fillStyle = '#d9a441';
      rr(g, -34, -38, 68, 26, 5);
      g.fill();
      g.strokeStyle = '#8a5a34';
      g.lineWidth = 3;
      g.stroke();
      g.fillStyle = '#5b3d26';
      g.font = '900 13px Rubik, system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('ПИК!', 0, -25);
      break;
    }
  }
  g.restore();
}

export function drawObstacle(g: CanvasRenderingContext2D, o: Rect, map: MapDef) {
  const h = 16; // «высота»
  // боковая грань
  g.fillStyle = shade(map.obstacle, -0.28);
  rr(g, o.x, o.y + h * 0.4, o.w, o.h + h * 0.6, 10);
  g.fill();
  // верхняя грань
  const grad = g.createLinearGradient(o.x, o.y, o.x, o.y + o.h);
  grad.addColorStop(0, shade(map.obstacleTop, 0.14));
  grad.addColorStop(1, map.obstacleTop);
  g.fillStyle = grad;
  rr(g, o.x, o.y, o.w, o.h, 10);
  g.fill();
  g.strokeStyle = map.outline;
  g.lineWidth = 4;
  g.stroke();
  // блик
  g.fillStyle = 'rgba(255,255,255,0.14)';
  rr(g, o.x + 6, o.y + 5, o.w - 12, Math.max(4, o.h * 0.18), 5);
  g.fill();
  // заклёпки/доски для длинных препятствий
  if (o.w > 160 || o.h > 160) {
    g.strokeStyle = 'rgba(0,0,0,0.16)';
    g.lineWidth = 2;
    if (o.w >= o.h) {
      for (let x = o.x + 40; x < o.x + o.w - 10; x += 40) {
        g.beginPath();
        g.moveTo(x, o.y + 6);
        g.lineTo(x, o.y + o.h - 6);
        g.stroke();
      }
    } else {
      for (let y = o.y + 40; y < o.y + o.h - 10; y += 40) {
        g.beginPath();
        g.moveTo(o.x + 6, y);
        g.lineTo(o.x + o.w - 6, y);
        g.stroke();
      }
    }
  }
}

// ── статичный слой карты (используется и для превью в меню) ────
function zonePath(g: CanvasRenderingContext2D, z: Zone) {
  g.beginPath();
  if (z.round) g.ellipse(z.x + z.w / 2, z.y + z.h / 2, z.w / 2, z.h / 2, 0, 0, TAU);
  else rr(g, z.x, z.y, z.w, z.h, 18);
  g.closePath();
}

function drawZoneShape(g: CanvasRenderingContext2D, z: Zone) {
  g.save();
  zonePath(g, z);
  if (z.kind === 'mud') {
    const cx = z.x + z.w / 2;
    const cy = z.y + z.h / 2;
    const gr = g.createRadialGradient(cx, cy, 4, cx, cy, Math.max(z.w, z.h) / 2);
    gr.addColorStop(0, 'rgba(126,94,54,0.88)');
    gr.addColorStop(0.7, 'rgba(96,68,38,0.85)');
    gr.addColorStop(1, 'rgba(70,48,26,0.8)');
    g.fillStyle = gr;
    g.fill();
    g.strokeStyle = 'rgba(198,158,96,0.5)';
    g.lineWidth = 5;
    g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.13)';
    g.lineWidth = 3;
    g.beginPath();
    g.ellipse(cx - z.w * 0.16, cy - z.h * 0.2, z.w * 0.2, z.h * 0.1, -0.3, 0, TAU);
    g.stroke();
  } else if (z.kind === 'water') {
    const gr = g.createLinearGradient(z.x, z.y, z.x, z.y + z.h);
    gr.addColorStop(0, 'rgba(72,166,214,0.72)');
    gr.addColorStop(1, 'rgba(38,110,168,0.82)');
    g.fillStyle = gr;
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.35)';
    g.lineWidth = 3;
    g.stroke();
  } else if (z.kind === 'lava') {
    const gr = g.createRadialGradient(z.x + z.w / 2, z.y + z.h / 2, 8, z.x + z.w / 2, z.y + z.h / 2, Math.max(z.w, z.h) / 2);
    gr.addColorStop(0, '#ffe066');
    gr.addColorStop(0.4, '#ff8a2c');
    gr.addColorStop(1, '#c62d10');
    g.fillStyle = gr;
    g.fill();
    g.strokeStyle = 'rgba(40,16,8,0.8)';
    g.lineWidth = 5;
    g.stroke();
  } else if (z.kind === 'ice') {
    g.fillStyle = 'rgba(255,255,255,0.5)';
    g.fill();
  } else if (z.kind === 'wind') {
    g.fillStyle = 'rgba(190,225,255,0.10)';
    g.fill();
  }
  g.restore();
}

/** Рисует подложку карты (земля, зоны, декор, препятствия) в текущей системе координат. */
export function drawMapStatic(g: CanvasRenderingContext2D, map: MapDef) {
  const grad = g.createLinearGradient(0, 0, 0, map.h);
  grad.addColorStop(0, map.ground);
  grad.addColorStop(1, map.ground2);
  g.fillStyle = grad;
  g.fillRect(0, 0, map.w, map.h);

  let seed = map.id.length * 977 + map.w;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  g.globalAlpha = 0.16;
  for (let i = 0; i < 260; i++) {
    const x = rnd() * map.w;
    const y = rnd() * map.h;
    const r = 14 + rnd() * 70;
    g.fillStyle = rnd() > 0.5 ? shade(map.ground, 0.14) : shade(map.ground2, -0.12);
    g.beginPath();
    g.ellipse(x, y, r, r * 0.6, rnd() * 3, 0, TAU);
    g.fill();
  }
  g.globalAlpha = 1;

  for (const z of map.zones) {
    if (z.kind === 'ice' && z.w === map.w) continue;
    drawZoneShape(g, z);
  }
  if (map.mechanic === 'ice') {
    g.globalAlpha = 0.18;
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, map.w, map.h);
    g.globalAlpha = 1;
  }

  for (const d of map.decor) drawDecor(g, d, map);
  for (const o of map.obstacles) drawObstacle(g, o, map);

  g.strokeStyle = map.outline;
  g.lineWidth = 12;
  rr(g, 6, 6, map.w - 12, map.h - 12, 26);
  g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.14)';
  g.lineWidth = 3;
  rr(g, 14, 14, map.w - 28, map.h - 28, 22);
  g.stroke();

  for (const s of map.spawns) {
    g.strokeStyle = 'rgba(255,255,255,0.22)';
    g.lineWidth = 3;
    g.setLineDash([10, 10]);
    g.beginPath();
    g.arc(s.x, s.y, 46, 0, TAU);
    g.stroke();
    g.setLineDash([]);
  }
}

/** Готовое превью карты нужного размера (для меню). Пропорции карты сохраняются. */
export function drawMapPreview(cv: HTMLCanvasElement, map: MapDef, w: number, h: number) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = Math.round(w * dpr);
  cv.height = Math.round(h * dpr);
  const g = cv.getContext('2d')!;
  const s = Math.min(w / map.w, h / map.h);
  const ox = (w - map.w * s) / 2;
  const oy = (h - map.h * s) / 2;
  g.save();
  g.scale(dpr, dpr);
  g.fillStyle = '#0a0f21';
  g.fillRect(0, 0, w, h);
  g.translate(ox, oy);
  g.scale(s, s);
  drawMapStatic(g, map);
  g.restore();
}
