import { $, $$, html, icon, mount, delegate, raw } from '../js/core/dom.js';
import { api } from '../js/core/api.js';
import { addDays, dateShort, dateFull } from '../js/core/format.js';
import { confirmDialog } from '../components/modal.js';
import { toast } from '../components/toast.js';
import { pageTabs, wireTabs } from '../components/pageTabs.js';
import { photoData } from '../components/photo.js';

/* 360-day transformation: one photo and your own tasks, every day. */
const TABS = [['today', 'Today', 'calendar-check'], ['grid', '360 days', 'target'], ['photos', 'Photos', 'image'], ['tasks', 'My tasks', 'list-todo']];
const mem = { tab: 'today', date: '' };

export default async function transform(el) {
  let { plan, days, today } = await api.get('/transform');
  let queue = Promise.resolve(); let busy = false;
  const dayMap = () => new Map(days.map((d) => [d.date, d]));
  const dates = () => Array.from({ length: plan.totalDays }, (_, i) => addDays(plan.startDate, i));
  const clampDate = () => {
    const last = today < plan.endDate ? today : plan.endDate;
    if (!mem.date || mem.date < plan.startDate || mem.date > last) mem.date = last < plan.startDate ? plan.startDate : last;
  };
  const blank = (date) => ({ date, done: [], water: 0, note: '', photo: '', complete: false });

  const setup = () => html`<section class="panel t-setup"><h2>360-day transformation</h2>
    <p>Every day: upload one photo, finish your tasks, drink your water. In 360 days you can see exactly how far you came.</p>
    <form data-setup class="ec-lead"><input class="input" type="date" name="startDate" value="${today}" aria-label="Start date" required><button class="btn btn-primary" type="submit">Start my 360 days</button></form>
    <p class="muted">You begin with Gym, Clean diet and 8 glasses of water. You can change these at any time.</p></section>`;

  const stats = () => {
    const map = dayMap(); let streak = 0;
    for (let d = map.get(today)?.complete ? today : addDays(today, -1); map.get(d)?.complete; d = addDays(d, -1)) streak += 1;
    const no = Math.max(0, Math.min(plan.totalDays, Math.round((Date.parse(today) - Date.parse(plan.startDate)) / 86400000) + 1));
    const done = days.filter((d) => d.complete && d.date >= plan.startDate && d.date <= plan.endDate).length;
    return { no, done, streak, photos: days.filter((d) => d.photo).length };
  };

  const views = {
    today() {
      if (today < plan.startDate) return html`<section class="panel"><h3>Starts ${dateFull(plan.startDate)}</h3><p class="muted">You can change the start date under My tasks.</p></section>`;
      const d = dayMap().get(mem.date) || blank(mem.date);
      const total = plan.tasks.length + 1;
      const isDone = (t) => (t.type === 'water' ? d.water >= 8 : d.done.includes(t.id));
      const got = plan.tasks.filter(isDone).length + (d.photo ? 1 : 0);
      const n = dates().indexOf(mem.date) + 1;
      return html`<div class="t-day"><button class="btn btn-sm" type="button" data-step="-1" aria-label="Previous day" ${mem.date <= plan.startDate ? raw('disabled') : ''}>${icon('chevron-left', 'i-sm')}</button>
          <div><b>Day ${n} of ${plan.totalDays}</b><span>${mem.date === today ? 'Today' : dateFull(mem.date)}</span></div>
          <button class="btn btn-sm" type="button" data-step="1" aria-label="Next day" ${mem.date >= today || mem.date >= plan.endDate ? raw('disabled') : ''}>${icon('chevron-right', 'i-sm')}</button></div>
        <div class="t-cols"><section class="panel t-photo">
          ${d.photo ? html`<img src="${d.photo}" alt="Photo for day ${n}">` : html`<div class="t-nophoto">${icon('image')}<p>${busy ? 'Uploading…' : 'No photo for this day yet'}</p></div>`}
          <div class="page-actions"><label class="btn btn-primary">${icon('image', 'i-sm')} ${busy ? 'Uploading…' : d.photo ? 'Replace photo' : 'Upload today’s photo'}<input type="file" accept="image/png,image/jpeg,image/webp" data-file hidden ${busy ? raw('disabled') : ''}></label>
          ${d.photo ? html`<button class="btn btn-ghost" type="button" data-nophoto>Remove</button>` : ''}</div></section>
        <section class="panel"><div class="panel-head"><h3>${d.complete ? 'Day complete' : `${got} of ${total} done`}</h3></div>
          <div class="bar"><i style="width:${(got / total) * 100}%"></i></div>
          <div class="t-task ${d.photo ? 'on' : ''}"><span class="check" aria-hidden="true" data-on="${String(!!d.photo)}">${icon('check', 'i-sm')}</span><span>Daily photo</span></div>
          ${plan.tasks.map((t) => (t.type === 'water' ? html`<div class="t-task water ${isDone(t) ? 'on' : ''}"><span>${t.title} (${d.water}/8)</span><div class="glasses">${Array.from({ length: 8 }, (_, i) => html`<button type="button" data-water="${i + 1}" aria-pressed="${String(i < d.water)}" aria-label="${i + 1} glasses">${i + 1}</button>`)}</div></div>`
          : html`<button type="button" class="t-task ${isDone(t) ? 'on' : ''}" data-task="${t.id}" aria-pressed="${String(isDone(t))}"><span class="check" data-on="${String(isDone(t))}">${icon('check', 'i-sm')}</span><span>${t.title}</span></button>`))}
          <form class="ec-lead" data-addtask><input class="input" name="title" maxlength="80" placeholder="Add another daily task" aria-label="New task" required><button class="btn" type="submit">Add</button></form>
          <label class="t-note">Note for this day<textarea class="input" maxlength="500" data-note>${d.note}</textarea></label></section></div>`;
    },
    grid() {
      const map = dayMap(); const all = dates();
      return html`<p class="legend"><span data-s="done">Complete</span><span data-s="part">Partly done</span><span data-s="miss">Missed</span></p>
        <div class="t-months">${Array.from({ length: 12 }, (_, m) => html`<section class="panel"><h3>Month ${m + 1}</h3><div class="t-grid">${all.slice(m * 30, m * 30 + 30).map((date, i) => {
          const d = map.get(date); const s = d?.complete ? 'done' : d && (d.photo || d.done.length || d.water) ? 'part' : date < today ? 'miss' : '';
          return html`<button type="button" data-open="${date}" data-s="${s}" title="${dateShort(date)}" aria-label="Day ${m * 30 + i + 1}, ${dateShort(date)}" ${date > today ? raw('disabled') : ''}>${m * 30 + i + 1}</button>`;
        })}</div></section>`)}</div>`;
    },
    photos() {
      const list = days.filter((d) => d.photo && d.date >= plan.startDate && d.date <= plan.endDate);
      const all = dates();
      const fig = (d, label) => html`<figure><img src="${d.photo}" alt="${label}" loading="lazy"><figcaption>${label}<span>${dateFull(d.date)}</span></figcaption></figure>`;
      if (!list.length) return html`<section class="panel"><h3>No photos yet</h3><p class="muted">Upload your first one on the Today tab.</p></section>`;
      return html`${list.length > 1 ? html`<section class="panel"><h3>Before and now</h3><div class="t-compare">${fig(list[0], 'First photo')}${fig(list[list.length - 1], 'Latest photo')}</div></section>` : ''}
        <div class="t-gallery">${list.slice().reverse().map((d) => fig(d, `Day ${all.indexOf(d.date) + 1}`))}</div>`;
    },
    tasks() {
      return html`<form class="panel stack" data-tasks><h3>Daily tasks</h3><p class="muted">The photo is always required. Changes apply from today; earlier days keep their result.</p>
        ${plan.tasks.map((t) => html`<div class="t-edit" data-id="${t.id}"><input class="input" value="${t.title}" maxlength="80" aria-label="Task name" required><button class="btn btn-sm btn-ghost" type="button" data-rm>${icon('trash-2', 'i-sm')} Remove</button></div>`)}
        <button class="btn btn-primary" type="submit">Save tasks</button></form>
        <form class="panel" data-setup><h3>Start date</h3><div class="ec-lead"><input class="input" type="date" name="startDate" value="${plan.startDate}" aria-label="Start date" required><button class="btn" type="submit">Change</button></div></form>`;
    },
  };

  const draw = () => {
    if (!plan) return mount(el, html`<div class="studio">${setup()}</div>`);
    clampDate();
    const s = stats();
    mount(el, html`<div class="studio">${pageTabs(TABS, mem.tab)}
      <div class="kpis">${[['Current day', `${s.no} / ${plan.totalDays}`], ['Days completed', s.done], ['Streak', s.streak], ['Photos', s.photos]].map(([l, v]) => html`<div class="kpi"><span>${l}</span><b>${v}</b></div>`)}</div>
      ${views[mem.tab]()}</div>`);
    wireTabs(el);
  };

  const fail = (e) => toast(e.message, { type: 'error' });
  const put = (body) => { queue = queue.then(async () => { ({ plan, days, today } = await api.put('/transform', body)); draw(); }).catch(fail); return queue; };
  /** Saves one change for the selected day. Requests run one after another. */
  const saveDay = (body, date = mem.date) => {
    queue = queue.then(async () => {
      const { day } = await api.put(`/transform/days/${date}`, body);
      days = days.filter((d) => d.date !== date).concat(day).sort((a, b) => a.date.localeCompare(b.date));
      if (body.note === undefined) draw();
    }).catch(fail);
    return queue;
  };

  const onSubmit = (e) => {
    e.preventDefault(); const f = e.target;
    if (f.matches('[data-setup]')) put({ startDate: f.elements.startDate.value }).then(() => toast('Saved'));
    if (f.matches('[data-addtask]')) put({ tasks: [...plan.tasks, { title: f.elements.title.value }] });
    if (f.matches('[data-tasks]')) {
      const tasks = $$('.t-edit', f).map((r) => ({ id: r.dataset.id, title: $('input', r).value }));
      put({ tasks }).then(() => toast('Tasks saved'));
    }
  };
  el.addEventListener('submit', onSubmit);
  const on = (type, sel, fn) => delegate(el, type, sel, (e, b) => fn(b));
  const off = [
    on('click', '[data-tab]', (b) => { mem.tab = b.dataset.tab; draw(); window.scrollTo(0, 0); }),
    on('click', '[data-step]', (b) => { mem.date = addDays(mem.date, Number(b.dataset.step)); draw(); }),
    on('click', '[data-open]', (b) => { mem.date = b.dataset.open; mem.tab = 'today'; draw(); window.scrollTo(0, 0); }),
    on('click', '[data-task]', (b) => saveDay({ taskId: b.dataset.task, done: b.getAttribute('aria-pressed') !== 'true' })),
    on('click', '[data-water]', (b) => { const n = Number(b.dataset.water); const cur = dayMap().get(mem.date)?.water || 0; saveDay({ water: cur === n ? n - 1 : n }); }),
    on('change', '[data-note]', (b) => saveDay({ note: b.value })),
    on('change', '[data-file]', async (b) => {
      const file = b.files[0]; if (!file || busy) return;
      const date = mem.date;
      try {
        const photo = await photoData(file);
        busy = true; draw();
        await saveDay({ photo }, date);
      } catch (e) { fail(e); }
      busy = false; draw();
    }),
    on('click', '[data-nophoto]', async () => { if (await confirmDialog({ title: 'Remove this photo?', message: 'It is deleted permanently.', confirmText: 'Remove' })) saveDay({ photo: '' }); }),
    on('click', '[data-rm]', (b) => { if ($$('.t-edit', el).length > 1) b.closest('.t-edit').remove(); else toast('Keep at least one task.', { type: 'error' }); }),
  ];
  draw();
  return () => { el.removeEventListener('submit', onSubmit); off.forEach((f) => f()); };
}
