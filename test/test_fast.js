// Фаза 3 оптимізації (0.5.24): читати й писати менше, а цифри ті самі.
//  - журнал читається лише в зайнятій частині (із запасом), решту рядків скрипт доповнює порожніми в пам'яті; що нижче справді порожньо,
//    щоразу підтверджує сама таблиця (isBlank). Усі, хто користується журналом, отримують рівно те саме, що й з повного читання;
//  - сортування й копія для захисту читають так само; сортування пише ті самі клітинки, що й раніше;
//  - стиль і службові колонки «Регулярних» пишуться, лише коли змінились (стиль раз на добу завжди).
// Що жодна сума не змінилась на великому журналі, перевіряє test_golden.js; тут межові випадки. Дані вигадані.
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock');
const kit = require('./perfkit');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const K = (c, s) => vm.runInContext(s, c);
const eq = (a, b, msg) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), msg);
const TZ = 'Europe/Kiev', MIN = 60000, SHADOW = '🛡 Захист журналу', REG = 'Регулярні', ALL = 3000, W = 37, FACT = '✅ факт';

function setup() {
  const env = makeEnv({});
  kit.freeze(env, kit.T0);                                                 // «зараз» застигло на 10.03.2027: тест щодня той самий
  env.ss.insertSheet('Аркуш1');
  env.ctx.setupTemplate();
  env.C = kit.instrument(env);
  return env;
}
const day = (env, d) => env.Utilities.formatDate(new Date(kit.T0 + (d || 0) * 86400000), TZ, 'yyyy-MM-dd');   // від застиглого «зараз»
const D = (env, k) => env.Utilities.parseDate(k, TZ, 'yyyy-MM-dd');
const J = env => env.ss.getSheetByName('Журнал');
/** n фактів підряд від рядка row (типово: перший вільний). Формульні колонки рахує kit.recalc: і в порожніх рядках там не порожньо (M = 0), як у справжній таблиці. */
function facts(env, n, row) {
  const j = J(env), at = row || env.ctx.readJournal_(env.ss).find(o => o.blank).row, list = [];
  for (let i = 0; i < n; i++) list.push([D(env, day(env, -1 - (i % 40))), 100.5 + i, i % 3 ? 'Продукти' : 'Таксі', i % 2 ? 'HOMEMAX' : 'TECHNOMIX', FACT]);
  j.getRange(at, 1, n, 5).setValues(list);
  kit.recalc(env);
  return at;
}
/** Журнал з повного читання (як до 0.5.24) і з читання зайнятої частини: [повне, часткове, лічильник часткового]. */
function both(env) {
  const c = env.ctx;
  K(c, 'J_SPAN_ = ' + ALL);
  const full = JSON.stringify(c.readJournal_(env.ss));
  K(c, 'J_SPAN_ = 0');
  let part;
  const m = kit.measure(env.C, () => { part = JSON.stringify(c.readJournal_(env.ss)); });
  return [full, part, m];
}
const save = env => env.ctx.shadowSave_(env.ss);                          // копія для захисту: з неї підказка «скільки рядків зайнято»
const shadowRows = env => env.ss.getSheetByName(SHADOW).getRange(5, 1, ALL, 1).getValues().map(r => String(r[0] || ''));
const journalEnc = env => { const c = env.ctx, a = J(env).getRange(5, 1, ALL, 8).getValues(), b = J(env).getRange(5, 25, ALL, 8).getValues(); return a.map((v, i) => c.shadowEnc_(v.concat(b[i]))); };

