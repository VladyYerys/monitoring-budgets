// Дрібне, що псувало довіру до цифр (1.0.1): старі цифри в «Історії місяців» (B-55), порада закритому боргу (B-56), «✓ факт», якого вже немає (B-58),
// дата біля «Доступно в Mono» (B-59), місце тижня бюджету після півночі (B-60), причина повернення (B-72), залишки всіх рахунків (П-5). Крок 65. Дані вигадані.
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock'), kit = require('./perfkit');
const K = (c, s) => vm.runInContext(s, c);
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const TZ = 'Europe/Kiev', FACT = '✅ факт', DRAFT = '🏦 чернетка', REG = '🔁 план регулярний', DONE = '☑ план виконано', SAVE = 'Заощадження';
const eq = (a, b, m) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), m), sp = s => String(s === null || s === undefined ? '' : s).replace(/\u00a0/g, ' ');
const at = (k, hm) => Date.parse(k + 'T' + (hm || '10:00') + ':00+02:00');
function setup(o) {
  const env = makeEnv(o && o.env || {}); env.D = k => env.Utilities.parseDate(k + ' 00:00:00', TZ, 'yyyy-MM-dd HH:mm:ss');
  kit.freeze(env, at(o && o.at || '2027-03-10', o && o.hm)); env.ss.insertSheet('Аркуш1'); env.ctx.setupTemplate();
  env.ss.getSheetByName('Налаштування').getRange('B4').setValue(env.D(o && o.start || '2027-01-01'));
  return env;
}
const J = env => env.ss.getSheetByName('Журнал'), R = env => env.ss.getSheetByName('Регулярні'), rows = env => env.ctx.readJournal_(env.ss).filter(o => !o.blank);
/** Чисті «Регулярні» з рядками: [назва, категорія, сума, день, як часто, з, до, хто, так, (стан), вид, всього, комісія, банк, ліміт, закрито] */
function rules(env, list) {
  const sh = R(env); sh.getRange(5, 1, 50, 9).setValues(Array.from({ length: 50 }, () => Array(9).fill(''))); sh.getRange(5, 11, 50, 6).setValues(Array.from({ length: 50 }, () => Array(6).fill(''))); sh.getRange(5, 1, 50, 1).setNotes(Array.from({ length: 50 }, () => ['']));
  list.forEach((x, i) => { const r = x.concat(Array(16 - x.length).fill('')).map(v => (/^\d{4}-\d\d-\d\d$/.test(v) ? env.D(v) : v)); if (r[8] === '') r[8] = 'так'; sh.getRange(5 + i, 1, 1, 9).setValues([r.slice(0, 9)]); sh.getRange(5 + i, 11, 1, 6).setValues([r.slice(10, 16)]); });
}
/** Рядки журналу під зайнятими: [дата, сума, категорія, коментар, статус, сума з банку, опис банку] */
function put(env, list) {
  let r = 4 + Math.max(0, ...env.ctx.readJournal_(env.ss).map((o, i) => (o.blank ? 0 : i + 1)));
  list.forEach((x, i) => { r++; J(env).getRange(r, 1, 1, 5).setValues([[env.D(x[0]), x[1], x[2], x[3], x[4]]]); if (x[5] !== undefined) J(env).getRange(r, 25, 1, 3).setValues([['t' + r + i, x[6] || x[3], x[5]]]); });
  kit.recalc(env);
}

