// Блок 5.4 (0.5.21): частинами й борги. Платіж частинами за сумою (одна покупка під двома назвами, дві покупки в одному магазині),
// дострокові «Погашення наступного платежу» в наступні місяці, ваш «☑» на вже сплачений наперед місяць не вдруге, «Стан» сплаченого наперед,
// «Повернення платежу X» скасовує платіж. Дані вигадані.
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock');
const K = (c, s) => vm.runInContext(s, c);
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const TZ = 'Europe/Kiev', FACT = '✅ факт', DONE = '☑ план виконано', REG = '🔁 план регулярний';

function setup() {
  const env = makeEnv();
  env.ss.insertSheet('Аркуш1');
  env.ctx.setupTemplate();
  env.ctx.modSet_(env.ss, 'debts', true);
  return env;
}
const TOKEN = 'uTestToken' + 'q'.repeat(30);
function bankSetup() {
  const state = { items: [], accounts: [{ id: 'acc1', currencyCode: 980, type: 'black', creditLimit: 0, balance: 4000000, iban: 'UA00TEST', maskedPan: ['000000******4321'] }] };
  const env = makeEnv({ mono: url => {
    if (/client-info$/.test(url)) return { code: 200, body: { name: 'Тест', accounts: state.accounts } };
    if (/\/personal\/statement\//.test(url)) return { code: 200, body: state.items };
    return { code: 404, body: 'no' };
  }, promptText: TOKEN });
  env.ss.insertSheet('Аркуш1'); env.ctx.setupTemplate(); env.ctx.modSet_(env.ss, 'debts', true);
  env.state = state; env.ctx.connectMono();
  return env;
}
const rule = o => Object.assign({ i: 0, name: 'Навушники', cat: 'Кредит / розстрочка', amt: 160, day: 1, per: 'щомісяця', from: '2026-11-01', to: '', who: '', on: true, ex: false,
  kind: 'частинами', debt: true, budget: false, total: 1760, fee: 0, bank: 'MEBLIMAX', lim: '', closed: '' }, o);
let rowN = 100;
const row = (key, b, d, e, o) => Object.assign({ row: rowN++, key: key, b: b, o: e === FACT ? b : 0, d: d, e: e, m: e === FACT ? 0 : e === DONE ? 3 : 1, c: 'Кредит / розстрочка', g: '',
  blank: false, bank: ['', '', '', '', '', '', '', ''] }, o);
const today = env => env.Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
const dsec = (env, key, hhmm) => Math.floor(env.Utilities.parseDate(key + ' ' + (hhmm || '12:00') + ':00', TZ, 'yyyy-MM-dd HH:mm:ss').getTime() / 1000);
const D = (env, k) => env.Utilities.parseDate(k, TZ, 'yyyy-MM-dd');
const ymOf = (c, k, m) => { let ym = k.slice(0, 7); for (let i = 0; i < m; i++) ym = c.addDays_(c.lastDayOf_(ym), 1).slice(0, 7); return ym; };
const tag = (name, ym) => '[Регулярний] ' + name + ': ' + ym.slice(5) + '.' + ym.slice(0, 4);
/** Вільний рядок «Регулярних» (після прикладів) і запис A…P. */
function put(env, vals) {
  const r = env.ss.getSheetByName('Регулярні'), i = r.getRange('A5:A54').getValues().findIndex(x => !x[0]);
  r.getRange(5 + i, 1, 1, 16).setValues([vals.concat(Array(16 - vals.length).fill(''))]);
  return 5 + i;
}
const rowOf = (env, name) => 5 + env.ss.getSheetByName('Регулярні').getRange('A5:A54').getValues().findIndex(x => x[0] === name);
const regRow = (env, name) => env.ss.getSheetByName('Регулярні').getRange('A' + rowOf(env, name) + ':U' + rowOf(env, name)).getValues()[0];

t('B-19, чиста функція: платіж частинами за сумою: та сама сума під іншою назвою; кілька покупок одного магазину: та, чий платіж дорівнює сумі; «Повне погашення»: залишок', () => {
  const c = setup().ctx, P = x => c.partsOf_(x);
  const d = (name, bank, monthly, left, o) => Object.assign({ row: 0, name: name, bank: bank, dir: 'я винен', kind: 'частинами', monthly: monthly, left: left, cat: 'Кредит / розстрочка', closed: '' }, o);
  const feeder = d('Смарт-годівниця', 'Смарт-годівниця', 1210.4, 10893.6), t1 = d('TECHNOMIX', 'TECHNOMIX', 310.25, 930.75), t2 = d('TECHNOMIX (2)', 'TECHNOMIX', 145.6, 291.2);
  const all = [feeder, t1, t2];
  assert.strictEqual(c.partsDebt_(all, P('Платіж PETHOUSE - monomarket'), 1210.4).name, 'Смарт-годівниця', 'Mono пише звичайний платіж назвою магазину, а борг названо товаром');
  assert.strictEqual(c.partsDebt_(all, P('Погашення наступного платежу TECHNOMIX - monomarket'), 145.6).name, 'TECHNOMIX (2)');
  assert.strictEqual(c.partsDebt_(all, P('Платіж TECHNOMIX - monomarket'), 310.25).name, 'TECHNOMIX');
  assert.strictEqual(c.partsDebt_(all, P('Повне погашення TECHNOMIX - monomarket'), 291.2).name, 'TECHNOMIX (2)', 'повне погашення: залишок');
  assert.strictEqual(c.partsDebt_(all, P('Повне погашення TECHNOMIX - monomarket'), 930.75).name, 'TECHNOMIX');
  assert.strictEqual(c.partsDebt_(all, P('Повне погашення Смарт-годівниця'), 10893.6).name, 'Смарт-годівниця');
  // та сама сума у двох боргів: за сумою не вгадати, лишається назва
  const twin = d('Кавоварка', 'HOMEMAX', 1210.4, 5000);
  assert.strictEqual(c.partsDebt_(all.concat([twin]), P('Платіж PETHOUSE - monomarket'), 1210.4), null);
  assert.strictEqual(c.partsDebt_(all.concat([twin]), P('Платіж HOMEMAX - monomarket'), 1210.4).name, 'Кавоварка');
  // назва збігається, сума ні (і не залишок): інша покупка в тому ж магазині
  const f = c.partsFind_(all, P('Платіж TECHNOMIX - monomarket'), 99.9);
  assert.strictEqual(f.how, 'name'); assert.strictEqual(c.partsOther_(f.debt, 99.9), true);
  assert.strictEqual(c.partsOther_(t1, 310), false, 'округлення до 1 ₴: та сама');
  assert.strictEqual(c.partsOther_(t2, 291.2), false, 'останній платіж: залишок');
  assert.strictEqual(c.partsName_('TECHNOMIX', all), 'TECHNOMIX (3)');
  assert.strictEqual(c.partsName_('MEBLIMAX', all), 'MEBLIMAX');
  // «Повернення платежу X»
  assert.strictEqual(JSON.stringify(c.partsBackOf_('Повернення платежу MEBLIMAX - monomarket')), JSON.stringify({ shop: 'MEBLIMAX', mono: true }));
  assert.strictEqual(c.partsBackOf_('Повернення коштів MEBLIMAX'), null);
});

t('B-08, B-17, чиста функція: два «Погашення наступного платежу» з тегом того ж місяця: наступні місяці; ваш «☑» на них не вдруге; «Стан»: «✓ цього місяця сплачено; наступний …»', () => {
  const c = setup().ctx, r = rule(), N = 'Навушники';
  const rows = [row('2026-11-01', 160, tag(N, '2026-11') + ' · Платіж MEBLIMAX - monomarket', FACT),
    row('2026-11-24', 160, tag(N, '2026-11') + ' · Погашення наступного платежу MEBLIMAX - monomarket', FACT),
    row('2026-11-24', 160, tag(N, '2026-11') + ' · Погашення наступного платежу MEBLIMAX - monomarket', FACT),
    row('2026-12-01', 160, tag(N, '2026-12'), DONE), row('2027-01-01', 160, tag(N, '2027-01'), DONE)];
  const st = {}, want = [], paid = [];
  c.regDebtWanted_(r, rows, rows.filter(o => o.e === FACT), {}, '2026-12-02', '2027-01-31', want, paid, st);
  assert.strictEqual(st.paid, 480, 'три платежі, ваші «☑» не вдруге'); assert.strictEqual(st.left, 1280); assert.strictEqual(st.nPaid, 3);
  assert.strictEqual(JSON.stringify(st.done.map(x => [x.key.slice(-7), x.fact, x.date])),
    JSON.stringify([['11.2026', 160, '2026-11-01'], ['12.2026', 160, '2026-11-24'], ['01.2027', 160, '2026-11-24']]));
  assert.strictEqual(want.length, 0); assert.strictEqual(st.next, '2027-02-01', 'наступний і за межею журналу'); assert.strictEqual(st.paidNow, true);
  assert.strictEqual(st.count, 8); assert.strictEqual(st.last, '2027-09-01');
  assert.strictEqual(c.regStateText_(r, st, '2026-12-02', '2027-01-31', rows), '✓ цього місяця сплачено; наступний 01.02 · 160 ₴ · лишилось 1 280 ₴');
  // ваш «☑» на місяць без дострокового: рахується, як і раніше
  const st2 = {};
  c.regDebtWanted_(r, rows.slice(0, 2).concat(rows.slice(3)), [rows[0], rows[1]], {}, '2026-12-02', '2027-01-31', [], [], st2);
  assert.strictEqual(st2.paid, 480, '11, 12 (дострокове), 01 (ваш «☑»)');
  // часткові платежі одного місяця не переносяться
  const st3 = {};
  const part = [row('2026-11-01', 100, tag(N, '2026-11') + ' · частина', FACT), row('2026-11-05', 60, tag(N, '2026-11') + ' · частина', FACT)];
  c.regDebtWanted_(r, part, part, {}, '2026-11-20', '2026-12-31', [], [], st3);
  assert.strictEqual(JSON.stringify(st3.done.map(x => [x.key.slice(-7), x.fact])), JSON.stringify([['11.2026', 160]]));
  assert.strictEqual(st3.next, '2026-12-01');
});

t('B-17, звичайний платіж: місяць сплачено, наступний позначено «☑» наперед: «✓ цього місяця сплачено; наступний …» (і за межею журналу)', () => {
  const c = setup().ctx, N = 'Хмарне сховище';
  const r = rule({ name: N, cat: 'Підписки', amt: 300, day: 2, kind: '', debt: false, total: 0, bank: '', from: '' });
  const rows = [row('2026-12-02', 300, tag(N, '2026-12') + ' · CLOUDTEST', FACT, { c: 'Підписки' }), row('2027-01-02', 300, tag(N, '2027-01'), DONE, { c: 'Підписки' })];
  const w = c.regWanted_([r], rows, '2026-12-10', '2027-01-31');
  assert.strictEqual(w.state[0].paidNow, true);
  assert.strictEqual(c.regStateText_(r, w.state[0], '2026-12-10', '2027-01-31', rows), '✓ цього місяця сплачено; наступний 02.02');
});

t('B-25, чиста функція: «Повернення платежу X» (мінусом, з тегом боргу) скасовує платіж: місяць знову не сплачено', () => {
  const c = setup().ctx, r = rule({ amt: 450.3, total: 4503, day: 1 }), N = 'Навушники';
  const rows = [row('2026-11-01', 450.3, tag(N, '2026-11') + ' · Платіж MEBLIMAX - monomarket', FACT),
    row('2026-11-01', -450.3, tag(N, '2026-11') + ' · ↩ повернення платежу за 01.11 · Повернення платежу MEBLIMAX - monomarket', FACT)];
  const st = {};
  c.regDebtWanted_(r, rows, rows.filter(o => Number(o.b) > 0), {}, '2026-11-20', '2026-12-31', [], [], st);
  assert.strictEqual(st.paid, 0); assert.strictEqual(st.left, 4503); assert.strictEqual(st.nPaid, 0); assert.strictEqual(st.done.length, 0);
});

t('B-19 з банку: «Платіж МАГАЗИН» з сумою наявного боргу під іншою назвою йде в нього (без нового рядка); друга покупка в тому ж магазині: «МАГАЗИН (2)»', () => {
  const env = bankSetup(), c = env.ctx, k = today(env), ym = k.slice(0, 7);
  put(env, ['Смарт-годівниця', 'Кредит / розстрочка', 1210.4, Number(k.slice(8)), 'щомісяця', D(env, c.addDays_(k, -40)), '', '', 'так', '', 'частинами', 12104, 0, '']);
  put(env, ['TECHNOMIX', 'Кредит / розстрочка', 310.25, 5, 'щомісяця', D(env, c.addDays_(k, -70)), '', '', 'так', '', 'частинами', 3102.5, 0, 'TECHNOMIX']);
  c.regPlansSync_(env.ss);
  env.state.items = [{ id: 'g1', time: dsec(env, k, '07:10'), description: 'Платіж PETHOUSE - monomarket', mcc: 5732, amount: -121040, balance: 3878960 },
    { id: 's2', time: dsec(env, k, '07:12'), description: 'Платіж TECHNOMIX - monomarket', mcc: 5732, amount: -14560, balance: 3864400 }];
  const r = c.importBank_(env.ss), j = () => c.readJournal_(env.ss), names = () => env.ss.getSheetByName('Регулярні').getRange('A5:A54').getValues().map(x => x[0]);
  const g = j().find(o => o.bank[0] === 'g1');
  assert.ok(g.d.indexOf(tag('Смарт-годівниця', ym)) === 0, g.d);
  assert.ok(names().indexOf('PETHOUSE') < 0, 'нового рядка «PETHOUSE» немає');
  const s = j().find(o => o.bank[0] === 's2');
  assert.ok(s.d.indexOf(tag('TECHNOMIX (2)', ym)) === 0, s.d);
  assert.ok(names().indexOf('TECHNOMIX (2)') >= 0, 'друга покупка окремим рядком');
  const r2 = regRow(env, 'TECHNOMIX (2)');
  assert.strictEqual(JSON.stringify([r2[2], r2[10], r2[13]]), JSON.stringify([145.6, 'частинами', 'TECHNOMIX']));
  assert.ok(JSON.stringify(r.partsNew).indexOf('TECHNOMIX (2)') >= 0, JSON.stringify(r.partsNew));
  // наступні платежі: за сумою кожен у свій рядок
  env.state.items.push({ id: 's3', time: dsec(env, k, '09:00'), description: 'Погашення наступного платежу TECHNOMIX - monomarket', mcc: 5732, amount: -14560, balance: 3849840 },
    { id: 's4', time: dsec(env, k, '09:05'), description: 'Платіж TECHNOMIX - monomarket', mcc: 5732, amount: -31025, balance: 3818815 });
  c.importBank_(env.ss);
  assert.ok(j().find(o => o.bank[0] === 's3').d.indexOf('[Регулярний] TECHNOMIX (2): ') === 0, j().find(o => o.bank[0] === 's3').d);
  assert.ok(j().find(o => o.bank[0] === 's4').d.indexOf('[Регулярний] TECHNOMIX: ') === 0, j().find(o => o.bank[0] === 's4').d);
  assert.strictEqual(names().filter(x => /^TECHNOMIX/.test(x)).length, 2, 'третього рядка немає');
});

t('B-08 з банку: два «Погашення наступного платежу» одного дня: наступний несплачений місяць і ще наступний, а не поточний двічі', () => {
  const env = bankSetup(), c = env.ctx, k = today(env), ym = k.slice(0, 7), y1 = ymOf(c, k, 1), y2 = ymOf(c, k, 2), y3 = ymOf(c, k, 3);
  put(env, ['Навушники', 'Кредит / розстрочка', 160, 1, 'щомісяця', D(env, ym + '-01'), '', '', 'так', '', 'частинами', 1760, 0, 'MEBLIMAX']);
  const jr = env.ss.getSheetByName('Журнал');                            // платіж цього місяця вже з банку (не ваш рядок без номера)
  jr.getRange('A5:E5').setValues([[D(env, ym + '-01'), 160, 'Кредит / розстрочка', tag('Навушники', ym) + ' · Платіж MEBLIMAX - monomarket', FACT]]);
  jr.getRange('Y5:AA5').setValues([['m0', 'Платіж MEBLIMAX - monomarket', -160]]);
  c.regPlansSync_(env.ss);
  env.state.items = [{ id: 'n1', time: dsec(env, k, '10:00'), description: 'Погашення наступного платежу MEBLIMAX - monomarket', mcc: 5732, amount: -16000, balance: 3984000 },
    { id: 'n2', time: dsec(env, k, '10:01'), description: 'Погашення наступного платежу MEBLIMAX - monomarket', mcc: 5732, amount: -16000, balance: 3968000 }];
  c.importBank_(env.ss);
  const j = c.readJournal_(env.ss), got = ['n1', 'n2'].map(id => j.find(o => o.bank[0] === id).d.slice(0, tag('Навушники', ym).length)).sort();
  assert.strictEqual(JSON.stringify(got), JSON.stringify([tag('Навушники', y1), tag('Навушники', y2)]));
  c.regPlansSync_(env.ss);
  const v = regRow(env, 'Навушники');
  assert.strictEqual(JSON.stringify([v[16], v[17]]), JSON.stringify([480, 1280]), 'сплачено три платежі');
  assert.ok(v[9].indexOf('✓ цього місяця сплачено; наступний 01.' + y3.slice(5)) === 0, v[9]);
});

t('B-25 з банку: «Повернення платежу X» за платежем частинами: категорія платежу, мінусом, тег того ж місяця; місяць боргу знову не сплачено', () => {
  const env = bankSetup(), c = env.ctx, k = today(env), ym = k.slice(0, 7);
  put(env, ['Навушники', 'Кредит / розстрочка', 450.3, Number(k.slice(8)), 'щомісяця', D(env, k), '', '', 'так', '', 'частинами', 4503, 0, 'MEBLIMAX']);
  c.regPlansSync_(env.ss);
  env.state.items = [{ id: 'p1', time: dsec(env, k, '06:25'), description: 'Платіж MEBLIMAX - monomarket', mcc: 5732, amount: -45030, balance: 3954970 },
    { id: 'p2', time: dsec(env, k, '06:26'), description: 'Повернення платежу MEBLIMAX - monomarket', mcc: 5732, amount: 45030, balance: 4000000 }];
  c.importBank_(env.ss);
  const j = c.readJournal_(env.ss), p2 = j.find(o => o.bank[0] === 'p2');
  assert.strictEqual(JSON.stringify([p2.c, p2.b]), JSON.stringify(['Кредит / розстрочка', -450.3]));
  assert.ok(p2.d.indexOf(tag('Навушники', ym) + ' · ↩ повернення платежу') === 0, p2.d);
  c.regPlansSync_(env.ss);
  const v = regRow(env, 'Навушники');
  assert.strictEqual(JSON.stringify([v[16], v[17]]), JSON.stringify([0, 4503]), 'місяць не сплачено');
});

t('крок 46 на старій таблиці: «Повернення платежу X» з категорією покупки → категорія й тег платежу; «наступного платежу X» при наявному «X» → «X (2)» з тегами журналу й звіркою; удруге нічого', () => {
  const env = setup(), c = env.ctx, ss = env.ss, j = ss.getSheetByName('Журнал'), dp = env.docProps;
  put(env, ['Навушники', 'Кредит / розстрочка', 450.3, 1, 'щомісяця', D(env, '2026-11-01'), '', '', 'ні', '', 'частинами', '', 0, 'MEBLIMAX']);
  put(env, ['TECHNOMIX', 'Кредит / розстрочка', 90.5, 1, 'щомісяця', D(env, '2026-11-01'), '', '', 'так', '', 'частинами', '', 0, 'TECHNOMIX', '', D(env, '2026-11-13')]);
  put(env, ['наступного платежу TECHNOMIX', 'Кредит / розстрочка', 145.6, 1, 'щомісяця', D(env, '2026-11-01'), '', '', 'так', '', 'частинами', 1601.6, 0, 'наступного платежу TECHNOMIX']);
  dp.setProperty('reg_bank', JSON.stringify({ 'наступного платежу TECHNOMIX': { v: 1310.4, at: Date.UTC(2026, 11, 1, 9), was: 1164.8 } }));
  const bank = (id, desc, amt) => [id, desc, amt, 5732, '01.11.2026 06:25', '', '', ''];
  j.getRange('A5:E9').setValues([
    [D(env, '2026-11-01'), 450.3, 'Кредит / розстрочка', '[Регулярний] Навушники: 11.2026 · Платіж MEBLIMAX - monomarket', FACT],
    [D(env, '2026-11-01'), -450.3, 'Дім і побут', '↩ повернення · Повернення платежу MEBLIMAX - monomarket', FACT],
    [D(env, '2026-11-24'), 145.6, 'Кредит / розстрочка', '[Регулярний] наступного платежу TECHNOMIX: 11.2026 · Погашення наступного платежу TECHNOMIX - monomarket', FACT],
    [D(env, '2026-12-01'), 145.6, 'Кредит / розстрочка', '[Регулярний] наступного платежу TECHNOMIX: 12.2026', DONE],
    [D(env, '2026-11-02'), 50, 'Кава та перекуси', '[Регулярний] наступного платежу TECHNOMIXX: інше', FACT]]);
  j.getRange('Y5:AF6').setValues([bank('k1', 'Платіж MEBLIMAX - monomarket', -450.3), bank('k2', 'Повернення платежу MEBLIMAX - monomarket', 450.3)]);
  dp.setProperty('schema_v', '45');
  const step = K(c, 'STEPS').find(x => x.v === 46);
  assert.ok(step, 'крок 46 є'); assert.strictEqual(step.done(ss), false);
  assert.strictEqual(c.schemaTick_(ss), true);
  assert.ok(Number(dp.getProperty('schema_v')) >= 46); assert.strictEqual(step.done(ss), true);
  const rows = c.readJournal_(ss), back = rows.find(o => o.bank[0] === 'k2');
  assert.strictEqual(back.c, 'Кредит / розстрочка'); assert.strictEqual(back.b, -450.3);
  assert.ok(back.d.indexOf('[Регулярний] Навушники: 11.2026 · ↩ повернення платежу') === 0, back.d);
  const names = ss.getSheetByName('Регулярні').getRange('A5:A54').getValues().map(x => x[0]);
  assert.ok(names.indexOf('TECHNOMIX (2)') >= 0 && names.indexOf('наступного платежу TECHNOMIX') < 0, JSON.stringify(names.filter(Boolean)));
  assert.strictEqual(regRow(env, 'TECHNOMIX (2)')[13], 'TECHNOMIX');
  const d = rows.map(o => o.d);
  assert.ok(d.some(x => x.indexOf('[Регулярний] TECHNOMIX (2): 11.2026 · Погашення') === 0) && d.some(x => x.indexOf('[Регулярний] TECHNOMIX (2): 12.2026') === 0), JSON.stringify(d));
  assert.ok(d.indexOf('[Регулярний] наступного платежу TECHNOMIXX: інше') >= 0, 'інша назва не чіпається');
  assert.strictEqual(JSON.parse(dp.getProperty('reg_bank'))['TECHNOMIX (2)'].v, 1310.4, 'звірка з банком переїхала з назвою');
  const lines = JSON.parse(dp.getProperty('schema_last')).steps.find(s => s.v === 46).lines.join('\n');
  assert.ok(/Повернення платежу/.test(lines) && /TECHNOMIX \(2\)/.test(lines), lines);
  assert.strictEqual(JSON.stringify(c.stepParts46_(ss)), '[]', 'удруге нічого');
});

console.log(n + ' tests passed');
