import { createFigurePlayer, svgEl } from './figure-player.js';

const slug = 'ragged-ep-walkthrough';
const title = 'Ragged expert parallelism with one update per peer';
const experts = [
  { ink: '#a0522d', tint: '#e9d2c5' },
  { ink: '#2a72a0', tint: '#cde0ec' },
  { ink: '#6b7f1e', tint: '#dbe2bf' },
  { ink: '#8a4a8c', tint: '#e3cee4' },
];

// Three origin tokens per rank, each routed to two experts.
const routing = [
  [['A', [0, 2]], ['B', [1, 3]], ['C', [0, 2]]],
  [['D', [0, 3]], ['E', [1, 2]], ['F', [1, 3]]],
];
const rankX = [16, 388];
const localRowY = 70;
const receiveRowY = 197;
const weightNames = ['W₀', 'W₁', 'W₂', 'W₃'];
const steps = [
  {
    title: 'All-gather send sizes',
    pill: '1. Counts',
    narration: 'All-gather the (EP, E) matrix of token counts for all (sender, expert) pairs and take a prefix sum over lower-numbered senders for each receiver to compute output_offsets.',
    diagram: 'Rank 0 has expert counts 2, 1, 2, 1 and Rank 1 has 1, 2, 1, 2. Each sends three rows to each destination. Each destination places Rank 0 at offset 0 and Rank 1 at offset 3.',
  },
  {
    title: 'Dispatch tokens with ragged_all_to_all',
    pill: '2. Dispatch',
    narration: 'Tokens land in each rank’s receive buffer packed in sender order, sized to uniform load times a capacity factor.',
    diagram: 'Rank 0 receives A–E0, C–E0, B–E1 at offset 0 and D–E0, E–E1, F–E1 at offset 3. Rank 1 receives the corresponding E2 and E3 rows.',
  },
  {
    title: 'Sort received tokens by expert',
    pill: '3. Sort',
    narration: 'Tokens arrived sorted by (sender, expert); sort them by expert for ragged_dot and compute the (E_local,) local-expert group sizes from the (EP, E) count matrix.',
    diagram: 'On Rank 0, D–E0 moves ahead of B–E1, leaving three E0 rows and three E1 rows. Rank 1 similarly groups three E2 rows and three E3 rows.',
  },
  {
    title: 'Compute expert MLPs using ragged_dot',
    pill: '4. ragged_dot',
    narration: 'Compute the expert MLPs using ragged_dot, multiplying each local expert’s contiguous block by its own weight matrix.',
    diagram: 'Expert-ordered groups on both ranks are transformed by their own weights and shown as colored output chips.',
  },
  {
    title: 'Unsort output tokens',
    pill: '5. Unsort',
    narration: 'Undo the previous sort, putting tokens back in (sender, expert) order so each transfer is a contiguous slice along the first axis.',
    diagram: 'The transformed rows return to the sender order established at dispatch, with offsets 0 and 3 on each rank.',
  },
  {
    title: 'Return output tokens with ragged_all_to_all',
    pill: '6. Combine',
    narration: 'Return output tokens to the source with a second ragged_all_to_all.',
    diagram: 'All transformed rows travel back to their origin ranks. Rank 0 gets the outputs for A, B and C. Rank 1 gets the outputs for D, E and F.',
  },
  {
    title: 'Unpermute and take weighted sum',
    pill: '7. Sum',
    narration: 'Unpermute back to tokens and take the weighted sum over each token’s k experts.',
    diagram: 'Each origin rank places its expert outputs in token order, then reduces the two expert outputs for each token to one router-weighted output.',
  },
];

const rows = routing.flatMap((tokens, origin) =>
  tokens.flatMap(([token, ids], tokenIndex) =>
    ids.map((expert, choice) => ({
      origin, token, tokenIndex, expert, choice, destination: Math.floor(expert / 2),
    })),
  ),
);
const local = rankX.map((_, rank) => rows.filter(row => row.origin === rank).sort((a, b) => a.expert - b.expert));
const bySender = rankX.map((_, rank) => local.flat().filter(row => row.destination === rank));
const byExpert = bySender.map(list => [...list].sort((a, b) => a.expert - b.expert));
const counts = local.map(list => experts.map((_, expert) => list.filter(row => row.expert === expert).length));

function label(x, y, content, className = 'fig-label', attrs = {}) {
  return svgEl('text', { x, y, class: className, ...attrs }, content);
}

function rect(x, y, width, height, attrs = {}) {
  return svgEl('rect', { x, y, width, height, rx: 6, ...attrs });
}

// Local row: six tiles centred in the 336-wide panel. Receive row: three tiles
// centred in each of the two 152-wide group boxes.
function place(rank, slot, y) {
  if (y === receiveRowY) {
    return [rankX[rank] + 19 + 156 * Math.floor(slot / 3) + 50 * (slot % 3), y];
  }
  return [rankX[rank] + 22 + 50 * slot, y];
}

