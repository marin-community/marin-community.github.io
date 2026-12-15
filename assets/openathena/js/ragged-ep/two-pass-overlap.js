import { createFigurePlayer, svgEl } from './figure-player.js';

const slug = 'two-pass-overlap';
const title = 'Overlapping two expert passes';
const plotX = 112;
const pixelsPerMs = 18.4;
const barHeight = 36;
const laneY = { transport: 74, compute: 124 };
const timeX = (ms) => plotX + ms * pixelsPerMs;

const encodings = {
  dispatch: { label: 'Dispatch', fill: 'var(--oa-blue)', stroke: 'var(--oa-blue)' },
  combine: { label: 'Combine', fill: 'var(--oa-blue-soft)', stroke: 'var(--oa-blue)' },
  gemm: { label: 'Expert GEMMs', fill: 'var(--oa-sienna-soft)', stroke: 'var(--oa-sienna)' },
  shared: { label: 'Shared experts', fill: 'var(--oa-plum-soft)', stroke: 'var(--oa-plum)' },
  idle: { label: 'Idle', fill: 'var(--oa-panel-alt)', stroke: 'var(--oa-border)', dash: '4 3' },
};

function installStyles() {
  if (document.head.querySelector(`[data-fig-style="${slug}"]`)) return;
  const style = document.createElement('style');
  style.dataset.figStyle = slug;
  style.textContent = `
    .fig-two-pass-overlap .bar,
    .fig-two-pass-overlap .done {
      transition: transform 675ms cubic-bezier(.33,0,.22,1), opacity 220ms ease;
    }
    .fig-two-pass-overlap .bar rect { transition: width 675ms cubic-bezier(.33,0,.22,1); }
    .fig-two-pass-overlap .bar text { transition: transform 675ms cubic-bezier(.33,0,.22,1); }
    .fig-two-pass-overlap .bar[aria-hidden="true"] { opacity: 0; }
    .fig-two-pass-overlap .barrier { transition: opacity 220ms ease; }
    .fig-two-pass-overlap .label { font-size: 13px; font-weight: 700; fill: var(--oa-ink); }
    .fig-two-pass-overlap .secondary { font-size: 12px; fill: var(--oa-ink-2); }
    .fig-two-pass-overlap .bar-label { font-size: 13px; font-weight: 700; fill: var(--oa-ink); }
    .fig-two-pass-overlap .bar-label-on { fill: var(--oa-on-color); }
    .fig-two-pass-overlap svg { font-variant-numeric: tabular-nums; }
    .fig-two-pass-overlap .metrics {
      margin: 2px 16px 12px;
      border: 1px solid var(--oa-border-soft);
      border-radius: 8px;
      overflow: hidden;
      background: var(--oa-panel-inset);
    }
    .fig-two-pass-overlap .metrics table {
      width: 100%;
      margin: 0;
      border-collapse: collapse;
      table-layout: fixed;
      font-size: 13px;
      line-height: 1.2;
      font-variant-numeric: tabular-nums;
    }
    .fig-two-pass-overlap .metrics th,
    .fig-two-pass-overlap .metrics td,
    .fig-two-pass-overlap .metrics small {
      color: var(--oa-ink);
      font-family: var(--oa-font-sans);
      font-style: normal;
      font-variant-numeric: tabular-nums;
      letter-spacing: normal;
      text-transform: none;
      overflow-wrap: normal;
      word-break: normal;
    }
    .fig-two-pass-overlap .metrics th,
    .fig-two-pass-overlap .metrics td {
      padding: 5px 4px;
      border: 0;
      background: transparent;
      font-weight: 700;
      text-align: center;
      transition: background-color 250ms ease;
    }
    .fig-two-pass-overlap .metrics tbody tr {
      border-top: 1px solid var(--oa-border-soft);
    }
    .fig-two-pass-overlap .metrics th:first-child {
      width: 27%;
      padding-left: 12px;
      text-align: left;
    }
    .fig-two-pass-overlap .metrics td { font-size: 14px; }
    .fig-two-pass-overlap .metrics small {
      display: block;
      margin-top: 3px;
      color: var(--oa-ink-2);
      font-size: 12px;
      font-weight: 400;
    }
    .fig-two-pass-overlap .metrics .active { background: var(--oa-blue-soft); }
    .fig-two-pass-overlap .metrics .active:last-child { background: var(--oa-olive-soft); }
    @media (max-width: 560px) {
      .fig-two-pass-overlap .metrics table { font-size: 11px; }
      .fig-two-pass-overlap .metrics th,
      .fig-two-pass-overlap .metrics td { padding: 6px 2px; }
      .fig-two-pass-overlap .metrics th:first-child { padding-left: 5px; }
      .fig-two-pass-overlap .metrics td { font-size: 13px; }
      .fig-two-pass-overlap .metrics small { font-size: 10px; }
    }
  `;
  document.head.append(style);
}

