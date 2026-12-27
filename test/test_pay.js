// «➕ Платіж» (0.10.0): додати, змінити, скасувати з клітинок; «Що зміниться» до запису; звірка боргів списком. Крок 63.
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock'), kit = require('./perfkit');
const K = (c, s) => vm.runInContext(s, c);
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const TZ = 'Europe/Kiev', GOAL = '🎯 Моя мета', PAY = '➕ Платіж', REGS = 'Регулярні', WAIT = '⏳ чекаємо', REG = '🔁 план регулярний', DONE = '☑ план виконано';
const eq = (a, b, m) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), m), sp = s => String(s === null || s === undefined ? '' : s).replace(/\u00a0/g, ' ');
const at = (k, hm) => Date.parse(k + 'T' + (hm || '10:00') + ':00+02:00');
const BASE = [['Зарплата тест', 'Зарплата', 31000, 7, 'щомісяця'], ['Аванс тест', 'Зарплата', 26000, 22, 'щомісяця'], ['Оренда тест', 'Оренда житла', 14300, 3, 'щомісяця'], ['Їжа тест', 'Продукти', 17400, 1, 'щомісяця', '', '', '', 'так', '', 'бюджет на місяць']];
function setup(o) {
  o = o || {};
  const env = makeEnv({}); env.D = k => env.Utilities.parseDate(k + ' 00:00:00', TZ, 'yyyy-MM-dd HH:mm:ss');
  kit.freeze(env, at('2027-03-10')); env.ss.insertSheet('Аркуш1'); env.ctx.setupTemplate();
  env.ss.getSheetByName('Налаштування').getRange('B4').setValue(env.D('2027-02-15'));
  const reg = env.ss.getSheetByName(REGS);
  if (!o.examples) { reg.getRange(5, 1, 50, 9).setValues(Array.from({ length: 50 }, () => Array(9).fill(''))); reg.getRange(5, 11, 50, 6).setValues(Array.from({ length: 50 }, () => Array(6).fill(''))); reg.getRange(5, 1, 50, 1).setNotes(Array.from({ length: 50 }, () => [''])); }
  const r0 = 5 + reg.getRange('A5:A54').getValues().findIndex(r => !r[0]);
  BASE.concat(o.reg || []).forEach((x, i) => { const r = x.concat(Array(16 - x.length).fill('')).map(v => (/^\d{4}-\d\d-\d\d$/.test(v) ? env.D(v) : v)); if (r[8] === '') r[8] = 'так'; reg.getRange(r0 + i, 1, 1, 9).setValues([r.slice(0, 9)]); reg.getRange(r0 + i, 11, 1, 6).setValues([r.slice(10, 16)]); });
  if (o.goal !== false) { const g = env.ss.getSheetByName(GOAL), L = K(env.ctx, 'GL'); g.getRange(L.name, 2).setValue('Море'); g.getRange(L.sum, 2).setValue(180000); }
  env.ctx.regPlansSync_(env.ss); kit.recalc(env);
  return env;
}
const PY = env => K(env.ctx, 'PY'), P = env => env.ss.getSheetByName(PAY), R = env => env.ss.getSheetByName(REGS);
const edit = (env, r, c, v) => { const cell = P(env).getRange(r, c); cell.setValue(v); env.ctx.mbsEdit({ range: cell, source: env.ss }); kit.recalc(env); };
const form = (env, o) => { Object.keys(o).forEach(k => edit(env, PY(env)[k], 2, o[k])); return sp(P(env).getRange(PY(env).say, 1).getValue()); };
const res = env => sp(P(env).getRange(PY(env).res, 1).getValue()), add = env => { edit(env, PY(env).add, 1, true); return res(env); }, undo = env => { edit(env, PY(env).undo, 1, true); return res(env); };
const change = (env, name, act, val) => { const y = PY(env); edit(env, y.which, 2, name); edit(env, y.what, 2, act); if (val !== undefined) edit(env, y.val, 2, val); const say = sp(P(env).getRange(y.chSay, 1).getValue()); edit(env, y.go, 1, true); return [say, res(env)]; };
/** Рядок «Регулярних»: [назва, категорія, сума, день, як часто, З, увімкнено, вид, всього, комісія, закрито] */
const rule = (env, name) => { const v = R(env).getRange('A5:P54').getValues().find(r => r[0] === name), k = x => (Object.prototype.toString.call(x) === '[object Date]' ? env.Utilities.formatDate(x, TZ, 'yyyy-MM-dd') : x); return v ? [0, 1, 2, 3, 4, 5, 8, 10, 11, 12, 15].map(i => k(v[i])) : null; };
const jr = (env, s) => env.ctx.readJournal_(env.ss).filter(o => !o.blank && o.d.indexOf(s) === 0).map(o => [o.key, o.b, o.c, o.e]);
const labels = env => { const y = PY(env); return [y.name, y.sum, y.n, y.fee, y.day, y.cat].filter(r => !P(env).isRowHiddenByUser(r)).map(r => P(env).getRange(r, 1).getValue()); };