t('журнал читається лише в зайнятій частині, а результат той самий, що з повного читання: усі 3000 рядків, порожні з тими самими значеннями формул', () => {
  const env = setup(), c = env.ctx;
  facts(env, 130); save(env);
  const j = J(env);
  for (let r = 5; r <= 3004; r++) j.put(r, 33, 'основна картка', j.cell(r, 33).f);   // AG у порожньому рядку теж не порожня, як у справжній таблиці
  const [full, part, m] = both(env);
  assert.strictEqual(part, full, 'ті самі рядки');
  const rows = JSON.parse(part);
  eq([rows.length, rows[0].row, rows[ALL - 1].row, rows[ALL - 1].blank, rows[ALL - 1].m, rows[ALL - 1].bank], [ALL, 5, 3004, true, 0, ['', '', '', '', '', '']], 'останній рядок: порожній, «Стан» 0 як у формулі');
  const used = rows.filter(o => !o.blank).length;
  assert.strictEqual(used, 130);
  eq([m.sheet('Журнал').readCells, m.sheet('Журнал').reads, m.probes], [200 * W, 3, 2], 'прочитано 200 рядків (зайняті й запас), двічі спитано «нижче порожньо?»');
  assert.ok(m.sheet('Журнал').readCells < ALL * W / 10, 'у 15 разів менше за весь журнал');
  // перший вільний рядок і всі вільні ті самі: ті, хто пише в журнал, нічого не помітять
  const free = x => JSON.parse(x).filter(o => o.blank).map(o => o.row);
  eq(free(part), free(full)); assert.strictEqual(free(part).length, ALL - 130);
  // чисті функції
  eq([0, 1, 40, 41, 139, 140, 141, 2939, 2941, 5000].map(x => c.journalSpanOf_(x)), [100, 100, 100, 200, 200, 200, 300, 3000, 3000, 3000], 'запас 60 рядків, кратно 100, не більше за журнал');
  eq([c.journalUsedN_([['', ''], ['x', ''], ['', '']].map(r => r.concat(['', '', '', '', '', ''])), [[''], [''], ['']].map(r => r.concat(['', '', '', '', '', '', '']))),
    c.journalUsedN_([['', '', '', '', '', '', '', '']], [['', '', '', '', '', '', 5, '']]), c.journalUsedN_([], [])], [2, 1, 0], 'зайнятий: є щось в A…H або Y…AF');
});

t('рядки далеко внизу не губляться: вставлений нижче запасу (навіть без дати чи лише з номером банку) змушує прочитати все; далі підказка підлаштовується', () => {
  const env = setup(), c = env.ctx, j = J(env);
  facts(env, 30); save(env);
  let [full, part, m] = both(env);
  assert.strictEqual(part, full); assert.strictEqual(m.sheet('Журнал').readCells, 100 * W);
  // ви дописали рядок далеко внизу: без дати, лише коментар
  j.getRange(2300, 4).setValue('нотатка без дати');
  [full, part, m] = both(env);
  assert.strictEqual(part, full, 'рядок 2300 на місці');
  const r = JSON.parse(part).find(o => o.row === 2300);
  eq([r.blank, r.d, r.key], [false, 'нотатка без дати', '']);
  assert.strictEqual(m.sheet('Журнал').readCells, ALL * W, 'нижче не порожньо: читається все, як раніше');
  // у тому ж запуску наступне читання вже знає, скільки зайнято: 2296 рядків і запас
  let m2 = kit.measure(env.C, () => c.readJournal_(env.ss));
  assert.strictEqual(m2.sheet('Журнал').readCells, 2400 * W);
  // рядок лише з номером банку (A…H стерли): теж не губиться, імпорт не додасть цю операцію вдруге
  j.getRange(2300, 4).setValue('');
  j.getRange(2900, 25, 1, 3).setValues([['bank-77', 'TECHNOMIX', -140]]);
  [full, part, m] = both(env);
  assert.strictEqual(part, full);
  eq([JSON.parse(part).find(o => o.row === 2900).bank.slice(0, 3), m.sheet('Журнал').readCells], [['bank-77', 'TECHNOMIX', -140], ALL * W]);
  // і лише «черговість» (AE), що лишилась від стертого рядка
  j.getRange(2900, 25, 1, 3).setValues([['', '', '']]); j.getRange(2950, 31).setValue(1700000000000);
  [full, part, m] = both(env);
  assert.strictEqual(part, full); assert.strictEqual(m.sheet('Журнал').readCells, ALL * W);
  // прибрали: знову лише зайнята частина (з копії для захисту підказка стара, але перевірка проходить)
  j.getRange(2950, 31).setValue('');
  [full, part, m] = both(env);
  assert.strictEqual(part, full); assert.strictEqual(m.sheet('Журнал').readCells, 100 * W);
  // формула в A…H нижче (навіть така, що дає порожньо) теж «не порожньо»: читаємо все
  j.getRange(2000, 2).setFormula('=""');
  [full, part, m] = both(env);
  assert.strictEqual(part, full); assert.strictEqual(m.sheet('Журнал').readCells, ALL * W);
});

