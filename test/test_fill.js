// «✍️ Доповнити» (1.2.0): «чайник 1 200» однією клітинкою: назва, скільки платежів, сплачено, лишилось; позика за платежем; нова назва рядка разом з усім, що на ній тримається; «Моє бачення»; крок 67.
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock'), kit = require('./perfkit');
const K = (c, s) => vm.runInContext(s, c);
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const TZ = 'Europe/Kiev', GOAL = '🎯 Мої цілі', LOG = 'Щоденник цілей', PAY = '💳 Платежі', REGS = 'Регулярні', FACT = '✅ факт', REG = '🔁 план регулярний', PARTS = 'Кредит / розстрочка', M = 'щомісяця', CARD = 'Розстрочка на картку';
const eq = (a, b, m) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), m), sp = s => (typeof s === 'string' ? s.replace(/\u00a0/g, ' ').replace(/\n/g, ' / ') : s);
const at = (k, hm) => Date.parse(k + 'T' + (hm || '10:00') + ':00+02:00');
const shop = (name, pay, day, from, o) => [name, PARTS, pay, day, M, from, '', '', 'так', '', 'частинами', '', 0, (o || {}).bank === undefined ? name : o.bank];
const RULES = [['Зарплата тест', 'Зарплата', 52000, 7, M], ['Оренда тест', 'Оренда житла', 14300, 3, M], ['Хмара тест', 'Підписки', 340, 18, M], shop('ФОП Приклад А.', 120, 4, '2027-02-04'), shop('Дім і Сад', 86.65, 11, '2027-01-11'), shop('ТЕХНОПРИКЛАД', 1640.5, 21, '2027-03-21')];
/** Операції банку: [дата, сума, опис] ; платіж покупки з тегом рядка. */
const pay = (k, sum, name, what) => [k, sum, PARTS, '[Регулярний] ' + name + ': ' + k.slice(5, 7) + '.' + k.slice(0, 4) + ' · ' + what, FACT, -sum, what];
const OPS = [pay('2027-02-04', 120, 'ФОП Приклад А.', 'Платіж ФОП Приклад А.'), pay('2027-03-04', 120, 'ФОП Приклад А.', 'Погашення ФОП Приклад А.'), pay('2027-02-11', 86.65, 'Дім і Сад', 'Погашення Дім і Сад')];

function setup(o) {
  o = o || {};
  const env = makeEnv({}); env.D = k => env.Utilities.parseDate(k + ' 00:00:00', TZ, 'yyyy-MM-dd HH:mm:ss');
  clock(env, at('2027-03-10')); env.ss.insertSheet('Аркуш1'); env.ctx.setupTemplate(); env.ss.getSheetByName('Налаштування').getRange('B4').setValue(env.D('2026-12-01'));
  const reg = R(env); reg.getRange(5, 1, 50, 9).setValues(Array.from({ length: 50 }, () => Array(9).fill(''))); reg.getRange(5, 11, 50, 6).setValues(Array.from({ length: 50 }, () => Array(6).fill(''))); reg.getRange(5, 1, 50, 1).setNotes(Array.from({ length: 50 }, () => ['']));
  (o.rules || RULES).concat(o.reg || []).forEach((x, i) => { const r = x.concat(Array(16 - x.length).fill('')).map(v => (/^\d{4}-\d\d-\d\d$/.test(v) ? env.D(v) : v)); if (r[8] === '') r[8] = 'так'; reg.getRange(5 + i, 1, 1, 9).setValues([r.slice(0, 9)]); reg.getRange(5 + i, 11, 1, 6).setValues([r.slice(10, 16)]); });
  const j = env.ss.getSheetByName('Журнал');
  (o.ops || OPS).forEach((x, i) => { j.getRange(5 + i, 1, 1, 5).setValues([[env.D(x[0]), x[1], x[2], x[3], x[4]]]); if (x[5] !== undefined) j.getRange(5 + i, 25, 1, 4).setValues([['b' + i, x[6], x[5], 4829]]); j.getRange(5 + i, 31).setValue(at(x[0]) + i); });
  if (o.goal !== false) { const g = G(env), L = GL(env); g.getRange(L.name, 2).setValue('Море'); g.getRange(L.sum, 2).setValue(180000); }
  kit.live(env); sync(env); sync(env);
  return env;
}
const clock = (env, x) => { env.now = x; kit.freeze(env, x); }, sync = env => { kit.recalc(env); env.ctx.regPlansSync_(env.ss); kit.recalc(env); }, later = env => { clock(env, env.now + 11 * 60000); sync(env); };
const R = env => env.ss.getSheetByName(REGS), P = env => env.ss.getSheetByName(PAY), G = env => env.ss.getSheetByName(GOAL), PL = env => K(env.ctx, 'PL'), PY = env => K(env.ctx, 'PY'), GL = env => K(env.ctx, 'GL'), prop = (env, k) => JSON.parse(env.docProps.getProperty(k) || 'null');
const edit = (env, sh, r, c, v) => { clock(env, env.now + 30000); const cell = sh.getRange(r, c), old = cell.getValue(); cell.setValue(v); env.ctx.mbsEdit({ range: cell, source: env.ss, oldValue: old === '' ? undefined : String(old), value: v === '' ? undefined : String(v) }); kit.recalc(env); };
const list = (env, id) => { const p = PL(env).g[id || 'fill'], s = P(env); return s.getRange(p.first, 1, p.max, 4).getValues().map((v, i) => [p.first + i, v]).filter(x => !s.isRowHiddenByUser(x[0])).map(x => [sp(x[1][0]), x[1][1]]); };
const head = (env, id) => sp(P(env).getRange(PL(env).g[id || 'fill'].head, 1).getValue()), res = env => sp(P(env).getRange(PY(env).res, 1).getValue());
const rowOf = (env, name) => { const v = P(env).getRange(1, 1, PL(env).end - 1, 4).getValues(), i = v.findIndex((r, k) => (k >= PL(env).allHead || k < PL(env).nearHead - 1) && String(r[3]).split('\t')[0].split('|')[2] === name); assert.ok(i >= 0, 'немає рядка ' + name); return i + 1; };
/** Вписати в жовту клітинку рядка → що сказала вкладка вгорі. */
const say = (env, name, v) => { edit(env, P(env), rowOf(env, name), 2, v); return res(env); }, undo = env => { edit(env, P(env), PY(env).undo, 3, true); return res(env); }, line = (env, name) => { const r = rowOf(env, name), v = P(env).getRange(r, 1, 1, 2).getValues()[0]; return [sp(v[0]), v[1], P(env).getRange(r, 2).getNumberFormat()]; };
/** Рядок «Регулярних»: [платіж, всього, назва в банку, закрито] */
const rule = (env, name) => { const v = R(env).getRange('A5:P54').getValues().find(r => r[0] === name); return v ? [v[2], v[11], v[13], v[15]] : null; };
const debt = (env, name) => { const c = env.ctx.regCalc_(env.ss), r = c.rules.find(x => x.name === name), s = r && c.w.state[r.i]; return s ? [s.nPaid, s.left, s.last] : null; };
const tags = (env, name) => env.ctx.readJournal_(env.ss).filter(o => !o.blank && o.d.indexOf('[Регулярний] ' + name + ':') === 0).length;
const world = env => JSON.stringify([R(env).getRange('A5:P54').getValues().map(r => r.slice(0, 9).concat(r.slice(10)).join('|')).sort(), R(env).getRange('A5:A54').getNotes().join(), env.ctx.readJournal_(env.ss).filter(o => !o.blank).map(o => [o.key, o.b, o.c, o.d, o.e].join('|')).sort(), prop(env, 'reg_bank') || {}, prop(env, 'loan_ids') || {}, prop(env, 'goal_state') && prop(env, 'goal_state').date]);

