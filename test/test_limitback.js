// «З ліміту» й накопичення (0.5.26, крок 53, B-44, B-45): повернення спершу зменшує «з ліміту» (формули V, W, X рахуємо тут же, на числах), причина
// повернення та сама, що в покупки; зняття з банки не робить «відкладено на погашення» від'ємним. Дані вигадані. «Зараз» застигло на 10.03.2027.
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock');
const kit = require('./perfkit');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const K = (c, s) => vm.runInContext(s, c);
const eq = (a, b, msg) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), msg);
const TZ = 'Europe/Kiev', FACT = '✅ факт', SAVE = 'Заощадження', SELF = 'Заплати собі', AIM = '🎯 На погашення ліміту';

function setup() { const env = makeEnv(); kit.freeze(env, kit.T0); env.ss.insertSheet('Аркуш1'); env.ctx.setupTemplate(); return env; }
/** Проста формула Таблиць (IF, MIN, MAX, ROUND, N) на числах рядка: v: { літера: значення }. */
function calc(f, v) {
  const js = String(f).replace(/^=/, '').replace(/([A-Z]{1,2})5\b/g, (x, c) => 'v.' + c).replace(/([^<>=])=(?!=)/g, '$1===');
  return vm.runInNewContext(js, { v: v, IF: (a, b, c) => (a ? b : c), MIN: Math.min, MAX: Math.max, N: x => Number(x) || 0, ROUND: (x, d) => Math.round((x + Number.EPSILON) * Math.pow(10, d)) / Math.pow(10, d) });
}
/** Операції одного періоду підряд: [T (списання, повернення мінусом), S (надходження), H]. → [{ v, w, x }], «мої» починаються з from */
function split(env, from, ops) {
  const j = env.ss.getSheetByName('Журнал'), F = c => j.getRange(c + '5').getFormula();
  let u = from;
  return ops.map(o => { u = Math.round((u + (o[1] || 0) - (o[0] || 0)) * 100) / 100; const r = { T: o[0] || 0, U: u, H: o[2] || '' }; r.V = calc(F('V'), r); r.W = calc(F('W'), r); return { v: r.V, w: r.W, x: calc(F('X'), r) }; });
}

t('B-44: купили з ліміту й повернули: «з ліміту» 0; частково з моїх: повертається так само; «мої» в плюсі: як і раніше; зняття з банки теж', () => {
  const env = setup(), S = (from, ops) => split(env, from, ops), sum = (a, k) => Math.round(a.reduce((s, x) => s + x[k], 0) * 100) / 100;
  let r = S(-90, [[340], [-340]]); eq(r.map(x => [x.v, x.w]), [[0, 340], [0, -340]]); eq([sum(r, 'v'), sum(r, 'w')], [0, 0]);
  r = S(120, [[340], [-340]]); eq(r.map(x => [x.v, x.w]), [[120, 220], [-120, -220]], '120 з моїх і 220 з ліміту');
  r = S(900, [[340], [-340]]); eq(r.map(x => [x.v, x.w]), [[340, 0], [-340, 0]]);
  r = S(-90, [[340], [-1200]]); eq(r.map(x => [x.v, x.w]), [[0, 340], [-770, -430]], 'повернулось більше за мінус: решта в «мої»');
  r = S(100, [[250.35], [-0.35], [-120.1]]); eq([sum(r, 'v'), sum(r, 'w')], [100, 29.9]);
  eq(S(-90, [[340, 0, 'Інше'], [-340], [-55, 0, 'Інше'], [0, 500]]).map(x => x.x), ['Інше', 'без причини', 'Інше', ''], 'причина й для повернення: «чому з ліміту» сходиться з «з ліміту»');
  const m = env.ss.getSheetByName('Головне'), i = m.getRange('A1:A150').getValues().findIndex(x => x[0] === 'З ліміту без причини (рядків)');
  assert.ok(m.getRange(i + 1, 2).getFormula().indexOf("'Журнал'!$W$5:$W$3004,\">0\"") > 0, 'лічильник «без причини»: лише витрати');
});

t('B-44: причина повернення: та сама, що в покупки; без покупки за категорією; зняття з банки «Інше»; вашу не чіпаємо', () => {
  const env = setup(), c = env.ctx, j = env.ss.getSheetByName('Журнал'), D = k => env.Utilities.parseDate(k, TZ, 'yyyy-MM-dd');
  c.modSet_(env.ss, 'credit', true);
  const rows = [['2027-03-02', 1640, 'Техніка', 'TECHNOMIX', 1640, '🎁 Подарунки / свята', -1640], ['2027-03-08', -1640, 'Техніка', 'Скасування. TECHNOMIX', -1640, '', 1640],
    ['2027-03-08', -85, "Здоров'я й аптека", 'Скасування. АПТЕКА ТЕСТ', -85, '', 85], ['2027-03-09', -700, SAVE, 'Часткове зняття банки «На ремонт»', -700, '', 700],
    ['2027-03-09', -60, 'Продукти', 'Скасування. АТБ', -60, 'Інше', 60], ['2027-03-09', -45, 'Продукти', 'Скасування. АТБ', 0, '', 45]];
  j.getRange(5, 1, rows.length, 8).setValues(rows.map(x => [D(x[0]), x[1], x[2], x[3], FACT, '', '', x[5]]));
  rows.forEach((x, i) => { j.put(5 + i, 23, x[4], ''); j.getRange(5 + i, 25, 1, 3).setValues([['b' + i, x[3], x[6]]]); });
  kit.recalc(env); const k = c.reasonsSync_(env.ss);
  eq(rows.map((x, i) => j.getRange(5 + i, 8).getValue()), ['🎁 Подарунки / свята', '🎁 Подарунки / свята', "🏥 Здоров'я", 'Інше', 'Інше', '']); assert.strictEqual(k, 3);
  const s = c.factStats_(c.readJournal_(env.ss).filter(o => !o.blank).map(o => Object.assign(o, { m: 0 })), '2027-03-01', '2027-03-10');
  eq([s.limit, s.reasons['🎁 Подарунки / свята']], [-845, 0], 'тиждень і місяць: повернення віднято');
});

