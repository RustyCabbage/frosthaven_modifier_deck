#!/usr/bin/env node
/* Builds frosthaven-modifier-sim.html from src/ and the Gloomhaven Secretariat data. No dependencies (Node 18+).
 *   node build/build.mjs                    fetch the latest data from GitHub
 *   node build/build.mjs --commit <sha>     fetch one fixed version
 *   node build/build.mjs --from <folder>    use a local checkout of gloomhavensecretariat
 *   node build/build.mjs --page-only        rebuild the page with the data already embedded
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { CARDS, PERKS } from './card-models.SPOILERS.mjs';
import { createRequire } from 'node:module';


const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'frosthaven-modifier-sim.html');
const REPO = 'Lurkars/gloomhavensecretariat';
const arg = (n) => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1] || true; };
const fail = (m) => { console.error('BUILD STOPPED: ' + m); process.exit(1); };

/* elite: share of elites among the normal and elite monsters (no bosses) in the scenarios' set-up, added up over 2, 3 and 4 players */
const GAMES = {
  fh: { name: 'Frosthaven', dir: 'data/fh', boxes: 18, elite: 0.4, special: 5, minStats: 100, salt: 'fh-sim:' },
  gh: { name: 'Gloomhaven', dir: 'data/gh', boxes: 15, elite: 0.34, special: 0, minStats: 80, salt: 'gh-sim:', rules: 'gh1' },
  gh2e: { name: 'Gloomhaven 2e', dir: 'data/gh2e', boxes: 18, elite: 0.385, special: 0, minStats: 100, salt: 'gh2e-sim:', noCards: 2 }
};
GAMES.fh.names = ['astral', 'banner-spear', 'blinkblade', 'boneshaper', 'coral', 'deathwalker', 'drifter', 'drill', 'fist', 'geminate', 'kelp', 'meteor', 'prism', 'shackles', 'shards', 'snowflake', 'trap'];
GAMES.gh.names = ['angry-face', 'brute', 'circles', 'cragheart', 'eclipse', 'lightning', 'mindthief', 'music-note', 'saw', 'scoundrel', 'spellweaver', 'squidface', 'sun', 'three-spears', 'tinkerer', 'triangles', 'two-mini'];
GAMES.gh2e.names = ['angry-face', 'bruiser', 'circles', 'cragheart', 'crossed-swords', 'eclipse', 'lightning', 'mindthief', 'music-note', 'saw', 'silent-knife', 'spellweaver', 'squidface', 'sun', 'three-spears', 'tinkerer', 'triangles', 'two-mini'];
const classFile = (f) => (f.endsWith('.json') ? [f.slice(0, -5)] : []);

