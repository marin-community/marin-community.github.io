import { createFigurePlayer, svgEl } from './figure-player.js';

const TITLE = 'Keeping MoE dispatch dropless under routing skew';
const CLASS = 'fig-imbalance-mitigations';
const CAPACITY = 10;
const X = [110, 264, 418, 572];
const BUFFER_WIDTH = 136;
const BASE = 198;
const ROW_HEIGHT = 8.5;
const CAP_Y = BASE - CAPACITY * ROW_HEIGHT;
const INITIAL_LOAD = [10, 8, 4, 3, 2, 2, 2, 1];
const SHIFTED_LOAD = [12, 9, 4, 3, 2, 2, 2, 1];
const CONTIGUOUS = [[0, 1], [2, 3], [4, 5], [6, 7]];
const GREEDY = [[0, 7], [1, 6], [2, 5], [3, 4]];
const SURFACE = 'var(--oa-panel)';
const INSET = 'var(--oa-panel-inset)';
const BORDER = 'var(--oa-border-soft)';
const AMBER = 'var(--oa-amber)';
const AMBER_SOFT = 'var(--oa-amber-soft)';
const OLIVE = 'var(--oa-olive)';
const OLIVE_SOFT = 'var(--oa-olive-soft)';
const DANGER = 'var(--oa-danger)';
const EXPERTS = [
  ['var(--oa-sienna)', 'var(--oa-sienna-soft)'],
  ['var(--oa-blue)', 'var(--oa-blue-soft)'],
  [OLIVE, OLIVE_SOFT],
  ['var(--oa-plum)', 'var(--oa-plum-soft)'],
  [AMBER, AMBER_SOFT],
  ['#3f7c78', '#cde2df'],
  ['#5f6770', '#d8dce0'],
  ['#7a7167', 'var(--oa-panel-alt)'],
];

const STEPS = [
  {
    title: 'Contiguous placement',
    pill: '1. Baseline',
    narration: 'Frozen router biases can leave one expert with 15–35× the mean load during SFT. In this example, GPU 0 gets 18 rows and drops 8 while the other receive buffers have spare capacity.',
  },
  {
    title: 'Predetermined load-aware placement',
    pill: '2. Placement',
    narration: 'Greedy placement pairs hot and cold experts, lowering early SFT mean drops from 5.0% to 0.8% (#11149). A mid-run change in routing can make the fixed placement stale.',
  },
  {
    title: 'Replicated shadow experts',
    pill: '3. Shadow experts',
    narration: 'A local copy of the hottest expert on every GPU processes its rows without entering ragged_all_to_all. Replicating hot experts adds about 3–5% to step time (#11901, #12771).',
  },
  {
    title: 'Mop-up overflow rounds',
    pill: '4. Mop-up rounds',
    narration: 'After the wide pass, a narrow mop-up pass sends the remaining row through the same receive buffer. ragged_all_to_all and ragged_dot process only the active row (#12771).',
  },
];

let instance = 0;

function add(parent, tag, attrs, content) {
  const node = svgEl(tag, attrs, content);
  parent.append(node);
  return node;
}

function text(parent, x, y, content, className = 'fig-label', attrs = {}) {
  return add(parent, 'text', { x, y, class: className, ...attrs }, content);
}

function rect(parent, x, y, width, height, fill, attrs = {}) {
  return add(parent, 'rect', { x, y, width, height, fill, ...attrs });
}

function line(parent, x1, y1, x2, y2, attrs) {
  return add(parent, 'line', { x1, y1, x2, y2, ...attrs });
}

function panel(parent, x, y, width, height, fill = INSET) {
  return rect(parent, x, y, width, height, fill, { rx: 6, stroke: BORDER });
}

function place(node, x, y) {
  node.style.transform = `translate(${x}px, ${y}px)`;
}

