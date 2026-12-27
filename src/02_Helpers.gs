/** 02_Helpers.gs: Дрібні допоміжні функції. */

function colNum_(s) { let n = 0; for (const ch of s) n = n * 26 + ch.charCodeAt(0) - 64; return n; }
function colStr_(n) { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }

/*
 * Роздільник аргументів у формулах. Таблиця з регіоном «Україна» (і більшість європейських) чекає «;» між аргументами
 * і «,» у дробових числах; регіон «США»: «,» і «.». Код пише формули з «,» і перед записом перекладає їх під таблицю.
 * Який роздільник, визначає проба: формула =SUM(1,2) у порожній клітинці дає 3 лише там, де роздільник «,».
 */
let FSEP_ = null;
function fsep_(ss) {
  if (FSEP_) return FSEP_;
  const saved = PropertiesService.getDocumentProperties().getProperty('fsep');
  if (saved === ',' || saved === ';') return (FSEP_ = saved);
  return (FSEP_ = fsepProbe_(ss || SpreadsheetApp.getActive()));
}

function fsepProbe_(ss) {
  const sh = ss.getSheetByName(SETTINGS_SHEET) || ss.getSheets()[0], c = sh.getRange('Z50');
  let sep = ',';
  try { c.setFormula('=SUM(1,2)'); SpreadsheetApp.flush(); sep = Number(c.getValue()) === 3 ? ',' : ';'; }
  catch (e) { sep = ';'; }
  finally { try { c.clearContent(); } catch (e) { /* ignore */ } }
  PropertiesService.getDocumentProperties().setProperty('fsep', sep);
  FSEP_ = sep;
  return sep;
}

/** Формула з «,» → у форматі таблиці: «,» між аргументами → «;», 0.5 → 0,5 (поза текстом у лапках). */
function loc_(formula, sep) {
  if (sep !== ';') return formula;
  let out = '', inStr = false;
  for (let i = 0; i < formula.length; i++) {
    const ch = formula.charAt(i);
    if (ch === '"') inStr = !inStr;
    if (!inStr && ch === ',') { out += ';'; continue; }
    if (!inStr && ch === '.' && /\d/.test(formula.charAt(i - 1)) && /\d/.test(formula.charAt(i + 1))) { out += ','; continue; }
    out += ch;
  }
  return out;
}

/** Масив формул (рядки × колонки) → у форматі таблиці; порожні клітинки лишаються порожніми. */
function locRows_(rows, ss) {
  const sep = fsep_(ss);
  return rows.map(r => r.map(f => (String(f).charAt(0) === '=' ? loc_(String(f), sep) : '')));
}

/** Записати формули (у форматі таблиці). */
function setF_(range, rows) { return range.setFormulas(locRows_(rows, range.getSheet().getParent())); }

/** Формула з {r} → номер рядка. */
function rowF_(f, r) { return f.split('{r}').join(String(r)); }

/**
 * Аркуш має щонайменше rows рядків і cols колонок. Нова вкладка в Таблицях: 1000 × 26 (A…Z); запис за межами
 * падає з помилкою «outside the dimensions of the sheet», тож спершу додаємо рядки й колонки.
 */
function ensureSize_(sh, rows, cols) {
  const r = sh.getMaxRows(), c = sh.getMaxColumns();
  if (rows && r < rows) sh.insertRowsAfter(r, rows - r);
  if (cols && c < cols) sh.insertColumnsAfter(c, cols - c);
  return sh;
}

/** Аркуш: знайти або створити (позиція: в кінці). */
function sheetOf_(ss, name) { return ss.getSheetByName(name) || ss.insertSheet(name); }

function todayKey_(ss) { return Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd'); }
function todayString_() { return todayKey_(SpreadsheetApp.getActive()); }

function round2_(x) { return Math.round(x * 100) / 100; }
function pad2_(n) { return (n < 10 ? '0' : '') + n; }

function addDays_(key, n) {
  const d = new Date(Date.UTC(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, Number(key.slice(8, 10))) + n * 86400000);
  return d.toISOString().slice(0, 10);
}

function dayDiff_(a, b) {
  const t = k => Date.UTC(Number(k.slice(0, 4)), Number(k.slice(5, 7)) - 1, Number(k.slice(8, 10)));
  return Math.round((t(a) - t(b)) / 86400000);
}

function lastDayOf_(ym) { return addDays_(addDays_(ym + '-28', 4).slice(0, 7) + '-01', -1); }
function prevYm_(ym) { return addDays_(ym + '-01', -1).slice(0, 7); }
function dowOf_(k) { return new Date(Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10))).getUTCDay(); }
function dd_(k) { return k.slice(8, 10) + '.' + k.slice(5, 7); }

