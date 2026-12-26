// Категорії з банку (0.4.9): нові стартові правила, правила за отримувачем, між своїми, план закривається переказом,
// категорія за історією, одразу «✅ факт», «🔎 Сирі дані Mono» (вікно без запису в таблицю), оновлення таблиці версії 12 до 13 і 14.
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const K = (c, s) => vm.runInContext(s, c);
const TOKEN = 'uTestToken' + 'z'.repeat(30), IBAN = 'UA' + '4'.repeat(27);

function setup(items) {
  const state = { items: items || [], accounts: [{ id: 'acc1', currencyCode: 980, type: 'black', creditLimit: 0, balance: 4000000, iban: 'UA00TEST', maskedPan: ['000000******4321'] }] };
  const env = makeEnv({ mono: url => {
    if (/client-info$/.test(url)) return { code: 200, body: { name: 'Тест', accounts: state.accounts } };
    if (/\/personal\/statement\//.test(url)) return { code: 200, body: state.items };
    return { code: 404, body: 'no' };
  }, promptText: TOKEN });
  env.ss.insertSheet('Аркуш1');
  env.ctx.setupTemplate();
  env.state = state;
  return env;
}
const day = (env, d) => env.Utilities.formatDate(new Date(Date.now() + (d || 0) * 86400000), 'Europe/Kiev', 'yyyy-MM-dd');
const sec = (env, key, hhmm) => Math.floor(env.Utilities.parseDate(key + ' ' + (hhmm || '12:00') + ':00', 'Europe/Kiev', 'yyyy-MM-dd HH:mm:ss').getTime() / 1000);
const cat = (c, rules, it) => c.categorize_(Object.assign({ id: 'x', mcc: 0, comment: '' }, it), it.amount / 100, rules, { name: '', kind: 'основна картка' }).cat;

t('starter rules close 14 of the 15 real examples: shops by name, «погашення» of parts, salary by the payment comment; your own rules still win', () => {
  const env = setup(), c = env.ctx, rules = c.readRules_(env.ss);
  const want = [
    ['ЗаТак', -14340, 'Продукти'], ['VEGETABLES AND FRUITS', -12364, 'Продукти'], ['Експрес Маркет Тест', -21290, 'Продукти'], ['Testvitamin', -8000, 'Продукти'],
    ['Kinoteatru Test', -6500, 'Розваги'], ['Громадський транспорт', -2500, 'Транспорт'], ['Аврора', -6200, 'Дім і побут'], ['Zoomagazin Test', -50000, 'Тварини'],
    ['Повне погашення Магазин - monomarket', -61200, 'Кредит / розстрочка'], ['Повне погашення ', -55000, 'Кредит / розстрочка'],
    ['Погашення наступного платежу Магазин', -90000, 'Кредит / розстрочка'],
  ];
  want.forEach(w => assert.strictEqual(cat(c, rules, { description: w[0], amount: w[1], mcc: 4829 }), w[2], w[0]));
  // зарплата: «заробітна плата» в коментарі (так Mono показує призначення платежу), сума щомісяця різна
  const salary = { description: 'ТОВАРИСТВО З ОБМЕЖЕНОЮ ВІДПОВІДАЛЬНІСТЮ "ТЕСТ"', comment: 'ІВАНЕНКО ІВАН заробітна плата за 11.2026 року, без ПДВ', mcc: 4829 };
  assert.strictEqual(cat(c, rules, Object.assign({ amount: 2142856 }, salary)), 'Зарплата');
  assert.strictEqual(cat(c, rules, Object.assign({ amount: -2142856 }, salary)), '↔ Переказ (уточніть)', 'лише надходження');
  // MCC: нові групи
  assert.strictEqual(cat(c, rules, { description: 'Shop 1', amount: -100, mcc: 5995 }), 'Тварини');
  assert.strictEqual(cat(c, rules, { description: 'X', amount: -100, mcc: 7832 }), 'Розваги');
  assert.strictEqual(cat(c, rules, { description: 'X', amount: -100, mcc: 3600 }), 'Подорожі', 'діапазон 3501-3999');
  // 15-й: «Переказ на картку» без імені й коментаря: лишається червоним
  assert.strictEqual(cat(c, rules, { description: 'Переказ на картку', amount: -100000, mcc: 4829 }), '↔ Переказ (уточніть)');
  // monomarket без «погашення» (звичайна покупка): не розстрочка
  assert.notStrictEqual(cat(c, rules, { description: 'monomarket', amount: -50000, mcc: 5311 }), 'Кредит / розстрочка');
  // ваше правило вище за стартові
  env.ss.getSheetByName('Правила').getRange('A5:E5').setValues([['так', 'затак', 'опис банку', 'списання', 'Кава та перекуси']]);
  assert.strictEqual(cat(c, c.readRules_(env.ss), { description: 'ЗаТак', amount: -100 }), 'Кава та перекуси');
});

t('rules by recipient: ЄДРПОУ, part of IBAN, name; direction respected; «будь-де» also looks at the recipient name; the draft note shows the recipient', () => {
  const env = setup(), c = env.ctx, sh = env.ss.getSheetByName('Правила');
  const free = sh.getRange('A5:B204').getValues().findIndex(r => !r[0] && !r[1]);
  sh.getRange(5 + free, 1, 3, 5).setValues([
    ['так', '12345678', 'отримувач', 'надходження', 'Зарплата'],
    ['так', IBAN.slice(-12), 'отримувач', 'списання', 'Комуналка'],
    ['так', 'осбб світанок', 'отримувач', 'усі', 'Комуналка']]);
  const rules = c.readRules_(env.ss);
  assert.strictEqual(cat(c, rules, { description: 'ТОВ «Тест»', amount: 2000000, counterEdrpou: '12345678' }), 'Зарплата');
  assert.notStrictEqual(cat(c, rules, { description: 'ТОВ «Тест»', amount: -2000000, counterEdrpou: '12345678' }), 'Зарплата', 'напрям');
  assert.strictEqual(cat(c, rules, { description: 'Оплата', amount: -150000, counterIban: IBAN }), 'Комуналка');
  assert.strictEqual(cat(c, rules, { description: 'Платіж', amount: -90000, counterName: 'ОСББ «Світанок»' }), 'Комуналка');
  assert.ok(!c.whoMatch_(['12345'], { cedrpou: '123456789' }), 'код: лише повний збіг');
  const note = c.noteFor_({ description: 'Платіж', counterName: 'ОСББ Світанок', comment: 'внесок' }, -900);
  assert.ok(/Платіж · ОСББ Світанок · «внесок»/.test(note), note);
  assert.ok(!/Світанок · Світанок/.test(c.noteFor_({ description: 'ОСББ Світанок', counterName: 'ОСББ Світанок' }, -1)), 'назва вже в описі: не дублюємо');
});

t('pure planImport_: between own accounts both rows become «між своїми»; a plan within ±5 days and ±10 % is taken (category, comment); history decides at ≥ 3 and ≥ 80 %, otherwise a hint', () => {
  const env = setup(), c = env.ctx, k = '2026-11-10';
  const types = c.catTypes_(env.ss);
  const row = (o) => Object.assign({ row: 100, key: k, b: 0, c: '', d: '', e: '', bank: ['', '', '', '', '', ''], acct: '', blank: false }, o);
  const ctx = (items, journal, acc) => ({ items: items, journal: journal, logged: new Set(), rules: c.readRules_(env.ss), dateOf: () => k, timeOf: () => '10.11.2026 10:00',
    acc: acc || { name: 'Mono Чорна *4321', kind: 'основна картка', who: '' }, types: types });
  // між своїми: ПриватБанк уже приніс +1000, Mono: −1000 того ж дня
  let p = c.planImport_(ctx([{ id: 'm1', time: 1, amount: -100000, description: 'Переказ на картку', mcc: 4829 }],
    [row({ row: 50, b: 1000, c: '↔ Переказ (уточніть)', e: '🏦 чернетка', bank: ['pb:1', 'З картки Mono', 1000, 4829, '', ''], acct: 'Приват' })]));
  assert.strictEqual(p.drafts[0].c, 'Переказ між своїми рахунками');
  assert.strictEqual(JSON.stringify(p.recats), JSON.stringify([{ row: 50, c: 'Переказ між своїми рахунками', e: '🏦 чернетка' }]), 'без autoFact: чернетка');
  assert.strictEqual(p.stats.own, 1); assert.strictEqual(p.stats.transfers, 0);
  // той самий рахунок чи інша сума: ні
  p = c.planImport_(ctx([{ id: 'm1', time: 1, amount: -100000, description: 'Переказ на картку', mcc: 4829 }],
    [row({ row: 50, b: 999, c: '', e: '🏦 чернетка', bank: ['pb:1', 'x', 999, 0, '', ''], acct: 'Приват' })]));
  assert.strictEqual(p.drafts[0].c, '↔ Переказ (уточніть)');
  // план оренди 15 000 на 08.11: переказ 15 200 10.11 → факт з категорією й коментарем плану, план лишається «☑ план виконано» (версія 39)
  const plan = row({ row: 60, key: '2026-11-08', b: 15000, c: 'Оренда житла', d: '[Регулярний] Оренда: 11.2026', e: '🔁 план регулярний' });
  p = c.planImport_(ctx([{ id: 'm2', time: 2, amount: -1520000, description: 'Переказ на картку', mcc: 4829 }], [plan]));
  assert.strictEqual(p.drafts.length, 1); assert.strictEqual(p.takes.length, 0);
  assert.strictEqual(p.closes.length, 1); assert.strictEqual(p.closes[0].row, 60); assert.strictEqual(p.drafts[0].c, 'Оренда житла');
  assert.ok(p.drafts[0].d.indexOf('[Регулярний] Оренда: 11.2026 · Переказ на картку') === 0, p.drafts[0].d);
  assert.strictEqual(p.closes[0].d, '[Регулярний] Оренда: 11.2026 · ✓ факт 10.11.2026 · 15 200 ₴');
  assert.strictEqual(p.stats.plans, 1);
  // за межами: 12 % суми чи 6 днів, чи інший напрям: ні
  [[-1680000, '2026-11-08'], [-1500000, '2026-11-02'], [1500000, '2026-11-08']].forEach(x => {
    const q = c.planImport_(ctx([{ id: 'm3', time: 3, amount: x[0], description: 'Переказ', mcc: 4829 }], [Object.assign({}, plan, { key: x[1] })]));
    assert.strictEqual(q.closes.length, 0, JSON.stringify(x));
  });
  // зарплата: план-надходження; сума інша щомісяця (21 428,56 проти 23 500)
  const sal = row({ row: 61, key: '2026-11-12', b: 23500, c: 'Зарплата', d: '[Регулярний] Зарплата: 11.2026', e: '🔁 план регулярний' });
  p = c.planImport_(ctx([{ id: 'm4', time: 4, amount: 2142856, description: 'ТОВ «Тест»', comment: 'заробітна плата за 11.2026', mcc: 4829 }], [sal]));
  assert.strictEqual(p.closes.length, 1, 'правило «Зарплата» + план тієї ж категорії');
  // історія: 3 з 3 → категорія; 2 → лише підказка
  const hist = i => row({ row: 70 + i, key: '2026-10-0' + (i + 1), b: 5000, c: 'Оренда житла', e: '✅ факт', bank: ['h' + i, 'Олена К.', -5000, 4829, '', ''] });
  p = c.planImport_(ctx([{ id: 'm5', time: 5, amount: -500000, description: 'Олена К.', mcc: 4829 }], [hist(0), hist(1), hist(2)]));
  assert.strictEqual(p.drafts[0].c, 'Оренда житла'); assert.strictEqual(p.stats.learned, 1);
  assert.ok(/за історією: Оренда житла \(3 з 3\)/.test(p.drafts[0].d), p.drafts[0].d);
  p = c.planImport_(ctx([{ id: 'm5', time: 5, amount: -500000, description: 'Олена К.', mcc: 4829 }],
    [hist(0), hist(1), row({ row: 80, key: '2026-10-05', b: 700, c: 'Подарунки', e: '✅ факт', bank: ['h9', 'Олена К.', -700, 4829, '', ''] })]));
  assert.strictEqual(p.drafts[0].c, '↔ Переказ (уточніть)');
  assert.ok(/зазвичай: Оренда житла \(2 з 3\), Подарунки \(1\)/.test(p.drafts[0].d), p.drafts[0].d);
  // надходження з тим самим описом: окрема історія
  p = c.planImport_(ctx([{ id: 'm6', time: 6, amount: 500000, description: 'Олена К.', mcc: 4829 }], [hist(0), hist(1), hist(2)]));
  assert.notStrictEqual(p.drafts[0].c, 'Оренда житла');
});

t('import from Mono: the rent plan in the journal becomes the bank operation («✅ факт» at once) and is not added back; the report counts it', () => {
  const env = setup(), c = env.ctx, k = day(env, 1), j = env.ss.getSheetByName('Журнал');
  const D = x => env.Utilities.parseDate(x, 'Europe/Kiev', 'yyyy-MM-dd'), ym = k.slice(5, 7) + '.' + k.slice(0, 4);
  const reg = env.ss.getSheetByName('Регулярні');
  const free = reg.getRange('A6:A60').getValues().findIndex(r => !r[0]);
  const r0 = 6 + free;
  reg.getRange(r0, 1, 1, 5).setValues([['Оренда', 'Оренда житла', 15000, Number(k.slice(8)), 'щомісяця']]);   // план на завтра; банк: сьогодні
  c.regPlansSync_(env.ss);
  const plans = () => c.readJournal_(env.ss).filter(o => o.d.indexOf('[Регулярний] Оренда:') === 0);
  const before = plans();
  assert.ok(before.some(o => o.e === '🔁 план регулярний' && o.key === k), JSON.stringify(before.map(o => [o.key, o.e, o.d])));
  env.state.items = [{ id: 'rent1', time: sec(env, day(env, 0), '09:00'), description: 'Переказ на картку', mcc: 4829, amount: -1490000, balance: 2510000 }];
  c.connectMono();
  const r = c.importBank_(env.ss);
  assert.strictEqual(r.plans, 1); assert.strictEqual(r.transfers, 0);
  assert.ok(/закрито планів 1/.test(c.importSummary_(r)));
  const got = plans().find(o => o.bank[0] === 'rent1');
  assert.ok(got && got.e === '✅ факт' && got.c === 'Оренда житла' && Number(got.b) === 14900, JSON.stringify(got && [got.e, got.c, got.b, got.d]));
  assert.ok(got.d.indexOf('[Регулярний] Оренда: ' + ym + ' · ') === 0);
  c.regPlansSync_(env.ss);
  assert.ok(!plans().some(o => o.e === '🔁 план регулярний' && o.d === '[Регулярний] Оренда: ' + ym), 'план цього місяця не повернувся');
});

t('«🔎 Сирі дані Mono»: all fields, checks of both guesses (salary in the comment, a separate purchase in parts), IBAN and personal codes masked, nothing written', () => {
  const env = setup(), c = env.ctx, k = day(env, -2);
  env.state.items = [
    { id: 'r1', time: sec(env, k, '14:19'), description: 'ТОВАРИСТВО «ТЕСТ»', comment: 'ІВАНЕНКО ІВАН заробітна плата за 11.2026 року, без ПДВ', mcc: 4829, amount: 2142856,
      counterName: 'ТОВАРИСТВО «ТЕСТ»', counterEdrpou: '12345678', counterIban: IBAN },
    { id: 'r2', time: sec(env, k, '15:00'), description: 'Повне погашення Магазин - monomarket', mcc: 4829, amount: -61200 },
    { id: 'r3', time: sec(env, k, '15:01'), description: 'Покупка частинами Магазин', mcc: 5995, amount: -300000 },
    { id: 'r4', time: sec(env, k, '16:00'), description: 'Переказ на картку', mcc: 4829, amount: -100000, counterEdrpou: '1234567890', originalMcc: 6012 },
  ];
  c.connectMono();
  const snap = () => env.ss.getSheets().map(s => s.getName() + ':' + Array.from(s.cells.values()).map(x => String(x.v) + String(x.f)).join('|')).join('#');
  const before = snap();
  const ui = c.SpreadsheetApp.getUi(), p0 = ui.prompt;
  ui.prompt = () => ({ getSelectedButton: () => 'OK', getResponseText: () => '7' });
  c.monoRawNow();
  ui.prompt = p0;
  const d = env.calls.dialogs.pop();
  assert.ok(/Сирі дані Mono/.test(d.t), d.t);
  const h = d.html;
  assert.ok(/за 7 дн\.: операцій <b>4<\/b>/.test(h), h.slice(0, 800));
  assert.ok(/«Заробітна плата»: <b>1<\/b> опер\.; знайдено в: коментар \(comment\) 1/.test(h), 'перше припущення');
  assert.ok(/погашень <b>1<\/b>, інших рядків «частинами» \(можлива сама покупка\) <b>1<\/b>/.test(h), 'друге припущення');
  assert.ok(h.indexOf(IBAN) < 0 && h.indexOf('UA44…4444') >= 0, 'IBAN з прихованою серединою');
  assert.ok(h.indexOf('1234567890') < 0 && h.indexOf('12…90') >= 0 && h.indexOf('12345678') >= 0, 'ІПН людини прихований, ЄДРПОУ ні');
  assert.ok(/4829 \(було 6012\)/.test(h));
  assert.ok(h.indexOf(TOKEN) < 0);
  assert.ok(/Зарплата/.test(h) && /Кредит \/ розстрочка/.test(h), 'що поставить шаблон');
  assert.doesNotThrow(() => new vm.Script(h.split('<script>')[1].split('</script>')[0]));
  assert.strictEqual(snap(), before, 'таблицю не змінено');
});

t('upgrade of a version-12 table to 13: new starter rules go to free rows after yours, «отримувач» in the list; a rule you delete later does not come back', () => {
  const env = setup(), c = env.ctx, sh = env.ss.getSheetByName('Правила');
  const v13 = K(c, 'RULES_V13');
  // таблиця версії 12: нових правил ще немає
  const vals = sh.getRange('A5:G204').getValues().map(r => v13.some(x => String(r[1]) === x[1] && String(r[2]) === x[2]) ? ['', '', '', '', '', '', ''] : r);
  const own = vals.filter(r => r.some(x => x !== '' && x !== null));
  sh.getRange('A5:G204').setValues(own.concat(Array.from({ length: 200 - own.length }, () => ['', '', '', '', '', '', ''])));
  sh.getRange('A' + (5 + own.length) + ':E' + (5 + own.length)).setValues([['так', 'моє правило', 'опис банку', 'усі', 'Подарунки']]);
  env.docProps.deleteProperty('rules_v13');
  env.docProps.setProperty('schema_v', '12');
  assert.strictEqual(c.schemaTick_(env.ss), true);
  assert.strictEqual(env.docProps.getProperty('schema_v'), String(c.schemaLast_()));
  const after = sh.getRange('A5:G204').getValues();
  const at = x => after.findIndex(r => String(r[1]) === x[1] && String(r[2]) === x[2]);
  assert.ok(v13.every(x => at(x) > own.length), 'нові правила після ваших');
  assert.ok(/стартове, \d+\.\d+\.\d+/.test(after[at(v13[0])][6]));
  assert.ok(sh.getRange('C5').getDataValidation().spec.list.indexOf('отримувач') >= 0, '«отримувач» у списку');
  // видалили одне нове правило: наступна перевірка його не повертає
  sh.getRange(5 + at(v13[3]), 1, 1, 7).setValues([['', '', '', '', '', '', '']]);
  env.docProps.setProperty('schema_v', '12');
  c.schemaTick_(env.ss);
  assert.strictEqual(sh.getRange('A5:G204').getValues().filter(r => String(r[1]) === v13[3][1]).length, 0, 'видалене не повернулось');
  // ще раз з нуля: без дублів
  env.docProps.deleteProperty('rules_v13');
  c.rulesUpgrade13_(env.ss);
  v13.filter((x, i) => i !== 3).forEach(x => assert.strictEqual(sh.getRange('A5:G204').getValues().filter(r => String(r[1]) === x[1] && String(r[2]) === x[2]).length, 1, x[1]));
});

t('auto «✅ факт»: a known category closes at once; red transfer, empty category and «⏳ в обробці» stay drafts; when the hold ends, the next import closes it; «ні» in B35 keeps everything as drafts', () => {
  const env = setup(), c = env.ctx, k = day(env, 0), j = () => c.readJournal_(env.ss).filter(o => !o.blank), by = id => j().find(o => o.bank[0] === id);
  assert.strictEqual(env.ss.getSheetByName('Налаштування').getRange('A35').getValue(), K(c, 'AUTO_FACT_LABEL'));
  assert.strictEqual(env.ss.getSheetByName('Налаштування').getRange('B35').getValue(), 'так');
  env.state.items = [
    { id: 'a1', time: sec(env, k, '09:00'), description: 'АТБ', mcc: 5411, amount: -12000, balance: 3988000 },
    { id: 'a2', time: sec(env, k, '09:10'), description: 'Сільпо', mcc: 5411, amount: -30000, balance: 3958000, hold: true },
    { id: 'a3', time: sec(env, k, '09:20'), description: 'Переказ на картку', mcc: 4829, amount: -50000, balance: 3908000 },
    { id: 'a4', time: sec(env, k, '09:30'), description: 'Щось нове', mcc: 7399, amount: -1000, balance: 3907000 },
  ];
  env.state.accounts[0].balance = 3907000;
  c.connectMono();
  const r = c.importBank_(env.ss);
  assert.strictEqual(r.facts, 1);
  assert.strictEqual(by('a1').e, '✅ факт'); assert.strictEqual(by('a2').e, '🏦 чернетка'); assert.ok(/⏳ в обробці/.test(by('a2').d));
  assert.strictEqual(by('a3').e, '🏦 чернетка'); assert.strictEqual(by('a4').e, '🏦 чернетка');
  // «в обробці» завершилось: наступний імпорт ставить факт і прибирає позначку
  env.state.items[1] = Object.assign({}, env.state.items[1], { hold: false });
  const r2 = c.importBank_(env.ss);
  assert.deepStrictEqual([r2.facts, r2.promoted], [0, 1], 'нових фактів немає: фактом стала чернетка, що вже була');
  assert.ok(/нових операцій 0 · чернеток стало «✅ факт» 1/.test(c.importSummary_(r2)), c.importSummary_(r2));
  assert.strictEqual(by('a2').e, '✅ факт'); assert.ok(!/⏳/.test(by('a2').d), by('a2').d);
  assert.strictEqual(by('a3').e, '🏦 чернетка', 'червоний не чіпається');
  // «ні»: усе як раніше, чернетками
  const env2 = setup(), c2 = env2.ctx;
  env2.ss.getSheetByName('Налаштування').getRange('B35').setValue('ні');
  env2.state.items = [{ id: 'b1', time: sec(env2, day(env2, 0), '10:00'), description: 'АТБ', mcc: 5411, amount: -12000, balance: 3988000 }];
  env2.state.accounts[0].balance = 3988000;
  c2.connectMono();
  assert.strictEqual(c2.importBank_(env2.ss).facts, 0);
  assert.strictEqual(c2.readJournal_(env2.ss).find(o => o.bank[0] === 'b1').e, '🏦 чернетка');
});

t('auto «✅ факт» in pure planImport_: between own accounts the other red draft also becomes a fact; a plan taken while «в обробці» stays a draft', () => {
  const env = setup(), c = env.ctx, k = '2026-11-10', types = c.catTypes_(env.ss);
  const row = o => Object.assign({ row: 100, key: k, b: 0, c: '', d: '', e: '', bank: ['', '', '', '', '', ''], acct: '', blank: false }, o);
  const ctx = (items, journal) => ({ items: items, journal: journal, logged: new Set(), rules: c.readRules_(env.ss), dateOf: () => k, timeOf: () => '10.11.2026 10:00',
    acc: { name: 'Mono Чорна *4321', kind: 'основна картка', who: '' }, types: types, autoFact: true });
  let p = c.planImport_(ctx([{ id: 'm1', time: 1, amount: -100000, description: 'Переказ на картку', mcc: 4829 }],
    [row({ row: 50, b: 1000, c: '↔ Переказ (уточніть)', d: 'З картки Mono · надходження', e: '🏦 чернетка', bank: ['pb:1', 'З картки Mono', 1000, 4829, '', ''], acct: 'Приват' })]));
  assert.strictEqual(p.drafts[0].e, '✅ факт');
  assert.strictEqual(JSON.stringify(p.recats), JSON.stringify([{ row: 50, c: 'Переказ між своїми рахунками', e: '✅ факт' }]));
  assert.strictEqual(p.stats.facts, 2);
  const plan = row({ row: 60, key: '2026-11-08', b: 15000, c: 'Оренда житла', d: '[Регулярний] Оренда: 11.2026', e: '🔁 план регулярний' });
  p = c.planImport_(ctx([{ id: 'm2', time: 2, amount: -1500000, description: 'Переказ на картку', mcc: 4829, hold: true }], [plan]));
  assert.strictEqual(p.drafts[0].e, '🏦 чернетка', '«в обробці»: чернетка');
  p = c.planImport_(Object.assign(ctx([{ id: 'm2', time: 2, amount: -1500000, description: 'Переказ на картку', mcc: 4829 }], [plan]), { autoFact: false }));
  assert.strictEqual(p.drafts[0].e, '🏦 чернетка', 'B35 «ні»');
});

t('upgrade of a version-13 table to 14: «одразу «✅ факт»» row added on «Налаштування» (B35 «так»); your «ні» stays', () => {
  const env = setup(), c = env.ctx, set = env.ss.getSheetByName('Налаштування');
  set.getRange('A35:C35').setValues([['', '', '']]);
  assert.strictEqual(c.autoFact_(env.ss), true, 'рядка ще немає: типово так');
  env.docProps.setProperty('schema_v', '13');
  assert.strictEqual(c.schemaTick_(env.ss), true);
  assert.strictEqual(set.getRange('A35').getValue(), K(c, 'AUTO_FACT_LABEL'));
  assert.strictEqual(set.getRange('B35').getValue(), 'так');
  set.getRange('B35').setValue('ні');
  env.docProps.setProperty('schema_v', '13');
  c.schemaTick_(env.ss);
  assert.strictEqual(set.getRange('B35').getValue(), 'ні');
  assert.strictEqual(c.autoFact_(env.ss), false);
});

/* ---------- ↩ повернення за покупку (0.5.3) ---------- */

function refundCtx(env, items, journal, extra) {
  const c = env.ctx;
  return Object.assign({ items: items, journal: journal, logged: new Set(), rules: c.readRules_(env.ss), dateOf: it => it.k, timeOf: () => '27.11.2026 01:24',
    acc: { name: 'Mono Чорна *4321', kind: 'основна картка', who: '' }, types: c.catTypes_(env.ss), autoFact: true }, extra || {});
}
const jr = o => Object.assign({ row: 100, key: '2026-11-21', b: 0, c: '', d: '', e: '✅ факт', bank: ['', '', '', '', '', ''], acct: '', blank: false, l: '' }, o);
const buy = (row, key, amt, cat, extra) => jr(Object.assign({ row: row, key: key, b: amt, c: cat, bank: ['b' + row, 'MEBLIMAX', -amt, 5712, '', ''] }, extra || {}));
const refund = (id, k, amt, o) => Object.assign({ id: id, k: k, time: 1000 + Number(id.replace(/\D/g, '') || 0), amount: Math.round(amt * 100), description: 'Скасування. MEBLIMAX', mcc: 5712 }, o || {});

t('↩ refund «Скасування. МАГАЗИН»: the purchase category with a minus, «✅ факт», a note with the purchase date; partial refunds too; bigger than the purchase, older than 60 days or another account: no purchase, so a rule or a draft without category', () => {
  const env = setup(), c = env.ctx;
  let p = c.planImport_(refundCtx(env, [refund('r1', '2026-11-27', 430)], [buy(50, '2026-11-21', 430, 'Дім і побут')]));
  const d = p.drafts[0];
  assert.strictEqual(JSON.stringify([d.b, d.c, d.e]), JSON.stringify([-430, 'Дім і побут', '✅ факт']));
  assert.ok(/^↩ повернення за покупку 21\.11 · Скасування\. MEBLIMAX$/.test(d.d), d.d);
  assert.strictEqual(p.stats.refunds, 1); assert.strictEqual(p.stats.facts, 1); assert.strictEqual(p.stats.uncategorized, 0); assert.strictEqual(p.stats.transfers, 0);
  assert.ok(/↩ повернення → Дім і побут, мінусом \(за покупку 21\.11\)/.test(p.log[0][8]), p.log[0][8]);
  // частково (200 з 430): та сама покупка
  p = c.planImport_(refundCtx(env, [refund('r2', '2026-11-27', 200)], [buy(50, '2026-11-21', 430, 'Дім і побут')]));
  assert.strictEqual(p.drafts[0].b, -200); assert.strictEqual(p.drafts[0].c, 'Дім і побут');
  // більше за покупку, старше 60 днів, інший рахунок: покупки немає → без правила: чернетка без категорії, мінусом
  const odd = { mcc: 7999 };                                            // MCC без стартового правила
  [[refund('r3', '2026-11-27', 500, odd), buy(50, '2026-11-21', 430, 'Дім і побут')],
   [refund('r4', '2026-11-27', 430, odd), buy(50, '2026-09-27', 430, 'Дім і побут')],
   [refund('r5', '2026-11-27', 430, odd), buy(50, '2026-11-21', 430, 'Дім і побут', { acct: 'Приват' })]].forEach(x => {
    const q = c.planImport_(refundCtx(env, [x[0]], [x[1]]));
    assert.strictEqual(JSON.stringify([q.drafts[0].b, q.drafts[0].c, q.drafts[0].e]), JSON.stringify([-x[0].amount / 100, '', '🏦 чернетка']), x[0].id);
    assert.ok(/^↩ повернення: оберіть категорію покупки/.test(q.drafts[0].d), q.drafts[0].d);
    assert.strictEqual(q.stats.uncategorized, 1); assert.strictEqual(q.stats.refunds, 1);
  });
  // покупки немає, але MCC магазину має стартове правило (меблі → «Дім і побут»): воно
  p = c.planImport_(refundCtx(env, [refund('r9', '2026-11-27', 500)], [buy(50, '2026-11-21', 430, 'Подарунки')]));
  assert.strictEqual(JSON.stringify([p.drafts[0].c, p.drafts[0].e]), JSON.stringify(['Дім і побут', '✅ факт']));
  // покупки немає, але є правило магазину (стартове «АТБ» → Продукти, для списань): воно
  p = c.planImport_(refundCtx(env, [refund('r6', '2026-11-27', 99.9, { description: 'Скасування. АТБ', mcc: 5411 })], []));
  assert.strictEqual(JSON.stringify([p.drafts[0].b, p.drafts[0].c, p.drafts[0].e]), JSON.stringify([-99.9, 'Продукти', '✅ факт']));
  // два повернення по 430 за дві покупки: кожне своїй (новіша спершу)
  p = c.planImport_(refundCtx(env, [refund('r7', '2026-11-27', 430), refund('r8', '2026-11-27', 430)],
    [buy(50, '2026-11-21', 430, 'Дім і побут'), buy(51, '2026-11-10', 430, 'Подарунки')]));
  assert.strictEqual(JSON.stringify(p.drafts.map(x => [x.c, x.d.slice(0, 29)])),
    JSON.stringify([['Дім і побут', '↩ повернення за покупку 21.11'], ['Подарунки', '↩ повернення за покупку 10.11']]));
});

t('↩ refund without the word: same shop and MCC as a purchase → a draft with the purchase category (check it); other MCC or a person-to-person transfer: not a refund; your own −430 row is not duplicated', () => {
  const env = setup(), c = env.ctx;
  let p = c.planImport_(refundCtx(env, [refund('w1', '2026-11-27', 430, { description: 'MEBLIMAX' })], [buy(50, '2026-11-21', 430, 'Дім і побут')]));
  assert.strictEqual(JSON.stringify([p.drafts[0].b, p.drafts[0].c, p.drafts[0].e]), JSON.stringify([-430, 'Дім і побут', '🏦 чернетка']));
  assert.ok(/перевірте: схоже на повернення/.test(p.drafts[0].d), p.drafts[0].d);
  p = c.planImport_(refundCtx(env, [refund('w2', '2026-11-27', 430, { description: 'MEBLIMAX', mcc: 5999 })], [buy(50, '2026-11-21', 430, 'Дім і побут')]));
  assert.strictEqual(p.stats.refunds, 0); assert.ok(p.drafts[0].b > 0, 'інший MCC: звичайне надходження');
  // ваш рядок «−430 Дім і побут» без номера банку: операція банку пристає до нього
  p = c.planImport_(refundCtx(env, [refund('w3', '2026-11-27', 430)], [jr({ row: 90, key: '2026-11-27', b: -430, c: 'Дім і побут', l: 430 })]));
  assert.strictEqual(p.drafts.length, 0); assert.strictEqual(p.marks[0].row, 90);
});

t('↩ «Скасування … в обробці»: for a purchase already settled it is a fact at once with «⏳ в обробці» (0.5.8); for a pending purchase or no purchase it is skipped as before; an older draft becomes a fact; when settled the mark goes and the minus stays', () => {
  const env = setup(), c = env.ctx, held = refund('h1', '2026-11-27', 430, { hold: true });
  let p = c.planImport_(refundCtx(env, [], [buy(50, '2026-11-21', 430, 'Дім і побут')], { pending: [held] }));
  assert.strictEqual(JSON.stringify([p.drafts[0].b, p.drafts[0].c, p.drafts[0].e]), JSON.stringify([-430, 'Дім і побут', '✅ факт']));
  assert.ok(/⏳ в обробці/.test(p.drafts[0].d)); assert.strictEqual(p.stats.skipped, 0); assert.strictEqual(p.stats.facts, 1);
  // покупка ще «в обробці» (банк скасовує неcписану оплату) чи покупки немає: пропуск, рядок у журналі «Банк» один раз
  [[buy(50, '2026-11-25', 430, 'Дім і побут', { e: '🏦 чернетка', d: 'MEBLIMAX · ⏳ в обробці' })], []].forEach(j => {
    const q = c.planImport_(refundCtx(env, [], j, { pending: [held] }));
    assert.strictEqual(q.drafts.length, 0); assert.strictEqual(q.stats.skipped, 1); assert.strictEqual(q.log[0][0], 'skip:h1');
    assert.strictEqual(c.planImport_(refundCtx(env, [], j, { pending: [held], logged: new Set(['skip:h1']) })).log.length, 0);
  });
  // уже в журналі чернеткою «в обробці» (до 0.5.8): не прибирається й стає фактом, позначка «⏳» лишається, поки Mono тримає
  const draft = jr({ row: 60, key: '2026-11-27', b: -430, c: 'Дім і побут', e: '🏦 чернетка', d: '↩ повернення за покупку 21.11 · Скасування. MEBLIMAX · ⏳ в обробці',
    bank: ['h1', 'Скасування. MEBLIMAX', 430, 5712, '', ''] });
  p = c.planImport_(refundCtx(env, [], [buy(50, '2026-11-21', 430, 'Дім і побут'), draft], { pending: [held], coverFrom: '2026-11-25', coverTo: '2026-11-28' }));
  assert.strictEqual(p.vanish.length, 0); assert.strictEqual(p.updates.length, 1);
  assert.strictEqual(p.updates[0].e, '✅ факт'); assert.strictEqual(p.updates[0].d, null, '«⏳» лишається, поки в обробці');
  // факт «в обробці» проведено: позначка зникає
  const fact = Object.assign({}, draft, { e: '✅ факт' });
  p = c.planImport_(refundCtx(env, [refund('h1', '2026-11-27', 430)], [buy(50, '2026-11-21', 430, 'Дім і побут'), fact]));
  assert.strictEqual(p.updates.length, 1); assert.strictEqual(p.updates[0].e, null); assert.ok(!/⏳/.test(p.updates[0].d), p.updates[0].d);
  // проведено: «✅ факт», сума лишається −430
  p = c.planImport_(refundCtx(env, [refund('h1', '2026-11-27', 430)], [buy(50, '2026-11-21', 430, 'Дім і побут'), draft]));
  assert.strictEqual(p.updates.length, 1); assert.strictEqual(p.updates[0].b, null, 'мінус не перетворюється на плюс'); assert.strictEqual(p.updates[0].e, '✅ факт');
  assert.ok(!/⏳/.test(p.updates[0].d)); assert.strictEqual(p.stats.changed, 0);
});

t('↩ refund through the Mono import: purchase, then «Скасування. …» in processing, then settled; the journal has −430 in the purchase category; report and Telegram text count refunds; the raw window marks it', () => {
  const env = setup(), c = env.ctx, k0 = day(env, -3), k1 = day(env, 0);
  env.state.items = [{ id: 'p1', time: sec(env, k0, '15:26'), description: 'MEBLIMAX', mcc: 5712, amount: -43000, balance: 3957000 }];
  c.connectMono();
  c.importBank_(env.ss);
  const row = id => c.readJournal_(env.ss).find(o => o.bank[0] === id);
  env.ss.getSheetByName('Журнал').getRange(row('p1').row, 3).setValue('Дім і побут');        // ви поставили категорію покупці
  env.state.items.push({ id: 'r1', time: sec(env, k1, '01:24'), description: 'Скасування. MEBLIMAX', mcc: 5712, amount: 43000, hold: true, balance: 3957000 });
  let r = c.importBank_(env.ss);
  assert.strictEqual(JSON.stringify([row('r1').b, row('r1').c, row('r1').e]), JSON.stringify([-430, 'Дім і побут', '✅ факт']));
  assert.ok(/⏳ в обробці/.test(row('r1').d));
  assert.strictEqual(r.refunds, 1); assert.strictEqual(r.skipped, 0);
  assert.ok(c.importReport_(r).some(l => /Повернень за покупки: <b>1<\/b>/.test(l)));
  env.state.items[1].hold = false;
  r = c.importBank_(env.ss);
  assert.strictEqual(JSON.stringify([row('r1').b, row('r1').c, row('r1').e]), JSON.stringify([-430, 'Дім і побут', '✅ факт']));
  assert.strictEqual(c.readJournal_(env.ss).filter(o => o.bank[0] === 'r1').length, 1);
  assert.ok(/↩ Повернень за покупки: 1/.test(c.importText_(env.ss, Object.assign(c.emptyReport_(), { refunds: 1, accounts: [] }), { at: '12:45', attempt: 0 })));
  const raw = c.rawRows_([env.state.items[1]], c.readRules_(env.ss), { name: 'x', kind: 'основна картка' }, () => '', {});
  assert.ok(/↩ повернення/.test(raw.rows[0].cat), raw.rows[0].cat);
});

t('↩ formulas: «Списання» (T) counts a minus in expenses as money back to «мої»; upgrade of a version-15 table to 16 rewrites only T and the hint', () => {
  const env = setup(), c = env.ctx, T = K(c, 'journalFormulas_()').T;
  assert.ok(T.indexOf('IF(OR(N(AH{r})<0,AND(N(O{r})<0,N(AH{r})>0)),O{r},0)') >= 0, T);
  const j = env.ss.getSheetByName('Журнал'), old = '=IF(OR(Q5="",N(Q5)<1,AG5="рахунок ФОП"),0,IF(N(AH5)<0,O5,0))';
  j.getRange('T5').setFormula(old); j.getRange('T3004').setFormula(old.replace(/5/g, '3004'));
  const s0 = j.getRange('S5').getFormula();
  j.getRange('A3').setNote('Пишіть у рядки нижче жовтої лінії: дата, сума (завжди додатна), категорія зі списку, статус.');
  env.docProps.setProperty('schema_v', '15');
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 16).done(env.ss), false);
  assert.strictEqual(c.schemaTick_(env.ss), true);
  assert.strictEqual(env.docProps.getProperty('schema_v'), String(c.schemaLast_()));
  assert.strictEqual(j.getRange('T5').getFormula(), T.split('{r}').join('5'));
  assert.strictEqual(j.getRange('S5').getFormula(), s0, 'інші колонки не чіпали');
  assert.ok(/з мінусом, у категорії покупки/.test(j.getRange('A3').getNotes()[0][0]), j.getRange('A3').getNotes()[0][0]);
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 16).done(env.ss), true);
});

