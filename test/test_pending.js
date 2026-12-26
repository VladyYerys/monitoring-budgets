// «В обробці» (0.5.29, B-41): позначка «⏳» зникає, щойно банк провів операцію, і для чернетки без категорії; виписку питаємо від найстарішої «⏳»;
// «в обробці» понад 31 день уже не «в обробці». Підсумок імпорту за період (B-73): позики, покупки частинами, гроші зі своїх рахунків.
// Дані вигадані. «Зараз» застигло на 24.03.2027.
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock');
const kit = require('./perfkit');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const K = (c, s) => vm.runInContext(s, c);
const eq = (a, b, msg) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), msg);
const TZ = 'Europe/Kiev', FACT = '✅ факт', DRAFT = '🏦 чернетка', HOLD = '⏳ в обробці';
const NOW = Date.parse('2027-03-24T10:00:00+02:00'), TODAY = '2027-03-24', TOKEN = 'uTestToken' + 'z'.repeat(30);

function setup(o) {
  const state = { items: [], calls: [], accounts: [{ id: 'acc1', currencyCode: 980, type: 'black', creditLimit: 0, balance: 4000000, iban: 'UA00TEST', maskedPan: ['000000******4321'] }] };
  const env = makeEnv(Object.assign({ mono: url => {
    if (/client-info$/.test(url)) return { code: 200, body: { name: 'Тест', accounts: state.accounts } };
    const m = /\/personal\/statement\/(\w+)\/(\d+)(?:\/(\d+))?/.exec(url);
    if (!m) return { code: 404, body: 'no' };
    state.calls.push([Number(m[2]), Number(m[3])]);
    return { code: 200, body: state.page ? state.page(Number(m[2]), Number(m[3])) : state.items.filter(x => x.time >= Number(m[2]) && x.time <= Number(m[3])).sort((a, b) => b.time - a.time) };
  }, promptText: TOKEN }, o || {}));
  kit.freeze(env, NOW);
  env.ss.insertSheet('Аркуш1');
  env.ctx.setupTemplate();
  env.state = state;
  return env;
}
const sec = (env, key, hhmm) => Math.floor(env.Utilities.parseDate(key + ' ' + (hhmm || '12:00') + ':00', TZ, 'yyyy-MM-dd HH:mm:ss').getTime() / 1000);
const D = (env, k) => env.Utilities.parseDate(k, TZ, 'yyyy-MM-dd');
const base = setup(), C = base.ctx, TYPES = C.catTypes_(base.ss), RULES = C.readRules_(base.ss);
const row = o => Object.assign({ row: 100, key: TODAY, b: 0, c: '', d: '', e: '', bank: ['', '', '', '', '', ''], acct: '', blank: false }, o);
const ctx = (items, journal, o) => Object.assign({ items: items, journal: journal, logged: new Set(), rules: RULES, dateOf: it => it._key, timeOf: it => it._key.slice(8) + '.' + it._key.slice(5, 7) + '.' + it._key.slice(0, 4) + ' 10:00',
  acc: { name: 'Mono Чорна *4321', kind: 'основна картка', who: '' }, types: TYPES, autoFact: true, today: TODAY }, o || {});
const item = (id, key, uah, desc, o) => Object.assign({ id: id, _key: key, time: Math.floor(Date.parse(key + 'T10:00:00+02:00') / 1000), amount: Math.round(uah * 100), description: desc, mcc: 5411 }, o || {});

