// «Розстрочка на картку» (0.5.26, крок 53, B-46): позика не йде в «мої», а стає рядком боргу на «Регулярних»; погашення без назви знаходять його;
// уже погашена чи додана вами: другого рядка немає; погашення, для якого боргу немає: звіт каже. Дані вигадані. «Зараз» застигло на 10.03.2027.
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock');
const kit = require('./perfkit');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const K = (c, s) => vm.runInContext(s, c);
const eq = (a, b, msg) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), msg);
const TZ = 'Europe/Kiev', FACT = '✅ факт', DRAFT = '🏦 чернетка', PLAN = '🔁 план регулярний', RED = '↔ Переказ (уточніть)', PARTS = 'Кредит / розстрочка', LOAN = 'Отримано в борг / кредит';
const NAME = 'Розстрочка на картку', ASK = '⚠️ впишіть платіж (C), день (D) і скільки всього віддати з комісією (L): Mono → «Кредити»';

function setup() {
  const env = makeEnv();
  kit.freeze(env, kit.T0);
  env.ss.insertSheet('Аркуш1'); env.ctx.setupTemplate(); env.ctx.modSet_(env.ss, 'debts', true);
  env.ss.getSheetByName('Налаштування').getRange('B4').setValue(env.Utilities.parseDate('2027-01-01', TZ, 'yyyy-MM-dd'));
  env.ctx.accEnsure_(env.ss, { key: 'k:b', name: 'Mono Чорна *0001', bank: 'Mono' });
  return env;
}
let id = 0;
/** Імпорт: [опис, сума, день, час]. → { rep: звіт, tg, ids } */
function imp(env, list) {
  const c = env.ctx, F = f => it => env.Utilities.formatDate(new Date(it.time * 1000), TZ, f), acc = c.accList_(env.ss)[0];
  const items = list.map(x => ({ id: 'l' + (++id), time: Math.floor(env.Utilities.parseDate(x[2] + ' ' + (x[3] || '12:00') + ':00', TZ, 'yyyy-MM-dd HH:mm:ss').getTime() / 1000), description: x[0], mcc: 4829,
    amount: Math.round(x[1] * 100), hold: false, comment: '' }));
  const res = c.bankIngest_(env.ss, { acc: acc, items: items, pending: [], dateOf: F('yyyy-MM-dd'), timeOf: F('dd.MM.yyyy HH:mm'), src: 'mono' });
  kit.recalc(env); c.regPlansSync_(env.ss); kit.recalc(env);
  const rep = c.mergeReport_(K(c, 'emptyReport_()'), c.accReport_(acc, items, res, F('yyyy-MM-dd'), c.todayKey_(env.ss)));
  return { rep: rep, html: c.importReport_(rep).join('\n'), tg: c.importText_(env.ss, rep, { at: '12:45', attempt: 0 }), ids: items.map(x => x.id) };
}
const J = env => env.ctx.readJournal_(env.ss), by = (env, x) => J(env).find(o => o.bank[0] === x), reg = env => env.ss.getSheetByName('Регулярні');
const names = env => reg(env).getRange('A5:A54').getValues().map(x => String(x[0])), rowOf = (env, name) => 5 + names(env).indexOf(name);
const R = (env, name) => reg(env).getRange('A' + rowOf(env, name || NAME) + ':U' + rowOf(env, name || NAME)).getValues()[0];
const key = (env, d) => (d && d.getTime ? env.Utilities.formatDate(d, TZ, 'yyyy-MM-dd') : d);
/** [C, D, F, K, L, N, P] */
const brief = (env, name) => { const r = R(env, name); return [r[2], r[3], key(env, r[5]), r[10], r[11], r[13], key(env, r[15])]; };
const put = (env, o) => { const r = 5 + names(env).findIndex(x => !x), D = k => (k ? env.Utilities.parseDate(k, TZ, 'yyyy-MM-dd') : '');
  reg(env).getRange(r, 1, 1, 14).setValues([[o.name, PARTS, o.amt || '', o.day || '', 'щомісяця', D(o.from), '', '', 'так', '', 'розстрочка', o.total || '', '', o.bank || '']]); env.ctx.regPlansSync_(env.ss); kit.recalc(env); };

