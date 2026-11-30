// Подготовка jsdom-окружения для headless-прогонов интерфейса.
// ВАЖНО: этот модуль должен импортироваться раньше src/main.ts
import { JSDOM, VirtualConsole } from 'jsdom';

export const errors: string[] = [];

const vc = new VirtualConsole();
vc.on('jsdomError', (e: unknown) => {
  const err = e as { stack?: string; message?: string };
  errors.push('jsdomError: ' + (err?.stack || err?.message || String(e)));
});
vc.on('error', (...a: unknown[]) => errors.push('console.error: ' + a.map(String).join(' ')));

const dom = new JSDOM(
  `<!doctype html><html><body>
     <div id="app">
       <div id="stage" class="hidden"><canvas id="game"></canvas><div id="hud"></div></div>
       <div id="ui"></div>
     </div>
   </body></html>`,
  { url: 'http://localhost/', pretendToBeVisual: true, virtualConsole: vc },
);

const w = dom.window as unknown as Record<string, any>;
const g = globalThis as unknown as Record<string, any>;

for (const k of [
  'window',
  'document',
  'localStorage',
  'navigator',
  'HTMLElement',
  'HTMLCanvasElement',
  'HTMLInputElement',
  'Node',
  'Event',
  'MouseEvent',
  'KeyboardEvent',
  'TouchEvent',
  'getComputedStyle',
]) {
  const v = k === 'window' ? dom.window : w[k];
  try {
    Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
  } catch {
    /* read-only глобалы (например navigator) пропускаем */
  }
}
const define = (k: string, v: unknown) => {
  try {
    Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
  } catch {
    /* ignore */
  }
};
define('window', dom.window);
// собственный rAF-шим: детерминированный и синхронный с performance.now()
const rafCbs = new Map<number, (t: number) => void>();
let rafSeq = 0;
define('requestAnimationFrame', (cb: (t: number) => void) => {
  const id = ++rafSeq;
  rafCbs.set(id, cb);
  setTimeout(() => {
    if (!rafCbs.has(id)) return;
    rafCbs.delete(id);
    cb(performance.now());
  }, 16);
  return id;
});
define('cancelAnimationFrame', (id: number) => {
  rafCbs.delete(id);
});
// таймеры НЕ подменяем: jsdom-обёртки рекурсивно вызывают глобальные setTimeout/setInterval
// performance НЕ подменяем по той же причине
define('devicePixelRatio', 1);

dom.window.matchMedia = ((q: string) => ({
  matches: false,
  media: q,
  onchange: null,
  addEventListener: () => {},
  removeEventListener: () => {},
  addListener: () => {},
  removeListener: () => {},
  dispatchEvent: () => false,
})) as unknown as typeof window.matchMedia;

// ── заглушка 2D-контекста ────────────────────────────────────
const METHODS = new Set([
  'save', 'restore', 'translate', 'rotate', 'scale', 'setTransform', 'resetTransform',
  'beginPath', 'closePath', 'moveTo', 'lineTo', 'arc', 'arcTo', 'ellipse', 'rect',
  'fill', 'stroke', 'clip', 'fillRect', 'strokeRect', 'clearRect',
  'fillText', 'strokeText', 'drawImage', 'setLineDash', 'getLineDash',
  'quadraticCurveTo', 'bezierCurveTo', 'createPattern', 'createImageData',
  'putImageData', 'isPointInPath',
]);
const gradient = { addColorStop: () => {} };

export function makeCtx(canvas: unknown): CanvasRenderingContext2D {
  const target: Record<string, unknown> = {
    canvas,
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    createConicGradient: () => gradient,
    measureText: () => ({ width: 12 }),
    getImageData: () => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 }),
  };
  return new Proxy(target, {
    get(t, p: string) {
      if (p in t) return t[p];
      if (METHODS.has(p)) return () => {};
      return 0;
    },
    set() {
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

const proto = dom.window.HTMLCanvasElement.prototype as unknown as Record<string, unknown>;
proto.getContext = function getContext(this: unknown) {
  return makeCtx(this);
};
export { dom };
