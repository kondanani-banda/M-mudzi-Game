// The HUD: top bar, objectives, event log, action menu, inspector and dialogs.
import {
  BUILDINGS, CATEGORIES, CROPS, ENERGY, GOODS, MONTHS, PLOUGH, SEASON_LABEL, TIERS, TRANSPORT,
  PAVE_COST, isAuctionOpen,
} from '../sim/data.js';
import * as sim from '../sim/game.js';
import { FLAG, ICONS } from './icons.js';
import { COUNTRY_PANELS, lessonDialog } from './country.js';
import { challengeStatus } from '../sim/nation.js';

const { fmt } = sim;
const money = (n) => (n >= 1e7 ? `MK ${(n / 1e6).toFixed(1)}M` : `MK ${fmt(n)}`);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

const MENU = [
  { title: 'Build', items: [
    ['housing', 'house', 'Housing'], ['farming', 'farm', 'Farming /<br>Agri'], ['water', 'water', 'Water &<br>Sanitation'],
    ['commerce', 'shop', 'Commerce /<br>Mills'], ['services', 'clinic', 'Services /<br>Clinic'],
  ] },
  { title: 'Economy & Trade', items: [
    ['maize', 'maize', 'Maize'], ['tobacco', 'tobacco', 'Tobacco'], ['groundnuts', 'nuts', 'Groundnuts'],
    ['chambo', 'fish', 'Chambo'], ['transport', 'bike', 'Kabaza<small>transport network</small>'],
  ] },
  { title: '', items: [['fisp', 'fisp', 'FISP<small>(Subsidy Program)</small>']] },
  { title: '', items: [['community', 'community', 'Community /<br>Ganyu labor']] },
  { title: 'Tech & Upgrades', items: [
    ['irrigation', 'irrigation', 'Irrigation'], ['energy', 'solar', 'Solar Grid'], ['kiln', 'kiln', 'Brick Kiln'],
    ['finance', 'micro', 'Microfinance'],
  ] },
  { title: 'Malawi & Neighbours', items: [
    ['problems', 'star', 'Problems &<br>Solutions'], ['government', 'calendar', 'Government'], ['lessons', 'info', 'Lessons'],
    ['villages', 'people', 'Other<br>Villages'],
  ] },
];

const btn = (action, label, { arg = '', off = false, cls = '' } = {}) =>
  `<button class="act ${cls}" data-action="${action}" data-arg="${arg}" ${off ? 'disabled' : ''}>${label}</button>`;

function buildCard(state, type) {
  const d = BUILDINGS[type];
  const can = sim.affordability(state, type);
  const facts = [
    d.housing && `Houses ${d.housing}`, d.water && `Water for ${d.water}`, d.storage && `Stores ${fmt(d.storage)} kg`,
    d.sanitation && `Sanitation ${d.sanitation}`, d.income && `Earns ~MK ${fmt(d.income)}/mo`, d.upkeep && `Upkeep MK ${fmt(d.upkeep)}/mo`,
    d.workers && `${d.workers} workers`,
  ].filter(Boolean).join(' · ');
  return `<button class="card" data-action="place" data-arg="${type}" ${can.ok ? '' : 'disabled'}>
    <b>${d.name}</b><span>${d.desc}</span><em>${facts}</em>
    <strong>MK ${fmt(d.cost)}${d.bricks ? ` + ${fmt(d.bricks)} bricks` : ''}</strong>
    ${can.ok ? '' : `<i>${can.reason}</i>`}</button>`;
}

function upgradeRow(state, key, list, action) {
  const now = list[state[key]];
  const next = list[state[key] + 1];
  if (!next) return `<p>Now: <b>${now.name}</b> — fully upgraded.</p>`;
  const locked = next.tier > state.tier;
  return `<p>Now: <b>${now.name}</b></p>${btn(action, `Upgrade to ${next.name} — MK ${fmt(next.cost)}`, { off: locked || state.money < next.cost })}
    ${locked ? `<p class="dim">Unlocks at tier ${next.tier}.</p>` : ''}${next.needs ? `<p class="dim">Needs a ${BUILDINGS[next.needs].name}.</p>` : ''}`;
}

