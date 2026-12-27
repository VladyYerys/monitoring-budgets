// «Кредит готівкою на N днів» (0.5.27, крок 54, B-61): позика не йде в «мої», стає боргом з одним планом на день строку; відсотки: «Комісії й відсотки
// банку»; погашення зменшують залишок; строк сам переходить далі. «Розстрочка на картку»: платіж і сума з комісією за минулими позиками (B-62), зв'язок
// рядка й позики за номером операції, «Повне погашення» шукає позику з найближчим залишком (B-65); тривоги без модуля «Борги» (B-67).
// Дані вигадані. «Зараз» застигло на 10.03.2027 (і пересувається в окремих тестах).
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock');
const kit = require('./perfkit');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const K = (c, s) => vm.runInContext(s, c);
const eq = (a, b, msg) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), msg);
const TZ = 'Europe/Kiev', FACT = '✅ факт', DRAFT = '🏦 чернетка', PLAN = '🔁 план регулярний', RED = '↔ Переказ (уточніть)', PARTS = 'Кредит / розстрочка', LOAN = 'Отримано в борг / кредит';
const FEE = 'Комісії й відсотки банку', CASH = 'Кредит готівкою на 13 днів', INT = 'Списання процентів ' + CASH, PART = 'Часткове дострокове погашення ' + CASH, PAY = 'Погашення ' + CASH;
const CARD = 'Розстрочка на картку', NEXT = 'Погашення наступного платежу ', FULL = 'Повне погашення ', LIM = 'Mono: кредит готівкою';
const at = (key, hm) => Date.parse(key + 'T' + (hm || '12:00') + ':00+02:00');

function setup(now) {
  const env = makeEnv();
  kit.freeze(env, now || kit.T0);
  env.ss.insertSheet('Аркуш1'); env.ctx.setupTemplate(); env.ctx.modSet_(env.ss, 'debts', true);
  env.ss.getSheetByName('Налаштування').getRange('B4').setValue(env.Utilities.parseDate('2027-01-01', TZ, 'yyyy-MM-dd'));
  env.ctx.accEnsure_(env.ss, { key: 'k:b', name: 'Mono Чорна *0001', bank: 'Mono' });
  return env;
}
let id = 0;
/** Імпорт: [опис, сума, день, час]. → { rep: звіт, html, tg, ids } */
function imp(env, list) {
  const c = env.ctx, F = f => it => env.Utilities.formatDate(new Date(it.time * 1000), TZ, f), acc = c.accList_(env.ss)[0];
  const items = list.map(x => ({ id: 'c' + (++id), time: Math.floor(env.Utilities.parseDate(x[2] + ' ' + (x[3] || '12:00') + ':00', TZ, 'yyyy-MM-dd HH:mm:ss').getTime() / 1000), description: x[0], mcc: 4829,
    amount: Math.round(x[1] * 100), hold: false, comment: '' }));
  const res = c.bankIngest_(env.ss, { acc: acc, items: items, pending: [], dateOf: F('yyyy-MM-dd'), timeOf: F('dd.MM.yyyy HH:mm'), src: 'mono' });
  kit.recalc(env); c.regPlansSync_(env.ss); kit.recalc(env);
  const rep = c.mergeReport_(K(c, 'emptyReport_()'), c.accReport_(acc, items, res, F('yyyy-MM-dd'), c.todayKey_(env.ss)));
  return { rep: rep, html: c.importReport_(rep).join('\n'), tg: c.importText_(env.ss, rep, { at: '12:45', attempt: 0 }), ids: items.map(x => x.id) };
}
const J = env => env.ctx.readJournal_(env.ss), by = (env, x) => J(env).find(o => o.bank[0] === x), reg = env => env.ss.getSheetByName('Регулярні');
const names = env => reg(env).getRange('A5:A54').getValues().map(x => String(x[0])), rowOf = (env, name) => 5 + names(env).indexOf(name);
const R = (env, name) => reg(env).getRange('A' + rowOf(env, name) + ':U' + rowOf(env, name)).getValues()[0];
const key = (env, d) => (d && d.getTime ? env.Utilities.formatDate(d, TZ, 'yyyy-MM-dd') : d);
/** [C, D, F, K, L, M, N, O, P] */
const brief = (env, name) => { const r = R(env, name); return [r[2], r[3], key(env, r[5]), r[10], r[11], r[12], r[13], r[14], key(env, r[15])]; };
const plans = (env, name) => J(env).filter(o => o.e === PLAN && o.d.indexOf('[Регулярний] ' + name + ':') === 0).map(o => [o.key, o.b, o.d]);
const note = (env, name) => reg(env).getRange('A' + rowOf(env, name)).getNote();
const morning = env => { const m = { ss: env.ss, rows: J(env).filter(y => !y.blank), today: env.ctx.todayKey_(env.ss), alerts: [], lines: [] }; env.ctx.regDebtsMorning_(m); return m; };
/** Рядки журналу, як їх лишив старий імпорт: [дата, сума зі знаком, категорія, коментар, статус, опис банку, час]. */
function old(env, rows) {
  const j = env.ss.getSheetByName('Журнал'), D = k => env.Utilities.parseDate(k, TZ, 'yyyy-MM-dd'), a = J(env).find(o => o.blank).row;
  j.getRange(a, 1, rows.length, 5).setValues(rows.map(x => [D(x[0]), Math.abs(x[1]), x[2], x[3], x[4]]));
  j.getRange(a, 25, rows.length, 8).setValues(rows.map((x, i) => ['o' + a + i, x[5], x[1], 4829, x[0].slice(8) + '.' + x[0].slice(5, 7) + '.' + x[0].slice(0, 4) + ' ' + (x[6] || '10:00'), '', a + i, 'Mono Чорна *0001']));
  kit.recalc(env);
  return rows.map((x, i) => 'o' + a + i);
}
const step54 = env => { env.docProps.deleteProperty('compat_v54'); env.docProps.setProperty('schema_v', '53'); assert.strictEqual(env.ctx.schemaTick_(env.ss), true); kit.recalc(env);
  return JSON.parse(env.docProps.getProperty('schema_last')).steps.find(x => x.v === 54).lines.join('\n'); };

