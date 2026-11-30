// ─────────────────────────────────────────────────────────────
//  ПИК-ПИК: базовые утилиты — математика, RNG, ввод, звук
// ─────────────────────────────────────────────────────────────

export const TAU = Math.PI * 2;

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const randInt = (a: number, b: number) => Math.floor(rand(a, b + 1));
export const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
export const chance = (p: number) => Math.random() < p;

export const dist2 = (ax: number, ay: number, bx: number, by: number) => {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
};
export const dist = (ax: number, ay: number, bx: number, by: number) => Math.sqrt(dist2(ax, ay, bx, by));

export const angleTo = (ax: number, ay: number, bx: number, by: number) => Math.atan2(by - ay, bx - ax);

/** Кратчайшая разница углов a-b в диапазоне (-PI, PI] */
export const angleDiff = (a: number, b: number) => {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};

export const angleLerp = (a: number, b: number, t: number) => a + angleDiff(b, a) * t;

export const smoothstep = (t: number) => t * t * (3 - 2 * t);
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
export const easeOutBack = (t: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

/** Детерминированный ГПСЧ (mulberry32) */
export class RNG {
  private s: number;
  constructor(seed: number) {
    this.s = seed >>> 0 || 1;
  }
  next(): number {
    let t = (this.s += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a: number, b: number) {
    return a + this.next() * (b - a);
  }
  int(a: number, b: number) {
    return Math.floor(this.range(a, b + 1));
  }
  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.next() * arr.length)];
  }
}

// ── цвет ──────────────────────────────────────────────────────
export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const rgba = (hex: string, a: number) => {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
};
/** amt > 0 — светлее, amt < 0 — темнее */
export function shade(hex: string, amt: number): string {
  const [r, g, b] = hexToRgb(hex);
  const f = (c: number) => clamp(Math.round(amt > 0 ? c + (255 - c) * amt : c * (1 + amt)), 0, 255);
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}
export const mixHex = (a: string, b: string, t: number) => {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  const f = (x: number, y: number) => Math.round(lerp(x, y, t));
  return `rgb(${f(r1, r2)},${f(g1, g2)},${f(b1, b2)})`;
};

// ── геометрия ────────────────────────────────────────────────
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Circle {
  x: number;
  y: number;
  r: number;
}

export const pointInRect = (px: number, py: number, r: Rect) =>
  px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;

export const circleRectOverlap = (cx: number, cy: number, cr: number, r: Rect) => {
  const nx = clamp(cx, r.x, r.x + r.w);
  const ny = clamp(cy, r.y, r.y + r.h);
  return dist2(cx, cy, nx, ny) < cr * cr;
};

/** Выталкивает круг из прямоугольника (минимальное смещение). Возвращает true, если было пересечение. */
export function resolveCircleRect(c: Circle, r: Rect): boolean {
  const nx = clamp(c.x, r.x, r.x + r.w);
  const ny = clamp(c.y, r.y, r.y + r.h);
  let dx = c.x - nx;
  let dy = c.y - ny;
  let d2 = dx * dx + dy * dy;
  if (d2 >= c.r * c.r) return false;
  if (d2 < 1e-6) {
    // центр внутри прямоугольника — выталкиваем через ближайшую грань
    const left = c.x - r.x;
    const right = r.x + r.w - c.x;
    const top = c.y - r.y;
    const bottom = r.y + r.h - c.y;
    const m = Math.min(left, right, top, bottom);
    if (m === left) c.x = r.x - c.r;
    else if (m === right) c.x = r.x + r.w + c.r;
    else if (m === top) c.y = r.y - c.r;
    else c.y = r.y + r.h + c.r;
    return true;
  }
  const d = Math.sqrt(d2);
  const push = c.r - d;
  c.x += (dx / d) * push;
  c.y += (dy / d) * push;
  return true;
}