t('надходження «Розстрочка на картку»: «Отримано в борг / кредит» («✅ факт», не в «моїх»), рядок боргу без платежу; звіт, Telegram, «Стан» і ранок просять його вписати', () => {
  const env = setup(), c = env.ctx, x = imp(env, [[NAME, 6600, '2027-03-08']]), o = by(env, x.ids[0]);
  eq([o.c, o.e], [LOAN, FACT]);
  const d = env.ss.getSheetByName('Довідник'), row = d.getRange('A5:E84').getValues().find(y => y[0] === LOAN); eq([row[1], row[4]], ['Надходження', ''], 'у «мої» не йде');
  eq(brief(env), ['', 8, '2027-04-08', 'розстрочка', 6600, NAME, '']); assert.strictEqual(R(env)[9], ASK);
  eq(x.rep.partsNew, []); eq(x.rep.loans.map(y => [y.key, y.abs, y.name, y.have]), [['2027-03-08', 6600, NAME, false]]);
  [x.html, x.tg].forEach(s => assert.ok(/💳 «Розстрочка на картку» 6 600 ₴ \(08\.03\): позика, у «мої» не йде\. Рядок боргу <b>Розстрочка на картку<\/b>: впишіть/.test(s), s));
  assert.ok(!J(env).some(y => y.e === PLAN && y.d.indexOf(NAME) >= 0), 'без платежу планів немає');
  const m = c.sendMorning_ ? { ss: env.ss, rows: J(env).filter(y => !y.blank), today: '2027-03-10', alerts: [], lines: [] } : null;
  c.regDebtsMorning_(m); assert.ok(/💳 <b>Розстрочка на картку<\/b> \(6 600 ₴\): впишіть на «💳 Платежі», у «Борги й частини», платіж на місяць/.test(m.alerts.join('\n')), m.alerts.join('\n'));
  // ваше правило для такого опису важливіше
  const env2 = setup(), rs = env2.ss.getSheetByName('Правила'), free = 5 + rs.getRange('A5:A200').getValues().findIndex(y => !y[0]);
  rs.getRange(free, 1, 1, 5).setValues([['так', NAME, 'опис банку', 'надходження', 'Інші надходження']]);
  eq(by(env2, imp(env2, [[NAME, 6600, '2027-03-08']]).ids[0]).c, 'Інші надходження'); eq(names(env2).indexOf(NAME), -1);
});

t('перше погашення без назви вписує платіж (C) і йде в цей борг; наступні за сумою платежу; «Повне погашення» з комісією закриває', () => {
  const env = setup(), c = env.ctx;
  imp(env, [[NAME, 6600, '2027-02-08']]);
  const a = imp(env, [['Погашення наступного платежу ', -2310, '2027-03-08']]);
  eq(by(env, a.ids[0]).c, PARTS); assert.ok(by(env, a.ids[0]).d.indexOf('[Регулярний] ' + NAME + ': 03.2027') === 0, by(env, a.ids[0]).d);
  eq(brief(env).slice(0, 5), [2310, 8, '2027-03-08', 'розстрочка', 6600]); eq(a.rep.partsFill, [NAME]);
  assert.ok(/💳 Розстрочка на картку: платіж узято з погашення; звірте на «💳 Платежі», скільки лишилось: у Mono ця цифра з комісією/.test(a.tg), a.tg);
  assert.ok(J(env).some(y => y.e === PLAN && y.key === '2027-04-08' && y.b === 2310), 'план квітня вже в прогнозі');
  reg(env).getRange('L' + rowOf(env, NAME)).setValue(6930); c.regPlansSync_(env.ss); kit.recalc(env);
  eq(R(env).slice(16, 20), [2310, 4620, 2, '2 платежі · останній 08.05.2027 (2 310 ₴)']);
  const b = imp(env, [['Повне погашення ', -4620, '2027-03-10']]); eq(b.rep.partsClosed, [NAME]); eq(brief(env)[6], '2027-03-10'); eq(b.rep.noDebt, []);
  // «Сума всього» без комісії: повне погашення на 5 % більше теж її
  const env2 = setup(); imp(env2, [[NAME, 6600, '2027-03-02']]);
  const x = imp(env2, [['Повне погашення ', -6930, '2027-03-09']]); eq(x.rep.partsClosed, [NAME]); assert.ok(by(env2, x.ids[0]).d.indexOf('[Регулярний] ' + NAME) === 0);
});

t('рядок ви додали самі (з комісією в «Сумі всього»): другого немає; погашення йдуть у нього; дві позики: два рядки, погашення спершу в давнішу', () => {
  const env = setup();
  put(env, { name: 'Готівка на ремонт', amt: 2310, day: 8, from: '2027-04-08', total: 6930, bank: NAME });
  const x = imp(env, [[NAME, 6600, '2027-03-08']]);
  eq(names(env).filter(y => y.indexOf(NAME) === 0), []); eq([x.rep.loans[0].name, x.rep.loans[0].have], ['Готівка на ремонт', true]); assert.ok(/Її рядок «Готівка на ремонт» на «💳 Платежі» уже є/.test(x.html), x.html);
  assert.ok(by(env, imp(env, [['Погашення наступного платежу ', -2310, '2027-03-09']]).ids[0]).d.indexOf('[Регулярний] Готівка на ремонт: ') === 0);
  const two = setup();
  imp(two, [[NAME, 6600, '2027-02-20', '10:00'], [NAME, 6600, '2027-03-05', '10:00']]);
  eq(names(two).filter(y => y.indexOf(NAME) === 0), [NAME, NAME + ' (2)']); eq([brief(two)[1], brief(two, NAME + ' (2)')[1]], [20, 5]);
  eq(imp(two, [['Повне погашення ', -6930, '2027-03-09']]).rep.partsClosed, [NAME]);
});