t('B-55: 1-го числа попередній місяць в «Історії» звіряється з журналом: пізні правки враховано, підсумок порівнює зі свіжими цифрами й каже, що уточнено; операцій того місяця вже немає: не чіпаємо', () => {
  const env = setup({ at: '2027-03-01', hm: '05:30' }), c = env.ctx, m = env.ss.getSheetByName('Місяці'), h = env.ss.getSheetByName('Історія місяців'), dp = env.docProps;
  m.getRange('B2').setValue(2027);
  const set = (label, v, k) => { const r = c.monthsSummaryRow_(label), col = c.mCols_(k).fact; m.put(r, col, v, m.cell(r, col).f); }, hist = ym => { const x = c.historyRow_(env.ss, ym); return x && [x['Витрати'], x['Борги'], x['Усі списання']]; };
  const jan = (a, b) => { set('Витрати', a, 1); set('Борги', b, 1); set('Усі списання', a + b, 1); }, feb = v => { set('Витрати', v, 2); set('Усі списання', v, 2); set('Всього надходжень', 41000, 2); };
  jan(23550, 5470); c.historyWrite_(env.ss, '2027-01'); feb(24110); dp.setProperty('mh_last', '2027-01');
  jan(24150, 8370); c.monthCloseIfDue_(env.ss); eq([hist('2027-01'), hist('2027-02')], [[24150, 8370, 32520], [24110, '', 24110]]);
  const txt = sp(c.monthText_(env.ss, '2027-02')); assert.ok(/Витрати: <b>24 110 ₴<\/b> \(місяць до того 24 150 ₴\)/.test(txt) && /↻ Січень 2027 уточнено за журналом: витрати 23 550 → 24 150 ₴, борги 5 470 → 8 370 ₴/.test(txt), txt);
  // операцій січня в журналі вже немає (прибрали старе): історія важливіша
  jan(0, 0); dp.setProperty('mh_last', '2027-01'); c.monthCloseIfDue_(env.ss); eq(hist('2027-01'), [24150, 8370, 32520]); assert.ok(!/↻/.test(c.monthText_(env.ss, '2027-02')));
  jan(24150.4, 8370); eq(c.historyRefresh_(env.ss, '2027-01'), null, 'копійки: не правка'); eq(c.historyRefresh_(env.ss, '2026-08'), null, 'такого рядка немає');
});

t('B-56: «План і факт» не радить змінювати суму закритого, вимкненого чи видаленого рядка; дострокове погашення не псує поради; «з жовтня 2026»', () => {
  const env = setup({ at: '2026-12-20', start: '2026-10-01' }), c = env.ctx, types = c.catTypes_(env.ss);
  const done = (key, plan, name, fk, fact) => ({ row: 5, key: key, b: plan, c: 'Кредит / розстрочка', d: '[Регулярний] ' + name + ': ' + key.slice(5, 7) + '.' + key.slice(0, 4) + ' · ✓ факт ' + fk.slice(8) + '.' + fk.slice(5, 7) + '.' + fk.slice(0, 4) + ' · ' + c.money0_(fact), e: DONE, bank: ['', '', '', '', '', ''], blank: false });
  rules(env, [['Плитка тест', 'Кредит / розстрочка', 164, 15, 'щомісяця', '2026-10-15', '', '', 'так', '', 'частинами', 984, 0, '', '', '2026-12-15'], ['Вимкнене', 'Підписки', 200, 3, 'щомісяця', '', '', '', 'ні'], ['Живе', 'Підписки', 300, 3, 'щомісяця']]);
  const list = ['Плитка тест', 'Вимкнене', 'Видалене', 'Живе'].reduce((a, x, i) => a.concat([done('2026-11-15', 164, x, '2026-11-15', 164), done('2026-12-15', 164, x, '2026-12-15', 1316)]), []);
  eq(c.pfStats_(list, '2026-12-20', types, c.pfLive_(env.ss)).rules.map(r => [r.name, r.advice !== '']).sort(), [['Видалене', false], ['Вимкнене', false], ['Живе', true], ['Плитка тест', false]]);
  c.pfSync_(env.ss, list, '2026-12-20'); const v = env.ss.getSheetByName('📏 План і факт').getRange('A3:J60').getValues(); assert.ok(v.some(r => /з жовтня 2026/.test(r[0])) && !v.some(r => /з жовтень/.test(r.join())), v.map(r => r[0]).join('|')); eq(v.filter(r => r[0] === 'Плитка тест').map(r => r[9]), ['']);
});

