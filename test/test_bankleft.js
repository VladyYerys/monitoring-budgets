// Звірка з банком (версія 0.5.19, крок 43): у «Лишилось» (R) рядка боргу вписують суму з застосунку банку; далі віднімаються лише нові платежі.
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
const T0 = Date.UTC(2026, 11, 1, 16, 0);                                   // звірка 01.12.2026, 18:00 за Києвом
const BK = (v, o) => Object.assign({ v: v, at: T0, was: null, day: '2026-12-01' }, o);
const rule = (o) => Object.assign({ i: 0, name: 'Крісло тест', cat: 'Кредит / розстрочка', amt: 1200, day: 20, per: 'щомісяця', from: '2026-11-20', to: '', who: '',
  on: true, ex: false, kind: 'частинами', debt: true, budget: false, total: 24000, fee: 0, bank: 'TECHNOMIX', lim: '', closed: '', bankLeft: null }, o);
let seq = 0;
const fact = (key, d, b, ord, o) => Object.assign({ row: 900 + (++seq), key: key, d: d, e: '✅ факт', m: 0, o: b, b: b, c: 'Кредит / розстрочка', g: '', blank: false, ord: ord }, o);
const W = (c, rules, rows, today) => c.regWanted_(rules, rows, today, '2027-01-31');
const tag = ym => '[Регулярний] Крісло тест: ' + ym + ' · Погашення наступного платежу TECHNOMIX';

