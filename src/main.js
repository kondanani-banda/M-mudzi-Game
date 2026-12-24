import './style.css';
import { CLOUD } from './cloud/config.js';
import { fromSaveCode, isSave, toSaveCode } from './cloud/savecode.js';
import { CloudSync } from './cloud/sync.js';
import { accountDialog, conflictDialog } from './ui/account.js';
import { App } from '@capacitor/app';
import { answerLesson } from './sim/civics.js';
import { proposeProject, startProgramme } from './sim/nation.js';
import { connect } from './net/online.js';
import { cleanName, fromCode, toCode } from './net/protocol.js';
import { Session } from './net/trade.js';
import * as sim from './sim/game.js';
import { BUILDINGS, isRainy, TRANSPORT } from './sim/data.js';
import { World } from './render/scene.js';
import { Agents } from './render/agents.js';
import { HUD } from './ui/hud.js';
import { drawMinimap } from './ui/minimap.js';

const SAVE_KEY = 'mmudzi-save';
const MONTH_SECONDS = 20;

let state = sim.createGame('centre');
const ui = { speed: 1, mapMode: 'map', selection: null, placing: null, hover: null, tip: '', monthProgress: 0, drafts: {}, net: { status: 'idle', code: '', error: '', link: null, session: null } };
const NAME_KEY = 'mmudzi-village-name';
try { ui.drafts.name = localStorage.getItem(NAME_KEY) || 'My Village'; } catch { ui.drafts.name = 'My Village'; }
let visiting = null; // another player's village, shown read-only
let started = false;
let toast = { text: '', until: 0 };

const stage = document.getElementById('stage');
const QUALITY_KEY = 'mmudzi-quality';
let preference = 'auto';
try { preference = localStorage.getItem(QUALITY_KEY) || 'auto'; } catch { /* storage blocked */ }

let world;
try {
  world = new World(stage, preference !== 'low');
} catch (err) {
  document.getElementById('hud').innerHTML = '<div id="modal"><div class="box dialog"><h2>3D graphics unavailable</h2><p>M’mudzi needs WebGL. Please enable hardware acceleration or try another browser.</p></div></div>';
  throw err;
}
const agents = new Agents(world);

// Which graphics chip is drawing? Software drawing is far too slow for full detail.
const gl = world.renderer.getContext();
const info = gl.getExtension('WEBGL_debug_renderer_info');
const gpu = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown');
const softwareGpu = /swiftshader|basic render|llvmpipe|software/i.test(gpu);
const graphics = { preference, gpu, softwareGpu, fps: 0 };

function setQuality(choice) {
  graphics.preference = choice;
  try { localStorage.setItem(QUALITY_KEY, choice); } catch { /* storage blocked */ }
  world.setQuality(choice !== 'auto' ? choice : softwareGpu ? 'low' : 'medium');
}
setQuality(preference);
const hud = new HUD(document.getElementById('hud'), { action, draft });

function draft(key, value) {
  ui.drafts[key] = value;
  if (key === 'name') {
    try { localStorage.setItem(NAME_KEY, value); } catch { /* storage blocked */ }
  }
}

const villageName = () => cleanName(ui.drafts.name);

function disconnect(message = '') {
  const { net } = ui;
  net.session?.close();
  net.link?.close();
  Object.assign(net, { status: 'idle', code: '', error: message, link: null, session: null });
  if (visiting?.online) returnHome();
}

function goOnline(code) {
  disconnect();
  const { net } = ui;
  net.status = 'connecting';
  const link = connect({
    code,
    onCode: (room) => { net.status = 'waiting'; net.code = room; draw(); },
    onOpen: () => { net.status = 'connected'; net.session.hello(); draw(); },
    onData: (data) => { net.session?.handle(data); draw(); },
    onClose: () => { disconnect('The other village disconnected'); draw(); },
    onError: (message) => { disconnect(message); draw(); },
  });
  net.link = link;
  net.session = new Session({
    send: link.send,
    game: () => state,
    name: villageName,
    onChange: () => {
      // Keep a live visit up to date as the friend builds.
      if (visiting?.online && net.session?.partner) show(net.session.partner, true, false);
      draw();
    },
  });
}

// Let the friend see changes to this village.
setInterval(() => { if (ui.net.status === 'connected') ui.net.session.hello(); }, 8000);