t('B-58: план закрив факт, а його видалили чи дали іншу категорію: і минулий план знову «прострочено», а не «☑ · ✓ факт»; повернули категорію: знову виконано; ваш «☑», борги й давні місяці не чіпаємо', () => {
  const env = setup(), c = env.ctx; rules(env, [['Собі тест', 'Заплати собі', 1340, 4, 'щомісяця', '2027-01-01'], ['Оренда тест', 'Оренда житла', 14300, 3, 'щомісяця', '2027-01-01']]);
  put(env, [['2027-03-01', 1340, 'Заплати собі', 'Банка тест', FACT, -1340], ['2027-03-03', 14300, 'Оренда житла', 'орендодавцю', FACT, -14300], ['2027-02-04', 1340, 'Заплати собі', 'Банка тест', FACT, -1340], ['2027-02-03', 14300, 'Оренда житла', 'орендодавцю', FACT, -14300]]);
  const live = kit.live(env), key = '[Регулярний] Собі тест: 03.2027', plan = k => rows(env).filter(o => o.d.indexOf(k || key) === 0).map(o => [o.key, o.b, o.e, sp(o.d).replace(k || key, '')]);
  put(env, [['2027-03-04', 1340, 'Заплати собі', key + ' · ✓ факт 01.03.2027 · 1 340 ₴', DONE], ['2027-03-03', 14300, 'Оренда житла', '[Регулярний] Оренда тест: 03.2027 · ✓ факт 03.03.2027 · 14 300 ₴', DONE]]);
  c.regPlansSync_(env.ss); eq(plan(), [['2027-03-04', 1340, DONE, ' · ✓ факт 01.03.2027 · 1 340 ₴']], 'факт на місці');
  const fact = rows(env).find(o => o.key === '2027-03-01'); J(env).getRange(fact.row, 3).setValue('Подарунки'); kit.recalc(env); c.regPlansSync_(env.ss); kit.recalc(env); eq(plan(), [['2027-03-04', 1340, REG, '']]);
  c.regPlansSync_(env.ss); kit.recalc(env); eq(plan(), [['2027-03-04', 1340, REG, '']], 'удруге те саме'); eq(plan('[Регулярний] Оренда тест: 03.2027').map(x => x[2]), [DONE]);
  assert.ok(/прострочено 04\.03/.test(R(env).getRange('J5').getValue()), R(env).getRange('J5').getValue()); const f2 = rows(env).find(o => o.key === '2027-03-01'); J(env).getRange(f2.row, 3).setValue('Заплати собі'); kit.recalc(env); c.regPlansSync_(env.ss); kit.recalc(env); eq(plan().map(x => x[2]), [DONE]);
  // чисто: ваш «☑», частини, та сама категорія того дня іншою сумою, зміна суми правила: лишається виконаним
  const F = (k, b, cat, d) => ({ key: k, b: b, c: cat, d: d || '', e: FACT, row: 9, blank: false }), P = d => [{ key: '2027-03-04', b: 1340, c: 'Заплати собі', d: key + d, e: DONE, row: 5, blank: false }], lost = (p, f) => !!c.doneLost_(p, f, key), mark = ' · ✓ факт 01.03.2027 · 1 340 ₴';
  eq([lost(P(mark), []), lost(P(mark), [F('2027-03-01', 1340, 'Подарунки')]), lost(P(mark), [F('2027-03-01', 700, 'Заплати собі')]), lost(P(mark), [F('2027-03-02', 1340, 'Заплати собі')]), lost(P(mark), [F('2027-02-20', 1340, 'Інше', key + ' · Банка')]), lost(P(mark + ' · ваш ☑'), []), lost(P(''), [])], [true, true, false, false, false, false, false]);
});

t('B-59: вписали «Доступно в Mono»: поруч з числом день, коли його вписано; число лишається числом; стерли: дня немає; «не сходиться» радить спершу свіжу цифру', () => {
  const env = setup(), c = env.ctx, sh = R(env), fmt = []; const get = sh.getRange.bind(sh); sh.getRange = (...a) => { const x = get(...a), f = x.setNumberFormat; x.setNumberFormat = v => { fmt.push([x.getA1Notation(), v]); return f.call(x, v); }; return x; };
  const y = sh.getRange('Y5'); y.setValue(41000); c.mbsEdit({ range: y, source: env.ss }); eq([fmt.splice(0), y.getValue()], [[['Y5', '#,##0" · 10.03"']], 41000]);
  y.setValue(''); c.mbsEdit({ range: y, source: env.ss }); eq(fmt.splice(0), [['Y5', '#,##0']]); const z = sh.getRange('Y7'); z.setValue(5); c.mbsEdit({ range: z, source: env.ss }); eq(fmt, [], 'лише рядки Mono');
  assert.ok(/«Доступно» \(Y\) давнє\? Впишіть свіже/.test(sh.getRange('AB5').getFormula()) && !/давнє/.test(sh.getRange('AB8').getFormula()));
});

