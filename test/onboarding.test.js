import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/game.js';
import { HUD } from '../src/ui/hud.js';

function fakeDOM() {
  const store = new Map();
  const el = (sel) => {
    if (!store.has(sel)) store.set(sel, {
      _html: '', hidden: false, offsetHeight: 36, title: '', value: '', dataset: {},
      style: { setProperty() {}, width: '' },
      classList: { toggle() {} },
      addEventListener() {}, click() {}, blur() {},
      querySelectorAll() { return []; },
      get innerHTML() { return this._html; },
      set innerHTML(v) { this._html = v; },
    });
    return store.get(sel);
  };
  const root = {
    _html: '', dataset: {},
    addEventListener() {},
    querySelector: el,
    querySelectorAll() { return []; },
    get innerHTML() { return this._html; },
    set innerHTML(v) { this._html = v; },
  };
  return { root, store };
}

globalThis.document = { documentElement: { style: { setProperty() {} } }, activeElement: null };
const clean = (html) => !/(undefined|NaN)/.test(html);

test('relaxed pace is gentler without changing the classic simulation', () => {
  const classic = sim.createGame('village', 265);
  const relaxed = sim.createGame('village', 265, { relaxed: true });
  assert.equal(classic.relaxed, false);
  assert.equal(relaxed.relaxed, true);
  assert.ok(relaxed.stock.maize > classic.stock.maize);
  assert.ok(relaxed.droughtRisk < classic.droughtRisk);
  assert.ok(relaxed.floodRisk < classic.floodRisk);
  for (let i = 0; i < 36; i++) {
    sim.advanceMonth(classic);
    sim.advanceMonth(relaxed);
  }
  assert.ok(Number.isFinite(relaxed.pop) && Number.isFinite(relaxed.money));
  assert.ok(relaxed.happiness >= 0 && relaxed.hunger >= 0);
  const migrated = sim.migrate(JSON.parse(JSON.stringify(relaxed)));
  assert.equal(sim.loadGame(migrated)?.relaxed, true);
});

test('simple interface shows a next step, five stats and a short alert list', () => {
  const { root, store } = fakeDOM();
  const hud = new HUD(root, { action() {}, unlock() {} });
  hud.setSimple(true);
  assert.equal(root.dataset.mode, 'simple');
  const state = sim.createGame('village', 265, { relaxed: true });
  sim.advanceMonth(state);
  const ui = { speed: 1, monthProgress: 0.2, tip: '', selection: null };
  hud.update(state, ui);
  assert.ok(clean(store.get('#stats').innerHTML));
  assert.equal((store.get('#stats').innerHTML.match(/class="stat[^"]*advanced"/g) || []).length, 10);
  assert.ok(store.get('#objective').innerHTML.includes('<b>Next:</b>'));
  assert.ok(store.get('#objective').innerHTML.includes('data-action='));
  assert.ok(root.innerHTML.includes('id="quick"'));
  assert.ok(root.innerHTML.includes('data-action="mode" data-arg="full"'));
  const alerts = store.get('#alerts').innerHTML;
  assert.ok((alerts.match(/class="alert /g) || []).length <= 2, 'at most two simple alerts');
  assert.ok(clean(alerts));

  hud.setSimple(false);
  assert.equal(root.dataset.mode, 'full');
  hud.update(state, ui);
  assert.ok(store.get('#objective').innerHTML.includes('All goals'));
});

test('start menu and beginner guide explain the game in plain language', () => {
  const { root, store } = fakeDOM();
  const hud = new HUD(root, { action() {}, unlock() {} });
  hud.setSimple(true);
  hud.showMenu(false, false, ['Empty', 'Empty', 'Empty'], { simple: true, pace: 'relaxed' });
  const menu = store.get('#modal').innerHTML;
  assert.ok(clean(menu));
  assert.ok(menu.includes('Start a Village'));
  assert.ok(menu.includes('How to play in 30 seconds'));
  assert.ok(menu.includes('data-action="pace" data-arg="relaxed"'));
  const [visible] = menu.split('<details class="more-starts">');
  assert.ok(!visible.includes('data-action="start" data-arg="campaign"'), 'advanced starts are tucked away');
  hud.showHelp();
  assert.equal(hud.modalKind, 'dialog');
  const help = store.get('#modal').innerHTML;
  assert.ok(clean(help));
  assert.ok(help.includes('Nov–Dec'));
  assert.ok(help.includes('data-action="helpMode"'));
  assert.ok(help.includes('data-action="replayGuide"'));

  hud.showMenu(false, true, ['Empty', 'Empty', 'Empty'], { simple: true, pace: 'relaxed' });
  assert.equal(hud.modalKind, 'menu');

  hud.modal(null);
  assert.equal(hud.modalKind, null);

  const modal = store.get('#modal');
  modal.hidden = true;
  const startState = sim.createGame('village', 265, { relaxed: true });
  hud.update(startState, { speed: 1, monthProgress: 0, tip: '', selection: null, guideStep: 0 });
  assert.equal(store.get('#guide').hidden, false);
  assert.ok(clean(store.get('#guide').innerHTML));
  assert.ok(store.get('#guide').innerHTML.includes('Pointer 1 of'));
});