/** Пересечение отрезка с AABB (slab-метод). Возвращает t входа или Infinity. */
export function rayRect(ox: number, oy: number, dx: number, dy: number, r: Rect): number {
  let tmin = -Infinity;
  let tmax = Infinity;
  const axes: [number, number, number, number][] = [
    [ox, dx, r.x, r.x + r.w],
    [oy, dy, r.y, r.y + r.h],
  ];
  for (const [o, d, lo, hi] of axes) {
    if (Math.abs(d) < 1e-8) {
      if (o < lo || o > hi) return Infinity;
    } else {
      let t1 = (lo - o) / d;
      let t2 = (hi - o) / d;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return Infinity;
    }
  }
  return tmax < 0 ? Infinity : Math.max(tmin, 0);
}

// ── ввод ──────────────────────────────────────────────────────
export interface InputState {
  /** направление движения, нормировано или ноль */
  mx: number;
  my: number;
  /** цель прицела в координатах экрана */
  aimX: number;
  aimY: number;
  peck: boolean;
  ability: boolean;
  pause: boolean;
  touch: boolean;
}

export class Input {
  keys = new Set<string>();
  mouse = { x: 0, y: 0, down: false, rdown: false, inside: false };
  /** джойстик для тач-устройств */
  stick = { active: false, id: -1, ox: 0, oy: 0, dx: 0, dy: 0 };
  btn = { peck: false, ability: false };
  touchUsed = false;
  private pressed = new Set<string>();
  private el: HTMLElement;
  onPause: (() => void) | null = null;

  constructor(el: HTMLElement) {
    this.el = el;
    // на тач-устройствах сразу включаем автонаведение (до первого касания)
    try {
      this.touchUsed = window.matchMedia('(pointer: coarse)').matches;
    } catch {
      this.touchUsed = false;
    }
    window.addEventListener('keydown', (e) => {
      const k = e.code;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(k)) e.preventDefault();
      if (!this.keys.has(k)) this.pressed.add(k);
      this.keys.add(k);
      if (k === 'Escape' || k === 'KeyP') this.onPause?.();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());

    el.addEventListener('mousemove', (e) => {
      const r = el.getBoundingClientRect();
      this.mouse.x = e.clientX - r.left;
      this.mouse.y = e.clientY - r.top;
      this.mouse.inside = true;
    });
    el.addEventListener('mousedown', (e) => {
      e.preventDefault();
      if (e.button === 0) this.mouse.down = true;
      if (e.button === 2) this.mouse.rdown = true;
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouse.down = false;
      if (e.button === 2) this.mouse.rdown = false;
    });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('touchstart', (e) => this.onTouch(e), { passive: false });
    el.addEventListener('touchmove', (e) => this.onTouch(e), { passive: false });
    el.addEventListener('touchend', (e) => this.onTouch(e), { passive: false });
    el.addEventListener('touchcancel', (e) => this.onTouch(e), { passive: false });
  }

  private onTouch(e: TouchEvent) {
    this.touchUsed = true;
    const r = this.el.getBoundingClientRect();
    for (const t of Array.from(e.changedTouches)) {
      const x = t.clientX - r.left;
      const y = t.clientY - r.top;
      const target = (t.target as HTMLElement)?.dataset?.touch as string | undefined;
      if (target === 'peck' || target === 'ability') {
        if (e.type === 'touchstart') {
          if (target === 'peck') this.btn.peck = true;
          else this.btn.ability = true;
        } else if (target === 'peck') this.btn.peck = false;
        else this.btn.ability = false;
        e.preventDefault();
        continue;
      }
      if (e.type === 'touchstart' && x < r.width * 0.55 && !this.stick.active) {
        this.stick.active = true;
        this.stick.id = t.identifier;
        this.stick.ox = x;
        this.stick.oy = y;
        this.stick.dx = 0;
        this.stick.dy = 0;
      } else if (this.stick.active && t.identifier === this.stick.id) {
        if (e.type === 'touchend' || e.type === 'touchcancel') {
          this.stick.active = false;
          this.stick.dx = 0;
          this.stick.dy = 0;
        } else {
          const dx = x - this.stick.ox;
          const dy = y - this.stick.oy;
          const len = Math.hypot(dx, dy) || 1;
          const m = Math.min(len, 58) / 58;
          this.stick.dx = (dx / len) * m;
          this.stick.dy = (dy / len) * m;
          // джойстик «тянется» за пальцем
          if (len > 58) {
            this.stick.ox = x - (dx / len) * 58;
            this.stick.oy = y - (dy / len) * 58;
          }
        }
      }
    }
    e.preventDefault();
  }

