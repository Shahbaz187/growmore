import { $, html, icon, mount, delegate, raw } from '../js/core/dom.js';
import { api } from '../js/core/api.js';
import { state, reloadAccounts } from '../js/core/state.js';
import { money, dateShort, todayStr, addDays } from '../js/core/format.js';
import { getDraft, setDraft, delDraft } from '../js/core/draft.js';
import { openModal, confirmDialog, withLoading } from '../components/modal.js';
import { toast } from '../components/toast.js';
import { openDarazExpenseForm, DARAZ_EXPENSE } from '../components/businessForms.js';
import { pageTabs, wireTabs } from '../components/pageTabs.js';

/* E-commerce: digital games sold on Daraz and WhatsApp. No stock. */
const NAME = { daraz: 'Daraz', whatsapp: 'WhatsApp' };
const TABS = [['dash', 'Dashboard', 'layout-dashboard'], ['daraz', 'Daraz', 'store'], ['whatsapp', 'WhatsApp', 'smartphone'], ['games', 'Games', 'package'], ['expenses', 'Expenses', 'receipt']];
const RANGES = [['today', 'Today'], ['week', 'Last 7 days'], ['month', 'This month'], ['last', 'Last month'], ['all', 'All time']];
const mem = { tab: 'dash', range: 'month', q: '', paid: '', sort: 'new' };
const sum = (list, f) => list.reduce((t, x) => t + f(x), 0);
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const totals = (rows) => {
  const t = { n: rows.length, sales: sum(rows, (o) => o.price), costs: sum(rows, (o) => o.cost + o.other), received: sum(rows, (o) => o.received), due: sum(rows, (o) => (o.received ? 0 : o.price)) };
  return { ...t, profit: t.received - t.costs };
};
const inRange = (d) => {
  const today = todayStr(); const month = today.slice(0, 7);
  if (mem.range === 'today') return d === today;
  if (mem.range === 'week') return d >= addDays(today, -6) && d <= today;
  if (mem.range === 'month') return d.startsWith(month);
  if (mem.range === 'last') return d.startsWith(addDays(`${month}-01`, -1).slice(0, 7));
  return true;
};
const field = (name, label, value, type = 'text', extra = '') => html`<div class="field"><label for="f-${name}">${label}</label><input class="input" id="f-${name}" name="${name}" type="${type}" ${raw(type === 'number' ? 'min="0" step="0.01" inputmode="decimal"' : 'maxlength="120"')} value="${value ?? ''}" ${raw(extra)}></div>`;