function installStyles(doc) {
  if (doc.querySelector(`style[data-fig-style="${CLASS}"]`)) return;
  const style = doc.createElement('style');
  style.dataset.figStyle = CLASS;
  style.textContent = `
    .${CLASS} .route-move {
      transition: transform 560ms cubic-bezier(.21,.67,.27,1), opacity 300ms ease, fill 240ms ease;
    }
    .${CLASS} .route-heading { font-size: 15px; }
    .${CLASS} .route-group { font-size: 13px; }
    .${CLASS} .route-total { font-size: 13px; paint-order: stroke fill; stroke-width: 3px; stroke-linejoin: round; }
    .${CLASS} .route-chip { font-family: var(--oa-font-mono); font-size: 11.5px; }
    .${CLASS}:not([data-stage-index="1"]) .oa-anim-extras { visibility: hidden; }
    .${CLASS} .oa-anim-extras button:focus-visible { outline: 2px solid var(--oa-accent); }
  `;
  doc.head.append(style);
}

function buildStage(stageEl) {
  const hatchId = `routing-overflow-${++instance}`;
  const svg = svgEl('svg', { viewBox: '0 0 740 264', role: 'img' });
  const defs = add(svg, 'defs');
  const hatch = add(defs, 'pattern', {
    id: hatchId, width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)',
  });
  rect(hatch, 0, 0, 6, 6, 'var(--oa-danger-soft)');
  line(hatch, 0, 0, 0, 6, { stroke: DANGER, 'stroke-width': 2 });
  const droppedFill = `url(#${hatchId})`;

  rect(svg, 0, 0, 740, 264, SURFACE);
  const heading = text(svg, 16, 25, '', 'fig-title route-heading');
  const legend = rect(svg, 424, 14, 16, 12, droppedFill, { rx: 2, stroke: DANGER });
  const legendText = text(svg, 447, 24, '', 'fig-label');
  const dropped = text(svg, 724, 24, '', 'fig-value', { 'text-anchor': 'end' });

  rect(svg, 102, 38, 622, CAP_Y - 38, 'var(--oa-panel-alt)', { rx: 5 });
  const totals = X.map((x, gpu) => {
    // Extend 3px below the bottom row so its padding matches the 4px at the sides.
    panel(svg, x, CAP_Y, BUFFER_WIDTH, BASE - CAP_Y + 3);
    for (let slot = 1; slot < CAPACITY; slot++) {
      line(svg, x + 4, BASE - slot * ROW_HEIGHT, x + BUFFER_WIDTH - 4, BASE - slot * ROW_HEIGHT, {
        stroke: BORDER,
        'stroke-opacity': 0.65,
      });
    }
    text(svg, x + BUFFER_WIDTH / 2, 217, `GPU ${gpu}`, 'fig-label route-group', { 'text-anchor': 'middle' });
    return text(svg, x + BUFFER_WIDTH / 2, 0, '', 'fig-value route-total route-move', {
      'text-anchor': 'middle',
    });
  });

  const maxLoads = INITIAL_LOAD.map((load, expert) => Math.max(load, SHIFTED_LOAD[expert]));
  const cells = maxLoads.map((count, expert) =>
    Array.from({ length: count }, () =>
      rect(svg, 0, 0, BUFFER_WIDTH - 8, ROW_HEIGHT - 1, EXPERTS[expert][0], {
        rx: 1.5, class: 'route-move',
      }),
    ),
  );

  line(svg, 98, CAP_Y, 724, CAP_Y, {
    stroke: 'var(--oa-muted)', 'stroke-width': 1.5, 'stroke-dasharray': '5 4',
  });
  text(svg, 16, CAP_Y - 4, 'C = 10', 'fig-value route-total');
  text(svg, 16, CAP_Y + 13, 'row capacity', 'fig-subtitle');

  const chips = EXPERTS.map(([fill, soft]) => {
    const group = add(svg, 'g', { class: 'route-move' });
    rect(group, 0, 0, 64, 22, soft, { rx: 4, stroke: fill });
    const value = text(group, 32, 15, '', 'fig-value route-chip', { 'text-anchor': 'middle' });
    return { group, value };
  });

  stageEl.append(svg);
  return { svg, cells, chips, totals, dropped, legend, legendText, heading, droppedFill };
}

