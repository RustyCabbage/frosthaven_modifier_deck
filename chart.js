/*
 * chart.js — paints the modifier-distribution bar chart onto a 2D canvas
 * context.
 *
 * paintChart() only touches the CanvasRenderingContext2D it's given and a
 * plain-data distribution object — no `document`/`window`/DOM element
 * access. That keeps it usable for both the on-screen <canvas> (app.js)
 * and the fixed-size offscreen canvas used for PNG export, from the same
 * code path, and made it possible to unit-render this file directly with
 * node-canvas while building it.
 *
 * Visual note: the chart panel intentionally stays light/near-white
 * (unlike the rest of the page's dark theme) so all five exact COLORS
 * values — including the fairly dark "#008300" double green — keep the
 * contrast they were designed with, rather than washing out on a dark
 * background. Framed in the page's dark theme, it reads as a lit
 * display panel rather than an inconsistency.
 */

const CHART_BG = "#f7f9fb";
const CHART_GRID = "rgba(20, 30, 40, 0.12)";
const CHART_AXIS = "rgba(20, 30, 40, 0.55)";
const CHART_TEXT = "#2a333d";
const CHART_TEXT_MUTED = "#5b6672";
const CHART_TITLE_ACCENT = "#2fb8cf";

const TITLE_MAP = {
  normal: "Normal Draw",
  advantage: "Advantage",
  disadvantage: "Disadvantage",
};

// "Nice" gridline step for a 0..top range, aiming for ~5 lines.
function niceStep(top) {
  if (top <= 0) return 1;
  const rough = top / 5;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rough)));
  const residual = rough / magnitude;
  let step;
  if (residual > 5) step = 10 * magnitude;
  else if (residual > 2) step = 5 * magnitude;
  else if (residual > 1) step = 2 * magnitude;
  else step = magnitude;
  return step;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cssWidth  logical (CSS-pixel) width to paint within
 * @param {number} cssHeight logical (CSS-pixel) height to paint within
 * @param {Object<string,number>} dist  label -> percentage (0-100), keys = ORDER
 * @param {"normal"|"advantage"|"disadvantage"} mode
 */
function paintChart(ctx, cssWidth, cssHeight, dist, mode) {
  const scale = clamp(cssWidth / 620, 0.7, 1.45);
  const fontStack = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

  // Font sizes are floored in absolute px, not just scaled down, so text
  // stays legible no matter how the container is squeezed. Margins are
  // then derived from those sizes rather than guessed independently, so
  // the two stay in sync.
  const tickFontSize = Math.max(9, Math.round(11 * scale));
  const barLabelFontSize = Math.max(9, Math.round(10.5 * scale));
  const axisTickLabelFontSize = Math.max(9, Math.round(11 * scale));
  const axisTitleFontSize = Math.max(9, Math.round(10.5 * scale));
  const titleFontSize = Math.max(12, Math.round(15 * scale));

  ctx.clearRect(0, 0, cssWidth, cssHeight);
  ctx.fillStyle = CHART_BG;
  ctx.fillRect(0, 0, cssWidth, cssHeight);

  const values = ORDER.map((label) => dist[label] || 0);
  const ymax = Math.max(0, ...values);
  const yTop = Math.max(5, ymax * 1.25 + 1);

  const marginLeft = 22 + tickFontSize * 1.9;
  const marginRight = 12;
  const marginTop = titleFontSize + 22;
  const marginBottom = axisTickLabelFontSize + 22;

  const plotX = marginLeft;
  const plotY = marginTop;
  const plotW = Math.max(10, cssWidth - marginLeft - marginRight);
  const plotH = Math.max(10, cssHeight - marginTop - marginBottom);

  // ---- gridlines + y-axis ticks ----
  const step = niceStep(yTop);
  ctx.lineWidth = 1;
  ctx.font = `${tickFontSize}px ${fontStack}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";

  for (let v = 0; v <= yTop + 1e-9; v += step) {
    const y = plotY + plotH - (v / yTop) * plotH;
    ctx.strokeStyle = CHART_GRID;
    ctx.beginPath();
    ctx.moveTo(plotX, y);
    ctx.lineTo(plotX + plotW, y);
    ctx.stroke();
    ctx.fillStyle = CHART_TEXT_MUTED;
    ctx.fillText(String(Math.round(v)), plotX - 8, y);
  }

  // ---- axis baseline ----
  ctx.strokeStyle = CHART_AXIS;
  ctx.beginPath();
  ctx.moveTo(plotX, plotY + plotH);
  ctx.lineTo(plotX + plotW, plotY + plotH);
  ctx.stroke();

  // ---- bars ----
  const n = ORDER.length;
  const slot = plotW / n;
  const barW = slot * 0.72;

  ORDER.forEach((label, i) => {
    const value = dist[label] || 0;
    const barH = yTop > 0 ? (value / yTop) * plotH : 0;
    const x = plotX + i * slot + (slot - barW) / 2;
    const y = plotY + plotH - barH;

    ctx.fillStyle = COLORS[label];
    ctx.fillRect(x, y, barW, Math.max(0, barH));

    const text = `${value.toFixed(1)}%`;
    const insideBar = value + 0.25 > yTop * 0.9;

    ctx.textAlign = "center";
    if (insideBar) {
      // White text alone has uneven contrast across the five exact bar
      // colors (some are light/mid-tone). A soft dark halo behind it
      // keeps the label readable on every bar color without altering
      // those colors themselves.
      ctx.font = `bold ${barLabelFontSize}px ${fontStack}`;
      ctx.textBaseline = "top";
      ctx.lineJoin = "round";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(0, 0, 0, 0.45)";
      ctx.strokeText(text, x + barW / 2, y + 4);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(text, x + barW / 2, y + 4);
    } else {
      ctx.fillStyle = CHART_TEXT;
      ctx.font = `${barLabelFontSize}px ${fontStack}`;
      ctx.textBaseline = "alphabetic";
      ctx.fillText(text, x + barW / 2, y - 5);
    }

    ctx.fillStyle = CHART_TEXT_MUTED;
    ctx.font = `${axisTickLabelFontSize}px ${fontStack}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(XAXIS_LABELS[label], x + barW / 2, plotY + plotH + 8);
  });

  // ---- title ----
  ctx.fillStyle = CHART_TITLE_ACCENT;
  ctx.fillRect(0, 0, 4, marginTop - 10);
  ctx.fillStyle = CHART_TEXT;
  ctx.font = `600 ${titleFontSize}px ${fontStack}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(`Frosthaven Modifier Distribution — ${TITLE_MAP[mode]}`, 13, 6);

  // ---- y-axis label ----
  ctx.save();
  ctx.translate(Math.max(11, axisTitleFontSize), plotY + plotH / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = CHART_TEXT_MUTED;
  ctx.font = `${axisTitleFontSize}px ${fontStack}`;
  ctx.fillText("Probability (%)", 0, 0);
  ctx.restore();
}
