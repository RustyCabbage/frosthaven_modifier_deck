/*
 * logic.js — Frosthaven Modifier Deck: pure deck data & probability math.
 *
 * Everything here is a pure function or constant: no DOM access, no
 * mutable module-level state. It's a direct port of the combinatorial
 * logic in the original Python/Matplotlib tool (ORIGINAL_COUNTS,
 * CARD_INFO, COLORS, distribution(), summary_stats(), phrase_mod(),
 * describe_diff()).
 *
 * Loaded as a plain <script> before app.js, which consumes these as
 * globals. No bundler, no imports/exports — keep it that way so the
 * page still works opened straight from disk (file://) as well as on
 * GitHub Pages.
 */

// ---------------------------------------------------------------------
// Base deck (exact port of ORIGINAL_COUNTS / CARD_INFO / COLORS)
// ---------------------------------------------------------------------

const ORIGINAL_COUNTS = {
  "0 (miss)": 1,
  "-2": 1,
  "-1": 5,
  "+0": 6,
  "+1": 5,
  "+2": 1,
  "+3": 0,
  "+4": 0,
  "2x": 1,
};

const CARD_INFO = {
  "0 (miss)": { value: 0, type: "miss" },
  "-2": { value: -2, type: "num" },
  "-1": { value: -1, type: "num" },
  "+0": { value: 0, type: "num" },
  "+1": { value: 1, type: "num" },
  "+2": { value: 2, type: "num" },
  "+3": { value: 3, type: "num" },
  "+4": { value: 4, type: "num" },
  "2x": { value: 2, type: "double" },
};

const ORDER = Object.keys(ORIGINAL_COUNTS);

// Short labels for the chart's x-axis (keeps it uncluttered).
const XAXIS_LABELS = Object.fromEntries(ORDER.map((label) => [label, label]));
XAXIS_LABELS["0 (miss)"] = "Miss";

const COLORS = {
  "0 (miss)": "#e34948",
  "-2": "#eb6834",
  "-1": "#eb6834",
  "+0": "#898781",
  "+1": "#2a78d6",
  "+2": "#2a78d6",
  "+3": "#2a78d6",
  "+4": "#2a78d6",
  "2x": "#008300",
};

const VALUE_MAP = Object.fromEntries(ORDER.map((l) => [l, CARD_INFO[l].value]));

// Cards that read as "bad" when their count goes up (miss + negatives) —
// drives the red/green tint on the Modifier column.
const BAD_GROUP = new Set(["0 (miss)", "-2", "-1"]);

// ---------------------------------------------------------------------
// Deck helpers
// ---------------------------------------------------------------------

// Miss and Double can never drop below 1 copy; everything else can't
// drop below 0.
function floorFor(label) {
  return label === "0 (miss)" || label === "2x" ? 1 : 0;
}

function isModifyAllowed(label, newMod) {
  return ORIGINAL_COUNTS[label] + newMod >= floorFor(label);
}

function currentCount(modifiers, label) {
  return Math.max(0, ORIGINAL_COUNTS[label] + modifiers[label]);
}

function buildDeckCounts(modifiers) {
  const deck = {};
  for (const label of ORDER) deck[label] = currentCount(modifiers, label);
  return deck;
}

function deckSize(deck) {
  return ORDER.reduce((sum, label) => sum + deck[label], 0);
}

// Ordering used to pick the "better"/"worse" card of a pair. Miss always
// loses, Double always wins, numeric cards compare on their value.
function rank(label) {
  const info = CARD_INFO[label];
  if (info.type === "miss") return -100;
  if (info.type === "double") return 100;
  return info.value;
}

// ---------------------------------------------------------------------
// Distribution — Normal / Advantage / Disadvantage
//
// Mirrors distribution() in the Python tool: draw one card (normal), or
// draw two cards *without replacement* and keep the better (advantage) /
// worse (disadvantage) of the pair.
//
// The Python version enumerates every itertools.combinations(range(n), 2)
// pair of physical cards. This version reaches the identical result by
// grouping same-label pairs — C(count, 2) of them, always "won" by that
// label since both cards tie — and cross-label pairs — count_a * count_b
// of them, always won by whichever of the two labels has the fixed
// higher/lower rank — instead of enumerating n(n-1)/2 individual card
// pairs. Same math (C(n,2) = sum of C(count_i,2) + sum of count_i*count_j
// for i<j), just without an O(n^2) blow-up as counts grow.
// ---------------------------------------------------------------------

