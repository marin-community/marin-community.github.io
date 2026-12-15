import { createFigurePlayer, svgEl } from './figure-player.js';

const slug = 'balanced-copy-blocks';
const title = 'Balancing copy work across thread blocks';
const updates = [
  { peer: 'A', expert: 1, rows: 22, color: 'sienna' },
  { peer: 'A', expert: 2, rows: 6, color: 'blue' },
  { peer: 'B', expert: 3, rows: 2, color: 'olive' },
  { peer: 'B', expert: 4, rows: 2, color: 'plum' },
];
const blockCount = 8;
const rows = updates.flatMap((update, updateIndex) =>
  Array.from({ length: update.rows }, (_, offset) => ({ update, updateIndex, offset }))
);
const rowsPerBlock = rows.length / blockCount;
const steps = [
  {
    title: 'Uneven updates',
    pill: '1. Updates',
    narration: 'Expert-sorted layout increased the update count sixfold on Mochi. In this example, GPU X has 32 rows in four uneven updates and eight thread blocks to copy them.',
  },
  {
    title: 'Before · Fixed blocks per update',
    pill: '2. Before (fixed)',
    narration: 'Each update gets two thread blocks. Blocks 1–2 take 11 units to finish, while blocks 3–8 finish early and wait for them.',
  },
  {
    title: 'After · Equal rows per block',
    pill: '3. After (balanced)',
    narration: 'Each thread block copies four rows, continuing into the next update when needed. All eight finish in four units, a 2.75× speedup in this example (+4.2% end-to-end, xla#47928).',
  },
];

const chartX = 128;
const chartY = 69;
const chartPitch = 47;
const rowPitch = 28;
const tileHeight = 22;
const updateX = 244;
const updateY = 66;
const updatePitch = 20.5;
const updateLane = 54;
const chartTimeX = (time) => chartX + time * chartPitch;

function installStyles() {
  if (document.head.querySelector(`[data-fig-style="${slug}"]`)) return;
  const style = document.createElement('style');
  style.dataset.figStyle = slug;
  style.textContent = `
    .fig-balanced-copy-blocks .piece,
    .fig-balanced-copy-blocks .finish {
      transition: transform 690ms cubic-bezier(.33,0,.22,1);
    }
    .fig-balanced-copy-blocks .piece rect { transition: width 530ms ease; }
    .fig-balanced-copy-blocks .piece text { transition: opacity 160ms ease, transform 530ms ease; }
    .fig-balanced-copy-blocks .piece .visible-number {
      opacity: 1;
      transition: opacity 150ms ease 440ms, transform 530ms ease;
    }
    @media (prefers-reduced-motion: reduce) {
      .fig-balanced-copy-blocks .piece .visible-number { transition-delay: 0ms; }
    }
    .fig-balanced-copy-blocks .layer { transition: opacity 190ms ease; }
    .fig-balanced-copy-blocks .heading { font-size: 15px; font-weight: 700; fill: var(--oa-ink); }
    .fig-balanced-copy-blocks .label { font-size: 13px; font-weight: 700; fill: var(--oa-ink); }
    .fig-balanced-copy-blocks .secondary { font-size: 12px; fill: var(--oa-ink-2); }
    .fig-balanced-copy-blocks .number { font-size: 13px; font-weight: 700; fill: var(--oa-ink); }
    .fig-balanced-copy-blocks svg { font-variant-numeric: tabular-nums; }
  `;
  document.head.append(style);
}

function text(x, y, className, content, anchor = 'start') {
  return svgEl('text', { x, y, class: className, 'text-anchor': anchor }, content);
}

function panel(x, y, width, height, fill = 'var(--oa-panel-inset)') {
  return svgEl('rect', { x, y, width, height, rx: 8, fill, stroke: 'var(--oa-border-soft)' });
}