/** Дата з клітинки → 'yyyy-MM-dd' (рядок як є). */
function dateKey_(v, tz) {
  if (Object.prototype.toString.call(v) === '[object Date]') return Utilities.formatDate(v, tz, 'yyyy-MM-dd');
  return String(v === null || v === undefined ? '' : v);
}

function money0_(v) {
  const n = Math.round(Number(v) || 0), s = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return (n < 0 ? '−' : '') + s + ' ₴';
}

function money_(x) {
  const s = Math.abs(x).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ' ').replace('.', ',');
  return (x < 0 ? '−' : '') + s + ' ₴';
}

const MONTHS_UA = ['січень', 'лютий', 'березень', 'квітень', 'травень', 'червень', 'липень', 'серпень', 'вересень', 'жовтень', 'листопад', 'грудень'];
const WEEKDAYS = ['нд', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
function ymName_(ym) { return MONTHS_UA[Number(ym.slice(5, 7)) - 1] + ' ' + ym.slice(0, 4); }

function esc_(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function link_(url, text) { return '<a href="' + esc_(url) + '" target="_blank">' + esc_(text) + '</a>'; }

function jsonProp_(dp, k) { try { return JSON.parse(dp.getProperty(k) || 'null'); } catch (e) { return null; } }

/** Чиста функція: короткий відбиток рядка (FNV-1a на 32 біти і довжина). Щоб не переписувати те саме: порівнюємо відбиток з минулим разом. */
function hash32_(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36) + '.' + s.length.toString(36);
}

/** Чиста функція: чи те саме значення клітинки (дати за часом; порожнє з порожнім). */
function sameCell_(a, b) {
  if (a === b) return true;
  const e = x => x === '' || x === null || x === undefined;
  if (e(a) || e(b)) return e(a) && e(b);
  if (isDate_(a) || isDate_(b)) return isDate_(a) && isDate_(b) && a.getTime() === b.getTime();
  return false;
}

/** Чиста функція: перший і останній рядок, де нове (next) відрізняється від того, що є (cur). → [a, b] або null (нічого не змінилось: можна не писати) */
function bandOf_(next, cur) {
  let a = -1, b = -1;
  for (let i = 0; i < next.length; i++) {
    const x = next[i], w = cur[i] || [];
    let same = true;
    for (let c = 0; c < x.length && same; c++) same = sameCell_(x[c], w[c]);
    if (!same) { if (a < 0) a = i; b = i; }
  }
  return a < 0 ? null : [a, b];
}

function hasTrigger_(fn) { return ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === fn); }

function removeTriggers_(fn) {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === fn).forEach(t => ScriptApp.deleteTrigger(t));
}

/** «Пульс» розкладу (для самоперевірки): коли востаннє відпрацював і чи без помилки. */
function beat_(name, ok, msg) {
  try {
    PropertiesService.getDocumentProperties().setProperty('hb_' + name,
      JSON.stringify({ t: new Date().toISOString(), ok: !!ok, msg: ok ? '' : String(msg || '').slice(0, 300) }));
  } catch (e) { /* пульс не має ламати основну роботу */ }
}
function readBeat_(name) { return jsonProp_(PropertiesService.getDocumentProperties(), 'hb_' + name); }

/** Повідомлення в маленькому вікні (у тестах: у calls.dialogs). Без інтерфейсу (розклад): у журнал скрипта. */
function show_(title, lines) {
  const body = lines.filter(Boolean).map(l => '<p>' + l + '</p>').join('');
  try {
    const html = HtmlService.createHtmlOutput('<div style="font:14px/1.5 Arial,sans-serif">' + body + '</div>')
      .setWidth(560).setHeight(Math.min(600, 110 + 34 * lines.length));
    SpreadsheetApp.getUi().showModalDialog(html, title);
  } catch (e) {
    Logger.log(title + '\n' + body.replace(/<[^>]+>/g, ' '));
  }
}

/** Значення з аркуша «Головне» за підписом у колонці A (стійко до зсуву рядків). null: немає аркуша чи рядка. */
function mainByLabel_(ss) {
  const s = ss.getSheetByName(MAIN_SHEET);
  if (!s) return () => null;
  const v = s.getRange(1, 1, Math.min(Math.max(s.getLastRow(), 1), 120), 2).getValues();
  return label => {
    const row = v.find(r => String(r[0]) === label);
    return row && row[1] !== '' && row[1] !== null ? row[1] : null;
  };
}

