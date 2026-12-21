// Copyright The Marin Authors
// SPDX-License-Identifier: Apache-2.0
//
// #134 story page: one dose-response chart from dist/data.json, plus the full-suite table and a
// data table. Plain DOM and inline SVG; no external libraries.

"use strict";

const DATA_URL = "data.json";
const X_MIN = 280;
const BASE_X = 420;
const BREAK_X = 700;
const X_MAX = 120000;
const X_TICKS = [1000, 3162, 10000, 31623, 100000];
const X_LABELS = ["1k", "3.2k", "10k", "32k", "100k"];
const SHORT = {
  swe100: "SWE-100",
  bfcl: "BFCL",
  aime: "AIME",
  tb2: "TB2",
  imo_answer: "IMO-A",
  imo_proof: "IMO-P",
  healthbench: "HealthBench",
  swebench_pro: "Pro V2",
  swebench_science: "SWE-Sci",
  paperbench: "PaperBench",
};
const MODEL_LABELS = {
  "base-1005": "10/05 SFT",
  "p1-n31623": "Phase 1 31.6k",
  "p3-pooled-nmax": "Phase 3 pooled max",
};
const Z = 1.96;

const state = {
  mixes: new Set(),
  evals: new Set(),
  include1000: false,
  preset: "all",
  sort: "p1-n31623",
  showCutoff: true,
};

let data = null;
let mixesById = new Map();
let evalsById = new Map();
let pointIndex = [];
let dark = false;
let lastWidth = 0;
const tooltip = document.getElementById("tooltip");

// ---------- formatting ----------

function pct(fraction, digits = 1) {
  if (fraction === null || fraction === undefined) return "—";
  const value = 100 * fraction;
  if (value > 0 && value < 0.05) return "<0.1%";
  return `${value.toFixed(digits)}%`;
}

