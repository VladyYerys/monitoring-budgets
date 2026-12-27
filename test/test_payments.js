// «💳 Платежі» (1.1.0): найближчі, групи, архів, жовті клітинки, «сплачено», «Скасувати», згортання, сховані «Регулярні», крок 66. Форми «Додати» й «Змінити»: test_pay.js.
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock'), kit = require('./perfkit');
const K = (c, s) => vm.runInContext(s, c);
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const TZ = 'Europe/Kiev', GOAL = '🎯 Мої цілі', PAY = '💳 Платежі', OLD = '➕ Платіж', REGS = 'Регулярні', ARCH = '🗄 Закриті борги', FACT = '✅ факт', REG = '🔁 план регулярний', DONE = '☑ план виконано', PARTS = 'Кредит / розстрочка';
const eq = (a, b, m) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), m), sp = s => (typeof s === 'string' ? s.replace(/\u00a0/g, ' ').replace(/\n/g, ' / ') : s);
const at = (k, hm) => Date.parse(k + 'T' + (hm || '10:00') + ':00+02:00');
const M = 'щомісяця';
/** Вигадана сім'я: по кілька рядків у кожну групу й у архів. */
const RULES = [['Зарплата тест', 'Зарплата', 31000, 7, M], ['Аванс тест', 'Зарплата', 26000, 22, M], ['Оренда тест', 'Оренда житла', 14300, 3, M], ['Хмара тест', 'Підписки', 340, 18, M], ['Інтернет тест', 'Інтернет і зв\'язок', 390, 12, M],
  ['Страховка тест', 'Транспорт', 4300, 14, 'щороку', '2026-04-14'], ['Музика тест', 'Підписки', 170, 5, M, '', '', '', 'ні'], ['Гурток тест', 'Діти', 2100, 9, M, '2026-09-09', '2027-01-31'],
  ['Їжа тест', 'Продукти', 17400, 1, M, '', '', '', 'так', '', 'бюджет на місяць'], ['Розваги тест', 'Розваги', 2900, 1, M, '', '', '', 'так', '', 'бюджет на місяць'], ['Собі тест', 'Заплати собі', 3100, 8, M],
  ['Диван', PARTS, 1930, 5, M, '2026-11-05', '', '', 'так', '', 'частинами', 11580, 0], ['Телефон', PARTS, 2870, 28, M, '2026-12-28', '', '', 'так', '', 'частинами', 28700, 0], ['Каса тест', PARTS, 1100, 12, M, '2027-02-12', '', '', 'так', '', 'розстрочка', '', 130],
  ['Сусід тест', 'Повернення боргу', 1430, 14, M, '2027-02-14', '', '', 'так', '', 'позика: я винен', 7150, ''], ['Навушники тест', PARTS, 900, 25, M, '2026-08-25', '', '', 'так', '', 'частинами', 5400, 0, '', '', '2027-01-25'],
  ['Олег тест', 'Мені повернули борг', 1300, 20, M, '2027-03-20', '', '', 'так', '', 'позика: мені винні', 3900, '']];
const FACTS = [['2027-01-05', 1930, PARTS, '[Регулярний] Диван: 01.2027'], ['2027-02-05', 1930, PARTS, '[Регулярний] Диван: 02.2027'], ['2027-03-05', 1930, PARTS, '[Регулярний] Диван: 03.2027'], ['2027-03-03', 14300, 'Оренда житла', '[Регулярний] Оренда тест: 03.2027'],
  ['2027-03-07', 31000, 'Зарплата', '[Регулярний] Зарплата тест: 03.2027'], ['2027-03-04', 5300, 'Продукти', 'Крамниця'], ['2027-03-06', 3300, 'Розваги', 'Кіно'], ['2027-02-28', 2870, PARTS, '[Регулярний] Телефон: 02.2027'], ['2027-02-12', 1230, PARTS, '[Регулярний] Каса тест: 02.2027'],
  ['2027-02-14', 1430, 'Повернення боргу', '[Регулярний] Сусід тест: 02.2027'], ['2027-03-08', 3100, 'Заплати собі', '[Регулярний] Собі тест: 03.2027']];