t('операції «Кредиту готівкою»: надходження, часткове й звичайне погашення, списання відсотків; період з назви, без періоду 30 днів', () => {
  const c = makeEnv().ctx;
  eq(c.cashOf_(CASH, 3100), { kind: 'in', name: CASH, days: 13 }); eq(c.cashOf_(INT, -80.6), { kind: 'interest', name: CASH, days: 13 });
  eq([c.cashOf_(PART, -1150).kind, c.cashOf_(PAY, -1950).kind, c.cashOf_('Повне дострокове погашення Кредит готівкою', -5).kind], ['pay', 'pay', 'final']);
  eq(c.cashOf_('Списання відсотків Кредит готівкою', -5), { kind: 'interest', name: 'Кредит готівкою', days: 30 });
  eq([c.cashOf_(CASH, -3100), c.cashOf_(PAY, 1950), c.cashOf_('Погашення MEBLIMAX', -90), c.cashOf_(CARD, 3100), c.cashOf_('Кредит готівкою тест і ще щось', 3100)], [null, null, null, null, null]);
  eq([c.cashDays_(CASH + ' (2)'), c.cashDays_('Кредит готівкою'), c.cashDays_(CARD)], [13, 30, 0]);
  assert.strictEqual(c.partsOf_(PAY, 4829).kind, 'pay', 'partsOf_ теж упізнав би «Погашення …», тому cashOf_ іде першим');
});

t('надходження: «Отримано в борг / кредит», рядок боргу (вид «кредит», ліміт Mono), один план на день строку; ваше правило для такого опису важливіше', () => {
  const env = setup(), c = env.ctx, x = imp(env, [[CASH, 2600, '2027-03-08']]), o = by(env, x.ids[0]);
  eq([o.c, o.e, o.b], [LOAN, FACT, 2600]);
  eq(brief(env, CASH), [2600, 21, '2027-03-08', 'кредит', 2600, '', CASH, LIM, '']);
  eq(plans(env, CASH), [['2027-03-21', 2600, '[Регулярний] ' + CASH + ': 03.2027']]);
  eq(R(env, CASH).slice(16, 20), [0, 2600, 1, '1 платіж · останній 21.03.2027 (2 600 ₴)']);
  assert.ok(/^наступний 21\.03 · 2 600 ₴ · лишилось 2 600 ₴ · тіло й відсотки за 13 дн\. \(відсотки, M, впише перше списання банку\); не погасите: строк сам перейде далі$/.test(R(env, CASH)[9]), R(env, CASH)[9]);
  eq(x.rep.partsNew, []); eq(x.rep.cash.map(y => [y.key, y.abs, y.name, y.have, y.due, y.fee]), [['2027-03-08', 2600, CASH, false, '2027-03-21', 0]]);
  [x.html, x.tg].forEach(s => assert.ok(/💵 «Кредит готівкою на 13 днів» 2 600 ₴ \(08\.03\): позика, у «мої» не йде\. Рядок боргу <b>Кредит готівкою на 13 днів<\/b>: план на 21\.03: 2 600,00 ₴ \(лише тіло; відсотки за 13 дн\. впише перше списання банку\)/.test(s), s));
  const lim = c.regLimits_(env.ss).find(l => l.name === LIM); eq([lim.used, c.regLimits_(env.ss).find(l => l.name === 'Mono: частинами й розстрочка').used], [2600, 0]);
  const env2 = setup(), rs = env2.ss.getSheetByName('Правила'), free = 5 + rs.getRange('A5:A200').getValues().findIndex(y => !y[0]);
  rs.getRange(free, 1, 1, 5).setValues([['так', 'кредит готівкою', 'опис банку', 'надходження', 'Інші надходження']]);
  eq(by(env2, imp(env2, [[CASH, 2600, '2027-03-08']]).ids[0]).c, 'Інші надходження'); eq(names(env2).indexOf(CASH), -1);
});