/* ---------- чисті функції ---------- */

t('вписане як у банку: назва й ціна разом, у будь-якому порядку, з пробілами в тисячах, копійками й «грн»; «лишилось 500»; лише число чи лише назва', () => {
  const c = makeEnv({}).ctx, one = v => { const x = c.fillRead_(v)[0]; return x ? [x.name, x.price, x.left] : null; };
  eq(['чайник 1200', 'чайник 1 200', '1 200 чайник', 'чайник за 1 200,50 грн', 'чайник, 1.200 ₴', 'Подарунок мамі: 1200', '2 лампи 640', 'диск 8tb 3 900', 1200, '1 200', 'чайник'].map(one),
    [['Чайник', 1200, null], ['Чайник', 1200, null], ['Чайник', 1200, null], ['Чайник', 1200.5, null], ['Чайник', 1200, null], ['Подарунок мамі', 1200, null], ['2 лампи', 640, null], ['Диск 8tb', 3900, null], ['', 1200, null], ['', 1200, null], ['Чайник', null, null]]);
  eq(['лишилось 588', 'чайник залишок 1 082,46', '640 лишилось', 'чайник 1 200 лишилося 960', 'ще 640', 'залишилось: 500 ₴'].map(one), [['', null, 588], ['Чайник', null, 1082.46], ['', null, 640], ['Чайник', 1200, 960], ['', null, 640], ['', null, 500]]);
  eq(['ноутбук 15 лишилось 640', 'чайник 1 200 лишилось 640'].map(v => { const x = c.fillPick_(v, 95); return [x.name, x.price, x.left]; }), [['Ноутбук 15', null, 640], ['Чайник 1 200', null, 640]], 'число, що не ділиться, лишається в назві');
  eq(['', '?', 'так', 'не знаю', null, '…', 'лишилось'].map(one), [null, null, null, null, null, null, null]);
  // «Телефон 15 999» це 15 999 чи «Телефон 15» за 999: вирішує платіж
  eq([1599.9, 99.9].map(p => { const x = c.fillPick_('телефон 15 999', p); return [x.name, x.price, x.n]; }), [['Телефон', 15999, 10], ['Телефон 15', 999, 10]]);
  eq(['iPhone 15', 'чайник [синій]*?', '=SUM(A1)', '«Лампа»: нова · жовта', '-+ @ лампа', 'о'.repeat(60)].map(c.fillName_), ['iPhone 15', 'Чайник синій', 'SUM(A1)', 'Лампа нова жовта', 'Лампа', 'О' + 'о'.repeat(39)], 'без знаків, що ламають теги журналу й формули');
});

t('ціна ділиться на платіж: копійки округлює банк; не ділиться, це сам платіж чи нічого: каже чому; «Розстрочка на картку»: скільки місяців, видно з платежу з комісією', () => {
  const c = makeEnv({}).ctx; eq([[1200, 120], [1039.8, 86.65], [1040, 86.65], [1249, 83.27], [28999, 1449.95], [1050, 86.65], [120, 120], [125, 120], [99999, 120], [0, 120], [1200, 0]].map(x => c.fillN_(x[0], x[1])), [10, 12, 12, 15, 20, 0, 0, 0, 0, 0, 0]);
  eq(['лампа 1050', 'лампа 86,65', '', 'лампа 30'].map(v => sp(c.fillPick_(v, 86.65).err)), ['1 050 ₴ не ділиться на 86,65 ₴: 12 платежів це 1 039,80 ₴. Перевірте ціну або напишіть «лишилось 500»', 'це сам платіж, а треба повну ціну', 'напишіть назву й повну ціну: «чайник 1 200»', '30 ₴ не ділиться на 86,65 ₴. Перевірте ціну або напишіть «лишилось 500»']);
  eq([[7200, 2536.8], [7200, 1936.8], [9900, 3488.1], [7200, 2400], [0, 100], [7200, 0]].map(x => c.loanN_(x[0], x[1])), [3, 4, 3, 0, 0, 0]);
});

