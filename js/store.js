// Данные приложения: всё хранится в самом телефоне (localStorage).
// ?demo — выдуманные данные только в памяти, ничего не сохраняется.
const KEY = 'tyaga-v1';
const Q = new URLSearchParams(location.search);
export const DEMO = Q.has('demo');

export const ACCENTS = [
  { id: 'lime', name: 'Лайм', color: '#c8f55a' },
  { id: 'violet', name: 'Лаванда', color: '#a193ff' },
  { id: 'coral', name: 'Коралл', color: '#ff8a65' },
  { id: 'sky', name: 'Небо', color: '#62cdff' },
  { id: 'pink', name: 'Пион', color: '#ff86be' },
];
export const CAT_COLORS = ['#c8f55a', '#a193ff', '#62cdff', '#ff8a65', '#ff86be', '#ffd166', '#5eead4'];

// Чем выполняется упражнение → как выглядит прогресс
export const TYPES = {
  stack:      { name: 'Тренажёр со стопкой', short: 'Тренажёр', hint: 'пин и плиты', step: 5, steps: [2.5, 5, 7, 10], stepLabel: 'Шаг плит' },
  loaded:     { name: 'Диски на тренажёре', short: 'Диски', hint: 'гриф или платформа', step: 2.5 },
  dumbbell:   { name: 'Гантели', short: 'Гантели', hint: 'пара или одна', step: 1, steps: [0.5, 1, 2, 2.5], stepLabel: 'Шаг гантелей' },
  kettlebell: { name: 'Гиря', short: 'Гиря', hint: 'вес растёт гирями', step: 4, steps: [2, 4, 8], stepLabel: 'Шаг гирь' },
  plate:      { name: 'Диски без грифа', short: 'Блин', hint: 'блин отдельно', step: 5 },
  body:       { name: 'Свой вес', short: 'Свой вес', hint: '+ доп. вес ступеньками', step: 5, steps: [2.5, 5, 10], stepLabel: 'Шаг доп. веса' },
  cardio:     { name: 'Кардио', short: 'Кардио', hint: 'минуты', step: 5 },
};
export const DISCS = [1.25, 2.5, 5, 10, 15, 20, 25];
export const MUSCLES = ['Ягодицы', 'Квадрицепс', 'Бицепс бедра', 'Приводящие', 'Икры', 'Пресс', 'Спина', 'Поясница', 'Грудь', 'Плечи', 'Бицепс', 'Трицепс'];

export const uid = () => Math.random().toString(36).slice(2, 9);

function fresh() {
  return {
    v: 1,
    settings: { accent: 'lime', defaultSets: 3, lastProgress: null },
    categories: [
      { id: 'legs', name: 'Ноги', color: CAT_COLORS[0] },
      { id: 'back', name: 'Спина + руки', color: CAT_COLORS[1] },
      { id: 'full', name: 'Фулл бади', color: CAT_COLORS[2] },
      { id: 'cardio', name: 'Кардио', color: CAT_COLORS[3] },
    ],
    exercises: [],
    workouts: {},
    measures: [],
  };
}

// Замеры: вес и обхваты (см)
export const PARAMS = [['waist', 'Талия'], ['hips', 'Бёдра'], ['glutes', 'Ягодицы'], ['chest', 'Грудь'], ['thigh', 'Бедро'], ['arm', 'Плечо']];

export let db = null;

export function load() {
  if (DEMO) { db = makeDemo(); return db; }
  try { db = JSON.parse(localStorage.getItem(KEY)); } catch { db = null; }
  if (!db || !db.v) db = fresh();
  if (!db.measures) db.measures = [];
  return db;
}

export function save() {
  // пустые дни не храним
  for (const [d, w] of Object.entries(db.workouts)) {
    if (!w.blocks.length && !w.title && !(w.cats || []).length) delete db.workouts[d];
  }
  if (DEMO) return;
  try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { alert('Не получилось сохранить: ' + e.message); }
}

