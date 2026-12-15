// Progressive enhancement for the figures in
// content/blog/upgrading-the-engine-in-flight.md.
//
// The post's Markdown holds an ordinary SVG image and caption for every
// figure, so the post reads completely without JavaScript. This script
// upgrades them in place:
//   - a stepped figure's still image becomes the live, steppable SVG;
//   - a static chart's image becomes inline SVG, so its text uses the page's
//     web font (an SVG loaded through <img> cannot).

const STEPPED = new Set([
  'buffer-granularity-drops',
  'ragged-ep-walkthrough',
  'expert-sorted-layout',
  'balanced-copy-blocks',
  'two-pass-overlap',
  'imbalance-mitigations',
]);

const ASSETS = '/assets/openathena/assets/images/blog/upgrading-the-engine-in-flight/';

async function stepped(image, name) {
  const { mount } = await import(`./${name}.js`);
  const root = document.createElement('div');
  image.replaceWith(root);
  try {
    await mount(root);
  } catch (error) {
    root.replaceWith(image);
    throw error;
  }
}

async function inline(image) {
  const response = await fetch(image.src);
  if (!response.ok) throw new Error(`${response.status} ${image.src}`);
  const svg = new DOMParser()
    .parseFromString(await response.text(), 'image/svg+xml').documentElement;
  if (svg.nodeName !== 'svg') throw new Error(`Not an SVG: ${image.src}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', image.alt);
  svg.style.cssText = 'display:block;width:100%;height:auto';
  // A shadow root keeps each chart's own <style> rules to itself.
  const host = document.createElement('div');
  host.className = 'rep-static';
  host.style.cssText = 'border-radius:8px;overflow:hidden;'
    + 'box-shadow:0 1px 3px rgba(0,0,0,0.08),0 4px 12px rgba(0,0,0,0.05)';
  host.attachShadow({ mode: 'open' }).append(svg);
  image.replaceWith(host);
}

for (const image of document.querySelectorAll(`.blog-post-content figure > img[src^="${ASSETS}"]`)) {
  const name = image.getAttribute('src').slice(ASSETS.length).replace(/\.svg$/, '');
  const upgrade = STEPPED.has(name) ? stepped(image, name) : inline(image);
  upgrade.catch((error) => console.error('Figure upgrade failed:', name, error));
}
