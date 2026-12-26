// Імпорт і плани (версія 0.5.20, блок 5.2): ваш «☑ план виконано» бачить імпорт; один переказ на два плани лише на ту саму суму;
// слова з коментаря банку; сірий рядок, повернутий у план, не зникає («не той факт»); перекидання для грейсу серед «між своїми»;
// надходження з категорією витрат мінусом; застаріла підказка в коментарі. Дані вигадані.
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const K = (c, s) => vm.runInContext(s, c);
const REG = '🔁 план регулярний', DRAFT = '🏦 чернетка', FACT = '✅ факт', DONE = '☑ план виконано', LIM = '🎯 На погашення ліміту';

function setup() {
  const env = makeEnv({});
  env.ss.insertSheet('Аркуш1');
  env.ctx.setupTemplate();
  return env;
}
const row = o => Object.assign({ row: 100, key: '2026-12-01', b: 0, c: '', d: '', e: '', f: '', g: '', bank: ['', '', '', '', '', ''], acct: '', blank: false, ajKey: '' }, o);
const plan = (r, name, key, b, c, o) => row(Object.assign({ row: r, key: key, b: b, c: c, d: '[Регулярний] ' + name + ': 12.2026', e: REG, ajKey: '2026-11-30' }, o || {}));
const hand = (r, name, key, b, c) => plan(r, name, key, b, c, { e: DONE });
function pure(env) {
  const c = env.ctx, types = c.catTypes_(env.ss), rules = c.readRules_(env.ss);
  return (items, journal, extra) => c.planImport_(Object.assign({ items: items, journal: journal, logged: new Set(), rules: rules, dateOf: it => it.key || '2026-12-01',
    timeOf: () => '', acc: { name: 'Mono Чорна *4321', kind: 'основна картка', who: '' }, types: types, autoFact: true }, extra || {}));
}
const op = (id, amount, o) => Object.assign({ id: id, time: 1, amount: Math.round(amount * 100), description: 'Переказ на картку', mcc: 4829, comment: '' }, o || {});
// 01.12: ви вже поставили «☑» трьом планам (мамі, інтернет, фонд); відкриті: «Собі на банку» сьогодні й два «Відпустка» наперед
const journal01 = () => [hand(50, 'Мамі на ліки', '2026-12-05', 2400, 'Подарунки'), hand(51, 'Інтернет', '2026-12-05', 700, 'Комуналка'),
  hand(52, 'Внесок у фонд', '2026-12-05', 1550, 'Благодійність'), plan(60, 'Собі на банку', '2026-12-01', 1550, 'Заощадження'),
  plan(61, 'Відпустка 15-го', '2026-12-15', 1540, LIM), plan(62, 'Відпустка в кінці', '2026-12-31', 1540, LIM, { ajKey: '2026-12-15' })];

t('B-02: ваш «☑» з тією ж сумою (чи парою на ту ж суму) бере операцію; переказ 3 100 не йде на «Собі на банку» + «Відпустка» (3 090); банка йде на план того ж дня', () => {
  const env = setup(), run = pure(env);
  const p = run([op('t1', -3100, { time: 1, comment: 'мамі на ліки та інтернет' }), op('t2', -1550, { time: 2, description: 'Поповнення «На 10%»' }),
    op('t3', -1550, { time: 3, description: 'LIQPAY*FOND TEST', mcc: 8398, hold: true })], journal01());
  assert.strictEqual(JSON.stringify(p.drafts.map(d => [d.bank[0], d.b, d.c, d.bank[2]])), JSON.stringify([
    ['t1', 2400, 'Подарунки', -3100], ['t1#2', 700, 'Комуналка', 0], ['t2', 1550, 'Заощадження', -1550], ['t3', 1550, 'Благодійність', -1550]]));
  assert.ok(p.drafts[0].d.indexOf('[Регулярний] Мамі на ліки: 12.2026 · разом з «Інтернет» · ') === 0, p.drafts[0].d);
  assert.strictEqual(JSON.stringify(p.closes.map(x => [x.row, x.d])), JSON.stringify([
    [50, '[Регулярний] Мамі на ліки: 12.2026 · ✓ факт 01.12.2026 · 2 400 ₴ · ваш ☑'], [51, '[Регулярний] Інтернет: 12.2026 · ✓ факт 01.12.2026 · 700 ₴ · ваш ☑'],
    [60, '[Регулярний] Собі на банку: 12.2026 · ✓ факт 01.12.2026 · 1 550 ₴'], [52, '[Регулярний] Внесок у фонд: 12.2026 · ✓ факт 01.12.2026 · 1 550 ₴ · ваш ☑']]));
  assert.strictEqual(p.drafts[3].e, DRAFT, '«в обробці»: чернетка, як і раніше');
  assert.strictEqual(p.planMiss.length, 0, 'без хибної підказки');
});

