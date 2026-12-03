// Картинки прогресса: стопка с пином, гантели, гиря, диски на грифе, ступеньки.
import { TYPES } from './store.js';

export const MON = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
export const MONTH = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
export const MONTH_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
export const num = n => (n == null ? '—' : String(Math.round(n * 100) / 100).replace('.', ','));
const mi = d => +d.slice(5, 7) - 1;

export const stepOf = ex => ex.step || TYPES[ex.type].step;

// Помесячные значения: [{m: 'YYYY-MM', kg}] — последний вес месяца
function months(hist) {
  const map = new Map();
  for (const h of hist) map.set(h.date.slice(0, 7), h.kg);
  return [...map].map(([m, kg]) => ({ m, kg }));
}

// Раскладка веса на одну сторону по дискам зала (сначала крупные)
export function discsFor(perSide, discs) {
  const ds = [...(discs && discs.length ? discs : [25, 20, 15, 10, 5, 2.5, 1.25])].sort((a, b) => b - a);
  const out = []; let rest = Math.round(perSide * 100) / 100;
  for (const d of ds) while (rest >= d - 1e-6) { out.push(d); rest = Math.round((rest - d) * 100) / 100; }
  return out;
}
export const baseKg = ex => (ex.base && ex.base.mode !== 'none' ? +ex.base.kg || 0 : 0);
const sides = ex => ex.sides || 1;

export function nextGoal(ex, cur) {
  if (ex.type === 'loaded') { const d = Math.min(...(ex.discs && ex.discs.length ? ex.discs : [2.5])); return cur + d * sides(ex); }
  if (ex.type === 'plate') { const ds = [...(ex.discs || [5, 10, 15, 20])].sort((a, b) => a - b); return ds.find(d => d > cur) ?? cur + stepOf(ex); }
  return cur + stepOf(ex);
}

export function unitOf(ex) { return ex.type === 'cardio' ? 'мин' : 'кг'; }
export function label(ex, v) {
  if (ex.type === 'cardio') return `${num(v)} мин`;
  if (ex.type === 'body') return v ? `+${num(v)} кг` : 'свой вес';
  return `${num(v)} кг`;
}

export const CAPTION = { stack: 'Рабочий вес', loaded: 'Общий вес', dumbbell: 'Гантели', kettlebell: 'Гиря', plate: 'Вес блина', body: 'Дополнительный вес', cardio: 'Длительность' };
export const HINT = {
  stack: 'Как на тренажёре: яркий пин — ваш вес сейчас, пунктирные — куда вы ставили пин в прошлые месяцы.',
  dumbbell: 'Каждая гантель — новый рабочий вес. Чем тяжелее, тем крупнее.',
  kettlebell: 'Гиря растёт вместе с вами.',
  loaded: '',
  plate: 'Одна ступенька — переход на следующий диск.',
  body: 'Одна ступенька — переход на следующий вес. Подходит для упражнений со своим весом.',
  cardio: 'Одна ступенька — сколько минут вы держите сейчас.',
};

// ——— главная картинка по типу ———
export function visual(ex, hist) {
  const cur = hist[hist.length - 1].kg;
  const goal = nextGoal(ex, cur);
  const ms = months(hist);
  const curM = hist[hist.length - 1].date.slice(0, 7);
  const past = ms.filter(x => x.m < curM).slice(-3);
  switch (ex.type) {
    case 'stack': return stackV(ex, cur, goal, past);
    case 'dumbbell': return seqV(ex, cur, goal, past, dumbbellSvg);
    case 'kettlebell': return seqV(ex, cur, goal, past, kettleSvg);
    case 'loaded': return loadedV(ex, hist, cur, goal, past);
    default: return stepsV(ex, cur, goal, past);
  }
}