function text(x, y, className, content, anchor = 'start') {
  return svgEl('text', { x, y, class: className, 'text-anchor': anchor }, content);
}

function panel(x, y, width, height, fill = 'var(--oa-panel-inset)') {
  return svgEl('rect', { x, y, width, height, rx: 8, fill, stroke: 'var(--oa-border-soft)' });
}

function makeBar(svg, kind) {
  const { fill, stroke, dash } = encodings[kind];
  const group = svgEl('g', { class: 'bar', 'aria-hidden': 'true' });
  const rect = svgEl('rect', {
    x: 0, y: 0, width: 0, height: barHeight, rx: 4,
    fill, stroke, 'stroke-dasharray': dash,
  });
  const className = kind === 'dispatch' ? 'bar-label bar-label-on' : 'bar-label';
  const label = text(0, 23, className, '', 'middle');
  const tooltip = svgEl('title');
  group.append(tooltip, rect, label);
  svg.append(group);
  return { group, rect, label, tooltip };
}

function barLabel(bar) {
  switch (bar.kind) {
    case 'dispatch': return bar.pass === undefined ? 'Dispatch' : `D${bar.pass}`;
    case 'combine': return bar.pass === undefined ? 'Combine' : `C${bar.pass}`;
    case 'gemm': return bar.pass === undefined ? 'Expert GEMMs' : `GEMMs · P${bar.pass}`;
    case 'shared': return 'S';
    default: return 'Idle';
  }
}

function setBar(parts, bar) {
  if (!bar) {
    parts.group.setAttribute('aria-hidden', 'true');
    return;
  }
  const duration = bar.to_ms - bar.from_ms;
  const width = duration * pixelsPerMs;
  // A one-unit gutter separates abutting jobs without changing their timing.
  parts.group.style.transform = `translate(${timeX(bar.from_ms)}px, ${laneY[bar.lane]}px)`;
  parts.rect.style.width = `${width - 1}px`;
  parts.label.style.transform = `translateX(${width / 2}px)`;
  parts.label.textContent = barLabel(bar);
  const pass = bar.pass === undefined ? '' : `, pass ${bar.pass}`;
  parts.tooltip.textContent = `${bar.label}${pass}: ${bar.from_ms}–${bar.to_ms} ms`;
  parts.group.removeAttribute('aria-hidden');
}

function metricsStrip(stage, data, names) {
  const wrap = document.createElement('div');
  wrap.className = 'metrics';
  const table = document.createElement('table');
  table.setAttribute('aria-label', 'Transfer buffers and full-step communication on one GB200 rack');
  const headers = table.createTHead().insertRow();
  const body = table.createTBody();
  const buffers = body.insertRow();
  const communication = body.insertRow();

  function cell(row, main, secondary, scope) {
    const node = document.createElement(scope ? 'th' : 'td');
    if (scope) node.scope = scope;
    node.textContent = main;
    if (secondary) {
      const detail = document.createElement('small');
      detail.textContent = secondary;
      node.append(detail);
    }
    row.append(node);
    return node;
  }

  cell(headers, 'One GB200 rack', '', 'col');
  cell(buffers, 'Buffers per layer', `× ${data.unit_buffer_gib} GiB, est.`, 'row');
  cell(communication, 'Full-step comm.', 'Hidden (exposed)', 'row');
  const columns = data.schedules.map((schedule, i) => {
    const { full_step_comm_hidden_pct: hidden, full_step_comm_exposed_pct: exposed } = schedule;
    const [name, qualifier] = names[i];
    return [
      cell(headers, name, qualifier, 'col'),
      cell(buffers, schedule.transfer_buffers_units),
      cell(communication, hidden === null ? '–' : `${hidden}%`, exposed === null ? '' : `(${exposed}%)`),
    ];
  });
  wrap.append(table);
  stage.append(wrap);
  return columns;
}