function pp(value, digits = 1) {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${value < 0 ? "−" : "+"}${Math.abs(value).toFixed(digits)}`;
}

function esc(text) {
  return String(text).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}

function mixColour(mix) {
  return dark && mix.color_dark ? mix.color_dark : mix.color;
}

// ---------- statistics ----------

function wilson(successes, n) {
  if (!n) return [0, 0];
  const p = Math.min(1, Math.max(0, successes / n));
  const denominator = 1 + (Z * Z) / n;
  const centre = p + (Z * Z) / (2 * n);
  const margin = Z * Math.sqrt((p * (1 - p)) / n + (Z * Z) / (4 * n * n));
  return [Math.max(0, (centre - margin) / denominator), Math.min(1, (centre + margin) / denominator)];
}

function niceCeil(value) {
  if (!(value > 0)) return 1;
  const exponent = Math.floor(Math.log10(value));
  const unit = 10 ** exponent;
  const fraction = value / unit;
  for (const step of [1, 2, 2.5, 5, 10]) {
    if (fraction <= step) return step * unit;
  }
  return 10 * unit;
}

function tickValues(low, high, target) {
  const span = high - low;
  if (!(span > 0)) return [low];
  const candidates = [0.5, 1, 2, 2.5, 5, 10, 20, 25, 50, 100];
  let step = candidates[candidates.length - 1];
  for (const candidate of candidates) {
    if (span / candidate <= target + 0.5) {
      step = candidate;
      break;
    }
  }
  const ticks = [];
  for (let value = Math.ceil(low / step) * step; value <= high + 1e-9; value += step) {
    ticks.push(Number(value.toFixed(6)));
  }
  return ticks;
}

// ---------- data access ----------

function hasPoints(evalId) {
  return data.points.some((point) => point.eval === evalId);
}

function pointsFor(evalId, mixId) {
  return data.points
    .filter((point) => point.eval === evalId && point.mix === mixId)
    .sort((a, b) => a.traces - b.traces);
}

function usedInFit(point, mixId) {
  if (point.isBase) return false;
  return point.sealed && (mixId === "p2b" || state.include1000 || point.traces > 1000);
}

function seriesList() {
  const series = [];
  for (const evalEntry of data.evals) {
    if (!state.evals.has(evalEntry.id) || !hasPoints(evalEntry.id)) continue;
    for (const mix of data.mixes) {
      if (!state.mixes.has(mix.id)) continue;
      const points = pointsFor(evalEntry.id, mix.id);
      if (!points.length) continue;
      const baseInfo = points[0].base || evalEntry.base;
      const basePoint = {
        ...baseInfo,
        isBase: true,
        traces: BASE_X,
        dose: "base",
        sealed: true,
        targeted: points[0].targeted,
        cutoff: null,
        protocol: points[0].protocol,
      };
      series.push({ mix, evalEntry, points: [basePoint, ...points], base: baseInfo.score });
    }
  }
  return series;
}

function shortBenchmark(evalEntry) {
  return SHORT[evalEntry.id] || evalEntry.title;
}

// ---------- chart ----------

function xPosition(traces, inner) {
  const low = Math.log10(X_MIN);
  const high = Math.log10(X_MAX);
  return inner.left + ((Math.log10(traces) - low) / (high - low)) * inner.width;
}

function markerMarkup(shape, x, y, colour, filled, radius) {
  const fill = filled ? colour : "none";
  const cx = x.toFixed(1);
  const cy = y.toFixed(1);
  if (shape === "square") {
    return `<rect x="${(x - radius).toFixed(1)}" y="${(y - radius).toFixed(1)}" width="${radius * 2}" height="${radius * 2}" fill="${fill}" stroke="${colour}" stroke-width="1.6"/>`;
  }
  if (shape === "triangle") {
    const height = radius * 1.2;
    return `<path d="M ${cx} ${(y - height).toFixed(1)} L ${(x + height).toFixed(1)} ${(y + height * 0.8).toFixed(1)} L ${(x - height).toFixed(1)} ${(y + height * 0.8).toFixed(1)} Z" fill="${fill}" stroke="${colour}" stroke-width="1.6"/>`;
  }
  if (shape === "diamond") {
    const height = radius * 1.3;
    return `<path d="M ${cx} ${(y - height).toFixed(1)} L ${(x + height).toFixed(1)} ${cy} L ${cx} ${(y + height).toFixed(1)} L ${(x - height).toFixed(1)} ${cy} Z" fill="${fill}" stroke="${colour}" stroke-width="1.6"/>`;
  }
  return `<circle cx="${cx}" cy="${cy}" r="${radius}" fill="${fill}" stroke="${colour}" stroke-width="1.6"/>`;
}

function pooledLine(series) {
  const xs = [];
  const ys = [];
  let minTraces = Infinity;
  let maxTraces = -Infinity;
  for (const entry of series) {
    for (const point of entry.points) {
      if (point.isBase) continue;
      minTraces = Math.min(minTraces, point.traces);
      maxTraces = Math.max(maxTraces, point.traces);
      if (!usedInFit(point, entry.mix.id)) continue;
      xs.push(Math.log10(point.traces));
      ys.push(100 * (point.score - entry.base));
    }
  }
  const n = xs.length;
  if (n < 3) return { r2: null, slope: null, n, minTraces, maxTraces };
  const sx = xs.reduce((sum, value) => sum + value, 0);
  const sy = ys.reduce((sum, value) => sum + value, 0);
  const sxx = xs.reduce((sum, value) => sum + value * value, 0);
  const sxy = xs.reduce((sum, value, index) => sum + value * ys[index], 0);
  const denominator = n * sxx - sx * sx;
  if (denominator === 0) return { r2: null, slope: null, n, minTraces, maxTraces };
  const slope = (n * sxy - sx * sy) / denominator;
  const intercept = (sy - slope * sx) / n;
  let ssRes = 0;
  let ssTot = 0;
  const mean = sy / n;
  for (let index = 0; index < n; index += 1) {
    const predicted = intercept + slope * xs[index];
    ssRes += (ys[index] - predicted) ** 2;
    ssTot += (ys[index] - mean) ** 2;
  }
  const r2 = ssTot > 0 ? 1 - ssRes / ssTot : null;
  return { r2, slope, intercept, n, minTraces, maxTraces };
}

function olsR2(xs, ys) {
  const n = xs.length;
  if (n < 3) return null;
  const mx = xs.reduce((sum, value) => sum + value, 0) / n;
  const my = ys.reduce((sum, value) => sum + value, 0) / n;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (let index = 0; index < n; index += 1) {
    sxx += (xs[index] - mx) ** 2;
    sxy += (xs[index] - mx) * (ys[index] - my);
    syy += (ys[index] - my) ** 2;
  }
  if (sxx === 0 || syy === 0) return null;
  return (sxy * sxy) / (sxx * syy);
}

// Mean of grouped R² values: each group is fitted on its own, using the same points as the overall fit;
// groups with fewer than three fitted points or two distinct doses are skipped.
function meanGroupedR2(series, groupKey, keepGroup = () => true) {
  const groups = new Map();
  for (const entry of series) {
    for (const point of entry.points) {
      if (!usedInFit(point, entry.mix.id)) continue;
      const key = groupKey(point, entry);
      if (!keepGroup(key)) continue;
      if (!groups.has(key)) groups.set(key, { xs: [], ys: [] });
      const bucket = groups.get(key);
      bucket.xs.push(Math.log10(point.traces));
      bucket.ys.push(100 * (point.score - entry.base));
    }
  }
  const values = [];
  for (const { xs, ys } of groups.values()) {
    const r2 = olsR2(xs, ys);
    if (r2 !== null) values.push(r2);
  }
  if (!values.length) return { mean: null, count: 0 };
  return { mean: values.reduce((sum, value) => sum + value, 0) / values.length, count: values.length };
}

function implementationOf(point, entry) {
  return point.eval_original || entry.evalEntry.id;
}

function implementationAndBase(point, entry) {
  return `${implementationOf(point, entry)}|${entry.mix.base_name}`;
}

// A benchmark implementation is climbed when some shown mix's largest sealed dose has a Wilson 95% lower bound
// above the base score's Wilson 95% upper bound.
function climbedImplementations(series) {
  const climbed = new Set();
  for (const entry of series) {
    const sealed = entry.points.filter((point) => !point.isBase && point.sealed && point.scored);
    if (!sealed.length) continue;
    const top = sealed[sealed.length - 1];
    const base = top.base || entry.evalEntry.base;
    if (wilson(top.successes, top.scored)[0] > wilson(base.successes, base.scored)[1]) {
      climbed.add(implementationOf(top, entry));
    }
  }
  return climbed;
}

function r2Readouts(series) {
  const climbed = climbedImplementations(series);
  return [
    ["per benchmark", meanGroupedR2(series, (point, entry) => entry.evalEntry.id)],
    ["per implementation", meanGroupedR2(series, implementationOf)],
    ["per implementation × base", meanGroupedR2(series, implementationAndBase)],
    ["climbed only", meanGroupedR2(series, implementationAndBase, (key) => climbed.has(key.split("|")[0]))],
  ];
}

function chartSvg(series, width) {
  const height = width < 640 ? 430 : 540;
  const wide = width >= 760;
  const margin = { left: 44, right: 16, top: wide ? 60 : 112, bottom: 44 };
  const inner = {
    left: margin.left,
    top: margin.top,
    width: width - margin.left - margin.right,
    height: height - margin.top - margin.bottom,
  };

  let maxValue = 1;
  let minValue = -1;
  for (const entry of series) {
    for (const point of entry.points) {
      const delta = 100 * (point.score - entry.base);
      maxValue = Math.max(maxValue, delta);
      minValue = Math.min(minValue, delta);
    }
  }
  const y1 = Math.ceil((maxValue * 1.06) / 10) * 10;
  const y0 = -Math.ceil((-minValue * 1.06) / 10) * 10;
  const yPosition = (value) => inner.top + inner.height - ((value - y0) / (y1 - y0)) * inner.height;

  const parts = [];
  const pooled = pooledLine(series);
  parts.push(
    `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(`Change from base score versus training traces for ${series.length} series`)}">`,
  );

  for (const tick of tickValues(y0, y1, wide ? 6 : 4)) {
    const y = yPosition(tick);
    const label = tick === 0 ? "0" : `${tick > 0 ? "+" : "−"}${Math.abs(tick)}`;
    parts.push(`<line class="grid-line" x1="${inner.left}" x2="${inner.left + inner.width}" y1="${y}" y2="${y}"/>`);
    parts.push(`<text class="tick-label" x="${inner.left - 6}" y="${(y + 3.4).toFixed(1)}" text-anchor="end">${label}</text>`);
  }
  const zeroY = yPosition(0);
  parts.push(`<line class="zero-line" x1="${inner.left}" x2="${inner.left + inner.width}" y1="${zeroY}" y2="${zeroY}"/>`);
  parts.push(`<text class="base-label" x="${inner.left + 4}" y="${(zeroY - 4).toFixed(1)}">base score</text>`);
  parts.push(`<text class="axis-title" x="${inner.left - 36}" y="${inner.top - 10}">accuracy vs. base</text>`);

  const r2Text = pooled.r2 === null ? "R² = —" : `R² = ${pooled.r2.toFixed(2)}`;
  const slopeText = pooled.slope === null ? "slope —" : `slope ${pp(pooled.slope)} pp/decade`;
  const readouts = r2Readouts(series)
    .filter(([, value]) => value.mean !== null)
    .map(([label, value]) => `${label} ${value.mean.toFixed(2)} (${value.count})`);
  parts.push(
    `<text class="stats-line" x="${inner.left}" y="16">${esc(`overall ${r2Text} · ${slopeText} · ${pooled.n} points`)}</text>`,
  );
  if (readouts.length) {
    const lines = wide ? [`mean R²: ${readouts.join(" · ")}`] : ["mean R²:", ...readouts];
    lines.forEach((line, index) => {
      if (line) {
        parts.push(`<text class="stats-note" x="${inner.left}" y="${31 + 13 * index}">${esc(line)}</text>`);
      }
    });
  }

  parts.push(
    `<line class="axis-line" x1="${inner.left}" x2="${inner.left + inner.width}" y1="${inner.top + inner.height}" y2="${inner.top + inner.height}"/>`,
  );
  for (const index of wide ? [0, 1, 2, 3, 4] : [0, 2, 4]) {
    const x = xPosition(X_TICKS[index], inner);
    parts.push(
      `<line class="axis-line" x1="${x}" x2="${x}" y1="${inner.top + inner.height}" y2="${inner.top + inner.height + 3}"/>`,
    );
    parts.push(
      `<text class="tick-label" x="${x}" y="${inner.top + inner.height + 14}" text-anchor="middle">${X_LABELS[index]}</text>`,
    );
  }
  const baseTickX = xPosition(BASE_X, inner);
  const breakX = xPosition(BREAK_X, inner);
  parts.push(
    `<text class="tick-label" x="${baseTickX}" y="${inner.top + inner.height + 14}" text-anchor="middle">base</text>`,
    `<line class="axis-break" x1="${breakX}" x2="${breakX}" y1="${inner.top}" y2="${inner.top + inner.height}"/>`,
    `<text class="axis-title" x="${inner.left + inner.width}" y="${inner.top + inner.height + 30}" text-anchor="end">training traces</text>`,
  );

  if (pooled.slope !== null && pooled.minTraces < pooled.maxTraces) {
    const startX = xPosition(pooled.minTraces, inner);
    const endX = xPosition(pooled.maxTraces, inner);
    const yAt = (traces) => pooled.intercept + pooled.slope * Math.log10(traces);
    parts.push(
      `<line class="pooled-fit" x1="${startX.toFixed(1)}" y1="${yPosition(yAt(pooled.minTraces)).toFixed(1)}" x2="${endX.toFixed(1)}" y2="${yPosition(yAt(pooled.maxTraces)).toFixed(1)}"/>`,
    );
  }

  for (const entry of series) {
    const colour = mixColour(entry.mix);
    const coords = entry.points.map((point) => ({
      point,
      x: xPosition(point.traces, inner),
      y: yPosition(100 * (point.score - entry.base)),
    }));

    for (const coord of coords) {
      const { point } = coord;
      if (!point.scored) continue;
      const [low, high] = wilson(point.successes, point.scored);
      parts.push(
        `<line class="err-bar" stroke="${colour}" x1="${coord.x.toFixed(1)}" x2="${coord.x.toFixed(1)}" y1="${yPosition(100 * (low - entry.base)).toFixed(1)}" y2="${yPosition(100 * (high - entry.base)).toFixed(1)}"/>`,
      );
    }

    for (const coord of coords) {
      const { point } = coord;
      pointIndex.push({ point, series: entry });
      const index = pointIndex.length - 1;
      const coverage = point.assigned ? point.scored / point.assigned : 0;
      const excluded = !usedInFit(point, entry.mix.id);
      const label = `${entry.evalEntry.title}, ${entry.mix.label}, ${point.dose} traces: ${pct(point.score)}`;
      parts.push(
        `<g class="point${point.sealed ? "" : " dim"}${excluded ? " excluded" : ""}" tabindex="0" role="img" aria-label="${esc(label)}" data-point="${index}">` +
          markerMarkup(entry.mix.marker, coord.x, coord.y, colour, point.targeted, 3.7) +
          `<title>${esc(`${entry.mix.short} · ${shortBenchmark(entry.evalEntry)}: ${pct(point.score)}, ${pp(100 * (point.score - entry.base))} pp vs. base (${point.scored}/${point.assigned}, ${pct(coverage, 0)} valid)`)}</title>` +
          `</g>`,
      );
    }

  }

  parts.push(`</svg>`);
  return { svg: parts.join(""), pooled };
}