/* ---------- вкладка ---------- */

t('угорі лише те, чого бракує: сума платежу, день і продавець з виписки; група розгорнута; «Борги й частини» посилаються нагору; усе доповнено: групи немає, а нова покупка розгортає її знову', () => {
  const env = setup(), L = PL(env), S = P(env); eq([head(env), list(env)], ['✍️ Доповнити · 3', [['1 640,50 ₴ · 21-го / у виписці: ТЕХНОПРИКЛАД', ''], ['120 ₴ · 4-го / у виписці: ФОП Приклад А.', ''], ['86,65 ₴ · 11-го / у виписці: Дім і Сад', '']]]);
  assert.ok(/назву й повну ціну разом: «чайник 1 200»/.test(sp(S.getRange(L.g.fill.hint, 1).getValue())) && L.g.fill.head < L.nearHead && !S.isRowHiddenByUser(L.g.fill.hint)); eq(line(env, 'Дім і Сад')[2], '@', 'клітинка текстом: «12.05» не стане датою');
  edit(env, S, L.g.debts.head, 3, true); eq([head(env, 'debts'), list(env, 'debts')], ['Борги й частини · 3', [['Усі 3 угорі, у «Доповнити»', ''], ['Ліміт Mono на частини / скільки «Доступно» в Mono?', '']]]); assert.ok(/^Дата неточна: у 3 покупок бракує суми\. Допишіть на «💳 Платежі», угорі\.$/.test(sp(G(env).getRange(GL(env).ask, 1).getValue())));
  say(env, 'ФОП Приклад А.', 'чайник 1 200'); eq(say(env, 'ТЕХНОПРИКЛАД', 'ноутбук 16 405').split('.')[0], '✓ Ноутбук: сплачено 0 з 10 · лишилось 16 405 ₴', 'перший платіж ще попереду: питати нічого'); say(env, 'Дім і Сад', 'лампа 1 039,80 лишилось 866,50'); eq(head(env), '✍️ Доповнити: усе є ✓'); eq(list(env).length, 3, 'доки ви тут, доповнене на місці'); later(env);
  eq([S.isRowHiddenByUser(L.g.fill.head), list(env), G(env).getRange(GL(env).ask, 1).getValue()], [true, [], '']); eq(list(env, 'debts').slice(1).map(x => x[0]), ['Чайник / 120 ₴ · 4-го ✓ · до листопада', 'Лампа / 87 ₴ · 11-го · до грудня', 'Ноутбук / 1 641 ₴ · 21-го · до грудня']);
  edit(env, S, L.g.fill.head, 3, false); sync(env); eq(S.getRange(L.g.fill.head, 3).getValue(), true, 'порожня група наступного разу знову розгорнута');
  R(env).getRange(5 + RULES.length, 1, 1, 14).setValues([shop('Новий продавець', 210, 9, '').map((v, i) => (i === 5 ? env.D('2027-03-09') : v))]); later(env); eq([head(env), list(env)], ['✍️ Доповнити · 1', [['210 ₴ · 9-го / у виписці: Новий продавець', '']]]);
});

t('«чайник 1 200»: рядок зветься «Чайник», продавець у «Назві в банку», 10 платежів, 2 сплачено, лишилось 960; наступний платіж продавця лягає сюди ж; «Скасувати» повертає все', () => {
  const env = setup(), w = world(env); eq(say(env, 'ФОП Приклад А.', 'чайник 1 200'), '✓ Чайник: сплачено 2 з 10 · лишилось 960 ₴. Дату цілі порахую за хвилину.');
  eq([line(env, 'Чайник'), rule(env, 'Чайник'), rule(env, 'ФОП Приклад А.'), debt(env, 'Чайник'), tags(env, 'ФОП Приклад А.')], [['✓ Чайник / сплачено 2 з 10 · лишилось 960 ₴', 2, '0" з 10"'], [120, 1200, 'ФОП Приклад А.', ''], null, [2, 960, '2027-11-04'], 0]); eq(tags(env, 'Чайник'), 3, 'план квітня й два факти перейменовано'); eq(head(env), '✍️ Доповнити · 2');
  assert.ok(env.triggers.some(x => x.getHandlerFunction() === 'mbsSoon'), 'решту рахує запуск за хвилину'); sync(env); eq([line(env, 'Чайник')[0], prop(env, 'goal_state').noEnd], ['✓ Чайник / сплачено 2 з 10 · лишилось 960 ₴', ['Дім і Сад', 'ТЕХНОПРИКЛАД']]);
  // наступна операція банку: той самий продавець і сума; інша сума: нова покупка
  const d = env.ctx.regDebtsForBank_(env.ss), find = (what, sum) => { const p = env.ctx.partsOf_(what, 4829), f = env.ctx.partsPick_(env.ctx.partsCands_(d, p, sum), p, sum, '2027-04-04', env.ctx.readJournal_(env.ss), {}, []); return f && f.name; }; eq([find('Погашення ФОП Приклад А.', 120), find('Платіж ФОП Приклад А.', 95)], ['Чайник', null]);
  eq(undo(env), '↩ Скасовано: «Чайник», 1 200 ₴.'); assert.strictEqual(world(env), w); eq(line(env, 'ФОП Приклад А.')[0], '120 ₴ · 4-го / у виписці: ФОП Приклад А.');
});