t('межі: зайнято рівно до останнього прочитаного рядка (зразок порожнього береться з наступного), журнал повний, копії для захисту немає, перевірка впала', () => {
  const env = setup(), c = env.ctx, j = J(env);
  facts(env, 100, 5); save(env);                                           // рядки 5…104 зайняті всі
  K(c, 'J_SPAN_ = ' + ALL);
  const full = JSON.stringify(c.readJournal_(env.ss));
  K(c, 'J_SPAN_ = 100');                                                   // підказка рівно 100: порожнього рядка в прочитаному немає
  let part, m = kit.measure(env.C, () => { part = JSON.stringify(c.readJournal_(env.ss)); });
  assert.strictEqual(part, full);
  eq([m.sheet('Журнал').readCells, JSON.parse(part)[100].m, JSON.parse(part)[100].blank], [100 * W + W, 0, true], 'ще один рядок: зразок порожнього');
  assert.strictEqual(K(c, 'J_SPAN_'), 200, 'наступного разу із запасом');
  // в останньому прочитаному рядку хтось стер формули: зразком порожнього стає сусідній рядок із цілими формулами, решта рядків як у таблиці
  const env5 = setup();
  facts(env5, 30); save(env5);
  for (let col = 9; col <= 37; col++) if (col < 25 || col > 32) J(env5).put(104, col, '', '');
  const [full5, part5, m5] = both(env5);
  assert.strictEqual(part5, full5, 'рядок без формул один, а не всі нижче');
  eq([JSON.parse(part5)[99].m, JSON.parse(part5)[100].m, JSON.parse(part5)[ALL - 1].m, m5.sheet('Журнал').readCells], ['', 0, 0, 100 * W]);
  // копії для захисту немає (щойно зібрана чи видалена): читаємо все
  const env2 = setup(), c2 = env2.ctx;
  facts(env2, 20);
  env2.ss.deleteSheet(env2.ss.getSheetByName(SHADOW)); K(c2, 'J_SPAN_ = 0');
  m = kit.measure(env2.C, () => c2.readJournal_(env2.ss));
  eq([m.sheet('Журнал').readCells, m.probes], [ALL * W, 0]);
  m = kit.measure(env2.C, () => c2.readJournal_(env2.ss));
  assert.strictEqual(m.sheet('Журнал').readCells, 100 * W, 'у тому ж запуску далі вже за прочитаним');
  // перевірка «чи порожньо» не вдалась (збій сервісу): читаємо все
  const env3 = setup(), c3 = env3.ctx;
  facts(env3, 20); save(env3); K(c3, 'J_SPAN_ = 0');
  const rp = Object.getPrototypeOf(J(env3).getRange(1, 1)), was = rp.isBlank;
  rp.isBlank = function () { throw new Error('Service error'); };
  let rows;
  m = kit.measure(env3.C, () => { rows = c3.readJournal_(env3.ss); });
  rp.isBlank = was;
  eq([m.sheet('Журнал').readCells, rows.filter(o => !o.blank).length], [ALL * W, 20]);
  // журнал повний
  const env4 = setup(), c4 = env4.ctx;
  J(env4).getRange(5, 1, ALL, 5).setValues(Array.from({ length: ALL }, (x, i) => [D(env4, day(env4, -1)), 10.5 + i, 'Продукти', 'HOMEMAX', FACT]));
  save(env4); K(c4, 'J_SPAN_ = 0');
  m = kit.measure(env4.C, () => { rows = c4.readJournal_(env4.ss); });
  eq([m.sheet('Журнал').readCells, rows.length, rows.filter(o => o.blank).length, m.probes], [ALL * W, ALL, 0, 0]);
});