t('pure: the bank sum replaces the computed remainder; only payments after the check reduce it; your ☑ after it only closes the month', () => {
  const c = setup().ctx;
  const old = fact('2026-11-14', tag('11.2026'), 1200, T0 - 86400000);
  let w = W(c, [rule()], [old], '2026-12-01');
  assert.strictEqual(w.state[0].left, 22800, 'без звірки: сума всього мінус сплачене');
  assert.strictEqual(w.state[0].bank, undefined);
  // звірка: банк каже 19 200 (облік почато посеред розстрочки)
  w = W(c, [rule({ bankLeft: BK(19200, { was: 22800 }) })], [old], '2026-12-01');
  let s = w.state[0];
  assert.strictEqual(JSON.stringify([s.left, s.paid, s.nPaid, s.count]), JSON.stringify([19200, 4800, 4, 16]));
  assert.strictEqual(JSON.stringify([s.bank.v, s.bank.n, s.bank.body, s.bank.calc, s.bank.was]), JSON.stringify([19200, 0, 0, 22800, 22800]));
  assert.strictEqual(JSON.stringify(w.want.map(x => [x.date, x.amount])), JSON.stringify([['2026-12-20', 1200], ['2027-01-20', 1200]]));
  const cells = c.regDebtCells_(rule(), s);
  assert.strictEqual(JSON.stringify(cells), JSON.stringify([4800, 19200, 16, '16 платежів · останній 20.03.2028 (1 200 ₴)', '▰▰▱▱▱▱▱▱▱▱ 4 з 20']));
  assert.ok(/лишилось 19 200 ₴ \(🏦 звірено 01\.12\)$/.test(c.regStateText_(rule(), s, '2026-12-01', '2027-01-31', [])), c.regStateText_(rule(), s, '2026-12-01', '2027-01-31', []));
  // платіж після звірки зменшує; платіж до неї (уже в сумі банку) ні
  const fresh = fact('2026-12-18', tag('12.2026'), 1200, T0 + 3600000), before = fact('2026-12-01', tag('12.2026'), 1200, T0 - 60000);
  w = W(c, [rule({ bankLeft: BK(19200) })], [old, fresh], '2026-12-19');
  s = w.state[0];
  assert.strictEqual(JSON.stringify([s.left, s.paid, s.nPaid, s.bank.n, s.bank.body]), JSON.stringify([18000, 6000, 5, 1, 1200]));
  assert.ok(w.paid.indexOf('[Регулярний] Крісло тест: 12.2026') >= 0, 'грудень сплачено');
  w = W(c, [rule({ bankLeft: BK(19200) })], [old, before], '2026-12-02');
  assert.strictEqual(w.state[0].left, 19200, 'платіж до звірки вже в сумі з банку');
  // новий рядок без черговості (ще не сортувався): рахується, якщо дата не раніша за день звірки
  w = W(c, [rule({ bankLeft: BK(19200) })], [old, fact('2026-12-01', tag('12.2026'), 1200, '')], '2026-12-02');
  assert.strictEqual(w.state[0].left, 18000);
  // ваш «☑ план виконано» на січень після звірки: місяць закрито (плану немає), «Лишилось» те саме
  const man = { row: 990, key: '2027-01-20', d: '[Регулярний] Крісло тест: 01.2027', e: '☑ план виконано', m: 3, b: 1200, o: '', c: 'Кредит / розстрочка', g: '', blank: false, ord: T0 + 7200000 };
  w = W(c, [rule({ bankLeft: BK(19200) })], [old, fresh, man], '2026-12-19');
  assert.strictEqual(w.state[0].left, 18000, '☑ не зменшує залишок з банку');
  assert.ok(!w.want.some(x => x.key === '[Регулярний] Крісло тест: 01.2027'), 'січень закрито вашим ☑');
  // платіж після звірки, але раніше за «З» − 10 днів (наступний платіж далеко): теж рахується
  w = W(c, [rule({ from: '2027-01-20', bankLeft: BK(19200) })], [fact('2026-12-05', tag('12.2026'), 1200, T0 + 1000)], '2026-12-06');
  assert.strictEqual(w.state[0].left, 18000);
  // закрито: 0 попри звірку; без «Суми всього»: залишок з банку, графік до кінця
  w = W(c, [rule({ closed: '2026-12-01', bankLeft: BK(19200) })], [old], '2026-12-02');
  assert.strictEqual(w.state[0].left, 0); assert.strictEqual(w.want.length, 0);
  w = W(c, [rule({ total: 0, bankLeft: BK(3000) })], [old], '2026-12-02');
  s = w.state[0];
  assert.strictEqual(JSON.stringify([s.left, s.count, s.last, s.lastAmt]), JSON.stringify([3000, 3, '2027-02-20', 600]));
  assert.strictEqual(c.regDebtCells_(rule({ total: 0 }), s)[3], '3 платежі · останній 20.02.2027 (600 ₴)', 'без «Суми всього» більше не просить її');
  // звірка 0: сплачено, планів немає
  w = W(c, [rule({ bankLeft: BK(0) })], [old], '2026-12-02');
  assert.strictEqual(w.state[0].left, 0); assert.strictEqual(w.want.length, 0);
  assert.strictEqual(c.regDebtCells_(rule(), w.state[0])[3], '✓ сплачено');
});

t('pure: a sum from the cell: number, «1 308,35», «29 599,20 ₴», «12 грн»; empty: no check; text or minus: not a sum', () => {
  const c = setup().ctx;
  const N = x => c.regBankNum_(x);
  assert.strictEqual(JSON.stringify([N(1308.35), N('1 308,35'), N('29\u00a0599,20 ₴'), N('12 грн'), N(0)]), JSON.stringify([1308.35, 1308.35, 29599.2, 12, 0]));
  assert.strictEqual(N(''), null); assert.strictEqual(N(null), null); assert.strictEqual(N('  '), null);
  assert.strictEqual(N('abc'), undefined); assert.strictEqual(N(-5), undefined); assert.strictEqual(N('-5'), undefined); assert.strictEqual(N('1.2.3'), undefined);
  assert.strictEqual(c.regBankAfter_({ ord: T0 + 1 }, BK(1)), true); assert.strictEqual(c.regBankAfter_({ ord: T0 - 1, key: '2026-12-05' }, BK(1)), false);
  assert.strictEqual(c.regBankAfter_({ ord: '', key: '2026-11-30' }, BK(1)), false); assert.strictEqual(c.regBankAfter_({ ord: '', key: '2026-12-01' }, BK(1)), true);
});