function market(state, good) {
  const stock = Math.floor(state.stock[good]);
  return `<div class="row"><span>${GOODS[good].name} in store</span><b>${fmt(stock)} kg</b></div>
    <div class="row"><span>Price now</span><b>MK ${fmt(sim.salePrice(state, good))}/kg
      ${state.prices[good] >= 1 ? '<span class="up">▲</span>' : '<span class="down">▼</span>'}</b></div>
    <div class="buttons">${btn('sell', 'Sell 500 kg', { arg: `${good}:500`, off: !stock })}${btn('sell', 'Sell all', { arg: `${good}:${stock}`, off: !stock })}</div>`;
}

const PANELS = {
  maize: (s) => ['Maize (Chimanga)', `${market(s, 'maize')}
    <p class="dim">Families draw about ${fmt(s.pop * 2)} kg a month from community stores, ${fmt(s.pop * 3)} kg in the lean season (Jan–Mar). Harvest arrives in April.</p>
    <div class="row"><span>Storage</span><b>${fmt(s.stock.maize)} / ${fmt(s.storage)} kg</b></div>
    <div class="row"><span>ADMARC price</span><b>MK ${fmt(sim.maizeBuyPrice(s))}/kg</b></div>
    <div class="buttons">${btn('buyMaize', 'Buy 2,000 kg', { arg: 2000 })}${btn('buyMaize', 'Buy 10,000 kg', { arg: 10000 })}</div>`],
  tobacco: (s) => ['Tobacco Auction', `<p class="${isAuctionOpen(s.month) ? 'up' : 'down'}">${isAuctionOpen(s.month) ? 'Auction floors are OPEN (April–September).' : 'Auction closed. Private vendors pay only 60%.'}</p>
    ${market(s, 'tobacco')}<p class="dim">Tobacco pays well but drains the soil. Rotate with groundnuts or soya.</p>`],
  groundnuts: (s) => ['Groundnuts & Cash Crops', ['groundnuts', 'soya', 'cotton', 'sunflower'].map((g) => market(s, g)).join('<hr>')],
  chambo: (s) => ['Chambo & Usipa', `${market(s, 'chambo')}<p class="dim">Build a Fishing Landing beside the river. Fish also tides families over when maize runs out.</p>${buildCard(s, 'fishery')}`],
  transport: (s) => ['Kabaza & Transport', `${upgradeRow(s, 'transport', TRANSPORT, 'transport')}
    <p class="dim">Better transport raises farm-gate prices and copes with rainy-season mud. Current price factor: ${Math.round(TRANSPORT[s.transport].bonus * 100)}%.</p>
    ${s.tier >= 3 ? (s.paved ? '<p class="up">The main road is paved.</p>' : btn('flag', `Pave the main road — MK ${fmt(PAVE_COST)}`, { arg: 'paved', off: s.money < PAVE_COST })) : ''}`],
  fisp: (s) => ['FISP / AIP Input Subsidy', `<div class="row"><span>Vouchers left</span><b>${s.vouchers} bags</b></div>
    <div class="row"><span>Fertilizer in store</span><b>${s.fertiliser} bags</b></div>
    <p class="dim">Each field uses ${sim.fieldBags(s)} bags (+50% yield over none). New vouchers arrive every October.</p>
    <div class="buttons">${btn('fert', `6 bags subsidised — MK ${fmt(6 * sim.FERT_SUBSIDISED)}`, { arg: '6:1', off: s.vouchers < 6 })}
    ${btn('fert', `6 bags commercial — MK ${fmt(6 * sim.fertiliserPrice(s, false))}`, { arg: '6:0' })}</div>`],
  community: (s) => {
    const l = sim.labour(s);
    return ['Community & Ganyu Labour', `<div class="row"><span>Workforce</span><b>${l.available} (need ${l.demand})</b></div>
      <div class="row"><span>Ganyu gangs</span><b>${s.ganyu > 0 ? `${s.ganyu} hired` : s.ganyu < 0 ? `${-s.ganyu} working away` : 'none'}</b></div>
      <div class="buttons">${btn('ganyu', 'Hire 40 (MK 90k/mo)', { arg: 1, off: s.ganyu >= 5 })}${btn('ganyu', 'Send 40 out (+MK 75k/mo)', { arg: -1, off: s.ganyu <= -3 })}</div><hr>
      ${btn('drive', 'Health & immunisation drive — MK 150,000', { off: s.drive > 0 })}<hr>${upgradeRow(s, 'plough', PLOUGH, 'plough')}`];
  },
  irrigation: (s) => ['Irrigation (Ulimi wothirira)', `<p>Treadle pumps and canals give every field a second, dry-season <i>dimba</i> harvest in September and shield crops from dry spells.</p>
    ${s.irrigation ? '<p class="up">Irrigation is running.</p>' : btn('flag', 'Install — MK 1,600,000', { arg: 'irrigation', off: s.tier < 2 || s.money < 1600000 })}
    ${s.tier < 2 ? '<p class="dim">Unlocks at tier 2.</p>' : ''}`],
  energy: (s) => ['Energy', `<p>${s.power ? '<span class="up">The solar mini-grid is live.</span>' : 'No electricity yet: the mill runs on diesel.'}</p>
    <div class="row"><span>Diesel</span><b>${fmt(s.fuel)} L</b></div>${btn('fuel', `Buy 240 L — MK ${fmt(240 * sim.fuelPrice(s))}`, { arg: 240 })}
    <hr>${buildCard(s, 'solargrid')}<hr>${upgradeRow(s, 'energy', ENERGY, 'energy')}`],
  kiln: (s) => ['Brick Kiln (Njilika)', `<div class="row"><span>Burnt bricks</span><b>${fmt(s.bricks)}</b></div>
    <div class="row"><span>Forest cover</span><b>${Math.round(s.forest)}%</b></div>
    <p class="dim">Kilns fire only in the dry season and burn firewood. Balance them with woodlots.</p>${buildCard(s, 'kiln')}${buildCard(s, 'woodlot')}`],
  finance: (s) => ['VSLA / Banki M’khonde', `<div class="row"><span>Outstanding loan</span><b>MK ${fmt(s.debt)}</b></div>
    <div class="row"><span>Monthly interest</span><b>${sim.interestRate(s) * 100}%</b></div>
    <div class="row"><span>Lending limit</span><b>MK ${fmt(sim.loanLimit(s))}</b></div>
    <div class="buttons">${btn('loan', 'Borrow MK 300k', { arg: 300000, off: s.debt + 300000 > sim.loanLimit(s) })}
    ${btn('loan', 'Borrow MK 900k', { arg: 900000, off: s.debt + 900000 > sim.loanLimit(s) })}
    ${btn('repay', 'Repay up to MK 300k', { arg: 300000, off: !s.debt })}${btn('repay', 'Repay all', { arg: 1e12, off: !s.debt })}</div><hr>
    ${s.microfinance ? '<p class="up">Microfinance branch open.</p>' : btn('flag', 'Open a microfinance branch — MK 1,200,000', { arg: 'microfinance', off: s.tier < 2 || s.money < 1200000 })}`],
};