t('B-41: банк провів операцію: «⏳ в обробці» зникає і в чернетки без категорії (вона лишається чернеткою), і в переказу «уточніть»; з категорією: «✅ факт», як і досі', () => {
  const none = row({ row: 50, key: '2027-03-20', b: 1715, c: '', d: 'ФОП ТЕСТЕНКО ІГОР · ' + HOLD, e: DRAFT, bank: ['h1', 'ФОП ТЕСТЕНКО ІГОР', -1715.5, 5999, '', ''] });
  const red = row({ row: 51, key: '2027-03-21', b: 365, c: '↔ Переказ (уточніть)', d: 'Переказ на картку · ' + HOLD, e: DRAFT, bank: ['h2', 'Переказ на картку', -365, 4829, '', ''] });
  const cat = row({ row: 52, key: '2027-03-21', b: 410, c: 'Продукти', d: 'Їжа тест · ' + HOLD, e: DRAFT, bank: ['h3', 'Їжа тест', -410, 5411, '', ''] });
  const p = C.planImport_(ctx([item('h1', '2027-03-20', -1715.5, 'ФОП ТЕСТЕНКО ІГОР', { mcc: 5999 }), item('h2', '2027-03-21', -365, 'Переказ на картку', { mcc: 4829 }),
    item('h3', '2027-03-21', -410, 'Їжа тест')], [none, red, cat]));
  const up = r => p.updates.find(x => x.row === r);
  eq([up(50).e, up(50).d, up(50).b], [null, 'ФОП ТЕСТЕНКО ІГОР', 1715.5], 'без категорії: чернетка без позначки, суму уточнено');
  eq([up(51).e, up(51).d], [null, 'Переказ на картку']);
  eq([up(52).e, up(52).d], [FACT, 'Їжа тест']);
  eq([p.stats.facts, p.stats.promoted, p.stats.settled], [1, 1, 2], 'у звіт: одна чернетка стала фактом, дві позначки знято');
  assert.ok(p.log.some(l => l[0] === 'h1' && /«в обробці» завершилось: оберіть категорію/.test(l[8])), JSON.stringify(p.log));
  // банк іще тримає: нічого не міняємо
  const q = C.planImport_(ctx([item('h1', '2027-03-20', -1715, 'ФОП ТЕСТЕНКО ІГОР', { mcc: 5999, hold: true })], [Object.assign({}, none, { bank: ['h1', 'ФОП ТЕСТЕНКО ІГОР', -1715, 5999, '', ''] })]));
  eq([q.updates.length, q.stats.settled || 0], [0, 0]);
});

t('B-41: «в обробці» понад 31 день уже не «в обробці»: нова операція з імпорту за період приходить без позначки, старий рядок журналу її втрачає (і без виписки)', () => {
  // операція 40-денної давності, банк досі каже «hold»: записуємо як проведену
  const old = item('o1', '2027-02-12', -510, 'Їжа тест', { hold: true }), fresh = item('o2', '2027-03-22', -125, 'Їжа тест', { hold: true });
  const p = C.planImport_(ctx([old, fresh], []));
  const by = id => p.drafts.find(d => d.bank[0] === id);
  eq([by('o1').e, /⏳/.test(by('o1').d), by('o2').e, /⏳ в обробці/.test(by('o2').d)], [FACT, false, DRAFT, true]);
  // рядки журналу з позначкою, яких у цій виписці немає: старший за 31 день втрачає позначку (з категорією: факт), молодший лишається
  const j = [row({ row: 60, key: '2027-02-10', b: 510, c: 'Продукти', d: 'Їжа тест · ' + HOLD, e: DRAFT, bank: ['s1', 'Їжа тест', -510, 5411, '', ''] }),
    row({ row: 61, key: '2027-02-10', b: 310, c: '', d: 'Видача готівки · ' + HOLD, e: DRAFT, bank: ['s2', 'Видача готівки', -310, 6011, '', ''] }),
    row({ row: 62, key: '2027-03-01', b: 90, c: 'Продукти', d: 'Їжа тест · ' + HOLD, e: DRAFT, bank: ['s3', 'Їжа тест', -90, 5411, '', ''] }),
    row({ row: 63, key: '2027-02-10', b: 70, c: 'Продукти', d: 'Їжа тест · ' + HOLD, e: DRAFT, bank: ['s4', 'Їжа тест', -70, 5411, '', ''], acct: 'Інша картка' }),
    row({ row: 64, key: '2027-02-10', b: 60, c: 'Продукти', d: 'мій запис · ⏳ чекаю', e: DRAFT })];
  const q = C.planImport_(ctx([], j));
  eq(q.updates.map(u => [u.row, u.e, u.d]), [[60, FACT, 'Їжа тест'], [61, null, 'Видача готівки']], 'лише свої рядки з банку, старші за 31 день');
  eq([q.stats.stale, q.stats.promoted, q.stale], [2, 1, ['10.02 Їжа тест 510 ₴', '10.02 Видача готівки 310 ₴']]);
  assert.ok(q.log.some(l => l[0] === 's1' && /понад 31 день/.test(l[8])));
  // без «сьогодні» (старий виклик) нічого такого не робимо
  eq(C.planImport_(ctx([], j, { today: '' })).updates.length, 0);
});