t('відсотки: «Комісії й відсотки банку», вписують M, строк переходить на наступні 13 днів; часткове погашення зменшує залишок і відсотки; останнє закриває', () => {
  const env = setup(), c = env.ctx;
  imp(env, [[CASH, 2600, '2027-03-08']]);
  kit.freeze(env, at('2027-03-21'));
  const a = imp(env, [[INT, -67.6, '2027-03-21', '00:05']]), o = by(env, a.ids[0]);
  eq([o.c, o.e, o.b, o.f], [FEE, FACT, 67.6, '🏦 Банківські комісії']); assert.ok(o.d.indexOf('[Регулярний]') < 0, 'відсотки в борг не йдуть: ' + o.d);
  eq(brief(env, CASH).slice(4, 6), [2600, 67.6]); eq(a.rep.partsFees, [CASH]); assert.ok(/💵 Кредит готівкою на 13 днів: відсотки за період \(M\) узято з першого списання банку/.test(a.tg), a.tg);
  eq(plans(env, CASH), [['2027-04-03', 2667.6, '[Регулярний] ' + CASH + ': 04.2027']], 'план березня пішов, новий через 13 днів від списання: тіло й відсотки');
  eq(R(env, CASH).slice(16, 18), [0, 2600], 'відсотки залишку не зменшують');
  kit.freeze(env, at('2027-03-25'));
  const b = imp(env, [[PART, -1000, '2027-03-25']]), p = by(env, b.ids[0]);
  eq([p.c, p.e, p.d.indexOf('[Регулярний] ' + CASH + ': 03.2027 · ')], [PARTS, FACT, 0]);
  eq(R(env, CASH).slice(16, 18), [1000, 1600]); eq(plans(env, CASH), [['2027-04-03', 1641.6, '[Регулярний] ' + CASH + ': 04.2027']], '1 600 і відсотки з 1 600');
  eq(c.regLimits_(env.ss).find(l => l.name === LIM).used, 1600);
  // строк минув, списання ще не імпортовано: план на найближчий наступний строк, а не в минулому
  kit.freeze(env, at('2027-04-05')); c.regPlansSync_(env.ss); kit.recalc(env);
  eq(plans(env, CASH).map(y => y[0]), ['2027-04-16']);
  const z = imp(env, [[PAY, -1600, '2027-04-05']]);
  eq(z.rep.partsClosed, [CASH]); eq(brief(env, CASH)[8], '2027-04-05'); eq(plans(env, CASH), []); assert.ok(/^✓ закрито 05\.04\.2027/.test(R(env, CASH)[9]), R(env, CASH)[9]);
  assert.ok(by(env, z.ids[0]).d.indexOf('[Регулярний] ' + CASH + ': 04.2027 · ') === 0);
});