t('у Mono сплачено більше: поправили число, і залишок стає за ним; ціну виправили: число лишається; передумали: ціна замість числа; більше за всі: питає ще раз; сплачено все: в архів', () => {
  const env = setup(); say(env, 'ФОП Приклад А.', 'чайник 1 200'); eq([say(env, 'Чайник', 3), line(env, 'Чайник'), debt(env, 'Чайник')], ['✓ Чайник: сплачено 3 з 10 · лишилось 840 ₴. Дату цілі порахую за хвилину.', ['✓ Чайник / сплачено 3 з 10 · лишилось 840 ₴', 3, '0" з 10"'], [3, 840, '2027-10-04']]);
  eq([say(env, 'Чайник', '4 з 10'), say(env, 'Чайник', 12), line(env, 'Чайник')[0]], ['✓ Чайник: сплачено 4 з 10 · лишилось 720 ₴. Дату цілі порахую за хвилину.', 'Усього 10 платежів: скільки з них сплачено?', '⚠️ Чайник / усього 10 платежів: скільки з них сплачено?']);
  eq([say(env, 'Чайник', '1 440'), debt(env, 'Чайник')], ['✓ Чайник: сплачено 4 з 12 · лишилось 960 ₴. Дату цілі порахую за хвилину.', [4, 960, '2027-11-04']]); eq(undo(env), '↩ Скасовано: «Чайник», 1 440 ₴.'); eq(debt(env, 'Чайник'), [4, 720, '2027-09-04']);
  sync(env); say(env, 'Чайник', 10); eq([debt(env, 'Чайник').slice(0, 2), sp(line(env, 'Чайник')[0])], [[10, 0], '✓ Чайник / сплачено 10 з 10 · сплачено все']); sync(env); eq(line(env, 'Чайник')[0], '✓ Чайник: в архіві'); edit(env, P(env), PL(env).g.arch.head, 3, true); assert.ok(list(env, 'arch').some(x => /^Чайник/.test(x[0])), JSON.stringify(list(env, 'arch')));
});

t('купили ще до обліку: першого платежу в журналі немає, тож питає, скільки сплачено, і стоїть угорі, доки не скажете; 0 це теж відповідь', () => {
  const env = setup(), w = world(env); eq(say(env, 'Дім і Сад', 'лампа 1 039,80'), '«Лампа»: усього 12 платежів. Скільки вже сплачено в Mono? Впишіть там само.'); eq([line(env, 'Лампа').slice(0, 2), head(env), P(env).getRange(rowOf(env, 'Лампа'), 4).getValue().charAt(0)], [['Лампа · 12 платежів / у виписці бачу 1. Скільки сплачено?', ''], '✍️ Доповнити · 3', '!']);
  later(env); later(env); eq([line(env, 'Лампа').slice(0, 2), debt(env, 'Лампа').slice(0, 2), prop(env, 'goal_state').noEnd.indexOf('Лампа')], [['Лампа · 12 платежів / у виписці бачу 1. Скільки сплачено?', ''], [1, 953.15], -1], 'не відповіли: рахуємо з того, що бачимо, а питання лишається');
  eq(say(env, 'Лампа', 3), '✓ Лампа: сплачено 3 з 12 · лишилось 780 ₴. Дату цілі порахую за хвилину.'); eq([debt(env, 'Лампа').slice(0, 2), head(env)], [[3, 779.85], '✍️ Доповнити · 2']); later(env); eq(list(env).length, 2);
  eq(undo(env), '↩ Скасовано: «Лампа»: сплачено 3 з 12.'); later(env); eq(debt(env, 'Лампа').slice(0, 2), [1, 953.15]);
  const e2 = setup(); say(e2, 'Дім і Сад', 'лампа 1 039,80'); eq(say(e2, 'Лампа', '0'), '✓ Лампа: сплачено 0 з 12 · лишилось 1 040 ₴. Дату цілі порахую за хвилину.'); eq(rule(e2, 'Лампа')[3], '', '0 тут не «більше не плачу»'); undo(e2); undo(e2); assert.ok(w);
});

t('«лишилось 500»: звірка без ціни; лише назва: далі питає ціну; 0: більше не плачу; не ділиться: пояснює, нічого не записує й вписане лишає, щоб поправити; за ціною платежів менше, ніж уже сплачено', () => {
  const env = setup(), w = world(env); eq([say(env, 'Дім і Сад', 'лампа лишилось 640'), rule(env, 'Лампа'), debt(env, 'Лампа')[1], line(env, 'Лампа').slice(0, 2)], ['✓ Лампа: лишилось 640 ₴. Дату цілі порахую за хвилину.', [86.65, '', 'Дім і Сад', ''], 640, ['✓ Лампа / лишилось 640 ₴', 640]]); undo(env); assert.strictEqual(world(env), w);
  eq([say(env, 'ТЕХНОПРИКЛАД', 'ноутбук'), line(env, 'Ноутбук').slice(0, 2), head(env)], ['✓ Тепер «Ноутбук». А яка повна ціна?', ['Ноутбук / 1 640,50 ₴ · 21-го: повна ціна?', ''], '✍️ Доповнити · 3']); undo(env); assert.strictEqual(world(env), w);
  const bad = say(env, 'Дім і Сад', 'лампа 1 050'), r = rowOf(env, 'Дім і Сад'); eq([bad, sp(P(env).getRange(r, 1).getValue()), P(env).getRange(r, 2).getValue()], ['1 050 ₴ не ділиться на 86,65 ₴: 12 платежів це 1 039,80 ₴. Перевірте ціну або напишіть «лишилось 500».', '⚠️ 86,65 ₴ · 11-го / 1 050 ₴ не ділиться на 86,65 ₴: 12 платежів це 1 039,80 ₴. Перевірте ціну або напишіть «лишилось 500»', 'лампа 1 050']); assert.strictEqual(world(env), w);
  eq(head(env), '✍️ Доповнити · 3'); later(env); eq(line(env, 'Дім і Сад').slice(0, 2), ['86,65 ₴ · 11-го / у виписці: Дім і Сад', '']);
  assert.ok(/^✓ «Дім і Сад» закрито: плюс 87 ₴ на місяць/.test(say(env, 'Дім і Сад', 0)), res(env)); undo(env); assert.strictEqual(world(env), w);
  const many = setup({ rules: [shop('ФОП Приклад А.', 120, 4, '2027-01-04')], ops: ['01', '02', '03'].map((m, i) => pay('2027-' + m + '-04', 120, 'ФОП Приклад А.', (i ? 'Погашення' : 'Платіж') + ' ФОП Приклад А.')) }); eq(say(many, 'ФОП Приклад А.', 'чайник 240'), '240 ₴ це 2 платежі, а у виписці їх уже 3. Перевірте ціну.');
});