/* ---------- імпорт ---------- */

function connected() {
  const env = setup(), c = env.ctx;
  c.connectMono();
  return env;
}
const jr = env => env.ss.getSheetByName('Журнал');
/** Рядки журналу з банку: [дата, сума, категорія, коментар, статус, номер операції, опис банку, MCC]. */
function put(env, rows) {
  const at = env.ctx.readJournal_(env.ss).find(o => o.blank).row;
  jr(env).getRange(at, 1, rows.length, 5).setValues(rows.map(r => [D(env, r[0]), r[1], r[2], r[3], r[4]]));
  rows.forEach((r, i) => jr(env).getRange(at + i, 25, 1, 4).setValues([[r[5], r[6], -r[1], r[7] || 5411]]));
  kit.recalc(env);
}
const JR = env => env.ctx.readJournal_(env.ss).filter(o => !o.blank), by = (env, id) => JR(env).find(o => o.bank[0] === id);

t('B-41 імпорт: виписку питаємо від дня найстарішої «⏳» цього рахунку: проведена стає фактом, «⏳», якої в банку вже немає, зникає, чернетку без «⏳» у старших днях не чіпаємо; без «⏳» вікно як і було: три дні', () => {
  const env = connected(), c = env.ctx, st = env.state;
  // без «⏳»: сьогодні й два попередні дні
  c.importBank_(env.ss);
  eq(st.calls.map(x => x[0]), [sec(env, '2027-03-22', '00:00')]);
  // чернетка «в обробці» 15.03 (9 днів тому), яку банк уже провів; «в обробці» 18.03, якої в банку вже немає; факт 17.03 і чернетка без «⏳» 19.03 лишаються:
  // дні, старші за звичайні три, питаємо лише заради «⏳», тож і прибираємо там лише «⏳»
  put(env, [['2027-03-15', 1330, 'Продукти', 'Їжа тест · ' + HOLD, DRAFT, 'p1', 'Їжа тест'], ['2027-03-18', 815, '', 'Кіно тест · ' + HOLD, DRAFT, 'p2', 'Кіно тест', 7832],
    ['2027-03-17', 200, 'Продукти', 'Їжа тест', FACT, 'p3', 'Їжа тест'], ['2027-03-19', 230, '', 'Таксі тест', DRAFT, 'p4', 'Таксі тест', 4121]]);
  st.items = [{ id: 'p1', time: sec(env, '2027-03-15', '09:00'), description: 'Їжа тест', mcc: 5411, amount: -133500, balance: 3866500 }];
  st.calls = [];
  const r = c.importBank_(env.ss);
  eq(st.calls.map(x => x[0]), [sec(env, '2027-03-15', '00:00')], 'від дня найстарішої «⏳»');
  eq([by(env, 'p1').e, by(env, 'p1').d, by(env, 'p1').b], [FACT, 'Їжа тест', 1335]);
  assert.ok(!by(env, 'p2') && !!by(env, 'p3') && !!by(env, 'p4'), 'скасована банком «⏳» зникла; факт і чернетка без «⏳» лишились');
  eq([r.vanished, r.facts, r.promoted], [1, 0, 1], 'нових операцій немає: фактом стала чернетка');
  // наступного разу «⏳» уже немає: знову три дні (і перекриття з минулим імпортом)
  st.calls = []; c.importBank_(env.ss);
  eq(st.calls.map(x => x[0]), [sec(env, '2027-03-22', '00:00')]);
});

