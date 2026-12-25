/* node tests/engine.test.mjs   Runs everything, with the slow exact-against-simulated part spread over parallel processes.
 * Reads the engine and the data out of the built page, so it tests what you actually open.
 * Locked classes are only ever called by their symbol here.  SPDX-License-Identifier: AGPL-3.0-only */
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const shard = process.argv[2] === '--shard' ? +process.argv[3] : -1; /* index of one class to compare */
const html = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'frosthaven-modifier-sim.html'), 'utf8');
const grab = (id) => new RegExp(`<script[^>]*id="${id}"[^>]*>([\\s\\S]*?)</script>`).exec(html)[1];
const box = { Math, Map, Set, console }; box.self = box; vm.runInNewContext(grab('engine'), box);
const E = box.FHEngine, D = JSON.parse(grab('fh-data'));
const classes = D.open.map((c) => ({ label: c.name, ...c })).concat(D.locked.map((b) => ({ ...JSON.parse(Buffer.from(b.blob, 'base64').toString('utf8')), label: b.term })));

let pass = 0, failed = 0;
const ok = (name, good, got) => { good ? pass++ : failed++; console.log(`${good ? 'PASS' : 'FAIL'}  ${name}${got === undefined ? '' : '   -> ' + got}`); };
const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;
const T = (o = {}) => ({ shield: 0, hp: null, poison: false, ward: false, brittle: false, adv: false, dis: false, s: {}, ...o });
const S = (o = {}) => ({ attack: 3, pierce: 0, attacks: 1, order: 'addFirst', advRule: 'damage', ctx: {}, targets: [T()], extras: [], ...o });
const base = E.buildDeck([], [], {});
const C = (v, roll, fx) => ({ v, ...(roll ? { roll: 1 } : {}), ...(fx ? { fx } : {}) });
const X2 = { x2: 1, shuffle: 1 }, MISS = { miss: 1, shuffle: 1 };
const deckOf = (list) => ({ cards: list.map((c, i) => ({ n: 1, ...c, key: 'k' + i, face: E.face(c) })), size: list.length, adv: [], problems: [] });
/* play fixed draws, in the order given */
function fixed(cards, setup, targets = 1) {
  const P = E.prepare(deckOf(cards), setup), d = new E.Deck(P, () => 0), st = E.newState(P), out = [];
  d.pile = cards.map((_, i) => i).reverse(); d.disc = [];
  let t = E.begin(P, st);
  for (let i = 0; i < targets && t >= 0; i++) { const r = E.playAttack(P, st, d, t, () => {}); r.left = d.pile.length; r.state = E.copyState(st); out.push(r); t = E.nextTarget(P, st); }
  return targets === 1 ? out[0] : out;
}
const cond = (c) => ({ k: 'cond', cond: c, label: c });

/* started first, so it runs in other processes while the rules checks run here */
async function compareAll() {
  const jobs = classes.map((_, i) => i), out = [];
  const worker = async () => { while (jobs.length) { const i = jobs.shift(); out[i] = await new Promise((res) => { let t = ''; const p = spawn(process.execPath, [fileURLToPath(import.meta.url), '--shard', i]); p.stdout.on('data', (d) => (t += d)); p.stderr.on('data', (d) => (t += d)); p.on('close', () => { try { res(JSON.parse(t)); } catch { res({ good: false, line: t.slice(0, 300), worst: 99, comps: 0, over95: 0 }); } }); }); } };
  const all = Promise.all(Array.from({ length: Math.min(8, Math.max(2, os.cpus().length >> 1)) }, worker));
  return async () => {
  await all;
  console.log('\n== Exact against simulated, every class with every perk ==');
  let comps = 0, over95 = 0;
  out.forEach((o, i) => { comps += o.comps; over95 += o.over95; ok(`${classes[i].label.padEnd(15)} ${o.line}`, o.good && o.worst < 4.5, `largest gap ${o.worst.toFixed(2)} SE`); });
  ok(`Across ${comps} comparisons, about 5% should fall outside the 95% margin`, comps > 1000 && over95 / comps < 0.08, (100 * over95 / comps).toFixed(1) + '%');
  };
}
/* Three setups per class: average, miss, kill, every effect and the whole damage curve. The limit is 4.5 standard errors, because
   this makes well over a thousand comparisons and a 95% limit would be broken by chance about 5% of the time. */
