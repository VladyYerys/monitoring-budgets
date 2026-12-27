// Нові покупки частинами не губляться (0.5.25, крок 52, B-35): «Платіж X» завжди перший платіж покупки, з «monomarket» у будь-якому написанні чи
// без нього; дві однакові покупки: два рядки; немає вільного рядка: місце звільняє нечіпаний приклад, а як і їх немає, покупка чекає, і про неї каже
// Telegram; повернутий перший платіж: рядка немає; крок 52 додає вже записані. Дані вигадані. «Зараз» застигло на 10.03.2027.
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock');
const kit = require('./perfkit');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const K = (c, s) => vm.runInContext(s, c);
const eq = (a, b, msg) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), msg);
const TZ = 'Europe/Kiev', FACT = '✅ факт', DRAFT = '🏦 чернетка', PLAN = '🔁 план регулярний', RED = '↔ Переказ (уточніть)', PARTS = 'Кредит / розстрочка';
const TOKEN = 'uTestToken' + 'p'.repeat(30), P2P = 4829;

function setup() {
  const state = { items: [], accounts: [{ id: 'acc1', currencyCode: 980, type: 'black', creditLimit: 0, balance: 4000000, iban: 'UA00TEST', maskedPan: ['000000******4321'] }] };
  const env = makeEnv({ mono: url => {
    if (/client-info$/.test(url)) return { code: 200, body: { name: 'Тест', accounts: state.accounts } };
    if (/\/personal\/statement\//.test(url)) return { code: 200, body: state.items };
    return { code: 404, body: 'no' };
  }, promptText: TOKEN });
  kit.freeze(env, kit.T0);
  env.ss.insertSheet('Аркуш1'); env.ctx.setupTemplate(); env.ctx.modSet_(env.ss, 'debts', true);
  env.state = state; env.ctx.connectMono();
  return env;
}
const D = (env, k) => env.Utilities.parseDate(k, TZ, 'yyyy-MM-dd'), reg = env => env.ss.getSheetByName('Регулярні'), jr = env => env.ss.getSheetByName('Журнал');
const at = (env, key, hhmm) => Math.floor(env.Utilities.parseDate(key + ' ' + (hhmm || '12:00') + ':00', TZ, 'yyyy-MM-dd HH:mm:ss').getTime() / 1000);
const op = (env, id, desc, amt, key, hhmm, o) => Object.assign({ id: id, time: at(env, key || '2027-03-10', hhmm || '09:00'), description: desc, mcc: P2P, amount: Math.round(amt * 100), balance: 4000000 }, o || {});
const J = env => env.ctx.readJournal_(env.ss), byId = (env, id) => J(env).find(o => o.bank[0] === id);
const names = env => reg(env).getRange('A5:A54').getValues().map(x => String(x[0])).filter(Boolean);
const rowOf = (env, name) => 5 + reg(env).getRange('A5:A54').getValues().findIndex(x => x[0] === name);
const R = (env, name) => reg(env).getRange('A' + rowOf(env, name) + ':U' + rowOf(env, name)).getValues()[0];
const key = (env, d) => (d && d.getTime ? env.Utilities.formatDate(d, TZ, 'yyyy-MM-dd') : d);
/** [сума, день, «З», вид, назва в банку, увімкнено] рядка боргу. */
const brief = (env, name) => { const r = R(env, name); return [r[2], r[3], key(env, r[5]), r[10], r[13], r[8]]; };
const run = (env, items) => { env.state.items = env.state.items.concat(items); const r = env.ctx.importBank_(env.ss); kit.recalc(env); return r; };
/** Усі 50 рядків ваші: приклади замінено своїми платежами, які почнуться нескоро (вимкнені з версії 1.1.0 поступились би місцем: test_payments.js). */
function fill(env, free) {
  const rows = [];
  for (let i = 0; i < 50 - (free || 0); i++) rows.push(['Свій платіж ' + (i + 1), 'Продукти', 101 + i, 20, 'щомісяця', D(env, '2029-01-01'), '', '', 'так', '', '', '', '', '', '', '']);
  while (rows.length < 50) rows.push(Array(16).fill(''));
  reg(env).getRange('A5:P54').setValues(rows);
  for (let r = 5; r < 55; r++) reg(env).getRange(r, 1).setNote('');
}

t('опис Mono: «Платіж X» це перший платіж з «monomarket» у будь-якому написанні, а без нього лише з MCC 4829; «Платіж за …», інші банки й ваше правило: ні', () => {
  const env = makeEnv(), c = env.ctx, P = (d, m) => c.partsOf_(d, m);
  ['Платіж MEBLIMAX - monomarket', 'Платіж MEBLIMAX- monomarket', 'Платіж MEBLIMAX -monomarket', 'Платіж MEBLIMAX_monomarket', 'Платіж  MEBLIMAX – monomarket'].forEach(d => {
    eq(P(d), { kind: 'first', shop: 'MEBLIMAX', mono: true }, d);
    eq(P(d.replace('Платіж', 'Повне погашення')), { kind: 'final', shop: 'MEBLIMAX', mono: true }, d);
    eq(P(d.replace('Платіж', 'Погашення наступного платежу')), { kind: 'pay', shop: 'MEBLIMAX', mono: true, next: true }, d);
    eq(c.partsBackOf_(d.replace('Платіж', 'Повернення платежу')), { shop: 'MEBLIMAX', mono: true }, d);
  });
  eq(P('Платіж ФОП ТЕСТЕНКО ІГОР', 4829), { kind: 'first', shop: 'ФОП ТЕСТЕНКО ІГОР', mono: false });
  eq(P('Платіж X-TEST - monomarket'), { kind: 'first', shop: 'X-TEST', mono: true }, 'дефіс у назві магазину лишається');
  eq([P('Платіж ФОП ТЕСТЕНКО ІГОР'), P('Платіж ФОП ТЕСТЕНКО ІГОР', 0), P('Платіж CLOUDTEST', 5817), P('Платіж за навчання', 4829), P('monomarket', 5262)], [null, null, null, null, null]);
  const rule = (text, category, o) => c.parseRules_([Object.assign(['так', text, 'опис банку', 'усі', category, '', ''], o || {})]);
  assert.strictEqual(c.partsRuleOff_(rule('Платіж ФОП Тестенко', 'Навчання'), 'Платіж ФОП ТЕСТЕНКО ІГОР'), true, 'ваше правило каже інше');
  assert.strictEqual(c.partsRuleOff_(rule('Платіж ФОП Тестенко', PARTS), 'Платіж ФОП ТЕСТЕНКО ІГОР'), false);
  assert.strictEqual(c.partsRuleOff_(rule('тестенко', 'Навчання'), 'Платіж ФОП ТЕСТЕНКО ІГОР'), false, 'загальне слово без «Платіж»: ні');
  assert.strictEqual(c.partsRuleOff_(rule('Платіж ФОП Тестенко', 'Навчання', { 0: '✨ нове, підтвердіть' }), 'Платіж ФОП ТЕСТЕНКО ІГОР'), false, 'непідтверджене правило: ні');
  assert.strictEqual(c.partsRuleOff_(rule('Платіж MEBLIMAX', 'Навчання'), 'Платіж MEBLIMAX - monomarket'), false, '«monomarket» завжди частинами');
});

t('з банку: «Платіж ФОП …» і «Платіж X- monomarket» одразу «✅ факт», «Кредит / розстрочка» і новий рядок боргу (день і «З» з платежу), план на наступний місяць', () => {
  const env = setup(), c = env.ctx;
  const r = run(env, [op(env, 'f1', 'Платіж ФОП ТЕСТЕНКО ІГОР', -412.35, '2027-03-09'), op(env, 'f2', 'Платіж TECHNOMIX- monomarket', -1310.2, '2027-03-10'), op(env, 'f3', 'Платіж PETHOUSE_monomarket', -145.6, '2027-03-10', '10:00')]);
  eq(r.partsNew, ['ФОП ТЕСТЕНКО ІГОР', 'TECHNOMIX', 'PETHOUSE']); assert.strictEqual(r.transfers, 0);
  eq(['f1', 'f2', 'f3'].map(id => { const o = byId(env, id); return [o.c, o.e, o.d.split(' · ')[0]]; }),
    [[PARTS, FACT, '[Регулярний] ФОП ТЕСТЕНКО ІГОР: 03.2027'], [PARTS, FACT, '[Регулярний] TECHNOMIX: 03.2027'], [PARTS, FACT, '[Регулярний] PETHOUSE: 03.2027']]);
  eq(brief(env, 'ФОП ТЕСТЕНКО ІГОР'), [412.35, 9, '2027-03-09', 'частинами', 'ФОП ТЕСТЕНКО ІГОР', 'так']);
  eq(brief(env, 'TECHNOMIX'), [1310.2, 10, '2027-03-10', 'частинами', 'TECHNOMIX', 'так']);
  assert.ok(J(env).some(o => o.e === PLAN && o.key === '2027-04-09' && o.b === 412.35 && o.d === '[Регулярний] ФОП ТЕСТЕНКО ІГОР: 04.2027'), 'план квітня вже в прогнозі');
  assert.ok(/✓ цього місяця сплачено; наступний 09\.04/.test(R(env, 'ФОП ТЕСТЕНКО ІГОР')[9]), R(env, 'ФОП ТЕСТЕНКО ІГОР')[9]);
  // ваше підтверджене правило для такого опису: ваша категорія, рядка боргу немає
  const rules = env.ss.getSheetByName('Правила'), free = 5 + rules.getRange('A5:A200').getValues().findIndex(x => !x[0]);
  rules.getRange(free, 1, 1, 5).setValues([['так', 'Платіж Онлайн-курс', 'опис банку', 'списання', 'Навчання']]);
  run(env, [op(env, 'f4', 'Платіж Онлайн-курс', -333.4, '2027-03-10', '11:00')]);
  eq([byId(env, 'f4').c, names(env).indexOf('Онлайн-курс')], ['Навчання', -1]);
});

t('дві однакові покупки того самого дня: два рядки; дострокові погашення йдуть по одному в кожний; нова покупка на ту саму суму через місяць: ще один рядок', () => {
  const env = setup();
  let r = run(env, [op(env, 'a1', 'Платіж MEBLIMAX - monomarket', -97.1, '2027-03-08', '09:00'), op(env, 'a2', 'Платіж MEBLIMAX - monomarket', -97.1, '2027-03-08', '09:01')]);
  eq(r.partsNew, ['MEBLIMAX', 'MEBLIMAX (2)']);
  eq(['a1', 'a2'].map(id => byId(env, id).d.split(' · ')[0]), ['[Регулярний] MEBLIMAX: 03.2027', '[Регулярний] MEBLIMAX (2): 03.2027']);
  r = run(env, [op(env, 'a3', 'Погашення наступного платежу MEBLIMAX - monomarket', -97.1, '2027-03-09', '09:00'), op(env, 'a4', 'Погашення наступного платежу MEBLIMAX - monomarket', -97.1, '2027-03-09', '09:01')]);
  assert.strictEqual(r.plans, 2); eq(r.partsNew, []);
  eq(['a3', 'a4'].map(id => byId(env, id).d.split(' · ')[0]), ['[Регулярний] MEBLIMAX: 04.2027', '[Регулярний] MEBLIMAX (2): 04.2027']);
  r = run(env, [op(env, 'a5', 'Платіж MEBLIMAX - monomarket', -97.1, '2027-03-10', '09:00')]);
  eq(r.partsNew, ['MEBLIMAX (3)'], 'обидва місяці сплачено, а «Платіж X» це перший платіж: нова покупка');
});

t('рядок, який ви додали самі до першого платежу: «Платіж X» іде в нього; несплачений план поруч теж його', () => {
  const env = setup(), put = vals => reg(env).getRange(5 + reg(env).getRange('A5:A54').getValues().findIndex(x => !x[0]), 1, 1, 16).setValues([vals.concat(Array(16 - vals.length).fill(''))]);
  put(['Кавоварка', PARTS, 640.3, 11, 'щомісяця', D(env, '2027-03-11'), '', '', 'так', '', 'частинами', 6403, 0, 'HOMEMAX']);
  env.ctx.regPlansSync_(env.ss); kit.recalc(env);
  let r = run(env, [op(env, 'b1', 'Платіж HOMEMAX - monomarket', -640.3, '2027-03-10')]);
  eq([r.partsNew, r.plans, byId(env, 'b1').d.split(' · ')[0]], [[], 1, '[Регулярний] Кавоварка: 03.2027']);
  // наступного місяця банк пише «Платіж X» за два дні до дати плану 11.04: план поруч, це не нова покупка
  kit.freeze(env, Date.UTC(2027, 3, 9, 10)); env.ctx.regPlansSync_(env.ss); kit.recalc(env);
  env.state.items = [];
  r = run(env, [op(env, 'b2', 'Платіж HOMEMAX - monomarket', -640.3, '2027-04-09')]);
  eq([r.partsNew, r.plans, byId(env, 'b2').d.split(' · ')[0]], [[], 1, '[Регулярний] Кавоварка: 04.2027']);
});

t('вільного рядка немає: місце звільняють нечіпані приклади (спершу ті, де сума з прикладу), ваші рядки й увімкнені не чіпаються; звіт каже, що замінено', () => {
  const env = setup(), sh = reg(env);
  // порожні рядки зайняті вашими, приклади лишились; один приклад ви ввімкнули, в іншому змінили суму
  const v = sh.getRange('A5:P54').getValues();
  v.forEach((r, i) => { if (!r[0]) sh.getRange(5 + i, 1, 1, 9).setValues([['Свій ' + i, 'Продукти', 111 + i, 20, 'щомісяця', '', '', '', 'ні']]); });
  sh.getRange(rowOf(env, 'Спортзал'), 9).setValue('так'); sh.getRange(rowOf(env, 'Бензин'), 3).setValue(3100);
  env.ctx.regPlansSync_(env.ss); kit.recalc(env);
  const own = names(env).filter(x => /^Свій /.test(x)).length, r = run(env, [op(env, 'c1', 'Платіж TECHNOMIX - monomarket', -512.8, '2027-03-10')]);
  eq([r.partsNew, r.partsLost, r.partsSwap.length], [['TECHNOMIX'], [], 1]);
  assert.ok(names(env).indexOf(r.partsSwap[0]) < 0 && ['Спортзал', 'Бензин'].indexOf(r.partsSwap[0]) < 0, r.partsSwap[0]);
  assert.strictEqual(names(env).filter(x => /^Свій /.test(x)).length, own); assert.strictEqual(R(env, 'Спортзал')[8], 'так');
  assert.strictEqual(sh.getRange(rowOf(env, 'TECHNOMIX'), 1).getNote(), '', 'примітки прикладу немає');
  assert.ok(env.ctx.importReport_(r).join(' ').indexOf('Місце звільнили приклади з «ні»: ' + r.partsSwap[0]) > 0);
  assert.ok(/новий рядок на «Регулярні»/.test(env.ss.getSheetByName('Банк').getDataRange().getValues().map(x => x[9]).join(' ')));
});

t('усі 50 рядків ваші: покупка не губиться: чекає, Telegram після імпорту й зранку каже про неї, «Банк» теж; звільнили рядок: вона з\'являється сама з днем першого платежу й планами', () => {
  const env = setup(), c = env.ctx; fill(env);
  let r = run(env, [op(env, 'd1', 'Платіж ФОП КОВАЛЕНКО ОЛЕНА', -260.4, '2027-03-08')]);
  eq([r.partsNew, r.partsLost], [[], ['ФОП КОВАЛЕНКО ОЛЕНА']]); assert.strictEqual(names(env).length, 50);
  assert.ok(byId(env, 'd1').d.indexOf('[Регулярний] ФОП КОВАЛЕНКО ОЛЕНА: 03.2027') === 0 && byId(env, 'd1').e === FACT);
  const log = env.ss.getSheetByName('Банк').getDataRange().getValues().map(x => String(x[9])).filter(x => /КОВАЛЕНКО/.test(x)).join(' ');
  assert.ok(/⚠️ на «Регулярних» немає вільного рядка/.test(log) && !/новий рядок/.test(log), log);
  const tg = c.importText_(env.ss, r, { at: '12:45', attempt: 0 });
  assert.ok(/⚠️ Нова покупка частинами без рядка: <b>ФОП КОВАЛЕНКО ОЛЕНА<\/b>\. Усі 50 рядків зайняті\. Закрийте платіж, якого вже немає/.test(tg), tg);
  const m = { ss: env.ss, rows: J(env), today: '2027-03-10', lines: [], alerts: [] };
  c.regDebtsMorning_(m);
  assert.ok(m.alerts.some(x => /Немає вільного рядка для покупок частинами: <b>ФОП КОВАЛЕНКО ОЛЕНА<\/b> \(260 ₴ на місяць\)/.test(x)), m.alerts.join(' | '));
  // платіж, поки вона чекає: та сама назва, другої не з'являється
  r = run(env, [op(env, 'd2', 'Погашення наступного платежу ФОП КОВАЛЕНКО ОЛЕНА', -260.4, '2027-03-10')]);
  eq([r.partsNew, r.partsLost, byId(env, 'd2').d.split(' · ')[0]], [[], [], '[Регулярний] ФОП КОВАЛЕНКО ОЛЕНА: 04.2027']);
  assert.strictEqual(JSON.parse(env.docProps.getProperty('parts_wait')).length, 1);
  // звільнили рядок
  reg(env).getRange('A20:V20').clearContent();
  c.regPlansSync_(env.ss); kit.recalc(env);
  eq(brief(env, 'ФОП КОВАЛЕНКО ОЛЕНА'), [260.4, 8, '2027-03-08', 'частинами', 'ФОП КОВАЛЕНКО ОЛЕНА', 'так']);
  assert.strictEqual(env.docProps.getProperty('parts_wait'), null);
  assert.ok(/✓ цього місяця сплачено; наступний 08\.05/.test(R(env, 'ФОП КОВАЛЕНКО ОЛЕНА')[9]), R(env, 'ФОП КОВАЛЕНКО ОЛЕНА')[9]);
  m.alerts = []; c.regDebtsMorning_(m); assert.ok(!m.alerts.some(x => /емає вільного рядка/.test(x)));
});

t('покупка чекає місця, а її повністю погашено: більше не чекає й рядка не отримує', () => {
  const env = setup(); fill(env);
  run(env, [op(env, 'e1', 'Платіж MEBLIMAX - monomarket', -145.6, '2027-03-08')]);
  const r = run(env, [op(env, 'e2', 'Повне погашення MEBLIMAX - monomarket', -291.2, '2027-03-10')]);
  eq([r.partsLost, r.partsClosed, env.docProps.getProperty('parts_wait')], [[], ['MEBLIMAX'], null]);
  reg(env).getRange('A20:V20').clearContent(); env.ctx.regPlansSync_(env.ss);
  assert.ok(names(env).indexOf('MEBLIMAX') < 0);
});

t('Mono повернув перший платіж: тим самим імпортом рядка не буде; іншим: рядок без «Суми всього» прибирається, з вашою сумою лишається, і звіт про це каже', () => {
  const env = setup(), c = env.ctx;
  let r = run(env, [op(env, 'g1', 'Платіж ТОВ "ТЕХНОТЕСТ"', -512.8, '2027-03-09', '09:00'), op(env, 'g2', 'Повернення платежу ТОВ "ТЕХНОТЕСТ"', 512.8, '2027-03-09', '11:00')]);
  eq([r.partsNew, names(env).indexOf('ТОВ "ТЕХНОТЕСТ"')], [[], -1]);
  eq(['g1', 'g2'].map(id => [byId(env, id).c, byId(env, id).b, byId(env, id).e]), [[PARTS, 512.8, FACT], [PARTS, -512.8, FACT]]);
  assert.ok(!/новий рядок/.test(env.ss.getSheetByName('Банк').getDataRange().getValues().map(x => x[9]).join(' ')));
  // повернення наступним імпортом; покупку оформлено ще раз на іншу суму
  r = run(env, [op(env, 'g3', 'Платіж PETHOUSE - monomarket', -310.25, '2027-03-09', '12:00')]);
  eq(r.partsNew, ['PETHOUSE']);
  r = run(env, [op(env, 'g4', 'Повернення платежу PETHOUSE - monomarket', 310.25, '2027-03-10', '09:00'), op(env, 'g5', 'Платіж PETHOUSE - monomarket', -298.4, '2027-03-10', '09:05')]);
  eq([r.partsGone, r.partsNew, byId(env, 'g5').d.split(' · ')[0]], [['PETHOUSE'], ['PETHOUSE'], '[Регулярний] PETHOUSE: 03.2027'], 'назва вільна: нова покупка бере її');
  eq([brief(env, 'PETHOUSE').slice(0, 3), R(env, 'PETHOUSE')[16], names(env).filter(x => /PETHOUSE/.test(x)).length], [[298.4, 10, '2027-03-10'], 298.4, 1]);
  eq(J(env).filter(o => o.e === PLAN && /PETHOUSE/.test(o.d)).map(o => [o.key, o.b]), [['2027-04-10', 298.4]], 'плани лише нової покупки');
  assert.ok(/↩ Покупку частинами скасовано \(Mono повернув перший платіж\): PETHOUSE\./.test(c.importText_(env.ss, r, { at: '12:45', attempt: 0 })));
  // ви вже вписали «Суму всього»: рядок ваш
  reg(env).getRange(rowOf(env, 'PETHOUSE'), 12).setValue(2984);
  r = run(env, [op(env, 'g6', 'Повернення платежу PETHOUSE - monomarket', 298.4, '2027-03-10', '12:00')]);
  eq([r.partsGone, r.partsKept], [[], ['PETHOUSE']]); assert.ok(names(env).indexOf('PETHOUSE') >= 0);
  assert.ok(/покупку скасовано, закрийте його на «💳 Платежі»/.test(c.importReport_(r).join(' ')));
});

t('рядок з дострокового погашення (першого платежу банк не показав): звіт просить перевірити день; імпорт історії: покупки, старші за 62 дні, рядка не отримують', () => {
  const env = setup(), c = env.ctx;
  let r = run(env, [op(env, 'h1', 'Погашення наступного платежу HOMEMAX - monomarket', -450.3, '2027-03-10')]);
  eq([r.partsNew, r.partsUnsure], [['HOMEMAX'], ['HOMEMAX']]);
  assert.ok(/впишіть на «💳 Платежі», скільки лишилось сплатити, і перевірте день платежу\./.test(c.importText_(env.ss, r, { at: '12:45', attempt: 0 })));
  const p = c.planImport_({ items: [op(env, 'h2', 'Платіж ФОП ТЕСТЕНКО ІГОР', -222.4, '2026-12-20'), op(env, 'h3', 'Платіж ФОП ТЕСТЕНКО ІГОР', -223.4, '2027-01-20')], journal: [], logged: new Set(), rules: [], debts: [],
    dateOf: it => env.Utilities.formatDate(new Date(it.time * 1000), TZ, 'yyyy-MM-dd'), timeOf: () => '', acc: { name: 'x', kind: 'основна картка', who: '' }, types: {}, autoFact: true, today: '2027-03-10', room: 5 });
  eq(p.newDebts.map(d => [d.name, d.monthly]), [['ФОП ТЕСТЕНКО ІГОР', 223.4]]);
  eq(p.drafts.map(d => [d.c, d.d.indexOf('[Регулярний]') === 0]), [[PARTS, false], [PARTS, true]], 'давня: лише категорія');
});

/** Журнал старої версії: рядки з банку, як їх записав код до 0.5.25. rows: [[дата, час, сума зі знаком, категорія, статус, коментар, опис]] */
function oldJournal(env, rows) {
  const j = jr(env);
  j.getRange(5, 1, rows.length, 5).setValues(rows.map(r => [D(env, r[0]), r[2] < 0 ? -r[2] : r[3] === PARTS ? -r[2] : r[2], r[3], r[5], r[4]]));
  j.getRange(5, 25, rows.length, 7).setValues(rows.map((r, i) => ['o' + (i + 1), r[6], r[2], P2P, r[0].slice(8) + '.' + r[0].slice(5, 7) + '.' + r[0].slice(0, 4) + ' ' + r[1], '', at(env, r[0], r[1]) * 1000]));
  kit.recalc(env);
}
const step52 = env => { env.docProps.deleteProperty('parts_v52'); env.docProps.setProperty('schema_v', '51'); assert.strictEqual(env.ctx.schemaTick_(env.ss), true); kit.recalc(env);
  return JSON.parse(env.docProps.getProperty('schema_last')).steps.find(x => x.v === 52).lines.join('\n'); };

t('крок 52: уже записані покупки без рядка: червоний «Платіж ФОП …», «X- monomarket» у витратах, тег рядка, якому не вистачило місця, скасована; ваша категорія лишається; удруге нічого', () => {
  const env = setup(), c = env.ctx; fill(env, 9);
  oldJournal(env, [
    ['2027-03-09', '10:00', -97.1, RED, DRAFT, 'Платіж ФОП КОВАЛЕНКО ОЛЕНА', 'Платіж ФОП КОВАЛЕНКО ОЛЕНА'],
    ['2027-03-09', '10:01', -97.1, RED, DRAFT, 'Платіж ФОП КОВАЛЕНКО ОЛЕНА · 💡 схоже на план «Свій платіж 1» 20.03 (101 ₴): оберіть категорію «Продукти», і план закриється', 'Платіж ФОП КОВАЛЕНКО ОЛЕНА'],
    ['2027-03-08', '12:00', -1310.2, 'monomarket', FACT, 'Платіж TECHNOMIX- monomarket', 'Платіж TECHNOMIX- monomarket'],
    ['2027-03-07', '12:00', -145.6, PARTS, FACT, '[Регулярний] PETHOUSE (2): 03.2027 · Платіж PETHOUSE - monomarket', 'Платіж PETHOUSE - monomarket'],
    ['2027-03-06', '12:00', -640.3, RED, DRAFT, 'Платіж ТОВ "ТЕХНОТЕСТ"', 'Платіж ТОВ "ТЕХНОТЕСТ"'],
    ['2027-03-06', '15:00', 640.3, PARTS, FACT, '↩ повернення платежу · Повернення платежу ТОВ "ТЕХНОТЕСТ" · надходження', 'Повернення платежу ТОВ "ТЕХНОТЕСТ"'],
    ['2027-02-20', '12:00', -333.4, 'Навчання', FACT, 'Платіж Онлайн-курс', 'Платіж Онлайн-курс'],
    ['2027-02-04', '12:00', -412.35, RED, DRAFT, 'Платіж ФОП ТЕСТЕНКО ІГОР', 'Платіж ФОП ТЕСТЕНКО ІГОР'],
    ['2027-02-22', '12:00', -412.35, PARTS, FACT, '[Регулярний] ФОП ТЕСТЕНКО ІГОР: 02.2027 · Погашення наступного платежу ФОП ТЕСТЕНКО ІГОР', 'Погашення наступного платежу ФОП ТЕСТЕНКО ІГОР'],
    ['2027-02-02', '12:00', -260.4, RED, DRAFT, 'Платіж HOMEMAX', 'Платіж HOMEMAX'],
    ['2027-02-25', '12:00', -520.8, PARTS, FACT, 'Повне погашення HOMEMAX', 'Повне погашення HOMEMAX'],
    ['2026-12-20', '12:00', -222.4, RED, DRAFT, 'Платіж MEBLIMAX', 'Платіж MEBLIMAX'],
  ]);
  const text = step52(env), o = i => byId(env, 'o' + i);
  eq(names(env).filter(x => !/^(Свій платіж|Комісія за грейс)/.test(x)).sort(), ['PETHOUSE (2)', 'TECHNOMIX', 'ФОП КОВАЛЕНКО ОЛЕНА', 'ФОП КОВАЛЕНКО ОЛЕНА (2)', 'ФОП ТЕСТЕНКО ІГОР', 'Онлайн-курс'].sort());
  eq(brief(env, 'ФОП ТЕСТЕНКО ІГОР'), [412.35, 4, '2027-02-04', 'частинами', 'ФОП ТЕСТЕНКО ІГОР', 'так'], 'день з першого платежу, не з дострокового');
  eq(brief(env, 'PETHOUSE (2)').slice(0, 3), [145.6, 7, '2027-03-07']);
  eq([1, 2, 3, 5, 8, 10].map(i => [o(i).c, o(i).e, o(i).d]), [
    [PARTS, FACT, '[Регулярний] ФОП КОВАЛЕНКО ОЛЕНА: 03.2027 · Платіж ФОП КОВАЛЕНКО ОЛЕНА'], [PARTS, FACT, '[Регулярний] ФОП КОВАЛЕНКО ОЛЕНА (2): 03.2027 · Платіж ФОП КОВАЛЕНКО ОЛЕНА'],
    [PARTS, FACT, '[Регулярний] TECHNOMIX: 03.2027 · Платіж TECHNOMIX- monomarket'], [PARTS, FACT, 'Платіж ТОВ "ТЕХНОТЕСТ"'],
    [PARTS, FACT, '[Регулярний] ФОП ТЕСТЕНКО ІГОР: 02.2027 · Платіж ФОП ТЕСТЕНКО ІГОР'], [PARTS, FACT, 'Платіж HOMEMAX']]);
  eq([o(7).c, o(12).c, o(12).e], ['Навчання', RED, DRAFT], 'категорія, яку обрали ви, лишилась; старше за 62 дні не чіпаємо');
  assert.ok(/✓ цього місяця сплачено; наступний 04\.04/.test(R(env, 'ФОП ТЕСТЕНКО ІГОР')[9]), 'лютий і березень сплачено: ' + R(env, 'ФОП ТЕСТЕНКО ІГОР')[9]);
  assert.ok(/додано рядків 6 \(.*ФОП ТЕСТЕНКО ІГОР 412 ₴, 4-го/.test(text) && /скасованих \(Mono повернув платіж, рядка для них не треба\): 1/.test(text), text);
  assert.ok(J(env).some(x => x.e === PLAN && x.d === '[Регулярний] TECHNOMIX: 04.2027' && x.b === 1310.2 && x.key === '2027-04-08'), 'і в прогнозі');
  // удруге: нічого
  const snap = () => JSON.stringify([J(env).filter(x => !x.blank).map(x => [x.key, x.b, x.c, x.d, x.e]), names(env)]), was = snap();
  assert.ok(/Покупок частинами без рядка боргу немає/.test(step52(env))); assert.strictEqual(snap(), was);
});

t('крок 52: рядок, який старий імпорт створив з дострокового погашення: день, «З» і вид з першого платежу, назва без «monomarket» разом з тегами; дві однакові покупки: погашення ділиться між ними', () => {
  const env = setup(), sh = reg(env); fill(env, 6);
  const put = (r, v) => sh.getRange(r, 1, 1, 16).setValues([v.concat(Array(16 - v.length).fill(''))]);
  put(49, ['TECHNOMIX- monomarket', PARTS, 1310.2, 9, 'щомісяця', D(env, '2027-03-09'), '', '', 'так', '', 'розстрочка', '', '', 'TECHNOMIX- monomarket']);
  put(50, ['PETHOUSE', PARTS, 97.1, 9, 'щомісяця', D(env, '2027-03-09'), '', '', 'так', '', 'розстрочка', 1165.2, '', 'PETHOUSE']);
  oldJournal(env, [
    ['2027-03-09', '09:00', -1310.2, PARTS, FACT, '[Регулярний] TECHNOMIX- monomarket: 03.2027 · Погашення наступного платежу TECHNOMIX- monomarket', 'Погашення наступного платежу TECHNOMIX- monomarket'],
    ['2027-02-27', '09:00', -1310.2, 'monomarket', FACT, 'Платіж TECHNOMIX- monomarket', 'Платіж TECHNOMIX- monomarket'],
    ['2027-03-09', '10:00', -97.1, PARTS, FACT, '[Регулярний] PETHOUSE: 03.2027 · Погашення наступного платежу PETHOUSE', 'Погашення наступного платежу PETHOUSE'],
    ['2027-03-09', '10:01', -97.1, PARTS, FACT, '[Регулярний] PETHOUSE: 04.2027 · Погашення наступного платежу PETHOUSE', 'Погашення наступного платежу PETHOUSE'],
    ['2027-02-25', '10:00', -97.1, RED, DRAFT, 'Платіж PETHOUSE', 'Платіж PETHOUSE'],
    ['2027-02-25', '10:01', -97.1, RED, DRAFT, 'Платіж PETHOUSE', 'Платіж PETHOUSE'],
  ]);
  const text = step52(env);
  eq(brief(env, 'TECHNOMIX'), [1310.2, 27, '2027-02-27', 'частинами', 'TECHNOMIX', 'так']);
  assert.ok(names(env).indexOf('TECHNOMIX- monomarket') < 0 && /«TECHNOMIX- monomarket» → «TECHNOMIX»/.test(text), text);
  eq([brief(env, 'PETHOUSE').slice(1, 4), R(env, 'PETHOUSE')[11], brief(env, 'PETHOUSE (2)').slice(0, 4)], [[25, '2027-02-25', 'частинами'], 1165.2, [97.1, 25, '2027-02-25', 'частинами']], 'ваша «Сума всього» лишилась');
  const tags = desc => J(env).filter(o => o.bank[1] === desc).map(o => o.d.split(' · ')[0]).sort();
  eq(tags('Погашення наступного платежу PETHOUSE'), ['[Регулярний] PETHOUSE (2): 03.2027', '[Регулярний] PETHOUSE: 03.2027']);
  ['TECHNOMIX', 'PETHOUSE', 'PETHOUSE (2)'].forEach(x => assert.ok(/✓ цього місяця сплачено; наступний 2[57]\.04/.test(R(env, x)[9]), x + ': ' + R(env, x)[9]));
  assert.strictEqual(R(env, 'PETHOUSE')[17], 971, 'два платежі з дванадцяти');
});

t('крок 52, коли місця немає: покупки чекають, крок про них каже; порожня нова таблиця: крок нічого не робить', () => {
  const env = setup(); fill(env);
  oldJournal(env, [['2027-03-08', '12:00', -412.35, RED, DRAFT, 'Платіж ФОП ТЕСТЕНКО ІГОР', 'Платіж ФОП ТЕСТЕНКО ІГОР']]);
  const text = step52(env);
  assert.ok(/⚠️ Нова покупка частинами без рядка: ФОП ТЕСТЕНКО ІГОР\. Усі 50 рядків зайняті/.test(text), text);
  assert.strictEqual(JSON.parse(env.docProps.getProperty('parts_wait'))[0].name, 'ФОП ТЕСТЕНКО ІГОР');
  const e2 = makeEnv(); e2.ss.insertSheet('Аркуш1'); e2.ctx.setupTemplate();
  assert.strictEqual(e2.docProps.getProperty('parts_v52'), '1'); assert.strictEqual(K(e2.ctx, 'STEPS').find(x => x.v === 52).done(e2.ss), true);
});

t('копійки округлення: 1 000 ₴ на три платежі по 333,33 ₴ це три платежі (останній 333,34), а не четвертий на 0,01 ₴; лишилась копійка: борг сплачено', () => {
  const env = setup(), c = env.ctx, sched = () => R(env, 'TECHNOMIX').slice(16, 20), edit = () => { env.docProps.setProperty('reg_edit', String(kit.T0 + 60000)); c.regPlansSync_(env.ss); kit.recalc(env); };
  run(env, [op(env, 'k1', 'Платіж TECHNOMIX - monomarket', -333.33, '2027-03-05')]);
  reg(env).getRange('L' + rowOf(env, 'TECHNOMIX')).setValue(1000); edit();
  eq(sched(), [333.33, 666.67, 2, '2 платежі · останній 05.05.2027 (333 ₴)']);
  run(env, [op(env, 'k2', 'Погашення наступного платежу TECHNOMIX - monomarket', -333.33, '2027-03-10')]); edit();
  eq(sched(), [666.66, 333.34, 1, '1 платіж · останній 05.05.2027 (333 ₴)']);
  run(env, [op(env, 'k3', 'Погашення наступного платежу TECHNOMIX - monomarket', -333.33, '2027-03-10', '10:00')]); edit();
  eq(sched().slice(0, 3), [999.99, 0, 0]);
  assert.ok(/^✓ сплачено повністю/.test(R(env, 'TECHNOMIX')[9]), R(env, 'TECHNOMIX')[9]);
  assert.ok(!J(env).some(o => o.e === PLAN && o.d.indexOf('[Регулярний] TECHNOMIX') === 0), 'планів більше немає');
  // звичайний залишок лишається окремим платежем
  reg(env).getRange('L' + rowOf(env, 'TECHNOMIX')).setValue(1050); edit();
  eq(sched(), [999.99, 50.01, 1, '1 платіж · останній 05.06.2027 (50 ₴)']);
});

t('0.5.29 (B-70): назва боргу, перенесеного в «🗄 Закриті борги», лишається зайнятою: нова покупка в тому ж магазині стає «МАГАЗИН (2)», старі платежі з журналу їй не дістаються', () => {
  const env = setup(), c = env.ctx;
  eq([c.partsName_('PETHOUSE', c.partsTaken_({}, [])), c.partsName_('PETHOUSE', c.partsTaken_({ archived: ['PETHOUSE', 'PETHOUSE (2)'] }, [])), c.partsName_('PETHOUSE', c.partsTaken_({ archived: ['PETHOUSE'] }, [{ name: 'PETHOUSE (2)' }]))],
    ['PETHOUSE', 'PETHOUSE (3)', 'PETHOUSE (3)']);
  // у журналі лишився платіж старого боргу з цією назвою; сам борг уже в архіві
  const at = c.readJournal_(env.ss).find(o => o.blank).row;
  jr(env).getRange(at, 1, 1, 5).setValues([[D(env, '2026-11-12'), 318.4, PARTS, '[Регулярний] PETHOUSE: 11.2026 · Платіж PETHOUSE - monomarket', '✅ факт']]);
  kit.recalc(env);
  env.docProps.setProperty('reg_arch_names', JSON.stringify(['PETHOUSE']));
  const r = run(env, [op(env, 'k1', 'Платіж PETHOUSE - monomarket', -196.7, '2027-03-10')]);
  eq([r.partsNew, names(env).filter(x => /PETHOUSE/.test(x))], [['PETHOUSE (2)'], ['PETHOUSE (2)']]);
  eq(byId(env, 'k1').d.split(' · ')[0], '[Регулярний] PETHOUSE (2): 03.2027');
  assert.ok(J(env).some(o => o.d.indexOf('[Регулярний] PETHOUSE: 11.2026') === 0 && Number(o.b) === 318.4), 'старий платіж як був');
  // без архіву назва вільна, як і досі
  const env2 = setup(), r2 = run(env2, [op(env2, 'k2', 'Платіж PETHOUSE - monomarket', -196.7, '2027-03-10')]);
  eq(r2.partsNew, ['PETHOUSE']);
});

console.log(n + ' tests passed');