t('сортування й копія для захисту читають зайняту частину; копія дорівнює журналу й після того, як рядків стало менше чи їх дописали далеко внизу', () => {
  const env = setup(), c = env.ctx, j = J(env), dp = env.docProps;
  facts(env, 60);
  dp.setProperty('lastEdit', String(kit.T0 - 20 * MIN));
  c.mbsTick();
  assert.deepStrictEqual(shadowRows(env), journalEnc(env), 'копія дорівнює журналу');
  // порядок: читає A…H і Y…AF лише зайнятих рядків
  K(c, 'J_SPAN_ = 0');
  let m = kit.measure(env.C, () => c.sortCore_(env.ss));
  eq([m.sheet('Журнал').readCells, m.probes, m.sheet('Журнал').writeCells], [200 * 16 + 8, 2, 0], 'порядок той самий: нічого не пише (8 клітинок: шапка для копії)');
  // стерли останні 20 рядків: копія має їх теж прибрати (порівнюються всі 3000, недочитані як порожні)
  const last = c.readJournal_(env.ss).filter(o => !o.blank).map(o => o.row).slice(-20);
  last.forEach(r => { j.getRange(r, 1, 1, 8).setValues([['', '', '', '', '', '', '', '']]); j.getRange(r, 25, 1, 8).setValues([['', '', '', '', '', '', '', '']]); });
  K(c, 'J_SPAN_ = 0');
  assert.strictEqual(c.shadowIfStale_(env.ss, true), true, 'копію оновлено');
  assert.deepStrictEqual(shadowRows(env), journalEnc(env));
  assert.strictEqual(shadowRows(env).filter(Boolean).length, 40);
  // дописали рядок на 2800-му: копія бачить і його
  j.getRange(2800, 1, 1, 5).setValues([[D(env, day(env, -2)), 55, 'Таксі', 'Таксі тест', FACT]]);
  K(c, 'J_SPAN_ = 0');
  m = kit.measure(env.C, () => c.shadowIfStale_(env.ss, true));
  assert.deepStrictEqual(shadowRows(env), journalEnc(env));
  assert.ok(shadowRows(env)[2800 - 5] !== '', 'рядок 2800 у копії');
  assert.strictEqual(m.sheet('Журнал').readCells, ALL * 16 + 8, 'нижче запасу не порожньо: звірено весь журнал (і 8 клітинок шапки)');
  // наступний порядок переносить його до решти
  c.sortCore_(env.ss);
  assert.strictEqual(c.readJournal_(env.ss).find(o => o.row === 2800).blank, true);
  assert.strictEqual(c.readJournal_(env.ss).filter(o => !o.blank).length, 41);
  assert.deepStrictEqual(shadowRows(env), journalEnc(env));
});