function buildTimeline(stage, data, names) {
  const svg = svgEl('svg', { viewBox: '0 0 740 220', role: 'img' });
  Object.entries(encodings).forEach(([kind, encoding], i) => {
    const x = [16, 132, 248, 404, 574][i];
    svg.append(
      svgEl('rect', {
        x, y: 11, width: 15, height: 15, rx: 3,
        fill: encoding.fill, stroke: encoding.stroke, 'stroke-dasharray': encoding.dash,
      }),
      text(x + 21, 23, 'label', encoding.label),
    );
  });
  svg.append(
    panel(16, 35, 708, 178),
    text(28, 97, 'label', 'Transport'),
    text(28, 147, 'label', 'Compute'),
  );
  for (const y of Object.values(laneY)) {
    svg.append(svgEl('rect', {
      x: plotX, y, width: timeX(32) - plotX, height: barHeight, rx: 4,
      fill: 'var(--oa-panel)', stroke: 'var(--oa-border-soft)',
    }));
  }
  for (const tick of [0, 10, 20, 30]) {
    const x = timeX(tick);
    svg.append(
      svgEl('path', { d: `M${x} 68 V166`, stroke: 'var(--oa-grid)' }),
      text(x, 181, 'secondary', tick, 'middle'),
    );
  }
  svg.append(
    text(timeX(30) + 16, 181, 'secondary', 'ms'),
    svgEl('path', {
      d: `M${timeX(0)} 193 v8 m0 -4 H${timeX(5)} m0 -4 v8`,
      fill: 'none', stroke: 'var(--oa-ink-2)', 'stroke-width': 1.4,
    }),
    text(timeX(5) + 9, 201, 'secondary', '5 ms'),
  );

  const bars = new Map();
  for (const schedule of data.schedules) {
    for (const bar of schedule.bars) {
      if (!bars.has(bar.id)) {
        const parts = makeBar(svg, bar.kind);
        setBar(parts, bar);
        bars.set(bar.id, parts);
      }
    }
  }
  const idleCount = Math.max(...data.schedules.map((schedule) => schedule.idle_compute_ms.length));
  const idle = Array.from({ length: idleCount }, () => makeBar(svg, 'idle'));

  const barrier = svgEl('g', { class: 'barrier', opacity: 0 });
  const barrierLabel = text(-8, 60, 'label', '', 'end');
  barrier.append(
    svgEl('path', {
      d: 'M0 50 V166', stroke: 'var(--oa-ink-2)', 'stroke-width': 1.6,
    }),
    barrierLabel,
  );
  const done = svgEl('g', { class: 'done' });
  const doneLabel = text(-8, 60, 'label', '', 'end');
  done.append(
    svgEl('path', {
      d: 'M0 50 V166', stroke: 'var(--oa-ink-2)', 'stroke-width': 1.8, 'stroke-dasharray': '5 4',
    }),
    doneLabel,
  );
  const note = text(708, 201, 'secondary', '', 'end');
  svg.append(barrier, done, note);
  stage.append(svg);
  const metricColumns = metricsStrip(stage, data, names);
  return { svg, bars, idle, barrier, barrierLabel, done, doneLabel, note, metricColumns };
}

