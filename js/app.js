// «Тяга» — дневник тренировок. Экраны рисуются функциями scrX(), окна-шторки — openSheet().
import { ic, mark } from './icons.js';
import {
  DEMO, ACCENTS, CAT_COLORS, TYPES, DISCS, MUSCLES, PARAMS, db, load, save, replaceAll, exportJSON, uid,
  iso, parse, today, addDays, weekStart, exById, catById, workout, hasItems, history as exHistory, lastItem, bestBefore, topKg,
} from './store.js';
import { visual, MON, MONTH, MONTH_GEN, num, label, CAPTION, HINT, stepOf } from './visuals.js';
import { BODY } from './bodymap.js';

load();
if (!DEMO && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

const $app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const plural = (n, a, b, c) => { const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? b : c; };
const clone = o => JSON.parse(JSON.stringify(o));
const WD = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
const WD_FULL = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
const cap1 = s => s.charAt(0).toUpperCase() + s.slice(1);
const fmtDay = d => { const x = parse(d); return `${cap1(WD[x.getDay()])}, ${x.getDate()} ${MON[x.getMonth()]}`; };
const fmtShort = d => { const x = parse(d); return `${WD[x.getDay()]}, ${x.getDate()} ${MON[x.getMonth()]}`; };
const fmtLong = d => { const x = parse(d); return `${WD_FULL[x.getDay()]}, ${x.getDate()} ${MONTH_GEN[x.getMonth()]}`; };
const fmtDM = d => { const x = parse(d); return `${x.getDate()} ${MON[x.getMonth()]}`; };
const TYPE_ICON = { stack: 'stack', loaded: 'plate', dumbbell: 'dumbbell', kettlebell: 'kettlebell', plate: 'plate', body: 'body', cardio: 'run' };

// ——— тема ———
function applyAccent() {
  const a = ACCENTS.find(x => x.id === db.settings.accent) || ACCENTS[0];
  document.documentElement.style.setProperty('--accent', a.color);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', '#0a0a0c');
}
applyAccent();

// ——— состояние интерфейса ———
const ui = { bperiod: 'm', bsel: null, mrange: 'q', mode: 'week', week: today(), month: today().slice(0, 8) + '01', filter: 'all', order: null, sel: new Set(), ed: null, edKey: '' };

function wkTitle(w) {
  if (!w) return 'Новая тренировка';
  if (w.title) return w.title;
  const names = (w.cats || []).map(c => catById(c)?.name).filter(Boolean);
  return names.length ? names.join(' + ') : 'Тренировка';
}
const tagHtml = id => { const c = catById(id); return c ? `<span class="tg"><i style="background:${c.color}"></i>${esc(c.name)}</span>` : ''; };

// ——— роутер ———
function parseRoute() {
  const h = decodeURIComponent(location.hash.slice(1) || '/');
  const [path, qs] = h.split('?');
  const p = path.split('/').filter(Boolean);
  return { p, q: new URLSearchParams(qs || '') };
}
let lastKey = '';
function render() {
  const { p, q } = parseRoute();
  const key = location.hash;
  let html, tab = null;
  switch (p[0]) {
    case 'd': html = scrDay(p[1]); break;
    case 'o': html = scrOrder(p[1]); break;
    case 'ex': html = scrExEdit(p[1], q); break;
    case 'p': html = scrProgress(p[1]); tab = 'p'; break;
    case 'body': html = scrBody(p[1]); tab = 'body'; break;
    case 'more': html = scrMore(); tab = 'more'; break;
    case 'exs': html = scrExList(); tab = 'more'; break;
    case 'cats': html = scrCats(); tab = 'more'; break;
    default: html = scrDiary(); tab = 'd';
  }
  const y = key === lastKey ? scrollY : 0;
  $app.innerHTML = `<div class="ty-shell ${tab ? 'has-tabs' : ''}">${sideNav(tab)}<main class="ty-main"><div class="ty-screen">${html}</div></main>${tab ? tabBar(tab) : ''}</div>`;
  scrollTo(0, y);
  lastKey = key;
  for (const f of after.splice(0)) f();
}
const after = [];
window.addEventListener('hashchange', () => { ui.sel.clear(); render(); });
const go = h => { if (location.hash === h) render(); else location.hash = h; };

const TABS = [['d', '#/', 'diary', 'Дневник'], ['p', '#/p', 'chart', 'Прогресс'], ['body', '#/body', 'body', 'Тело'], ['more', '#/more', 'sliders', 'Ещё']];
function tabBar(tab) {
  return `<nav class="tb-bar">${TABS.map(([k, h, i, l]) => `<a class="tb-item ${k === tab ? 'is-on' : ''}" href="${h}">${ic(i, 22)}<span>${l}</span></a>`).join('')}</nav>`;
}
function sideNav(tab) {
  return `<aside class="sn-side"><div class="ty-lock is-big">${mark(30)}<span>тяга</span></div>
    ${TABS.map(([k, h, i, l]) => `<a class="sn-item ${k === tab ? 'is-on' : ''}" href="${h}">${ic(i, 20)}<span>${l}</span></a>`).join('')}</aside>`;
}

// ——— календарь (общий) ———
function calHtml(monthIso, { sel = null, src = null, act = 'cal-pick' } = {}) {
  const m0 = parse(monthIso); const y = m0.getFullYear(), mo = m0.getMonth();
  const start = weekStart(iso(new Date(y, mo, 1)));
  const t = today();
  let cells = '';
  for (let i = 0; i < 42; i++) {
    const d = addDays(start, i); const x = parse(d);
    if (i >= 35 && x.getMonth() !== mo) break;
    const w = db.workouts[d];
    const dots = w && hasItems(w) ? dotsHtml(w, d > t) : '';
    cells += `<button class="cl-day ${x.getMonth() !== mo ? 'is-out' : ''} ${d === t ? 'is-today' : ''} ${d === sel ? 'is-sel' : ''} ${d === src ? 'is-src' : ''}" data-act="${act}" data-d="${d}"><b>${x.getDate()}</b><span class="cl-dots">${dots}</span></button>`;
  }
  return `<div class="cl-box"><div class="cl-head"><b>${cap1(MONTH[mo])} ${y}</b><button class="ib" data-act="cal-nav" data-n="-1" aria-label="Назад">${ic('chevron-left', 20)}</button><button class="ib" data-act="cal-nav" data-n="1" aria-label="Вперёд">${ic('chevron-right', 20)}</button></div>
  <div class="cl-wd">${['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'].map(w => `<span>${w}</span>`).join('')}</div><div class="cl-grid">${cells}</div></div>`;
}
function dotsHtml(w, future) {
  const cols = (w.cats || []).map(c => catById(c)?.color).filter(Boolean).slice(0, 3);
  if (!cols.length) cols.push('var(--accent)');
  return cols.map(c => `<i class="${future ? 'is-plan' : ''}" style="--c:${c}"></i>`).join('');
}
const shiftMonth = (m, n) => { const x = parse(m); x.setMonth(x.getMonth() + n, 1); return iso(x); };

// ——— ДНЕВНИК ———
function scrDiary() {
  const t = today();
  const ws = weekStart(ui.week);
  const isMonth = ui.mode === 'month';
  const title = isMonth ? cap1(MONTH[parse(ui.month).getMonth()]) : cap1(MONTH[parse(addDays(ws, 3)).getMonth()]);
  let top = `<div class="dy-top"><div class="ty-lock">${mark(22)}<span>тяга</span></div>
    <div class="seg"><button class="${!isMonth ? 'is-on' : ''}" data-act="dy-mode" data-m="week">Неделя</button><button class="${isMonth ? 'is-on' : ''}" data-act="dy-mode" data-m="month">Месяц</button></div></div>
    <div class="dy-title"><h1 class="h-display">${title}</h1>${!isMonth ? `<button class="ib" data-act="dy-week" data-n="-7" aria-label="Прошлая неделя">${ic('chevron-left', 20)}</button><button class="ib" data-act="dy-week" data-n="7" aria-label="Следующая неделя">${ic('chevron-right', 20)}</button>` : ''}</div>`;

  let cal;
  if (isMonth) cal = `<div class="card is-cal">${calHtml(ui.month, { act: 'open-day' })}</div>`;
  else {
    let days = '';
    for (let i = 0; i < 7; i++) {
      const d = addDays(ws, i); const x = parse(d); const w = db.workouts[d];
      days += `<button class="dy-day ${d === t ? 'is-today' : ''}" data-act="open-day" data-d="${d}"><span>${WD[x.getDay()]}</span><b>${x.getDate()}</b><span class="cl-dots">${w && hasItems(w) ? dotsHtml(w, d > t) : ''}</span></button>`;
    }
    cal = `<div class="dy-week" id="dyWeek">${days}</div>`;
  }
  const chips = `<div class="chips">${[['all', 'Все'], ...db.categories.map(c => [c.id, c.name])].map(([id, n]) => `<button class="chip ${ui.filter === id ? 'is-on' : ''}" data-act="dy-filter" data-id="${id}">${esc(n)}</button>`).join('')}</div>`;

  // сегодня
  const tw = db.workouts[t];
  const todayCard = tw && (hasItems(tw) || tw.title)
    ? `<a class="tc-card is-acc" href="#/d/${t}"><div><div class="cap acc">Сегодня · ${fmtShort(t)}</div><div class="h-title2">${esc(wkTitle(tw))}</div><div class="tg-row">${(tw.cats || []).map(tagHtml).join('')}</div></div><span class="tc-go">${ic('chevron-right', 22)}</span></a>`
    : `<div class="tc-card"><div><div class="cap">Сегодня · ${fmtShort(t)}</div><div class="h-title2">Тренировки пока нет</div>
       <div class="tc-btns"><a class="btn is-acc is-sm" href="#/d/${t}">${ic('plus', 18)}Начать</a><button class="btn is-sm" data-act="repeat-today">${ic('repeat', 18)}Повторить прошлую</button></div></div></div>`;

  // список
  let dates;
  if (isMonth) { const m = ui.month.slice(0, 7); dates = Object.keys(db.workouts).filter(d => d.startsWith(m)); }
  else dates = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  dates = dates.filter(d => d !== t && db.workouts[d] && hasItems(db.workouts[d]) && (ui.filter === 'all' || (db.workouts[d].cats || []).includes(ui.filter))).sort();
  const listTitle = isMonth ? `В ${MONTH[parse(ui.month).getMonth()].replace(/ь$/, 'е').replace(/й$/, 'е').replace(/т$/, 'те')}` : ws === weekStart(t) ? 'Эта неделя' : `Неделя ${fmtDM(ws)} – ${fmtDM(addDays(ws, 6))}`;
  const list = dates.length ? dates.map(d => wkCard(d)).join('') : `<p class="muted">${ui.filter === 'all' ? 'Здесь пока пусто' : 'Нет тренировок этой категории'}</p>`;

  after.push(() => {
    const el = document.getElementById('dyWeek'); if (!el) return;
    let x0 = null;
    el.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
    el.addEventListener('touchend', e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 50) { ui.week = addDays(ui.week, dx < 0 ? 7 : -7); render(); } });
  });
  return `${top}${cal}${chips}${todayCard}<div class="sec-row"><h2 class="h-sec">${listTitle}</h2></div><div class="wk-list">${list}</div>
    <button class="fab" data-act="new-wk" aria-label="Новая тренировка">${ic('plus', 28)}</button>`;
}
function wkCard(d) {
  const w = db.workouts[d]; const t = today();
  const st = d < t ? `<span class="wk-done">${ic('check', 14)}выполнено</span>` : d > t ? '<span class="wk-plan">запланировано</span>' : '';
  return `<a class="wk-card" href="#/d/${d}"><div class="wk-body"><div class="wk-meta">${fmtDay(d)}${st}</div><div class="h-card">${esc(wkTitle(w))}</div>${(w.cats || []).length ? `<div class="tg-row">${w.cats.map(tagHtml).join('')}</div>` : ''}</div><span class="wk-arr">${ic('chevron-right', 20)}</span></a>`;
}