  private consume(code: string) {
    if (this.pressed.has(code)) {
      this.pressed.delete(code);
      return true;
    }
    return false;
  }

  endFrame() {
    this.pressed.clear();
  }

  /** Собирает состояние ввода для симуляции. screenToWorld — функция перевода прицела. */
  read(screenToWorld: (x: number, y: number) => { x: number; y: number }): InputState {
    const k = this.keys;
    let mx = 0;
    let my = 0;
    if (k.has('KeyW') || k.has('ArrowUp')) my -= 1;
    if (k.has('KeyS') || k.has('ArrowDown')) my += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) mx -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) mx += 1;
    if (this.stick.active) {
      mx += this.stick.dx;
      my += this.stick.dy;
    }
    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }
    const w = screenToWorld(this.mouse.x, this.mouse.y);
    const peckDown = this.mouse.down || this.btn.peck || k.has('KeyJ') || k.has('KeyF');
    const abilityDown = this.mouse.rdown || this.btn.ability || k.has('Space') || k.has('KeyK');
    return {
      mx,
      my,
      aimX: w.x,
      aimY: w.y,
      peck: peckDown,
      ability: abilityDown,
      pause: false,
      touch: this.touchUsed,
    };
  }
}

// ── звук ──────────────────────────────────────────────────────
type SfxName =
  | 'peck'
  | 'hit'
  | 'ko'
  | 'pickup'
  | 'ability'
  | 'ui'
  | 'countdown'
  | 'start'
  | 'win'
  | 'lose'
  | 'hurt'
  | 'boom';