t('B-60: після півночі тиждень бюджету має нову дату й одразу стоїть на своєму місці, а не чекає наступного сортування', () => {
  const env = setup({ at: '2027-03-10' }), c = env.ctx; rules(env, [['Їжа тест', 'Продукти', 12400, 1, 'щомісяця', '', '', '', 'так', '', 'бюджет на місяць'], ['Кіно тест', 'Підписки', 290, 11, 'щомісяця', '2027-03-01']]);
  put(env, [['2027-03-09', 410, 'Продукти', 'АТБ', FACT, -410]]); c.regPlansSync_(env.ss); kit.recalc(env); c.sortJournal_(env.ss); kit.recalc(env);
  const order = () => rows(env).filter(o => o.key <= '2027-03-12').map(o => o.key.slice(8) + ' ' + String(o.d).split(':')[0].replace('[Регулярний] ', '').replace('[Бюджет] ', '')); eq(order(), ['11 Кіно тест', '10 Їжа тест', '09 АТБ']);
  kit.freeze(env, at('2027-03-11', '00:20')); c.regPlansSync_(env.ss); kit.recalc(env); eq(order(), ['11 Їжа тест', '11 Кіно тест', '09 АТБ'].sort((a, b) => 0), 'дата й місце разом');
  const was = JSON.stringify(rows(env).map(o => o.row + o.d)); c.sortJournal_(env.ss); eq(JSON.stringify(rows(env).map(o => o.row + o.d)), was, 'сортувати вже нічого');
});

t('B-72: змінили причину покупки: повернення за нею йде слідом, ваша причина повернення лишається; гроші, зняті з банки, зменшують найбільшу причину місяця, а не дають від\'ємне «Інше»', () => {
  const env = setup(), c = env.ctx, j = J(env); c.modSet_(env.ss, 'credit', true); const GIFT = '🎁 Подарунки / свята', BIG = '📦 Планова велика покупка';
  const list = [['2027-03-02', 1640, 'Техніка', 'TECHNOMIX', 1640, GIFT, -1640], ['2027-03-05', 1640, 'Техніка', 'Скасування. TECHNOMIX', -1640, '', 1640], ['2027-03-06', 2300, 'Дім і побут', 'MEBLI TEST', 2300, BIG, -2300], ['2027-03-07', 910, SAVE, 'Часткове зняття банки «Море»', -910, '', 910], ['2027-03-08', 4300, SAVE, 'Часткове зняття банки «Море»', -4300, '', 4300]];
  j.getRange(5, 1, list.length, 8).setValues(list.map(x => [env.D(x[0]), x[1], x[2], x[3], FACT, '', '', x[5]])); list.forEach((x, i) => { j.put(5 + i, 23, x[4], ''); j.put(5 + i, 17, env.D('2027-03-01'), ''); j.getRange(5 + i, 25, 1, 3).setValues([['b' + i, x[3], x[6]]]); });
  const why = () => list.map((x, i) => j.getRange(5 + i, 8).getValue()); c.reasonsSync_(env.ss); eq(why(), [GIFT, GIFT, BIG, BIG, 'Інше'], 'більше, ніж найбільша причина: «Інше»');
  j.getRange(5, 8).setValue(BIG); c.reasonsSync_(env.ss); eq(why()[1], BIG); j.getRange(6, 8).setValue(GIFT); c.reasonsSync_(env.ss); eq(why()[1], GIFT, 'ваша причина повернення'); eq(c.reasonsSync_(env.ss), 0);
});

