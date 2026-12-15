/**
 * Step-through player for the live SVG figures in
 * content/blog/upgrading-the-engine-in-flight.md.
 *
 * Layout: the SVG stage, then one line holding a small stepper
 * ("‹ 3 / 7 ›") and the current stage's title and narration.
 * Clicking the stage steps forward; ArrowLeft / ArrowRight step when the
 * figure has focus. There is no autoplay.
 */

const STYLE = `
.rep-figure {
  --oa-page-bg: #bdb1a5; --oa-paper: #dccfc3; --oa-panel: #ede4d8; --oa-panel-alt: #e7ddd3;
  --oa-panel-inset: #f5efe7; --oa-border: #8d8276; --oa-border-soft: #cbbca9; --oa-grid: #d6c8b8;
  --oa-ink: #1f1e1b; --oa-ink-2: #4a433b; --oa-muted: #61574d; --oa-on-color: #faf7f2;
  --oa-sienna: #a0522d; --oa-sienna-soft: #e9d2c5; --oa-blue: #2a72a0; --oa-blue-soft: #cde0ec;
  --oa-olive: #6b7f1e; --oa-olive-soft: #dbe2bf; --oa-plum: #8a4a8c; --oa-plum-soft: #e3cee4;
  --oa-amber: #b07d2b; --oa-amber-soft: #eddcc0; --oa-danger: #b53c26; --oa-danger-soft: #f1cfc6;
  --oa-accent: #9e6d43; --oa-btn-bg: #9e9284;
  --oa-font-sans: 'Lato', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  --oa-font-mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}
.blog-post-content figure.rep-figure { text-align: left; }
.rep-figure .rep-stage { border: 1px solid var(--border); border-radius: 8px; overflow: hidden; background: var(--oa-panel); cursor: pointer; }
.rep-figure .rep-stage svg { display: block; width: 100%; height: auto; margin: 0; font-family: var(--oa-font-sans); }
.rep-figure .fig-title { font-family: var(--oa-font-sans); font-size: 15.5px; font-weight: 700; fill: #1f1e1b; }
.rep-figure .fig-subtitle { font-family: var(--oa-font-sans); font-size: 12.5px; font-weight: 400; fill: #61574d; }
.rep-figure .fig-label { font-family: var(--oa-font-sans); font-size: 12.5px; font-weight: 600; fill: #1f1e1b; }
.rep-figure .fig-body { font-family: var(--oa-font-sans); font-size: 12px; font-weight: 400; fill: #4a433b; }
.rep-figure .fig-value { font-family: var(--oa-font-sans); font-size: 12.5px; font-weight: 700; fill: #1f1e1b; font-variant-numeric: tabular-nums; }
.rep-figure .fig-tick { font-family: var(--oa-font-sans); font-size: 11.5px; font-weight: 400; fill: #61574d; font-variant-numeric: tabular-nums; }
.rep-figure .fig-mono { font-family: var(--oa-font-mono); font-size: 11.5px; font-weight: 500; fill: #1f1e1b; }
.rep-figure .fig-on-color { font-family: var(--oa-font-sans); font-size: 11.5px; font-weight: 700; fill: #faf7f2; }

.rep-figure .rep-line { display: flex; align-items: baseline; gap: 12px; margin: 8px 2px 0; font-size: 14px; line-height: 1.5; }
.rep-figure .rep-column { flex: 1; min-width: 0; }
.rep-figure .rep-stepper { display: inline-flex; align-items: center; gap: 2px; flex: none; font-variant-numeric: tabular-nums; white-space: nowrap; }
.rep-figure .rep-stepper button { border: 0; background: none; padding: 0 8px 2px; font: inherit; font-size: 22px; line-height: 1; color: var(--text); cursor: pointer; border-radius: 4px; }
.rep-figure .rep-stepper button:hover:not(:disabled) { color: var(--accent); }
.rep-figure .rep-stepper button:disabled { opacity: 0.35; cursor: default; }
.blog-post-content .rep-figure .rep-text { margin: 0; font-size: 14px; line-height: 1.5; }
.rep-figure .rep-text strong { font-weight: 700; }

.rep-figure .oa-anim-extras { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; margin: 6px 0 0; font-size: 13px; color: var(--oa-ink-2); }
.rep-figure .oa-anim-extras button.oa-chip { padding: 3px 10px; font: inherit; font-size: 12.5px; font-weight: 600; border-radius: 999px; border: 1px solid var(--border); background: var(--oa-panel-inset); color: var(--text); cursor: pointer; }
.rep-figure .oa-anim-extras button.oa-chip[aria-pressed="true"] { background: var(--oa-sienna); border-color: var(--oa-sienna); color: var(--oa-on-color); }

.rep-figure:focus-visible, .rep-figure button:focus-visible { outline: 3px solid var(--accent); outline-offset: 3px; }
@media (prefers-reduced-motion: reduce) {
  .rep-figure svg * { transition-duration: 0.01ms !important; animation-duration: 0.01ms !important; }
}
`;