class AudioSys {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private step = 0;
  private nextTime = 0;
  sfxOn = true;
  musicOn = true;
  private noiseBuf: AudioBuffer | null = null;

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.0;
      this.musicGain.connect(this.master);
      const len = this.ctx.sampleRate * 0.5;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      if (this.musicOn) this.startMusic();
    } catch {
      this.ctx = null;
    }
  }

  setSfx(on: boolean) {
    this.sfxOn = on;
  }
  setMusic(on: boolean) {
    this.musicOn = on;
    if (!this.ctx) return;
    if (on) this.startMusic();
    else this.stopMusic();
  }

  private startMusic() {
    if (!this.ctx || !this.musicGain || this.musicTimer !== null) return;
    this.musicGain.gain.setTargetAtTime(0.16, this.ctx.currentTime, 0.5);
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.08;
    this.musicTimer = setInterval(() => this.schedule(), 40);
  }
  private stopMusic() {
    if (!this.ctx || !this.musicGain) return;
    this.musicGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.25);
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private schedule() {
    if (!this.ctx) return;
    const bpm = 116;
    const spb = 60 / bpm / 4; // 16-е доли
    while (this.nextTime < this.ctx.currentTime + 0.18) {
      this.playStep(this.step, this.nextTime);
      this.step = (this.step + 1) % 64;
      this.nextTime += spb;
    }
  }

  private playStep(s: number, t: number) {
    if (!this.ctx || !this.musicGain) return;
    const bar = Math.floor(s / 16);
    // аккорды: Am – F – C – G (весёлая, но с драйвом)
    const roots = [57, 53, 48, 55]; // MIDI
    const root = roots[bar % 4];
    const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

    // бочка
    if (s % 16 === 0 || s % 16 === 10) this.kick(t);
    // малый барабан
    if (s % 16 === 4 || s % 16 === 12) this.snare(t);
    // хэты
    if (s % 2 === 0) this.hat(t, s % 4 === 2 ? 0.05 : 0.028);
    // бас
    const bassPat = [0, -1, 0, 7, -1, 0, -1, 5, 0, -1, 0, 7, -1, 12, -1, 10];
    const b = bassPat[s % 16];
    if (b >= 0) this.tone(mtof(root - 12 + b), t, 0.16, 'triangle', 0.2);
    // арпеджио
    const arp = [0, 3, 7, 12, 7, 3, 10, 7];
    if (s % 2 === 1) this.tone(mtof(root + 12 + arp[(s >> 1) % 8]), t, 0.11, 'square', 0.045);
    // мелодия на длинных нотах
    if (s % 16 === 0) this.tone(mtof(root + 12 + [0, 2, 4, 7][bar % 4]), t, 0.5, 'sine', 0.06);
  }

  private kick(t: number) {
    if (!this.ctx || !this.musicGain) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    o.connect(g).connect(this.musicGain);
    o.start(t);
    o.stop(t + 0.18);
  }
  private snare(t: number) {
    if (!this.ctx || !this.musicGain || !this.noiseBuf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1800;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    src.connect(f).connect(g).connect(this.musicGain);
    src.start(t);
    src.stop(t + 0.14);
  }
  private hat(t: number, vol: number) {
    if (!this.ctx || !this.musicGain || !this.noiseBuf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 7000;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
    src.connect(f).connect(g).connect(this.musicGain);
    src.start(t);
    src.stop(t + 0.05);
  }
  private tone(freq: number, t: number, dur: number, type: OscillatorType, vol: number) {
    if (!this.ctx || !this.musicGain) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.musicGain);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private blip(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0) {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  private noise(dur: number, freq: number, vol: number, type: BiquadFilterType = 'bandpass') {
    if (!this.ctx || !this.master || !this.noiseBuf) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(80, freq * 0.25), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  play(name: SfxName) {
    if (!this.ctx || !this.sfxOn) return;
    switch (name) {
      case 'peck':
        this.noise(0.07, 2400, 0.16, 'highpass');
        this.blip(880, 0.05, 'square', 0.05, -400);
        break;
      case 'hit':
        this.noise(0.1, 900, 0.3);
        this.blip(190, 0.11, 'sine', 0.3, -110);
        break;
      case 'hurt':
        this.blip(320, 0.14, 'sawtooth', 0.12, -180);
        break;
      case 'ko':
        this.noise(0.35, 1400, 0.35);
        this.blip(520, 0.4, 'square', 0.16, -400);
        break;
      case 'boom':
        this.noise(0.5, 700, 0.5, 'lowpass');
        this.blip(120, 0.45, 'sine', 0.4, -70);
        break;
      case 'pickup':
        this.blip(660, 0.09, 'square', 0.09);
        setTimeout(() => this.blip(990, 0.1, 'square', 0.09), 70);
        break;
      case 'ability':
        this.noise(0.32, 3000, 0.2);
        this.blip(300, 0.3, 'sawtooth', 0.1, 700);
        break;
      case 'ui':
        this.blip(520, 0.06, 'square', 0.06);
        break;
      case 'countdown':
        this.blip(700, 0.12, 'square', 0.12);
        break;
      case 'start':
        this.blip(520, 0.12, 'square', 0.13);
        setTimeout(() => this.blip(780, 0.2, 'square', 0.13), 110);
        break;
      case 'win':
        [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.blip(f, 0.28, 'triangle', 0.16), i * 110));
        break;
      case 'lose':
        [440, 370, 294, 220].forEach((f, i) => setTimeout(() => this.blip(f, 0.3, 'triangle', 0.14), i * 140));
        break;
    }
  }
}

export const audio = new AudioSys();

// ── прочее ────────────────────────────────────────────────────
export const fmtTime = (s: number) => {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, '0')}`;
};

export const plural = (n: number, one: string, few: string, many: string) => {
  const n10 = n % 10;
  const n100 = n % 100;
  if (n10 === 1 && n100 !== 11) return one;
  if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return few;
  return many;
};