t('дата цілі зрушила після вибору місії: наслідок кожної з трьох рахується від нової дати, а не лише тієї, що лишилась у підборі; борг уже закрито: речення лишається', () => {
  const env = setup(), c = env.ctx, G = env.ss.getSheetByName('🎯 Мої цілі'), L = K(c, 'GL'); G.getRange(L.name, 2).setValue('Море'); G.getRange(L.sum, 2).setValue(180000);
  const base = [['Зарплата тест', 'Зарплата', 57000, 7, 'щомісяця'], ['Оренда тест', 'Оренда житла', 14300, 3, 'щомісяця'], ['Їжа тест', 'Продукти', 17400, 1, 'щомісяця', '', '', '', 'так', '', 'бюджет на місяць'], ['Кіно тест', 'Підписки', 290, 11, 'щомісяця'], ['Хмара тест', 'Підписки', 340, 18, 'щомісяця'], ['Каса тест', 'Кредит / розстрочка', 1100, 12, 'щомісяця', '2026-12-12', '', '', 'так', '', 'розстрочка', 13200, 130]];
  const five = () => JSON.parse(env.docProps.getProperty('five')), eff = () => five().mis.map(y => sp(y.eff)), day = () => { const s = JSON.parse(env.docProps.getProperty('goal_state')).date; return s.slice(8) + '.' + s.slice(5, 7) + '.' + s.slice(0, 4); };
  rules(env, base); c.regPlansSync_(env.ss); kit.recalc(env); c.goalSync_(env.ss, null, { force: true }); const d0 = day(), dated = d => { const l = eff().filter(x => /→/.test(x)); return l.length > 1 && l.every(x => x.indexOf(d + ' →') > 0); }; assert.ok(dated(d0), eff().join('|')); assert.ok(five().mis.every(y => y.id !== 'debt:Каса тест'), 'дострокове погашення віддалило б ціль: не радимо'); c.fivePick_(env.ss, 0);
  base[0] = ['Зарплата тест', 'Зарплата', 49000, 7, 'щомісяця']; rules(env, base); c.regPlansSync_(env.ss); kit.recalc(env); assert.ok(day() !== d0 && dated(day()) && five().pick.i === 0, day() + ' ' + eff().join('|'));
  const f = { lines: [], wait: [], today: '2027-03-10', life: { per: 0 } }, y = { eff: 'було', w: { drop: ['Каса'], once: -900 }, act: {} }; eq([c.misFresh_(y, f, 1000, c.goalRun_(f, 1000, null)).eff, c.misFresh_({ eff: 'було', w: { once: 700 }, act: { ask: 'Олег' } }, f, 1000, c.goalRun_(f, 1000, null)).eff, c.misFresh_({ eff: 'сталe', act: { goal: 300 } }, f, 1000, null).eff], ['було', 'було', 'сталe']);
});

t('надходженню обрали категорію витрат: мінусом у ній, як повернення, а не ще одна витрата; передумали: знову плюсом; списання, ФОП і ваші рядки без банку не чіпаємо; те саме в «П\'яти хвилинах»', () => {
  const env = setup(), c = env.ctx; put(env, [['2027-03-09', 740, '', 'Від: Олег', DRAFT, 740], ['2027-03-09', 310, '', 'NOVA TEST', DRAFT, -310], ['2027-03-08', 1430, '', 'Від: Ірина', DRAFT, 1430]]);
  const find = s => rows(env).find(o => o.d.indexOf(s) === 0), pickCat = (s, cat) => { const x = J(env).getRange(find(s).row, 3); x.setValue(cat); c.onEdit({ range: x, source: env.ss, value: cat }); kit.recalc(env); const o = find(s); return [o.b, o.c, o.e, sp(o.d)]; };
  eq(pickCat('Від: Олег', 'Подарунки'), [-740, 'Подарунки', FACT, 'Від: Олег · ↩ мінусом: надходження в «Подарунки»']); eq(pickCat('Від: Олег', 'Продукти'), [-740, 'Продукти', FACT, 'Від: Олег · ↩ мінусом: надходження в «Подарунки»'], 'уже мінусом: сума та сама');
  eq(pickCat('Від: Олег', 'Інші надходження'), [740, 'Інші надходження', FACT, 'Від: Олег']); eq(pickCat('NOVA TEST', 'Продукти').slice(0, 2), [310, 'Продукти']);
  c.goalSync_(env.ss, null, { force: true }); const G = env.ss.getSheetByName('🎯 Мої цілі'), L = K(c, 'GL'); let r = 0; for (let q = L.q; q < L.q + 8; q++) if (/Ірина/.test(G.getRange(q, 1).getValue())) r = q; const x = G.getRange(r, 2); x.setValue('Техніка'); c.mbsEdit({ range: x, source: env.ss }); kit.recalc(env); eq([find('Від: Ірина').b, find('Від: Ірина').c], [-1430, 'Техніка']);
  const T = c.catTypes_(env.ss), S = (o, cat) => { const z = c.inflowSign_(o, cat, T); return z && z.b; }; eq([S({ b: 500.5, amt: 500.5, kind: 'рахунок ФОП' }, 'Продукти'), S({ b: 640, amt: -640 }, 'Зарплата'), S({ b: 640, amt: '' }, 'Продукти'), S({ b: 640, amt: 640 }, '↔ Переказ (уточніть)'), S({ b: 640, amt: 640 }, 'Переказ між своїми рахунками'), S({ b: 640, amt: 640 }, 'Заощадження'), S({ b: -640, amt: 640 }, 'Зарплата')], [null, null, null, null, null, -640, 640]);
});