function position(row, stage) {
  if (stage === 6) {
    return [rankX[row.origin] + 22 + 102 * row.tokenIndex + 46 * row.choice, localRowY];
  }
  if (stage === 0 || stage === 5) {
    return place(row.origin, local[row.origin].indexOf(row), localRowY);
  }
  const order = stage === 2 || stage === 3 ? byExpert : bySender;
  return place(row.destination, order[row.destination].indexOf(row), receiveRowY);
}

export async function mount(root, options = {}) {
  root.classList.add(`fig-${slug}`);
  if (!document.querySelector(`[data-fig-style="${slug}"]`)) {
    const style = document.createElement('style');
    style.dataset.figStyle = slug;
    style.textContent = `
      .fig-${slug} svg .fig-title { font-size: 15px; }
      .fig-${slug} svg .fig-label { font-size: 13px; }
      .fig-${slug} svg .fig-body, .fig-${slug} svg .fig-mono { font-size: 12px; }
      .fig-${slug} svg .fig-value { font-size: 13px; }
      .fig-${slug} svg .row .fig-body { font-size: 11.5px; }
      .fig-${slug} svg .row { transition: transform 690ms cubic-bezier(.28,.66,.23,1); }
      .fig-${slug} svg .row rect, .fig-${slug} svg .row text { transition: fill 320ms ease; }
      .fig-${slug} svg .fade { transition: opacity 240ms ease; }
      .fig-${slug} svg[data-stage="2"] .swap-sort,
      .fig-${slug} svg[data-stage="4"] .swap-unsort {
        animation: ragged-ep-lift 690ms cubic-bezier(.28,.66,.23,1);
      }
      @keyframes ragged-ep-lift { 50% { transform: translateY(var(--lift)); } }
    `;
    document.head.append(style);
  }

  return createFigurePlayer(root, {
    title,
    steps,
    autoplay: options.autoplay ?? true,
    stepDurationMs: 4100,
    buildStage(stageEl) {
      const svg = svgEl('svg', { viewBox: '0 0 740 262', role: 'img' });
      svg.append(rect(0, 0, 740, 262, { rx: 0, fill: '#ede4d8' }));
      const matrix = svgEl('g', { class: 'fade' });
      const receive = svgEl('g', { class: 'fade' });
      const reduce = svgEl('g', { class: 'fade' });

      const panels = rankX.map((x, rank) => {
        svg.append(
          label(x, 26, `Rank ${rank}`, 'fig-title'),
          label(x + 336, 26, `Owns E${2 * rank} and E${2 * rank + 1}`, 'fig-body', { 'text-anchor': 'end' }),
          rect(x, 36, 336, 84, { rx: 8, fill: '#f5efe7', stroke: '#cbbca9' }),
        );
        const localTitle = label(x + 16, 58, '');
        const sourceSlots = svgEl('g', { class: 'fade' });
        for (let i = 0; i < local[rank].length; i += 1) {
          const [slotX] = place(rank, i, localRowY);
          sourceSlots.append(rect(slotX, localRowY, 42, 40, {
            fill: '#e7ddd3', stroke: '#cbbca9', 'stroke-dasharray': '4 3',
          }));
        }
        svg.append(localTitle, sourceSlots);

        receive.append(rect(x, 140, 336, 108, { rx: 8, fill: '#f5efe7', stroke: '#cbbca9' }));
        const receiveTitle = label(x + 16, 162, '');
        const slots = [0, 1].map(group => {
          const start = x + 14 + group * 156;
          const box = rect(start, 172, 152, 70, { fill: '#e7ddd3', stroke: '#cbbca9' });
          const text = label(start + 76, 189, '', 'fig-body', { 'text-anchor': 'middle' });
          receive.append(box, text);
          return { box, text };
        });
        receive.append(receiveTitle);

        reduce.append(
          rect(x, 140, 336, 108, { rx: 8, fill: '#f5efe7', stroke: '#cbbca9' }),
          label(x + 16, 162, 'Weighted output per token'),
        );
        routing[rank].forEach(([token], i) => {
          const start = x + 22 + 102 * i;
          const mid = start + 44;
          reduce.append(
            svgEl('path', {
              d: `M${mid} 122V138 m-4-5 4 5 4-5`,
              fill: 'none', stroke: '#8d8276', 'stroke-width': 1.5,
            }),
            rect(start, 186, 88, 40, { fill: '#dbe2bf', stroke: '#6b7f1e' }),
            label(mid, 211, token, 'fig-value', { 'text-anchor': 'middle' }),
          );
        });

        matrix.append(rect(x, 140, 336, 108, { rx: 8, fill: '#f5efe7', stroke: '#cbbca9' }));
        return { localTitle, sourceSlots, receiveTitle, slots };
      });

      matrix.append(
        label(32, 164, 'all_gather → (EP, E) = (2, 4)', 'fig-mono'),
        label(152, 188, 'to R0', 'fig-body', { 'text-anchor': 'middle' }),
        label(256, 188, 'to R1', 'fig-body', { 'text-anchor': 'middle' }),
        svgEl('path', { d: 'M204 174V238', stroke: '#cbbca9' }),
        label(404, 166, 'send_sizes', 'fig-mono'),
        label(708, 166, '[3, 3]', 'fig-mono', { 'text-anchor': 'end' }),
        label(404, 184, 'Per sender · counts by destination', 'fig-body'),
        label(404, 214, 'output_offsets', 'fig-mono'),
        label(708, 214, '[0, 3]', 'fig-mono', { 'text-anchor': 'end' }),
        label(404, 232, 'Per receiver · offsets by sender', 'fig-body'),
      );
      counts.forEach((vector, rank) => {
        const y = 211 + 22 * rank;
        matrix.append(
          label(32, y, `R${rank}`, 'fig-body'),
          label(152, y, vector.slice(0, 2).join(', '), 'fig-mono', { 'text-anchor': 'middle' }),
          label(256, y, vector.slice(2).join(', '), 'fig-mono', { 'text-anchor': 'middle' }),
        );
      });
      svg.append(matrix, receive, reduce);

      const tiles = rows.map(row => {
        const colors = experts[row.expert];
        const node = svgEl('g', { class: 'row' });
        const tile = svgEl('g');
        const shell = rect(0, 0, 42, 40, { fill: colors.tint, stroke: colors.ink, 'stroke-width': 1.4 });
        const expert = label(21, 16, `E${row.expert}`, 'fig-value', { 'text-anchor': 'middle' });
        const token = label(21, 33, row.token, 'fig-body', { 'text-anchor': 'middle' });
        const mark = rect(3, 4, 3, 32, { class: 'fade', fill: colors.ink, rx: 1.5 });
        const unsorted = bySender[row.destination].indexOf(row);
        const sorted = byExpert[row.destination].indexOf(row);
        if (sorted !== unsorted) {
          tile.classList.add('swap-sort', 'swap-unsort');
          tile.style.setProperty('--lift', sorted < unsorted ? '-22px' : '24px');
        }
        tile.append(shell, expert, token, mark);
        node.append(tile);
        svg.append(node);
        return { row, node, shell, expert, token, mark, colors };
      });
      stageEl.append(svg);
      return { svg, panels, tiles, matrix, receive, reduce };
    },
    renderStep(stage, step, ctx) {
      const { svg, panels, tiles, matrix, receive, reduce } = ctx;
      svg.dataset.stage = String(stage);
      svg.setAttribute('aria-label', step.diagram);
      matrix.style.opacity = stage === 0 ? '1' : '0';
      receive.style.opacity = stage > 0 && stage < 6 ? '1' : '0';
      reduce.style.opacity = stage === 6 ? '1' : '0';

      const expertOrder = stage === 2 || stage === 3;
      panels.forEach(({ localTitle, sourceSlots, receiveTitle, slots }, rank) => {
        sourceSlots.style.opacity = stage > 0 && stage < 5 ? '1' : '0';
        localTitle.textContent = [
          `Local counts [${counts[rank].join(', ')}]`,
          'Local dispatch complete',
          'Local dispatch complete',
          'Local dispatch complete',
          'Local dispatch complete',
          'Returned expert outputs',
          'Outputs in token order',
        ][stage];
        receiveTitle.textContent = [
          '', 'Receive buffer · sender order', 'Receive buffer · expert order', 'Grouped matmul',
          'Receive buffer · sender order', 'Return to origin', '',
        ][stage];
        slots.forEach(({ box, text }, group) => {
          const expert = rank * 2 + group;
          box.style.fill = expertOrder ? experts[expert].tint : '#e7ddd3';
          box.style.stroke = expertOrder ? experts[expert].ink : '#cbbca9';
          text.textContent = expertOrder
            ? (stage === 3 ? `E${expert} × ${weightNames[expert]}` : `E${expert} · 3 rows`)
            : (stage === 5 ? `Back to R${group}` : `R${group} · offset ${3 * group}`);
        });
      });

      tiles.forEach(({ row, node, shell, expert, token, mark, colors }) => {
        const [x, y] = position(row, stage);
        node.style.transform = `translate(${x}px, ${y}px)`;
        // Olive needs its pale tint behind the type for contrast.
        const saturated = stage >= 3 && row.expert !== 2;
        shell.style.fill = saturated ? colors.ink : colors.tint;
        mark.style.opacity = stage >= 3 && row.expert === 2 ? '1' : '0';
        const foreground = saturated ? '#faf7f2' : '#1f1e1b';
        expert.style.fill = foreground;
        token.style.fill = foreground;
      });
    },
  });
}
