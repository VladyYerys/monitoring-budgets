// Блок 5.5 (0.5.21): накопичення окремо (свої банки Mono й депозит не витрата й не «уточніть»; «💰 Накопичення» на «Регулярних»),
// підказка «схоже, вже сплачено» лише на одному плані, без банок і грейсу; «між своїми» за історією лише підказка. Дані вигадані.
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock');
const K = (c, s) => vm.runInContext(s, c);
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const TZ = 'Europe/Kiev', FACT = '✅ факт', DRAFT = '🏦 чернетка', REG = '🔁 план регулярний', RED = '↔ Переказ (уточніть)', OWN = 'Переказ між своїми рахунками';
const SAVE = 'Заощадження', SELF = 'Заплати собі';

function setup(opts) {
  const env = makeEnv(opts || {});
  env.ss.insertSheet('Аркуш1');
  env.ctx.setupTemplate();
  return env;
}
const day = (env, d) => env.Utilities.formatDate(new Date(Date.now() + (d || 0) * 86400000), TZ, 'yyyy-MM-dd');
const D = (env, k) => env.Utilities.parseDate(k, TZ, 'yyyy-MM-dd');
let rowN = 200;
const row = o => Object.assign({ row: rowN++, key: '2026-12-01', b: 0, c: '', d: '', e: FACT, f: '', g: '', bank: ['', '', '', '', '', ''], acct: '', blank: false, ajKey: '' }, o);
const bankRow = (key, b, c, desc, amt, o) => row(Object.assign({ key: key, b: b, c: c, d: desc, e: FACT, bank: ['x' + (rowN + 1), desc, amt, 4829, '', ''] }, o || {}));
const op = (id, amount, o) => Object.assign({ id: id, time: 1, amount: Math.round(amount * 100), description: 'Переказ на картку', mcc: 4829, comment: '' }, o || {});
function pure(env) {
  const c = env.ctx, types = c.catTypes_(env.ss), rules = c.readRules_(env.ss);
  return (items, journal, extra) => c.planImport_(Object.assign({ items: items, journal: journal, logged: new Set(), rules: rules, dateOf: it => it.key || '2026-12-03',
    timeOf: () => '', acc: { name: 'Mono Чорна *4321', kind: 'основна картка', who: '' }, types: types, autoFact: true }, extra || {}));
}
const plan = (r, name, key, b, c, o) => row(Object.assign({ row: r, key: key, b: b, c: c, d: '[Регулярний] ' + name + ': ' + key.slice(5, 7) + '.' + key.slice(0, 4), e: REG,
  ajKey: '2026-11-30' }, o || {}));

