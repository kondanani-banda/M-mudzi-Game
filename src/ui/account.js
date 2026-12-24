// The "keep my village on every device" dialogs.
import { MONTHS } from '../sim/data.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const btn = (action, label, arg = '') => `<button class="act" data-action="${action}" data-arg="${arg}">${label}</button>`;

const summary = (s) => (s && Number.isFinite(s.pop) && Number.isFinite(s.money)
  ? `Year ${Number(s.year)}, ${MONTHS[s.month] ?? ''} · tier ${Number(s.tier)} · ${s.pop.toLocaleString('en-US')} people · MK ${Math.round(s.money).toLocaleString('en-US')}`
  : 'No village');

const STATUS = {
  synced: ['up', '✔ Saved to your account'],
  pending: ['warn', 'Saving…'],
  offline: ['warn', 'Not uploaded yet. It will retry when you are online'],
  conflict: ['warn', 'Two different villages: choose which to keep'],
};

export function accountDialog(cloud, message = '') {
  let account;
  if (!cloud.configured) {
    account = '<p class="dim">Email sign-in has not been switched on for this copy of the game. You can still move your village with a save code.</p>';
  } else if (cloud.session) {
    const [cls, text] = STATUS[cloud.status] ?? STATUS.pending;
    account = `<p>Signed in as <b>${esc(cloud.session.email)}</b></p><p class="${cls}">${text}</p>
      ${cloud.error ? `<p class="dim">${esc(cloud.error)}</p>` : ''}
      <div class="buttons">${btn('syncNow', 'Sync now')}${btn('signOut', 'Sign out')}</div>`;
  } else {
    account = `<p>Sign in to continue your village on any phone or computer.</p>
      <label>Email <input id="email" type="email" autocomplete="email"></label>
      <label>Password <input id="password" type="password" autocomplete="current-password" minlength="6"></label>
      <div class="buttons">${btn('signIn', 'Sign in')}${btn('signUp', 'Create account')}</div>`;
  }
  return `<h2>My village on any device</h2><div class="account">
    ${message ? `<p class="warn">${esc(message)}</p>` : ''}${account}
    <hr><h4>Save code (no account needed)</h4>
    <p class="dim">Copy your code, send it to yourself (WhatsApp, email), then paste it on the other device.</p>
    <div class="buttons">${btn('copySave', 'Copy my save code')}</div>
    <label>Paste a save code <textarea id="savecode" rows="2"></textarea></label>
    <div class="buttons">${btn('restore', 'Load this village')}${btn('menu', 'Back')}</div></div>`;
}

export function conflictDialog(local, remote) {
  return `<h2>Which village do you want to keep?</h2>
    <p>Your account and this device have different progress. The one you do not choose is replaced.</p>
    <div class="starts">
      <button class="card" data-action="resolve" data-arg="cloud"><b>From your account</b><span>${summary(remote)}</span></button>
      <button class="card" data-action="resolve" data-arg="device"><b>On this device</b><span>${summary(local)}</span></button>
    </div>
    <div class="buttons">${btn('closeConflict', 'Decide later')}</div>`;
}