export function replaceAll(obj) {
  if (!obj || !obj.v || !obj.workouts || !obj.exercises) throw new Error('Это не файл «Тяги»');
  if (!obj.measures) obj.measures = [];
  db = obj; save();
}
export function exportJSON() { return JSON.stringify(db, null, 1); }

// ——— даты ———
export const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const today = () => iso(new Date());
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
export const weekStart = s => { const d = parse(s); const wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd); return iso(d); };

// ——— выборки ———
export const exById = id => db.exercises.find(e => e.id === id);
export const catById = id => db.categories.find(c => c.id === id);
export function workout(date, create = false) {
  let w = db.workouts[date];
  if (!w && create) w = db.workouts[date] = { title: '', cats: [], blocks: [] };
  return w;
}
export function hasItems(w) { return w && w.blocks.some(b => b.items.length); }

// Рабочий вес за тренировку = наибольший вес среди подходов
export const topKg = item => { const k = item.sets.map(s => s.kg).filter(v => v != null); return k.length ? Math.max(...k) : null; };

// История упражнения: [{date, kg, sets}] по возрастанию даты (только прошедшие и сегодня)
export function history(exId, until = today()) {
  const out = [];
  for (const d of Object.keys(db.workouts).sort()) {
    if (d > until) continue;
    for (const b of db.workouts[d].blocks) for (const it of b.items) {
      if (it.ex !== exId) continue;
      const kg = topKg(it);
      if (kg == null && !it.sets.some(s => s.reps != null)) continue;
      out.push({ date: d, kg: kg ?? 0, sets: it.sets });
    }
  }
  return out;
}
export function lastItem(exId, before) {
  const dates = Object.keys(db.workouts).filter(d => d < before).sort().reverse();
  for (const d of dates) for (const b of db.workouts[d].blocks) for (const it of b.items) if (it.ex === exId && it.sets.some(s => s.kg != null || s.reps != null)) return { date: d, item: it };
  return null;
}
export function bestBefore(exId, date) {
  let best = null;
  for (const [d, w] of Object.entries(db.workouts)) {
    if (d >= date) continue;
    for (const b of w.blocks) for (const it of b.items) if (it.ex === exId) { const k = topKg(it); if (k != null && (best == null || k > best)) best = k; }
  }
  return best;
}