t('B-02: ваш «☑» лише на ту саму суму ±1 ₴ (інша: ні, і без підказки на нього); два плани одним переказом лише ±1 ₴', () => {
  const env = setup(), run = pure(env);
  let p = run([op('h1', -1600)], [hand(52, 'Внесок у фонд', '2026-12-05', 1550, 'Благодійність')]);
  assert.strictEqual(p.closes.length, 0); assert.ok(p.drafts[0].d.indexOf('💡') < 0, p.drafts[0].d);
  p = run([op('h2', -1550.8)], [hand(52, 'Внесок у фонд', '2026-12-05', 1550, 'Благодійність')]);
  assert.strictEqual(p.closes.length, 1, 'копійки: та сама сума');
  p = run([op('h3', -1550, { key: '2026-11-28' })], [hand(52, 'Внесок у фонд', '2026-12-05', 1550, 'Благодійність')]);
  assert.strictEqual(p.closes.length, 0, 'за 7 днів до дати плану: ні (ваш «☑» міг бути й не з банку)');
  // 3 100 на два відкриті плани 1 550 + 1 540 = 3 090: раніше пара (±1 %), тепер ні
  p = run([op('w1', -3100)], [plan(60, 'Собі на банку', '2026-12-01', 1550, 'Заощадження'), plan(61, 'Відпустка 15-го', '2026-12-15', 1540, LIM)]);
  assert.strictEqual(p.closes.length, 0);
  p = run([op('w2', -3090.6)], [plan(60, 'Собі на банку', '2026-12-01', 1550, 'Заощадження'), plan(61, 'Відпустка 5-го', '2026-12-05', 1540, LIM)]);
  assert.strictEqual(JSON.stringify(p.closes.map(x => x.row)), '[60,61]', 'та сама сума ±1 ₴ і обидва плани ±5 днів: пара');
  // 0.5.27 (B-66): другий план за два тижні, отримувача й слів у коментарі немає: випадковий збіг сум, не пара
  p = run([op('w3', -3090.6)], [plan(60, 'Собі на банку', '2026-12-01', 1550, 'Заощадження'), plan(61, 'Відпустка 15-го', '2026-12-15', 1540, LIM)]);
  assert.strictEqual(p.closes.length, 0, 'далекий план: не пара');
});

t('B-02: слова з коментаря банку: з двох однаково точних пар перемагає та, плани якої названо; один план теж', () => {
  const env = setup(), run = pure(env);
  const j = [plan(70, 'Батькам', '2026-12-03', 2400, 'Подарунки'), plan(71, 'Мобільний', '2026-12-03', 700, 'Комуналка'),
    plan(72, 'Мамі на ліки', '2026-12-03', 2400, 'Подарунки'), plan(73, 'Інтернет', '2026-12-03', 700, 'Комуналка')];
  let p = run([op('s1', -3100, { comment: 'мамі на ліки й інтернет' })], j);
  assert.strictEqual(JSON.stringify(p.closes.map(x => x.row)), '[72,73]');
  p = run([op('s2', -3100)], j);
  assert.strictEqual(JSON.stringify(p.closes.map(x => x.row)), '[70,71]', 'без слів: як і раніше, ближчі рядки');
  p = run([op('s3', -700, { comment: 'за інтернет' })], [plan(71, 'Мобільний', '2026-12-03', 700, 'Комуналка'), plan(73, 'Інтернет', '2026-12-03', 700, 'Комуналка')]);
  assert.strictEqual(JSON.stringify(p.closes.map(x => x.row)), '[73]');
  const c = env.ctx;
  assert.strictEqual(c.planWordHits_('Мамі на ліки', c.planWords_('ліки мамі')), 2);
  assert.strictEqual(c.planWordHits_('Квартира', c.planWords_('за квартиру')), 1, 'інше закінчення');
  assert.strictEqual(c.planWordHits_('Оплата частинами крісло', c.planWords_('За крісло оплата частинами')), 1, 'загальні слова не рахуються');
});