t('дві однакові покупки в одного продавця; зайнята назва стає «Чайник (2)»; назва закритого боргу теж зайнята; дотик по черзі без перерахунку: кожна відповідь на своєму рядку', () => {
  const env = setup({ reg: [shop('ФОП Приклад А. (2)', 120, 4, '2027-02-04', { bank: 'ФОП Приклад А.' })], ops: OPS.concat([pay('2027-02-04', 120, 'ФОП Приклад А. (2)', 'Платіж ФОП Приклад А.')]) });
  eq(list(env).filter(x => /120 ₴/.test(x[0])).map(x => x[0]), ['120 ₴ · 4-го / у виписці: ФОП Приклад А.', '120 ₴ · 4-го / у виписці: ФОП Приклад А. (2)']); say(env, 'ФОП Приклад А.', 'чайник 1200'); say(env, 'ФОП Приклад А. (2)', 'Чайник 1200');
  eq([rule(env, 'Чайник'), rule(env, 'Чайник (2)'), debt(env, 'Чайник').slice(0, 2), debt(env, 'Чайник (2)').slice(0, 2)], [[120, 1200, 'ФОП Приклад А.', ''], [120, 1200, 'ФОП Приклад А.', ''], [2, 960], [1, 1080]]); sync(env); eq([tags(env, 'Чайник') > 0, tags(env, 'Чайник (2)') > 0, tags(env, 'ФОП Приклад А.'), tags(env, 'ФОП Приклад А. (2)')], [true, true, 0, 0]);
  env.docProps.setProperty('reg_arch_names', JSON.stringify(['Лампа'])); say(env, 'Дім і Сад', 'лампа 1 039,80'); assert.ok(rule(env, 'Лампа (2)'), 'назва боргу з архіву має свої платежі в журналі');
});

t('«Розстрочка на картку»: питає платіж; з нього й суми позики видно, на скільки місяців; приблизний платіж звіряє; комісія інша: просить залишок; платіж більший за позику: перепитує', () => {
  const loan = (name, amt, total, from) => [name, PARTS, amt, 19, M, from, '', '', 'так', '', 'розстрочка', total, '', CARD], IN = [['2027-02-19', 7200, 'Отримано в борг / кредит', CARD, FACT, 7200, CARD], ['2027-02-26', 5100, 'Отримано в борг / кредит', CARD, FACT, 5100, CARD]];
  const env = setup({ reg: [loan(CARD, '', 7200, '2027-03-19'), loan(CARD + ' (2)', 1800, 5390, '2027-03-26')], ops: OPS.concat(IN) }); env.docProps.setProperty('loan_ids', JSON.stringify({ [CARD]: 'b3', [CARD + ' (2)']: 'b4' })); R(env).getRange(5 + RULES.length + 1, 1).setNote('≈ Платіж (C) і «Суму всього» (L) таблиця порахувала'); later(env);
  eq(list(env).slice(-2), [['Позика на картку 7 200 ₴ / який платіж у банку?', ''], ['≈ 1 800 ₴ · 19-го / позика 5 100 ₴: платіж у банку такий?', '']]); const w = world(env);
  eq([say(env, CARD, '2 536,80'), rule(env, CARD), line(env, CARD), debt(env, CARD).slice(0, 2)], ['✓ Розстрочка на картку: сплачено 0 з 3 · лишилось 7 610 ₴. Дату цілі порахую за хвилину.', [2536.8, 7610.4, CARD, ''], ['✓ Розстрочка на картку / сплачено 0 з 3 · лишилось 7 610 ₴', 0, '0" з 3"'], [0, 7610.4]]); undo(env); assert.strictEqual(world(env), w);
  eq([say(env, CARD + ' (2)', 'ремонт 1371,90'), rule(env, 'Ремонт'), R(env).getRange(5 + RULES.length + 1, 1).getNote()], ['✓ Ремонт: сплачено 0 з 4 · лишилось 5 488 ₴. Дату цілі порахую за хвилину.', [1371.9, 5487.6, CARD, ''], '']); eq(prop(env, 'loan_ids'), { [CARD]: 'b3', Ремонт: 'b4' }); undo(env); assert.strictEqual(world(env), w, 'і примітка «≈»');
  eq(say(env, CARD, 2500), '✓ «Розстрочка на картку»: 2 500 ₴ на місяць. Комісії не впізнав: впишіть там само, скільки лишилось сплатити.'); eq(line(env, CARD).slice(0, 2), ['✓ Розстрочка на картку / 2 500 ₴ · скільки лишилось?', '']); eq([say(env, CARD, '7 900'), debt(env, CARD)[1]], ['✓ «Розстрочка на картку»: лишилось 7 900 ₴. Дату цілі порахую за хвилину.', 7900]);
  eq([say(env, CARD + ' (2)', 99000), say(env, CARD + ' (2)', 'не знаю')], ['Позика 5 100 ₴, а платіж 99 000 ₴: перевірте.', 'Напишіть платіж числом, з копійками.']);
});

