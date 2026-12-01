// «На картці» як у банку (версія 0.5.19, крок 44): L сумою банку для рядків з банку, повернення «в обробці» в одному імпорті з покупкою,
// ваш рядок разом із комісією, «Місяці» «На картці на кінець місяця», пропущені повернення з журналу «Банк». Дані вигадані.
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock');
const K = (c, s) => vm.runInContext(s, c);
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const TZ = 'Europe/Kiev', OWN = 'Переказ між своїми рахунками', LIM = '🎯 На погашення ліміту', ACC = 'Mono Чорна *4321';
const SKIP = 'пропущено: скасування ще не списаної оплати (у залишку банку його немає)';

function setup(opts) {
  const env = makeEnv(opts || {});
  env.ss.insertSheet('Аркуш1');
  env.ctx.setupTemplate();
  return env;
}

/**
 * Обчислює формулу рядка на значеннях клітинок цього рядка (cells: { колонка: значення }). Лише те, що є в L журналу:
 * IF, AND, OR, NOT, N, порівняння, "рядки", числа. Порожня клітинка: "". Так перевіряємо саму формулу, а не лише її текст.
 */
function calc(f, cells) {
  const src = String(f).replace(/^=/, ''), toks = [], re = /\s*(?:"((?:[^"]|"")*)"|(\d+(?:\.\d+)?)|([A-Z]+)\d+|([A-Z]+)(?=\()|(<>|<=|>=|[=<>(),]))/y;
  while (re.lastIndex < src.length) {
    const at = re.lastIndex, m = re.exec(src);
    if (!m) throw new Error('не розібрав: ' + src.slice(at, at + 30));
    toks.push(m[1] !== undefined ? ['s', m[1].replace(/""/g, '"')] : m[2] !== undefined ? ['n', Number(m[2])] : m[3] ? ['c', m[3]] : m[4] ? ['f', m[4]] : ['o', m[5]]);
  }
  let i = 0;
  const truthy = x => x === true || (typeof x === 'number' && x !== 0);
  const eq = (a, b) => typeof a === typeof b && (typeof a === 'string' ? a.toLowerCase() === b.toLowerCase() : a === b);
  const prim = () => {
    const [k, v] = toks[i++];
    if (k === 's' || k === 'n') return v;
    if (k === 'c') return cells[v] === undefined || cells[v] === null ? '' : cells[v];
    if (k === 'o' && v === '(') { const x = expr(); i++; return x; }
    if (k !== 'f') throw new Error('несподіване ' + v);
    i++;
    const a = [];
    if (toks[i][1] !== ')') { a.push(expr()); while (toks[i][1] === ',') { i++; a.push(expr()); } }
    i++;
    if (v === 'IF') return truthy(a[0]) ? a[1] : a.length > 2 ? a[2] : false;
    if (v === 'AND') return a.every(truthy);
    if (v === 'OR') return a.some(truthy);
    if (v === 'NOT') return !truthy(a[0]);
    if (v === 'N') return typeof a[0] === 'number' ? a[0] : 0;
    throw new Error('функція ' + v);
  };
  const expr = () => {
    let a = prim();
    while (i < toks.length && toks[i][0] === 'o' && ['=', '<>', '<', '>', '<=', '>='].indexOf(toks[i][1]) >= 0) {
      const op = toks[i++][1], b = prim();
      a = op === '=' ? eq(a, b) : op === '<>' ? !eq(a, b) : op === '<' ? a < b : op === '>' ? a > b : op === '<=' ? a <= b : a >= b;
    }
    return a;
  };
  const out = expr();
  if (i !== toks.length) throw new Error('зайве в кінці формули');
  return out;
}