function stackV(ex, cur, goal, past) {
  const st = stepOf(ex);
  const lows = [cur, ...past.map(p => p.kg)];
  let hi = goal + 2 * st;
  let lo = Math.max(st, Math.min(...lows) - 4 * st);
  if ((hi - lo) / st + 1 > 14) lo = Math.max(st, hi - 13 * st);
  const pins = new Map(past.filter(p => p.kg !== cur).map(p => [p.kg, MONTH[mi(p.m)]]));
  let rows = '';
  for (let v = lo; v <= hi + 1e-6; v = Math.round((v + st) * 100) / 100) {
    const cls = v === cur ? 'is-cur' : v < cur ? 'is-up' : Math.abs(v - goal) < 1e-6 ? 'is-goal' : 'is-rest';
    let pin = '';
    if (v === cur) pin = `<div class="pv-pin is-now"><b></b><em></em><span>сейчас</span></div>`;
    else if (pins.has(v)) pin = `<div class="pv-pin"><b></b><em></em><span>${pins.get(v)}</span></div>`;
    else if (cls === 'is-goal') pin = `<div class="pv-pin is-goal"><span>цель</span></div>`;
    rows += `<div class="pv-srow"><div class="pv-plate ${cls}"><span>${num(v)}</span><i></i><span>${num(v)}</span></div>${pin}</div>`;
  }
  return `<div class="pv-stack">${rows}</div>`;
}

function dumbbellSvg(t, tone) {
  const w = Math.round(44 + 26 * t);
  return `<svg class="pv-fig ${tone}" width="${w}" height="${Math.round(w * 0.6)}" viewBox="0 0 64 38">
    <rect x="15" y="16" width="34" height="6" rx="3"/>
    <rect x="1.5" y="5" width="8" height="28" rx="3"/><rect x="9.5" y="9" width="6" height="20" rx="2"/>
    <rect x="54.5" y="5" width="8" height="28" rx="3"/><rect x="48.5" y="9" width="6" height="20" rx="2"/></svg>`;
}
function kettleSvg(t, tone) {
  const w = Math.round(36 + 36 * t);
  return `<svg class="pv-fig ${tone}" width="${w}" height="${Math.round(w * 1.07)}" viewBox="0 0 60 64">
    <path class="pv-handle" d="M17 30 C13 6 47 6 43 30" fill="none" stroke-width="7" stroke-linecap="round"/>
    <path d="M30 22 C44 22 54 32 54 44 C54 52 51 58 47 62 L13 62 C9 58 6 52 6 44 C6 32 16 22 30 22 Z"/></svg>`;
}
function seqV(ex, cur, goal, past, fig) {
  const items = [...past.filter(p => p.kg < cur).map(p => ({ v: p.kg, l: MON[mi(p.m)], tone: 'is-old' })), { v: cur, l: 'сейчас', tone: 'is-cur' }, { v: goal, l: 'цель', tone: 'is-goal' }];
  const min = Math.min(...items.map(i => i.v)), max = Math.max(...items.map(i => i.v));
  return `<div class="pv-seq">${items.map(i => `<div class="pv-seqi ${i.tone}">${fig(max > min ? (i.v - min) / (max - min) : 1, i.tone)}<b>${label(ex, i.v)}</b><span>${i.l}</span></div>`).join('')}</div>`;
}