// ——— ДЕНЬ ———
function exSub(ex, n) {
  if (!ex) return '';
  let s = TYPES[ex.type]?.short || '';
  if (ex.type === 'loaded' && ex.base && ex.base.mode === 'bar') s = `Гриф ${num(ex.base.kg)} кг`;
  if (ex.type === 'cardio') return s;
  return `${s} · ${n} ${plural(n, 'подход', 'подхода', 'подходов')}`;
}
function chipVal(ex, s) {
  if (ex?.type === 'cardio') return `<span class="set-kg"><b>${num(s.kg)}</b><i>мин</i></span>`;
  if (ex?.type === 'body') return `<span class="set-kg">${s.kg ? `<b>+${num(s.kg)}</b><i>кг</i>` : s.kg === 0 ? '<b class="is-word">свой</b>' : '<b>—</b>'}</span>`;
  return `<span class="set-kg"><b>${num(s.kg)}</b>${s.kg != null ? '<i>кг</i>' : ''}</span>`;
}
function exCard(date, it) {
  const ex = exById(it.ex);
  const top = topKg(it); const best = bestBefore(it.ex, date);
  const recI = top != null && best != null && top > best ? it.sets.findIndex(s => s.kg === top) : -1;
  const chips = it.sets.map((s, i) => `<button class="set-chip ${i === recI ? 'is-rec' : ''}" data-act="sets" data-id="${it.id}"><span class="cap">${ex?.type === 'cardio' ? 'Время' : `Подход ${i + 1}`}</span>${chipVal(ex, s)}${ex?.type !== 'cardio' ? `<span class="set-reps">× ${s.reps ?? '—'}</span>` : ''}</button>`).join('');
  return `<div class="ex-card"><div class="ex-head"><a class="ex-grip" href="#/o/${date}" aria-label="Порядок">${ic('grip', 18)}</a>
    <button class="ex-titles" data-act="sets" data-id="${it.id}"><b>${esc(ex?.name || 'Удалённое упражнение')}</b><span>${exSub(ex, it.sets.length)}</span></button>
    <button class="ib" data-act="item-menu" data-id="${it.id}" aria-label="Ещё">${ic('more', 20)}</button></div>
    <div class="ex-chips">${chips}${ex?.type !== 'cardio' ? `<button class="set-add" data-act="set-add" data-id="${it.id}" aria-label="Добавить подход">${ic('plus', 20)}</button>` : ''}</div></div>`;
}
function scrDay(date) {
  if (!date) return scrDiary();
  const w = db.workouts[date];
  const blocks = w ? w.blocks.filter(b => b.items.length) : [];
  let setN = 0;
  const body = blocks.map(b => {
    if (b.items.length > 1) {
      setN++;
      return `<section class="ss-box"><div class="ss-head"><span>${ic('link', 16)}Сет ${setN}</span><span class="ss-n">${b.items.length} ${plural(b.items.length, 'упражнение', 'упражнения', 'упражнений')}</span></div>${b.items.map(it => exCard(date, it)).join('')}</section>`;
    }
    return exCard(date, b.items[0]);
  }).join('');
  const empty = !blocks.length;
  return `<div class="dd-top"><a class="ib is-round" href="#/" aria-label="Назад">${ic('chevron-left', 22)}</a><span class="flex"></span>
      <button class="ib is-round" data-act="day-move" aria-label="Перенести" ${empty ? 'disabled' : ''}>${ic('calendar', 20)}</button><button class="ib is-round" data-act="day-menu" aria-label="Ещё">${ic('more', 20)}</button></div>
    <div class="cap acc">${fmtLong(date)}</div>
    <h1 class="h-title dd-name" data-act="day-rename">${esc(wkTitle(w))}</h1>
    <div class="tg-row dd-tags">${(w?.cats || []).map(tagHtml).join('')}<button class="tg is-add" data-act="day-cats">${ic('plus', 14)}категория</button></div>
    <div class="dd-blocks">${body}</div>
    <button class="ghost-wide" data-act="add-ex">${ic('plus', 20)}Добавить упражнение</button>
    ${empty ? `<button class="ghost-wide" data-act="repeat">${ic('repeat', 20)}Повторить прошлую тренировку</button>` : ''}
    ${empty ? '' : `<div class="bb-bar"><a class="btn" href="#/o/${date}">${ic('layers', 20)}Порядок и сеты</a><button class="btn is-acc" data-act="copy">${ic('copy', 20)}Копировать</button></div>`}`;
}
const curDate = () => parseRoute().p[1];
function findItem(date, id) {
  const w = db.workouts[date]; if (!w) return {};
  for (const b of w.blocks) { const i = b.items.findIndex(x => x.id === id); if (i >= 0) return { w, b, it: b.items[i], idx: i }; }
  return {};
}
function addExercise(date, exId) {
  const w = workout(date, true);
  const ex = exById(exId);
  const last = lastItem(exId, date);
  const sets = last ? clone(last.item.sets) : Array.from({ length: ex.sets || db.settings.defaultSets }, () => ({ kg: null, reps: null }));
  const it = { id: uid(), ex: exId, sets };
  w.blocks.push({ id: uid(), items: [it] });
  if (!w.cats.length) { const c = guessCat(ex); if (c) w.cats.push(c); }
  save();
  return it;
}
function guessCat(ex) {
  if (!ex) return null;
  if (ex.type === 'cardio') return db.categories.find(c => /кардио/i.test(c.name))?.id;
  if (ex.muscles?.some(m => ['Ягодицы', 'Квадрицепс', 'Бицепс бедра', 'Приводящие', 'Икры'].includes(m))) return db.categories.find(c => /ног/i.test(c.name))?.id;
  if (ex.muscles?.some(m => ['Спина', 'Бицепс', 'Трицепс', 'Плечи'].includes(m))) return db.categories.find(c => /спин|рук/i.test(c.name))?.id;
  return null;
}

// ——— ПОРЯДОК И СЕТЫ ———
function itemSummary(it) {
  const ex = exById(it.ex);
  const kgs = it.sets.map(s => s.kg).filter(v => v != null);
  const reps = it.sets.map(s => s.reps ?? '—');
  if (ex?.type === 'cardio') return kgs.length ? `${num(kgs[0])} мин` : '';
  let k = '';
  if (kgs.length) { const mn = Math.min(...kgs), mx = Math.max(...kgs); k = ex?.type === 'body' && mx === 0 ? 'свой вес' : mn === mx ? `${num(mn)} кг` : `${num(mn)} → ${num(mx)} кг`; }
  const sameR = reps.every(r => r === reps[0]);
  const r = sameR ? `${reps.length} × ${reps[0]}` : reps.join(' / ');
  return [k, r].filter(Boolean).join(' · ');
}
function scrOrder(date) {
  const w = db.workouts[date];
  if (!w) { setTimeout(() => go(`#/d/${date}`)); return ''; }
  if (!ui.order || ui.order.date !== date) ui.order = { date, blocks: clone(w.blocks.filter(b => b.items.length)) };
  const B = ui.order.blocks;
  const row = (it, drag) => `<div class="or-row ${ui.sel.has(it.id) ? 'is-sel' : ''}" data-id="${it.id}"><button class="or-check" data-act="or-sel" data-id="${it.id}" aria-label="Выбрать">${ic('check', 16)}</button><div class="or-txt" data-act="or-sel" data-id="${it.id}"><b>${esc(exById(it.ex)?.name || '—')}</b><span>${itemSummary(it)}</span></div><span class="or-grip" data-drag="${drag}">${ic('grip', 20)}</span></div>`;
  let n = 0;
  const list = B.map(b => b.items.length > 1
    ? `<div class="or-blk or-set" data-id="${b.id}"><div class="or-sethead"><span>${ic('link', 16)}Сет ${++n}</span><span class="or-grip" data-drag="block">${ic('grip', 20)}</span></div><div class="or-items" data-b="${b.id}">${b.items.map(it => row(it, 'item')).join('')}</div></div>`
    : `<div class="or-blk" data-id="${b.id}">${row(b.items[0], 'block')}</div>`).join('');
  const selIn = [...ui.sel];
  const canSplit = B.some(b => b.items.length > 1 && b.items.some(i => ui.sel.has(i.id)));
  const bar = selIn.length ? `<div class="or-bar"><div class="or-barhead"><b>Выбрано ${selIn.length} ${plural(selIn.length, 'упражнение', 'упражнения', 'упражнений')}</b><button class="lnk" data-act="or-reset">Сбросить</button></div>
    <div class="or-barbtns"><button class="btn" data-act="or-split" ${canSplit ? '' : 'disabled'}>${ic('unlink', 20)}Разъединить</button><button class="btn is-acc" data-act="or-merge" ${selIn.length > 1 ? '' : 'disabled'}>${ic('link', 20)}В сет</button></div></div>` : '';
  after.push(() => {
    const L = document.getElementById('orList');
    sortable(L, 'block', '.or-blk', ids => { ui.order.blocks = ids.map(id => B.find(b => b.id === id)); render(); });
    for (const el of L.querySelectorAll('.or-items')) sortable(el, 'item', '.or-row', ids => { const b = B.find(x => x.id === el.dataset.b); b.items = ids.map(id => b.items.find(i => i.id === id)); render(); });
  });
  return `<div class="nv-top"><button class="lnk is-muted" data-act="or-cancel">Отмена</button><b>Порядок и сеты</b><button class="lnk" data-act="or-done">Готово</button></div>
    <div class="or-hint"><span class="or-hintic">${ic('grip', 20)}</span><p>Тяните блок за ${ic('grip', 14)}, чтобы поменять порядок. Отметьте упражнения — и объедините их в сет.</p></div>
    <div class="or-list" id="orList">${list}</div>${bar}`;
}
// Перетаскивание: тянем за ручку [data-drag=kind], элементы itemSel — прямые дети list
function sortable(list, kind, itemSel, onEnd) {
  if (!list) return;
  list.addEventListener('pointerdown', e => {
    const h = e.target.closest(`[data-drag="${kind}"]`);
    if (!h) return;
    const item = h.closest(itemSel);
    if (!item || item.parentElement !== list) return;
    e.preventDefault();
    const startY = e.clientY; let top0 = item.getBoundingClientRect().top; let moved = false; let lastY = startY;
    item.classList.add('is-drag');
    let raf = null;
    const place = y => {
      const sibs = [...list.children].filter(c => c !== item && c.matches(itemSel));
      const idx = sibs.filter(s => { const r = s.getBoundingClientRect(); return r.top + r.height / 2 < y; }).length;
      const ref = sibs[idx] || null;
      if (ref) { if (item.nextElementSibling !== ref) list.insertBefore(item, ref); } else if (sibs.length && list.lastElementChild !== item) list.insertBefore(item, sibs[sibs.length - 1].nextSibling);
      item.style.transform = '';
      const nowTop = item.getBoundingClientRect().top;
      item.style.transform = `translateY(${y - startY - (nowTop - top0)}px) rotate(-1deg)`;
    };
    const scrollLoop = () => {
      const edge = lastY < 90 ? -8 : lastY > innerHeight - 110 ? 8 : 0;
      if (edge) { scrollBy(0, edge); top0 -= edge; place(lastY); }
      raf = requestAnimationFrame(scrollLoop);
    };
    raf = requestAnimationFrame(scrollLoop);
    const move = ev => { moved = true; lastY = ev.clientY; place(ev.clientY); };
    const up = () => {
      cancelAnimationFrame(raf);
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
      item.style.transform = ''; item.classList.remove('is-drag');
      if (moved) onEnd([...list.children].filter(c => c.matches(itemSel)).map(c => c.dataset.id));
    };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  });
}

