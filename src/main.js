import './style.css';
import * as sim from './sim/game.js';
import { BUILDINGS, isRainy, TRANSPORT } from './sim/data.js';
import { World } from './render/scene.js';
import { Agents } from './render/agents.js';
import { PerfGovernor, QUALITY, detectTier } from './render/perf.js';
import { HUD } from './ui/hud.js';
import { drawMinimap } from './ui/minimap.js';

const SAVE_KEY = 'mmudzi-save';
// v2: the first release stored the automatically chosen tier under the old
// key, which would now be mistaken for a pinned choice and freeze quality.
const QUALITY_KEY = 'mmudzi-quality-v2';
const MONTH_SECONDS = 20;

let state = sim.createGame('centre');
const ui = { speed: 1, mapMode: 'map', selection: null, placing: null, hover: null, tip: '', monthProgress: 0 };
let started = false;
let toast = { text: '', until: 0 };

const stage = document.getElementById('stage');

function storage(fn, fallback) {
  try { return fn(); } catch { return fallback; }
}

// ---- adaptive quality -------------------------------------------------------
// The game measures its own frame time and drops detail (resolution, shadows,
// scenery, crowd size) rather than letting a weak device stutter or crash.
// Phones start low: their core counts say nothing about a tile-based GPU.
function deviceEnv() {
  return {
    hardwareConcurrency: navigator.hardwareConcurrency,
    deviceMemory: navigator.deviceMemory,
    devicePixelRatio: window.devicePixelRatio || 1,
    userAgent: navigator.userAgent,
    coarsePointer: window.matchMedia ? window.matchMedia('(pointer: coarse)').matches : false,
    screenWidth: window.screen?.width ?? window.innerWidth,
  };
}

// 'auto' in storage means the governor decides; a tier name means the player
// pinned it by tapping the badge.
const savedQuality = storage(() => localStorage.getItem(QUALITY_KEY), null);
let pinned = savedQuality && QUALITY[savedQuality] ? savedQuality : null;
const governor = new PerfGovernor({ tier: pinned ?? detectTier(deviceEnv()) });
if (pinned) governor.pause();

let world;
try {
  // The tier also decides what can only be chosen once: antialiasing (phones
  // must not pay for 4x MSAA) and how finely the ground and woodland are built.
  world = new World(stage, governor.quality);
} catch (err) {
  document.getElementById('hud').innerHTML = '<div id="modal"><div class="box dialog"><h2>3D graphics unavailable</h2><p>M’mudzi needs WebGL. Please enable hardware acceleration or try another browser.</p></div></div>';
  throw err;
}
const agents = new Agents(world);
const hud = new HUD(document.getElementById('hud'), { action });
const hasSave = () => storage(() => Boolean(localStorage.getItem(SAVE_KEY)), false);

function save(quiet) {
  const ok = storage(() => (localStorage.setItem(SAVE_KEY, JSON.stringify(state)), true), false);
  if (!quiet) notify(ok ? 'Game saved' : 'Saving is blocked in this browser');
}

function notify(text) {
  toast = { text, until: performance.now() + 2600 };
}

const badge = document.createElement('div');
badge.id = 'perf';
badge.title = 'Frames per second and graphics quality — tap to change';
document.body.append(badge);

function applyQuality(tier, quality) {
  world.setQuality(quality);
  agents.setLimits(quality);
  badge.dataset.tier = tier;
  badge.dataset.pinned = pinned ? '1' : '0';
  refreshWorld();
}
governor.onChange(applyQuality);
applyQuality(governor.tier, governor.quality);

// Tapping the badge cycles automatic → high → medium → low → minimum → automatic,
// so a player can force a setting when their phone disagrees with the governor.
const CYCLE = [null, 'high', 'medium', 'low', 'minimum'];
badge.addEventListener('click', () => {
  pinned = CYCLE[(CYCLE.indexOf(pinned) + 1) % CYCLE.length];
  if (pinned) {
    governor.pin(pinned);
    governor.pause();
  } else {
    governor.resume();
    applyQuality(governor.tier, governor.quality);
  }
  badge.dataset.pinned = pinned ? '1' : '0';
  storage(() => localStorage.setItem(QUALITY_KEY, pinned ?? 'auto'), null);
  notify(pinned ? `Graphics fixed to ${pinned}` : 'Graphics set to automatic');
});

// A lost context (GPU reset, driver hiccup) should recover instead of freezing.
world.renderer.domElement.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  governor.pause();
  notify('Graphics context lost — recovering');
});
world.renderer.domElement.addEventListener('webglcontextrestored', () => {
  if (!pinned) governor.resume();
  world.resize();
  refreshWorld();
});

function begin(next) {
  state = next;
  started = true;
  Object.assign(ui, { speed: 1, selection: null, placing: null, monthProgress: 0 });
  hud.open = null;
  hud.modal(null);
  world.clear();
  agents.reset();
  world.resetCamera();
  refreshWorld();
}

