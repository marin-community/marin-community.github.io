import { createFigurePlayer, svgEl } from './figure-player.js';

const slug = 'expert-sorted-layout';
const title = 'Landing rows in expert order';
const senders = [[1, 1, 2, 3], [2, 2], [1, 3, 3], [1]];
const colors = ['blue', 'olive', 'plum'];
const steps = [
  {
    title: 'Sender buffers',
    pill: '1. On senders',
    narration: 'Four GPUs hold 10 rows for the three local experts on GPU X. Each sender has already grouped its own rows by expert.',
    layout: 'Waiting for dispatch',
  },
  {
    title: 'Before · One update per peer',
    pill: '2. Before: arrive',
    narration: 'Each sender ships one contiguous block in a single ragged_all_to_all call. GPU X receives the blocks in sender order, so rows for the same expert can land apart.',
    layout: 'Packed by sender',
  },
  {
    title: 'Before · Sort on the receiver',
    pill: '3. Before: sort',
    narration: 'GPU X sorts and compacts the received rows before ragged_dot, then undoes the permutation before combine. These receiver-side permutes cost about 1.1 s per step.',
    layout: 'Sorted locally for ragged_dot',
  },
  {
    title: 'After · One update per peer and expert',
    pill: '4. After: direct',
    narration: 'One ragged_all_to_all call sends contiguous expert slices straight to their output_offsets, calculated from the all-gathered counts. Removing receiver permutes improved throughput by 7.8% (marin#8549).',
    layout: 'Arrived in expert order',
  },
];

const sendX = (sender, position) => 27 + 178 * sender + 38 * position;
// Ten 62-wide slots spanning the well's 16px inset (x = 32 to 708).
const receiveX = (position) => 32 + (614 / 9) * position;
const move = (x, y) => `translate(${x}px, ${y}px)`;
const sendY = 56;
const receiveY = 166;
const tokens = senders.flatMap((rows, sender) =>
  rows.map((expert, position) => ({ expert, sender, x: sendX(sender, position) }))
);
const sorted = [...tokens].sort((a, b) => a.expert - b.expert);

function installStyles() {
  if (document.head.querySelector(`[data-fig-style="${slug}"]`)) return;
  const style = document.createElement('style');
  style.dataset.figStyle = slug;
  style.textContent = `
    .fig-expert-sorted-layout .tile {
      transition: transform 710ms cubic-bezier(.33,0,.22,1);
    }
    .fig-expert-sorted-layout .tile rect { transition: width 480ms ease; }
    .fig-expert-sorted-layout .tile text { transition: transform 480ms ease; }
    .fig-expert-sorted-layout .direct .tile,
    .fig-expert-sorted-layout .direct .tile * { transition: none; }
    .fig-expert-sorted-layout .heading { font-size: 15px; font-weight: 700; fill: var(--oa-ink); }
    .fig-expert-sorted-layout .label { font-size: 13px; font-weight: 700; fill: var(--oa-ink-2); }
    .fig-expert-sorted-layout .number { font-size: 15px; font-weight: 700; fill: var(--oa-ink); }
    .fig-expert-sorted-layout svg { font-variant-numeric: tabular-nums; }
  `;
  document.head.append(style);
}

function label(x, y, className, content, anchor = 'start') {
  return svgEl('text', { x, y, class: className, 'text-anchor': anchor }, content);
}

function well(x, y, width, height, fill = 'var(--oa-panel-inset)') {
  return svgEl('rect', { x, y, width, height, rx: 8, fill, stroke: 'var(--oa-border-soft)' });
}

function bracket(x1, x2, name, color) {
  const group = svgEl('g');
  group.append(
    svgEl('path', {
      d: `M${x1} 210 v6 H${x2} v-6`,
      fill: 'none',
      stroke: color,
      'stroke-width': 1.6,
    }),
    label((x1 + x2) / 2, 234, 'label', name, 'middle'),
  );
  return group;
}