t('ставка з минулої позики: нова одразу з відсотками в плані; погашена в цьому ж імпорті рядка не отримує; ще одна поверх відкритої збільшує рядок', () => {
  const env = setup();
  const x = imp(env, [[CASH, 3100, '2027-01-12'], [INT, -80.6, '2027-01-25', '00:05'], [PART, -1150, '2027-01-28'], [PAY, -1950, '2027-02-03'], [CASH, 2600, '2027-03-08']]);
  eq(x.ids.map(i => by(env, i).c), [LOAN, FEE, PARTS, PARTS, LOAN]);
  eq(names(env).filter(y => y.indexOf('Кредит готівкою') === 0), [CASH], 'перша позика вже повернута: рядок один');
  assert.ok(by(env, x.ids[2]).d.indexOf('[Регулярний]') < 0 && by(env, x.ids[3]).d.indexOf('[Регулярний]') < 0, 'її погашення без тегу: борг уже закритий');
  eq(brief(env, CASH), [2600, 21, '2027-03-08', 'кредит', 2600, 67.6, CASH, LIM, '']);
  eq(plans(env, CASH), [['2027-03-21', 2667.6, '[Регулярний] ' + CASH + ': 03.2027']]);
  assert.ok(/план на 21\.03: 2 667,60 ₴ \(тіло й відсотки за 13 дн\. за ставкою минулої позики\)\. Не погасите: строк сам перейде на наступні 13 дн\./.test(x.html), x.html);
  assert.ok(Math.abs(env.ctx.cashRate_(J(env), CASH) - 0.002) < 1e-9);
  const y = imp(env, [[CASH, 900, '2027-03-09']]);
  eq(brief(env, CASH).slice(0, 6), [3500, 21, '2027-03-08', 'кредит', 3500, 67.6]); eq(y.rep.cash[0].have, true); assert.ok(/Відкритий рядок <b>Кредит готівкою на 13 днів<\/b> на «💳 Платежі» став більшим/.test(y.tg), y.tg);
  eq(names(env).filter(z => z.indexOf('Кредит готівкою') === 0), [CASH]);
  // «Повне погашення» без назви (це про «Розстрочку на картку») рядок кредиту готівкою не закриває, хоч сума та сама
  const z = imp(env, [[FULL, -3500, '2027-03-09', '15:00']]);
  eq(brief(env, CASH)[8], ''); eq(z.rep.partsClosed, []); eq(z.rep.noDebt.map(q => q.kind), ['final']);
  // позика, давніша за 62 дні: лише категорії
  const oldEnv = setup(); imp(oldEnv, [[CASH, 3100, '2026-12-19']]); eq(names(oldEnv).indexOf(CASH), -1);
});

t('нова позика після повернутої: той самий рядок стає її рядком (нова сума, «З», відсотки за ставкою минулої, «Закрито» стерто); взята й повернута одним імпортом: рядок не чіпаємо', () => {
  const env = setup();
  imp(env, [[CASH, 2600, '2027-02-20']]); imp(env, [[INT, -67.6, '2027-03-05', '00:05']]); imp(env, [[PAY, -2600, '2027-03-06']]);
  eq([brief(env, CASH)[2], brief(env, CASH)[8]], ['2027-02-20', '2027-03-06']);
  const x = imp(env, [[CASH, 1300, '2027-03-09']]);
  eq(names(env).filter(y => y.indexOf('Кредит готівкою') === 0), [CASH], 'другого рядка немає');
  eq(brief(env, CASH), [1300, 22, '2027-03-09', 'кредит', 1300, 33.8, CASH, LIM, '']);
  eq(plans(env, CASH), [['2027-03-22', 1333.8, '[Регулярний] ' + CASH + ': 03.2027']]); eq(R(env, CASH).slice(16, 18), [0, 1300], 'погашення минулої позики в цю не рахуються');
  assert.ok(/Рядок <b>Кредит готівкою на 13 днів<\/b> \(попередню таку позику повернуто\) тепер про цю: план на 22\.03: 1 333,80 ₴ \(тіло й відсотки за 13 дн\. за ставкою минулої позики\)/.test(x.tg), x.tg);
  const p = imp(env, [[PART, -350, '2027-03-09', '18:00']]); assert.ok(by(env, p.ids[0]).d.indexOf('[Регулярний] ' + CASH + ': 03.2027 · ') === 0); eq(R(env, CASH).slice(16, 18), [350, 950]);
  const e2 = setup(); imp(e2, [[CASH, 2600, '2027-02-20']]);
  imp(e2, [[PAY, -2600, '2027-03-06'], [CASH, 1300, '2027-03-08'], [PAY, -1300, '2027-03-09']]);
  eq([brief(e2, CASH)[0], brief(e2, CASH)[2], brief(e2, CASH)[8]], [2600, '2027-02-20', '2027-03-06']); eq(plans(e2, CASH), []);
});