t('чисті функції: банка й депозит в описі, ключ назви, свої банки (з Mono й ті, з яких знімали), напрям, категорія накопичень, категорія зняття', () => {
  const c = setup().ctx, S = x => JSON.stringify(c.saveOf_(x));
  assert.strictEqual(S('Поповнення «На відпустку 🌴»'), JSON.stringify({ dir: 'in', jar: 'на відпустку', dep: false }));
  assert.strictEqual(S('Регулярне поповнення «На ремонт»'), JSON.stringify({ dir: 'in', jar: 'на ремонт', dep: false }));
  assert.strictEqual(S('Часткове зняття банки «На відпустку 🌴»'), JSON.stringify({ dir: 'out', jar: 'на відпустку', dep: false }));
  assert.strictEqual(S('Виплата банки «Відпочинок 2027🏖»'), JSON.stringify({ dir: 'out', jar: 'відпочинок 2027', dep: false }));
  assert.strictEqual(S('Поповнення депозиту'), JSON.stringify({ dir: 'in', jar: '', dep: true }));
  assert.strictEqual(S('Повернення депозиту'), JSON.stringify({ dir: 'out', jar: '', dep: true }));
  ['Виплата відсотків за депозитом', 'Поповнення мобільного', 'Переказ на картку', 'З Білої картки', 'Поповнення: зняття банки'].forEach(x => assert.strictEqual(c.saveOf_(x), null, x));
  assert.strictEqual(c.jarKey_('На 15% ₴ 🆘'), 'на 15%');
  assert.strictEqual(c.jarKey_('На велосипед X5 🚲'), c.jarKey_('на велосипед x5'));
  const own = c.jarsOwn_(['На ремонт'], ['Часткове зняття банки «На відпустку 🌴»', 'Поповнення «Збір на дрон»', 'Переказ на картку']);
  assert.strictEqual(JSON.stringify(Object.keys(own).sort()), JSON.stringify(['на відпустку', 'на ремонт']));
  assert.ok(c.saveOwn_('Поповнення «На відпустку»', -1340, own), 'своя (з неї знімали)');
  assert.strictEqual(c.saveOwn_('Поповнення «Збір на дрон»', -1340, own), null, 'чужа банка: переказ');
  assert.strictEqual(c.saveOwn_('Поповнення «На ремонт»', 1340, own), null, 'не той напрям');
  assert.ok(c.saveOwn_('Поповнення депозиту', -7300, {}), 'депозит завжди свій');
  assert.strictEqual(c.saveCat_({ [SAVE]: 'Заощадження', [SELF]: 'Заощадження' }), SAVE);
  assert.strictEqual(c.saveCat_({ [SELF]: 'Заощадження' }), SELF);
  assert.strictEqual(c.saveCat_({ 'Мої накопичення': 'Заощадження', Продукти: 'Витрати' }), 'Мої накопичення');
  assert.strictEqual(c.saveCat_({ Продукти: 'Витрати' }), '');
  const types = c.catTypes_(setup().ss), sv = c.saveOf_('Часткове зняття банки «На відпустку»');
  const rows = [bankRow('2026-11-20', 1340, SELF, 'Поповнення «На відпустку»', -1340), bankRow('2026-11-02', 860, SAVE, 'Поповнення «На відпустку»', -860),
    bankRow('2026-11-25', 700, SAVE, 'Поповнення «На ремонт»', -700)];
  assert.strictEqual(c.saveBackCat_(rows, sv, types, '2026-11-28'), SELF, 'останнє поповнення тієї ж банки');
  assert.strictEqual(c.saveBackCat_(rows, sv, types, '2026-11-10'), SAVE, 'до дати зняття');
  assert.strictEqual(c.saveBackCat_([], sv, types, '2026-11-28'), SAVE, 'немає: «Заощадження»');
});

t('B-10, імпорт: поповнення своєї банки й депозиту: «Заощадження» (не червоне, «✅ факт»); зняття мінусом; чужа банка й благодійна як і раніше; ваше правило важливіше', () => {
  const env = setup(), c = env.ctx, run = pure(env);
  const p = run([op('j1', -1340, { description: 'Поповнення «На відпустку 🌴»', _feeSplit: 4690 }), op('j1#fee', -46.9, { description: 'Комісія · Поповнення «На відпустку 🌴»', _fee: true, _parent: 'j1' }),
    op('j2', 420, { description: 'Часткове зняття банки «На відпустку 🌴»' }), op('j3', -860, { description: 'Поповнення «Збір на дрон»' }),
    op('j4', -150, { description: 'Поповнення «Збір на ліки»', mcc: 8398 }), op('j5', -7300, { description: 'Поповнення депозиту' }),
    op('j6', 3100, { description: 'Повернення депозиту' })], [], { jarsSaved: ['На відпустку'] });
  assert.strictEqual(JSON.stringify(p.drafts.map(d => [d.bank[0], d.b, d.c, d.e])), JSON.stringify([
    ['j1', 1340, SAVE, FACT], ['j1#fee', 46.9, 'Комісії й відсотки банку', FACT], ['j2', -420, SAVE, FACT], ['j3', 860, RED, DRAFT], ['j4', 150, '', DRAFT],
    ['j5', 7300, SAVE, FACT], ['j6', -3100, SAVE, FACT]]));
  assert.ok(/ · 🫙 накопичення$/.test(p.drafts[0].d), p.drafts[0].d);
  assert.ok(/ · надходження · 🫙 накопичення назад$/.test(p.drafts[2].d), p.drafts[2].d);
  assert.ok(p.drafts[2].d.indexOf('↩ мінусом') < 0, 'без другої позначки');
  assert.strictEqual(p.stats.saves, 4); assert.strictEqual(p.stats.deps, 2); assert.strictEqual(p.stats.transfers, 1);
  assert.ok(/своя банка: накопичення/.test(p.log[0][8]), p.log[0][8]);
  // своя: з неї вже знімали (без списку з Mono)
  const q = run([op('k1', -1340, { description: 'Поповнення «На ремонт»' })], [bankRow('2026-11-05', -700, SAVE, 'Часткове зняття банки «На ремонт»', 700)]);
  assert.strictEqual(q.drafts[0].c, SAVE);
  // ваше правило раніше за банку
  const rules = c.parseRules_([['так', 'Поповнення «На %»', 'опис банку', 'усі', OWN, '', '']]);
  const r = run([op('k2', -1340, { description: 'Поповнення «На 15%»' })], [], { rules: rules, jarsSaved: ['На 15%'] });
  assert.strictEqual(r.drafts[0].c, OWN); assert.strictEqual(r.stats.saves, 0);
});