t('імпорт історії: уже погашена позика рядка не отримує, наступна така сама отримує; давніша за 62 дні: лише категорія; повторний імпорт нічого не додає', () => {
  const env = setup();
  const x = imp(env, [[NAME, 18700, '2026-11-20'], [NAME, 6600, '2027-02-06', '10:00'], ['Повне погашення ', -6930, '2027-02-12'], [NAME, 6600, '2027-02-22', '10:00']]);
  eq(x.ids.map(i => by(env, i).c), [LOAN, LOAN, PARTS, LOAN]);
  eq(names(env).filter(y => y.indexOf(NAME) === 0), [NAME]); eq(brief(env).slice(1, 3), [22, '2027-03-22']);
  eq([x.rep.loans.length, x.rep.noDebt.length], [1, 0]);
  // помісячні погашення й повне в кінці: теж погашена
  const e2 = setup(); imp(e2, [[NAME, 6600, '2027-01-12'], ['Погашення наступного платежу ', -2310, '2027-02-12'], ['Повне погашення ', -4620, '2027-03-01']]);
  const e3 = setup(); imp(e3, [['Погашення наступного платежу ', -2310, '2027-02-12'], ['Повне погашення ', -4620, '2027-03-01']]); imp(e3, [[NAME, 6600, '2027-01-12']]);
  eq([names(e2).indexOf(NAME), names(e3).indexOf(NAME)], [-1, -1], 'погашення тим самим імпортом і вже в журналі');
});

t('на «Регулярних» усі рядки ваші: позика чекає місця, про неї кажуть; звільнили рядок: з\'являється з сумою й днем', () => {
  const env = setup(), c = env.ctx;
  reg(env).getRange('A5:P54').setValues(Array.from({ length: 50 }, (y, i) => ['Свій ' + i, 'Продукти', 100 + i, 20, 'щомісяця', '', '', '', 'ні', '', '', '', '', '', '', '']));
  for (let r = 5; r < 55; r++) reg(env).getRange(r, 1).setNote('');
  const x = imp(env, [[NAME, 6600, '2027-03-08']]); eq(x.rep.partsLost, [NAME]);
  const m = { ss: env.ss, rows: [], today: '2027-03-10', alerts: [], lines: [] }; c.regDebtsMorning_(m); assert.ok(/<b>Розстрочка на картку<\/b> \(позика 6 600 ₴\)/.test(m.alerts.join('\n')), m.alerts.join('\n'));
  reg(env).getRange('A20:V20').clearContent(); c.regPlansSync_(env.ss);
  eq(brief(env), ['', 8, '2027-04-08', 'розстрочка', 6600, NAME, '']);
});

t('погашення без назви, а боргу немає: звіт просить додати рядок; повне погашення: лише каже', () => {
  const env = setup(), x = imp(env, [['Погашення наступного платежу ', -1571, '2027-03-08'], ['Повне погашення ', -2044, '2027-03-09']]);
  eq(x.rep.noDebt.map(y => [y.key, y.abs, y.kind]), [['2027-03-08', 1571, 'pay'], ['2027-03-09', 2044, 'final']]);
  [x.html, x.tg].forEach(s => { assert.ok(/⚠️ Погашення 1 571 ₴ \(08\.03\) без назви, а такого боргу на «💳 Платежі» немає/.test(s), s); assert.ok(/ℹ️ «Повне погашення» 2 044 ₴ \(09\.03\): такого боргу на «💳 Платежі» не було/.test(s), s); });
  // з назвою магазину: як і раніше, новий рядок чи нічого
  eq(imp(env, [['Повне погашення TECHNOMIX - monomarket', -811, '2027-03-09']]).rep.noDebt, []);
});

t('крок 53: червона «Розстрочка на картку» стає позикою; непогашеній за останні два місяці рядок боргу', () => {
  const env = setup(), c = env.ctx, j = env.ss.getSheetByName('Журнал'), D = k => env.Utilities.parseDate(k, TZ, 'yyyy-MM-dd');
  const rows = [['2026-10-20', 18700], ['2027-02-22', 6600]];
  j.getRange(5, 1, 2, 5).setValues(rows.map(x => [D(x[0]), x[1], RED, NAME + ' · надходження', DRAFT]));
  j.getRange(5, 25, 2, 8).setValues(rows.map((x, i) => ['q' + i, NAME, x[1], 4829, x[0].slice(8) + '.' + x[0].slice(5, 7) + '.' + x[0].slice(0, 4) + ' 10:00', '', i, 'Mono Чорна *0001']));
  kit.recalc(env); env.docProps.deleteProperty('own_v53'); env.docProps.setProperty('schema_v', '52'); c.schemaTick_(env.ss);
  eq([by(env, 'q0'), by(env, 'q1')].map(o => [o.c, o.e]), [[LOAN, FACT], [LOAN, FACT]]);
  eq(names(env).filter(y => y.indexOf(NAME) === 0), [NAME]); eq(brief(env).slice(1, 5), [22, '2027-03-22', 'розстрочка', 6600]);
});

console.log(n + ' tests passed');