/* ---------- B-03: сірий рядок, повернутий у план ---------- */

const day = (env, d) => env.Utilities.formatDate(new Date(Date.now() + (d || 0) * 86400000), 'Europe/Kiev', 'yyyy-MM-dd');
function sheet(env) {
  const c = env.ctx, ss = env.ss, j = ss.getSheetByName('Журнал'), reg = ss.getSheetByName('Регулярні');
  const D = x => env.Utilities.parseDate(x, 'Europe/Kiev', 'yyyy-MM-dd');
  const J = () => c.readJournal_(ss).filter(o => !o.blank);
  const free = () => 5 + reg.getRange('A5:A60').getValues().findIndex(r => !r[0]);
  const rule = (name, cat, amt, key) => reg.getRange(free(), 1, 1, 5).setValues([[name, cat, amt, Number(key.slice(8)), 'щомісяця']]);
  const at = () => J().reduce((m, o) => Math.max(m, o.row), 4) + 1;
  // факт з банку, як його пише імпорт: дата, сума, категорія, коментар, статус; Y…AF
  const bank = (key, b, cat, d, id, amt, e) => { const r = at(); j.getRange(r, 1, 1, 5).setValues([[D(key), b, cat, d, e || FACT]]);
    j.getRange(r, 25, 1, 8).setValues([[id, 'Переказ на картку', amt, 4829, '', '', Date.now() + r, '']]); return r; };
  const logs = () => { const b = ss.getSheetByName('Банк'), last = b.getLastRow(); return last < 5 ? [] : b.getRange(5, 1, last - 4, 12).getValues(); };
  return { c: c, ss: ss, j: j, D: D, J: J, rule: rule, bank: bank, logs: logs, sync: () => c.regPlansSync_(ss) };
}
const keyOf = (name, k) => '[Регулярний] ' + name + ': ' + k.slice(5, 7) + '.' + k.slice(0, 4);

t('B-03: сірий рядок, який закрив імпорт, ви повернули в «🔁 план регулярний»: він знову план (не зникає), операція без плану й категорії, з позначкою; знову не прив\'язується', () => {
  const env = setup(), x = sheet(env), today = day(env, 0), pd = day(env, 9), key = keyOf('Відпустка', pd);
  x.rule('Відпустка', LIM, 1540, pd);
  x.sync();
  const p0 = x.J().find(o => o.d === key);
  assert.ok(p0 && p0.e === REG, JSON.stringify(x.J().map(o => [o.d, o.e])));
  // імпорт закрив план операцією з банку
  const fr = x.bank(today, 1540, LIM, key + ' · Переказ на картку · комісія 15 ₴, окремим рядком', 'x1', -1540);
  x.j.getRange(p0.row, 4, 1, 2).setValues([[x.c.doneNote_(key, today, 1540), DONE]]);
  x.sync();
  assert.strictEqual(x.J().find(o => o.row === p0.row).e, DONE, 'до вашої правки: сірий');
  // ви повертаєте сірий рядок у план
  x.j.getRange(p0.row, 5).setValue(REG);
  x.sync();
  const p1 = x.J().find(o => o.row === p0.row), f1 = x.J().find(o => o.row === fr);
  assert.ok(p1, 'рядок плану на місці');
  assert.strictEqual(JSON.stringify([p1.d, p1.e]), JSON.stringify([key, REG]));
  assert.strictEqual(JSON.stringify([f1.b, f1.c, f1.e, f1.d]), JSON.stringify([1540, '', DRAFT,
    'Переказ на картку · комісія 15 ₴, окремим рядком · 🚫 не план «Відпустка: ' + pd.slice(5, 7) + '.' + pd.slice(0, 4) + '»']));
  assert.ok(x.logs().some(l => /🚫 не для плану «Відпустка» \(ви повернули план\)/.test(l[9])) && x.logs().some(l => /↩ ви повернули план «Відпустка»: знову план/.test(l[9])));
  // ви дали операції ту саму категорію: план лишається планом (операція позначена «не для нього»)
  x.j.getRange(fr, 3, 1, 3).setValues([[LIM, f1.d, FACT]]);
  x.sync(); x.sync();
  assert.strictEqual(JSON.stringify(x.J().filter(o => o.d.indexOf(key) === 0).map(o => o.e)), JSON.stringify([REG]));
});

