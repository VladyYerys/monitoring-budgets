// Вставлені й видалені рядки «Регулярних» (0.5.25, B-47): службові формули в новому рядку, рядок, що опинився під таблицею, ліміти й «💰 Накопичення»
// на своїх місцях з вашими числами. Новий рік на «Місяцях» (B-54). Дані вигадані. «Зараз» застигло на 10.03.2027.
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock');
const kit = require('./perfkit');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const K = (c, s) => vm.runInContext(s, c);
const eq = (a, b, msg) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), msg);
const TZ = 'Europe/Kiev', PARTS = 'Кредит / розстрочка';

function setup() {
  const env = makeEnv();
  kit.freeze(env, kit.T0);
  env.ss.insertSheet('Аркуш1'); env.ctx.setupTemplate(); env.ctx.modSet_(env.ss, 'debts', true);
  env.ctx.regPlansSync_(env.ss);
  return env;
}
const D = (env, k) => env.Utilities.parseDate(k, TZ, 'yyyy-MM-dd'), reg = env => env.ss.getSheetByName('Регулярні');
/** Вставити чи видалити рядок, як у Таблицях: усе нижче зсувається разом (клітинки, списки, примітки). */
function shiftRows(sh, r0, k) {
  const notes = {};
  Object.keys(sh.notes || {}).forEach(a => { const m = /^([A-Z]+)(\d+)$/.exec(a), r = +m[2]; if (k < 0 && r === r0) return; notes[m[1] + (r >= r0 ? r + k : r)] = sh.notes[a]; });
  if (k > 0) sh.insertRowsBefore(r0, k); else sh.deleteRows(r0, -k);
  sh.notes = notes;
}
const edit = env => env.docProps.setProperty('reg_edit', String(Number(env.docProps.getProperty('reg_edit') || kit.T0) + 60000));   // ви щось вписали: onEdit
const sync = env => { env.ctx.regPlansSync_(env.ss); kit.recalc(env); };
const names = env => reg(env).getRange('A5:A54').getValues().map(x => String(x[0])).filter(Boolean);
const noF = env => { const f = reg(env).getRange('AE5:AK54').getFormulas(), out = []; f.forEach((r, i) => r.forEach((x, k) => { if (!x) out.push(5 + i + ':' + k); })); return out; };

t('вставлений рядок з боргом: формули в усіх рядках (борг іде в «Борги / міс»), останній рядок, що опинився під таблицею, повертається в неї; повторно нічого не робиться', () => {
  const env = setup(), sh = reg(env), c = env.ctx;
  sh.getRange('A54:I54').setValues([['Онлайн-курс', 'Навчання', 610, 14, 'щомісяця', '', '', '', 'так']]); sh.getRange('A54').setNote('моя примітка');
  edit(env); sync(env); const was = names(env).length;
  assert.strictEqual(noF(env).length, 0);
  const at = 5 + names(env).findIndex(x => x === 'Оренда квартири');
  shiftRows(sh, 40, 1);                                                    // нижче лімітів і накопичень
  sh.getRange('A40:N40').setValues([['Навушники', PARTS, 312.4, 14, 'щомісяця', D(env, '2027-03-14'), '', '', 'так', '', 'частинами', 3124, 0, 'MEBLIMAX']]);
  assert.ok(noF(env).length >= 6, 'у вставленому рядку формул немає'); assert.strictEqual(sh.getRange('A55').getValue(), '');
  // останній рядок таблиці опинився на 55-му
  sh.getRange('A55:I55').setValues([['Спорт тест', 'Спорт', 455, 21, 'щомісяця', '', '', '', 'так']]); sh.getRange('A55').setNote('під таблицею');
  edit(env); sync(env);
  assert.strictEqual(noF(env).length, 0, noF(env).join(' '));
  eq([names(env).indexOf('Спорт тест') >= 0, sh.getRange('A55').getValue(), sh.getRange('C55').getValue(), sh.getRange('A55').getNote()], [true, '', '', '']);
  const r = 5 + names(env).indexOf('Спорт тест'); assert.strictEqual(sh.getRange(r, 1).getNote(), 'під таблицею');
  const p = 5 + names(env).indexOf('Навушники');
  assert.ok(sh.getRange('AH' + p).getFormula().indexOf('$C' + p) > 0, 'формула свого рядка');
  assert.ok(c.readJournal_(env.ss).some(o => o.d === '[Регулярний] Спорт тест: 03.2027'), 'і план у журналі');
  assert.ok(at > 0 && names(env).length >= was);
  assert.strictEqual(c.regRowsFix_(env.ss), null, 'нічого не змінилось: не перевіряє');
  edit(env); eq(c.regRowsFix_(env.ss), { moved: [], left: [], blocks: false, formulas: false });
});