t('B-10, B-18: поповнення своєї банки закриває план накопичень поруч («Заплати собі»), але не план витрат («Хмарне сховище» ±25 %) і без підказки на ньому; зняття: категорія поповнення', () => {
  const env = setup(), run = pure(env);
  const j = [plan(60, 'Собі на банку', '2026-12-03', 1340, SELF), plan(61, 'Хмарне сховище', '2026-12-05', 640, 'Підписки')];
  const p = run([op('s1', -1340, { description: 'Поповнення «На відпустку»' }), op('s2', -600, { description: 'Поповнення «На відпустку»' })], j, { jarsSaved: ['На відпустку'] });
  assert.strictEqual(JSON.stringify(p.drafts.map(d => [d.bank[0], d.c])), JSON.stringify([['s1', SELF], ['s2', SAVE]]));
  assert.ok(p.drafts[0].d.indexOf('[Регулярний] Собі на банку: 12.2026 · Поповнення «На відпустку» · 🫙 накопичення') === 0, p.drafts[0].d);
  assert.strictEqual(JSON.stringify(p.closes.map(x => x.row)), '[60]', 'підписку банкою не закрито');
  assert.ok(p.drafts[1].d.indexOf('💡') < 0, p.drafts[1].d); assert.strictEqual(p.planMiss.length, 0);
  // зняття після поповнення «Заплати собі» тієї ж банки: мінусом у «Заплати собі»
  const jr = [bankRow('2026-12-01', 1340, SELF, '[Регулярний] Собі на банку: 12.2026 · Поповнення «На відпустку»', -1340, { bank: ['s1', 'Поповнення «На відпустку»', -1340, 4829, '', ''] })];
  const q = run([op('s3', 420, { description: 'Часткове зняття банки «На відпустку»' })], jr);
  assert.strictEqual(JSON.stringify([q.drafts[0].c, q.drafts[0].b]), JSON.stringify([SELF, -420]));
  // чужа банка: план витрат поруч (±25 %) не підказується: банки не кандидати
  const r = run([op('s4', -600, { description: 'Поповнення «Збір на дрон»' })], [plan(61, 'Хмарне сховище', '2026-12-05', 700, 'Підписки')]);
  assert.strictEqual(r.drafts[0].c, RED); assert.ok(r.drafts[0].d.indexOf('💡') < 0, r.drafts[0].d); assert.strictEqual(r.planMiss.length, 0);
});