function show(village, online, reset = true) {
  visiting = { ...village, online };
  if (reset) {
    Object.assign(ui, { selection: null, placing: null });
    hud.open = null;
    world.clear();
    agents.reset();
    world.resetCamera();
  }
  refreshWorld();
  const banner = document.getElementById('visit');
  banner.hidden = false;
  banner.innerHTML = '<span></span><button class="act" data-action="home">Return home</button>';
  banner.firstChild.textContent = `Visiting ${village.name} · ${village.pop.toLocaleString('en-US')} people · tier ${village.tier} · ${village.solved} problems solved`;
}

function returnHome() {
  if (!visiting) return;
  visiting = null;
  document.getElementById('visit').hidden = true;
  world.clear();
  agents.reset();
  world.resetCamera();
  refreshWorld();
}

function showMenu() {
  hud.showMenu(hasSave(), started, { ...graphics, level: world.quality });
}

function storage(fn, fallback) {
  try { return fn(); } catch { return fallback; }
}
const hasSave = () => storage(() => Boolean(localStorage.getItem(SAVE_KEY)), false);
const readSave = () => storage(() => {
  const data = JSON.parse(localStorage.getItem(SAVE_KEY));
  return isSave(data, sim.SAVE_VERSION) ? data : null;
}, null);
const writeSave = (data) => storage(() => (localStorage.setItem(SAVE_KEY, JSON.stringify(data)), true), false);

// window.__cloudConfig lets tests use a stand-in server.
const cloud = new CloudSync({
  config: window.__cloudConfig || CLOUD,
  store: {
    get: (key) => storage(() => JSON.parse(localStorage.getItem(key)), null),
    set: (key, value) => storage(() => localStorage.setItem(key, JSON.stringify(value)), null),
  },
  game: {
    read: readSave,
    write: (data) => { if (isSave(data, sim.SAVE_VERSION)) writeSave(data); },
    playing: () => started,
  },
  onChange: onCloud,
});

// Dialogs are only redrawn when something happens, so typing is never wiped.
let cloudStatus = cloud.status;
function onCloud(status) {
  const changed = status !== cloudStatus;
  cloudStatus = status;
  if (!changed) return;
  if (status === 'conflict') askWhich();
  else if (hud.$('#modal .account')) showAccount();
  else if (status === 'synced' && !started && hud.$('#modal [data-action="start"]')) showMenu();
}

const showAccount = (message) => hud.modal(accountDialog(cloud, message));

function askWhich() {
  ui.speed = 0;
  hud.modal(conflictDialog(started ? state : readSave(), cloud.remote?.data));
}

async function sign(method) {
  const email = hud.$('#email')?.value.trim();
  const password = hud.$('#password')?.value;
  if (!email || !password || password.length < 6) {
    notify('Enter your email and a password of 6 or more characters');
    return;
  }
  if (started) save(true);
  notify('Connecting…');
  const result = await cloud[method](email, password);
  if (cloud.status !== 'conflict') showAccount(result.ok ? '' : result.reason);
}

async function copySave() {
  if (started) save(true);
  const data = readSave();
  if (!data) return notify('There is no village to copy yet');
  const code = await toSaveCode(data);
  const manual = () => window.prompt('Copy this save code', code);
  if (!navigator.clipboard) return manual();
  return navigator.clipboard.writeText(code).then(() => notify('Save code copied'), manual);
}

async function restore() {
  const data = await fromSaveCode(hud.$('#savecode')?.value, sim.SAVE_VERSION);
  if (!data) return notify('That save code is not valid');
  if (hasSave() && !window.confirm('Replace the village saved on this device?')) return undefined;
  begin(sim.upgradeSave(data));
  save(true);
  return notify('Village loaded');
}

function save(quiet) {
  const ok = writeSave(state);
  if (ok) cloud.markDirty();
  if (!quiet) notify(ok ? 'Game saved' : 'Saving is blocked in this browser');
}

function notify(text) {
  toast = { text, until: performance.now() + 2600 };
}