t('version 21 rules: a shop name beats MCC; Prom.ua only when MCC gives nothing («запасне»); monomarket, Нова Пошта, ATM, own cards; income from a company is salary, on a ФОП account ФОП income; comments ignore «запасне»', () => {
  const env = setup(), c = env.ctx, rules = c.readRules_(env.ss), FOP = K(c, 'K_FOP');
  const want = [
    ['KinoteatrTest', -15000, 5411, 'Розваги'], ['Kinoteatru Test', -8500, 5812, 'Розваги'], ['EPS*CINEMA TEST', -20000, 7832, 'Розваги'],
    ['Prom.ua', -12500, 5399, 'Дім і побут'], ['Prom.ua', -7300, 5964, 'Prom.ua'], ['prom.ua', -7300, 0, 'Prom.ua'],
    ['monomarket', -50000, 5311, 'monomarket'], ['Повне погашення Магазин - monomarket', -61200, 4829, 'Кредит / розстрочка'],
    ['NovaPay', -11500, 4215, 'Нова Пошта'], ['Нова пошта', -6400, 0, 'Нова Пошта'],
    ['Банкомат DN00TEST', -50000, 6011, 'Вивід готівки'], ['ATM TEST BANK', -50000, 6011, 'Вивід готівки'], ['Atmosfera cafe', -50000, 5812, 'Кафе й ресторани'],
    ['З Білої картки', 500000, 4829, 'Переказ між своїми рахунками'], ['На чорну картку', -100000, 4829, 'Переказ між своїми рахунками'],
    ['ТОВАРИСТВО З ОБМЕЖЕНОЮ ВІДПОВІДАЛЬНІСТЮ "ТЕСТ"', 2600000, 4829, 'Зарплата'], ['ТОВ "ТЕСТ"', 1000000, 4829, 'Зарплата'],
    ['ТОВАРИСТВО З ОБМЕЖЕНОЮ ВІДПОВІДАЛЬНІСТЮ "ТЕСТ"', -100000, 4829, '↔ Переказ (уточніть)'], ['Від: Іван І.', 120000, 4829, '↔ Переказ (уточніть)'],
  ];
  want.forEach(w => assert.strictEqual(cat(c, rules, { description: w[0], amount: w[1], mcc: w[2] }), w[3], w[0] + ' ' + w[2]));
  const fop = (it, amt) => c.categorize_(Object.assign({ id: 'x', mcc: 4829, comment: '' }, it), amt, rules, { name: 'ФОП', kind: FOP }).cat;
  assert.strictEqual(fop({ description: 'ТОВ "ТЕСТ"' }, 10000), 'Дохід ФОП', 'рахунок ФОП раніше за запасне правило');
  assert.strictEqual(fop({ description: 'Переказ на картку' }, -100), 'Переказ між своїми рахунками');
  assert.strictEqual(c.matchRule_(rules, { comment: 'тов "тест"' }, 0, true), null, 'запасні правила лише для банку');
  assert.strictEqual(c.matchRule_(rules, { comment: 'зарплата' }, 0, true).category, 'Зарплата');
  // ваше «так» замість «запасне»: Prom.ua виграє й у MCC
  const sh = env.ss.getSheetByName('Правила'), v = sh.getRange('A5:B204').getValues(), i = v.findIndex(r => /^prom\.ua/.test(r[1]));
  assert.strictEqual(v[i][0], 'запасне');
  sh.getRange(5 + i, 1).setValue('так');
  assert.strictEqual(cat(c, c.readRules_(env.ss), { description: 'Prom.ua', amount: -12500, mcc: 5399 }), 'Prom.ua');
});

