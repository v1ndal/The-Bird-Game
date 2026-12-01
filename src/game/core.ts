// ─────────────────────────────────────────────────────────────
//  ПИК-ПИК 3D: базовые утилиты — математика, RNG, ввод с
//  переназначаемыми клавишами, настройки, звук (WebAudio)
// ─────────────────────────────────────────────────────────────
export const TAU = Math.PI * 2;
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const randInt = (a: number, b: number) => Math.floor(rand(a, b + 1));
export const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
export const chance = (p: number) => Math.random() < p;
export const dist = (ax: number, az: number, bx: number, bz: number) => Math.hypot(bx - ax, bz - az);
export const angleDiff = (a: number, b: number) => {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};
export const angleLerp = (a: number, b: number, t: number) => a + angleDiff(b, a) * t;
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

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
  shuffle<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
}

// ── цвет ──────────────────────────────────────────────────────
export function hexToRgb(hex: string): [number, number, number] {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const rgbStr = (hex: string, a = 1) => {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
};
export const shade = (hex: string, amt: number): string => {
  const [r, g, b] = hexToRgb(hex);
  const f = (c: number) => clamp(Math.round(c + (amt > 0 ? (255 - c) * amt : c * amt)), 0, 255);
  return `rgb(${f(r)},${f(g)},${f(b)})`;
};
export const mixHex = (a: string, b: string, t: number): string => {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  const f = (x: number, y: number) => clamp(Math.round(x + (y - x) * t), 0, 255);
  return `#${[f(r1, r2), f(g1, g2), f(b1, b2)].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
};

export const fmtTime = (s: number) => {
  const m = Math.floor(s / 60);
  const ss = Math.floor(s % 60);
  return `${m}:${ss.toString().padStart(2, '0')}`;
};
export const plural = (n: number, one: string, few: string, many: string) => {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b > 1 && b < 5) return few;
  if (b === 1) return one;
  return many;
};

// ── настройки (клавиши, графика, звук) ───────────────────────
export type Quality = 'low' | 'medium' | 'high';
export interface Settings {
  attack: string;
  ability1: string;
  ability2: string;
  quality: Quality;
  music: number; // 0..1
  sfx: number; // 0..1
  sens: number; // чувствительность камеры 0.5..2
}
export const SETTINGS_KEY = 'pikpik.settings.v2';
export const DEFAULT_SETTINGS: Settings = {
  attack: 'Space',
  ability1: 'KeyQ',
  ability2: 'KeyE',
  quality: 'high',
  music: 0.5,
  sfx: 0.8,
  sens: 1,
};

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const p = JSON.parse(raw) as Partial<Settings>;
    return { ...DEFAULT_SETTINGS, ...p };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}
export function saveSettings(s: Settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

/** Человекочитаемое имя клавиши/кнопки */
export function keyLabel(code: string): string {
  if (code.startsWith('Mouse')) return ['ЛКМ', 'ПКМ', 'СКМ', 'М4', 'М5'][parseInt(code.slice(5), 10)] ?? code;
  const map: Record<string, string> = {
    Space: 'Пробел', ShiftLeft: 'Shift', ShiftRight: 'R Shift', ControlLeft: 'Ctrl', ControlRight: 'R Ctrl', AltLeft: 'Alt', AltRight: 'R Alt',
    Escape: 'Esc', Tab: 'Tab', CapsLock: 'Caps', Enter: 'Enter', Backspace: 'Backspace',
    ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']',
    Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\',
  };
  if (map[code]) return map[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'Num ' + code.slice(6);
  return code;
}

// ── ввод ──────────────────────────────────────────────────────
export type Action = 'up' | 'down' | 'left' | 'right' | 'attack' | 'ab1' | 'ab2' | 'pause' | 'cam';
const MOVE_MAP: Record<Action, string[]> = {
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  attack: [],
  ab1: [],
  ab2: [],
  pause: ['Escape', 'KeyP'],
  cam: ['Mouse2'],
};

export class Input {
  settings: Settings;
  private down = new Set<string>();
  private pressed = new Set<string>();
  private released = new Set<string>();
  /** координаты мыши в окне (0..1) */
  mouseX = 0.5;
  mouseY = 0.5;
  /** накопленное движение мыши для поворота камеры (px) */
  mouseDX = 0;
  wheel = 0;
  /** захват следующей клавиши (для настроек) */
  capture: ((code: string) => void) | null = null;
  private el: HTMLElement | Window = window;
  private bound = false;

  constructor(settings: Settings) {
    this.settings = settings;
  }

  attach(el: HTMLElement | Window = window) {
    if (this.bound) return;
    this.bound = true;
    this.el = el;
    const kd = (e: KeyboardEvent) => {
      if (this.capture) {
        e.preventDefault();
        const cb = this.capture;
        this.capture = null;
        cb(e.code);
        return;
      }
      if (e.repeat) return;
      // не перехватываем клавиши, когда пользователь печатает в поле
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') && t.getAttribute('type') !== 'range') return;
      if (e.code === 'Space' || e.code.startsWith('Arrow') || e.code === 'Tab') e.preventDefault();
      this.down.add(e.code);
      this.pressed.add(e.code);
    };
    const ku = (e: KeyboardEvent) => {
      this.down.delete(e.code);
      this.released.add(e.code);
    };
    const md = (e: MouseEvent) => {
      const code = 'Mouse' + e.button;
      this.down.add(code);
      this.pressed.add(code);
      if (this.capture) {
        const cb = this.capture;
        this.capture = null;
        cb(code);
      }
      if (e.button === 2) e.preventDefault();
      const r = this.el instanceof Window ? { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight } : (this.el as HTMLElement).getBoundingClientRect();
      this.mouseX = (e.clientX - r.left) / Math.max(1, r.width);
      this.mouseY = (e.clientY - r.top) / Math.max(1, r.height);
    };
    const mm = (e: MouseEvent) => {
      const r = this.el instanceof Window ? { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight } : (this.el as HTMLElement).getBoundingClientRect();
      this.mouseX = (e.clientX - r.left) / Math.max(1, r.width);
      this.mouseY = (e.clientY - r.top) / Math.max(1, r.height);
      if (this.down.has('Mouse2')) this.mouseDX += e.movementX || 0;
    };
    const mu = (e: MouseEvent) => {
      const code = 'Mouse' + e.button;
      this.down.delete(code);
      this.released.add(code);
    };
    const wh = (e: WheelEvent) => {
      this.wheel += Math.sign(e.deltaY);
      e.preventDefault();
    };
    const blur = () => {
      this.down.clear();
    };
    const ctx = (e: Event) => e.preventDefault();
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    window.addEventListener('mousedown', md);
    window.addEventListener('mousemove', mm);
    window.addEventListener('mouseup', mu);
    window.addEventListener('wheel', wh, { passive: false });
    window.addEventListener('blur', blur);
    window.addEventListener('contextmenu', ctx);
    void el;
  }

  codesFor(a: Action): string[] {
    switch (a) {
      case 'attack':
        return [this.settings.attack];
      case 'ab1':
        return [this.settings.ability1];
      case 'ab2':
        return [this.settings.ability2];
      default:
        return MOVE_MAP[a];
    }
  }
  isDown(a: Action) {
    const c = this.codesFor(a);
    for (let i = 0; i < c.length; i++) if (this.down.has(c[i])) return true;
    return false;
  }
  justPressed(a: Action) {
    const c = this.codesFor(a);
    for (let i = 0; i < c.length; i++) if (this.pressed.has(c[i])) return true;
    return false;
  }
  /** вектор движения (-1..1) в экранных осях: x вправо, y вперёд (W) */
  moveAxis(): { x: number; y: number } {
    let x = 0;
    let y = 0;
    if (this.isDown('right')) x += 1;
    if (this.isDown('left')) x -= 1;
    if (this.isDown('up')) y += 1;
    if (this.isDown('down')) y -= 1;
    const l = Math.hypot(x, y);
    if (l > 1) {
      x /= l;
      y /= l;
    }
    return { x, y };
  }
  /** вызвать в конце кадра */
  endFrame() {
    this.pressed.clear();
    this.released.clear();
    this.mouseDX = 0;
    this.wheel = 0;
  }
  /** очистить состояния (при смене экрана) */
  flush() {
    this.down.clear();
    this.pressed.clear();
    this.released.clear();
    this.mouseDX = 0;
    this.wheel = 0;
  }
}

// ── звук ──────────────────────────────────────────────────────
export type SfxName =
  | 'peck'
  | 'hit'
  | 'hurt'
  | 'ko'
  | 'boom'
  | 'ability'
  | 'dash'
  | 'ui'
  | 'uiBack'
  | 'countdown'
  | 'start'
  | 'win'
  | 'lose'
  | 'tower'
  | 'levelup'
  | 'shoot'
  | 'heal'
  | 'found'
  | 'tick';

class AudioSys {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private musicTimer: number | null = null;
  private step = 0;
  private nextTime = 0;
  private lastSfx = new Map<SfxName, number>();
  musicVol = 0.5;
  sfxVol = 0.8;

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 1;
      this.master.connect(this.ctx.destination);
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxVol;
      this.sfxGain.connect(this.master);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0;
      this.musicGain.connect(this.master);
      const len = this.ctx.sampleRate * 0.5;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      if (this.musicVol > 0) this.startMusic();
    } catch {
      this.ctx = null;
    }
  }
  setMusicVolume(v: number) {
    this.musicVol = v;
    if (!this.ctx || !this.musicGain) return;
    if (v <= 0) this.stopMusic();
    else {
      this.musicGain.gain.setTargetAtTime(0.16 * v, this.ctx.currentTime, 0.2);
      this.startMusic();
    }
  }
  setSfxVolume(v: number) {
    this.sfxVol = v;
    if (this.sfxGain && this.ctx) this.sfxGain.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }

  private startMusic() {
    if (!this.ctx || !this.musicGain || this.musicTimer !== null) return;
    this.musicGain.gain.setTargetAtTime(0.16 * this.musicVol, this.ctx.currentTime, 0.5);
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
    const bpm = 112;
    const spb = 60 / bpm / 4;
    while (this.nextTime < this.ctx.currentTime + 0.18) {
      this.playStep(this.step, this.nextTime);
      this.step = (this.step + 1) % 64;
      this.nextTime += spb;
    }
  }
  private playStep(s: number, t: number) {
    if (!this.ctx || !this.musicGain) return;
    const bar = Math.floor(s / 16);
    // Am – F – C – G
    const roots = [57, 53, 48, 55];
    const root = roots[bar % 4];
    const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
    if (s % 16 === 0 || s % 16 === 10) this.kick(t);
    if (s % 16 === 4 || s % 16 === 12) this.snare(t);
    if (s % 2 === 0) this.hat(t, s % 4 === 2 ? 0.05 : 0.028);
    const bassPat = [0, -1, 0, 7, -1, 0, -1, 5, 0, -1, 0, 7, -1, 12, -1, 10];
    const b = bassPat[s % 16];
    if (b >= 0) this.tone(mtof(root - 12 + b), t, 0.16, 'triangle', 0.2);
    const arp = [0, 3, 7, 12, 7, 3, 10, 7];
    if (s % 2 === 1) this.tone(mtof(root + 12 + arp[(s >> 1) % 8]), t, 0.11, 'square', 0.045);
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
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.sfxGain);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  private noise(dur: number, freq: number, vol: number, type: BiquadFilterType = 'bandpass') {
    if (!this.ctx || !this.sfxGain || !this.noiseBuf) return;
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
    src.connect(f).connect(g).connect(this.sfxGain);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  play(name: SfxName) {
    if (!this.ctx || this.sfxVol <= 0) return;
    // рейт-лимит: не чаще чем раз в MIN_INTERVAL сек для каждого звука,
    // чтобы залп из десятков попаданий не перегружал аудиоконтекст
    const MIN_INTERVAL: Partial<Record<SfxName, number>> = {
      peck: 0.07,
      shoot: 0.07,
      hit: 0.06,
      hurt: 0.12,
      ability: 0.1,
      boom: 0.12,
      dash: 0.1,
      heal: 0.15,
      ko: 0.2,
      levelup: 0.3,
    };
    const minInt = MIN_INTERVAL[name] ?? 0.04;
    const now = this.ctx.currentTime;
    const last = this.lastSfx.get(name) ?? -1;
    if (now - last < minInt) return;
    this.lastSfx.set(name, now);
    switch (name) {
      case 'peck':
        this.noise(0.07, 2400, 0.16, 'highpass');
        this.blip(880, 0.05, 'square', 0.05, -400);
        break;
      case 'shoot':
        this.noise(0.12, 3200, 0.1, 'highpass');
        this.blip(620, 0.09, 'triangle', 0.07, -260);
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
      case 'ability':
        this.noise(0.32, 3000, 0.2);
        this.blip(300, 0.3, 'sawtooth', 0.1, 700);
        break;
      case 'dash':
        this.noise(0.25, 1800, 0.22, 'bandpass');
        this.blip(260, 0.22, 'sine', 0.12, 500);
        break;
      case 'heal':
        this.blip(660, 0.18, 'sine', 0.1, 300);
        setTimeout(() => this.blip(990, 0.22, 'sine', 0.08, 200), 90);
        break;
      case 'ui':
        this.blip(520, 0.06, 'square', 0.06);
        break;
      case 'uiBack':
        this.blip(380, 0.08, 'square', 0.06, -120);
        break;
      case 'tick':
        this.blip(880, 0.05, 'square', 0.05);
        break;
      case 'countdown':
        this.blip(700, 0.12, 'square', 0.12);
        break;
      case 'start':
        this.blip(520, 0.12, 'square', 0.13);
        setTimeout(() => this.blip(780, 0.2, 'square', 0.13), 110);
        break;
      case 'found':
        [660, 880, 660, 880].forEach((f, i) => setTimeout(() => this.blip(f, 0.14, 'square', 0.1), i * 130));
        break;
      case 'tower':
        this.noise(0.9, 500, 0.55, 'lowpass');
        this.blip(90, 0.8, 'sawtooth', 0.3, -40);
        break;
      case 'levelup':
        [523, 659, 784].forEach((f, i) => setTimeout(() => this.blip(f, 0.16, 'triangle', 0.12), i * 80));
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