t('вкладка одразу після мети; клітинки й підписи під те, що додаєте; порожньо: підказка, бракує: каже, чого саме, і не записує', () => {
  const env = setup(); eq([env.ss.getSheets().slice(0, 3).map(s => s.getName()), P(env).isSheetHidden()], [[GOAL, PAY, 'Журнал'], false]);
  eq(labels(env), ['Назва', 'Сума на місяць', 'День місяця', 'Категорія']); edit(env, PY(env).kind, 2, 'Покупка частинами'); eq(labels(env), ['Магазин чи що це', 'Платіж на місяць', 'Скільки платежів лишилось', 'День платежу']);
  edit(env, PY(env).kind, 2, 'Бюджет на місяць'); eq(labels(env), ['Скільки на місяць', 'Категорія']); edit(env, PY(env).kind, 2, 'Разова витрата'); eq(labels(env), ['На що', 'Сума', 'Коли (дата)', 'Категорія']);
  edit(env, PY(env).kind, 2, 'Підписка чи рахунок'); eq(form(env, { name: 'Спортзал' }), 'Ще впишіть: Сума на місяць.'); eq(form(env, { sum: '640 грн' }), 'Ще впишіть: День місяця.'); add(env); eq([rule(env, 'Спортзал'), P(env).getRange(PY(env).add, 1).getValue(), sp(P(env).getRange(PY(env).say, 1).getValue())], [null, false, 'Ще впишіть: День місяця.']);
  assert.ok(env.ctx.PAY_KINDS === undefined && K(env.ctx, 'PAY_KINDS').every(k => K(env.ctx, 'PAY_CAT')[k.id] || k.id === 'bud'));
});

t('підписка: категорія за назвою сама; перед записом видно, скільки лишається й куди зсунеться мета; «Додати»: рядок на «Регулярних» і план у журналі одразу; форма порожня; «Скасувати» прибирає обидва', () => {
  const env = setup(), s = form(env, { name: 'Спортзал тест', sum: 640, day: 20 });
  assert.ok(/^Лишається на місяць: 25 300 ₴ → 24 660 ₴\. Мета далі на \d+ (день|дні|днів): \d\d\.\d\d\.2027 → \d\d\.\d\d\.2027\.$/.test(s), s); eq(P(env).getRange(PY(env).cat, 2).getValue(), 'Спорт');
  eq(add(env), '✓ Додано: «Спортзал тест», 640 ₴, 20-го · Спорт.'); eq(rule(env, 'Спортзал тест'), ['Спортзал тест', 'Спорт', 640, 20, 'щомісяця', '', 'так', '', '', '', '']);
  eq(jr(env, '[Регулярний] Спортзал тест'), [['2027-03-20', 640, 'Спорт', REG], ['2027-04-20', 640, 'Спорт', REG]]); eq(P(env).getRange(PY(env).name, 2, 6, 1).getValues().map(r => r[0]), ['', '', '', '', '', '']);
  eq([P(env).isRowHiddenByUser(PY(env).undo), sp(P(env).getRange(PY(env).undo, 2).getValue())], [false, '↩ Скасувати: «Спортзал тест», 640 ₴, 20-го']);
  eq(undo(env), '↩ Скасовано: «Спортзал тест», 640 ₴, 20-го.'); eq([rule(env, 'Спортзал тест'), jr(env, '[Регулярний] Спортзал тест'), P(env).isRowHiddenByUser(PY(env).undo)], [null, [], true]); eq(undo(env), 'Скасовувати нічого.');
});