t('L (залишок картки): рядок з банку сумою банку, якого б типу не був («Резерв», один переказ на два плани, надходження з категорією витрат); інший рахунок 0; ваш рядок як раніше', () => {
  const env = setup(), c = env.ctx, L = c.rowF_(K(c, 'journalFormulas_()').L, 5);
  const row = o => calc(L, Object.assign({ B: '', C: '', Y: '', AA: '', AG: 'основна картка', AH: '' }, o));
  assert.strictEqual(calc('=IF(AND(1,"a"="A"),N(B5),0)', { B: 7 }), 7, 'обчислювач');
  // банка «На %» з типом «Резерв»: гроші пішли з картки (раніше 0)
  assert.strictEqual(row({ B: 1100, C: LIM, Y: 'x1', AA: -1100, AH: 0 }), -1100);
  // один переказ 2 000 на два плани: перший рядок 1 200 з сумою банку 2 000, другий «#2» 800 («Резерв») з сумою банку 0
  assert.strictEqual(row({ B: 1200, C: 'Заплати собі', Y: 'x2', AA: -2000, AH: -1200 }) + row({ B: 800, C: LIM, Y: 'x2#2', AA: 0, AH: 0 }), -2000);
  // повернення мінусом у категорії покупки; надходження з правила з категорією витрат: картка в плюс
  assert.strictEqual(row({ B: -430, C: 'Дім і побут', Y: 'x3', AA: 430, AH: 430 }), 430);
  assert.strictEqual(row({ B: 500, C: 'Заплати собі', Y: 'x4', AA: 500, AH: -500 }), 500);
  // чернетка з банку й переказ між своїми з банку: як і раніше
  assert.strictEqual(row({ B: 900, C: '', Y: 'x5', AA: -900, AH: -900 }), -900);
  assert.strictEqual(row({ B: 3000, C: OWN, Y: 'x6', AA: 3000, AH: 0 }), 3000);
  // інший рахунок: не в залишку основної картки
  assert.strictEqual(row({ B: 100, C: 'Продукти', Y: 'x7', AA: -100, AG: 'інша картка', AH: -100 }), 0);
  assert.strictEqual(row({ B: 3000, C: OWN, Y: 'x8', AA: -3000, AG: 'інша картка', AH: 0 }), 0);
  // ваш рядок без банку: як і раніше («Резерв»: 0); порожній рядок і номер банку без суми B: порожньо
  assert.strictEqual(row({ B: 200, C: 'Продукти', AH: -200 }), -200);
  assert.strictEqual(row({ B: 1150, C: LIM, AH: 0 }), 0);
  assert.strictEqual(row({}), '');
  assert.strictEqual(row({ Y: 'x9', AA: -50 }), '');
  // позначка для грейсу (крок 42) лишилась: перекидання розпізнаються й далі
  assert.strictEqual(c.graceReady_(env.ss), true);
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 42).done(env.ss), true);
});

/* ---------- повернення «в обробці» разом з покупкою ---------- */

const sec = (k, hh) => Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10), hh || 10) / 1000;
const keyOf = it => new Date(it.time * 1000).toISOString().slice(0, 10);
function ctxOf(env, items, journal, extra) {
  const c = env.ctx;
  return Object.assign({ items: items, journal: journal, logged: new Set(), rules: c.readRules_(env.ss), dateOf: keyOf, timeOf: () => '',
    acc: { name: ACC, kind: 'основна картка', who: '' }, types: c.catTypes_(env.ss), autoFact: true }, extra || {});
}
const op = (id, k, amt, o) => Object.assign({ id: id, time: sec(k), amount: Math.round(amt * 100), description: 'TECHNOMIX', mcc: 5732, comment: '' }, o || {});
const cancel = (id, k, amt, o) => op(id, k, amt, Object.assign({ description: 'Скасування. TECHNOMIX', hold: true, time: sec(k, 12) }, o || {}));