function setup(o) {
  o = o || {};
  const opts = {}, env = makeEnv(opts); env.opts = opts; env.D = k => env.Utilities.parseDate(k + ' 00:00:00', TZ, 'yyyy-MM-dd HH:mm:ss');
  clock(env, '10:00'); env.ss.insertSheet('Аркуш1'); env.ctx.setupTemplate();
  env.ss.getSheetByName('Налаштування').getRange('B4').setValue(env.D('2026-12-01'));
  if (o.fresh) return env;
  const reg = R(env);
  reg.getRange(5, 1, 50, 9).setValues(Array.from({ length: 50 }, () => Array(9).fill(''))); reg.getRange(5, 11, 50, 6).setValues(Array.from({ length: 50 }, () => Array(6).fill(''))); reg.getRange(5, 1, 50, 1).setNotes(Array.from({ length: 50 }, () => ['']));
  (o.rules || RULES).concat(o.reg || []).forEach((x, i) => put(env, 5 + i, x));
  const j = env.ss.getSheetByName('Журнал'), f = o.facts || FACTS;
  if (f.length) j.getRange(5, 1, f.length, 5).setValues(f.map(x => [env.D(x[0]), x[1], x[2], x[3], x[4] || FACT]));
  if (o.sav !== false) { reg.getRange('W5:Y5').setValues([['Mono: частинами й розстрочка', 60000, 17000]]); reg.getRange('W17:Z18').setValues([['Авто', 'банка Mono', 14300, 60000], ['Депозит', 'депозит', 25000, '']]); }
  if (o.goal !== false) { const g = env.ss.getSheetByName(GOAL), L = K(env.ctx, 'GL'); g.getRange(L.name, 2).setValue('Море'); g.getRange(L.sum, 2).setValue(180000); }
  kit.live(env); sync(env); sync(env);                                    // live: як у Google, читання після запису бачить уже перераховані формули
  if (o.open !== false) ['debts', 'bills', 'buds', 'self', 'in', 'arch'].forEach(g => tick(env, PL(env).g[g].head));
  return env;
}
function put(env, row, x) { const r = x.concat(Array(16 - x.length).fill('')).map(v => (/^\d{4}-\d\d-\d\d$/.test(v) ? env.D(v) : v)); if (r[8] === '') r[8] = 'так'; R(env).getRange(row, 1, 1, 9).setValues([r.slice(0, 9)]); R(env).getRange(row, 11, 1, 6).setValues([r.slice(10, 16)]); }
const sync = env => { kit.recalc(env); env.ctx.regPlansSync_(env.ss); kit.recalc(env); };
const PL = env => K(env.ctx, 'PL'), PY = env => K(env.ctx, 'PY'), P = env => env.ss.getSheetByName(PAY), R = env => env.ss.getSheetByName(REGS);
/** Годинник стоїть; кожна правка на пів хвилини пізніше за попередню, як у людини (env.fast: одразу). */
const clock = (env, x) => { env.now = typeof x === 'string' ? at('2027-03-10', x) : x; kit.freeze(env, env.now); };
const edit = (env, r, c, v) => { clock(env, env.now + (env.fast ? 0 : 30000)); const cell = P(env).getRange(r, c), old = cell.getValue(); cell.setValue(v); env.ctx.mbsEdit({ range: cell, source: env.ss, oldValue: old === '' ? undefined : String(old), value: v === '' ? undefined : typeof v === 'boolean' ? String(v).toUpperCase() : Object.prototype.toString.call(v) === '[object Date]' ? undefined : String(v) }); kit.recalc(env); };
/** Минуло понад 10 хв без правок: список стає в повний порядок. */
const later = env => { clock(env, env.now + 11 * 60000); sync(env); };
const tick = (env, r, v) => edit(env, r, 3, v === undefined ? true : v);
const res = env => sp(P(env).getRange(PY(env).res, 1).getValue()), undoT = env => (P(env).isRowHiddenByUser(PY(env).undo) ? '' : sp(P(env).getRange(PY(env).undo, 1).getValue())), undo = env => { tick(env, PY(env).undo); return res(env); };
/** Видимі рядки списку: [текст, значення]. id: група, 'near' або 'top' */
const rows = (env, r0, k) => P(env).getRange(r0, 1, k, 4).getValues().map((v, i) => [r0 + i, v]).filter(x => !P(env).isRowHiddenByUser(x[0]));
const list = (env, id) => (id === 'near' ? rows(env, PL(env).near, 3) : rows(env, PL(env).g[id].first, PL(env).g[id].max)).map(x => [sp(x[1][0]), x[1][1]]);
const head = (env, id) => { const v = P(env).getRange(PL(env).g[id].head, 1, 1, 2).getValues()[0]; return [sp(v[0]), v[1]]; };
const top = env => [PL(env).month, PL(env).win].map(r => sp(P(env).getRange(r, 1).getValue()));
/** Рядок вкладки з цією назвою. */
const rowOf = (env, name) => { const v = P(env).getRange(1, 1, PL(env).end - 1, 4).getValues(), i = v.findIndex((r, k) => { const x = String(r[3]).split('\t')[0].split('|'); return (k >= PL(env).allHead || k < PL(env).nearHead - 1) && x[0] !== 'gone' && x[2] === name; }); assert.ok(i >= 0, 'немає рядка «' + name + '»'); return i + 1; };
const cell = (env, name) => P(env).getRange(rowOf(env, name), 2);
/** Рядок «Регулярних»: [сума, день, «До», увімкнено, всього, комісія, закрито, переносити] */
const rule = (env, name) => { const v = R(env).getRange('A5:V54').getValues().find(r => r[0] === name), k = x => (Object.prototype.toString.call(x) === '[object Date]' ? env.Utilities.formatDate(x, TZ, 'yyyy-MM-dd') : x); return v ? [2, 3, 6, 8, 11, 12, 15, 21].map(i => k(v[i])) : null; };
const left = (env, name) => { const c = env.ctx.regCalc_(env.ss), r = c.rules.find(x => x.name === name); return r ? c.w.state[r.i].left : undefined; };
const jr = (env, s) => env.ctx.readJournal_(env.ss).filter(o => !o.blank && o.d.indexOf(s) === 0).map(o => [o.key, o.b, o.e]);
const plans = (env, name) => jr(env, '[Регулярний] ' + name + ':').filter(x => x[2] === REG).map(x => x.slice(0, 2));
const goalDate = env => (JSON.parse(env.docProps.getProperty('goal_state')) || {}).date;
/** Усе, що записано в таблицю, крім самої вкладки: рядки «Регулярних» (порядок їх сортує скрипт), ліміти й накопичення, журнал, дата цілі, звірки. */
const world = env => JSON.stringify([R(env).getRange('A5:P54').getValues().map(r => r.slice(0, 9).concat(r.slice(10)).join('|')).sort(), R(env).getRange('W5:Z18').getValues(), env.ctx.readJournal_(env.ss).filter(o => !o.blank).map(o => [o.key, o.b, o.c, o.d, o.e]).sort(), goalDate(env), env.docProps.getProperty('reg_bank') || '{}']);

t('чисті функції: ключ рядка, коли платіж, чому в архіві', () => {
  const c = makeEnv({}).ctx, T = '2027-03-10', r = o => Object.assign({ on: true, amt: 100, day: 5, per: M, from: '', to: '', debt: false, closed: '' }, o);
  eq([c.plKey_('!left|12|Диван | синій'), c.plKey_('near|2027-03-12|390|a'), c.plKey_('info|'), c.plKey_('')], [{ kind: 'left', id: '12|Диван | синій', i: 12, name: 'Диван | синій', hot: true }, { kind: 'near', id: '2027-03-12|390|a', i: NaN, name: '390|a', hot: false }, { kind: 'info', id: '', i: -1, name: '', hot: false }, { kind: '', id: '', i: -1, name: '', hot: false }]);
  eq([[r({}), {}], [r({}), { paidNow: true }], [r({}), { over: '2027-03-05' }], [r({ from: '2027-05-05' }), {}], [r({ per: 'щороку' }), { next: '2027-04-14' }], [r({ per: 'щокварталу' }), { next: '2027-06-01' }]].map(x => sp(c.plWhen_(x[0], x[1], T))),
    ['5-го', '5-го ✓', '⏰ 05.03', 'з 05.05', 'раз на рік, 14 квітня', 'раз на квартал, 1 червня']);
  eq([[r({}), {}], [r({ on: false }), {}], [r({ to: '2027-03-09' }), {}], [r({ to: T }), {}], [r({ debt: true, to: '2027-01-01' }), { left: 40 }], [r({ debt: true, closed: '2027-02-01' }), { left: 40 }], [r({ debt: true }), { left: 0 }], [r({ debt: true, amt: 0 }), { left: 0 }], [r({ debt: true }), { left: null }]].map(x => c.plGone_(x[0], x[1], T)),
    ['', 'off', 'to', '', '', 'paid', 'paid', '', '']);
});