// ——— УПРАЖНЕНИЕ: создание и настройка ———
const TYPE_DEF = {
  stack: { step: 5 }, loaded: { base: { mode: 'bar', kg: 20 }, sides: 2, discs: [2.5, 5, 10, 15, 20] }, dumbbell: { step: 1 },
  kettlebell: { step: 4 }, plate: { discs: [5, 10, 15, 20] }, body: { step: 5 }, cardio: {},
};
function scrExEdit(id, q) {
  const key = location.hash;
  if (ui.edKey !== key || !ui.ed) {
    ui.edKey = key;
    const ex = id !== 'new' && exById(id);
    ui.ed = ex ? clone(ex) : { id: null, name: q.get('n') || '', type: 'stack', muscles: [], sets: db.settings.defaultSets, ...clone(TYPE_DEF.stack) };
  }
  const E = ui.ed;
  const types = Object.entries(TYPES).map(([k, t]) => `<button class="et-card ${E.type === k ? 'is-on' : ''}" data-act="ed-type" data-t="${k}"><span class="et-ic">${ic(TYPE_ICON[k], 30)}</span><span class="et-radio">${ic('check', 14)}</span><b>${t.name}</b><span>${t.hint}</span></button>`).join('');
  let opts = '';
  const T = TYPES[E.type];
  if (T.steps) opts = `<div class="card"><h3 class="h-card">${T.stepLabel}</h3><div class="chips">${T.steps.map(s => `<button class="chip ${stepOf(E) === s ? 'is-on' : ''}" data-act="ed-step" data-v="${s}">${num(s)} кг</button>`).join('')}</div></div>`;
  if (E.type === 'loaded') {
    const m = E.base?.mode || 'bar';
    opts = `<div class="card"><h3 class="h-card">Вес без дисков</h3><p class="sub">Гриф или платформа тренажёра — прибавится к дискам</p>
      <div class="chips">${[['bar', 'Гриф'], ['platform', 'Платформа'], ['none', 'Не считать']].map(([k, l]) => `<button class="chip ${m === k ? 'is-on' : ''}" data-act="ed-base" data-m="${k}">${l}</button>`).join('')}</div>
      ${m !== 'none' ? `<label class="fld is-sm"><span>${m === 'bar' ? 'Вес грифа' : 'Вес платформы'}, кг</span><input inputmode="decimal" data-in="ed-basekg" value="${num(E.base.kg)}"></label>` : ''}
      <div class="tgl-row"><div><b>Диски с двух сторон</b><span>Вес одной стороны удваивается</span></div><button class="tgl ${E.sides === 2 ? 'is-on' : ''}" data-act="ed-sides" aria-label="Две стороны"></button></div>
      <hr><h3 class="h-card">Диски в вашем зале</h3><p class="sub">Отметьте, какие есть — прогресс будет идти по ним</p>${discChips(E)}</div>`;
  }
  if (E.type === 'plate') opts = `<div class="card"><h3 class="h-card">Диски в вашем зале</h3><p class="sub">Отметьте, какие есть — прогресс будет идти по ним</p>${discChips(E)}</div>`;
  const used = E.id && Object.values(db.workouts).some(w => w.blocks.some(b => b.items.some(i => i.ex === E.id)));
  return `<div class="nv-top"><button class="lnk is-muted" data-act="ed-cancel">Отмена</button><b>${E.id ? 'Упражнение' : 'Новое упражнение'}</b><button class="lnk" data-act="ed-save">Готово</button></div>
    <label class="fld"><span>Название</span><input data-in="ed-name" value="${esc(E.name)}" placeholder="Например, гиперэкстензия" autocomplete="off"></label>
    <h2 class="h-sec">Чем выполняется</h2><p class="sub">От этого зависит, как будет выглядеть прогресс</p>
    <div class="et-grid">${types}</div>
    ${opts}
    <h2 class="h-sec">Какие мышцы работают</h2><p class="sub">Пригодится для раздела «Тело»</p>
    <div class="chips">${MUSCLES.map(m => `<button class="chip ${E.muscles.includes(m) ? 'is-on' : ''}" data-act="ed-mus" data-m="${m}">${m}</button>`).join('')}</div>
    ${E.type !== 'cardio' ? `<div class="card is-row"><b>Подходов по умолчанию</b>${stepper('ed-sets', E.sets)}</div>` : ''}
    <button class="btn is-acc is-wide" data-act="ed-save">${ic('check', 20)}Сохранить упражнение</button>
    ${E.id && !used ? `<button class="btn is-text is-danger is-wide" data-act="ed-del">${ic('trash', 18)}Удалить упражнение</button>` : ''}`;
}
const discChips = E => `<div class="chips">${DISCS.map(d => `<button class="chip is-round ${(E.discs || []).includes(d) ? 'is-on' : ''}" data-act="ed-disc" data-v="${d}">${num(d)}</button>`).join('')}</div>`;
const stepper = (act, v) => `<div class="stp"><button data-act="${act}" data-n="-1" aria-label="Меньше">${ic('chevron-left', 18)}</button><b>${v}</b><button data-act="${act}" data-n="1" aria-label="Больше">${ic('chevron-right', 18)}</button></div>`;

// ——— ПРОГРЕСС ———
function scrProgress(id) {
  const withHist = db.exercises.filter(e => exHistory(e.id).length);
  const exId = id || db.settings.lastProgress || withHist[withHist.length - 1]?.id || db.exercises[0]?.id;
  const ex = exById(exId);
  const head = `<div class="cap">Рабочие веса</div><h1 class="h-display">Прогресс</h1>`;
  if (!ex) return `${head}<div class="card empty"><p>Добавьте упражнения в тренировку — здесь появится, как растёт ваш вес.</p><a class="btn is-acc" href="#/ex/new">${ic('plus', 18)}Новое упражнение</a></div>`;
  if (id && db.settings.lastProgress !== id) { db.settings.lastProgress = id; save(); }
  const hist = exHistory(ex.id);
  const sub = [ex.muscles?.[0], TYPES[ex.type].name.toLowerCase()].filter(Boolean).join(' · ');
  const pick = `<button class="pg-pick" data-act="pg-pick"><span class="pg-ic">${ic(TYPE_ICON[ex.type], 22)}</span><span class="pg-t"><b>${esc(ex.name)}</b><span>${sub}</span></span>${ic('chevron-down', 20)}</button>`;
  if (!hist.length) return `${head}${pick}<div class="card empty"><p>Пока нет записей. Как только запишете подходы, здесь появится картинка прогресса.</p></div>`;
  const cur = hist[hist.length - 1].kg, first = hist[0];
  const delta = cur - first.kg;
  const big = ex.type === 'body' && !cur ? '<b class="is-word">свой вес</b>' : `<b>${ex.type === 'body' ? '+' : ''}${num(cur)}</b><i>${ex.type === 'cardio' ? 'мин' : 'кг'}</i>`;
  const card = `<div class="card pg-card"><div class="pg-head"><div><div class="cap">${CAPTION[ex.type]}</div><div class="pg-big">${big}</div></div>
    ${delta > 0 ? `<div class="pg-delta"><span class="badge">${ic('arrow-up-right', 14)}+${num(delta)} ${ex.type === 'cardio' ? 'мин' : 'кг'}</span><span>с ${MONTH_GEN[parse(first.date).getMonth()]}</span></div>` : ''}</div>
    ${visual(ex, hist)}${HINT[ex.type] ? `<p class="pg-hint">${HINT[ex.type]}</p>` : ''}</div>`;
  const last = hist.slice(-5).reverse().map(h => `<a class="pg-row" href="#/d/${h.date}"><span>${fmtDM(h.date)}</span><b>${label(ex, h.kg)}</b><span class="pg-reps">${ex.type === 'cardio' ? '' : h.sets.map(s => s.reps ?? '—').join(' · ')}</span></a>`).join('');
  return `${head}${pick}${card}<div class="sec-row"><h2 class="h-sec">Последние тренировки</h2></div><div class="card is-list">${last}</div>`;
}