t('↩ «Скасування … в обробці» тим самим імпортом, що й покупка (імпорт історії): повернення в категорії покупки, не пропуск; частинами теж; покупка ще «в обробці»: пропуск, як і раніше', () => {
  const env = setup(), c = env.ctx;
  const exp = c.expandOps_([op('b1', '2026-09-21', -1500), cancel('r1', '2026-09-26', 1500)], 'так');
  assert.strictEqual(exp.skipped.length, 1, 'скасування «в обробці» окремо, як в імпорті');
  let p = c.planImport_(ctxOf(env, exp.ops, [], { pending: exp.skipped }));
  assert.strictEqual(p.stats.skipped, 0);
  const buy = p.drafts.find(d => d.bank[0] === 'b1'), back = p.drafts.find(d => d.bank[0] === 'r1');
  assert.strictEqual(JSON.stringify([buy.b, buy.c]), JSON.stringify([1500, 'Техніка']));
  assert.strictEqual(JSON.stringify([back.b, back.c, back.e]), JSON.stringify([-1500, 'Техніка', '✅ факт']));
  assert.ok(/^↩ повернення за покупку 21\.09 · Скасування\. TECHNOMIX · ⏳ в обробці$/.test(back.d), back.d);
  assert.strictEqual(p.stats.refunds, 1);
  // частинами (1 000 і 500) за одну покупку того ж імпорту
  const two = c.expandOps_([op('b2', '2026-09-21', -1500), cancel('r2', '2026-09-26', 1000), cancel('r3', '2026-09-27', 500)], 'так');
  p = c.planImport_(ctxOf(env, two.ops, [], { pending: two.skipped }));
  assert.strictEqual(p.stats.skipped, 0);
  assert.strictEqual(JSON.stringify(p.drafts.filter(d => d.b < 0).map(d => [d.b, d.c, d.d.slice(0, 29)])),
    JSON.stringify([[-1000, 'Техніка', '↩ повернення за покупку 21.09'], [-500, 'Техніка', '↩ повернення за покупку 21.09']]));
  // покупка в тому ж імпорті ще «в обробці» (банк скасовує несписану оплату): пропуск
  const held = c.expandOps_([op('b4', '2026-11-24', -1500, { hold: true }), cancel('r4', '2026-11-25', 1500)], 'так');
  p = c.planImport_(ctxOf(env, held.ops, [], { pending: held.skipped }));
  assert.strictEqual(p.stats.skipped, 1); assert.ok(!p.drafts.some(d => d.bank[0] === 'r4'));
  assert.strictEqual(p.log.find(l => l[0] === 'skip:r4')[8], SKIP);
  // переказ людині, а не покупка: скасування переказу не «повернення за покупку»
  const tr = c.expandOps_([op('b5', '2026-11-20', -1500, { description: 'Переказ на картку', mcc: 4829 }), cancel('r5', '2026-11-21', 1500, { description: 'Скасування. Переказ на картку', mcc: 4829 })], 'так');
  p = c.planImport_(ctxOf(env, tr.ops, [], { pending: tr.skipped }));
  assert.strictEqual(p.stats.skipped, 1);
});

t('↩ «Скасування … в обробці» за покупкою без категорії (чернетка в журналі): повернення є, оберіть категорію (раніше пропуск, і гроші губились)', () => {
  const env = setup(), c = env.ctx, odd = { mcc: 7999 };                 // MCC без стартового правила
  const j = [{ row: 60, key: '2026-11-20', b: 800, c: '', d: 'TECHNOMIX', e: '🏦 чернетка', bank: ['b6', 'TECHNOMIX', -800, 7999, '', ''], acct: '', blank: false, l: '' }];
  let p = c.planImport_(ctxOf(env, [], j, { pending: [cancel('r6', '2026-11-24', 800, odd)] }));
  assert.strictEqual(p.stats.skipped, 0);
  assert.strictEqual(JSON.stringify([p.drafts[0].b, p.drafts[0].c, p.drafts[0].e]), JSON.stringify([-800, '', '🏦 чернетка']));
  assert.ok(/^↩ повернення: оберіть категорію покупки · Скасування\. TECHNOMIX · ⏳ в обробці$/.test(p.drafts[0].d), p.drafts[0].d);
  // та сама покупка «в обробці»: пропуск
  j[0].d = 'TECHNOMIX · ⏳ в обробці';
  p = c.planImport_(ctxOf(env, [], j, { pending: [cancel('r6', '2026-11-24', 800, odd)] }));
  assert.strictEqual(p.stats.skipped, 1); assert.strictEqual(p.drafts.length, 0);
});