t('верх і три найближчі: скільки ще платити до кінця місяця, перемога; групи: назва, коли, до коли, скільки лишилось; без цифри вгорі, у «Доповнити»', () => {
  const env = setup();
  eq(top(env), ['До кінця місяця ще 5 платежів, 6 260 ₴', 'У червні закриються «Диван» і «Сусід тест»: плюс 3 360 ₴ на місяць']);
  eq(list(env, 'near'), [['12.03 · Каса тест', 1230], ['12.03 · Інтернет тест', 390], ['14.03 · Сусід тест', 1430]]);
  eq(['fill', 'debts', 'bills', 'buds', 'self', 'in', 'arch'].map(g => head(env, g)), [['✍️ Доповнити · 1', ''], ['Борги й частини · 4', 7460], ['Рахунки й підписки · 4', 15388], ['Бюджети · 2', 20300], ['Собі й накопичення · 3', 3100], ['Дохід · 3', 57000], ['Архів · 3', '']]);
  eq(list(env, 'fill'), [['Каса тест / 1 230 ₴ · 12-го: повна ціна?', '']]);
  eq(list(env, 'debts'), [['Ще 1 угорі, у «Доповнити»', ''], ['Ліміт Mono на частини / доступно з 60 000 ₴; за таблицею 28 380 ₴', 17000], ['Диван / 1 930 ₴ · 5-го ✓ · до червня', 5790], ['Сусід тест / 1 430 ₴ · 14-го · до червня', 5720], ['Телефон / 2 870 ₴ · 28-го · до листопада', 25830]]);
  eq(list(env, 'bills'), [['Оренда тест · 3-го ✓', 14300], ['Інтернет тест · 12-го', 390], ['Хмара тест · 18-го', 340], ['Страховка тест · раз на рік, 14 квітня', 4300]]);
  eq(list(env, 'buds'), [['Їжа тест · ще є 12 100 ₴', 17400], ['Розваги тест · витрачено 3 300 ₴', 2900]]);
  eq(list(env, 'self'), [['Собі тест · 8-го ✓', 3100], ['Банка «Авто» · з 60 000 ₴', 14300], ['Депозит', 25000]]);
  eq(list(env, 'in'), [['Зарплата тест · 7-го ✓', 31000], ['Аванс тест · 22-го', 26000], ['Олег тест (мені винні) / 1 300 ₴ · 20-го · до травня', 3900]]);
  const a = list(env, 'arch'); eq([a[0][0], a.slice(1).map(x => x[0]).sort()], ['Галочка повертає рядок у список', ['Гурток тест / закінчилось 31.01.2027', 'Музика тест / вимкнено 10.03.2027', 'Навушники тест / закрито 25.01.2027']]);
  // те, чого бракує, видно й кольором; «скільки» жовте, рахунок таблиці білий
  const style = name => env.ctx.plStyle_(P(env).getRange(rowOf(env, name), 4).getValue()); eq([style('Каса тест'), style('Диван'), style('Авто')], [['#fff2cc', '@', '#202124'], ['#fff2cc', '#,##0', '#202124'], ['#ffffff', '#,##0', '#202124']]);
});

t('згорнуто: на екран телефона вміщується все; галочка розгортає групу й тримає її після перерахунку; нова людина без платежів одразу бачить форму', () => {
  const env = setup({ open: false }), S = P(env), seen = () => Array.from({ length: PY(env).show }, (x, i) => i + 1).filter(r => !S.isRowHiddenByUser(r)), y = PY(env), L = PL(env);
  tick(env, y.head, false); eq(seen(), [1, 2, 3, 4, L.g.fill.head, L.g.fill.hint, L.g.fill.first, L.nearHead, L.near, L.near + 1, L.near + 2, L.allHead].concat(['debts', 'bills', 'buds', 'self', 'in', 'arch'].map(g => L.g[g].head), [y.head, y.chHead, y.show]), 'лише заголовки');
  const high = () => seen().filter(r => r < L.g.fill.head || r >= L.nearHead).reduce((a, r) => a + S.getRowHeight(r), 0); assert.ok(high() <= 640, 'висота згорнутої вкладки без «Доповнити» ' + high());
  tick(env, L.g.fill.head, false); eq(seen().filter(r => r >= L.g.fill.head && r < L.nearHead), [L.g.fill.head], 'згорнули й «Доповнити»: лишився заголовок'); sync(env); eq(seen().filter(r => r > L.g.fill.head && r < L.nearHead), []); tick(env, L.g.fill.head);
  tick(env, L.g.bills.head); eq(list(env, 'bills').length, 4); eq(list(env, 'debts'), []); sync(env); eq(list(env, 'bills').length, 4, 'після синхронізації так само'); tick(env, L.g.bills.head, false); eq(list(env, 'bills'), []);
  tick(env, y.chHead); assert.ok([y.which, y.what, y.val, y.go].every(r => !S.isRowHiddenByUser(r)));
  const f = setup({ fresh: true }), Y = PY(f), vis = Array.from({ length: Y.show }, (x, i) => i + 1).filter(r => !P(f).isRowHiddenByUser(r));
  eq([vis, top(f)[0], P(f).getRange(Y.head, 3).getValue()], [[1, 2, 3, 4, Y.head, Y.kind, Y.name, Y.sum, Y.day, Y.cat, Y.say, Y.add, Y.chHead, Y.show], 'Додайте перший платіж нижче', true]);
  tick(f, Y.head, false); sync(f); assert.ok(P(f).isRowHiddenByUser(Y.kind), 'згорнули самі: більше не розгортається');
});

t('«сплачено»: план у «Журналі» стає «☑ план виконано», з найближчих зникає; «Скасувати» повертає планом; того плану вже немає: каже й оновлює', () => {
  const env = setup(), w = world(env); tick(env, PL(env).near + 1); eq([res(env), jr(env, '[Регулярний] Інтернет тест')[0][2], list(env, 'near').map(x => x[0])], ['✓ «Інтернет тест» 12.03, 390 ₴: сплачено.', DONE, ['12.03 · Каса тест', '18.03 · Хмара тест', '14.03 · Сусід тест']], 'наступний план стає на звільнене місце, решта не рухається');
  eq([top(env)[0], undoT(env), P(env).getRange(PL(env).near + 1, 3).getValue()], ['До кінця місяця ще 4 платежі, 5 870 ₴', '↩ Скасувати: «Інтернет тест» 12.03: сплачено', false]); eq(undo(env), '↩ Скасовано: «Інтернет тест» 12.03: сплачено.');
  eq([jr(env, '[Регулярний] Інтернет тест')[0][2], undoT(env), list(env, 'near').map(x => x[0])], [REG, '', ['12.03 · Каса тест', '12.03 · Інтернет тест', '14.03 · Сусід тест']]); assert.strictEqual(world(env), w, 'усе як було');
  const j = env.ss.getSheetByName('Журнал'), o = env.ctx.readJournal_(env.ss).find(x => x.d.indexOf('[Регулярний] Каса тест: 03') === 0); j.getRange(o.row, 5).setValue(DONE); tick(env, PL(env).near); assert.ok(/Цього плану в «Журнал» вже немає/.test(res(env)), res(env)); eq(list(env, 'near').map(x => x[0]), ['18.03 · Хмара тест', '12.03 · Інтернет тест', '14.03 · Сусід тест']);
  later(env); eq(list(env, 'near').map(x => x[0]), ['12.03 · Інтернет тест', '14.03 · Сусід тест', '18.03 · Хмара тест'], 'за 10 хв знову за датою');
});

t('сума найближчого: лише цього разу; порожнє й не число не записуються; 0: каже, що робити; «Скасувати»', () => {
  const env = setup(), w = world(env), r = PL(env).near + 2; edit(env, r, 2, '1 640 грн'); eq([res(env), plans(env, 'Сусід тест').slice(0, 2), rule(env, 'Сусід тест')[0], list(env, 'near')[2]], ['✓ «Сусід тест» 14.03: цього разу 1 640 ₴. Щомісячну суму міняють у групі.', [['2027-03-14', 1640], ['2027-04-14', 1430]], 1430, ['14.03 · Сусід тест', 1640]]);
  eq(undo(env), '↩ Скасовано: «Сусід тест» 14.03: 1 640 ₴.'); assert.strictEqual(world(env), w);
  edit(env, r, 2, ''); eq([res(env), list(env, 'near')[2][1]], ['Порожнє не записую. Більше не платите: впишіть 0.', 1430]); edit(env, r, 2, 'багато'); eq([res(env), list(env, 'near')[2][1]], ['«Сусід тест»: напишіть суму числом.', 1430]);
  edit(env, r, 2, 0); eq([res(env), list(env, 'near')[2][1]], ['Уже сплатили: галочка праворуч. Пропустити: «Змінити» внизу.', 1430]); assert.strictEqual(world(env), w);
});