t('рядок вставлено вище лімітів і накопичень: вони повертаються на свої місця з вашими числами; видалений рядок: теж', () => {
  const env = setup(), sh = reg(env), c = env.ctx;
  sh.getRange('X5:Y5').setValues([[42000, 31000]]); sh.getRange('W8:X8').setValues([['Друзі', 7300]]); sh.getRange('A6:A6').setValue(sh.getRange('A6').getValue());
  sh.getRange('W17:Z18').setValues([['На велосипед X5 🚲', 'банка Mono', 5400, 21000], ['Депозит', 'депозит', 9100, '']]); sh.getRange('AC17').setValue(D(env, '2027-03-09'));
  const blocks = () => ({ lim: sh.getRange('W5:Y8').getValues(), head: sh.getRange('W16').getValue(), sav: sh.getRange('W17:Z18').getValues(), upd: sh.getRange('AC17').getValue() !== '', total: sh.getRange('W31').getValue(),
    f: [sh.getRange('AB14').getFormula(), sh.getRange('AB30').getFormula(), sh.getRange('Y31').getFormula()].map(x => x.slice(0, 12)), low: sh.getRange('W32:AC34').getValues().every(r => r.every(x => x === '')),
    dv: [sh.getRange('X17').getDataValidation() !== null, sh.getRange('X15').getDataValidation()] });
  const was = JSON.stringify(blocks());
  shiftRows(sh, 7, 1); sh.getRange('A7:I7').setValues([['Навушники', 'Підписки', 99, 14, 'щомісяця', '', '', '', 'так']]);
  assert.notStrictEqual(JSON.stringify(blocks()), was);
  edit(env); sync(env); assert.strictEqual(JSON.stringify(blocks()), was, 'після вставленого рядка');
  shiftRows(sh, 20, 1); edit(env); sync(env); assert.strictEqual(JSON.stringify(blocks()), was, 'рядок вставлено посеред накопичень');
  shiftRows(sh, 12, -1); edit(env); sync(env); assert.strictEqual(JSON.stringify(blocks()), was, 'після видаленого рядка');
  shiftRows(sh, 6, -1); edit(env); sync(env);
  eq(sh.getRange('W5:X8').getValues(), [['Mono: частинами й розстрочка', 42000], ['Mono: кредит готівкою', ''], ['Усі мої борги', ''], ['Друзі', 7300]], 'видалили рядок ліміту: назва знову на місці');
  assert.strictEqual(noF(env).length, 0); assert.ok(sh.getRange('AL34').getFormula() && !!c.regHeaderNew_(env.ss));
});