function chartTitle(evals) {
  const names = evals.map((entry) => entry.title);
  if (!names.length) return "Change from base vs. training traces";
  if (names.length === 1) return `${names[0]} vs. training traces: change from base`;
  if (names.length === 2) return `${names[0]} and ${names[1]} vs. training traces: change from base`;
  if (names.length === 3) return `${names[0]}, ${names[1]} and ${names[2]} vs. training traces: change from base`;
  return `${names.length} benchmarks vs. training traces: change from base`;
}

function renderLegend() {
  const existing = document.querySelector(".legend");
  if (existing) existing.remove();
  const legend = document.createElement("div");
  legend.className = "legend";
  const mixItems = data.mixes
    .filter((mix) => state.mixes.has(mix.id))
    .map((mix) => {
      const colour = mixColour(mix);
      const shape =
        mix.marker === "square"
          ? `<rect x="2" y="2" width="10" height="10" fill="${colour}"/>`
          : mix.marker === "triangle"
            ? `<path d="M 7 1 L 13 12 L 1 12 Z" fill="${colour}"/>`
            : mix.marker === "diamond"
              ? `<path d="M 7 1 L 13 7 L 7 13 L 1 7 Z" fill="${colour}"/>`
              : `<circle cx="7" cy="7" r="5" fill="${colour}"/>`;
      const name = mix.url ? `<a href="${esc(mix.url)}">${esc(mix.short)}</a>` : esc(mix.short);
      return `<span class="item"><svg width="14" height="14" aria-hidden="true">${shape}</svg>${name}</span>`;
    });
  legend.innerHTML =
    mixItems.join("") +
    `<span class="item"><svg width="20" height="10" aria-hidden="true"><circle cx="6" cy="5" r="4" fill="currentColor"/></svg> filled: targeted</span>` +
    `<span class="item"><svg width="20" height="10" aria-hidden="true"><circle cx="6" cy="5" r="4" fill="none" stroke="currentColor" stroke-width="1.5"/></svg> open: held out</span>` +
    `<span class="item"><svg width="12" height="12" aria-hidden="true"><line x1="1" y1="6" x2="11" y2="6" stroke="currentColor" stroke-width="1.6"/></svg> 0 = base score</span>`;
  document.querySelector(".plot-col").appendChild(legend);
}

