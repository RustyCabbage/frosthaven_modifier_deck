import itertools
from collections import Counter

import matplotlib.pyplot as plt
from matplotlib.widgets import Button, RadioButtons
from matplotlib.text import Text

# ------------------------------------------------------------
# Base deck
# ------------------------------------------------------------

ORIGINAL_COUNTS = {
    "0 (miss)": 1,
    "-2": 1,
    "-1": 5,
    "+0": 6,
    "+1": 5,
    "+2": 1,
    "+3": 0,
    "+4": 0,
    "2x": 1,
}

CARD_INFO = {
    "0 (miss)": {"value": 0, "type": "miss"},
    "-2": {"value": -2, "type": "num"},
    "-1": {"value": -1, "type": "num"},
    "+0": {"value": 0, "type": "num"},
    "+1": {"value": 1, "type": "num"},
    "+2": {"value": 2, "type": "num"},
    "+3": {"value": 3, "type": "num"},
    "+4": {"value": 4, "type": "num"},
    "2x": {"value": 2, "type": "double"},
}

ORDER = list(ORIGINAL_COUNTS.keys())

# Short labels for the x-axis (keeps the axis horizontal & uncluttered)
XAXIS_LABELS = {label: label for label in ORDER}
XAXIS_LABELS["0 (miss)"] = "Miss"

COLORS = {
    "0 (miss)": "#e34948",
    "-2": "#eb6834",
    "-1": "#eb6834",
    "+0": "#898781",
    "+1": "#2a78d6",
    "+2": "#2a78d6",
    "+3": "#2a78d6",
    "+4": "#2a78d6",
    "2x": "#008300",
}

VALUE_MAP = {k: v["value"] for k, v in CARD_INFO.items()}

modifiers = {label: 0 for label in ORDER}
selected_label = "+0"

current_mode = "normal"

REFERENCE_WIDTH_IN = 16.0  # matches the original figsize=(16, 10)
font_scale = 1.0
base_fontsizes = {}


def capture_base_fontsizes():
    base_fontsizes.clear()
    for txt in fig.findobj(Text):
        base_fontsizes[txt] = txt.get_fontsize()


def on_resize(event):
    global font_scale
    width_in = fig.get_size_inches()[0]
    font_scale = max(0.55, min(1.0, width_in / REFERENCE_WIDTH_IN))
    for txt, base in base_fontsizes.items():
        txt.set_fontsize(base * font_scale)
    draw()

ACTIVE_BTN_COLOR = "0.85"
ACTIVE_BTN_HOVER = "0.95"
INACTIVE_BTN_COLOR = "0.55"

# ------------------------------------------------------------
# Undo / redo history
# ------------------------------------------------------------

undo_stack = []
redo_stack = []


def snapshot():
    return dict(modifiers)


def push_undo():
    undo_stack.append(snapshot())
    redo_stack.clear()

def phrase_mod(mod):
    if mod == 0:
        return "original count"
    word = "more" if mod > 0 else "fewer"
    return f"{abs(mod)} {word}"


def describe_diff(before, after):
    changes = [
        (label, before.get(label, 0), after.get(label, 0))
        for label in ORDER
        if before.get(label, 0) != after.get(label, 0)
    ]
    if not changes:
        return "no change"
    if len(changes) == 1:
        label, b, a = changes[0]
        return f"{label} from {phrase_mod(b)} to {phrase_mod(a)}"
    return f"{len(changes)} card counts changed"

# ------------------------------------------------------------
# Deck helpers
# ------------------------------------------------------------

def current_count(label):
    return max(0, ORIGINAL_COUNTS[label] + modifiers[label])


def build_deck():
    deck = []
    for label in ORDER:
        count = current_count(label)
        info = CARD_INFO[label]
        deck.extend([{"label": label, "value": info["value"], "type": info["type"]}] * count)
    return deck


def rank(card):
    if card["type"] == "miss":
        return -100
    if card["type"] == "double":
        return 100
    return card["value"]


def distribution(deck, mode="normal"):
    n = len(deck)

    if n == 0:
        return {label: 0 for label in ORDER}

    if mode == "normal":
        counts = Counter(c["label"] for c in deck)
        total = n
    else:
        counts = Counter()
        total = 0

        for i, j in itertools.combinations(range(n), 2):
            pair = (deck[i], deck[j])
            chosen = max(pair, key=rank) if mode == "advantage" else min(pair, key=rank)
            counts[chosen["label"]] += 1
            total += 1

        if total == 0:
            return {label: 0 for label in ORDER}

    return {label: 100 * counts.get(label, 0) / total for label in ORDER}


