// Panels for national problems, government, lessons and other villages.
import { BUILDINGS, GOODS } from '../sim/data.js';
import * as sim from '../sim/game.js';
import {
  PROGRAMMES, PROJECTS, PROJECT_STAGES, active, challengeStatus, financialYear,
} from '../sim/nation.js';
import { LESSONS } from '../sim/civics.js';
import { GREETINGS } from '../net/protocol.js';

const { fmt } = sim;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const btn = (action, label, { arg = '', off = false, cls = '' } = {}) =>
  `<button class="act ${cls}" data-action="${action}" data-arg="${arg}" ${off ? 'disabled' : ''}>${label}</button>`;

function programme(state, key) {
  const p = PROGRAMMES[key];
  const months = state.programmes[key];
  const status = months === undefined ? btn('programme', `Start: MK ${fmt(p.cost)}`, { arg: key, off: state.money < p.cost })
    : active(state, key) ? '<b class="up">✔ Working</b>' : `<b class="warn">Taking root: ${months}/${p.months} months</b>`;
  return `<div class="item"><b>${p.name}</b><p>${p.desc}</p><p class="dim">Takes ${p.months} month${p.months > 1 ? 's' : ''} · Evidence: ${p.evidence}</p>${status}</div>`;
}

function problems(state) {
  return ['Problems & Solutions', `<p class="dim">Real challenges Malawi faces. Solve one in your village to earn a district award. Solutions take time, and no single one fixes everything.</p>
    ${challengeStatus(state).map((c) => `<div class="item ${c.met ? 'met' : ''}">
      <b>${c.solved ? '★' : '○'} ${c.title}</b><p>${c.problem}</p><p><em>What helps:</em> ${c.fixes}</p>
      <p class="${c.met ? 'up' : 'warn'}">${c.met ? 'Under control' : `To solve: ${c.goal}`}</p>
      ${btn('lesson', 'Learn why', { arg: c.lesson })}</div>`).join('')}
    <h4>Programmes you can start</h4>${Object.keys(PROGRAMMES).map((k) => programme(state, k)).join('')}`];
}

function government(state) {
  const p = state.project;
  const usedThisYear = state.lastProjectYear === financialYear(state);
  return ['How your village is governed', `
    <div class="chain"><span>You: Village Head</span><span>VDC</span><span>ADC (T/A area)</span><span>District Council</span><span>Ministries &amp; Parliament</span></div>
    <div class="row"><span>National financial year</span><b>April to March</b></div>
    <div class="row"><span>Forex and fuel</span><b class="${state.forexShort ? 'down' : 'up'}">${state.forexShort ? 'Shortage' : 'Available'}</b></div>
    <div class="row"><span>Imported costs</span><b class="${state.costIndex > 1.05 ? 'warn' : ''}">+${Math.round((state.costIndex - 1) * 100)}% above normal</b></div>
    <hr><h4>Constituency Development Fund</h4>
    <p class="dim">Hold a VDC meeting and ask for one project a year. It is free to the village, but it must pass each committee, so it takes months.</p>
    ${p ? `<p class="warn">${BUILDINGS[p.type].name}</p><ol class="steps">${PROJECT_STAGES.map((s, i) => `<li class="${i <= p.stage ? 'up' : 'dim'}">${s}</li>`).join('')}</ol>`
    : usedThisYear ? '<p class="warn">This year’s proposal has been used. Wait for April.</p>'
      : `<div class="buttons">${PROJECTS.map((t) => btn('propose', BUILDINGS[t].name, { arg: t, off: BUILDINGS[t].tier > state.tier })).join('')}</div>`}
    <hr><div class="buttons">${btn('lesson', 'Who runs the country?', { arg: 'arms' })}${btn('lesson', 'Village to Boma', { arg: 'local' })}${btn('lesson', 'The national budget', { arg: 'budget' })}${btn('lesson', 'The CDF', { arg: 'cdf' })}</div>`];
}

function lessons(state) {
  const topics = [...new Set(LESSONS.map((l) => l.topic))];
  return [`Lessons (${state.lessons.length}/${LESSONS.length})`, `<p class="dim">Read a card and answer its question to earn MK 100,000. Works offline.</p>
    ${topics.map((t) => `<h4>${t}</h4>${LESSONS.filter((l) => l.topic === t).map((l) =>
    `<button class="card" data-action="lesson" data-arg="${l.id}"><b>${state.lessons.includes(l.id) ? '✔ ' : ''}${l.title}</b></button>`).join('')}`).join('')}`];
}