function renderChart() {
  pointIndex = [];
  const container = document.getElementById("plot");
  const series = seriesList();
  const evals = data.evals.filter(
    (entry) => state.evals.has(entry.id) && series.some((item) => item.evalEntry.id === entry.id),
  );

  if (!series.length) {
    container.innerHTML = `<p class="fine">Select at least one mix and benchmark.</p>`;
    renderLegend();
    return;
  }
  const width = Math.max(300, Math.round(container.clientWidth || 900));
  lastWidth = width;
  const { svg } = chartSvg(series, width);
  container.innerHTML = svg;
  renderLegend();
}

// ---------- tooltip ----------

function tooltipHtml(point, entry) {
  const evalEntry = entry.evalEntry;
  const coverage = point.assigned ? point.scored / point.assigned : 0;
  const [low, high] = wilson(point.successes, point.scored);
  const fitNote = point.isBase
    ? "base model: reference point, not in the fit"
    : !point.sealed
    ? "excluded: below the 90% seal"
    : entry.mix.id !== "p2b" && point.traces === 1000 && !state.include1000
      ? "excluded: 1,000-trace dose (below base, format learning)"
      : "included";
  const rows = [
    ["Dose", point.isBase ? "0 traces (base model)" : `${point.dose} traces`],
    ["Base", `${pct(entry.base)} (${entry.mix.base_name})`],
    ["Change", `${pp(100 * (point.score - entry.base))} pp`],
    ["95% interval", `${pct(low)}–${pct(high)}`],
    ["Scored", `${point.scored} of ${point.assigned} ${evalEntry.unit} (${pct(coverage, 0)})`],
    ["Seal", point.sealed ? "sealed (≥90% valid)" : "below the 90% seal"],
    ["Fit", fitNote],
    ["Cut-off", point.cutoff === null || point.cutoff === undefined ? "not recorded" : pct(point.cutoff)],
    ["Protocol", point.protocol || evalEntry.protocol],
  ];
  return (
    `<div class="t-title">${esc(evalEntry.title)}</div>` +
    `<div class="t-mix">${esc(entry.mix.label)} · ${point.targeted ? "targeted" : "held out"}</div>` +
    `<div class="t-score">${pct(point.score)}</div>` +
    `<dl>${rows.map(([key, value]) => `<dt>${key}</dt><dd>${esc(value)}</dd>`).join("")}</dl>` +
    `<code class="t-source">${esc(point.source)}</code>`
  );
}