t('version 21 through the Mono import: Prom.ua, monomarket, Нова Пошта, ATM, own card that is not connected (since 0.5.26: money to «мої») and company salary come as «✅ факт»; a person-to-person transfer stays a red draft', () => {
  const env = setup(), c = env.ctx, k = day(env, -1);
  const it = (id, desc, mcc, amount, hhmm) => ({ id: id, time: sec(env, k, hhmm), description: desc, mcc: mcc, amount: amount, balance: 4000000 });
  env.state.items = [it('a1', 'Prom.ua', 5964, -12500, '09:00'), it('a2', 'monomarket', 5311, -50000, '09:10'), it('a3', 'NovaPay', 4215, -11500, '09:20'),
    it('a4', 'Банкомат DN00TEST', 6011, -50000, '09:30'), it('a5', 'З Білої картки', 4829, 300000, '09:40'),
    it('a6', 'ТОВАРИСТВО З ОБМЕЖЕНОЮ ВІДПОВІДАЛЬНІСТЮ "ТЕСТ"', 4829, 2600000, '09:50'), it('a7', 'Від: Іван І.', 4829, 120000, '10:00')];
  c.connectMono();
  c.importBank_(env.ss);
  const got = c.readJournal_(env.ss).filter(o => o.bank && o.bank[0]).reduce((m, o) => { m[o.bank[0]] = o.c + ' · ' + o.e; return m; }, {});
  assert.deepStrictEqual(got, { a1: 'Prom.ua · ✅ факт', a2: 'monomarket · ✅ факт', a3: 'Нова Пошта · ✅ факт', a4: 'Вивід готівки · ✅ факт',
    a5: 'Переказ з власного рахунку · ✅ факт', a6: 'Зарплата · ✅ факт', a7: '↔ Переказ (уточніть) · 🏦 чернетка' });
});