Object.assign(PANELS, COUNTRY_PANELS);

for (const cat of Object.keys(CATEGORIES)) {
  PANELS[cat] = (s) => [CATEGORIES[cat], `<div class="cards">${Object.keys(BUILDINGS).filter((t) => BUILDINGS[t].cat === cat).map((t) => buildCard(s, t)).join('')}</div>`];
}

function inspector(state, selection) {
  if (selection.villager) {
    const v = selection.villager;
    return [v.name, `<div class="row"><span>Age</span><b>${v.age}</b></div><div class="row"><span>Doing</span><b>${v.activity}</b></div>
      <div class="row"><span>Mood</span><b>${state.happiness >= 70 ? 'Content' : state.happiness >= 50 ? 'Getting by' : 'Struggling'}</b></div>`];
  }
  const b = state.buildings.find((x) => x.id === selection.id);
  if (!b) return null;
  const d = BUILDINGS[b.type];
  const l = sim.labour(state);
  const row = (k, v, cls = '') => `<div class="row"><span>${k}:</span><b class="${cls}">${v}</b></div>`;
  let body = '';
  if (b.progress < 1) body += row('Status', `Under construction ${Math.round(b.progress * 100)}%`, 'warn');
  else if (b.broken) body += row('Status', 'Broken down', 'down') + btn('repair', 'Repair — MK 80,000', { arg: b.id });
  else {
    const noFuel = b.type === 'chigayo' && !state.power && state.fuel <= 0;
    body += row('Status', noFuel ? 'Out of fuel' : 'Operational', noFuel ? 'down' : 'up');
    if (d.workers && b.type !== 'field') body += row('Workers', `${Math.round(d.workers * l.ratio)}/${d.workers}`);
    if (b.type === 'chigayo') body += row('Milling Capacity', '850kg/day') + row('Fuel', state.power ? 'Solar grid' : `${fmt(state.fuel)} L diesel`);
    if (d.income) body += row('Profit', `MK ${fmt((b.profit ?? d.income) / 4)}/week`, 'up');
    if (d.housing) body += row('Residents', `up to ${d.housing}`);
    if (d.water) body += row('Serves', `${d.water} people`);
    if (d.storage) body += row('Capacity', `${fmt(d.storage)} kg`);
  }
  if (b.type === 'field') {
    const crop = CROPS[b.crop];
    const locked = b.planted && !sim.isPlantingWindow(state.month);
    body += row('Crop', b.planted ? `${Math.round(b.growth * 100)}% grown` : 'Fallow')
      + row('Harvest', MONTHS[b.offSeason && b.planted ? 8 : crop.harvest]) + row('Soil', `${Math.round(state.soil)}%`)
      + row('Fertilizer', b.fertilised ? 'Applied' : b.fertilise ? 'Planned' : 'None')
      + `<label>Plant <select data-action="crop" data-arg="${b.id}" ${locked ? 'disabled' : ''}>${Object.entries(CROPS).map(([k, c]) => `<option value="${k}" ${k === b.crop ? 'selected' : ''}>${c.name}</option>`).join('')}</select></label>`
      + (locked ? '<p class="dim">Change crops at planting time (Nov–Dec).</p>' : '')
      + btn('fertToggle', b.fertilise ? 'Stop fertilising this field' : 'Fertilise this field', { arg: b.id });
  }
  body += `<p class="dim">${d.desc}</p>${b.type === 'chigayo' ? btn('fuel', `Buy 240 L diesel — MK ${fmt(240 * sim.fuelPrice(state))}`, { arg: 240 }) : ''}`
    + btn('demolish', b.progress < 1 ? 'Cancel (50% refund)' : 'Demolish', { arg: b.id, cls: 'danger' });
  return [d.name, body];
}