t('B-31, B-18: підказка «схоже, вже сплачено»: одна операція на одному плані (найкраща пара); раніше ніж за 5 днів лише та сама сума; банки й грейс не кандидати', () => {
  const env = setup(), c = env.ctx, types = c.catTypes_(env.ss), today = '2026-11-29';
  const rules = ['Собі на банку', 'Внесок у фонд', 'Відпустка середина', 'Відпустка в кінці', 'Хмарне сховище'].map(x => ({ name: x, on: true, debt: false, budget: false, bank: '' }));
  const red = (r, key, amt, desc, o) => row(Object.assign({ row: r, key: key, b: amt, c: RED, e: DRAFT, d: desc, bank: ['h' + r, desc, -amt, 4829, '', ''] }, o || {}));
  const plans = [plan(60, 'Собі на банку', '2026-12-03', 1410, SELF), plan(61, 'Внесок у фонд', '2026-12-07', 1410, 'Благодійність'),
    plan(62, 'Відпустка середина', '2026-12-17', 1400, SAVE), plan(63, 'Відпустка в кінці', '2026-12-29', 1400, SAVE, { ajKey: '2026-12-17' })];
  let h = c.planHints_(rules, plans.concat([red(80, '2026-11-29', 1310, 'Переказ на картку')]), today, types);
  assert.strictEqual(JSON.stringify(h.map(x => x.row)), '[60]', 'лише найкращий план (раніше: 4)');
  assert.strictEqual(c.planHints_(rules, plans.concat([red(80, '2026-11-29', 1180, 'Переказ на картку')]), today, types).length, 0, 'версія 0.5.29 (B-49): на 16 % менше вже не підказка (було ±25 %)');
  // та сама сума раніше ніж за 5 днів: так
  h = c.planHints_(rules, plans.slice(2, 3).concat([red(81, '2026-12-01', 1400, 'Переказ на картку')]), '2026-12-01', types);
  assert.strictEqual(JSON.stringify(h.map(x => x.row)), '[62]');
  h = c.planHints_(rules, plans.slice(2, 3).concat([red(82, '2026-12-01', 1340, 'Переказ на картку')]), '2026-12-01', types);
  assert.strictEqual(h.length, 0, 'на 4 % менше за 16 днів до плану: ні');
  // дві операції, два плани: кожна на своєму
  h = c.planHints_(rules, plans.slice(0, 2).concat([red(83, '2026-12-01', 1345, 'Переказ на картку'), red(84, '2026-12-06', 1310, 'Переказ на картку')]), today, types);
  assert.strictEqual(JSON.stringify(h.map(x => [x.row, x.text.slice(21, 32)]).sort()), JSON.stringify([[60, '01.12 1 345'], [61, '06.12 1 310']]));
  // банка (навіть чужа) і перекидання для грейсу: ні
  const cloud = plan(65, 'Хмарне сховище', '2026-12-05', 640, 'Підписки');
  h = c.planHints_(rules, [cloud, red(85, '2026-12-02', 600, 'Поповнення «Збір на дрон»')], '2026-12-02', types);
  assert.strictEqual(h.length, 0, 'банка не кандидат');
  h = c.planHints_(rules, [cloud, red(86, '2026-12-02', 600, 'Переказ на картку · 💳 грейс: з ліміту на свою картку й назад', { c: OWN, e: FACT })], '2026-12-02', types);
  assert.strictEqual(h.length, 0, 'грейс не кандидат');
  h = c.planHints_(rules, [cloud, red(87, '2026-12-02', 600, 'Переказ на картку')], '2026-12-02', types);
  assert.strictEqual(h.length, 1, 'звичайний переказ: підказка, як і раніше');
});

t('B-26: «Переказ на картку», який ви 4 рази поставили «між своїми», без пари лишається червоним (з версії 0.5.29, B-49, без «зазвичай: …»: за описом без отримувача це різні люди); з парою на іншому вашому рахунку: «між своїми»', () => {
  const env = setup(), run = pure(env);
  const hist = [1, 2, 3, 4].map(i => bankRow('2026-11-0' + i, 2600 + i, OWN, 'Переказ на картку', -(2600 + i)));
  const p = run([op('w1', -3100)], hist);
  assert.strictEqual(JSON.stringify([p.drafts[0].c, p.drafts[0].e]), JSON.stringify([RED, DRAFT]));
  assert.ok(!/зазвичай/.test(p.drafts[0].d), p.drafts[0].d);
  assert.strictEqual(p.stats.learned, 0);
  const pair = row({ row: 90, key: '2026-12-03', b: 3100, c: '', e: DRAFT, acct: 'Mono Біла *1111', bank: ['w0', 'З чорної картки', 3100, 4829, '', ''] });
  const q = run([op('w2', -3100)], hist.concat([pair]));
  assert.strictEqual(q.drafts[0].c, OWN); assert.strictEqual(q.stats.own, 1);
  // інші категорії за історією як і раніше
  const rent = [1, 2, 3].map(i => bankRow('2026-10-0' + i, 9000, 'Оренда житла', 'Переказ на картку', -9000));
  assert.strictEqual(run([op('w3', -9000)], rent).drafts[0].c, 'Оренда житла');
});

