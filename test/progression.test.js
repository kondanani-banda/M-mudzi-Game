import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/game.js';
import { BUILDINGS } from '../src/sim/data.js';

// A simple automated player that only uses the public actions a human has.
function place(s, type) {
  if (!sim.affordability(s, type).ok) return false;
  for (let z = 0; z < sim.MAP_H; z++) {
    for (let x = 0; x < sim.MAP_W; x++) {
      if (sim.canPlace(s, type, x, z).ok) return sim.build(s, type, x, z).ok;
    }
  }
  return false;
}

const has = (s, type) => s.buildings.some((b) => b.type === type);

function turn(s) {
  for (const good of ['tobacco', 'groundnuts', 'soya', 'chambo']) {
    if (sim.salePrice(s, good) > 0 && (good !== 'tobacco' || (s.month >= 3 && s.month <= 8))) sim.sell(s, good, 1e9);
  }
  if (s.stock.maize < s.pop * 4) sim.buyMaize(s, s.pop * 3);
  // Advance up the materials chain as the village grows.
  if (!has(s, 'cementworks') && s.tier >= 2 && s.bricks > 1200) place(s, 'cementworks');
  if (!has(s, 'workshop') && has(s, 'cementworks') && s.materials.cement > 24) place(s, 'workshop');
  if (s.month === 9 || s.month === 10) sim.buyFertiliser(s, Math.min(s.vouchers, 24), true);
  if (s.armyworm) sim.sprayArmyworm(s);
  for (const b of s.buildings) if (b.broken) sim.repair(s, b.id);
  if (s.pop < 3000 && s.pop > s.housing - 40) place(s, s.tier > 1 && s.bricks >= 8000 ? 'brickhouse' : 'hut');
  const want = ['kiln', 'woodlot', 'borehole', 'crib', 'clinic', 'school', 'latrine'];
  if (s.tier >= 2) want.push('police', 'solarpump', 'market', 'brickschool', 'secondary', 'silo');
  if (s.tier >= 3) want.push('hospital', 'factory');
  want.filter((t) => !has(s, t)).forEach((t) => {
    if (place(s, t) || !sim.affordability(s, t).ok) return;
    // No room left: clear a few fields, as a player would.
    for (const field of s.buildings.filter((b) => b.type === 'field')) {
      sim.demolish(s, field.id);
      if (place(s, t)) break;
    }
  });
  // Reinvest surplus in income: fields, businesses and better transport.
  const business = ['chigayo', 'golosale', 'tailor', 'bikeshop', 'mobilemoney', 'auction'].find((t) => !has(s, t));
  if (business && s.money > BUILDINGS[business].cost * 2) place(s, business);
  const fields = s.buildings.filter((b) => b.type === 'field').length;
  if (fields < s.pop / 180 && sim.labour(s).ratio === 1) place(s, 'field');
  if (s.money > 3000000) sim.upgradeTransport(s);
  // Rotate legumes into tired soil and replant cut woodland.
  s.buildings.filter((b) => b.type === 'field').forEach((f, i) => sim.setCrop(s, f.id, s.soil < 60 && i % 2 ? 'groundnuts' : i % 5 === 4 ? 'tobacco' : 'maize'));
  if (s.forest < 40 && s.buildings.filter((b) => b.type === 'woodlot').length < 8) place(s, 'woodlot');
  if (s.fuel < 60 && !s.power) sim.buyFuel(s, 240);
  if (s.tier >= 3 && !s.paved) sim.buyFlag(s, 'paved');
}

for (const scenario of ['village', 'centre']) {
  test(`a sensible player can win from the ${scenario} start`, () => {
    const s = sim.createGame(scenario);
    let months = 0;
    const reached = {};
    while (!s.won && months < 600) {
      turn(s);
      sim.advanceMonth(s);
      months += 1;
      reached[s.tier] ??= months;
    }
    console.log(scenario, { months, reached, pop: s.pop, money: s.money, soil: Math.round(s.soil), forest: Math.round(s.forest), bricks: s.bricks });
    assert.ok(s.won, `stuck at tier ${s.tier}, pop ${s.pop}, MK ${s.money}: ${sim.milestones(s).filter((m) => !m.done).map((m) => m.label)}`);
  });
}
