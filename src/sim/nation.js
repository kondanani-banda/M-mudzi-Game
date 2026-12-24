// The country around the village: national shocks, problems to solve,
// development programmes and the route a project takes through local government.
// Figures are simplified for play; the lessons in civics.js carry the sources.

import { BUILDINGS } from './data.js';

export const PROGRAMMES = {
  compost: { name: 'Mbeya compost manure', cost: 90000, months: 3, evidence: 'Part of national policy',
    desc: 'Families make manure from crop residue and animal waste. Fields need a third less fertiliser and soil recovers.' },
  agroforestry: { name: 'Fertiliser trees (agroforestry)', cost: 250000, months: 24, evidence: 'Strong field evidence',
    desc: 'Plant nitrogen-fixing trees such as msangu among the maize. Slow to start, then lasting gains in soil and yield.' },
  conservation: { name: 'Conservation farming', cost: 180000, months: 6, evidence: 'Good, takes labour and practice',
    desc: 'Mulch, minimum digging and legume rotation hold moisture in the soil. Softens dry spells.' },
  droughtSeed: { name: 'Early-maturing drought-tolerant seed', cost: 300000, months: 1, evidence: 'Widely used',
    desc: 'Seed bred to cope with short, erratic rains.' },
  extension: { name: 'Farm business lessons (extension)', cost: 220000, months: 2, evidence: 'Trial evidence, best with cash or inputs',
    desc: 'An extension officer coaches planning and record keeping.' },
  cooperative: { name: 'Farmers’ cooperative', cost: 350000, months: 4, evidence: 'Helps when well run',
    desc: 'Sell together: stronger bargaining, fairer scales, no desperate sales to vendors. FISP now works through farmer organisations.' },
  cookstoves: { name: 'Clay cookstoves (chitetezo mbaula)', cost: 120000, months: 2, evidence: 'Saves wood if used and maintained',
    desc: 'Locally made stoves burn much less firewood than three stones.' },
  training: { name: 'Youth skills workshop', cost: 500000, months: 6, evidence: 'Mixed: needs real markets for the skills',
    desc: 'Tinsmithing, tailoring, solar repair and food processing for school leavers.' },
  savings: { name: 'Village savings groups (Banki M’khonde)', cost: 50000, months: 3, evidence: 'Strong for saving and small loans',
    desc: 'Neighbours save weekly and lend to each other.' },
};

export const PROJECTS = ['borehole', 'school', 'clinic', 'market', 'police', 'silo'];

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function nationDefaults() {
  return {
    programmes: {}, project: null, lastProjectYear: 0, lessons: [], solved: [],
    forexShort: false, costIndex: 1,
  };
}

// A programme counts once it has had time to work.
export const active = (state, key) => (state.programmes[key] ?? 0) >= PROGRAMMES[key].months;

// Malawi's financial year runs from April to March.
export const financialYear = (state) => (state.month >= 3 ? state.year : state.year - 1);

// Maize is cheap just after harvest and dear in the lean season.
export const MAIZE_SEASON = [1.3, 1.4, 1.35, 0.9, 0.75, 0.75, 0.85, 0.9, 1, 1.05, 1.1, 1.2];

export const CHALLENGES = [
  { id: 'hunger', title: 'Hunger and rain-fed farming', lesson: 'food',
    problem: 'Most families eat what one rainy season gives. A dry spell means hunger from January to March.',
    fixes: 'Irrigation, grain cribs or a silo, drought-tolerant seed, conservation farming.',
    goal: 'Irrigation or drought seed, safe storage, and three months of maize in store.',
    check: (s, has) => (s.irrigation || active(s, 'droughtSeed')) && (has('crib') || has('silo')) && s.stock.maize >= s.pop * 7 },
  { id: 'soil', title: 'Tired soil and costly fertiliser', lesson: 'fisp',
    problem: 'Planting maize year after year strips the soil, and imported fertiliser is expensive.',
    fixes: 'Compost manure, fertiliser trees, groundnut and soya rotation.',
    goal: 'Soil fertility 70% or better with compost or fertiliser trees working.',
    check: (s) => s.soil >= 70 && (active(s, 'compost') || active(s, 'agroforestry')) },
  { id: 'forex', title: 'Foreign exchange and fuel shortages', lesson: 'forex',
    problem: 'The country earns too few dollars to pay for fuel, fertiliser and medicine.',
    fixes: 'Grow crops that earn exports, depend less on diesel and imported inputs.',
    goal: 'Solar mini-grid, compost, and groundnuts or soya in the fields.',
    check: (s, has, crops) => has('solargrid') && active(s, 'compost') && (crops.has('soya') || crops.has('groundnuts')) },
  { id: 'markets', title: 'Selling cheap at harvest', lesson: 'markets',
    problem: 'Short of cash, farmers sell in April when prices are lowest, then buy back dearly in February.',
    fixes: 'A cooperative, good storage, a covered market and savings groups.',
    goal: 'Cooperative working, a marketplace and safe storage.',
    check: (s, has) => active(s, 'cooperative') && has('market') && (has('crib') || has('silo')) },
  { id: 'tobacco', title: 'Too dependent on tobacco', lesson: 'trade',
    problem: 'One crop brings much of the country’s export money, so one bad auction hurts everyone.',
    fixes: 'Add soya, groundnuts, cotton, sunflower, fish and processing.',
    goal: 'Four different crops growing, at least one of them a legume cash crop.',
    check: (s, has, crops) => crops.size >= 4 && (crops.has('soya') || crops.has('groundnuts')) },
  { id: 'forest', title: 'Disappearing forests', lesson: 'forest',
    problem: 'Firewood, charcoal and brick kilns cut trees faster than they grow, and soil washes away.',
    fixes: 'Woodlots, clay cookstoves, solar power.',
    goal: 'Forest cover 60% or better, a woodlot and clay cookstoves.',
    check: (s, has) => s.forest >= 60 && has('woodlot') && active(s, 'cookstoves') },
  { id: 'jobs', title: 'Young people without work', lesson: 'budget',
    problem: 'More young people finish school each year than there are steady jobs.',
    fixes: 'Secondary school, skills training, processing and local businesses.',
    goal: 'Skills workshop working, a secondary school and savings groups.',
    check: (s, has) => active(s, 'training') && has('secondary') && active(s, 'savings') },
  { id: 'health', title: 'Unsafe water and disease', lesson: 'services',
    problem: 'Cholera and malaria keep people from work and school.',
    fixes: 'Boreholes, latrines, a clinic and health drives.',
    goal: 'Clean water 90% or better, latrines and a clinic.',
    check: (s, has) => s.water >= 90 && has('latrine') && has('clinic') },
];

