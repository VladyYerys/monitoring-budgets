// Свої картки (0.5.26, крок 53, B-36, B-37): переказ між своїми нейтральний лише з парою на іншому рахунку в таблиці, і пара шукається завжди,
// навіть коли опис уже каже «З Білої картки»; картки в таблиці немає: гроші з неї йдуть у «мої», а кругла сума питає, чи це не позика; підключили
// картку: ті самі рядки знову «між своїми». Дані вигадані. «Зараз» застигло на 10.03.2027.
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock');
const kit = require('./perfkit');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const K = (c, s) => vm.runInContext(s, c);
const eq = (a, b, msg) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), msg);
const TZ = 'Europe/Kiev', FACT = '✅ факт', DRAFT = '🏦 чернетка', RED = '↔ Переказ (уточніть)', OWN = 'Переказ між своїми рахунками', FROM = 'Переказ з власного рахунку';
const LOAN = 'Отримано в борг / кредит', P2P = 4829, MARK = '💳 грейс: з ліміту на свою картку й назад';

function setup(accs) {
  const env = makeEnv();
  kit.freeze(env, kit.T0);
  env.ss.insertSheet('Аркуш1'); env.ctx.setupTemplate(); env.ctx.modSet_(env.ss, 'debts', true);
  env.ss.getSheetByName('Налаштування').getRange('B4').setValue(env.Utilities.parseDate('2027-01-01', TZ, 'yyyy-MM-dd'));
  (accs || ['Mono Чорна *0001']).forEach(x => { const a = typeof x === 'string' ? { name: x } : x; env.ctx.accEnsure_(env.ss, Object.assign({ key: 'k:' + a.name, bank: 'Mono' }, a)); });
  return env;
}
const sec = (env, key, hm) => Math.floor(env.Utilities.parseDate(key + ' ' + (hm || '12:00') + ':00', TZ, 'yyyy-MM-dd HH:mm:ss').getTime() / 1000);
/** Операція: [опис, сума, день, час, інше]. */
const op = (env, id, x) => Object.assign({ id: id, time: sec(env, x[2] || '2027-03-09', x[3]), description: x[0], mcc: P2P, amount: Math.round(x[1] * 100), hold: false, comment: '' }, x[4] || {});
let id = 0;
/** Імпорт операцій рахунку (за частиною назви). → id операцій */
function imp(env, name, list) {
  const c = env.ctx, acc = c.accList_(env.ss).find(a => a.name.indexOf(name) >= 0), items = list.map(x => op(env, 'o' + (++id), x)), F = f => it => env.Utilities.formatDate(new Date(it.time * 1000), TZ, f);
  const r = c.bankIngest_(env.ss, { acc: acc, items: items.reduce((a, it) => a.concat(it._fee1 ? [Object.assign({}, it, { _feeSplit: it._fee1 }), Object.assign({}, it, { id: it.id + '#fee', _fee: true, _parent: it.id,
    amount: -it._fee1, description: 'Комісія · ' + it.description })] : [it]), []), pending: [], dateOf: F('yyyy-MM-dd'), timeOf: F('dd.MM.yyyy HH:mm'), src: 'mono' });
  kit.recalc(env);
  return { r: r, ids: items.map(x => x.id) };
}
const J = env => env.ctx.readJournal_(env.ss), by = (env, x) => J(env).find(o => o.bank[0] === x), ce = (env, x) => { const o = by(env, x); return [o.c, o.e]; };

t('B-37: переказ на Білу картку, яку теж підключено: обидва рядки «між своїми», у будь-якому порядку імпорту й коли опис уже каже «З платинової картки»', () => {
  [['З платинової картки', true], ['З платинової картки', false], ['Переказ з картки', true], ['Переказ з картки', false]].forEach(x => {
    const env = setup(['Mono Platinum *0001', 'Mono Біла *0002']), P = () => imp(env, 'Platinum', [['Переказ на картку', -640.5, '2027-03-09', '10:00']]).ids[0];
    const W = () => imp(env, 'Біла', [[x[0], 640.5, '2027-03-09', '10:00'], ['TECHNOMIX', -640.5, '2027-03-09', '12:00', { mcc: 5732 }]]).ids;
    let p, w;
    if (x[1]) { p = P(); w = W(); } else { w = W(); p = P(); }
    eq([ce(env, p), ce(env, w[0]), by(env, w[1]).c], [[OWN, FACT], [OWN, FACT], 'Техніка'], x.join(' '));
  });
});

