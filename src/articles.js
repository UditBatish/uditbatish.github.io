import { createSilk } from './silk.js';
import { initChrome } from './chrome.js';
import { paper } from './theme.js';
import posts from './articles-data.json';

const hero = document.querySelector('.hero');
const silk = createSilk({
  canvas: document.getElementById('field'),
  hero,
  anchor: document.querySelector('.headline'),
  paper: paper(),
});
addEventListener('themechange', () => silk.setPaper(paper()));
initChrome({ lightFrom: () => hero.offsetHeight * silk.fade()[0] - 40 });

// ---------- helpers ----------
const esc = (t = '') => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const when = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

// Substack's CDN resizes its own uploads; other covers (Unsplash) come as they are
function img(url, w) {
  if (!url) return '';
  if (url.includes('substack-post-media')) {
    // animated GIF covers run to 10 MB: show a still first frame instead
    const fmt = /\.gif$/i.test(url) ? 'f_jpg' : 'f_auto';
    return `https://substackcdn.com/image/fetch/w_${w},c_limit,${fmt},q_auto:good,fl_progressive:steep/${encodeURIComponent(url)}`;
  }
  return url;
}
const srcset = (url) => url && url.includes('substack-post-media')
  ? `srcset="${[480, 720, 1080, 1456].map((w) => `${img(url, w)} ${w}w`).join(', ')}"` : '';

// the cover's own dark tone fills the frame while the image loads
const tint = (p) => (p.tint ? `--tint-c: rgb(${p.tint.join(',')})` : '');

function meta(p) {
  return `<p class="post-meta"><time datetime="${p.date}">${when(p.date)}</time>` +
    (p.minutes ? `<span aria-hidden="true">·</span><span>${p.minutes} min read</span>` : '') + '</p>';
}

function cover(p, sizes, eager) {
  return `<div class="post-cover" style="${tint(p)}">` +
    (p.cover ? `<img src="${img(p.cover, 1080)}" ${srcset(p.cover)} sizes="${sizes}" alt="" ` +
      `loading="${eager ? 'eager' : 'lazy'}" decoding="async" />` : '') +
    '</div>';
}

// ---------- render ----------
const [lead, ...rest] = posts;

if (lead) {
  document.querySelector('.lead-post').innerHTML =
    `<a class="post post--lead reveal" href="${lead.url}" target="_blank" rel="noopener">
      ${cover(lead, '(max-width: 900px) 100vw, 640px', true)}
      <div class="post-text">
        <p class="post-tag">Latest</p>
        <h2 class="post-title">${esc(lead.title)}</h2>
        ${lead.subtitle ? `<p class="post-sub">${esc(lead.subtitle)}</p>` : ''}
        ${meta(lead)}
        <span class="post-go">Read on Substack <span aria-hidden="true">↗</span></span>
      </div>
    </a>`;
}

document.querySelector('.post-grid').innerHTML = rest.map((p) =>
  `<a class="post reveal" href="${p.url}" target="_blank" rel="noopener">
    ${cover(p, '(max-width: 640px) 100vw, (max-width: 1000px) 50vw, 360px', false)}
    <div class="post-text">
      <h3 class="post-title">${esc(p.title)}</h3>
      ${p.subtitle ? `<p class="post-sub">${esc(p.subtitle)}</p>` : ''}
      ${meta(p)}
    </div>
  </a>`).join('');

// covers fade in once loaded (cached ones may already be done)
document.querySelectorAll('.post-cover img').forEach((im) => {
  const show = () => im.classList.add('in');
  if (im.complete && im.naturalWidth) show(); else im.addEventListener('load', show, { once: true });
});

// ---------- reveal on scroll ----------
const reveals = [...document.querySelectorAll('.reveal, .subscribe')];
if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) {
  reveals.forEach((el) => el.classList.add('shown'));
} else {
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      // cards in the same row come in one after another
      const row = [...e.target.parentElement.children].indexOf(e.target) % 3;
      e.target.style.transitionDelay = `${row * 90}ms`;
      e.target.classList.add('shown');
      io.unobserve(e.target);
    });
  }, { rootMargin: '0px 0px -8% 0px' });
  reveals.forEach((el) => io.observe(el));
}