export class HUD {
  constructor(root, handlers) {
    this.root = root;
    this.handlers = handlers;
    this.open = null;
    this.cache = new Map();
    root.innerHTML = `
      <header id="top">
        <div id="stats"></div>
        <div class="corner"><button data-action="log" title="Chronicle">${ICONS.chat}</button><button data-action="menu" title="Menu">${ICONS.gear}</button></div>
      </header>
      <div id="speed">
        <button data-action="speed" data-arg="0" title="Pause (Space)">${ICONS.pause}</button>
        <button data-action="speed" data-arg="1" title="Play (1)">${ICONS.play}</button>
        <button data-action="speed" data-arg="3" title="Fast (2)">${ICONS.fast}</button>
        <button data-action="speed" data-arg="8" title="Fastest (3)">${ICONS.faster}</button>
        <span id="monthbar"><i></i></span>
      </div>
      <button id="objective" data-action="goals"></button>
      <aside id="alerts"></aside>
      <aside id="mapbox"><canvas id="minimap" width="280" height="220"></canvas><span class="north">▲<br>N</span>
        <div class="modes">${[['map', 'Map'], ['soil', 'Soil'], ['forest', 'Forest']].map(([k, n]) => `<button data-action="mapMode" data-arg="${k}">${n}</button>`).join('')}</div></aside>
      <section id="panel" class="box" hidden></section>
      <div id="visit" hidden></div>
      <button id="confirm" data-action="confirmBuild" hidden>✔ Build here</button>
      <section id="inspect" class="box" hidden></section>
      <div id="tip" hidden></div>
      <nav id="menu">${MENU.map((g) => `<div class="group"><h4>${g.title || '&nbsp;'}</h4><div>${g.items.map(([id, icon, label]) =>
        `<button data-action="open" data-arg="${id}">${ICONS[icon]}<span>${label}</span></button>`).join('')}</div></div>`).join('')}</nav>
      <div id="modal" hidden></div>`;
    root.addEventListener('click', (e) => {
      const el = e.target.closest('[data-action]');
      if (el && el.tagName !== 'SELECT' && !el.disabled) this.handlers.action(el.dataset.action, el.dataset.arg);
    });
    const draft = (e) => {
      if (e.target.dataset.draft) this.handlers.draft(e.target.dataset.draft, e.target.value);
    };
    root.addEventListener('input', draft);
    root.addEventListener('change', draft);
    root.addEventListener('change', (e) => {
      if (e.target.dataset.action === 'crop') {
        this.handlers.action('crop', `${e.target.dataset.arg}:${e.target.value}`);
        e.target.blur();
      }
    });
  }