t('upgrade of a version-20 table to 21: new categories and rules in free rows, «запасне» in the list; old drafts (ATM, company salary as a red transfer, Prom.ua) get a category and «✅ факт»; refund drafts and person transfers stay', () => {
  const env = setup(), c = env.ctx, rs = env.ss.getSheetByName('Правила'), ds = env.ss.getSheetByName('Довідник');
  const NEW = ['Prom.ua', 'monomarket', 'Нова Пошта', 'Вивід готівки'];
  const rv = rs.getRange('A5:G204').getValues();
  rv.forEach((r, i) => { if (NEW.indexOf(r[4]) >= 0 || /білої картки|обмеженою/.test(r[1])) rs.getRange(5 + i, 1, 1, 7).setValues([['', '', '', '', '', '', '']]); });
  ds.getRange('A5:A84').getValues().forEach((r, i) => { if (NEW.indexOf(r[0]) >= 0) ds.getRange(5 + i, 1, 1, 3).setValues([['', '', '']]); });
  rs.getRange('A5:A204').setDataValidation(c.SpreadsheetApp.newDataValidation().requireValueInList(['так', 'ні', '✨ нове, підтвердіть']).setAllowInvalid(false).build());
  const k = day(env, -1), it = (id, desc, mcc, amount, hhmm) => ({ id: id, time: sec(env, k, hhmm), description: desc, mcc: mcc, amount: amount, balance: 4000000 });
  env.state.items = [it('o1', 'Банкомат DN00TEST', 6011, -50000, '09:00'), it('o2', 'ТОВАРИСТВО З ОБМЕЖЕНОЮ ВІДПОВІДАЛЬНІСТЮ "ТЕСТ"', 4829, 2600000, '09:10'),
    it('o3', 'Prom.ua', 5399, -12500, '09:20'), it('o4', 'Від: Іван І.', 4829, 120000, '09:30'), it('o5', 'Prom.ua', 5964, -7300, '09:40')];
  c.connectMono();
  c.importBank_(env.ss);
  const rows = () => c.readJournal_(env.ss).filter(o => o.bank && o.bank[0]).reduce((m, o) => { m[o.bank[0]] = o.c + ' · ' + o.e; return m; }, {});
  const before = rows();
  assert.strictEqual(before.o1, ' · 🏦 чернетка'); assert.strictEqual(before.o2, '↔ Переказ (уточніть) · 🏦 чернетка');
  assert.strictEqual(before.o3, 'Дім і побут · ✅ факт'); assert.strictEqual(before.o5, ' · 🏦 чернетка');
  env.docProps.setProperty('schema_v', '20'); env.docProps.deleteProperty('shops_v21');
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 21).done(env.ss), false);
  assert.strictEqual(c.schemaTick_(env.ss), true);
  assert.strictEqual(env.docProps.getProperty('schema_v'), String(c.schemaLast_()));
  const after = rows();
  assert.strictEqual(after.o1, 'Вивід готівки · ✅ факт'); assert.strictEqual(after.o2, 'Зарплата · ✅ факт');
  assert.strictEqual(after.o3, 'Дім і побут · ✅ факт', 'факт з категорією не чіпаємо'); assert.strictEqual(after.o4, '↔ Переказ (уточніть) · 🏦 чернетка');
  assert.strictEqual(after.o5, 'Prom.ua · ✅ факт');
  const names = ds.getRange('A5:A84').getValues().map(r => r[0]);
  NEW.forEach(n => assert.ok(names.indexOf(n) >= 0, n));
  const rules = c.readRules_(env.ss);
  assert.ok(rules.some(r => r.category === 'Вивід готівки' && r.where === 'MCC' && r.text === '6010, 6011'));
  assert.ok(rules.some(r => r.category === 'Зарплата' && r.active === 'запасне'));
  assert.ok(rs.getRange('A5').getDataValidation().getCriteriaValues()[0].indexOf('запасне') >= 0);
  // ще раз: нічого не дублюється
  const n0 = c.readRules_(env.ss).length;
  c.rulesUpgrade21_(env.ss);
  assert.strictEqual(c.readRules_(env.ss).length, n0);
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 21).done(env.ss), true);
});