function orderForm({ order, channel = 'daraz', game, games, onSaved }) {
  const key = `order-${order?.id || channel}`;
  const draft = game ? null : getDraft(key);
  const o = draft || order || { channel, date: todayStr(), product: game?.name, price: game?.price || '' };
  const m = openModal({ title: order ? 'Edit sale' : 'Add a sale', body: html`<form class="stack" data-f novalidate>
    ${draft ? html`<div class="ec-draft">Draft restored <button class="btn btn-sm" type="button" data-discard>Discard draft</button></div>` : ''}
    <div class="field"><label for="f-channel">Sold on</label><select class="select" id="f-channel" name="channel">${Object.entries(NAME).map(([k, l]) => html`<option value="${k}" ${o.channel === k ? raw('selected') : ''}>${l}</option>`)}</select></div>
    ${field('product', 'Game name', o.product, 'text', 'list="ec-games"')}<datalist id="ec-games">${games.map((g) => html`<option value="${g.name}">`)}</datalist>
    <div class="field-row">${field('price', 'Selling price', o.price, 'number')}${field('date', 'Date', o.date, 'date')}</div>
    <div class="field-row">${field('cost', 'Order cost (flyer, packing)', o.cost, 'number')}${field('other', 'Other expenses', o.other, 'number')}</div>
    ${field('received', 'Money received (leave empty if not paid yet)', o.received || '', 'number')}
    <div class="field"><label for="f-account">Account</label><select class="select" id="f-account" name="account"><option value="">Do not change any balance</option>${state.accounts.map((a) => html`<option value="${a.id}" ${o.account === a.id ? raw('selected') : ''}>${a.name}</option>`)}</select></div>
    ${field('orderRef', 'Order number or customer', o.orderRef)}${field('notes', 'Note', o.notes)}
    <b data-profit></b><button class="btn btn-primary" type="submit" data-save>Save sale</button></form>` });
  const f = $('[data-f]', m.el);
  const values = () => Object.fromEntries(new FormData(f));
  const profit = () => { const v = values(); $('[data-profit]', f).textContent = `Profit: ${money(Number(v.received) - Number(v.cost) - Number(v.other), { sign: true })}`; };
  f.addEventListener('input', (e) => {
    const g = e.target.name === 'product' && games.find((x) => same(x.name, e.target.value));
    if (g && g.price && !f.elements.price.value) f.elements.price.value = g.price;
    setDraft(key, values()); profit();
  });
  $('[data-discard]', f)?.addEventListener('click', () => { delDraft(key); m.close(); orderForm({ order, channel, games, onSaved }); });
  f.addEventListener('submit', async (e) => {
    e.preventDefault(); const body = values();
    try {
      await withLoading($('[data-save]', f), () => (order ? api.put(`/ecom/orders/${order.id}`, body) : api.post('/ecom/orders', body)), { modal: m });
      delDraft(key); m.close(); toast('Sale saved'); onSaved();
    } catch (err) { toast(err.message, { type: 'error' }); }
  });
  profit();
}

function gameForm({ game, onSaved }) {
  const m = openModal({ title: game ? 'Edit game' : 'Add a game', body: html`<form class="stack" data-f novalidate>${field('name', 'Game name', game?.name)}${field('price', 'Usual selling price', game?.price || '', 'number')}<button class="btn btn-primary" type="submit" data-save>Save game</button></form>` });
  const f = $('[data-f]', m.el);
  f.addEventListener('submit', async (e) => {
    e.preventDefault(); const body = Object.fromEntries(new FormData(f));
    try {
      await withLoading($('[data-save]', f), () => (game ? api.put(`/ecom/games/${game.id}`, body) : api.post('/ecom/games', body)), { modal: m });
      m.close(); toast('Game saved'); onSaved();
    } catch (err) { toast(err.message, { type: 'error' }); }
  });
}