t('крок 54: червоні надходження й відсотки отримують категорії; хибний щомісячний рядок з погашення стає рядком відкритої позики, а без неї закривається', () => {
  const state = env => {
    const ids = old(env, [['2027-01-12', 3100, RED, CASH + ' · надходження', DRAFT, CASH], ['2027-01-25', -80.6, RED, INT, DRAFT, INT, '00:05'],
      ['2027-01-28', -1150, PARTS, PART, FACT, PART], ['2027-02-03', -1950, PARTS, '[Регулярний] ' + CASH + ': 02.2027 · ' + PAY, FACT, PAY]]);
    const r = 5 + names(env).findIndex(x => !x);
    reg(env).getRange(r, 1, 1, 14).setValues([[CASH, PARTS, 1950, 3, 'щомісяця', env.Utilities.parseDate('2027-02-03', TZ, 'yyyy-MM-dd'), '', '', 'так', '', 'розстрочка', '', '', CASH]]);
    return ids;
  };
  // 1) позику повернуто, нової немає: рядок закрито днем останнього погашення, його план зникає
  const done = setup(), ids = state(done);
  done.ctx.regPlansSync_(done.ss); kit.recalc(done);
  eq(plans(done, CASH).map(y => [y[0], y[1]]), [['2027-04-03', 1950]], 'до кроку: хибний план (березневий «сплачено» погашенням 03.02)');
  const rep = step54(done);
  eq(ids.map(i => [by(done, i).c, by(done, i).e]), [[LOAN, FACT], [FEE, FACT], [PARTS, FACT], [PARTS, FACT]]);
  eq(brief(done, CASH)[8], '2027-02-03'); eq(plans(done, CASH), []);
  assert.ok(/💵 «Кредит готівкою»: надходжень, які тепер «Отримано в борг \/ кредит» \(не ваші гроші, у «мої» не йдуть\): 1; списань відсотків, які тепер «Комісії й відсотки банку»: 1\./.test(rep), rep);
  assert.ok(/💵 Позику повернуто, рядок закрито: «Кредит готівкою на 13 днів» \(03\.02\)/.test(rep), rep);
  eq(K(done.ctx, 'STEPS').find(x => x.v === 54).done(done.ss), true); assert.strictEqual(done.ctx.schemaTick_(done.ss), false, 'удруге не йде');
  // 2) є ще відкрита позика: той самий рядок стає її рядком (вид, сума, «З», відсотки за ставкою минулої, ліміт), план на день строку
  const open = setup(); state(open);
  const more = old(open, [['2027-03-08', 2600, RED, CASH + ' · надходження', DRAFT, CASH]]);
  const rep2 = step54(open);
  eq([by(open, more[0]).c, by(open, more[0]).e], [LOAN, FACT]);
  eq(brief(open, CASH), [2600, 21, '2027-03-08', 'кредит', 2600, 67.6, CASH, LIM, '']);
  eq(plans(open, CASH), [['2027-03-21', 2667.6, '[Регулярний] ' + CASH + ': 03.2027']]);
  eq(R(open, CASH).slice(16, 18), [0, 2600], 'погашення минулої позики (до «З») у цю не рахуються');
  assert.ok(/💵 «Кредит готівкою на 13 днів»: відкрита позика 2 600 ₴ від 08\.03 \(рядок був щомісячним боргом 1 950,00 ₴ з погашення минулої позики\)\. Тепер один план на 21\.03: 2 667,60 ₴ \(тіло й відсотки за ставкою минулої позики\)/.test(rep2), rep2);
  // 3) рядка не було: відкрита позика отримує новий
  const none = setup(); old(none, [['2027-03-08', 2600, RED, CASH + ' · надходження', DRAFT, CASH]]); step54(none);
  eq(brief(none, CASH), [2600, 21, '2027-03-08', 'кредит', 2600, '', CASH, LIM, '']); eq(plans(none, CASH).map(y => y[0]), ['2027-03-21']);
});

/* ---------- «Розстрочка на картку»: умови з історії, зв'язок з операцією, повне погашення ---------- */

// минулі позики: 9 000 → 3 × 3 180; 800 → 848 одним «Повним погашенням» (усюди разом 106 % суми)
const HIST = [[CARD, 9000, '2026-09-08'], [NEXT, -3180, '2026-10-08'], [NEXT, -3180, '2026-11-09'], [FULL, -3180, '2026-12-08'], [CARD, 800, '2026-12-19', '20:00'], [FULL, -848, '2026-12-27', '14:00']];