function begin(next) {
  disconnect();
  returnHome();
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

const shown = () => visiting || state;

function refreshWorld() {
  world.sync(shown());
  agents.sync(shown());
}

const attempt = (result) => {
  if (result && !result.ok) notify(result.reason);
  return result;
};

function action(name, arg) {
  const [a, b] = String(arg ?? '').split(':');
  switch (name) {
    case 'start':
      if (hasSave() && !window.confirm('Start again? This replaces your saved village, on your account too.')) break;
      begin(sim.createGame(arg, (Date.now() % 100000) + 1));
      break;
    case 'account': showAccount(); break;
    case 'signIn': sign('signIn'); break;
    case 'signUp': sign('signUp'); break;
    case 'signOut': cloud.signOut(); break;
    case 'syncNow':
      if (started) save(true);
      else cloud.sync();
      break;
    case 'resolve':
      cloud.resolve(arg).then((data) => {
        if (data && isSave(data, sim.SAVE_VERSION)) begin(sim.upgradeSave(data));
        else if (cloud.status !== 'conflict') showAccount();
      });
      break;
    case 'closeConflict': hud.modal(null); if (!started) showMenu(); break;
    case 'copySave': copySave(); break;
    case 'restore': restore(); break;
    case 'load': {
      const data = storage(() => JSON.parse(localStorage.getItem(SAVE_KEY)), null);
      if (data?.version === sim.SAVE_VERSION) begin(sim.upgradeSave(data));
      else notify('No compatible save found');
      break;
    }
    case 'save': save(); hud.modal(null); break;
    case 'menu': showMenu(); break;
    case 'quality':
      setQuality(arg);
      if (!hud.$('#modal').hidden) showMenu();
      break;
    case 'log': hud.showLog(state); break;
    case 'goals': hud.showGoals(state); break;
    case 'closeModal': started = true; hud.modal(null); break;
    case 'lesson': hud.showLesson(state, arg); break;
    case 'answer': {
      const result = attempt(answerLesson(state, a, Number(b), sim.log));
      if (result.ok) { hud.showLesson(state, a); notify('Correct! Zikomo.'); }
      break;
    }
    case 'programme': attempt(startProgramme(state, arg, sim.log)); break;
    case 'propose': attempt(proposeProject(state, arg, sim.log)); break;
    case 'host': goOnline(''); break;
    case 'join':
      if ((ui.drafts.room || '').trim().length === 6) goOnline(ui.drafts.room);
      else notify('Enter the 6-letter code');
      break;
    case 'leave': disconnect(); break;
    case 'offer':
      attempt(ui.net.session?.offer(arg, ui.drafts.good || 'maize', Number(ui.drafts.kg), Number(ui.drafts.price)));
      break;
    case 'accept': attempt(ui.net.session?.accept()); break;
    case 'decline': ui.net.session?.decline(); break;
    case 'greet': ui.net.session?.greet(Number(arg)); break;
    case 'copyCode': {
      const code = toCode(state, villageName());
      const manual = () => window.prompt('Copy this code and send it to your friend', code);
      if (navigator.clipboard) navigator.clipboard.writeText(code).then(() => notify('Village code copied'), manual);
      else manual();
      break;
    }
    case 'visit': {
      const village = arg === 'online' ? ui.net.session?.partner : fromCode(ui.drafts.code);
      if (village) show(village, arg === 'online');
      else notify('That village code is not valid');
      break;
    }
    case 'home': returnHome(); break;
    case 'confirmBuild': tryBuild(); break;
    case 'speed': ui.speed = Number(arg); break;
    case 'mapMode': ui.mapMode = arg; break;
    case 'open':
      hud.open = hud.open === arg || !arg ? null : arg;
      ui.placing = null;
      break;
    case 'closePanel': hud.open = null; break;
    case 'closeInspect': ui.selection = null; break;
    case 'place':
      returnHome();
      ui.hover = null;
      ui.placing = arg;
      ui.selection = null;
      hud.open = null;
      break;
    case 'goto': {
      returnHome();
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
canvas.addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
  if (down.button === 2) { ui.placing = null; draw(); return; }
  if (visiting) return;
  ui.hover = { x: e.clientX, y: e.clientY };
  ui.touch = e.pointerType === 'touch';
  if (ui.placing) {
    // On a touch screen the first tap previews; the button confirms.
    if (!ui.touch) tryBuild(e.shiftKey);
  } else {
    hud.open = null;
    const villager = agents.pick(world.ray(e.clientX, e.clientY));
    const b = !villager && world.pickBuilding(e.clientX, e.clientY, state);
    ui.selection = villager ? { villager } : b ? { id: b.id } : null;
  }
  refreshWorld();
  draw();
});

function tryBuild(keep = false) {
  const t = ghostTile();
  if (!t) return;
  const result = attempt(sim.build(state, ui.placing, t.x, t.z));
  if (result.ok && !keep) ui.placing = null;
}

const minimap = document.getElementById('minimap');
minimap.addEventListener('click', (e) => {
  const r = minimap.getBoundingClientRect();
  world.focus(((e.clientX - r.left) / r.width) * sim.MAP_W, ((e.clientY - r.top) / r.height) * sim.MAP_H);
});

window.addEventListener('keydown', (e) => {
  if (/SELECT|INPUT|TEXTAREA/.test(e.target.tagName)) return;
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
window.addEventListener('resize', () => world.resize());

// Android may close a background app without warning.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) cloud.sync(); // another device may have played meanwhile
  else if (started) save(true);
});
window.addEventListener('online', () => cloud.sync());

// The Android back button closes whatever is open before leaving the game.
App.addListener('backButton', () => {
  if (hud.open) hud.open = null;
  else if (ui.placing) ui.placing = null;
  else if (ui.selection) ui.selection = null;
  else if (visiting) returnHome();
  else if (!hud.$('#modal').hidden && started) hud.modal(null);
  else if (hud.$('#modal').hidden) showMenu();
  else App.minimizeApp();
  draw();
}).catch(() => {});

function draw() {
  let tip = '';
  const tile = ghostTile();
  if (ui.placing) {
    const d = BUILDINGS[ui.placing];
    const place = tile ? sim.canPlace(state, ui.placing, tile.x, tile.z) : { ok: false };
    const funds = sim.affordability(state, ui.placing);
    world.showGhost(ui.placing, tile?.x ?? null, tile?.z ?? null, place.ok && funds.ok);
    const how = ui.touch ? 'tap the ground, then “Build here”' : 'click to build · Shift keeps placing · Esc cancels';
    tip = `Placing <b>${d.name}</b> — ${!funds.ok ? funds.reason : tile && !place.ok ? place.reason : how}`;
  } else {
    world.showGhost(null);
  }
  if (toast.until > performance.now()) tip = toast.text;
  ui.tip = tip;
  document.getElementById('confirm').hidden = !(ui.placing && ui.touch && tile);
  if (ui.selection?.id && !state.buildings.some((b) => b.id === ui.selection.id)) ui.selection = null;
  world.showSelection(ui.selection?.id ? state.buildings.find((b) => b.id === ui.selection.id) : null);
  hud.update(state, ui);
}

function viewCorners() {
  const r = canvas.getBoundingClientRect();
  return [[0.02, 0.2], [0.98, 0.2], [0.98, 0.98], [0.02, 0.98]]
    .map(([x, y]) => world.groundPoint(r.left + r.width * x, r.top + r.height * y))
    .filter(Boolean);
}

let last = performance.now();
let time = 0;
let sinceHud = 1;
let frames = 0;
let sampleStart = last;
let slowSamples = 0;

// In automatic mode, lower the detail if the frame rate stays poor.
function measure(now) {
  frames += 1;
  if (now - sampleStart < 2000) return;
  graphics.fps = Math.round((frames * 1000) / (now - sampleStart));
  frames = 0;
  sampleStart = now;
  slowSamples = graphics.fps < 28 && !document.hidden ? slowSamples + 1 : 0;
  if (graphics.preference === 'auto' && slowSamples >= 2 && world.quality !== 'low') {
    world.setQuality('low');
    slowSamples = 0;
    notify('Graphics lowered to keep the game smooth');
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  if (now - last < 14) return; // no need to draw faster than 60 times a second
  const elapsed = Math.min(1, (now - last) / 1000);
  const dt = Math.min(0.1, elapsed);
  last = now;
  time += dt;
  measure(now);
  const speed = started && hud.$('#modal').hidden ? ui.speed : 0;
  // The calendar follows real time, even when frames are slow.
  ui.monthProgress += (elapsed * speed) / MONTH_SECONDS;
  if (ui.monthProgress >= 1) {
    ui.monthProgress = 0;
    const tier = state.tier;
    sim.advanceMonth(state);
    if (!visiting) refreshWorld();
    save(true);
    if (state.tier > tier) hud.showGoals(state);
  }
  // Before the first choice the village idles gently behind the menu.
  const lively = started ? (ui.speed === 0 ? 0 : 1 + (ui.speed - 1) * 0.35) : 0.6;
  const mud = isRainy(shown().month) ? TRANSPORT[shown().transport].mud : 1;
  agents.update(dt, lively, mud);
  world.animate(dt, time, shown());
  sinceHud += dt;
  if (sinceHud > 0.2 || ui.placing) {
    sinceHud = 0;
    draw();
    drawMinimap(minimap, shown(), viewCorners(), ui.mapMode);
  }
}

refreshWorld();
ui.selection = { id: state.buildings.find((b) => b.type === 'chigayo').id };
showMenu();
draw();
requestAnimationFrame(frame);

window.__mmudzi = { get state() { return state; }, get visiting() { return visiting; }, ui, world, action };

cloud.sync();
