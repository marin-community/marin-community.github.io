import { createFigurePlayer, svgEl } from './figure-player.js';

const slug = 'buffer-granularity-drops';
const title = 'The same receive capacity, pooled across senders';
const senders = [
  { name: 'A', count: 5, ink: '#a0522d', tint: '#e9d2c5' },
  { name: 'B', count: 2, ink: '#2a72a0', tint: '#cde0ec' },
  { name: 'C', count: 3, ink: '#6b7f1e', tint: '#dbe2bf' },
  { name: 'D', count: 1, ink: '#8a4a8c', tint: '#e3cee4' },
];
const bucketCapacity = 3;
const capacity = senders.length * bucketCapacity;
const rowY = index => 50 + 20 * index;
const cardY = index => 43 + 63 * index;
const steps = [
  {
    title: 'Routed load',
    pill: '1. Routed load',
    narration: 'Four GPUs route 5, 2, 3, and 1 token-expert rows to GPU X, for a total of 11. GPU X has room for 12 rows.',
    diagram: 'Four senders hold 5, 2, 3, and 1 rows. GPU X has 12 empty receive slots.',
  },
  {
    title: 'Fixed all-to-all',
    pill: '2. Fixed all-to-all',
    narration: 'Fixed all-to-all reserves a 3-slot bucket for each sender. GPU A drops 2 rows while 3 padding slots in GPU B and GPU D’s buckets go unused.',
    diagram: 'Four fixed buckets hold 3, 2, 3, and 1 rows. Two red crosses mark GPU A’s dropped rows. One slot is empty in bucket B and two in bucket D.',
  },
  {
    title: 'Ragged all-to-all',
    pill: '3. Ragged all-to-all',
    narration: 'Ragged all-to-all pools all 12 slots in one shared receive buffer. All 11 rows fit, with one slot of headroom for GPU X.',
    diagram: 'One shared receive buffer holds all 11 rows contiguously, with one spare slot at the end.',
  },
];

function label(x, y, content, className = 'fig-label', attrs = {}) {
  return svgEl('text', { x, y, class: className, ...attrs }, content);
}

function rect(x, y, width, height, attrs = {}) {
  return svgEl('rect', { x, y, width, height, rx: 5, ...attrs });
}