def summary_stats(deck, mode):
    dist = distribution(deck, mode)

    miss_pct = dist["0 (miss)"]
    double_pct = dist["2x"]

    numeric_labels = [label for label in ORDER if CARD_INFO[label]["type"] == "num"]
    numeric_total = sum(dist[label] for label in numeric_labels)

    if numeric_total == 0:
        avg = 0
    else:
        avg = sum(dist[label] * VALUE_MAP[label] for label in numeric_labels) / numeric_total

    non_negative_labels = ["+0", "+1", "+2", "+3", "+4"]
    p_non_negative = sum(dist[label] for label in non_negative_labels) + double_pct

    # Strict cumulative: P(value > k). A Double is guaranteed to be at least
    # +0, so it only ever counts toward thresholds strictly below +0.
    full_order = ["-2", "-1", "+0", "+1", "+2", "+3", "+4"]
    strict_order = full_order[:-1]  # drop "+4" -- P(> +4) is always 0

    cumul = {}
    for idx, key in enumerate(strict_order):
        greater_labels = full_order[idx + 1:]
        total = sum(dist[l] for l in greater_labels)
        if key in ("-2", "-1"):
            total += double_pct
        cumul[key] = total

    return miss_pct, double_pct, avg, p_non_negative, cumul


def strike(text):
    return "".join(ch + "\u0336" for ch in text)


def set_button_state(btn, active):
    btn.active = active
    color = ACTIVE_BTN_COLOR if active else INACTIVE_BTN_COLOR
    hovercolor = ACTIVE_BTN_HOVER if active else INACTIVE_BTN_COLOR
    btn.color = color
    btn.hovercolor = hovercolor
    btn.ax.set_facecolor(color)
    btn.label.set_color("black" if active else "0.35")


# ------------------------------------------------------------
# Figure
# ------------------------------------------------------------

fig, ax = plt.subplots(figsize=(16, 10))
try:
    fig.canvas.manager.window.minsize(1150, 720)
except AttributeError:
    pass  # backend doesn't expose a Tk-style window manager

plt.subplots_adjust(left=0.05, right=0.6, top=0.95, bottom=0.075)

# ------------------------------------------------------------
# Draw mode panel (Normal / Advantage / Disadvantage)
# ------------------------------------------------------------

mode_ax = plt.axes([0.68, 0.845, 0.26, 0.085])
mode_ax.set_title("Draw Mode", fontsize=10, loc="left")

radio = RadioButtons(mode_ax, ("Normal", "Advantage", "Disadvantage"))

radio.labels[0].set_text("Normal (Z)")
radio.labels[1].set_text("Advantage (X)")
radio.labels[2].set_text("Disadvantage (C)")

# ------------------------------------------------------------
# Modifier deck panel with table border
# ------------------------------------------------------------

table_rect = plt.Rectangle(
    (0.665, 0.09), 0.31, 0.45,
    fill=False, edgecolor="black", linewidth=1,
    transform=fig.transFigure, clip_on=False
)
fig.patches.append(table_rect)

fig.text(0.81, 0.51, "Modifier Deck", fontsize=14, fontweight="bold", ha="center")

fig.text(0.675, 0.485, "Card", fontsize=11, fontweight="bold")
fig.text(0.72, 0.485, "Original", fontsize=11, fontweight="bold")
fig.text(0.7775, 0.485, "Modifier", fontsize=11, fontweight="bold", color="#00aa00")
fig.text(0.84, 0.485, "Total", fontsize=11, fontweight="bold")
fig.text(0.915, 0.485, "Actions", fontsize=11, fontweight="bold", ha="center")

header_line = plt.Line2D(
    [0.67, 0.963], [0.475, 0.475],
    color="black", linewidth=1,
    transform=fig.transFigure, clip_on=False
)
fig.lines.append(header_line)

row_text = {}

table_top = 0.44
row_gap = 0.032

for i, label in enumerate(ORDER):
    y = table_top - i * row_gap

    row_text[label] = {
        "card": fig.text(0.675, y, label, fontsize=11),
        "orig": fig.text(0.74, y, str(ORIGINAL_COUNTS[label]), fontsize=11, ha="center"),
        "mod": fig.text(0.7975, y, "0", fontsize=11, ha="center"),
        "total": fig.text(0.855, y, str(ORIGINAL_COUNTS[label]), fontsize=11, ha="center"),
    }

