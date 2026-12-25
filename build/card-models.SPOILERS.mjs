/* SPOILERS: this file names cards of locked Frosthaven and Gloomhaven 2e classes. The page itself keeps them hidden.
 *
 * What each custom-text card means to the rules engine. `raw` is the exact source text the model was written for:
 * the build stops if the source text changes or a card uses custom text with no model, so nothing is dropped silently.
 * SPDX-License-Identifier: AGPL-3.0-only  (raw texts come from Gloomhaven Secretariat)
 */
const track = (raw, label, note) => ({ raw, fx: { k: 'track', label, note } });
const count = (id, label, scope, max) => ({ id, label, scope, type: 'count', max });
const toggle = (id, label, scope) => ({ id, label, scope, type: 'toggle' });

export const CARDS = {
  'astral.1': track('Move one waning element to strong', 'Move a waning element to strong'),
  'astral.2': {
    raw: '%game.action.attack.valueSign:1% for each pair of active %game.action.custom.fh-infusion%',
    fx: { k: 'per', each: 1, per: 2, label: '+1 per pair of active Infusions', inputs: [count('infusions', 'Active Infusion bonuses you have', 'attack', 12)] }
  },
  'banner-spear.6': {
    raw: 'Add %game.action.attack.valueSign:1% for each ally adjacent to the target',
    fx: { k: 'per', each: 1, per: 1, label: '+1 per ally adjacent to the target', inputs: [count('allies', 'Allies adjacent to it', 'target', 6)] }
  },
  'blinkblade.1': {
    raw: 'On your next attack, discard this card to add %game.action.attack.valueSign:2%.<br>%game.card.persistent%',
    fx: { k: 'store', n: 2, label: '+2 carried to the next attack', inputs: [count('stored', '"+2 on your next attack" cards already waiting', 'attack', 3)] }
  },
  'blinkblade.3': track('Gain 1 %data.characterToken.blinkblade.time%', 'Gain 1 time token'),
  'boneshaper.2': {
    raw: 'Kill the attacking summon to instead add %game.attackmodifier.plus4%',
    fx: { k: 'kill', v: 4, label: 'Kill the summon for +4', note: 'Optional. The summon keeps finishing its current attack; you set how many summons you would give up per round.',
      inputs: [count('kills', 'Summons you would kill for +4 this round (needs "attacker is a summon")', 'attack', 10)] }
  },
  'coral.1': {
    raw: 'If you performed a %data.action.custom.fh-tides% action this round, %game.attackmodifier.plus2% instead',
    fx: { k: 'instead', v: 2, label: '+2 instead after a Tide action', inputs: [toggle('tides', 'You performed a Tide action this round', 'attack')] }
  },
  'drifter.1': track('Move one of your character tokens backward one slot', 'Move a character token back one slot'),
  'drill.1': track('%game.action.custom.fh-pressure-up% or %game.action.custom.fh-pressure-down%', 'Raise or lower pressure'),
  'drill.2': {
    raw: 'The target and all enemies adjacent to it suffer %game.damage:1%',
    fx: { k: 'splash', n: 1, label: '1 damage to the target and adjacent enemies', note: 'Applied after the attack as separate damage that ignores shield.',
      inputs: [count('others', 'Other enemies adjacent to it (not attack targets)', 'target', 6), toggle('targetsAdj', 'The attack targets are all adjacent to each other', 'attack')] }
  },
  'fist.1': track('Create one 1-hex icy terrain tile in a featureless hex adjacent to the target', 'Create icy terrain'),
  'kelp.1': track('Gain 1 %game.characterToken.kelp.trophy%', 'Gain 1 trophy token'),
  'meteor.1': track('Create one 1-hex hazardous terrain tile in a featureless hex adjacent to the target', 'Create hazardous terrain', 'Damage from enemies entering the terrain is not counted.'),
  'prism.6': track('After this attack ability, grant one of your summons %game.action.move:2% card', 'Grant a summon Move 2'),
  'prism.7': track('After this attack ability, %game.action.custom.fh-mode%', 'Mode action after the attack', 'Anything the Mode does afterwards is not counted.'),
  'shackles.3': {
    raw: 'Add %game.action.attack.valueSign:1% for each negative condition you have',
    fx: { k: 'per', each: 1, per: 1, label: '+1 per negative condition you have', inputs: [count('negConds', 'Negative conditions on you', 'attack', 10)] }
  },
  'shards.1': track("Reveal the top card of the target's monster ability deck", 'Reveal a monster ability card'),
  'shards.2': track('Gain 1 %game.characterToken.shards.resonance%', 'Gain 1 resonance token'),
  'snowflake.1': {
    raw: 'If this action forces the target to move, it suffers %game.damage:1%',
    fx: { k: 'moved', n: 1, label: '1 damage if the target is forced to move', note: 'Applied after the attack as separate damage that ignores shield.',
      inputs: [toggle('forced', 'This action pushes or pulls the target', 'attack')] }
  },
  'trap.2': track('Create one %game.action.heal:2% trap in an empty hex adjacent to the target', 'Create a Heal 2 trap'),
  'trap.3': track('Create one %game.damage:1% trap in an empty hex adjacent to the target', 'Create a 1 damage trap', 'Damage from springing the trap is not counted.'),
  'trap.4': track('Add %game.damage:2% or %game.action.heal:2% to a trap within %game.action.range:2% of you', 'Add 2 damage or Heal 2 to a trap', 'Damage from springing the trap is not counted.'),
  /* Gloomhaven, second edition */
  'gh2e.angry-face.1': track('%game.characterIcon.angry-face% performs: %game.action.attack:2%, %game.action.range:5%', 'Perform Attack 2, Range 5', 'That extra attack is not counted.'),
  'gh2e.angry-face.2': track('Grant one of your summons adjacent to the target: %game.action.attack:+0%', 'Grant an adjacent summon Attack +0', 'That extra attack is not counted.'),
  'gh2e.bruiser.1': track('Add this card to your active area. On the next attack targeting you performed by an adjacent enemy, discard this card to gain %game.action.retaliate:2% for the attack', 'Retaliate 2 against the next adjacent attacker', 'The retaliate damage is not counted, nor that the card stays out of the deck until then.'),
  'gh2e.circles.1': track('After the attack ability, grant one of your summons: %game.action.teleport:2%', 'Grant a summon Teleport 2'),
  'gh2e.cragheart.1': track('Create one 1-hex obstacle tile in an empty hex adjacent to the target', 'Create an obstacle'),
  'gh2e.crossed-swords.1': {
    raw: "Add %game.action.attack.valueSign:1% for each card with a %game.card.lost% in %game.characterIcon.envx%'s active area",
    fx: { k: 'per', each: 1, per: 1, label: '+1 per lost card in your active area', inputs: [count('lostCards', 'Cards with a lost icon in your active area', 'attack', 10)] }
  },
  'gh2e.eclipse.1': track('After the attack ability, grant one adjacent ally or self: %game.action.teleport:2%', 'Grant Teleport 2 (adjacent ally or self)'),
  'gh2e.eclipse.2': track('If this attack kills the target, shuffle one %game.condition.curse% card into the monster attack modifier deck', 'Curse the monster deck if this kills'),
  'gh2e.eclipse.3': track('Place one %data.action.custom.gh2e-tear% in a hex adjacent to the target', 'Place a tear'),
  'gh2e.lightning.1': {
    raw: 'You may suffer %game.damage:2% to add %game.action.attack.valueSign:2%',
    fx: { k: 'instead', v: 3, label: '+3 instead if you suffer 2 damage', note: 'The harm to you is not part of the score.', inputs: [toggle('self2', 'You suffer 2 damage for +2 when the card allows it', 'attack')] }
  },
  'gh2e.lightning.2': track('Suffer %game.damage% equal to half your current hit point value (rounded down)', 'You suffer half your hit points', 'The harm to you is not part of the score.'),
  'gh2e.mindthief.3': track('After the attack ability, control the target: %game.action.move:1%', 'Control the target: Move 1'),
  'gh2e.mindthief.4': {
    raw: 'Add %game.action.attack.valueSign:1% for each negative condition the target has',
    fx: { k: 'per', each: 1, per: 1, label: '+1 per negative condition on the target', note: 'Set by you; conditions that this round’s own cards add are not counted.', inputs: [count('targetConds', 'Negative conditions on it, poison included', 'target', 7)] }
  },
  'gh2e.music-note.1': track('Skip moving your character tokens on active %data.action.custom.gh2e-song% at the end of this round', 'Song tokens do not move this round'),
  'gh2e.music-note.2': track('Grant one ally: %game.action.move:2% or %game.action.attack:2%', 'Grant an ally Move 2 or Attack 2', 'The ally’s attack is not counted.'),
  'gh2e.saw.1': track('Give one adjacent ally or self one medical pack', 'Give a medical pack (adjacent ally or self)'),
  'gh2e.saw.2': track('You may gain %game.condition.disarm% to add %game.condition.stun%', 'Stun, if you take Disarm'),
  'gh2e.saw.3': {
    raw: 'Add %game.action.attack.valueSign:1% if an ally has an active %data.action.custom.gh2e-prescription%',
    fx: { k: 'instead', v: 2, label: '+2 instead with an active prescription', inputs: [toggle('active1', 'An ally has an active prescription', 'attack')] }
  },
  'gh2e.silent-knife.1': track('Gain one money token if this attack targeted an adjacent enemy', 'Gain a money token if the target is adjacent'),
  'gh2e.spellweaver.1': {
    raw: 'Add %game.action.attack.valueSign:2% if drawn during an action with %game.card.lost%',
    fx: { k: 'instead', v: 3, label: '+3 instead on a lost action', inputs: [toggle('lostAction', 'The attack is part of an action with a lost icon', 'attack')] }
  },
  'gh2e.squidface.1': track('Give the target or one enemy within %game.action.range:2% of the target %game.condition.plague%', 'Plague (target or an enemy within 2)'),
  'gh2e.squidface.2': { raw: 'Give the target or one enemy within %game.action.range:2% of the target %game.condition.poison%', fx: { k: 'cond', cond: 'poison', label: 'Poison (target or an enemy within 2)', note: 'Counted as given to the target.' } },
  'gh2e.sun.1': track('You or an adjacent ally may %game.card.recover% on level 1 card from the discard pile', 'Recover a level 1 card (adjacent ally or self)'),
  'gh2e.three-spears.1': track('Gain 10 %data.action.custom.gh2e-supplies%', 'Gain 10 supplies'),
  'gh2e.three-spears.2': track('Gain the <i>Barbed Strip</i> or <i>Iron Plate</i> item', 'Gain Barbed Strip or Iron Plate'),
  'gh2e.three-spears.3': track('Gain the <i>Scroll of Relocation</i> or <i>Sharpened Dirk</i> item', 'Gain Scroll of Relocation or Sharpened Dirk'),
  'gh2e.two-mini.1': {
    raw: 'Add %game.action.attack.valueSign:1% if the Wildfury and %data.action.custom.gh2e-bear-summon% are within %game.action.range:4% of each other',
    fx: { k: 'instead', v: 3, label: '+3 instead with the bear within range 4', inputs: [toggle('near4', 'You and the bear are within range 4 of each other', 'attack')] }
  }
};

/* Perks that leave the deck alone but still change how attacks are drawn. */
export const PERKS = {
  'coral.4': {
    raw: 'Gain advantage on all your attacks performed while occupying or targeting enemies occupying water hexes',
    adv: { when: 'water', inputs: [toggle('inWater', 'You are in a water hex', 'attack'), toggle('tInWater', 'It is in a water hex', 'target')] }
  },
  'kelp.5': {
    raw: 'While you have %game.condition.invisible%, gain advantage on all your attacks',
    adv: { when: 'invisible', inputs: [toggle('invisible', 'You are invisible', 'attack')] }
  }
};