function showTooltip(target, clientX, clientY) {
  const hit = pointIndex[Number(target.getAttribute("data-point"))];
  if (!hit) return;
  tooltip.innerHTML = tooltipHtml(hit.point, hit.series);
  tooltip.hidden = false;
  const rect = tooltip.getBoundingClientRect();
  let x = clientX + 16;
  let y = clientY + 16;
  if (x + rect.width > window.innerWidth - 8) x = clientX - rect.width - 16;
  if (y + rect.height > window.innerHeight - 8) y = clientY - rect.height - 16;
  tooltip.style.left = `${Math.max(8, x)}px`;
  tooltip.style.top = `${Math.max(8, y)}px`;
}

function hideTooltip() {
  tooltip.hidden = true;
}

// ---------- controls ----------

const PRESETS = {
  all: {
    mixes: () => data.mixes.map((mix) => mix.id),
    evals: () => data.evals.filter((entry) => hasPoints(entry.id)).map((entry) => entry.id),
  },
  p1: {
    mixes: () => ["p1"],
    evals: () => ["swe100", "bfcl", "aime", "tb2"],
  },
  p2b: {
    mixes: () => ["p2b"],
    evals: () => ["swe100"],
  },
  p3: {
    mixes: () => ["p3p", "p3d"],
    evals: () => ["imo_answer", "imo_proof", "healthbench", "tb2", "swebench_pro", "swebench_science", "paperbench"],
  },
};