t('Telegram після імпорту двох карток: переказ між своїми не «списано» й не «надійшло», його категорія вже остаточна, червоних не рахуємо; без підказок «схоже на план»', () => {
  const state = { by: {} }, bal = 5000000, at = '2027-03-10';
  const env = makeEnv({ mono: url => {
    if (/client-info$/.test(url)) return { code: 200, body: { name: 'Тест', accounts: [{ id: 'aP', currencyCode: 980, type: 'platinum', creditLimit: 100000, balance: bal, iban: 'UA00P', maskedPan: ['000000******0001'] },
      { id: 'aW', currencyCode: 980, type: 'white', creditLimit: 0, balance: bal, iban: 'UA00W', maskedPan: ['000000******0002'] }] } };
    const m = /statement\/(\w+)\//.exec(url); return { code: 200, body: (m && state.by[m[1]]) || [] };
  }, promptText: ['uTestToken' + 'p'.repeat(30), '1,2'] }), c = env.ctx;
  kit.freeze(env, kit.T0); env.ss.insertSheet('Аркуш1'); c.setupTemplate(); c.connectMono();
  eq(c.accList_(env.ss).map(a => [a.name, a.kind]), [['Mono Platinum *0001', 'основна картка'], ['Mono Біла *0002', 'інша картка']]);
  const j = env.ss.getSheetByName('Журнал'), o = (i, d, a, hm, mcc, fee) => ({ id: i, time: sec(env, at, hm), description: d, mcc: mcc || P2P, amount: Math.round(a * 100), balance: bal, commissionRate: fee || 0 });
  j.getRange(5, 1, 1, 5).setValues([[env.Utilities.parseDate('2027-03-11', TZ, 'yyyy-MM-dd'), 7000, 'Комуналка', '[Регулярний] Комуналка: 03.2027', '🔁 план регулярний']]);
  env.docProps.setProperty('mono_fee_included', 'так');                    // комісія 3,5 % входить у суму операції: на Білу прийшло без неї
  state.by = { aP: [o('p1', 'Переказ на картку', -6831, '09:00', 0, 23100), o('p2', 'АТБ', -210, '09:30', 5411)], aW: [o('w1', 'З платинової картки', 6600, '09:00'), o('w2', 'Від: Олена Коваленко', 340, '10:00')] };
  const r = c.importBank_(env.ss), s = c.importText_(env.ss, r, { at: '12:45', attempt: 0 });
  eq([ce(env, 'p1'), ce(env, 'w1')], [[OWN, FACT], [OWN, FACT]]); assert.ok(by(env, 'p1').d.indexOf('💡') < 0 && by(env, 'w1').d.indexOf('💡') < 0, by(env, 'p1').d + by(env, 'w1').d); eq(r.planMiss, []);
  assert.ok(/Нових операцій: <b>5<\/b> · списано <b>441 ₴<\/b> · надійшло <b>340 ₴<\/b> · між своїми 2/.test(s), '210 і комісія 231: ' + s); assert.ok(/📆 Сьогодні: списано <b>441 ₴<\/b>, надійшло 340 ₴ \(3 опер\.\)/.test(s), s);
  assert.ok(J(env).some(x => x.d === '[Регулярний] Комуналка: 03.2027' && x.e === '🔁 план регулярний'), 'план Комуналки чекає свого платежу');
  assert.ok(/↔ Нових переказів: 1: оберіть категорію/.test(s), s); eq([r.transfers, r.pairs], [1, 1]);
});

t('B-37: пара за часом: два однакові перекази в один день, імпорти різні; чужий переказ на ту саму суму о іншій годині парою не стає; своя картка сама собі не пара', () => {
  const env = setup(['Mono Platinum *0001', 'Mono Біла *0002']);
  const a = imp(env, 'Platinum', [['Переказ на картку', -700, '2027-03-09', '09:00'], ['Переказ на картку', -700, '2027-03-09', '19:00']]).ids;
  imp(env, 'Біла', [['З платинової картки', 700, '2027-03-09', '19:00']]);
  eq([ce(env, a[0]), ce(env, a[1])], [[RED, DRAFT], [OWN, FACT]], 'той, що о 19:00');
  imp(env, 'Біла', [['З платинової картки', 700, '2027-03-09', '09:00']]);
  eq([ce(env, a[0]), ce(env, a[1])], [[OWN, FACT], [OWN, FACT]], 'другий дістався решті');
  // друзям і від друзів: та сама сума того ж дня, але не той самий переказ
  const f = imp(env, 'Platinum', [['Переказ на картку', -910, '2027-03-08', '09:00']]).ids[0], g = imp(env, 'Біла', [['Від: Олена Коваленко', 910, '2027-03-08', '17:40']]).ids[0];
  eq([by(env, f).c, by(env, g).c], [RED, RED]);
  // рядки основної картки до версії з «Рахунком» (AF порожній): це вона сама
  const h = imp(env, 'Platinum', [['Переказ на картку', -333, '2027-03-07', '09:00']]).ids[0], j = env.ss.getSheetByName('Журнал');
  j.getRange(by(env, h).row, 32).setValue('');
  eq(by(env, imp(env, 'Platinum', [['Від: Олена Коваленко', 333, '2027-03-07', '09:20']]).ids[0]).c, RED);
});

