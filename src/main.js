import './style.css';
import * as sim from './sim/game.js';
import { BUILDINGS, ROAD_DEFS, isRainy, TRANSPORT } from './sim/data.js';
import { World } from './render/scene.js';
import { Agents } from './render/agents.js';
import { Sound } from './render/audio.js';
import { PerfGovernor, QUALITY, detectTier } from './render/perf.js';
import { HUD } from './ui/hud.js';
import { isRoadType, needsPaintLock, placementTap, isTwoFingerCancel } from './ui/touch.js';
import { drawMinimap } from './ui/minimap.js';

const SAVE_KEY = 'mmudzi-save';
const SLOT_COUNT = 3;
const slotKey = (n) => (n === 1 ? SAVE_KEY : `${SAVE_KEY}-${n}`);
// v2: the first release stored the automatically chosen tier under the old
// key, which would now be mistaken for a pinned choice and freeze quality.
const QUALITY_KEY = 'mmudzi-quality-v2';
const MODE_KEY = 'mmudzi-simple';
const PACE_KEY = 'mmudzi-pace';
const MONTH_SECONDS = 20;

let state = sim.createGame('centre');
const ui = {
  speed: 1, mapMode: 'map', selection: null, placing: null, removing: null, hover: null,
  tip: '', monthProgress: 0, slot: 1, undo: [],
  simple: storage(() => localStorage.getItem(MODE_KEY) !== '0', true),
  pace: storage(() => localStorage.getItem(PACE_KEY) === 'classic' ? 'classic' : 'relaxed', 'relaxed'),
  touch: Boolean(window.matchMedia ? window.matchMedia('(pointer: coarse)').matches : navigator.maxTouchPoints > 0),
  keepPlacing: false, placeConfirm: false, previewTile: null,
};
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
const sound = new Sound();
const hud = new HUD(document.getElementById('hud'), { action, unlock: () => sound.unlock() });
hud.setSimple(ui.simple);
const readSlot = (n) => storage(() => JSON.parse(localStorage.getItem(slotKey(n))), null);
const hasSave = () => Array.from({ length: SLOT_COUNT }, (_, i) => i + 1)
  .some((n) => storage(() => Boolean(localStorage.getItem(slotKey(n))), false));
function slotSummary(n) {
  const data = readSlot(n);
  if (!data || typeof data.year !== 'number') return 'Empty';
  return `Year ${data.year}, ${sim.fmt(data.pop ?? 0)} people, Tier ${data.tier ?? 1}${data.relaxed ? ' · Relaxed' : ''}${data.difficulty && data.difficulty !== 'normal' ? ` · ${data.difficulty}` : ''}`;
}

function save(quiet, slot = ui.slot) {
  const ok = storage(() => (localStorage.setItem(slotKey(slot), JSON.stringify(state)), true), false);
  if (!quiet) notify(ok ? `Game saved to slot ${slot}` : 'Saving is blocked in this browser');
}

function notify(text) {
  toast = { text, until: performance.now() + 2600 };
}

// Declared before anything can touch them: applyQuality() runs during module
// evaluation, and a `let` read before its declaration is a fatal ReferenceError
// that takes the whole game with it (a blank screen, no message).
let worldDirty = false;
let worldBusy = false;
// Counted so one broken system costs frames, never the whole loop.
let loopErrors = 0;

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

// A hidden tab only produces meaningless frame times.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) governor.pause();
  else if (!pinned) governor.resume();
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

function begin(next, slot = ui.slot) {
  state = next;
  ui.slot = slot;
  started = true;
  Object.assign(ui, {
    speed: 1, selection: null, placing: null, removing: null, monthProgress: 0, undo: [],
    keepPlacing: false, placeConfirm: false, previewTile: null,
  });
  syncPaintMode();
  hud.open = null;
  hud.modal(null);
  sim.refresh(state);
  world.clear();
  agents.reset();
  world.resetCamera();
  refreshWorld();
}

// Rebuilding the world from the state costs a few milliseconds — a model, a
// merged chunk and the crowd. Doing that inside a pointer handler froze the
// game while dragging a row of buildings, so it is a request that the next
// frame fulfils once, however many things changed.
function refreshWorld() {
  worldDirty = true;
}
// Returns the milliseconds spent, for the frame report.
function syncWorld(budget) {
  if (!worldDirty && !worldBusy) return 0;
  const t = performance.now();
  worldDirty = false;
  try {
    // A village that is still filling in gets a smaller slice when the device
    // is already struggling.
    worldBusy = world.sync(state, { budget });
    agents.sync(state);
  } catch (err) {
    // Retrying a broken model every frame would turn one bad building into an
    // endless stream of errors; the frame guard turns it into a stalled scene.
    worldBusy = false;
    loopErrors += 1;
    console.error('world sync failed:', err);
  }
  return performance.now() - t;
}