export async function mount(root) {
  root.classList.add(`fig-${slug}`);
  if (!document.querySelector(`[data-fig-style="${slug}"]`)) {
    const style = document.createElement('style');
    style.dataset.figStyle = slug;
    style.textContent = `
      .fig-${slug} svg .fig-label { font-size: 14px; }
      .fig-${slug} svg .fig-body, .fig-${slug} svg .fig-mono { font-size: 12px; }
      .fig-${slug} svg .row { transition: transform 680ms cubic-bezier(.25,.65,.24,1); }
      .fig-${slug} svg .row rect { transition: width 680ms cubic-bezier(.25,.65,.24,1), fill 280ms ease, stroke 280ms ease; }
      .fig-${slug} svg .fade { transition: opacity 260ms ease; }
    `;
    document.head.append(style);
  }

  return createFigurePlayer(root, {
    title,
    steps,
    buildStage(stageEl) {
      const svg = svgEl('svg', { viewBox: '0 0 740 350', role: 'img' });
      svg.append(
        rect(0, 0, 740, 350, { fill: '#ede4d8', rx: 0 }),
        label(16, 26, 'Sending GPUs'),
        label(426, 26, 'GPU X receive buffer'),
        label(724, 26, '12 slots', 'fig-mono', { 'text-anchor': 'end' }),
        rect(426, 43, 298, 250, { fill: '#f5efe7', stroke: '#8d8276', rx: 8 }),
        svgEl('path', {
          d: 'M370 168 H406 M397 160 L406 168 L397 176',
          fill: 'none', stroke: '#8d8276', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
        }),
      );

      const walls = svgEl('g', { class: 'fade' });
      const rows = [];
      let packedIndex = 0;
      senders.forEach((sender, bucket) => {
        const y = cardY(bucket);
        svg.append(
          rect(16, y, 342, 57, { fill: '#f5efe7', stroke: '#cbbca9', rx: 8 }),
          rect(16, y + 8, 4, 41, { fill: sender.ink, rx: 2 }),
          label(32, y + 24, `GPU ${sender.name}`),
          label(32, y + 43, `${sender.count} ${sender.count === 1 ? 'row' : 'rows'}`, 'fig-body'),
        );
        const firstSlot = bucket * bucketCapacity;
        walls.append(
          rect(431, rowY(firstSlot) - 2, 288, 60, { fill: sender.tint, 'fill-opacity': 0.42, stroke: sender.ink, 'stroke-width': 1.2 }),
          label(674, rowY(firstSlot) + 32, `Bucket ${sender.name}`, 'fig-body', { 'text-anchor': 'middle' }),
        );
        for (let index = 0; index < sender.count; index += 1) {
          const node = svgEl('g', { class: 'row' });
          const fill = rect(0, 0, 34, 16, { rx: 3, fill: sender.tint, stroke: sender.ink, 'stroke-width': 1.3 });
          const letter = label(17, 12.5, sender.name, 'fig-body fade', { 'text-anchor': 'middle', 'font-weight': 700 });
          const cross = svgEl('path', {
            d: 'm12 3 10 10 m0-10-10 10', stroke: '#b53c26', 'stroke-width': 1.9,
            'stroke-linecap': 'round', class: 'fade',
          });
          node.append(fill, letter, cross);
          rows.push({
            node, fill, letter, cross, sender,
            source: [122 + index * 42, y + 20],
            fixedIndex: firstSlot + index,
            packedIndex,
            overflows: index >= bucketCapacity,
          });
          packedIndex += 1;
        }
      });

      svg.append(walls);
      for (let i = 0; i < capacity; i += 1) {
        svg.append(rect(443, rowY(i), 182, 16, {
          rx: 3, fill: '#f5efe7', stroke: '#8d8276', 'stroke-dasharray': '4 3', 'stroke-opacity': .8,
        }));
      }
      const bufferTag = svgEl('g', { class: 'fade' });
      bufferTag.append(
        label(674, 162, 'Shared', 'fig-body', { 'text-anchor': 'middle' }),
        label(674, 180, 'buffer', 'fig-body', { 'text-anchor': 'middle' }),
      );
      svg.append(bufferTag, ...rows.map(row => row.node));

      svg.append(
        label(16, 317, 'Mochi · 64 GPUs, 384 experts'),
        label(16, 336, '24,576 (sender, expert) buckets  →  4,096 (sender, receiver) buckets  →  64 receiver buffers', 'fig-body'),
      );

      stageEl.append(svg);
      return { svg, rows, walls, bufferTag };
    },
    renderStep(index, step, { svg, rows, walls, bufferTag }) {
      svg.setAttribute('aria-label', step.diagram);
      walls.style.opacity = index === 1 ? '1' : '0';
      bufferTag.style.opacity = index === 2 ? '1' : '0';

      rows.forEach(row => {
        const dropped = index === 1 && row.overflows;
        const received = index > 0 && !dropped;
        const destination = index === 1 ? row.fixedIndex : row.packedIndex;
        const [x, y] = received ? [443, rowY(destination)] : row.source;
        row.node.style.transform = `translate(${x}px, ${y}px)`;
        row.fill.style.width = received ? '182px' : '34px';
        row.fill.style.fill = dropped ? '#f1cfc6' : row.sender.tint;
        row.fill.style.stroke = dropped ? '#b53c26' : row.sender.ink;
        row.letter.style.opacity = dropped ? '0' : '1';
        row.cross.style.opacity = dropped ? '1' : '0';
      });
    },
  });
}