function applyPreset(name) {
  const preset = PRESETS[name];
  if (!preset) return;
  state.preset = name;
  state.mixes = new Set(preset.mixes());
  state.evals = new Set(preset.evals());
  syncInputs();
  renderChart();
}

function syncInputs() {
  for (const input of document.querySelectorAll("#evals input")) {
    input.checked = state.evals.has(input.value);
  }
  for (const input of document.querySelectorAll("#mixes input")) {
    input.checked = state.mixes.has(input.value);
  }
  for (const button of document.querySelectorAll("[data-preset]")) {
    button.setAttribute("aria-pressed", String(button.getAttribute("data-preset") === state.preset));
  }
}

function markManual() {
  state.preset = null;
  for (const button of document.querySelectorAll("[data-preset]")) {
    button.setAttribute("aria-pressed", "false");
  }
}

function buildControls() {
  const evalGroup = document.getElementById("evals");
  for (const entry of data.evals) {
    if (!hasPoints(entry.id)) continue;
    const label = document.createElement("label");
    label.className = "check";
    label.innerHTML = `<input type="checkbox" value="${entry.id}" /> ${esc(entry.title)}`;
    label.querySelector("input").addEventListener("change", (event) => {
      if (event.target.checked) state.evals.add(entry.id);
      else state.evals.delete(entry.id);
      markManual();
      renderChart();
    });
    evalGroup.appendChild(label);
  }

  const mixGroup = document.getElementById("mixes");
  for (const mix of data.mixes) {
    const label = document.createElement("label");
    label.className = "check";
    label.innerHTML =
      `<input type="checkbox" value="${mix.id}" /> ` +
      `<span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${mixColour(mix)}"></span> ${esc(mix.short)}`;
    label.querySelector("input").addEventListener("change", (event) => {
      if (event.target.checked) state.mixes.add(mix.id);
      else state.mixes.delete(mix.id);
      markManual();
      renderChart();
    });
    mixGroup.appendChild(label);
  }

  for (const button of document.querySelectorAll("[data-preset]")) {
    button.addEventListener("click", () => applyPreset(button.getAttribute("data-preset")));
  }

  for (const button of document.querySelectorAll("[data-toggle-group]")) {
    button.addEventListener("click", () => {
      const none = button.hasAttribute("data-none");
      for (const entry of data.evals) {
        if (!hasPoints(entry.id)) continue;
        if (none) state.evals.delete(entry.id);
        else state.evals.add(entry.id);
      }
      markManual();
      syncInputs();
      renderChart();
    });
  }

  document.getElementById("include-1000").addEventListener("change", (event) => {
    state.include1000 = event.target.checked;
    renderChart();
  });

  const cutoff = document.getElementById("show-cutoff");
  if (cutoff) {
    cutoff.addEventListener("change", (event) => {
      state.showCutoff = event.target.checked;
      renderRegressions();
    });
  }
}