function buildStage(stage) {
  const svg = svgEl('svg', { viewBox: '0 0 740 328', role: 'img' });
  const heading = text(16, 25, 'heading', '');
  const speedup = text(724, 25, 'label', '2.75× faster in this example', 'end');
  svg.append(heading, speedup, panel(16, 36, 708, 280));

  const sources = svgEl('g');
  updates.forEach((update, i) => {
    const y = updateY + i * updateLane;
    if (i > 0) {
      sources.append(svgEl('path', {
        d: `M32 ${y - 16} H708`, stroke: 'var(--oa-grid)',
      }));
    }
    sources.append(
      text(32, y + 9, 'label', `GPU ${update.peer} · expert ${update.expert}`),
      text(32, y + 27, 'secondary', `${update.rows} rows`),
    );
  });
  svg.append(sources);

  const threads = svgEl('g', { opacity: 0 });
  for (const tick of [0, 4, 11]) {
    const x = chartTimeX(tick);
    threads.append(
      svgEl('path', { d: `M${x} 64 V290`, stroke: 'var(--oa-grid)' }),
      text(x, 307, 'secondary', tick, 'middle'),
    );
  }

  const counts = [];
  for (let block = 0; block < blockCount; block += 1) {
    const y = chartY + block * rowPitch;
    threads.append(text(32, y + 16, 'label', `Block ${block + 1}`));
    const count = text(706, y + 16, 'number', '', 'end');
    counts.push(count);
    threads.append(count);
  }
  threads.append(text(706, 58, 'secondary', 'Rows', 'end'));
  svg.append(threads);

  const waiting = svgEl('g', { class: 'layer', opacity: 0 });
  for (let block = 2; block < blockCount; block += 1) {
    const copied = block < 4 ? 3 : 1;
    const x = chartTimeX(copied);
    const y = chartY + block * rowPitch;
    waiting.append(
      svgEl('rect', {
        x, y: y + 0.5, width: chartTimeX(11) - x, height: tileHeight - 1, rx: 3,
        fill: 'var(--oa-panel-alt)', stroke: 'var(--oa-border-soft)', 'stroke-dasharray': '4 4',
      }),
      text((x + chartTimeX(11)) / 2, y + 15, 'secondary', `idle · ${11 - copied}`, 'middle'),
    );
  }
  svg.append(waiting);

  const pieces = rows.map(({ update }) => {
    const group = svgEl('g', { class: 'piece' });
    const rect = svgEl('rect', {
      width: updatePitch - 1, height: tileHeight, rx: 2,
      fill: `var(--oa-${update.color}-soft)`, stroke: `var(--oa-${update.color})`,
      'stroke-width': 0.8,
    });
    const number = text(0, 16, 'number', update.expert, 'middle');
    number.setAttribute('opacity', '0');
    group.append(rect, number);
    svg.append(group);
    return { group, rect, number };
  });

  const marker = svgEl('g', { class: 'layer', opacity: 0 });
  const finish = svgEl('g', { class: 'finish' });
  const finishLabel = text(-10, 57, 'label', '', 'end');
  finish.append(
    svgEl('path', {
      d: 'M0 62 V290', stroke: 'var(--oa-ink-2)', 'stroke-width': 1.8,
      'stroke-dasharray': '5 4',
    }),
    finishLabel,
  );
  marker.append(finish);
  svg.append(marker);

  stage.append(svg);
  return { svg, heading, speedup, sources, threads, counts, waiting, pieces, marker, finish, finishLabel };
}

function renderStep(index, _step, ctx) {
  const showingUpdates = index === 0;
  const isBalanced = index === 2;
  ctx.heading.textContent = showingUpdates ? 'Outgoing updates from GPU X' : 'Copy work by thread block';
  ctx.speedup.style.opacity = isBalanced ? 1 : 0;
  ctx.sources.style.opacity = showingUpdates ? 1 : 0;
  ctx.threads.style.opacity = showingUpdates ? 0 : 1;
  ctx.marker.style.opacity = showingUpdates ? 0 : 1;
  ctx.waiting.style.opacity = index === 1 ? 1 : 0;

  const totals = Array(blockCount).fill(0);
  rows.forEach(({ update, updateIndex, offset }, i) => {
    const fixedRows = update.rows / 2;
    const block = isBalanced ? Math.floor(i / rowsPerBlock) : 2 * updateIndex + Math.floor(offset / fixedRows);
    const rowInBlock = totals[block]++;
    const pitch = showingUpdates ? updatePitch : chartPitch;
    const x = showingUpdates ? updateX + offset * pitch : chartTimeX(rowInBlock);
    const y = showingUpdates ? updateY + updateIndex * updateLane : chartY + block * rowPitch;
    const startsSegment = showingUpdates ? offset === 0 : rowInBlock === 0 || offset === 0;
    const { group, rect, number } = ctx.pieces[i];
    group.style.transform = `translate(${x}px, ${y}px)`;
    rect.style.width = `${pitch - 1}px`;
    number.style.transform = `translateX(${(pitch - 1) / 2}px)`;
    number.classList.toggle('visible-number', startsSegment);
  });
  ctx.counts.forEach((count, block) => { count.textContent = totals[block]; });

  const duration = Math.max(...totals);
  ctx.finish.style.transform = `translateX(${chartTimeX(duration)}px)`;
  ctx.finishLabel.textContent = `Kernel done · ${duration} units`;

  if (showingUpdates) {
    ctx.svg.setAttribute('aria-label', 'GPU X sends 22 and 6 rows to GPU A’s experts 1 and 2, and 2 rows each to GPU B’s experts 3 and 4.');
  } else if (isBalanced) {
    ctx.svg.setAttribute('aria-label', 'Each block copies four rows. Blocks 1–5 copy update 1. Block 6 splits updates 1 and 2. Block 7 copies update 2. Block 8 splits updates 3 and 4. All finish after four units.');
  } else {
    ctx.svg.setAttribute('aria-label', 'Blocks 1 and 2 copy 11 rows each, blocks 3 and 4 copy 3 each, and blocks 5–8 copy 1 each. The last blocks finish after 11 units.');
  }
}

export async function mount(root, options = {}) {
  installStyles();
  root.classList.add(`fig-${slug}`);
  return createFigurePlayer(root, { title, steps, buildStage, renderStep, autoplay: options.autoplay });
}