selection_marker = fig.text(0.963, table_top, "◀", fontsize=12, va="baseline", ha="left")

hotkey_caption = fig.text(
    0.955, 0.155, "1-9 / ↑↓ Select    ←→ Adjust    R Reset",
    fontsize=8, ha="right", style="italic", color="#555555"
)

# ------------------------------------------------------------
# Statistics panel
# ------------------------------------------------------------

stats_rect = plt.Rectangle(
    (0.665, 0.56), 0.31, 0.26,
    fill=False, edgecolor="black", linewidth=1,
    transform=fig.transFigure, clip_on=False
)
fig.patches.append(stats_rect)

stats_ax = plt.axes([0.667, 0.57, 0.30, 0.19])
stats_ax.set_xticks([])
stats_ax.set_yticks([])
for spine in stats_ax.spines.values():
    spine.set_visible(False)

stats_title = fig.text(0.82, 0.78, "Current Statistics", fontsize=14, fontweight="bold", ha="center")

stats_text_left = stats_ax.text(
    0.05, 0.95, "", transform=stats_ax.transAxes,
    va="top", fontsize=9, family="monospace"
)

stats_text_right = stats_ax.text(
    0.55, 0.95, "", transform=stats_ax.transAxes,
    va="top", fontsize=9, family="monospace"
)

# ------------------------------------------------------------
# Draw
# ------------------------------------------------------------

def draw():
    ax.clear()

    deck = build_deck()

    dist = distribution(deck, current_mode)
    values = [dist[label] for label in ORDER]

    bars = ax.bar(ORDER, values, color=[COLORS[label] for label in ORDER], zorder=3)

    ax.set_axisbelow(True)
    ax.grid(axis="y", alpha=0.3)
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    ax.set_xticks(range(len(ORDER)))
    ax.set_xticklabels([XAXIS_LABELS[label] for label in ORDER], fontsize=9 * font_scale)

    title_map = {"normal": "Normal Draw", "advantage": "Advantage", "disadvantage": "Disadvantage"}
    ax.set_title(f"Frosthaven Modifier Distribution — {title_map[current_mode]}", fontsize=16 * font_scale)
    ax.set_ylabel("Probability (%)", fontsize=10 * font_scale)

    ymax = max(values) if values else 0
    y_top = max(5, ymax * 1.25 + 1)
    ax.set_ylim(0, y_top)

    for bar, value in zip(bars, values):
        if value + 0.25 > y_top * 0.9:
            ax.text(
                bar.get_x() + bar.get_width() / 2, value - y_top * 0.04,
                f"{value:.1f}%", ha="center", va="top", fontsize=9 * font_scale,
                color="white", fontweight="bold"
            )
        else:
            ax.text(
                bar.get_x() + bar.get_width() / 2, value + 0.25,
                f"{value:.1f}%", ha="center", fontsize=9 * font_scale
            )

    for label in ORDER:
        mod = modifiers[label]
        total = current_count(label)

        arrow = "▲" if mod > 0 else ("▼" if mod < 0 else "")
        row_text[label]["mod"].set_text(f"{mod} {arrow}".strip())
        row_text[label]["total"].set_text(str(total))

        if label.startswith(("0", "-")):
            mod_color = "#aa0000" if mod > 0 else ("#00aa00" if mod < 0 else "black")
        else:
            mod_color = "#00aa00" if mod > 0 else ("#aa0000" if mod < 0 else "black")

        if total == 0:
            row_text[label]["card"].set_text(strike(label))
            for key in ("card", "orig", "mod", "total"):
                row_text[label][key].set_color("0.6")
        else:
            row_text[label]["card"].set_text(label)
            row_text[label]["card"].set_color("black")
            row_text[label]["orig"].set_color("black")
            row_text[label]["total"].set_color("black")
            row_text[label]["mod"].set_color(mod_color)

        can_decrement = current_count(label) - 1 >= (1 if label in ("0 (miss)", "2x") else 0)
        set_button_state(minus_buttons[label], can_decrement)
        set_button_state(plus_buttons[label], True)
        set_button_state(reset_buttons[label], mod != 0)

    selected_y = table_top - ORDER.index(selected_label) * row_gap
    selection_marker.set_position((0.963, selected_y))

    miss_pct, double_pct, avg, p_non_negative, cumul = summary_stats(deck, current_mode)
    p_hit = 100 - miss_pct

    order_keys = ["-2", "-1", "+0", "+1", "+2", "+3"]

    line_items = [("P(Hit)  ", p_hit)]
    for k in order_keys:
        if k in ("-2", "-1"):
            label = f"P(>  {k:>2})"
        else:
            shifted = f"+{int(k[1:]) + 1}"
            label = f"P(>= {shifted:>2})"
        line_items.append((label, cumul[k]))

    cumul_lines = []
    prev = None
    for label, val in line_items:
        if prev is None:
            cumul_lines.append(f"{label} : {val:5.1f}%")
        else:
            delta = abs(prev - val)
            cumul_lines.append(f"{label} : {val:5.1f}%   (Δ {delta:4.1f})")
        prev = val
    cumul_block = "\n".join(cumul_lines)

    left_block = (
        f"Deck Size       : {len(deck)}\n\n"
        f"Miss            : {miss_pct:.1f}%\n"
        f"Double          : {double_pct:.1f}%\n"
        f"Avg Modifier    : {avg:+.2f}\n\n"
        f"P(+0 or higher) : {p_non_negative:.1f}%"
    )

    stats_text_left.set_text(left_block)
    stats_text_right.set_text(cumul_block)

    set_button_state(undo_btn, bool(undo_stack))
    set_button_state(redo_btn, bool(redo_stack))

    fig.canvas.draw_idle()