function renderStep(index, step, ctx, shiftedPlacement) {
  const assignment = index === 0 ? CONTIGUOUS : GREEDY;
  const useShadow = index >= 2;
  const mopup = index === 3;
  const shifted = useShadow || (index === 1 && shiftedPlacement);
  const load = shifted ? SHIFTED_LOAD : INITIAL_LOAD;
  let spills = 0;

  assignment.forEach((pair, gpu) => {
    const x = X[gpu];
    let bufferRows = 0;
    // Stack the cold partner first so the hot expert's excess is above the capacity line.
    [...pair].reverse().forEach((expert) => {
      const local = useShadow && expert === 0;
      ctx.cells[expert].forEach((cell, row) => {
        const active = !local && row < load[expert];
        const over = active && bufferRows >= CAPACITY;
        place(cell, x + 4, BASE - (bufferRows + 1) * ROW_HEIGHT);
        cell.style.opacity = active ? '1' : '0';
        cell.style.fill = over ? (mopup ? AMBER : ctx.droppedFill) : EXPERTS[expert][0];
        if (active) bufferRows++;
      });
      const chip = ctx.chips[expert];
      place(chip.group, x + pair.indexOf(expert) * 70, 228);
      chip.value.textContent = local ? 'E0 local' : `E${expert} · ${load[expert]}`;
    });

    spills += Math.max(0, bufferRows - CAPACITY);
    const total = ctx.totals[gpu];
    const used = mopup ? Math.min(CAPACITY, bufferRows) : bufferRows;
    total.textContent = mopup && gpu === 1 ? '10 + 1 rows' : `${used} ${used === 1 ? 'row' : 'rows'}`;
    // A column that reaches the top of the plot has no room above it, so its
    // label sits beside its top rows.
    const top = BASE - bufferRows * ROW_HEIGHT;
    const beside = top - 8 < 54;
    const labelY = beside ? top + 12 : top - 8;
    total.setAttribute('text-anchor', beside ? 'start' : 'middle');
    total.style.stroke = labelY >= CAP_Y ? INSET : 'var(--oa-panel-alt)';
    place(total, beside ? BUFFER_WIDTH / 2 + 8 : 0, labelY);
  });

  const dropped = mopup ? 0 : spills;
  ctx.legend.setAttribute('fill', mopup ? AMBER : ctx.droppedFill);
  ctx.legend.setAttribute('stroke', mopup ? AMBER : DANGER);
  ctx.legendText.textContent = mopup ? 'Row for Round 2' : 'Over-capacity rows';
  ctx.heading.textContent = mopup ? 'Round 1 receive buffers' : 'Rows routed to each receive buffer';
  ctx.dropped.textContent = `Dropped: ${dropped} ${dropped === 1 ? 'row' : 'rows'}`;
  ctx.dropped.style.fill = dropped ? DANGER : OLIVE;
  ctx.svg.setAttribute('aria-label', `${step.title}. ${dropped} dropped rows. ${step.narration}`);
}

export async function mount(root, options = {}) {
  installStyles(root.ownerDocument);
  root.classList.add(CLASS);
  let toggle;
  return createFigurePlayer(root, {
    title: TITLE,
    steps: STEPS,
    autoplay: options.autoplay ?? true,
    stepDurationMs: 6100,
    buildStage,
    buildExtras(extras, { rerender }) {
      const label = root.ownerDocument.createElement('span');
      label.textContent = 'Routing mix';
      toggle = root.ownerDocument.createElement('button');
      toggle.type = 'button';
      toggle.className = 'oa-chip';
      toggle.textContent = 'Show mid-run shift';
      toggle.setAttribute('aria-pressed', 'true');
      toggle.addEventListener('click', () => {
        const shifted = toggle.getAttribute('aria-pressed') === 'true';
        toggle.setAttribute('aria-pressed', String(!shifted));
        rerender();
      });
      extras.append(label, toggle);
    },
    renderStep(index, step, ctx) {
      renderStep(index, step, ctx, toggle.getAttribute('aria-pressed') === 'true');
    },
  });
}