t('ранкова картинка каже, що змінилось від попередньої картинки, навіть коли ви додали платіж увечері; без зміни: найближча перемога', () => {
  const env = setup({ hm: '07:03', env: { mono: url => ({ code: 200, body: { ok: true, result: {} } }) } }), c = env.ctx, G = env.ss.getSheetByName('🎯 Мої цілі'), L = K(c, 'GL'), base = [['Зарплата тест', 'Зарплата', 57000, 7, 'щомісяця'], ['Оренда тест', 'Оренда житла', 14300, 3, 'щомісяця'], ['Їжа тест', 'Продукти', 17400, 1, 'щомісяця', '', '', '', 'так', '', 'бюджет на місяць'], ['Каса тест', 'Кредит / розстрочка', 1100, 12, 'щомісяця', '2026-12-12', '', '', 'так', '', 'розстрочка', 13200, 130]];
  G.getRange(L.name, 2).setValue('Море'); G.getRange(L.sum, 2).setValue(180000); rules(env, base); c.regPlansSync_(env.ss); kit.recalc(env); env.userProps.setProperties({ tg_token: '123456789:' + 'A'.repeat(35), tg_chat: '77' });
  const cap = () => { const s = c.goalState_(env.ss); return sp(c.goalTexts_(s).cap).split('\n')[1]; }; c.goalSync_(env.ss); assert.ok(/^Найближче/.test(cap()), cap()); c.sendMorning_(env.ss, false); assert.ok(env.docProps.getProperty('goal_told'), 'картинка пішла: запам\'ятали');
  kit.freeze(env, at('2027-03-10', '19:00')); rules(env, base.concat([['Диван тест', 'Кредит / розстрочка', 2300, 5, 'щомісяця', '2027-04-05', '', '', 'так', '', 'частинами', 13800, 0]])); c.regPlansSync_(env.ss); kit.recalc(env);
  kit.freeze(env, at('2027-03-11', '00:20')); c.goalSync_(env.ss); kit.freeze(env, at('2027-03-11', '07:03')); assert.ok(/^↔ Далі на \d+ (день|дні|днів): новий платіж «Диван тест», 2 300 ₴ на місяць$/.test(cap()), cap());
  c.sendMorning_(env.ss, false); kit.freeze(env, at('2027-03-12', '07:03')); assert.ok(/^Найближче/.test(cap()), 'уже сказано: ' + cap());
});