t('сортування після читання зайнятої частини дає той самий журнал, що й після повного: ті самі клітинки й ті самі записи; набрана формула, як і раніше, стає значенням', () => {
  // дві однакові таблиці: одна сортує по-старому (читає всі 3000 рядків), друга читає лише зайняту частину
  const make = () => {
    const env = setup(), c = env.ctx, j = J(env);
    const list = Array.from({ length: 60 }, (x, i) => [D(env, day(env, -1 - (i * 7) % 31)), 100.5 + i, i % 3 ? 'Продукти' : 'Таксі', i % 2 ? 'HOMEMAX' : 'TECHNOMIX', FACT]);
    j.getRange(c.readJournal_(env.ss).find(o => o.blank).row, 1, 60, 5).setValues(list);          // вперемішку за датами
    j.getRange(80, 1, 1, 5).setValues([[D(env, day(env, 9)), 340.5, 'Підписки', 'Хмарне сховище', 'план']]);      // план у майбутньому
    j.getRange(81, 25, 1, 3).setValues([['bank-9', 'CLOUDTEST', -40.5]]);                        // рядок лише з номером банку
    j.put(70, 2, 155.5, '=120+35.5');                                                            // хтось набрав суму формулою
    j.getRange(70, 1).setValue(D(env, day(env, -3))); j.getRange(70, 3, 1, 3).setValues([['Продукти', 'HOMEMAX', FACT]]);
    kit.recalc(env); save(env);
    env.docProps.setProperty('lastEdit', String(kit.T0 - 20 * MIN));
    return env;
  };
  const grid = env => [J(env).getRange(5, 1, ALL, 8).getValues(), J(env).getRange(5, 25, ALL, 8).getValues()];
  const full = make(), part = make();
  K(full.ctx, 'J_SPAN_ = ' + ALL); K(part.ctx, 'J_SPAN_ = 0');
  const mf = kit.measure(full.C, () => full.ctx.sortCore_(full.ss)), mp = kit.measure(part.C, () => part.ctx.sortCore_(part.ss));
  assert.strictEqual(JSON.stringify(grid(part)), JSON.stringify(grid(full)), 'журнал після сортування той самий');
  eq([mp.sheet('Журнал').writes, mp.sheet('Журнал').writeCells], [mf.sheet('Журнал').writes, mf.sheet('Журнал').writeCells], 'і пишеться стільки ж, скільки раніше');
  assert.ok(mp.sheet('Журнал').readCells * 10 < mf.sheet('Журнал').readCells, 'а читається вдесятеро менше: ' + mp.sheet('Журнал').readCells + ' проти ' + mf.sheet('Журнал').readCells);
  assert.deepStrictEqual(shadowRows(part), shadowRows(full), 'копія для захисту теж та сама');
  // порядок: план угорі, далі порожні рядки для введення, далі факти від найновішого
  const rows = part.ctx.readJournal_(part.ss).filter(o => !o.blank);
  eq([rows.length, rows[0].d, rows[0].row], [62, 'Хмарне сховище', 5]);
  const keys = rows.slice(1).map(o => o.key);
  eq(keys, keys.slice().sort().reverse(), 'факти за датою, найновіше зверху');
  // формула в сумі стала значенням (як і до 0.5.24): після переїзду рядків вона не дивиться на чужий рядок
  const f = rows.find(o => o.b === 155.5);
  assert.ok(f, 'рядок із сумою з формули на місці');
  eq([J(part).cell(f.row, 2).f, J(part).cell(f.row, 2).v, J(part).getRange(5, 1, ALL, 8).getFormulas().some(r => r.some(Boolean))], ['', 155.5, false]);
  // другий раз порядок уже той: нічого не пише
  const again = kit.measure(part.C, () => part.ctx.sortCore_(part.ss));
  assert.strictEqual(again.sheet('Журнал').writeCells, 0);
  // чисті функції: порівняння клітинок і «чи змінилось» (ними скрипт вирішує, чи писати «Стан» на «Регулярних»)
  const c = part.ctx, d1 = new Date(2027, 2, 1), d2 = new Date(2027, 2, 1), d3 = new Date(2027, 2, 2);
  eq([c.sameCell_(d1, d2), c.sameCell_(d1, d3), c.sameCell_('', null), c.sameCell_(0, ''), c.sameCell_(5, '5'), c.sameCell_('a', 'a'), c.sameCell_(d1, d1.getTime())], [true, false, true, false, false, true, false]);
  eq([c.bandOf_([[1, 'a'], [2, 'b'], [3, 'c'], [4, 'd']], [[1, 'a'], [2, 'x'], [3, 'c'], [9, 'd']]), c.bandOf_([[1], [2]], [[1], [2]]), c.bandOf_([[1], [2]], [[1]]), c.bandOf_([], [])],
    [[1, 3], null, [1, 1], null]);
});