t('B-36: Білу картку не підключено: гроші з неї «Переказ з власного рахунку» («мої»), «✅ факт»; звіт і Telegram про це кажуть; на неї: червоне з підказкою; з ФОП і з доларової теж', () => {
  const env = setup(), c = env.ctx;
  const x = imp(env, 'Чорна', [['З Білої картки', 1370.5, '2027-03-05'], ['На білу картку', -811, '2027-03-06'], ['З гривневого рахунку ФОП', 9130, '2027-03-07'], ['З доларової картки', 2745, '2027-03-08'],
    ['Від: Олена Коваленко', 340, '2027-03-08']]);
  eq(x.ids.map(i => ce(env, i)), [[FROM, FACT], [RED, DRAFT], [FROM, FACT], [FROM, FACT], [RED, DRAFT]]);
  assert.ok(/ · 💡 цієї картки немає в таблиці/.test(by(env, x.ids[1]).d), by(env, x.ids[1]).d);
  assert.ok(by(env, x.ids[0]).d.indexOf('зазвичай') < 0 && by(env, x.ids[0]).d.indexOf('💡') < 0, by(env, x.ids[0]).d);
  eq(x.r.plan.ownIn.map(y => [y.key, y.abs, !!y.ask]), [['2027-03-05', 1370.5, false], ['2027-03-07', 9130, false], ['2027-03-08', 2745, false]]);
  const rep = Object.assign(K(c, 'emptyReport_()'), { accounts: ['a'], ownIn: x.r.plan.ownIn }), html = c.importReport_(rep).join('\n'), tg = c.importText_(env.ss, rep, { at: '12:45', attempt: 0 });
  assert.ok(/↔ Зі своїх рахунків, яких немає в таблиці, у «мої»: <b>05\.03 1 371 ₴ «З Білої картки»; 07\.03 9 130 ₴/.test(html), html);
  assert.ok(/↔ Зі своїх рахунків у «мої»: 05\.03 1 371 ₴ «З Білої картки»/.test(tg), tg);
  // категорію з «Довідника» прибрали: червоне, як і раніше
  const env2 = setup(), d = env2.ss.getSheetByName('Довідник'), r = d.getRange('A5:A84').getValues().findIndex(y => y[0] === FROM) + 5;
  d.getRange(r, 1, 1, 5).clearContent();
  eq(ce(env2, imp(env2, 'Чорна', [['З Білої картки', 1370.5]]).ids[0]), [RED, DRAFT]);
});

t('B-36: кругла сума від 5 000 ₴ з картки поза таблицею: чернетка «між своїми» (не в «моїх») і питання «ваші гроші чи позика?»; двічі відповіли однаково: далі без питань', () => {
  const env = setup(), c = env.ctx;
  const x = imp(env, 'Чорна', [['З Білої картки', 11000, '2027-02-05']]), o = by(env, x.ids[0]);
  eq([o.c, o.e], [OWN, DRAFT]); assert.ok(/💡 ваші гроші чи позика\?/.test(o.d), o.d);
  assert.strictEqual(x.r.plan.ownIn[0].ask, true);
  const rep = Object.assign(K(c, 'emptyReport_()'), { accounts: ['a'], ownIn: x.r.plan.ownIn });
  [c.importReport_(rep).join('\n'), c.importText_(env.ss, rep, { at: '12:45', attempt: 0 })].forEach(s => assert.ok(/💡 «З Білої картки» 11 000 ₴ \(05\.02\): ваші гроші чи позика\?/.test(s) && s.indexOf(FROM) > 0 && s.indexOf(LOAN) > 0, s));
  const j = env.ss.getSheetByName('Журнал'), set = (i, cat) => j.getRange(by(env, i).row, 3, 1, 3).setValues([[cat, by(env, i).d, FACT]]);
  set(x.ids[0], FROM);
  const y = imp(env, 'Чорна', [['З Білої картки', 6000, '2027-02-20']]).ids[0]; eq(ce(env, y), [OWN, DRAFT], 'один раз ще не звичка'); set(y, FROM);
  eq(ce(env, imp(env, 'Чорна', [['З Білої картки', 7000, '2027-03-08']]).ids[0]), [FROM, FACT]);
});

