# Frosthaven and Gloomhaven modifier deck simulator

**Use it here: https://rustycabbage.github.io/frosthaven_modifier_deck/**

Or download `frosthaven-modifier-sim.html` and open it in a browser. It is one file and works offline. It starts in simple mode (one attack, chance of each modifier); the Simple/Full switch is at the top. The game switch is above the class: Frosthaven, Gloomhaven (first edition, with its own rules for rolling cards) and Gloomhaven 2e. Each has its own perks, attack cards and monsters. On a harder difficulty, raise the enemy level in Best next perk. Best next perk scores perks on the class's own printed attacks against real monster hit points and shields, leaving out overkill and with a small extra for bad draws avoided (¼ for a Miss, less for a −2 and a −1). Attacks on shielded enemies get +1 unless you change it.

**Spoilers:** the page and test output keep locked classes hidden. `build/card-models.SPOILERS.mjs` does not, so do not open it if you care. Locked classes go by their symbol names, as in the official FAQ and the community.

| Task | Command (Node 18 or later, nothing to install) |
|---|---|
| Fetch the latest perk data and rebuild | `node build/build.mjs` |
| Rebuild from one fixed version of the data | `node build/build.mjs --commit <sha>` |
| Rebuild after editing `src/`, keeping the embedded data | `node build/build.mjs --page-only` |
| Run the rules tests on the built page | `node tests/engine.test.mjs` |

`tests/browser-sweep.js` clicks through every feature with every class. Paste it into the browser console of the open page, with all classes locked. It puts your saved data back afterwards.

The build stops with a message if a class does not have 18 perk boxes (15 in the first edition of Gloomhaven), if a card uses custom text that has no rule model, or if the source text of a modelled card changed.

- `src/engine.js`: the rules, with no page code.
- `src/app.js`, `src/style.css`, `src/page.html`: the page.

## Licence

Perk data and texts come from [Gloomhaven Secretariat](https://github.com/Lurkars/gloomhavensecretariat) by Lurkars and contributors, licensed under AGPL-3.0. This project adapts that data and is distributed under the same licence; see `LICENSE`. Frosthaven, Gloomhaven and all related properties, images and text are owned by Cephalofair Games. Unofficial fan tool.