t('таблиця повна, а ви дописали рядок нижче: «Стан» каже, що він не рахується; звільнили місце: переходить сам; нотатки під таблицею й нечіпаний приклад', () => {
  const env = setup(), sh = reg(env), c = env.ctx;
  sh.getRange('A5:P54').setValues(Array.from({ length: 50 }, (x, i) => ['Свій ' + i, 'Продукти', 100 + i, 20, 'щомісяця', '', '', '', 'ні', '', '', '', '', '', '', '']));
  for (let r = 5; r < 55; r++) sh.getRange(r, 1).setNote('');
  sh.getRange('A55:I55').setValues([['Спорт тест', 'Спорт', 455, 21, 'щомісяця', '', '', '', 'так']]); sh.getRange('A56').setValue('Разом на рік: ≈');
  sh.getRange('A57:I57').setValues([['Архів тест', 'Продукти', 88, 21, 'щомісяця', '', '', '', 'так']]);
  edit(env); sync(env);
  assert.ok(/⚠️ не рахується: таблиця читає рядки 5–54; звільніть там рядок, і цей перейде сам/.test(sh.getRange('J55').getValue()));
  assert.ok(!c.readJournal_(env.ss).some(o => /Спорт тест/.test(o.d)));
  sh.getRange('A20:V20').clearContent(); edit(env); sync(env);
  eq([names(env).indexOf('Спорт тест') >= 0, sh.getRange('A55').getValue(), sh.getRange('J55').getValue(), sh.getRange('A56').getValue()], [true, '', '', 'Разом на рік: ≈']);
  eq(sh.getRange('A57:J57').getValues()[0], ['Архів тест', 'Продукти', 88, 21, 'щомісяця', '', '', '', 'так', ''], 'після вашої нотатки: ваше, не чіпаємо');
  assert.ok(c.readJournal_(env.ss).some(o => o.d === '[Регулярний] Спорт тест: 03.2027'));
  // два рядки під таблицею, а місце лише одному; звільнили ще: перейшов і другий, хоч уже й не впритул
  sh.getRange('A55:I56').setValues([['Перший тест', 'Спорт', 61, 22, 'щомісяця', '', '', '', 'так'], ['Другий тест', 'Спорт', 62, 23, 'щомісяця', '', '', '', 'так']]);
  sh.getRange('A30:V30').clearContent(); edit(env); sync(env);
  eq([names(env).indexOf('Перший тест') >= 0, names(env).indexOf('Другий тест') >= 0, sh.getRange('A55').getValue(), /^⚠️ не рахується/.test(sh.getRange('J56').getValue())], [true, false, '', true]);
  sh.getRange('A31:V31').clearContent(); edit(env); sync(env);
  eq([names(env).indexOf('Другий тест') >= 0, sh.getRange('A56').getValue(), sh.getRange('A57').getValue()], [true, '', 'Архів тест']);
  // приклад, який зсунувся під повну таблицю: прибирається
  const ex = K(c, 'REG_EXAMPLES')[0];
  sh.getRange('A55:I55').setValues([[ex[0], ex[1], ex[2], ex[3], ex[4], '', '', '', 'ні']]); sh.getRange('A55').setNote('💡 Приклад шаблону');
  edit(env); sync(env); eq([sh.getRange('A55').getValue(), names(env).indexOf(ex[0])], ['', -1]);
});

t('B-54: 1 січня «Місяці» самі переходять на новий рік (раз); давніший рік, обраний потім, лишається; код оновили вже після Нового року: теж переходить; свій вибір давнього року: ні', () => {
  const env = setup(), c = env.ctx, m = env.ss.getSheetByName('Місяці'), year = () => Number(m.getRange('B2').getValue());
  assert.strictEqual(year(), 2027); assert.strictEqual(c.monthsYearIfDue_(env.ss), null); assert.strictEqual(env.docProps.getProperty('months_year'), '2027');
  kit.freeze(env, Date.UTC(2027, 11, 31, 20)); assert.strictEqual(c.monthsYearIfDue_(env.ss), null); assert.strictEqual(year(), 2027, '31.12 ще 2027');
  kit.freeze(env, Date.UTC(2027, 11, 31, 22, 30)); c.mbsTick(); assert.strictEqual(year(), 2028, '01.01 за Києвом, розкладом');
  m.getRange('B2').setValue(2027); kit.freeze(env, Date.UTC(2028, 0, 1, 10)); c.mbsTick(); assert.strictEqual(year(), 2027, 'обрали минулий рік: лишається');
  // щойно оновлений код (позначки ще немає)
  env.docProps.deleteProperty('months_year'); assert.strictEqual(c.monthsYearIfDue_(env.ss), 2028); assert.strictEqual(year(), 2028);
  env.docProps.deleteProperty('months_year'); m.getRange('B2').setValue(2024); assert.strictEqual(c.monthsYearIfDue_(env.ss), null); assert.strictEqual(year(), 2024);
});

console.log(n + ' tests passed');
