// The HUD: top bar, objectives, event log, action menu, inspector and dialogs.
import {
  BUILDINGS, CAMPAIGN_STAGES, CARAVAN_DEALS, CATEGORIES, CIVIC, COVERAGE, CROPS, DAILY_TASKS, ENERGY,
  GIFT_BASKETS, GOODS, GREETING_PRESETS, HOMESTEAD_PETS, LEVIES, MATERIAL_BUILDINGS, MATERIALS, MONTHS,
  ORCHARD_TREES, PLOUGH, POLICY_OFFERS, ROAD_DEFS, SEASON_FESTIVALS, SEASON_LABEL, SERVICE_GROUPS,
  SHOW_CATEGORIES, SPECIALTIES, TECH, TECH_BRANCHES, TIERS, TRADE_ROUTES, TRANSPORT, PAVE_COST,
  isAuctionOpen, isLean, isRainy,
} from '../sim/data.js';
import { BIOMES, isAcrossRiver } from '../sim/map.js';
import * as sim from '../sim/game.js';
import { FLAG, ICONS } from './icons.js';

const { fmt } = sim;
const money = (n) => (n >= 1e7 ? `MK ${(n / 1e6).toFixed(1)}M` : `MK ${fmt(n)}`);
const stored = (key, fallback) => {
  try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; }
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

const MENU = [
  { title: 'Build', items: [
    ['housing', 'house', 'Housing'], ['farming', 'farm', 'Farming /<br>Agri'], ['water', 'water', 'Water &<br>Sanitation'],
    ['commerce', 'shop', 'Commerce /<br>Mills'], ['services', 'clinic', 'Services /<br>Clinic'], ['roads', 'farm', 'Roads /<br>Bridges'],
  ] },
  { title: 'Economy & Trade', items: [
    ['maize', 'maize', 'Maize'], ['tobacco', 'tobacco', 'Tobacco'], ['groundnuts', 'nuts', 'Groundnuts'],
    ['chambo', 'fish', 'Chambo'], ['transport', 'bike', 'Kabaza<small>transport network</small>'],
  ] },
  { title: '', items: [['fisp', 'fisp', 'FISP<small>(Subsidy Program)</small>']] },
  { title: '', items: [
    ['community', 'community', 'Community /<br>Ganyu labor'], ['council', 'gear', 'Village<br>Council'],
    ['civic', 'star', 'Civic<br>Campaigns'],
    ['livestock', 'farm', 'Livestock<br>& Herd'],
  ] },
  { title: 'Tech & Upgrades', items: [
    ['tech', 'star', 'Research<br>Tree'], ['materials', 'build', 'Materials<br>Chain'],
    ['irrigation', 'irrigation', 'Irrigation'], ['energy', 'solar', 'Solar Grid'], ['kiln', 'kiln', 'Brick Kiln'],
    ['finance', 'micro', 'Microfinance'], ['works', 'build', 'Works /<br>Bulk'],
  ] },
];

const btn = (action, label, { arg = '', off = false, cls = '' } = {}) =>
  `<button class="act ${cls}" data-action="${action}" data-arg="${arg}" ${off ? 'disabled' : ''}>${label}</button>`;

// Curated bottom bar for Simple mode: the handful of places a casual player
// actually goes in a session. "More" switches to the full interface at any time.
const QUICK = [
  ['housing', 'house', 'Homes'], ['farming', 'farm', 'Farms'], ['water', 'water', 'Water'],
  ['commerce', 'shop', 'Shops'], ['maize', 'maize', 'Grain'], ['tobacco', 'tobacco', 'Sell'],
  ['community', 'community', 'People'], ['civic', 'star', 'Council'],
];

export const GUIDE_STEPS = [
  {
    title: 'Welcome to M’mudzi (Year 1)',
    body: 'You start at the beginning with 240 villagers in planting season. Drag to pan, right-drag or Q/E to rotate, scroll to zoom — tap any field, hut, or person to inspect.',
    target: () => '#cam',
    cta: 'Next →',
  },
  {
    title: '1. Plant & Tend Fields',
    body: 'Maize planted in Nov–Dec feeds your village in April. Open Farms to sow fields, or tap a green field on the map to check crop & soil.',
    target: (hud) => (hud.simple ? '#quick button[data-arg="farming"]' : '#menu button[data-arg="farming"]'),
    matchOpen: 'farming',
    cta: 'Next →',
  },
  {
    title: '2. Clean Water First',
    body: 'Rope wells run low in the dry season. Open Water to place an Afridev Borehole close to thatched compounds.',
    target: (hud) => (hud.simple ? '#quick button[data-arg="water"]' : '#menu button[data-arg="water"]'),
    matchOpen: 'water',
    cta: 'Next →',
  },
  {
    title: '3. Watch Grain & Homes',
    body: 'Keep 4+ months of grain in Grain for the Jan–Mar lean season, and build Homes whenever housing fills up.',
    target: (hud) => (hud.simple ? '#quick button[data-arg="maize"]' : '#menu button[data-arg="maize"]'),
    matchOpen: 'maize',
    cta: 'Next →',
  },
  {
    title: '4. Household Taxes & Jobs',
    body: 'Every villager works a real job, and every household pays monthly taxes by home tier, occupation, and welfare. Open People or Council to inspect households and set levies.',
    target: (hud) => (hud.simple ? '#quick button[data-arg="civic"]' : '#menu button[data-arg="council"]'),
    matchOpen: 'civic',
    cta: 'Next →',
  },
  {
    title: '5. Pace, Hints & Replay',
    body: 'Pause (Space) or speed up time (1 / 2 / 3), follow the Next: hint above, and tap ? anytime to replay these pointers.',
    target: () => '#speed',
    cta: 'Start building ✔',
  },
];

// One plain-language "what should I do next?" so a new player never has to
// interpret sixteen numbers to know what matters this month.
function nextHint(state) {
  const runway = sim.grainRunway(state);
  const broken = state.buildings.filter((b) => b.broken);
  if (state.hunger > 0.05) return ['Families are hungry — open Maize and buy grain.', 'Grain stores are empty · tap to open Maize', 'open', 'maize'];
  if (runway.months < 2) return [`Only ${runway.months} months of grain left — stock up before the lean season.`, 'Tap to open Maize', 'open', 'maize'];
  if (broken.length) return [`${broken.length} borehole pump${broken.length > 1 ? 's' : ''} need${broken.length === 1 ? 's' : ''} repair.`, 'Tap to open Works & Bulk Orders', 'open', 'works'];
  if (state.pop >= state.housing) return ['Housing is full — build compounds so families can stay.', 'Tap to open Housing', 'open', 'housing'];
  if (state.water < 60) return ['Clean water is scarce — build a borehole or well.', 'Tap to open Water & Sanitation', 'open', 'water'];
  if ((state.month === 10 || state.month === 11) && state.buildings.some((b) => b.type === 'field' && !b.planted && !b.fallow)) {
    return ['Planting season! Sow your fields before December ends.', 'Tap a field to choose a crop · maize feeds, tobacco earns', 'open', 'farming'];
  }
  const goal = sim.milestones(state).find((m) => !m.done);
  if (goal) return [goal.label, `Tier ${state.tier}: ${TIERS[state.tier - 1].name} · tap for all goals`, 'goals', ''];
  return ['Your village is thriving — keep playing at your own pace.', `Year ${state.year} · ${fmt(sim.score(state))} points · tap for all goals`, 'goals', ''];
}

// A compact 12-month seasonal guide embedded in the top bar.
function seasonBar(state) {
  const tag = (m) => {
    const marks = [];
    if (m === 10 || m === 11) marks.push('Plant');
    if (isLean(m)) marks.push('Lean');
    if (m === 3) marks.push('Harvest');
    if (isAuctionOpen(m)) marks.push('Auction');
    if (m === 9) marks.push('FISP');
    return marks.length ? marks.join(' · ') : SEASON_LABEL[m];
  };
  return MONTHS.map((name, m) => {
    const cls = [isLean(m) ? 'lean' : isRainy(m) ? 'wet' : 'dry', m === state.month ? 'now' : ''].join(' ');
    return `<span class="${cls}" title="${name}: ${tag(m)}">${name.slice(0, 3)}${m === 3 ? ' ✦' : ''}${m === 10 ? ' ●' : ''}</span>`;
  }).join('');
}

// Inline SVG line chart for the village ledger.
function chart(rows, series, { height = 100, unit = '' } = {}) {
  if (rows.length < 2) return '<p class="dim">Data appears after the first month.</p>';
  const w = 460;
  const pad = 8;
  const all = series.flatMap((s) => rows.map((r) => s.value(r)));
  const lo = Math.min(...all, 0);
  const hi = Math.max(...all, 1) * 1.08;
  const x = (i) => pad + (i / (rows.length - 1)) * (w - 2 * pad);
  const y = (v) => height - pad - ((v - lo) / (hi - lo || 1)) * (height - 2 * pad);
  const last = rows[rows.length - 1];
  const lines = series.map((s) => {
    const pts = rows.map((r, i) => `${x(i).toFixed(1)},${y(s.value(r)).toFixed(1)}`).join(' ');
    return `<polyline points="${pts}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round"/>`;
  }).join('');
  const legend = series.map((s) => `<span><i style="background:${s.color}"></i>${s.label}: <b>${fmt(s.value(last))}${unit}</b></span>`).join('');
  return `<svg class="chart" viewBox="0 0 ${w} ${height}" preserveAspectRatio="none">${lines}</svg><div class="legend">${legend}</div>`;
}

function buildCard(state, type) {
  const d = sim.buildingDef(type);
  const can = sim.affordability(state, type);
  const mats = Object.entries(sim.materialNeed(state, type))
    .map(([k, n]) => `${n} ${MATERIALS[k].name}`).join('');
  const needs = Object.entries(d.needs || {}).map(([k, n]) => `${n} ${k === 'bricks' ? 'bricks' : MATERIALS[k].name}`).join('');
  const facts = [
    d.housing && `Houses ${d.housing}`, d.water && `Water for ${d.water}`, d.storage && `Stores ${fmt(d.storage)} kg`,
    d.sanitation && `Sanitation ${d.sanitation}`, d.happy && `+${d.happy} happiness nearby`, d.income && `Earns ~MK ${fmt(d.income)}/mo`, d.upkeep && `Upkeep MK ${fmt(d.upkeep)}/mo`,
    d.workers && `${d.workers} workers`, d.makes && Object.entries(d.makes).map(([k, n]) => `+${n} ${MATERIALS[k].name}/mo`).join(''),
    needs && `Uses ${needs}`,
  ].filter(Boolean).join(' · ');
  return `<button class="card" data-action="place" data-arg="${type}" ${can.ok ? '' : 'disabled'}>
    <b>${d.name}</b><span>${d.desc}</span><em>${facts}</em>
    <strong>MK ${fmt(d.cost)}${d.bricks ? ` + ${fmt(d.bricks)} bricks` : ''}${mats ? ` + ${mats}` : ''}</strong>
    ${can.ok ? '' : `<i>${can.reason}</i>`}</button>`;
}