t('sheet: you type the bank sum into R: saved with the time (toast), «Лишилось» and «Сплачено» follow it, 🏦 in «Стан» and the note; cleared: back to the journal; other rows and wide edits ignored; renamed: the check goes', () => {
  const env = setup(), c = env.ctx, r = env.ss.getSheetByName('Регулярні'), j = env.ss.getSheetByName('Журнал');
  const day = env.Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'), D = k => env.Utilities.parseDate(k, TZ, 'yyyy-MM-dd');
  const i = r.getRange('A5:A54').getValues().findIndex(x => !x[0]), A = 5 + i;
  r.getRange(A, 1, 1, 16).setValues([['Крісло тест', '', 1200, 20, 'щомісяця', D(c.addDays_(day, -40)), '', '', 'так', '', 'частинами', 24000, '', 'TECHNOMIX', '', '']]);
  const ym = day.slice(5, 7) + '.' + day.slice(0, 4);
  j.getRange('A5:E5').setValues([[D(c.addDays_(day, -2)), 1200, 'Кредит / розстрочка', '[Регулярний] Крісло тест: ' + ym + ' · Погашення наступного платежу TECHNOMIX', '✅ факт']]);
  j.getRange(5, 31).setValue(Date.now() - 2 * 86400000);
  c.regPlansSync_(env.ss);
  const row = () => 5 + r.getRange('A5:A54').getValues().findIndex(x => x[0] === 'Крісло тест');
  const R = () => r.getRange('Q' + row() + ':R' + row()).getValues()[0];
  assert.strictEqual(JSON.stringify(R()), JSON.stringify([1200, 22800]));
  assert.strictEqual(r.getRange('R4').getValue(), 'Лишилось, ₴ (можна вписати з банку)');
  assert.ok(/Залишилось сплатити/.test(r.getRange('R4').getNotes()[0][0]), 'підказка в заголовку');
  // ви вписали суму з банку
  r.getRange('R' + row()).setValue(19200);
  env.calls.toasts.length = 0; env.docProps.deleteProperty('reg_edit');
  c.onEdit({ range: r.getRange('R' + row()), value: 19200, oldValue: 22800 });
  const saved = JSON.parse(env.docProps.getProperty('reg_bank'));
  assert.strictEqual(saved['Крісло тест'].v, 19200); assert.strictEqual(saved['Крісло тест'].was, 22800); assert.ok(saved['Крісло тест'].at > 0);
  assert.ok(Number(env.docProps.getProperty('reg_edit')) > 0, 'плани перерахує mbsTick');
  assert.ok(env.calls.toasts.some(x => /звірка з банком 19 200,00 ₴ збережена/.test(x[1])), JSON.stringify(env.calls.toasts));
  c.regPlansSync_(env.ss);
  assert.strictEqual(JSON.stringify(R()), JSON.stringify([4800, 19200]));
  assert.ok(/лишилось 19 200 ₴ \(🏦 звірено \d\d\.\d\d\)$/.test(r.getRange('J' + row()).getValue()), r.getRange('J' + row()).getValue());
  const note = () => r.getRange('R' + row()).getNotes()[0][0];
  assert.ok(/^🏦 Звірка з банком \d\d\.\d\d\.\d{4} \d\d:\d\d: 19 200,00 ₴ \(таблиця тоді показувала 22 800,00 ₴\)\. Відтоді платежів цього боргу: 0\./.test(note()), note());
  // новий платіж після звірки: «Лишилось» менше
  j.getRange('A6:E6').setValues([[D(day), 1200, 'Кредит / розстрочка', '[Регулярний] Крісло тест: ' + ym + ' · Погашення наступного платежу TECHNOMIX', '✅ факт']]);
  j.getRange(6, 31).setValue(Date.now() + 1000);
  c.regPlansSync_(env.ss);
  assert.strictEqual(R()[1], 18000);
  assert.ok(/Відтоді платежів цього боргу: 1 на 1 200,00 ₴/.test(note()), note());
  // впишіть у R звичайного платежу чи ширшим діапазоном: не звірка
  const k = r.getRange('A5:A54').getValues().findIndex(x => !x[0]), P = 5 + k;
  r.getRange(P, 1, 1, 9).setValues([['Підписка', 'Підписки', 300, 3, 'щомісяця', '', '', '', 'так']]);
  r.getRange('R' + P).setValue(500); c.onEdit({ range: r.getRange('R' + P), value: 500 });
  c.onEdit({ range: r.getRange('Q' + row() + ':R' + row()) });
  assert.strictEqual(JSON.stringify(Object.keys(JSON.parse(env.docProps.getProperty('reg_bank')))), JSON.stringify(['Крісло тест']));
  // протягнули суму на кілька рядків: не звірка (одна сума не розмножується), підказка
  const twoRows = r.getRange('R' + Math.min(row(), P) + ':R' + Math.max(row(), P));
  env.calls.toasts.length = 0; twoRows.setValues(twoRows.getValues().map(() => [7000])); env.docProps.deleteProperty('reg_edit');
  c.onEdit({ range: twoRows });
  assert.strictEqual(JSON.parse(env.docProps.getProperty('reg_bank'))['Крісло тест'].v, 19200);
  assert.ok(Number(env.docProps.getProperty('reg_edit')) > 0, 'скрипт скоро поверне розрахунок');
  c.regPlansSync_(env.ss);
  assert.strictEqual(R()[1], 18000, 'у R знову звірка мінус нові платежі');
  assert.ok(env.calls.toasts.some(x => /по одній клітинці/.test(x[1])), JSON.stringify(env.calls.toasts));
  // не сума: звірка та сама, підказка
  r.getRange('R' + row()).setValue('багато'); env.calls.toasts.length = 0;
  c.onEdit({ range: r.getRange('R' + row()), value: 'багато' });
  assert.strictEqual(JSON.parse(env.docProps.getProperty('reg_bank'))['Крісло тест'].v, 19200);
  assert.ok(env.calls.toasts.some(x => /не сума/.test(x[1])));
  // стерли (хоч і кілька клітинок разом): знову розрахунок з журналу, нашої примітки немає
  twoRows.setValues(twoRows.getValues().map(() => ['']));
  c.onEdit({ range: twoRows });
  assert.strictEqual(JSON.parse(env.docProps.getProperty('reg_bank'))['Крісло тест'], undefined);
  c.regPlansSync_(env.ss);
  assert.strictEqual(JSON.stringify(R()), JSON.stringify([2400, 21600])); assert.strictEqual(note(), '');
  // перейменували: стара звірка прибирається сама
  r.getRange('R' + row()).setValue(15000); c.onEdit({ range: r.getRange('R' + row()), value: 15000 });
  r.getRange('A' + row()).setValue('Крісло тест новий');
  c.regPlansSync_(env.ss);
  assert.strictEqual(JSON.stringify(JSON.parse(env.docProps.getProperty('reg_bank'))), '{}');
});

t('step 43: the R header says you can type the bank sum, notes on R and L; done afterwards; a new table is built that way', () => {
  const env = setup(), c = env.ctx, r = env.ss.getSheetByName('Регулярні');
  const step = K(c, 'STEPS').find(x => x.v === 43);
  assert.ok(step && step.done(env.ss), 'нова таблиця вже така');
  r.getRange('R4').setValue('Лишилось, ₴').setNote('');
  assert.strictEqual(step.done(env.ss), false);
  const out = step.auto(env.ss);
  assert.ok(step.done(env.ss));
  assert.ok(/Залишилось сплатити/.test(r.getRange('R4').getNotes()[0][0]) && /звірка/.test(r.getRange('L4').getNotes()[0][0]));
  assert.ok(out.some(x => /звірка/.test(x)), JSON.stringify(out));
});

console.log(n + ' tests passed');
