// Борги на «Регулярних» (версія 30): вид, сума всього, комісія, графік до останнього платежу, ліміти, бюджети, рядки з банку, перенесення зі старого аркуша «Борги».
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock');
const K = (c, s) => vm.runInContext(s, c);
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const TZ = 'Europe/Kiev';

function setup() {
  const env = makeEnv();
  env.ss.insertSheet('Аркуш1');
  env.ctx.setupTemplate();
  env.ctx.modSet_(env.ss, 'debts', true);
  return env;
}
const rule = (o) => Object.assign({ i: 0, name: 'Банк', cat: 'Кредит / розстрочка', amt: 2600, day: 10, per: 'щомісяця', from: '', to: '', who: '', on: true, ex: false,
  kind: 'кредит', debt: true, budget: false, total: 9100, fee: 0, bank: '', lim: '', closed: '' }, o);
const fact = (key, d, b, o) => Object.assign({ row: 900 + Math.floor(Math.random() * 1e6), key: key, d: d, e: '✅ факт', m: 0, o: b, b: b, c: 'Кредит / розстрочка', g: '', blank: false }, o);
const W = (c, rules, rows, today, horizon) => c.regWanted_(rules, rows, today, horizon || '2026-12-31');
/** Вільний рядок «Регулярних» (після прикладів) і запис A…P. */
function put(env, vals) {
  const r = env.ss.getSheetByName('Регулярні'), i = r.getRange('A5:A54').getValues().findIndex(x => !x[0]);
  const row = vals.concat(Array(16 - vals.length).fill(''));
  r.getRange(5 + i, 1, 1, 16).setValues([row]);
  return 5 + i;
}
const rowOf = (env, name) => 5 + env.ss.getSheetByName('Регулярні').getRange('A5:A54').getValues().findIndex(x => x[0] === name);
const today = env => env.Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');

t('pure: plans from the first payment until the debt is paid, the last one is the remainder, then the schedule goes on past the horizon', () => {
  const c = setup().ctx;
  let w = W(c, [rule()], [], '2026-11-25');
  assert.strictEqual(w.want.length, 1, '10.11 уже минуло без факту');
  assert.strictEqual(JSON.stringify([w.want[0].key, w.want[0].date, w.want[0].amount]), JSON.stringify(['[Регулярний] Банк: 12.2026', '2026-12-10', 2600]));
  let s = w.state[0];
  assert.strictEqual(JSON.stringify([s.left, s.count, s.last, s.lastAmt, s.next]), JSON.stringify([9100, 4, '2027-03-10', 1300, '2026-12-10']));
  const cells = c.regDebtCells_(rule(), s);
  assert.strictEqual(JSON.stringify(cells), JSON.stringify([0, 9100, 4, '4 платежі · останній 10.03.2027 (1 300 ₴)', '▱▱▱▱▱▱▱▱▱▱ 0 з 4']));
  // сплачено з тегом (як пише скрипт): останній платіж: залишок
  w = W(c, [rule({ total: 4000 })], [fact('2026-11-10', '[Регулярний] Банк: 11.2026', 2600)], '2026-11-05');
  assert.strictEqual(w.want.length, 1); assert.strictEqual(w.want[0].amount, 1400, 'залишок');
  assert.ok(w.paid.indexOf('[Регулярний] Банк: 11.2026') >= 0, 'план листопада прибрати');
  assert.strictEqual(w.state[0].paidYm, '2026-11');
  // старі коментарі «[Борг] …» теж рахуються; усе сплачено: планів немає
  w = W(c, [rule({ total: 2600 })], [fact('2026-10-10', '[Борг] Банк', 2600)], '2026-11-05');
  assert.strictEqual(w.want.length, 0); assert.strictEqual(w.state[0].left, 0);
  assert.strictEqual(c.regDebtCells_(rule({ total: 2600 }), w.state[0])[3], '✓ сплачено');
  // закрито (P): планів немає, залишок 0
  w = W(c, [rule({ closed: '2026-11-01' })], [], '2026-11-05');
  assert.strictEqual(w.want.length, 0); assert.strictEqual(w.state[0].left, 0);
  // старт пізніше: у горизонті нічого, графік від «З»
  w = W(c, [rule({ from: '2027-01-10' })], [], '2026-11-05');
  assert.strictEqual(w.want.length, 0); assert.strictEqual(w.state[0].count, 4); assert.strictEqual(w.state[0].last, '2027-04-10');
  // інший борг з подібною назвою не рахується
  w = W(c, [rule()], [fact('2026-11-10', '[Регулярний] Банкір: 11.2026', 500)], '2026-11-25');
  assert.strictEqual(w.state[0].paid, 0);
  // без суми всього: плани як звичайний платіж, «⚠️ впишіть»
  w = W(c, [rule({ total: 0 })], [], '2026-11-25');
  assert.strictEqual(w.want.length, 1); assert.strictEqual(w.state[0].left, null);
  assert.ok(/впишіть «Суму всього»/.test(c.regDebtCells_(rule({ total: 0 }), w.state[0])[3]));
});