// ---------- full-suite table ----------

function renderRegressions() {
  const keys = Object.keys(data.regressions.policies[0].rows[0].values);
  const head = document.querySelector("#regression-table thead");
  const body = document.querySelector("#regression-table tbody");
  head.innerHTML =
    `<tr><th scope="col">Benchmark</th>` +
    keys
      .map((key) =>
        key === "base-1005"
          ? `<th scope="col" class="model-col">${MODEL_LABELS[key]}</th>`
          : `<th scope="col" class="model-col"><button type="button" data-sort="${key}" aria-pressed="${state.sort === key}">${MODEL_LABELS[key]}</button></th>`,
      )
      .join("") +
    `</tr>`;

  const rows = [];
  for (const policy of data.regressions.policies) {
    rows.push(
      `<tr class="policy-head"><th scope="rowgroup" colspan="${keys.length + 1}">${esc(policy.label)} · ${policy.rows.length} evaluations</th></tr>`,
    );
    const deltaOf = (row) => {
      const cell = row.values[state.sort];
      if (!cell) return Infinity;
      return cell.score - row.values["base-1005"].score;
    };
    for (const row of [...policy.rows].sort((a, b) => deltaOf(a) - deltaOf(b))) {
      const cells = keys.map((key) => {
        const cell = row.values[key];
        if (!cell) return `<td class="model-cell" title="No usable result"><span class="score">—</span></td>`;
        const delta = key === "base-1005" ? null : 100 * (cell.score - row.values["base-1005"].score);
        const deltaText =
          delta === null
            ? ""
            : `<span class="delta ${delta < -0.05 ? "down" : delta > 0.05 ? "up" : "flat"}">${pp(delta)}</span>`;
        const cutoff =
          state.showCutoff && cell.cutoff !== null && cell.cutoff !== undefined
            ? `<span class="cutoff">${pct(cell.cutoff)} cut off</span>`
            : "";
        const title = `${cell.scored} of ${cell.assigned} scored`;
        return `<td class="model-cell" title="${esc(title)}"><span class="score">${pct(cell.score)}</span>${deltaText}${cutoff}</td>`;
      });
      rows.push(`<tr><th scope="row">${esc(row.title)}</th>${cells.join("")}</tr>`);
    }
  }
  body.innerHTML = rows.join("");

  for (const button of head.querySelectorAll("button[data-sort]")) {
    button.addEventListener("click", () => {
      state.sort = button.getAttribute("data-sort");
      renderRegressions();
    });
  }

  const summaries = data.regressions.summary;
  document.getElementById("regression-note").textContent =
    `Blank cells mean the model produced no usable result. These cells come from the two policy suites and use ` +
    `different protocols from the chart. Coverage: ` +
    keys
      .filter((key) => key !== "base-1005")
      .map((key) => `${MODEL_LABELS[key]} ${summaries[key].evaluations}/48`)
      .join(", ") +
    ". Cut-off cells are blank where the record stores no length-stop rate.";
}