t('«Регулярні»: стиль рядків і службові колонки не переписуються, якщо не змінились; стиль той самий, що й з повного запису; змінився рядок: одразу', () => {
  const b = kit.bigEnv(), c = b.c, ss = b.ss, reg = ss.getSheetByName(REG), C = kit.instrument(b.env);
  kit.SCENARIO.slice(0, 2).forEach(s => { s.run(b); kit.recalc(b.env); });  // порядок і плани: перше оновлення дня ставить увесь стиль
  c.regPlansSync_(ss); kit.recalc(b.env);
  const w = c.regWidth_(reg), snap = () => JSON.stringify(['Backgrounds', 'FontColors', 'FontWeights', 'FontStyles'].map(k => reg.getRange(5, 1, 50, w)['get' + k]()));
  const st = snap(), mark = b.env.docProps.getProperty('reg_style');
  assert.ok(/^2027-03-10\|[0-9a-z]+\.[0-9a-z]+$/.test(mark), mark);
  // ще одне оновлення планів того ж дня без змін: на «Регулярні» жодного запису
  let m = kit.measure(C, () => c.regPlansSync_(ss));
  eq([m.sheet(REG).writes, m.sheet(REG).writeCells], [0, 0], 'нічого не змінилось: нічого не пишемо');
  assert.strictEqual(snap(), st);
  // лінивий стиль дорівнює повному: примусове фарбування нічого не міняє
  c.regColors_(ss, true);
  assert.strictEqual(snap(), st, 'той самий стиль, що й з повного запису');
  assert.strictEqual(b.env.docProps.getProperty('reg_style'), mark);
  // правило вимкнули прямо в клітинці (без onEdit, скажімо, вставкою): наступне оновлення перефарбовує рядок у сірий
  const names = reg.getRange(5, 1, 50, 1).getValues().map(r => r[0]), i = names.indexOf('Хмарне сховище');
  assert.ok(i >= 0);
  reg.getRange(5 + i, 9).setValue('ні');
  m = kit.measure(C, () => c.regPlansSync_(ss));
  assert.ok(m.sheet(REG).writeCells >= 4 * 50 * w, 'стиль змінився: записано');
  const row = reg.getRange(5 + i, 1, 1, w);
  eq([row.getBackgrounds()[0][0], row.getFontStyles()[0][0]], ['#f8f9fa', 'italic']);
  assert.notStrictEqual(snap(), st); assert.notStrictEqual(b.env.docProps.getProperty('reg_style'), mark);
  kit.recalc(b.env); c.regPlansSync_(ss); kit.recalc(b.env);                // плани вимкненого правила прибрано: стани встоялись
  const st2 = snap();
  c.regColors_(ss, true); assert.strictEqual(snap(), st2, 'і знову дорівнює повному');
  // перефарбували руками: того ж дня лишається, наступного дня кольори повертаються самі
  reg.getRange(5 + i, 1, 1, 1).setBackgrounds([['#ff0000']]);
  m = kit.measure(C, () => c.regPlansSync_(ss));
  eq([m.sheet(REG).writeCells, reg.getRange(5 + i, 1).getBackgrounds()[0][0]], [0, '#ff0000']);
  kit.freeze(b.env, kit.T0 + 86400000);
  m = kit.measure(C, () => c.regPlansSync_(ss));
  assert.strictEqual(reg.getRange(5 + i, 1).getBackgrounds()[0][0], '#f8f9fa', 'новий день: стиль поставлено заново');
  assert.strictEqual(b.env.docProps.getProperty('reg_style').slice(0, 10), '2027-03-11');
  // правка рядка (onEdit) фарбує його одразу, як і раніше
  reg.getRange(5 + i, 9).setValue('так');
  c.regStyleRows_(ss, 5 + i, 5 + i);
  eq([reg.getRange(5 + i, 1).getFontStyles()[0][0], reg.getRange(5 + i, 1).getFontWeights()[0][0]], ['normal', 'bold']);
  // відбиток: той самий текст → той самий, інший → інший
  eq([c.hash32_('абв') === c.hash32_('абв'), c.hash32_('абв') === c.hash32_('абг'), c.hash32_('') === c.hash32_(' '), typeof c.hash32_('x')], [true, false, false, 'string']);
});

t('«Стан» на «Регулярних» пишеться, коли змінився: ваш текст у колонці скрипта замінюється, а без змін клітинки не чіпаються', () => {
  const b = kit.bigEnv(), c = b.c, ss = b.ss, reg = ss.getSheetByName(REG), C = kit.instrument(b.env);
  kit.SCENARIO.slice(0, 2).forEach(s => { s.run(b); kit.recalc(b.env); });
  c.regPlansSync_(ss); kit.recalc(b.env);
  const states = () => reg.getRange(5, 10, 50, 1).getValues().map(r => r[0]), was = states();
  assert.ok(was.filter(Boolean).length >= 8, 'стани є');
  reg.getRange(7, 10).setValue('щось своє');
  let m = kit.measure(C, () => c.regPlansSync_(ss));
  eq(states(), was, 'стан повернувся');
  assert.ok(m.sheet(REG).writeCells >= 50 && m.sheet(REG).writeCells < 400, 'записано лише колонку «Стан»: ' + m.sheet(REG).writeCells);
  m = kit.measure(C, () => c.regPlansSync_(ss));
  assert.strictEqual(m.sheet(REG).writeCells, 0);
});