t('B-62: платіж і сума з комісією нової позики за минулими (3 платежі, 106 %), примітка «≈» і «Стан» просять звірити; збіглося з погашенням чи ви вписали своє: примітка зникає', () => {
  const env = setup(), c = env.ctx;
  imp(env, HIST);
  eq(c.loanTerms_(J(env)), { ratio: 1.06, n: 3 });
  const x = imp(env, [[CARD, 6600, '2027-03-08']]);
  eq(brief(env, CARD).slice(0, 5), [2332, 8, '2027-04-08', 'розстрочка', 6996]);
  assert.ok(note(env, CARD).indexOf('≈ Платіж (C) і «Суму всього» (L) таблиця порахувала за вашими минулими позиками: 3 платежі, разом 106 % суми.') === 0, note(env, CARD));
  assert.ok(/≈ платіж і сума за вашими минулими позиками: звірте з Mono → «Кредити»$/.test(R(env, CARD)[9]), R(env, CARD)[9]);
  eq(plans(env, CARD).map(y => [y[0], y[1]]), [['2027-04-08', 2332]]); eq(R(env, CARD).slice(16, 19), [0, 6996, 3]);
  [x.html, x.tg].forEach(s => assert.ok(/💳 «Розстрочка на картку» 6 600 ₴ \(08\.03\): позика, у «мої» не йде\. Рядок боргу <b>Розстрочка на картку<\/b>: платіж 2 332,00 ₴ × 3, разом з комісією 6 996,00 ₴ \(≈ за вашими минулими позиками: звірте з Mono → «Кредити»\)/.test(s), s));
  eq(morning(env).alerts.filter(a => /впишіть на «💳 Платежі»/.test(a)), [], 'платіж є: «впишіть» не просимо');
  // перше погашення рівно на цю суму: приблизне підтвердилось
  const p = imp(env, [[NEXT, -2332, '2027-03-09']]);
  assert.ok(by(env, p.ids[0]).d.indexOf('[Регулярний] ' + CARD + ': ') === 0); eq(note(env, CARD), ''); eq(p.rep.partsFill, []); assert.ok(R(env, CARD)[9].indexOf('≈') < 0, R(env, CARD)[9]);
  // інша сума погашення: платіж береться з нього, примітка лишається (суму всього звіряти далі)
  const e2 = setup(); imp(e2, HIST); imp(e2, [[CARD, 6600, '2027-03-08']]);
  const q = imp(e2, [[NEXT, -1166, '2027-03-09']]);
  eq([brief(e2, CARD)[0], q.rep.partsFill, note(e2, CARD).indexOf('≈')], [1166, [CARD], 0]);
  // ви вписали свій платіж: примітка зникає одразу
  const e3 = setup(); imp(e3, HIST); imp(e3, [[CARD, 6600, '2027-03-08']]);
  reg(e3).getRange('C' + rowOf(e3, CARD)).setValue(2450); eq(e3.ctx.loanEstEdit_(reg(e3).getRange('C' + rowOf(e3, CARD))), 1); eq(note(e3, CARD), '');
  eq(e3.ctx.loanEstEdit_(reg(e3).getRange('D' + rowOf(e3, CARD))), 0, 'інша колонка: не про це');
  // історії немає чи вона різна: як у 0.5.26 (платіж порожній), але борг уже в підсумку: «Лишилось» = позика
  const e4 = setup(), y = imp(e4, [[CARD, 6600, '2027-03-08']]);
  eq(brief(e4, CARD).slice(0, 5), ['', 8, '2027-04-08', 'розстрочка', 6600]); eq(note(e4, CARD), ''); eq(R(e4, CARD).slice(16, 20), [0, 6600, '', '⚠️ впишіть платіж (C): без нього в прогнозі цього боргу немає']);
  assert.ok(/впишіть на «💳 Платежі», у «Борги й частини», платіж на місяць/.test(y.tg), y.tg);
  eq(e4.ctx.regDebts_(e4.ss).filter(d => d.name === CARD).map(d => [d.left, d.monthly]), [[6600, 0]]); eq(e4.ctx.regLimits_(e4.ss).find(l => l.name === 'Mono: частинами й розстрочка').used, 6600);
  eq(e4.ctx.loanTerms_([]), null);
});