// ——— ТЕЛО ———
const PERIODS = [['w', 'Неделя', 7, [3, 2, 1], 'за неделю'], ['m', 'Месяц', 30, [8, 4, 1], 'за месяц'], ['q', '3 месяца', 91, [20, 10, 1], 'за 3 месяца'], ['y', 'Год', 365, [70, 35, 1], 'за год']];
const lvl = (n, th) => (n >= th[0] ? 3 : n >= th[1] ? 2 : n >= th[2] ? 1 : 0);
// Сколько тренировок за период задело каждую группу мышц (по отметкам мышц у упражнений)
function muscleStats(days) {
  const t = today(), from = addDays(t, -(days - 1));
  const cnt = {}, exs = {};
  for (const d of Object.keys(db.workouts).sort()) {
    if (d < from || d > t) continue;
    const hit = new Set();
    for (const b of db.workouts[d].blocks) for (const it of b.items) {
      if (!it.sets.some(x => x.kg != null || x.reps != null)) continue;
      const ex = exById(it.ex); if (!ex) continue;
      for (const m of ex.muscles || []) {
        hit.add(m); exs[m] = exs[m] || {};
        (exs[m][ex.id] = exs[m][ex.id] || []).push({ date: d, kg: topKg(it) ?? 0 });
      }
    }
    for (const m of hit) cnt[m] = (cnt[m] || 0) + 1;
  }
  return { cnt, exs };
}
function bodySvg(view, cnt, th) {
  const paths = BODY[view].map(([k, g, x, y, d]) => k === 'silhouette' ? `<path class="bm-sil" transform="translate(${x} ${y})" d="${d}"/>`
    : k === 'hair' ? `<path class="bm-hair" transform="translate(${x} ${y})" d="${d}"/>`
    : `<path class="bm-m lv${lvl(cnt[g] || 0, th)} ${ui.bsel === g ? 'is-sel' : ''}" data-act="bd-sel" data-g="${g}" transform="translate(${x} ${y})" d="${d}"><title>${g}</title></path>`).join('');
  return `<svg class="bm-fig" viewBox="26 0 108 340" role="img" aria-label="${view === 'front' ? 'Спереди' : 'Сзади'}">${paths}</svg>`;
}
function scrBody(tab) {
  const head = `<div class="cap">Тело</div><h1 class="h-display">Прогресс тела</h1>
    <div class="seg is-wide"><a class="${tab !== 'm' ? 'is-on' : ''}" href="#/body">Мышцы</a><a class="${tab === 'm' ? 'is-on' : ''}" href="#/body/m">Замеры</a></div>`;
  return head + (tab === 'm' ? bodyMeasures() : bodyMuscles());
}
function bodyMuscles() {
  const P = PERIODS.find(x => x[0] === ui.bperiod) || PERIODS[1];
  const [, , days, th, lbl] = P;
  const { cnt, exs } = muscleStats(days);
  const chips = `<div class="chips">${PERIODS.map(x => `<button class="chip ${x[0] === P[0] ? 'is-on' : ''}" data-act="bd-period" data-p="${x[0]}">${x[1]}</button>`).join('')}</div>`;
  const rng = (a, b) => (a === b ? `${a}` : `${a}–${b}`);
  const legend = [[3, `${th[0]}+ раз`], [2, rng(th[1], th[0] - 1)], [1, rng(th[2], th[1] - 1)], [0, 'не было']].map(([l, t]) => `<span class="bm-lg"><i class="lv${l}"></i>${t}</span>`).join('');
  const map = `<div class="card bm-card"><div class="bm-figs"><div>${bodySvg('front', cnt, th)}<span>Спереди</span></div><div>${bodySvg('back', cnt, th)}<span>Сзади</span></div></div><div class="bm-legend">${legend}</div></div>`;
  const noMus = !db.exercises.some(e => (e.muscles || []).length);
  const hint = noMus ? `<div class="card"><p class="sub">Чтобы фигура раскрасилась, отметьте в упражнениях, какие мышцы они нагружают: «Ещё → Упражнения».</p><a class="btn is-sm" href="#/exs">${ic('dumbbell', 18)}Упражнения</a></div>` : '';
  let sel = '';
  if (ui.bsel) {
    const g = ui.bsel; const n = cnt[g] || 0;
    const list = Object.entries(exs[g] || {}).map(([id, arr]) => ({ ex: exById(id), n: arr.length, cur: arr[arr.length - 1].kg, first: arr[0].kg })).filter(x => x.ex).sort((a, b) => b.n - a.n);
    const rows = list.map(x => {
      const dl = x.cur - x.first;
      return `<a class="ls-row" href="#/p/${x.ex.id}"><span class="ls-t"><b>${esc(x.ex.name)}</b><span>${x.n} ${plural(x.n, 'раз', 'раза', 'раз')} · ${x.ex.type === 'cardio' ? '' : 'рабочий '}${label(x.ex, x.cur)}</span></span>${dl > 0 ? `<span class="bm-delta">+${num(dl)} ${x.ex.type === 'cardio' ? 'мин' : 'кг'}</span>` : '<span class="ls-v">—</span>'}${ic('chevron-right', 18)}</a>`;
    }).join('');
    sel = `<div class="card bm-sel"><div class="sh-head"><div class="sh-titles"><div class="cap acc">Выбрано</div><h2 class="h-title2">${esc(g)}</h2><p class="sub">${n ? `${n} ${plural(n, 'тренировка', 'тренировки', 'тренировок')} ${lbl}` : `Не было ${lbl}`}</p></div><button class="ib is-round" data-act="bd-sel" data-g="${esc(g)}" aria-label="Закрыть">${ic('x', 20)}</button></div>
      ${rows ? `<div class="card is-list">${rows}</div>` : ''}</div>`;
  }
  const max = Math.max(1, ...Object.values(cnt));
  const groups = [...MUSCLES].sort((a, b) => (cnt[b] || 0) - (cnt[a] || 0)).map(g => {
    const n = cnt[g] || 0;
    return `<button class="bm-row ${n ? '' : 'is-zero'} ${ui.bsel === g ? 'is-sel' : ''}" data-act="bd-sel" data-g="${g}"><span>${g}</span><span class="bm-track"><i class="lv${lvl(n, th)}" style="width:${n ? Math.max(4, n / max * 100) : 0}%"></i></span><b>${n}</b></button>`;
  }).join('');
  return `${chips}${map}${hint}${sel}<div class="sec-row"><h2 class="h-sec">Группы мышц ${lbl}</h2><span class="sub">тренировок</span></div><div class="card bm-list">${groups}</div>`;
}

const MRANGES = [['m', '1 мес', 30, 'за месяц'], ['q', '3 мес', 91, 'за 3 месяца'], ['h', '6 мес', 182, 'за полгода'], ['y', 'Год', 365, 'за год']];
function bodyMeasures() {
  const ms = [...db.measures].sort((a, b) => a.date.localeCompare(b.date));
  const fab = `<button class="fab is-pill" data-act="ms-new">${ic('plus', 22)}Замер</button>`;
  if (!ms.length) return `<div class="card empty"><span class="empty-ic">${ic('scale', 30)}</span><p><b>Замеров пока нет</b></p><p class="sub">Добавьте вес и обхваты после измерения — здесь появится, как они меняются.</p><button class="btn is-acc is-sm" data-act="ms-new">${ic('plus', 18)}Первый замер</button></div>`;
  let wcard = '';
  const series = ms.filter(m => m.weight != null);
  if (series.length) {
    const R = MRANGES.find(r => r[0] === ui.mrange) || MRANGES[1];
    const from = addDays(today(), -R[2]);
    let pts = series.filter(m => m.date >= from);
    if (!pts.length) pts = [series[series.length - 1]];
    const last = series[series.length - 1];
    const dl = Math.round((pts[pts.length - 1].weight - pts[0].weight) * 10) / 10;
    wcard = `<div class="card wc-card"><div class="pg-head"><div><div class="cap wc-cap">${ic('scale', 16)}Вес</div><div class="pg-big"><b>${num(last.weight)}</b><i>кг</i></div></div>
      ${dl ? `<div class="pg-delta"><span class="badge">${ic(dl < 0 ? 'arrow-down-right' : 'arrow-up-right', 14)}${num(Math.abs(dl))} кг</span><span>${R[3]}</span></div>` : ''}</div>
      <div class="chips is-even">${MRANGES.map(r => `<button class="chip ${r[0] === R[0] ? 'is-on' : ''}" data-act="ms-range" data-r="${r[0]}">${r[1]}</button>`).join('')}</div>
      ${weightChart(pts.map(m => ({ date: m.date, v: m.weight })))}</div>`;
  }
  // обхваты: последнее значение и разница с прошлым замером этого же параметра
  const withP = ms.filter(m => PARAMS.some(([k]) => m[k] != null));
  let params = '';
  if (withP.length) {
    const cards = PARAMS.map(([k, n]) => {
      const vals = ms.filter(m => m[k] != null); if (!vals.length) return '';
      const v = vals[vals.length - 1][k], pv = vals.length > 1 ? vals[vals.length - 2][k] : null;
      const d = pv == null ? null : Math.round((v - pv) * 10) / 10;
      return `<div class="ms-card"><div class="ms-top"><span>${n}</span>${ic('ruler', 16)}</div><div class="ms-val"><b>${num(v)}</b><i>см</i>${d != null ? `<span class="ms-d ${d ? '' : 'is-zero'}">${d > 0 ? '+' : ''}${num(d)}</span>` : ''}</div></div>`;
    }).join('');
    params = `<div class="sec-row"><h2 class="h-sec">Параметры, см</h2><span class="sub">${fmtDM(withP[withP.length - 1].date)}</span></div><div class="ms-cards">${cards}</div>`;
  }
  const hist = [...ms].reverse().map(m => {
    const x = parse(m.date);
    const txt = PARAMS.filter(([k]) => m[k] != null).map(([k, n]) => `${n.toLowerCase()} ${num(m[k])}`).join(' · ');
    return `<button class="ls-row ms-row" data-act="ms-edit" data-id="${m.id}"><span class="ms-date"><b>${x.getDate()}</b><span>${MON[x.getMonth()]}</span></span><span class="ls-t"><b>${m.weight != null ? `${num(m.weight)} кг` : 'Обхваты'}</b>${txt ? `<span class="ms-txt">${txt}</span>` : ''}</span>${ic('chevron-right', 18)}</button>`;
  }).join('');
  return `${wcard}${params}<div class="sec-row"><h2 class="h-sec">История замеров</h2></div><div class="card is-list">${hist}</div>${fab}`;
}
function weightChart(pts) {
  const W = 310, H = 160, L = 6, Rp = 34, T = 18, B = 26;
  const t0 = parse(pts[0].date).getTime(), t1 = parse(pts[pts.length - 1].date).getTime(), span = Math.max(t1 - t0, 1);
  const vs = pts.map(p => p.v);
  let lo = Math.floor(Math.min(...vs) - 0.3), hi = Math.ceil(Math.max(...vs) + 0.3);
  if (hi - lo < 2) hi = lo + 2;
  const X = p => (pts.length === 1 ? (L + W - Rp) / 2 : L + (parse(p.date).getTime() - t0) / span * (W - L - Rp));
  const Y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  const P = pts.map(p => [X(p), Y(p.v)]);
  let d = `M${P[0][0].toFixed(1)} ${P[0][1].toFixed(1)}`;
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[i - 1] || P[i], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  const base = H - B;
  const area = P.length > 1 ? `<path class="wc-area" d="${d} L${P[P.length - 1][0].toFixed(1)} ${base} L${P[0][0].toFixed(1)} ${base}Z"/>` : '';
  const mid = (hi + lo) / 2;
  const grid = [hi, mid, lo].map(v => `<line class="wc-grid" x1="${L}" x2="${W - Rp + 6}" y1="${Y(v)}" y2="${Y(v)}"/><text class="wc-t" x="${W - 2}" y="${Y(v) + 4}" text-anchor="end">${num(v)}</text>`).join('');
  let months = '';
  if (pts.length > 1) {
    const m0 = parse(pts[0].date); const cur = new Date(m0.getFullYear(), m0.getMonth() + 1, 1); const out = [];
    while (cur.getTime() <= t1) { out.push(new Date(cur)); cur.setMonth(cur.getMonth() + 1); }
    const st = Math.max(1, Math.ceil(out.length / 5));
    months = out.filter((_, i) => i % st === 0).map(x => `<text class="wc-t" x="${L + (x.getTime() - t0) / span * (W - L - Rp)}" y="${H - 6}" text-anchor="middle">${cap1(MON[x.getMonth()])}</text>`).join('');
  }
  const dots = P.slice(0, -1).map(p => `<circle class="wc-dot" cx="${p[0]}" cy="${p[1]}" r="3"/>`).join('');
  const lp = P[P.length - 1], lpt = pts[pts.length - 1];
  const tip = `${num(lpt.v)} · ${fmtDM(lpt.date)}`; const tw = tip.length * 6.4 + 18;
  const tx = Math.max(L, Math.min(lp[0] - tw - 10, W - Rp - tw)), ty = Math.max(2, lp[1] - 32);
  return `<svg class="wc-svg" viewBox="0 0 ${W} ${H}">
    <defs><linearGradient id="wcg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity=".3"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs>
    ${grid}${area}${P.length > 1 ? `<path class="wc-line" d="${d}"/>` : ''}${dots}<circle class="wc-last" cx="${lp[0]}" cy="${lp[1]}" r="6"/>
    <rect class="wc-tip" x="${tx}" y="${ty}" width="${tw}" height="22" rx="11"/><text class="wc-tipt" x="${tx + tw / 2}" y="${ty + 15}" text-anchor="middle">${tip}</text>${months}</svg>`;
}
function shMeasure(id) {
  const m = id ? db.measures.find(x => x.id === id) : null;
  const prev = [...db.measures].sort((a, b) => b.date.localeCompare(a.date))[0];
  const S = { id, date: m?.date || today(), v: {} };
  for (const k of ['weight', ...PARAMS.map(x => x[0])]) S.v[k] = m?.[k] ?? null;
  shMeasure.S = S;
  const fld = (k, n, unit) => `<label class="fld is-sm"><span>${n}, ${unit}</span><input inputmode="decimal" data-in="ms-v" data-k="${k}" value="${S.v[k] != null ? num(S.v[k]) : ''}" placeholder="${!m && prev?.[k] != null ? num(prev[k]) : '—'}"></label>`;
  openSheet(() => `${shHead(m ? 'Замер' : 'Новый замер', m ? '' : 'Заполните то, что измерили, — например, только вес. Серым — прошлые значения.')}
    <label class="fld is-sm"><span>Дата</span><input type="date" data-in="ms-date" value="${S.date}" max="${today()}"></label>
    <div class="ms-grid">${fld('weight', 'Вес', 'кг')}${PARAMS.map(([k, n]) => fld(k, n, 'см')).join('')}</div>
    <div class="sh-foot">${m ? `<button class="ib is-round is-lg" data-act="ms-del" aria-label="Удалить">${ic('trash', 20)}</button>` : ''}<button class="btn is-acc is-grow" data-act="ms-save">${ic('check', 20)}Сохранить</button></div>`);
}