function ensureStyle() {
  if (document.querySelector('style[data-rep-style]')) return;
  const style = document.createElement('style');
  style.dataset.repStyle = '';
  style.textContent = STYLE;
  document.head.append(style);
}

function button(label, onClick, ariaLabel) {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = label;
  element.setAttribute('aria-label', ariaLabel);
  element.title = ariaLabel;
  element.addEventListener('click', onClick);
  return element;
}

export function createFigurePlayer(root, config) {
  const { title, steps, buildStage, renderStep, buildExtras } = config;
  if (!root) throw new Error('createFigurePlayer: missing root element');
  if (!Array.isArray(steps) || steps.length === 0) {
    throw new Error('createFigurePlayer: steps must be a non-empty array');
  }
  ensureStyle();

  // The host is the <figure>; its <figcaption> stays in place after `root`.
  const figure = root.closest('figure') || root;
  figure.classList.add('rep-figure');
  figure.tabIndex = 0;
  figure.setAttribute('aria-label', title);
  root.innerHTML = '';

  const stageEl = document.createElement('div');
  stageEl.className = 'rep-stage';
  stageEl.title = 'Click to step forward';
  root.append(stageEl);

  const line = document.createElement('div');
  line.className = 'rep-line';
  const stepper = document.createElement('span');
  stepper.className = 'rep-stepper';
  stepper.setAttribute('role', 'group');
  stepper.setAttribute('aria-label', `${title} stages`);
  const previous = button('‹', () => go(index - 1), 'Previous stage');
  const count = document.createElement('span');
  const next = button('›', () => go(index + 1), 'Next stage');
  stepper.append(previous, count, next);
  const text = document.createElement('p');
  text.className = 'rep-text';
  text.setAttribute('aria-live', 'polite');
  const label = document.createElement('strong');
  const narration = document.createTextNode('');
  text.append(label, narration);
  const column = document.createElement('div');
  column.className = 'rep-column';
  column.append(text);
  line.append(stepper, column);
  root.append(line);

  // Optional per-figure controls (a toggle, say) sit below the stage text.
  let extrasEl = null;
  if (typeof buildExtras === 'function') {
    extrasEl = document.createElement('div');
    extrasEl.className = 'oa-anim-extras';
    column.append(extrasEl);
  }

  let index = 0;
  const ctx = buildStage(stageEl, { root });

  function setText(step) {
    label.textContent = `${step.title}.`;
    narration.textContent = step.narration ? ` ${step.narration}` : '';
  }

  function update() {
    const step = steps[index];
    previous.disabled = index === 0;
    next.disabled = index === steps.length - 1;
    count.textContent = `${index + 1} / ${steps.length}`;
    setText(step);
    root.dataset.stageIndex = String(index);
    figure.dataset.stageIndex = String(index);
    renderStep(index, step, ctx);
  }

  function go(target, { wrap = false } = {}) {
    const last = steps.length - 1;
    index = wrap ? (target + steps.length) % steps.length : Math.max(0, Math.min(last, target));
    update();
  }

  const rerender = () => renderStep(index, steps[index], ctx);
  if (extrasEl) buildExtras(extrasEl, { ctx, rerender, go, stop: () => {} });

  stageEl.addEventListener('click', () => go(index + 1, { wrap: true }));
  figure.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    if (event.target.closest('.oa-anim-extras')) return;
    event.preventDefault();
    go(index + (event.key === 'ArrowRight' ? 1 : -1));
  });

  // Reserve room for the longest stage text so the caption below does not
  // move as the reader steps.
  let width = 0;
  function reserve() {
    if (text.clientWidth === width) return;
    width = text.clientWidth;
    text.style.minHeight = '';
    let tallest = 0;
    for (const step of steps) {
      setText(step);
      tallest = Math.max(tallest, text.offsetHeight);
    }
    setText(steps[index]);
    text.style.minHeight = `${tallest}px`;
  }
  if ('ResizeObserver' in window) new ResizeObserver(reserve).observe(line);

  update();
  reserve();

  const api = {
    go,
    start: () => {},
    stop: () => {},
    toggle: () => {},
    rerender,
    getIndex: () => index,
    getStepCount: () => steps.length,
  };
  root.__oaPlayer = api;
  figure.__oaPlayer = api;
  return api;
}

/** Convenience helper for creating SVG elements. */
export function svgEl(tag, attrs = {}, text) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) el.setAttribute(k, String(v));
  }
  if (text !== undefined) el.textContent = String(text);
  return el;
}
