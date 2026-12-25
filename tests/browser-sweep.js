/* Paste into the console of the open page (or run it with a browser tool). It clicks through every feature with every class,
 * then puts your saved data back. Returns a list of checks. Locked classes are only called by their symbol.  SPDX-License-Identifier: AGPL-3.0-only */
(async () => {
  const KEY = 'fh-modifier-sim-v1', backup = localStorage.getItem(KEY), out = [], errs = [];
  const $ = (i) => document.getElementById(i), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const ok = (n, g, x) => out.push(`${g ? 'PASS' : 'FAIL'}  ${n}${x === undefined ? '' : ' -> ' + x}`);
  addEventListener('error', (e) => errs.push(e.message)); addEventListener('unhandledrejection', (e) => errs.push(String(e.reason)));
  const ce = console.error; console.error = (...a) => { errs.push(a.join(' ')); ce(...a); };
  const set = (id, v) => { const e = $(id); if (!e) throw new Error('no control ' + id); if (e.type === 'checkbox') { if (e.checked !== v) e.click(); return; } if (e.tagName === 'SELECT') e.selectedIndex = v; else e.value = v; for (const t of ['input', 'change']) e.dispatchEvent(new Event(t, { bubbles: true })); };
  const click = (id) => { const e = $(id); if (!e) throw new Error('no button ' + id); e.click(); };
  const tab = (t) => click('tab-' + t);
  const settle = async (t = 9000) => { await wait(170); for (let i = 0; i < t / 40 && ($('panel').classList.contains('busy') || /Calculating/.test($('panel').textContent + $('summary').textContent) || $('rankbar')); i++) await wait(40); };
  const bad = () => /undefined|NaN|\[object|null/.test(document.body.innerText);
  const DATA = JSON.parse($('fh-data').textContent), D = DATA.games.fh, all34 = Object.values(DATA.games).flatMap((g) => g.locked), nG = D.locked.length, nS = nG + DATA.games.gh.locked.length, locked = all34.map((b) => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b.blob), (c) => c.charCodeAt(0)))));
  const names = locked.flatMap((c) => [c.name, c.color]), page = () => $('build').outerHTML + $('setup').outerHTML + $('output').outerHTML + $('dialog').outerHTML + $('summary').outerHTML;
  const leak = (skip = []) => names.filter((n) => !skip.includes(n) && page().toLowerCase().includes(String(n).toLowerCase())).length;
  try {
    const revealed = JSON.parse(backup || '{}').revealed || [];
    if (revealed.length) ok('Run this with all classes locked', false);
    const mode = (n) => $('mode').querySelectorAll('button')[n].click(), picked = () => $('hero').textContent;
    /* ---- simple mode ---- */
    mode(0); await settle(); tab('results'); await settle(); set('cls', 0); click('none'); await settle(); if ($('reshuffle')) click('reshuffle'); for (const k of ['bless', 'curse']) while (!$(k + '-less').disabled) click(k + '-less');
    const segs = () => [...$('setup').querySelectorAll('.seg button')]; segs()[1].click(); set('s-attack', 2); await settle(); if ($('mod-1').getAttribute('aria-pressed') !== 'true') click('mod-1');
    ok('Simple: Attack 2, −1 or higher is 90.0%', picked() === '90.0%', picked()); ok('Simple shows few controls', $('setup').querySelectorAll('input,select').length === 1 && $('tabs').children.length === 2, `${$('setup').querySelectorAll('input,select').length} field, ${$('tabs').children.length} tabs`);
    click('mod1'); ok('Simple: +1 or higher is 35.0%', picked() === '35.0%', picked()); set('modat', [...$('modat').options].findIndex((o) => o.textContent === '−1')); ok('Simple: the picker does the same as tapping a row', picked() === '90.0%');
    segs()[2].click(); await settle(); ok('Simple: advantage gives 99.5%', picked() === '99.5%', picked()); segs()[0].click(); await settle(); ok('Simple: disadvantage gives 80.5%', picked() === '80.5%', picked()); segs()[1].click();
    const tap = async (text) => { [...$('deckcards').querySelectorAll('button')].find((b) => b.textContent.trim().endsWith(text)).click(); await settle(); };
    for (let i = 0; i < 6; i++) await tap('+0'); await tap('Miss'); ok('Simple: tapping six +0 and the Miss leaves 13 cards, 92.3%', /13 of 20 cards left/.test($('deckhead').textContent) && picked() === '92.3%', $('deckhead').textContent + ', ' + picked()); ok('... and says to shuffle at the end of the round', /shuffle at the end/.test($('deckview').textContent));
    $('disccards').querySelector('button').click(); await settle(); ok('Tapping a discard puts it back', /14 of 20/.test($('deckhead').textContent)); click('reshuffle'); await settle(); ok('Shuffle clears the discards', !$('disccards') && picked() === '90.0%');
    click('curse-more'); await settle(); ok('Simple: a curse is added: 18 of 21', picked() === '85.7%', picked()); await tap('curse'); ok('Tapping a drawn curse removes it', $('curse-n').textContent === '0' && picked() === '90.0%');
    click('atk-more'); await settle(); ok('Simple: attack buttons', $('s-attack').value === '3' && $('mod3') !== null); $('p1-1').click(); await settle(); ok('Simple: a card asks only for what it needs', $('q-allies') !== null); set('q-allies', 2); await settle(); ok('... and counts it', $('mod3') !== null && !bad()); click('none');
    ok('Locked classes go by symbol', [...$('cls').options].filter((o) => o.value[0] === 'L').map((o) => o.textContent).join() === D.locked.map((l) => l.term).sort().join() && $('build').querySelector('.icon') !== null);
    tab('next'); await settle(20000); click('sort-score'); ok('Simple: best next perk works', $('rank').tBodies[0].rows.length > 5);
    { const all = $('rank').tBodies[0].rows.length, col = (i) => [...$('rank').tBodies[0].rows].map((r) => parseFloat(r.cells[i].textContent.replace('−', '-'))), down = (a) => a.every((x, i) => !i || a[i - 1] >= x), u0 = col(2).join();
      ok('Sorted by score', down(col(2)) && $('sort-score').getAttribute('aria-pressed') === 'true'); click('sort-useful'); ok('Sorts by useful damage', down(col(3))); click('sort-average'); ok('Sorts by average', down(col(4))); click('sort-bad'); ok('Sorts by bad draws', down(col(5).map((x) => -x))); click('sort-score');
      ok('The attack bar is hidden for typical attacks', getComputedStyle($('setup')).display === 'none');
      ok('Perks with an effect come before perks that do nothing', (() => { const t = [...$('rank').tBodies[0].rows].map((r) => r.textContent), a = t.findIndex((x) => /No effect on the deck/.test(x)); return a > 0 && t.slice(a).every((x) => !/Chance per/.test(x) || /−0\.\d*[1-9]/.test(x)); })()); ok('Take buttons are on screen', innerWidth > 700 || (() => { $('views').querySelector('[data-go=output]').click(); const q = $('rank').querySelector('td button').getBoundingClientRect(); return q.width > 0 && q.right <= innerWidth; })()); ok('Effects show their chance', /Chance per attack: .*%/.test($('rank').textContent)); ok('Says what an ally perk was counted with', /Counted with Allies adjacent to the target/.test($('rank').textContent)); $('nextfx').click(); ok('Effect filter', $('rank').tBodies[0].rows.length < all && [...$('rank').tBodies[0].rows].every((r) => /Chance per/.test(r.textContent))); $('nextfx').click();
      const wait2 = async () => { await new Promise((r) => setTimeout(r, 400)); await settle(20000); }, pick = (id, v) => { const e = $(id); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); };
      const differs = async (what, on, off) => { on(); await wait2(); const x = col(2).join(); off(); await wait2(); ok(`${what} changes the scores, and back`, x !== u0 && col(2).join() === u0 && !bad()); };
      await differs('Character level', () => pick('n-lvl', '9'), () => pick('n-lvl', '1')); await differs('Enemy level', () => pick('n-enemy', '7'), () => pick('n-enemy', ''));
      ok('Simple: no advantage or disadvantage share to fill in', !$('n-adv') && !$('n-dis')); ok('Boost against shielded enemies starts at 1 and is in view', $('n-shield').value === '1' && !$('n-shield').closest('details')); await differs('Boost against shielded enemies', () => set('n-shield', 3), () => set('n-shield', 1)); await differs('Bonus on every attack', () => set('n-bonus', 2), () => set('n-bonus', 0)); ok('Score is useful damage plus a quarter of the weighted bad draws avoided', [...$('rank').tBodies[0].rows].every((r) => { const v = (i) => parseFloat(r.cells[i].textContent.replace('−', '-')); return Math.abs(v(2) - (v(3) - 0.25 * v(5) / 100)) < 0.0016; })); await differs('Allies for a perk not taken yet', () => set('n-allies', 4), () => set('n-allies', 2));
      [...$('panel').querySelectorAll('.seg button')].find((q) => q.textContent === 'The attack I set up').click(); await wait2(); ok('The attack I set up: attack bar is back', getComputedStyle($('setup')).display !== 'none' && /Attack 3/.test($('panel').textContent)); [...$('panel').querySelectorAll('.seg button')].find((q) => q.textContent === 'Typical attacks').click(); await wait2(); ok('... and back again', col(2).join() === u0);
      mode(1); await settle(); tab('next'); await wait2(); ok('Full: same scores as simple', col(2).join() === u0); await differs('Disadvantage', () => set('n-dis', 50), () => set('n-dis', 0)); await differs('Advantage', () => set('n-adv', 50), () => set('n-adv', 0));
      set('n-adv', 80); set('n-dis', 60); await wait2(); ok('Advantage and disadvantage stay within 100%', $('n-adv').value === '40' && $('n-dis').value === '60', $('n-adv').value + ' / ' + $('n-dis').value); set('n-adv', 0); set('n-dis', 0); await wait2();
      set('n-dis', 50); await wait2(); mode(0); await settle(); tab('next'); await wait2(); ok('Simple ignores a share set in full mode', col(2).join() === u0); mode(1); await settle(); tab('next'); await wait2(); set('n-dis', 0); await wait2(); }
    tab('results'); mode(1);
    /* ---- the other game ---- */
    { const go = async (i) => { $('game').querySelectorAll('button')[i].click(); await settle(20000); }, pickBy = (v) => { const e = $('cls'); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); };
      mode(0); await settle(); tab('results'); await settle(); $('p0-0').click(); await settle(); const cls0 = $('cls').value; await go(1);
      ok('Gloomhaven: title, 15 boxes, six open classes and 11 symbols', /^Gloomhaven/.test($('title').textContent) && /0 of 15/.test($('build').textContent) && [...$('cls').options].filter((o) => o.value[0] === 'g').map((o) => o.textContent).join() === DATA.games.gh.open.map((c) => c.name).join() && [...$('cls').options].filter((o) => o.value[0] === 'G').length === 11);
      ok('Gloomhaven: no locked name or colour on the page', leak() === 0, leak());
      segs()[2].click(); await settle(); ok('Gloomhaven: the base deck with advantage is the same as in Frosthaven', picked() === '99.5%', picked()); segs()[1].click(); await settle();
      tab('next'); await settle(20000); ok('Gloomhaven: best next perk', $('rank').tBodies[0].rows.length === DATA.games.gh.open[0].perks.length && !bad()); $('rank').querySelector('td button').click(); await settle(20000); const took = $('build').textContent.includes('1 of 15');
      mode(1); await settle(); ok('Gloomhaven: no ward, brittle or choice with advantage', !$('t0-ward') && !$('t0-brittle') && !$('s-adv') && !!$('t0-poison')); tab('notes'); ok('Gloomhaven: its own rules in the notes', /first edition/.test($('panel').textContent) && !/Ward/.test($('panel').textContent) && !bad());
      mode(0); await settle(); tab('results'); await go(0); ok('Back to Frosthaven: the build is still there', $('cls').value === cls0 && /1 of 18/.test($('build').textContent) && /^Frosthaven/.test($('title').textContent)); await go(1); ok('... and so is the Gloomhaven one', took && /1 of 15/.test($('build').textContent)); click('none'); await go(0);
      await go(2); ok('Gloomhaven 2e: title, 18 boxes, six open classes and 12 symbols', /^Gloomhaven 2e/.test($('title').textContent) && /0 of 18/.test($('build').textContent) && [...$('cls').options].filter((o) => o.value[0] === 's').map((o) => o.textContent).join() === DATA.games.gh2e.open.map((c) => c.name).join() && [...$('cls').options].filter((o) => o.value[0] === 'S').length === 12);
      ok('Gloomhaven 2e: no locked name or colour on the page', leak() === 0, leak()); $('p0-0').click(); await settle(); tab('next'); await settle(20000); ok('Gloomhaven 2e: best next perk', $('rank') && !bad());
      mode(1); await settle(); ok('Gloomhaven 2e: ward but no brittle, and a choice with advantage', !!$('t0-ward') && !$('t0-brittle') && !!$('s-adv')); tab('notes'); ok('Gloomhaven 2e: its own notes', /second edition has its own/.test($('panel').textContent) && !/Brittle|brittle from/.test($('panel').textContent) && !bad());
      mode(0); await settle(); await go(0); ok('Three games: Frosthaven kept its build', /1 of 18/.test($('build').textContent) && $('cls').value === cls0); await go(2); ok('... and so did Gloomhaven 2e', /1 of 18/.test($('build').textContent) && $('cls').value === 's0'); click('none');
      await go(0); click('none'); mode(1); await settle(); }
    /* ---- full mode ---- */
    [...$('panel').querySelectorAll('.seg button')].find((b) => b.textContent === 'Damage')?.click();
    set('compare', false); for (const i of ['s-attack']) set(i, 3); set('s-pierce', 0); set('s-attacks', 1); set('s-nT', 1); set('s-summon', false);
    ['shield'].forEach((k) => set('t0-' + k, 0)); set('t0-hp', ''); ['adv', 'dis', 'poison', 'ward', 'brittle'].forEach((k) => set('t0-' + k, false));
    ['s-bless', 's-curse', 's-itemMinus', 's-scenMinus'].forEach((k) => set(k, 0)); set('s-method', 0); click('none'); tab('results'); await settle();
    const avg = () => $('summary').querySelector('.avg').textContent;
    [...$('panel').querySelectorAll('.seg button')].find((b) => b.textContent === 'Damage').click(); ok('Base deck shows 3.00', avg() === '3.00', avg()); set('t0-adv', true); await settle(); ok('Advantage shows 3.77', avg() === '3.77', avg()); set('t0-adv', false); set('t0-dis', true); await settle(); ok('Disadvantage shows 2.23', avg() === '2.23', avg()); set('t0-dis', false);
    ok('No locked name or colour anywhere on the page', leak() === 0, leak());
    ok('Nor in saved data', !names.some((n) => (localStorage.getItem(KEY) || '').toLowerCase().includes(String(n).toLowerCase())));
    ok('Nor readable in the page source', !names.some((n) => document.documentElement.outerHTML.toLowerCase().includes(String(n).toLowerCase())));
    /* every class: all perks, every input its cards ask for, every tab */
    let n = 0, inputs = 0, sims = 0; const shown = [], pickGame = (i) => $('game').querySelectorAll('button')[i].click();
    for (const [gi, max] of [[1, 15], [2, 18], [0, 18]]) { pickGame(gi); await settle();
    const refs = [...$('cls').options].map((o) => o.value); if (refs.length !== (gi === 2 ? 18 : 17)) ok('17 or 18 classes to pick from', false, refs.length);
    for (const r of refs) {
      if ('LGS'.includes(r[0])) {
        const s = $('cls'); s.value = r; s.dispatchEvent(new Event('change', { bubbles: true }));
        if (!$('dialog').open) throw new Error('no reveal question'); $('dialog').querySelector('button.primary').click();
        const at = +r.slice(1) + ({ G: nG, S: nS }[r[0]] || 0), me = locked[at]; shown.push(me.name, me.color); const others = names.filter((x) => !shown.includes(x));
        const seen = others.filter((x) => page().toLowerCase().includes(String(x).toLowerCase())).length; if (seen) ok(`Revealing ${all34[at].term} shows only that one`, false, seen);
      } else { const s = $('cls'); s.value = r; s.dispatchEvent(new Event('change', { bubbles: true })); }
      if ($('cls').value !== r) throw new Error('class not selected');
      const boxes = $('build').querySelectorAll('.perks input'); if (boxes.length !== max) ok(`class ${n + 1} has ${max} boxes`, false, boxes.length);
      for (let k = 0; k < max; k++) { const b = $('build').querySelectorAll('.perks input')[k]; if (!b.checked) b.click(); }
      if (!$('build').textContent.includes(`${max} of ${max}`)) ok(`class ${n + 1} all ticked`, false);
      set('t0-hp', 6); set('t0-shield', 1); set('s-summon', n % 2 === 0);
      if ($('s-nE')) set('s-nE', 1);
      for (const e of $('setup').querySelectorAll('input[id^=c-], input[id^=t0-]')) if (!/^t0-(hp|shield|adv|dis|poison|ward|brittle)$/.test(e.id)) { inputs++; set(e.id, e.type === 'checkbox' ? true : 1); }
      await settle(); const m = $('method').textContent; if (/Simulated/.test(m)) sims++;
      if (bad()) ok(`class ${n + 1} results text`, false);
      if (!$('fx')) ok(`class ${n + 1} effect table`, false);
      tab('notes'); if (bad() || !$('handled').rows.length) ok(`class ${n + 1} notes`, false);
      tab('manual'); for (let k = 0; k < 6; k++) { const b = [...$('manbtns').querySelectorAll('button[id^=atk]')].find((x) => !x.disabled); if (b) b.click(); else click('resett'); } click('endround'); if (bad()) ok(`class ${n + 1} manual text`, false);
      click('newdeck'); tab('results'); n++;
    } }
    ok(`All ${n} classes of the three games: every box ticked one by one, results, notes and manual draws (${inputs} situational inputs used)`, n === 52);
    /* best next perk with Take */
    { const s = $('cls'); s.value = 'o4'; s.dispatchEvent(new Event('change', { bubbles: true })); } if (!/18|0 of/.test($('build').textContent)) throw new Error('x'); click('none'); tab('next'); await settle(20000);
    const rows = $('rank').tBodies[0].rows, first = rows[0].cells[1].textContent; ok('Best next perk lists every perk left', rows.length === D.open[4].perks.length, `${rows.length}, first: ${first} ${rows[0].cells[2].textContent}`);
    rows[0].querySelector('button').click(); ok('Take ticks a box', /1 of 18/.test($('build').textContent)); await settle(20000);
    click('all'); await settle(); ok('Nothing left at 18 boxes', /nothing left/.test($('panel').textContent));
    /* compare */
    set('compare', true); await settle(); tab('results'); click('none'); await settle(); ok('Compare shows both builds', $('chart').querySelectorAll('path').length > 8 && /Build B/.test($('panel').textContent)); click('copy'); await settle(); ok('Copy from A makes them equal', /B is 0\.00/.test($('panel').textContent));
    [...$('panel').querySelectorAll('.seg button')].find((b) => b.textContent === 'At least').click(); ok('At least curve starts at 100%', $('numbers').querySelectorAll('tbody tr')[0].cells[4].textContent === '100.0%'); [...$('panel').querySelectorAll('.seg button')].find((b) => b.textContent === 'Exactly').click();
    set('atl', 0); ok('Chance of at least 0 is 100%', /100\.0%/.test($('panel').querySelectorAll('.tile')[2].textContent)); set('atl', 4);
    /* targets, simulation, choices, extra cards */
    set('s-nT', 3); click('copyT'); set('s-attacks', 2); set('t1-adv', true); set('t2-dis', true); set('t2-ward', true); set('t1-brittle', true); set('s-bless', 2); set('s-curse', 2); await settle(30000);
    ok('Big setup is simulated, with a margin shown', /Simulated.*rounds.*±/.test($('method').textContent), $('method').textContent.slice(0, 90)); const a1 = $('summary').textContent; set('s-adv', 1); set('s-order', 1); await settle(30000); ok('Choices change the result', a1 !== $('summary').textContent); set('s-adv', 0); set('s-order', 0); await settle(30000); ok('Same seed gives the same numbers again', a1 === $('summary').textContent);
    [...$('panel').querySelectorAll('.seg button')].find((b) => b.textContent === 'Target 2').click(); ok('A single target can be shown', /target 2/.test($('panel').textContent));  set('s-nT', 1); set('s-attacks', 1); set('s-method', 1); await settle(); ok('Always simulate', /^Simulated/.test($('method').textContent)); set('s-method', 0);
    set('s-attack', 999); $('s-attack').dispatchEvent(new Event('change')); ok('Too large a number is cut to 50', $('s-attack').value === '50'); set('s-attack', 3); set('s-attack', ''); $('s-attack').dispatchEvent(new Event('change')); await settle(); ok('An empty number does not break anything', !bad() && $('s-attack').value !== ''); set('s-attack', 3);
    set('s-bless', 10); set('s-curse', 10); set('s-itemMinus', 3); set('s-scenMinus', 2); ok('Perks keep item and scenario −1 cards out', /Kept out by your perks/.test($('deckview').textContent)); click('none'); ok('... and without perks they are in the deck: 45 cards', /45 cards/.test($('deckview').textContent), $('deckview').querySelector('h2').textContent); for (const k of ['s-bless', 's-curse', 's-itemMinus', 's-scenMinus']) set(k, 0);
    /* modifier view and discards in full mode */
    [...$('panel').querySelectorAll('.seg button')].find((b) => b.textContent === 'Modifier').click(); await settle(); ok('Full: modifier chart starts with Miss', $('numbers').querySelectorAll('tbody td')[0].textContent === 'Miss' && $('chart').querySelectorAll('path').length > 5 && !bad()); $('chart').querySelectorAll('rect')[1].dispatchEvent(new PointerEvent('pointermove', { clientX: 900, clientY: 300 })); ok('Chart tooltip', !$('tip').hidden && /%/.test($('tip').textContent), $('tip').textContent); $('tip').hidden = true;
    await tap('+1'); ok('Full: drawn cards count and are mentioned', /cards already drawn/.test($('method').textContent)); click('reshuffle'); await settle();
    /* manual details */
    set('compare', false); click('none'); set('t0-hp', ''); set('t0-shield', 0); tab('manual'); click('newdeck'); const cnt = () => $('pilecount').textContent; click('atk0'); click('atk0'); ok('Two draws leave 18 cards', /18 cards/.test(cnt()), cnt()); click('undo'); ok('Undo puts one back', /19 cards/.test(cnt())); click('atk0');
    for (let i = 0; i < 19; i++) click('atk0'); ok('Running out shuffles the discards', /deck ran out/.test($('log').textContent)); click('endround'); click('addcurse'); ok('A curse can be added', /curse/.test($('panel').textContent)); $('p0-0').click(); ok('Changing the build asks for a new deck', /Start a new deck/.test($('panel').textContent)); click('newdeck');
    click('atk0'); click('atk0'); click('useodds'); await settle(); ok('Show odds from here carries the discards over', /18 of 20/.test($('deckhead').textContent), $('deckhead').textContent); click('reshuffle');
    /* saves */
    tab('saves'); $('savename').value = 'Test build'; click('saveA'); ok('Build saved', /Test build/.test($('saves').textContent)); const count = $('saves').rows.length; let made = null; const mk = URL.createObjectURL, hc = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { made = this.download; }; click('export'); HTMLAnchorElement.prototype.click = hc; const exp = $('io').value; ok('Export makes a file and text', made === 'frosthaven-builds.json' && JSON.parse(exp).builds.length === count);
    $('del' + (count - 1)).click(); $('del' + (count - 1)).click(); ok('Delete asks once, then deletes', !$('saves') || $('saves').rows.length === count - 1); $('io').value = exp; click('importtext'); ok('Import brings it back', /Test build/.test($('saves').textContent)); $('io').value = '{broken'; click('importtext'); ok('A broken import is refused', /not a valid export/.test($('iomsg').textContent)); $('io').value = '{"builds":[{"cls":"L99","ticks":[]},{"cls":"o1","ticks":[99,-4,"x"]}]}'; click('importtext'); ok('Nonsense values are cleaned', /Imported 1 build/.test($('iomsg').textContent));
    click('lb0'); await settle(); ok('Load as B opens compare', $('compare').checked);
    /* lock again */
    click('lockbtn'); [...$('dialog').querySelectorAll('button')].filter((b) => b.textContent === 'Hide again').forEach(() => [...$('dialog').querySelectorAll('button')].find((b) => b.textContent === 'Hide again').click()); { const w = D.locked[4].term; [...$('dialog').querySelectorAll('button')].find((b) => b.textContent === w).click(); $('dialog').querySelector('button.primary').click(); } ok('A symbol button reveals that class', $('cls').value === 'L4'); click('saveA'); click('lockbtn'); [...$('dialog').querySelectorAll('button')].find((b) => b.textContent === 'Hide again').click(); [...$('dialog').querySelectorAll('button')].find((b) => b.textContent === 'Close').click();
    await settle(); ok('Hidden again: nothing left on the page, saved builds included', leak() === 0, leak());
    for (const t of ['light', 'dark', 'auto']) { while (!$('theme').textContent.includes(t)) click('theme'); await wait(30); } ok('Theme button works', true);
    /* the hidden game keeps its build and drawn cards in saved data */
    { mode(1); await settle(); $('game').querySelectorAll('button')[0].click(); await settle(); click('none'); await settle(); if ($('reshuffle')) click('reshuffle'); $('deckcards').querySelector('button').click(); await settle(); $('game').querySelectorAll('button')[1].click(); await settle();
      const kept = JSON.parse(localStorage.getItem(KEY)).other.fh; ok('The hidden game keeps the cards you marked as drawn', kept && [kept.A, kept.B].flatMap((b) => Object.values(b.disc)).reduce((a, b) => a + b, 0) === 1); $('game').querySelectorAll('button')[0].click(); await settle(); ok('... and shows them when you switch back', /19 of 20/.test($('deckhead').textContent)); click('reshuffle'); await settle(); }
    ok('No errors', errs.length === 0, errs.slice(0, 3).join(' | ') || 'none');
  } catch (e) { ok('Sweep stopped: ' + e.message, false, (e.stack || '').split('\n')[1]); }
  console.error = ce;
  if (backup === null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, backup);
  return out;
})()