t('частинами й розстрочка: «Сума всього» рахується з кількості, комісія окремо, перший платіж від сьогодні; підказка зачекати, доки закриється інший борг', () => {
  const env = setup({ reg: [['Телефон', 'Кредит / розстрочка', 2300, 25, 'щомісяця', '2026-12-25', '', '', 'так', '', 'частинами', 13800, 0]] });
  const s = form(env, { kind: 'Покупка частинами', name: 'Диван тест', sum: '1 900', n: 6, day: 5 });
  assert.ok(/^Усього 11 400 ₴, останній платіж у вересні 2027\. Лишається на місяць: 23 000 ₴ → 21 100 ₴\. Мета далі на \d+ (день|дні|днів): .*\. Або зачекати: у серпні закриється «Телефон», 2 300 ₴ на місяць вільні\.$/.test(s), s);
  add(env); eq(rule(env, 'Диван тест'), ['Диван тест', 'Кредит / розстрочка', 1900, 5, 'щомісяця', '2027-04-05', 'так', 'частинами', 11400, 0, '']);
  form(env, { kind: 'Розстрочка чи кредит', name: 'Каса тест', sum: 1230, n: 5, fee: 130, day: 25 }); add(env); eq(rule(env, 'Каса тест'), ['Каса тест', 'Кредит / розстрочка', 1100, 25, 'щомісяця', '2027-03-25', 'так', 'розстрочка', 5500, 130, '']);
  eq(jr(env, '[Регулярний] Каса тест').map(x => x.slice(0, 2)), [['2027-03-25', 1230], ['2027-04-25', 1230]]); eq(form(env, { name: 'X тест', sum: 100, n: 3, fee: 100, day: 5 }), 'Ще впишіть: З нього комісія: менше за платіж.');
});

t('борги з людьми: я винен: борг з планами; мені винні й разове надходження: «⏳ чекаємо», дату мети не рухають; відкладати: теж ні', () => {
  const env = setup(); form(env, { kind: 'Я винен людині', name: 'Сусід тест', n: 4300, sum: 1430, day: 14 }); add(env); eq(rule(env, 'Сусід тест').slice(1), ['Повернення боргу', 1430, 14, 'щомісяця', '2027-03-14', 'так', 'позика: я винен', 4300, '', '']);
  eq(form(env, { kind: 'Мені винні', name: 'Олег тест', n: 3900, sum: 1300, day: 16 }), 'Стане «⏳ чекаємо»: видно з датою, а в прогноз і дату мети не йде, доки не прийде.'); add(env); eq([rule(env, 'Олег тест')[7], jr(env, '[Регулярний] Олег тест')[0]], ['позика: мені винні', ['2027-03-16', 1300, 'Мені повернули борг', WAIT]]);
  form(env, { kind: 'Разове надходження', name: 'премія', sum: 4100, day: '20.04' }); eq(add(env), '✓ Додано: «премія», 4 100 ₴, 20.04 · Інші надходження.'); eq(jr(env, 'премія'), [['2027-04-20', 4100, 'Інші надходження', WAIT]]);
  eq(form(env, { kind: 'Відкладати щомісяця', name: 'Собі', sum: 1400, day: 8 }), 'Дату мети не рухає: відкладене йде на неї.'); add(env); eq(rule(env, 'Собі').slice(1, 4), ['Заплати собі', 1400, 8]);
});