t('гроші, що пішли на свою картку «між своїми» (ви так поставили), повертаються теж «між своїми»; більше, ніж пішло: у «мої»', () => {
  const env = setup(), j = env.ss.getSheetByName('Журнал');
  const a = imp(env, 'Чорна', [['Переказ на картку', -2340, '2027-03-02']]).ids[0];
  j.getRange(by(env, a).row, 3).setValue(OWN); j.getRange(by(env, a).row, 5).setValue(FACT);
  const x = imp(env, 'Чорна', [['З Білої картки', 1480, '2027-03-05'], ['З Білої картки', 900, '2027-03-07'], ['З Білої картки', 640, '2027-03-08']]).ids;
  eq(x.map(i => by(env, i).c), [OWN, FROM, OWN], '1 480 з 2 340; 900 вже більше за решту 860; 640 знову вміщається');
});

t('підключили Білу картку й завантажили її історію: «Переказ з власного рахунку» і позначені позикою знову «між своїми», з пари зникає й підказка; повторний імпорт нічого не міняє', () => {
  const env = setup(), c = env.ctx, j = env.ss.getSheetByName('Журнал');
  const x = imp(env, 'Чорна', [['З Білої картки', 1370.5, '2027-02-05', '10:01'], ['З Білої картки', 11000, '2027-02-09', '11:00'], ['З Білої картки', 6000, '2027-02-19', '12:00'], ['Переказ на картку', -455, '2027-02-18', '13:00']]).ids;
  j.getRange(by(env, x[2]).row, 3).setValue(LOAN); j.getRange(by(env, x[2]).row, 5).setValue(FACT);
  c.accEnsure_(env.ss, { key: 'k:w', name: 'Mono Біла *0002', bank: 'Mono' });
  const wr = imp(env, 'Біла', [['На чорну картку', -1370.5, '2027-02-05', '10:01'], ['На чорну картку', -11000, '2027-02-09', '11:00'], ['Переказ на картку', -6000, '2027-02-19', '12:00'], ['З чорної картки', 455, '2027-02-18', '13:00'],
    ['PETHOUSE', -265, '2027-02-19', '13:00', { mcc: 5995 }]]), w = wr.ids;
  const rep = c.accReport_(c.accList_(env.ss)[1], [], wr.r, () => '2027-03-09', '2027-03-09'), full = c.mergeReport_(K(c, 'emptyReport_()'), rep);
  eq([rep.pairs, rep.paired, rep.facts], [4, 3, 5], 'пар 4 (кругла сума й так «між своїми»), нових фактів 5: рядки першої картки окремо');
  [c.periodSummary_(rep), c.importSummary_(full)].forEach(s => assert.ok(/старих переказів стало «між своїми»:? 3/.test(s), s)); assert.ok(/вже були в журналі й тепер теж «між своїми»: <b>3<\/b>/.test(c.importReport_(full).join('\n')));
  assert.ok(/↔ Старих переказів стало «між своїми»: 3/.test(c.importText_(env.ss, full, { at: '12:45', attempt: 0 })));
  eq(x.map(i => ce(env, i)), [[OWN, FACT], [OWN, FACT], [OWN, FACT], [OWN, FACT]]); eq(w.slice(0, 4).map(i => ce(env, i)), [[OWN, FACT], [OWN, FACT], [OWN, FACT], [OWN, FACT]]);
  assert.ok(by(env, x[1]).d.indexOf('💡') < 0, by(env, x[1]).d); assert.strictEqual(by(env, w[4]).c, 'Тварини');
  // тепер її підключено: нова операція «З Білої картки» чекає пари, а не йде в «мої»
  eq(ce(env, imp(env, 'Чорна', [['З Білої картки', 730, '2027-03-08', '10:00']]).ids[0]), [OWN, FACT]);
});