/* ---------- ⏱ секундомір запусків (версія 0.5.22, фаза 0 оптимізації) ---------- */

/*
 * Скільки тривають запуски скрипта (запуск кожні 15 хв, імпорт з банку, ранковий Telegram) і їхні етапи. Лише час: жодних сум і назв.
 * Один запис властивості 'perf' на запуск. perfRun_(вид, fn) навколо запуску, perfLap_(етап) після кожного етапу. Помилка секундоміра
 * роботу не зупиняє. Показує «🩺 Стан таблиці», блок «⏱ Швидкість».
 */
let PERF_ = null;
const PERF_PROP = 'perf', PERF_KINDS = { tick: 'Запуск кожні 15 хв', imp: 'Імпорт з банку', morning: 'Ранковий Telegram' };
const PERF_STAGES = { schema: 'кроки таблиці', mods: 'модулі', sort: 'порядок журналу', month: 'закриття місяця', fop: 'плани ФОП', reg: 'плани', cal: 'календар',
  start: 'чекліст', rct: 'чеки', adv: 'знімок радника', ver: 'перевірка версії', header: 'шапка', charts: 'графіки', shadow: 'копія захисту', jfix: 'формули журналу',
  'reg.prep': 'плани: читання', 'reg.want': 'плани: розрахунок', 'reg.plans': 'плани: запис у журнал', 'reg.pf': '«План і факт»', 'reg.state': '«Стан» правил',
  'reg.bud': 'бюджети тижнями', 'reg.hints': 'підказки й причини', 'reg.goal': 'дата мети', goal: 'дата мети', five: '«П\'ять хвилин»', eve: 'вечірній рядок', bank: 'банк і журнал', 'bank.get': 'банк: виписки й паузи між рахунками', 'bank.in': 'банк: розбір і запис',
  recat: 'чернетки за правилами', tg: 'Telegram', pic: 'графіки в Telegram', log: 'звіт',
  build: 'збирання підсумку', extra: 'тиждень і місяць', rest: 'інше' };
const PERF_QUOTA_MIN = 90;                                            // межа Google для особистого акаунта: 90 хв запусків за розкладом на добу

function perfStart_(kind) { J_SPAN_ = 0; try { const t = Date.now(); PERF_ = { kind: kind, t0: t, last: t, st: {}, rj: [], work: false }; } catch (e) { PERF_ = null; } }   // J_SPAN_: підказка «скільки рядків журналу читати» живе лише в межах запуску
/** Час від попереднього етапу записати на цей етап (кілька разів: додається). */
function perfLap_(name) { if (!PERF_) return; const t = Date.now(); PERF_.st[name] = (PERF_.st[name] || 0) + (t - PERF_.last); PERF_.last = t; }
/** Запуск щось робив (сортував, оновлював плани), а не лише перевірив, що змін немає. */
function perfWork_() { if (PERF_) PERF_.work = true; }
function perfEnd_() {
  const p = PERF_;
  PERF_ = null;
  if (!p) return null;
  try {
    const dp = PropertiesService.getDocumentProperties(), now = Date.now();
    const all = perfAdd_(jsonProp_(dp, PERF_PROP), { kind: p.kind, t: now, ms: now - p.t0, st: p.st, rj: p.rj, rn: p.rn, work: p.work }, todayString_());
    dp.setProperty(PERF_PROP, JSON.stringify(all));
    return all;
  } catch (e) { return null; }
}
/** Запуск з секундоміром; усередині іншого запуску з секундоміром: просто fn(). */
function perfRun_(kind, fn) {
  if (PERF_) return fn();
  perfStart_(kind);
  try { return fn(); } finally { perfEnd_(); }
}

/**
 * Чиста функція: додати запуск до збереженого. all: { v, day, sum, n, y: {day, sum, n, max} | null, k: { вид: { last, work?, max } } } або null;
 * run: { kind, t, ms, st: {етап: мс}, rj: [мс читань журналу], rn: [рядків за кожне читання, версія 0.5.24], work }. Новий день: сьогоднішнє стає «учора».
 * Етапи: 8 найдовших від 50 мс.
 */