t('разова витрата: план у «Журналі» з датою; дохід: мета ближче; бюджет: наявний змінюється, новий додається; «Скасувати» повертає стару суму', () => {
  const env = setup(), s = form(env, { kind: 'Разова витрата', name: 'страховка авто', sum: 3700, day: '15.04' }); assert.ok(/^Мета далі на \d+ (день|дні|днів)/.test(s), s); add(env); eq(jr(env, 'страховка авто'), [['2027-04-15', 3700, 'Транспорт', 'план']]); undo(env); eq(jr(env, 'страховка авто'), []);
  assert.ok(/Мета ближче на/.test(form(env, { kind: 'Дохід щомісяця', name: 'Оренда гаража', sum: 2900, day: 25 }))); add(env); eq(rule(env, 'Оренда гаража').slice(1, 4), ['Інші надходження', 2900, 25]);
  assert.ok(/^Лишається на місяць: 28 200 ₴ → 26 200 ₴\. Мета далі на/.test(form(env, { kind: 'Бюджет на місяць', cat: 'Продукти', sum: 19400 }))); eq(add(env), '✓ Додано: бюджет «Продукти»: 17 400 ₴ → 19 400 ₴.'); eq(rule(env, 'Їжа тест')[2], 19400); undo(env); eq(rule(env, 'Їжа тест')[2], 17400);
  form(env, { kind: 'Бюджет на місяць', cat: 'Пальне', sum: 2700 }); add(env); eq(rule(env, 'Пальне').slice(1, 8), ['Пальне', 2700, 1, 'щомісяця', '', 'так', 'бюджет на місяць']);
});

t('категорія за назвою: слово, далі «Правила», далі типова для виду; надходження не стає витратою', () => {
  const env = setup(), c = env.ctx, types = c.catTypes_(env.ss), rules = c.readRules_(env.ss), cat = (id, name) => c.payCat_(id, name, types, rules);
  eq([cat('bill', 'Оренда квартири'), cat('bill', 'Netflix'), cat('bill', 'щось нове'), cat('vary', 'світло і газ'), cat('once', 'стоматолог'), cat('once', 'щось'), cat('in', 'Зарплата'), cat('in', 'Netflix'), cat('save', 'на відпустку'), cat('save', 'ОВДП'), cat('parts', 'Оренда'), cat('get', 'оренда')],
    ['Оренда житла', 'Підписки', 'Підписки', 'Комуналка', 'Здоров\'я й аптека', 'Інші витрати', 'Зарплата', 'Інші надходження', 'Заощадження', 'Інвестиції', 'Кредит / розстрочка', 'Інші надходження']);
  eq([c.payFirst_(25, '2027-03-10'), c.payFirst_(5, '2027-03-10'), c.payFirst_(31, '2027-04-30'), c.payFirst_(31, '2027-02-01')], ['2027-03-25', '2027-04-05', '2027-04-30', '2027-02-28']);
});

t('та сама назва: «(2)»; назва прикладу шаблону: приклад поступається; місця немає: каже про це й нічого не стирає', () => {
  const env = setup(); [1, 2].forEach(() => { form(env, { kind: 'Підписка чи рахунок', name: 'Хмара тест', sum: 340, day: 18 }); add(env); }); assert.ok(rule(env, 'Хмара тест') && rule(env, 'Хмара тест (2)'));
  const ex = setup({ examples: true }), k = () => R(ex).getRange('A5:A54').getValues().filter(r => r[0]).length, before = k(); form(ex, { kind: 'Підписка чи рахунок', name: 'Netflix', sum: 410, day: 11 }); add(ex); eq([k(), rule(ex, 'Netflix').slice(2, 7), R(ex).getRange('A5:A54').getValues().filter(r => r[0] === 'Netflix').length], [before, [410, 11, 'щомісяця', '', 'так'], 1]);
  const full = setup({ reg: Array.from({ length: 46 }, (x, i) => ['Рядок ' + (i + 1), 'Підписки', 90 + i, 5, 'щомісяця']) }); form(full, { name: 'Ще один', sum: 110, day: 5 }); eq(add(full), 'На «Регулярні» немає вільного рядка: видаліть там зайвий рядок або приклад.'); eq([rule(full, 'Ще один'), P(full).getRange(PY(full).name, 2).getValue()], [null, 'Ще один']);
});

