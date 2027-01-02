// Does the game actually start?
//
// Every other test works on a module in isolation. This one boots src/main.js
// the way the dev server does — module graph, evaluation, first frames — with
// the WebGL world replaced by a stub, because the failure that prompted it was
// not in any single module: a `let` touched by module-level setup code before
// its declaration threw a ReferenceError while evaluating, and the game never
// appeared at all. Only a real module-by-module load catches that; a single
// esbuild bundle flattens top-level `let` to `var` and hides it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';

const WORLD_STUB = `
// Everything the 3D layer is asked for answers politely: the point of this
// stub is the wiring in main.js, not the renderer.
const noop = () => {};
const auto = (seed = {}) => new Proxy(seed, {
  get(obj, key) {
    if (key in obj) return obj[key];
    if (key === 'then' || typeof key === 'symbol') return undefined;
    if (key === 'length') return 0;
    const fn = () => undefined;
    return new Proxy(fn, { get: (t, k) => (k in t ? t[k] : () => undefined) });
  },
  set(obj, key, value) { obj[key] = value; return true; },
});
export class World {
  constructor() {
    return auto({
      renderer: { domElement: document.createElement('canvas'), info: { render: { calls: 0, triangles: 0 } },
        setPixelRatio: noop, setSize: noop, shadowMap: { needsUpdate: false, enabled: true }, render: noop },
      scene: auto({ children: [], add: noop, remove: noop,
        background: { lerp: noop, copy: noop }, fog: { color: { copy: noop } } }),
      camera: auto({ position: { x: 0, y: 0, z: 0 } }),
      controls: auto({ target: { x: 28, y: 0, z: 22, set: noop }, update: noop }),
      viewRect: { left: 0, top: 0, width: 800, height: 600 },
      pickBuilding: () => null,
      groundPoint: () => null,
      sync: () => false,
      setQuality: noop,
      resize: noop,
    });
  }
}
export const QUALITY = {};
`;

// A 2D context good enough for the HUD icons and the minimap.
const context2d = (canvas) => ({
  canvas, font: '', fillStyle: '', strokeStyle: '', lineWidth: 1, lineJoin: '', globalAlpha: 1,
  setTransform() {}, drawImage() {}, fillRect() {}, strokeRect() {}, fillText() {}, beginPath() {},
  arc() {}, fill() {}, stroke() {}, moveTo() {}, lineTo() {}, closePath() {}, clearRect() {},
  save() {}, restore() {}, measureText: (t) => ({ width: String(t).length * 7 }),
  createLinearGradient: () => ({ addColorStop() {} }),
});

async function boot() {
  const dom = new JSDOM('<!doctype html><body><div id="stage"></div><div id="hud"></div><canvas id="minimap"></canvas></body>',
    { url: 'http://localhost/', pretendToBeVisual: true });
  const { window } = dom;
  const raf = [];
  const errors = [];
  const g = globalThis;
  g.window = window;
  g.document = window.document;
  Object.defineProperty(g, 'navigator', { value: window.navigator, configurable: true });
  g.localStorage = window.localStorage;
  // Node's own performance is left in place: jsdom's implementation calls back
  // into the global, and overriding it here recurses forever.
  g.requestAnimationFrame = (fn) => { raf.push(fn); return raf.length; };
  g.cancelAnimationFrame = () => {};
  g.ResizeObserver = window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  window.matchMedia = g.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  g.AudioContext = window.AudioContext = class {
    constructor() { this.state = 'running'; this.destination = {}; this.currentTime = 0; }
    createGain() { return { gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {} }; }
    createOscillator() { return { type: '', frequency: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {} }; }
    resume() {}
  };
  window.HTMLCanvasElement.prototype.getContext = function (kind) { return kind === '2d' ? context2d(this) : null; };
  window.addEventListener('error', (e) => errors.push(e.message));

  // Evaluated module by module through Vite, the way the dev server does it.
  // A single esbuild bundle would flatten top-level `let` into `var` and hide
  // exactly the ordering bug this test exists to catch.
  const server = await createServer({
    configFile: false,
    root: process.cwd(),
    logLevel: 'silent',
    appType: 'custom',
    server: { middlewareMode: true, hmr: false },
    plugins: [{
      name: 'stub-world',
      enforce: 'pre',
      resolveId(source) {
        return /render[\\/]scene(\.js)?$/.test(source) ? '\0world-stub' : null;
      },
      load(id) {
        return id === '\0world-stub' ? WORLD_STUB : null;
      },
    }],
  });
  try {
    await server.ssrLoadModule('/src/main.js');
  } finally {
    await server.close();
  }
  return { window, raf, errors };
}

test('the game boots: module evaluation, first frame, no errors', async () => {
  const { window, raf, errors } = await boot();
  const game = window.__mmudzi;
  assert.ok(game, 'the game exposed its state on window.__mmudzi');
  assert.equal(game.monthSeconds, 86400, '1 real day (86400s) equals 1 game month');
  assert.ok(game.state.buildings.length > 0, 'a new game starts with buildings');
  assert.equal(errors.length, 0, `the page logged errors: ${errors.join('; ')}`);

  // Run frames the way the browser would, long enough for the badge to update.
  for (let i = 0; i < 45; i++) {
    const next = raf.shift();
    assert.ok(next, 'the frame loop schedules the next frame');
    next(performance.now() + i * 16);
  }
  assert.ok(raf.length > 0, 'the loop keeps scheduling frames');
  const badge = window.document.getElementById('perf');
  assert.match(badge.textContent, /\d+ fps/, `the badge should report frames, got "${badge.textContent}"`);
  assert.doesNotMatch(badge.textContent, /err/, 'no frame may have thrown');
});