// ——— демо-данные ———
function makeDemo() {
  const s = fresh();
  s.settings.accent = Q.get('accent') || 'lime';
  const E = (id, name, type, muscles, extra = {}) => s.exercises.push({ id, name, type, muscles, sets: 3, ...extra });
  E('legpress', 'Жим ногами', 'stack', ['Квадрицепс', 'Ягодицы'], { step: 5 });
  E('legext', 'Разгибание ног', 'stack', ['Квадрицепс'], { step: 5 });
  E('bridge', 'Ягодичный мост', 'loaded', ['Ягодицы'], { base: { mode: 'bar', kg: 20 }, sides: 2, discs: [2.5, 5, 10, 15, 20] });
  E('abduct', 'Отведение бедра', 'stack', ['Ягодицы'], { step: 5 });
  E('legcurl', 'Сгибание ног лёжа', 'stack', ['Бицепс бедра'], { step: 5 });
  E('lunges', 'Выпады с гантелями', 'dumbbell', ['Ягодицы', 'Квадрицепс'], { step: 1 });
  E('wallsit', 'Присед у стены на одной ноге', 'kettlebell', ['Квадрицепс', 'Ягодицы'], { step: 4 });
  E('hyper', 'Гиперэкстензия', 'plate', ['Поясница', 'Ягодицы'], { discs: [5, 10, 15, 20] });
  E('pulldown', 'Тяга верхнего блока', 'stack', ['Спина', 'Бицепс'], { step: 5 });
  E('row', 'Тяга гантели в наклоне', 'dumbbell', ['Спина'], { step: 1 });
  E('curl', 'Сгибания на бицепс', 'dumbbell', ['Бицепс'], { step: 1 });
  E('triceps', 'Разгибания на трицепс', 'stack', ['Трицепс'], { step: 2.5 });
  E('pullup', 'Подтягивания в гравитроне', 'body', ['Спина', 'Бицепс'], { step: 5 });
  E('treadmill', 'Беговая дорожка', 'cardio', []);

  const t = today();
  const start = addDays(weekStart(t), -13 * 7);
  const it = (ex, kgs, reps) => ({ id: uid(), ex, sets: kgs.map((k, i) => ({ kg: k, reps: Array.isArray(reps) ? reps[i] : reps })) });
  const grow = (base, step, w, every) => base + step * Math.floor(w / every);
  for (let w = 0; w <= 14; w++) {
    const mon = addDays(start, w * 7);
    // вторник — ноги
    const tue = addDays(mon, 1);
    const lp = grow(60, 5, w, 3);
    s.workouts[tue] = { title: 'Ноги + ягодицы', cats: ['legs'], blocks: [
      { id: uid(), items: [it('legpress', [lp - 10, lp - 5, lp], [12, 12, 10]), it('legext', [30, 30, 30], 15)] },
      { id: uid(), items: [it('bridge', [grow(30, 5, w, 3), grow(30, 5, w, 3), grow(30, 5, w, 3)], 12), it('abduct', [45, 45, 45], [15, 15, 12])] },
      { id: uid(), items: [it('legcurl', [25, 30, 30], [12, 10, 8]), it('lunges', Array(3).fill(Math.min(9, grow(4, 1, w, 3))), [10, 10, 8])] },
      { id: uid(), items: [it('wallsit', Array(3).fill(Math.min(20, grow(8, 4, w, 4))), 10)] },
      { id: uid(), items: [it('hyper', Array(3).fill(Math.min(15, grow(0, 5, w, 4))), 15)] },
    ] };
    // четверг — спина + руки
    const thu = addDays(mon, 3);
    s.workouts[thu] = { title: 'Спина + руки', cats: ['back'], blocks: [
      { id: uid(), items: [it('pulldown', [35, 40, grow(40, 5, w, 4)], [12, 10, 10]), it('row', Array(3).fill(grow(6, 1, w, 4)), 12)] },
      { id: uid(), items: [it('curl', Array(3).fill(grow(4, 1, w, 5)), [12, 10, 10]), it('triceps', [20, 20, 22.5], 12)] },
      { id: uid(), items: [it('pullup', [0, 0, 0], [8, 8, 6])] },
    ] };
    // суббота — кардио (через неделю)
    if (w % 2 === 0) s.workouts[addDays(mon, 5)] = { title: 'Кардио — дорожка', cats: ['cardio'], blocks: [{ id: uid(), items: [{ id: uid(), ex: 'treadmill', sets: [{ kg: 35, reps: null }] }] }] };
  }
  // убрать всё, что позже «сегодня + 4 дня», и сделать сегодняшнюю тренировку ногами
  for (const d of Object.keys(s.workouts)) if (d > addDays(t, 4)) delete s.workouts[d];
  const lastLegs = Object.keys(s.workouts).filter(d => d < t && s.workouts[d].cats[0] === 'legs').sort().pop();
  if (!s.workouts[t] && lastLegs) {
    const src = JSON.parse(JSON.stringify(s.workouts[lastLegs]));
    src.blocks.forEach(b => { b.id = uid(); b.items.forEach(i => { i.id = uid(); }); });
    const lp = src.blocks[0].items[0]; lp.sets[2].kg += 5;
    s.workouts[t] = src;
  }
  // замеры: вес раз в две недели, обхваты раз в месяц
  const W = [60.2, 60.0, 59.9, 59.6, 59.7, 59.3, 59.0, 58.9, 58.6, 58.4];
  W.forEach((w, i) => {
    const d = addDays(t, -(W.length - 1 - i) * 10 - 2);
    const m = { id: uid(), date: d, weight: w };
    if (i % 3 === 0 || i === W.length - 1) Object.assign(m, { waist: 68 - Math.floor(i / 4), hips: 95 + Math.floor(i / 9), glutes: 96 + Math.floor(i / 4), chest: 88, thigh: 55 + Math.floor(i / 9), arm: 27 });
    s.measures.push(m);
  });
  return s;
}
