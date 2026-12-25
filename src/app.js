/* The page. Rules live in engine.js; this file only collects input and shows results.  SPDX-License-Identifier: AGPL-3.0-only */
(function () {
  'use strict';
  const E = window.FHEngine;
  const DATA = JSON.parse(document.getElementById('fh-data').textContent);
  const KEY = 'fh-modifier-sim-v1';
  const $ = (id) => document.getElementById(id);

  /* ---------- small helpers ---------- */
  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'class') e.className = v;
      else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected' || k === 'open') e[k] = v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    kids.flat(Infinity).forEach((c) => { if (c !== null && c !== undefined && c !== false) e.append(c); });
    return e;
  }
  const svg = (tag, a) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in a) e.setAttribute(k, a[k]); return e; };
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(+v || 0)));
  const pct = (p) => (p <= 0 ? '0%' : p < 0.0005 ? '<0.1%' : p > 0.9995 && p < 1 ? '>99.9%' : (100 * p).toFixed(1) + '%');
  const dec = (x, d = 2) => (Object.is(+x.toFixed(d), -0) ? 0 : x).toFixed(d).replace('-', '−');
  const signed = (x, d = 2) => { const t = dec(Math.abs(x), d); return +t === 0 ? t : (x > 0 ? '+' : '−') + t; };
  const signedPts = (x) => signed(100 * x, 1) + ' pts';
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`;

  /* ---------- classes ---------- */
  const lockedCache = {};
  /* a class is a letter and a position: o and L are Frosthaven's open and locked classes, g and G Gloomhaven's, s and S those of its second edition */
  const LETTERS = { fh: 'oL', gh: 'gG', gh2e: 'sS' }, gameOf = (ref) => Object.keys(LETTERS).find((g) => LETTERS[g].includes(ref[0])) || 'fh', FIRST = { fh: 'o0', gh: 'g0', gh2e: 's0' };
  const listOf = (ref) => DATA.games[gameOf(ref)][isLocked(ref) ? 'locked' : 'open'];
  const outer = (ref) => listOf(ref)[+ref.slice(1)];
  const isLocked = (ref) => 'LGS'.includes(ref[0]);
  function peek(ref) { return isLocked(ref) ? (lockedCache[ref] = lockedCache[ref] || JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(outer(ref).blob), (c) => c.charCodeAt(0))))) : listOf(ref)[+ref.slice(1)]; }
  const exists = (ref) => /^[oLgGsS]\d+$/.test(ref) && +ref.slice(1) < listOf(ref).length;
  const visible = (ref) => !isLocked(ref) || st.revealed.includes(ref);
  /* locked classes go by their symbol, the spoiler-free name the community and the official FAQ use */
  const nameOf = (ref) => (!isLocked(ref) ? peek(ref).name : visible(ref) ? `${peek(ref).name} (${outer(ref).term})` : outer(ref).term);
  const LOCKED = {}, OPEN = {};
  for (const [g, [o, l]] of Object.entries(LETTERS)) {
    OPEN[g] = DATA.games[g].open.map((_, i) => o + i);
    LOCKED[g] = DATA.games[g].locked.map((_, i) => l + i).sort((a, b) => (outer(a).term < outer(b).term ? -1 : 1));
  }
  /* the game on the page is the game of build A; both builds are always from the same game */
  const gameId = () => gameOf(st.A.cls), game = () => DATA.games[gameId()], first1 = () => gameId() === 'gh', noBrittle = () => gameId() !== 'fh';
  const icon = (ref) => h('span', { class: 'icon', 'aria-hidden': 'true', style: `--i:url("data:image/svg+xml,${encodeURIComponent((isLocked(ref) ? outer(ref) : peek(ref)).icon).replace(/'/g, '%27')}")` });
  const made = (cls, ticks) => ({ cls, ticks: ticks || zero(cls), disc: {} });
  const zero = (ref) => peek(ref).perks.map(() => 0);

  /* ---------- state ---------- */
  const newTarget = () => ({ shield: 0, hp: null, poison: false, ward: false, brittle: false, adv: false, dis: false, s: {} });
  const fresh = () => ({
    simple: true, theme: 'auto', revealed: [], saves: [], edit: 'A', compare: false,
    A: { cls: 'o0', ticks: null, disc: {} }, B: { cls: 'o0', ticks: null, disc: {} }, other: {},
    extra: { bless: 0, curse: 0, itemMinus: 0, scenMinus: 0 },
    set: { attack: 3, pierce: 0, attacks: 1, summon: false, order: 'addFirst', advRule: 'damage', method: 'auto', n: 200000, seed: 12345, nT: 1, nE: 0, ctx: {} },
    targets: [newTarget()], extras: [], tab: 'results', scope: 'total', curve: 'exact', measure: 'mod', modAt: -1, nextSort: 'score', nextFx: false, next: { basis: 'play', lvl: 1, enemy: null }, play: {}, atLeast: 4, manual: 'A'
  });
  function cleanTicks(ref, ticks) { const p = peek(ref).perks; return p.map((q, i) => clamp((ticks || [])[i], 0, q.count)); }
  const st = fresh();
  const cmp = () => st.compare && !st.simple;
  function load() {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(KEY)); } catch { /* storage blocked or damaged: start fresh */ }
    if (raw && typeof raw === 'object') {
      if (!raw.next) delete raw.nextSort; /* saved before there was a score to sort by */
      if (raw.next && typeof raw.next === 'object') { const n = raw.next; st.next = { basis: n.basis === 'setup' ? 'setup' : 'play', lvl: clamp(n.lvl || 1, 1, 9), enemy: Number.isInteger(n.enemy) ? clamp(n.enemy, 0, 7) : null }; }
      if (raw.play && typeof raw.play === 'object') for (const r of Object.keys(raw.play)) if (exists(r) && raw.play[r]) { const adv = clamp(raw.play[r].adv || 0, 0, 100); st.play[r] = { adv, dis: clamp(raw.play[r].dis || 0, 0, 100 - adv), bonus: clamp(raw.play[r].bonus || 0, 0, 20), shield: clamp(raw.play[r].shield ?? 1, 0, 20) }; }
      for (const k of ['simple', 'nextSort', 'nextFx', 'measure', 'modAt', 'theme', 'edit', 'compare', 'tab', 'scope', 'curve', 'atLeast', 'manual']) if (typeof raw[k] === typeof st[k]) st[k] = raw[k];
      if (Array.isArray(raw.revealed)) st.revealed = raw.revealed.filter((r) => typeof r === 'string' && isLocked(r) && exists(r));
      if (Array.isArray(raw.saves)) st.saves = raw.saves.map(cleanBuild).filter(Boolean);
      Object.assign(st.extra, raw.extra); Object.assign(st.set, raw.set);
      if (Array.isArray(raw.targets) && raw.targets.length) st.targets = raw.targets.map((t) => Object.assign(newTarget(), t));
      if (Array.isArray(raw.extras)) st.extras = raw.extras.map((t) => Object.assign(newTarget(), t));
      for (const b of ['A', 'B']) if (raw[b] && exists(String(raw[b].cls)) && visible(raw[b].cls)) st[b] = { cls: raw[b].cls, ticks: raw[b].ticks, disc: raw[b].disc && typeof raw[b].disc === 'object' ? raw[b].disc : {} };
    }
    if (gameOf(st.B.cls) !== gameOf(st.A.cls)) st.B = { cls: st.A.cls, ticks: st.A.ticks, disc: {} };
    /* the builds you had in the games that are not shown now, by game; an older save holds just one pair */
    const old = raw && raw.other, pairs = !old || typeof old !== 'object' ? [] : old.A ? [old] : Object.values(old), okay = (b) => b && exists(String(b.cls)) && visible(b.cls) && gameOf(b.cls) !== gameOf(st.A.cls);
    const again = (b) => Object.assign(made(b.cls, cleanTicks(b.cls, b.ticks)), { disc: b.disc && typeof b.disc === 'object' ? b.disc : {} });
    st.other = {}; for (const o of pairs) if (o && okay(o.A) && okay(o.B) && gameOf(o.A.cls) === gameOf(o.B.cls)) st.other[gameOf(o.A.cls)] = { A: again(o.A), B: again(o.B) };
    for (const b of ['A', 'B']) st[b].ticks = cleanTicks(st[b].cls, st[b].ticks);
    if (!['A', 'B'].includes(st.edit) || !st.compare || st.simple) st.edit = 'A';
    st.set.nT = clamp(st.set.nT, 1, 6); st.set.nE = clamp(st.set.nE, 0, 4); sizeTargets();
  }
  function cleanBuild(b) {
    if (!b || typeof b !== 'object' || !exists(String(b.cls)) || !Array.isArray(b.ticks)) return null;
    return { name: String(b.name || 'Build').slice(0, 60), cls: b.cls, ticks: cleanTicks(b.cls, b.ticks) };
  }
  let storeOk = true;
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); storeOk = true; } catch { storeOk = false; } }
  function sizeTargets() { while (st.targets.length < st.set.nT) st.targets.push(newTarget()); while (st.extras.length < st.set.nE) st.extras.push(newTarget()); }

  function setGame(g) {
    if (g === gameId()) return;
    st.other[gameId()] = { A: st.A, B: st.B }; const was = st.other[g]; delete st.other[g];
    st.A = was ? was.A : made(FIRST[g]); st.B = was ? was.B : made(FIRST[g]);
    results = null; rank = null; rankKey = ''; applyGame(); renderTabs(); changed('build'); renderPanel();
  }

  /* ---------- what the engine gets ---------- */
  const sides = () => (cmp() ? ['A', 'B'] : ['A']);
  /* Simple mode only ever uses what it shows: one attack, one target, no shield, no item cards. */
  const SIMPLE_INPUTS = ['allies', 'infusions', 'negConds', 'targetConds', 'lostCards', 'self2', 'active1', 'lostAction', 'near4', 'tides', 'inWater', 'tInWater', 'invisible'];
  const extraNow = () => (st.simple ? { bless: st.extra.bless, curse: st.extra.curse, itemMinus: 0, scenMinus: 0 } : st.extra);
  const deckFor = (b) => E.buildDeck(peek(st[b].cls).perks, st[b].ticks, extraNow(), st[b].disc);
  const outCount = (d) => d.cards.reduce((s, c) => s + c.out, 0);
  function needs() {
    const map = new Map(); let extraTargets = false;
    sides().forEach((b) => { const i = E.inputsOf(deckFor(b)); i.list.forEach((x) => map.set(x.id, x)); extraTargets = extraTargets || i.extraTargets; });
    return st.simple ? { list: [...map.values()].filter((i) => SIMPLE_INPUTS.includes(i.id)), extraTargets: false } : { list: [...map.values()], extraTargets };
  }
  function engineSetup() {
    const s = st.set, n = needs();
    if (st.simple) {
      const t = st.targets[0], only = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => SIMPLE_INPUTS.includes(k)));
      return { attack: s.attack, pierce: 0, attacks: 1, summon: false, order: 'addFirst', advRule: 'damage', rules: game().rules, ctx: only(s.ctx), targets: [Object.assign(newTarget(), { adv: t.adv, dis: t.dis, s: only(t.s) })], extras: [] };
    }
    /* the first edition has no ward, and neither Gloomhaven has brittle */
    const T = (l) => (noBrittle() ? l.map((t) => Object.assign({}, t, { ward: t.ward && !first1(), brittle: false })) : l);
    return { attack: s.attack, pierce: s.pierce, attacks: s.attacks, summon: s.summon, order: s.order, advRule: s.advRule, rules: game().rules, ctx: s.ctx,
      targets: T(st.targets.slice(0, s.nT)), extras: n.extraTargets ? T(st.extras.slice(0, s.nE)) : [] };
  }
  const opts = () => ({ method: st.simple ? 'auto' : st.set.method, n: st.set.n, seed: st.set.seed });
  const targetName = (i) => (i < st.set.nT ? `Target ${i + 1}` : `Extra target ${i - st.set.nT + 1}`);

  /* ---------- worker ---------- */
  function glue() {
    const work = (d, send) => {
      const E = self.FHEngine;
      if (d.kind === 'run') send({ done: d.builds.map((b) => E.evaluate(E.buildDeck(b.perks, b.ticks, d.extra, b.disc), d.setup, d.opts)) });
      else send({ done: E.rankPerks(d.perks, d.ticks, d.extra, d.cases, d.opts, (p) => send({ progress: p })) });
    };
    self.FHWork = work;
    if (typeof document === 'undefined') self.onmessage = (e) => { try { work(e.data, (m) => self.postMessage(m)); } catch (x) { self.postMessage({ error: String(x && x.message || x) }); } };
  }
  glue();
  let blobUrl = null;
  class Runner {
    constructor() { this.w = null; this.busy = false; this.token = 0; }
    start(job, on) {
      const token = ++this.token;
      const send = (m) => { if (token !== this.token) return; if (m.done || m.error) this.busy = false; on(m); };
      if (this.busy && this.w) { this.w.terminate(); this.w = null; }
      this.busy = true;
      if (!this.w && !Runner.noWorker) {
        try {
          blobUrl = blobUrl || URL.createObjectURL(new Blob([$('engine').textContent, `\n(${glue})();`], { type: 'text/javascript' }));
          this.w = new Worker(blobUrl);
        } catch { Runner.noWorker = true; }
      }
      if (this.w) {
        this.w.onmessage = (e) => send(e.data);
        this.w.onerror = () => { Runner.noWorker = true; this.w = null; this.local(job, send); };
        this.w.postMessage(job);
      } else this.local(job, send);
    }
    local(job, send) { setTimeout(() => { try { window.FHWork(job, send); } catch (x) { send({ error: String(x.message || x) }); } }, 20); }
  }
  const main = new Runner(), ranker = new Runner();
  let results = null, resultErr = null, rank = null, rankKey = '', rankProgress = 0, timer = 0;

  function changed(what) {
    save();
    const structure = what === 'build' || what === 'structure';
    if (structure) { renderBuild(); renderSetup(); } else if (what === 'extra' || what === 'deck') renderDeck();
    clearTimeout(timer);
    timer = setTimeout(compute, 120);
    $('panel').classList.toggle('busy', tabNow() === 'results' || tabNow() === 'next');
    if (['manual', 'saves', 'notes'].includes(tabNow())) renderPanel();
  }
  function compute() {
    const builds = sides().map((b) => ({ perks: peek(st[b].cls).perks, ticks: st[b].ticks, disc: st[b].disc }));
    main.start({ kind: 'run', builds, extra: extraNow(), setup: engineSetup(), opts: opts() }, (m) => {
      if (m.error) { results = null; resultErr = m.error; } else if (m.done) { results = m.done; resultErr = null; } else return;
      const n = results ? results[0].targets.length : 0;
      if (st.scope !== 'total' && +st.scope >= n) st.scope = 'total';
      renderSummary();
      if (tabNow() === 'results') renderPanel();
    });
    if (tabNow() === 'next') computeRank(); else rankKey = '';
  }
  /* Best next perk: what it is measured on. 'play' = the class's own printed attacks against real monsters, 'setup' = the attack set up on the page. */
  const NO_PLAY = { adv: 0, dis: 0, bonus: 0, shield: 1 }, playOf = (ref) => st.play[ref] || NO_PLAY;
  const enemyLevel = () => (st.next.enemy === null ? Math.ceil(st.next.lvl / 2) : st.next.enemy);
  const printed = (ref) => peek(ref).attacks.filter((a) => a[0] <= st.next.lvl).map((a) => a[1]);
  const only = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => SIMPLE_INPUTS.includes(k)));
  const byPlay = () => st.next.basis === 'play';
  const rankExtra = () => (byPlay() ? { bless: 0, curse: 0, itemMinus: st.simple ? 0 : st.extra.itemMinus, scenMinus: st.simple ? 0 : st.extra.scenMinus } : extraNow());
  function rankCases(ref) {
    const left = game().left[enemyLevel()], p = playOf(ref);
    if (byPlay()) return E.typical({ rules: game().rules, values: printed(ref), bonus: p.bonus, shieldBonus: p.shield, adv: st.simple ? 0 : p.adv / 100, dis: st.simple ? 0 : p.dis / 100, left, ctx: only(st.set.ctx), s: only(st.targets[0].s) });
    const flat = []; left.forEach((l) => l.forEach((w, h) => { flat[h] = (flat[h] || 0) + w; }));
    return [{ w: 1, setup: engineSetup(), left: flat }];
  }
  let rankTimer = 0;
  const rankSoon = () => { save(); clearTimeout(rankTimer); rankTimer = setTimeout(computeRank, 250); };
  function computeRank() {
    if (tabNow() !== 'next') return;
    const b = st[st.edit], job = { kind: 'rank', perks: peek(b.cls).perks, ticks: b.ticks, extra: rankExtra(), cases: rankCases(b.cls), opts: Object.assign(opts(), byPlay() && { method: 'auto' }, { n: Math.min(st.set.n, 200000) }) };
    const key = JSON.stringify([b.cls, job.ticks, job.extra, job.cases, job.opts]);
    if (key === rankKey && rank) { renderPanel(); return; }
    rankKey = key; rank = null; rankProgress = 0; renderPanel();
    ranker.start(job, (m) => {
      if (m.progress) { rankProgress = m.progress; const p = $('rankbar'); if (p) p.value = m.progress; return; }
      rank = m.error ? { error: m.error } : m.done; renderPanel();
    });
  }

  /* ---------- shared bits ---------- */
  function cardChip(c, n, off) {
    return h('span', { class: 'card' + (c.roll ? ' roll' : '') + (off ? ' off' : '') },
      n !== undefined && h('span', { class: 'x' }, n + ' ×'), h('b', {}, (c.roll ? '↻ ' : '') + c.face),
      c.gone && h('span', { class: 'x' }, c.gone), (c.fx || []).length > 0 && h('span', {}, c.fx.map((f) => f.label).join(', ')));
  }
  const order = (c) => (c.miss ? -9 : c.x2 ? 9 : c.v) + (c.roll ? 20 : 0) + (c.gone ? 40 : 0);
  const sorted = (cards) => cards.slice().sort((a, b) => order(a) - order(b) || (a.fx || []).length - (b.fx || []).length);
  const seg = (label, items, cur, pick) => h('div', { class: 'seg', role: 'group', 'aria-label': label }, items.map(([v, t]) => h('button', { type: 'button', 'aria-pressed': String(v === cur), onclick: () => pick(v) }, t)));
  function numInput(id, value, lo, hi, set, blank) {
    return h('input', { type: 'number', id, min: lo, max: hi, inputmode: 'numeric', value: value === null || value === undefined ? '' : value, placeholder: blank ? 'none' : undefined,
      oninput: (e) => { if (e.target.value === '') { if (blank) set(null); return; } set(clamp(e.target.value, lo, hi)); },
      onchange: (e) => { if (e.target.value === '' && blank) return; e.target.value = clamp(e.target.value, lo, hi); set(+e.target.value); } });
  }
  const field = (label, input) => [h('label', { for: input.id }, label), input];
  const check = (label, on, set, id) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!on, id, onchange: (e) => set(e.target.checked) }), h('span', {}, label));
  /* keep keyboard focus when a part of the page is redrawn */
  function redraw(node, kids) {
    const f = document.activeElement, id = f && node.contains(f) ? f.id : '';
    node.replaceChildren(...kids.flat(Infinity).filter(Boolean));
    if (id && $(id)) $(id).focus({ preventScroll: true });
  }

  /* ---------- build column ---------- */
  function renderBuild() {
    const b = st.edit, cur = st[b], cls = peek(cur.cls), used = cur.ticks.reduce((s, x) => s + x, 0), deck = deckFor(b);
    const blocked = new Set(deck.problems.map((p) => p.perk));
    const pickList = OPEN[gameId()].concat(LOCKED[gameId()]);
    const optsOf = (l) => l.map((r) => h('option', { value: r, selected: r === cur.cls }, nameOf(r)));
    const shut = pickList.filter((r) => !visible(r));
    const select = h('select', { id: 'cls', class: 'grow', onchange: (e) => { const r = e.target.value; if (!visible(r)) { e.target.value = cur.cls; reveal(r); } else pickClass(b, r); } },
      h('optgroup', { label: 'Classes' }, optsOf(pickList.filter(visible))), shut.length > 0 && h('optgroup', { label: 'Locked, by symbol (choose one to reveal it)' }, optsOf(shut)));
    redraw($('build'), [
      h('div', { class: 'row between' },
        cmp() ? seg('Build to edit', [['A', [h('span', { class: 'dot A' }), 'Build A']], ['B', [h('span', { class: 'dot B' }), 'Build B']]], b, (v) => { st.edit = v; changed('build'); }) : h('h2', {}, 'Build'),
        !st.simple && check('Compare two builds', cmp(), (on) => { st.compare = on; if (on) { st.B = made(st.A.cls, st.A.ticks.slice()); st.edit = 'B'; } else st.edit = 'A'; changed('build'); }, 'compare')),
      h('div', { id: 'game' }, seg('Game', Object.entries(DATA.games).map(([g, d]) => [g, d.name]), gameId(), setGame)),
      h('div', { class: 'row' }, icon(cur.cls), h('label', { for: 'cls' }, 'Class'), select, h('button', { type: 'button', class: 'small', id: 'lockbtn', onclick: () => reveal(null) }, 'Locked…')),
      h('div', { class: 'row between' }, h('h2', {}, `Perks: ${used} of ${game().boxes} boxes`), h('div', { class: 'row' },
        cmp() && h('button', { type: 'button', class: 'small', id: 'copy', onclick: () => { const o = b === 'A' ? 'B' : 'A'; st[b] = made(st[o].cls, st[o].ticks.slice()); changed('build'); } }, `Copy from ${b === 'A' ? 'B' : 'A'}`),
        h('button', { type: 'button', class: 'small', id: 'all', onclick: () => { cur.ticks = cls.perks.map((p) => p.count); changed('build'); } }, 'All'),
        h('button', { type: 'button', class: 'small', id: 'none', onclick: () => { cur.ticks = zero(cur.cls); changed('build'); } }, 'Clear'))),
      h('ul', { class: 'perks' }, cls.perks.map((p, i) => h('li', {},
        h('div', { class: 'ticks' + (p.combined ? ' joined' : '') }, Array.from({ length: p.count }, (_, k) => h('input', { type: 'checkbox', id: `p${i}-${k}`, checked: k < cur.ticks[i], 'aria-label': `${p.text}, box ${k + 1} of ${p.count}`,
          onchange: () => { cur.ticks[i] = k < cur.ticks[i] ? k : k + 1; changed('build'); } }))),
        h('div', { class: 'grow' }, p.text, ' ', perkTags(p, cur.ticks[i], blocked.has(i)))))),
      !st.simple && h('div', { id: 'deckview', class: 'stack' })
    ]);
    renderDeck();
  }
  function perkTags(p, t, blocked) {
    const tag = (x) => h('span', { class: 'tag' }, x), out = [];
    if (!p.add && !p.remove) {
      if (p.adv) out.push(tag('no effect on the deck, but can give your attacks advantage'));
      else if (p.noItem || p.noScenario) out.push(tag(`only keeps ${p.noItem && p.noScenario ? 'item and scenario' : p.noItem ? 'item' : 'scenario'} −1 cards out`));
      else out.push(tag('no effect on the deck'));
    }
    if (p.combined) out.push(' ', tag(t >= p.count ? 'all boxes ticked' : `works once all ${p.count} boxes are ticked`));
    if (blocked) out.push(' ', h('div', { class: 'note' }, 'At least one ticked box does nothing: the card it replaces is not in the deck.'));
    return out;
  }
  function pickClass(b, ref) { if (ref === st[b].cls) return; st[b] = made(ref); changed('build'); }
  /* The deck as it is right now: tap a card when it is drawn, tap it in the discards to put it back. */
  function renderDeck() {
    const box = $('deckview'); if (!box) return;
    const b = st.edit, d = deckFor(b), x = st.extra, left = d.cards.reduce((s, c) => s + c.n - c.out, 0), out = outCount(d), roll = d.cards.filter((c) => c.roll).reduce((s, c) => s + c.n, 0);
    const kept = st.simple ? [] : [d.noItem && x.itemMinus > 0 && plural(x.itemMinus, 'item −1 card'), d.noScenario && x.scenMinus > 0 && plural(x.scenMinus, 'scenario −1 card')].filter(Boolean);
    const cards = sorted(d.cards), hint = cards.some((c) => c.out && c.shuffle);
    const move = (c, by) => { if (c.gone) { x[c.gone] = clamp(x[c.gone] - 1, 0, 10); changed('structure'); return; } const o = Object.assign({}, st[b].disc); o[c.key] = clamp(c.out + by, 0, c.n); if (!o[c.key]) delete o[c.key]; st[b].disc = o; changed('deck'); };
    const chip = (c, n, by, where) => h('button', { type: 'button', class: 'cardbtn', id: `${where}-${cards.indexOf(c)}`, 'aria-label': `${c.roll ? 'rolling ' : ''}${c.face}${(c.fx || []).map((f) => ' ' + f.label).join(',')}, ${n} ${by > 0 ? 'left; mark one as drawn' : 'in the discards; put one back'}`, onclick: () => move(c, by) }, cardChip(c, n));
    const step = (k, label) => h('span', { class: 'row', style: 'gap:4px' }, h('span', {}, label), h('button', { type: 'button', class: 'small', id: k + '-less', 'aria-label': `One ${k} less`, disabled: x[k] <= 0, onclick: () => { x[k]--; changed('structure'); } }, '−'), h('b', { id: k + '-n' }, x[k]), h('button', { type: 'button', class: 'small', id: k + '-more', 'aria-label': `One ${k} more`, disabled: x[k] >= 10, onclick: () => { x[k]++; changed('structure'); } }, '+'));
    redraw(box, [
      h('div', { class: 'row between' }, h('h2', { id: 'deckhead' }, `Deck${cmp() ? ' ' + b : ''}: ${out ? `${left} of ${plural(d.size, 'card')} left` : plural(d.size, 'card')}${roll ? `, ${roll} rolling` : ''}`), out > 0 && h('button', { type: 'button', class: hint ? 'primary small' : 'small', id: 'reshuffle', onclick: () => { st[b].disc = {}; changed('deck'); } }, 'Shuffle')),
      h('p', { class: 'fine' }, 'Playing now? Tap a card here when you draw it, and the odds follow.'),
      h('div', { class: 'cards', id: 'deckcards' }, cards.filter((c) => c.n > c.out).map((c) => chip(c, c.n - c.out, 1, 'in')), left === 0 && h('span', { class: 'fine' }, 'Empty: the discards are shuffled before the next draw.')),
      out > 0 && [h('h3', { id: 'dischead' }, `Discards: ${out}`), h('div', { class: 'cards', id: 'disccards' }, cards.filter((c) => c.out).map((c) => chip(c, c.out, -1, 'out')))],
      hint && h('p', { class: 'fine' }, 'A card with the shuffle symbol (2x, Miss) has been drawn: shuffle at the end of this round.'),
      st.simple && h('div', { class: 'row', style: 'gap:6px 18px' }, step('bless', 'Blesses'), step('curse', 'Curses')),
      roll > 0 && h('p', { class: 'fine' }, '↻ and a dashed border mark rolling cards.'), kept.length > 0 && h('p', { class: 'fine' }, `Kept out by your perks: ${kept.join(' and ')}.`)]);
  }

  /* ---------- locked classes ---------- */
  function reveal(ref) {
    const d = $('dialog');
    const show = (r) => { st.revealed.push(r); st[st.edit] = made(r); d.close(); changed('build'); };
    const list = () => {
      const shut = LOCKED[gameId()].filter((r) => !visible(r)), seen = LOCKED[gameId()].filter(visible);
      d.replaceChildren(h('div', { class: 'stack' }, h('h2', {}, `Locked ${game().name} classes`), h('p', {}, 'Shown by symbol only. Names, perks and colours stay hidden until you reveal a class.'),
        shut.length > 0 && h('div', { class: 'cards' }, shut.map((r) => h('button', { type: 'button', class: 'small withicon', onclick: () => confirm(r) }, icon(r), nameOf(r)))),
        seen.length > 0 && h('div', { class: 'stack' }, h('h3', {}, 'Revealed'), seen.map((r) => h('div', { class: 'row between' }, h('span', {}, nameOf(r)), h('button', { type: 'button', class: 'small', onclick: () => hide(r) }, 'Hide again')))),
        h('div', { class: 'row' }, h('button', { type: 'button', onclick: () => d.close() }, 'Close'))));
    };
    const hide = (r) => { st.revealed = st.revealed.filter((x) => x !== r); for (const b of ['A', 'B']) if (st[b].cls === r) st[b] = made(FIRST[gameId()]); if (man && man.cls === r) man = null; ioMsg = ''; changed('build'); list(); };
    const confirm = (r) => d.replaceChildren(h('div', { class: 'stack' }, h('h2', { class: 'row' }, icon(r), `Reveal ${nameOf(r)}?`), h('p', {}, 'This shows its real name, perks and colour, and puts it in the build you are editing.'),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'primary', onclick: () => show(r) }, 'Reveal'), h('button', { type: 'button', onclick: list }, 'See all locked classes'), h('button', { type: 'button', onclick: () => d.close() }, 'Cancel'))));
    ref ? confirm(ref) : list();
    d.showModal();
  }

  /* ---------- attack setup ---------- */
  function renderSetup() {
    if (st.simple) { renderSimpleSetup(); return; }
    const s = st.set, x = st.extra, n = needs();
    const num = (o, k, lo, hi, what, id) => numInput(id || 's-' + k, o[k], lo, hi, (v) => { if (o[k] === v) return; o[k] = v; changed(what || 'value'); });
    const situ = (i, store, id) => (i.type === 'toggle' ? [h('label', { for: id }, i.label), h('input', { type: 'checkbox', id, checked: !!store[i.id], onchange: (e) => { store[i.id] = e.target.checked; changed('value'); } })]
      : field(i.label, numInput(id, store[i.id] || 0, 0, i.max, (v) => { store[i.id] = v; changed('value'); })));
    const general = n.list.filter((i) => i.scope === 'attack'), each = n.list.filter((i) => i.scope === 'target');
    const target = (t, i, extra) => {
      const id = (extra ? 'e' : 't') + i, flag = (k, label) => check(label, t[k], (v) => { t[k] = v; changed('value'); }, `${id}-${k}`);
      return h('div', { class: 'box stack' }, h('div', { class: 'row between' }, h('h3', {}, extra ? `Extra target ${i + 1}` : `Target ${i + 1}`),
        !extra && i === 0 && (s.nT > 1 || (n.extraTargets && s.nE > 0)) && h('button', { type: 'button', class: 'small', id: 'copyT', onclick: () => { const c = () => JSON.parse(JSON.stringify(st.targets[0])); st.targets = st.targets.map(c); st.extras = st.extras.map(c); changed('structure'); } }, 'Copy to all')),
        h('div', { class: 'fields' }, field('Shield', num(t, 'shield', 0, 20, 'value', id + '-shield')), field('Hit points (blank: no limit)', numInput(id + '-hp', t.hp, 1, 999, (v) => { t.hp = v; changed('value'); }, true))),
        h('div', { class: 'checks' }, flag('adv', 'Advantage'), flag('dis', 'Disadvantage'), flag('poison', 'Poisoned'), !first1() && flag('ward', 'Ward'), !noBrittle() && flag('brittle', 'Brittle')),
        each.length > 0 && h('div', { class: 'fields' }, each.map((q) => situ(q, t.s, `${id}-${q.id}`))));
    };
    redraw($('setup'), [
      h('h2', {}, 'Attack'),
      h('div', { class: 'box fields' }, field('Attack value, with your bonuses', num(s, 'attack', 0, 50)), field('Pierce', num(s, 'pierce', 0, 20)), field('Attacks per round', num(s, 'attacks', 1, 6)),
        field('Targets of each attack', numInput('s-nT', s.nT, 1, 6, (v) => { if (s.nT === v) return; s.nT = v; sizeTargets(); changed('structure'); })),
        n.extraTargets && field('Extra targets in range (for "add a target" cards)', numInput('s-nE', s.nE, 0, 4, (v) => { if (s.nE === v) return; s.nE = v; sizeTargets(); changed('structure'); })),
        h('label', { for: 's-summon' }, 'Attacker is a summon (draws from this deck)'), h('input', { type: 'checkbox', id: 's-summon', checked: s.summon, onchange: (e) => { s.summon = e.target.checked; changed('value'); } })),
      general.length > 0 && [h('h2', {}, 'Board state your cards ask about'), h('div', { class: 'box fields', id: 'situ' }, general.map((q) => situ(q, s.ctx, 'c-' + q.id)))],
      st.targets.slice(0, s.nT).map((t, i) => target(t, i, false)), n.extraTargets && st.extras.slice(0, s.nE).map((t, i) => target(t, i, true)),
      h('h2', {}, 'Cards added to the deck'),
      h('div', { class: 'box fields' }, field('Blesses', num(x, 'bless', 0, 10, 'extra')), field('Curses', num(x, 'curse', 0, 10, 'extra')), field('−1 cards from items', num(x, 'itemMinus', 0, 15, 'extra')), field('−1 cards from scenario effects', num(x, 'scenMinus', 0, 15, 'extra'))),
      h('details', { class: 'box', id: 'more', open: moreOpen, ontoggle: (e) => { moreOpen = e.target.open; } }, h('summary', {}, 'Choices and calculation'), h('div', { class: 'stack' },
        !first1() && pick('s-adv', 'With advantage, take', [['damage', 'the card with most damage'], ['effects', 'a card with an effect if there is one']], s, 'advRule'),
        pick('s-order', 'When a 2x is drawn', [['addFirst', 'add everything, then double'], ['x2First', 'double, then add']], s, 'order'),
        pick('s-method', 'Calculate', [['auto', 'exactly if fast, otherwise simulate'], ['sim', 'always simulate']], s, 'method'),
        pick('s-n', 'Simulated rounds', [[100000, '100,000'], [200000, '200,000'], [1000000, '1,000,000']], s, 'n'),
        h('div', { class: 'fields' }, field('Random seed', num(s, 'seed', 0, 999999999))),
        h('p', { class: 'fine' }, 'Results describe one round. It starts from the deck as shown under your perks, with the cards you marked as drawn in the discards.')))
    ]);
  }
  function renderSimpleSetup() {
    const s = st.set, t = st.targets[0], n = needs(), m = t.adv === t.dis ? 0 : t.adv ? 1 : -1;
    const atk = numInput('s-attack', s.attack, 0, 50, (v) => { if (s.attack === v) return; s.attack = v; changed('value'); });
    const bump = (d) => { s.attack = clamp(s.attack + d, 0, 50); atk.value = s.attack; changed('value'); };
    const store = (q) => (q.scope === 'target' ? t.s : s.ctx);
    redraw($('setup'), [h('div', { class: 'row', style: 'gap:10px 22px' },
      h('div', { class: 'row' }, h('label', { for: 's-attack' }, 'Attack'), h('button', { type: 'button', id: 'atk-less', 'aria-label': 'Attack 1 lower', onclick: () => bump(-1) }, '−'), atk, h('button', { type: 'button', id: 'atk-more', 'aria-label': 'Attack 1 higher', onclick: () => bump(1) }, '+')),
      seg('Advantage or disadvantage', [[-1, 'Disadvantage'], [0, 'Normal'], [1, 'Advantage']], m, (v) => { t.adv = v > 0; t.dis = v < 0; changed('structure'); }),
      n.list.map((q) => (q.type === 'toggle' ? check(q.label.replace(/^It is/, 'The target is'), store(q)[q.id], (v) => { store(q)[q.id] = v; changed('value'); }, 'q-' + q.id)
        : h('div', { class: 'row' }, h('label', { for: 'q-' + q.id }, q.label.replace('to it', 'to the target')), numInput('q-' + q.id, store(q)[q.id] || 0, 0, q.max, (v) => { store(q)[q.id] = v; changed('value'); })))))]);
  }
  let moreOpen = false;
  function pick(id, label, items, o, k) {
    return h('div', { class: 'stack', style: 'gap:3px' }, h('label', { for: id }, label), h('select', { id, onchange: (e) => { o[k] = items[e.target.selectedIndex][0]; changed('value'); } }, items.map(([v, t]) => h('option', { selected: o[k] === v }, t))));
  }

  /* ---------- results ---------- */
  function renderSummary() {
    const box = $('summary');
    if (!results) { box.replaceChildren(resultErr ? 'Calculation failed' : 'Calculating…'); return; }
    const at = modName(st.modAt);
    box.replaceChildren(...results.map((r, i) => h('span', {}, cmp() && h('span', { class: 'dot ' + 'AB'[i] }), `${cmp() ? 'AB'[i] + ': ' : ''}${at} or higher `, h('b', {}, pct(E.modAtLeast(r.total.mods, st.modAt))), st.simple ? '' : [', average ', h('b', { class: 'avg' }, dec(r.total.mean))], ', miss ', h('b', {}, pct(r.total.miss)))));
  }
  const TABS = [['results', 'Results'], ['next', 'Best next perk'], ['manual', 'Draw by hand'], ['saves', 'Saved builds'], ['notes', 'Rules and notes']];
  const tabNow = () => (st.simple && st.tab !== 'next' ? 'results' : st.tab);
  /* typical attacks do not use the attack bar of simple mode, so it is hidden there */
  const applyBasis = () => document.body.classList.toggle('typical', st.simple && tabNow() === 'next' && byPlay());
  function renderTabs() {
    applyBasis();
    $('tabs').replaceChildren(...TABS.filter(([v]) => !st.simple || v === 'results' || v === 'next').map(([v, t]) => h('button', { type: 'button', role: 'tab', id: 'tab-' + v, 'aria-selected': String(tabNow() === v), 'aria-controls': 'panel', onclick: () => { st.tab = v; save(); renderTabs(); if (v === 'next') computeRank(); else renderPanel(); } }, st.simple && v === 'results' ? 'Odds' : t)));
  }
  function renderPanel() {
    const p = $('panel'); p.classList.remove('busy');
    redraw(p, ({ results: st.simple ? viewSimple : viewResults, next: viewNext, manual: viewManual, saves: viewSaves, notes: viewNotes }[tabNow()] || viewResults)());
    if (tabNow() === 'results') { if (st.simple) renderDeck(); else drawChart(); }
  }
  const scopeOf = (r) => (st.scope === 'total' ? r.total : r.targets[+st.scope]);
  const atLeast = (dist, x) => { let s = 0; for (let d = Math.max(0, x); d < dist.length; d++) s += dist[d]; return Math.min(1, s); };
  function methodText(rs) {
    const s = rs.filter((r) => r.method === 'sim');
    if (!s.length) return ['Exact probabilities', 'every possible draw was worked out, so there is no margin of error.'];
    const n = s[0].n, half = 98 / Math.sqrt(n), who = s.length < rs.length ? ` (build ${rs[0].method === 'sim' ? 'A' : 'B'}; the other build is exact)` : '';
    return ['Simulated' + who, `${n.toLocaleString('en')} rounds, seed ${s[0].seed}. 95% margin of error: average total damage ±${dec(Math.max(...s.map((r) => r.total.moe)), 3)}, chances at most ±${dec(half)} points.`];
  }
  const modName = (v) => (v === null ? 'Miss' : v < 0 ? '−' + -v : '+' + v);
  /* every modifier that can come up, lowest first; a Miss comes before all numbers */
  function modValues(mods) {
    const v = mods.flat().filter((m) => m.v !== null && m.p > 0).map((m) => m.v);
    const lo = Math.min(...v, 0), hi = Math.max(...v, 0);
    return Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  }
  const modAt = (mods, v) => mods.find((m) => m.v === v) || { p: 0, x2: 0 };
  function modPicker(values) {
    const list = values.includes(st.modAt) ? values : values.concat(st.modAt).sort((a, b) => a - b);
    return h('select', { id: 'modat', 'aria-label': 'Lowest modifier that counts', onchange: (e) => { st.modAt = list[e.target.selectedIndex]; save(); renderSummary(); renderPanel(); } }, list.map((v) => h('option', { selected: v === st.modAt }, modName(v))));
  }
  function viewSimple() {
    if (!results) return [h('p', { class: 'muted' }, resultErr ? 'The calculation failed: ' + resultErr : 'Calculating…')];
    const r = results[0], mods = r.total.mods, values = modValues([mods]).filter((v) => modAt(mods, v).p > 0), atk = st.set.attack, x2 = mods.reduce((s, m) => s + m.x2, 0), max = Math.max(...mods.map((m) => m.p));
    const row = (v) => { const m = modAt(mods, v), on = v !== null && v >= st.modAt;
      return h('tr', { class: on ? 'on' : '' }, h('td', {}, v === null ? h('b', {}, 'Miss') : h('button', { type: 'button', class: 'pick', id: 'mod' + v, 'aria-pressed': String(v === st.modAt), title: `Show the chance of ${modName(v)} or higher`, onclick: () => { st.modAt = v; save(); renderSummary(); renderPanel(); } }, modName(v)), m.x2 > 1e-12 && h('span', { class: 'fine' }, m.p - m.x2 < 1e-9 ? ' the 2x' : ' incl. 2x')),
        h('td', { class: 'num' }, v === null ? 0 : Math.max(0, atk + v)), h('td', { class: 'barcell' }, h('span', { class: 'bar', style: `width:${(100 * m.p / max).toFixed(1)}%` })), h('td', { class: 'num' }, pct(m.p)), h('td', { class: 'num' }, v === null ? '' : pct(E.modAtLeast(mods, v)))); };
    const fx = r.total.fx.filter((f) => f.any > 0);
    return [
      h('div', { class: 'hero' }, h('div', { class: 'row' }, h('span', {}, 'Chance of'), modPicker(values), h('span', {}, 'or higher')), h('div', { class: 'big', id: 'hero' }, pct(E.modAtLeast(mods, st.modAt))),
        h('div', { class: 'muted' }, `Miss ${pct(r.total.miss)}, 2x ${pct(x2)}, average damage ${dec(r.total.mean)}`)),
      h('table', { id: 'modtable' }, h('thead', {}, h('tr', {}, h('th', {}, 'Modifier'), h('th', { class: 'num' }, 'Damage'), h('th', {}), h('th', { class: 'num' }, 'Chance'), h('th', { class: 'num' }, 'Or higher'))), h('tbody', {}, r.total.miss > 0 && row(null), values.map(row))),
      fx.length > 0 && h('p', {}, h('b', {}, 'Effects: '), fx.map((f) => `${f.label} ${pct(f.any)}`).join(', ')),
      h('div', { id: 'deckview', class: 'stack' }),
      h('p', { class: 'fine' }, `${r.method === 'sim' ? `Simulated, ${r.n.toLocaleString('en')} attacks.` : 'Exact odds.'} One attack on one target, before shield. Full mode adds shield, hit points, several targets, item −1 cards, comparing builds and more.`)
    ];
  }
  function viewResults() {
    if (!results) return [h('p', { class: 'muted' }, resultErr ? 'The calculation failed: ' + resultErr : 'Calculating…')];
    const R = results, two = R.length > 1, hasHp = engineSetup().targets.some((t) => t.hp), nMain = R[0].nMain, multi = R[0].targets.length > 1;
    const [mt, md] = methodText(R), drawn = sides().map((b) => outCount(deckFor(b)));
    const tile = (k, get, f, df) => h('div', { class: 'tile' }, h('div', { class: 'k' }, k), two
      ? [h('div', { class: 'v two' }, R.map((r, i) => [h('span', { class: 'dot ' + 'AB'[i] }), f(get(r)), i ? '' : '\u2002'])), h('div', { class: 'fine' }, `B is ${df(get(R[1]) - get(R[0]))}`)]
      : h('div', { class: 'v' }, f(get(R[0]))));
    const cols = [['Average damage', (o) => o.mean, dec, signed], ['Chance of a Miss', (o) => o.miss, pct, signedPts]];
    if (hasHp || (engineSetup().extras.some((t) => t.hp))) cols.push(['Chance to kill', (o) => o.kill, pct, signedPts]);
    if (R[0].targets.length > nMain) cols.push(['Chance it is attacked', (o) => o.reached, pct, signedPts]);
    const line = (name, of, cls, killAll) => h('tr', { class: cls }, h('td', {}, name), cols.map(([label, get, f, df], c) => {
      const g = killAll && label === 'Chance to kill' ? (r) => r.killAll : (r) => get(of(r));
      if (killAll && label === 'Chance it is attacked') return R.concat(two ? [0] : []).map((_, i) => h('td', { class: 'num' + (two && !i ? ' gap' : '') }));
      return [R.map((r, i) => h('td', { class: 'num' + (two && !i ? ' gap' : '') }, f(g(r)))), two && h('td', { class: 'num' }, df(g(R[1]) - g(R[0])))];
    }));
    const splash = Math.max(...R.map((r) => r.splash)) > 0;
    const labels = [...new Set(R.flatMap((r) => r.total.fx.map((f) => f.label)))];
    const fx = (r, l) => scopeOf(r).fx.find((f) => f.label === l) || { any: 0, avg: 0 };
    const scopes = [['total', 'Total']].concat(multi ? R[0].targets.map((_, i) => [String(i), targetName(i)]) : []);
    const scopeSeg = () => multi && seg('Show', scopes, st.scope, (v) => { st.scope = v; save(); renderPanel(); });
    const cats = curveCats(), g2 = [(c, i) => c.p[i], (c, i) => c.more[i]];
    const head2 = (extra) => two && h('tr', {}, h('th', {}), extra.map((_) => ['A', 'B', 'B − A'].map((t, i) => h('th', { class: 'num' + (i ? '' : ' gap') }, i < 2 && h('span', { class: 'dot ' + t }), t))));
    return [
      h('p', { id: 'method' }, h('b', {}, mt + ': '), h('span', { class: 'muted' }, md + (drawn.some(Boolean) ? ` Starts with ${drawn.join(' and ')} cards already drawn.` : ''))),
      h('div', { class: 'tiles' }, tile([modPicker(modValues(R.map((r) => r.total.mods))), 'or higher, per attack'], (r) => E.modAtLeast(r.total.mods, st.modAt), pct, signedPts), tile('Average total damage', (r) => r.total.mean, dec, signed),
        tile([h('label', { for: 'atl' }, 'At least'), numInput('atl', st.atLeast, 0, 999, (v) => { if (v === st.atLeast) return; st.atLeast = v; save(); renderPanel(); }), 'total'], (r) => atLeast(r.total.dist, st.atLeast), pct, signedPts),
        tile(nMain > 1 ? 'Any attack misses' : 'Chance of a Miss', (r) => r.total.miss, pct, signedPts), hasHp && tile(nMain > 1 ? 'All targets killed' : 'Target killed', (r) => r.killAll, pct, signedPts)),
      h('div', { class: 'stack' }, h('div', { class: 'row between' }, h('h2', {}, st.measure === 'mod' ? 'Modifier of one attack' : 'Damage in one round'), h('div', { class: 'row' }, seg('Show', [['mod', 'Modifier'], ['dmg', 'Damage']], st.measure, (v) => { st.measure = v; save(); renderPanel(); }), scopeSeg(), seg('Curve', [['exact', 'Exactly'], ['least', 'At least']], st.curve, (v) => { st.curve = v; save(); renderPanel(); }))),
        two && h('div', { class: 'legend' }, ['A', 'B'].map((b) => h('span', {}, h('span', { class: 'dot ' + b }), `Build ${b}: ${nameOf(st[b].cls)}, ${plural(st[b].ticks.reduce((s, x) => s + x, 0), 'box', 'boxes')}`))),
        h('div', { class: 'chart', id: 'chart' }),
        h('details', { id: 'numbers', open: numbersOpen, ontoggle: (e) => { numbersOpen = e.target.open; } }, h('summary', {}, 'Numbers behind the chart'), h('div', { class: 'scroll' }, h('table', {},
          h('thead', {}, h('tr', {}, h('th', {}, st.measure === 'mod' ? 'Modifier' : 'Damage'), ['Exactly this', st.measure === 'mod' ? 'This or higher' : 'At least this'].map((t) => h('th', { class: 'num' + (two ? ' gap' : ''), colspan: two ? 3 : 1 }, t))), head2([0, 1])),
          h('tbody', {}, cats.filter((c) => c.p.some((x) => x > 0)).map((c) => h('tr', {}, h('td', {}, c.name, c.x2 && h('span', { class: 'fine' }, ' incl. 2x')), g2.map((g) => [R.map((r, i) => h('td', { class: 'num' + (two && !i ? ' gap' : '') }, pct(g(c, i)))), two && h('td', { class: 'num' }, signedPts(g(c, 1) - g(c, 0)))])))))))),
      multi || splash ? h('div', { class: 'stack' }, h('h2', {}, 'Each target'), h('div', { class: 'scroll' }, h('table', { id: 'pertarget' },
        h('thead', {}, h('tr', {}, h('th', {}), cols.map(([t]) => h('th', { class: 'num' + (two ? ' gap' : ''), colspan: two ? 3 : 1 }, t))), head2(cols)),
        h('tbody', {}, R[0].targets.map((_, t) => line(targetName(t), (r) => r.targets[t])), splash && h('tr', {}, h('td', {}, 'Other enemies next to them'), R.map((r, i) => h('td', { class: 'num' + (two && !i ? ' gap' : '') }, dec(r.splash))), two && h('td', { class: 'num' }, signed(R[1].splash - R[0].splash)), h('td', { colspan: (cols.length - 1) * (two ? 3 : 1) })),
          line('Total', (r) => r.total, 'sum', true)))),
        h('p', { class: 'fine' }, `In the total row, Miss means any attack missed${hasHp ? ' and kill means every main target died' : ''}.`)) : null,
      labels.length > 0 ? h('div', { class: 'stack' }, h('h2', {}, `Conditions and effects${multi ? ', ' + scopes.find((s) => s[0] === st.scope)[1].toLowerCase() : ''}`), h('div', { class: 'scroll' }, h('table', { id: 'fx' },
        h('thead', {}, h('tr', {}, h('th', {}, 'Per round'), ['Chance it happens', 'Average times'].map((t) => h('th', { class: 'num' + (two ? ' gap' : ''), colspan: two ? 3 : 1 }, t))), head2([0, 1])),
        h('tbody', {}, labels.map((l) => h('tr', {}, h('td', {}, l), [[(r) => fx(r, l).any, pct, signedPts], [(r) => fx(r, l).avg, (x) => dec(x, 3), (x) => signed(x, 3)]].map(([g, f, df]) => [R.map((r, i) => h('td', { class: 'num' + (two && !i ? ' gap' : '') }, f(g(r)))), two && h('td', { class: 'num' }, df(g(R[1]) - g(R[0])))]))))))) : h('p', { class: 'fine' }, 'No card in the deck has a condition or effect yet.')
    ];
  }
  let numbersOpen = false;
  /* one entry per bar group: name, chance of exactly this and of this or more, for each build */
  function curveCats() {
    if (st.measure === 'mod') {
      const all = results.map((r) => scopeOf(r).mods), one = (v) => ({ name: modName(v), p: all.map((m) => modAt(m, v).p), more: all.map((m) => (v === null ? 1 : E.modAtLeast(m, v))), x2: all.some((m) => modAt(m, v).x2 > 1e-12), num: v });
      return [one(null)].concat(modValues(all).map(one));
    }
    const n = Math.max(...results.map((r) => scopeOf(r).dist.length));
    return Array.from({ length: n }, (_, d) => ({ name: String(d), num: d, p: results.map((r) => scopeOf(r).dist[d] || 0), more: results.map((r) => atLeast(scopeOf(r).dist, d)) }));
  }
  function drawChart() {
    const box = $('chart'); if (!box || !results) return;
    const W = Math.max(260, box.clientWidth), H = 210, L = 38, B = 34, top = 16, two = results.length > 1;
    const mod = st.measure === 'mod', least = st.curve === 'least', all = curveCats();
    const seen = all.map((c, i) => (c.p.some((p) => p > 0.0004) ? i : -1)).filter((i) => i >= 0);
    const cats = all.slice(least || !seen.length ? 0 : seen[0], (seen.length ? seen[seen.length - 1] : all.length - 1) + 1);
    const val = (c, k) => (least ? c.more : c.p)[k], n = cats.length, slot = (W - L) / n, max = Math.max(...cats.flatMap((c) => c.p.map((_, k) => val(c, k))));
    const step = [0.01, 0.02, 0.05, 0.1, 0.2, 0.25].find((s) => max / s <= 4.5) || 0.25, ymax = Math.min(1, Math.ceil(max / step - 1e-9) * step) || 1, ph = H - B - top;
    const y = (v) => top + ph * (1 - v / ymax);
    const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': `Chance of each ${mod ? 'modifier' : 'damage amount'}. The numbers are in the table below.` });
    for (let v = 0; v <= ymax + 1e-9; v += step) { s.append(svg('line', { x1: L, x2: W, y1: y(v), y2: y(v), stroke: v ? 'var(--grid)' : 'var(--line2)' })); const t = svg('text', { x: L - 6, y: y(v) + 4, 'text-anchor': 'end' }); t.textContent = Math.round(v * 100) + '%'; s.append(t); }
    const every = [1, 2, 5, 10, 20, 50].find((k) => slot * k >= 24) || 100;
    const gap = slot > 8 ? 2 : slot > 4 ? 1 : 0, bw = Math.max(1, Math.min(two ? 22 : 40, (slot - 2 * gap - (two ? 2 : 0)) / (two ? 2 : 1)));
    for (let i = 0; i < n; i++) {
      const c = cats[i], cx = L + slot * (i + 0.5), g = svg('g', {});
      results.forEach((r, k) => { const v = val(c, k); if (v <= 0) return; const hgt = Math.max(1, y(0) - y(v)), x = two ? (k ? cx + 1 : cx - 1 - bw) : cx - bw / 2, q = Math.min(4, bw / 2, hgt); g.append(svg('path', { d: `M${x},${y(0)}v${-(hgt - q)}q0,${-q} ${q},${-q}h${bw - 2 * q}q${q},0 ${q},${q}v${hgt - q}z`, fill: k ? 'var(--b)' : 'var(--a)' })); });
      if (!two && slot >= 40 && val(c, 0) > 0) { const t = svg('text', { x: cx, y: y(val(c, 0)) - 4, 'text-anchor': 'middle' }); t.textContent = pct(val(c, 0)); g.append(t); }
      if (c.num === null ? slot * every >= 24 : c.num % every === 0) { const t = svg('text', { x: cx, y: H - B + 15, 'text-anchor': 'middle' }); t.textContent = c.name; g.append(t); }
      const hit = svg('rect', { x: L + slot * i, y: top, width: slot, height: ph + 18, fill: 'transparent' });
      const show = (e) => tip(e, [h('b', {}, mod ? c.name + (least && c.num !== null ? ' or higher' : '') + (c.x2 && !least ? ' (includes the 2x)' : '') : `${least ? 'At least ' : ''}${c.name} damage`), results.map((r, k) => h('div', {}, two && h('span', { class: 'dot ' + 'AB'[k] }), pct(val(c, k))))]);
      hit.addEventListener('pointermove', show); hit.addEventListener('pointerdown', show); hit.addEventListener('pointerleave', () => { $('tip').hidden = true; });
      g.append(hit); s.append(g);
    }
    const t = svg('text', { x: L + (W - L) / 2, y: H - 3, 'text-anchor': 'middle' }); t.textContent = mod ? 'Modifier' + (st.scope === 'total' ? '' : ' against ' + targetName(+st.scope).toLowerCase()) : st.scope === 'total' ? 'Total damage' : `Damage to ${targetName(+st.scope).toLowerCase()}`; s.append(t);
    box.replaceChildren(s);
  }
  function tip(e, kids) {
    const t = $('tip'); t.replaceChildren(...kids.flat()); t.hidden = false;
    const r = t.getBoundingClientRect();
    t.style.left = Math.max(4, Math.min(innerWidth - r.width - 4, e.clientX + 12)) + 'px'; t.style.top = Math.max(4, e.clientY - r.height - 10) + 'px';
  }

  /* ---------- best next perk ---------- */
  const bad = E.badness;
  const RANKS = { useful: (o) => o.useful, average: (o) => o.gain, bad: (o) => bad(rank.mods) - bad(o.mods), score: (o) => E.perkScore(rank, o) };
  let assumeOpen = false;
  /* what the ranking is measured on, and the settings for it */
  function nextHead(b) {
    const ref = st[b].cls, name = nameOf(ref), nx = st.next, p = playOf(ref), play = byPlay(), again = () => { save(); renderPanel(); };
    const setPlay = (k) => (v) => { if (playOf(ref)[k] === v) return; st.play[ref] = Object.assign({}, NO_PLAY, playOf(ref), { [k]: v }); if (k === 'adv' || k === 'dis') { const o = k === 'adv' ? 'dis' : 'adv'; st.play[ref][o] = Math.min(st.play[ref][o], 100 - v); } rankSoon(); };
    const f = (label, id, el, unit) => h('div', { class: 'row' }, h('label', { for: id }, label), el, unit);
    const values = printed(ref), counts = [...new Set(values)].sort((x, y) => x - y).map((v) => `${v}${values.filter((x) => x === v).length > 1 ? ' ×' + values.filter((x) => x === v).length : ''}`).join(', ');
    const level = (id, lo, hi, cur, first, pick) => h('select', { id, onchange: (e) => { pick(e.target.value === '' ? null : +e.target.value); again(); rankSoon(); } }, first && h('option', { value: '', selected: cur === null }, first), Array.from({ length: hi - lo + 1 }, (_, i) => h('option', { value: lo + i, selected: cur === lo + i }, lo + i)));
    /* situational questions any perk still to take, or the deck, would ask */
    const full = E.inputsOf(E.buildDeck(peek(ref).perks, peek(ref).perks.map((q) => q.count), {})).list.filter((i) => SIMPLE_INPUTS.includes(i.id));
    const store = (i) => (i.scope === 'target' ? st.targets[0].s : st.set.ctx), ask = (i) => i.label.replace(/\b(to|on) it\b/, '$1 the target').replace(/^It is/, 'The target is');
    const setIn = (i) => (v) => { if (store(i)[i.id] === v) return; store(i)[i.id] = v; rankSoon(); };
    return [
      h('div', { class: 'row' }, seg('Measured on', [['play', 'Typical attacks'], ['setup', 'The attack I set up']], nx.basis, (v) => { nx.basis = v; save(); applyBasis(); renderPanel(); computeRank(); })),
      h('p', { class: 'muted' }, h('b', {}, 'Score'), ' is useful damage per ', !play && !st.simple ? 'round' : 'attack', ', plus ¼ of the bad draws avoided', !play && !st.simple ? ' on each attack' : '', '. A Miss counts as a whole bad draw, a −2 as ⅔ and a −1 as ⅓.', ' Useful damage leaves out overkill. ', play ? `Measured on ${peek(ref).noCards ? 'all the other classes’' : name + '\'s'} printed attacks up to level ${nx.lvl} (Attack ${counts}${p.bonus ? `; each +${p.bonus}` : ''}${p.shield ? `; +${p.shield} more against shielded enemies` : ''}). Enemies have the hit points and shields of real level ${enemyLevel()} monsters.` : `Measured on ${name} making the attack you set up (Attack ${st.set.attack}). Where you gave no hit points, enemies have those of real level ${enemyLevel()} monsters.`),
      h('div', { class: 'row', style: 'gap:8px 20px' },
        play && f('Character level', 'n-lvl', level('n-lvl', 1, 9, nx.lvl, null, (v) => { nx.lvl = v; })),
        f('Enemy level', 'n-enemy', level('n-enemy', 0, 7, nx.enemy, `usual (${Math.ceil(nx.lvl / 2)})`, (v) => { nx.enemy = v; })),
        play && f('Boost against shielded enemies', 'n-shield', numInput('n-shield', p.shield, 0, 20, setPlay('shield'))),
        play && !st.simple && f('Attacks with advantage', 'n-adv', numInput('n-adv', p.adv, 0, 100, setPlay('adv')), '%'), play && !st.simple && f('with disadvantage', 'n-dis', numInput('n-dis', p.dis, 0, 100, setPlay('dis')), '%')),
      h('details', { class: 'box', id: 'assume', open: assumeOpen, ontoggle: (e) => { assumeOpen = e.target.open; } }, h('summary', {}, 'More assumptions'), h('div', { class: 'stack' },
        play && f('Bonus on every attack', 'n-bonus', numInput('n-bonus', p.bonus, 0, 20, setPlay('bonus'))), play && h('p', { class: 'fine' }, 'An Attack 1 counts as the basic Attack 2. Printed values leave out items, enhancements and boost cards. Boosts saved for shielded enemies have their own setting above; add one here only if it is on for every attack.'),
        play && full.map((i) => (i.type === 'toggle' ? check(ask(i), !!store(i)[i.id], setIn(i), 'n-' + i.id) : f(ask(i), 'n-' + i.id, numInput('n-' + i.id, store(i)[i.id] || 0, 0, i.max, setIn(i)))))))];
  }
  function viewNext() {
    const b = st.edit, perks = peek(st[b].cls).perks, play = byPlay(), head = nextHead(b), extra = rankExtra();
    const again = () => { save(); renderPanel(); };
    if (!rank) return [head, h('progress', { id: 'rankbar', max: 1, value: rankProgress })];
    if (rank.error) return [head, h('p', {}, 'The calculation failed: ' + rank.error)];
    if (!rank.list.length) return [head, h('p', {}, 'Every box is ticked, so there is nothing left to take.')];
    const sim = rank.list.some((o) => o.method === 'sim') || rank.method === 'sim', val = RANKS[st.nextSort] || RANKS.score;
    const list = rank.list.filter((o) => !st.nextFx || o.effects.length).sort((x, y) => { const by = (f) => Math.round(1e9 * f(y) / y.boxes) - Math.round(1e9 * f(x) / x.boxes); return by(val) || by(RANKS.useful) || (y.effects.length > 0) - (x.effects.length > 0) || y.deck - x.deck || x.i - y.i; });
    const col = (k, t) => h('th', { class: 'num', 'aria-sort': st.nextSort === k ? (k === 'bad' ? 'ascending' : 'descending') : 'none' }, h('button', { type: 'button', class: 'sort', id: 'sort-' + k, 'aria-pressed': String(st.nextSort === k), onclick: () => { st.nextSort = k; again(); } }, t, st.nextSort === k ? ' ▾' : ''));
    const now = new Set(E.inputsOf(E.buildDeck(perks, st[b].ticks, extra)).list.map((i) => i.id)), set = play ? { ctx: only(st.set.ctx), targets: [{ s: only(st.targets[0].s) }] } : engineSetup();
    /* inputs only this perk's card would ask for: say what they were counted as */
    const asks = (o) => E.inputsOf(E.buildDeck(perks, o.ticks, extra)).list.filter((i) => !now.has(i.id)).map((i) => { const v = (i.scope === 'target' ? set.targets[0].s : set.ctx)[i.id]; return `${i.label.replace(/\b(to|on) it\b/, '$1 the target').replace(/^It is/, 'The target is')}: ${i.type === 'toggle' ? (v ? 'yes' : 'no') : v || 0}`; });
    const per = play || st.simple ? 'attack' : 'round', fxText = (c) => (c.now === null ? c.label : `${c.label} ${c.was > 0 ? pct(c.was) + ' → ' : ''}${pct(c.now)}`), pm = (x) => x > 0 && h('div', { class: 'fine' }, '±' + dec(x, 3));
    const row = (o, k) => { const p = perks[o.i], q = asks(o); return h('tr', {}, h('td', {}, k + 1),
      h('td', {}, p.text, o.chances.length > 0 && h('div', { class: 'fxline' }, `Chance per ${per}: ${o.chances.map(fxText).join(', ')}`), [...new Set((p.add || []).flatMap((c) => (c.fx || []).map((q) => q.note || '')).flatMap((q) => q.split(/(?<=\.) /)).filter((q) => /not (counted|part of)/.test(q)))].map((q) => h('div', { class: 'fine' }, q)), o.adv && h('div', { class: 'fine' }, 'Gives advantage when its condition is met. Not counted in the score.'), !o.deck && !o.adv && h('div', { class: 'fine' }, p.noItem || p.noScenario ? 'Keeps −1 cards out.' : 'No effect on the deck.'),
        q.length > 0 && h('div', { class: 'fine' }, `Counted with ${q.join('; ')}`), o.boxes > 1 && h('div', { class: 'fine' }, `Needs ${o.boxes} more boxes, so it is ranked by gain per box.`), o.blocked && h('div', { class: 'fine' }, 'Does nothing now: the card it replaces is not in the deck.')),
      h('td', { class: 'num strong' }, signed(RANKS.score(o), 3)), h('td', { class: 'num' }, signed(o.useful, 3), pm(o.usefulMoe)), h('td', { class: 'num' }, signed(o.gain, 3), pm(o.moe)),
      h('td', { class: 'num' }, signedPts(bad(o.mods) - bad(rank.mods))), h('td', {}, h('button', { type: 'button', class: 'small', id: 'take' + o.i, onclick: () => { st[b].ticks[o.i] += o.boxes; changed('build'); } }, 'Take'))); };
    return [head, h('div', { class: 'row between' }, h('p', { class: 'fine', id: 'rankmethod' }, `Now: ${dec(rank.useful)} useful damage, ${dec(rank.base)} average, ${pct(bad(rank.mods))} bad draws (weighted: Miss 1, −2 ⅔, −1 ⅓).${sim ? ' Some of these are simulated; ± is the 95% margin, and gains inside it are too close to call.' : ''} Always a full deck.`), check('Only perks that add an effect', st.nextFx, (v) => { st.nextFx = v; again(); }, 'nextfx')),
      list.length ? h('div', { class: 'scroll' }, h('table', { id: 'rank' }, h('thead', {}, h('tr', {}, h('th', {}, '#'), h('th', {}, 'Perk'), col('score', 'Score'), col('useful', 'Useful'), col('average', 'Average'), col('bad', 'Bad draws'), h('th', {}))), h('tbody', {}, list.map(row)))) : h('p', {}, 'No perk that is left adds an effect.'),
      h('p', { class: 'fine' }, `Effects are not part of the score: what a Disarm or a Stun is worth depends on the enemy. A rolling +0 card scores about zero because you draw again after it, so its effect comes nearly free.${first1() ? ' With advantage it does cost you: it takes the place of a second card to choose from.' : ''} Treat gaps under 0.01 as ties.`)];
  }

  /* ---------- manual mode ---------- */
  let man = null;
  const manSig = (b) => JSON.stringify([st[b].cls, st[b].ticks, st.extra, st[b].disc]);
  function manualDeck(b) {
    const d = deckFor(b);
    /* bless and curse can be added by hand later, so both card types always exist */
    if (!d.cards.some((c) => c.gone === 'bless')) d.cards.push({ x2: 1, gone: 'bless', face: '2x', n: 0, key: 'bless' });
    if (!d.cards.some((c) => c.gone === 'curse')) d.cards.push({ miss: 1, gone: 'curse', face: 'Miss', n: 0, key: 'curse' });
    return d;
  }
  /* "attacks: 2" only tells the engine that more attacks may follow */
  const manP = (deck) => E.prepare(deck, Object.assign(engineSetup(), { attacks: 2 }));
  function manNew() {
    const b = cmp() ? st.manual : 'A', deck = manualDeck(b), P = manP(deck);
    man = { b, cls: st[b].cls, sig: manSig(b), def: deck, P, D: new E.Deck(P, Math.random), S: E.newState(P), n: P.T.length, nMain: P.nMain, round: 1, count: 0, log: [], undo: [], pending: [] };
    man.D.reset();
  }
  const snap = () => ({ pile: man.D.pile.slice(), disc: man.D.disc.slice(), shuffles: man.D.shuffles, S: E.copyState(man.S), round: man.round, count: man.count, log: man.log.slice(), pending: man.pending.slice() });
  function manUndo() { const u = man.undo.pop(); if (!u) return; man.D.pile = u.pile; man.D.disc = u.disc; man.D.shuffles = u.shuffles; man.S = u.S; man.round = u.round; man.count = u.count; man.log = u.log; man.pending = u.pending; renderPanel(); }
  function manAttack(t) {
    man.undo.push(snap());
    const P = man.P = manP(man.def), S = man.S;
    man.D.P = P;
    if (man.pending[0] === t) man.pending.shift(); else { man.pending = []; S.used = 0; }
    S.queue = []; S.atk = 0;
    const before = man.D.shuffles, hp = S.hp[t], others = S.dmg[P.T.length], got = [], hpAll = S.hp.slice();
    const r = E.playAttack(P, S, man.D, t, (_, i) => got.push(P.fxKeys[i]));
    man.pending = man.pending.concat(S.queue); S.queue = [];
    man.count++;
    const T = P.T[t], atk = P.atk, last = r.draw.last;
    const pickIdx = last.length < 2 ? 0 : (r.mode > 0 ? r.cards[r.cards.length - 1] : r.cards[0]) === last[0] ? 0 : 1;
    const drawn = r.draw.rolled.map((k) => ({ k, on: r.mode >= 0 })).concat(last.map((k, i) => ({ k, on: i === pickIdx })));
    const parts = [`Attack ${atk}`];
    if (r.poisoned) parts.push('poisoned +1'); if (r.stored) parts.push(`carried bonus +${r.stored * P.storeN}`);
    if (T.shield) parts.push(`shield ${T.shield}`); if (P.pierce) parts.push(`pierce ${P.pierce}`);
    if (r.raw > 0 && r.ward) parts.push('ward used'); if (r.raw > 0 && r.brittle) parts.push('brittle used');
    const later = hp === Infinity ? 0 : hp - S.hp[t] - r.dealt;
    const e = { n: man.count, round: man.round, who: targetName(t), mode: r.mode, drawn, dealt: r.dealt, miss: r.miss, parts, got, shuffled: man.D.shuffles > before,
      hp: hp === Infinity ? '' : `${Math.max(0, S.hp[t])} HP left${later > 0 ? ` (${later} from an effect)` : ''}`, dead: r.killed, splash: S.dmg[P.T.length] - others,
      side: hpAll.map((x, i) => (i !== t && x !== Infinity && S.hp[i] !== x ? `${targetName(i)} lost ${x - S.hp[i]}` : '')).filter(Boolean), added: r.added };
    man.log = [e].concat(man.log);
    renderPanel();
  }
  function manEvent(text) { man.log = [{ event: text }].concat(man.log); }
  function manEnd() {
    man.undo.push(snap());
    const s = man.D.endRound();
    manEvent(`End of round ${man.round}: ${s ? 'a card with the shuffle symbol was drawn, so the discards were shuffled back in' : 'no card with the shuffle symbol in the discards, so nothing was shuffled'}.`);
    man.round++; man.pending = []; man.S.used = 0; man.S.invis = man.P.invis0; man.S.kills = man.P.kills0; renderPanel();
  }
  function manAdd(what) {
    const k = man.def.cards.findIndex((c) => c.gone === what);
    if (man.D.pile.filter((x) => x === k).length >= 10) return;
    man.undo.push(snap());
    man.D.pile.splice(Math.floor(Math.random() * (man.D.pile.length + 1)), 0, k);
    manEvent(`Added a ${what} to the deck.`); renderPanel();
  }
  function viewManual() {
    const b = cmp() ? st.manual : 'A', n = engineSetup();
    if (man && !visible(man.cls)) man = null;
    if (!man || (man.b !== b && !man.log.length)) manNew();
    const stale = man.b !== b || man.sig !== manSig(b) || man.n !== n.targets.length + n.extras.length || man.nMain !== n.targets.length;
    const pristine = !man.log.length;
    if (stale && pristine) manNew();
    const locked = stale && !pristine, S = man.S, D = man.D, types = man.def.cards;
    if (pristine) { const P = manP(man.def); man.P = P; man.S = E.newState(P); if (P.stored0 !== D.P.stored0) { D.P = P; D.reset(); } }
    const tally = (pile) => { const c = types.map((t, i) => ({ t, n: pile.filter((x) => x === i).length })).filter((x) => x.n); return c.sort((x, y) => order(x.t) - order(y.t)).map((x) => cardChip(x.t, x.n)); };
    const T = man.S;
    const status = (i) => [T.hp[i] === Infinity ? '' : T.hp[i] > 0 ? `${T.hp[i]} HP` : 'dead', T.po[i] && 'poisoned', T.wa[i] && 'ward', T.br[i] && 'brittle'].filter(Boolean).join(', ');
    return [
      h('p', { class: 'muted' }, 'A real shuffled deck. Pick a target to attack it once with the attack you set up.'),
      cmp() && h('div', { class: 'row' }, 'Deck of', seg('Deck to draw from', [['A', 'Build A'], ['B', 'Build B']], st.manual, (v) => { st.manual = v; save(); renderPanel(); })),
      locked && h('p', { class: 'note' }, gameOf(man.cls) !== gameId() ? `This deck is from ${DATA.games[gameOf(man.cls)].name}. Start a new deck for ${game().name}.` : 'The build, the cards in the deck or the number of targets changed. Start a new deck to use them.'),
      man.pending.length > 0 && !locked && h('p', { class: 'note' }, `A card added a target: attack ${targetName(man.pending[0]).toLowerCase()} now.`),
      h('div', { class: 'row', id: 'manbtns' }, locked ? null : Array.from({ length: man.n }, (_, i) => { const extra = i >= man.nMain; if (extra && !man.pending.includes(i)) return null; const s = status(i);
        return h('button', { type: 'button', class: man.pending[0] === i || (!man.pending.length && !extra) ? 'primary' : '', id: 'atk' + i, disabled: T.hp[i] <= 0, onclick: () => manAttack(i) }, `Attack ${targetName(i).toLowerCase()}${s ? ` (${s})` : ''}`); }),
        h('button', { type: 'button', id: 'endround', disabled: locked, onclick: manEnd }, `End round ${man.round}`), h('button', { type: 'button', id: 'undo', disabled: !man.undo.length, onclick: manUndo }, 'Undo')),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'small', id: 'addbless', disabled: locked, onclick: () => manAdd('bless') }, 'Add a bless'), h('button', { type: 'button', class: 'small', id: 'addcurse', disabled: locked, onclick: () => manAdd('curse') }, 'Add a curse'),
        h('button', { type: 'button', class: 'small', id: 'resett', disabled: locked, onclick: () => { man.undo.push(snap()); const f = E.newState(manP(man.def)); Object.assign(man.S, { hp: f.hp, po: f.po, wa: f.wa, br: f.br }); manEvent('Targets reset to the values in the setup.'); renderPanel(); } }, 'Reset targets'),
        h('button', { type: 'button', class: 'small', id: 'useodds', disabled: locked, onclick: () => { const c = (k) => D.pile.filter((x) => types[x].gone === k).length; const o = {}; D.disc.forEach((k) => { o[types[k].key] = (o[types[k].key] || 0) + 1; }); st[b].disc = o; st.extra.bless = c('bless'); st.extra.curse = c('curse'); st.set.ctx.stored = S.act; man.sig = manSig(b); st.tab = 'results'; renderTabs(); changed('structure'); } }, 'Show odds from here'),
        h('button', { type: 'button', class: 'small', id: 'newdeck', onclick: () => { manNew(); renderPanel(); } }, 'New deck')),
      h('div', { class: 'stack' }, h('h2', { id: 'pilecount' }, `Still in the deck: ${plural(D.pile.length, 'card')}`), h('div', { class: 'cards' }, tally(D.pile))),
      T.act > 0 && h('p', {}, `In your active area: ${plural(T.act, 'card')} giving +${T.act * man.P.storeN} to the next attack.`),
      h('div', { class: 'stack' }, h('h2', { id: 'disccount' }, `Discards: ${plural(D.disc.length, 'card')}`), h('div', { class: 'cards' }, tally(D.disc))),
      h('div', { class: 'stack' }, h('h2', {}, 'Draw log, newest first'), man.log.length ? h('ol', { class: 'log', id: 'log' }, man.log.map((e) => (e.event ? h('li', { class: 'event' }, e.event) : h('li', {},
        h('div', { class: 'row between' }, h('span', {}, `Round ${e.round}, attack ${e.n} on ${e.who.toLowerCase()}${e.mode ? (e.mode > 0 ? ', advantage' : ', disadvantage') : ''}`), h('b', {}, e.miss ? 'Miss' : `${e.dealt} damage`)),
        h('div', { class: 'cards' }, e.drawn.map((c) => cardChip(types[c.k], undefined, !c.on))),
        h('div', { class: 'fine' }, [e.parts.join(', '), e.got.length && 'effects: ' + e.got.join(', '), e.dead ? 'target killed' : e.hp, e.side.join(', '), e.splash && `${e.splash} damage to other enemies`, e.added && 'adds a target', e.shuffled && 'deck ran out, discards shuffled in'].filter(Boolean).join('. ') + '.'))))) : h('p', { class: 'fine' }, 'No cards drawn yet.'))
    ];
  }

  /* ---------- saved builds ---------- */
  let ioMsg = '';
  function viewSaves() {
    const say = (m) => { ioMsg = m; renderPanel(); };
    const put = (b) => { const nm = $('savename').value.trim() || `${nameOf(st[b].cls)}, ${st[b].ticks.reduce((s, x) => s + x, 0)} boxes`; st.saves.push({ name: nm.slice(0, 60), cls: st[b].cls, ticks: st[b].ticks.slice() }); save(); say(storeOk ? `Saved "${nm}".` : 'This browser blocks storage for this page, so builds are lost when you close it. Use Export to keep them.'); };
    const text = () => JSON.stringify({ app: 'frosthaven-modifier-sim', version: 1, builds: st.saves }, null, 1);
    const take = (t) => { let j; try { j = JSON.parse(t); } catch { return say('Import failed: that is not a valid export.'); }
      const list = (Array.isArray(j) ? j : j && Array.isArray(j.builds) ? j.builds : []).map(cleanBuild).filter(Boolean); if (!list.length) return say('Import failed: no builds found in it.');
      const have = new Set(st.saves.map((s) => JSON.stringify(s))), add = list.filter((x) => !have.has(JSON.stringify(x))); st.saves.push(...add); save(); say(`Imported ${plural(add.length, 'build')}${add.length < list.length ? `, skipped ${list.length - add.length} you already had` : ''}.`); };
    const loadTo = (b, s) => { const other = gameOf(s.cls) !== gameId(); if (other) setGame(gameOf(s.cls)); if (b === 'B') st.compare = true; st[b] = made(s.cls, s.ticks.slice()); st.edit = b; ioMsg = `Loaded "${s.name}" into build ${b}.${other ? ` The page switched to ${game().name}; your other builds are kept.` : ''}`; changed('build'); };
    return [
      h('div', { class: 'row' }, h('label', { for: 'savename' }, 'Name'), h('input', { type: 'text', id: 'savename', class: 'grow', maxlength: 60, placeholder: 'optional' }), sides().map((b) => h('button', { type: 'button', id: 'save' + b, class: 'primary', onclick: () => put(b) }, cmp() ? `Save build ${b}` : 'Save build'))),
      h('p', { role: 'status', id: 'iomsg', class: 'muted' }, ioMsg),
      st.saves.length ? h('table', { id: 'saves' }, h('tbody', {}, st.saves.map((s, i) => h('tr', {}, h('td', {}, visible(s.cls) ? s.name : 'Saved build', h('div', { class: 'fine' }, `${DATA.games[gameOf(s.cls)].name}: ${nameOf(s.cls)}, ${plural(s.ticks.reduce((a, x) => a + x, 0), 'box', 'boxes')}`)),
        h('td', { class: 'num' }, visible(s.cls) ? h('span', {}, h('button', { type: 'button', class: 'small', id: 'la' + i, onclick: () => loadTo('A', s) }, 'Load as A'), ' ', h('button', { type: 'button', class: 'small', id: 'lb' + i, onclick: () => loadTo('B', s) }, 'Load as B'), ' ') : h('span', { class: 'fine' }, 'Reveal the class to load this '),
          h('button', { type: 'button', class: 'small', id: 'del' + i, onclick: (e) => { if (e.target.dataset.sure) { st.saves.splice(i, 1); save(); say(`Deleted "${visible(s.cls) ? s.name : 'Saved build'}".`); } else { e.target.dataset.sure = '1'; e.target.textContent = 'Really delete?'; } } }, 'Delete')))))) : h('p', { class: 'muted' }, 'No saved builds yet. They are kept in this browser only.'),
      h('div', { class: 'row' }, h('button', { type: 'button', id: 'export', disabled: !st.saves.length, onclick: () => { const u = URL.createObjectURL(new Blob([text()], { type: 'application/json' })); h('a', { href: u, download: 'frosthaven-builds.json' }).click(); setTimeout(() => URL.revokeObjectURL(u), 5000); $('io').value = text(); $('iomsg').textContent = 'Exported. The same text is in the box below if you would rather copy it.'; } }, 'Export all'),
        h('button', { type: 'button', id: 'importfile', onclick: () => $('file').click() }, 'Import from file'), h('input', { type: 'file', id: 'file', accept: '.json,application/json', hidden: true, onchange: (e) => { const f = e.target.files[0]; if (f) f.text().then(take); } })),
      h('div', { class: 'stack' }, h('label', { for: 'io' }, 'Or paste an export here'), h('textarea', { id: 'io', spellcheck: 'false' }), h('div', {}, h('button', { type: 'button', id: 'importtext', onclick: () => take($('io').value) }, 'Import text')))
    ];
  }

  /* ---------- notes ---------- */
  function viewNotes() {
    const seen = new Map();
    sides().forEach((b) => peek(st[b].cls).perks.forEach((p) => (p.add || []).forEach((c) => (c.fx || []).forEach((f) => seen.set(f.label, f)))));
    const how = (f) => ({ pierce: 'Counted in damage', per: 'Counted in damage', instead: 'Counted in damage', kill: 'Counted in damage', store: 'Counted in the next attack', target: 'Counted as one more attack', splash: 'Counted in damage', moved: 'Counted in damage' }[f.k]
      || (f.k === 'cond' && f.cond === 'poison' ? 'Tracked, and adds +1 to later attacks this round' : f.k === 'cond' && f.cond === 'brittle' ? 'Tracked, and doubles the next damage this round' : f.cond === 'invisible' && peek(st[st.edit].cls).perks.some((p) => p.adv && p.adv.when === 'invisible') ? 'Tracked, and can give later attacks advantage' : 'Tracked only, not turned into damage'));
    const li = (...t) => h('li', {}, ...t);
    return [
      h('div', { class: 'stack' }, h('h2', {}, `How each card effect is handled: ${[...new Set(sides().map((b) => nameOf(st[b].cls)))].join(' and ')}`), h('div', { class: 'scroll' }, h('table', { id: 'handled' }, h('thead', {}, h('tr', {}, h('th', {}, 'Effect'), h('th', {}, 'Handling'))), h('tbody', {}, [...seen.values()].map((f) => h('tr', {}, h('td', {}, f.label), h('td', {}, how(f), f.note && h('div', { class: 'fine' }, f.note)))))))),
      h('div', { class: 'stack' }, h('h2', {}, 'Rules and choices'), h('ul', { style: 'margin:0;padding-left:18px' },
        li('A modifier is what the drawn cards do to one attack, before shield. A 2x counts as what it adds: +2 at Attack 2, +5 at Attack 5. A Miss is lower than any number. With several attacks or targets, the chances are per attack. ' + (first1() ? 'Poison belongs' : 'Poison and a carried +2 belong') + ' to the attack, not to the modifier.'),
        li('Best next perk scores useful damage (damage up to the hit points the enemy has left) plus ¼ of the bad draws avoided, because an enemy that survives a bad draw gets to act again. A Miss counts as a whole bad draw, a −2 as ⅔ and a −1 as ⅓: a −1 spoils about a quarter to a half of the kills a +0 would have made, and a −2 about half to four fifths (averaged over all classes, with a usual bonus of 0 to 2). The ¼ is a judgement: in worked-out fights against the monsters of all three games, also with a teammate, limited reach and tougher enemies, ½ and 1 picked worse perks, because useful damage already counts most of the harm, and ¼ and no bonus came out about equal. Treat close scores as ties. Typical attacks are the printed attack values on the class’s own cards up to your level, each counted once, leaving out card halves that are lost when played and values that are not a number. A character’s own Attack 1 counts as Attack 2, because any card can be played as a basic Attack 2, so an Attack 1 is played for its effects or with a boost. Attacks of summons count too, as printed, and so do the few attacks a card grants to an ally or a controlled enemy. Attacks on shielded enemies get +1 unless you change it, because players tend to save their boosts for those. The +1 is a judgement, not a measurement.'),
        li(`Enemies there are the monsters in the game, except bosses${game().special ? ' and five special ones whose hit points depend on the number of characters' : ''}, at the level you pick, normal and elite at ${Math.round(100 * (1 - game().elite))} to ${Math.round(100 * game().elite)} as in the scenarios, with their hit points worked down by ordinary attacks. Shields of 3 and more count as 3. The usual enemy level is half the character level, rounded up; on a harder difficulty, raise it by one or two. How often you attack with advantage or disadvantage cannot be read from the cards, so it starts at 0%.`),
        li('Rolling cards: keep drawing until a card that does not roll. Any Miss among the cards used makes the damage 0.'),
        first1() ? [li('Gloomhaven here means the first edition, with its own rules, perks, attack cards and monsters.'),
        li('Advantage and disadvantage: draw two cards, and if both roll, go on until one does not. Advantage adds the rolling cards to the other card; with no rolling card it uses the better of the two. Disadvantage ignores rolling cards and uses the worse of the two.'),
        li('Better or worse is unclear when one card has the higher number and the other an effect it lacks, such as a +1 and a +0 Stun. Then the first one drawn is used, with advantage too.'),
        li('A 2x with a rolling +1: the player may choose the order, so the +1 is added before doubling unless you change it in Full mode.')]
        : [li('Advantage and disadvantage: after the first card that does not roll, draw one more. Advantage uses the rolling cards and the better of the last two. Disadvantage uses only the worse one.'),
        li('Disadvantage, unclear cases: a card is worse only if its number is not higher and the other card has all of its effects. Otherwise the first one drawn is used. Bonuses from the board count as part of the number. "Kill the summon" counts as an unknown bonus, as in the official FAQ.'),
        li('"Most damage" looks at this attack first, and counts an added target, splash damage and a carried +2 for what they are worth. Ties go to the card with more effects.'),
        li((noBrittle() ? 'Ward stays' : 'Ward and brittle stay') + ' if shield blocks everything. Ward on 1 damage leaves 0 and is used up.'),
        gameId() === 'gh2e' && li('The second edition has its own perks, attack cards and monsters. Its attack rules are those of Frosthaven, without brittle. Two locked classes have no ability cards in the source yet, so their typical attacks are those of all the other classes.')],
        li('Damage in the charts is not capped at the remaining hit points. Dead targets are skipped in later attacks and no card is drawn for them.'),
        li(noBrittle() ? 'Poison from a card adds to later attacks in the same round, not to the attack that applied it.' : 'Poison and brittle from a card affect later attacks in the same round, not the attack that applied them.'),
        li('If the deck runs out, the discards are shuffled. Cards already drawn for the current attack stay out.'),
        li('A 2x added by a perk does not cause an end-of-round shuffle; only the 2x and Miss from the base deck do' + (gameId() === 'gh2e' ? ', and a −2 that replaces the Miss.' : '.')))),
      h('div', { class: 'stack' }, h('h2', {}, 'Source and licence'),
        h('p', {}, 'Perk data and texts: ', h('a', { href: DATA.source, rel: 'noopener' }, 'Gloomhaven Secretariat'), ` by Lurkars and contributors, version ${DATA.commit.slice(0, 10)}, embedded ${DATA.built}. Licensed under the `, h('a', { href: 'https://www.gnu.org/licenses/agpl-3.0.html', rel: 'noopener' }, 'GNU AGPL 3.0'), '. This page adapts that data and is distributed under the same licence, without any warranty. ', h('a', { href: 'https://github.com/RustyCabbage/frosthaven_modifier_deck', rel: 'noopener' }, 'Source code of this page'), '.'),
        h('p', { class: 'fine' }, 'Class symbols come from the same project, shown here without their colours.'),
        h('p', { class: 'fine' }, 'Frosthaven, Gloomhaven and all related properties, images and text are owned by Cephalofair Games. This is an unofficial fan tool.'))
    ];
  }

  /* ---------- frame ---------- */
  function applyTheme() { const r = document.documentElement; if (st.theme === 'auto') r.removeAttribute('data-theme'); else r.dataset.theme = st.theme; $('theme').textContent = { auto: 'Theme: auto', light: 'Theme: light', dark: 'Theme: dark' }[st.theme]; }
  $('theme').addEventListener('click', () => { st.theme = { auto: 'light', light: 'dark', dark: 'auto' }[st.theme] || 'auto'; applyTheme(); save(); });
  function go(v) { if (st.simple && v === 'setup') v = 'output'; document.body.dataset.view = v; document.querySelectorAll('#views button').forEach((b) => b.setAttribute('aria-current', String(b.dataset.go === v))); scrollTo(0, 0); if (v === 'output' && !st.simple && tabNow() === 'results') drawChart(); }
  $('views').addEventListener('click', (e) => { if (e.target.dataset.go) go(e.target.dataset.go); });
  let rw = 0; addEventListener('resize', () => { clearTimeout(rw); rw = setTimeout(drawChart, 80); });
  function applyMode() {
    document.body.classList.toggle('simple', st.simple);
    $('mode').replaceChildren(seg('Mode', [[true, 'Simple'], [false, 'Full']], st.simple, (v) => { st.simple = v; if (v) st.edit = 'A'; if (st.scope !== 'total') st.scope = 'total'; results = null; applyMode(); go(document.body.dataset.view); renderTabs(); changed('build'); renderPanel(); }));
    $('views').querySelector('[data-go=output]').textContent = st.simple ? 'Odds' : 'Results';
  }
  const applyGame = () => { $('title').textContent = `${game().name} modifier decks`; };
  load(); applyTheme(); applyGame(); applyMode(); go(st.simple && st.A.ticks.some(Boolean) ? 'output' : 'build'); renderTabs(); renderBuild(); renderSetup(); renderPanel(); compute();
})();
