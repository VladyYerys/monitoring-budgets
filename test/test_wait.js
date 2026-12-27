// «⏳ чекаємо» (0.9.0): гроші, які ще не прийшли, стоять у журналі з датою, але ні в «мої», ні в прогноз, ні в дату цілі не йдуть. Крок 61.
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock'), kit = require('./perfkit');
const K = (c, s) => vm.runInContext(s, c);
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const TZ = 'Europe/Kiev', GOAL = '🎯 Мої цілі', WAIT = '⏳ чекаємо', REG = '🔁 план регулярний', DONE = '☑ план виконано', FACT = '✅ факт';
const eq = (a, b, m) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), m), sp = s => String(s === null || s === undefined ? '' : s).replace(/\u00a0/g, ' ');
const at = (k, hm) => Date.parse(k + 'T' + (hm || '10:00') + ':00+02:00'), D = (env, k) => env.Utilities.parseDate(k + ' 00:00:00', TZ, 'yyyy-MM-dd HH:mm:ss');
const J = env => env.ss.getSheetByName('Журнал'), G = env => env.ss.getSheetByName(GOAL), GL = env => K(env.ctx, 'GL');

const PAY = [['Зарплата тест', 'Зарплата', 31000, 7, 'щомісяця'], ['Аванс тест', 'Зарплата', 26000, 22, 'щомісяця'], ['Оренда тест', 'Оренда житла', 14300, 3, 'щомісяця'], ['Їжа тест', 'Продукти', 17400, 1, 'щомісяця', '', '', '', 'так', '', 'бюджет на місяць']];
const LENT = ['Сусід тест', 'Мені повернули борг', 1430, 14, 'щомісяця', '', '', '', 'так', '', 'позика: мені винні', 4290, 0];
function setup(o) {
  o = o || {};
  const env = makeEnv({});
  kit.freeze(env, at(o.at || '2027-03-10'));
  env.ss.insertSheet('Аркуш1'); env.ctx.setupTemplate();
  env.ss.getSheetByName('Налаштування').getRange('B4').setValue(D(env, '2027-02-15'));
  const sh = env.ss.getSheetByName('Регулярні');
  sh.getRange(5, 1, 50, 9).setValues(Array.from({ length: 50 }, () => Array(9).fill(''))); sh.getRange(5, 11, 50, 6).setValues(Array.from({ length: 50 }, () => Array(6).fill('')));
  PAY.concat(o.reg || []).forEach((x, i) => {
    const r = x.concat(Array(16 - x.length).fill(''));
    if (r[8] === '') r[8] = 'так';
    sh.getRange(5 + i, 1, 1, 9).setValues([r.slice(0, 9)]); sh.getRange(5 + i, 11, 1, 6).setValues([r.slice(10, 16)]);
  });
  put(env, o.rows || []);
  if (o.goal !== false) { const g = G(env), L = GL(env); g.getRange(L.name, 2).setValue('Море'); g.getRange(L.sum, 2).setValue(90000); }
  if (o.sync !== false) sync(env);
  return env;
}
/** Рядки журналу: [дата, сума, категорія, коментар, статус, операція банку (сума)] одразу під тими, що є; з черговістю запису, як після сортування. */
function put(env, rows) {
  const j = J(env), v = j.getRange(5, 1, 60, 5).getValues(); let r = 5 + v.findIndex((x, i) => v.slice(i).every(y => y.every(z => z === '')));
  rows.forEach((x, i) => { j.getRange(r, 1, 1, 5).setValues([[D(env, x[0]), x[1], x[2], x[3], x[4]]]); j.getRange(r, 31).setValue(at('2027-03-01') + r); if (x[5]) j.getRange(r, 25, 1, 3).setValues([['b' + r, x[3], x[5]]]); r++; });
  kit.recalc(env);
}
const sync = env => { env.ctx.regPlansSync_(env.ss); kit.recalc(env); env.ctx.goalSync_(env.ss, null, { force: true }); };
const all = env => env.ctx.readJournal_(env.ss).filter(o => !o.blank), one = (env, text) => all(env).find(o => o.d.indexOf(text) === 0), st = (env, text) => (one(env, text) || {}).e;
const state = env => JSON.parse(env.docProps.getProperty('goal_state'));