t('змінити наявний: нова сума, лише цього разу, день, пропустити, закрити; спершу видно наслідок; платіж банку не пропускається; «Скасувати» повертає', () => {
  const env = setup({ reg: [['Спортзал', 'Спорт', 640, 20, 'щомісяця'], ['Телефон', 'Кредит / розстрочка', 2300, 25, 'щомісяця', '2026-12-25', '', '', 'так', '', 'частинами', 13800, 0], ['Сусід', 'Повернення боргу', 1430, 14, 'щомісяця', '2027-03-14', '', '', 'так', '', 'позика: я винен', 4300, 0]] });
  let x = change(env, 'Спортзал', 'нова сума', 830); assert.ok(/^Мета далі на \d+ .*\. Поставте галочку, і зроблю\.$/.test(x[0]), x[0]); eq([x[1], rule(env, 'Спортзал')[2], jr(env, '[Регулярний] Спортзал')[0][1]], ['✓ «Спортзал»: 640 ₴ → 830 ₴ на місяць.', 830, 830]);
  eq([undo(env), rule(env, 'Спортзал')[2]], ['↩ Скасовано: «Спортзал»: 640 ₴ → 830 ₴ на місяць.', 640]); x = change(env, 'Спортзал', 'нова сума лише цього разу', 910); env.ctx.regPlansSync_(env.ss); eq([x[1], jr(env, '[Регулярний] Спортзал').map(y => y[1]), rule(env, 'Спортзал')[2]], ['✓ «Спортзал» 20.03: цього разу 910 ₴.', [910, 640], 640]);
  x = change(env, 'Оренда тест', 'новий день', 5); eq([x, rule(env, 'Оренда тест')[3], jr(env, '[Регулярний] Оренда').map(y => y[0])], [['Дата мети та сама. Поставте галочку, і зроблю.', '✓ «Оренда тест»: тепер 5-го.'], 5, ['2027-04-05']]);
  x = change(env, 'Спортзал', 'пропустити найближчий'); eq([x[1], jr(env, '[Регулярний] Спортзал')[0][3]], ['✓ «Спортзал» 20.03: пропускаємо.', DONE]); eq(change(env, 'Телефон', 'пропустити найближчий')[0], 'Платіж банку пропустити не можна: домовтесь з банком про нову дату.');
  x = change(env, 'Сусід', 'пропустити найближчий'); eq([x[1], jr(env, '[Регулярний] Сусід')[0][0]], ['✓ «Сусід»: платіж 14.03 перенесено на 14.04, того місяця їх буде два.', '2027-04-14']);
  x = change(env, 'Телефон', 'закрити'); eq([rule(env, 'Телефон')[10], jr(env, '[Регулярний] Телефон').length], ['2027-03-10', 0]); undo(env); eq([rule(env, 'Телефон')[10], jr(env, '[Регулярний] Телефон').length > 0], ['', true]); change(env, 'Спортзал', 'закрити'); eq(rule(env, 'Спортзал')[6], 'ні');
  eq([change(env, 'Оренда тест', 'нова сума')[0], change(env, 'Оренда тест', 'новий день', 45)[0], change(env, 'Їжа тест', 'нова сума', 15900)[1], rule(env, 'Їжа тест')[2]], ['Впишіть нову суму.', 'Впишіть день місяця, від 1 до 31.', '✓ «Їжа тест»: 17 400 ₴ → 15 900 ₴ на місяць.', 15900]);
});

t('звірка боргів: усі відкриті одним списком, «мені винні» й закриті ні; цифра йде в «Лишилось» звіркою; не число: каже; список не рухається, доки вписуєте', () => {
  const env = setup({ reg: [['Телефон', 'Кредит / розстрочка', 2300, 25, 'щомісяця', '2026-12-25', '', '', 'так', '', 'частинами', 13800, 0], ['Каса', 'Кредит / розстрочка', 1100, 12, 'щомісяця', '2026-12-12', '', '', 'так', '', 'розстрочка', '', 130], ['Старий', 'Кредит / розстрочка', 900, 12, 'щомісяця', '2026-10-12', '', '', 'так', '', 'частинами', 2700, 0, '', '', '2027-02-12'], ['Олег', 'Мені повернули борг', 1300, 16, 'щомісяця', '', '', '', 'так', '', 'позика: мені винні', 3900, 0]] });
  const y = PY(env), list = () => P(env).getRange(y.debt, 1, 30, 2).getValues().filter((r, i) => !P(env).isRowHiddenByUser(y.debt + i)).map(r => [sp(r[0]).replace(/\n/g, ' / '), r[1]]);
  eq(list(), [['Телефон / 2 300 ₴ · 25-го', 13800], ['Каса / 1 230 ₴ · 12-го', '']]); edit(env, y.debt + 1, 2, '6 600'); eq([list()[1], R(env).getRange('R5:R54').getValues()[5][0], JSON.parse(env.docProps.getProperty('reg_bank')).Каса.v], [['✓ Каса / звірено', '6 600'], 6600, 6600]);
  edit(env, y.debt, 2, 'багато'); eq(list()[0][0], '⚠️ Телефон / напишіть суму числом'); env.ctx.regPlansSync_(env.ss); eq(list()[1][0], '✓ Каса / звірено', 'ще вписуєте');
  kit.freeze(env, at('2027-03-10', '10:20')); env.ctx.regPlansSync_(env.ss); kit.recalc(env); eq(list(), [['Телефон / 2 300 ₴ · 25-го', 13800], ['Каса / 1 230 ₴ · 12-го · звірено 10.03', 6600]]); assert.ok(env.triggers.some(x => x.getHandlerFunction() === 'mbsSoon'));
  eq([setup()].map(e => [PY(e).dHead, PY(e).note].map(r => P(e).isRowHiddenByUser(r))), [[true, true]], 'боргів немає: розділу не видно');
});