t('B-41: «банк скасував» у днях, запитаних лише заради «⏳» (coverHold … coverFrom), прибирає тільки чернетки з позначкою; у звичайному вікні, як і досі, будь-яку чернетку', () => {
  const j = [row({ row: 70, key: '2027-03-12', b: 140, c: '', d: 'Кіно тест · ' + HOLD, e: DRAFT, bank: ['v1', 'Кіно тест', -140, 7832, '', ''] }),
    row({ row: 71, key: '2027-03-12', b: 230, c: '', d: 'Таксі тест', e: DRAFT, bank: ['v2', 'Таксі тест', -230, 4121, '', ''] }),
    row({ row: 72, key: '2027-03-23', b: 95, c: '', d: 'Кав\'ярня тест', e: DRAFT, bank: ['v3', 'Кав\'ярня тест', -95, 5814, '', ''] }),
    row({ row: 73, key: '2027-03-09', b: 60, c: '', d: 'Кіно тест · ' + HOLD, e: DRAFT, bank: ['v4', 'Кіно тест', -60, 7832, '', ''] }),
    row({ row: 74, key: '2027-03-12', b: 75, c: 'Продукти', d: 'Їжа тест · ' + HOLD, e: FACT, bank: ['v5', 'Їжа тест', -75, 5411, '', ''] })];
  const p = C.planImport_(ctx([], j, { coverFrom: '2027-03-22', coverHold: '2027-03-10', coverTo: '2027-03-24' }));
  eq(p.vanish, [70, 72], '«⏳» у розтягнутій частині й будь-яка чернетка звичайного вікна; раніше за coverHold і факти не чіпаємо');
  eq(C.planImport_(ctx([], j, { coverFrom: '2027-03-22', coverTo: '2027-03-24' })).vanish, [72], 'без coverHold: лише звичайне вікно');
  eq(C.planImport_(ctx([], j, { coverFrom: '2027-03-10', coverTo: '2027-03-24' })).vanish, [70, 71, 72], 'довге звичайне вікно (після перерви в імпорті): як і досі, усі чернетки');
});

t('B-41 імпорт: «⏳» старша за 31 день вікна не розтягує (банк так далеко за раз не віддає), а позначку втрачає; у звіті рядок про це', () => {
  const env = connected(), c = env.ctx, st = env.state;
  put(env, [['2027-02-10', 510, 'Продукти', 'Їжа тест · ' + HOLD, DRAFT, 'q1', 'Їжа тест']]);
  const r = c.importBank_(env.ss);
  eq(st.calls.map(x => x[0]), [sec(env, '2027-03-22', '00:00')]);
  eq([by(env, 'q1').e, by(env, 'q1').d], [FACT, 'Їжа тест']);
  eq([r.stale, r.drafts, r.facts, r.promoted], [['10.02 Їжа тест 510 ₴'], 0, 0, 1], 'нових операцій немає, тож і «одразу факт» нуль: фактом стала чернетка');
  const text = c.importReport_(r).join('\n');
  assert.ok(/чернеток стало «✅ факт»: <b>1<\/b>/.test(text) && !/Одразу «✅ факт»/.test(text), text);
  const tg = c.importText_(env.ss, r, { at: '12:45' });
  assert.ok(/✅ Банк провів, чернеток стало фактом: 1/.test(tg) && !/Одразу факт/.test(tg), tg);
  assert.ok(/«в обробці» понад 31 день: позначку знято: <b>10\.02 Їжа тест 510 ₴<\/b>/.test(text), text);
  assert.ok(text.indexOf('\u2014') < 0);
});