t('решта, чого бракує: борг людині без залишку, рядок без суми й без категорії (словом); вписане одразу працює, «Скасувати» повертає', () => {
  const env = setup({ rules: RULES.slice(0, 3).concat([['Сусід тест', 'Повернення боргу', 1430, 14, M, '2027-02-14', '', '', 'так', '', 'позика: я винен'], ['Гурток тест', 'Діти', '', 9, M], ['Абонемент тест', '', 560, 9, M]]) }), w = world(env);
  eq([head(env), list(env)], ['✍️ Доповнити · 3', [['Сусід тест / 1 430 ₴ · 14-го · скільки лишилось?', ''], ['Абонемент тест / яка категорія? Напр. «Підписки»', ''], ['Гурток тест / скільки на місяць?', '']]]);
  eq([say(env, 'Сусід тест', '5 720'), debt(env, 'Сусід тест')[1], line(env, 'Сусід тест')[0]], ['✓ «Сусід тест»: лишилось 5 720 ₴. Дату цілі порахую за хвилину.', 5720, '✓ Сусід тест / звірено']); sync(env); eq(line(env, 'Сусід тест').slice(0, 2), ['✓ Сусід тест / лишилось 5 720 ₴', 5720]); undo(env); assert.strictEqual(world(env), w);
  eq(say(env, 'Абонемент тест', 'щось'), 'Такої категорії не знайшов. Напишіть, напр., «Підписки».'); assert.ok(/^✓ «Абонемент тест»: Спорт\./.test(say(env, 'Абонемент тест', 'спорт')), res(env)); eq(R(env).getRange('A5:B54').getValues().find(r => r[0] === 'Абонемент тест')[1], 'Спорт'); undo(env); assert.strictEqual(world(env), w);
  assert.ok(/^✓ «Гурток тест»: 2 100 ₴ на місяць/.test(say(env, 'Гурток тест', '2 100')), res(env)); undo(env); assert.strictEqual(world(env), w);
});

/* ---------- нова назва ---------- */

t('нова назва забирає із собою все, що тримається на старій: звірку, ваші суми планів, номер позики, день вимкнення, місії й відбитки дати: завтра це не «закритий борг»; те саме ім\'я іншого рядка не чіпає', () => {
  const env = setup(), c = env.ctx, dp = env.docProps, y = PY(env); say(env, 'ФОП Приклад А.', 'чайник 1 200'); say(env, 'Чайник', 3); later(env);
  const j = env.ss.getSheetByName('Журнал'), o = c.readJournal_(env.ss).find(x => x.d === '[Регулярний] Чайник: 04.2027'); j.getRange(o.row, 2).setValue(135); sync(env); eq(c.readJournal_(env.ss).find(x => x.d === '[Регулярний] Чайник: 04.2027').b, 135, 'ваша сума лише цього разу');
  const five = c.fiveGet_(); five.pick = { i: 0, id: 'debt:Чайник', short: 'Закрити «Чайник»: 840 ₴', act: { debt: 'Чайник' } }; five.mis = [{ id: 'debt:Чайник', text: 'Закрити «Чайник» достроково', act: { debt: 'Чайник' }, w: { drop: ['Чайник'] } }]; five.seen = { 'debt:Чайник': '2027-05-01', 'sub:Чайники': '2027-05-01' }; c.fivePut_(five); dp.setProperty('pay_off', JSON.stringify({ Чайник: '2027-01-01' }));
  const date = prop(env, 'goal_state').date; ['which', 'what', 'val'].forEach((k, i) => edit(env, P(env), y[k], 2, ['Чайник', 'нова назва', 'самовар [новий]'][i])); eq(sp(P(env).getRange(y.chSay, 1).getValue()), 'Дата цілі та сама. Поставте галочку, і зроблю.'); edit(env, P(env), y.go, 3, true); eq(res(env).split('.')[0], '✓ «Чайник»: тепер «Самовар новий»');
  sync(env); eq([rule(env, 'Самовар новий'), debt(env, 'Самовар новий').slice(0, 2), prop(env, 'reg_bank')['Самовар новий'].v, c.readJournal_(env.ss).find(x => x.d === '[Регулярний] Самовар новий: 04.2027').b, prop(env, 'goal_state').date], [[120, 1200, 'ФОП Приклад А.', ''], [3, 840], 840, 135, date]);
  const f = c.fiveGet_(); eq([f.pick.act.debt, f.pick.id, f.pick.short, f.mis[0].w.drop, Object.keys(f.seen)], ['Самовар новий', 'debt:Самовар новий', 'Закрити «Самовар новий»: 840 ₴', ['Самовар новий'], ['sub:Чайники', 'debt:Самовар новий']]); eq(['goal_snap', 'reg_bank'].map(k => JSON.stringify(prop(env, k)).indexOf('Чайник')), [-1, -1]);
  clock(env, at('2027-03-11', '07:05')); sync(env); const s = prop(env, 'goal_state'); eq([s.why_.filter(x => /Чайник|Самовар/.test(x)), s.date], [[], date], 'наступного дня в причинах немає ні «закрито», ні «новий платіж»');
  edit(env, P(env), PY(env).undo, 3, true); eq([rule(env, 'Чайник') !== null, c.fiveGet_().pick.act.debt], [true, 'Чайник']);
  ['which', 'what', 'val'].forEach((k, i) => edit(env, P(env), y[k], 2, ['Хмара тест', 'нова назва', ''][i])); edit(env, P(env), y.go, 3, true); eq(sp(P(env).getRange(y.chSay, 1).getValue()), 'Впишіть нову назву словами.');
  // звичайний платіж у списку: слово замість числа не назва, а помилка: суми не чіпаємо
  edit(env, P(env), PL(env).g.bills.head, 3, true); eq(say(env, 'Хмара тест', 'диск'), '«Хмара тест»: напишіть суму числом.');
});