t('ФОП: переказ з рахунку ФОП (він теж у таблиці) на картку йде в «мої» («Переказ з власного рахунку»), а не «між своїми», у будь-якому порядку; рахунок ФОП: «між своїми»', () => {
  [true, false].forEach(first => {
    const env = setup(['Mono Чорна *0001', { name: 'Mono ФОП *0009', kind: 'рахунок ФОП' }]);
    const A = () => imp(env, 'Чорна', [['З гривневого рахунку ФОП', 9130, '2027-03-07', '10:00']]).ids[0], F = () => imp(env, 'ФОП', [['Переказ на картку', -9130, '2027-03-07', '10:00']]).ids[0];
    let a, f;
    if (first) { a = A(); eq(ce(env, a), [RED, DRAFT], 'рахунок ФОП у таблиці: чекаємо пари'); f = F(); } else { f = F(); a = A(); }
    eq([ce(env, a), ce(env, f)], [[FROM, FACT], [OWN, FACT]], 'першою картка: ' + first);
  });
});

t('перекидання для грейсу: повернення прийшло раніше за переказ і вже стало «з власного рахунку»: обидва «між своїми» з позначкою; «Назву в банку» зі своєї картки не вчимо', () => {
  const env = setup(), a = imp(env, 'Чорна', [['З Білої картки', 7300.5, '2027-03-07', '18:00']]).ids[0];
  eq(by(env, a).c, FROM);
  const b = imp(env, 'Чорна', [['Переказ на картку', -7300.5, '2027-03-08', '09:00', { _fee1: 25552 }]]).ids[0];
  eq([a, b].map(i => [by(env, i).c, by(env, i).e, by(env, i).d.indexOf(MARK) > 0]), [[OWN, FACT, true], [OWN, FACT, true]]);
  const c = env.ctx; eq([c.payeeShow_('', 'З Білої картки'), c.payeeShow_('', 'З гривневого рахунку ФОП'), c.payeeShow_('', 'Олена К.')], ['', '', 'Олена К.']);
});

t('старі червоні чернетки: правило шаблону «на білу картку → між своїми» не робить нейтральним переказ на картку, якої немає в таблиці', () => {
  const env = setup(), a = imp(env, 'Чорна', [['На білу картку', -811, '2027-03-06']]).ids[0];
  env.ctx.draftsRecat_(env.ss); eq(ce(env, a), [RED, DRAFT]);
  env.ctx.accEnsure_(env.ss, { key: 'k:w', name: 'Mono Біла *0002', bank: 'Mono' });
  env.ctx.draftsRecat_(env.ss); eq(ce(env, a), [OWN, FACT], 'картку підключено: як і раніше');
});

t('крок 53: уже записані «З Білої картки» без пари йдуть у «мої»; перекидання для грейсу, круглі суми, ваші категорії й рядки до старту обліку ні; червоне «З рахунку ФОП» теж отримує категорію', () => {
  const env = setup(), c = env.ctx, j = env.ss.getSheetByName('Журнал');
  const D = k => env.Utilities.parseDate(k, TZ, 'yyyy-MM-dd');
  const put = [['2026-12-20', 415, OWN, 'З Білої картки', FACT], ['2027-02-05', 1370.5, OWN, 'З Білої картки', FACT], ['2027-02-09', 11000, OWN, 'З Білої картки', FACT],
    ['2027-02-14', 5300.5, OWN, 'З Білої картки', FACT, ' · ' + MARK], ['2027-02-20', 611, 'Інші надходження', 'З Білої картки', FACT], ['2027-02-21', 9130, RED, 'З гривневого рахунку ФОП', DRAFT]];
  j.getRange(5, 1, put.length, 5).setValues(put.map(x => [D(x[0]), x[1], x[2], x[3] + ' · надходження' + (x[5] || ''), x[4]]));
  j.getRange(5, 25, put.length, 8).setValues(put.map((x, i) => ['s' + i, x[3], x[1], P2P, '05.02.2027 10:00', '', i, 'Mono Чорна *0001']));
  kit.recalc(env);
  ['own_v53'].forEach(k => env.docProps.deleteProperty(k)); env.docProps.setProperty('schema_v', '52'); c.schemaTick_(env.ss); kit.recalc(env);
  eq(put.map((x, i) => ce(env, 's' + i)), [[OWN, FACT], [FROM, FACT], [OWN, FACT], [OWN, FACT], ['Інші надходження', FACT], [FROM, FACT]]);
  const last = JSON.parse(env.docProps.getProperty('schema_last') || '{}'), text = JSON.stringify(last);
  assert.ok(/05\.02 1 371 ₴/.test(text) && /09\.02 11 000 ₴/.test(text), text.slice(0, 900));
});

console.log(n + ' tests passed');
