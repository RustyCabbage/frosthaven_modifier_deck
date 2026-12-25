/* Frosthaven and Gloomhaven (first edition) attack modifier rules engine. No page code in here: it runs in the page, in a Web Worker and in Node.
 * SPDX-License-Identifier: AGPL-3.0-only
 */
(function (root) {
  'use strict';

  const ATTACKED = 1 << 30, MISSED = 1 << 29, MAX_FX = 28;

  /* ---------- random numbers (seeded) ---------- */
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- deck building ---------- */
  const BASE = [{ v: 0, n: 6 }, { v: 1, n: 5 }, { v: -1, n: 5 }, { v: 2, n: 1 }, { v: -2, n: 1 }, { x2: 1, n: 1, shuffle: 1 }, { miss: 1, n: 1, shuffle: 1 }];
  const active = (perk, ticks) => (perk.combined ? (ticks >= perk.count ? 1 : 0) : Math.min(ticks || 0, perk.count));
  const face = (c) => (c.miss ? 'Miss' : c.x2 ? '2x' : c.v < 0 ? '−' + -c.v : '+' + c.v);
  const keyOf = (c) => [face(c), c.roll ? 'r' : '', c.shuffle ? 's' : '', c.gone || '', (c.fx || []).map((f) => f.label).join('|')].join('~');

  /* extra = {bless, curse, itemMinus, scenMinus}; gone = {card key: how many are already in the discards}. Returns card types with counts. */
  function buildDeck(perks, ticks, extra, discarded) {
    extra = extra || {};
    const map = new Map(), problems = [];
    const add = (c, n, from) => {
      if (n <= 0) return;
      const k = keyOf(c);
      let t = map.get(k);
      if (!t) { t = Object.assign({}, c, { n: 0, key: k, face: face(c), from: {} }); map.set(k, t); }
      t.n += n; t.from[from] = (t.from[from] || 0) + n;
    };
    BASE.forEach((c) => add(c, c.n, 'base'));
    let noItem = false, noScenario = false;
    const adv = [];
    perks.forEach((p, i) => {
      if (!active(p, ticks[i])) return;
      if (p.noItem) noItem = true;
      if (p.noScenario) noScenario = true;
      if (p.adv) adv.push(p.adv);
    });
    /* Apply every ticked box as a whole, in any order that works: a box may need a plain card that another perk adds.
       A box whose cards are not in the deck does nothing and is reported in "problems". */
    let todo = [];
    perks.forEach((p, i) => { if (p.add || p.remove) for (let k = active(p, ticks[i]); k > 0; k--) todo.push(i); });
    for (let moved = true; moved && todo.length;) {
      moved = false;
      todo = todo.filter((i) => {
        const p = perks[i], rem = p.remove || [];
        if (!rem.every((c) => (map.get(keyOf(c)) || { n: 0 }).n >= c.n)) return true;
        rem.forEach((c) => {
          const t = map.get(keyOf(c)), b = Math.min(t.from.base || 0, c.n);
          t.n -= c.n; t.from.base = (t.from.base || 0) - b;
          if (c.n > b) t.from.perks -= c.n - b;
        });
        (p.add || []).forEach((c) => add(c, c.n, 'perks'));
        moved = true;
        return false;
      });
    }
    todo.forEach((i) => problems.push({ perk: i, cards: perks[i].remove.map((c) => face(c)) }));
    if (!noItem) add({ v: -1 }, extra.itemMinus | 0, 'items');
    if (!noScenario) add({ v: -1 }, extra.scenMinus | 0, 'scenario');
    add({ x2: 1, gone: 'bless' }, Math.min(10, extra.bless | 0), 'bless');
    add({ miss: 1, gone: 'curse' }, Math.min(10, extra.curse | 0), 'curse');
    const cards = [...map.values()].filter((t) => t.n > 0);
    /* bless and curse leave the deck when drawn, so they never sit in the discards */
    cards.forEach((t) => { t.out = t.gone ? 0 : Math.max(0, Math.min(t.n, (discarded || {})[t.key] | 0)); });
    return { cards, size: cards.reduce((s, t) => s + t.n, 0), adv, noItem, noScenario, problems };
  }

  /* Every situational input that the cards and perks of a deck need. */
  function inputsOf(deck) {
    const out = new Map();
    let extraTargets = false;
    deck.cards.forEach((c) => (c.fx || []).forEach((f) => { if (f.k === 'target') extraTargets = true; (f.inputs || []).forEach((i) => out.set(i.id, i)); }));
    deck.adv.forEach((a) => a.inputs.forEach((i) => out.set(i.id, i)));
    return { list: [...out.values()], extraTargets };
  }

  /* ---------- one prepared problem ---------- */
  /* setup = {attack, pierce, attacks, summon, order:'addFirst'|'x2First', advRule:'damage'|'effects', ctx:{}, rules:'gh1' or none (Frosthaven),
   *          targets:[T], extras:[T]},  T = {shield, hp|null, poison, ward, brittle, adv, dis, s:{}} */
  function prepare(deck, setup) {
    const types = deck.cards, ctx = setup.ctx || {};
    const T = setup.targets.concat(setup.extras || []);
    const fxKeys = [], fxIdx = new Map();
    const perCard = types.map((t) => (t.fx || []).map((f) => {
      if (!fxIdx.has(f.label)) { fxIdx.set(f.label, fxKeys.length); fxKeys.push(f.label); }
      return Object.assign({}, f, { i: fxIdx.get(f.label) });
    }));
    if (fxKeys.length > MAX_FX) throw new Error('Too many different effects in one deck');
    const get = (t, id) => { const v = (T[t].s || {})[id]; return v !== undefined ? v : ctx[id]; };
    const bonus = (f, t) => Math.floor(Math.max(0, +get(t, f.inputs[0].id) || 0) / f.per) * f.each;
    /* numeric value of each card against each target, with the board state worked in */
    const num = T.map((_, t) => types.map((c, k) => {
      let v = c.v || 0;
      perCard[k].forEach((f) => { if (f.k === 'per') v += bonus(f, t); else if (f.k === 'instead' && get(t, f.inputs[0].id)) v = f.v; });
      return v;
    }));
    const live = T.map((_, t) => perCard.map((l) => l.map((f) => (f.k === 'per' ? bonus(f, t) > 0 : f.k === 'instead' ? !!get(t, f.inputs[0].id) : true))));
    const storeType = perCard.findIndex((l) => l.some((f) => f.k === 'store'));
    const water = deck.adv.some((a) => a.when === 'water'), invis = deck.adv.some((a) => a.when === 'invisible');
    return {
      types, T, fxKeys, fx: perCard, num, live, setup, ctx, n: types.length, nMain: setup.targets.length,
      atk: +setup.attack || 0, pierce: +setup.pierce || 0, attacks: Math.max(1, setup.attacks | 0), x2First: setup.order === 'x2First',
      preferFx: setup.advRule === 'effects', ed1: setup.rules === 'gh1', summon: !!setup.summon,
      roll: types.map((t) => !!t.roll), counts: types.map((t) => t.n), out: types.map((t) => t.out || 0),
      storeType, storeN: storeType < 0 ? 0 : perCard[storeType].find((f) => f.k === 'store').n,
      stored0: storeType < 0 ? 0 : Math.min(ctx.stored | 0, types[storeType].n - (types[storeType].out || 0)),
      kills0: setup.summon ? ctx.kills | 0 : 0,
      advWater: T.map((_, t) => water && !setup.summon && !!(ctx.inWater || get(t, 'tInWater'))),
      advInvis: invis && !setup.summon, invis0: ctx.invisible ? 1 : 0,
      canAdd: T.length > setup.targets.length && perCard.some((l) => l.some((f) => f.k === 'target')),
      size: types.reduce((s, t) => s + t.n, 0)
    };
  }

  /* ---------- state of a round ---------- */
  function newState(P) {
    const n = P.T.length;
    return {
      hp: P.T.map((t) => (t.hp === null || t.hp === undefined || t.hp === '' ? Infinity : Math.max(1, +t.hp))),
      po: P.T.map((t) => (t.poison ? 1 : 0)), wa: P.T.map((t) => (t.ward ? 1 : 0)), br: P.T.map((t) => (t.brittle ? 1 : 0)),
      dmg: new Array(n + 1).fill(0), /* last slot: other enemies hit by splash damage */
      mask: new Array(n).fill(0),
      act: P.stored0, kills: P.kills0, invis: P.invis0,
      atk: 0, queue: [], used: 0 /* bit per extra target already attacked in this attack */
    };
  }
  function copyState(S) {
    return { hp: S.hp.slice(), po: S.po.slice(), wa: S.wa.slice(), br: S.br.slice(), dmg: S.dmg.slice(), mask: S.mask.slice(),
      act: S.act, kills: S.kills, invis: S.invis, atk: S.atk, queue: S.queue.slice(), used: S.used };
  }
  const alive = (S, t) => S.hp[t] > 0;

  /* Shielded damage meets ward and brittle. */
  function afterWard(S, t, d) { if (d <= 0) return 0; if (S.wa[t] && S.br[t]) return d; if (S.wa[t]) return d >> 1; if (S.br[t]) return d * 2; return d; }
  function suffer(S, t, d) {
    if (d <= 0) return 0;
    const out = afterWard(S, t, d);
    S.wa[t] = 0; S.br[t] = 0;
    S.hp[t] -= out; S.dmg[t] += out;
    return out;
  }

  /* Attack after the modifier cards, before shield. null = Miss. Leaves the total pierce in cardPierce. */
  let cardPierce = 0;
  const attackBase = (P, S, t, stored) => P.atk + S.po[t] + stored * P.storeN;
  function modified(P, S, t, cards, stored) {
    let add = 0, mul = 1, pierce = P.pierce, kills = S.kills;
    for (let i = 0; i < cards.length; i++) {
      const k = cards[i], c = P.types[k];
      if (c.miss) return null;
      if (c.x2) mul *= 2;
      let v = P.num[t][k];
      const fx = P.fx[k];
      for (let j = 0; j < fx.length; j++) {
        if (fx[j].k === 'pierce') pierce += fx[j].n;
        else if (fx[j].k === 'kill' && kills > 0) { v = fx[j].v; kills--; }
      }
      add += v;
    }
    cardPierce = pierce;
    const a = attackBase(P, S, t, stored);
    return P.x2First ? a * mul + add : (a + add) * mul;
  }
  /* Damage of a set of cards, before ward and brittle. */
  function rawDamage(P, S, t, cards, stored) {
    const total = modified(P, S, t, cards, stored), pierce = cardPierce;
    return total === null ? 0 : Math.max(0, total - Math.max(0, (+P.T[t].shield || 0) - pierce));
  }

  /* ---------- advantage and disadvantage ---------- */
  function mode(P, S, t) {
    const T = P.T[t];
    const adv = !!T.adv || P.advWater[t] || (P.advInvis && !!S.invis), dis = !!T.dis;
    return adv === dis ? 0 : adv ? 1 : -1;
  }
  const nextExtra = (P, S) => { for (let t = P.nMain; t < P.T.length; t++) if (alive(S, t) && !(S.used & (1 << (t - P.nMain)))) return t; return -1; };

  /* What a card is worth for "most damage": this attack, plus damage it sets up elsewhere. */
  function score(P, S, t, rolled, k, stored, later) {
    let s = afterWard(S, t, rawDamage(P, S, t, rolled.concat(k), stored));
    P.fx[k].forEach((f) => {
      if (f.k === 'target') { const x = nextExtra(P, S); if (x >= 0) s += Math.max(0, P.atk + S.po[x] - Math.max(0, (+P.T[x].shield || 0) - P.pierce)); }
      else if (f.k === 'splash') s += 1 + (+(P.T[t].s || {}).others || 0) + (P.ctx.targetsAdj ? P.T.filter((_, x) => x !== t && x < P.nMain && alive(S, x)).length : 0);
      else if (f.k === 'moved' && P.ctx.forced) s += 1;
      else if (f.k === 'store' && later) s += f.n;
    });
    return s;
  }
  const isEffect = (f) => f.k !== 'per' && f.k !== 'instead'; /* those two are numbers, already counted */
  function better(P, S, t, rolled, a, b, stored, later) {
    if (a === b) return a;
    const fa = P.fx[a].filter(isEffect).length, fb = P.fx[b].filter(isEffect).length;
    if (P.preferFx && (fa > 0) !== (fb > 0)) return fa > 0 ? a : b;
    const sa = score(P, S, t, rolled, a, stored, later), sb = score(P, S, t, rolled, b, stored, later);
    if (sa !== sb) return sa > sb ? a : b;
    if (fa !== fb) return fa > fb ? a : b;
    const va = cardValue(P, S, t, a, stored), vb = cardValue(P, S, t, b, stored);
    return vb > va ? b : a;
  }
  function cardValue(P, S, t, k, stored) {
    const c = P.types[k];
    return c.miss ? -Infinity : (c.x2 ? P.atk + S.po[t] + stored * P.storeN : 0) + P.num[t][k];
  }
  /* true when a is no better than b in any way: lower or equal number, and every effect of a is also on b */
  function noBetter(P, S, t, a, b, stored) {
    if (cardValue(P, S, t, a, stored) > cardValue(P, S, t, b, stored)) return false;
    const have = P.fx[b].filter(isEffect).map((f) => f.i);
    return P.fx[a].filter(isEffect).every((f) => { const j = have.indexOf(f.i); if (j < 0) return false; have.splice(j, 1); return true; });
  }
  function worse(P, S, t, first, second, stored) {
    if (noBetter(P, S, t, first, second, stored)) return first;
    return noBetter(P, S, t, second, first, stored) ? second : first; /* unclear: the first one drawn */
  }
  /* Gloomhaven, first edition: when it is unclear which card is better, the first one drawn counts. */
  function best1(P, S, t, first, second, stored) {
    if (noBetter(P, S, t, second, first, stored)) return first;
    return noBetter(P, S, t, first, second, stored) ? second : first;
  }
  /* draw = {rolled:[types], last:[0..2 types]} -> the cards that count */
  function usedCards(P, S, t, m, draw, stored, later) {
    const l = draw.last;
    if (m === 0 || l.length === 0) return draw.rolled.concat(l);
    if (l.length === 1) return m > 0 ? draw.rolled.concat(l) : l.slice();
    return m > 0 ? draw.rolled.concat(P.ed1 ? best1(P, S, t, l[0], l[1], stored) : better(P, S, t, draw.rolled, l[0], l[1], stored, later)) : [worse(P, S, t, l[0], l[1], stored)];
  }

  /* ---------- one attack on one target ---------- */
  /* Changes S. landed(target, fxIndex) is called for every effect that takes hold. Returns what happened. */
  function resolve(P, S, t, m, draw, landed) {
    const stored = S.act; S.act = 0;
    const later = S.queue.length > 0 || S.atk + 1 < P.attacks;
    const cards = usedCards(P, S, t, m, draw, stored, later);
    const miss = cards.some((k) => P.types[k].miss);
    const wardLeft = S.wa[t], brittleLeft = S.br[t], po = S.po[t];
    /* what the draw did to the attack: a 2x counts as what it adds here */
    const total = modified(P, S, t, cards, stored), mod = total === null ? null : total - attackBase(P, S, t, stored);
    const raw = rawDamage(P, S, t, cards, stored);
    const dealt = suffer(S, t, raw);
    S.mask[t] |= ATTACKED | (miss ? MISSED : 0);
    let targets = 0, stash = 0;
    const land = (f) => { S.mask[t] |= 1 << f.i; landed(t, f.i); };
    const late = [];
    for (let c = 0; c < cards.length; c++) {
      const k = cards[c], fx = P.fx[k];
      for (let j = 0; j < fx.length; j++) {
        const f = fx[j];
        switch (f.k) {
          case 'cond': late.push(f); break;
          case 'push': if (alive(S, t)) land(f); break;
          case 'per': case 'instead': if (P.live[t][k][j]) land(f); break;
          case 'kill': if (S.kills > 0) { S.kills--; land(f); } break;
          case 'store': stash++; land(f); break;
          case 'target': targets += f.n; break;
          case 'moved': if (P.ctx.forced && alive(S, t)) { suffer(S, t, f.n); land(f); } break;
          case 'splash':
            land(f);
            if (alive(S, t)) suffer(S, t, f.n);
            S.dmg[P.T.length] += f.n * (+(P.T[t].s || {}).others || 0);
            if (P.ctx.targetsAdj) for (let x = 0; x < P.nMain; x++) if (x !== t && alive(S, x)) suffer(S, x, f.n);
            break;
          case 'track': if (f.cond === 'invisible' && f.who === 'self' && !P.summon) S.invis = 1; land(f); break;
          default: land(f); /* pierce */
        }
      }
    }
    /* conditions come last and only stick to a living target */
    for (const f of late) if (alive(S, t)) { if (f.cond === 'poison') S.po[t] = 1; if (f.cond === 'brittle') S.br[t] = 1; land(f); }
    let added = 0;
    for (; targets > 0; targets--) {
      const x = nextExtra(P, S);
      if (x < 0) break;
      S.used |= 1 << (x - P.nMain); S.queue.push(x); added++;
      for (const k of cards) { const f = P.fx[k].find((e) => e.k === 'target'); if (f) { land(f); break; } }
    }
    S.act += stash;
    return { cards, stored, miss, mod, x2: cards.some((k) => P.types[k].x2), raw, dealt, total: S.dmg[t], killed: !alive(S, t), added, stash, poisoned: po, ward: wardLeft, brittle: brittleLeft };
  }

  /* Next target of the round, or -1 when the round is over. Dead targets are skipped without drawing. */
  function nextTarget(P, S) {
    for (;;) {
      while (S.queue.length) { const t = S.queue.shift(); if (alive(S, t)) return t; }
      S.atk++;
      if (S.atk >= P.attacks) return -1;
      startAttack(P, S);
    }
  }
  function startAttack(P, S) { S.used = 0; S.queue = []; for (let t = 0; t < P.nMain; t++) S.queue.push(t); }
  function begin(P, S) { S.atk = 0; startAttack(P, S); return nextTarget(P, S); }

  /* ---------- a real deck: used by the simulation and by manual mode ---------- */
  class Deck {
    constructor(P, random) { this.P = P; this.random = random; this.reset(); }
    reset() {
      this.pile = []; this.disc = []; this.play = []; this.shuffles = 0;
      this.P.counts.forEach((n, k) => {
        for (let i = this.P.out[k] + (k === this.P.storeType ? this.P.stored0 : 0); i < n; i++) this.pile.push(k);
        for (let i = 0; i < this.P.out[k]; i++) this.disc.push(k);
      });
      this.shuffle(this.pile);
    }
    shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = (this.random() * (i + 1)) | 0; const x = a[i]; a[i] = a[j]; a[j] = x; } }
    take() {
      if (!this.pile.length) {
        if (!this.disc.length) return -1;
        this.pile = this.disc; this.disc = []; this.shuffle(this.pile); this.shuffles++;
      }
      const k = this.pile.pop();
      this.play.push(k);
      return k;
    }
    draw(m) {
      const rolled = [], last = [];
      let k;
      if (this.P.ed1 && m !== 0) { /* two cards, and on until one does not roll */
        for (let i = 0; (i < 2 || !last.length) && (k = this.take()) >= 0; i++) (this.P.roll[k] ? rolled : last).push(k);
        return { rolled, last };
      }
      while ((k = this.take()) >= 0) { if (this.P.roll[k]) rolled.push(k); else { last.push(k); break; } }
      if (m !== 0 && last.length) { k = this.take(); if (k >= 0) last.push(k); }
      return { rolled, last };
    }
    /* cards in play go to the discards; bless and curse leave; stored cards stay in the active area */
    finish(stash) {
      for (const k of this.play) { if (this.P.types[k].gone) continue; if (stash > 0 && k === this.P.storeType) { stash--; continue; } this.disc.push(k); }
      this.play = [];
    }
    releaseStored(n) { for (; n > 0; n--) this.disc.push(this.P.storeType); }
    endRound() {
      if (!this.disc.some((k) => this.P.types[k].shuffle)) return false;
      this.pile = this.pile.concat(this.disc); this.disc = []; this.shuffle(this.pile); this.shuffles++;
      return true;
    }
  }
  function playAttack(P, S, deck, t, landed, fixedMode) {
    const m = fixedMode === undefined ? mode(P, S, t) : fixedMode;
    deck.releaseStored(S.act);
    const draw = deck.draw(m);
    const r = resolve(P, S, t, m, draw, landed);
    deck.finish(r.stash);
    r.draw = draw; r.mode = m;
    return r;
  }

  /* ---------- collecting results ---------- */
  function collector(P) {
    const n = P.T.length, F = P.fxKeys.length;
    const mk = () => ({ dist: [], fxAvg: new Float64Array(F), fxAny: new Float64Array(F), miss: 0, kill: 0, reached: 0, mods: new Map(), attacks: 0 });
    const per = P.T.map(mk), tot = mk();
    const bump = (o, d, p) => { while (o.dist.length <= d) o.dist.push(0); o.dist[d] += p; };
    let killAll = 0, splash = 0, mass = 0;
    return {
      landed: (p) => (t, i) => { per[t].fxAvg[i] += p; tot.fxAvg[i] += p; },
      /* one attack: what the modifier came to. Shares are per attack, not per round. */
      attack(t, r, p) {
        for (const o of [per[t], tot]) {
          let e = o.mods.get(r.mod);
          if (!e) o.mods.set(r.mod, (e = { v: r.mod, p: 0, x2: 0 }));
          e.p += p; if (r.x2) e.x2 += p;
          o.attacks += p;
        }
      },
      land(t, i, p) { per[t].fxAvg[i] += p; tot.fxAvg[i] += p; },
      done(S, p) {
        let sum = S.dmg[n], any = 0, dead = 0;
        for (let t = 0; t < n; t++) {
          const o = per[t], mk1 = S.mask[t];
          sum += S.dmg[t]; any |= mk1;
          bump(o, S.dmg[t], p);
          if (mk1 & ATTACKED) o.reached += p;
          if (mk1 & MISSED) o.miss += p;
          if (!alive(S, t)) { o.kill += p; if (t < P.nMain) dead++; }
          for (let i = 0; i < F; i++) if (mk1 & (1 << i)) o.fxAny[i] += p;
        }
        bump(tot, sum, p); splash += S.dmg[n] * p; mass += p;
        if (any & MISSED) tot.miss += p;
        if (dead) tot.kill += p;
        if (dead === P.nMain) killAll += p;
        for (let i = 0; i < F; i++) if (any & (1 << i)) tot.fxAny[i] += p;
      },
      result(info) {
        const fin = (o) => {
          let m = 0, q = 0;
          for (let d = 0; d < o.dist.length; d++) { m += d * o.dist[d]; q += d * d * o.dist[d]; }
          const sd = Math.sqrt(Math.max(0, q - m * m));
          return { dist: o.dist, mean: m, sd, moe: info.n ? 1.96 * sd / Math.sqrt(info.n) : 0, miss: o.miss, kill: o.kill, reached: o.reached, attacks: o.attacks,
            mods: [...o.mods.values()].map((e) => ({ v: e.v, p: e.p / o.attacks, x2: e.x2 / o.attacks })).sort((a, b) => (a.v === null ? -Infinity : a.v) - (b.v === null ? -Infinity : b.v)),
            fx: P.fxKeys.map((label, i) => ({ label, avg: o.fxAvg[i], any: o.fxAny[i] })) };
        };
        return Object.assign({ targets: per.map(fin), total: fin(tot), killAll, splash, mass, nMain: P.nMain, size: P.size }, info);
      }
    };
  }

  /* ---------- exact probabilities ---------- */
  /* All ways one attack can draw, merged by which cards were drawn (order only matters for the last two). */
  function leaves(P, deck, disc, m) {
    if (P.ed1 && m !== 0) return leaves1(P, deck, disc);
    const out = [];
    let layer = new Map([['', { deck, disc, rolled: [], p: 1 }]]);
    const refill = (s) => (sum(s.deck) ? s : sum(s.disc) ? { deck: s.disc, disc: new Array(P.n).fill(0), rolled: s.rolled, p: s.p } : null);
    while (layer.size) {
      const next = new Map();
      for (const s0 of layer.values()) {
        const s = refill(s0);
        if (!s) { out.push({ p: s0.p, deck: s0.deck, disc: s0.disc, rolled: s0.rolled, last: [] }); continue; }
        const N = sum(s.deck);
        for (let k = 0; k < P.n; k++) {
          const c = s.deck[k];
          if (!c) continue;
          const d = s.deck.slice(); d[k]--;
          const p = s.p * c / N;
          if (P.roll[k]) {
            const rolled = s.rolled.concat(k).sort((a, b) => a - b), key = rolled.join() + '/' + (s.disc === disc ? 0 : 1);
            const e = next.get(key);
            if (e) e.p += p; else next.set(key, { deck: d, disc: s.disc, rolled, p });
          } else if (m === 0) out.push({ p, deck: d, disc: s.disc, rolled: s.rolled, last: [k] });
          else {
            const r = refill({ deck: d, disc: s.disc, rolled: s.rolled, p });
            if (!r) { out.push({ p, deck: d, disc: s.disc, rolled: s.rolled, last: [k] }); continue; }
            const M = sum(r.deck);
            for (let j = 0; j < P.n; j++) if (r.deck[j]) {
              const e = r.deck.slice(); e[j]--;
              out.push({ p: p * r.deck[j] / M, deck: e, disc: r.disc, rolled: s.rolled, last: [k, j] });
            }
          }
        }
      }
      layer = next;
    }
    return out;
  }
  /* The same for advantage and disadvantage in the first edition: two cards, and on until one does not roll. */
  function leaves1(P, deck, disc) {
    const out = [], zero = new Array(P.n).fill(0);
    let layer = new Map([['', { deck, disc, rolled: [], last: [], p: 1 }]]);
    for (let i = 0; layer.size; i++) {
      const next = new Map();
      for (const s of layer.values()) {
        if (i >= 2 && s.last.length) { out.push(s); continue; }
        let d0 = s.deck, x0 = s.disc, N = sum(d0);
        if (!N) { d0 = x0; x0 = zero; N = sum(d0); if (!N) { out.push(s); continue; } }
        for (let k = 0; k < P.n; k++) if (d0[k]) {
          const d = d0.slice(), rolled = P.roll[k] ? s.rolled.concat(k).sort((a, b) => a - b) : s.rolled, last = P.roll[k] ? s.last : s.last.concat(k), p = s.p * d0[k] / N;
          d[k]--;
          const key = rolled.join() + '/' + last.join() + '/' + (x0 === disc ? 0 : 1), e = next.get(key);
          if (e) e.p += p; else next.set(key, { deck: d, disc: x0, rolled, last, p });
        }
      }
      layer = next;
    }
    return out;
  }
  function sum(a) { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s; }

  /* Disadvantage throws the rolling cards away, so draws that end in the same two cards are the same result. */
  function mergeDiscarded(L) {
    const map = new Map();
    for (const l of L) {
      const key = l.last.length ? l.last.join() : 'r' + l.rolled.join();
      const e = map.get(key);
      if (e) e.p += l.p; else map.set(key, l.last.length ? { p: l.p, deck: l.deck, disc: l.disc, rolled: [], last: l.last } : Object.assign({}, l));
    }
    return [...map.values()];
  }

  /* Returns null when the tree is larger than the budget (number of resolved attacks). */
  function exact(P, budget) {
    const col = collector(P);
    const deck0 = P.counts.map((n, k) => n - P.out[k]);
    if (P.storeType >= 0) deck0[P.storeType] -= P.stored0;
    const S0 = newState(P), t0 = begin(P, S0);
    let layer = new Map([['', { S: S0, t: t0, deck: deck0, disc: P.out.slice(), p: 1 }]]);
    let work = 0;
    while (layer.size) {
      const next = new Map();
      const memo = new Map();
      let planned = false;
      for (const node of layer.values()) {
        const m = mode(P, node.S, node.t);
        let disc = node.disc;
        if (node.S.act) { disc = disc.slice(); disc[P.storeType] += node.S.act; }
        /* Last draw of the round: what is left in the deck no longer matters. */
        const final = !node.S.queue.length && node.S.atk + 1 >= P.attacks && !P.canAdd;
        const lk = (final ? 'f' : '') + m + '/' + node.deck.join() + '/' + disc.join();
        let L = memo.get(lk);
        if (!L) { L = leaves(P, node.deck, disc, m); if (final && m < 0) L = mergeDiscarded(L); memo.set(lk, L); }
        if (!planned) { planned = true; if (work + layer.size * L.length > budget) return null; }
        work += L.length;
        if (work > budget) return null;
        for (const lf of L) {
          const p = node.p * lf.p, S = copyState(node.S);
          const r = resolve(P, S, node.t, m, lf, (t, i) => col.land(t, i, p));
          col.attack(node.t, r, p);
          const t = nextTarget(P, S);
          if (t < 0) { col.done(S, p); continue; }
          const dd = lf.disc.slice();
          let stash = r.stash;
          const put = (k) => { if (P.types[k].gone) return; if (stash > 0 && k === P.storeType) { stash--; return; } dd[k]++; };
          lf.rolled.forEach(put); lf.last.forEach(put);
          const key = [lf.deck, dd, S.hp, S.po, S.wa, S.br, S.dmg, S.mask, S.queue, [S.act, S.kills, S.invis, S.atk, S.used, t]].join(';');
          const e = next.get(key);
          if (e) e.p += p; else next.set(key, { S, t, deck: lf.deck, disc: dd, p });
        }
      }
      layer = next;
    }
    return col.result({ method: 'exact', n: 0, work });
  }

  /* ---------- simulation ---------- */
  function simulate(P, n, seed, progress) {
    const col = collector(P), random = rng(seed === undefined ? 12345 : seed), deck = new Deck(P, random);
    const p = 1 / n, land = col.landed(p);
    for (let i = 0; i < n; i++) {
      deck.reset();
      const S = newState(P);
      for (let t = begin(P, S); t >= 0; t = nextTarget(P, S)) col.attack(t, playAttack(P, S, deck, t, land), p);
      col.done(S, p);
      if (progress && i % 20000 === 19999) progress((i + 1) / n);
    }
    return col.result({ method: 'sim', n, seed: seed === undefined ? 12345 : seed });
  }

  /* Exact when it is fast enough, otherwise a seeded simulation of at least 100,000 rounds. */
  function evaluate(deck, setup, opts) {
    opts = opts || {};
    const P = prepare(deck, setup);
    if (opts.method !== 'sim') {
      const r = exact(P, opts.budget || 400000);
      if (r) return r;
    }
    return simulate(P, Math.max(100000, opts.n || 200000), opts.seed, opts.progress);
  }

  /* how bad the draws are on average: a Miss counts 1, a -2 two thirds, a -1 one third. Middle values: over all
   * classes' printed attacks and real monster hit points, a -1 spoils 27 to 48% of the kills a +0 would make and a -2
   * 53 to 81%, the more the smaller the attacks. */
  const badness = (mods) => mods.reduce((s, m) => s + m.p * (m.v === null ? 1 : Math.min(1, Math.max(0, -m.v / 3))), 0);
  /* Chance that one attack's modifier is at least v. A Miss is below everything. */
  const modAtLeast = (mods, v) => mods.reduce((s, m) => s + (m.v !== null && m.v >= v ? m.p : 0), 0);

  /* ---------- best next perk ---------- */
  const effectLabels = (p) => [...new Set((p.add || []).flatMap((c) => (c.fx || []).map((f) => f.label)))];
  function nextPerks(perks, ticks) {
    const out = [];
    perks.forEach((p, i) => {
      const have = Math.min(ticks[i] || 0, p.count);
      if (have >= p.count) return;
      const boxes = p.combined ? p.count - have : 1, t = ticks.slice();
      t[i] = have + boxes;
      out.push({ i, boxes, ticks: t, effects: effectLabels(p), deck: !!(p.add || p.remove), adv: !!p.adv });
    });
    return out;
  }
  /* Damage that is not overkill. With hit points given it stops there. Without, left[h] is the share of
     attacks that land on an enemy with h hit points left (any scale). */
  function useful(result, setup, left) {
    const size = left.reduce((a, b) => a + b, 0), hp = setup.targets.concat(setup.extras || []).map((t) => t.hp);
    let mean = 0, moe = 0;
    result.targets.forEach((o, t) => {
      const worth = (d) => (hp[t] > 0 ? Math.min(d, hp[t]) : left.reduce((s, w, h) => s + w * Math.min(d, h), 0) / size);
      let m = 0, q = 0;
      o.dist.forEach((p, d) => { const w = worth(d); m += p * w; q += p * w * w; });
      mean += m;
      if (result.n) moe += 1.96 * Math.sqrt(Math.max(0, q - m * m) / result.n);
    });
    return { mean, moe };
  }
  /* The attacks of ordinary play as weighted cases: every attack value in the list, with and without
     advantage, against every shield value. play = {values, bonus, adv, dis (shares), left[shield][hp], ctx, s} */
  function typical(play) {
    const count = new Map(), out = [], all = play.left.flat().reduce((a, b) => a + b, 0);
    play.values.forEach((v) => { const a = Math.max(0, v + (play.bonus || 0)); count.set(a, (count.get(a) || 0) + 1 / play.values.length); });
    for (const [base, wa] of count) for (const [adv, dis, wm] of [[false, false, 1 - play.adv - play.dis], [true, false, play.adv], [false, true, play.dis]]) play.left.forEach((left, shield) => {
      const w = wa * wm * left.reduce((a, b) => a + b, 0) / all, attack = base + (shield ? play.shieldBonus || 0 : 0); /* players save boosts for shielded enemies */
      if (w > 1e-9) out.push({ w, left, setup: { attack, pierce: 0, attacks: 1, summon: false, order: 'addFirst', advRule: 'damage', rules: play.rules, ctx: play.ctx || {}, extras: [],
        targets: [{ shield, hp: null, poison: false, ward: false, brittle: false, adv, dis, s: play.s || {} }] } });
    });
    return out;
  }
  /* Weighted average of a deck over cases [{w, setup, left}]. */
  function combine(deck, cases, opts) {
    const mods = new Map(), any = {}, r = { mean: 0, moe: 0, useful: 0, usefulMoe: 0, attacks: 0, method: 'exact' };
    for (const { w, setup, left } of cases) {
      const e = evaluate(deck, setup, opts), u = useful(e, setup, left);
      r.mean += w * e.total.mean; r.moe += w * e.total.moe; r.useful += w * u.mean; r.attacks += w * e.total.attacks; r.usefulMoe += w * u.moe;
      if (e.method === 'sim') r.method = 'sim';
      e.total.mods.forEach((m) => { const o = mods.get(m.v) || { v: m.v, p: 0, x2: 0 }; o.p += w * m.p; o.x2 += w * m.x2; mods.set(m.v, o); });
      e.total.fx.forEach((f) => { any[f.label] = (any[f.label] || 0) + w * f.any; });
    }
    r.mods = [...mods.values()].sort((a, b) => (a.v === null ? -1 : b.v === null ? 1 : a.v - b.v)); r.any = any;
    return r;
  }
  /* What bad draws cost on top of the lost damage: an enemy that survives gets to act again. A quarter of a damage for a
   * Miss, less for a -2 and a -1. Worked-out fights against real monsters (reports/math-audit-2026-12-25) showed that costs
   * of 1/2 and 1 pick worse perks, because useful damage already counts most of the harm; 1/4 and none came out about equal.
   * badness is per attack and useful damage per round, so the cost is taken for every attack of the round. */
  const BAD_COST = 0.25;
  const perkScore = (rank, o) => o.useful + BAD_COST * rank.attacks * (badness(rank.mods) - badness(o.mods));
  function rankPerks(perks, ticks, extra, cases, opts, step) {
    const now = buildDeck(perks, ticks, extra), base = combine(now, cases, opts), list = nextPerks(perks, ticks);
    const plain = (d) => JSON.stringify([d.cards.map((c) => [c.key, c.n]), d.adv]), same = plain(now);
    list.forEach((o, k) => {
      const d = buildDeck(perks, o.ticks, extra), unchanged = plain(d) === same, r = unchanged ? base : combine(d, cases, opts);
      o.blocked = d.problems.some((q) => q.perk === o.i);
      o.gain = r.mean - base.mean; o.moe = unchanged ? 0 : Math.hypot(r.moe, base.moe);
      o.useful = r.useful - base.useful; o.usefulMoe = unchanged ? 0 : Math.hypot(r.usefulMoe, base.usefulMoe);
      o.mods = r.mods; o.method = r.method;
      o.chances = o.effects.map((label) => ({ label, was: base.any[label] || 0, now: label in r.any ? r.any[label] : null }));
      if (step) step((k + 1) / list.length);
    });
    list.sort((a, b) => b.useful / b.boxes - a.useful / a.boxes || (b.deck - a.deck) || a.i - b.i);
    return { base: base.mean, useful: base.useful, attacks: base.attacks, mods: base.mods, method: base.method, list };
  }

  const API = { rng, buildDeck, inputsOf, prepare, newState, copyState, begin, nextTarget, resolve, Deck, playAttack, mode, exact, simulate, evaluate, useful, typical, combine, perkScore, rankPerks, nextPerks, active, face, alive, usedCards, badness, modAtLeast };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.FHEngine = API;
})(typeof self !== 'undefined' ? self : globalThis);