# ------------------------------------------------------------
# Advantage / disadvantage
# ------------------------------------------------------------

def update_mode(label):
    global current_mode
    current_mode = label.split()[0].lower()
    draw()

radio.on_clicked(update_mode)

# ------------------------------------------------------------
# Card modifier controls (minus / plus / per-row reset)
# ------------------------------------------------------------

buttons = []
reset_buttons = {}
minus_buttons = {}
plus_buttons = {}

def apply_modify(label, delta):
    new_mod = modifiers[label] + delta

    if label == "0 (miss)" or label == "2x":
        allowed = ORIGINAL_COUNTS[label] + new_mod >= 1
    else:
        allowed = ORIGINAL_COUNTS[label] + new_mod >= 0

    if allowed:
        push_undo()
        modifiers[label] = new_mod
        draw()


def modify_card(label, delta):
    def callback(_):
        apply_modify(label, delta)
    return callback


def apply_reset(label):
    if modifiers[label] != 0:
        push_undo()
        modifiers[label] = 0
        draw()


def reset_card(label):
    def callback(_):
        apply_reset(label)
    return callback

def move_selection(delta):
    global selected_label
    idx = ORDER.index(selected_label)
    idx = (idx + delta) % len(ORDER)
    selected_label = ORDER[idx]
    draw()

def select_row(index):
    global selected_label
    if 0 <= index < len(ORDER):
        selected_label = ORDER[index]
        draw()

reset_x = 0.877
minus_x = 0.903
plus_x = 0.933
reset_btn_w = 0.020
action_btn_w = 0.024

for i, label in enumerate(ORDER):
    y = table_top - i * row_gap - 0.008

    r_ax = plt.axes([reset_x, y, reset_btn_w, 0.024])
    m_ax = plt.axes([minus_x, y, action_btn_w, 0.024])
    p_ax = plt.axes([plus_x, y, action_btn_w, 0.024])

    r_btn = Button(r_ax, "↺", color=ACTIVE_BTN_COLOR, hovercolor=ACTIVE_BTN_HOVER)
    m_btn = Button(m_ax, "-", color=ACTIVE_BTN_COLOR, hovercolor=ACTIVE_BTN_HOVER)
    p_btn = Button(p_ax, "+", color=ACTIVE_BTN_COLOR, hovercolor=ACTIVE_BTN_HOVER)

    r_btn.on_clicked(reset_card(label))
    m_btn.on_clicked(modify_card(label, -1))
    p_btn.on_clicked(modify_card(label, 1))

    reset_buttons[label] = r_btn
    minus_buttons[label] = m_btn
    plus_buttons[label] = p_btn

    buttons.extend([r_btn, m_btn, p_btn])

# ------------------------------------------------------------
# Reset all / Undo / Redo / Export
# ------------------------------------------------------------

def reset_deck(_):
    if any(v != 0 for v in modifiers.values()):
        push_undo()
        for label in modifiers:
            modifiers[label] = 0
        draw()


def show_status(msg):
    status_text.set_text(msg)
    fig.canvas.draw_idle()