t('«План з минулою датою: сплачено?» підказує операцію, схожу на оплату; підсумок місії з великої літери', () => {
  const env = setup(), c = env.ctx, o = { key: '2027-03-04', b: 290, c: 'Підписки', d: '[Регулярний] Кіно тест: 03.2027', e: REG, m: 1, i: 'Витрати', bank: ['', 'схоже, вже сплачено: 04.03 290 ₴ «KINO TEST» у категорії «Розваги»: якщо це він', '', ''] }, ask = x => sp(c.fiveAsk_({ rows: [Object.assign({}, o, x)], today: '2027-03-10', start: '2027-01-01', noEnd: [], loans: [], payday: '' })[0].text);
  eq([ask({}), ask({ bank: ['', '', '', ''] })], ['«Кіно тест»\nплан 04.03 · 290 ₴: сплачено?\nсхоже, так: 04.03 «KINO TEST»', '«Кіно тест»\nплан 04.03 · 290 ₴: сплачено?']); eq([c.fiveLast_({ text: 'Вимкнути «Х»', res: 'рядок ще ввімкнено' }), c.fiveLast_({ text: 'Х', res: '' })], ['Минула місія: Вимкнути «Х». Рядок ще ввімкнено', 'Минула місія: Х']);
});

t('«Щомісяця?»: той самий платіж під іншою назвою й поповнення своєї банки не пропонуємо; ваш разовий план названо коментарем', () => {
  const env = setup({ at: '2027-03-12' }), c = env.ctx, list = []; rules(env, [['Кіно тест', 'Підписки', 290, 11, 'щомісяця', '2027-01-01']]);
  ['2026-12', '2027-01', '2027-02', '2027-03'].forEach(m => { list.push([m + '-10', 290, 'Розваги', 'KINO TEST', FACT, -290], [m + '-04', 1340, SAVE, 'Поповнення «Море»', FACT, -1340], [m + '-05', 415, 'Спорт', 'GYM TEST', FACT, -415]); }); put(env, list);
  eq(c.fiveSuggest_(env.ss, c.readJournal_(env.ss), '2027-03-12').map(x => [x.name, x.amount, x.day]), [['GYM TEST', 415, 5]]);
  eq([c.fiveName_({ d: 'страховка авто · до 15-го', c: 'Транспорт' }), c.fiveName_({ d: '', c: 'Транспорт' }), c.fiveName_({ d: '[Регулярний] Кіно тест: 03.2027', c: 'Підписки' })], ['страховка авто', 'Транспорт', 'Кіно тест']);
});

t('бюджет на свята не рахується вдруге «життям» у січні: дорогий грудень беремо без нього, але не дешевшим за звичайний місяць', () => {
  const life = (dec, o) => {
    const env = setup({ at: '2028-01-02', start: (o || {}).start || '2027-10-01' }), c = env.ctx; rules(env, [['Свята 2027', 'Подарунки', 9000, 1, 'щомісяця', '2027-12-01', '2027-12-31', '', (o || {}).off ? 'ні' : 'так', '', 'бюджет на місяць']]);
    put(env, [['2027-10-05', 10100, 'Продукти', 'а', FACT], ['2027-11-05', 9900, 'Продукти', 'а', FACT], ['2027-12-05', dec[0], 'Продукти', 'а', FACT], ['2027-12-20', dec[1], 'Подарунки', 'а', FACT]].filter(x => x[0] >= ((o || {}).start || '2027-10-01')));
    const f = c.goalFacts_(env.ss, {}).life; return [f.fact, f.n];
  };
  eq(life([12100, 6200]), [10000, 3], 'грудень 18 300 = звичайний місяць і свята'); eq(life([18700, 6400]), [12033.33, 3], 'грудень 25 100 дорожчий за бюджет: понад нього 16 100');
  eq(life([7000, 800]), [9266.67, 3], 'дешевий грудень: як є'); eq(life([12100, 6200], { off: true }), [12766.67, 3], 'бюджет вимкнено: звичайні витрати'); eq(life([12100, 6200], { start: '2027-12-01' }), [12100, 1], 'порівняти ні з чим: без витрат цієї категорії в межах бюджету');
});

