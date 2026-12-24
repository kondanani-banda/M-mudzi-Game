import test from 'node:test';
import assert from 'node:assert/strict';
import { CloudSync } from '../src/cloud/sync.js';
import { fromSaveCode, toSaveCode } from '../src/cloud/savecode.js';
import * as sim from '../src/sim/game.js';

// A stand-in for the parts of Supabase the game uses.
function server() {
  const users = new Map();
  const rows = new Map();
  const net = { down: false };
  const fetch = async (url, { method, headers, body }) => {
    if (net.down) throw new Error('offline');
    const { pathname, searchParams } = new URL(url);
    const data = body && JSON.parse(body);
    const reply = (status, json) => ({ ok: status < 300, status, text: async () => JSON.stringify(json) });
    const session = (id, email) => ({ access_token: id, refresh_token: id, expires_in: 3600, user: { id, email } });
    if (pathname === '/auth/v1/signup') {
      users.set(data.email, { password: data.password, id: `u${users.size + 1}` });
      return reply(200, session(users.get(data.email).id, data.email));
    }
    if (pathname === '/auth/v1/token') {
      const user = users.get(data.email);
      return user?.password === data.password ? reply(200, session(user.id, data.email)) : reply(400, { msg: 'Invalid login' });
    }
    if (pathname === '/auth/v1/logout') return reply(200, {});
    const id = headers.Authorization.slice(7);
    const row = rows.get(id);
    if (method === 'GET') return reply(200, row ? [row] : []);
    if (method === 'POST') {
      if (row) return reply(409, { message: 'duplicate' });
    } else if (row?.rev !== searchParams.get('rev').slice(3)) return reply(200, []);
    rows.set(id, data);
    return reply(201, [data]);
  };
  return { fetch, rows, net };
}

function device(cloud) {
  const stored = {};
  const d = { save: null, playing: false };
  d.sync = new CloudSync({
    config: { url: 'https://example.test', key: 'k' },
    fetch: cloud.fetch,
    store: { get: (k) => stored[k] ?? null, set: (k, v) => { stored[k] = v; } },
    game: { read: () => d.save, write: (s) => { d.save = structuredClone(s); }, playing: () => d.playing },
  });
  d.play = (year) => { d.save = { year }; return d.sync.markDirty(); };
  return d;
}

test('progress follows the player from one device to another', async () => {
  const cloud = server();
  const laptop = device(cloud);
  await laptop.play(5);
  assert.ok((await laptop.sync.signUp('a@b.mw', 'secret1')).ok);
  const phone = device(cloud);
  assert.equal((await phone.sync.signIn('a@b.mw', 'wrong-one')).ok, false);
  assert.ok((await phone.sync.signIn('a@b.mw', 'secret1')).ok);
  assert.equal(phone.save.year, 5);
  await phone.play(6);
  await laptop.sync.sync();
  assert.equal(laptop.save.year, 6);
});

test('progress on two devices is never overwritten without asking', async () => {
  const cloud = server();
  const laptop = device(cloud);
  const phone = device(cloud);
  await laptop.play(1);
  await laptop.sync.signUp('a@b.mw', 'secret1');
  await phone.sync.signIn('a@b.mw', 'secret1');
  await phone.play(7);
  laptop.playing = true;
  await laptop.play(2);
  assert.equal(laptop.sync.status, 'conflict');
  assert.equal(cloud.rows.get('u1').data.year, 7);
  assert.equal((await laptop.sync.resolve('cloud')).year, 7);
  assert.equal(laptop.save.year, 7);
  await laptop.play(8);
  await phone.play(9); // the phone is now behind
  assert.equal(phone.sync.status, 'conflict');
  await phone.sync.resolve('device');
  assert.equal(cloud.rows.get('u1').data.year, 9);
});

test('offline play uploads later, and signing out keeps the village', async () => {
  const cloud = server();
  const phone = device(cloud);
  await phone.sync.signUp('a@b.mw', 'secret1');
  cloud.net.down = true;
  await phone.play(3);
  assert.equal(phone.sync.status, 'offline');
  cloud.net.down = false;
  await phone.sync.sync();
  assert.equal(cloud.rows.get('u1').data.year, 3);
  await phone.sync.signOut();
  assert.equal(phone.save.year, 3);
  assert.equal(phone.sync.status, 'signedOut');
});

test('save codes carry a whole village and reject rubbish', async () => {
  const s = sim.createGame('centre');
  for (let i = 0; i < 30; i++) sim.advanceMonth(s);
  const code = await toSaveCode(s);
  assert.ok(code.length < 30000, `${code.length}`);
  assert.deepEqual(await fromSaveCode(code, sim.SAVE_VERSION), JSON.parse(JSON.stringify(s)));
  assert.equal(await fromSaveCode('nonsense', sim.SAVE_VERSION), null);
  assert.equal(await fromSaveCode('MMUDZISAVE1-AAAA', sim.SAVE_VERSION), null);
});