t('податки ФОП за кодом бюджету в описі (0.5.10): єдиний податок, військовий збір, ЄСВ; код усередині довшого числа чи в надходженні: ні; рахунок ФОП теж', () => {
  const env = setup(), c = env.ctx, rules = c.readRules_(env.ss), FOP = K(c, 'K_FOP');
  const want = [
    ['ГУК у Тест.обл/Тестова сіл/18050400', -150000, 'Єдиний податок'], ['ГУК у Тест. обл./11011700', -90000, 'Військовий збір'],
    ['ГУ ДПС у Тест. обл./71040000', -190000, 'ЄСВ'], ['ГУК у Тест. обл./1805040012', -150000, '↔ Переказ (уточніть)'],
    ['ГУК у Тест. обл./18050400', 150000, '↔ Переказ (уточніть)'],
  ];
  want.forEach(w => assert.strictEqual(cat(c, rules, { description: w[0], amount: w[1], mcc: 4829 }), w[2], w[0] + ' ' + w[1]));
  assert.strictEqual(cat(c, rules, { description: 'Сплата', comment: '*;101;1234567890;18050400;єдиний податок', amount: -100, mcc: 4829 }), 'Єдиний податок', 'код у коментарі');
  assert.strictEqual(c.categorize_({ id: 'x', mcc: 4829, comment: '', description: 'ГУК у Тест. обл./11011700' }, -900, rules, { name: 'ФОП', kind: FOP }).cat, 'Військовий збір');
  assert.strictEqual(c.codeIn_('a/18050400', '18050400'), true); assert.strictEqual(c.codeIn_('118050400', '18050400'), false);
});