function upgradeRow(state, key, list, action) {
  const now = list[state[key]];
  const next = list[state[key] + 1];
  if (!next) return `<p>Now: <b>${now.name}</b> — fully upgraded.</p>`;
  const locked = next.tier > state.tier;
  const missing = next.needs && !sim.countDone(state, next.needs);
  return `<p>Now: <b>${now.name}</b></p>${btn(action, `Upgrade to ${next.name} — MK ${fmt(next.cost)}`, { off: locked || missing || state.money < next.cost })}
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
  tech: (s) => {
    const byEra = {};
    for (const [k, t] of Object.entries(TECH)) {
      const st = sim.techStatus(s, k);
      const owned = sim.hasTech(s, k);
      const active = s.research?.key === k;
      const cls = owned ? 'up' : st.ok ? 'good' : 'dim';
      const tag = owned ? 'Researched' : active ? `Studying (${s.research.months} mo)` : st.ok ? 'Available' : st.reason;
      const card = `<div class="tech-card"><div class="row"><b>${t.name}</b><span class="${cls}">${esc(tag)}</span></div>
        <p class="dim">${esc(t.desc)}</p>
        <div class="row"><span>Era ${t.era}${t.branch ? ` · ${TECH_BRANCHES[t.branch]} branch` : ''}</span>
        <b>MK ${fmt(t.cost)} · ${t.months} mo</b></div>
        ${st.ok ? btn('research', 'Begin study', { arg: k }) : ''}</div>`;
      (byEra[t.era] ||= []).push(card);
    }
    const active = s.research ? `<div class="row"><span>In progress</span><b>${TECH[s.research.key].name} (${s.research.months} mo)</b></div>` : '';
    return ['Research & Skills', `${active}
      <p class="dim">Study at your own pace while the village runs. Branching studies (Building, Tillage, Power, Health) are mutually exclusive — pick the path that fits your village.</p>
      ${Object.entries(byEra).map(([era, cards]) => `<h4>Era ${era}</h4>${cards.join('')}`).join('')}`];
  },
  maize: (s) => ['Maize (Chimanga)', `${market(s, 'maize')}
    <p class="dim">Families draw about ${fmt(s.pop * 2)} kg a month from community stores, ${fmt(s.pop * 3)} kg in the lean season (Jan–Mar). Harvest arrives in April.</p>
    <div class="row"><span>Storage</span><b>${fmt(s.stock.maize)} / ${fmt(s.storage)} kg</b></div>
    <div class="row"><span>ADMARC price</span><b>MK ${fmt(sim.maizeBuyPrice(s))}/kg</b></div>
    <div class="buttons">${btn('buyMaize', 'Buy 2,000 kg', { arg: 2000 })}${btn('buyMaize', 'Buy 10,000 kg', { arg: 10000 })}</div>`],
  tobacco: (s) => ['Tobacco Auction', `<p class="${isAuctionOpen(s.month) ? 'up' : 'down'}">${isAuctionOpen(s.month) ? 'Auction floors are OPEN (April–September).' : 'Auction closed. Private vendors pay only 60%.'}</p>
    ${market(s, 'tobacco')}<p class="dim">Tobacco pays well but drains the soil. Rotate with groundnuts or soya.</p>`],
  groundnuts: (s) => ['Groundnuts & Cash Crops', ['groundnuts', 'soya', 'cotton', 'sunflower'].map((g) => market(s, g)).join('<hr>')],
  chambo: (s) => ['Chambo & Lakeside Trade', `${market(s, 'chambo')}<p class="dim">Build a Fishing Landing or Lakeside Pier beside the river. Fish also tides families over when maize runs out.</p>${buildCard(s, 'fishery')}${buildCard(s, 'pier')}`],
  transport: (s) => ['Kabaza & Transport', `${upgradeRow(s, 'transport', TRANSPORT, 'transport')}
    <p class="dim">Better transport raises farm-gate prices and copes with rainy-season mud. Current price factor: ${Math.round(TRANSPORT[s.transport].bonus * 100)}%.</p>
    <p class="dim">${s.roads?.length || 0} feeder road tiles built (farm-gate bonus +${Math.min(12, ((s.roads?.length || 0) + (s.bridges?.length || 0) * 2) * 0.2).toFixed(1)}%).</p>
    ${s.tier >= 3 ? (s.paved ? '<p class="up">The main road is paved.</p>' : btn('flag', `Pave the main road — MK ${fmt(PAVE_COST)}`, { arg: 'paved', off: s.money < PAVE_COST })) : ''}`],
  fisp: (s) => {
    // Never strand a handful of vouchers: buy up to six, or whatever is left.
    const sub = Math.min(sim.BAGS_PER_FIELD, s.vouchers);
    return ['FISP / AIP Input Subsidy', `<div class="row"><span>Vouchers left</span><b>${s.vouchers} bags</b></div>
    <div class="row"><span>Fertilizer in store</span><b>${s.fertiliser} bags</b></div>
    <p class="dim">Each field uses ${sim.BAGS_PER_FIELD} bags (+50% yield over none). New vouchers arrive every October.</p>
    <div class="buttons">
    ${sub ? btn('fert', `${sub} bag${sub === 1 ? '' : 's'} subsidised — MK ${fmt(sub * sim.FERT_SUBSIDISED)}`, { arg: `${sub}:1` })
      : btn('fert', 'No vouchers left', { off: true })}
    ${btn('fert', `${sim.BAGS_PER_FIELD} bags commercial — MK ${fmt(sim.BAGS_PER_FIELD * sim.fertiliserPrice(s, false))}`, { arg: `${sim.BAGS_PER_FIELD}:0` })}</div>`];
  },
  community: (s, ui = {}) => {
    const l = sim.labour(s);
    const task = DAILY_TASKS.find((t) => t.id === s.dailyTask?.id);
    const deal = CARAVAN_DEALS.find((d) => d.id === s.caravanDeal?.id);
    const fest = SEASON_FESTIVALS[s.month];
    const festDone = Boolean(fest && s.festivalYear === s.year && s.festivalMonth === s.month);
    const hasPitch = sim.countDone(s, 'pitch') > 0;
    const cupPlayed = s.lastCupResult?.year === s.year && s.lastCupResult?.month === s.month;
    const stories = (s.lifeStories || []).slice(0, 6);
    const gifts = (ui?.incomingGifts || []).filter((g) => !(s.claimedGiftIds || []).includes(g.id));
    const giftInboxHtml = gifts.length ? `<div class="gift-inbox">
      <div class="row"><b>Neighbour Welcome Baskets</b><span class="up">${gifts.length} waiting</span></div>
      ${gifts.slice(0, 5).map((g) => {
        const gdef = GIFT_BASKETS[g.kind] || GIFT_BASKETS.applause;
        return `<div class="gift-item">
          <div><b>${esc(g.fromName || 'Neighbour')}</b> · ${esc(gdef.name)}<br><small class="dim">“${esc(g.message || 'Greetings!')}”</small></div>
          ${btn('collectGift', 'Collect', { arg: g.id, cls: 'primary' })}
        </div>`;
      }).join('')}
    </div>` : '';
    const dailyHtml = task || deal ? `<div class="daily-card">
      ${task ? `<div class="row"><b>Chief’s Daily Task${s.dailyStreak ? ` · ${s.dailyStreak}-day streak` : ''}</b><span class="${s.dailyTask?.claimed ? 'up' : 'good'}">${s.dailyTask?.claimed ? '✔ Claimed' : 'Open today'}</span></div>
        <p class="dim"><b>${esc(task.title)}</b> — ${esc(task.desc)} (${esc(task.rewardDesc)})</p>
        ${s.dailyTask?.claimed ? '' : btn('claimDailyTask', task.cta, { cls: 'primary' })}` : ''}
      ${deal ? `<hr><div class="row"><b>Travelling Caravan</b><span class="${s.caravanDeal?.bought ? 'up' : 'good'}">${s.caravanDeal?.bought ? '✔ Traded' : `MK ${fmt(deal.cost)}`}</span></div>
        <p class="dim"><b>${esc(deal.title)}</b> — ${esc(deal.desc)} (${esc(deal.rewardDesc)})</p>
        ${s.caravanDeal?.bought ? '' : btn('buyCaravanDeal', `Trade — MK ${fmt(deal.cost)}`, { off: s.money < deal.cost })}` : ''}
    </div>` : '';
    const showEntered = s.lastShowYear === s.year;
    const showCats = Object.values(SHOW_CATEGORIES).map((c) => btn('enterShow', `${c.name.split(' ')[0]} · MK ${fmt(c.cost)}`, {
      arg: c.id,
      off: showEntered || s.money < c.cost,
    })).join('');
    const hasHomestead = sim.countDone(s, 'homestead') > 0;
    const homesteadHtml = hasHomestead
      ? homesteadSectionHtml(s)
      : `<div class="tech-card"><div class="row"><b>Chief’s Homestead & Fruit Orchard</b><span class="dim">Tier 1</span></div>
          <p class="dim">Build your own 3×3 Chief’s compound to plant mango, pawpaw, banana & avocado trees and adopt companion animals.</p>
          ${buildCard(s, 'homestead')}</div>`;
    const cultureHtml = `<div class="tech-card">
      <div class="row"><b>Seasonal Festival</b><span class="${festDone ? 'up' : fest ? 'good' : 'dim'}">${festDone ? '✔ Celebrating!' : fest ? `MK ${fmt(fest.cost)}` : 'Apr · Jul · Nov'}</span></div>
      <p class="dim">${fest ? `${esc(fest.name)} — ${esc(fest.desc)} (${esc(fest.rewardDesc)})` : 'Major Malawi festivals open in April (Harvest), July (Independence), and November (Rain-Calling).'}</p>
      ${fest && !festDone ? btn('celebrateFestival', `Celebrate — MK ${fmt(fest.cost)}`, { off: s.money < fest.cost }) : ''}
      <hr>
      <div class="row"><b>Annual Harvest & Livestock Show</b><b>${s.showRibbons || 0} ribbon${(s.showRibbons || 0) === 1 ? '' : 's'}</b></div>
      <p class="dim">${s.lastShowResult ? `Year ${s.lastShowResult.year}: ${esc(s.lastShowResult.ribbon)} in ${esc(s.lastShowResult.entry)} (+MK ${fmt(s.lastShowResult.prize)}).` : 'Enter prize maize, livestock, or village choir once each year for ribbons & cash prizes.'}</p>
      <div class="buttons">${showCats}</div>
      <hr>
      <div class="row"><b>District Football Cup</b><b>${s.cups || 0} troph${(s.cups || 0) === 1 ? 'y' : 'ies'}</b></div>
      <p class="dim">${s.lastCupResult ? `Last result: ${s.lastCupResult.won ? 'Won' : 'Played'} ${s.lastCupResult.homeGoals}–${s.lastCupResult.awayGoals} vs ${esc(s.lastCupResult.rival)}.` : 'Build a Village Football Pitch to compete against district teams.'}</p>
      <div class="buttons">${btn('playCupMatch', cupPlayed ? 'Match played this month' : 'Play Cup Match — MK 50k', { off: !hasPitch || cupPlayed || s.money < 50000 })}${btn('gazette', 'Read M’mudzi Times')}</div>
    </div>`;
    const landmarkBtns = `<div class="landmark-grid">${['arch', 'baobabseat', 'flowerwalk', 'gazebo'].map((t) => {
      const def = sim.buildingDef(t);
      const can = sim.affordability(s, t);
      return `<button class="act" data-action="place" data-arg="${t}" ${can.ok ? '' : `disabled title="${esc(can.reason)}"`}>${esc(def.name)} · MK ${fmt(def.cost)}</button>`;
    }).join('')}</div>`;
    const storyHtml = stories.length
      ? stories.map((st) => `<div class="story-item"><b>${esc(st.title)}</b><span>${MONTHS[st.month]?.slice(0, 3) || ''} Yr ${st.year} · ${esc(st.detail)}</span></div>`).join('')
      : '<p class="dim">Personal milestones — promotions, weddings, graduations and homecoming letters — appear as months unfold.</p>';
    return ['Community & Village Life', `${giftInboxHtml}
      ${dailyHtml}
      ${cultureHtml}
      ${homesteadHtml}
      <div class="row"><span>Village motto</span><input class="name-input" type="text" maxlength="80" data-action="setMotto" value="${esc(s.motto || 'Warm Heart of the Valley')}" aria-label="Village motto"></div>
      <h4>Cozy Landmarks</h4>${landmarkBtns}
      <h4>Villager Life Stories</h4>${storyHtml}<hr>
      <div class="row"><span>Workforce</span><b>${l.available} (need ${l.demand})</b></div>
      <div class="row"><span>Idle / manual</span><b>${l.idle} idle · ${l.manual} manually assigned</b></div>
      <div class="row"><span>Homes in service range</span><b>Water ${s.coverage?.water ?? 0}% · Health ${s.coverage?.health ?? 0}% · School ${s.coverage?.education ?? 0}% · Safety ${s.coverage?.security ?? 0}%</b></div>
      <div class="row"><span>Ganyu gangs</span><b>${s.ganyu > 0 ? `${s.ganyu} hired` : s.ganyu < 0 ? `${-s.ganyu} working away` : 'none'}</b></div>
      <div class="buttons">${btn('ganyu', 'Hire 40 (MK 90k/mo)', { arg: 1, off: s.ganyu >= 5 })}${btn('ganyu', 'Send 40 out (+MK 75k/mo)', { arg: -1, off: s.ganyu <= -3 })}</div>
      <p class="dim">Remittances from workers away: MK ${fmt(s.remittances || 0)}/mo · ${s.emigration ? `${fmt(s.emigration)} total emigrants` : 'no one has left yet'}.</p><hr>
      <div class="row"><span>Household taxes collected</span><b>MK ${fmt(s.householdTax || 0)}/mo (${(s.families || []).length} households)</b></div>
      <h4>Village households <small class="dim">(tap to inspect family)</small></h4><div class="scroll" style="max-height:150px">${(s.families || []).slice(0, 14).map((f) =>
        `<button class="roster-item" data-action="inspectFamily" data-arg="${esc(f.surname)}"><span><b>${esc(f.surname)}</b> (${f.members}) · ${esc(f.occupation)}</span><b>MK ${fmt(f.tax || 0)}/mo · <span class="${f.welfare === 'Well off' ? 'up' : f.welfare === 'Struggling' ? 'down' : 'warn'}">${esc(f.welfare)}</span></b></button>`).join('')}</div><hr>
      ${btn('drive', 'Health & immunisation drive — MK 150,000', { off: s.drive > 0 })}${btn('upgradeAllHomes', 'Upgrade all ready homes')}<hr>${upgradeRow(s, 'plough', PLOUGH, 'plough')}`];
  },
  irrigation: (s) => ['Irrigation (Ulimi wothirira)', `<p>Treadle pumps and canals give every field a second, dry-season <i>dimba</i> harvest in September and shield crops from dry spells.</p>
    ${s.irrigation ? '<p class="up">Irrigation is running.</p>' : btn('flag', 'Install — MK 1,600,000', { arg: 'irrigation', off: s.tier < 2 || s.money < 1600000 })}
    ${s.tier < 2 ? '<p class="dim">Unlocks at tier 2.</p>' : ''}`],
  energy: (s) => ['Energy', `<p>${s.power ? '<span class="up">The solar mini-grid is live.</span>' : 'No electricity yet: the mill runs on diesel.'}</p>
    <div class="row"><span>Diesel</span><b>${fmt(s.fuel)} L</b></div>${btn('fuel', `Buy 240 L — MK ${fmt(240 * sim.FUEL_PRICE)}`, { arg: 240 })}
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

PANELS.livestock = (s) => {
  const h = s.herd;
  const carrying = sim.herdCarrying(s);
  const milk = Math.round((1 - Math.max(0.75, 1 - h.cattle / 200)) * 100);
  const kraals = s.buildings.filter((b) => b.type === 'kraal' && b.progress >= 1).length;
  const rows = [['cattle', 'Cattle (ng’ombe)'], ['goats', 'Goats (mbuzi)'], ['chickens', 'Chickens (nkhuku)']].map(([kind, label]) => {
    const price = sim.LIVESTOCK_PRICE[kind];
    return `<div class="row"><span>${label}</span><b>${fmt(h[kind])} head</b></div>
      <div class="buttons">${btn('herd', `Buy 1 — MK ${fmt(price)}`, { arg: `${kind}:1`, off: !kraals || s.money < price })}
      ${btn('herd', `Sell 5 — MK ${fmt(5 * Math.round(price * 0.75))}`, { arg: `${kind}:-5`, off: h[kind] < 5 })}
      ${btn('herd', 'Sell all', { arg: `${kind}:${-h[kind]}`, off: !h[kind] })}</div>`;
  }).join('');
  return ['Livestock & Kraal', `<div class="row"><span>Kraals</span><b>${kraals}</b></div>
    <div class="row"><span>Grazing capacity</span><b>${fmt(carrying)} head</b></div>
    <div class="row"><span>Milk grain offset</span><b class="up">−${milk}% food need</b></div>
    <p class="dim">Manure from each kraal adds +0.35 soil fertility to every field each month. Herds breed when grazing is good and thin during drought or hunger; selling animals in a dry spell is a time-honoured safety net.</p>
    <hr>${rows}<hr>${buildCard(s, 'kraal')}`];
};

PANELS.roads = (s) => {
  const count = (s.roads?.length || 0) + (s.bridges?.length || 0) * 2;
  const bonus = Math.min(12, count * 0.2);
  const cards = Object.entries(ROAD_DEFS).map(([key, d]) => `<button class="card" data-action="place" data-arg="${key}" ${s.money < d.cost ? 'disabled' : ''}>
    <b>${d.name}</b><span>${d.desc}</span><strong>MK ${fmt(d.cost)} / tile</strong>
    ${s.money < d.cost ? '<i>Not enough kwacha</i>' : ''}</button>`).join('');
  return ['Roads & Bridges', `<div class="row"><span>Feeder roads</span><b>${s.roads?.length || 0} tiles</b></div>
    <div class="row"><span>Bridges</span><b>${s.bridges?.length || 0} tiles (MK ${fmt((s.bridges?.length || 0) * 5000)}/mo upkeep)</b></div>
    <div class="row"><span>Price bonus</span><b class="up">+${bonus.toFixed(1)}%</b></div>
    <p class="dim">Roads must join the existing network, one tile at a time. Shift-click keeps placing. Bridges must connect two opposite riverbanks.</p>
    <div class="cards">${cards}</div><hr>${btn('removeMode', 'Remove a road or bridge (50% refund)')}`];
};

PANELS.council = (s) => {
  const levy = s.policies?.levy ?? 0;
  const offers = Object.entries(POLICY_OFFERS).map(([key, o]) => `<p><b>${o.name}</b> — ${o.desc}<br>
    <span class="dim">MK ${fmt(o.cost)} to start · MK ${fmt(o.upkeep)}/month</span></p>
    ${s.policies[key] ? '<p class="up">✔ Running</p>'
      : btn('policy', `Launch ${o.name} — MK ${fmt(o.cost)}`, { arg: key, off: s.money < o.cost || o.tier > s.tier })}<hr>`).join('');
  const routes = Object.entries(TRADE_ROUTES).map(([key, r]) => {
    const active = (s.tradeRoutes || []).includes(key);
    const locked = r.tier > s.tier || (r.needs && !sim.countDone(s, r.needs));
    const needLabel = r.needs ? `Needs ${BUILDINGS[r.needs]?.name || r.needs}` : `Tier ${r.tier}`;
    return `<div class="tech-card"><div class="row"><b>${esc(r.name)}</b><span class="${active ? 'up' : locked ? 'dim' : 'good'}">${active ? '✔ Active route' : `Tier ${r.tier}`}</span></div>
      <p class="dim">${esc(r.desc)}</p>
      <div class="row"><span>+MK ${fmt(r.income)}/mo · +${Math.round(r.bonus * 100)}% ${esc(GOODS[r.good]?.name || r.good)}</span><b>MK ${fmt(r.cost)}</b></div>
      ${active ? '' : btn('tradeRoute', locked ? needLabel : `Open route — MK ${fmt(r.cost)}`, { arg: key, off: locked || s.money < r.cost })}</div>`;
  }).join('');
  return ['Village Council', `<p class="dim">Set taxes and fund shared services. Every household pays monthly taxes scaled by home tier, job, welfare, and council levy.</p>
    <div class="row"><span>Season outlook</span><b>${s.outlook}</b></div>
    <div class="row"><span>Score</span><b>${fmt(sim.score(s))}</b></div>
    <div class="row"><span>Household taxes</span><b>MK ${fmt(s.householdTax || 0)}/mo (${(s.families || []).length} households)</b></div>
    <div class="row"><span>Market levy</span><b>${LEVIES[levy].name}</b></div>
    <div class="buttons">${LEVIES.map((l, i) => btn('levy', l.name, { arg: i, off: i === levy, cls: i === levy ? 'on' : '' })).join('')}</div><hr>
    <h4>District Trade Routes</h4>${routes}<hr>
    ${offers}`];
};

PANELS.works = (s) => {
  const broken = s.buildings.filter((b) => b.broken).length;
  const sites = s.buildings.filter((b) => b.progress < 1).length;
  const cash = Object.keys(s.stock).filter((g) => g !== 'maize'
    && !(g === 'tobacco' && !isAuctionOpen(s.month))).reduce((n, g) => n + s.stock[g], 0);
  return ['Works & Bulk Orders', `<p class="dim">Upgrade buildings in place by selecting them, or issue village-wide orders here.</p>
    <div class="row"><span>Broken pumps</span><b>${broken}</b></div>
    <div class="row"><span>Construction sites</span><b>${sites}</b></div>
    <div class="row"><span>Cash crops in store</span><b>${fmt(cash)} kg</b></div>
    <hr>${btn('repairAll', `Repair all broken — MK ${fmt(broken * 80000)}`, { off: !broken })}
    ${btn('sellAllCash', 'Sell all cash crops', { off: !cash })}<hr>
    ${btn('fertiliseAll', 'Fertilise all fields', { arg: '1' })}
    ${btn('fertiliseAll', 'Stop fertilising all fields', { arg: '0' })}
    ${btn('restWorn', 'Rest worn fields (fallow)')}<hr>
    ${btn('cancelConstruction', `Cancel all construction (${sites})`, { cls: 'danger', off: !sites })}
    <p class="dim">Demolishing a finished building recovers 40% of its cost and half its bricks; cancelling one under construction refunds 50%.</p>`];
};

for (const cat of Object.keys(CATEGORIES)) {
  PANELS[cat] = (s) => [CATEGORIES[cat], `<div class="cards">${Object.keys({ ...BUILDINGS, ...MATERIAL_BUILDINGS })
    .filter((t) => sim.buildingDef(t).cat === cat).map((t) => buildCard(s, t)).join('')}</div>`];
}

PANELS.civic = (s) => {
  const jobs = Object.entries(SPECIALTIES)
    .filter(([job]) => (s.specialists?.[job] || 0) > 0)
    .map(([job, def]) => `<div class="row"><span>${job}</span><b>${fmt(s.specialists[job])} · ${def.desc}</b></div>`).join('');
  const campaigns = Object.entries(CIVIC).map(([key, c]) => {
    const st = sim.civicStatus(s, key);
    return `<div class="tech-card"><div class="row"><b>${c.name}</b><span class="${st.ok ? 'good' : 'dim'}">${st.ok ? 'Ready' : st.reason}</span></div>
      <p class="dim">${esc(c.desc)}</p>
      <div class="row"><span>Cooldown ${c.cooldown} mo</span><b>MK ${fmt(c.cost)}</b></div>
      ${st.ok ? btn('civic', 'Launch campaign', { arg: key }) : ''}</div>`;
  }).join('');
  return ['Civic Campaigns & Specialists', `<p class="dim">Households take real jobs at your workplaces — teachers, nurses, traders, artisans, millers, fishers, herders and police each strengthen the village. Campaigns are targeted counterplay against outbreaks, hunger and market shocks.</p>
    <h4>Active occupations</h4>${jobs || '<p class="dim">Build workplaces to create specialists.</p>'}
    <h4>Council campaigns</h4>${campaigns}`];
};

PANELS.materials = (s) => ['Materials & Supply Chain', `<p class="dim">Poles and thatch feed your woodland and huts; a Brick Kiln fires bricks; Cement Works turns bricks into cement; an Iron Sheet Workshop rolls roofing sheets.</p>
  <div class="chain-flow">
    <div class="chain-node"><small>1. Woodland</small><b>${fmt(s.materials.poles)}</b><span>Poles/Thatch</span></div>
    <span class="chain-arrow">→</span>
    <div class="chain-node"><small>2. Brick Kiln</small><b>${fmt(s.bricks)}</b><span>Bricks</span></div>
    <span class="chain-arrow">→</span>
    <div class="chain-node"><small>3. Cement Works</small><b>${fmt(s.materials.cement)}</b><span>Cement</span></div>
    <span class="chain-arrow">→</span>
    <div class="chain-node"><small>4. Iron Sheets</small><b>${fmt(s.materials.iron)}</b><span>Sheets</span></div>
  </div>
  <div class="row"><span>Woodland cover</span><b>${Math.round(s.forest)}%</b></div>
  <div class="row"><span>Construction gang</span><b>${sim.labour(s).idle} idle hands · ratio ${Math.round(sim.labour(s).ratio * 100)}%</b></div>
  <hr><div class="cards">${Object.keys(MATERIAL_BUILDINGS).map((t) => buildCard(s, t)).join('')}</div>`];

function staffControls(state, b) {
  const need = b.type === 'field' ? sim.fieldNeed(state, b) : sim.buildingDef(b.type).workers;
  if (!need || b.progress < 1) return '';
  const staffed = sim.staffOf(state, b);
  const eff = Math.round(sim.staffEfficiency(state, b) * 100);
  return `<div class="row"><span>Workers:</span><b class="${eff >= 100 ? 'up' : eff < 70 ? 'down' : ''}">${staffed}/${Math.ceil(need)} · ${eff}% output</b></div>
    <div class="buttons">${btn('staff', '− 1 worker', { arg: `${b.id}:-1`, off: staffed <= 0 })}
    ${btn('staff', '+ 1 worker', { arg: `${b.id}:1` })}
    ${btn('autoStaff', 'Auto', { arg: b.id, off: b.manualStaff == null })}</div>`;
}

function coverageInfo(state, b) {
  const r = COVERAGE[b.type];
  if (!r || b.progress < 1 || b.broken) return '';
  const group = Object.entries(SERVICE_GROUPS).find(([, t]) => t.includes(b.type))?.[0];
  return `<div class="row"><span>Service radius:</span><b>${r} tiles · ${state.coverage?.[group] ?? 0}% of homes</b></div>`;
}

function homesteadSectionHtml(state) {
  const orchard = state.orchard || [];
  const pets = state.pets || [];
  const treeList = orchard.length
    ? orchard.map((t) => ORCHARD_TREES[t.kind]?.name || t.kind).join(' · ')
    : 'No fruit trees planted yet';
  const treeBtns = Object.entries(ORCHARD_TREES).map(([k, t]) =>
    btn('plantTree', `${t.name.split(' ')[0]} · MK ${fmt(t.cost)}`, {
      arg: k,
      off: orchard.length >= 6 || state.money < t.cost,
    })).join('');
  const petList = pets.length
    ? pets.map((p) => HOMESTEAD_PETS[p]?.name || p).join(' · ')
    : 'No animals in the courtyard yet';
  const petBtns = Object.entries(HOMESTEAD_PETS).map(([k, p]) =>
    btn('adoptPet', pets.includes(k) ? `✔ ${p.name.split(' ')[0]}` : `${p.name.split(' ')[0]} · MK ${fmt(p.cost)}`, {
      arg: k,
      off: pets.includes(k) || state.money < p.cost,
      cls: pets.includes(k) ? 'on' : '',
    })).join('');
  return `<div class="tech-card">
    <div class="row"><b>Courtyard Fruit Orchard</b><b>${orchard.length} / 6 trees</b></div>
    <p class="dim">${esc(treeList)}</p>
    <div class="orchard-grid">${treeBtns}</div>
    <hr>
    <div class="row"><b>Courtyard Companion Animals</b><b>${pets.length} / 3</b></div>
    <p class="dim">${esc(petList)}</p>
    <div class="buttons">${petBtns}</div>
  </div>`;
}

function inspector(state, selection) {
  if (selection.villager) {
    const v = selection.villager;
    const f = v.family;
    const shiftLabel = { dawn: 'Early dawn shift', evening: 'Day & evening duty', school: 'School hours', standard: 'Daytime shift' }[v.shift];
    const fav = sim.favorForVillager(v.job || 'Farmer');
    const usedFavors = state.favorsThisMonth || 0;
    const remainingFavors = Math.max(0, 3 - usedFavors);
    const quote = state.hunger > 0.1 ? 'We are trusting the granary to pull us through.'
      : (state.happiness || 60) >= 72 ? 'What a peaceful week in the village!'
        : 'Every pair of hands makes the compound stronger.';
    return [v.name, `<p class="dim">“Zikomo Mfumu! ${quote}”</p>
      <div class="row"><span>Age</span><b>${v.age}</b></div>
      ${v.job ? `<div class="row"><span>Job</span><b>${esc(v.job)}${v.experience ? ` · ${esc(v.experience)}` : ''}</b></div>` : ''}
      ${v.workplaceName ? `<div class="row"><span>Workplace</span><b>${esc(v.workplaceName)}</b></div>` : ''}
      <div class="row"><span>Doing</span><b>${esc(v.activity)}</b></div>
      ${v.traits?.length ? `<div class="row"><span>Character</span><b>${esc(v.traits.join(' · '))}</b></div>` : ''}
      ${v.gear ? `<div class="row"><span>Gear & attire</span><b>${esc(v.gear)}</b></div>` : ''}
      ${v.habit ? `<div class="row"><span>Daily habit</span><b>${esc(v.habit)}</b></div>` : ''}
      ${shiftLabel ? `<div class="row"><span>Schedule</span><b>${shiftLabel}</b></div>` : ''}
      ${f ? `<div class="row"><span>Household</span><b>${esc(f.surname)} family (${f.members})</b></div>
      <div class="row"><span>Household tax</span><b>MK ${fmt(f.tax || 0)}/mo</b></div>
      <div class="row"><span>Welfare</span><b>${esc(f.welfare)}</b></div>` : ''}
      <div class="row"><span>Mood</span><b>${state.happiness >= 70 ? 'Content' : state.happiness >= 50 ? 'Getting by' : 'Struggling'}</b></div>
      <div class="favor-card">
        <div class="row"><b>${esc(fav.title)}</b><span class="${remainingFavors > 0 ? 'up' : 'dim'}">${remainingFavors}/3 left this mo</span></div>
        <p class="dim">${esc(fav.prompt)}<br><b>Reward:</b> ${esc(fav.rewardDesc)}</p>
        ${btn('favor', remainingFavors > 0 ? fav.cta : 'Neighbours rested (next month)', { arg: `${fav.id}:${v.name}`, off: remainingFavors <= 0, cls: remainingFavors > 0 ? 'primary' : '' })}
      </div>
      <div class="buttons">${btn('locateVillager', 'Follow ▸', { arg: v.name })}${f ? btn('inspectFamily', `${esc(f.surname)} family`, { arg: f.surname }) : ''}</div>`];
  }
  const b = state.buildings.find((x) => x.id === selection.id);
  if (!b) return null;
  const d = sim.buildingDef(b.type);
  const l = sim.labour(state);
  const row = (k, v, cls = '') => `<div class="row"><span>${k}:</span><b class="${cls}">${v}</b></div>`;
  let body = '';
  if (b.progress < 1) body += row('Status', `Under construction ${Math.round(b.progress * 100)}%`, 'warn');
  else if (b.broken) body += row('Status', 'Broken down', 'down') + btn('repair', 'Repair — MK 80,000', { arg: b.id });
  else {
    const noFuel = b.type === 'chigayo' && !state.power && state.fuel <= 0;
    body += row('Status', noFuel ? 'Out of fuel' : 'Operational', noFuel ? 'down' : 'up');
    body += staffControls(state, b) + coverageInfo(state, b);
    if (b.type === 'homestead') body += homesteadSectionHtml(state);
    if (b.type === 'chigayo') body += row('Milling Capacity', '850kg/day') + row('Fuel', state.power ? 'Solar grid' : `${fmt(state.fuel)} L diesel`);
    if (b.type === 'pitch') {
      const cupPlayed = state.lastCupResult?.year === state.year && state.lastCupResult?.month === state.month;
      body += row('Matches', state.matchActive > 0 ? 'Match festival underway!' : 'Afternoon kickabouts (15:00–18:00)', state.matchActive > 0 ? 'up' : '');
      body += row('District Cup trophies', `${state.cups || 0}`, (state.cups || 0) > 0 ? 'up' : '');
      body += `<div class="buttons">${btn('playMatch', state.matchActive > 0 ? 'Match live now' : 'Friendly match — MK 40k', { off: state.matchActive > 0 || state.money < 40000 })}${btn('playCupMatch', cupPlayed ? 'Cup played this mo' : 'District Cup — MK 50k', { off: cupPlayed || state.money < 50000 })}</div>`;
    }
    if (d.income) body += row('Profit', `MK ${fmt((b.profit ?? d.income) / 4)}/week`, 'up');
    if (d.housing) {
      body += row('Residents', `up to ${d.housing}`);
      const residents = (state.families || []).filter((f) => f.homeId === b.id);
      if (residents.length) {
        const names = residents.slice(0, 3).map((f) =>
          `<button class="hint-go" data-action="inspectFamily" data-arg="${esc(f.surname)}">${esc(f.surname)}</button>`).join(', ');
        const taxSum = residents.reduce((sum, f) => sum + (f.tax || 0), 0);
        body += row('Households', `${residents.length} (${names}${residents.length > 3 ? '…' : ''})`);
        body += row('Household tax', `MK ${fmt(taxSum)}/mo`, 'up');
      }
    }
    if (b.type === 'monument') body += row('Heritage Victory', `${state.monumentAge || 0}/12 months standing`, (state.monumentAge || 0) >= 12 ? 'up' : '');
    if (d.water) body += row('Serves', `${d.water} people`);
    if (d.storage) body += row('Capacity', `${fmt(d.storage)} kg`);
  }
  if (b.type === 'field') {
    const crop = CROPS[b.crop];
    const locked = (b.planted && !sim.isPlantingWindow(state.month)) || b.fallow;
    const across = isAcrossRiver(state.biome, b.x, b.z, state.mapSeed);
    body += row('Crop', b.fallow ? 'Resting (fallow)' : b.planted ? `${Math.round(b.growth * 100)}% grown` : 'Fallow')
      + row('Harvest', b.fallow ? '—' : MONTHS[b.offSeason && b.planted ? 8 : crop.harvest])
      + row('Field soil', `${Math.round(b.soil ?? state.soil)}% ${(b.soil ?? state.soil) >= 65 ? '<span class="up">high</span>' : (b.soil ?? state.soil) < 40 ? '<span class="down">poor</span>' : ''}`)
      + (across ? row('Riverbank bonus', '+15% fertile bank', 'up') : '')
      + (b.lastCrop && b.lastCrop !== b.crop ? row('Last crop', `${CROPS[b.lastCrop].name} → rotation bonus`) : '')
      + row('Fertilizer', b.fallow ? 'Paused' : b.fertilised ? 'Applied' : b.fertilise ? 'Planned' : 'None')
      + `<label>Plant <select data-action="crop" data-arg="${b.id}" ${locked ? 'disabled' : ''}>${Object.entries(CROPS).map(([k, c]) => `<option value="${k}" ${k === b.crop ? 'selected' : ''}>${c.name}</option>`).join('')}</select></label>`
      + (locked ? `<p class="dim">${b.fallow ? 'End fallow to sow again.' : 'Change crops at planting time (Nov–Dec).'}</p>` : '')
      + staffControls(state, b)
      + btn('fertToggle', b.fertilise ? 'Stop fertilising this field' : 'Fertilise this field', { arg: b.id, off: b.fallow })
      + btn('fallow', b.fallow ? 'End fallow' : 'Rest field (fallow)', { arg: b.id });
  }
  const up = b.progress >= 1 ? sim.upgradeCost(state, b) : null;
  if (up) {
    const locked = up.tier > state.tier;
    const hStatus = d.housing ? sim.homeStatus(state, b) : null;
    const readyTag = hStatus?.upgradeReady ? '<span class="up-badge">Ready to upgrade</span> ' : '';
    const needRow = hStatus && !locked && !hStatus.upgradeReady
      ? `<p class="dim">Services: Water ${hStatus.water >= 0.6 ? '✓' : '✗'} · Sanitation ${hStatus.sanitation >= 0.45 ? '✓' : '✗'}${b.type === 'brickhouse' ? ` · Health ${hStatus.health >= 0.4 ? '✓' : '✗'}` : ''}</p>`
      : '';
    body += `<hr>${readyTag}${btn('upgrade', `Upgrade to ${BUILDINGS[up.to].name} — MK ${fmt(up.cost)}${up.bricks ? ` + ${fmt(up.bricks)} bricks` : ''}`, {
      arg: b.id, off: locked || state.money < up.cost || state.bricks < up.bricks, cls: hStatus?.upgradeReady ? 'upgrade-ready' : '',
    })}${needRow}${locked ? `<p class="dim">Unlocks at tier ${up.tier}.</p>` : '<p class="dim">Upgrades this building in place, keeping its location.</p>'}`;
  }
  const refund = b.progress < 1 ? Math.round(d.cost / 2) : Math.round(d.cost * 0.4);
  body += `<p class="dim">${d.desc}</p>${b.type === 'chigayo' ? btn('fuel', `Buy 240 L diesel — MK ${fmt(240 * sim.FUEL_PRICE)}`, { arg: 240 }) : ''}`
    + `<div class="buttons">${btn('rotateBuilding', 'Rotate 90° (R)', { arg: b.id })}${btn('move', 'Move', { arg: b.id })}${btn('demolish', b.progress < 1 ? `Cancel (MK ${fmt(refund)} back)` : `Demolish (MK ${fmt(refund)}${d.bricks ? ` + ${fmt(d.bricks / 2)} bricks` : ''} back)`, { arg: b.id, cls: 'danger' })}</div>`;
  return [d.name, body];
}

export class HUD {
  constructor(root, handlers) {
    this.root = root;
    this.handlers = handlers;
    this.open = null;
    this.modalKind = null;
    this.cache = new Map();
    this.simple = stored('mmudzi-simple', '1') === '1';
    root.innerHTML = `
      <header id="top">
        <div id="stats"></div>
        <div class="corner"><button id="auth-btn" class="auth-link" data-action="googleAuth" title="Google Sign-In & Cloud Saves">Sign in</button><button data-action="gazette" id="gazette-btn" title="M’mudzi Times Gazette">${ICONS.news}</button><button data-action="cycleSky" id="sky-btn" title="Sky lighting: Auto">${ICONS.sky}</button><button data-action="cycleRadio" id="radio-btn" title="Village Radio: Off">${ICONS.music}</button><button data-action="ledger" title="Village Ledger">${ICONS.chart}</button><button data-action="mute" title="Toggle sound" id="mute">${ICONS.soundOn}</button><button data-action="fullscreen" title="Enter fullscreen (F)" id="fullscreen-btn" aria-label="Toggle fullscreen">${ICONS.fullscreenEnter}</button><button data-action="menu" title="Menu, Chronicle & Settings">${ICONS.gear}</button></div>
        <div id="seasonbar"></div>
      </header>
      <div id="speed">
        <button data-action="speed" data-arg="0" title="Pause (Space)">${ICONS.pause}</button>
        <button data-action="speed" data-arg="1" title="Play — 1x (1 real day per month) (1)">${ICONS.play}</button>
        <button data-action="speed" data-arg="3" title="Fast — 3x (8 hours per month) (2)">${ICONS.fast}</button>
        <button data-action="speed" data-arg="8" title="Fastest — 8x (3 hours per month) (3)">${ICONS.faster}</button>
        <span id="monthbar"><i></i></span>
      </div>
      <div id="cam">
        <button data-action="rotate" data-arg="-1" title="Rotate left (Q)">↺</button>
        <button data-action="rotate" data-arg="1" title="Rotate right (E)">↻</button>
        <button data-action="zoom" data-arg="-1" title="Zoom out">−</button>
        <button data-action="zoom" data-arg="1" title="Zoom in">+</button>
        <button data-action="resetCam" title="Reset view (Home)">⌂</button>
        <button data-action="undo" title="Undo last placement (Ctrl+Z)">↶</button>
        <button data-action="removeMode" title="Erase roads & bridges (X)">✕</button>
      </div>
      <div id="objective"></div>
      <div id="trade-order" hidden></div>
      <div id="lenses" role="group" aria-label="Overlay views">
        <button data-action="lens" data-arg="water" title="Water coverage lens">Water</button>
        <button data-action="lens" data-arg="sanitation" title="Sanitation coverage lens">Sanitation</button>
        <button data-action="lens" data-arg="health" title="Health coverage lens">Health</button>
        <button data-action="lens" data-arg="security" title="Safety coverage lens">Safety</button>
        <button data-action="lens" data-arg="happiness" title="Home happiness lens">Happy</button>
      </div>
      <aside id="alerts"></aside>
      <aside id="mapbox"><canvas id="minimap" width="280" height="220"></canvas><span class="north">▲<br>N</span>
        <div class="modes">${[['map', 'Map'], ['soil', 'Soil'], ['forest', 'Forest'], ['coverage', 'Cover']].map(([k, n]) => `<button data-action="mapMode" data-arg="${k}">${n}</button>`).join('')}</div></aside>
      <section id="panel" class="box" hidden></section>
      <section id="inspect" class="box" hidden></section>
      <div id="placement" hidden></div>
      <div id="visiting-banner" hidden></div>
      <div id="tip" hidden></div>
      <nav id="menu">${MENU.map((g) => `<div class="group"><h4>${g.title || '&nbsp;'}</h4><div>${g.items.map(([id, icon, label]) =>
        `<button data-action="open" data-arg="${id}">${ICONS[icon]}<span>${label}</span></button>`).join('')}</div></div>`).join('')}</nav>
      <nav id="quick">${QUICK.map(([id, icon, label]) =>
        `<button data-action="open" data-arg="${id}">${ICONS[icon]}<span>${label}</span></button>`).join('')}
        <button data-action="goals">${ICONS.star}<span>Goals</span></button>
        <button data-action="mode" data-arg="full" class="more">▾<span>More</span></button></nav>
      <input id="import" type="file" accept="application/json,.json" hidden>
      <aside id="guide" class="box" hidden></aside>
      <div id="modal" hidden></div>`;
    root.addEventListener('click', (e) => {
      this.handlers.unlock?.();
      const el = e.target.closest('[data-action]');
      if (el && el.tagName !== 'SELECT' && el.tagName !== 'INPUT' && !el.disabled) this.handlers.action(el.dataset.action, el.dataset.arg);
    });
    root.addEventListener('change', (e) => {
      if (e.target.dataset.action === 'crop') {
        this.handlers.action('crop', `${e.target.dataset.arg}:${e.target.value}`);
        e.target.blur();
      } else if (e.target.dataset.action === 'rename') {
        this.handlers.action('rename', e.target.value);
      } else if (e.target.dataset.action === 'setMotto') {
        this.handlers.action('setMotto', e.target.value);
      }
    });
    this.setMuted(stored('mmudzi-muted', '0') === '1');
    // These lists never change; querying them five times a second did not either.
    this.buttons = {
      menu: [...root.querySelectorAll('#menu button')],
      speed: [...root.querySelectorAll('#speed button')],
      modes: [...root.querySelectorAll('.modes button')],
      lenses: [...root.querySelectorAll('#lenses button')],
    };
    this.monthBar = root.querySelector('#monthbar i');
    this.topDirty = true;
    this.applyMode();
  }

  applyMode() {
    if (this.root.dataset) this.root.dataset.mode = this.simple ? 'simple' : 'full';
  }

  setSimple(simple) {
    this.simple = Boolean(simple);
    this.applyMode();
  }

  setTheme(theme) {
    const mode = theme === 'light' ? 'light' : 'dark';
    if (this.root.dataset) this.root.dataset.theme = mode;
    if (typeof document !== 'undefined' && document.documentElement?.dataset) {
      document.documentElement.dataset.theme = mode;
    }
  }

  setMuted(muted) {
    this.$('#mute').innerHTML = muted ? ICONS.soundOff : ICONS.soundOn;
    this.$('#mute').title = muted ? 'Unmute sound' : 'Mute sound';
  }

  setFullscreen(active) {
    const el = this.$('#fullscreen-btn');
    if (!el) return;
    el.innerHTML = active ? ICONS.fullscreenExit : ICONS.fullscreenEnter;
    el.title = active ? 'Exit fullscreen (F)' : 'Enter fullscreen (F)';
    el.classList?.toggle?.('on', Boolean(active));
  }

  setSky(mode = 'auto') {
    const el = this.$('#sky-btn');
    if (!el) return;
    const labels = { auto: 'Auto cycle', dawn: 'Golden dawn', noon: 'Bright noon', sunset: 'Warm sunset', night: 'Starry night market' };
    el.title = `Sky: ${labels[mode] || 'Auto'} · tap to switch`;
    el.classList?.toggle?.('on', mode !== 'auto');
  }

  setRadio(mode = 'off') {
    const el = this.$('#radio-btn');
    if (!el) return;
    const labels = { off: 'Off', mbira: 'Mbira thumb piano', guitar: 'Acoustic guitar', rain_roof: 'Tin-roof rain' };
    el.title = `Village Radio: ${labels[mode] || 'Off'} · tap to cycle`;
    el.classList?.toggle?.('on', mode !== 'off');
  }

  setUser(user) {
    this.user = user || null;
    const el = this.$('#auth-btn');
    if (!el) return;
    if (this.user) {
      const label = String(this.user.displayName || this.user.email || 'Account').split(/\s|@/)[0].slice(0, 12);
      el.innerHTML = esc(label);
      el.title = `Signed in as ${this.user.email || this.user.displayName || 'Google user'} · Click for Cloud Saves`;
      el.classList?.toggle?.('signed', true);
    } else {
      el.innerHTML = 'Sign in';
      el.title = 'Sign in with Google to save your village to the cloud';
      el.classList?.toggle?.('signed', false);
    }
  }

  $(sel) { return this.root.querySelector(sel); }

  // Only touch the DOM when content changes, so clicks are never lost mid-update.
  // Returns true when the element was actually rewritten.
  set(sel, html) {
    if (this.cache.get(sel) === html) return false;
    this.cache.set(sel, html);
    const el = this.$(sel);
    if (!el) return false;
    el.innerHTML = html;
    return true;
  }

  // The top bar is re-measured only when its contents change or the window
  // resizes; reading offsetHeight on every update forced a synchronous layout.
  measureTop(dirty) {
    if (!dirty && !this.topDirty) return;
    this.topDirty = false;
    const height = this.$('#top').offsetHeight;
    if (height !== this.topHeight) {
      this.topHeight = height;
      document.documentElement.style.setProperty('--top', `${height}px`);
    }
  }

  refreshLayout() { this.topDirty = true; }

  updateTip(tip) {
    const el = this.$('#tip');
    if (!el) return;
    el.hidden = !tip;
    if (tip) this.set('#tip', tip);
  }

  update(state, ui) {
    // Five everyday numbers stay in Simple mode; the rest are one click away in
    // Full mode or in the Ledger, so a casual player isn't staring at a dashboard.
    const stat = (icon, value, title, advanced = false) =>
      `<div class="stat${advanced ? ' advanced' : ''}" title="${title}">${ICONS[icon]}<span>${value}</span></div>`;
    const delta = state.popDelta > 0 ? ` <span class="up">(+${state.popDelta})</span>`
      : state.popDelta < 0 ? ` <span class="down">(${state.popDelta})</span>` : '';
    const l = sim.labour(state);
    const runway = sim.grainRunway(state);
    const runwayTone = runway.months < 2 ? 'down' : runway.months < 4 ? 'warn' : 'up';
    const dayOfMonth = Math.min(30, Math.floor(Math.max(0, Math.min(0.9999, ui.monthProgress ?? state.monthProgress ?? 0)) * 30) + 1);
    const netRate = state.lastIncome - state.lastUpkeep;
    const statsChanged = this.set('#stats', [
      stat('calendar', `${MONTHS[state.month]} Yr ${state.year} · Day ${dayOfMonth}`,
        `Year ${state.year}, ${MONTHS[state.month]} · Day ${dayOfMonth}/30 (${SEASON_LABEL[state.month]}) · 1 real day = 1 month at 1x`),
      stat('people', `${fmt(state.pop)}${delta}`, `Population · workforce ${l.available}, ${l.demand} jobs · housing ${state.housing}`),
      stat('money', `${money(state.money)}${state.debt ? ` <span class="down" title="Loan">−${money(state.debt)}</span>` : ''}`,
        `Balance · ${netRate >= 0 ? '+' : '−'}MK ${fmt(Math.abs(netRate))}/mo (+MK ${fmt(state.lastIncome)} income, −MK ${fmt(state.lastUpkeep)} upkeep)`),
      `<div class="stat stat-rate" title="Monthly rate: +MK ${fmt(state.lastIncome)} income, −MK ${fmt(state.lastUpkeep)} upkeep & interest">${ICONS.chart}<span><span class="${netRate >= 0 ? 'up' : 'down'}">${netRate >= 0 ? '+' : '−'}${money(Math.abs(netRate))}/mo</span></span></div>`,
      stat('maize', `${fmt(state.stock.maize)} kg · <span class="${runwayTone}">${runway.months} mo</span>`,
        `Maize reserves (total ${fmt(sim.stockTotal(state))} / ${fmt(state.storage)} kg) · ${runway.months} months at ${fmt(runway.draw)} kg/mo · ${runway.planted ? `harvest in ${runway.toHarvest} mo` : 'no crops planted'}`),
      stat('water', `${state.water}%`, `Clean water access · ${state.coverage?.water ?? 0}% of homes within a borehole/well radius`, true),
      stat('tech', `${state.tech?.length || 0}`, state.research ? `Studying ${TECH[state.research.key].name} (${state.research.months} mo)` : 'Fields of study completed', true),
      stat('sprout', `${Math.round(state.soil)}%`, 'Soil fertility', true),
      stat('health', `${state.health}%`, 'Health index', true),
      stat('food', `${state.foodHappiness}%`, 'Food happiness', true),
      stat('bag', `${state.fertiliser} bags`, 'Fertilizer in store', true),
      stat('build', `${fmt(state.materials.poles)}p · ${fmt(state.bricks)}b · ${fmt(state.materials.cement)}c · ${fmt(state.materials.iron)}i`,
        'Poles/thatch, kiln bricks, cement and iron sheets for construction', true),
      stat(state.power ? 'solar' : 'fire', state.power ? 'Grid' : `${fmt(state.fuel)} L`, 'Fuel / electricity', true),
      `<div class="stat policy advanced">${ICONS.bag}<span>${isAuctionOpen(state.month) ? 'Auction: <b class="up">Open</b>' : `Subsidy: <b class="${state.vouchers ? 'up' : 'down'}">${state.vouchers ? 'Active' : 'Used up'}</b>`}</span></div>`,
      `<div class="stat advanced">${FLAG}</div>`,
    ].join(''));

    this.set('#seasonbar', seasonBar(state));

    // The bar wraps on narrow screens; keep the panels below it.
    this.measureTop(statsChanged);

    const goals = sim.milestones(state).filter((m) => !m.done);
    const stage = state.campaign != null ? CAMPAIGN_STAGES[state.campaign] : null;
    const mon = state.buildings.find((b) => b.type === 'monument' && b.progress >= 1 && !b.broken);
    const allGoals = state.won ? `<b>${state.wonderVictory ? 'Heritage Victory!' : 'Victory!'}</b> ${fmt(sim.score(state))} pts · sandbox mode<small>${state.achievements.length}/${sim.ACHIEVEMENTS.length} achievements · Year ${state.year}</small>`
      : stage ? `<b>${stage.title}</b> — ${stage.desc}<small>Campaign act ${state.campaign + 1}/${CAMPAIGN_STAGES.length}${mon ? ` · Tower stands ${state.monumentAge}/12 mo` : ''}</small>`
        : `<b>Objective:</b> ${goals.slice(0, 2).map((m) => m.label).join('<i>|</i>')}<small>Tier ${state.tier}: ${TIERS[state.tier - 1].name} · ${TIERS[state.tier - 1].milestones.length - goals.length}/${TIERS[state.tier - 1].milestones.length}${mon ? ` · Tower stands ${state.monumentAge}/12 mo` : ''}${state.relaxed ? ' · Relaxed' : ''}${state.difficulty !== 'normal' ? ` · ${state.difficulty}` : ''}</small>`;
    const stewardChip = `<button class="steward-chip${state.autoSteward ? ' on' : ''}" data-action="toggleSteward" title="Toggle Auto-Steward automatic helper">${state.autoSteward ? 'Auto-Steward: On' : 'Auto-Steward'}</button>`;
    if (this.simple && !state.won && !stage) {
      const [text, sub, action, arg] = nextHint(state);
      this.set('#objective', `<b>Next:</b> ${esc(text)}<small>${esc(sub)} <button class="hint-go" data-action="${action}" data-arg="${arg}">Go ▸</button> <button class="hint-go hint-fix" data-action="stewardFix" title="Auto-resolve one urgent task">Fix it ✨</button> ${stewardChip}</small>`);
    } else {
      this.set('#objective', `${allGoals}<small><button class="hint-go" data-action="goals">All goals ▸</button> ${stewardChip}</small>`);
    }

    const alerts = [];
    const add = (icon, text, tone, action = 'open', arg = '') => alerts.push(`<button class="alert ${tone}" data-action="${action}" data-arg="${arg}">${ICONS[icon]}<span>${esc(text)}</span></button>`);
    const petition = state.pendingPetition ? sim.PETITION_EVENTS.find((p) => p.id === state.pendingPetition) : null;
    if (petition) add('chat', `Petition: ${petition.title}`, 'info', 'openPetition');
    if (state.hunger > 0.05) add('food', 'Njala! Buy maize now', 'bad', 'open', 'maize');
    else if (runway.months <= 2) add('hourglass', `Grain for only ${runway.months} months`, 'bad', 'open', 'maize');
    else if (runway.months <= 4 || state.stock.maize < state.pop * 6) add('food', 'Grain stores running low', 'warn', 'open', 'maize');
    if (state.month === 9) add('rain', `Outlook: ${state.outlook}`, state.outlook === 'Good rains expected' ? 'info' : 'warn', 'open', 'council');
    if (state.month === 10) add('rain', `Planting season · ${state.outlook}`, 'info', 'open', 'fisp');
    if (state.buildings.some((b) => b.type === 'chigayo' && b.progress >= 1) && !state.power && state.fuel < sim.MILL_FUEL) add('fire', 'Maize Mill fuel low', 'warn', 'open', 'energy');
    if (state.stock.tobacco > 0) add('tobacco', isAuctionOpen(state.month) ? 'Tobacco harvest ready for Auction' : 'Tobacco bales awaiting Auction', 'good', 'open', 'tobacco');
    if (state.armyworm) add('bug', 'Fall armyworm! Spray (MK 120k)', 'bad', 'spray');
    const broken = state.buildings.filter((x) => x.broken);
    if (broken.length === 1) add('water', 'Borehole broken — inspect', 'warn', 'goto', broken[0].id);
    else if (broken.length > 1) add('water', `${broken.length} pumps broken — repair all`, 'bad', 'repairAll');
    if (state.pop >= state.housing) add('house', 'Housing is full', 'warn', 'open', 'housing');
    if (l.ratio < 0.8) add('community', 'Labour shortage', 'warn', 'open', 'community');
    if (state.water < 60) add('water', 'Clean water is scarce', 'warn', 'open', 'water');
    if ((state.coverage?.water ?? 100) < 55) add('water', 'Remote compounds lack water', 'warn', 'open', 'water');
    if ((state.coverage?.health ?? 100) < 30 && state.pop > 400) add('clinic', 'Build a clinic within reach of homes', 'warn', 'open', 'services');
    if (l.idle > 40) add('community', `${l.idle} workers idle — assign or send out`, 'info', 'open', 'community');
    if (!state.research && Object.keys(TECH).some((k) => sim.techStatus(state, k).ok)) {
      const next = Object.keys(TECH).find((k) => sim.techStatus(state, k).ok);
      add('star', `Research ready: ${TECH[next].name}`, 'good', 'tech');
    }
    if (state.research) add('star', `Studying ${TECH[state.research.key].name} — ${state.research.months} mo`, 'info', 'tech');
    const pinBroken = state.pins?.filter((p) => p.kind === 'repair').length || 0;
    if (pinBroken) add('water', `${pinBroken} building${pinBroken > 1 ? 's' : ''} broken — click pins to repair`, 'bad', 'open', 'works');
    if (state.drought) add('fire', 'Dry spell hurting crops', 'bad', 'open', 'irrigation');
    if (state.forest < 35 && !isRainy(state.month) && (state.herd.cattle + state.herd.goats) > 0) {
      add('farm', 'Livestock need fodder', 'warn', 'open', 'livestock');
    }
    if (state.matchActive > 0) add('star', 'Football match festival live at the pitch!', 'good', 'open', 'community');
    const todayTask = DAILY_TASKS.find((t) => t.id === state.dailyTask?.id);
    if (todayTask && !state.dailyTask?.claimed) add('star', `Today: ${todayTask.title}`, 'good', 'open', 'community');
    const todayDeal = CARAVAN_DEALS.find((d) => d.id === state.caravanDeal?.id);
    if (todayDeal && !state.caravanDeal?.bought) add('money', `Caravan: ${todayDeal.title}`, 'info', 'open', 'community');
    const curFest = SEASON_FESTIVALS[state.month];
    const festOpen = curFest && !(state.festivalYear === state.year && state.festivalMonth === state.month);
    if (festOpen) add('star', `Celebrate ${curFest.name}!`, 'good', 'open', 'community');
    else if (state.month === 3) add('star', 'Harvest Festival · Bunting up at the market!', 'good', 'open', 'groundnuts');
    else if (state.month === 6) add('star', 'Market Day · Celebrations across the village!', 'good', 'open', 'tobacco');
    const readyHomes = state.buildings.filter((b) => (b.type === 'hut' || b.type === 'brickhouse')
      && b.progress >= 1 && sim.homeStatus(state, b)?.upgradeReady);
    if (readyHomes.length >= 2) add('house', `${readyHomes.length} homes ready — upgrade all`, 'good', 'upgradeAllHomes');
    // Simple mode surfaces only what actually needs a decision, two at most.
    const simpleAlerts = [];
    const simpleAdd = (icon, text, tone, action, arg = '') => simpleAlerts.push(
      `<button class="alert ${tone}" data-action="${action}" data-arg="${arg}">${ICONS[icon]}<span>${esc(text)}</span></button>`);
    if (petition) simpleAdd('chat', `Petition: ${petition.title}`, 'info', 'openPetition');
    if (state.hunger > 0.05) simpleAdd('food', 'Njala — families are hungry, buy maize', 'bad', 'open', 'maize');
    else if (runway.months <= 2) simpleAdd('hourglass', `Only ${runway.months} months of grain left`, 'bad', 'open', 'maize');
    if (state.armyworm) simpleAdd('bug', 'Fall armyworm — spray the fields', 'bad', 'spray');
    else if (broken.length) simpleAdd('water', `${broken.length} pump${broken.length > 1 ? 's' : ''} broken — tap to repair`, 'warn', 'open', 'works');
    else if (state.matchActive > 0) simpleAdd('star', 'Football match festival underway!', 'good', 'open', 'community');
    else if (festOpen) simpleAdd('star', `${curFest.name} — tap to celebrate`, 'good', 'open', 'community');
    else if (readyHomes.length >= 2) simpleAdd('house', `${readyHomes.length} homes ready to upgrade`, 'good', 'upgradeAllHomes');
    else if (state.stock.tobacco > 0 && isAuctionOpen(state.month)) simpleAdd('tobacco', 'Tobacco auction is open — good time to sell', 'good', 'open', 'tobacco');
    else if (state.pop >= state.housing) simpleAdd('house', 'Housing is full — build compounds', 'warn', 'open', 'housing');
    else if (todayTask && !state.dailyTask?.claimed) simpleAdd('star', `Daily visitor: ${todayTask.title}`, 'good', 'open', 'community');
    const incomingCount = (ui.incomingGifts || []).filter((g) => !(state.claimedGiftIds || []).includes(g.id)).length;
    if (incomingCount > 0) {
      add('gift', `${incomingCount} neighbour welcome basket${incomingCount > 1 ? 's' : ''} waiting`, 'good', 'open', 'community');
      if (simpleAlerts.length < 2) simpleAdd('gift', `${incomingCount} neighbour gift${incomingCount > 1 ? 's' : ''} waiting`, 'good', 'open', 'community');
    }
    this.set('#alerts', (this.simple ? simpleAlerts.slice(0, 2) : alerts.slice(0, 6)).join(''));

    const visitEl = this.$('#visiting-banner');
    if (visitEl) {
      visitEl.hidden = !ui.visiting;
      if (ui.visiting) {
        const guestCount = Array.isArray(ui.visitingGifts) ? ui.visitingGifts.length : 0;
        this.set('#visiting-banner', `<span>Visiting <b>${esc(ui.visiting.name || state.name)}</b> by ${esc(ui.visiting.creatorName || 'Neighbour')}${ui.visiting.motto ? ` — “${esc(ui.visiting.motto)}”` : ''}${guestCount ? ` · ${guestCount} guestbook notes` : ''}</span>
          ${btn('sendGift', 'Applaud ❤️', { arg: 'applause' })}
          ${btn('openGiftModal', 'Send Basket', { cls: 'primary' })}
          ${btn('postcard', 'Postcard')}
          ${btn('returnHome', 'Return home')}`);
      }
    }

    const panel = this.$('#panel');
    if (this.open && !PANELS[this.open]) this.open = null; // unknown panel id: never crash the HUD
    panel.hidden = !this.open;
    if (this.open) {
      const [title, body] = PANELS[this.open](state, ui);
      this.set('#panel', `<h3>${title}<button class="x" data-action="closePanel">✕</button></h3><div class="scroll">${body}</div>`);
    }
    for (const el of this.buttons.menu) el.classList.toggle('on', el.dataset.arg === this.open);
    for (const el of this.buttons.speed) el.classList.toggle('on', Number(el.dataset.arg) === ui.speed);
    for (const el of this.buttons.modes) el.classList.toggle('on', el.dataset.arg === ui.mapMode);
    for (const el of this.buttons.lenses) el.classList.toggle('on', el.dataset.arg === ui.lens);

    const orderEl = this.$('#trade-order');
    if (orderEl) {
      const o = ui.tradeOrder;
      orderEl.hidden = !o;
      if (o) {
        const g = GOODS[o.good];
        const stock = Math.floor(state.stock[o.good] ?? 0);
        const canFill = stock >= o.kg;
        const est = Math.round(o.kg * sim.salePrice(state, o.good) * (1 + o.bonus));
        this.set('#trade-order', `
          <div class="to-head"><b>${esc(o.who)}</b><span>+${Math.round(o.bonus * 100)}% bonus</span></div>
          <p>Deliver <b>${fmt(o.kg)} kg ${esc(g?.name || o.good)}</b> for <b>MK ${fmt(est)}</b></p>
          <div class="to-actions">
            ${btn('fillOrder', canFill ? 'Deliver' : `Need ${fmt(o.kg - stock)} kg`, { off: !canFill, cls: canFill ? 'primary' : '' })}
            ${btn('skipOrder', 'Skip')}
          </div>`);
      }
    }

    const info = ui.selection && inspector(state, ui.selection);
    this.$('#inspect').hidden = !info;
    // Do not rebuild the crop dropdown while the player is using it.
    if (info && !(document.activeElement?.tagName === 'SELECT')) {
      this.set('#inspect', `<h3>${info[0]}<button class="x" data-action="closeInspect">✕</button></h3><div class="scroll">${info[1]}</div>`);
    }

    this.updateTip(ui.tip);
    const editor = ui.moving ? `Moving ${sim.buildingDef(ui.moving.type)?.name || 'building'}`
      : ui.placing ? (sim.buildingDef(ui.placing) || ROAD_DEFS[ui.placing])?.name
        : ui.removing ? 'Erase roads & bridges' : null;
    const placeEl = this.$('#placement');
    placeEl.hidden = !editor;
    if (editor) {
      const confirm = Boolean(ui.touch && ui.placeConfirm && ui.placing && !ROAD_DEFS[ui.placing]);
      this.set('#placement', `<span>${esc(editor)}</span>
        ${confirm ? btn('confirmPlace', 'Build here', { cls: 'primary' }) : ''}
        ${!ui.moving ? `<button class="act ${ui.keepPlacing ? 'on' : ''}" data-action="keepPlacing">${ui.keepPlacing ? '✔ ' : ''}Keep placing</button>` : ''}
        <button class="act cancel" data-action="cancelMode">Cancel</button>`);
    }
    if (this.monthBar) this.monthBar.style.width = `${Math.max(0, Math.min(100, (ui.monthProgress || 0) * 100)).toFixed(2)}%`;

    const guideEl = this.$('#guide');
    if (guideEl) {
      const idx = ui.guideStep;
      const modalOpen = this.$('#modal')?.hidden === false;
      const showGuide = idx != null && idx >= 0 && idx < GUIDE_STEPS.length && !ui.zen && !modalOpen;
      guideEl.hidden = !showGuide;
      this.setGuideHighlight(showGuide ? GUIDE_STEPS[idx].target(this) : null);
      if (showGuide) {
        const g = GUIDE_STEPS[idx];
        this.set('#guide', `
          <div class="guide-head">
            <span class="guide-step">Pointer ${idx + 1} of ${GUIDE_STEPS.length}</span>
            <button class="x" data-action="guideSkip" title="Close pointers">✕</button>
          </div>
          <h4>${esc(g.title)}</h4>
          <p>${esc(g.body)}</p>
          <div class="guide-actions">
            ${idx > 0 ? btn('guidePrev', 'Back') : btn('guideSkip', 'Dismiss')}
            ${btn('guideNext', g.cta, { cls: 'primary' })}
          </div>`);
      }
    }
  }

  setGuideHighlight(selector) {
    if (this._guideTarget && this._guideTarget.classList) {
      this._guideTarget.classList.remove('guide-pulse');
    }
    this._guideTarget = null;
    if (!selector || typeof this.root.querySelector !== 'function') return;
    const el = this.root.querySelector(selector);
    if (el && el.classList && typeof el.classList.add === 'function') {
      el.classList.add('guide-pulse');
      this._guideTarget = el;
    }
  }

  modal(html, kind = 'dialog') {
    const m = this.$('#modal');
    m.hidden = !html;
    this.modalKind = html ? kind : null;
    this.cache.delete('#modal');
    if (html) this.set('#modal', `<div class="box dialog">${html}</div>`);
  }

  showLog(state) {
    this.modal(`<h2>Village Chronicle</h2><div class="scroll log">${state.log.map((e) => `<p class="${e.level}">${ICONS[e.icon] || ICONS.info}<small>${MONTHS[e.month].slice(0, 3)} Y${e.year}</small> ${esc(e.text)}</p>`).join('')}</div>
      <div class="buttons">${btn('closeModal', 'Close')}</div>`);
  }

  showGoals(state) {
    const campaign = state.campaign != null ? `<h4>Campaign: The Great Boma</h4><ul>${CAMPAIGN_STAGES.map((c, i) =>
      `<li class="${i < state.campaign ? 'up' : ''}">${i < state.campaign ? '✔' : i === state.campaign ? '▸' : '○'} <b>${c.title}</b> — ${c.desc}</li>`).join('')}</ul>` : '';
    const tower = `<h4>Heritage Landmark</h4><p class="dim">Build the unique Boma Heritage Tower (tier 3, 400 bricks + 30 cement + 40 iron sheets) and keep it standing for 12 months for a Heritage Victory. Upkeep MK 250,000/mo.</p>
      <div class="row"><span>Tower standing</span><b>${state.monumentAge || 0} / 12 months</b></div>`;
    this.modal(`<h2>The road from village to boma</h2><div class="scroll">${campaign}${tower}${TIERS.map((t, i) => {
      const tier = i + 1;
      const list = tier === state.tier ? sim.milestones(state) : t.milestones.map((m) => ({ ...m, done: tier < state.tier }));
      return `<h4 class="${tier === state.tier ? 'now' : ''}">Tier ${tier}: ${t.name}</h4><ul>${list.map((m) => `<li class="${m.done ? 'up' : ''}">${m.done ? '✔' : '○'} ${m.label}</li>`).join('')}</ul>`;
    }).join('')}<h4>Achievements (${state.achievements.length}/${sim.ACHIEVEMENTS.length}) · Score ${fmt(sim.score(state))}</h4>
      <ul>${sim.ACHIEVEMENTS.map((a) => `<li class="${state.achievements.includes(a.id) ? 'up' : ''}">${state.achievements.includes(a.id) ? '✔' : '○'} <b>${a.name}</b> — ${a.desc}</li>`).join('')}</ul>
      </div><div class="buttons">${btn('closeModal', 'Close')}</div>`);
  }

  showVictory(state) {
    this.modal(`<h2>Zikomo! A thriving Boma</h2><p class="sub">Your village grew into a self-sustaining town.</p>
      <div class="row"><span>Final score</span><b class="up">${fmt(sim.score(state))}</b></div>
      <div class="row"><span>Years elapsed</span><b>${state.year}</b></div>
      <div class="row"><span>Residents</span><b>${fmt(state.pop)}</b></div>
      <div class="row"><span>Achievements</span><b>${state.achievements.length}/${sim.ACHIEVEMENTS.length}</b></div>
      <div class="row"><span>Forest / Soil</span><b>${Math.round(state.forest)}% / ${Math.round(state.soil)}%</b></div>
      <div class="buttons">${btn('dismissVictory', 'Keep playing in sandbox')}${btn('log', 'Read the chronicle')}</div>`);
  }

  showLedger(state) {
    const rows = state.history;
    const charts = [
      ['Population', [['Residents', '#8fdc5a', (r) => r.pop], ['Housing', '#e8b84b', () => state.housing], ['Net migration', '#66c4ff', (r) => r.migration || 0]]],
      ['Grain & Stores', [['Maize kg', '#f0c53a', (r) => r.maize], ['Capacity kg', '#9ab8c8', (r) => r.storage]]],
      ['Money', [['Balance MK', '#e9b93f', (r) => r.money], ['Debt MK', '#ff7a66', (r) => r.debt]]],
      ['Land & People', [['Soil %', '#8bc34a', (r) => r.soil], ['Forest %', '#5da0d0', (r) => r.forest], ['Health %', '#e0574a', (r) => r.health]]],
      ['Livestock', [['Cattle', '#e3a84a', (r) => r.cattle || 0], ['Goats', '#d8cdb4', (r) => r.goats || 0], ['Chickens', '#f4f1e8', (r) => r.chickens || 0]]],
      ['Market Prices', [['Maize ×100', '#f0c53a', (r) => (r.maizePrice ?? 1) * 100], ['Tobacco ×40', '#c8102e', (r) => (r.tobaccoPrice ?? 1) * 40], ['Groundnuts ×70', '#8fdc5a', (r) => (r.groundnutsPrice ?? 1) * 70]]],
    ].map(([title, series]) => `<h4>${title}</h4>${chart(rows, series.map(([label, color, value]) => ({ label, color, value })))}`).join('');

    const years = new Map();
    for (const r of rows) if (r.month === 11 || r === rows[rows.length - 1]) years.set(r.year, r);
    const table = years.size ? `<h4>Year by year</h4><div class="scroll ledger-table"><table>
      <tr><th>Year</th><th>Pop</th><th>Balance</th><th>Maize</th><th>Soil</th><th>Forest</th></tr>
      ${[...years.values()].map((r) => `<tr><td>${r.year}</td><td>${fmt(r.pop)}</td><td>MK ${fmt(r.money)}</td><td>${fmt(r.maize)} kg</td><td>${r.soil}%</td><td>${r.forest}%</td></tr>`).join('')}
      </table></div>` : '';
    this.modal(`<h2>Village Ledger</h2><div class="scroll">${charts}${table}</div>
      <div class="buttons">${btn('closeModal', 'Close')}</div>`);
  }

  showAnnual(state, year) {
    const rows = state.history.filter((r) => r.year === year);
    const last = rows[rows.length - 1];
    const first = rows[0] || last;
    if (!last) return;
    const popChange = last.pop - (first?.pop ?? last.pop);
    const income = rows.reduce((s, r) => s + (r.income || 0), 0);
    const upkeep = rows.reduce((s, r) => s + (r.upkeep || 0), 0);
    this.modal(`<h2>Year ${year} in Review</h2>
      <p class="sub">${TIERS[state.tier - 1].name}</p>
      <div class="row"><span>Population</span><b>${fmt(last.pop)} (${popChange >= 0 ? '+' : ''}${fmt(popChange)})</b></div>
      <div class="row"><span>Treasury</span><b>MK ${fmt(last.money)}</b></div>
      <div class="row"><span>Income / costs</span><b>MK ${fmt(income)} / MK ${fmt(upkeep)}</b></div>
      <div class="row"><span>Maize in store</span><b>${fmt(last.maize)} kg (${sim.grainRunway(state).months} months)</b></div>
      <div class="row"><span>Soil / Forest</span><b>${last.soil}% / ${last.forest}%</b></div>
      <div class="buttons">${btn('closeModal', 'Continue')}${btn('annualToggle', 'Hide yearly reports')}</div>`);
  }

  showHelp() {
    this.modal(`<h2>How to play M’mudzi</h2><div class="scroll help">
      <p class="sub">Grow a Malawian village into a thriving boma — at your own pace. No combat, no enemies, no twitch reflexes.</p>
      <h4>The five numbers at the top</h4>
      <ul>
        <li><b>Date</b> — one month passes every 20 seconds. Pause any time with ❚❚ or Space.</li>
        <li><b>People</b> — your villagers. Build more homes when they fill up.</li>
        <li><b>Money &amp; +/mo</b> — kwacha in the treasury and what you earn minus costs each month.</li>
        <li><b>Maize &amp; months left</b> — food in store. Keep 4+ months of grain; families eat most during the Jan–Mar lean season.</li>
      </ul>
      <h4>A year in three beats</h4>
      <ul>
        <li><b>Nov–Dec:</b> sow maize in your fields (tap a field to pick a crop).</li>
        <li><b>Jan–Mar:</b> lean season — buy grain if stores run low and repair broken pumps.</li>
        <li><b>April onward:</b> harvest, sell tobacco while the auction is open, and follow the <i>Next:</i> hint to grow the village.</li>
      </ul>
      <h4>Controls</h4>
      <p class="dim">Tap the bottom buttons to build or sell. Tap buildings, fields and villagers to inspect them. Drag to pan, right-drag to orbit, scroll or pinch to zoom. Open Settings (⚙) to switch Light/Dark appearance, show the FPS overlay, or toggle yearly reports.</p>
      <p class="dim">Want more depth? Tap <b>More</b> on the bottom bar, or choose <b>Full</b> interface in Settings (⚙) for research, materials, occupations and worker assignment. Everything stays saved.</p>
      </div><div class="buttons">${btn('closeHelp', 'Got it')}${btn('replayGuide', 'Replay how-to-play pointers')}${btn('helpMode', this.simple ? 'Switch to Full interface' : 'Switch to Simple interface', { arg: this.simple ? 'full' : 'simple' })}</div>`);
  }

  showPetition(state) {
    const p = sim.PETITION_EVENTS.find((x) => x.id === state.pendingPetition);
    if (!p) { this.modal(null); return; }
    this.modal(`<h2>Village Petition</h2>
      <p class="sub">${esc(p.title)}</p>
      <p style="margin-bottom:14px">${esc(p.desc)}</p>
      <div class="starts" style="grid-template-columns:1fr">${p.choices.map((c, idx) =>
        `<button class="card petition-choice" data-action="choosePetition" data-arg="${idx}"><b>${esc(c.label)}</b><span>${esc(c.hint)}</span></button>`).join('')}</div>
      <div class="buttons">${btn('closeModal', 'Decide later')}</div>`);
  }

  showFamily(state, surname, villagers = []) {
    const fam = (state.families || []).find((f) => f.surname === surname);
    if (!fam) { this.modal(null); return; }
    const home = state.buildings.find((b) => b.id === fam.homeId);
    const homeName = home ? (sim.buildingDef(home.type)?.name || home.type) : 'Traditional Compound';
    const members = (villagers || []).filter((v) => v.family?.surname === surname || v.name?.endsWith(` ${surname}`));
    const roster = members.length
      ? members.map((v) => `<div class="roster-item">
          <span><b>${esc(v.name)}</b> (${v.age}) · ${esc(v.job || 'Villager')}<br><small class="dim">${esc(v.activity || '')}${v.traits?.length ? ` · ${esc(v.traits.join(', '))}` : ''}</small></span>
          ${btn('locateVillager', 'Follow ▸', { arg: v.name })}
        </div>`).join('')
      : '<p class="dim">Household residents are currently out around the village.</p>';
    const famStories = (state.lifeStories || []).filter((st) => st.familyName === surname).slice(0, 5);
    const storyRows = famStories.length
      ? `<h4>Family milestones</h4><div class="scroll" style="max-height:130px">${famStories.map((st) =>
        `<div class="story-item"><b>${esc(st.title)}</b><span>${MONTHS[st.month]?.slice(0, 3) || ''} Yr ${st.year} · ${esc(st.detail)}</span></div>`).join('')}</div>`
      : '';
    this.modal(`<h2>${esc(fam.surname)} Household</h2>
      <p class="sub">${esc(homeName)} · ${fam.members} residents</p>
      <div class="row"><span>Primary trade</span><b>${esc(fam.occupation)}</b></div>
      <div class="row"><span>Monthly household tax</span><b>MK ${fmt(fam.tax || 0)}/mo</b></div>
      <div class="row"><span>Welfare</span><b class="${fam.welfare === 'Well off' ? 'up' : fam.welfare === 'Struggling' ? 'down' : 'warn'}">${esc(fam.welfare)}</b></div>
      ${storyRows}
      <h4>Household roster</h4><div class="scroll" style="max-height:210px">${roster}</div>
      <div class="buttons">${home ? btn('goto', 'Show compound', { arg: home.id }) : ''}${btn('closeModal', 'Close')}</div>`);
  }

  showGazette(state) {
    const issues = sim.getGazetteIssues(state);
    const items = issues.length
      ? issues.map((item) => `<article class="gazette-story">
          <small>${MONTHS[item.month]?.slice(0, 3) || ''} Yr ${item.year} · ${esc((item.tag || 'news').toUpperCase())}</small>
          <b>${esc(item.headline)}</b>
          <p>${esc(item.sub || '')}</p>
        </article>`).join('')
      : '<p class="dim">Press printing starts soon — harvest seasons, shows, and villager milestones appear here.</p>';
    this.modal(`<div class="gazette-paper">
      <div class="gazette-masthead">
        <small>EST. YEAR 1 · ${esc((state.name || 'M’MUDZI').toUpperCase())} EDITION · ${MONTHS[state.month]?.toUpperCase()} YR ${state.year}</small>
        <h2>The M’mudzi Times</h2>
        <p>${esc(state.motto || 'Warm Heart of the Valley')} · ${fmt(state.pop)} residents · ${state.showRibbons || 0} Show ribbons · ${state.cups || 0} Cup trophies</p>
      </div>
      <div class="scroll"><div class="gazette-grid">${items}</div></div>
      <div class="buttons">${btn('open', 'Community & Show ▸', { arg: 'community' })}${btn('closeModal', 'Close')}</div>
    </div>`);
  }

  showGiftModal(visiting, visitingGifts = []) {
    if (!visiting) { this.modal(null); return; }
    const kinds = Object.values(GIFT_BASKETS).map((g) =>
      `<button class="card" data-action="sendGiftWithNote" data-arg="${esc(g.kind)}"><b>${esc(g.name)}</b><span>${esc(g.desc)}</span></button>`).join('');
    const presets = GREETING_PRESETS.map((msg, idx) =>
      `<button class="act" data-action="pickGreeting" data-arg="${idx}">${esc(msg)}</button>`).join('');
    const guestbook = visitingGifts.length
      ? visitingGifts.slice(0, 6).map((g) => {
        const gdef = GIFT_BASKETS[g.kind] || GIFT_BASKETS.applause;
        return `<div class="story-item"><b>${esc(g.fromName || 'Neighbour')} · ${esc(gdef.name)}</b><span>“${esc(g.message || 'Warm greetings!')}”</span></div>`;
      }).join('')
      : '<p class="dim">Be the first chief to sign the guestbook!</p>';
    this.modal(`<h2>Send Welcome Basket</h2>
      <p class="sub">Leave a greeting & goodwill gift for <b>${esc(visiting.name || 'Neighbour')}</b> (your own village stores are untouched!)</p>
      <div style="text-align:left;margin-bottom:10px">
        <label>Greeting note <input id="gift-note-input" class="name-input" type="text" maxlength="100" value="${esc(GREETING_PRESETS[0])}" placeholder="Write a kind greeting…"></label>
        <div class="buttons">${presets}</div>
      </div>
      <div class="cards">${kinds}</div>
      <h4>Recent Guestbook Entries</h4>
      <div class="scroll" style="max-height:150px">${guestbook}</div>
      <div class="buttons">${btn('closeModal', 'Done')}</div>`);
  }

  showMenu(hasSave, inGame, slots = [], opts = {}) {
    const simple = opts.simple ?? this.simple;
    const pace = opts.pace ?? 'relaxed';
    const theme = opts.theme === 'light' ? 'light' : 'dark';
    const biome = BIOMES[opts.biome] ? opts.biome : 'valley';
    const mapSeed = Number(opts.mapSeed) || 0;
    const autoSteward = Boolean(opts.autoSteward);
    const showAnnual = Boolean(opts.showAnnual);
    const showFps = Boolean(opts.showFps);
    const villageName = esc(opts.villageName || 'M’mudzi');
    const motto = esc(opts.motto || 'Warm Heart of the Valley');
    const user = opts.user || this.user || null;
    const cloudSaves = Array.isArray(opts.cloudSaves) ? opts.cloudSaves : [null, null, null];
    const cloudBusy = Boolean(opts.cloudBusy);
    const publicVillages = Array.isArray(opts.publicVillages) ? opts.publicVillages : [];
    const visiting = opts.visiting || null;

    const setup = `<div class="setup">
      <div><span>Village name</span><input class="name-input" type="text" maxlength="22" data-action="rename" value="${villageName}" placeholder="M’mudzi" aria-label="Village name"></div>
      <div><span>Village motto</span><input class="name-input" type="text" maxlength="80" data-action="setMotto" value="${motto}" placeholder="Warm Heart of the Valley" aria-label="Village motto"></div>
      <div><span>Interface</span>${btn('mode', 'Simple', { arg: 'simple', cls: simple ? 'on' : '' })}${btn('mode', 'Full', { arg: 'full', cls: !simple ? 'on' : '' })}</div>
      <div><span>Helper</span>${btn('toggleSteward', 'Manual', { arg: '0', cls: !autoSteward ? 'on' : '' })}${btn('toggleSteward', 'Auto-Steward', { arg: '1', cls: autoSteward ? 'on' : '' })}</div>
      <div><span>Appearance</span>${btn('theme', 'Dark', { arg: 'dark', cls: theme === 'dark' ? 'on' : '' })}${btn('theme', 'Light', { arg: 'light', cls: theme === 'light' ? 'on' : '' })}</div>
      ${inGame ? '' : `<div><span>Pace</span>${btn('pace', 'Relaxed', { arg: 'relaxed', cls: pace === 'relaxed' ? 'on' : '' })}${btn('pace', 'Classic', { arg: 'classic', cls: pace === 'classic' ? 'on' : '' })}</div>`}
      ${inGame ? '' : `<div><span>Biome</span>${Object.entries(BIOMES).map(([k, b]) => btn('biome', b.name.split(' ')[0], { arg: k, cls: biome === k ? 'on' : '' })).join('')}${btn('reseedBiome', mapSeed ? `Seed #${mapSeed}` : 'New river', { arg: '', cls: mapSeed ? 'on' : '' })}</div>`}
      <div><span>Yearly reports</span>${btn('annualPref', 'Off', { arg: '0', cls: !showAnnual ? 'on' : '' })}${btn('annualPref', 'On', { arg: '1', cls: showAnnual ? 'on' : '' })}</div>
      <div><span>FPS overlay</span>${btn('fpsPref', 'Off', { arg: '0', cls: !showFps ? 'on' : '' })}${btn('fpsPref', 'On', { arg: '1', cls: showFps ? 'on' : '' })}</div>
    </div><p class="dim">${pace === 'relaxed' ? 'Relaxed: gentler droughts, floods and pests, plus extra grain to start.' : 'Classic: the original weather and harvest challenge.'}${inGame ? '' : ` · ${BIOMES[biome].name}: ${BIOMES[biome].desc}`}</p>`;

    const standardStarts = `
      <div class="starts">
        <button class="card" data-action="start" data-arg="centre"><b>Trading Centre</b><span>Year 4, planting season. 1,420 people, a market and a mill. Grow it into a boma — but the grain stores must last until April.</span></button>
        <button class="card" data-action="start" data-arg="village"><b>New Village</b><span>Year 1. A few thatched compounds, a rope well and 240 people. Start from subsistence.</span></button>
        <button class="card" data-action="start" data-arg="drought"><b>Drought Years</b><span>A harsher climate: dry spells are likely. Plant hardy cassava and pigeon peas, build storage, and consider irrigation or insurance.</span></button>
        <button class="card" data-action="start" data-arg="floodplain"><b>River Floodplain</b><span>Heavy rains wash out roads and spoil grain. Build on high ground and protect your harvest with cribs and silos.</span></button>
        <button class="card" data-action="start" data-arg="campaign"><b>The Great Boma Campaign</b><span>A guided three-act quest: heal the village, master the materials chain, and raise the Heritage Tower for a grand victory.</span></button>
      </div>`;

    const beginnerStarts = `
      <div class="starts beginner">
        <button class="card primary" data-action="start" data-arg="village"><b>Start a Village</b><span>A calm place to learn: 240 people, a few fields and a rope well. Build a borehole, clinic and school, and keep the grain stores full.</span><em>Recommended first game</em></button>
        <button class="card" data-action="start" data-arg="centre"><b>Start as a Trading Centre</b><span>Already a bustling town of 1,420 people with a maize mill and market. More to manage from day one.</span></button>
      </div>
      <details class="more-starts"><summary>More scenarios — drought, floods, guided campaign</summary><div class="starts" style="margin-top:8px">
        <button class="card" data-action="start" data-arg="drought"><b>Drought Years</b><span>Dry spells are likely. Plant hardy cassava and pigeon peas, and guard the granaries.</span></button>
        <button class="card" data-action="start" data-arg="floodplain"><b>River Floodplain</b><span>Heavy rains spoil grain. Build on high ground and protect your harvest.</span></button>
        <button class="card" data-action="start" data-arg="campaign"><b>The Great Boma Campaign</b><span>A guided three-act quest ending with the Heritage Tower.</span></button>
      </div></details>
      <div class="primer"><b>How to play in 30 seconds</b>
        <p>Months pass on their own — pause any time. Plant maize in Nov–Dec; it feeds everyone until April's harvest. Follow the <i>Next:</i> hint at the top (or tap <b>Fix it ✨</b>) and use the buttons below to build. Tap anything to see what it does.</p>
        ${btn('help', 'Read the beginner’s guide')}
      </div>`;

    const cloudBlock = user
      ? `<div class="cloud-box">
          <div class="cloud-head">
            <span>Signed in with Google as <b>${esc(user.displayName || user.email || 'Player')}</b></span>
            ${btn('googleSignOut', 'Sign out', { off: cloudBusy })}
          </div>
          <div class="slots">${[0, 1, 2].map((idx) => {
            const c = cloudSaves[idx];
            return `<div class="slot">
              <span><b>Cloud ${idx + 1}</b> — ${esc(c?.summary || 'Empty')}</span>
              ${c ? btn('cloudLoad', 'Load', { arg: idx + 1, off: cloudBusy }) : ''}
              ${inGame && !visiting ? btn('cloudSave', 'Save to cloud', { arg: idx + 1, off: cloudBusy }) : ''}
              ${c ? btn('cloudDelete', 'Delete', { arg: idx + 1, off: cloudBusy, cls: 'danger' }) : ''}
            </div>`;
          }).join('')}</div>
        </div>`
      : `<div class="cloud-box">
          <div class="cloud-head">
            <span><b>Save across devices</b><br><small class="dim">Sign in with Google to store and load your village in the cloud.</small></span>
            ${btn('googleSignIn', cloudBusy ? 'Signing in…' : 'Sign in with Google', { cls: 'google-btn', off: cloudBusy })}
          </div>
        </div>`;

    const neighborBlock = `<div class="cloud-box">
      <div class="cloud-head">
        <span><b>Neighbor Villages</b><br><small class="dim">Tour shared Malawian villages in peaceful 3D without altering your own save.</small></span>
        <div class="buttons" style="margin:0">
          ${visiting ? btn('returnHome', 'Return home', { cls: 'primary' }) : ''}
          ${user && inGame && !visiting ? btn('shareVillage', 'Share mine', { off: cloudBusy }) : ''}
          ${user && publicVillages.some((v) => v.ownerId === user.uid) ? btn('unshareVillage', 'Unshare', { off: cloudBusy, cls: 'danger' }) : ''}
          ${btn('refreshNeighbors', 'Refresh', { off: cloudBusy })}
        </div>
      </div>
      ${publicVillages.length ? `<div class="slots">${publicVillages.slice(0, 8).map((v) => `<div class="slot">
        <span><b>${esc(v.name)}</b> (${esc(v.creatorName || 'Elder')}) · ${fmt(v.pop || 0)} residents · Tier ${v.tier || 1}${v.cups ? ` · ${v.cups} cup${v.cups === 1 ? '' : 's'}` : ''}<br><small class="dim">${esc(v.motto || '')}</small></span>
        ${btn('visitNeighbor', 'Visit ▸', { arg: v.ownerId || v.id, off: cloudBusy })}
      </div>`).join('')}</div>` : '<p class="dim">No shared neighbor villages found yet — sign in and click “Share mine” to post yours!</p>'}
    </div>`;

    const summary = (s) => (typeof s === 'string' ? s : s?.summary ?? 'Empty');
    const slotRows = slots.map((s, i) => `<div class="slot">
      <span><b>Slot ${i + 1}</b> — ${summary(s)}</span>
      ${summary(s) === 'Empty' ? '' : btn('loadSlot', 'Load', { arg: i + 1 })}
      ${inGame && !visiting ? btn('saveSlot', 'Save here', { arg: i + 1 }) : ''}
    </div>`).join('');
    const latest = !inGame ? slots.findLastIndex?.((s) => summary(s) !== 'Empty') ?? -1 : -1;
    const resume = latest >= 0 ? `<div class="buttons">${btn('loadSlot', `Continue — Slot ${latest + 1} (${summary(slots[latest])})`, { arg: latest + 1, cls: 'act primary' })}</div>` : '';

    const quickTools = `<div class="buttons" style="margin-bottom:10px">
      ${inGame ? btn('gazette', 'M’mudzi Times') : ''}
      ${inGame ? btn('log', 'Chronicle') : ''}
      ${inGame ? btn('ledger', 'Village Ledger') : ''}
      ${inGame ? btn('zen', 'Photo / Zen view (H)') : ''}
      ${btn('help', 'How to play')}
    </div>`;

    this.modal(`<h1>M’mudzi</h1><p class="sub">“In the Village” — a relaxed Malawi village-to-town builder</p>
      ${quickTools}
      ${setup}
      ${cloudBlock}
      ${neighborBlock}
      ${simple ? beginnerStarts : standardStarts}
      ${resume}
      ${hasSave || inGame ? `<h4>Browser saved games</h4><div class="slots">${slotRows}</div>` : ''}
      <div class="buttons">${inGame ? btn('export', 'Export save JSON') : ''}${btn('import', 'Import save JSON')}${inGame ? btn('closeModal', 'Resume') : ''}</div>
      <p class="dim">Tap to build and inspect · drag to pan · pinch or scroll to zoom · ? for help</p>
      <details class="more-starts"><summary>Keyboard shortcuts</summary><p class="dim">Space pause · 1/2/3 speed · Q/E rotate camera · R rotate building · H photo mode · Home reset view · Esc cancel · T research · M materials · C civic · G goals · X erase roads · Ctrl+Z undo</p></details>`, 'menu');
  }
}