t('картки не вистачить: каже день і скільки; з лімітом чи так уже бракує: мовчить', () => {
  const env = setup(), c = env.ctx, days = env.ss.getSheetByName('Дні'), F = K(c, 'DAYS_FIRST'); ['2027-03-20', '2027-04-06', '2027-04-07'].forEach((k, i) => { days.put(F + i, 1, env.D(k), '=A'); days.put(F + i, 12, [3000, 700, 9000][i], '=L'); });
  eq([c.payGap_(env.ss, 640, '2027-03-15'), c.payGap_(env.ss, 1900, '2027-03-15'), c.payGap_(env.ss, 1900, '2027-04-07')], [null, { k: '2027-04-06', need: 1200 }, null]);
  assert.ok(/⛔ 06\.04 картки не вистачить: бракуватиме 1 200 ₴\.$/.test(form(env, { name: 'Щось тест', sum: 1900, day: 20 })));
  const main = env.ss.getSheetByName('Головне'), i = main.getRange('A1:A60').getValues().findIndex(r => r[0] === 'Кредитний ліміт'); main.put(1 + i, 2, 5000, '=B'); eq(c.payGap_(env.ss, 1900, '2027-03-15'), null);
});

t('крок 63 на таблиці з 0.9.1: вкладка після мети, блок запасу, вписане й журнал на місці; вдруге нічого', () => {
  const env = setup({ reg: [['Телефон', 'Кредит / розстрочка', 2300, 25, 'щомісяця', '2026-12-25', '', '', 'так', '', 'частинами', 13800, 0]] }), c = env.ctx, g = env.ss.getSheetByName(GOAL), L = K(c, 'GL');
  env.ss.deleteSheet(P(env)); const v = g.getRange(L.work, 1, 40, 2).getValues(); g.getRange(L.resHead, 1, 70, 2).clearDataValidations(); g.getRange(L.resHead, 1, 70, 2).setValues(Array.from({ length: 70 }, (x, i) => v[i] || ['', '']));   // будова 0.9.1: без запасу
  env.docProps.setProperty('schema_v', '62'); const j0 = env.ctx.readJournal_(env.ss).filter(o => !o.blank).map(o => o.d + o.b).join(), r = c.schemaRun_(env.ss); eq([r.rep.err, r.rep.steps.filter(x => x.lines[0] !== 'уже було').map(x => x.v)], ['', [63]]);
  eq([env.ss.getSheets().slice(0, 3).map(s => s.getName()), g.getRange(L.name, 2).getValue(), g.getRange(L.sum, 2).getValue(), g.getRange(L.resHead, 1).getValue(), g.getRange(L.work, 2).getValue(), env.ctx.readJournal_(env.ss).filter(o => !o.blank).map(o => o.d + o.b).join() === j0], [[GOAL, PAY, 'Журнал'], 'Море', 180000, '🛟 Запас на непередбачене', '💼 Є друга робота чи замовлення: вести окремо', true]);
  assert.ok(/Унизу 1 відкритий борг одним списком/.test(r.rep.steps.find(x => x.v === 63).lines[0]) && !P(env).isRowHiddenByUser(PY(env).debt)); eq(c.schemaRun_(env.ss).ran, false);
});

console.log(n + ' tests passed');