  $(sel) { return this.root.querySelector(sel); }

  // Only touch the DOM when content changes, so clicks are never lost mid-update.
  set(sel, html) {
    if (this.cache.get(sel) === html) return;
    this.cache.set(sel, html);
    this.$(sel).innerHTML = html;
  }

  update(state, ui) {
    const stat = (icon, value, title) => `<div class="stat" title="${title}">${ICONS[icon]}<span>${value}</span></div>`;
    const delta = state.popDelta >= 0 ? `<span class="up">(+${state.popDelta})</span>` : `<span class="down">(${state.popDelta})</span>`;
    const l = sim.labour(state);
    this.set('#stats', [
      stat('calendar', `Year ${state.year}, ${MONTHS[state.month]} (${SEASON_LABEL[state.month]})`, 'Game calendar'),
      stat('people', `${fmt(state.pop)} ${delta}`, `Population · workforce ${l.available}, ${l.demand} jobs · housing ${state.housing}`),
      stat('money', `${money(state.money)}${state.debt ? ` <span class="down" title="Loan">−${money(state.debt)}</span>` : ''}`, `Balance · last month +MK ${fmt(state.lastIncome)} / −MK ${fmt(state.lastUpkeep)}`),
      stat('maize', `${fmt(state.stock.maize)} kg`, `Maize reserves (storage ${fmt(state.storage)} kg)`),
      stat('water', `${state.water}%`, 'Clean water access'),
      stat('sprout', `${Math.round(state.soil)}%`, 'Soil fertility'),
      stat('health', `${state.health}%`, 'Health index'),
      stat('food', `${state.foodHappiness}%`, 'Food happiness'),
      stat('bag', `${state.fertiliser} bags`, 'Fertilizer in store'),
      stat(state.power ? 'solar' : 'fire', state.power ? 'Grid' : `${fmt(state.fuel)} L`, 'Fuel / electricity'),
      `<div class="stat policy">${ICONS.bag}<span>${isAuctionOpen(state.month) ? 'Auction: <b class="up">Open</b>' : `Subsidy: <b class="${state.vouchers ? 'up' : 'down'}">${state.vouchers ? 'Active' : 'Used up'}</b>`}</span></div>`,
      FLAG,
    ].join(''));

    // The bar wraps on narrow screens; keep the panels below it.
    const height = this.$('#top').offsetHeight;
    if (height !== this.topHeight) {
      this.topHeight = height;
      document.documentElement.style.setProperty('--top', `${height}px`);
    }

    const goals = sim.milestones(state).filter((m) => !m.done);
    this.set('#objective', state.won ? '<b>Victory!</b> A self-sustaining boma'
      : `<b>Objective:</b> ${goals.slice(0, 2).map((m) => m.label).join('<i>|</i>')}<small>Tier ${state.tier}: ${TIERS[state.tier - 1].name} · ${TIERS[state.tier - 1].milestones.length - goals.length}/${TIERS[state.tier - 1].milestones.length}</small>`);

    const alerts = [];
    const add = (icon, text, tone, action = 'open', arg = '') => alerts.push(`<button class="alert ${tone}" data-action="${action}" data-arg="${arg}">${ICONS[icon]}<span>${text}</span></button>`);
    if (state.hunger > 0.05) add('food', 'Njala! Buy maize now', 'bad', 'open', 'maize');
    else if (state.stock.maize < state.pop * 6) add('food', 'Grain stores running low', 'warn', 'open', 'maize');
    if (state.month === 9) add('rain', 'Rainy season arriving soon', 'info', 'open', 'fisp');
    if (state.month === 10) add('rain', 'Planting season: rains are here', 'info', 'open', 'fisp');
    if (state.buildings.some((b) => b.type === 'chigayo' && b.progress >= 1) && !state.power && state.fuel < sim.MILL_FUEL) add('fire', 'Maize Mill fuel low', 'warn', 'open', 'energy');
    if (state.stock.tobacco > 0) add('tobacco', isAuctionOpen(state.month) ? 'Tobacco harvest ready for Auction' : 'Tobacco bales awaiting Auction', 'good', 'open', 'tobacco');
    if (state.armyworm) add('bug', 'Fall armyworm! Spray (MK 120k)', 'bad', 'spray');
    for (const b of state.buildings.filter((x) => x.broken)) add('water', 'Borehole broken — inspect', 'warn', 'goto', b.id);
    if (state.pop >= state.housing) add('house', 'Housing is full', 'warn', 'open', 'housing');
    if (l.ratio < 0.8) add('community', 'Labour shortage', 'warn', 'open', 'community');
    if (state.water < 60) add('water', 'Clean water is scarce', 'warn', 'open', 'water');
    if (state.forexShort) add('fire', 'Forex shortage: fuel and inputs cost more', 'warn', 'open', 'government');
    const unsolved = challengeStatus(state).filter((c) => !c.solved).length;
    if (unsolved) add('star', `${unsolved} national problems to solve`, 'info', 'open', 'problems');
    if (state.drought) add('fire', 'Dry spell hurting crops', 'bad', 'open', 'irrigation');
    this.set('#alerts', alerts.slice(0, 6).join(''));

    const panel = this.$('#panel');
    panel.hidden = !this.open;
    if (this.open) {
      const [title, body] = PANELS[this.open](state, ui.net);
      // Never rebuild the panel under someone who is typing or choosing.
      const busy = document.activeElement?.closest?.('#panel') && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
      if (!busy) this.set('#panel', `<h3>${title}<button class="x" data-action="closePanel">✕</button></h3><div class="scroll">${body}</div>`);
      // Typed text is kept outside the markup, so redraws do not lose it.
      for (const el of panel.querySelectorAll('[data-draft]')) {
        const value = ui.drafts[el.dataset.draft];
        if (value !== undefined && el !== document.activeElement && el.value !== value) el.value = value;
        else if (value === undefined) ui.drafts[el.dataset.draft] = el.value;
      }
    }
    for (const el of this.root.querySelectorAll('#menu button')) el.classList.toggle('on', el.dataset.arg === this.open);
    for (const el of this.root.querySelectorAll('#speed button')) el.classList.toggle('on', Number(el.dataset.arg) === ui.speed);
    for (const el of this.root.querySelectorAll('.modes button')) el.classList.toggle('on', el.dataset.arg === ui.mapMode);

    const info = ui.selection && inspector(state, ui.selection);
    this.$('#inspect').hidden = !info;
    // Do not rebuild the crop dropdown while the player is using it.
    if (info && !(document.activeElement?.tagName === 'SELECT')) {
      this.set('#inspect', `<h3>${info[0]}<button class="x" data-action="closeInspect">✕</button></h3><div class="scroll">${info[1]}</div>`);
    }

    const tip = this.$('#tip');
    tip.hidden = !ui.tip;
    if (ui.tip) this.set('#tip', ui.tip);
    this.$('#monthbar i').style.width = `${Math.round(ui.monthProgress * 100)}%`;
  }