// ——— ЕЩЁ ———
function scrMore() {
  const sw = ACCENTS.map(a => `<button class="sw-item ${db.settings.accent === a.id ? 'is-on' : ''}" data-act="accent" data-id="${a.id}"><span class="sw-dot" style="background:${a.color}">${ic('check', 22)}</span><span>${a.name}</span></button>`).join('');
  const preview = `<div class="pv-card"><div class="cap acc">Предпросмотр</div><div class="ex-chips">${[[60, 12], [70, 12], [80, 10]].map(([k, r], i) => `<span class="set-chip ${i === 2 ? 'is-rec' : ''}"><span class="cap">Подход</span><span class="set-kg"><b>${k}</b><i>кг</i></span><span class="set-reps">× ${r}</span></span>`).join('')}</div><span class="btn is-acc is-sm">${ic('copy', 18)}Копировать</span></div>`;
  const row = (href, icon, t, v, act) => `<${href ? `a href="${href}"` : `button data-act="${act}"`} class="ls-row"><span class="ls-ic">${ic(icon, 20)}</span><b>${t}</b><span class="ls-v">${v ?? ''}</span>${ic('chevron-right', 18)}</${href ? 'a' : 'button'}>`;
  return `<div class="cap">Настройки</div><h1 class="h-display">Ещё</h1>
    <div class="card"><div class="mr-h">${ic('palette', 22)}<b>Акцентный цвет</b></div><p class="sub">Фон всегда остаётся тёмным — меняется акцент и мягкое свечение.</p><div class="sw-row">${sw}</div>${preview}</div>
    <div class="card is-list">
      ${row('#/exs', 'dumbbell', 'Упражнения', db.exercises.length)}
      ${row('#/cats', 'tag', 'Категории тренировок', db.categories.length)}
      <div class="ls-row"><span class="ls-ic">${ic('layers', 20)}</span><b>Подходов по умолчанию</b>${stepper('def-sets', db.settings.defaultSets)}</div>
      ${row(null, 'download', 'Резервная копия', db.settings.lastBackup ? fmtDM(db.settings.lastBackup) : '', 'backup')}
    </div>
    <p class="muted is-center">Записи хранятся только в этом телефоне. Время от времени сохраняйте копию в файл.${DEMO ? '<br>Сейчас открыт демо-режим: изменения не сохраняются.' : ''}</p>`;
}
function scrExList() {
  const list = [...db.exercises].sort((a, b) => a.name.localeCompare(b.name, 'ru')).map(e => `<a class="ls-row" href="#/ex/${e.id}"><span class="ls-ic">${ic(TYPE_ICON[e.type], 20)}</span><span class="ls-t"><b>${esc(e.name)}</b><span>${TYPES[e.type].name}</span></span>${ic('chevron-right', 18)}</a>`).join('');
  return `<div class="dd-top"><a class="ib is-round" href="#/more" aria-label="Назад">${ic('chevron-left', 22)}</a><span class="flex"></span><a class="ib is-round" href="#/ex/new" aria-label="Новое упражнение">${ic('plus', 22)}</a></div>
    <h1 class="h-title">Упражнения</h1>${list ? `<div class="card is-list">${list}</div>` : '<p class="muted">Пока пусто. Упражнения появляются, когда вы добавляете их в тренировку.</p>'}
    <a class="ghost-wide" href="#/ex/new">${ic('plus', 20)}Новое упражнение</a>`;
}
function scrCats() {
  const list = db.categories.map(c => `<button class="ls-row" data-act="cat-edit" data-id="${c.id}"><span class="ls-dot" style="background:${c.color}"></span><b>${esc(c.name)}</b>${ic('chevron-right', 18)}</button>`).join('');
  return `<div class="dd-top"><a class="ib is-round" href="#/more" aria-label="Назад">${ic('chevron-left', 22)}</a></div>
    <h1 class="h-title">Категории</h1><p class="sub">Для фильтра в дневнике. Тренировке можно дать несколько категорий — например, «Спина + руки» и «Кардио».</p>
    <div class="card is-list">${list}</div><button class="ghost-wide" data-act="cat-edit" data-id="">${ic('plus', 20)}Новая категория</button>`;
}

// ——— ШТОРКИ ———
let SH = null; let afterClose = null;
function openSheet(renderFn, cls = '') {
  if (SH) removeSheet();
  const el = document.createElement('div');
  el.className = 'sh-overlay';
  el.innerHTML = `<div class="sh-panel ${cls}" role="dialog"></div>`;
  document.body.appendChild(el);
  SH = { el, render: renderFn, panel: el.firstChild };
  refreshSheet();
  requestAnimationFrame(() => el.classList.add('is-open'));
  el.addEventListener('click', e => { if (e.target === el) closeSheet(); });
  history.pushState({ sh: 1 }, '');
  document.documentElement.classList.add('no-scroll');
}
function refreshSheet() {
  if (!SH) return;
  const st = SH.panel.scrollTop;
  SH.panel.innerHTML = `<div class="sh-grab"></div>${SH.render()}`;
  SH.panel.scrollTop = st;
}
function removeSheet() {
  if (!SH) return;
  const el = SH.el; SH = null;
  el.classList.remove('is-open'); setTimeout(() => el.remove(), 220);
  document.documentElement.classList.remove('no-scroll');
}
function closeSheet(cb) {
  if (!SH) { cb && cb(); return; }
  afterClose = cb || null;
  history.back();
}
window.addEventListener('popstate', () => {
  if (SH) { removeSheet(); const f = afterClose; afterClose = null; if (f) setTimeout(f, 0); }
});
const shHead = (title, sub = '', capTxt = '', extra = '') => `<div class="sh-head"><div class="sh-titles">${capTxt ? `<div class="cap acc">${capTxt}</div>` : ''}<h2 class="h-title2">${title}</h2>${sub ? `<p class="sub">${sub}</p>` : ''}</div>${extra}<button class="ib is-round" data-act="sh-close" aria-label="Закрыть">${ic('x', 20)}</button></div>`;