export function lessonDialog(state, id) {
  const l = LESSONS.find((x) => x.id === id);
  const done = state.lessons.includes(id);
  return `<h2>${l.title}</h2><p class="lesson">${l.text}</p>
    <p><b>${l.question}</b></p>
    <div class="buttons column">${l.options.map((o, i) => btn('answer', `${done && i === l.answer ? '✔ ' : ''}${o}`, { arg: `${l.id}:${i}` })).join('')}</div>
    <p class="dim">Source: <a href="${l.source[1]}" target="_blank" rel="noopener">${l.source[0]}</a> · checked December 2026</p>
    <div class="buttons">${btn('closeModal', 'Close')}</div>`;
}

function tradeBox(state, session) {
  const { incoming, outgoing, held } = session;
  const describe = (o, mine) => {
    return `${mine ? 'You' : 'They'} ${o.side === 'sell' ? 'sell' : 'buy'} ${fmt(o.kg)} kg ${GOODS[o.good].name} for MK ${fmt(o.price)}`;
  };
  return `${incoming ? `<div class="item met"><b>Offer for you</b><p>${describe(incoming, false)}</p>
      <div class="buttons">${btn('accept', held ? 'Waiting…' : 'Accept', { off: Boolean(held) })}${btn('decline', 'Decline', { off: Boolean(held) })}</div></div>` : ''}
    <h4>Make an offer</h4>
    <label>Goods <select data-draft="good">${Object.entries(GOODS).map(([k, g]) => `<option value="${k}">${g.name} (you have ${fmt(state.stock[k])} kg)</option>`).join('')}</select></label>
    <label>Kilograms <input data-draft="kg" type="number" min="1" inputmode="numeric"></label>
    <label>Total price, MK <input data-draft="price" type="number" min="1" inputmode="numeric"></label>
    <div class="buttons">${btn('offer', 'Offer to sell', { arg: 'sell', off: Boolean(outgoing) })}${btn('offer', 'Offer to buy', { arg: 'buy', off: Boolean(outgoing) })}</div>
    ${outgoing ? `<p class="warn">Waiting for a reply: ${describe(outgoing, true)}</p>` : ''}`;
}

function villages(state, net) {
  const { session } = net;
  const partner = session?.partner;
  let online;
  if (partner) {
    online = `<p class="up">Connected to <b>${esc(partner.name)}</b></p>
      <div class="row"><span>People · tier</span><b>${fmt(partner.pop)} · ${partner.tier}</b></div>
      <div class="row"><span>Problems solved</span><b>${partner.solved}</b></div>
      <div class="buttons">${btn('visit', 'Visit their village', { arg: 'online' })}${btn('leave', 'Disconnect')}</div>
      <div class="buttons greet">${GREETINGS.map((g, i) => btn('greet', g, { arg: i })).join('')}</div>
      ${tradeBox(state, session)}`;
  } else if (net.status === 'waiting') {
    online = `<p>Give your friend this code:</p><p class="code">${esc(net.code)}</p><p class="dim">Waiting for them to join…</p>${btn('leave', 'Cancel')}`;
  } else if (net.status === 'connecting') {
    online = `<p class="warn">Connecting…</p>${btn('leave', 'Cancel')}`;
  } else {
    online = `<div class="buttons">${btn('host', 'Invite a friend')}</div>
      <label>Or join with their code <input data-draft="room" maxlength="6" autocapitalize="characters" autocomplete="off"></label>
      ${btn('join', 'Join village')}`;
  }
  return ['Other Villages', `
    <label>Your village’s name <input data-draft="name" maxlength="24" autocomplete="off"></label>
    <h4>Online: visit and trade live</h4>
    ${navigator.onLine ? '' : '<p class="warn">You are offline. Live play needs internet on both devices.</p>'}
    ${net.error ? `<p class="down">${esc(net.error)}</p>` : ''}
    ${online}
    ${session?.news.length ? `<div class="news">${session.news.map((n) => `<p>${esc(n)}</p>`).join('')}</div>` : ''}
    <hr><h4>Offline: swap village codes</h4>
    <p class="dim">Copy your code and send it by WhatsApp, SMS or Bluetooth. Your friend pastes it here to walk around your village. Trading needs the live connection.</p>
    <div class="buttons">${btn('copyCode', 'Copy my village code')}</div>
    <label>Friend’s code <textarea data-draft="code" rows="2"></textarea></label>
    ${btn('visit', 'Visit from code', { arg: 'code' })}`];
}

export const COUNTRY_PANELS = {
  problems, government, lessons, villages,
};