t('сума в групі: змінює рядок щомісяця, плани й дату цілі; бюджет, раз на рік, дохід теж; 0: в архів з «плюс N ₴ на місяць»; «Скасувати» повертає все', () => {
  const env = setup(), w = world(env), d0 = goalDate(env), set = (name, v) => { const c = cell(env, name); edit(env, c.getRow(), 2, v); return res(env); };
  assert.ok(/^✓ «Хмара тест»: 340 ₴ → 2 340 ₴ на місяць\. Ціль далі на \d+ (день|дні|днів)\.$/.test(set('Хмара тест', '2 340')), res(env)); eq([rule(env, 'Хмара тест')[0], plans(env, 'Хмара тест')[0], cell(env, 'Хмара тест').getValue()], [2340, ['2027-03-18', 2340], 2340]); assert.ok(goalDate(env) > d0);
  undo(env); assert.strictEqual(world(env), w); eq(goalDate(env), d0);
  set('Їжа тест', 16100); eq([rule(env, 'Їжа тест')[0], res(env).split('.')[0]], [16100, '✓ «Їжа тест»: 17 400 ₴ → 16 100 ₴ на місяць']); undo(env); assert.strictEqual(world(env), w);
  assert.ok(/^✓ «Страховка тест»: 4 300 ₴ → 4 700 ₴ раз на рік\./.test(set('Страховка тест', 4700)), res(env)); undo(env); assert.strictEqual(world(env), w);
  assert.ok(/^✓ «Аванс тест»: 26 000 ₴ → 27 400 ₴ на місяць\. Ціль ближче на/.test(set('Аванс тест', 27400)), res(env)); undo(env); assert.strictEqual(world(env), w);
  assert.ok(/^✓ «Інтернет тест» закрито: плюс 390 ₴ на місяць\./.test(set('Інтернет тест', 0)), res(env)); eq([rule(env, 'Інтернет тест')[3], plans(env, 'Інтернет тест'), list(env, 'arch').some(x => x[0] === 'Інтернет тест / вимкнено 10.03.2027'), list(env, 'bills')], ['ні', [], true, [['Оренда тест · 3-го ✓', 14300], ['✓ Інтернет тест: в архіві', ''], ['Хмара тест · 18-го', 340], ['Страховка тест · раз на рік, 14 квітня', 4300]]], 'сусідні рядки не зсунулись');
  undo(env); assert.strictEqual(world(env), w); eq(list(env, 'bills')[1], ['Інтернет тест · 12-го', 390], 'повернувся на своє місце'); set('Хмара тест', 340); eq(rule(env, 'Хмара тест')[0], 340, 'та сама сума: нічого');
  set('Хмара тест', 'ой'); eq([res(env), cell(env, 'Хмара тест').getValue()], ['«Хмара тест»: напишіть суму числом.', 340]);
});

t('борг: «лишилось» це звірка з банком: угорі одразу «✓» і «Скасувати», нічого не перемальовується; дату цілі рахує запуск за хвилину; 0: борг закрито; борг без платежу: спершу платіж', () => {
  const env = setup({ reg: [['Позика тест', PARTS, '', 15, M, '2027-03-08', '', '', 'так', '', 'розстрочка', 8400, '']] }), w = world(env), r = rowOf(env, 'Диван'), d0 = goalDate(env), before = list(env, 'debts').length;
  edit(env, r, 2, '9 650'); eq([res(env), undoT(env), sp(P(env).getRange(r, 1).getValue()), JSON.parse(env.docProps.getProperty('reg_bank'))['Диван'].v, list(env, 'debts').length], ['✓ «Диван»: лишилось 9 650 ₴. Дату цілі порахую за хвилину.', '↩ Скасувати: «Диван»: лишилось 9 650 ₴', '✓ Диван / звірено', 9650, before]); eq(P(env).getRange(r, 4).getValue().charAt(0), '!');
  assert.ok(env.triggers.some(x => x.getHandlerFunction() === 'mbsSoon'), 'решту порахує запуск за хвилину'); sync(env); eq([P(env).getRange(r, 1, 1, 2).getValues()[0].map(sp), head(env, 'debts')[0], head(env, 'fill')[0], rowOf(env, 'Диван')], [['Диван / 1 930 ₴ · 5-го ✓ · до серпня', 9650], 'Борги й частини · 5', '✍️ Доповнити · 2', r], 'за хвилину рядок уже з новим строком, а з місця не зрушив');
  later(env); assert.ok(rowOf(env, 'Диван') > r, 'за 10 хв без правок: за датою, серед решти'); eq(left(env, 'Диван'), 9650);
  eq(undo(env), '↩ Скасовано: «Диван»: лишилось 9 650 ₴.'); assert.strictEqual(world(env), w); eq(goalDate(env), d0);
  edit(env, rowOf(env, 'Диван'), 2, '?'); eq([res(env), undoT(env)], ['Напишіть суму числом.', '']);
  // слово разом з числом чи замість нього: ще й нова назва
  later(env); edit(env, rowOf(env, 'Диван'), 2, 'софа 5 100'); eq([res(env), rule(env, 'Диван'), left(env, 'Софа'), sp(P(env).getRange(rowOf(env, 'Софа'), 1).getValue())], ['✓ «Софа»: лишилось 5 100 ₴. Дату цілі порахую за хвилину.', null, 5100, '✓ Софа / звірено']); undo(env); assert.strictEqual(world(env), w);
  later(env); edit(env, rowOf(env, 'Диван'), 2, 'софа'); eq([res(env), left(env, 'Софа'), undoT(env)], ['✓ «Диван»: тепер «Софа».', 5790, '↩ Скасувати: «Диван»: тепер «Софа»']); undo(env); assert.strictEqual(world(env), w);
  // «4 з 6»: сплачено стільки платежів; не ті шість: просить число
  later(env); eq([sp(edit(env, rowOf(env, 'Диван'), 2, '4 з 6')) || res(env), left(env, 'Диван')], ['✓ Диван: сплачено 4 з 6 · лишилось 3 860 ₴. Дату цілі порахую за хвилину.', 3860]); sync(env); eq([list(env, 'debts').some(x => x[0] === 'Диван / 1 930 ₴ · 5-го ✓ · до травня' && x[1] === 3860), list(env, 'fill').some(x => /Диван/.test(x[0]))], [true, false], 'рядок лишився у своїй групі'); undo(env); assert.strictEqual(world(env), w);
  later(env); edit(env, rowOf(env, 'Диван'), 2, '3 з 10'); eq([res(env), left(env, 'Диван')], ['Напишіть, скільки лишилось сплатити, числом.', 5790]);
  // борг без платежу: жовта клітинка питає платіж
  later(env); eq(list(env, 'fill').find(x => /^Позика/.test(x[0])), ['Позика тест / який платіж на місяць?', '']); edit(env, rowOf(env, 'Позика тест'), 2, 1400); eq([rule(env, 'Позика тест')[0], res(env).split('.')[0]], [1400, '✓ «Позика тест»: 1 400 ₴ на місяць']); assert.ok(plans(env, 'Позика тест').length > 0); undo(env); assert.strictEqual(world(env), w);
  // 0: сплатили весь
  edit(env, rowOf(env, 'Диван'), 2, 0); assert.ok(/^✓ «Диван» закрито: плюс 1 930 ₴ на місяць\. Ціль ближче на/.test(res(env)), res(env)); eq([rule(env, 'Диван')[6], plans(env, 'Диван'), list(env, 'arch').some(x => x[0] === 'Диван / закрито 10.03.2027')], ['2027-03-10', [], true]); undo(env); assert.strictEqual(world(env), w); assert.ok(plans(env, 'Диван').length > 0);
});