/** Формули M і K, як у 0.8.0. */
function old80(env) {
  const j = J(env), old = (a1, fn) => { const x = j.getRange(a1), was = x.getFormula(), now = fn(was); assert.notStrictEqual(now, was, a1); x.setFormula(now); };
  [5, 6, 3004].forEach(r => { old('M' + r, f => f.replace(/IF\(OR\((E\d+="☑ план виконано"),E\d+="⏳ чекаємо"\),3,/, 'IF($1,3,')); old('K' + r, f => f.replace(/^=IF\(E\d+="⏳ чекаємо",.*?не йдуть"\),(.*)\)$/, '=$1')); });
}

t('журнал: «⏳ чекаємо» має M = 3 (не план і не факт), тож у «мої», «Дні» й «Головне» не йде; у «Прогнозі» свій напис, минула дата просить нову; бузковий; є у списку статусів', () => {
  const env = setup({ sync: false }), j = J(env), f = a => j.getRange(a).getFormula();
  assert.ok(f('M5').indexOf('IF(OR(E5="☑ план виконано",E5="⏳ чекаємо"),3,') > 0, f('M5'));
  assert.ok(f('K5').indexOf('=IF(E5="⏳ чекаємо",IF(N(A5)<TODAY(),"⏰ чекали "&TEXT(A5,"dd.mm")&": нова дата?","⏳ ще не прийшли: у прогноз не йдуть"),IF(OR(M5=3,') === 0, f('K5'));
  assert.ok(j.getRange('K4').getNote().indexOf('⏳ гроші, які ще не прийшли') > 0 && j.getRange('E9').getDataValidation().getCriteriaValues()[0].indexOf(WAIT) >= 0);
  const cf = j.cf.findIndex(x => x.spec.formula === '=$E5="⏳ чекаємо"'); assert.ok(cf >= 0 && cf < j.cf.findIndex(x => x.spec.formula === '=$M5=3'), 'раніше за сірий «виконано»');
  put(env, [['2027-03-20', 3700, 'Інші надходження', 'замовлення', WAIT]]); const o = one(env, 'замовлення');
  eq([o.m, env.ctx.isPlan_(o.e), env.ctx.isDone_(o.e)], [3, true, false]);
});

t('ваш план надходження, якого немає на «Регулярних»: «⏳ чекаємо», раз на рядок; ви повернули «план» (певні): лишається; зарплата, регулярний дохід, витрати, банк і плани скрипта: без змін', () => {
  const rows = [['2027-03-20', 3700, 'Інші надходження', 'замовлення', 'план'], ['2027-03-25', 2900, 'Інші надходження', 'премія', ''], ['2027-03-22', 25800, 'Зарплата', 'аванс рукою', 'план'], ['2027-03-19', 640, 'Подарунки', 'подарунок', 'план'],
    ['2027-03-08', 830, 'Інші надходження', 'NOVA TEST', FACT, 830], ['2027-03-12', 1430, 'Мені повернули борг', '[Борг] Старий: 03.2027', REG]];
  const env = setup({ rows: rows }); eq(['замовлення', 'премія', 'аванс рукою', 'подарунок', 'NOVA', '[Борг]'].map(x => st(env, x)), [WAIT, WAIT, 'план', 'план', FACT, REG]);
  const j = J(env); j.getRange(one(env, 'замовлення').row, 5).setValue('план'); kit.recalc(env); sync(env); eq([st(env, 'замовлення'), st(env, 'премія')], ['план', WAIT], 'ваше «план» важливіше');
  const reg = setup({ rows: rows, reg: [['Оренда гаража', 'Інші надходження', 2900, 25, 'щомісяця']] }); eq([st(reg, 'замовлення'), st(reg, '[Регулярний] Оренда гаража')], ['план', REG], 'щомісячне надходження цієї категорії: прогноз рахує, як і раніше');
});

t('«мені винні» з «Регулярних»: плани «⏳ чекаємо»; гроші прийшли: виконано; платіж прибрали: знову чекаємо, а не план; зарплата й далі «🔁»', () => {
  const env = setup({ reg: [LENT] }), key = '[Регулярний] Сусід тест: 03.2027'; eq([st(env, key), st(env, '[Регулярний] Аванс тест: 03.2027'), one(env, key).m], [WAIT, REG, 3]);
  eq(all(env).filter(o => o.d.indexOf('[Регулярний] Сусід') === 0).every(o => o.e === WAIT), true);
  put(env, [['2027-03-09', 1430, 'Мені повернули борг', key, FACT, 1430]]); sync(env); const done = all(env).find(o => o.d.indexOf(key) === 0 && !o.bank[0]); eq([done.e, done.b], [DONE, 1430]);
  const op = all(env).find(o => o.bank[0]); J(env).getRange(op.row, 3, 1, 2).setValues([['Подарунки', 'помилка']]); kit.recalc(env); sync(env); eq(st(env, key), WAIT);
});

t('дата цілі: чого чекаєте, у рахунок не йде, але видно рядком; «мені винні»: увесь залишок', () => {
  const clean = setup(), env = setup({ reg: [LENT], rows: [['2027-03-20', 3700, 'Інші надходження', 'замовлення · сайт', 'план']] }), L = GL(env), calc = e => G(e).getRange(L.calc, 1, 8, 2).getValues().filter(r => r[0]).map(r => [r[0], r[1]]);
  eq([state(env).date, state(env).wait, state(clean).wait], [state(clean).date, 4290 + 3700, 0]); assert.ok(state(env).date, 'дата є');
  eq([calc(env).pop(), calc(clean).pop()[0]], [['Чекаємо (у дату не йде)', 7990], 'Лишається']); eq([G(env).isRowHiddenByUser(L.calc + 6), G(clean).isRowHiddenByUser(L.calc + 6)], [false, true]);
  const c = env.ctx, w = c.goalFacts_(env.ss).wait; eq(w, [{ name: 'Сусід тест', date: '2027-03-14', sum: 4290, over: false }, { name: 'замовлення', date: '2027-03-20', sum: 3700, over: false }]);
});

t('дата минула: «П\'ять хвилин» без докорів питають нову; «прийшли»: виконано (операцію принесе банк), «готівкою» чи без банку: факт сьогодні; на тиждень, на місяць; «більше не чекаю»: рядка немає; у «мені винні» такої відповіді немає', () => {
  const rows = [['2027-03-04', 3700, 'Інші надходження', 'замовлення · сайт', WAIT], ['2027-03-05', 2900, 'Інші надходження', 'премія', WAIT], ['2027-03-06', 640, 'Інші надходження', 'повернення', WAIT], ['2027-03-07', 830, 'Інші надходження', 'кешбек', WAIT], ['2027-03-08', 430, 'Інші надходження', 'гараж', WAIT], ['2027-03-09', 260, 'Подарунки', 'NOVA TEST', FACT, -260]];
  const env = setup({ rows: rows, at: '2027-03-31' }), L = GL(env), q = i => [sp(G(env).getRange(L.q + i, 1).getValue()).replace(/\n/g, ' / '), (G(env).getRange(L.q + i, 2).getDataValidation() || { spec: {} }).spec.list];
  eq(q(0), ['«замовлення» / чекали 04.03 · 3 700 ₴: прийшли?', ['прийшли', 'прийшли готівкою', 'перенести на тиждень', 'перенести на місяць', 'більше не чекаю']]);
  const say = (i, v) => { const cell = G(env).getRange(L.q + i, 2); cell.setValue(v); env.ctx.mbsEdit({ range: cell, source: env.ss }); kit.recalc(env); };
  say(0, 'прийшли'); say(1, 'перенести на тиждень'); say(2, 'перенести на місяць'); say(3, 'більше не чекаю'); say(4, 'прийшли готівкою');
  eq([st(env, 'замовлення'), one(env, 'премія').key, one(env, 'повернення').key, st(env, 'кешбек'), one(env, 'гараж').key, st(env, 'гараж')], [DONE, '2027-04-07', '2027-04-30', undefined, '2027-03-31', FACT]);
  const hand = setup({ rows: rows.slice(0, 1), at: '2027-03-31' }), cell = G(hand).getRange(GL(hand).q, 2); eq(cell.getDataValidation().spec.list.length, 4); cell.setValue('прийшли'); hand.ctx.mbsEdit({ range: cell, source: hand.ss }); eq([one(hand, 'замовлення').key, st(hand, 'замовлення')], ['2027-03-31', FACT], 'без банку');
  const c = env.ctx; eq([c.plusMonth_('2027-01-31'), c.plusMonth_('2027-12-15'), c.plusMonth_('2028-01-30')], ['2027-02-28', '2028-01-15', '2028-02-29']);
  const a = c.fiveAsk_({ rows: [{ e: WAIT, key: '2027-03-01', b: 1430, c: 'Мені повернули борг', d: '[Регулярний] Сусід тест: 03.2027' }], today: '2027-03-31', start: '2027-02-15', noEnd: [], loans: [], sug: [], payday: '' });
  eq([a.length, a[0].list, sp(a[0].text)], [1, ['прийшли', 'перенести на тиждень', 'перенести на місяць'], '«Сусід тест»\nчекали 01.03 · 1 430 ₴: прийшли?']);
});

t('Telegram «Усе» й радник: чого чекаєте, окремим рядком, а не серед планів і не серед прострочених', () => {
  const env = setup({ rows: [['2027-03-11', 3700, 'Інші надходження', 'замовлення', WAIT], ['2027-03-05', 2900, 'Інші надходження', 'премія', WAIT], ['2027-03-11', 640, 'Подарунки', 'подарунок', 'план']] }), c = env.ctx;
  const m = { rows: c.readJournal_(env.ss), today: '2027-03-10', lines: [], alerts: [] }; c.morningSoon_(m); c.morningDue_(m); const text = sp(m.lines.join('\n'));
  assert.ok(/Сьогодні\/завтра за планом: [^\n]*Подарунки/.test(text) && !/за планом: [^\n]*Інші надходження/.test(text) && /⏳ Чекаємо \(у прогноз не йде\): .*2 900.*3 700|⏳ Чекаємо \(у прогноз не йде\): .*3 700.*2 900/.test(text), text);
  assert.ok(!m.alerts.some(x => /Інші надходження/.test(x)), m.alerts.join());
  const snap = sp(c.snapshotText_(env.ss, {})), plans = snap.slice(snap.indexOf('## Плани до')).split('\n## ')[0]; assert.ok(/Чекаємо \(гроші ще не прийшли, у прогноз не враховано\)/.test(plans) && !plans.split('Чекаємо')[0].includes('Інші надходження'), plans.slice(0, 600));
});

t('крок 61 на таблиці з 0.8.0: формули M і K, список, колір; «мені винні» й ваші очікувані надходження стають «чекаємо», решта та сама; вдруге нічого; ваше «план» потім не чіпає', () => {
  const env = setup({ reg: [LENT], rows: [['2027-03-19', 640, 'Подарунки', 'подарунок', 'план']] }), c = env.ctx, j = J(env);
  // стан 0.8.0: старі формули й статуси
  put(env, [['2027-03-20', 3700, 'Інші надходження', 'замовлення', 'план']]);
  all(env).filter(o => o.e === WAIT).forEach(o => j.getRange(o.row, 5).setValue(REG));
  old80(env);
  const g = G(env), L = GL(env); g.getRange(L.roadHead - 1, 1, 2, 2).setValues([['Коли стає легше', 'лишається на місяць'], ['квітень 2027', 'було']]);   // будова 0.8.0: на рядок коротша
  j.cf = j.cf.filter(x => x.spec.formula !== '=$E5="⏳ чекаємо"'); env.docProps.setProperty('schema_v', '60'); env.docProps.deleteProperty('wait_own'); kit.live(env);
  const before = all(env).map(o => [o.key, o.b, o.c, o.d].join('|')).sort(), r = c.schemaRun_(env.ss), s = r.rep.steps.filter(x => x.lines[0] !== 'уже було');
  eq([r.rep.err, s.map(x => x.v)], ['', [61]]); const lent = all(env).filter(o => o.d.indexOf('[Регулярний] Сусід') === 0).length, total = lent + 1;
  assert.ok(sp(s[0].lines[0]).indexOf('⏳ Тепер «⏳ чекаємо»: ' + total + ' ряд') === 0 && /замовлення 3 700 ₴ \(20\.03\)/.test(sp(s[0].lines[0])) && /Сусід тест 1 430 ₴ \(14\.03\)/.test(sp(s[0].lines[0])), s[0].lines[0]);
  eq([st(env, 'замовлення'), st(env, '[Регулярний] Сусід тест: 03.2027'), st(env, 'подарунок'), st(env, '[Регулярний] Аванс тест: 03.2027')], [WAIT, WAIT, 'план', REG]); eq(all(env).map(o => [o.key, o.b, o.c, o.d].join('|')).sort(), before, 'дати, суми й категорії ті самі');
  eq([g.getRange(L.name, 2).getValue(), g.getRange(L.sum, 2).getValue(), g.getRange(L.roadHead, 1).getValue(), g.getRange(1, 1, 80, 1).getValues().filter(x => x[0] === 'Коли стає легше').length], ['Море', 90000, 'Коли стає легше', 1], 'будова цілі нова, вписане на місці');
  assert.ok(/чекаємо/.test(j.getRange('M6').getFormula()) && j.cf.some(x => x.spec.formula === '=$E5="⏳ чекаємо"') && s[0].lines.every(x => x.indexOf('—') < 0)); eq(c.schemaRun_(env.ss).ran, false);
  j.getRange(one(env, 'замовлення').row, 5).setValue('план'); sync(env); eq(st(env, 'замовлення'), 'план');
  const none = setup(); none.docProps.setProperty('schema_v', '60'); old80(none); eq(none.ctx.schemaRun_(none.ss).rep.steps.find(x => x.v === 61).lines[0], 'Таких рядків зараз немає.');
});

t('оновились одразу на кілька версій: «🩺 Стан таблиці» показує всі кроки, і той, що міняє прогноз, теж; обірвалось посередині: звіт про вже зроблене не губиться', () => {
  const env = setup(), c = env.ctx, dp = env.docProps, box = () => { c.tableStatus(); return sp(env.calls.dialogs.pop().html); };
  put(env, [['2027-03-20', 3700, 'Інші надходження', 'замовлення', 'план']]); old80(env); dp.setProperty('schema_v', '60'); dp.deleteProperty('wait_own'); kit.live(env);
  // шість наступних кроків: кожен щось робить і довго про це розповідає; четвертий уперше обривається
  c.__cut = true; K(c, "STEPS.filter(s => s.v > 61).forEach((s, i) => { let d = false; s.done = () => d; s.auto = () => { if (i === 3 && __cut) { __seen = PropertiesService.getDocumentProperties().getProperty('schema_rep'); __cut = false; throw new Error('обрив'); } d = true; return Array.from({ length: 5 }, (x, k) => 'крок ' + s.v + ', рядок ' + (k + 1) + ': ' + 'довге пояснення '.repeat(9)); }; }); while (STEPS.length && STEPS[STEPS.length - 1].v < 67) { const v = STEPS[STEPS.length - 1].v + 1; let d = false; STEPS.push({ v: v, title: 'крок ' + v, done: () => d, auto: () => { d = true; return ['крок ' + v]; } }); }");
  c.__seen = null; const a = c.schemaRun_(env.ss); assert.ok(/обрив/.test(a.rep.err), a.rep.err);
  const seen = JSON.parse(c.__seen || '{}'); eq([seen.part, (seen.steps || []).map(s => s.v), /замовлення 3 700/.test(sp(c.__seen))], [1, [61, 62, 63, 64], true], 'звіт лежить у властивості ще до кінця оновлення');
  assert.ok(/Останнє оновлення [^<]*: 60 → 64</.test(box()) && /Тепер «⏳ чекаємо»: 1 рядок/.test(box()));
  dp.deleteProperty('schema_fail'); const b = c.schemaRun_(env.ss); eq([b.rep.err, b.rep.steps.filter(s => s.lines[0] !== 'уже було').map(s => s.v)], ['', [65, 66, 67]]);
  const html = box(), rep = JSON.parse(dp.getProperty('schema_rep')); eq([rep.steps.map(s => s.v), rep.part], [[61, 62, 63, 64, 65, 66, 67], undefined]);
  assert.ok(/Останнє оновлення [^<]*: 60 → 67</.test(html) && /Тепер «⏳ чекаємо»: 1 рядок на 3 700 ₴: замовлення 3 700 ₴ \(20\.03\)/.test(html), html.slice(0, 2500)); assert.ok(Buffer.byteLength(dp.getProperty('schema_rep')) < 9000);
  // наступне, звичайне оновлення старого звіту не тягне
  K(c, "(() => { let d = false; STEPS.push({ v: 68, title: 'крок 68', done: () => d, auto: () => { d = true; return ['лише це']; } }); })()"); c.schemaRun_(env.ss); eq(JSON.parse(dp.getProperty('schema_rep')).steps.map(s => s.v), [68]);
});

console.log(n + ' tests passed');