// Подходы упражнения
function shSets(date, itemId) {
  const { it, b, w, idx } = findItem(date, itemId); if (!it) return;
  const ex = exById(it.ex);
  const kgs = it.sets.map(s => s.kg), reps = it.sets.map(s => s.reps);
  const S = { date, itemId, sets: clone(it.sets), same: it.same ? { ...it.same } : { kg: it.sets.length > 1 && kgs.every(k => k === kgs[0]), reps: it.sets.length > 1 && reps.every(r => r === reps[0]) } };
  const setNo = w.blocks.filter(x => x.items.length > 1).indexOf(b);
  const capTxt = b.items.length > 1 ? `Сет ${setNo + 1} · упражнение ${idx + 1}` : 'Упражнение';
  const last = lastItem(it.ex, date);
  const cardio = ex?.type === 'cardio';
  shSets.S = S;
  openSheet(() => {
    const rows = S.sets.map((s, i) => `<div class="st-row"><span class="st-no">${i + 1}</span>
      <div class="st-cell ${i > 0 && S.same.kg ? 'is-linked' : ''}"><button data-act="st-kg" data-i="${i}" data-n="-1" aria-label="Меньше">${ic('chevron-left', 18)}</button>${i > 0 && S.same.kg ? ic('link', 14, 'st-link') : ''}<input inputmode="decimal" data-in="st-kg" data-i="${i}" value="${s.kg ?? ''}" placeholder="—"><i>${cardio ? 'мин' : 'кг'}</i><button data-act="st-kg" data-i="${i}" data-n="1" aria-label="Больше">${ic('chevron-right', 18)}</button></div>
      ${cardio ? '' : `<div class="st-cell ${i > 0 && S.same.reps ? 'is-linked' : ''}"><button data-act="st-reps" data-i="${i}" data-n="-1" aria-label="Меньше">${ic('chevron-left', 18)}</button><input inputmode="numeric" data-in="st-reps" data-i="${i}" value="${s.reps ?? ''}" placeholder="—"><button data-act="st-reps" data-i="${i}" data-n="1" aria-label="Больше">${ic('chevron-right', 18)}</button></div>`}</div>`).join('');
    const lastTxt = last && !cardio ? `<p class="st-last">В прошлый раз, ${fmtDM(last.date)}: ${last.item.sets.map(s => `${ex?.type === 'body' && !s.kg ? 'св.' : num(s.kg)}×${s.reps ?? '—'}`).join(', ')}</p>` : '';
    return `${shHead(esc(ex?.name || 'Упражнение'), '', capTxt, ex ? `<a class="ib is-round" href="#/ex/${ex.id}" data-act="sh-link" aria-label="Настроить упражнение">${ic('pencil', 18)}</a>` : '')}${lastTxt}
      ${cardio ? '' : `<div class="card is-tight"><div class="tgl-row"><div><b>Одинаковый вес</b><span>Меняете вес — он меняется во всех подходах</span></div><button class="tgl ${S.same.kg ? 'is-on' : ''}" data-act="st-same" data-k="kg" aria-label="Одинаковый вес"></button></div>
      <hr><div class="tgl-row"><div><b>Одинаковые повторения</b></div><button class="tgl ${S.same.reps ? 'is-on' : ''}" data-act="st-same" data-k="reps" aria-label="Одинаковые повторения"></button></div></div>`}
      <div class="st-table"><div class="st-row is-head"><span>№</span><span>${cardio ? 'Минуты' : ex?.type === 'body' ? 'Доп. вес, кг' : 'Вес, кг'}</span>${cardio ? '' : '<span>Повторы</span>'}</div>${rows}</div>
      ${cardio ? '' : `<div class="st-addrow"><button class="ghost-wide" data-act="st-add">${ic('plus', 20)}Добавить подход</button>${S.sets.length > 1 ? `<button class="ib is-sq" data-act="st-pop" aria-label="Убрать последний подход">${ic('minus', 20)}</button>` : ''}</div>`}
      <div class="sh-foot"><button class="ib is-round is-lg" data-act="st-remove" aria-label="Убрать упражнение">${ic('trash', 20)}</button><button class="btn is-acc is-grow" data-act="st-save">${ic('check', 20)}Сохранить</button></div>`;
  });
}

// Выбор упражнения для дня
function shAddEx(date) {
  const S = { q: '' }; shAddEx.S = S; shAddEx.date = date;
  openSheet(() => `${shHead('Добавить упражнение')}<label class="fld is-search">${ic('search', 20)}<input data-in="ae-q" placeholder="Поиск или новое название" autocomplete="off"></label><div id="aeList">${aeList()}</div>`, 'is-tall');
  setTimeout(() => SH?.panel.querySelector('input')?.focus(), 250);
}
function aeList() {
  const q = shAddEx.S.q.trim().toLowerCase();
  const list = db.exercises.filter(e => !q || e.name.toLowerCase().includes(q)).sort((a, b) => lastUse(b.id).localeCompare(lastUse(a.id)) || a.name.localeCompare(b.name, 'ru'));
  return `<button class="ls-row is-acc" data-act="ae-new">${ic('plus', 20)}<b>Новое упражнение${q ? ` «${esc(shAddEx.S.q.trim())}»` : ''}</b></button>
    ${list.map(e => `<button class="ls-row" data-act="ae-pick" data-id="${e.id}"><span class="ls-ic">${ic(TYPE_ICON[e.type], 20)}</span><span class="ls-t"><b>${esc(e.name)}</b><span>${TYPES[e.type].short}</span></span></button>`).join('')}`;
}
function lastUse(exId) { let l = ''; for (const [d, w] of Object.entries(db.workouts)) if (d > l && w.blocks.some(b => b.items.some(i => i.ex === exId))) l = d; return l; }

// Календарь: копировать / перенести / новая тренировка
function shCal(date, mode) {
  const S = { date, mode, month: (mode === 'new' ? today() : date).slice(0, 8) + '01', target: mode === 'new' ? today() : null, weights: true, keepSets: true };
  shCal.S = S;
  const w = db.workouts[date];
  openSheet(() => {
    const T = S.target; const tw = T && db.workouts[T] && hasItems(db.workouts[T]);
    const title = { copy: 'Копировать тренировку', move: 'Перенести тренировку', new: 'Новая тренировка' }[mode];
    const sub = mode === 'new' ? 'Выберите день' : `«${esc(wkTitle(w))}»`;
    const legend = mode === 'new' ? '' : `<div class="cl-legend"><span><i class="is-src"></i>исходная</span><span><i class="is-sel"></i>${mode === 'copy' ? 'куда копируем' : 'куда переносим'}</span></div>`;
    const toggles = mode === 'copy' ? `<div class="card is-tight"><div class="tgl-row"><div><b>Веса и повторы</b><span>Скопировать значения подходов</span></div><button class="tgl ${S.weights ? 'is-on' : ''}" data-act="cp-tgl" data-k="weights" aria-label="Веса и повторы"></button></div><hr>
      <div class="tgl-row"><div><b>Сохранить сеты</b><span>Связки упражнений останутся как есть</span></div><button class="tgl ${S.keepSets ? 'is-on' : ''}" data-act="cp-tgl" data-k="keepSets" aria-label="Сохранить сеты"></button></div></div>` : '';
    const btnTxt = !T ? 'Выберите день' : mode === 'new' ? (db.workouts[T] ? `Открыть ${fmtShort(T)}` : `Начать ${fmtShort(T)}`) : `${mode === 'copy' ? (tw ? 'Добавить к' : 'Копировать на') : (tw ? 'Добавить к' : 'Перенести на')} ${fmtShort(T)}`;
    return `${shHead(title, sub)}<div class="card is-cal">${calHtml(S.month, { sel: T, src: mode === 'new' ? null : date })}${legend}</div>${toggles}
      <button class="btn is-acc is-wide" data-act="cp-go" ${T && T !== date ? '' : 'disabled'}>${ic(mode === 'new' ? 'plus' : mode === 'copy' ? 'copy' : 'calendar', 20)}${btnTxt}</button>`;
  });
}
function copyWorkout(src, target, { weights = true, keepSets = true } = {}) {
  const w = db.workouts[src]; const tw = workout(target, true);
  if (!tw.blocks.length) { if (!tw.title) tw.title = w.title; if (!tw.cats.length) tw.cats = [...w.cats]; }
  for (const b of w.blocks) {
    const items = b.items.map(it => ({ id: uid(), ex: it.ex, sets: it.sets.map(s => weights ? { ...s } : { kg: null, reps: null }), ...(it.same ? { same: { ...it.same } } : {}) }));
    if (keepSets) tw.blocks.push({ id: uid(), items }); else for (const i of items) tw.blocks.push({ id: uid(), items: [i] });
  }
}

// Повторить прошлую тренировку
function shRepeat(date) {
  const past = Object.keys(db.workouts).filter(d => d !== date && hasItems(db.workouts[d])).sort().reverse().slice(0, 12);
  openSheet(() => `${shHead('Повторить тренировку', 'Упражнения и веса скопируются в этот день')}
    ${past.length ? `<div class="wk-list">${past.map(d => `<button class="wk-card" data-act="rp-pick" data-d="${d}"><div class="wk-body"><div class="wk-meta">${fmtDay(d)}</div><div class="h-card">${esc(wkTitle(db.workouts[d]))}</div>${(db.workouts[d].cats || []).length ? `<div class="tg-row">${db.workouts[d].cats.map(tagHtml).join('')}</div>` : ''}</div><span class="wk-arr">${ic('copy', 20)}</span></button>`).join('')}</div>` : '<p class="muted">Пока нет прошлых тренировок.</p>'}`, 'is-tall');
  shRepeat.date = date;
}

// Категории дня
function shDayCats(date) {
  openSheet(() => {
    const w = db.workouts[date];
    return `${shHead('Категории', 'Можно выбрать несколько')}<div class="card is-list">${db.categories.map(c => `<button class="ls-row" data-act="dc-tgl" data-id="${c.id}"><span class="ls-dot" style="background:${c.color}"></span><b>${esc(c.name)}</b><span class="ck ${(w?.cats || []).includes(c.id) ? 'is-on' : ''}">${ic('check', 16)}</span></button>`).join('')}</div>
      <a class="ghost-wide" href="#/cats" data-act="sh-link">${ic('pencil', 18)}Изменить список</a>`;
  });
  shDayCats.date = date;
}