t('«Доступно в Mono»: на «Регулярні» з днем, поруч що за таблицею; загального ще немає: доступне плюс зайняте; «Скасувати»; число на ліміті рахує таблиця', () => {
  const env = setup(), r = PL(env).g.debts.first + 1, c = () => P(env).getRange(r, 2); eq([P(env).getRange(r, 4).getValue(), c().getNumberFormat()], ['lim|5|', '#,##0" · дата?"'], 'дня ще не знаємо');
  edit(env, r, 2, '18 400'); assert.ok(/^✓ Доступно в Mono: 18 400 ₴\. За таблицею вільно 28 380 ₴: звірте, скільки лишилось за боргами\.$/.test(res(env)), res(env)); eq([R(env).getRange('X5:Y5').getValues()[0], R(env).getRange('Y5').getNumberFormat(), c().getValue(), c().getNumberFormat()], [[60000, 18400], '#,##0" · 10.03"', 18400, '#,##0" · 10.03"']);
  eq(undo(env), '↩ Скасовано: «Доступно» 18 400 ₴.'); eq(R(env).getRange('X5:Y5').getValues()[0], [60000, 17000]);
  R(env).getRange('X5:Y5').setValues([['', '']]); later(env); eq(list(env, 'debts')[1], ['Ліміт Mono на частини / скільки «Доступно» в Mono?', '']); edit(env, r, 2, 21000); eq(R(env).getRange('X5:Y5').getValues()[0], [52620, 21000], 'зайнято 31 620'); assert.ok(/^✓ Доступно в Mono: 21 000 ₴\.$/.test(res(env)), res(env));
  undo(env); eq(R(env).getRange('X5:Y5').getValues()[0], ['', '']);
});

t('накопичення: банку Mono пише скрипт, депозит ви; день оновлення ставиться сам; «Скасувати»', () => {
  const env = setup(), w = world(env); edit(env, rowOf(env, 'Депозит'), 2, 27300); eq([R(env).getRange('Y18').getValue(), Object.prototype.toString.call(R(env).getRange('AC18').getValue()), res(env).split('.')[0]], [27300, '[object Date]', '✓ «Депозит»: 27 300 ₴']); undo(env); assert.strictEqual(world(env), w);
  edit(env, rowOf(env, 'Авто'), 2, 99); eq([res(env), cell(env, 'Авто').getValue(), R(env).getRange('Y17').getValue()], ['Це рахує таблиця: повернув, як було.', 14300, 14300]);
});

t('архів: галочка повертає вимкнене, закрите датою й те, де минув строк; сплачене повністю повертає лише нова цифра; «Скасувати» знову ховає', () => {
  const env = setup(), w = world(env), back = name => { tick(env, rowOf(env, name)); return res(env); };
  assert.ok(/^↩ «Музика тест» знову в списку\./.test(back('Музика тест'))); eq([rule(env, 'Музика тест')[3], plans(env, 'Музика тест').length > 0, list(env, 'bills').some(x => /^Музика тест/.test(x[0]))], ['так', true, true]); undo(env); assert.strictEqual(world(env), w); assert.ok(list(env, 'arch').some(x => /^Музика тест/.test(x[0])));
  back('Гурток тест'); eq([rule(env, 'Гурток тест')[2], plans(env, 'Гурток тест')[0]], ['', ['2027-04-09', 2100]]); undo(env); eq(rule(env, 'Гурток тест')[2], '2027-01-31'); assert.strictEqual(world(env), w);
  // борг закрито датою, а сплачено не все: повертається з тим, що лишилось
  back('Навушники тест'); eq([rule(env, 'Навушники тест')[6], left(env, 'Навушники тест')], ['', 5400]); undo(env); eq(rule(env, 'Навушники тест')[6], '2027-01-25'); assert.strictEqual(world(env), w);
  // сплачено все: без цифри повертати нічого
  const full = setup({ reg: [['Чайник тест', PARTS, 400, 5, M, '2026-12-05', '', '', 'так', '', 'частинами', 1200, 0]], facts: FACTS.concat(['01', '02', '03'].map(m => ['2027-' + m + '-05', 400, PARTS, '[Регулярний] Чайник тест: ' + m + '.2027'])) }), f = world(full);
  assert.ok(list(full, 'arch').some(x => x[0] === 'Чайник тест / сплачено у березні 2027'), JSON.stringify(list(full, 'arch'))); tick(full, rowOf(full, 'Чайник тест')); eq([res(full), world(full) === f], ['«Чайник тест»: сплачено все. Винні ще: впишіть поруч, скільки.', true]);
  edit(full, rowOf(full, 'Чайник тест'), 2, 640); eq([left(full, 'Чайник тест'), list(full, 'debts').some(x => /^Чайник тест/.test(x[0]))], [640, true]); undo(full); assert.strictEqual(world(full), f); assert.ok(list(full, 'arch').some(x => /^Чайник тест/.test(x[0])));
});

t('місце скінчилось: закрите й вимкнене переїжджає на «🗄 Закриті борги», у списку архіву лишається, звідти повертається (рядок знову на «Регулярних»); чинного, прикладів і недавно закритих боргів не чіпає', () => {
  const env = setup({ reg: Array.from({ length: 33 }, (x, i) => ['Рядок ' + (i + 1), 'Підписки', 91 + i, 2, M]) }); eq(env.ctx.regRoomN_(env.ss), 0); const n0 = list(env, 'arch').length;
  eq(env.ctx.regArchive_(env.ss).sort(), ['Гурток тест', 'Музика тест', 'Навушники тест']); eq([env.ctx.regRoomN_(env.ss), rule(env, 'Музика тест')], [3, null]); later(env); eq([list(env, 'arch').length, head(env, 'arch')[0]], [n0, 'Архів · 3']); assert.ok(list(env, 'arch').some(x => x[0] === 'Музика тест / в архіві з 10.03.2027'));
  const w = world(env); tick(env, rowOf(env, 'Музика тест')); eq([rule(env, 'Музика тест').slice(0, 4), plans(env, 'Музика тест').length > 0, env.ss.getSheetByName(ARCH).getRange('A4:B6').getValues().filter(r => /^↩ повернуто/.test(r[0])).map(r => r[1])], [[170, 5, '', 'так'], true, ['Музика тест']]); eq(head(env, 'arch')[0], 'Архів · 2');
  undo(env); eq([rule(env, 'Музика тест'), head(env, 'arch')[0]], [null, 'Архів · 3']); assert.strictEqual(world(env), w);
  // борг, закритий тиждень тому, місця не звільняє; звільнений щойно місцем користується нова покупка (test_newparts.js)
  const e2 = setup({ rules: Array.from({ length: 49 }, (x, i) => ['Рядок ' + (i + 1), 'Підписки', 91 + i, 2, M]), reg: [['Свіжий тест', PARTS, 900, 25, M, '2026-08-25', '', '', 'так', '', 'частинами', 5400, 0, '', '', '2027-03-03']], facts: [], sav: false }); eq(e2.ctx.regArchive_(e2.ss), []);
  // закрили зайве й воно вже в архіві: «Скасувати» каже, де шукати
  edit(e2, rowOf(e2, 'Рядок 9'), 2, 0); eq(e2.ctx.regArchive_(e2.ss), ['Рядок 9']); eq(undo(e2), '«Рядок 9» уже в «Архіві»: поверніть там галочкою.'); tick(e2, rowOf(e2, 'Рядок 9')); eq(rule(e2, 'Рядок 9').slice(0, 4), [99, 2, '', 'так']);
});