t('pure: «розстрочка» with your commission: plan = payment + commission, paid without commission reduces the remainder; a fact of the same category ±5 days and ±25 % closes the month; a fact tagged for another rule does not', () => {
  const c = setup().ctx, inst = rule({ kind: 'розстрочка', amt: 900, fee: 150, total: 2700, from: '2026-11-03', day: 3 });
  let w = W(c, [inst], [fact('2026-11-03', '[Регулярний] Банк: 11.2026 · Погашення', 1050)], '2026-11-25');
  assert.strictEqual(w.want[0].amount, 1050); assert.strictEqual(w.state[0].left, 1800); assert.strictEqual(w.state[0].count, 2);
  assert.strictEqual(w.state[0].lastAmt, 1050);
  // без тегу, але та сама категорія, дата й сума: місяць сплачено
  w = W(c, [rule({ from: '2026-11-01' })], [fact('2026-11-12', 'кредит', 2600)], '2026-11-25');
  assert.strictEqual(w.state[0].paidYm, '2026-11'); assert.strictEqual(w.state[0].left, 6500);
  // такий самий факт з тегом іншого правила: не наш
  w = W(c, [rule({ from: '2026-11-01' })], [fact('2026-11-12', '[Регулярний] Інший: 11.2026', 2600)], '2026-11-25');
  assert.strictEqual(w.state[0].paid, 0);
  // факт боргу не закриває звичайне правило тієї ж категорії
  const pay = rule({ i: 1, name: 'Звичайний', kind: 'платіж', debt: false, total: 0, day: 12, from: '' });
  w = W(c, [pay, rule({ from: '2026-11-01' })], [fact('2026-11-12', '[Регулярний] Банк: 11.2026', 2600)], '2026-11-25');
  assert.strictEqual(w.state[0].left, 6500, 'борг забрав свій факт'); assert.strictEqual(w.state[1].paidYm, '', 'звичайному не дістався');
  assert.strictEqual(c.regPays_(1) + c.regPays_(3) + c.regPays_(5) + c.regPays_(11) + c.regPays_(22), 'платіжплатежіплатежівплатежівплатежі');
});

t('sheet: columns K…U and the limits table W…AC; part payments get commission 0 and the category by kind; plans tagged «[Регулярний] Назва: мм.рррр»; Q…U written by the script; «Головне» sums the remainders', () => {
  const env = setup(), c = env.ctx, r = env.ss.getSheetByName('Регулярні');
  assert.strictEqual(r.getRange('K4').getValue(), 'Вид'); assert.strictEqual(r.getRange('U4').getValue(), 'Прогрес');
  assert.strictEqual(JSON.stringify(r.getRange('W5:W7').getValues().map(x => x[0])), JSON.stringify(['Mono: частинами й розстрочка', 'Mono: кредит готівкою', 'Усі мої борги']));
  assert.ok(/"частинами"/.test(r.getRange('Z5').getFormula()) && /"розстрочка"/.test(r.getRange('Z5').getFormula()), r.getRange('Z5').getFormula());
  assert.ok(/^=IF\(\$W7="","",SUM\(\$R\$5:\$R\$54\)-SUMIFS\(\$R\$5:\$R\$54,\$K\$5:\$K\$54,"позика: мені винні"\)\)$/.test(r.getRange('Z7').getFormula()), r.getRange('Z7').getFormula());
  assert.ok(/не сходиться з Mono/.test(r.getRange('AB5').getFormula()) && !/не сходиться/.test(r.getRange('AB8').getFormula()));
  assert.ok(/\*10>=N\(\$X8\)\*9/.test(r.getRange('AB8').getFormula()), 'без десяткових дробів у формулі');
  assert.strictEqual(JSON.stringify(r.getRange('K5').getDataValidation().spec.list), JSON.stringify(K(c, 'REG_KINDS')));
  assert.ok(r.isColumnHiddenByUser(31) && r.isColumnHiddenByUser(42) && !r.isColumnHiddenByUser(14) && !r.isColumnHiddenByUser(23), 'службові AE…AP сховані, N і W на виду');
  const a = put(env, ['Навушники', '', 1250, 12, 'щомісяця', '', '', '', 'так', '', 'частинами', 5000, 77, 'TECHNOMIX']);
  const b = put(env, ['Телефон', '', 1000, 3, 'щомісяця', '', '', '', 'так', '', 'розстрочка', 6000, 150]);
  put(env, ['Іван', '', 500, 20, 'щомісяця', '', '', '', 'так', '', 'позика: мені винні', 2000]);
  c.regPlansSync_(env.ss);
  const A = rowOf(env, 'Навушники'), B = rowOf(env, 'Телефон'), L = rowOf(env, 'Іван');
  assert.ok(a && b);
  assert.strictEqual(r.getRange('B' + A).getValue(), 'Кредит / розстрочка', 'категорія за видом'); assert.strictEqual(r.getRange('M' + A).getValue(), 0, 'частинами: комісія 0');
  assert.strictEqual(r.getRange('B' + L).getValue(), 'Мені повернули борг');
  assert.strictEqual(r.getRange('M' + B).getValue(), 150, 'розстрочка: ваша комісія');
  const plans = c.readJournal_(env.ss).filter(o => ['🔁 план регулярний', '⏳ чекаємо'].indexOf(o.e) >= 0 && o.d.indexOf('[Регулярний] ') === 0);
  assert.ok(plans.some(o => /^\[Регулярний\] Телефон: \d\d\.\d{4}$/.test(o.d) && o.b === 1150), JSON.stringify(plans.map(o => [o.d, o.b])));
  assert.ok(plans.some(o => o.d.indexOf('[Регулярний] Навушники:') === 0 && o.b === 1250));
  assert.ok(plans.some(o => o.d.indexOf('[Регулярний] Іван:') === 0 && o.c === 'Мені повернули борг'));
  assert.ok(plans.every(o => (o.e === '⏳ чекаємо') === (o.d.indexOf('[Регулярний] Іван:') === 0)), 'мені винні: чекаємо, а не є (0.9.0)');
  const q = r.getRange('Q' + B + ':U' + B).getValues()[0];
  assert.strictEqual(q[1], 6000); assert.ok(/платеж/.test(q[3]) && /▱/.test(q[4]), JSON.stringify(q));
  assert.ok(/лишилось 6 000 ₴/.test(r.getRange('J' + B).getValue()), r.getRange('J' + B).getValue());
  const m = env.ss.getSheetByName('Головне'), v = m.getRange('A1:B120').getValues(), f = m.getRange('A1:B120').getFormulas();
  const i = v.findIndex(x => x[0] === 'Борги: я винен (залишок)');
  assert.strictEqual(f[i][1], "=SUM('Регулярні'!$R$5:$R$54)-SUMIFS('Регулярні'!$R$5:$R$54,'Регулярні'!$K$5:$K$54,\"позика: мені винні\")");
  assert.strictEqual(f[i + 1][1], "=SUMIFS('Регулярні'!$R$5:$R$54,'Регулярні'!$K$5:$K$54,\"позика: мені винні\")");
  // закрито: плани зникають, рядок блідий
  r.getRange('P' + B).setValue(env.Utilities.parseDate(today(env), TZ, 'yyyy-MM-dd'));
  c.regPlansSync_(env.ss);
  const B2 = rowOf(env, 'Телефон');
  assert.ok(!c.readJournal_(env.ss).some(o => o.d.indexOf('[Регулярний] Телефон:') === 0 && o.key >= today(env)), 'закрито: майбутніх планів немає');
  assert.ok(/✓ закрито/.test(r.getRange('J' + B2).getValue()) && r.getRange('A' + B2).getFontStyles()[0][0] === 'italic');
  // рядок без суми: підказка
  const x = put(env, ['Без суми', 'Продукти', '', 5]);
  c.regPlansSync_(env.ss);
  assert.strictEqual(r.getRange('J' + rowOf(env, 'Без суми')).getValue(), '⚠️ впишіть суму (C)');
  assert.ok(x);
});