// Простое окно с полем ввода
function shInput(title, value, placeholder, onOk) {
  shInput.ok = onOk;
  openSheet(() => `${shHead(title)}<label class="fld"><input data-in="in-v" value="${esc(value)}" placeholder="${esc(placeholder)}" autocomplete="off"></label><button class="btn is-acc is-wide" data-act="in-ok">${ic('check', 20)}Сохранить</button>`);
  setTimeout(() => { const i = SH?.panel.querySelector('input'); if (i) { i.focus(); i.select(); } }, 250);
}
// Меню
function shMenu(title, items) {
  shMenu.items = items;
  openSheet(() => `${shHead(title)}<div class="card is-list">${items.map((m, i) => `<button class="ls-row ${m.danger ? 'is-danger' : ''}" data-act="mn-pick" data-i="${i}"><span class="ls-ic">${ic(m.icon, 20)}</span><b>${m.label}</b></button>`).join('')}</div>`);
}
function shConfirm(title, text, okLabel, onOk) {
  shConfirm.ok = onOk;
  openSheet(() => `${shHead(title, text)}<div class="sh-foot"><button class="btn is-grow" data-act="sh-close">Отмена</button><button class="btn is-danger-fill is-grow" data-act="cf-ok">${okLabel}</button></div>`);
}

function shPickProgress() {
  const list = [...db.exercises].sort((a, b) => lastUse(b.id).localeCompare(lastUse(a.id)) || a.name.localeCompare(b.name, 'ru'));
  openSheet(() => `${shHead('Упражнение')}<div class="card is-list">${list.map(e => `<a class="ls-row" href="#/p/${e.id}" data-act="sh-link"><span class="ls-ic">${ic(TYPE_ICON[e.type], 20)}</span><span class="ls-t"><b>${esc(e.name)}</b><span>${TYPES[e.type].name}</span></span></a>`).join('')}</div>`, 'is-tall');
}

function shBackup() {
  openSheet(() => `${shHead('Резервная копия', 'Записи хранятся только в этом телефоне. Копия — файл, который можно сохранить в «Загрузки», Google Диск или отправить себе.')}
    <div class="card is-list"><button class="ls-row" data-act="bk-save"><span class="ls-ic">${ic('download', 20)}</span><span class="ls-t"><b>Сохранить копию</b><span>${db.settings.lastBackup ? `Последняя: ${fmtDM(db.settings.lastBackup)}` : 'Ещё не сохранялась'}</span></span></button>
    <label class="ls-row"><span class="ls-ic">${ic('upload', 20)}</span><span class="ls-t"><b>Восстановить из файла</b><span>Заменит все текущие записи</span></span><input type="file" accept=".json,application/json" data-in="bk-file" hidden></label></div>`);
}

function shCatEdit(id) {
  const c = id ? catById(id) : null;
  const S = { name: c?.name || '', color: c?.color || CAT_COLORS[db.categories.length % CAT_COLORS.length] };
  shCatEdit.S = S; shCatEdit.id = id;
  openSheet(() => `${shHead(c ? 'Категория' : 'Новая категория')}<label class="fld"><span>Название</span><input data-in="ce-name" value="${esc(S.name)}" placeholder="Например, Руки" autocomplete="off"></label>
    <div class="sw-row is-small">${CAT_COLORS.map(col => `<button class="sw-dot ${S.color === col ? 'is-on' : ''}" style="background:${col}" data-act="ce-color" data-c="${col}" aria-label="Цвет">${ic('check', 18)}</button>`).join('')}</div>
    <div class="sh-foot">${c ? `<button class="ib is-round is-lg" data-act="ce-del" aria-label="Удалить">${ic('trash', 20)}</button>` : ''}<button class="btn is-acc is-grow" data-act="ce-save">${ic('check', 20)}Сохранить</button></div>`);
}

// ——— уведомление ———
let toastT = null;
function toast(text, actLabel, fn) {
  document.querySelector('.ty-toast')?.remove();
  const el = document.createElement('div'); el.className = 'ty-toast';
  el.innerHTML = `<span>${text}</span>${actLabel ? `<button>${actLabel}</button>` : ''}`;
  if (actLabel) el.querySelector('button').onclick = () => { el.remove(); fn(); };
  document.body.appendChild(el);
  clearTimeout(toastT); toastT = setTimeout(() => el.remove(), 4000);
}