t('оновлення таблиці версії 22 до 23: правила кодів у вільні рядки один раз; старі червоні «ГУК …» отримують податок і «✅ факт»', () => {
  const env = setup(), c = env.ctx, rs = env.ss.getSheetByName('Правила');
  rs.getRange('A5:G204').getValues().forEach((r, i) => { if (/^(18050400|11011700|71040000)$/.test(String(r[1]))) rs.getRange(5 + i, 1, 1, 7).setValues([['', '', '', '', '', '', '']]); });
  const k = day(env, -1), it = (id, desc, amount, hhmm) => ({ id: id, time: sec(env, k, hhmm), description: desc, mcc: 4829, amount: amount, balance: 4000000 });
  env.state.items = [it('t1', 'ГУК у Тест.обл/Тестова сіл/18050400', -150000, '09:00'), it('t2', 'ГУК у Тест. обл./11011700', -90000, '09:10')];
  c.connectMono();
  c.importBank_(env.ss);
  const got = () => c.readJournal_(env.ss).filter(o => o.bank && o.bank[0]).map(o => o.bank[0] + ' ' + o.c + ' · ' + o.e).sort();
  assert.deepStrictEqual(got(), ['t1 ↔ Переказ (уточніть) · 🏦 чернетка', 't2 ↔ Переказ (уточніть) · 🏦 чернетка']);
  env.docProps.setProperty('schema_v', '22'); env.docProps.deleteProperty('tax_v23');
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 23).done(env.ss), false);
  assert.strictEqual(c.schemaTick_(env.ss), true);
  assert.strictEqual(env.docProps.getProperty('schema_v'), String(c.schemaLast_()));
  assert.deepStrictEqual(got(), ['t1 Єдиний податок · ✅ факт', 't2 Військовий збір · ✅ факт']);
  const n0 = c.readRules_(env.ss).length;
  assert.strictEqual(c.rulesUpgrade23_(env.ss).length, 0); assert.strictEqual(c.readRules_(env.ss).length, n0, 'без дублів');
  assert.ok(c.readRules_(env.ss).some(r => r.text === '71040000' && r.category === 'ЄСВ'));
});

t('«На картці» з чернетками з банку (0.5.10): AH бере суму банку для чернетки з номером операції; «Перевірка» не додає чернетки вдруге; крок 24 на старій таблиці', () => {
  const env = setup(), c = env.ctx, j = env.ss.getSheetByName('Журнал'), chk = env.ss.getSheetByName('Перевірка');
  const f = j.getRange('AH5').getFormula();
  assert.ok(/^=IF\(B5="","",IF\(AND\(M5=2,Y5<>""\),N\(AA5\),IF\(I5="",""/.test(f), f);
  const row = chk.getRange('A5:A40').getValues().findIndex(r => /Розбіжність з банком/.test(r[0]));
  assert.ok(row >= 0 && !/AA\$5/.test(chk.getRange(5 + row, 2).getFormula()), chk.getRange(5 + row, 2).getFormula());
  // стара таблиця: стара формула AH, «Перевірка» з окремим SUMIFS чернеток, кольорів «Регулярних» немає
  j.getRange('AH5').setFormula('=IF(OR(B5="",I5=""),"",0)'); j.getRange('AH3004').setFormula('=IF(OR(B3004="",I3004=""),"",0)');
  const reg = env.ss.getSheetByName('Регулярні');
  reg.getRange('A5:J5').setBackgrounds([new Array(10).fill('')]);
  env.docProps.setProperty('schema_v', '23');
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 24).done(env.ss), false);
  assert.strictEqual(c.schemaTick_(env.ss), true);
  assert.strictEqual(j.getRange('AH5').getFormula(), f);
  assert.ok(/N\(AA3004\)/.test(j.getRange('AH3004').getFormula()));
  assert.strictEqual(reg.getRange('A5').getBackgrounds()[0][0], '#f8f9fa', 'стиль «Регулярних» знову');
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 24).done(env.ss), true);
});