/* ---------- source ---------- */
async function source() {
  const from = arg('--from');
  if (from) {
    const read = async (p) => JSON.parse(fs.readFileSync(path.join(from, p), 'utf8'));
    let commit = 'local copy';
    try { commit = execFileSync('git', ['-C', from, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(); } catch { /* not a git folder */ }
    const list = (dir) => fs.readdirSync(path.join(from, dir, 'character')).flatMap(classFile);
    const monsters = (dir) => fs.readdirSync(path.join(from, dir, 'monster'), { recursive: true }).filter((f) => f.endsWith('.json')).map((f) => `${dir}/monster/${f.split(path.sep).join('/')}`).sort();
    const decks = (dir) => fs.readdirSync(path.join(from, dir, 'character/deck')).flatMap(classFile);
    return { read, commit, list, decks, monsters, readText: async (p) => fs.readFileSync(path.join(from, p), 'utf8') };
  }
  const get = async (url, as = 'json') => { const r = await fetch(url, { headers: { 'User-Agent': 'frosthaven-modifier-sim-build' } }); if (!r.ok) fail(`${url} returned ${r.status}`); return r[as](); };
  let commit = arg('--commit');
  if (!commit) commit = (await get(`https://api.github.com/repos/${REPO}/commits/HEAD`)).sha;
  const raw = (p) => `https://raw.githubusercontent.com/${REPO}/${commit}/${p}`;
  const tree = await get(`https://api.github.com/repos/${REPO}/git/trees/${commit}?recursive=1`);
  if (tree.truncated) fail('the file list from GitHub is cut short; use --from with a clone');
  const files = tree.tree.map((f) => f.path);
  const list = (dir) => files.filter((f) => path.posix.dirname(f) === dir + '/character').flatMap((f) => classFile(path.posix.basename(f)));
  const decks = (dir) => files.filter((f) => path.posix.dirname(f) === dir + '/character/deck').flatMap((f) => classFile(path.posix.basename(f)));
  const monsters = (dir) => files.filter((f) => f.startsWith(dir + '/monster/') && f.endsWith('.json')).sort();
  return { commit, list, monsters, read: (p) => get(raw(p)), readText: (p) => get(raw(p), 'text') };
}

/* ---------- text ---------- */
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const ICONS = {
  'data.action.custom.fh-hourglass': 'time token', 'data.characterToken.blinkblade.time': 'time token',
  'data.action.custom.fh-shadow': 'Shadow', 'data.action.custom.fh-tides': 'Tide', 'data.characterIcon.boneshaper': 'Boneshaper',
  'game.action.custom.fh-infusion': 'Infusion bonuses', 'game.action.custom.fh-mode': 'perform a Mode action',
  'game.action.custom.fh-pressure-up': 'raise pressure', 'game.action.custom.fh-pressure-down': 'lower pressure',
  'game.action.custom.fh-resonance': 'resonance token', 'game.characterToken.shards.resonance': 'resonance token',
  'game.action.custom.fh-trophy': 'trophy token', 'game.characterToken.kelp.trophy': 'trophy token',
  'game.card.minus1': '−1', 'game.card.persistent': '(persistent bonus)', 'game.card.recover': 'recover', 'game.card.spent': 'spent',
  'data.action.custom.gh2e-doom': 'Doom', 'data.action.custom.gh2e-tear': 'tear', 'data.action.custom.gh2e-song': 'song', 'data.action.custom.gh2e-prescription': 'prescription',
  'data.action.custom.gh2e-supplies': 'supplies', 'data.action.custom.gh2e-bear-summon': 'the bear', 'data.action.custom.gh2e-command': 'Command',
  'game.card.lost': 'lost',
  'game.attackmodifier.double': '2x', 'game.items.slots.onehand': 'one-hand', 'game.items.slots.twohand': 'two-hand', 'game.element.wild': 'infuse any one element'
};
function resolver(labels) {
  const custom = (key) => key.split('.').reduce((o, k) => (o == null ? o : o[k]), labels[0]) ?? key.split('.').reduce((o, k) => (o == null ? o : o[k]), labels[1]);
  const raw = (ref) => { const m = /^%data\.(custom\.(?:fh|gh2e)\..+)%$/.exec(ref); const t = m && custom(m[1]); if (m && typeof t !== 'string') fail('no English text for ' + ref); return m ? t : ref; };
  const text = (s) => {
    let out = s;
    for (let i = 0; i < 5 && /%[^% ]+%/.test(out); i++) out = out.replace(/%([^%]+)%/g, (_, tok) => token(tok));
    out = out.replace(/<br>/g, ' ').replace(/<\/?i>/g, '').replace(/\s+/g, ' ').replace(/\s+([.,])/g, '$1').replace(/action with lost/g, 'action with a lost icon')
      .replace(/^infuse fire, ?infuse ice, ?infuse air, and infuse earth/, 'Fire, ice, air and earth').trim();
    if (/%[a-z]/i.test(out)) fail('unresolved placeholder in: ' + out);
    return cap(out);
  };
  const token = (tok) => {
    const [k, a] = tok.split(':');
    let m;
    if (k.startsWith('data.custom.')) return raw(`%${k}%`);
    if (ICONS[k]) return ICONS[k];
    if (k === 'game.custom.perks.ignoreScenario') return 'Ignore scenario effects';
    if (k === 'game.custom.perks.ignoreNegativeScenario') return 'Ignore negative scenario effects';
    if (k === 'game.custom.perks.ignoreNegativeItem') return 'Ignore negative item effects';
    if (k === 'game.custom.perks.ignoreNegativeItemFh') return 'Ignore item −1 effects';
    if (k === 'game.itemSlot' && a) return { onehand: 'one-hand', twohand: 'two-hand' }[a] || a;
    if (k === 'game.card.experience' && a) return `${a} experience`;
    if ((m = /^game\.characterIcon\.([\w-]+)$/.exec(k))) return `the ${title(m[1])}`;
    if ((m = /^game\.element\.(\w+)$/.exec(k))) return `infuse ${m[1]}`;
    if (k === 'game.damage') return a ? `${a} damage` : 'damage';
    if ((m = /^game\.action\.(\w+)\.valueSign$/.exec(k))) return `+${a} ${cap(m[1])}`;
    if ((m = /^game\.action\.(\w+)$/.exec(k))) return a ? `${cap(m[1])} ${a}` : cap(m[1]);
    if ((m = /^game\.attackmodifier\.plus(\d)$/.exec(k))) return `+${m[1]}`;
    if ((m = /^game\.condition\.(\w+)$/.exec(k))) return cap(m[1]);
    if ((m = /^game\.element\.consume\.(\w+)$/.exec(k))) return `consume ${m[1] === 'wild' ? 'any element' : m[1]}`;
    if (k === 'game.elementHalf') return `infuse ${a.replace('|', ' or ')}`;
    if (k === 'game.elementHalf.consume') return `consume ${a.replace('|', ' or ')}`;
    fail('unknown icon ' + tok);
  };
  return { raw, text };
}

/* ---------- cards ---------- */
const VALUE = { minus2: -2, minus1: -1, plus0: 0, plus1: 1, plus2: 2, plus3: 3, plus4: 4 };
/* Frosthaven's keys are bare; the others start with the edition */
const customKey = (ref) => { const m = /^%data\.custom\.(fh|gh2e)\.(.+)%$/.exec(ref); return m ? (m[1] === 'fh' ? '' : m[1] + '.') + m[2] : undefined; };
function model(table, ref, R, what) {
  const key = customKey(ref), m = table[key];
  if (!m) fail(`${what} uses custom text with no model: ${ref}`);
  if (m.raw !== R.raw(ref)) fail(`the source text of ${ref} changed; check its model.\n  model:  ${m.raw}\n  source: ${R.raw(ref)}`);
  return m;
}
function effect(e, R, where) {
  const sub = e.effects || [];
  const who = sub.map((s) => (s.type === 'specialTarget' ? (s.value === 'self' ? 'self' : s.value === 'allyShort' ? 'ally' : /^%/.test(s.value) ? R.text(s.value).replace(/^Target (?=\d)/, 'target ').replace(/^Target /, '') : fail('unknown target ' + s.value)) : s.type === 'range' ? `range ${s.value}` : s.type === 'custom' ? R.text(s.value).replace('Target ', '') : null)).find(Boolean);
  const n = +e.value;
  if (e.type === 'condition' && e.value === 'invisible' && !who) return { k: 'track', cond: 'invisible', who: 'self', label: 'Invisible (self)' };
  switch (e.type) {
    case 'refreshItem': return { k: 'track', label: 'Refresh an item' };
    case 'pierce': return { k: 'pierce', n, label: `Pierce ${n}` };
    case 'target': return { k: 'target', n, label: 'Add a target', inputs: [] };
    case 'push': case 'pull': return { k: 'push', label: `${cap(e.type)} ${n}` };
    case 'or': return { k: 'push', label: sub.map((s) => `${s.type} ${s.value}`).join(' or ').replace(/^./, (c) => c.toUpperCase()) };
    case 'shield': case 'retaliate': return { k: 'track', label: `${cap(e.type)} ${n} (self)` };
    case 'heal': return { k: 'track', label: `Heal ${n}${sub.filter((s) => s.type === 'condition').map((s) => ' + ' + cap(s.value)).join('')} (${who})` };
    case 'condition': return who ? { k: 'track', cond: e.value, who, label: `${cap(e.value)} (${who})` } : { k: 'cond', cond: e.value, label: cap(e.value) };
    case 'element': return { k: 'track', label: `Infuse ${e.value === 'wild' ? 'any element' : e.value}` };
    case 'elementHalf': return { k: 'track', label: `Infuse ${e.value.replace('|', ' or ')}` };
    case 'elementConsume': return { k: 'track', label: `Consume ${e.value === 'wild' ? 'any element' : e.value} to infuse ${sub[0].value === 'wild' ? 'any element' : sub[0].value}` };
    case 'custom': return structuredClone(model(CARDS, e.value, R, where).fx);
    default: fail(`${where}: unknown effect type ${e.type}`);
  }
}
function card(c, R, where) {
  const a = c.attackModifier;
  const o = { n: c.count };
  if (a.type === 'double') o.x2 = 1; else if (a.type === 'null' && a.shuffle) { o.miss = 1; o.shuffle = 1; } else if (a.type in VALUE) o.v = VALUE[a.type]; else fail(`${where}: unknown card ${a.type}`);
  if (a.shuffle && 'v' in o) o.shuffle = 1;
  if (a.rolling) o.roll = 1;
  if (a.effects) o.fx = a.effects.map((e) => effect(e, R, where));
  return o;
}
const NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six'];
const face = (c) => (c.miss ? 'Miss' : c.x2 ? '2x' : c.v < 0 ? '−' + -c.v : '+' + c.v);
const cardText = (c) => `${NUM[c.n]} ${c.roll ? 'rolling ' : ''}${face(c)}${c.fx ? ' “' + c.fx.map((f) => f.label).join(', ') + '”' : ''} ${c.n > 1 ? 'cards' : 'card'}${c.shuffle && c.v === -2 ? ' with the shuffle symbol' : ''}`;

function perk(p, R, where) {
  const o = { count: p.count };
  if (p.combined) o.combined = 1;
  const cards = (p.cards || []).map((c) => card(c, R, where));
  /* Source rule (AttackModifierBuildManager.replaceCount): a "replace" perk removes its first entry, or as many as replaceCount says. */
  for (const k of Object.keys(p)) if (!['type', 'count', 'combined', 'cards', 'custom', 'replaceCount', 'immunity' /* only for the app; the custom text says it */].includes(k)) fail(`${where}: unknown perk field ${k}`);
  if (p.immunity && !p.custom) fail(`${where}: an immunity without a text`);
  const out = p.replaceCount || 1;
  if (p.type === 'remove') o.remove = cards;
  else if (p.type === 'add') o.add = cards;
  else if (p.type === 'replace') { o.remove = cards.slice(0, out); o.add = cards.slice(out); }
  else if (p.type !== 'custom') fail(`${where}: unknown perk type ${p.type}`);
  const list = (a) => a.map(cardText).join(' and ');
  const parts = [];
  if (p.type === 'remove') parts.push(`Remove ${list(o.remove)}`);
  if (p.type === 'add') parts.push(`Add ${list(o.add)}`);
  if (p.type === 'replace') parts.push(`Replace ${list(o.remove)} with ${list(o.add)}`);
  if (p.custom) {
    if (/perks\.ignore(Negative)?Scenario%/.test(p.custom)) o.noScenario = 1;
    if (/perks\.ignoreNegativeItem(Fh)?%/.test(p.custom)) o.noItem = 1;
    parts.push(R.text(p.custom));
    if (PERKS[customKey(p.custom)]) o.adv = structuredClone(model(PERKS, p.custom, R, where).adv);
  }
  o.text = parts.join('. ');
  return o;
}

/* Class symbols, used as a one-colour mask: the class colour in the file is a spoiler, so it is taken out. */
function symbol(svg, id) {
  const s = svg.replace(/<\?xml[\s\S]*?\?>|<!--[\s\S]*?-->|<metadata[\s\S]*?<\/metadata>|<sodipodi:namedview[\s\S]*?(?:\/>|<\/sodipodi:namedview>)/g, '')
    .replace(/\s(?:sodipodi|inkscape|xmlns:(?!xlink))[\w:-]*="[^"]*"/g, '').replace(/#[0-9a-f]{6}\b/gi, '#000').replace(/\s+/g, ' ').replace(/> </g, '><').trim();
  if (!s.startsWith('<svg') || /sodipodi|<script|<image|\shref|\son\w+=/i.test(s)) fail(`unexpected content in the symbol of ${id}`);
  return s;
}
const title = (id) => id.split('-').map(cap).join(' ');

/* Printed attacks of a class: [card level, attack value] for every attack on a card half that is not lost
   when played, summons included because they draw from the same deck. Level X cards count as level 1.
   Attacks whose value is not a number (X and the like) are left out. A character's own Attack 1 counts as Attack 2: any card
   can be played as a basic Attack 2, so an Attack 1 is played for its effects or with a boost. Summons have no such choice. */
function attacks(deck) {
  const out = [];
  for (const a of deck.abilities) for (const [half, lost] of [['actions', 'lost'], ['bottomActions', 'bottomLost']]) {
    const lv = a.level === 'X' ? 1 : +a.level;
    const walk = (list) => (list || []).forEach((x) => {
      if (!x || typeof x !== 'object') return;
      const fixed = !x.valueType || x.valueType === 'fixed';
      if (x.type === 'attack' && !a[lost] && fixed && +x.value > 0) out.push([lv, Math.max(2, +x.value)]);
      if (x.type === 'summon') [x.valueObject].flat().forEach((v) => { const n = v && /^(\d+)( ?%game\.element\.\w+%)*$/.exec(String(v.attack ?? 0).trim()); if (n && +n[1] > 0) out.push([lv, +n[1]]); else if (v && !n && !/^(X|%game\.condition\.\w+%$)/i.test(v.attack)) fail('unknown summon attack: ' + v.attack); });
      walk(x.subActions);
    });
    walk(a[half]);
  }
  if (out.some(([l]) => !(l >= 1 && l <= 9))) fail('an attack on a card without a level from 1 to 9');
  if (!out.some(([l]) => l === 1)) fail('a class has no level 1 attack');
  return out.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}
/* Hit points an enemy has left when an attack lands, by monster level: left[level][shield][hp] = share of attacks.
   Every monster that is not a boss counts once; normal and elite in their ratio in the scenarios' set-up.
   It is worked down from full hit points by attacks from the base deck, with the printed attacks of all classes. Shields do not
   count here: otherwise the many attacks that bounce off would make high shields look far too common. */
async function hpLeft(src, all, G) {
  const E = createRequire(import.meta.url)('../src/engine.js'), stats = Array.from({ length: 8 }, () => []);
  const files = await Promise.all(src.monsters(G.dir).map((f) => src.read(f)));
  const skipped = new Set();
  for (const m of files) if (!m.boss) for (const s of m.stats || []) {
    const h = +(s.health ?? m.baseStat?.health), sh = (s.actions || []).concat(m.baseStat?.actions || []).find((a) => a.type === 'shield');
    if (!(h > 0)) skipped.add(m.name); else if (stats[s.level]) stats[s.level].push({ h, s: Math.min(3, sh ? +sh.value || 0 : 0), w: (s.type || m.baseStat?.type) === 'elite' ? G.elite : 1 - G.elite });
  }
  /* named scenario monsters with hit points that depend on the number of characters */
  console.log(`${G.name}: ${files.filter((m) => !m.boss && m.stats).length - skipped.size} monsters used. Left out because their hit points are a formula: ${skipped.size}`);
  if (skipped.size > G.special) fail('more monsters than expected have hit points that are not a number');
  if (stats.some((l) => l.length < G.minStats)) fail('too few monster stats');
  return stats.map((list, level) => {
    const pool = all.flatMap((c) => c.attacks.filter(([l]) => l <= Math.max(1, Math.min(9, 2 * level))).map(([, v]) => v));
    const left = [[], [], [], []], hit = [];
    for (const v of new Set(pool)) {
      const share = pool.filter((x) => x === v).length / pool.length;
      const t = { shield: 0, hp: null, poison: false, ward: false, brittle: false, adv: false, dis: false, s: {} };
      E.evaluate(E.buildDeck([], [], {}), { attack: v, pierce: 0, attacks: 1, summon: false, order: 'addFirst', advRule: 'damage', ctx: {}, extras: [], targets: [t] }).total.dist.forEach((p, d) => { hit[d] = (hit[d] || 0) + p * share; });
    }
    for (let s = 0; s < 4; s++) {
      const top = Math.max(0, ...list.map((m) => m.h)), at = new Float64Array(top + 1);
      list.filter((m) => m.s === s).forEach((m) => { at[m.h] += m.w; });
      for (let h = top; h > 0; h--) { at[h] /= 1 - hit[0]; hit.forEach((p, d) => { if (d && h - d > 0) at[h - d] += at[h] * p; }); }
      left[s] = [...at];
    }
    const sum = left.flat().reduce((a, b) => a + b, 0);
    return left.map((l) => { const r = l.map((x) => +(x / sum).toFixed(5)); while (r.length && !r[r.length - 1]) r.pop(); return r; });
  });
}

async function gameData(src, game) {
  const G = GAMES[game], got = src.list(G.dir), NAMES = G.names;
  if (got.length !== NAMES.length || NAMES.some((n) => !got.includes(n))) fail(`expected ${NAMES.length} known classes for ${G.name}, got ${got.length}: check the names in this file`);
  const labels = [await src.read(`${G.dir}/label/en.json`), await src.read(`${G.dir}/label/spoiler/en.json`)];
  const R = resolver(labels);
  const open = [], locked = [];
  for (const id of NAMES) {
    const c = await src.read(`${G.dir}/character/${id}.json`);
    const nm = labels.map((l) => l.character?.[game]?.[id]).find(Boolean);
    const icon = symbol(await src.readText(`src/assets/images/character/icons/${c.icon || `${game}-${id}`}.svg`), id);
    const o = { id, name: typeof nm === 'string' ? nm : nm[''], color: c.color, perks: c.perks.map((p, i) => perk(p, R, `${id} perk ${i + 1}`)), attacks: src.decks(G.dir).includes(id) ? attacks(await src.read(`${G.dir}/character/deck/${id}.json`)) : [] };
    /* a perk may only take out a plain card, or one that another perk of the class adds */
    const same = (c) => cardText({ ...c, n: 1 }), added = new Set(o.perks.flatMap((p) => (p.add || []).map(same)));
    for (const p of o.perks) for (const c of p.remove || []) if ((c.fx || c.roll || (c.shuffle && !c.miss)) && !added.has(same(c))) fail(`${id}: a perk removes a card that is never in the deck`);
    const boxes = o.perks.reduce((s, p) => s + p.count, 0);
    if (boxes !== G.boxes) fail(`${id} has ${boxes} perk boxes, expected ${G.boxes}`);
    if (c.spoiler) locked.push(o); else open.push(Object.assign(o, { icon }));
    if (c.spoiler) o.outer = { term: id === 'two-mini' ? 'Two Minis' : title(id), icon }; /* the symbol names the official FAQ or the community uses for locked classes */
  }
  /* Classes with no ability cards in the source take the attacks of all the others in the game. */
  const have = open.concat(locked).filter((o) => o.attacks.length), none = open.concat(locked).filter((o) => !o.attacks.length);
  if (none.length !== (G.noCards || 0)) fail(`${G.name}: ${none.length} classes without ability cards, expected ${G.noCards || 0}`);
  const left = await hpLeft(src, have, G);
  none.forEach((o) => { o.noCards = 1; o.attacks = have.flatMap((x) => x.attacks).sort((a, b) => a[0] - b[0] || a[1] - b[1]); });
  /* Fixed order for locked classes: saved builds refer to them by position, so do not change it. */
  const h = (s) => crypto.createHash('sha1').update(G.salt + s).digest('hex');
  locked.sort((a, b) => (h(a.id) < h(b.id) ? -1 : 1));
  if (open.length !== 6) fail(`${G.name}: ${open.length} open classes, expected 6`);
  return { name: G.name, boxes: G.boxes, elite: G.elite, special: G.special, rules: G.rules, open, left,
    locked: locked.map(({ outer, ...o }) => ({ ...outer, blob: Buffer.from(JSON.stringify(o)).toString('base64') })) };
}

async function data() {
  const src = await source();
  return { source: `https://github.com/${REPO}`, commit: src.commit, built: new Date().toISOString().slice(0, 10), games: { fh: await gameData(src, 'fh'), gh: await gameData(src, 'gh'), gh2e: await gameData(src, 'gh2e') } };
}

const readSrc = (f) => fs.readFileSync(path.join(ROOT, 'src', f), 'utf8');
let D;
if (process.argv.includes('--page-only')) {
  const m = /<script type="application\/json" id="fh-data">([\s\S]*?)<\/script>/.exec(fs.readFileSync(OUT, 'utf8'));
  if (!m) fail('no embedded data found; run a full build first');
  D = JSON.parse(m[1]);
} else D = await data();
const json = JSON.stringify(D).replace(/</g, '\\u003c');
let html = readSrc('page.html');
const put = (mark, body) => { if (!html.includes(mark)) fail('missing ' + mark); html = html.replace(mark, () => body); };
put('/*STYLE*/', readSrc('style.css'));
put('/*DATA*/', json);
put('/*ENGINE*/', readSrc('engine.js'));
put('/*APP*/', readSrc('app.js'));
fs.writeFileSync(OUT, html);
console.log(`Built ${path.basename(OUT)} (${Math.round(html.length / 1024)} KB): ${Object.values(D.games).map((g) => `${g.name} ${g.open.length} open + ${g.locked.length} locked classes, ${g.boxes} boxes each`).join('; ')}; source commit ${D.commit.slice(0, 10)}`);