t('B-41 імпорт: виписка неповна (банк віддав шість повних сторінок): чернеток «банк скасував» не прибираємо', () => {
  const env = setup(), c = env.ctx, st = env.state;
  c.connectMono();
  put(env, [['2027-03-23', 815, '', 'Кіно тест', DRAFT, 'z1', 'Кіно тест', 7832]]);
  let k = 0;
  st.page = (from, to) => Array.from({ length: 500 }, () => ({ id: 'big' + (++k), time: to - 1, description: 'Їжа тест', mcc: 5411, amount: -100, balance: 100000 }));
  const items = c.fetchStatement_(TOKEN, 'acc1', sec(env, '2027-03-22', '00:00'), Math.floor(NOW / 1000));
  eq([items.length, items.partial], [3000, true]);
  st.page = (from, to) => [{ id: 'one', time: to - 60, description: 'Їжа тест', mcc: 5411, amount: -100, balance: 100000 }];
  assert.ok(!c.fetchStatement_(TOKEN, 'acc1', sec(env, '2027-03-22', '00:00'), Math.floor(NOW / 1000)).partial);
});

t('B-73: імпорт за період: позика на картку, гроші зі свого рахунку й нова покупка частинами є в підсумку (вікно, Telegram), як і у звичайному імпорті', () => {
  const env = connected(), c = env.ctx, st = env.state;
  c.modSet_(env.ss, 'debts', true);
  env.ss.getSheetByName('Налаштування').getRange('B4').setValue(D(env, '2027-01-01'));
  st.items = [{ id: 'L1', time: sec(env, '2027-03-08', '11:00'), description: 'Розстрочка на картку', mcc: 4829, amount: 660000, balance: 4660000 },
    { id: 'L2', time: sec(env, '2027-03-10', '11:00'), description: 'Їжа тест', mcc: 5411, amount: -12000, balance: 4648000 }];
  env.opts.promptText = ['1'];
  c.monoPeriodNow();
  const last = JSON.parse(env.userProps.getProperty('period_last')), win = env.calls.dialogs.pop().html.replace(/<[^>]+>/g, '');
  eq([last.ok, last.done, last.rep.drafts, (last.rep.notes || []).length], [true, 1, 2, 1]);
  const want = /💳 «Розстрочка на картку» 6 600 ₴ \(08\.03\): позика, у «мої» не йде\. Рядок боргу Розстрочка на картку/;
  assert.ok(want.test(win), win);
  assert.ok(want.test(c.periodText_(last).replace(/<[^>]+>/g, '')), c.periodText_(last));
  // примітки не ростуть без межі (підсумок живе у властивості користувача): не більше 12 рядків, решта числом
  const rep = {};
  for (let i = 0; i < 20; i++) c.periodNotes_(rep, ['рядок ' + i]);
  c.periodNotes_(rep, ['рядок 3']);                                        // той самий рядок з наступного вікна: без повтору
  eq([rep.notes.length, rep.notesMore, c.periodNoteLines_(rep).length], [12, 8, 13]);
  assert.ok(JSON.stringify(c.periodNotes_({}, [Array(4100).join('я')])).length < 200, 'задовгий рядок не зберігаємо');
});