def undo_action(_):
    if not undo_stack:
        show_status("Nothing to undo")
        return
    current = snapshot()
    redo_stack.append(current)
    prev = undo_stack.pop()
    for label in ORDER:
        modifiers[label] = prev.get(label, 0)
    draw()
    show_status(f"Undo: {describe_diff(current, prev)}")


def redo_action(_):
    if not redo_stack:
        show_status("Nothing to redo")
        return
    current = snapshot()
    undo_stack.append(current)
    nxt = redo_stack.pop()
    for label in ORDER:
        modifiers[label] = nxt.get(label, 0)
    draw()
    show_status(f"Redo: {describe_diff(current, nxt)}")


def export_chart(_):
    fig.savefig("frosthaven_modifier_chart.png", dpi=200, bbox_inches="tight")
    show_status("Exported chart to frosthaven_modifier_chart.png")

btn_row_y = 0.03
btn_h = 0.04
btn_w = 0.072
gap = 0.006
x0 = 0.665

reset_all_ax = plt.axes([x0, btn_row_y, btn_w, btn_h])
undo_ax = plt.axes([x0 + (btn_w + gap), btn_row_y, btn_w, btn_h])
redo_ax = plt.axes([x0 + 2 * (btn_w + gap), btn_row_y, btn_w, btn_h])
export_ax = plt.axes([x0 + 3 * (btn_w + gap), btn_row_y, btn_w, btn_h])

reset_all_btn = Button(reset_all_ax, "Reset All\n(Ctrl+R)", color=ACTIVE_BTN_COLOR, hovercolor=ACTIVE_BTN_HOVER)
undo_btn = Button(undo_ax, "Undo\n(Ctrl+Z)", color=ACTIVE_BTN_COLOR, hovercolor=ACTIVE_BTN_HOVER)
redo_btn = Button(redo_ax, "Redo\n(Ctrl+Y)", color=ACTIVE_BTN_COLOR, hovercolor=ACTIVE_BTN_HOVER)
export_btn = Button(export_ax, "Export PNG\n(Ctrl+P)", color=ACTIVE_BTN_COLOR, hovercolor=ACTIVE_BTN_HOVER)

for btn in (reset_all_btn, undo_btn, redo_btn, export_btn):
    btn.label.set_fontsize(8)

reset_all_btn.on_clicked(reset_deck)
undo_btn.on_clicked(undo_action)
redo_btn.on_clicked(redo_action)
export_btn.on_clicked(export_chart)

status_text = fig.text(x0, btn_row_y + btn_h + 0.008, "", fontsize=9, color="#555555", style="italic")

# ------------------------------------------------------------
# Keyboard shortcuts
# ------------------------------------------------------------

hotkeys_to_free = ["left", "right", "r", "c", "z", "x"] + [str(n) for n in range(1, 10)]

for keymap_name in plt.rcParams:
    if keymap_name.startswith("keymap."):
        plt.rcParams[keymap_name] = [
            k for k in plt.rcParams[keymap_name] if k not in hotkeys_to_free
        ]

def on_key(event):
    if event.key == "ctrl+z":
        undo_action(None)
    elif event.key == "ctrl+y":
        redo_action(None)
    elif event.key == "ctrl+r":
        reset_deck(None)
    elif event.key == "ctrl+p":
        export_chart(None)
    elif event.key == "z":
        radio.set_active(0)
    elif event.key == "x":
        radio.set_active(1)
    elif event.key == "c":
        radio.set_active(2)
    elif event.key in [str(n) for n in range(1, 10)]:
        select_row(int(event.key) - 1)
    elif event.key == "up":
        move_selection(-1)
    elif event.key == "down":
        move_selection(1)
    elif event.key == "left":
        apply_modify(selected_label, -1)
    elif event.key == "right":
        apply_modify(selected_label, 1)
    elif event.key == "r":
        apply_reset(selected_label)

fig.canvas.mpl_connect("key_press_event", on_key)

# ------------------------------------------------------------
# Note
# ------------------------------------------------------------

fig.text(
    0.07, 0.02,
    "Note: Modifier cannot reduce a card count below 0. Misses and Doubles cannot go below 1.",
    fontsize=9, style="italic"
)

# ------------------------------------------------------------
# Start
# ------------------------------------------------------------

capture_base_fontsizes()
fig.canvas.mpl_connect("resize_event", on_resize)

draw()
plt.show()