export default async function ecommerce(el, { refresh }) {
  await reloadAccounts();
  const [{ orders, leads, games }, exp] = await Promise.all([api.get('/ecom'), api.get('/daraz/expenses', { limit: 100 })]);

  const kpi = (label, value, cls = '') => html`<div class="kpi ${cls}"><span>${label}</span><b>${value}</b></div>`;
  const empty = (text, attr, button) => html`<div class="ec-empty"><p>${text}</p><button class="btn btn-primary" type="button" ${raw(attr)}>${icon('plus', 'i-sm')} ${button}</button></div>`;
  const orderCard = (o) => html`<article class="ocard" data-ch="${o.channel}">
    <header><span class="chip-ch">${NAME[o.channel]}</span><span class="status ${o.received ? 'ok' : 'due'}">${o.received ? 'Paid' : 'Not paid'}</span></header>
    <h4>${o.product}</h4><p class="muted">${dateShort(o.date)}${o.orderRef ? `, ${o.orderRef}` : ''}${o.notes ? `, ${o.notes}` : ''}</p>
    <dl><div><dt>Price</dt><dd>${money(o.price)}</dd></div><div><dt>Costs</dt><dd>${money(o.cost + o.other)}</dd></div><div><dt>Profit</dt><dd class="${o.received - o.cost - o.other < 0 ? 'neg' : 'pos'}">${money(o.received - o.cost - o.other, { sign: true })}</dd></div></dl>
    <footer><button class="btn btn-sm" type="button" data-edit="${o.id}">${icon('pencil', 'i-sm')} Edit</button><button class="btn btn-sm btn-ghost" type="button" data-delete="${o.id}">${icon('trash-2', 'i-sm')} Delete</button></footer></article>`;

  const channelHero = (k, rows, link) => {
    const t = totals(rows);
    return html`<section class="chero" data-ch="${k}"><header><h3>${icon(k === 'daraz' ? 'store' : 'smartphone')} ${NAME[k]}</h3><button class="btn btn-sm" type="button" data-new="${k}">${icon('plus', 'i-sm')} Add sale</button></header>
      <div class="chero-big"><span>Sales</span><b>${money(t.sales)}</b></div>
      <dl><div><dt>Games sold</dt><dd>${t.n}</dd></div><div><dt>Received</dt><dd>${money(t.received)}</dd></div><div><dt>Profit</dt><dd>${money(t.profit, { sign: true })}</dd></div><div><dt>To receive</dt><dd>${money(t.due)}</dd></div></dl>
      ${link ? html`<button class="chero-link" type="button" data-tab="${k}">Open ${NAME[k]} ${icon('chevron-right', 'i-sm')}</button>` : ''}</section>`;
  };

  const chart = () => {
    const days = Array.from({ length: 14 }, (_, i) => addDays(todayStr(), i - 13));
    const at = (d, c) => sum(orders.filter((o) => o.date === d && o.channel === c), (o) => o.price);
    const max = Math.max(1, ...days.map((d) => at(d, 'daraz') + at(d, 'whatsapp')));
    return html`<section class="panel"><h3>Sales, last 14 days</h3><div class="spark">${days.map((d) => html`<div title="${dateShort(d)}: Daraz ${money(at(d, 'daraz'))}, WhatsApp ${money(at(d, 'whatsapp'))}"><i data-ch="whatsapp" style="height:${(at(d, 'whatsapp') / max) * 100}px"></i><i data-ch="daraz" style="height:${(at(d, 'daraz') / max) * 100}px"></i><span>${Number(d.slice(8))}</span></div>`)}</div>
      <p class="legend"><span data-ch="daraz">Daraz</span><span data-ch="whatsapp">WhatsApp</span></p></section>`;
  };

  const views = {
    dash(list, expenses) {
      const t = totals(list); const extra = sum(expenses, (x) => x.amount);
      const top = Object.entries(list.reduce((a, o) => { a[o.product] = (a[o.product] || 0) + 1; return a; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 5);
      return html`<div class="kpis">${kpi('Net profit', money(t.profit - extra, { sign: true }), 'main')}${kpi('Total sales', money(t.sales))}${kpi('Money received', money(t.received))}${kpi('All expenses', money(t.costs + extra))}${kpi('To receive', money(t.due))}${kpi('Games sold', t.n)}${kpi('Games added', games.length)}</div>
        <div class="ec-two">${channelHero('daraz', list.filter((o) => o.channel === 'daraz'), true)}${channelHero('whatsapp', list.filter((o) => o.channel === 'whatsapp'), true)}</div>
        ${chart()}
        <section class="panel"><h3>Best sellers</h3>${top.length ? top.map(([name, n]) => html`<div class="meterline"><span>${name}</span><b>${n} sold</b><i style="width:${(n / top[0][1]) * 100}%"></i></div>`) : html`<p class="muted">No sales in this period yet.</p>`}</section>`;
    },
    channel(list, _x, k) {
      const rows = list.filter((o) => o.channel === k);
      const contacts = sum(leads.filter((l) => inRange(l.date)), (l) => l.contacts);
      return html`${channelHero(k, rows)}
        ${k === 'whatsapp' ? html`<section class="panel"><h3>People contacted</h3><p class="muted">${contacts} contacted, ${rows.length} bought${contacts ? ` (${Math.round((rows.length / contacts) * 100)}%)` : ''}</p>
          <form class="ec-lead" data-lead><input class="input" type="date" name="date" value="${todayStr()}" aria-label="Date"><input class="input" type="number" name="contacts" min="0" step="1" placeholder="How many people?" aria-label="People contacted" required><button class="btn" type="submit">Save</button></form></section>` : ''}
        <div class="filters"><div class="search">${icon('search')}<input class="input" type="search" data-q value="${mem.q}" placeholder="Search game, order or customer" aria-label="Search sales"></div>
          <select class="select" data-paid aria-label="Payment">${[['', 'All payments'], ['paid', 'Paid'], ['due', 'Not paid']].map(([v, l]) => html`<option value="${v}" ${mem.paid === v ? raw('selected') : ''}>${l}</option>`)}</select>
          <select class="select" data-sort aria-label="Sort">${[['new', 'Newest first'], ['old', 'Oldest first'], ['high', 'Highest price']].map(([v, l]) => html`<option value="${v}" ${mem.sort === v ? raw('selected') : ''}>${l}</option>`)}</select></div>
        <div data-cards>${cards(rows, k)}</div>`;
    },
    games(list) {
      return html`<div class="panel-head"><p class="muted">Games added: ${games.length}</p><button class="btn btn-primary" type="button" data-game>${icon('plus', 'i-sm')} Add game</button></div>
        ${games.length ? html`<div class="ocards">${games.map((g) => {
          const rows = list.filter((o) => same(o.product, g.name)); const t = totals(rows);
          return html`<article class="ocard"><h4>${g.name}</h4><p class="muted">Usual price ${money(g.price)}</p>
            <dl><div><dt>Sold</dt><dd>${t.n}</dd></div><div><dt>Sales</dt><dd>${money(t.sales)}</dd></div><div><dt>Profit</dt><dd class="${t.profit < 0 ? 'neg' : 'pos'}">${money(t.profit, { sign: true })}</dd></div></dl>
            <p class="split"><span data-ch="daraz">Daraz ${rows.filter((o) => o.channel === 'daraz').length}</span><span data-ch="whatsapp">WhatsApp ${rows.filter((o) => o.channel === 'whatsapp').length}</span></p>
            <footer><button class="btn btn-sm btn-primary" type="button" data-sell="${g.id}">Sell</button><button class="btn btn-sm" type="button" data-gedit="${g.id}">Edit</button><button class="btn btn-sm btn-ghost" type="button" data-gdel="${g.id}">Remove</button></footer></article>`;
        })}</div>` : empty('Add the games you sell, then record each sale with one tap.', 'data-game', 'Add game')}`;
    },
    expenses(_l, expenses) {
      return html`<div class="panel-head"><p class="muted">Total ${money(sum(expenses, (x) => x.amount))}</p><button class="btn btn-primary" type="button" data-expense>${icon('plus', 'i-sm')} Add expense</button></div>
        ${expenses.length ? html`<div class="ocards">${expenses.map((x) => html`<article class="ocard"><h4>${x.title}</h4><p class="muted">${DARAZ_EXPENSE[x.category]}, ${dateShort(x.date)}</p><div class="chero-big"><b>${money(x.amount)}</b></div><footer><button class="btn btn-sm" type="button" data-exedit="${x.id}">Edit</button><button class="btn btn-sm btn-ghost" type="button" data-exdel="${x.id}">Delete</button></footer></article>`)}</div>` : empty('Bulk purchases such as flyer bags go here.', 'data-expense', 'Add expense')}`;
    },
  };
  function cards(rows, channel) {
    const q = mem.q.trim().toLowerCase();
    const shown = rows.filter((o) => (!mem.paid || (mem.paid === 'paid') === !!o.received) && (!q || `${o.product} ${o.orderRef} ${o.notes}`.toLowerCase().includes(q)));
    if (mem.sort === 'old') shown.reverse(); else if (mem.sort === 'high') shown.sort((a, b) => b.price - a.price);
    return shown.length ? html`<div class="ocards">${shown.map(orderCard)}</div>` : empty(rows.length ? 'No sale matches these filters.' : 'No sales in this period.', `data-new="${channel}"`, 'Add sale');
  }

  const draw = () => {
    const list = orders.filter((o) => inRange(o.date));
    const expenses = exp.items.filter((x) => inRange(x.date));
    const isChannel = mem.tab === 'daraz' || mem.tab === 'whatsapp';
    mount(el, html`<div class="studio">${pageTabs(TABS, mem.tab)}
      <div class="chips ranges" role="group" aria-label="Date range">${RANGES.map(([k, l]) => html`<button class="chip" type="button" data-range="${k}" aria-pressed="${mem.range === k}">${l}</button>`)}</div>
      ${views[isChannel ? 'channel' : mem.tab](list, expenses, mem.tab)}</div>`);
    wireTabs(el);
  };
  const redrawCards = () => mount($('[data-cards]', el), cards(orders.filter((o) => inRange(o.date) && o.channel === mem.tab), mem.tab));

  const remove = async (path, title, message = 'Its account entries are removed too.') => {
    if (!await confirmDialog({ title, message })) return;
    try { await api.del(path); toast('Deleted'); refresh(); } catch (e) { toast(e.message, { type: 'error' }); }
  };
  const onSubmit = async (e) => {
    if (!e.target.matches('[data-lead]')) return;
    e.preventDefault();
    try { await api.put('/ecom/leads', Object.fromEntries(new FormData(e.target))); toast('Saved'); refresh(); } catch (er) { toast(er.message, { type: 'error' }); }
  };
  el.addEventListener('submit', onSubmit);
  const by = (list, id) => list.find((x) => x.id === id);
  const on = (type, sel, fn) => delegate(el, type, sel, (e, b) => fn(b));
  const off = [
    on('click', '[data-tab]', (b) => { mem.tab = b.dataset.tab; mem.q = ''; draw(); window.scrollTo(0, 0); }),
    on('click', '[data-range]', (b) => { mem.range = b.dataset.range; draw(); }),
    on('input', '[data-q]', (b) => { mem.q = b.value; redrawCards(); }),
    on('change', '[data-paid]', (b) => { mem.paid = b.value; redrawCards(); }),
    on('change', '[data-sort]', (b) => { mem.sort = b.value; redrawCards(); }),
    on('click', '[data-new]', (b) => orderForm({ channel: b.dataset.new, games, onSaved: refresh })),
    on('click', '[data-sell]', (b) => orderForm({ game: by(games, b.dataset.sell), games, onSaved: refresh })),
    on('click', '[data-edit]', (b) => orderForm({ order: by(orders, b.dataset.edit), games, onSaved: refresh })),
    on('click', '[data-delete]', (b) => remove(`/ecom/orders/${b.dataset.delete}`, 'Delete this sale?')),
    on('click', '[data-game]', () => gameForm({ onSaved: refresh })),
    on('click', '[data-gedit]', (b) => gameForm({ game: by(games, b.dataset.gedit), onSaved: refresh })),
    on('click', '[data-gdel]', (b) => remove(`/ecom/games/${b.dataset.gdel}`, 'Remove this game?', 'Past sales stay in your records.')),
    on('click', '[data-expense]', () => openDarazExpenseForm({ onSaved: refresh })),
    on('click', '[data-exedit]', (b) => openDarazExpenseForm({ expense: by(exp.items, b.dataset.exedit), onSaved: refresh })),
    on('click', '[data-exdel]', (b) => remove(`/daraz/expenses/${b.dataset.exdel}`, 'Delete this expense?')),
  ];
  draw();
  return () => { el.removeEventListener('submit', onSubmit); off.forEach((f) => f()); };
}