t('B-69: три рахунки й важкий розбір: рахунок, який не встигає до шостої хвилини, лишається наступному запуску за хвилину; той питає банк лише про нього', () => {
  const env = setup(), c = env.ctx, st = env.state;
  st.accounts = [{ id: 'acc1', currencyCode: 980, type: 'black', creditLimit: 0, balance: 4000000, iban: 'UA00TEST1', maskedPan: ['000000******4321'] },
    { id: 'acc2', currencyCode: 980, type: 'white', creditLimit: 0, balance: 100000, iban: 'UA00TEST2', maskedPan: ['000000******5522'] },
    { id: 'acc3', currencyCode: 980, type: 'fop', creditLimit: 0, balance: 200000, iban: 'UA00TEST30007' }];
  c.cnMonoSave(TOKEN, ['acc1', 'acc2', 'acc3'], '');
  const keys = c.accList_(env.ss).map(a => a.key), names = c.accList_(env.ss).map(a => a.name);
  assert.strictEqual(keys.length, 3);
  const byAcc = {};
  st.page = null;
  env.opts.mono = url => {
    if (/client-info$/.test(url)) return { code: 200, body: { name: 'Тест', accounts: st.accounts } };
    const m = /\/personal\/statement\/(\w+)\/(\d+)(?:\/(\d+))?/.exec(url);
    st.calls.push(m[1]);
    return { code: 200, body: byAcc[m[1]] || [] };
  };
  ['acc1', 'acc2', 'acc3'].forEach((a, i) => { byAcc[a] = [{ id: 'b' + i, time: sec(env, TODAY, '09:0' + i), description: 'Їжа тест', mcc: 5411, amount: -(1040 + i) * 100, balance: 100000 }]; });
  // годинник, що йде: пауза між виписками рухає час, а розбір одного рахунку «триває» 70 секунд
  const clock = vm.runInContext('(() => { let x = Date.now(); Date.now = () => x; Utilities.sleep = ms => { x += ms; }; const f = bankIngest_; bankIngest_ = function () { x += 70000; return f.apply(this, arguments); }; return { now: () => x }; })()', c);
  st.calls = [];
  const t0 = clock.now(), r = c.runImport_(0);
  eq([st.calls, r.more, r.drafts], [['acc1', 'acc2', 'acc3'], [names[2]], 2], 'третій рахунок лишився: до нього дійшли на ' + Math.round((clock.now() - t0) / 1000) + '-й секунді');
  eq(JSON.parse(env.userProps.getProperty('imp_more')).keys, [keys[2]]);
  assert.strictEqual(env.docProps.getProperty('bank_last_to:' + keys[2]), null, 'його вікно виписки не зсунуте');
  eq(env.triggers.filter(x => x.getHandlerFunction() === 'mbsImportRetry').map(x => x.spec.after), [60000], 'продовження за хвилину');
  assert.ok(/⏳ За один запуск не встиг: /.test(c.importText_(env.ss, r, { at: '10:00', attempt: 0 })));
  assert.ok(c.importReport_(r).some(x => /За один запуск не встиг \(Google дає скрипту 6 хвилин\)/.test(x)));
  // продовження: лише третій рахунок, без паузи
  st.calls = [];
  const sleep0 = clock.now(), r2 = c.mbsImportRetry();
  eq([st.calls, r2.more, r2.drafts, env.userProps.getProperty('imp_more')], [['acc3'], [], 1, null]);
  assert.ok(clock.now() - sleep0 < 61000 + 70000, 'без паузи між виписками');
  eq(env.triggers.filter(x => x.getHandlerFunction() === 'mbsImportRetry').length, 0);
  eq(c.readJournal_(env.ss).filter(o => /^b\d$/.test(String(o.bank[0]))).length, 3);
  // три продовження поспіль не допомогли (один рахунок сам довший за запас): далі розбираємо все, що є
  env.userProps.setProperty('imp_more', JSON.stringify({ keys: keys, n: 3, t: Math.floor(clock.now() / 1000) }));
  ['acc1', 'acc2', 'acc3'].forEach((a, i) => { byAcc[a] = [{ id: 'c' + i, time: sec(env, TODAY, '09:3' + i), description: 'Їжа тест', mcc: 5411, amount: -(1100 + i) * 100, balance: 100000 }]; });
  const r3 = c.runImport_(0);
  eq([r3.more, r3.drafts], [[], 3]);
});

console.log(n + ' тестів пройшло');