function compareOne(c) {
  const n = 200000, setups = { normal: { adv: false }, advantage: { adv: true }, disadvantage: { dis: true } };
  const board = { allies: 1, infusions: 4, negConds: 2, tides: true, stored: 1, forced: true, others: 1, targetsAdj: true };
  const d = E.buildDeck(c.perks, c.perks.map((p) => p.count), { bless: 1, curse: 1 });
  let comps = 0, over95 = 0, worst = 0, good = !d.problems.length; const line = [];
  for (const [nm, o] of Object.entries(setups)) {
    const two = nm !== 'advantage'; /* advantage has the biggest tree, so one target there */
    const set = S({ attack: 4, pierce: 1, ctx: { ...board }, targets: two ? [T({ ...o, shield: 2, hp: 6, poison: true }), T({ shield: 1, brittle: true })] : [T({ ...o, shield: 2, hp: 6 })], extras: [T({ shield: 1 })] });
    /* a tree over 3 million attacks is retried with one target plus the one its own cards add */
    let P = E.prepare(d, set), e = E.exact(P, 3e6), tag = nm;
    if (!e && two) { set.targets.pop(); P = E.prepare(d, set); e = E.exact(P, 3e6); tag += ' (1+1 targets)'; }
    if (!e) { good = false; line.push(nm + ': no exact result'); continue; }
    const s = E.simulate(P, n, 42);
    const z = (a, b, se) => { comps++; const v = se > 0 ? Math.abs(a - b) / se : Math.abs(a - b) > 1e-9 ? 99 : 0; if (v > 1.96) over95++; worst = Math.max(worst, v); };
    const pz = (a, b) => { if (a * n > 10 || b * n > 30) z(a, b, Math.sqrt(a * (1 - a) / n)); };
    z(e.total.mean, s.total.mean, e.total.sd / Math.sqrt(n)); pz(e.total.miss, s.total.miss); pz(e.killAll, s.killAll);
    e.total.dist.forEach((p, i) => pz(p, s.total.dist[i] || 0)); e.total.mods.forEach((q) => pz(q.p, (s.total.mods.find((x) => x.v === q.v) || { p: 0 }).p)); e.total.fx.forEach((q, i) => pz(q.any, s.total.fx[i].any));
    e.targets.forEach((q, i) => { z(q.mean, s.targets[i].mean, q.sd / Math.sqrt(n)); pz(q.kill, s.targets[i].kill); pz(q.reached, s.targets[i].reached); });
    if (!near(e.mass, 1, 1e-9)) good = false;
    line.push(`${tag} ${e.total.mean.toFixed(3)}/${s.total.mean.toFixed(3)}`);
  }
  process.stdout.write(JSON.stringify({ line: line.join('  '), good, worst, comps, over95 }));
}
if (shard >= 0) compareOne(classes[shard]);
else {
const finish = await compareAll();
console.log('\n== Base deck ==');
const N = E.evaluate(base, S()), A = E.evaluate(base, S({ targets: [T({ adv: true })] })), Dd = E.evaluate(base, S({ targets: [T({ dis: true })] }));
ok('Deck has 20 cards', base.size === 20, base.size);
ok('Attack 3 normal is exactly 3.0', near(N.total.mean, 3) && N.method === 'exact', N.total.mean);
ok('Attack 3 advantage is 716/190', near(A.total.mean, 716 / 190), A.total.mean.toFixed(6));
ok('Attack 3 disadvantage is 424/190', near(Dd.total.mean, 424 / 190), Dd.total.mean.toFixed(6));
ok('Advantage + disadvantage together is a normal draw', near(E.evaluate(base, S({ targets: [T({ adv: true, dis: true })] })).total.mean, 3));

console.log('\n== Fixed draws, Attack 3 ==');
const f = (name, cards, set, want) => { const r = fixed(cards, set); ok(`${name} gives ${want}`, r.dealt === want, r.dealt); return r; };
const adv = S({ targets: [T({ adv: true })] }), dis = S({ targets: [T({ dis: true })] });
f('rolling +1, +0', [C(1, 1), C(0)], S(), 4);
f('rolling +1, 2x', [C(1, 1), X2], S(), 8);
f('rolling +1, 2x with "2x first" chosen', [C(1, 1), X2], S({ order: 'x2First' }), 7);
f('rolling +1, Miss', [C(1, 1), MISS], S(), 0);
f('advantage: rolling +1, +0, +2', [C(1, 1), C(0), C(2)], adv, 6);
f('disadvantage: rolling +1, +0, +2', [C(1, 1), C(0), C(2)], dis, 3);
const r3 = f('advantage: +0, rolling +1 (one card left over)', [C(0), C(1, 1), C(2)], adv, 4);
ok('   ... and no third card was drawn', r3.left === 1, `${r3.left} card left in the deck`);
f('advantage: Miss, rolling +1', [MISS, C(1, 1), C(2)], adv, 4);

console.log('\n== Which card is worse (disadvantage) ==');
const w = (name, a, b, atk, wantFirst) => { const r = fixed([a, b], S({ attack: atk, targets: [T({ dis: true })] })); ok(name, r.cards[0] === (wantFirst ? 0 : 1), 'uses card ' + (r.cards[0] + 1)); };
w('+0 stun then +2: unclear, first card', C(0, 0, [cond('stun')]), C(2), 3, true);
w('+2 then +0 stun: unclear, first card', C(2), C(0, 0, [cond('stun')]), 3, true);
w('+1 stun then +1: plain +1 is worse', C(1, 0, [cond('stun')]), C(1), 3, false);
w('+1 stun then +0 stun: +0 stun is worse', C(1, 0, [cond('stun')]), C(0, 0, [cond('stun')]), 3, false);
w('+2 stun then +0 muddle: unclear, first card', C(2, 0, [cond('stun')]), C(0, 0, [cond('muddle')]), 3, true);
w('2x then +2 at Attack 2: equal, first card', X2, C(2), 2, true);
w('2x then +1 at Attack 2: +1 is worse', X2, C(1), 2, false);
ok('Advantage "most damage" takes +2 over +0 stun', fixed([C(0, 0, [cond('stun')]), C(2)], adv).dealt === 5);
ok('Advantage "prefer effects" takes +0 stun over +2', fixed([C(2), C(0, 0, [cond('stun')])], S({ advRule: 'effects', targets: [T({ adv: true })] })).dealt === 3);

console.log('\n== Damage order ==');
const pz = { shield: 3, poison: true };
f('poisoned, +1, shield 3, pierce 2', [C(1)], S({ pierce: 2, targets: [T(pz)] }), 4);
f('... with ward', [C(1)], S({ pierce: 2, targets: [T({ ...pz, ward: true })] }), 2);
f('... with brittle', [C(1)], S({ pierce: 2, targets: [T({ ...pz, brittle: true })] }), 8);
let r = f('... with ward and brittle', [C(1)], S({ pierce: 2, targets: [T({ ...pz, ward: true, brittle: true })] }), 4);
ok('   ... which removes both', !r.state.wa[0] && !r.state.br[0]);
r = f('brittle, all damage blocked by shield', [C(0)], S({ targets: [T({ shield: 5, brittle: true })] }), 0);
ok('   ... keeps brittle for later', r.state.br[0] === 1);
r = f('ward halves 1 damage', [C(0)], S({ attack: 1, targets: [T({ ward: true })] }), 0);
ok('   ... and is used up', r.state.wa[0] === 0);
f('pierce above the shield adds nothing', [C(0)], S({ pierce: 9, targets: [T({ shield: 2 })] }), 3);
f('damage never goes below 0', [C(-2)], S({ attack: 1 }), 0);
let two = fixed([C(0, 0, [cond('poison')]), C(0)], S({ attacks: 2 }), 2);
ok('Poison from a card adds +1 to the next attack, not its own', two[0].dealt === 3 && two[1].dealt === 4, `${two[0].dealt}, ${two[1].dealt}`);
two = fixed([C(0, 0, [cond('brittle')]), C(0)], S({ attacks: 2 }), 2);
ok('Brittle from a card doubles the next damage, not its own', two[0].dealt === 3 && two[1].dealt === 6, `${two[0].dealt}, ${two[1].dealt}`);
{ const P = E.prepare(deckOf([C(1, 1, [cond('stun')]), MISS]), S()); const s = E.newState(P); let n = 0; const t = E.begin(P, s); E.resolve(P, s, t, 0, { rolled: [0], last: [1] }, () => n++); ok('Condition still lands on a Miss', n === 1); }
{ const c = [C(1, 0, [cond('stun'), { k: 'track', label: 'heal' }])]; const P = E.prepare(deckOf(c), S({ targets: [T({ hp: 4 })] })); const s = E.newState(P); const got = []; E.resolve(P, s, E.begin(P, s), 0, { rolled: [], last: [0] }, (t, i) => got.push(P.fxKeys[i])); ok('Killed target takes no condition, other effects still happen', got.join() === 'heal', got.join()); }

console.log('\n== Several targets share one shrinking deck ==');
const both = (deck, set) => { const P = E.prepare(deck, set); const e = E.exact(P, 1e7); return { e, P }; };
{ /* both miss = total 0 with every other card at least 1 damage */
  const { e } = both(base, S({ targets: [T(), T()] }));
  ok('Base deck (one Miss), two targets: chance both miss is 0', e.total.dist[0] === 0, e.total.dist[0]);
  ok('   ... chance at least one misses is 2/20', near(e.total.miss, 0.1), e.total.miss.toFixed(6));
  const s = E.simulate(E.prepare(base, S({ targets: [T(), T()] })), 100000, 1);
  ok('   ... and never in 100,000 simulated rounds', (s.total.dist[0] || 0) === 0);
  const P = E.prepare(deckOf([MISS]), S({ targets: [T(), T()] })), d = new E.Deck(P, E.rng(1)), st = E.newState(P);
  const t1 = E.begin(P, st), a = E.playAttack(P, st, d, t1, () => {}), before = d.shuffles, b = E.playAttack(P, st, d, E.nextTarget(P, st), () => {});
  ok('A deck that is only a Miss: the second Miss needs a reshuffle in between', a.miss && b.miss && before === 0 && d.shuffles === 1);
}
{ const d = E.buildDeck([], [], { bless: 10, curse: 10 }); ok('10 bless + 10 curse make 40 cards', d.size === 40 && E.buildDeck([], [], { bless: 14 }).size === 30, d.size);
  const P = E.prepare(d, S()), k = new E.Deck(P, E.rng(3)), st = E.newState(P); E.begin(P, st); let gone = 0;
  for (let i = 0; i < 40; i++) { const q = E.playAttack(P, st, k, 0, () => {}, 0); if (P.types[q.cards[0]].gone) gone++; }
  ok('All 20 bless and curse cards leave once drawn, 20 cards stay', gone === 20 && k.disc.length === 20, `${k.disc.length} in the discards`);
  const P2 = E.prepare(deckOf([{ x2: 1, gone: 'bless' }, { miss: 1, gone: 'curse' }, C(0)]), S()), k2 = new E.Deck(P2, E.rng(1)); for (let i = 0; i < 3; i++) E.playAttack(P2, E.newState(P2), k2, 0, () => {}, 0);
  ok('Bless and curse do not trigger the end-of-round shuffle', k2.endRound() === false);
  const P3 = E.prepare(deckOf([MISS, C(0)]), S()), k3 = new E.Deck(P3, E.rng(1)); for (let i = 0; i < 2; i++) E.playAttack(P3, E.newState(P3), k3, 0, () => {}, 0);
  ok('A base Miss does', k3.endRound() === true && k3.pile.length === 2); }
{ const c = [C(0, 0, [{ k: 'target', n: 1, label: 'add' }]), C(1), C(2), C(0)];
  const x = fixed(c, S({ extras: [T({ shield: 1 }), T()] }), 4);
  ok('"Add a target" causes exactly one more full attack with its own draw', x.length === 2 && x[1].dealt === 3, x.map((q) => q.dealt).join(', '));
  ok('   ... and none when nothing else is in range', fixed(c, S(), 4).length === 1); }

console.log('\n== What the modifier comes to ==');
{ const at = (r, v) => E.modAtLeast(r.total.mods, v), show = (x) => (100 * x).toFixed(2) + '%';
  const m = (o, d = base) => E.evaluate(d, S({ attack: 2, ...o }));
  ok('Attack 2, base deck: chance of −1 or higher is 18/20', near(at(m({}), -1), 0.9), show(at(m({}), -1)));
  ok('... +0 or higher 13/20, +1 or higher 7/20', near(at(m({}), 0), 0.65) && near(at(m({}), 1), 0.35));
  ok('... −2 or higher is everything but the Miss', near(at(m({}), -2), 0.95));
  ok('... advantage, −1 or higher: 1 − 2/20 × 1/19', near(at(m({ targets: [T({ adv: true })] }), -1), 1 - 2 / 380), show(at(m({ targets: [T({ adv: true })] }), -1)));
  ok('... disadvantage, −1 or higher: 18/20 × 17/19', near(at(m({ targets: [T({ dis: true })] }), -1), 306 / 380), show(at(m({ targets: [T({ dis: true })] }), -1)));
  ok('A 2x counts as +2 at Attack 2 and +5 at Attack 5', near(at(m({}), 2), 0.1) && near(at(m({ attack: 5 }), 5), 0.05) && near(at(m({ attack: 5 }), 3), 0.05));
  ok('Shield does not change the modifier', near(at(m({ targets: [T({ shield: 9 })] }), -1), 0.9));
  ok('Two targets: still a share per attack', near(at(m({ targets: [T(), T()] }), -1), 0.9), m({ targets: [T(), T()] }).total.attacks + ' attacks');
  ok('Rolling +1 then −2 is a modifier of −1', fixed([C(1, 1), C(-2)], S()).mod === -1); }

console.log('\n== Cards already in the discards ==');
{ const key = (f) => base.cards.find((c) => c.face === f).key;
  const d = (o) => E.buildDeck([], [], {}, Object.fromEntries(Object.entries(o).map(([k, v]) => [key(k), v])));
  const g = E.evaluate(d({ '+0': 6, 'Miss': 1 }), S({ attack: 2 }));
  ok('Six +0 and the Miss drawn: 13 cards left, no Miss, −1 or higher is 12/13', near(g.total.miss, 0) && near(E.modAtLeast(g.total.mods, -1), 12 / 13), (100 * E.modAtLeast(g.total.mods, -1)).toFixed(2) + '%');
  const all = E.evaluate(d({ '+0': 6, '+1': 5, '−1': 5, '+2': 1, '−2': 1, '2x': 1, 'Miss': 1 }), S());
  ok('Everything drawn: the discards are shuffled first, so it is a fresh deck again', near(all.total.mean, 3), all.total.mean);
  const last = d({ '+0': 6, '+1': 5, '−1': 5, '+2': 1, '−2': 1, '2x': 1 });
  const e = E.evaluate(last, S({ targets: [T(), T()] }));
  ok('Only the Miss left, two targets: first always misses, then all 20 are reshuffled, so the second misses 1/20', near(e.targets[0].miss, 1) && near(e.targets[1].miss, 0.05), e.targets[1].miss.toFixed(4));
  const few = d({ '+0': 5, '+1': 5, '−1': 4 }), P = E.prepare(few, S({ attacks: 2, targets: [T({ adv: true })] })), x = E.exact(P, 1e7), s = E.simulate(P, 300000, 4);
  ok('Exact and simulated agree from a half-used deck', Math.abs(x.total.mean - s.total.mean) < 4 * s.total.moe / 1.96 && x.total.mods.every((m) => Math.abs(m.p - (s.total.mods.find((q) => q.v === m.v) || { p: 0 }).p) < 0.005), `${x.total.mean.toFixed(4)} / ${s.total.mean.toFixed(4)}`);
  const c = E.buildDeck([], [], { bless: 2 }); ok('A drawn bless is not kept in the discards', E.buildDeck([], [], { bless: 2 }, { [c.cards.find((q) => q.gone).key]: 1 }).cards.every((q) => !q.out)); }

console.log('\n== Perks ==');
{ let n = 0, err = [], checks = 0, mixes = 0, shorts = 0;
  for (const c of classes) {
    const boxes = c.perks.reduce((s, p) => s + p.count, 0); if (boxes !== 18) err.push(`${c.label}: ${boxes} boxes`);
    c.perks.forEach((p, i) => { for (let k = 1; k <= p.count; k++) { n++; const t = c.perks.map(() => 0); t[i] = k; const d = E.buildDeck(c.perks, t, {}); const on = E.active(p, k);
      const want = 20 + on * ((p.add || []).reduce((s, q) => s + q.n, 0) - (p.remove || []).reduce((s, q) => s + q.n, 0));
      if (d.problems.length || d.size !== want) err.push(`${c.label} perk ${i + 1}`); if (p.remove) checks++;
      const e = E.evaluate(d, S()); if (!near(e.mass, 1, 1e-9)) err.push(`${c.label} perk ${i + 1} probabilities sum to ${e.mass}`); } });
    const full = E.buildDeck(c.perks, c.perks.map((p) => p.count), {}); if (full.problems.length) err.push(`${c.label}: all perks, missing cards`);
    /* any mix of perks is a subset of "all", but check random ones as well */
    const q = E.rng(7); for (let j = 0; j < 200; j++) { const t = c.perks.map((p) => (q() * (p.count + 1)) | 0), bad = E.buildDeck(c.perks, t, {}).problems.length > 0; mixes++;
      /* a box may only fail when the ticked perks really ask for more plain cards than the deck and the other perks hold */
      const have = { '-2': 1, '-1': 5, 0: 6, 1: 5 }; c.perks.forEach((p, i) => { const on = E.active(p, t[i]); (p.add || []).forEach((x) => { if (!x.fx && !x.roll && x.v in have) have[x.v] += x.n * on; }); (p.remove || []).forEach((x) => { have[x.v] -= x.n * on; }); });
      const short = Object.values(have).some((v) => v < 0); if (short) shorts++; if (bad !== short) err.push(`${c.label}: random mix`); }
  }
  ok('17 classes, 18 boxes each', classes.length === 17 && !err.some((e) => /boxes/.test(e)));
  ok(`Every perk at every count applies (${n} cases), ${checks} remove/replace cases all found their cards`, !err.length, err.join('; ') || 'no errors');
  ok(`${mixes} random perk mixes: a box only fails when its card is truly not in the deck`, !err.length, `${shorts} such mixes`); }
{ const c = { perks: [{ count: 3, combined: 1, noItem: 1 }] }; ok('A combined perk does nothing until every box is ticked', E.buildDeck(c.perks, [2], { itemMinus: 2 }).size === 22 && E.buildDeck(c.perks, [3], { itemMinus: 2 }).size === 20); }
{ const p = [{ count: 1, noScenario: 1 }]; ok('Ignoring scenario effects drops only the scenario −1 cards', E.buildDeck(p, [1], { itemMinus: 2, scenMinus: 3 }).size === 22); }

console.log('\n== Situational cards ==');
{ const by = (id) => classes.find((c) => c.perks.some((p) => (p.add || []).some((x) => (x.fx || []).some((q) => q.inputs && q.inputs.some((i) => i.id === id)))));
  const one = (id) => { const c = by(id); for (const p of c.perks) for (const x of p.add || []) if ((x.fx || []).some((q) => (q.inputs || []).some((i) => i.id === id))) return x; };
  const g = (name, card, set, want, rest = []) => { const o = fixed([card, ...rest].map((x) => ({ ...x, n: 1 })), set); ok(name, o.total === want, o.total); return o; };
  g('+1 card with 2 adjacent allies: Attack 3 deals 6', one('allies'), S({ targets: [T({ s: { allies: 2 } })] }), 6);
  g('... with none adjacent: 4', one('allies'), S(), 4);
  g('pairs of active bonuses: 5 active give +2', one('infusions'), S({ ctx: { infusions: 5 } }), 5, [C(0)]);
  g('+1 per negative condition: 3 give +3', one('negConds'), S({ ctx: { negConds: 3 } }), 6);
  g('"+2 instead" off: 4', one('tides'), S(), 4); g('"+2 instead" on: 5', one('tides'), S({ ctx: { tides: true } }), 5);
  g('Kill the summon for +4: 7', one('kills'), S({ summon: true, ctx: { kills: 1 } }), 7);
  g('... not when the attacker is not a summon: 4', one('kills'), S({ ctx: { kills: 1 } }), 4);
  g('1 damage to target and neighbours, shield 5: 1', one('others'), S({ targets: [T({ shield: 5 })] }), 1);
  { const o = g('... target takes 4, 2 others take 1 each', one('others'), S({ targets: [T({ s: { others: 2 } })] }), 4); ok('   ... splash counted apart', o.state.dmg[1] === 2, o.state.dmg[1]); }
  g('Forced movement adds 1 after the attack', one('forced'), S({ ctx: { forced: true } }), 4, [C(0)]);
  const st = one('stored'); const t = fixed([st, C(0), C(0), C(0)], S({ attacks: 3 }), 3);
  ok('"+2 on your next attack": 3, then 5, then 3', t.map((q) => q.dealt).join() === '3,5,3', t.map((q) => q.dealt).join());
  ok('   ... is an attack bonus, so 2x doubles it: 10', fixed([st, C(0), X2], S({ attacks: 2 }), 2)[1].dealt === 10); }
{ const c = classes.find((x) => x.perks.some((p) => p.adv && p.adv.when === 'water')), i = c.perks.findIndex((p) => p.adv), tk = c.perks.map((p, j) => (j === i ? p.count : 0));
  const m = (set) => E.evaluate(E.buildDeck(c.perks, tk, {}), set).total.mean;
  ok('A perk that grants advantage gives 716/190 only when its condition is met', near(m(S()), 3) && near(m(S({ ctx: { inWater: true } })), 716 / 190) && near(m(S({ targets: [T({ s: { tInWater: true } })] })), 716 / 190) && near(m(S({ summon: true, ctx: { inWater: true } })), 3)); }

console.log('\n== Exact against simulated, special cases ==');
{ const c = classes.find((x) => x.id === 'blinkblade'), d = E.buildDeck(c.perks, c.perks.map((p) => p.count), {}); const set = S({ attacks: 2 });
  const P = E.prepare(d, set), e = E.exact(P, 1e7), s = E.simulate(P, 400000, 5); ok('Two attacks a round with a carried bonus: exact and simulated agree', Math.abs(e.total.mean - s.total.mean) < 4 * s.total.moe / 1.96, `${e.total.mean.toFixed(4)} / ${s.total.mean.toFixed(4)} ± ${s.total.moe.toFixed(4)}`); }
{ /* a small deck that must reshuffle mid-attack */
  const d = deckOf([C(1, 1), C(0), C(2), MISS]); d.cards[0].n = 2; const set = S({ attacks: 3, targets: [T({ adv: true })] }), P = E.prepare(d, set), e = E.exact(P, 1e7), s = E.simulate(P, 400000, 9);
  ok('Running out of cards mid-attack: exact and simulated agree', Math.abs(e.total.mean - s.total.mean) < 4 * s.total.moe / 1.96, `${e.total.mean.toFixed(4)} / ${s.total.mean.toFixed(4)} ± ${s.total.moe.toFixed(4)}`); }
{ const a = E.simulate(E.prepare(base, S()), 100000, 7), b = E.simulate(E.prepare(base, S()), 100000, 7); ok('Same seed gives the same simulation', a.total.mean === b.total.mean); }

console.log('\n== Best next perk ==');
{ const nine = [0, 1, 1, 1, 1, 1, 1, 1, 1, 1]; const c = classes.find((x) => x.id === 'drifter'), k = E.rankPerks(c.perks, c.perks.map(() => 0), {}, [{ w: 1, setup: S(), left: nine }], {});
  ok('Lists every perk that is left, best first', k.list.length === c.perks.length && k.list.every((o, i) => !i || k.list[i - 1].useful / k.list[i - 1].boxes >= o.useful / o.boxes - 1e-12), k.list.slice(0, 3).map((o) => `#${o.i + 1} +${o.useful.toFixed(3)}`).join(', '));
  const m2 = k.list.find((o) => c.perks[o.i].remove && c.perks[o.i].remove[0].v === -2 && c.perks[o.i].add[0].v === 0);
  ok('Replacing −2 with +0 gains exactly 2/20', near(m2.gain, 0.1), m2.gain.toFixed(4));
  const u = (hp, d = base) => E.useful(E.evaluate(d, S({ targets: [T({ hp })] })), S({ targets: [T({ hp })] }), nine).mean;
  /* Attack 3 base deck: Miss 0, 1, 2 x5, 3 x6, 4 x5, 5, 2x = 6 */
  ok('Useful damage with 3 HP left: (0 + 1 + 5×2 + 13×3) / 20 = 2.5', near(u(3), 2.5), u(3).toFixed(4));
  ok('... with 200 HP left it is the plain average', near(u(200), 3));
  const mean9 = [1, 2, 3, 4, 5, 6, 7, 8, 9].reduce((s, h) => s + u(h), 0) / 9; ok('... with HP unknown it is the average over 1 to 9 HP', near(u(null), mean9), `${u(null).toFixed(4)} / ${mean9.toFixed(4)}`);
  const list = (id, set = S()) => { const q = classes.find((x) => x.id === id); return E.rankPerks(q.perks, q.perks.map(() => 0), {}, [{ w: 1, setup: set, left: nine }], {}).list.map((o) => ({ ...o, p: q.perks[o.i] })); };
  const minus1 = list('deathwalker').find((o) => o.p.remove && o.p.remove[0].n === 2 && !o.p.add); ok('Removing two −1 cards scores above zero', minus1.useful > 0.05, '+' + minus1.useful.toFixed(3));
  const three = list('drifter').find((o) => (o.p.add || []).some((q) => q.v === 3)), at3 = list('drifter', S({ targets: [T({ hp: 3 })] })).find((o) => o.i === three.i); ok('A +3 card is worth less when the enemy is nearly dead', at3.useful < three.useful && three.useful < three.gain, `${at3.useful.toFixed(3)} at 3 HP, ${three.useful.toFixed(3)} HP unknown, ${three.gain.toFixed(3)} average`);
  const dis = list('deathwalker').find((o) => o.chances.some((q) => q.label === 'Disarm')); ok('One rolling Disarm: 1 in 21 attacks', near(dis.chances.find((q) => q.label === 'Disarm').now, 1 / 21) && near(dis.useful, 0), (100 * dis.chances[0].now).toFixed(1) + '%');
  const multi = S({ targets: [T(), T({ hp: 4 })] }), ex = E.useful(E.evaluate(base, multi), multi, nine), si = E.useful(E.evaluate(base, multi, { method: 'sim', n: 300000, seed: 3 }), multi, nine); ok('Two targets: exact and simulated useful damage agree', Math.abs(ex.mean - si.mean) < 2 * si.moe && ex.moe === 0, `${ex.mean.toFixed(4)} / ${si.mean.toFixed(4)} ± ${si.moe.toFixed(4)}`);
  /* typical play: the weighted cases against the same average worked out by hand from single evaluations */
  const left = D.left[1], play = { values: [2, 2, 3], bonus: 1, adv: 0.2, dis: 0.3, left }, cs = E.typical(play), all = left.flat().reduce((a, b) => a + b, 0);
  ok('Typical attacks: the weights add up to 1', near(cs.reduce((s, q) => s + q.w, 0), 1));
  let hand = 0; for (const [atk, wa] of [[3, 2 / 3], [4, 1 / 3]]) for (const [t, wm] of [[{}, 0.5], [{ adv: true }, 0.2], [{ dis: true }, 0.3]]) left.forEach((l, shield) => { const d = E.evaluate(base, S({ attack: atk, targets: [T({ ...t, shield })] })).total.dist; l.forEach((w, hp) => { d.forEach((p, dmg) => { hand += wa * wm * w / all * p * Math.min(dmg, hp); }); }); });
  const got = E.combine(base, cs, {}); ok('... useful damage matches the sum by hand', near(got.useful, hand), `${got.useful.toFixed(5)} / ${hand.toFixed(5)}`);
  ok('... modifier chances add up to 1', near(got.mods.reduce((s, q) => s + q.p, 0), 1));
  ok('Monster hit points: 8 levels, each adds up to 1, and rise with level', D.left.length === 8 && D.left.every((l) => Math.abs(l.flat().reduce((a, b) => a + b, 0) - 1) < 0.002) && D.left.every((l, i) => !i || hpMean(l) > hpMean(D.left[i - 1])), D.left.map((l) => hpMean(l).toFixed(1)).join(' '));
  ok('Every class has level 1 attacks, all sensible numbers', classes.every((q) => q.attacks.some((a) => a[0] === 1) && q.attacks.every(([l, v]) => l >= 1 && l <= 9 && v >= 1 && v <= 10)));
  const dr = classes.find((q) => q.id === 'drifter'); ok('Drifter printed attacks at level 1 as on the cards', dr.attacks.filter((a) => a[0] === 1).map((a) => a[1]).join('') === '11112233');
  const pierce = E.rankPerks(dr.perks, dr.perks.map(() => 0), {}, E.typical({ values: [2, 3], bonus: 0, adv: 0, dis: 0, left }), {}).list.find((o) => o.effects.some((x) => /Pierce/.test(x))); ok('Pierce is worth something against real shields', pierce.useful > 0.03, '+' + pierce.useful.toFixed(3)); }
function hpMean(l) { return l.reduce((s, x) => s + x.reduce((q, w, i) => q + w * i, 0), 0); }

await finish();
console.log(`\n${pass} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
}