t('B-03: «разом з» (один переказ на два плани): повернули один план, переказ знову одним рядком на всю суму, обидва плани знову плани; другий рядок прибрано із записом на «Банк»', () => {
  const env = setup(), x = sheet(env), today = day(env, 0), pa = day(env, 7), pb = day(env, 9), ka = keyOf('Собі на банку', pa), kb = keyOf('Відпустка', pb);
  x.rule('Собі на банку', 'Заощадження', 1550, pa); x.rule('Відпустка', LIM, 1540, pb);
  x.sync();
  const A = x.J().find(o => o.d === ka), B = x.J().find(o => o.d === kb);
  const r1 = x.bank(today, 1550, 'Заощадження', ka + ' · разом з «Відпустка» · Переказ на картку', 'x2', -3090);
  const r2 = x.bank(today, 1540, LIM, kb + ' · разом з «Собі на банку» · Переказ на картку', 'x2#2', 0);
  x.j.getRange(A.row, 4, 1, 2).setValues([[x.c.doneNote_(ka, today, 1550), DONE]]);
  x.j.getRange(B.row, 4, 1, 2).setValues([[x.c.doneNote_(kb, today, 1540), DONE]]);
  x.sync();
  x.j.getRange(B.row, 5).setValue(REG);
  x.sync();
  const one = x.J().find(o => o.bank[0] === 'x2');
  assert.ok(!x.J().some(o => o.bank[0] === 'x2#2'), 'другий рядок прибрано');
  assert.strictEqual(JSON.stringify([one.row, one.b, one.c, one.e, one.bank[2]]), JSON.stringify([r1, 3090, '', DRAFT, -3090]));
  assert.ok(x.c.notPlanOf_(one.d, ka) && x.c.notPlanOf_(one.d, kb) && one.d.indexOf('Переказ на картку') === 0, one.d);
  assert.strictEqual(JSON.stringify([ka, kb].map(k => x.J().filter(o => o.d === k).map(o => o.e).join())), JSON.stringify([REG, REG]));
  assert.ok(x.logs().some(l => l[10] === r2 && /рядок журналу прибрано: другий рядок переказу «разом з»/.test(l[9])), JSON.stringify(x.logs().map(l => l[9])));
});

t('B-03: ви повернули статус і стерли «✓ факт …»: так само «не той факт» (раніше рядок мовчки ставав сірим); рядок з «✓ факт» скрипт не прибирає; прибраний план на «Банк»', () => {
  const env = setup(), x = sheet(env), today = day(env, 0), pd = day(env, 9), key = keyOf('Відпустка', pd);
  x.rule('Відпустка', LIM, 1540, pd);
  x.sync();
  const p0 = x.J().find(o => o.d === key);
  const fr = x.bank(today, 1540, LIM, key + ' · Переказ на картку', 'x3', -1540);
  x.j.getRange(p0.row, 4, 1, 2).setValues([[key, REG]]);                  // коментар уже чистий, статус план
  x.sync(); x.sync();
  assert.strictEqual(JSON.stringify(x.J().filter(o => o.d.indexOf(key) === 0).map(o => [o.row, o.e])), JSON.stringify([[p0.row, REG]]));
  assert.strictEqual(x.J().find(o => o.row === fr).c, '');
  // запобіжник: план з «✓ факт …», якого вже не треба, лишається
  const r = x.J().reduce((m, o) => Math.max(m, o.row), 4) + 1, k2 = keyOf('Стара підписка', pd);
  x.j.getRange(r, 1, 1, 5).setValues([[x.D(pd), 99, 'Підписки', x.c.doneNote_(k2, today, 99), REG]]);
  x.c.tagPlansSync_(x.ss, '[Регулярний] ', [], x.c.readJournal_(x.ss), []);
  assert.ok(x.J().some(o => o.d === x.c.doneNote_(k2, today, 99)), 'рядок з «✓ факт» на місці');
  // план, якого вже не треба (правило вимкнули), прибирається із записом на «Банк»
  const reg = x.ss.getSheetByName('Регулярні'), ri = 5 + reg.getRange('A5:A60').getValues().findIndex(v => v[0] === 'Відпустка');
  reg.getRange(ri, 9).setValue('ні');
  x.sync();
  assert.ok(!x.J().some(o => o.d === key));
  assert.ok(x.logs().some(l => l[4] === key && /^рядок журналу прибрано: план більше не потрібен/.test(l[9])), JSON.stringify(x.logs().map(l => [l[4], l[9]])));
});