/* ---------- моє бачення ---------- */

t('«Моє бачення»: речення видно вгорі вкладки з ціллю; принцип стоїть у «Що зміниться», коли додаєте розстрочку чи кредит, і по понеділках по черзі в підписі; нічого не вписано: нічого не змінюється', () => {
  const env = setup(), g = G(env), L = GL(env), y = PY(env), form = (kind, o) => { edit(env, P(env), y.kind, 2, kind); Object.keys(o).forEach(k => edit(env, P(env), y[k], 2, o[k])); return sp(P(env).getRange(y.say, 1).getValue()); };
  eq([g.getRange(L.visHead, 1, 6, 1).getValues().map(x => x[0]), g.getRange(L.vline, 1).getValue()], [['Моє бачення', 'Яким бачу життя', 'Що для мене важливо', 'Мій принцип', 'Ще принцип', 'І ще один'], '']); edit(env, P(env), y.head, 3, true); const buy = { name: 'Пилосос тест', sum: 910, n: 6, day: 15 }; assert.ok(!/принцип/.test(form('Покупка частинами', buy)));
  edit(env, g, L.vis, 2, 'свій дім і робота без поспіху'); edit(env, g, L.val, 2, 'родина тест'); edit(env, g, L.p0, 2, 'спершу сплю з рішенням ніч'); edit(env, g, L.p2, 2, 'нову розстрочку беру, коли закрию дві старі'); eq([sp(g.getRange(L.vline, 1).getValue()), prop(env, 'goal_state').rule], ['«свій дім і робота без поспіху»', 'нову розстрочку беру, коли закрию дві старі']);
  assert.ok(/Ваш принцип: «нову розстрочку беру, коли закрию дві старі»\./.test(form('Покупка частинами', buy)), sp(P(env).getRange(y.say, 1).getValue())); assert.ok(!/принцип/.test(form('Підписка чи рахунок', { name: 'Кіно тест', sum: 200, day: 5 })), 'лише про борги');
  const c = env.ctx, own = Object.assign(c.goalRead_(g, TZ), { why: 'щоб діти бачили море' }), s = Object.assign({}, prop(env, 'goal_state'), { noEnd: [], tell: null, shift: null }), cap = k => sp(c.goalTexts_(Object.assign({}, s, { d: k, say: c.visSay_(own, k) })).cap).split(' / ')[1] || ''; const mon = ['2027-03-15', '2027-03-22', '2027-03-29', '2027-04-05', '2027-04-12', '2027-04-19'].map(cap);
  eq([mon.slice(0, 5).slice().sort(), mon[5] === mon[0], /^«/.test(cap('2027-03-16'))], [['«нову розстрочку беру, коли закрию дві старі»', '«родина тест»', '«свій дім і робота без поспіху»', '«спершу сплю з рішенням ніч»', '«щоб діти бачили море»'], true, false], 'щопонеділка інше, по колу');
  eq([c.visRule_([]), c.visRule_(['а', 'без кредитів']), c.visRule_(['а'])], ['', 'без кредитів', 'а']);
  // стан цілі має вміститись у властивість Google (9 КБ), хоч би скільки рядків без суми й змін за день
  const big = c.goalPack_(Object.assign({}, prop(env, 'goal_state'), { why_: Array.from({ length: 120 }, (x, i) => 'новий платіж «Продавець із довгою назвою ' + i + '», 1 200 ₴ на місяць') })); assert.ok(Buffer.byteLength(big) < 9000, String(Buffer.byteLength(big))); eq([JSON.parse(big).name, JSON.parse(big).path, JSON.parse(big).why_.length], ['Море', undefined, 2]); assert.ok(JSON.parse(c.goalPack_(prop(env, 'goal_state'))).path.length > 0, 'звичайний стан цілий');
});

/* ---------- крок 67 ---------- */

/** Вкладки й підписи такими, якими їх лишила 1.1.0: «🎯 Моя мета» без «Мого бачення» й з вісьмома запитаннями, «💳 Платежі» без «Доповнити». */
function back110(env) {
  const g = G(env), L = GL(env), p = P(env), A = PL(env), st = env.ss.getSheetByName('Налаштування'), log = env.ss.getSheetByName(LOG);
  g.deleteRows(L.visHead, 8); g.insertRowsAfter(L.q + 4, 3); g.setName('🎯 Моя мета'); log.setName('Щоденник мети'); log.getRange('A1:C1').setValues([['Дата', 'Мета', 'Дата мети']]);
  ['Друга мета', 'Третя мета', 'Четверта мета'].forEach((h, i) => { const v = g.getRange(1, 1, 80, 1).getValues().map(x => x[0]); g.getRange(1 + v.indexOf(['Друга ціль', 'Третя ціль', 'Четверта ціль'][i]), 1).setValue(h); });
  const r = 1 + g.getRange(1, 1, 90, 1).getValues().findIndex(x => x[0] === 'Неочікувані гроші'); g.getRange(r, 2).clearDataValidations().setValue('борг 40 %, запас 30 %, мета 30 %');
  p.deleteRows(A.g.fill.head, A.nearHead - A.g.fill.head); st.getRange(44 + K(env.ctx, 'MODS').findIndex(m => m.id === 'goal'), 1).setValue('🎯 Моя мета'); st.getRange('B27').clearDataValidations().setValue('відкладати на мету чи велику покупку');
  env.docProps.setProperties({ schema_v: '66', mbs_version: '1.1.0' }); ['pay_fill', 'pay_vis', 'goal_vis'].forEach(k => env.docProps.deleteProperty(k)); K(env.ctx, 'MODS_CACHE_ = null');
}