  showLesson(state, id) {
    this.modal(lessonDialog(state, id));
  }

  modal(html) {
    const m = this.$('#modal');
    m.hidden = !html;
    this.cache.delete('#modal');
    if (html) this.set('#modal', `<div class="box dialog">${html}</div>`);
  }

  showLog(state) {
    this.modal(`<h2>Village Chronicle</h2><div class="scroll log">${state.log.map((e) => `<p class="${e.level}">${ICONS[e.icon] || ICONS.info}<small>${MONTHS[e.month].slice(0, 3)} Y${e.year}</small> ${esc(e.text)}</p>`).join('')}</div>
      <div class="buttons">${btn('closeModal', 'Close')}</div>`);
  }

  showGoals(state) {
    this.modal(`<h2>The road from village to boma</h2><div class="scroll">${TIERS.map((t, i) => {
      const tier = i + 1;
      const list = tier === state.tier ? sim.milestones(state) : t.milestones.map((m) => ({ ...m, done: tier < state.tier }));
      return `<h4 class="${tier === state.tier ? 'now' : ''}">Tier ${tier}: ${t.name}</h4><ul>${list.map((m) => `<li class="${m.done ? 'up' : ''}">${m.done ? '✔' : '○'} ${m.label}</li>`).join('')}</ul>`;
    }).join('')}</div><div class="buttons">${btn('closeModal', 'Close')}</div>`);
  }