function refreshWorld() {
  world.sync(state);
  agents.sync(state);
}

const attempt = (result) => {
  if (result && !result.ok) notify(result.reason);
  return result;
};

function action(name, arg) {
  const [a, b] = String(arg ?? '').split(':');
  switch (name) {
    case 'start': begin(sim.createGame(arg, (Date.now() % 100000) + 1)); break;
    case 'load': {
      const data = storage(() => JSON.parse(localStorage.getItem(SAVE_KEY)), null);
      const saved = sim.loadGame(data);
      if (saved) {
        begin(saved);
        notify('Saved game loaded');
      } else {
        notify('No compatible save found');
      }
      break;
    }
    case 'save': save(); hud.modal(null); break;
    case 'menu': hud.showMenu(hasSave(), started); break;
    case 'log': hud.showLog(state); break;
    case 'goals': hud.showGoals(state); break;
    case 'closeModal': started = true; hud.modal(null); break;
    case 'speed': ui.speed = Number(arg); break;
    case 'mapMode': ui.mapMode = arg; break;
    case 'open':
      hud.open = hud.open === arg || !arg ? null : arg;
      ui.placing = null;
      break;
    case 'closePanel': hud.open = null; break;
    case 'closeInspect': ui.selection = null; break;
    case 'place':
      ui.placing = arg;
      ui.selection = null;
      hud.open = null;
      break;
    case 'goto': {
      const target = state.buildings.find((x) => x.id === Number(arg));
      if (target) {
        world.focus(target.x, target.z);
        ui.selection = { id: target.id };
      }
      break;
    }
    case 'sell': attempt(sim.sell(state, a, Number(b))); break;
    case 'buyMaize': attempt(sim.buyMaize(state, Number(arg))); break;
    case 'fert': attempt(sim.buyFertiliser(state, Number(a), b === '1')); break;
    case 'fuel': attempt(sim.buyFuel(state, Number(arg))); break;
    case 'ganyu': attempt(sim.setGanyu(state, Number(arg))); break;
    case 'drive': attempt(sim.healthDrive(state)); break;
    case 'spray': attempt(sim.sprayArmyworm(state)); break;
    case 'loan': attempt(sim.takeLoan(state, Number(arg))); break;
    case 'repay': attempt(sim.repayLoan(state, Number(arg))); break;
    case 'transport': attempt(sim.upgradeTransport(state)); break;
    case 'plough': attempt(sim.upgradePlough(state)); break;
    case 'energy': attempt(sim.upgradeEnergy(state)); break;
    case 'flag': attempt(sim.buyFlag(state, arg)); break;
    case 'repair': attempt(sim.repair(state, Number(arg))); break;
    case 'demolish': attempt(sim.demolish(state, Number(arg))); ui.selection = null; break;
    case 'crop': attempt(sim.setCrop(state, Number(a), b)); break;
    case 'fertToggle': {
      const f = state.buildings.find((x) => x.id === Number(arg));
      if (f) f.fertilise = !f.fertilise;
      break;
    }
    default: break;
  }
  refreshWorld();
  draw();
}

// Where the ghost building sits for the current pointer position.
function ghostTile() {
  if (!ui.placing || !ui.hover) return null;
  const p = world.groundPoint(ui.hover.x, ui.hover.y);
  if (!p) return null;
  const d = BUILDINGS[ui.placing];
  return { x: Math.round(p.x - d.w / 2), z: Math.round(p.z - d.h / 2) };
}

const canvas = world.renderer.domElement;
let down = null;
canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, button: e.button }; });
canvas.addEventListener('pointermove', (e) => { ui.hover = { x: e.clientX, y: e.clientY }; });
// A release without a matching press on the canvas (or after a pan) must not
// count as a click, so the pending press is always cleared.
canvas.addEventListener('pointercancel', () => { down = null; });
canvas.addEventListener('pointerup', (e) => {
  const start = down;
  down = null;
  if (!start || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 6) return;
  if (start.button === 2) { ui.placing = null; draw(); return; }
  ui.hover = { x: e.clientX, y: e.clientY };
  if (ui.placing) {
    const t = ghostTile();
    if (!t) return;
    const result = attempt(sim.build(state, ui.placing, t.x, t.z));
    if (result.ok && !e.shiftKey) ui.placing = null;
  } else {
    hud.open = null;
    const villager = agents.pick(world.ray(e.clientX, e.clientY));
    const b = !villager && world.pickBuilding(e.clientX, e.clientY, state);
    ui.selection = villager ? { villager } : b ? { id: b.id } : null;
  }
  refreshWorld();
  draw();
});

const minimap = document.getElementById('minimap');
minimap.addEventListener('click', (e) => {
  const r = minimap.getBoundingClientRect();
  world.focus(((e.clientX - r.left) / r.width) * sim.MAP_W, ((e.clientY - r.top) / r.height) * sim.MAP_H);
});