t('крок 67 на таблиці з 1.1.0: «Моя мета» стає «Мої цілі» разом із щоденником і модулем, вписане на місці, угорі «Платежів» група «Доповнити»; журнал, рядки й дата ті самі; вдруге нічого', () => {
  const env = setup(), c = env.ctx, L = GL(env), g = G(env), w = world(env); g.getRange(L.why, 2).setValue('щоб відпочити'); c.moreEdit_(g, L.moreAdd, L.moreAdd, 9, 9); env.docProps.setProperty('goal_more', '1'); g.getRange(L.m0, 2, 3, 1).setValues([['Подушка тест'], [30000], [20]]); c.goalSync_(env.ss); const date = prop(env, 'goal_state').date;
  back110(env); const names = env.ss.getSheets().map(s => s.getName()), r = c.schemaRun_(env.ss); kit.recalc(env); eq([r.rep.err, r.rep.steps.filter(x => x.lines[0] !== 'уже було').map(x => x.v)], ['', [67]], 'попередні кроки не повторюються');
  eq(env.ss.getSheets().map(s => s.getName()), names.map(x => (x === '🎯 Моя мета' ? GOAL : x === 'Щоденник мети' ? LOG : x))); eq([env.ss.getSheetByName(LOG).getRange('A1:C1').getValues()[0], env.ss.getSheetByName(LOG).isSheetHidden(), c.modHas_(env.ss, 'goal'), c.modOn_('goal'), K(c, 'modOld_(SpreadsheetApp.getActive())')], [['Дата', 'Ціль', 'Дата цілі'], true, true, true, false]);
  const v = k => G(env).getRange(L[k], 2).getValue(); eq([v('name'), v('sum'), v('why'), v('m0'), G(env).getRange(L.m0 + 1, 2, 2, 1).getValues(), v('resRule'), env.ss.getSheetByName('Налаштування').getRange('B27').getValue(), prop(env, 'goal_state').date], ['Море', 180000, 'щоб відпочити', 'Подушка тест', [[30000], [20]], 'борг 40 %, запас 30 %, ціль 30 %', 'відкладати на ціль чи велику покупку', date]);
  eq([head(env), list(env).length, P(env).getRange(PL(env).g.fill.head, 3).getValue()], ['✍️ Доповнити · 3', 3, true]); assert.strictEqual(world(env).replace(/"[^"]*"\]$/, ''), w.replace(/"[^"]*"\]$/, ''), 'жоден рядок не змінився'); assert.ok(/«Доповнити», рядків 3\./.test(sp(r.rep.steps.pop().lines[0])));
  eq(c.schemaRun_(env.ss).ran, false); assert.ok(!env.ss.getSheets().some(s => /мет[аи]/.test(s.getName())));
});

t('код повертали на 1.1.0 й назад: є обидві вкладки з ціллю; вписане в старій новіше й перемагає, чого там немає, лишається; стару сховано, а не видалено', () => {
  const env = setup(), c = env.ctx, L = GL(env); G(env).getRange(L.why, 2).setValue('щоб відпочити'); G(env).getRange(L.vis, 2).setValue('свій дім'); const old = env.ss.insertSheet('🎯 Моя мета', 0); old.getRange(33, 1, 7, 2).setValues([['Що', 'Гори'], ['Скільки', 95000], ['Валюта', '₴'], ['До коли', ''], ['Навіщо', ''], ['Банка', ''], ['Уже є', 1200]]); env.ss.insertSheet('Щоденник мети');
  env.docProps.setProperties({ schema_v: '66', mbs_version: '1.1.0' }); const r = c.schemaRun_(env.ss), v = k => G(env).getRange(L[k], 2).getValue(); eq([r.rep.err, v('name'), v('sum'), v('have'), v('why'), v('vis')], ['', 'Гори', 95000, 1200, 'щоб відпочити', 'свій дім']);
  eq(['🎯 Моя мета', 'Щоденник мети'].map(x => env.ss.getSheetByName(x).isSheetHidden()), [true, true]); eq([prop(env, 'goal_state').name, c.schemaRun_(env.ss).ran], ['Гори', false]);
});

t('«📦 Перенести дані» зі старої копії: «Моя мета» і її модуль переїздять у «Мої цілі»', () => {
  const old = setup(), env = setup({ goal: false }); G(old).getRange(GL(old).why, 2).setValue('щоб відпочити'); back110(old); const st = old.ss.getSheetByName('Налаштування'); st.getRange(44 + K(old.ctx, 'MODS').findIndex(m => m.id === 'goal'), 2).setValue('ні');
  const r = env.ctx.migrateCore_(old.ss, env.ss), v = k => G(env).getRange(GL(env)[k], 2).getValue(); eq([v('name'), v('sum'), v('why'), v('resRule')], ['Море', 180000, 'щоб відпочити', 'борг 40 %, запас 30 %, ціль 30 %']); assert.ok(r.lines.some(l => /Модулі: перенесено/.test(l)), r.lines.join('\n')); eq(env.ss.getSheetByName('Налаштування').getRange(44 + K(env.ctx, 'MODS').findIndex(m => m.id === 'goal'), 2).getValue(), 'ні');
});

console.log(n + ' tests passed');