t('«Регулярні» сховані; остання галочка показує й ховає; «🗂 Усі аркуші» показує теж; після перестановки вкладок вибір лишається', () => {
  const env = setup({ open: false }), y = PY(env), hid = () => R(env).isSheetHidden(), all = v => { const c = env.ss.getSheetByName('Налаштування').getRange(44 + K(env.ctx, 'MODS').findIndex(m => m.id === 'service'), 2); c.setValue(v); env.ctx.mbsEdit({ range: c }); }; eq(hid(), true); tick(env, y.show); eq(hid(), false); env.ctx.sheetsVisibility_(env.ss); eq(hid(), false, 'ваш вибір'); tick(env, y.show, false); eq(hid(), true); all('так'); eq(hid(), false); all('ні'); eq(hid(), true);
  assert.ok(/^Показати «Регулярні»: .*Рядків 18 з 50$/.test(sp(P(env).getRange(y.show, 1).getValue())), sp(P(env).getRange(y.show, 1).getValue()));
});

t('«Змінити»: у списку лише чинні рядки; «можна переносити» ставить «так» на «Регулярних»; платіж банку й бюджет ні', () => {
  const env = setup(), y = PY(env), names = P(env).getRange(y.which, 2).getDataValidation().getCriteriaValues()[0], go = (a, b, c) => { edit(env, y.which, 2, a); edit(env, y.what, 2, b); if (c !== undefined) edit(env, y.val, 2, c); const s = sp(P(env).getRange(y.chSay, 1).getValue()); tick(env, y.go); return [s, res(env)]; };
  eq([names.length, ['Музика тест', 'Гурток тест', 'Навушники тест'].some(x => names.indexOf(x) >= 0), names.indexOf('Диван') >= 0], [14, false, true]); const w = world(env);
  eq(go('Хмара тест', 'можна переносити'), ['Дата цілі та сама. Поставте галочку, і зроблю.', '✓ «Хмара тест» можна переносити: забракне грошей до зарплати, і таблиця порадить сплатити його після неї.']); eq(rule(env, 'Хмара тест')[7], 'так'); undo(env); eq(rule(env, 'Хмара тест')[7], ''); assert.strictEqual(world(env), w);
  eq([go('Диван', 'можна переносити')[0], go('Їжа тест', 'можна переносити')[0]], ['Платіж банку, бюджет чи дохід переносити не можна.', 'Платіж банку, бюджет чи дохід переносити не можна.']); eq(list(env, 'arch').length, 4);
});

t('кілька клітинок разом (вставили з буфера), клітинки рахунку таблиці й порожні рядки: нічого зайвого не записується; рядок «Регулярних» переїхав: правка знаходить його за назвою', () => {
  const env = setup(), w = world(env), r = PL(env).g.bills.first, c = P(env).getRange(r, 2, 3, 1); c.setValues([[14900], ['ой'], [370]]); env.ctx.mbsEdit({ range: c, source: env.ss }); kit.recalc(env); eq([rule(env, 'Оренда тест')[0], rule(env, 'Інтернет тест')[0], rule(env, 'Хмара тест')[0]], [14900, 390, 370]); assert.ok(/^2 з 3 записано\./.test(res(env)), res(env)); eq(list(env, 'bills').map(x => x[1]), [14900, 390, 370, 4300]);
  const e2 = setup(), w2 = world(e2); edit(e2, PL(e2).g.bills.head, 2, 5); edit(e2, PL(e2).g.bills.first + 20, 2, 5); edit(e2, 2, 1, 'моя нотатка'); assert.strictEqual(world(e2), w2); assert.strictEqual(w2, w); sync(e2); eq([head(e2, 'bills')[1], top(e2)[0]], [15388, 'До кінця місяця ще 5 платежів, 6 260 ₴'], 'наступна синхронізація повертає');
  // рядки «Регулярних» поміняли місцями, а список на вкладці ще старий
  const e3 = setup(), a = R(e3).getRange('A8:P8').getValues(), b = R(e3).getRange('A9:P9').getValues(); R(e3).getRange('A8:P8').setValues(b); R(e3).getRange('A9:P9').setValues(a); kit.recalc(e3); const row = rowOf(e3, 'Хмара тест'); edit(e3, row, 2, 410); eq([rule(e3, 'Хмара тест')[0], rule(e3, 'Інтернет тест')[0]], [410, 390]);
});

t('«Скасувати» повертає й те, що ви змінили лише цього місяця: сума плану після «сплачено», закриття й нової суми рядка та сама; перенесений платіж людині стає на свій день', () => {
  const env = setup(), y = PY(env), near = PL(env).near + 2, go = (a, b, c) => { edit(env, y.which, 2, a); edit(env, y.what, 2, b); if (c !== undefined) edit(env, y.val, 2, c); tick(env, y.go); }; edit(env, near, 2, 1640); const w = world(env); eq(plans(env, 'Сусід тест')[0], ['2027-03-14', 1640]);
  tick(env, near); eq(jr(env, '[Регулярний] Сусід тест: 03')[0].slice(1), [1640, DONE]); undo(env); assert.strictEqual(world(env), w, 'після «сплачено»');
  go('Сусід тест', 'закрити'); eq(plans(env, 'Сусід тест'), []); undo(env); assert.strictEqual(world(env), w, 'після закриття'); go('Сусід тест', 'нова сума', 1380); eq(plans(env, 'Сусід тест')[0][1], 1380); undo(env); assert.strictEqual(world(env), w, 'після нової суми');
  go('Сусід тест', 'пропустити найближчий'); eq([plans(env, 'Сусід тест')[0], undoT(env)], [['2027-04-14', 1640], '↩ Скасувати: «Сусід тест»: платіж 14.03 перенесено на 14.04, того місяця їх буде два']); undo(env); assert.strictEqual(world(env), w, 'після перенесення'); sync(env); assert.strictEqual(world(env), w);
  edit(env, rowOf(env, 'Сусід тест'), 2, 13); sync(env); eq(plans(env, 'Сусід тест')[0], ['2027-03-14', 13]); undo(env); assert.strictEqual(world(env), w, 'після звірки, що змінила графік');
  // «мені винні»: план чекає, а дату ви перенесли самі
  go('Олег тест', 'пропустити найближчий'); const w2 = world(env); eq(jr(env, '[Регулярний] Олег тест: 03')[0][0], '2027-04-20'); edit(env, rowOf(env, 'Олег тест'), 2, 910); sync(env); undo(env); assert.strictEqual(world(env), w2, 'і в боргу, який повертають вам');
});