t('формули журналу, стерті разом з рядками (0.5.11): раз на день і кроком 26 пишуться знову, дані не змінюються; «з ліміту» помітно; «Перевірка» рахує рядки без формул', () => {
  const env = setup(), c = env.ctx, j = env.ss.getSheetByName('Журнал');
  j.getRange('A20:E20').setValues([[new Date(), 270, 'Розваги', 'кіно', '✅ факт']]);
  const want = j.getRange('I20').getFormula(), wantT = j.getRange('T3004').getFormula();
  j.getRange(20, 9, 30, 26).setValues(new Array(30).fill(0).map(() => new Array(26).fill('')));    // I…AH стерто «після попередження»
  assert.strictEqual(j.getRange('I20').getFormula(), '');
  const chk = env.ss.getSheetByName('Перевірка'), i = chk.getRange('A5:A40').getValues().findIndex(r => /без формул/.test(r[0]));
  assert.ok(i >= 0 && /COUNTIFS\(.*\$C\$5:\$C\$3004,"<>",.*\$I\$5:\$I\$3004,""\)/.test(chk.getRange(5 + i, 2).getFormula()), chk.getRange(5 + i, 2).getFormula());
  const cols = c.journalFormulasFix_(env.ss);
  assert.ok(cols.indexOf('I') >= 0 && cols.indexOf('AH') >= 0 && cols.indexOf('W') >= 0, cols.join());
  assert.strictEqual(j.getRange('I20').getFormula(), want); assert.strictEqual(j.getRange('T3004').getFormula(), wantT);
  assert.strictEqual(j.getRange('C20').getValue(), 'Розваги', 'дані не чіпали');
  assert.strictEqual(c.journalFormulasFix_(env.ss).length, 0, 'усе на місці: нічого не пише');
  assert.strictEqual(c.journalFixIfDue_(env.ss).length, 0); assert.strictEqual(c.journalFixIfDue_(env.ss), null, 'удруге за день: ні');
  // з ліміту: сума й категорія помаранчеві, «Причина» яскраво; «мої» нижче нуля червоні
  const cf = j.cf.map(x => [x.spec.formula, x.spec.ranges.map(g => g.getA1Notation()).join()]);
  assert.ok(cf.some(x => x[0] === '=N($W5)>0' && x[1] === 'B5:C3004'), JSON.stringify(cf));
  assert.ok(cf.some(x => x[0] === '=($W5>0)*($H5="")' && x[1] === 'H5:H3004'));
  assert.ok(cf.some(x => x[0] === '=($J5<>"")*(N($J5)<0)' && x[1] === 'J5:J3004'));
  // крок 26 на старій таблиці
  j.getRange(20, 9, 1, 26).setValues([new Array(26).fill('')]);
  env.docProps.setProperty('schema_v', '25'); env.docProps.deleteProperty('jfix_v26');
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 26).done(env.ss), false);
  assert.strictEqual(c.schemaTick_(env.ss), true);
  assert.strictEqual(j.getRange('I20').getFormula(), want);
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 26).done(env.ss), true);
});

t('комісія за переказ з ліміту за видом картки Mono (0.5.11): Platinum 3,5 %, інші 4 %; ваша ставка лишається; крок 27', () => {
  const c0 = setup().ctx;
  assert.strictEqual(c0.monoRate_('platinum'), 0.035); ['black', 'white', 'iron', ''].forEach(t => assert.strictEqual(c0.monoRate_(t), 0.04, t));
  // чорна: після підключення 4 %
  const env = setup(), c = env.ctx, set = env.ss.getSheetByName('Налаштування');
  assert.strictEqual(set.getRange('B10').getValue(), 0.035, 'шаблон');
  c.connectMono();
  assert.strictEqual(set.getRange('B10').getValue(), 0.04);
  assert.strictEqual(c.rateAuto_(env.ss), null, 'удруге нічого');
  // ви змінили: лишається
  set.getRange('B10').setValue(0.03);
  assert.strictEqual(c.rateAuto_(env.ss), null); assert.strictEqual(set.getRange('B10').getValue(), 0.03);
  // Platinum: 3,5 % лишається, позначка ставиться; потім картку змінили на чорну: 4 % при імпорті, рядок у звіті
  const p = setup(); p.state.accounts[0].type = 'platinum';
  p.ctx.connectMono();
  const ps = p.ss.getSheetByName('Налаштування');
  assert.strictEqual(ps.getRange('B10').getValue(), 0.035); assert.strictEqual(p.docProps.getProperty('rate_auto'), '0.035');
  const accs = JSON.parse(p.userProps.getProperty('mono_accs')); accs[0].type = 'black'; p.userProps.setProperty('mono_accs', JSON.stringify(accs));
  const r = p.ctx.importBank_(p.ss);
  assert.strictEqual(ps.getRange('B10').getValue(), 0.04);
  assert.ok(p.ctx.importReport_(r).some(l => /Комісія за переказ з ліміту за видом картки: <b>4 %<\/b>/.test(l)));
  // крок 27 на старій таблиці: підпис A10 новий, ставка за карткою
  const o = setup(), os = o.ss.getSheetByName('Налаштування');
  o.ctx.connectMono();
  os.getRange('A10:B10').setValues([['Комісія за переказ з кредитного ліміту (грейс; 0,035 = 3,5 %)', 0.035]]);
  o.docProps.deleteProperty('rate_auto'); o.docProps.deleteProperty('rate_v27'); o.docProps.setProperty('schema_v', '26');
  assert.strictEqual(K(o.ctx, 'STEPS').find(x => x.v === 27).done(o.ss), false);
  assert.strictEqual(o.ctx.schemaTick_(o.ss), true);
  assert.ok(/Platinum 3,5 %, інші 4 %/.test(os.getRange('A10').getValue())); assert.strictEqual(os.getRange('B10').getValue(), 0.04);
  assert.strictEqual(K(o.ctx, 'STEPS').find(x => x.v === 27).done(o.ss), true);
});