t('B-45: зняття з банки: категорія останнього поповнення, лише якщо туди з цієї банки поклали не менше; інакше інша, де стільки є, чи «Заощадження»', () => {
  const env = setup(), c = env.ctx, types = c.catTypes_(env.ss), sv = c.saveOf_('Часткове зняття банки «На ремонт»');
  let r = 100; const row = (key, b, cat, d) => ({ row: r++, key: key, b: b, c: cat, d: '', e: FACT, bank: ['x' + r, d, -b, 4829, '', ''] });
  const up = (key, b, cat, jar) => row(key, b, cat, 'Поповнення «' + (jar || 'На ремонт') + '»'), out = (key, b, cat) => row(key, -b, cat, 'Часткове зняття банки «На ремонт»');
  const J = [up('2027-02-01', 5200, SELF), up('2027-03-01', 1130, AIM), up('2027-03-02', 8700, AIM, 'На відпустку')], cat = (rows, a) => c.saveBackCat_(rows, sv, types, '2027-03-08', a);
  eq([cat(J, 900), cat(J, 2340), cat(J, 7000)], [AIM, SELF, SAVE]);
  eq([cat(J.concat([out('2027-03-05', 800, AIM)]), 900), cat(J.concat([out('2027-03-05', 800, AIM)]), 330)], [SELF, AIM], 'уже зняте враховано');
  assert.strictEqual(cat(J), AIM, 'без суми: останнє поповнення, як раніше');
  // імпорт
  const p = c.planImport_({ items: [{ id: 'z1', time: 1, amount: 234000, description: 'Часткове зняття банки «На ремонт»', mcc: 4829 }], journal: [up('2027-03-01', 1130, AIM)], logged: new Set(), rules: [], dateOf: () => '2027-03-08',
    timeOf: () => '', acc: { name: 'Mono Чорна *0001', kind: 'основна картка' }, types: types, autoFact: true });
  eq([p.drafts[0].c, p.drafts[0].b], [SAVE, -2340]);
});

t('крок 53: формули V, W, X і лічильник; зняття, записане в «на погашення ліміту» понад покладене, стає «Заощадження»; ваше (без позначки імпорту) ні; другий раз нічого', () => {
  const env = setup(), c = env.ctx, j = env.ss.getSheetByName('Журнал'), D = k => env.Utilities.parseDate(k, TZ, 'yyyy-MM-dd');
  env.ss.getSheetByName('Налаштування').getRange('B4').setValue(D('2027-01-01'));
  const rows = [['2027-02-03', 1130, AIM, 'Поповнення «На ремонт»', ' · 🫙 накопичення', -1130], ['2027-02-12', -2340, AIM, 'Часткове зняття банки «На ремонт»', ' · надходження · 🫙 накопичення назад', 2340],
    ['2027-02-09', -900, AIM, 'Часткове зняття банки «На відпустку»', '', 900]];
  j.getRange(5, 1, 3, 5).setValues(rows.map(x => [D(x[0]), x[1], x[2], x[3] + x[4], FACT]));
  j.getRange(5, 25, 3, 8).setValues(rows.map((x, i) => ['w' + i, x[3], x[5], 4829, x[0].slice(8) + '.02.2027 10:00', '', i, '']));
  // формули й лічильник версії 0.5.25
  for (let r = 5; r <= 3004; r++) { j.getRange(r, 22).setFormula('=IF(N(T' + r + ')=0,0,MIN(T' + r + ',MAX(0,N(U' + r + ')+T' + r + ')))'); j.getRange(r, 24).setFormula('=IF(N(W' + r + ')>0,IF(H' + r + '="","без причини",H' + r + '),"")'); }
  kit.recalc(env); env.docProps.deleteProperty('own_v53'); env.docProps.setProperty('schema_v', '52');
  const st = K(c, 'STEPS').find(x => x.v === 53); assert.strictEqual(st.done(env.ss), false);
  assert.strictEqual(c.schemaTick_(env.ss), true); assert.strictEqual(st.done(env.ss), true);
  const f = K(c, 'journalFormulas_()'); [5, 3004].forEach(r => ['V', 'W', 'X'].forEach(x => assert.strictEqual(j.getRange(x + r).getFormula(), c.rowF_(f[x], r))));
  eq([5, 6, 7].map(r => j.getRange(r, 3).getValue()), [AIM, SAVE, AIM]);
  const text = env.docProps.getProperty('schema_last'); assert.ok(/12\.02 2 340 ₴ \(«🎯 На погашення ліміту» → «Заощадження»\)/.test(text) && /повернення за покупку й зняття з банки спершу зменшують/.test(text), text);
  eq(c.stepMine53_(env.ss), ['Переказів зі своїх карток поза таблицею, позик і зайвих знять немає; формули «з ліміту» на місці.']);
});

console.log(n + ' tests passed');