t('B-03: операції, що закрила ваш «☑», дали іншу категорію: план знову ваш «☑» (не синій), а план тієї категорії закриває вона; закритий імпортом план так само знову план', () => {
  const env = setup(), x = sheet(env), today = day(env, 0), pd = day(env, 9), pe = day(env, 0), key = keyOf('Внесок у фонд', pd), ke = keyOf('Собі на банку', pe);
  x.rule('Внесок у фонд', 'Благодійність', 1550, pd); x.rule('Собі на банку', 'Заощадження', 1550, pe);
  x.sync();
  const h = x.J().find(o => o.d === key), s0 = x.J().find(o => o.d === ke);
  // ваш «☑», імпорт прив'язав до нього операцію
  const fr = x.bank(today, 1550, 'Благодійність', key + ' · LIQPAY*FOND TEST', 'x4', -1550);
  x.j.getRange(h.row, 4, 1, 2).setValues([[x.c.doneNote_(key, today, 1550) + ' · ваш ☑', DONE]]);
  x.sync();
  assert.strictEqual(x.J().find(o => o.row === h.row).d, x.c.doneNote_(key, today, 1550) + ' · ваш ☑', 'позначка лишається');
  x.j.getRange(fr, 3).setValue('Заощадження');                             // це не фонд, а банка
  x.sync();
  assert.strictEqual(JSON.stringify((o => [o.d, o.e])(x.J().find(o => o.row === h.row))), JSON.stringify([key, DONE]), 'знову ваш «☑»');
  const s1 = x.J().find(o => o.row === s0.row);
  assert.strictEqual(JSON.stringify([s1.e, s1.d]), JSON.stringify([DONE, x.c.doneNote_(ke, today, 1550)]), '«Собі на банку» закрила банка за категорією, хоч у коментарі тег фонду');
  // план, закритий імпортом (не ваш «☑»): операції дали іншу категорію, і він знову план (раніше тег тримав його закритим)
  const pv = day(env, 9), kv = keyOf('Відпустка', pv);
  x.rule('Відпустка', LIM, 1540, pv);
  x.sync();
  const v = x.J().find(o => o.d === kv), fv = x.bank(today, 1540, LIM, kv + ' · Переказ на картку', 'x5', -1540);
  x.j.getRange(v.row, 4, 1, 2).setValues([[x.c.doneNote_(kv, today, 1540), DONE]]);
  x.sync();
  x.j.getRange(fv, 3).setValue('Подарунки');
  x.sync();
  assert.strictEqual(JSON.stringify(x.J().filter(o => o.d.indexOf(kv) === 0 && o.row !== fv).map(o => [o.d, o.e])), JSON.stringify([[kv, REG]]));
});

/* ---------- B-09, B-30, B-04 ---------- */

t('B-09: перекидання для грейсу, якому ви вже поставили «між своїми» («Переказ на картку»): позначка «💳 грейс» і на ньому, і на комісії; поповнення банки ні', () => {
  const env = setup(), x = sheet(env), c = x.c, today = day(env, 0), dm = today.slice(8, 10) + '.' + today.slice(5, 7) + '.' + today.slice(0, 4);
  const OWN = 'Переказ між своїми рахунками', MARK = '💳 грейс: з ліміту на свою картку й назад';
  const put = (r, b, cat, d, bank) => { x.j.getRange(r, 1, 1, 5).setValues([[x.D(today), b, cat, d, FACT]]); x.j.getRange(r, 25, 1, 8).setValues([bank.concat([Date.now() + r, ''])]); };
  put(5, 18000, OWN, 'Переказ на картку · комісія 630 ₴, окремим рядком', ['q1', 'Переказ на картку', -18000, 4829, dm + ' 09:11', '']);
  put(6, 630, 'Комісії й відсотки банку', 'Комісія · Переказ на картку', ['q1#fee', 'Комісія · Переказ на картку', -630, 4829, dm + ' 09:11', '']);
  put(7, 18000, OWN, 'З Білої картки', ['q2', 'З Білої картки', 18000, 4829, dm + ' 09:40', '']);
  put(8, 9000, OWN, 'Поповнення «На відпустку» · комісія 315 ₴, окремим рядком', ['q3', 'Поповнення «На відпустку»', -9000, 4829, dm + ' 10:05', '']);
  put(9, 315, 'Комісії й відсотки банку', 'Комісія · Поповнення «На відпустку»', ['q3#fee', 'Комісія · Поповнення «На відпустку»', -315, 4829, dm + ' 10:05', '']);
  put(10, 9000, OWN, 'З Білої картки', ['q4', 'З Білої картки', 9000, 4829, dm + ' 10:30', '']);
  const r = c.graceTripsSync_(x.ss);
  assert.strictEqual(r.trips, 1);
  const by = id => x.J().find(o => o.bank[0] === id);
  ['q1', 'q1#fee', 'q2'].forEach(id => assert.ok(by(id).d.indexOf(MARK) > 0, id + ': ' + by(id).d));
  ['q3', 'q3#fee', 'q4'].forEach(id => assert.ok(by(id).d.indexOf(MARK) < 0, id));
});