// ——— действия ———
const step = (ex, kind) => kind === 'reps' ? 1 : ex?.type === 'cardio' ? 5 : ex?.type === 'loaded' ? Math.min(...(ex.discs?.length ? ex.discs : [2.5])) * (ex.sides || 1) : stepOf(ex || { type: 'stack' });
const A = {
  'sh-close': () => closeSheet(),
  'sh-link': (el, e) => { e.preventDefault(); const h = el.getAttribute('href'); closeSheet(() => go(h)); },
  'open-day': el => go(`#/d/${el.dataset.d}`),
  'dy-mode': el => { ui.mode = el.dataset.m; if (ui.mode === 'month') ui.month = addDays(weekStart(ui.week), 3).slice(0, 8) + '01'; render(); },
  'dy-week': el => { ui.week = addDays(ui.week, +el.dataset.n); render(); },
  'dy-filter': el => { ui.filter = el.dataset.id; render(); },
  'cal-nav': el => { const n = +el.dataset.n; if (SH && shCal.S && SH.render) { shCal.S.month = shiftMonth(shCal.S.month, n); refreshSheet(); } else { ui.month = shiftMonth(ui.month, n); render(); } },
  'cal-pick': el => { shCal.S.target = el.dataset.d; refreshSheet(); },
  'new-wk': () => shCal(today(), 'new'),
  'repeat-today': () => { go(`#/d/${today()}`); setTimeout(() => shRepeat(today()), 50); },
  // день
  'add-ex': () => shAddEx(curDate()),
  'repeat': () => shRepeat(curDate()),
  'copy': () => shCal(curDate(), 'copy'),
  'day-move': () => shCal(curDate(), 'move'),
  'day-cats': () => shDayCats(curDate()),
  'day-rename': () => { const d = curDate(); const w = db.workouts[d]; shInput('Название тренировки', w?.title || wkTitle(w).replace('Новая тренировка', ''), 'Например, Ноги + ягодицы', v => { workout(d, true).title = v.trim(); save(); render(); }); },
  'day-menu': () => {
    const d = curDate();
    shMenu('Тренировка', [
      { icon: 'pencil', label: 'Переименовать', fn: () => A['day-rename']() },
      { icon: 'calendar', label: 'Перенести на другой день', fn: () => shCal(d, 'move') },
      { icon: 'copy', label: 'Копировать на другой день', fn: () => shCal(d, 'copy') },
      { icon: 'trash', label: 'Удалить тренировку', danger: true, fn: () => shConfirm('Удалить тренировку?', `${fmtDay(d)} · «${esc(wkTitle(db.workouts[d]))}»`, 'Удалить', () => { const bak = db.workouts[d]; delete db.workouts[d]; save(); go('#/'); toast('Тренировка удалена', 'Вернуть', () => { db.workouts[d] = bak; save(); go(`#/d/${d}`); }); }) },
    ]);
  },
  'mn-pick': el => { const m = shMenu.items[+el.dataset.i]; closeSheet(() => m.fn()); },
  'cf-ok': () => { const f = shConfirm.ok; closeSheet(() => f()); },
  'in-ok': () => { const v = SH.panel.querySelector('[data-in="in-v"]').value; const f = shInput.ok; closeSheet(() => f(v)); },
  'item-menu': el => {
    const d = curDate(); const { it } = findItem(d, el.dataset.id); const ex = exById(it.ex);
    shMenu(ex?.name || 'Упражнение', [
      { icon: 'layers', label: 'Подходы', fn: () => shSets(d, it.id) },
      { icon: 'chart', label: 'Прогресс', fn: () => go(`#/p/${it.ex}`) },
      { icon: 'pencil', label: 'Настроить упражнение', fn: () => go(`#/ex/${it.ex}`) },
      { icon: 'trash', label: 'Убрать из тренировки', danger: true, fn: () => removeItem(d, it.id) },
    ]);
  },
  'sets': el => shSets(curDate(), el.dataset.id),
  'set-add': el => { const { it } = findItem(curDate(), el.dataset.id); const l = it.sets[it.sets.length - 1]; it.sets.push(l ? { ...l } : { kg: null, reps: null }); save(); render(); },
  // подходы
  'st-kg': el => stBump(el, 'kg'),
  'st-reps': el => stBump(el, 'reps'),
  'st-same': el => { const S = shSets.S; const k = el.dataset.k; S.same[k] = !S.same[k]; if (S.same[k]) S.sets.forEach(s => { s[k] = S.sets[0][k]; }); refreshSheet(); },
  'st-add': () => { const S = shSets.S; const l = S.sets[S.sets.length - 1]; S.sets.push(l ? { ...l } : { kg: null, reps: null }); refreshSheet(); },
  'st-pop': () => { const S = shSets.S; if (S.sets.length > 1) S.sets.pop(); refreshSheet(); },
  'st-save': () => { const S = shSets.S; const { it } = findItem(S.date, S.itemId); if (it) { it.sets = S.sets; it.same = S.same; save(); } closeSheet(render); },
  'st-remove': () => { const S = shSets.S; closeSheet(() => removeItem(S.date, S.itemId)); },
  // добавить упражнение
  'ae-pick': el => { const d = shAddEx.date; const id = el.dataset.id; closeSheet(() => { const it = addExercise(d, id); render(); shSets(d, it.id); }); },
  'ae-new': () => { const d = shAddEx.date; const n = shAddEx.S.q.trim(); closeSheet(() => go(`#/ex/new?d=${d}${n ? '&n=' + encodeURIComponent(n) : ''}`)); },
  // календарь-окно
  'cp-tgl': el => { shCal.S[el.dataset.k] = !shCal.S[el.dataset.k]; refreshSheet(); },
  'cp-go': () => {
    const S = shCal.S; const T = S.target; if (!T) return;
    if (S.mode === 'new') { closeSheet(() => go(`#/d/${T}`)); return; }
    if (S.mode === 'copy') { copyWorkout(S.date, T, S); save(); closeSheet(() => toast(`Скопировано на ${fmtShort(T)}`, 'Открыть', () => go(`#/d/${T}`))); return; }
    copyWorkout(S.date, T); delete db.workouts[S.date]; save(); closeSheet(() => go(`#/d/${T}`));
  },
  'rp-pick': el => { const d = shRepeat.date; copyWorkout(el.dataset.d, d); save(); closeSheet(render); },
  'dc-tgl': el => { const w = workout(shDayCats.date, true); const id = el.dataset.id; w.cats = w.cats.includes(id) ? w.cats.filter(c => c !== id) : [...w.cats, id]; save(); refreshSheet(); render(); },
  // порядок
  'or-sel': el => { const id = el.dataset.id; ui.sel.has(id) ? ui.sel.delete(id) : ui.sel.add(id); render(); },
  'or-reset': () => { ui.sel.clear(); render(); },
  'or-cancel': () => { const d = ui.order.date; ui.order = null; ui.sel.clear(); go(`#/d/${d}`); },
  'or-done': () => { const d = ui.order.date; db.workouts[d].blocks = ui.order.blocks.filter(b => b.items.length); save(); ui.order = null; ui.sel.clear(); go(`#/d/${d}`); },
  'or-merge': () => {
    const B = ui.order.blocks; const picked = [];
    let at = -1;
    B.forEach((b, bi) => b.items.forEach(it => { if (ui.sel.has(it.id)) { picked.push(it); if (at < 0) at = bi; } }));
    if (picked.length < 2) return;
    const nb = { id: uid(), items: picked };
    B.forEach(b => { b.items = b.items.filter(i => !ui.sel.has(i.id)); });
    B.splice(at, 0, nb);
    ui.order.blocks = B.filter(b => b.items.length); ui.sel.clear(); render();
  },
  'or-split': () => {
    const out = [];
    for (const b of ui.order.blocks) {
      if (b.items.length > 1 && b.items.some(i => ui.sel.has(i.id))) {
        const stay = b.items.filter(i => !ui.sel.has(i.id)); const go_ = b.items.filter(i => ui.sel.has(i.id));
        if (stay.length) out.push({ ...b, items: stay });
        for (const i of go_) out.push({ id: uid(), items: [i] });
      } else out.push(b);
    }
    ui.order.blocks = out; ui.sel.clear(); render();
  },
  // упражнение
  'ed-type': el => { const t = el.dataset.t; const E = ui.ed; if (E.type !== t) { E.type = t; delete E.step; delete E.base; delete E.sides; delete E.discs; Object.assign(E, clone(TYPE_DEF[t])); } render(); },
  'ed-step': el => { ui.ed.step = +el.dataset.v; render(); },
  'ed-base': el => { const m = el.dataset.m; ui.ed.base = { mode: m, kg: m === 'bar' ? 20 : m === 'platform' ? (ui.ed.base?.mode === 'platform' ? ui.ed.base.kg : 40) : 0 }; render(); },
  'ed-sides': () => { ui.ed.sides = ui.ed.sides === 2 ? 1 : 2; render(); },
  'ed-disc': el => { const v = +el.dataset.v; const ds = ui.ed.discs || []; ui.ed.discs = ds.includes(v) ? ds.filter(x => x !== v) : [...ds, v].sort((a, b) => a - b); render(); },
  'ed-mus': el => { const m = el.dataset.m; const ms = ui.ed.muscles; ui.ed.muscles = ms.includes(m) ? ms.filter(x => x !== m) : [...ms, m]; render(); },
  'ed-sets': el => { ui.ed.sets = Math.max(1, Math.min(10, (ui.ed.sets || 3) + +el.dataset.n)); render(); },
  'ed-cancel': () => { ui.ed = null; if (history.length > 1) history.back(); else go('#/exs'); },
  'ed-save': () => {
    const E = ui.ed; E.name = (E.name || '').trim();
    if (!E.name) { toast('Введите название'); document.querySelector('[data-in="ed-name"]')?.focus(); return; }
    if ((E.type === 'loaded' || E.type === 'plate') && !(E.discs || []).length) { toast('Отметьте хотя бы один диск'); return; }
    const d = parseRoute().q.get('d');
    if (E.id) { const i = db.exercises.findIndex(x => x.id === E.id); db.exercises[i] = E; save(); ui.ed = null; history.length > 1 ? history.back() : go('#/exs'); return; }
    E.id = uid(); db.exercises.push(E); save(); ui.ed = null;
    if (d) { const it = addExercise(d, E.id); location.replace(`#/d/${d}`); setTimeout(() => shSets(d, it.id), 80); } else location.replace('#/exs');
  },
  'ed-del': () => { const E = ui.ed; shConfirm('Удалить упражнение?', `«${esc(E.name)}»`, 'Удалить', () => { db.exercises = db.exercises.filter(x => x.id !== E.id); save(); ui.ed = null; go('#/exs'); }); },
  // прогресс
  'pg-pick': () => shPickProgress(),
  // тело
  'bd-period': el => { ui.bperiod = el.dataset.p; render(); },
  'bd-sel': el => { const g = el.dataset.g; ui.bsel = ui.bsel === g ? null : g; render(); if (ui.bsel) setTimeout(() => document.querySelector('.bm-sel')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 30); },
  'ms-range': el => { ui.mrange = el.dataset.r; render(); },
  'ms-new': () => shMeasure(null),
  'ms-edit': el => shMeasure(el.dataset.id),
  'ms-save': () => {
    const S = shMeasure.S;
    const vals = Object.entries(S.v).filter(([, v]) => v != null);
    if (!vals.length) { toast('Заполните хотя бы одно поле'); return; }
    let m = S.id ? db.measures.find(x => x.id === S.id) : db.measures.find(x => x.date === S.date);
    if (!m) { m = { id: uid(), date: S.date }; db.measures.push(m); }
    m.date = S.date;
    for (const k of Object.keys(S.v)) { if (S.v[k] == null) { if (S.id) delete m[k]; } else m[k] = S.v[k]; }
    save(); closeSheet(render);
  },
  'ms-del': () => { const id = shMeasure.S.id; closeSheet(() => shConfirm('Удалить замер?', '', 'Удалить', () => { db.measures = db.measures.filter(x => x.id !== id); save(); render(); })); },
  // ещё
  'accent': el => { db.settings.accent = el.dataset.id; save(); applyAccent(); render(); },
  'def-sets': el => { db.settings.defaultSets = Math.max(1, Math.min(10, db.settings.defaultSets + +el.dataset.n)); save(); render(); },
  'backup': () => shBackup(),
  'bk-save': () => {
    const blob = new Blob([exportJSON()], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `tyaga-${today()}.json`; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    db.settings.lastBackup = today(); save(); refreshSheet(); render(); toast('Копия сохранена в «Загрузки»');
  },
  'cat-edit': el => shCatEdit(el.dataset.id),
  'ce-color': el => { shCatEdit.S.color = el.dataset.c; refreshSheet(); },
  'ce-save': () => {
    const S = shCatEdit.S; const name = S.name.trim(); if (!name) { toast('Введите название'); return; }
    const c = shCatEdit.id && catById(shCatEdit.id);
    if (c) { c.name = name; c.color = S.color; } else db.categories.push({ id: uid(), name, color: S.color });
    save(); closeSheet(render);
  },
  'ce-del': () => {
    const id = shCatEdit.id;
    closeSheet(() => shConfirm('Удалить категорию?', 'Тренировки останутся, у них просто уберётся эта метка.', 'Удалить', () => {
      db.categories = db.categories.filter(c => c.id !== id);
      for (const w of Object.values(db.workouts)) w.cats = (w.cats || []).filter(c => c !== id);
      if (ui.filter === id) ui.filter = 'all';
      save(); render();
    }));
  },
};
function stBump(el, k) {
  const S = shSets.S; const i = +el.dataset.i; const n = +el.dataset.n;
  const { it } = findItem(S.date, S.itemId); const ex = exById(it.ex);
  const st = step(ex, k);
  let v = S.sets[i][k];
  if (v == null) v = [...S.sets].reverse().find(s => s[k] != null)?.[k] ?? (k === 'reps' ? 10 : n > 0 ? 0 : 0);
  else v = Math.max(0, Math.round((v + n * st) * 100) / 100);
  if (S.same[k]) S.sets.forEach(s => { s[k] = v; }); else S.sets[i][k] = v;
  refreshSheet();
}
function removeItem(date, itemId) {
  const w = db.workouts[date]; if (!w) return;
  const bak = clone(w.blocks);
  for (const b of w.blocks) b.items = b.items.filter(i => i.id !== itemId);
  w.blocks = w.blocks.filter(b => b.items.length);
  save(); render();
  toast('Упражнение убрано', 'Вернуть', () => { workout(date, true).blocks = bak; save(); render(); });
}

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const f = A[el.dataset.act]; if (!f) return;
  if (el.tagName === 'A' && el.dataset.act !== 'sh-link') return;
  f(el, e);
});
document.addEventListener('input', e => {
  const el = e.target; const k = el.dataset?.in; if (!k) return;
  const v = el.value;
  if (k === 'st-kg' || k === 'st-reps') {
    const S = shSets.S; const f = k.slice(3); const i = +el.dataset.i;
    const val = v.trim() === '' ? null : parseFloat(v.replace(',', '.'));
    if (val != null && isNaN(val)) return;
    if (S.same[f]) { S.sets.forEach(s => { s[f] = val; }); SH.panel.querySelectorAll(`[data-in="${k}"]`).forEach(x => { if (x !== el) x.value = val ?? ''; }); }
    else S.sets[i][f] = val;
  }
  if (k === 'ae-q') { shAddEx.S.q = v; document.getElementById('aeList').innerHTML = aeList(); }
  if (k === 'ed-name') ui.ed.name = v;
  if (k === 'ed-basekg') ui.ed.base.kg = parseFloat(v.replace(',', '.')) || 0;
  if (k === 'ce-name') shCatEdit.S.name = v;
  if (k === 'ms-v') { const val = v.trim() === '' ? null : parseFloat(v.replace(',', '.')); if (val == null || !isNaN(val)) shMeasure.S.v[el.dataset.k] = val; }
  if (k === 'ms-date' && v) shMeasure.S.date = v;
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset?.in !== 'bk-file' || !el.files[0]) return;
  const file = el.files[0];
  file.text().then(txt => {
    let obj; try { obj = JSON.parse(txt); } catch { toast('Файл не читается'); return; }
    closeSheet(() => shConfirm('Восстановить копию?', 'Все текущие записи заменятся записями из файла.', 'Восстановить', () => {
      try { replaceAll(obj); applyAccent(); render(); toast('Копия восстановлена'); } catch (err) { toast(err.message); }
    }));
  });
});
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.dataset?.in === 'in-v') A['in-ok']();
  if (e.key === 'Escape' && SH) closeSheet();
});

// ——— запуск ———
render();
// Демо: сразу открыть окно — ?demo&open=sets|add|copy|move|new|repeat|cats|menu|pick|backup|cat
if (DEMO) {
  const o = new URLSearchParams(location.search).get('open');
  const d = curDate() || today();
  const firstItem = () => db.workouts[d]?.blocks[0]?.items[0]?.id;
  const H = {
    sets: () => shSets(d, firstItem()), add: () => shAddEx(d), copy: () => shCal(d, 'copy'), move: () => shCal(d, 'move'), newwk: () => shCal(today(), 'new'),
    repeat: () => shRepeat(d), daycats: () => shDayCats(d), daymenu: () => A['day-menu'](), pick: () => shPickProgress(), measure: () => shMeasure(null), backup: () => shBackup(), catedit: () => shCatEdit('legs'),
  };
  if (o && H[o]) setTimeout(H[o], 100);
}