t('імпорт Mono: банки з Mono стають своїми й рядками «💰 Накопичення» (залишок, ціль, оновлено); закрита: 0; «не вести» не чіпає; депозит: рядок «Депозит»; звіт', () => {
  const state = { items: [], jars: [{ id: 'jA', title: 'На відпустку 🌴', balance: 1836000, goal: 4000000, currencyCode: 980 },
    { id: 'jB', title: 'На ремонт', balance: 63000, goal: 0, currencyCode: 980 }, { id: 'jC', title: 'USD банка', balance: 10000, goal: 0, currencyCode: 840 }],
    accounts: [{ id: 'acc1', currencyCode: 980, type: 'black', creditLimit: 0, balance: 4000000, iban: 'UA00TEST', maskedPan: ['000000******4321'] }] };
  const env = makeEnv({ mono: url => {
    if (/client-info$/.test(url)) return { code: 200, body: { name: 'Тест', accounts: state.accounts, jars: state.jars } };
    if (/\/personal\/statement\//.test(url)) return { code: 200, body: state.items };
    return { code: 404, body: 'no' };
  }, promptText: 'uTestToken' + 'q'.repeat(30) });
  env.ss.insertSheet('Аркуш1'); env.ctx.setupTemplate();
  const c = env.ctx, reg = env.ss.getSheetByName('Регулярні'), k = day(env, 0);
  c.connectMono();
  const sec = hh => Math.floor(env.Utilities.parseDate(k + ' ' + hh + ':00', TZ, 'yyyy-MM-dd HH:mm:ss').getTime() / 1000);
  state.items = [{ id: 'm1', time: sec('09:00'), description: 'Поповнення «На ремонт»', mcc: 4829, amount: -134000, balance: 3866000 },
    { id: 'm2', time: sec('09:10'), description: 'Поповнення депозиту', mcc: 4829, amount: -730000, balance: 3136000 }];
  const r = c.importBank_(env.ss), J = () => c.readJournal_(env.ss), by = id => J().find(o => o.bank[0] === id);
  assert.strictEqual(JSON.stringify([by('m1').c, by('m1').e, by('m2').c]), JSON.stringify([SAVE, FACT, SAVE]), 'нова банка вже своя (з Mono), без зняття');
  assert.strictEqual(JSON.stringify(JSON.parse(env.docProps.getProperty('mono_jars'))), JSON.stringify(['на відпустку', 'на ремонт', 'usd банка']), 'свої й валютні');
  const blk = () => reg.getRange('W17:AC22').getValues();
  let v = blk();
  assert.strictEqual(JSON.stringify(v.slice(0, 3).map(x => x.slice(0, 4))), JSON.stringify([['На відпустку 🌴', 'банка Mono', 18360, 40000], ['На ремонт', 'банка Mono', 630, ''],
    ['Депозит', 'депозит', '', '']]));
  assert.ok(Object.prototype.toString.call(v[0][6]) === '[object Date]' && v[2][6] === '', 'оновлено: банки Mono');
  assert.strictEqual(String(reg.getRange('W16').getValue()), '💰 Накопичення (назва)');
  assert.ok(/SUMIFS\('Журнал'!\$B\$5:\$B\$3004,'Журнал'!\$D\$5:\$D\$3004,IF\(X17="депозит","\*депозит\*"/.test(reg.getRange('AA17').getFormula()), reg.getRange('AA17').getFormula());
  assert.ok(/"Заощадження"/.test(reg.getRange('AA17').getFormula()) && /"Резерв"/.test(reg.getRange('AA17').getFormula()));
  assert.ok(/цілі/.test(reg.getRange('AB17').getFormula()) && /оновлено/.test(reg.getRange('AB17').getFormula()));
  assert.ok(/^=SUMIFS\(Y17:Y30,X17:X30,"<>не вести"\)$/.test(reg.getRange('Y31').getFormula()), reg.getRange('Y31').getFormula());
  const txt = c.importReport_(r).join('\n');
  assert.ok(/🫙 Свої банки й депозит: <b>2<\/b>/.test(txt), txt);
  assert.ok(/💰 Нові банки в накопиченнях \(«💳 Платежі»\): <b>На відпустку 🌴, На ремонт/.test(txt), txt);
  assert.ok(/💰 Депозит: рядок «Депозит»/.test(txt), txt);
  // «не вести», закрита банка, залишок оновлюється
  reg.getRange('X17').setValue('не вести');
  state.jars = [{ id: 'jA', title: 'На відпустку 🌴', balance: 1999900, goal: 4000000, currencyCode: 980 }];
  state.items = [];
  c.importBank_(env.ss);
  v = blk();
  assert.strictEqual(JSON.stringify(v.slice(0, 2).map(x => x.slice(0, 3))), JSON.stringify([['На відпустку 🌴', 'не вести', 18360], ['На ремонт', 'банка Mono', 0]]));
  assert.strictEqual(v[3][0], '', 'нових рядків немає');
});

t('крок 47 на старій таблиці: блок «💰 Накопичення»; чернетки своїх банок і депозиту: накопичення (зняття мінусом), чужа лишається; підказки на планах за новими правилами; удруге нічого', () => {
  const env = setup(), c = env.ctx, ss = env.ss, reg = ss.getSheetByName('Регулярні'), j = ss.getSheetByName('Журнал'), dp = env.docProps;
  reg.getRange('W16:AC31').clearContent();
  assert.strictEqual(c.savingsOk47_(ss), false);
  const k0 = day(env, -3), k1 = day(env, -2), cloud = day(env, 4);
  reg.getRange(5 + reg.getRange('A5:A60').getValues().findIndex(r => !r[0]), 1, 1, 5).setValues([['Хмарне сховище', 'Підписки', 640, Number(cloud.slice(8)), 'щомісяця']]);
  c.regPlansSync_(ss);
  const at = () => c.readJournal_(ss).filter(o => !o.blank).reduce((m, o) => Math.max(m, o.row), 4) + 1;
  const put = (key, b, cat, d, id, desc, amt) => { const r = at(); j.getRange(r, 1, 1, 5).setValues([[D(env, key), b, cat, d, DRAFT]]); j.getRange(r, 25, 1, 8).setValues([[id, desc, amt, 4829, '', '', Date.now() + r, '']]); return r; };
  put(k0, 600, RED, 'Поповнення «На відпустку»', 'd1', 'Поповнення «На відпустку»', -600);
  put(k1, 420, RED, 'Часткове зняття банки «На відпустку» · надходження', 'd2', 'Часткове зняття банки «На відпустку»', 420);
  put(k1, 860, RED, 'Поповнення «Збір на дрон»', 'd3', 'Поповнення «Збір на дрон»', -860);
  put(k1, 7300, RED, 'Поповнення депозиту', 'd4', 'Поповнення депозиту', -7300);
  // стара підказка (з банки) на плані підписки
  const pl = c.readJournal_(ss).find(o => o.e === REG && o.d.indexOf('[Регулярний] Хмарне сховище:') === 0 && o.key === cloud);
  j.getRange(pl.row, env.colNum('Z')).setValue('схоже, вже сплачено: ' + k0.slice(8) + '.' + k0.slice(5, 7) + ' 600 ₴ «Поповнення «На відпустку»»: оберіть там категорію «Підписки», і план закриється');
  dp.setProperty('schema_v', '46');
  const step = K(c, 'STEPS').find(x => x.v === 47);
  assert.ok(step, 'крок 47 є');
  assert.strictEqual(c.schemaTick_(ss), true);
  assert.ok(Number(dp.getProperty('schema_v')) >= 47); assert.strictEqual(step.done(ss), true);
  assert.strictEqual(String(reg.getRange('W16').getValue()), '💰 Накопичення (назва)');
  const by = id => c.readJournal_(ss).find(o => o.bank[0] === id);
  assert.strictEqual(JSON.stringify(['d1', 'd2', 'd3', 'd4'].map(id => [by(id).c, by(id).b, by(id).e])), JSON.stringify([[SAVE, 600, FACT], [SAVE, -420, FACT], [RED, 860, DRAFT],
    [SAVE, 7300, FACT]]));
  assert.ok(/ · 🫙 накопичення назад$/.test(by('d2').d), by('d2').d);
  assert.strictEqual(JSON.stringify(reg.getRange('W17:X17').getValues()[0]), JSON.stringify(['Депозит', 'депозит']));
  const pl2 = c.readJournal_(ss).find(o => o.row === pl.row);
  assert.strictEqual(String(pl2.bank[1] || ''), '', 'хибна підказка з банки зникла');
  const rep = JSON.parse(dp.getProperty('schema_last') || '{}'), lines = JSON.stringify((rep.steps || []).filter(x => x.v === 47));
  assert.ok(/Свої банки й депозит у чернетках: 3 \(поповнень 2, знять 1\)/.test(lines), lines.slice(0, 600));
  // удруге нічого
  assert.strictEqual(JSON.stringify(c.stepSavings47_(ss)), '[]');
});

t('після імпорту: старі чернетки за правилом з категорією накопичень чи витрат, якщо це надходження: мінусом (як в імпорті, B-30); своя банка теж; причина «з ліміту» для накопичень: «Інше»', () => {
  const env = setup(), c = env.ctx, ss = env.ss, j = ss.getSheetByName('Журнал'), k = day(env, -1);
  const rr = ss.getSheetByName('Правила'), free = 5 + rr.getRange('A5:A200').getValues().findIndex(r => !r[0]);
  rr.getRange(free, 1, 1, 5).setValues([['так', 'кешбек на банку', 'опис банку', 'усі', SAVE]]);
  const put = (r, b, d, id, desc, amt) => { j.getRange(r, 1, 1, 5).setValues([[D(env, k), b, RED, d, DRAFT]]); j.getRange(r, 25, 1, 8).setValues([[id, desc, amt, 4829, '', '', Date.now() + r, '']]); };
  put(5, 230, 'Кешбек на банку · надходження', 'e1', 'Кешбек на банку', 230);
  put(6, 420, 'Часткове зняття банки «На ремонт» · надходження', 'e2', 'Часткове зняття банки «На ремонт»', 420);
  assert.strictEqual(c.draftsRecat_(ss), 2);
  const by = id => c.readJournal_(ss).find(o => o.bank[0] === id);
  assert.strictEqual(JSON.stringify([by('e1').c, by('e1').b, by('e2').c, by('e2').b]), JSON.stringify([SAVE, -230, SAVE, -420]));
  assert.ok(/ · ↩ мінусом: надходження в «Заощадження»$/.test(by('e1').d), by('e1').d);
  // поповнення банки з ліміту: причина «Інше», а не «не вистачило до зарплати»
  const cx = { list: K(c, 'REASONS_START'), types: c.catTypes_(ss), holes: {}, learned: {}, big: 0 };
  assert.strictEqual(c.reasonFor_({ c: SAVE, b: 1340, d: 'Поповнення «На ремонт»', bank: ['e3', 'Поповнення «На ремонт»'] }, cx), 'Інше');
  assert.strictEqual(c.reasonFor_({ c: 'Продукти', b: 340, d: 'АТБ', bank: ['e4', 'АТБ'] }, cx), '📅 Не вистачило до зарплати');
});

console.log(n + ' tests passed');
