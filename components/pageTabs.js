import { $, html, icon, raw } from '../js/core/dom.js';

/* Section tabs for one page: a floating bar above the bottom navigation on phones, a sticky top bar on desktop.
   The arrow buttons appear only when the tabs do not fit. */
export const pageTabs = (tabs, cur) => html`<nav class="ptabs" aria-label="Page sections">
  <button type="button" class="ptabs-arrow" data-scroll="-1" aria-label="Scroll tabs left" hidden>${icon('chevron-left', 'i-sm')}</button>
  <div class="ptabs-track">${tabs.map(([k, label, ico]) => html`<button type="button" data-tab="${k}" ${k === cur ? raw('aria-current="page"') : ''}>${icon(ico, 'i-sm')}<span>${label}</span></button>`)}</div>
  <button type="button" class="ptabs-arrow" data-scroll="1" aria-label="Scroll tabs right" hidden>${icon('chevron-right', 'i-sm')}</button></nav>`;

/** Call after every re-render. The page may still be hidden by the router, so measure on the next frame. */
export function wireTabs(el) {
  requestAnimationFrame(() => {
    const track = $('.ptabs-track', el); if (!track) return;
    const [left, right] = el.querySelectorAll('.ptabs-arrow');
    const sync = () => {
      const over = track.scrollWidth > track.clientWidth + 2;
      left.hidden = right.hidden = !over;
      left.disabled = track.scrollLeft < 2; right.disabled = track.scrollLeft + track.clientWidth > track.scrollWidth - 2;
    };
    left.onclick = () => track.scrollBy({ left: -160, behavior: 'smooth' });
    right.onclick = () => track.scrollBy({ left: 160, behavior: 'smooth' });
    track.onscroll = sync; sync();
    const active = $('[aria-current]', track); // centre it after the arrows have taken their space
    if (active) track.scrollLeft = active.offsetLeft - (track.clientWidth - active.offsetWidth) / 2;
    sync();
  });
}