function distribution(deck, mode) {
  const n = deckSize(deck);
  const result = {};
  for (const label of ORDER) result[label] = 0;
  if (n === 0) return result;

  if (mode === "normal") {
    for (const label of ORDER) result[label] = (100 * deck[label]) / n;
    return result;
  }

  const counts = {};
  for (const label of ORDER) counts[label] = 0;
  let total = 0;

  const present = ORDER.filter((label) => deck[label] > 0);

  // Same-label pairs: both cards tie in rank, so they always contribute
  // to that label regardless of advantage/disadvantage.
  for (const label of present) {
    const c = deck[label];
    const pairs = (c * (c - 1)) / 2;
    counts[label] += pairs;
    total += pairs;
  }

  // Cross-label pairs: the winner is fixed by rank for every pairing of
  // these two labels, so all count_a * count_b pairs go to one side.
  for (let i = 0; i < present.length; i++) {
    for (let j = i + 1; j < present.length; j++) {
      const a = present[i];
      const b = present[j];
      const pairs = deck[a] * deck[b];
      const aWins = mode === "advantage" ? rank(a) > rank(b) : rank(a) < rank(b);
      const winner = aWins ? a : b;
      counts[winner] += pairs;
      total += pairs;
    }
  }

  if (total === 0) return result;
  for (const label of ORDER) result[label] = (100 * counts[label]) / total;
  return result;
}

function summaryStats(deck, mode) {
  const dist = distribution(deck, mode);

  const missPct = dist["0 (miss)"];
  const doublePct = dist["2x"];

  const numericLabels = ORDER.filter((l) => CARD_INFO[l].type === "num");
  const numericTotal = numericLabels.reduce((s, l) => s + dist[l], 0);

  const avg =
    numericTotal === 0
      ? 0
      : numericLabels.reduce((s, l) => s + dist[l] * VALUE_MAP[l], 0) / numericTotal;

  const nonNegativeLabels = ["+0", "+1", "+2", "+3", "+4"];
  const pNonNegative = nonNegativeLabels.reduce((s, l) => s + dist[l], 0) + doublePct;

  // Strict cumulative: P(value > k). A Double is guaranteed to be at
  // least +0, so it only ever counts toward thresholds strictly below +0.
  const fullOrder = ["-2", "-1", "+0", "+1", "+2", "+3", "+4"];
  const strictOrder = fullOrder.slice(0, -1); // drop "+4" -- P(> +4) is always 0

  const cumul = {};
  strictOrder.forEach((key, idx) => {
    const greaterLabels = fullOrder.slice(idx + 1);
    let t = greaterLabels.reduce((s, l) => s + dist[l], 0);
    if (key === "-2" || key === "-1") t += doublePct;
    cumul[key] = t;
  });

  return { dist, missPct, doublePct, avg, pNonNegative, cumul };
}

// Builds the "P(Hit) / P(> -2) / P(> -1) / P(>= +1) ... P(>= +4)" display
// rows, each with the delta from the row above — mirrors the line_items /
// cumul_lines construction in the Python draw() function.
function buildCumulativeLines(missPct, cumul) {
  const pHit = 100 - missPct;
  const orderKeys = ["-2", "-1", "+0", "+1", "+2", "+3"];

  const items = [{ label: "P(Hit)", value: pHit }];
  for (const k of orderKeys) {
    let label;
    if (k === "-2" || k === "-1") {
      label = `P(> ${k})`;
    } else {
      const shifted = `+${parseInt(k.slice(1), 10) + 1}`;
      label = `P(\u2265 ${shifted})`;
    }
    items.push({ label, value: cumul[k] });
  }

  let prev = null;
  return items.map(({ label, value }) => {
    const delta = prev === null ? null : Math.abs(prev - value);
    prev = value;
    return { label, value, delta };
  });
}

// ---------------------------------------------------------------------
// Undo / redo message formatting
// ---------------------------------------------------------------------

function phraseMod(mod) {
  if (mod === 0) return "original count";
  const word = mod > 0 ? "more" : "fewer";
  return `${Math.abs(mod)} ${word}`;
}

function describeDiff(before, after) {
  const changes = ORDER.filter((l) => (before[l] || 0) !== (after[l] || 0));
  if (changes.length === 0) return "no change";
  if (changes.length === 1) {
    const label = changes[0];
    return `${label} from ${phraseMod(before[label] || 0)} to ${phraseMod(after[label] || 0)}`;
  }
  return `${changes.length} card counts changed`;
}