t('B-65: нова позика не «впізнає» себе в чужому рядку зі схожою сумою; «Повне погашення» закриває позику з найближчим залишком; дві з однаковим платежем: спершу давніша', () => {
  const env = setup(), c = env.ctx;
  const a = imp(env, [[CARD, 6600, '2027-03-02']]), b = imp(env, [[CARD, 5200, '2027-03-05']]);   // 5 200 у межах 98–160 % від рядка на 6 600
  eq(names(env).filter(y => y.indexOf(CARD) === 0), [CARD, CARD + ' (2)']); eq([brief(env, CARD)[4], brief(env, CARD + ' (2)')[4]], [6600, 5200]);
  eq(JSON.parse(env.docProps.getProperty('loan_ids')), { [CARD]: a.ids[0], [CARD + ' (2)']: b.ids[0] });
  // та сама операція ще раз (рядок журналу стерли): рядок той самий, без третього
  const again = c.planImport_({ items: [{ id: a.ids[0], time: 1, amount: 660000, description: CARD, mcc: 4829 }], journal: [], logged: new Set(), rules: c.readRules_(env.ss), dateOf: () => '2027-03-02', timeOf: () => '',
    acc: { name: 'Mono Чорна *0001', kind: 'основна картка', who: '' }, types: c.catTypes_(env.ss), autoFact: true, debts: c.regDebtsForBank_(env.ss), today: '2027-03-10', loanIds: JSON.parse(env.docProps.getProperty('loan_ids')) });
  eq([again.newDebts.length, again.loans[0].name, again.loans[0].have], [0, CARD, true]);
  // «Повне погашення» 5 512 = 5 200 × 1,06: це друга позика, не перша (перша давніша й теж «у межах»)
  const z = imp(env, [[FULL, -5512, '2027-03-09']]);
  eq(z.rep.partsClosed, [CARD + ' (2)']); eq([brief(env, CARD)[8], brief(env, CARD + ' (2)')[8]], ['', '2027-03-09']);
  // рядок, який ви додали самі (з комісією в «Сумі всього») і ще ні з чим не зв'язаний: позика його впізнає, як і раніше
  const own = setup(), r = 5 + names(own).findIndex(x => !x);
  reg(own).getRange(r, 1, 1, 14).setValues([['Готівка на ремонт', PARTS, 2332, 8, 'щомісяця', own.Utilities.parseDate('2027-04-08', TZ, 'yyyy-MM-dd'), '', '', 'так', '', 'розстрочка', 6996, '', CARD]]);
  own.ctx.regPlansSync_(own.ss);
  const o1 = imp(own, [[CARD, 6600, '2027-03-08']]); eq([o1.rep.loans[0].name, o1.rep.loans[0].have], ['Готівка на ремонт', true]);
  const o2 = imp(own, [[CARD, 6600, '2027-03-09']]); eq([o2.rep.loans[0].name, o2.rep.loans[0].have], [CARD, false], 'друга така сама позика: уже свій рядок');
  // дві позики з однаковим платежем: погашення без назви йде в ту, чий несплачений місяць раніший
  const two = setup(); imp(two, HIST);
  imp(two, [[CARD, 6600, '2027-02-20'], [CARD, 6600, '2027-03-05']]);
  eq([brief(two, CARD).slice(0, 3), brief(two, CARD + ' (2)').slice(0, 3)], [[2332, 20, '2027-03-20'], [2332, 5, '2027-04-05']]);
  const p1 = imp(two, [[NEXT, -2332, '2027-03-09']]); assert.ok(by(two, p1.ids[0]).d.indexOf('[Регулярний] ' + CARD + ': 03.2027') === 0, by(two, p1.ids[0]).d); eq(p1.rep.noDebt, []);
});

t('B-67: «впишіть платіж» і «немає вільного рядка» приходять і з вимкненим модулем «Борги й розстрочки»; підсумки боргів і ліміти: лише з ним', () => {
  const env = setup(), c = env.ctx;
  imp(env, [[CARD, 6600, '2027-03-08']]);
  c.modSet_(env.ss, 'debts', false);
  let m = morning(env);
  assert.ok(/💳 <b>Розстрочка на картку<\/b> \(6 600 ₴\): впишіть на «💳 Платежі», у «Борги й частини», платіж на місяць, а потім скільки лишилось/.test(m.alerts.join('\n')), m.alerts.join('\n')); eq(m.lines, [], 'підсумку «🤝 Борги» без модуля немає');
  c.modSet_(env.ss, 'debts', true); m = morning(env);
  assert.ok(/🤝 Борги: я винен 6 600 ₴/.test(m.lines.join('\n')), m.lines.join('\n'));
  const full = setup();
  reg(full).getRange('A5:P54').setValues(Array.from({ length: 50 }, (y, i) => ['Свій ' + i, 'Продукти', 100 + i, 20, 'щомісяця', '', '', '', 'ні', '', '', '', '', '', '', '']));
  for (let r = 5; r < 55; r++) reg(full).getRange(r, 1).setNote('');
  imp(full, [[CASH, 2600, '2027-03-08']]); full.ctx.modSet_(full.ss, 'debts', false);
  assert.ok(/💳 Немає вільного рядка для покупок частинами: <b>Кредит готівкою на 13 днів<\/b>/.test(morning(full).alerts.join('\n')), morning(full).alerts.join('\n'));
  reg(full).getRange('A20:V20').clearContent(); full.ctx.regPlansSync_(full.ss);
  eq(brief(full, CASH), [2600, 21, '2027-03-08', 'кредит', 2600, '', CASH, LIM, ''], 'звільнили рядок: позика готівкою з\'явилась з видом, сумою й лімітом');
});