t('↩ повернення частинами (квиток і збір окремо): кожне за ту покупку, з якої разом повернули; не за найновішу іншу того ж магазину', () => {
  const env = setup(), c = env.ctx;
  const p0 = (row, k, amt) => ({ row: row, key: k, b: amt, c: 'Техніка', d: 'TECHNOMIX', e: '✅ факт', bank: ['p' + row, 'TECHNOMIX', -amt, 5732, '', ''], acct: '', blank: false, l: '' });
  const j = [p0(50, '2026-09-10', 900), p0(51, '2026-09-17', 600), p0(52, '2026-09-17', 260), p0(53, '2026-09-19', 400)];
  const back = (id, k, amt, hh) => op(id, k, amt, { description: 'Скасування. TECHNOMIX', time: sec(k, hh) });
  const p = c.planImport_(ctxOf(env, [back('q1', '2026-09-12', 400, 9), back('q2', '2026-09-12', 50, 10), back('q3', '2026-09-13', 400, 9), back('q4', '2026-09-13', 50, 10),
    back('q5', '2026-09-20', 210, 9), back('q6', '2026-09-20', 50, 10)], j));
  assert.strictEqual(JSON.stringify(p.drafts.map(d => [d.bank[0], d.b, d.d.slice(0, 29)])), JSON.stringify([
    ['q1', -400, '↩ повернення за покупку 10.09'], ['q2', -50, '↩ повернення за покупку 10.09'], ['q3', -400, '↩ повернення за покупку 10.09'],
    ['q4', -50, '↩ повернення за покупку 10.09'], ['q5', -210, '↩ повернення за покупку 17.09'], ['q6', -50, '↩ повернення за покупку 17.09']]));
});