t('список стоїть на місці, доки правите: наявні рядки не рухаються, зниклий лишає «в архіві», нові в кінець; найближчі: на звільнене місце наступний план', () => {
  const c = makeEnv({}).ctx, r = (text, key, v) => [text, v === undefined ? 1 : v, key], gone = s => 'ГОНЕ ' + s[0];
  eq([c.plSame_('!left|3|Диван'), c.plSame_('sum|9|Диван'), c.plSame_('lim|5|2027-03-10'), c.plSame_('sav|18|Депозит'), c.plSame_('old|4|Диван'), c.plSame_('gone|pay|Диван'), c.plSame_('near|2027-03-12~390~Зв~[Р] Диван'), c.plSame_('')], ['pay|Диван', 'pay|Диван', 'lim|5', 'sav|18', 'arch|Диван', 'pay|Диван', 'near|2027-03-12~Зв~[Р] Диван', '']);
  const shown = [r('А', 'sum|1|А'), r('Б', 'pay|2|Б', ''), r('В', 'sum|3|В')]; eq(c.plHold_(shown, [r('В нове', 'sum|1|В', 7), r('Г', 'sum|5|Г'), r('Б', 'left|2|Б', 90)], false, gone), [['ГОНЕ А', '', 'gone|pay|А'], r('Б', 'left|2|Б', 90), r('В нове', 'sum|1|В', 7), r('Г', 'sum|5|Г')]);
  eq(c.plHold_([['ГОНЕ А', '', 'gone|pay|А'], shown[1]], [r('А', 'sum|7|А'), shown[1]], false, gone), [r('А', 'sum|7|А'), shown[1]], 'повернули: на своє місце'); eq(c.plHold_(shown.slice(0, 2), [shown[1], shown[2]], true, gone), [shown[2], shown[1]]); eq(c.plHold_(shown.slice(0, 2), [shown[1]], true, gone), [['ГОНЕ А', '', 'gone|pay|А'], shown[1]]);
});

t('швидкі дотики: рядок щойно став іншим: перепитує, а не закриває чужий платіж; цифру, яку оновлення затерло, бере з самої правки; таблиця зайнята: нічого не записано й каже про це', () => {
  const env = setup(), r = PL(env).near + 1, w = world(env); tick(env, r); const w1 = world(env); eq(list(env, 'near')[1][0], '18.03 · Хмара тест'); env.fast = true;
  tick(env, r); eq([res(env), P(env).getRange(r, 3).getValue(), list(env, 'near')[1][0]], ['Список щойно оновився: гляньте на рядок і повторіть.', false, '18.03 · Хмара тест']); assert.strictEqual(world(env), w1, 'Хмару не закрито'); edit(env, r, 2, 77); eq([res(env), list(env, 'near')[1][1]], ['Список щойно оновився: гляньте на рядок і повторіть.', 340]); assert.strictEqual(world(env), w1);
  env.fast = false; tick(env, r); eq(jr(env, '[Регулярний] Хмара тест')[0][2], DONE, 'роздивились і торкнулись ще раз'); undo(env); assert.strictEqual(world(env), w1);
  // синхронізація за розкладом повернула стару цифру раніше, ніж дійшла черга до правки: беремо вписане з події
  const c = cell(env, 'Оренда тест'); clock(env, env.now + 60000); env.ctx.mbsEdit({ range: c, source: env.ss, oldValue: '14300', value: '14800' }); kit.recalc(env); eq([rule(env, 'Оренда тест')[0], cell(env, 'Оренда тест').getValue()], [14800, 14800]); undo(env); assert.strictEqual(world(env), w1);
  // дотик був до оновлення списку, а черга дійшла після нього: ключ прочитано вчасно, тож закривається саме той платіж
  const z = env.ctx.plRead_(P(env), { range: P(env).getRange(PL(env).near, 3), value: 'TRUE' }); eq([z.moved, z.v[0][2], sp(z.v[0][0])], [[], true, '12.03 · Каса тест']);
  eq(['6600.5', '14800', '1 640 грн', '2,7 тис'].map(x => env.ctx.plRead_(P(env), { range: c, value: x }).v[0][1]).map(x => env.ctx.goalSum_(x).v), [6600.5, 14800, 1640, 2700]); eq(env.ctx.plRead_(P(env), { range: c, value: 'багато' }).v[0][1], 14300, 'не число, а клітинку вже повернуто: нічого не міняємо');
  // іде імпорт: чекали й не дочекались
  env.opts.lockBusy = true; edit(env, rowOf(env, 'Оренда тест'), 2, 15100); eq([res(env), rule(env, 'Оренда тест')[0]], ['Таблиця зайнята, нічого не записано. Повторіть за хвилину.', 14300]); tick(env, PL(env).near); env.opts.lockBusy = false; assert.strictEqual(world(env), w1); sync(env); eq([cell(env, 'Оренда тест').getValue(), P(env).getRange(PL(env).near, 3).getValue()], [14300, false], 'наступна синхронізація повертає, як було'); assert.ok(w !== w1);
});

t('кілька правок поспіль: плани перераховує остання; «Додати» двічі: другого такого самого платежу немає', () => {
  const env = setup(), y = PY(env); let n = 0; env.ctx.__sync = () => { n++; }; K(env.ctx, '(() => { const f = regPlansSync_; regPlansSync_ = function () { __sync(); return f.apply(this, arguments); }; })()');
  const put = K(env.ctx, 'plSum_'); env.ctx.__put = put; K(env.ctx, 'plSum_ = function () { const r = __put.apply(this, arguments); PropertiesService.getDocumentProperties().setProperty("pay_seq", "новіша правка"); return r; }');
  edit(env, rowOf(env, 'Хмара тест'), 2, 410); eq([n, rule(env, 'Хмара тест')[0], res(env), env.triggers.some(x => x.getHandlerFunction() === 'mbsSoon')], [0, 410, '✓ «Хмара тест»: 340 ₴ → 410 ₴ на місяць.', true], 'записано, а рахувати лишили наступній');
  K(env.ctx, 'plSum_ = __put'); edit(env, rowOf(env, 'Інтернет тест'), 2, 430); eq([n, plans(env, 'Хмара тест')[0][1], plans(env, 'Інтернет тест')[0][1]], [1, 410, 430]);
  tick(env, y.head); [['name', 'Спорт тест'], ['sum', 610], ['day', 21]].forEach(x => edit(env, y[x[0]], 2, x[1])); tick(env, y.add); tick(env, y.add); const names = R(env).getRange('A5:A54').getValues().map(x => x[0]).filter(x => /^Спорт/.test(x)); eq([names, sp(P(env).getRange(y.say, 1).getValue()), P(env).getRange(y.add, 3).getValue()], [['Спорт тест'], 'Ще впишіть: Назва.', false]);
});

