/* SPOILERS: this file names cards of locked Frosthaven classes. The page itself keeps them hidden.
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
  'trap.4': track('Add %game.damage:2% or %game.action.heal:2% to a trap within %game.action.range:2% of you', 'Add 2 damage or Heal 2 to a trap', 'Damage from springing the trap is not counted.')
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
