import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/game.js';
import {
  CHALLENGES, active, challengeStatus, proposeProject, startProgramme,
} from '../src/sim/nation.js';
import { LESSONS, answerLesson } from '../src/sim/civics.js';
import { fromCode, readSnapshot, toCode } from '../src/net/protocol.js';
import { Session } from '../src/net/trade.js';

test('every lesson is answerable, sourced and rewarded once', () => {
  const s = sim.createGame('centre');
  const money = s.money;
  for (const l of LESSONS) {
    assert.ok(l.options[l.answer] && l.source[1].startsWith('https://'), l.id);
    assert.equal(answerLesson(s, l.id, (l.answer + 1) % 3, sim.log).ok, false);
    assert.ok(answerLesson(s, l.id, l.answer, sim.log).ok);
    assert.ok(answerLesson(s, l.id, l.answer, sim.log).ok);
  }
  assert.equal(s.money, money + LESSONS.length * 100000);
  for (const c of CHALLENGES) assert.ok(LESSONS.some((l) => l.id === c.lesson), c.id);
});

test('programmes take time before they work', () => {
  const s = sim.createGame('centre');
  assert.ok(startProgramme(s, 'compost', sim.log).ok);
  assert.equal(startProgramme(s, 'compost', sim.log).ok, false);
  assert.equal(active(s, 'compost'), false);
  assert.equal(sim.fieldBags(s), 6);
  for (let i = 0; i < 3; i++) sim.advanceMonth(s);
  assert.equal(sim.fieldBags(s), 4);
});

test('a development fund project passes the committees then gets built', () => {
  const s = sim.createGame('centre');
  assert.ok(proposeProject(s, 'police', sim.log).ok);
  assert.equal(proposeProject(s, 'clinic', sim.log).ok, false);
  for (let i = 0; i < 4; i++) sim.advanceMonth(s);
  assert.equal(sim.countDone(s, 'police'), 0);
  for (let i = 0; i < 6; i++) sim.advanceMonth(s);
  assert.equal(sim.countDone(s, 'police'), 1);
});

test('solving a problem is rewarded once', () => {
  const s = sim.createGame('centre');
  s.buildings.push({ id: s.nextId++, type: 'latrine', x: 0, z: 0, progress: 1 });
  s.water = 100;
  assert.ok(challengeStatus(s).find((c) => c.id === 'health').met);
  sim.advanceMonth(s);
  sim.advanceMonth(s);
  assert.equal(s.solved.filter((id) => id === 'health').length, 1);
});

test('village codes round-trip and reject rubbish', () => {
  const s = sim.createGame('centre');
  const village = fromCode(toCode(s, 'Chitedze <b>'));
  assert.equal(village.buildings.length, s.buildings.length);
  assert.equal(village.name, 'Chitedze b');
  assert.equal(fromCode('hello'), null);
  assert.equal(fromCode('MMUDZI1-!!!'), null);
  const hostile = readSnapshot({ v: 1, buildings: [['__proto__', 1, 1], ['hut', -5, 1], ['hut', 1.5, 1], null], pop: 'x', month: 99 });
  assert.deepEqual(hostile.buildings, []);
  assert.equal(hostile.month, 11);
});

function pair() {
  const games = [sim.createGame('centre'), sim.createGame('village')];
  const queue = [];
  const sessions = games.map((g, i) => new Session({
    send: (m) => queue.push([1 - i, JSON.parse(JSON.stringify(m))]),
    game: () => g, name: () => `V${i}`, onChange() {},
  }));
  const flush = () => { while (queue.length) { const [to, m] = queue.shift(); sessions[to].handle(m); } };
  return { games, sessions, flush, queue };
}

test('a trade moves goods and money between both villages exactly once', () => {
  const { games: [a, b], sessions: [sa, sb], flush } = pair();
  sa.hello(); sb.hello(); flush();
  assert.equal(sa.partner.name, 'V1');
  const before = [a.stock.maize, a.money, b.stock.maize, b.money];
  assert.ok(sa.offer('sell', 'maize', 1000, 500000).ok);
  flush();
  assert.ok(sb.accept().ok);
  assert.equal(sb.accept().ok, false);
  flush();
  assert.deepEqual([a.stock.maize, a.money, b.stock.maize, b.money],
    [before[0] - 1000, before[1] + 500000, before[2] + 1000, before[3] - 500000]);
  // and the other direction
  assert.ok(sb.offer('buy', 'tobacco', 100, 200000).ok);
  flush();
  assert.ok(sa.accept().ok);
  flush();
  assert.equal(b.stock.tobacco, 100);
  assert.equal(a.stock.tobacco, 1700);
});

test('failed or interrupted trades give everything back', () => {
  const { games: [a, b], sessions: [sa, sb], flush, queue } = pair();
  const money = b.money;
  sa.offer('sell', 'maize', 1000, 500000);
  flush();
  sb.accept();
  a.stock.maize = 0; // sold elsewhere before the reply arrived
  flush();
  assert.equal(b.money, money);
  sa.offer('sell', 'tobacco', 100, 400000);
  flush();
  sb.accept();
  queue.length = 0; // connection lost
  sb.close();
  assert.equal(b.money, money);
  assert.equal(sa.offer('sell', 'maize', 5, 5).ok, false);
  assert.equal(sb.offer('buy', 'maize', -5, 5).ok, false);
});