export function challengeStatus(state) {
  const done = state.buildings.filter((b) => b.progress >= 1);
  const has = (t) => done.some((b) => b.type === t);
  const crops = new Set(done.filter((b) => b.type === 'field').map((b) => b.crop));
  return CHALLENGES.map((c) => ({ ...c, met: Boolean(c.check(state, has, crops)), solved: state.solved.includes(c.id) }));
}

export function startProgramme(state, key, log) {
  const p = PROGRAMMES[key];
  if (!p) return { ok: false, reason: 'Unknown programme' };
  if (state.programmes[key] !== undefined) return { ok: false, reason: 'Already started' };
  if (state.money < p.cost) return { ok: false, reason: 'Not enough kwacha' };
  state.money -= p.cost;
  state.programmes[key] = 0;
  log(state, `Programme started: ${p.name} (results in ${p.months} months)`, 'good', 'community');
  return { ok: true };
}

// Village Development Committee -> Area Development Committee -> District Council.
export function proposeProject(state, type, log) {
  if (!PROJECTS.includes(type)) return { ok: false, reason: 'The fund does not cover that' };
  if (BUILDINGS[type].tier > state.tier) return { ok: false, reason: `Unlocks at tier ${BUILDINGS[type].tier}` };
  if (state.project) return { ok: false, reason: 'A proposal is already going through' };
  if (state.lastProjectYear === financialYear(state)) return { ok: false, reason: 'Only one project per financial year (April to March)' };
  state.project = { type, stage: 0, wait: 1 };
  state.lastProjectYear = financialYear(state);
  log(state, `VDC meeting agreed to ask for: ${BUILDINGS[type].name}`, 'info', 'community');
  return { ok: true };
}

export const PROJECT_STAGES = [
  'Village Development Committee has agreed it',
  'Area Development Committee has ranked it',
  'District Council has approved it',
  'Contractor procured, waiting for a site',
];

function advanceProject(state, log, findSite) {
  const p = state.project;
  if (!p) return;
  p.wait -= 1;
  if (p.wait > 0) return;
  if (p.stage < 3) {
    p.stage += 1;
    p.wait = p.stage === 3 ? 2 : 1;
    log(state, `${PROJECT_STAGES[p.stage]}: ${BUILDINGS[p.type].name}`, 'info', 'community');
    return;
  }
  if (findSite(state, p.type)) {
    log(state, `Construction Development Fund project started: ${BUILDINGS[p.type].name}`, 'good', 'build');
    state.project = null;
  } else {
    p.wait = 1;
    log(state, `No clear land for the ${BUILDINGS[p.type].name}: make room`, 'warn', 'build');
  }
}

export function nationMonth(state, { rand, log, findSite }) {
  for (const key of Object.keys(state.programmes)) state.programmes[key] += 1;

  // Foreign exchange shortages come and go, and push up imported costs.
  if (!state.forexShort && rand(state) < 0.09) {
    state.forexShort = true;
    log(state, 'Forex shortage: fuel queues, and fertiliser and diesel cost more', 'bad', 'fire');
  } else if (state.forexShort && rand(state) < 0.3) {
    state.forexShort = false;
    log(state, 'Fuel supplies have improved', 'good', 'fire');
  }
  // Prices rise faster during shortages and settle slowly afterwards.
  state.costIndex = clamp(state.costIndex + (state.forexShort ? 0.04 : -0.015), 1, 1.35);

  if (state.month === 3) {
    log(state, 'A new national financial year: Parliament has passed the budget. See Government', 'info', 'money');
  }
  if (active(state, 'agroforestry')) state.soil = clamp(state.soil + 0.35, 15, 100);
  if (active(state, 'compost')) state.soil = clamp(state.soil + 0.15, 15, 100);
  advanceProject(state, log, findSite);
}

// Reward each problem the first time it is solved.
export function awardSolutions(state, log) {
  for (const c of challengeStatus(state)) {
    if (!c.met || c.solved) continue;
    state.solved.push(c.id);
    state.money += 400000;
    log(state, `Problem solved: ${c.title}. District award of MK 400,000`, 'good', 'star');
  }
}