t('бюджетний місяць (0.5.12, від зарплати до зарплати з версії 31): витрати після зарплати місяця йдуть у наступний (MINIFS дати першої; D5: на 5 днів раніше й від суми); «до старту» в J; «Дні» так само; крок 28', () => {
  const env = setup(), c = env.ctx, j = env.ss.getSheetByName('Журнал'), d = env.ss.getSheetByName('Дні');
  const q = j.getRange('Q5').getFormula(), jj = j.getRange('J5').getFormula();
  const sw = 'MINIFS(\'Журнал\'!$A$5:$A$3004,\'Журнал\'!$R$5:$R$3004,"надходження",\'Журнал\'!$A$5:$A$3004,">="&MAX(DATE(YEAR(A5),MONTH(A5),1),DATE(YEAR(A5),MONTH(A5),' +
    'MIN(N(\'Налаштування\'!$B$5),DAY(EOMONTH(A5,0))))-IF(N(\'Налаштування\'!$D$5)>0,5,0)),\'Журнал\'!$A$5:$A$3004,"<="&EOMONTH(A5,0),\'Журнал\'!$B$5:$B$3004,">="&N(\'Налаштування\'!$D$5))';
  assert.ok(q.indexOf('IF(OR(R5="надходження",R5="відкладення"),IF(OR(DAY(A5)>=MIN(N(\'Налаштування\'!$B$5),DAY(EOMONTH(A5,0))),AND(' + sw + '>0,A5>=' + sw + ')),EDATE') >= 0, q);
  assert.ok(q.indexOf(',IF(AND(' + sw + '>0,A5>=' + sw + '),EDATE(DATE(YEAR(A5),MONTH(A5),1),1),DATE(YEAR(A5),MONTH(A5),1))))') > 0, q);
  assert.ok(/"до старту"/.test(jj) && /IF\(U5<>"",U5,/.test(jj), jj);
  assert.ok(j.cf.some(x => x.spec.formula === '=$J5="до старту"'));
  const di = d.getRange('I7').getFormula();
  assert.ok(/IF\(AND\(MINIFS\('Журнал'!\$A\$5:\$A\$3004,'Журнал'!\$R\$5:\$R\$3004,"надходження".*>0,\$A7>=MINIFS\(/.test(di), di);
  assert.ok(/Бюджетний місяць: від зарплати до зарплати/.test(env.ss.getSheetByName('Налаштування').getRange('A5').getValue()));
  // стара таблиця: старі Q, J, «Дні», підпис
  j.getRange('Q5').setFormula('=1'); j.getRange('J3004').setFormula('=1');
  env.ss.getSheetByName('Налаштування').getRange('A5').setValue('Дохід з цього числа йде в бюджет наступного місяця');
  env.docProps.setProperty('schema_v', '27');
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 28).done(env.ss), false);
  assert.strictEqual(c.schemaTick_(env.ss), true);
  assert.strictEqual(j.getRange('Q5').getFormula(), q); assert.ok(/"до старту"/.test(j.getRange('J3004').getFormula()));
  assert.ok(/Бюджетний місяць/.test(env.ss.getSheetByName('Налаштування').getRange('A5').getValue()));
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 28).done(env.ss), true);
});

t('прогноз для планів (0.5.13): J для планів, K статус (⛔ ⚠ ▲), AI зміна «моїх»; кольори раніше за синій «план»; що перенести; Telegram і знімок; крок 29', () => {
  const env = setup(), c = env.ctx, j = env.ss.getSheetByName('Журнал');
  const fj = j.getRange('J5').getFormula(), fk = j.getRange('K5').getFormula(), fai = j.getRange('AI5').getFormula();
  // з версії 34 «мої» в періоді від зарплати (AJ); розрив і ⚠ рахують «Дні» (P), журнал бере їх на останньому плані дня
  assert.ok(/IF\(M5=1,IF\(AJ5="","",SUMIFS\(\$S\$5:\$S\$3004,\$AJ\$5:\$AJ\$3004,AJ5\)-SUMIFS\(\$T\$5:\$T\$3004/.test(fj) && /SUMIFS\(\$AI\$5:\$AI5,\$AJ\$5:\$AJ5,AJ5,\$A\$5:\$A5,A5\)/.test(fj), fj);
  assert.ok(/INDEX\('Дні'!\$P\$6:\$P\$98,MATCH\(A5,'Дні'!\$A\$6:\$A\$98,0\)\)/.test(fk) && /"▲ «мої» скінчились:"/.test(fk) && /IF\('Налаштування'!\$B\$7="дебетова"," понад «мої»"," з ліміту"\)/.test(fk), fk);
  assert.ok(/R5<>"відкладення"/.test(fk), 'відкладення без позначок');
  assert.ok(/^=IF\(N\(M5\)<>1,0,IF\(R5="надходження",N5,IF\(R5="відкладення",-N5,IF\(OR\(I5="",OR\(I5="Надходження",I5="Корекція \+",I5="Резерв"\),AG5="рахунок ФОП"\),0,-N5\)\)\)\)$/.test(fai), fai);
  const cf = j.cf.map(x => x.spec.formula);
  assert.ok(cf.indexOf('=LEFT($K5)="⛔"') >= 0 && cf.indexOf('=LEFT($K5)="⛔"') < cf.indexOf('=$M5=1'), 'розрив видно попри синій план');
  assert.ok(j.hidden.some(h => h[0] <= 35 && h[0] + h[1] - 1 >= 35), 'AI сховано');
  // що перенести: найбільші плани витрат до найнижчої точки, без боргів і податків; після найближчого надходження
  const P = (key, b, cat, extra) => Object.assign({ m: 1, key: key, b: b, c: cat, i: 'Витрати', r: '', ai: -b, d: '', row: 0 }, extra || {});
  const rows = [P('2026-12-01', 30000, 'Зарплата', { i: 'Надходження', r: 'надходження', ai: 30000, j: 30000 }), P('2026-12-05', 9400, 'Продукти', { j: 20600 }),
    P('2026-12-05', 2600, 'Розваги', { d: '[Регулярний] розваги: 12.2026', j: 18000 }), P('2026-12-10', 6100, 'Комунальні', { j: -900 }),
    P('2026-12-20', 7300, 'Кредит / розстрочка', { i: 'Борги', j: -8900 }), P('2026-12-15', 30000, 'Зарплата', { i: 'Надходження', r: 'надходження', ai: 30000, j: 28400 }),
    P('2026-12-12', 700, 'Підписки', { j: -1600 })];
  const g = c.gapMoves_(rows, '2026-12-01', '2026-12-12', 9000);
  assert.strictEqual(JSON.stringify(g.moves.map(o => o.b)), JSON.stringify([9400]), 'найбільший план вистачає');
  assert.strictEqual(g.next.key, '2026-12-15');
  const g2 = c.gapMoves_(rows, '2026-12-01', '2026-12-12', 30000);
  assert.strictEqual(JSON.stringify(g2.moves.map(o => o.b)), JSON.stringify([9400, 6100, 2600, 700]), 'без розстрочок і надходжень');
  const tip = c.gapTip_(g2, 30000, true);
  assert.ok(/перенесіть на після 15\.12 \(надходження 30 000 ₴\)/.test(tip) && /«розваги» 2 600 ₴/.test(tip) && /Цього замало/.test(tip) && /радник Gemini/.test(tip), tip);
  assert.ok(/Переносити нічого/.test(c.gapTip_({ moves: [], sum: 0, next: null }, 5000, false)));
  const al = c.planLimitAlert_(rows, '2026-12-01', true);
  assert.ok(/За планом «мої» закінчаться<\/b> через 9 дн\., 10\.12 \(«Комунальні» 6 100 ₴\): до 15\.12 \(надходження 30 000 ₴\) з ліміту до 1 600 ₴/.test(al), al);
  assert.strictEqual(c.planLimitAlert_(rows.filter(o => Number(o.j) >= 0), '2026-12-01', true), null);
  // знімок для радника: розділ з тим самим
  const D = l => ({ 'Найнижча точка за планом': -103000, 'Дата найнижчої точки': new Date(Date.UTC(2026, 11, 12, 10)), 'Кредитний ліміт': 100000, 'Межа «близько до ліміту»': 5000 })[l];
  const snap = c.gapSnapshot_(rows, '2026-12-01', l => (D(l) === undefined ? null : D(l)), true, 'Europe/Kiev').join('\n');
  assert.ok(/## Касовий розрив і «з ліміту» за планом/.test(snap) && /картка з лімітом [−-]3 000 грн \(касовий розрив\)/.test(snap) && /«Продукти» 9 400 грн/.test(snap), snap);
  // крок 29 на старій таблиці
  j.getRange('K5').setFormula(''); j.getRange('AI3004').setFormula('');
  env.docProps.setProperty('schema_v', '28');
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 29).done(env.ss), false);
  assert.strictEqual(c.schemaTick_(env.ss), true);
  assert.strictEqual(j.getRange('K5').getFormula(), fk); assert.ok(j.getRange('AI3004').getFormula());
  assert.strictEqual(j.getRange('K4').getValue(), 'Прогноз (для планів)'); assert.strictEqual(j.getRange('AI4').getValue(), 'План: зміна «моїх» (службовий)');
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 29).done(env.ss), true);
});

t('чернетки з банку в «моїх» (версія 33): S і T рахують чернетку сумою банку (без категорії й «↔ переказ» теж), J показує «мої» після неї; комісія банку: витрата; крок 33 лише S, T, J і «Довідник»', () => {
  const env = setup(), c = env.ctx, j = env.ss.getSheetByName('Журнал'), d = env.ss.getSheetByName('Довідник');
  const fee = () => d.getRange('A5:C84').getValues().find(x => x[0] === 'Комісії й відсотки банку');
  assert.strictEqual(JSON.stringify(fee().slice(1)), JSON.stringify(['Витрати', '📦 Інше']), 'комісія: витрата, не борг');
  const S = j.getRange('S5').getFormula(), T = j.getRange('T5').getFormula(), J = j.getRange('J5').getFormula();
  assert.ok(S.indexOf('IF(AND(M5=2,Y5<>""),IF(OR(R5="надходження",R5="відкладення",AND(OR(C5="",C5="↔ Переказ (уточніть)"),N(AA5)>0)),N(AA5),0)') >= 0, S);
  assert.ok(T.indexOf('IF(AND(M5=2,Y5<>""),IF(AND(R5<>"відкладення",OR(OR(C5="",C5="↔ Переказ (уточніть)"),OR(I5="Витрати"') >= 0 && T.indexOf('-N(AA5),0)') > 0, T);
  assert.ok(T.indexOf('IF(OR(N(AH5)<0,AND(N(O5)<0,N(AH5)>0)),O5,0)') > 0, 'факти й повернення як раніше');
  assert.strictEqual(J.indexOf('=IF(M5=3,"",IF(AND(M5=2,Y5=""),"",IF(M5=1,'), 0, J);
  // стара таблиця (версія 32): старі S, T, J і комісія «Борги»
  const old = { S: '=IF(OR(Q{r}="",N(Q{r})<1,AG{r}="рахунок ФОП"),0,IF(R{r}="надходження",O{r},IF(R{r}="відкладення",-O{r},0)))',
    T: '=IF(OR(Q{r}="",N(Q{r})<1,AG{r}="рахунок ФОП"),0,IF(OR(N(AH{r})<0,AND(N(O{r})<0,N(AH{r})>0)),O{r},0))',
    J: K(c, 'journalFormulas_()').J.replace('=IF(AND(M{r}=2,Y{r}=""),""', '=IF(M{r}=2,""') };
  Object.keys(old).forEach(k => [5, 3004].forEach(r => j.getRange(k + r).setFormula(c.rowF_(old[k], r))));
  const i = d.getRange('A5:A84').getValues().findIndex(x => x[0] === 'Комісії й відсотки банку');
  d.getRange(5 + i, 2, 1, 2).setValues([['Борги', '💳 Борги']]);
  env.docProps.setProperty('schema_v', '32');
  [16, 28, 29].forEach(v => assert.strictEqual(K(c, 'STEPS').find(x => x.v === v).done(env.ss), true, 'крок ' + v + ' лишається зробленим'));
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 33).done(env.ss), false);
  assert.strictEqual(c.schemaTick_(env.ss), true);
  assert.strictEqual(j.getRange('S5').getFormula(), S); assert.strictEqual(j.getRange('T5').getFormula(), T); assert.strictEqual(j.getRange('J5').getFormula(), J);
  assert.strictEqual(JSON.stringify(fee().slice(1)), JSON.stringify(['Витрати', '📦 Інше']));
  const rep = JSON.parse(env.docProps.getProperty('schema_last'));
  assert.strictEqual(JSON.stringify(rep.steps.map(s => s.v).filter(v => v <= 33)), JSON.stringify([33]), 'зі старих лише крок 33 (далі нові 34, 35)');
  // ваш власний тип комісії не чіпаємо
  d.getRange(5 + i, 2, 1, 2).setValues([['Борги', '🏦 Мій банк']]);
  assert.strictEqual(c.dictFeeSpend_(env.ss), false);
  assert.strictEqual(JSON.stringify(fee().slice(1)), JSON.stringify(['Борги', '🏦 Мій банк']));
});

console.log(n + ' tests passed');
