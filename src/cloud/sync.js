// Sign-in and cloud saves through Supabase's web API.
//
// Every upload gets a new revision. An upload only replaces the revision this device
// last saw, so progress made on another device is never overwritten without asking.
const SESSION = 'mmudzi-cloud-session';
const META = 'mmudzi-cloud-meta';

class HttpError extends Error {
  constructor(status, body) {
    super(body.msg || body.error_description || body.message || `Server error ${status}`);
    this.status = status;
  }
}

export class CloudSync {
  // store: {get(key), set(key, value)} for JSON values.
  // game: {read() -> save or null, write(save), playing() -> boolean}
  constructor({ config, store, game, onChange = () => {}, fetch = globalThis.fetch.bind(globalThis) }) {
    Object.assign(this, { config, store, game, onChange, fetch });
    this.session = store.get(SESSION);
    this.meta = store.get(META) || { userId: null, rev: null, dirty: false };
    this.status = this.session ? 'pending' : 'signedOut';
    this.remote = null; // the other save, while there is a conflict
    this.error = '';
    this.edits = 0;
    this.queue = Promise.resolve();
  }

  get configured() {
    return Boolean(this.config.url && this.config.key);
  }

  setStatus(status, error = '') {
    this.status = status;
    this.error = error;
    this.onChange(status);
  }

  setMeta(changes) {
    Object.assign(this.meta, changes);
    this.store.set(META, this.meta);
  }

  setSession(data) {
    this.session = data && {
      access: data.access_token,
      refresh: data.refresh_token,
      expires: Date.now() + data.expires_in * 1000,
      userId: data.user.id,
      email: data.user.email,
    };
    this.store.set(SESSION, this.session);
  }

  // One operation at a time, so two uploads or token refreshes never race.
  run(task) {
    const next = this.queue.then(task);
    this.queue = next.catch(() => {});
    return next;
  }

  async request(path, { method = 'GET', body, token, headers } = {}) {
    const response = await this.fetch(this.config.url.replace(/\/$/, '') + path, {
      method,
      headers: {
        apikey: this.config.key,
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await response.text();
    let data = {};
    try { data = text ? JSON.parse(text) : {}; } catch { /* not JSON */ }
    if (!response.ok) throw new HttpError(response.status, data);
    return data;
  }

  async token() {
    if (this.session.expires - Date.now() < 60000) {
      try {
        this.setSession(await this.request('/auth/v1/token?grant_type=refresh_token', {
          method: 'POST', body: { refresh_token: this.session.refresh },
        }));
      } catch (err) {
        if ([400, 401, 403].includes(err.status)) {
          this.setSession(null);
          throw new Error('Please sign in again');
        }
        throw err;
      }
    }
    return this.session.access;
  }

  async authenticate(path, email, password) {
    try {
      const data = await this.run(() => this.request(path, { method: 'POST', body: { email, password } }));
      // With email confirmation switched on, a new account has no session yet.
      if (!data.access_token) return { ok: false, reason: 'Check your email to confirm the account, then sign in' };
      this.setSession(data);
      this.setStatus('pending');
      await this.sync();
      return { ok: true };
    } catch (err) {
      return { ok: false, reason: err.status ? err.message : 'Cannot reach the server. Check your internet' };
    }
  }

  signUp(email, password) {
    return this.authenticate('/auth/v1/signup', email, password);
  }

  signIn(email, password) {
    return this.authenticate('/auth/v1/token?grant_type=password', email, password);
  }

  // The village stays on this device.
  async signOut() {
    const token = this.session?.access;
    await this.run(() => {
      this.setSession(null);
      this.remote = null;
      this.setStatus('signedOut');
    });
    if (token) this.request('/auth/v1/logout?scope=local', { method: 'POST', token }).catch(() => {});
  }

  // Call after every local save.
  markDirty() {
    this.edits += 1;
    this.setMeta({ dirty: true });
    return this.sync();
  }

  sync() {
    if (!this.configured || !this.session) return Promise.resolve();
    return this.run(async () => {
      if (!this.session || this.status === 'conflict') return;
      try {
        await this.exchange();
      } catch (err) {
        this.setStatus(this.session ? 'offline' : 'signedOut', err.message);
      }
    });
  }

  async fetchRemote(token) {
    const rows = await this.request('/rest/v1/saves?select=rev,data,updated_at', { token });
    return rows[0] || null;
  }

  async exchange() {
    const token = await this.token();
    const { userId } = this.session;
    const remote = await this.fetchRemote(token);
    const sameUser = this.meta.userId === userId;

    if (remote && !(sameUser && this.meta.rev === remote.rev)) {
      // The cloud holds something this device has not seen.
      const safeToReplace = !this.game.read() || (sameUser && !this.meta.dirty && !this.game.playing());
      if (safeToReplace) {
        this.game.write(remote.data);
        this.setMeta({ userId, rev: remote.rev, dirty: false });
        this.setStatus('synced');
      } else {
        this.conflict(remote);
      }
      return;
    }

    const data = this.game.read();
    if (!data || (remote && !this.meta.dirty)) {
      this.setStatus('synced');
      return;
    }
    const edits = this.edits;
    const row = { user_id: userId, rev: crypto.randomUUID(), data, updated_at: new Date().toISOString() };
    const options = { token, body: row, headers: { Prefer: 'return=representation' } };
    let saved;
    try {
      saved = remote
        ? await this.request(`/rest/v1/saves?user_id=eq.${userId}&rev=eq.${remote.rev}`, { ...options, method: 'PATCH' })
        : await this.request('/rest/v1/saves', { ...options, method: 'POST' });
    } catch (err) {
      if (err.status !== 409) throw err;
      saved = [];
    }
    if (!saved.length) { // another device got there first
      this.conflict(await this.fetchRemote(token));
      return;
    }
    this.setMeta({ userId, rev: row.rev, dirty: this.edits !== edits });
    this.setStatus('synced');
  }

  conflict(remote) {
    this.remote = remote;
    this.setStatus('conflict');
  }

  // keep: 'cloud' loads the other save; 'device' uploads this one over it.
  async resolve(keep) {
    if (this.status !== 'conflict' || !this.remote) return null;
    const { remote } = this;
    this.remote = null;
    this.setMeta({ userId: this.session.userId, rev: remote.rev, dirty: keep === 'device' });
    if (keep === 'cloud') this.game.write(remote.data);
    this.setStatus('pending');
    await this.sync();
    return keep === 'cloud' ? remote.data : null;
  }
}
