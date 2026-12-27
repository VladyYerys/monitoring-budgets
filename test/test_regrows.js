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

t('B-70 (0.5.29): на «Регулярних» мало місця: борги, закриті понад 30 днів тому, переїжджають у «🗄 Закриті борги», рядки звільняються; закритий недавно чи з платежем після закриття лишається; місця досить: нічого', () => {
  const env = setup(), c = env.ctx, sh = reg(env), today = c.todayKey_(env.ss), ago = d => D(env, c.addDays_(today, -d));
  const debt = (name, closed) => [name, PARTS, 700, 12, 'щомісяця', ago(200), '', '', 'так', '', 'частинами', 4200, '', '', '', closed];
  const fill = k => { const v = [];
    for (let i = 0; i < 50; i++) v.push(i < k ? ['Платіж тест ' + (i + 1), 'Підписки', 110 + i, 1 + (i % 27), 'щомісяця', '', '', '', 'так', '', '', '', '', '', '', ''] : ['', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '']);
    v[0] = debt('Навушники', ago(45)); v[1] = debt('Кавоварка', ago(10)); v[2] = debt('Смарт-годівниця', ago(60)); v[3] = debt('Крісло тест', '');
    sh.getRange('A5:P54').setValues(v); };
  const names = () => sh.getRange('A5:A54').getValues().map(x => String(x[0])).filter(Boolean);
  // у таблиці, оновленій зі старої версії, є схований аркуш «🗄 Борги (архів)» (старі «Борги» до версії 30): це інший аркуш, його не чіпаємо
  const legacy = env.ss.insertSheet('🗄 Борги (архів)'); legacy.getRange('A1:B2').setValues([['старе пояснення', ''], ['Назва (кому або хто)', 'Напрям']]);
  // місця досить (5 вільних рядків): закриті борги лишаються
  fill(45);
  eq(c.regArchive_(env.ss, today), []);
  assert.strictEqual(env.ss.getSheetByName('🗄 Закриті борги'), null);
  // вільних рядків два: «Навушники» (закрито 45 днів тому) в архів; «Кавоварка» закрита 10 днів тому, у «Смарт-годівниці» повернення платежу 5 днів тому: лишаються
  fill(48);
  env.docProps.setProperty('reg_bank', JSON.stringify({ 'Навушники': { v: 0, at: 1 }, 'Крісло тест': { v: 2100, at: 1 } }));
  env.docProps.setProperty('loan_ids', JSON.stringify({ 'Навушники': 'op1', 'Крісло тест': 'op2' }));
  const j = env.ss.getSheetByName('Журнал'), at = c.readJournal_(env.ss).find(o => o.blank).row;
  j.getRange(at, 1, 2, 5).setValues([[ago(5), -700, PARTS, '[Регулярний] Смарт-годівниця: 01.2027 · Повернення платежу', '✅ факт'], [ago(80), 700, PARTS, '[Регулярний] Навушники: 12.2026 · Платіж TECHNOMIX', '✅ факт']]);
  kit.recalc(env);
  eq(c.regArchive_(env.ss, today), ['Навушники']);
  const a = env.ss.getSheetByName('🗄 Закриті борги'), row = a.getRange('A4:R4').getValues()[0];
  eq([a.getRange('A3:C3').getValues()[0], c.dateKey_(row[0], TZ), row[1], row[3], row[11], row[12], c.dateKey_(row[16], TZ)],
    [['Перенесено', 'Назва', 'Категорія'], today, 'Навушники', 700, 'частинами', 4200, c.addDays_(today, -45)]);
  assert.ok(names().indexOf('Навушники') < 0 && names().indexOf('Кавоварка') >= 0 && names().indexOf('Смарт-годівниця') >= 0 && names().indexOf('Крісло тест') >= 0);
  assert.strictEqual(c.regRoomN_(env.ss), 3, 'звільнився рядок');
  eq([Object.keys(JSON.parse(env.docProps.getProperty('reg_bank'))), Object.keys(JSON.parse(env.docProps.getProperty('loan_ids')))], [['Крісло тест'], ['Крісло тест']], 'службові записи архівованого боргу прибрано');
  assert.ok(c.readJournal_(env.ss).some(o => /Навушники: 12\.2026/.test(o.d)), 'платежі в журналі на місці');
  eq(c.regArchNames_(), ['Навушники'], 'назва лишається зайнятою: нова покупка в тому ж магазині буде «Навушники (2)»');
  eq(c.regArchive_(env.ss, today), [], 'місця вже досить');
  // ранок: один раз
  const al = () => c.buildMorning_(env.ss, {}).alerts.filter(x => /🗄/.test(x));
  assert.ok(/давно закрите тепер лише в «Архіві» на «💳 Платежі»: <b>Навушники<\/b>\. Платежі в журналі на місці\./.test(al()[0]), al()[0]);
  assert.strictEqual(al().length, 0);
  // ще один закритий давно борг пізніше: дописується наступним рядком архіву
  sh.getRange('A52:A53').setValues([['Платіж тест 98'], ['Платіж тест 99']]); sh.getRange('B52:C53').setValues([['Підписки', 90], ['Підписки', 91]]);
  sh.getRange('A6:P6').setValues([debt('Кавоварка', ago(30))]);
  eq(c.regArchive_(env.ss, today), [], 'рівно 30 днів: ще зарано («понад 30»)');
  sh.getRange('A6:P6').setValues([debt('Кавоварка', ago(31))]);
  eq(c.regArchive_(env.ss, today), ['Кавоварка']);
  eq(c.regArchNames_(), ['Навушники', 'Кавоварка']);
  eq(a.getRange('B4:B5').getValues().map(x => x[0]), ['Навушники', 'Кавоварка']);
  eq(legacy.getRange('A1:B3').getValues(), [['старе пояснення', ''], ['Назва (кому або хто)', 'Напрям'], ['', '']], 'старий архів як був');
});

console.log(n + ' tests passed');