t('budget per month: the sum goes to «Довідник», F (and «Хто» to G); no plans in the journal; «Стан» shows the month and this week; removed or «ні»: F cleared only if it still holds our sum', () => {
  const env = setup(), c = env.ctx, r = env.ss.getSheetByName('Регулярні'), d = env.ss.getSheetByName('Довідник');
  const F = cat => d.getRange('A5:F84').getValues().find(x => x[0] === cat)[5];
  put(env, ['На їжу', 'Продукти', 6500, 1, 'щомісяця', '', '', '', 'так', '', 'бюджет на місяць']);
  const j = env.ss.getSheetByName('Журнал'), D = env.Utilities.parseDate(today(env), TZ, 'yyyy-MM-dd');
  j.getRange('A5:E5').setValues([[D, 430, 'Продукти', 'супермаркет', '✅ факт']]);
  c.regPlansSync_(env.ss);
  assert.strictEqual(F('Продукти'), 6500);
  assert.ok(!c.readJournal_(env.ss).some(o => o.d.indexOf('[Регулярний] На їжу') === 0), 'бюджет не стає планом');
  const s = r.getRange('J' + rowOf(env, 'На їжу')).getValue();
  assert.ok(/^💰 бюджет: лишилось 6 070 ₴ з 6 500 ₴ \(витрачено 430 ₴/.test(s) && /тиждень 430 ₴ з /.test(s), s);
  r.getRange('I' + rowOf(env, 'На їжу')).setValue('ні');
  c.regPlansSync_(env.ss);
  assert.strictEqual(F('Продукти'), '', '«ні»: наш план прибрано');
  // ваш план у «Довіднику» інший: не чіпаємо
  r.getRange('I' + rowOf(env, 'На їжу')).setValue('так'); c.regPlansSync_(env.ss);
  const i = d.getRange('A5:A84').getValues().findIndex(x => x[0] === 'Продукти');
  d.getRange(5 + i, 6).setValue(9100);
  r.getRange('A' + rowOf(env, 'На їжу') + ':P' + rowOf(env, 'На їжу')).setValues([Array(16).fill('')]);
  c.regPlansSync_(env.ss);
  assert.strictEqual(F('Продукти'), 9100);
  // плитка тижня в шапці
  assert.ok(/БЮДЖЕТИ · ТИЖДЕНЬ/.test(r.getRange('M1').getFormula()) && /SPARKLINE\(\$AN\$28:\$AN\$29/.test(r.getRange('M3').getFormula()));
  assert.ok(/'Журнал'!\$C\$5:\$C\$3004,\$B5/.test(r.getRange('AJ5').getFormula()) && /WEEKDAY\(TODAY\(\),2\)/.test(r.getRange('AJ5').getFormula()));
});

t('limits: used = remainders (parts and instalments with empty O go to the Mono row, own limit by name in O, «Усі мої борги» counts all I owe); «так» in AC writes total = available + used; over a limit: ⛔ in Telegram, close: ⚠', () => {
  const env = setup(), c = env.ctx, r = env.ss.getSheetByName('Регулярні');
  put(env, ['Навушники', '', 1000, 26, 'щомісяця', '', '', '', 'так', '', 'частинами', 6000]);
  put(env, ['Крісло', '', 900, 26, 'щомісяця', '', '', '', 'так', '', 'розстрочка', 4500]);
  put(env, ['Ноутбук', '', 2000, 15, 'щомісяця', '', '', '', 'так', '', 'кредит', 20000, '', '', 'Техніка']);
  put(env, ['Іван', '', 500, 20, 'щомісяця', '', '', '', 'так', '', 'позика: мені винні', 2000]);
  r.getRange('W8:X8').setValues([['Техніка', 15000]]);
  c.regPlansSync_(env.ss);
  const L = c.regLimits_(env.ss), at = name => L.find(x => x.name === name);
  assert.strictEqual(at('Mono: частинами й розстрочка').used, 10500); assert.strictEqual(at('Усі мої борги').used, 30500); assert.strictEqual(at('Техніка').used, 20000);
  assert.ok(at('Техніка').over);
  r.getRange('Y5').setValue(40000); r.getRange('AC5').setValue('так');
  c.mbsEdit({ range: r.getRange('AC5') });
  assert.strictEqual(r.getRange('X5').getValue(), 50500); assert.strictEqual(r.getRange('AC5').getValue(), '');
  assert.strictEqual(c.regLimits_(env.ss).find(x => x.row === 5).mismatch, false);
  r.getRange('X7').setValue(32400);
  const msg = c.buildMorning_(env.ss, {}).text;
  assert.ok(/⛔ Ліміт «Техніка»: зайнято 20 000 ₴ з 15 000 ₴, понад на <b>5 000 ₴<\/b>/.test(msg), msg);
  assert.ok(/⚠ Ліміт «Усі мої борги»: вільно лише 1 900 ₴/.test(msg), msg);
  assert.ok(/🤝 Борги: я винен 30 500 ₴ · мені винні 2 000 ₴/.test(msg), msg);
  assert.ok(/⛔ ліміт перевищено/.test(c.regDebtsState_(env.ss)));
  // шапка: плитка лімітів і журнал K
  assert.ok(/ЛІМІТИ БОРГІВ/.test(r.getRange('O1').getFormula()) && /\$AN\$35/.test(r.getRange('O2').getFormula()));
  c.modulesApply_(env.ss, true);
  const k = env.ss.getSheetByName('Журнал').getRange('K1:K3').getFormulas().map(x => x[0]);
  // з версії 34 K1:K2 над «Прогнозом»: коли увійдете в ліміт і розрив; борги одним рядком у K3 (з тривогою ліміту частинами)
  assert.ok(/Вхід у ліміт: дата/.test(k[0]) && /Розрив за планом: з/.test(k[1]), k.join('\n'));
  assert.ok(/Борги цього місяця/.test(k[2]) && /\$I\$5:\$I\$3004,"Борги"/.test(k[2]) && /'Регулярні'!\$AB\$5/.test(k[2]) && /ліміт частинами перевищено/.test(k[2]), k.join('\n'));
  c.modSet_(env.ss, 'debts', false); c.modulesApply_(env.ss, true);
  const k2 = env.ss.getSheetByName('Журнал').getRange('K1:K3').getFormulas().map(x => x[0]);
  assert.ok(/Вхід у ліміт: дата/.test(k2[0]) && !/Борги цього місяця/.test(k2[2]) && /Порада: що перенести/.test(k2[2]), 'модуль вимкнено: K3 порада чи попередній період');
  assert.ok(!/🤝|Ліміт «/.test(c.buildMorning_(env.ss, {}).text), 'модуль вимкнено: у Telegram нічого');
});

t('morning: a reminder the day before and on the day of a debt payment', () => {
  const env = setup(), c = env.ctx, j = env.ss.getSheetByName('Журнал');
  put(env, ['Розстрочка', '', 2500, 28, 'щомісяця', '', '', '', 'так', '', 'розстрочка', 20000]);
  c.regPlansSync_(env.ss);
  const tomorrow = c.addDays_(today(env), 1);
  j.getRange('A6:E6').setValues([[env.Utilities.parseDate(tomorrow, TZ, 'yyyy-MM-dd'), 2500, 'Кредит / розстрочка', '[Регулярний] Розстрочка: 01.2099', '🔁 план регулярний']]);
  const r = c.buildMorning_(env.ss, {});
  assert.ok(/🤝 <b>Розстрочка: 01\.2099<\/b>: 2 500 ₴ \(Кредит \/ розстрочка\), завтра/.test(r.text), r.text);
});

/* ---------- 💳 з банку ---------- */

const TOKEN = 'uTestToken' + 'q'.repeat(30);
function bankSetup(items) {
  const state = { items: items || [], accounts: [{ id: 'acc1', currencyCode: 980, type: 'black', creditLimit: 0, balance: 4000000, iban: 'UA00TEST', maskedPan: ['000000******4321'] }] };
  const env = makeEnv({ mono: url => {
    if (/client-info$/.test(url)) return { code: 200, body: { name: 'Тест', accounts: state.accounts } };
    if (/\/personal\/statement\//.test(url)) return { code: 200, body: state.items };
    return { code: 404, body: 'no' };
  }, promptText: TOKEN });
  env.ss.insertSheet('Аркуш1'); env.ctx.setupTemplate(); env.ctx.modSet_(env.ss, 'debts', true);
  env.state = state; env.ctx.connectMono();
  return env;
}
const dkey = (env, d) => env.Utilities.formatDate(new Date(Date.now() + d * 86400000), TZ, 'yyyy-MM-dd');
const dsec = (env, key, hhmm) => Math.floor(env.Utilities.parseDate(key + ' ' + (hhmm || '12:00') + ':00', TZ, 'yyyy-MM-dd HH:mm:ss').getTime() / 1000);

t('💳 pure partsOf_: «Платіж МАГАЗИН - monomarket» first payment, «Погашення …» payment, «Повне погашення …» final (also without a shop: instalment to the card); a plain purchase or «Платіж» without monomarket: no', () => {
  const c = setup().ctx, P = x => JSON.stringify(c.partsOf_(x));
  assert.strictEqual(P('Платіж MEBLIMAX - monomarket'), JSON.stringify({ kind: 'first', shop: 'MEBLIMAX', mono: true }));
  assert.strictEqual(P('Погашення MEBLIMAX - monomarket'), JSON.stringify({ kind: 'pay', shop: 'MEBLIMAX', mono: true }));
  assert.strictEqual(P('Повне погашення Petshop Test - monomarket'), JSON.stringify({ kind: 'final', shop: 'Petshop Test', mono: true }));
  assert.strictEqual(P('Повне погашення'), JSON.stringify({ kind: 'final', shop: '', mono: false }));
  assert.strictEqual(P('Погашення'), JSON.stringify({ kind: 'pay', shop: '', mono: false }));
  ['monomarket', 'Платіж за послуги', 'АТБ', 'Переказ на картку', ''].forEach(x => assert.strictEqual(c.partsOf_(x), null, x));
});

t('💳 bank: the first payment adds a row on «Регулярні» (name and bank name = shop, payment, day, first date, kind «частинами», commission 0, sum all empty → «⚠️ впишіть»); the payment is a fact tagged «[Регулярний] …: мм.рррр» (counts as paid)', () => {
  const env = bankSetup(), c = env.ctx, k = dkey(env, -2);
  env.state.items = [{ id: 'f1', time: dsec(env, k, '06:25'), description: 'Платіж MEBLIMAX - monomarket', mcc: 5732, amount: -45030, balance: 3954970 }];
  const r = c.importBank_(env.ss), sh = env.ss.getSheetByName('Регулярні'), at = rowOf(env, 'MEBLIMAX');
  const row = sh.getRange('A' + at + ':U' + at).getValues()[0];
  assert.strictEqual(JSON.stringify([row[0], row[1], row[2], row[3], row[4], row[8]]), JSON.stringify(['MEBLIMAX', 'Кредит / розстрочка', 450.3, Number(k.slice(8)), 'щомісяця', 'так']));
  assert.strictEqual(c.dateKey_(row[5], TZ), k);
  assert.strictEqual(JSON.stringify([row[10], row[11], row[12], row[13], row[15]]), JSON.stringify(['частинами', '', 0, 'MEBLIMAX', '']));
  assert.strictEqual(row[16], 450.3, 'сплачено'); assert.ok(/впишіть «Суму всього»/.test(row[19]), row[19]);
  const j = c.readJournal_(env.ss).find(o => o.bank[0] === 'f1');
  assert.strictEqual(JSON.stringify([j.c, j.e, j.b]), JSON.stringify(['Кредит / розстрочка', '✅ факт', 450.3]));
  assert.ok(j.d.indexOf('[Регулярний] MEBLIMAX: ' + k.slice(5, 7) + '.' + k.slice(0, 4) + ' · Платіж MEBLIMAX - monomarket') === 0, j.d);
  assert.strictEqual(r.parts, 1); assert.strictEqual(JSON.stringify(r.partsNew), JSON.stringify(['MEBLIMAX']));
  assert.ok(c.importReport_(r).some(l => /Нова покупка частинами на «Регулярні»: <b>MEBLIMAX<\/b>/.test(l) && /Суму всього/.test(l)));
  c.importBank_(env.ss);
  assert.strictEqual(sh.getRange('A5:A54').getValues().filter(x => x[0] === 'MEBLIMAX').length, 1, 'удруге не задвоюється');
});

t('💳 bank: with the sum all the payments become plans; «Погашення МАГАЗИН» closes its plan whatever the category; «Повне погашення» writes «Закрито» (P) and later plans disappear', () => {
  const env = bankSetup(), c = env.ctx, sh = env.ss.getSheetByName('Регулярні'), td = dkey(env, 0);
  const day = Number(dkey(env, 1).slice(8));
  put(env, ['Навушники', 'Дім і побут', 450.3, day, 'щомісяця', '', '', '', 'так', '', 'частинами', 5400, '', 'MEBLIMAX']);
  c.regPlansSync_(env.ss);
  const plans = () => c.readJournal_(env.ss).filter(o => o.d.indexOf('[Регулярний] Навушники:') === 0 && o.e === '🔁 план регулярний');
  const p0 = plans();
  assert.ok(p0.length >= 1 && p0[0].c === 'Дім і побут', JSON.stringify(p0.map(o => [o.key, o.c])));
  const pk = p0.map(o => o.key).sort()[0];
  // перший план далі за вікно часткових платежів (PARTS_DAYS): погашення без плану, з міткою цього місяця. Останній день місяця, а план
  // завтра (1-го): план за день від платежу, тож погашення бере його (раніше тест тут помилково чекав «без плану»)
  const late = Math.abs(c.dayDiff_(pk, td)) > K(c, 'PARTS_DAYS'), tag = late ? td : pk;
  env.state.items = [{ id: 'p1', time: dsec(env, td, '06:25'), description: 'Погашення MEBLIMAX - monomarket', mcc: 5732, amount: -45030, balance: 3954970 }];
  let r = c.importBank_(env.ss);
  const row = c.readJournal_(env.ss).find(o => o.bank[0] === 'p1');
  assert.strictEqual(row.c, 'Дім і побут', 'категорія плану'); assert.strictEqual(row.e, '✅ факт');
  assert.ok(row.d.indexOf('[Регулярний] Навушники: ' + tag.slice(5, 7) + '.') === 0, row.d);
  assert.strictEqual(r.plans, late ? 0 : 1); assert.strictEqual(r.parts, 1);
  env.state.items.push({ id: 'p2', time: dsec(env, td, '14:51'), description: 'Повне погашення MEBLIMAX - monomarket', mcc: 5732, amount: -405000, balance: 3549970 });
  r = c.importBank_(env.ss);
  const at = rowOf(env, 'Навушники');
  assert.strictEqual(c.dateKey_(sh.getRange('P' + at).getValue(), TZ), td);
  assert.strictEqual(JSON.stringify(r.partsClosed), JSON.stringify(['Навушники']));
  assert.strictEqual(plans().filter(o => o.key >= td).length, 0, 'закрито: майбутніх планів немає');
  assert.ok(/✓ закрито/.test(sh.getRange('T' + at).getValue()) && /✓ закрито/.test(sh.getRange('J' + at).getValue()));
});

t('💳 pure planImport_: «Повне погашення» without a shop closes the only open «розстрочка» with that payment (with commission); an unknown plan is taken only if it is a debt plan with the same sum ±1 % and ±5 days; without «Регулярних» of version 30: just «Кредит / розстрочка»', () => {
  const env = setup(), c = env.ctx, k = '2026-11-26';
  const jr = o => Object.assign({ row: 100, key: k, b: 0, c: '', d: '', e: '', i: '', bank: ['', '', '', '', '', ''], acct: '', blank: false }, o);
  const ctx = (items, journal, debts) => ({ items: items, journal: journal, logged: new Set(), rules: c.readRules_(env.ss), dateOf: () => k, timeOf: () => '',
    acc: { name: 'Mono', kind: 'основна картка', who: '' }, types: c.catTypes_(env.ss), autoFact: true, debts: debts });
  const inst = { row: 7, name: 'Розстрочка на картку', bank: '', dir: 'я винен', kind: 'розстрочка', monthly: 550, cat: 'Кредит / розстрочка', closed: '' };
  let p = c.planImport_(ctx([{ id: 'x1', time: 1, amount: -55000, description: 'Повне погашення', mcc: 0 }], [], [inst]));
  assert.strictEqual(JSON.stringify(p.closeDebts), JSON.stringify([{ row: 7, name: 'Розстрочка на картку', key: k }]));
  assert.ok(p.drafts[0].d.indexOf('[Регулярний] Розстрочка на картку: 11.2026 · ') === 0, p.drafts[0].d);
  const plan = jr({ row: 50, key: '2026-11-24', b: 900, c: 'Кредит / розстрочка', i: 'Борги', d: '[Регулярний] Крісло: 11.2026', e: '🔁 план регулярний' });
  p = c.planImport_(ctx([{ id: 'x2', time: 2, amount: -90000, description: 'Погашення Невідомий - monomarket', mcc: 0 }], [plan], []));
  assert.strictEqual(p.closes.length, 1, 'та сама сума, 2 дні'); assert.strictEqual(p.drafts[0].c, 'Кредит / розстрочка');
  const sub = jr({ row: 51, key: '2026-11-24', b: 900, c: 'Підписки', i: 'Витрати', d: '[Регулярний] Підписка: 11.2026', e: '🔁 план регулярний' });
  p = c.planImport_(ctx([{ id: 'x5', time: 5, amount: -90000, description: 'Погашення Невідомий - monomarket', mcc: 0 }], [sub], []));
  assert.strictEqual(p.closes.length, 0, 'план підписки не борг: не чіпаємо');
  p = c.planImport_(ctx([{ id: 'x3', time: 3, amount: -140000, description: 'Погашення Невідомий - monomarket', mcc: 0 }], [plan], []));
  assert.strictEqual(p.closes.length, 0, 'інша сума: не той план');
  p = c.planImport_(ctx([{ id: 'x4', time: 4, amount: -45030, description: 'Платіж MEBLIMAX - monomarket', mcc: 0 }], [], null));
  assert.strictEqual(JSON.stringify([p.drafts[0].c, p.drafts[0].d, p.newDebts.length]), JSON.stringify(['Кредит / розстрочка', 'Платіж MEBLIMAX - monomarket', 0]));
});

/* ---------- крок 30: перенесення зі старого аркуша «Борги» ---------- */

/** Стара таблиця (версія 29): «Регулярні» зі службовими N…U, аркуш «Борги» з рядками й лімітами Mono, плани й факти «[Борг] …» у журналі. */
function oldTable(env) {
  const c = env.ctx, r = env.ss.getSheetByName('Регулярні');
  r.getRange('K4:U4').setValues([Array(11).fill('')]);
  r.getRange('K5:U54').setValues(Array.from({ length: 50 }, () => Array(11).fill('')));
  r.getRange('N4:Q4').setValues([['на місяць', 'тип', 'колір', 'платежі по днях (30)']]);
  for (let i = 5; i <= 54; i++) { r.getRange('N' + i).setFormula('=IF(OR($A' + i + '="",$I' + i + '<>"так"),0,N($C' + i + '))'); r.getRange('P' + i).setFormula('=IF($A' + i + '="","","self")'); }
  r.getRange('R10:S10').setValues([['увімкнено', 0]]);
  const d = env.ss.insertSheet('Борги');
  d.getRange('A4:O4').setValues([['Назва', 'Напрям', 'Сума боргу, ₴', 'Платіж на місяць, ₴', 'День', 'Перший платіж', 'Хто', 'Категорія', 'Сплачено', 'Залишок', 'Лишилось',
    'Вид', 'Назва в банку', 'Закрито', 'Прогрес']]);
  d.getRange('A5:N8').setValues([
    ['Кредит у банку', 'я винен', 24000, 2000, 15, '', '', '', '', '', '', 'кредит готівкою', '', ''],
    ['Навушники', 'я винен', 6000, 1000, 12, '', '', '', '', '', '', 'покупка частинами', 'TECHNOMIX', ''],
    ['Олег', 'мені винні', 3600, 1000, 20, '', '', '', '', '', '', 'позика', '', ''],
    ['Моя оренда', 'я винен', 5000, 500, 5, '', '', '', '', '', '', '', '', '']]);
  d.getRange('A27').setValue('💳 Ліміти Mono (застосунок → «Кредити»)');
  d.getRange('B28:C29').setValues([[30000, 21000], [50000, '']]);
  const j = env.ss.getSheetByName('Журнал'), D = x => env.Utilities.parseDate(x, TZ, 'yyyy-MM-dd'), td = today(env), next = c.addDays_(c.lastDayOf_(td.slice(0, 7)), 12);
  j.getRange('A5:E7').setValues([[D(c.addDays_(td, -20)), 1000, 'Кредит / розстрочка', '[Борг] Навушники: ' + c.addDays_(td, -20).slice(5, 7) + '.' + c.addDays_(td, -20).slice(0, 4) + ' · Платіж TECHNOMIX - monomarket', '✅ факт'],
    [D(c.addDays_(td, -40)), 2000, 'Кредит / розстрочка', '[Борг] Кредит у банку', '✅ факт'],
    [D(next), 1000, 'Кредит / розстрочка', '[Борг] Навушники: ' + next.slice(5, 7) + '.' + next.slice(0, 4), '🔁 план регулярний']]);
  put(env, ['Моя оренда', 'Оренда житла', 9000, 1, 'щомісяця', '', '', '', 'так']);
  env.docProps.setProperty('schema_v', '29'); env.docProps.deleteProperty('reg_ex3');
  return d;
}

t('step 30: the old «Борги» rows move to «Регулярні» with kind, sum all, bank name and Mono limits; an untouched example with the same name gives way, your row with the same name keeps it («(борг)»); journal tags become «[Регулярний] …»; the sheet becomes a hidden archive; old helpers N…U gone', () => {
  const env = setup(), c = env.ctx, r = env.ss.getSheetByName('Регулярні');
  oldTable(env);
  assert.strictEqual(c.regIsX_(r), false);
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 18).done(env.ss), true, 'крок 18 лишається зробленим');
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 20).done(env.ss), true, 'крок 20 теж');
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 30).done(env.ss), false);
  assert.strictEqual(c.schemaTick_(env.ss), true);
  assert.strictEqual(env.docProps.getProperty('schema_v'), String(c.schemaLast_()));
  assert.strictEqual(c.regIsX_(r), true); assert.strictEqual(r.getRange('N5').getFormula(), '', 'старі службові прибрано');
  assert.strictEqual(r.isColumnHiddenByUser(14), false);
  const at = name => rowOf(env, name), row = name => r.getRange('A' + at(name) + ':U' + at(name)).getValues()[0];
  const k = row('Кредит у банку');
  assert.strictEqual(JSON.stringify([k[1], k[2], k[3], k[10], k[11], k[14]]), JSON.stringify(['Кредит / розстрочка', 2000, 15, 'кредит', 24000, 'Mono: кредит готівкою']));
  assert.strictEqual(r.getRange('A5:A54').getValues().filter(x => x[0] === 'Кредит у банку').length, 1, 'приклад з тією ж назвою поступився');
  const h = row('Навушники');
  assert.strictEqual(JSON.stringify([h[10], h[11], h[12], h[13]]), JSON.stringify(['частинами', 6000, 0, 'TECHNOMIX']));
  assert.strictEqual(h[16], 1000, 'сплачено з факту «[Борг] …»');
  assert.strictEqual(row('Олег')[10], 'позика: мені винні'); assert.strictEqual(row('Олег')[1], 'Мені повернули борг');
  assert.strictEqual(row('Моя оренда (борг)')[10], 'позика: я винен', 'назва зайнята вашим рядком');
  assert.strictEqual(row('Моя оренда')[2], 9000, 'ваш рядок не змінився');
  assert.strictEqual(JSON.stringify(r.getRange('X5:Y6').getValues()), JSON.stringify([[30000, 21000], [50000, '']]));
  const notes = c.readJournal_(env.ss).map(o => o.d).filter(Boolean);
  assert.ok(!notes.some(x => x.indexOf('[Борг]') === 0), notes.join(' | '));
  assert.ok(notes.some(x => /^\[Регулярний\] Кредит у банку: \d\d\.\d{4}$/.test(x)), 'без місяця: місяць з дати');
  assert.ok(notes.some(x => /^\[Регулярний\] Навушники: \d\d\.\d{4} · Платіж TECHNOMIX - monomarket$/.test(x)));
  assert.strictEqual(r.getRange('Q' + at('Кредит у банку')).getValue(), 2000);
  assert.strictEqual(env.ss.getSheetByName('Борги'), null);
  const arch = env.ss.getSheetByName('🗄 Борги (архів)');
  assert.ok(arch && arch.isSheetHidden() && /Архів/.test(arch.getRange('A1').getValue()) && arch.getRange('A5').getValue() === 'Кредит у банку', 'архів з даними');
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 30).done(env.ss), true);
  const m = env.ss.getSheetByName('Головне').getRange('A1:B120').getFormulas().map(x => x[1]).join(' ');
  assert.ok(m.indexOf("'Борги'") < 0 && m.indexOf("'Регулярні'!$R$5:$R$54") >= 0);
  // ще раз: нічого не змінюється
  const before = JSON.stringify(r.getRange('A5:P54').getValues());
  env.docProps.setProperty('schema_v', '29');
  c.schemaTick_(env.ss);
  assert.strictEqual(JSON.stringify(r.getRange('A5:P54').getValues()), before);
  // приклади отримали вид (ті, що лишились)
  const ex = rowOf(env, 'Розстрочка за телефон');
  assert.strictEqual(r.getRange('K' + ex).getValue(), 'розстрочка');
  assert.ok(r.getRange('A5:A54').getValues().some(x => x[0] === 'Навушники частинами') || r.getRange('A5:A54').getValues().filter(x => !x[0]).length === 0);
});

t('step 30: not enough free rows → examples you never touched give way first; still not enough → the rest stays on «Борги» (not archived) with a ⚠️ line', () => {
  const env = setup(), c = env.ctx, r = env.ss.getSheetByName('Регулярні');
  oldTable(env);
  // зайняти всі вільні рядки своїми й зробити приклади своїми («так»)
  r.getRange('A5:A54').getValues().forEach((x, i) => {
    if (!x[0]) r.getRange(5 + i, 1, 1, 9).setValues([['Свій ' + i, 'Підписки', 100, 1, 'щомісяця', '', '', '', 'так']]);
    else if (x[0] !== 'Моя оренда') r.getRange(5 + i, 9).setValue('так');
  });
  const s = c.regUnify30_(env.ss).join(' ');
  assert.ok(/не вмістились: Кредит у банку, Навушники, Олег, Моя оренда/.test(s) || /не вмістились/.test(s), s);
  assert.ok(env.ss.getSheetByName('Борги'), '«Борги» лишились');
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 30).done(env.ss), false);
});

console.log(n + ' tests passed');