  showMenu(hasSave, inGame, gfx) {
    this.modal(`<h1>M’mudzi</h1><p class="sub">“In the Village” — Malawi Village to Town Simulator</p>
      <div class="starts">
        <button class="card" data-action="start" data-arg="centre"><b>Trading Centre</b><span>Year 4, planting season. 1,420 people, a market and a mill. Grow it into a boma — but the grain stores must last until April.</span></button>
        <button class="card" data-action="start" data-arg="village"><b>New Village</b><span>Year 1. A few thatched compounds, a rope well and 240 people. Start from subsistence.</span></button>
      </div>
      <div class="buttons">${hasSave ? btn('load', 'Continue saved game') : ''}${inGame ? btn('save', 'Save game') : ''}${inGame ? btn('closeModal', 'Resume') : ''}</div>
      <div class="buttons">${btn('account', 'Sign in · move my village')}</div>
      <div class="buttons gfx"><span>Graphics:</span>${['auto', 'low', 'medium', 'high'].map((q) => btn('quality', q[0].toUpperCase() + q.slice(1), { arg: q, cls: q === gfx.preference ? 'chosen' : '' })).join('')}</div>
      <p class="dim">Running at ${gfx.level} detail${gfx.fps ? ` · ${gfx.fps} frames a second` : ''} · ${esc(gfx.gpu)}</p>
      ${gfx.softwareGpu ? '<p class="warn">Your graphics chip is not being used, so the game will be slow. On a computer, update the graphics driver and restart; on a phone, close other apps.</p>' : ''}
      <p class="dim">Drag to pan · right-drag to orbit · scroll to zoom · Q/E rotate · click buildings and villagers to inspect<br>Space pause · 1/2/3 speed · Esc cancel · Home reset view</p>`);
  }
}