t('форма, поки чекаємо черги: записується те, що було в мить дотику, а вписане далі лишається; той самий дотик двічі записується раз; «Зробити» стосується платежу, який було обрано', () => {
  const env = setup(), y = PY(env), lock = f => { let once = f; env.ctx.LockService.getScriptLock = () => ({ tryLock: () => { if (once) { const g = once; once = null; g(); } return true; }, releaseLock: () => {} }); }, regs = s => R(env).getRange('A5:A54').getValues().map(x => x[0]).filter(x => x.indexOf(s) === 0), fill = name => [['name', name], ['sum', 610], ['day', 21]].forEach(x => edit(env, y[x[0]], 2, x[1])), form = () => P(env).getRange(y.name, 2, 6, 1).getValues();
  tick(env, y.head); fill('Спорт тест'); lock(() => P(env).getRange(y.name, 2).setValue('Танці тест')); tick(env, y.add); eq([regs('Спорт'), regs('Танці'), form()[0][0], res(env)], [['Спорт тест'], [], 'Танці тест', '✓ Додано: «Спорт тест», 610 ₴, 21-го · Спорт.']);
  fill('Йога тест'); const sig = JSON.stringify(form()); lock(() => { env.docProps.setProperty('pay_done', JSON.stringify({ sig: sig, t: env.now + 5000 })); P(env).getRange(y.name, 2, 6, 1).setValues(Array(6).fill([''])); }); tick(env, y.add); eq([regs('Йога'), P(env).getRange(y.add, 3).getValue()], [[], false], 'перший дотик уже записав');
  edit(env, y.which, 2, 'Хмара тест'); edit(env, y.what, 2, 'закрити'); lock(() => P(env).getRange(y.which, 2).setValue('Оренда тест')); tick(env, y.go); eq([rule(env, 'Хмара тест')[3], rule(env, 'Оренда тест')[3], P(env).getRange(y.which, 2).getValue()], ['ні', 'так', 'Оренда тест']);
});

t('видалили рядок вкладки: правка в зсунутій вкладці нічого не записує, а найближчий запуск ставить її заново, форма й розгорнуте лишаються; вкладку іншої версії чи без неї не чіпаємо; Google не відповів: каже спробувати ще раз', () => {
  const env = setup(), w = world(env), y = PY(env), S = P(env); edit(env, y.name, 2, 'Чернетка тест'); S.deleteRows(8, 1); edit(env, PL(env).near, 2, 77); assert.strictEqual(world(env), w); assert.ok(env.triggers.some(x => x.getHandlerFunction() === 'mbsSoon'));
  sync(env); eq([env.ctx.payLaid_(S), list(env, 'near').length, list(env, 'bills').length, P(env).getRange(y.name, 2).getValue()], [true, 3, 4, 'Чернетка тест']); assert.strictEqual(world(env), w);
  S.getRange(PL(env).allHead, 1).setValue('щось інше'); env.docProps.setProperty('mbs_version', '1.0.1'); env.ctx.payDraw_(env.ss); eq(S.getRange(PL(env).allHead, 1).getValue(), 'щось інше', 'код щойно змінився: чекаємо крок таблиці'); env.docProps.setProperty('mbs_version', K(env.ctx, 'TEMPLATE_VERSION')); env.ss.deleteSheet(P(env)); sync(env); assert.strictEqual(world(env), w);
  const e2 = setup(), c = P(e2).getRange(PL(e2).near, 2); K(e2.ctx, 'plOnce_ = () => { throw new Error("Service Spreadsheets failed"); }'); c.setValue(77); e2.ctx.mbsEdit({ range: c, source: e2.ss }); eq(res(e2), 'Не вийшло. Спробуйте ще раз за хвилину.'); sync(e2); eq(list(e2, 'near')[0][1], 1230, 'наступний запуск повертає список');
  K(e2.ctx, '(() => { const f = regPlansSync_; let bad = 1; regPlansSync_ = function () { if (bad) { bad = 0; throw new Error("Service Spreadsheets timed out"); } return f.apply(this, arguments); }; })()'); edit(e2, rowOf(e2, 'Хмара тест'), 2, 410); eq([res(e2), rule(e2, 'Хмара тест')[0]], ['✓ «Хмара тест»: 340 ₴ → 410 ₴ на місяць.', 410], 'записано, хоч перерахунок упав'); sync(e2); eq(plans(e2, 'Хмара тест')[0][1], 410);
});

t('крок 66 на таблиці з 1.0.1: «➕ Платіж» стає «💳 Платежі», вписане у форму лишається, «Регулярні» сховано, рядки, журнал і дата цілі ті самі; вдруге нічого', () => {
  const env = setup({ open: false }), c = env.ctx, ss = env.ss, w = world(env); ss.deleteSheet(P(env)); ['pay_vis', 'pay_off', 'pay_names', 'lim_day'].forEach(k => env.docProps.deleteProperty(k));
  // будова 1.0.1: форма з 7-го рядка, далі «Змінити» й звірка боргів
  const o = ss.insertSheet(OLD, 1); o.getRange(1, 1).setValue('➕ Платіж'); o.getRange(5, 1, 9, 2).setValues([['Що додаєте', 'Разова витрата'], ['На що', 'подарунок тест'], ['Сума', 640], ['', ''], ['', ''], ['Коли (дата)', env.D('2027-03-25')], ['Категорія', 'Подарунки'], ['Впишіть', ''], ['Додати', '']]); o.getRange(20, 1).setValue('🤝 Борги: скільки лишилось');
  R(env).showSheet(); R(env).getRange('Y5').setNumberFormat('#,##0" · 04.12"'); env.docProps.setProperty('schema_v', '65'); const g = ss.getSheetByName(GOAL), L = K(c, 'GL'); g.getRange(L.note, 1).setValue('дохід з «Регулярні»'); ss.getSheetByName('Журнал').getRange('K4').setNote('на «Регулярних»');
  const r = c.schemaRun_(ss); kit.recalc(env); eq([r.rep.err, r.rep.steps.map(x => x.v)], ['', [66, 67]]); const y = PY(env);
  eq([ss.getSheets().slice(0, 4).map(s => s.getName()), ss.getSheetByName(OLD), R(env).isSheetHidden()], [[GOAL, PAY, 'Журнал', REGS], null, true]); assert.strictEqual(world(env), w, 'жоден рядок не змінився');
  eq([P(env).getRange(y.kind, 2).getValue(), P(env).getRange(y.name, 2).getValue(), P(env).getRange(y.sum, 2).getValue(), P(env).getRange(y.cat, 2).getValue()], ['Разова витрата', 'подарунок тест', 640, 'Подарунки']);
  eq([top(env)[0], head(env, 'debts')[0], JSON.parse(env.docProps.getProperty('lim_day'))['5']], ['До кінця місяця ще 5 платежів, 6 260 ₴', 'Борги й частини · 4', '2026-12-04'], 'день «Доступно» взято з формату 1.0.1'); assert.ok(/Борги й частини: 4 · Рахунки й підписки: 4 · Бюджети: 2 · Собі й накопичення: 3 · Дохід: 3 · Архів: 3/.test(sp(r.rep.steps[0].lines.join(' '))), r.rep.steps[0].lines.join(' '));
  assert.ok(g.getRange(L.note, 1).getValue().indexOf(PAY) > 0 && ss.getSheetByName('Журнал').getRange('K4').getNote().indexOf(PAY) > 0, 'підписи вже про нову вкладку'); eq(c.schemaRun_(ss).ran, false);
  // код повертали на 1.0.1 і назад: є обидві вкладки, стара просто сховалась
  ss.insertSheet(OLD, 2); env.docProps.setProperty('schema_v', '65'); c.schemaRun_(ss); eq([ss.getSheetByName(OLD).isSheetHidden(), P(env).isSheetHidden()], [true, false]); assert.strictEqual(world(env), w);
});

console.log(n + ' tests passed');
