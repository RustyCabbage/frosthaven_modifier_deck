/*
 * app.js — state, DOM rendering, and event wiring for the Frosthaven
 * Modifier Deck page.
 *
 * Depends on globals defined by logic.js (deck data + pure math) and
 * chart.js (paintChart). Loaded last, as a plain <script>.
 */

(function () {
  "use strict";

  // -------------------------------------------------------------------
  // State
  // -------------------------------------------------------------------

  let modifiers = Object.fromEntries(ORDER.map((l) => [l, 0]));
  let selectedLabel = "+0";
  let currentMode = "normal"; // "normal" | "advantage" | "disadvantage"
  let undoStack = [];
  let redoStack = [];

  // -------------------------------------------------------------------
  // DOM references
  // -------------------------------------------------------------------

  const chartCanvas = document.getElementById("chart-canvas");
  const chartWrap = document.querySelector(".chart-wrap");
  const appRoot = document.querySelector(".app");
  const tableBody = document.getElementById("deck-table-body");
  const statsLeft = document.getElementById("stats-left");
  const statsRight = document.getElementById("stats-right");
  const statusText = document.getElementById("status-text");
  const modeButtons = Array.from(document.querySelectorAll(".segmented__btn"));
  const btnResetAll = document.getElementById("btn-reset-all");
  const btnUndo = document.getElementById("btn-undo");
  const btnRedo = document.getElementById("btn-redo");
  const btnExport = document.getElementById("btn-export");

  // -------------------------------------------------------------------
  // Undo / redo plumbing
  // -------------------------------------------------------------------

  function snapshot() {
    return { ...modifiers };
  }

  function pushUndo() {
    undoStack.push(snapshot());
    redoStack = [];
  }

  function showStatus(msg) {
    statusText.textContent = msg;
  }

  // -------------------------------------------------------------------
  // Actions — each mirrors a function from the Python tool 1:1
  // -------------------------------------------------------------------

  function applyModify(label, delta) {
    selectedLabel = label;
    const newMod = modifiers[label] + delta;
    if (isModifyAllowed(label, newMod)) {
      pushUndo();
      modifiers[label] = newMod;
    }
    render();
  }

  function applyReset(label) {
    selectedLabel = label;
    if (modifiers[label] !== 0) {
      pushUndo();
      modifiers[label] = 0;
    }
    render();
  }

  function resetAll() {
    if (ORDER.some((l) => modifiers[l] !== 0)) {
      pushUndo();
      for (const l of ORDER) modifiers[l] = 0;
      render();
    }
    // Matches the Python tool: a no-op reset shows no status message and
    // doesn't touch the undo stack.
  }

  function undo() {
    if (undoStack.length === 0) {
      showStatus("Nothing to undo");
      return;
    }
    const current = snapshot();
    redoStack.push(current);
    const prev = undoStack.pop();
    for (const l of ORDER) modifiers[l] = prev[l] ?? 0;
    render();
    showStatus(`Undo: ${describeDiff(current, prev)}`);
  }

  function redo() {
    if (redoStack.length === 0) {
      showStatus("Nothing to redo");
      return;
    }
    const current = snapshot();
    undoStack.push(current);
    const next = redoStack.pop();
    for (const l of ORDER) modifiers[l] = next[l] ?? 0;
    render();
    showStatus(`Redo: ${describeDiff(current, next)}`);
  }

  function setMode(mode) {
    currentMode = mode;
    render();
  }

  function selectRow(index) {
    if (index >= 0 && index < ORDER.length) {
      selectedLabel = ORDER[index];
      render();
    }
  }

  function moveSelection(delta) {
    const idx = ORDER.indexOf(selectedLabel);
    const next = ((idx + delta) % ORDER.length + ORDER.length) % ORDER.length;
    selectedLabel = ORDER[next];
    render();
  }

  // Fallback used if html2canvas isn't available (e.g. the CDN request
  // failed) or its capture throws: renders just the chart, at a fixed
  // high resolution independent of the current window size.
  function exportChartOnly(reason) {
    const EXPORT_W = 1400;
    const EXPORT_H = 875; // 16:10, matches the on-screen aspect ratio
    const offscreen = document.createElement("canvas");
    offscreen.width = EXPORT_W * 1.5;
    offscreen.height = EXPORT_H * 1.5;
    const ctx = offscreen.getContext("2d");
    ctx.setTransform(1.5, 0, 0, 1.5, 0, 0);

    const deck = buildDeckCounts(modifiers);
    const dist = distribution(deck, currentMode);
    paintChart(ctx, EXPORT_W, EXPORT_H, dist, currentMode);

    const link = document.createElement("a");
    link.download = "frosthaven-modifier-chart.png";
    link.href = offscreen.toDataURL("image/png");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showStatus(reason || "Exported chart as frosthaven-modifier-chart.png");
  }

  async function exportPNG() {
    if (typeof window.html2canvas !== "function") {
      exportChartOnly("Full-page export unavailable — exported chart only");
      return;
    }

    btnExport.disabled = true;
    showStatus("Preparing export\u2026");

    try {
      if (window.document.fonts && window.document.fonts.ready) {
        await window.document.fonts.ready;
      }
      const rendered = await window.html2canvas(appRoot, {
        backgroundColor: "#0b111b",
        scale: Math.max(2, window.devicePixelRatio || 1),
      });
      const link = document.createElement("a");
      link.download = "frosthaven-modifier-deck.png";
      link.href = rendered.toDataURL("image/png");
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showStatus("Exported page as frosthaven-modifier-deck.png");
    } catch (err) {
      exportChartOnly("Full-page export failed — exported chart only");
    } finally {
      btnExport.disabled = false;
    }
  }

  // -------------------------------------------------------------------
  // Rendering — table
  // -------------------------------------------------------------------

  function renderTable(deck) {
    tableBody.innerHTML = "";

    ORDER.forEach((label, index) => {
      const mod = modifiers[label];
      const total = deck[label];
      const isSelected = label === selectedLabel;
      const isEmpty = total === 0;

      const tr = document.createElement("tr");
      if (isSelected) tr.classList.add("selected");
      if (isEmpty) tr.classList.add("empty");

      // Card
      const tdCard = document.createElement("td");
      tdCard.className = "cell-card";
      tdCard.textContent = label;
      tdCard.title = `Select this row (${index + 1})`;
      tdCard.addEventListener("click", () => selectRow(index));
      tr.appendChild(tdCard);

      // Original
      const tdOrig = document.createElement("td");
      tdOrig.className = "cell-num";
      tdOrig.textContent = String(ORIGINAL_COUNTS[label]);
      tr.appendChild(tdOrig);

      // Modifier
      const tdMod = document.createElement("td");
      tdMod.className = "cell-num cell-mod";
      const arrow = mod > 0 ? " \u25B2" : mod < 0 ? " \u25BC" : "";
      tdMod.textContent = `${mod}${arrow}`;
      if (!isEmpty) {
        if (mod > 0) tdMod.style.color = BAD_GROUP.has(label) ? "var(--mod-bad)" : "var(--mod-good)";
        else if (mod < 0) tdMod.style.color = BAD_GROUP.has(label) ? "var(--mod-good)" : "var(--mod-bad)";
      }
      tr.appendChild(tdMod);

      // Total
      const tdTotal = document.createElement("td");
      tdTotal.className = "cell-num";
      tdTotal.textContent = String(total);
      tr.appendChild(tdTotal);

      // Actions
      const tdActions = document.createElement("td");
      tdActions.className = "cell-actions";

      const floor = floorFor(label);
      const canDecrement = total - 1 >= floor;

      const btnReset = document.createElement("button");
      btnReset.type = "button";
      btnReset.className = "btn-action btn-reset";
      btnReset.textContent = "\u21BA";
      btnReset.setAttribute("aria-label", `Reset ${label} to original count`);
      btnReset.disabled = mod === 0;
      btnReset.addEventListener("click", () => applyReset(label));

      const btnMinus = document.createElement("button");
      btnMinus.type = "button";
      btnMinus.className = "btn-action btn-minus";
      btnMinus.textContent = "\u2212";
      btnMinus.setAttribute("aria-label", `Decrease ${label} count`);
      btnMinus.disabled = !canDecrement;
      btnMinus.addEventListener("click", () => applyModify(label, -1));

      const btnPlus = document.createElement("button");
      btnPlus.type = "button";
      btnPlus.className = "btn-action btn-plus";
      btnPlus.textContent = "+";
      btnPlus.setAttribute("aria-label", `Increase ${label} count`);
      btnPlus.addEventListener("click", () => applyModify(label, 1));

      tdActions.append(btnReset, btnMinus, btnPlus);
      tr.appendChild(tdActions);

      // Selection marker
      const tdMarker = document.createElement("td");
      tdMarker.className = "cell-marker";
      if (isSelected) {
        const marker = document.createElement("span");
        marker.className = "marker-shape";
        tdMarker.appendChild(marker);
      }
      tr.appendChild(tdMarker);

      tableBody.appendChild(tr);
    });
  }

  // -------------------------------------------------------------------
  // Rendering — statistics
  // -------------------------------------------------------------------

  function formatSigned(n) {
    return (n < 0 ? "-" : "+") + Math.abs(n).toFixed(2);
  }

  function statRow(label, value, { highlight = false, delta = null } = {}) {
    const classes = ["stats-row"];
    if (highlight) classes.push("stats-row--highlight");
    const deltaHtml = delta !== null ? `<span class="delta">(\u0394 ${delta.toFixed(1)})</span>` : "";
    return `<div class="${classes.join(" ")}"><dt>${label}</dt><dd>${value}${deltaHtml}</dd></div>`;
  }

  function renderStats(deck, mode) {
    const size = deckSize(deck);
    const { missPct, doublePct, avg, pNonNegative, cumul } = summaryStats(deck, mode);

    statsLeft.innerHTML = [
      statRow("Deck Size", String(size)),
      statRow("Miss", `${missPct.toFixed(1)}%`),
      statRow("Double", `${doublePct.toFixed(1)}%`),
      statRow("Avg Modifier", formatSigned(avg)),
      statRow("P(+0 or higher)", `${pNonNegative.toFixed(1)}%`, { highlight: true }),
    ].join("");

    const lines = buildCumulativeLines(missPct, cumul);
    statsRight.innerHTML = lines
      .map((line) => statRow(line.label, `${line.value.toFixed(1)}%`, { delta: line.delta }))
      .join("");
  }

  // -------------------------------------------------------------------
  // Rendering — chart
  // -------------------------------------------------------------------

  function drawChart() {
    const deck = buildDeckCounts(modifiers);
    const dist = distribution(deck, currentMode);

    const cssWidth = chartCanvas.clientWidth;
    const cssHeight = chartCanvas.clientHeight;
    if (cssWidth === 0 || cssHeight === 0) return; // not laid out yet

    const dpr = window.devicePixelRatio || 1;
    chartCanvas.width = Math.round(cssWidth * dpr);
    chartCanvas.height = Math.round(cssHeight * dpr);

    const ctx = chartCanvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintChart(ctx, cssWidth, cssHeight, dist, currentMode);

    const modeNames = { normal: "Normal draw", advantage: "Advantage draw", disadvantage: "Disadvantage draw" };
    const summary = ORDER.map((l) => `${XAXIS_LABELS[l]} ${dist[l].toFixed(1)}%`).join(", ");
    chartCanvas.setAttribute("aria-label", `${modeNames[currentMode]} probability chart: ${summary}`);
  }

  // -------------------------------------------------------------------
  // Rendering — control states
  // -------------------------------------------------------------------

  function updateModeButtons() {
    modeButtons.forEach((btn) => {
      const active = btn.dataset.mode === currentMode;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-checked", String(active));
    });
  }

  function updateGlobalButtonStates() {
    btnUndo.disabled = undoStack.length === 0;
    btnRedo.disabled = redoStack.length === 0;
    // Reset All and Export are always enabled, matching the Python tool
    // (only Undo/Redo get their active state toggled).
  }

  // -------------------------------------------------------------------
  // Master render
  // -------------------------------------------------------------------

  function render() {
    const deck = buildDeckCounts(modifiers);
    renderTable(deck);
    renderStats(deck, currentMode);
    drawChart();
    updateModeButtons();
    updateGlobalButtonStates();
  }

  // -------------------------------------------------------------------
  // Event wiring
  // -------------------------------------------------------------------

  modeButtons.forEach((btn) => {
    btn.addEventListener("click", () => setMode(btn.dataset.mode));
  });

  btnResetAll.addEventListener("click", resetAll);
  btnUndo.addEventListener("click", undo);
  btnRedo.addEventListener("click", redo);
  btnExport.addEventListener("click", exportPNG);

  window.addEventListener("keydown", (e) => {
    const key = e.key;
    const lower = key.length === 1 ? key.toLowerCase() : key;
    const ctrl = e.ctrlKey || e.metaKey;

    if (ctrl && lower === "z") { e.preventDefault(); undo(); return; }
    if (ctrl && lower === "y") { e.preventDefault(); redo(); return; }
    if (ctrl && lower === "r") { e.preventDefault(); resetAll(); return; }
    if (ctrl && lower === "p") { e.preventDefault(); exportPNG(); return; }
    if (ctrl) return; // don't hijack other Ctrl/Cmd combos (copy, find, etc.)

    if (lower === "z") { setMode("normal"); return; }
    if (lower === "x") { setMode("advantage"); return; }
    if (lower === "c") { setMode("disadvantage"); return; }
    if (/^[1-9]$/.test(lower)) { selectRow(parseInt(lower, 10) - 1); return; }
    if (key === "ArrowUp") { e.preventDefault(); moveSelection(-1); return; }
    if (key === "ArrowDown") { e.preventDefault(); moveSelection(1); return; }
    if (key === "ArrowLeft") { e.preventDefault(); applyModify(selectedLabel, -1); return; }
    if (key === "ArrowRight") { e.preventDefault(); applyModify(selectedLabel, 1); return; }
    if (lower === "r") { applyReset(selectedLabel); return; }
  });

  // Redraw the chart whenever its container is resized (window resize,
  // sidebar reflow, orientation change, etc).
  let resizeQueued = false;
  const ro = new ResizeObserver(() => {
    if (resizeQueued) return;
    resizeQueued = true;
    requestAnimationFrame(() => {
      resizeQueued = false;
      drawChart();
    });
  });
  ro.observe(chartWrap);

  // -------------------------------------------------------------------
  // Init
  // -------------------------------------------------------------------

  render();
})();