// ---------- data table ----------

function renderDataTable() {
  const body = document.querySelector("#data-table tbody");
  const mixOrder = (id) => data.mixes.findIndex((mix) => mix.id === id);
  const evalOrder = (id) => data.evals.findIndex((entry) => entry.id === id);
  const rows = [...data.points].sort(
    (a, b) => mixOrder(a.mix) - mixOrder(b.mix) || evalOrder(a.eval) - evalOrder(b.eval) || a.traces - b.traces,
  );
  body.innerHTML = rows
    .map((point) => {
      const mix = mixesById.get(point.mix);
      const evalEntry = evalsById.get(point.eval);
      return (
        `<tr>` +
        `<td>${esc(mix.short)}</td>` +
        `<td>${esc(evalEntry.title)}</td>` +
        `<td>${point.dose}</td>` +
        `<td class="pct">${pct(point.score)}</td>` +
        `<td>${point.scored} / ${point.assigned}</td>` +
        `<td>${point.cutoff === null || point.cutoff === undefined ? "—" : pct(point.cutoff)}</td>` +
        `<td>${point.targeted ? "yes" : "no"}</td>` +
        `<td>${point.sealed ? "yes" : "no"}</td>` +
        `</tr>`
      );
    })
    .join("");
}

// ---------- events ----------

function wirePlotEvents() {
  const plot = document.getElementById("plot");
  plot.addEventListener("pointerover", (event) => {
    const target = event.target.closest(".point");
    if (target) showTooltip(target, event.clientX, event.clientY);
  });
  plot.addEventListener("pointermove", (event) => {
    const target = event.target.closest(".point");
    if (target) showTooltip(target, event.clientX, event.clientY);
  });
  plot.addEventListener("pointerout", (event) => {
    if (event.target.closest(".point")) hideTooltip();
  });
  plot.addEventListener("focusin", (event) => {
    const target = event.target.closest(".point");
    if (!target) return;
    const rect = target.getBoundingClientRect();
    showTooltip(target, rect.left + rect.width / 2, rect.top);
  });
  plot.addEventListener("focusout", hideTooltip);
  window.addEventListener("scroll", hideTooltip, { passive: true });
}

async function main() {
  const scheme = window.matchMedia("(prefers-color-scheme: dark)");
  dark = scheme.matches;
  scheme.addEventListener("change", (event) => {
    dark = event.matches;
    renderChart();
    renderRegressions();
  });

  const response = await fetch(DATA_URL);
  if (!response.ok) throw new Error(`Could not load ${DATA_URL}: ${response.status}`);
  data = await response.json();
  mixesById = new Map(data.mixes.map((mix) => [mix.id, mix]));
  evalsById = new Map(data.evals.map((entry) => [entry.id, entry]));

  buildControls();
  wirePlotEvents();
  applyPreset("all");
  renderRegressions();
  renderDataTable();

  let frame = 0;
  const observer = new ResizeObserver(() => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const width = Math.round(document.getElementById("plot").clientWidth || 0);
      if (Math.abs(width - lastWidth) > 6) renderChart();
    });
  });
  observer.observe(document.getElementById("plot"));
}

main().catch((error) => {
  document.getElementById("plot").innerHTML = `<p class="fine">The chart could not load. ${esc(error.message)}</p>`;
  console.error(error);
});