t('«⏱ Швидкість» показує, скільки рядків журналу забирало кожне читання: видно, чи читається лише зайнята частина саме у вашій таблиці', () => {
  const env = setup(), c = env.ctx, T = 1.8e12, hm = () => '13:01';
  // чисті: рядки зберігаються поруч з тривалістю (до 6), у тексті одним числом, якщо однакові
  let a = c.perfAdd_(null, { kind: 'imp', t: T, ms: 9000, st: { bank: 7000 }, rj: [900, 1100, 1000], rn: [1200, 1200, 1200], work: false }, '2027-03-10');
  eq(a.k.imp.last.rn, [1200, 1200, 1200]);
  let line = c.perfLines_(a, hm).find(l => /^Читання журналу/.test(l));
  assert.ok(/^Читання журналу в одному запуску \(13:01\): 0,9 с · 1,1 с · 1,0 с \(рядків за раз: 1200 з 3000\)\. Перше: без записів скрипта/.test(line), line);
  a = c.perfAdd_(null, { kind: 'imp', t: T, ms: 9000, st: {}, rj: [900, 2100, 1000], rn: [1200, 3000, 1300, 1, 2, 3, 4, 5], work: false }, '2027-03-10');
  eq(a.k.imp.last.rn, [1200, 3000, 1300, 1, 2, 3]);
  a = c.perfAdd_(null, { kind: 'imp', t: T, ms: 9000, st: {}, rj: [900, 2100, 1000], rn: [1200, 3000, 1300], work: false }, '2027-03-10');
  assert.ok(/1,0 с \(рядків за раз: 1200 · 3000 · 1300 з 3000\)\. Перше/.test(c.perfLines_(a, hm).find(l => /^Читання журналу/.test(l))));
  // заміри старих версій (без рядків): текст як був
  a = c.perfAdd_(null, { kind: 'imp', t: T, ms: 9000, st: {}, rj: [900, 2100], work: false }, '2027-03-10');
  assert.ok(!('rn' in a.k.imp.last) && /2,1 с\. Перше: без записів/.test(c.perfLines_(a, hm).find(l => /^Читання журналу/.test(l))));
  // справжній запуск: два читання по 200 рядків (130 зайнятих і запас), потім рядок далеко внизу: наступний запуск читає всі 3000
  facts(env, 130); save(env);
  env.docProps.deleteProperty('perf');
  c.perfRun_('imp', () => { c.readJournal_(env.ss); c.readJournal_(env.ss); });
  let p = JSON.parse(env.docProps.getProperty('perf'));
  eq([p.k.imp.last.rn, p.k.imp.last.rj.length], [[200, 200], 2]);
  J(env).getRange(2300, 4).setValue('нотатка без дати');
  c.perfRun_('imp', () => { c.readJournal_(env.ss); c.readJournal_(env.ss); });
  p = JSON.parse(env.docProps.getProperty('perf'));
  eq(p.k.imp.last.rn, [3000, 2400], 'перше читання все (нижче не порожньо), друге вже знає, скільки зайнято');
  assert.ok(!/₴/.test(JSON.stringify(p)), 'у замірах лише час і кількість рядків');
});

t('великий журнал: читання за етапами менші щонайменше вдвічі проти 0.5.23, після правки на «Регулярні» майже нічого не пишеться', () => {
  const b = kit.bigEnv(), C = kit.instrument(b.env), got = {};
  kit.SCENARIO.forEach(s => { const m = kit.measure(C, () => s.run(b)); kit.recalc(b.env); got[s.name.split(' ')[0]] = m; });
  // було (0.5.23, node tools/perf_count.js): плани 555 тис., імпорт 510 тис., запуск після імпорту 335 тис., імпорт без нових 285 тис., ранковий 116 тис., після правки 335 тис.
  const was = { 2: 555438, 5: 509939, 6: 335386, 7: 285217, 8: 115966, 9: 335386 };
  Object.keys(was).forEach(k => assert.ok(got[k].readCells * 2 <= was[k], 'етап ' + k + ': читає ' + got[k].readCells + ', було ' + was[k]));
  assert.ok(got[9].writeCells < 200, 'після правки пише ' + got[9].writeCells + ' клітинок (було 10,3 тис.)');
  assert.strictEqual(got[4].readCells, 25, 'запуск без змін: 25 клітинок (19 і рядки модулів «🎯 Мої цілі», «💼 Друга робота» й «🧾 Чеки»)');
});

console.log(n + ' tests passed');