function perfAdd_(all, run, day) {
  const a = all && all.v === 1 && all.k ? all : { v: 1, day: day, sum: 0, n: 0, y: null, k: {} };
  if (a.day !== day) {
    a.y = { day: a.day, sum: a.sum, n: a.n, max: Object.keys(a.k).reduce((m, k) => Math.max(m, a.k[k].max ? a.k[k].max.ms : 0), 0) };
    Object.keys(a.k).forEach(k => { delete a.k[k].max; });
    a.day = day; a.sum = 0; a.n = 0;
  }
  const st = {};
  Object.keys(run.st || {}).filter(k => run.st[k] >= 50).sort((x, y) => run.st[y] - run.st[x]).slice(0, 8).forEach(k => { st[k] = run.st[k]; });
  const r = { t: run.t, ms: run.ms, st: st, rj: (run.rj || []).slice(0, 6) }, k = a.k[run.kind] = a.k[run.kind] || {};
  if (run.rn && run.rn.length) r.rn = run.rn.slice(0, 6);
  k.last = r;
  if (run.work) k.work = r;
  if (!k.max || r.ms >= k.max.ms) k.max = r;
  a.sum += run.ms; a.n++;
  return a;
}

/** Чиста функція: рядки блоку «⏱ Швидкість» зі збереженого (hm: мс → 'ГГ:хх' за часом таблиці). */
function perfLines_(all, hm) {
  if (!all || all.v !== 1 || !all.k || !Object.keys(all.k).length) return ['Замірів ще немає: з\'являться після першого запуску за розкладом (до 15 хв).'];
  const sec = ms => (ms / 1000).toFixed(1).replace('.', ',') + ' с';
  const dur = ms => (ms < 60000 ? sec(ms) : Math.floor(ms / 60000) + ' хв ' + pad2_(Math.round((ms % 60000) / 1000)) + ' с');
  const parts = r => { const ks = Object.keys(r.st || {}); return ks.length ? ': ' + ks.map(k => (PERF_STAGES[k] || k) + ' ' + sec(r.st[k])).join(' · ') : ''; };
  const one = r => dur(r.ms) + ' (' + hm(r.t) + parts(r) + ')';
  const out = [];
  Object.keys(PERF_KINDS).forEach(kind => {
    const k = all.k[kind];
    if (!k || !k.last) return;
    const busy = kind === 'tick' && k.work && k.work !== k.last && k.work.t !== k.last.t;
    out.push(PERF_KINDS[kind] + ': останній <b>' + (kind === 'tick' ? dur(k.last.ms) + ' (' + hm(k.last.t) + (busy ? '' : parts(k.last)) + ')' : one(k.last)) + '</b>' +
      (busy ? ' · останній з роботою ' + one(k.work) : '') + (k.max && k.max.t !== k.last.t && !(busy && k.max.t === k.work.t) ? ' · найдовший сьогодні ' + one(k.max) : ''));
  });
  const many = [].concat.apply([], Object.keys(all.k).map(kind => [all.k[kind].work, all.k[kind].max, all.k[kind].last]))
    .filter(r => r && r.rj && r.rj.length >= 2).sort((x, y) => y.t - x.t)[0];
  // версія 0.5.24: скільки рядків журналу забирало кожне читання (зайнята частина із запасом; усі 3000: нижче зайнятих рядків щось є)
  const all3 = J_LAST - J_FIRST + 1, rn = many && many.rn && many.rn.length ? many.rn : null;
  const rows = rn ? ' (рядків за раз: ' + (rn.every(x => x === rn[0]) ? rn[0] : rn.join(' · ')) + ' з ' + all3 + ')' : '';
  if (many) out.push('Читання журналу в одному запуску (' + hm(many.t) + '): ' + many.rj.map(sec).join(' · ') + rows + '. Перше: без записів скрипта перед ним; ' +
    'наступні: після записів, тож разом з перерахунком формул.');
  out.push('Разом сьогодні: ' + dur(all.sum) + ', запусків ' + all.n + (all.y ? ' · учора ' + dur(all.y.sum) + ', запусків ' + all.y.n + ', найдовший ' + dur(all.y.max) : '') +
    '. Межа Google для особистого акаунта: ' + PERF_QUOTA_MIN + ' хв запусків за розкладом на добу, 6 хв на один запуск.');
  return out;
}

/** Рядки «⏱ Швидкість» для «🩺 Стан таблиці». */
function perfStatusLines_(ss) {
  const tz = ss.getSpreadsheetTimeZone();
  return perfLines_(jsonProp_(PropertiesService.getDocumentProperties(), PERF_PROP), t => Utilities.formatDate(new Date(t), tz, 'HH:mm'));
}