function renderStep(index, step, ctx) {
  const { schedule } = step;
  const byId = new Map(schedule.bars.map((bar) => [bar.id, bar]));
  ctx.bars.forEach((parts, id) => setBar(parts, byId.get(id)));
  const idleGaps = schedule.idle_compute_ms.flatMap(([a, b]) => (
    schedule.barrier_ms !== undefined && schedule.barrier_ms > a && schedule.barrier_ms < b
      ? [[a, schedule.barrier_ms], [schedule.barrier_ms, b]]
      : [[a, b]]
  ));
  ctx.idle.forEach((parts, i) => {
    const gap = idleGaps[i];
    setBar(parts, gap && {
      lane: 'compute', kind: 'idle', label: 'Idle', from_ms: gap[0], to_ms: gap[1],
    });
  });

  const barrierMs = schedule.barrier_ms;
  ctx.barrier.style.opacity = barrierMs === undefined ? 0 : 1;
  if (barrierMs !== undefined) {
    ctx.barrier.style.transform = `translateX(${timeX(barrierMs)}px)`;
    ctx.barrierLabel.textContent = `Barrier · ${barrierMs.toFixed(1)} ms`;
  }
  const doneMs = schedule.combine_done_ms.toFixed(1);
  ctx.done.style.transform = `translateX(${timeX(schedule.combine_done_ms)}px)`;
  ctx.doneLabel.textContent = `Combine done · ${doneMs} ms`;
  ctx.note.textContent = step.note;
  ctx.metricColumns.forEach((cells, i) => {
    cells.forEach((cell) => cell.classList.toggle('active', i === index));
    if (i === index) cells[0].setAttribute('aria-current', 'true');
    else cells[0].removeAttribute('aria-current');
  });

  const { full_step_comm_hidden_pct: hidden, full_step_comm_exposed_pct: exposed } = schedule;
  const summary = hidden === null
    ? 'Full-step communication exposure was unreported.'
    : `Full-step communication is ${hidden}% hidden and ${exposed}% exposed.`;
  ctx.svg.setAttribute('aria-label', `${step.title}. Combine finishes at ${doneMs} ms. ${schedule.transfer_buffers_units} transfer-buffer units. ${summary}`);
}

export async function mount(root, options = {}) {
  const response = await fetch(new URL('./two-pass-overlap.data.json', import.meta.url));
  if (!response.ok) throw new Error(`Could not load overlap schedules (HTTP ${response.status})`);
  const data = await response.json();
  const [onePass, serialized, fullGpu, capped] = data.schedules;
  const [[idleStart, idleEnd]] = serialized.idle_compute_ms;
  const scheduleSteps = [
    {
      title: 'One pass',
      pill: '1. One pass',
      note: 'Illustrative timing · S = shared experts',
      narration: `The two shared-expert blocks cover only part of dispatch and combine. One pass needs ${onePass.transfer_buffers_units} transfer-buffer units and leaves about ${onePass.full_step_comm_exposed_pct}% of full-step communication exposed.`,
    },
    {
      title: 'Two passes · Serialized',
      pill: '2. Serialized',
      note: 'D0/C0 = pass 0 · D1/C1 = pass 1',
      narration: `Splitting six local experts into two passes of three halves the transfer buffers. The scheduling barrier leaves compute idle for ${(idleEnd - idleStart).toFixed(1)} ms while pass 0 combines and pass 1 dispatches.`,
    },
    {
      title: 'Overlapped · Full-GPU copy kernel',
      pill: '3. Full-GPU copy',
      note: `Illustrative · ~${data.contention_factor_large_kernel}× GEMM slowdown`,
      narration: `Pass 1 dispatch overlaps pass 0 GEMMs, and pass 0 combine overlaps pass 1 GEMMs. The uncapped copy kernel occupies all SMs and stalls the GEMMs, so combine still finishes at ${fullGpu.combine_done_ms.toFixed(1)} ms.`,
    },
    {
      title: 'Overlapped · ≤32 SMs + PGLE',
      pill: '4. ≤32 SMs + PGLE',
      note: `~${Math.round((data.contention_factor_small_kernel - 1) * 100)}% GEMM slowdown during overlap`,
      narration: `Capping the copy kernel at 32 of 152 SMs lets GEMMs make progress during transfers. With PGLE scheduling, combine finishes at ${capped.combine_done_ms.toFixed(1)} ms and full-step collective exposure falls from ${serialized.full_step_comm_exposed_pct}% to ${capped.full_step_comm_exposed_pct}%.`,
    },
  ];
  const names = [['One', 'pass'], ['Two passes', 'serialized'], ['Full-GPU', 'copy'], ['≤32 SMs', '+ PGLE']];
  const steps = data.schedules.map((schedule, i) => ({ ...scheduleSteps[i], schedule }));
  installStyles();
  root.classList.add(`fig-${slug}`);
  return createFigurePlayer(root, {
    title, steps, autoplay: options.autoplay,
    buildStage: (stage) => buildTimeline(stage, data, names),
    renderStep,
  });
}