t('B-30: надходження за правилом з категорією заощаджень чи витрат: мінусом у ній (як повернення), а не ще одна витрата; дохід, «між своїми» й списання як і раніше', () => {
  const env = setup(), c = env.ctx, run = pure(env);
  const rules = c.parseRules_([['так', 'зняття банки', 'опис банку', 'усі', 'Заощадження', '', ''], ['так', 'кешбек', 'опис банку', 'усі', 'Інші надходження', '', ''],
    ['так', 'з картки на картку', 'опис банку', 'усі', 'Переказ між своїми рахунками', '', '']]);
  const p = run([op('b1', 800, { description: 'Часткове зняття банки «На відпустку»' }), op('b2', 120, { description: 'Кешбек' }),
    op('b3', 300, { description: 'З картки на картку' }), op('b4', -800, { description: 'Поповнення: зняття банки' })], [], { rules: rules });
  assert.strictEqual(JSON.stringify(p.drafts.map(d => [d.bank[0], d.b, d.c, d.e])), JSON.stringify([['b1', -800, 'Заощадження', FACT], ['b2', 120, 'Інші надходження', FACT],
    ['b3', 300, 'Переказ між своїми рахунками', FACT], ['b4', 800, 'Заощадження', FACT]]));
  assert.ok(/ · ↩ мінусом: надходження в «Заощадження»$/.test(p.drafts[0].d), p.drafts[0].d);
  assert.ok(/✅ факт → Заощадження, мінусом/.test(p.log[0][8]), p.log[0][8]);
  // наступний імпорт тієї ж операції: без «⚠️ сума в банку»
  const j = [row({ row: 40, key: '2026-12-01', b: -800, c: 'Заощадження', d: p.drafts[0].d, e: FACT, bank: ['b1', 'Часткове зняття банки «На відпустку»', 800, 4829, '', ''] })];
  const q = run([op('b1', 800, { description: 'Часткове зняття банки «На відпустку»' })], j, { rules: rules, logged: new Set(['b1']) });
  assert.strictEqual(q.stats.changed + q.updates.length + q.drafts.length, 0);
});

t('B-04: підказка імпорту в коментарі («💡 схоже на план …: оберіть категорію …») зникає, щойно ви дали операції категорію; у червоній лишається', () => {
  const env = setup(), x = sheet(env), today = day(env, 0);
  const hint = '💡 схоже на план «Смарт-годівниця» 26.12 (1 600 ₴): оберіть категорію «Тварини», і план закриється';
  const r1 = x.bank(today, 1550, 'Благодійність', 'LIQPAY*FOND TEST · ⏳ в обробці · ' + hint, 'y1', -1550);
  const r2 = x.bank(today, 1590, '', 'PETSHOP TEST · ' + hint, 'y2', -1590, DRAFT);
  x.sync();
  const by = id => x.J().find(o => o.bank[0] === id);
  assert.strictEqual(by('y1').d, 'LIQPAY*FOND TEST · ⏳ в обробці');
  assert.strictEqual(by('y2').d, 'PETSHOP TEST · ' + hint);
  assert.ok(r1 && r2);
});

console.log(n + ' tests passed');