t('крок 54, «Розстрочка на картку» з 0.5.26: рядки без платежу отримують зв\'язок з операцією, платіж і суму з комісією; «Суму всього», яку вписали ви, не чіпає', () => {
  const env = setup(), c = env.ctx;
  old(env, HIST.map(x => [x[2], x[1], x[1] > 0 ? LOAN : PARTS, x[0], FACT, x[0], x[3]]));
  const ins = old(env, [['2027-02-16', 6600, LOAN, CARD + ' · надходження', FACT, CARD], ['2027-03-02', 4200, LOAN, CARD + ' · надходження', FACT, CARD]]);
  const D = k => env.Utilities.parseDate(k, TZ, 'yyyy-MM-dd'), r = 5 + names(env).findIndex(x => !x);
  reg(env).getRange(r, 1, 2, 14).setValues([[CARD, PARTS, '', 16, 'щомісяця', D('2027-03-16'), '', '', 'так', '', 'розстрочка', 6600, '', CARD],
    [CARD + ' (2)', PARTS, '', 2, 'щомісяця', D('2027-04-02'), '', '', 'так', '', 'розстрочка', 4500, '', CARD]]);   // у другому «Суму всього» вже вписали ви
  const rep = step54(env);
  eq(JSON.parse(env.docProps.getProperty('loan_ids')), { [CARD]: ins[0] }, 'другий рядок з вашою сумою з операцією не зв\'язано');
  eq(brief(env, CARD).slice(0, 5), [2332, 16, '2027-03-16', 'розстрочка', 6996]); assert.ok(note(env, CARD).indexOf('≈ ') === 0);
  eq(brief(env, CARD + ' (2)').slice(0, 5), ['', 2, '2027-04-02', 'розстрочка', 4500]); eq(note(env, CARD + ' (2)'), '');
  eq(plans(env, CARD).map(y => [y[0], y[1]]), [['2027-03-16', 2332], ['2027-04-16', 2332]]);
  assert.ok(/💳 «Розстрочка на картку»: платіж і сума з комісією за вашими минулими позиками \(3 платежі, разом 106 % суми\): Розстрочка на картку: 2 332,00 ₴ × 3, разом 6 996,00 ₴\. ≈ Звірте з Mono/.test(rep), rep);
});

t('крок 54, решта: правила «Google» і «Apple», стара чернетка отримує категорію; запропоноване правило для людини з кількома планами зникає; опис модуля оновлено', () => {
  const env = setup(), c = env.ctx, rs = env.ss.getSheetByName('Правила'), set = env.ss.getSheetByName('Налаштування');
  const v = rs.getRange('A5:E204').getValues().filter(x => x[1] && !(/^google/.test(x[1]) || String(x[1]) === '5818'));
  rs.getRange('A5:G204').clearContent(); rs.getRange(5, 1, v.length, 5).setValues(v);
  rs.getRange(5 + v.length, 1, 2, 5).setValues([['✨ нове, підтвердіть', 'Олена К.', 'опис банку', 'усі', 'Повернення боргу'], ['✨ нове, підтвердіть', 'HOMEMAX', 'опис банку', 'усі', 'Дім і побут']]);
  const ids = old(env, [['2027-03-04', -405, '', 'Google', DRAFT, 'Google'], ['2027-02-27', -1900, PARTS, '[Регулярний] Крісло тест: 02.2027 · Олена К.', FACT, 'Олена К.'],
    ['2027-02-20', -870, 'Повернення боргу', 'Олена К. · «борг»', FACT, 'Олена К.'], ['2027-02-18', -640, 'Дім і побут', 'HOMEMAX', FACT, 'HOMEMAX']]);
  env.ss.getSheetByName('Журнал').getRange(J(env).find(o => o.bank[0] === ids[0]).row, 28).setValue(7372);
  const mrow = 44 + K(c, 'MODS').findIndex(m => m.id === 'debts'); set.getRange(mrow, 3).setValue('старий опис');
  const rep = step54(env), texts = rs.getRange('A5:E204').getValues().filter(x => x[1]).map(x => x[1]);
  eq([by(env, ids[0]).c, by(env, ids[0]).e], ['Підписки', FACT]);
  eq([texts.indexOf('Олена К.'), texts.indexOf('HOMEMAX') >= 0, texts.indexOf('google, apple') >= 0, texts.indexOf('5818') >= 0], [-1, true, true, true], 'магазин з однією категорією лишається пропозицією');
  assert.ok(/тривоги про позику без платежу й брак рядків приходять і без модуля/.test(set.getRange(mrow, 3).getValue()), set.getRange(mrow, 3).getValue());
  assert.ok(/«Правила»: «Google», «Apple» і MCC 5818 тепер «Підписки»/.test(rep) && /прибрано запропоновані правила для людей, яким ви платите за кількома планами[^:]*: Олена К\. → Повернення боргу\./.test(rep) && /опис модулів оновлено/.test(rep), rep);
  // нове правило для такої людини більше не пропонується; для магазину пропонується, як і раніше
  c.learnRule_(env.ss, 'Олена К.', 'Подарунки', '2027-03-10', 4829, -300); c.learnRule_(env.ss, 'PETHOUSE тест', 'Тварини', '2027-03-10', 5995, -300);
  const now = rs.getRange('A5:E204').getValues().filter(x => x[1]).map(x => x[1]);
  eq([now.indexOf('Олена К.'), now.indexOf('PETHOUSE тест') >= 0], [-1, true]);
});

console.log(n + ' tests passed');