const DH = { 25: 112, 20: 104, 15: 94, 10: 82, 5: 66, 2.5: 52, 1.25: 42 };
const dh = d => DH[d] || 40 + d * 3;
function sleeveSvg(ds, newIdx, w = 300, h = 140, mini = false) {
  const cy = h / 2;
  let x = mini ? 26 : 92;
  let out = `<rect class="pv-bar" x="${mini ? 4 : 18}" y="${cy - (mini ? 2 : 6)}" width="${w - (mini ? 8 : 30)}" height="${mini ? 4 : 12}" rx="${mini ? 2 : 6}"/>`;
  out += `<rect class="pv-collar" x="${x - (mini ? 4 : 12)}" y="${cy - (mini ? 7 : 22)}" width="${mini ? 4 : 12}" height="${mini ? 14 : 44}" rx="${mini ? 1 : 4}"/>`;
  ds.forEach((d, i) => {
    const ph = mini ? dh(d) * 0.3 : dh(d), pw = mini ? 4 : 16;
    out += `<rect class="pv-disc ${i === newIdx ? 'is-new' : ''}" x="${x}" y="${cy - ph / 2}" width="${pw}" height="${ph}" rx="${mini ? 1.5 : 4}"/>`;
    x += pw + (mini ? 1.5 : 4);
  });
  return { svg: `<svg class="pv-sleeve" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${out}</svg>`, endX: x };
}
function loadedV(ex, hist, cur, goal, past) {
  const per = v => Math.max(0, (v - baseKg(ex)) / sides(ex));
  const ds = discsFor(per(cur), ex.discs);
  const prev = hist.length > 1 ? discsFor(per(hist[hist.length - 2].kg), ex.discs) : ds;
  // какой диск новый: первый, которого не было в прошлый раз
  const left = [...prev]; let newIdx = -1;
  ds.forEach((d, i) => { const k = left.indexOf(d); if (k >= 0) left.splice(k, 1); else if (newIdx < 0) newIdx = i; });
  const big = sleeveSvg(ds, newIdx);
  const badge = newIdx >= 0 ? `<div class="pv-newbadge" style="left:${Math.min(220, 92 + newIdx * 20 + 22)}px">+${num(ds[newIdx])} · новый</div>` : '';
  const perTxt = ds.length ? ds.reduce((a, d) => { const k = a.find(x => x.d === d); k ? k.n++ : a.push({ d, n: 1 }); return a; }, []).map(x => x.n > 1 ? `${x.n}×${num(x.d)}` : num(x.d)).join(' + ') + ' кг' : 'без дисков';
  const baseTile = ex.base && ex.base.mode !== 'none' ? `<div class="pv-tile"><span>${ex.base.mode === 'bar' ? 'Гриф' : 'Платформа'}</span><b>${num(ex.base.kg)} кг</b></div>` : '';
  const items = [...past.filter(p => p.kg < cur).map(p => ({ v: p.kg, l: MON[mi(p.m)], tone: 'is-old' })), { v: cur, l: 'сейчас', tone: 'is-cur' }, { v: goal, l: 'цель', tone: 'is-goal' }];
  const mini = items.map(i => `<div class="pv-seqi ${i.tone}">${sleeveSvg(discsFor(per(i.v), ex.discs), -1, 56, 40, true).svg}<b>${num(i.v)} кг</b><span>${i.l}</span></div>`).join('');
  return `<div class="pv-loaded"><div class="pv-sleevebox">${big.svg}${badge}</div>
    <div class="pv-tiles"><div class="pv-tile"><span>${sides(ex) === 2 ? 'На каждую сторону' : 'Диски'}</span><b>${perTxt}</b></div>${baseTile}</div>
    <div class="pv-sub">Как менялись диски</div><div class="pv-seq is-mini">${mini}</div></div>`;
}

function stepsV(ex, cur, goal, past) {
  const items = [...past.filter(p => p.kg < cur).map(p => ({ v: p.kg, l: MON[mi(p.m)], tone: 'is-old' })), { v: cur, l: 'сейчас', tone: 'is-cur' }, { v: goal, l: 'цель', tone: 'is-goal' }];
  const min = Math.min(...items.map(i => i.v)), max = Math.max(...items.map(i => i.v));
  return `<div class="pv-steps">${items.map(i => {
    const h = Math.round(24 + (max > min ? (i.v - min) / (max - min) : 1) * 100);
    return `<div class="pv-stepi ${i.tone}"><div class="pv-stepbar" style="height:${h}px"></div><b>${label(ex, i.v)}</b><span>${i.l}</span></div>`;
  }).join('')}</div>`;
}