function buildStage(stage) {
  const svg = svgEl('svg', { viewBox: '0 0 740 258', role: 'img' });
  svg.append(label(16, 24, 'heading', 'Sender buffers'));

  senders.forEach((_rows, sender) => {
    const x = 16 + 178 * sender;
    svg.append(
      well(x, 33, 172, 68),
      label(x + 11, 50, 'label', `GPU ${'ABCD'[sender]}`),
    );
  });

  svg.append(
    svgEl('path', {
      d: 'M370 107 v18 m-6 -6 l6 6 l6 -6',
      fill: 'none',
      stroke: 'var(--oa-border)',
      'stroke-width': 1.8,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    }),
    well(16, 132, 708, 114),
    label(32, 154, 'heading', 'GPU X receive buffer'),
  );
  const layout = label(708, 154, 'label', '', 'end');
  svg.append(layout);

  tokens.forEach((_token, i) => {
    svg.append(svgEl('rect', {
      x: receiveX(i), y: receiveY, width: 62, height: 38, rx: 5,
      fill: 'var(--oa-panel)', stroke: 'var(--oa-border-soft)',
      'stroke-dasharray': '3 3',
    }));
  });

  const senderBrackets = svgEl('g', { opacity: 0 });
  let start = 0;
  senders.forEach((rows, sender) => {
    const end = start + rows.length - 1;
    senderBrackets.append(bracket(
      receiveX(start), receiveX(end) + 62,
      `GPU ${'ABCD'[sender]}`, 'var(--oa-border)',
    ));
    start = end + 1;
  });
  const expertBrackets = svgEl('g', { opacity: 0 });
  colors.forEach((color, i) => {
    const first = sorted.findIndex(({ expert }) => expert === i + 1);
    const count = sorted.filter(({ expert }) => expert === i + 1).length;
    expertBrackets.append(bracket(
      receiveX(first), receiveX(first + count - 1) + 62,
      `Expert ${i + 1}`, `var(--oa-${color})`,
    ));
  });
  svg.append(senderBrackets, expertBrackets);

  const tiles = tokens.map((token) => {
    const group = svgEl('g', { class: 'tile' });
    const color = colors[token.expert - 1];
    const rect = svgEl('rect', {
      width: 33, height: 38, rx: 5,
      fill: `var(--oa-${color}-soft)`, stroke: `var(--oa-${color})`,
      'stroke-width': 1.4,
    });
    const number = label(0, 24, 'number', token.expert, 'middle');
    group.append(rect, number);
    svg.append(group);
    return { group, rect, number, token, animations: [] };
  });

  stage.append(svg);
  return { svg, layout, tiles, senderBrackets, expertBrackets, index: -1 };
}

function renderStep(index, step, ctx) {
  if (index === ctx.index) return;
  ctx.index = index;
  ctx.svg.classList.toggle('direct', index === 3);
  ctx.layout.textContent = step.layout;
  ctx.senderBrackets.style.opacity = index === 1 ? 1 : 0;
  ctx.expertBrackets.style.opacity = index >= 2 ? 1 : 0;

  const layout = index >= 2 ? sorted : tokens;
  const width = index === 0 ? 33 : 62;
  const animateLaunch = index === 3 && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  ctx.tiles.forEach((tile) => {
    const from = move(tile.token.x, sendY);
    const to = index === 0 ? from : move(receiveX(layout.indexOf(tile.token)), receiveY);
    tile.animations.forEach((animation) => animation.cancel());
    tile.animations = [];
    tile.group.style.transform = to;
    tile.rect.style.width = `${width}px`;
    tile.number.style.transform = `translateX(${width / 2}px)`;
    if (animateLaunch) {
      // Keep each contiguous sender slice together on its way to the receiver.
      const timing = {
        duration: 780,
        delay: 55 * (tile.token.expert - 1),
        easing: 'cubic-bezier(.33,0,.22,1)',
        fill: 'backwards',
      };
      tile.animations = [
        tile.group.animate({ transform: [from, to] }, timing),
        tile.rect.animate({ width: ['33px', '62px'] }, timing),
        tile.number.animate({ transform: ['translateX(16.5px)', 'translateX(31px)'] }, timing),
      ];
    }
  });

  const positions = layout.map(({ expert }) => expert).join(', ');
  const description = index === 0
    ? 'GPU A holds 1, 1, 2, 3. GPU B holds 2, 2. GPU C holds 1, 3, 3. GPU D holds 1.'
    : `Rows in GPU X’s receive buffer: ${positions}. ${step.layout}.`;
  ctx.svg.setAttribute('aria-label', description);
}

export async function mount(root, options = {}) {
  installStyles();
  root.classList.add(`fig-${slug}`);
  return createFigurePlayer(root, { title, steps, buildStage, renderStep, autoplay: options.autoplay });
}