function monoSetup() {
  const state = { items: [], accounts: [{ id: 'acc1', currencyCode: 980, type: 'black', creditLimit: 0, balance: 400000, iban: 'UA00TEST', maskedPan: ['000000******4321'] }] };
  const env = setup({ mono: (url) => {
    if (/client-info$/.test(url)) return { code: 200, body: { name: 'Тест', accounts: state.accounts } };
    if (/\/personal\/statement\//.test(url)) return { code: 200, body: state.items };
    return { code: 404, body: 'no' };
  }, promptText: 'uTestToken' + 'x'.repeat(30) });
  env.state = state;
  return env;
}
const today = env => env.Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
const at = (env, k, hhmm) => Math.floor(env.Utilities.parseDate(k + ' ' + hhmm + ':00', TZ, 'yyyy-MM-dd HH:mm:ss').getTime() / 1000);

t('Mono: перший імпорт приносить і покупку, і її «Скасування … в обробці»: у журналі покупка й повернення, нічого не пропущено; вдруге без дублів', () => {
  const env = monoSetup(), c = env.ctx, k0 = c.addDays_(today(env), -2), k1 = today(env);
  env.state.items = [{ id: 'm1', time: at(env, k0, '10:00'), description: 'TECHNOMIX', mcc: 5732, amount: -150000, balance: 250000 },
    { id: 'm2', time: at(env, k1, '09:00'), description: 'Скасування. TECHNOMIX', mcc: 5732, amount: 150000, hold: true, balance: 400000 }];
  c.connectMono();
  const r = c.importBank_(env.ss);
  assert.strictEqual(r.skipped, 0); assert.strictEqual(r.refunds, 1);
  const rows = () => c.readJournal_(env.ss).filter(o => !o.blank);
  const back = rows().find(o => o.bank[0] === 'm2');
  assert.ok(back, JSON.stringify(rows().map(o => [o.b, o.c, o.d])));
  assert.strictEqual(JSON.stringify([back.b, back.c, back.e, back.bank[2]]), JSON.stringify([-1500, 'Техніка', '✅ факт', 1500]));
  assert.ok(back.d.indexOf('↩ повернення за покупку ' + k0.slice(8, 10) + '.' + k0.slice(5, 7)) === 0, back.d);
  const n0 = rows().length;
  c.importBank_(env.ss);
  assert.strictEqual(rows().length, n0, 'вдруге без дублів');
});

/* ---------- ваш рядок разом із комісією ---------- */

t('ваш рядок разом із комісією (1 030 = 1 000 + 30): сума банку в ньому з комісією (окремого рядка комісії немає), тож залишок картки сходиться; наступний імпорт без «⚠️ сума в банку»', () => {
  const env = setup(), c = env.ctx;
  const exp = c.expandOps_([{ id: 'f1', time: sec('2026-11-20'), description: 'Переказ на картку', mcc: 4829, amount: -103000, commissionRate: 3000, comment: '' }], 'так');
  assert.strictEqual(JSON.stringify(exp.ops.map(x => [x.id, x.amount])), JSON.stringify([['f1', -100000], ['f1#fee', -3000]]));
  const mine = { row: 70, key: '2026-11-20', b: 1030, c: 'Подарунки', d: 'Олені на день народження', e: '✅ факт', bank: ['', '', '', '', '', ''], acct: '', blank: false, l: '' };
  let p = c.planImport_(ctxOf(env, exp.ops, [mine], { balShift: 0 }));
  assert.strictEqual(p.drafts.length, 0, 'ні дубля, ні окремої комісії');
  assert.strictEqual(p.marks.length, 1); assert.strictEqual(p.marks[0].row, 70);
  assert.strictEqual(p.marks[0].bank[2], -1030, 'сума банку з комісією: L = −1 030, як пішло з картки');
  assert.ok(p.log.some(l => l[0] === 'f1#fee' && l[8] === 'комісія вже у вашому рядку'));
  // наступний імпорт: рядок уже з номером банку; без попередження й без змін
  const marked = Object.assign({}, mine, { bank: p.marks[0].bank });
  p = c.planImport_(ctxOf(env, exp.ops, [marked], { balShift: 0, logged: new Set(['f1', 'f1#fee']) }));
  assert.strictEqual(p.stats.changed, 0); assert.ok(!p.log.some(l => /⚠️/.test(l[8])), JSON.stringify(p.log));
  assert.strictEqual(p.updates.length, 0); assert.strictEqual(p.drafts.length, 0);
  // позначений до 0.5.19 (сума банку ще без комісії): уточнюється, без попередження
  const old = Object.assign({}, mine, { bank: ['f1', 'Переказ на картку', -1000, 4829, '', ''] });
  p = c.planImport_(ctxOf(env, exp.ops, [old], { balShift: 0, logged: new Set(['f1', 'f1#fee']) }));
  assert.strictEqual(p.stats.changed, 0); assert.strictEqual(p.updates.length, 1); assert.strictEqual(p.updates[0].bank[2], -1030);
  // без вашого рядка: як і раніше, операція й комісія окремими рядками (−1 000 і −30)
  p = c.planImport_(ctxOf(env, exp.ops, [], { balShift: 0 }));
  assert.strictEqual(JSON.stringify(p.drafts.map(d => [d.b, d.bank[2]])), JSON.stringify([[1000, -1000], [30, -30]]));
  // уже записані окремими рядками: ваша правка суми в рядку операції не робить її «разом із комісією»
  const sep = [{ row: 80, key: '2026-11-20', b: 1030, c: 'Подарунки', d: '', e: '✅ факт', bank: ['f1', 'Переказ на картку', -1000, 4829, '', ''], acct: '', blank: false, l: '' },
    { row: 81, key: '2026-11-20', b: 30, c: 'Комісії й відсотки банку', d: '', e: '✅ факт', bank: ['f1#fee', 'Комісія · Переказ на картку', -30, 4829, '', ''], acct: '', blank: false, l: '' }];
  p = c.planImport_(ctxOf(env, exp.ops, sep, { balShift: 0, logged: new Set(['f1', 'f1#fee']) }));
  assert.strictEqual(p.stats.changed, 1, '«⚠️ сума в банку … перевірте», як і раніше');
  assert.ok(!p.updates.some(u => u.bank[2] === -1030));
});

/* ---------- крок 44 ---------- */

const D = (env, k) => env.Utilities.parseDate(k, TZ, 'yyyy-MM-dd');
function jrow(env, r, k, b, cat, d, bank, ts) {
  const j = env.ss.getSheetByName('Журнал');
  j.getRange('A' + r + ':E' + r).setValues([[D(env, k), b, cat, d, '✅ факт']]);
  j.getRange('Y' + r + ':AF' + r).setValues([bank.concat([ts || Date.now(), ACC])]);
}
const logRow = (env, id, k, amt, desc, mcc, what, row) => [new Date(Date.UTC(2026, 10, 29, 17, 11)), id, D(env, k), amt, desc, mcc, '', 0, amt > 0 ? 'так' : '', what, row || '', ACC];

t('крок 44 у старій таблиці: L у всіх рядках, «Місяці» «На картці на кінець місяця» нинішньою формулою, пропущені повернення дописано за журналом «Банк» (без дублів); вдруге нічого', () => {
  const env = setup(), c = env.ctx, ss = env.ss, j = ss.getSheetByName('Журнал'), bank = ss.getSheetByName('Банк');
  c.accEnsure_(ss, { key: 'mono:test', name: ACC, bank: 'Mono' });
  // журнал: дві покупки й одне повернення, яке наступний імпорт таки взяв
  jrow(env, 5, '2026-09-21', 1500, 'Техніка', 'TECHNOMIX', ['b1', 'TECHNOMIX', -1500, 5732, '21.09.2026 10:00', '']);
  jrow(env, 6, '2026-11-21', 430, 'Дім і побут', 'MEBLIMAX', ['b2', 'MEBLIMAX', -430, 5712, '21.11.2026 18:00', '']);
  jrow(env, 7, '2026-11-27', -430, 'Дім і побут', '↩ повернення за покупку 21.11 · Скасування. MEBLIMAX · ⏳ в обробці', ['r2', 'Скасування. MEBLIMAX', 430, 5712, '27.11.2026 01:24', '']);
  // журнал «Банк»: три пропущені скасування: за TECHNOMIX (покупка є), за MEBLIMAX (уже в журналі), за кав'ярню (покупки немає)
  const log = [logRow(env, 'b1', '2026-09-21', -1500, 'TECHNOMIX', 5732, '✅ факт → Техніка', 5),
    logRow(env, 'skip:r1', '2026-09-26', 1500, 'Скасування. TECHNOMIX', 5732, SKIP),
    logRow(env, 'skip:r2', '2026-11-27', 430, 'Скасування. MEBLIMAX', 5712, SKIP),
    logRow(env, 'skip:r3', '2026-10-03', 90, 'Скасування. KAVA TEST', 5814, SKIP),
    logRow(env, 'r2', '2026-11-27', 430, 'Скасування. MEBLIMAX', 5712, '✅ факт ↩ повернення → Дім і побут, мінусом (за покупку 21.11)', 7)];
  c.ensureSize_(bank, 5 + log.length, 12).getRange(5, 1, log.length, 12).setValues(log);
  // стара таблиця: L до версії 44, рядок картки «Місяців» від нуля
  const fs = K(c, 'journalFormulas_()'), oldL = '=IF(AND(C{r}="' + OWN + '",Y{r}<>""),IF(OR(AG{r}="основна картка",AG{r}=""),N(AA{r}),0),IF(AH{r}="","",IF(OR(AG{r}="основна картка",AG{r}=""),AH{r},0)))';
  [5, 6, 7, 3004].forEach(r => j.getRange(r, 12).setFormula(c.rowF_(oldL, r)));
  const m = ss.getSheetByName('Місяці'), mr = c.monthsSummaryRow_('На картці на кінець місяця'), fact = k => c.mCols_(k).fact;
  assert.strictEqual(String(m.getRange(mr, 1).getValue()), 'На картці на кінець місяця');
  for (let k = 1; k <= 12; k++) m.getRange(mr, fact(k)).setFormula("=SUMIFS('Журнал'!$L$5:$L$3004,'Журнал'!$A$5:$A$3004,\"<=\"&EOMONTH(" + c.colStr_(fact(k)) + '$5,0))');
  const debt = m.getRange(mr + 1, fact(1)).getFormula();
  ss.getSheetByName('Історія місяців').getRange('A4:A5').setValues([['2026-08'], ['2026-09']]);
  ss.getSheetByName('Залишки банку').getRange('A5:B5').setValues([[D(env, '2026-11-24'), -12000]]);
  env.docProps.setProperty('schema_v', '43');
  env.docProps.deleteProperty('refund_fix');
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 44).done(ss), false);
  assert.strictEqual(c.schemaTick_(ss), true);
  assert.strictEqual(env.docProps.getProperty('schema_v'), '44');
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 44).done(ss), true);
  // L: нова в усіх рядках
  [5, 6, 7, 3004].forEach(r => assert.strictEqual(j.getRange(r, 12).getFormula(), c.rowF_(fs.L, r), 'L' + r));
  // «Місяці»: рядок картки нинішньою формулою (назад від першої контрольної точки); сусідні рядки не чіпали
  for (let k = 1; k <= 12; k++) {
    assert.strictEqual(m.getRange(mr, fact(k)).getFormula(), c.monthsSummaryFormula_('cardEnd', undefined, c.colStr_(fact(k)), mr), 'місяць ' + k);
    assert.ok(m.getRange(mr, fact(k)).getFormula().indexOf('MINIFS(') > 0);
  }
  assert.strictEqual(m.getRange(mr + 1, fact(1)).getFormula(), debt, '«Борг за лімітом» без змін');
  // повернення TECHNOMIX дописано; MEBLIMAX не задвоєно; кав'ярня лишилась пропущеною
  const rows = c.readJournal_(ss).filter(o => !o.blank), back = rows.filter(o => o.bank[0] === 'r1');
  assert.strictEqual(back.length, 1);
  assert.strictEqual(JSON.stringify([back[0].key, back[0].b, back[0].c, back[0].e, back[0].bank[2], back[0].acct]),
    JSON.stringify(['2026-09-26', -1500, 'Техніка', '✅ факт', 1500, ACC]));
  assert.ok(/^↩ повернення за покупку 21\.09 · Скасування\. TECHNOMIX/.test(back[0].d), back[0].d);
  assert.strictEqual(rows.filter(o => o.bank[0] === 'r2').length, 1);
  assert.ok(!rows.some(o => o.bank[0] === 'r3'));
  assert.strictEqual(rows.length, 4);
  const logIds = bank.getRange(5, 2, bank.getLastRow() - 4, 1).getValues().map(r => String(r[0]));
  assert.strictEqual(logIds.filter(x => x === 'r1').length, 1, 'у «Банку» рядок про дописане повернення');
  assert.strictEqual(logIds.filter(x => x === 'skip:r3').length, 1, 'пропущене не задвоєно');
  // звіт кроку
  const rep = JSON.parse(env.docProps.getProperty('schema_last')), lines = rep.steps.find(s => s.v === 44).lines;
  assert.ok(lines.some(x => /^Журнал, L: рядок з банку/.test(x)), JSON.stringify(lines));
  assert.ok(lines.some(x => /«Місяці», «На картці на кінець місяця»/.test(x)), JSON.stringify(lines));
  assert.ok(lines.some(x => /↩ Дописано повернень .*: 1 на 1 500,00 ₴\. Витрати їхніх категорій за вересень 2026/.test(x)), JSON.stringify(lines));
  assert.ok(lines.some(x => /«Історія місяців» має старі цифри за серпень 2026, вересень 2026: перезапишіть їх/.test(x)), JSON.stringify(lines));
  // вдруге: нічого нового
  const r2 = c.refundRepair_(ss);
  assert.strictEqual(r2.n, 0);
  assert.strictEqual(c.readJournal_(ss).filter(o => !o.blank).length, 4);
  assert.strictEqual(JSON.stringify(c.stepMoney44_(ss)), '[]');
});

t('крок 44 у новій таблиці: робити нічого (L і «Місяці» вже нові, журналу «Банк» з пропущеними немає)', () => {
  const env = setup(), c = env.ctx;
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 44).done(env.ss), true);
  assert.strictEqual(c.monthsCardOk_(env.ss), true);
  assert.strictEqual(JSON.stringify(c.stepMoney44_(env.ss)), '[]');
});

console.log(n + ' tests passed');