// Lock the camera while a placement/erase tool is active so a drag edits the
// map instead of orbiting it (especially important on touch screens).
function syncPaintMode() {
  world.setPaintMode(needsPaintLock(ui));
}

function stopEditing() {
  ui.placing = null;
  ui.removing = null;
  ui.placeConfirm = false;
  ui.previewTile = null;
  ui.keepPlacing = false;
  syncPaintMode();
}

const UNDOABLE = new Set(['demolish', 'upgrade', 'crop', 'fallow', 'fertToggle', 'staff', 'autoStaff']);
const snapshot = () => {
  ui.undo.push(JSON.stringify(state));
  if (ui.undo.length > 8) ui.undo.shift();
};

const attempt = (result) => {
  if (result && !result.ok) {
    notify(result.reason);
    sound.cue('error');
  }
  return result;
};

function action(name, arg) {
  if (UNDOABLE.has(name)) snapshot();
  const [a, b] = String(arg ?? '').split(':');
  switch (name) {
    case 'start': begin(sim.createGame(arg, (Date.now() % 100000) + 1, { relaxed: ui.pace === 'relaxed' })); break;
    case 'load':
    case 'loadSlot': {
      const slot = Number(arg) || 1;
      const data = readSlot(slot);
      const old = data?.version ?? 0;
      const migrated = sim.migrate(data);
      if (migrated) {
        begin(migrated, slot);
        if (old < sim.SAVE_VERSION) notify(`Save upgraded from version ${old}`);
      } else notify('No compatible save found');
      break;
    }
    case 'save':
    case 'saveSlot': save(false, Number(arg) || ui.slot); hud.modal(null); break;
    case 'menu': hud.showMenu(hasSave(), started, Array.from({ length: SLOT_COUNT }, (_, i) => slotSummary(i + 1)), { simple: ui.simple, pace: ui.pace }); break;
    case 'export': {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mmudzi-year-${state.year}.json`;
      a.click();
      URL.revokeObjectURL(url);
      notify('Save exported');
      break;
    }
    case 'import': hud.$('#import').click(); break;
    case 'dismissVictory': state.victoryShown = true; hud.modal(null); break;
    case 'help': hud.showHelp(); break;
    case 'closeHelp': hud.modal(null); break;
    case 'helpMode':
      ui.simple = arg !== 'full';
      hud.setSimple(ui.simple);
      storage(() => localStorage.setItem(MODE_KEY, ui.simple ? '1' : '0'), null);
      hud.showHelp();
      break;
    case 'mode':
      ui.simple = arg !== 'full';
      hud.setSimple(ui.simple);
      storage(() => localStorage.setItem(MODE_KEY, ui.simple ? '1' : '0'), null);
      if (!hud.$('#modal').hidden) hud.showMenu(hasSave(), started,
        Array.from({ length: SLOT_COUNT }, (_, i) => slotSummary(i + 1)), { simple: ui.simple, pace: ui.pace });
      break;
    case 'pace':
      ui.pace = arg === 'classic' ? 'classic' : 'relaxed';
      storage(() => localStorage.setItem(PACE_KEY, ui.pace), null);
      hud.showMenu(hasSave(), started,
        Array.from({ length: SLOT_COUNT }, (_, i) => slotSummary(i + 1)), { simple: ui.simple, pace: ui.pace });
      break;
    case 'log': hud.showLog(state); break;
    case 'ledger': hud.showLedger(state); break;
    case 'goals': hud.showGoals(state); break;
    case 'annualToggle': state.showAnnualReport = false; hud.modal(null); break;
    case 'mute': hud.setMuted(sound.toggle()); break;
    case 'closeModal': started = true; hud.modal(null); break;
    case 'speed': ui.speed = Number(arg); break;
    case 'mapMode': ui.mapMode = arg; break;
    case 'rotate': world.rotate(Number(arg) * Math.PI / 12); break;
    case 'zoom': world.zoom(Number(arg)); break;
    case 'resetCam': world.resetCamera(); break;
    case 'removeMode':
      if (ui.removing) stopEditing();
      else {
        ui.removing = 'road';
        ui.placing = null;
        ui.placeConfirm = false;
        ui.previewTile = null;
        hud.open = null;
      }
      syncPaintMode();
      break;
    case 'cancelMode': stopEditing(); break;
    case 'keepPlacing': ui.keepPlacing = !ui.keepPlacing; break;
    case 'undo':
      if (ui.undo.length) { state = ui.undo.pop(); refreshWorld(); draw(); notify('Undone'); }
      else notify('Nothing to undo');
      break;
    case 'open':
      hud.open = hud.open === arg || !arg ? null : arg;
      ui.placing = null;
      ui.removing = null;
      ui.placeConfirm = false;
      ui.previewTile = null;
      syncPaintMode();
      break;
    case 'closePanel': hud.open = null; break;
    case 'closeInspect': ui.selection = null; break;
    case 'place':
      ui.placing = arg;
      ui.selection = null;
      ui.placeConfirm = false;
      ui.previewTile = null;
      hud.open = null;
      syncPaintMode();
      break;
    case 'confirmPlace': {
      const t = ui.previewTile || ghostTile();
      if (!t || !ui.placing) break;
      snapshot();
      const result = attempt(sim.place(state, ui.placing, t.x, t.z));
      if (result.ok) {
        ui.placeConfirm = false;
        ui.previewTile = null;
        if (!ui.keepPlacing) stopEditing();
      }
      break;
    }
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
    case 'herd': attempt(sim.tradeLivestock(state, a, Number(b))); break;
    case 'ganyu': attempt(sim.setGanyu(state, Number(arg))); break;
    case 'drive': attempt(sim.healthDrive(state)); break;
    case 'spray': attempt(sim.sprayArmyworm(state)); break;
    case 'loan': attempt(sim.takeLoan(state, Number(arg))); break;
    case 'repay': attempt(sim.repayLoan(state, Number(arg))); break;
    case 'transport': attempt(sim.upgradeTransport(state)); break;
    case 'plough': attempt(sim.upgradePlough(state)); break;
    case 'energy': attempt(sim.upgradeEnergy(state)); break;
    case 'flag': attempt(sim.buyFlag(state, arg)); break;
    case 'levy': attempt(sim.setLevy(state, Number(arg))); break;
    case 'policy': attempt(sim.buyPolicy(state, arg)); break;
    case 'repair': attempt(sim.repair(state, Number(arg))); break;
    case 'upgrade': attempt(sim.upgradeBuilding(state, Number(arg))); break;
    case 'repairAll': attempt(sim.repairAll(state)); break;
    case 'sellAllCash': attempt(sim.sellAllCash(state)); break;
    case 'fertiliseAll': attempt(sim.fertiliseAll(state, arg !== '0')); break;
    case 'restWorn': attempt(sim.restWornFields(state)); break;
    case 'cancelConstruction': attempt(sim.cancelConstruction(state)); break;
    case 'demolish': attempt(sim.demolish(state, Number(arg))); ui.selection = null; break;
    case 'crop': attempt(sim.setCrop(state, Number(a), b)); break;
    case 'fallow': attempt(sim.toggleFallow(state, Number(arg))); break;
    case 'staff': attempt(sim.setStaff(state, Number(a), Number(b))); break;
    case 'autoStaff': attempt(sim.autoStaff(state, Number(arg))); break;
    case 'research': attempt(sim.startResearch(state, arg)); break;
    case 'civic': attempt(sim.launchCivic(state, arg)); break;
    case 'fertToggle': {
      const f = state.buildings.find((x) => x.id === Number(arg));
      if (f) f.fertilise = !f.fertilise;
      break;
    }
    default: break;
  }
  sound.cue(/sell|sellAllCash|loan|repay/.test(name) ? 'coin'
    : /place|build|upgrade|flag|start/.test(name) ? 'build'
    : /goals|closeModal/.test(name) ? 'star' : 'click');
  refreshWorld();
  draw();
}

// Where the ghost building sits for the current pointer position.
function ghostTile() {
  if (!ui.placing || !ui.hover) return null;
  const p = world.groundPoint(ui.hover.x, ui.hover.y);
  if (!p) return null;
  const d = sim.buildingDef(ui.placing) || ROAD_DEFS[ui.placing];
  return { x: Math.round(p.x - d.w / 2), z: Math.round(p.z - d.h / 2) };
}

const canvas = world.renderer.domElement;
const activePointers = new Set();
let down = null;
const dragPaint = (e) => {
  const isRoad = ROAD_DEFS[ui.placing];
  if (!down || down.button !== 0 || !(isRoad || ui.removing)) return false;
  const p = world.groundPoint(e.clientX, e.clientY);
  if (!p) return false;
  const x = Math.floor(p.x), z = Math.floor(p.z);
  const key = `${x},${z}`;
  if (down.painted.has(key)) return true;
  down.painted.add(key);
  if (!down.snapped) { snapshot(); down.snapped = true; }
  const result = ui.removing ? sim.removeRoad(state, x, z) : sim.place(state, ui.placing, x, z);
  if (result.ok) { down.dragged = true; refreshWorld(); draw(); }
  return true;
};
canvas.addEventListener('pointerdown', (e) => {
  sound.unlock();
  activePointers.add(e.pointerId);
  if (activePointers.size > 1) {
    if (down) down.multi = true;
    return;
  }
  down = {
    x: e.clientX, y: e.clientY, button: e.button, t: performance.now(),
    multi: false, moved: false, painted: new Set(), snapped: false, dragged: false,
  };
});
canvas.addEventListener('pointermove', (e) => {
  if (activePointers.size > 1) {
    if (down) down.moved = true;
    return;
  }
  ui.hover = { x: e.clientX, y: e.clientY };
  if (!down) return;
  const dist = Math.hypot(e.clientX - down.x, e.clientY - down.y);
  if (dist > 6) down.moved = true;
  // Touch placement of a building lets you slide the ghost with your finger.
  if (ui.touch && ui.placing && !isRoadType(ui.placing) && dist > 6) {
    ui.placeConfirm = false;
    ui.previewTile = null;
    draw(false);
    return;
  }
  if (dist > 6) dragPaint(e);
});
// A release without a matching press on the canvas (or after a pan) must not
// count as a click, so the pending press is always cleared.
canvas.addEventListener('pointercancel', (e) => {
  activePointers.delete(e.pointerId);
  down = null;
});
canvas.addEventListener('pointerup', (e) => {
  activePointers.delete(e.pointerId);
  if (!down) return;
  const durationMs = performance.now() - down.t;
  if (isTwoFingerCancel({ ...down, durationMs })) {
    stopEditing();
    hud.open = null;
    ui.selection = null;
    down = null;
    draw();
    return;
  }
  if (down.multi || activePointers.size > 0) { down = null; return; }
  ui.hover = { x: e.clientX, y: e.clientY };
  if (down.button === 2) { stopEditing(); down = null; draw(); return; }
  const dist = Math.hypot(e.clientX - down.x, e.clientY - down.y);
  if (down.dragged && dist > 6) dragPaint(e);
  if (down.dragged) {
    if (!e.shiftKey && !ui.keepPlacing) stopEditing();
    down = null;
    draw();
    return;
  }
  if (dist > 6) { down = null; return; }
  if (ui.removing) {
    const p = world.groundPoint(e.clientX, e.clientY);
    if (p) {
      snapshot();
      const result = attempt(sim.removeRoad(state, Math.floor(p.x), Math.floor(p.z)));
      if (result.ok && !e.shiftKey && !ui.keepPlacing) stopEditing();
    }
  } else if (ui.placing) {
    const t = ghostTile();
    if (!t) { down = null; return; }
    const mode = placementTap(ui, t, { touch: ui.touch, road: isRoadType(ui.placing) });
    if (mode === 'preview') {
      ui.previewTile = t;
      ui.placeConfirm = true;
      notify('Tap again to build here · drag to move · Cancel to stop');
      down = null;
      draw();
      return;
    }
    snapshot();
    const result = attempt(sim.place(state, ui.placing, t.x, t.z));
    ui.placeConfirm = false;
    ui.previewTile = null;
    if (result.ok && !e.shiftKey && !ui.keepPlacing) stopEditing();
  } else {
    hud.open = null;
    const villager = agents.pick(world.ray(e.clientX, e.clientY));
    const b = !villager && world.pickBuilding(e.clientX, e.clientY, state);
    ui.selection = villager ? { villager } : b ? { id: b.id } : null;
  }
  down = null;
  refreshWorld();
  draw();
});

hud.$('#import').addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const migrated = sim.migrate(JSON.parse(String(reader.result)));
      if (!migrated) throw new Error('bad save');
      begin(migrated);
      notify('Save imported');
    } catch { notify('That file is not a valid M’mudzi save'); }
    e.target.value = '';
  };
  reader.readAsText(file);
});

const minimap = document.getElementById('minimap');
minimap.addEventListener('click', (e) => {
  const r = minimap.getBoundingClientRect();
  world.focus(((e.clientX - r.left) / r.width) * sim.MAP_W, ((e.clientY - r.top) / r.height) * sim.MAP_H);
});

window.addEventListener('keydown', (e) => {
  sound.unlock();
  if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  // Let Space activate a focused button instead of also toggling pause.
  if (e.code === 'Space' && e.target.tagName === 'BUTTON') return;
  if (e.code === 'Space') { e.preventDefault(); ui.speed = ui.speed ? 0 : 1; }
  else if (e.key === '1') ui.speed = 1;
  else if (e.key === '2') ui.speed = 3;
  else if (e.key === '3') ui.speed = 8;
  else if (e.key === 'q' || e.key === 'Q') world.rotate(Math.PI / 12);
  else if (e.key === 'e' || e.key === 'E') world.rotate(-Math.PI / 12);
  else if (e.key === 'Home') world.resetCamera();
  else if (e.key === 't' || e.key === 'T') { action('open', 'tech'); return; }
  else if (e.key === 'm' || e.key === 'M') { action('open', 'materials'); return; }
  else if (e.key === 'c' || e.key === 'C') { action('open', 'civic'); return; }
  else if (e.key === 'g' || e.key === 'G') hud.showGoals(state);
  else if (e.key === 'x' || e.key === 'X') action('removeMode');
  else if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); action('undo'); }
  else if (e.key === 'Escape') {
    if (ui.placing || ui.removing) stopEditing();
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
  if (ui.placing && !sim.buildingDef(ui.placing) && !ROAD_DEFS[ui.placing]) ui.placing = null; // stale or unknown type
  let tip = '';
  const tile = ui.placeConfirm && ui.previewTile ? ui.previewTile : ghostTile();
  if (ui.placing) {
    const d = sim.buildingDef(ui.placing) || ROAD_DEFS[ui.placing];
    const place = tile ? sim.placementCheck(state, ui.placing, tile.x, tile.z) : { ok: false };
    const funds = sim.placementCost(state, ui.placing);
    world.showGhost(ui.placing, tile?.x ?? null, tile?.z ?? null, place.ok && funds.ok);
    const how = ui.touch
      ? ui.placeConfirm && !isRoadType(ui.placing) ? 'tap again to build here · drag to move'
        : isRoadType(ui.placing) ? 'tap or drag to lay road' : 'tap to choose a spot'
      : ROAD_DEFS[ui.placing] ? 'click or drag to lay road' : 'click to build';
    tip = `Placing <b>${d.name}</b> — ${!funds.ok ? funds.reason : tile && !place.ok ? place.reason : how} · ${ui.keepPlacing ? 'Keep placing is on' : ui.touch ? 'Cancel to stop' : 'Shift keeps placing · Esc cancels'}`;
  } else if (ui.removing) {
    world.showGhost(null);
    tip = ui.touch
      ? 'Removing roads/bridges — drag over tiles for a 50% refund · Cancel to stop'
      : 'Removing roads/bridges — click a tile for a 50% refund · Shift keeps removing · Esc cancels';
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
let saveSoon = false;
let cpuMs = 0;
let peakMs = 0;
let peakTag = '';
const parts = { sync: 0, sim: 0, agents: 0, hud: 0, map: 0 };
// The slowest frame since the badge last updated, and which part of it was to
// blame. If none of our own sections is big, the time went to the GPU (or to a
// garbage collection), which is exactly what the next bug report needs.
function noteFrame(ms, tags) {
  if (ms <= peakMs) return;
  peakMs = ms;
  let tag = 'gpu';
  let best = 8;
  for (const k of Object.keys(tags)) if (tags[k] > best) { best = tags[k]; tag = k; }
  peakTag = tag;
}
// A thrown error inside a requestAnimationFrame callback is fatal: the next
// frame is never requested and the picture freezes until the page is reloaded.
// Every frame therefore runs inside a guard, so a bug in one system costs one
// frame instead of the whole game.
function frame(now) {
  try {
    step(now);
  } catch (err) {
    last = now;
    loopErrors += 1;
    if (loopErrors <= 3) console.error(`frame ${loopErrors} failed:`, err);
  }
  requestAnimationFrame(frame);
}

function step(now) {
  // The governor sees the real frame time; the simulation gets a clamped one so
  // a long stall cannot teleport everybody across the map.
  const raw = (now - last) / 1000;
  const dt = Math.min(0.1, raw);
  last = now;
  time += dt;
  const t0 = performance.now();
  parts.sim = 0;
  parts.agents = 0;
  parts.hud = 0;
  parts.map = 0;
  parts.sync = syncWorld(raw > 0.05 || governor.fps < 40 ? 4 : 10);
  const speed = started && hud.$('#modal').hidden ? ui.speed : 0;
  ui.monthProgress += (dt * speed) / MONTH_SECONDS;
  if (ui.monthProgress >= 1) {
    ui.monthProgress = 0;
    const tier = state.tier;
    const year = state.year;
    const achievements = state.achievements.length;
    const simStart = performance.now();
    sim.advanceMonth(state);
    parts.sim = performance.now() - simStart;
    refreshWorld();
    // The save is a synchronous write to storage; doing it here made every
    // month tick a double spike. It happens at the end of the next frame.
    saveSoon = true;
    if (state.won && !state.victoryShown) { state.victoryShown = true; sound.cue('star'); hud.showVictory(state); }
    else if (state.tier > tier) { sound.cue('star'); hud.showGoals(state); }
    else if (state.achievements.length > achievements) sound.cue('star');
    else if (state.year > year && state.showAnnualReport) hud.showAnnual(state, year);
    else if (state.log[0]?.level === 'bad') sound.cue('error');
  }
  // Before the first choice the village idles gently behind the menu.
  const lively = started ? (ui.speed === 0 ? 0 : 1 + (ui.speed - 1) * 0.35) : 0.6;
  const mud = isRainy(state.month) ? TRANSPORT[state.transport].mud : 1;
  const agentsStart = performance.now();
  agents.update(dt, lively, mud);
  parts.agents = performance.now() - agentsStart;
  world.animate(dt, time, state);
  governor.sample(raw);
  sinceBadge += dt;
  if (sinceBadge > 0.5) {
    sinceBadge = 0;
    const used = world.renderer.info.render;
    badge.textContent = `${Math.round(governor.fps)} fps · ${governor.tier}${pinned ? '*' : ''}`
      + ` · ${used.calls} draws · ${Math.round(used.triangles / 1000)}k tris`
      + ` · cpu ${cpuMs < 10 ? cpuMs.toFixed(1) : Math.round(cpuMs)}ms`
      + ` · worst ${Math.round(peakMs)}ms (${peakTag || 'gpu'})`
      + (loopErrors ? ` · ⚠ ${loopErrors} err` : '');
    peakMs = 0;
    peakTag = '';
  }
  // Panels are redrawn on a budget: when frames are long, redrawing the HUD or
  // the minimap only makes them longer, so a struggling device gets them less
  // often instead of more.
  const strained = raw > 0.05 || governor.fps < 40;
  sinceHud += dt;
  const hudDue = sinceHud > (strained ? 0.7 : 0.3);
  if (hudDue) sinceHud = 0;
  sinceMap += dt;
  const mapDue = sinceMap > (strained ? 1.4 : 0.6);
  if (mapDue) sinceMap = 0;
  const hudStart = performance.now();
  if (hudDue || ui.placing) draw(hudDue);
  parts.hud = performance.now() - hudStart;
  const mapStart = performance.now();
  if (mapDue) drawMinimap(minimap, state, viewCorners(), ui.mapMode);
  parts.map = performance.now() - mapStart;
  // Our own script time, smoothed. If this is small while frames are long, the
  // time is going to the GPU, not to JavaScript.
  if (saveSoon && !document.hidden) {
    saveSoon = false;
    save(true);
  }
  cpuMs += (performance.now() - t0 - cpuMs) * 0.1;
  noteFrame(raw * 1000, parts);
}

refreshWorld();
const opening = state.buildings.find((b) => b.type === 'chigayo')
  ?? state.buildings.find((b) => b.progress >= 1)
  ?? state.buildings[0];
ui.selection = opening ? { id: opening.id } : null;
hud.showMenu(hasSave(), false, Array.from({ length: SLOT_COUNT }, (_, i) => slotSummary(i + 1)), { simple: ui.simple, pace: ui.pace });
draw();
requestAnimationFrame(frame);

window.__mmudzi = { get state() { return state; }, ui, world, action };
