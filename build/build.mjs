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

const MONSTERS = 'data/fh/monster';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'frosthaven-modifier-sim.html');
const REPO = 'Lurkars/gloomhavensecretariat';
const arg = (n) => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1] || true; };
const fail = (m) => { console.error('BUILD STOPPED: ' + m); process.exit(1); };

const NAMES = ['astral', 'banner-spear', 'blinkblade', 'boneshaper', 'coral', 'deathwalker', 'drifter', 'drill', 'fist', 'geminate', 'kelp', 'meteor', 'prism', 'shackles', 'shards', 'snowflake', 'trap'];

/* ---------- source ---------- */
async function source() {
  const from = arg('--from');
  if (from) {
    const read = async (p) => JSON.parse(fs.readFileSync(path.join(from, p), 'utf8'));
    let commit = 'local copy';
    try { commit = execFileSync('git', ['-C', from, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(); } catch { /* not a git folder */ }
    const list = fs.readdirSync(path.join(from, 'data/fh/character')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
    const monsters = fs.readdirSync(path.join(from, MONSTERS), { recursive: true }).filter((f) => f.endsWith('.json')).map((f) => `${MONSTERS}/${f.split(path.sep).join('/')}`).sort();
    return { read, commit, list, monsters, readText: async (p) => fs.readFileSync(path.join(from, p), 'utf8') };
  }
  const get = async (url, as = 'json') => { const r = await fetch(url, { headers: { 'User-Agent': 'frosthaven-modifier-sim-build' } }); if (!r.ok) fail(`${url} returned ${r.status}`); return r[as](); };
  let commit = arg('--commit');
  if (!commit) commit = (await get(`https://api.github.com/repos/${REPO}/commits/HEAD`)).sha;
  const list = (await get(`https://api.github.com/repos/${REPO}/contents/data/fh/character?ref=${commit}`)).map((f) => f.name).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
  const raw = (p) => `https://raw.githubusercontent.com/${REPO}/${commit}/${p}`;
  const tree = await get(`https://api.github.com/repos/${REPO}/git/trees/${commit}?recursive=1`);
  if (tree.truncated) fail('the file list from GitHub is cut short; use --from with a clone');
  const monsters = tree.tree.map((f) => f.path).filter((f) => f.startsWith(MONSTERS + '/') && f.endsWith('.json')).sort();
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
  'game.items.slots.onehand': 'one-hand', 'game.items.slots.twohand': 'two-hand', 'game.element.wild': 'infuse any one element'
};
function resolver(labels) {
  const custom = (key) => key.split('.').reduce((o, k) => (o == null ? o : o[k]), labels[0]) ?? key.split('.').reduce((o, k) => (o == null ? o : o[k]), labels[1]);
  const raw = (ref) => { const m = /^%data\.(custom\.fh\..+)%$/.exec(ref); const t = m && custom(m[1]); if (m && typeof t !== 'string') fail('no English text for ' + ref); return m ? t : ref; };
  const text = (s) => {
    let out = s;
    for (let i = 0; i < 5 && /%[^% ]+%/.test(out); i++) out = out.replace(/%([^%]+)%/g, (_, tok) => token(tok));
    out = out.replace(/<br>/g, ' ').replace(/\s+/g, ' ').replace(/\s+([.,])/g, '$1').trim();
    if (/%[a-z]/i.test(out)) fail('unresolved placeholder in: ' + out);
    return cap(out);
  };
  const token = (tok) => {
    const [k, a] = tok.split(':');
    let m;
    if (k.startsWith('data.custom.')) return raw(`%${k}%`);
    if (ICONS[k]) return ICONS[k];
    if (k === 'game.custom.perks.ignoreScenario') return 'Ignore scenario effects';
    if (k === 'game.custom.perks.ignoreNegativeItemFh') return 'Ignore item −1 effects';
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
const customKey = (ref) => (/^%data\.custom\.fh\.(.+)%$/.exec(ref) || [])[1];
function model(table, ref, R, what) {
  const key = customKey(ref), m = table[key];
  if (!m) fail(`${what} uses custom text with no model: ${ref}`);
  if (m.raw !== R.raw(ref)) fail(`the source text of ${ref} changed; check its model.\n  model:  ${m.raw}\n  source: ${R.raw(ref)}`);
  return m;
}
function effect(e, R, where) {
  const sub = e.effects || [];
  const who = sub.map((s) => (s.type === 'specialTarget' ? (s.value === 'self' ? 'self' : s.value === 'allyShort' ? 'ally' : fail('unknown target ' + s.value)) : s.type === 'custom' ? R.text(s.value).replace('Target ', '') : null)).find(Boolean);
  const n = +e.value;
  switch (e.type) {
    case 'pierce': return { k: 'pierce', n, label: `Pierce ${n}` };
    case 'target': return { k: 'target', n, label: 'Add a target', inputs: [] };
    case 'push': case 'pull': return { k: 'push', label: `${cap(e.type)} ${n}` };
    case 'or': return { k: 'push', label: sub.map((s) => `${s.type} ${s.value}`).join(' or ').replace(/^./, (c) => c.toUpperCase()) };
    case 'shield': case 'retaliate': return { k: 'track', label: `${cap(e.type)} ${n} (self)` };
    case 'heal': return { k: 'track', label: `Heal ${n}${sub.filter((s) => s.type === 'condition').map((s) => ' + ' + cap(s.value)).join('')} (${who})` };
    case 'condition': return who ? { k: 'track', cond: e.value, who, label: `${cap(e.value)} (${who})` } : { k: 'cond', cond: e.value, label: cap(e.value) };
    case 'element': return { k: 'track', label: `Infuse ${e.value}` };
    case 'elementHalf': return { k: 'track', label: `Infuse ${e.value.replace('|', ' or ')}` };
    case 'elementConsume': return { k: 'track', label: `Consume ${e.value === 'wild' ? 'any element' : e.value} to infuse ${sub[0].value === 'wild' ? 'any element' : sub[0].value}` };
    case 'custom': return structuredClone(model(CARDS, e.value, R, where).fx);
    default: fail(`${where}: unknown effect type ${e.type}`);
  }
}
function card(c, R, where) {
  const a = c.attackModifier;
  const o = { n: c.count };
  if (a.type === 'double') o.x2 = 1; else if (a.type in VALUE) o.v = VALUE[a.type]; else fail(`${where}: unknown card ${a.type}`);
  if (a.rolling) o.roll = 1;
  if (a.effects) o.fx = a.effects.map((e) => effect(e, R, where));
  return o;
}
const NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six'];
const face = (c) => (c.x2 ? '2x' : c.v < 0 ? '−' + -c.v : '+' + c.v);
const cardText = (c) => `${NUM[c.n]} ${c.roll ? 'rolling ' : ''}${face(c)}${c.fx ? ' “' + c.fx.map((f) => f.label).join(', ') + '”' : ''} ${c.n > 1 ? 'cards' : 'card'}`;

function perk(p, R, where) {
  const o = { count: p.count };
  if (p.combined) o.combined = 1;
  const cards = (p.cards || []).map((c) => card(c, R, where));
  /* Source rule (AttackModifierBuildManager.replaceCount): in a "replace" perk only the first entry is removed. */
  if (p.type === 'remove') o.remove = cards;
  else if (p.type === 'add') o.add = cards;
  else if (p.type === 'replace') { o.remove = cards.slice(0, 1); o.add = cards.slice(1); }
  else if (p.type !== 'custom') fail(`${where}: unknown perk type ${p.type}`);
  for (const c of o.remove || []) if (c.fx || c.roll) fail(`${where}: removes a card that is not a plain base card`);
  const list = (a) => a.map(cardText).join(' and ');
  const parts = [];
  if (p.type === 'remove') parts.push(`Remove ${list(o.remove)}`);
  if (p.type === 'add') parts.push(`Add ${list(o.add)}`);
  if (p.type === 'replace') parts.push(`Replace ${list(o.remove)} with ${list(o.add)}`);
  if (p.custom) {
    if (p.custom.includes('perks.ignoreScenario%')) o.noScenario = 1;
    if (p.custom.includes('perks.ignoreNegativeItemFh%')) o.noItem = 1;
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
   Attacks whose value is not a number (X and the like) are left out. */
function attacks(deck) {
  const out = [];
  for (const a of deck.abilities) for (const [half, lost] of [['actions', 'lost'], ['bottomActions', 'bottomLost']]) {
    const lv = a.level === 'X' ? 1 : +a.level;
    const walk = (list) => (list || []).forEach((x) => {
      if (!x || typeof x !== 'object') return;
      const fixed = !x.valueType || x.valueType === 'fixed';
      if (x.type === 'attack' && !a[lost] && fixed && +x.value > 0) out.push([lv, +x.value]);
      if (x.type === 'summon') [x.valueObject].flat().forEach((v) => { if (v && +v.attack > 0) out.push([lv, +v.attack]); });
      walk(x.subActions);
    });
    walk(a[half]);
  }
  if (!out.some(([l]) => l === 1)) fail('a class has no level 1 attack');
  return out.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}
/* Hit points an enemy has left when an attack lands, by monster level: left[level][shield][hp] = share of attacks.
   Every monster that is not a boss counts once; normal and elite at 60 to 40, their ratio in the scenarios' set-up.
   It is worked down from full hit points by attacks from the base deck, with the printed attacks of all classes. Shields do not
   count here: otherwise the many attacks that bounce off would make high shields look far too common. */
async function hpLeft(src, all) {
  const E = createRequire(import.meta.url)('../src/engine.js'), stats = Array.from({ length: 8 }, () => []);
  const files = await Promise.all(src.monsters.map((f) => src.read(f)));
  for (const m of files) if (!m.boss) for (const s of m.stats || []) {
    const h = +(s.health ?? m.baseStat?.health), sh = (s.actions || []).concat(m.baseStat?.actions || []).find((a) => a.type === 'shield');
    if (h > 0 && stats[s.level]) stats[s.level].push({ h, s: Math.min(3, sh ? +sh.value || 0 : 0), w: (s.type || m.baseStat?.type) === 'elite' ? 0.4 : 0.6 });
  }
  if (stats.some((l) => l.length < 100)) fail('too few monster stats');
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

async function data() {
  const src = await source();
  if (src.list.length !== 17 || NAMES.some((n) => !src.list.includes(n))) fail('expected these 17 classes: ' + NAMES + '\n got: ' + src.list);
  const labels = [await src.read('data/fh/label/en.json'), await src.read('data/fh/label/spoiler/en.json')];
  const R = resolver(labels);
  const open = [], locked = [];
  for (const id of NAMES) {
    const c = await src.read(`data/fh/character/${id}.json`);
    const nm = labels.map((l) => l.character?.fh?.[id]).find(Boolean);
    const icon = symbol(await src.readText(`src/assets/images/character/icons/fh-${id}.svg`), id);
    const o = { id, name: typeof nm === 'string' ? nm : nm[''], color: c.color, perks: c.perks.map((p, i) => perk(p, R, `${id} perk ${i + 1}`)), attacks: attacks(await src.read(`data/fh/character/deck/${id}.json`)) };
    const boxes = o.perks.reduce((s, p) => s + p.count, 0);
    if (boxes !== 18) fail(`${id} has ${boxes} perk boxes, expected 18`);
    if (c.spoiler) locked.push(o); else open.push(Object.assign(o, { icon }));
    if (c.spoiler) o.outer = { term: title(id), icon }; /* the symbol names the official FAQ uses for locked classes */
  }
  const left = await hpLeft(src, open.concat(locked));
  /* Fixed order for locked classes: saved builds refer to them by position, so do not change it. */
  const h = (s) => crypto.createHash('sha1').update('fh-sim:' + s).digest('hex');
  locked.sort((a, b) => (h(a.id) < h(b.id) ? -1 : 1));
  return { source: `https://github.com/${REPO}`, commit: src.commit, built: new Date().toISOString().slice(0, 10), open, left,
    locked: locked.map(({ outer, ...o }) => ({ ...outer, blob: Buffer.from(JSON.stringify(o)).toString('base64') })) };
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
console.log(`Built ${path.basename(OUT)} (${Math.round(html.length / 1024)} KB): ${D.open.length} open + ${D.locked.length} locked classes, 18 boxes each, source commit ${D.commit.slice(0, 10)}`);