t('П-5: залишки всіх рахунків на «Рахунках» (свої гроші, без ліміту) і в Telegram після імпорту: інша картка й ФОП окремо, ФОП ще не «мої»', () => {
  const TOKEN = 'uTestToken' + 'x'.repeat(30), acc = (id, type, bal, lim, pan) => ({ id: id, currencyCode: 980, type: type, creditLimit: lim, balance: bal, iban: 'UA00' + id, maskedPan: [pan] }), accounts = [acc('a1', 'platinum', 2310000, 4000000, '000000******1111'), acc('a2', 'white', 43000, 0, '000000******2222'), acc('a3', 'fop', 1190000, 0, '')];
  const env = setup({ env: { promptText: TOKEN, mono: url => (/client-info$/.test(url) ? { code: 200, body: { name: 'Тест', accounts: accounts } } : /\/personal\/statement\//.test(url) ? { code: 200, body: [] } : { code: 404, body: 'no' }) } }), c = env.ctx;
  env.userProps.setProperty('mono_token', TOKEN); env.userProps.setProperty('mono_accs', JSON.stringify(accounts.map((a, i) => ({ id: a.id, name: ['Mono Platinum *1111', 'Mono Біла *2222', 'Mono ФОП'][i], iban: a.iban, type: a.type, pan: a.maskedPan[0] }))));
  ['Mono Platinum *1111', 'Mono Біла *2222', 'Mono ФОП'].forEach((x, i) => c.accEnsure_(env.ss, { key: 'mono:' + c.md5Short_(accounts[i].id), name: x, bank: 'Mono', kind: i === 2 ? 'рахунок ФОП' : undefined }));
  const rep = c.importMono_(env.ss), sh = env.ss.getSheetByName('Рахунки'); eq(sh.getRange(5, 9, 3, 1).getValues().map(r => r[0]), [-16900, 430, 11900]); eq(sh.getRange(4, 9).getValue(), 'Свої гроші зараз, ₴ (без ліміту)');
  assert.ok(/Інші рахунки: Mono Біла \*2222 430 ₴ · Mono ФОП 11 900 ₴ \(ще не «мої»\)/.test(sp(c.importText_(env.ss, rep, { at: '10:00' }))), sp(c.importText_(env.ss, rep, { at: '10:00' })));
});

t('нова таблиця робить усі кроки за раз: звіт про них довший за 9 КБ (межа Google на одне значення), і збирання через це не падає', () => {
  const env = makeEnv({ noSnapshot: true }), dp = env.docProps, was = dp.setProperties; let big = 0;
  dp.setProperties = o => { if (Object.keys(o).some(k => Buffer.byteLength(String(o[k])) > 9216)) { big++; throw new Error('Argument too large: value'); } return was(o); };
  kit.freeze(env, at('2027-03-10')); env.ss.insertSheet('Аркуш1'); env.ctx.setupTemplate();
  eq([big, dp.getProperty('schema_v'), dp.getProperty('mbs_version'), JSON.parse(dp.getProperty('schema_last')).steps.length > 50, dp.getProperty('schema_fail')], [1, String(env.ctx.schemaLast_()), K(env.ctx, 'TEMPLATE_VERSION'), true, null]);
});

t('крок 65 на таблиці з 1.0.0: формула «не сходиться», позначка «дата?» біля давньої цифри, напис «Історії»; удруге нічого', () => {
  const env = setup(), c = env.ctx, sh = R(env), h = env.ss.getSheetByName('Історія місяців'), old = sh.getRange('AB5').getFormula().replace('«Доступно» (Y) давнє? Впишіть свіже. Або загальний', 'загальний'); sh.getRange('AB5').setFormula(old); sh.getRange('AB6').setFormula(old.replace(/5/g, '6')); sh.getRange('Y5').setValue(39000); h.getRange(2, 1).setValue('старий напис');
  env.docProps.setProperty('schema_v', '64'); const r = c.schemaRun_(env.ss); eq([r.rep.err, r.rep.steps.filter(x => x.lines[0] !== 'уже було').map(x => x.v)], ['', [65]]); assert.ok(/давнє\?/.test(sh.getRange('AB5').getFormula()) && /давнє\?/.test(sh.getRange('AB6').getFormula()) && sh.getRange('Y5').getValue() === 39000 && /попередній/.test(h.getRange(2, 1).getValue())); eq(c.schemaRun_(env.ss).ran, false);
});

console.log(n + ' tests passed');