window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'SELECT') return;
  if (e.code === 'Space') { e.preventDefault(); ui.speed = ui.speed ? 0 : 1; }
  else if (e.key === '1') ui.speed = 1;
  else if (e.key === '2') ui.speed = 3;
  else if (e.key === '3') ui.speed = 8;
  else if (e.key === 'q' || e.key === 'Q') world.rotate(Math.PI / 12);
  else if (e.key === 'e' || e.key === 'E') world.rotate(-Math.PI / 12);
  else if (e.key === 'Home') world.resetCamera();
  else if (e.key === 'Escape') {
    if (ui.placing) ui.placing = null;
    else if (hud.open) hud.open = null;
    else if (ui.selection) ui.selection = null;
    else if (started) hud.modal(null);
  }
  draw();
});
window.addEventListener('resize', () => {
  world.resize();
  hud.refreshLayout();
});

// `withHud` is false on frames where only the ghost/tip need refreshing: the
// full HUD rebuild is throttled so placing a building stays at frame rate.
function draw(withHud = true) {
  if (ui.placing && !BUILDINGS[ui.placing]) ui.placing = null; // stale or unknown type
  let tip = '';
  const tile = ghostTile();
  if (ui.placing) {
    const d = BUILDINGS[ui.placing];
    const place = tile ? sim.canPlace(state, ui.placing, tile.x, tile.z) : { ok: false };
    const funds = sim.affordability(state, ui.placing);
    world.showGhost(ui.placing, tile?.x ?? null, tile?.z ?? null, place.ok && funds.ok);
    tip = `Placing <b>${d.name}</b> — ${!funds.ok ? funds.reason : tile && !place.ok ? place.reason : 'click to build'} · Shift keeps placing · Esc cancels`;
  } else {
    world.showGhost(null);
  }
  if (toast.until > performance.now()) tip = toast.text;
  ui.tip = tip;
  if (ui.selection?.id && !state.buildings.some((b) => b.id === ui.selection.id)) ui.selection = null;
  world.showSelection(ui.selection?.id ? state.buildings.find((b) => b.id === ui.selection.id) : null);
  if (withHud) hud.update(state, ui);
  else hud.updateTip(ui.tip);
}

function viewCorners() {
  const r = world.viewRect ?? canvas.getBoundingClientRect();
  // groundPoint reuses one vector, so each corner is copied immediately.
  return [[0.02, 0.2], [0.98, 0.2], [0.98, 0.98], [0.02, 0.98]]
    .map(([x, y]) => {
      const p = world.groundPoint(r.left + r.width * x, r.top + r.height * y);
      return p ? { x: p.x, z: p.z } : null;
    })
    .filter(Boolean);
}

let last = performance.now();
let time = 0;
let sinceHud = 1;
let sinceMap = 1;
let sinceBadge = 0;
function frame(now) {
  // The governor sees the real frame time; the simulation gets a clamped one so
  // a long stall cannot teleport everybody across the map.
  const raw = (now - last) / 1000;
  const dt = Math.min(0.1, raw);
  last = now;
  time += dt;
  const speed = started && hud.$('#modal').hidden ? ui.speed : 0;
  ui.monthProgress += (dt * speed) / MONTH_SECONDS;
  if (ui.monthProgress >= 1) {
    ui.monthProgress = 0;
    const tier = state.tier;
    sim.advanceMonth(state);
    refreshWorld();
    save(true);
    if (state.tier > tier) hud.showGoals(state);
  }
  // Before the first choice the village idles gently behind the menu.
  const lively = started ? (ui.speed === 0 ? 0 : 1 + (ui.speed - 1) * 0.35) : 0.6;
  const mud = isRainy(state.month) ? TRANSPORT[state.transport].mud : 1;
  agents.update(dt, lively, mud);
  world.animate(dt, time, state);
  governor.sample(raw);
  sinceBadge += dt;
  if (sinceBadge > 0.5) {
    sinceBadge = 0;
    const used = world.renderer.info.render;
    badge.textContent = `${Math.round(governor.fps)} fps · ${governor.tier}${pinned ? '*' : ''}`
      + ` · ${used.calls} draws · ${Math.round(used.triangles / 1000)}k tris`;
  }
  sinceHud += dt;
  const hudDue = sinceHud > 0.3;
  if (hudDue) sinceHud = 0;
  sinceMap += dt;
  const mapDue = sinceMap > 0.6;
  if (mapDue) sinceMap = 0;
  if (hudDue || ui.placing) draw(hudDue);
  if (mapDue) drawMinimap(minimap, state, viewCorners(), ui.mapMode);
  requestAnimationFrame(frame);
}

refreshWorld();
const opening = state.buildings.find((b) => b.type === 'chigayo')
  ?? state.buildings.find((b) => b.progress >= 1)
  ?? state.buildings[0];
ui.selection = opening ? { id: opening.id } : null;
hud.showMenu(hasSave(), false);
draw();
requestAnimationFrame(frame);

window.__mmudzi = { get state() { return state; }, ui, world, action };
