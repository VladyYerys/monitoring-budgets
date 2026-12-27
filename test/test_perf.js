// Фаза 0 оптимізації (0.5.22): секундомір запусків. Лише час (жодних сум і назв), один запис властивості на запуск,
// блок «⏱ Швидкість» у «🩺 Стан таблиці»; помилка секундоміра роботу не зупиняє. Дані вигадані.
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const K = (c, s) => vm.runInContext(s, c);
const TZ = 'Europe/Kiev', TOKEN = 'uTestToken' + 'x'.repeat(30);

function setup(opts) {
  const env = makeEnv(opts || {});
  env.ss.insertSheet('Аркуш1');
  env.ctx.setupTemplate();
  env.docProps.deleteProperty('perf');
  return env;
}
const perf = env => JSON.parse(env.docProps.getProperty('perf') || 'null');
const day = (env, d) => env.Utilities.formatDate(new Date(Date.now() + (d || 0) * 86400000), TZ, 'yyyy-MM-dd');
// годинник скрипта, що йде на 100 мс за кожне Date.now(): етапи мають ненульову тривалість
const tickClock = env => vm.runInContext('(() => { let x = Date.now(); Date.now = () => (x += 100); })()', env.ctx);

t('чисті: запуск додається до збереженого; новий день: сьогоднішнє стає «учора»; етапи: 8 найдовших від 50 мс; тексти блоку', () => {
  const c = setup().ctx, T = 1.8e12;
  let a = c.perfAdd_(null, { kind: 'tick', t: T, ms: 8400, st: { 'reg.pf': 5100, sort: 1200, shadow: 900, reg: 300, mods: 20 }, rj: [1300, 4100, 3900], work: true }, '2027-03-10');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(a.k.tick.last.st)), { 'reg.pf': 5100, sort: 1200, shadow: 900, reg: 300 }, 'менше 50 мс не зберігаємо');
  assert.ok(a.k.tick.work && a.k.tick.max && a.sum === 8400 && a.n === 1 && a.day === '2027-03-10' && a.y === null);
  a = c.perfAdd_(a, { kind: 'tick', t: T + 900000, ms: 400, st: { shadow: 380 }, rj: [], work: false }, '2027-03-10');
  assert.strictEqual(a.k.tick.last.ms, 400); assert.strictEqual(a.k.tick.work.ms, 8400, '«з роботою» лишається'); assert.strictEqual(a.k.tick.max.ms, 8400);
  assert.strictEqual(a.sum, 8800); assert.strictEqual(a.n, 2);
  const many = {}; for (let i = 0; i < 12; i++) many['s' + i] = 100 + i;
  assert.strictEqual(Object.keys(c.perfAdd_(null, { kind: 'imp', t: T, ms: 5000, st: many, rj: [1, 2, 3, 4, 5, 6, 7, 8], work: false }, '2027-03-10').k.imp.last.st).length, 8);
  const hm = x => (x === T ? '13:01' : x === T + 900000 ? '13:16' : '05:02');
  let lines = c.perfLines_(a, hm);
  assert.strictEqual(lines[0], 'Запуск кожні 15 хв: останній <b>0,4 с (13:16)</b> · останній з роботою 8,4 с (13:01: «План і факт» 5,1 с · порядок журналу 1,2 с · ' +
    'копія захисту 0,9 с · плани 0,3 с)');
  assert.ok(/^Читання журналу в одному запуску \(13:01\): 1,3 с · 4,1 с · 3,9 с\. Перше: без записів скрипта/.test(lines[1]), lines[1]);
  assert.ok(/^Разом сьогодні: 8,8 с, запусків 2\. Межа Google для особистого акаунта: 90 хв/.test(lines[2]), lines[2]);
  // наступного дня: імпорт на 1 хв 14 с
  a = c.perfAdd_(a, { kind: 'imp', t: T + 1, ms: 74200, st: { bank: 62000, sort: 1100, tg: 900 }, rj: [1200], work: false }, '2027-03-11');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(a.y)), { day: '2027-03-10', sum: 8800, n: 2, max: 8400 });
  assert.ok(!a.k.tick.max && a.k.tick.last && a.k.tick.work, 'найдовший за вчора прибрано, останні лишились');
  lines = c.perfLines_(a, hm);
  assert.ok(lines.some(l => l === 'Імпорт з банку: останній <b>1 хв 14 с (05:02: банк і журнал 62,0 с · порядок журналу 1,1 с · Telegram 0,9 с)</b>'), lines.join('\n'));
  assert.ok(lines.some(l => /^Разом сьогодні: 1 хв 14 с, запусків 1 · учора 8,8 с, запусків 2, найдовший 8,4 с\./.test(l)), lines.join('\n'));
  assert.ok(/Замірів ще немає/.test(c.perfLines_(null, hm)[0]) && /Замірів ще немає/.test(c.perfLines_({ v: 0 }, hm)[0]));
  assert.ok(!/₴/.test(lines.join(' ')), 'лише час');
});

t('запуск кожні 15 хв: один запис «perf» на запуск; без змін: лише час; після правки: «з роботою», етапи й читання журналу', () => {
  const env = setup(), c = env.ctx, dp = env.docProps;
  dp.setProperty('lastEdit', String(Date.now() - 100000));
  c.mbsTick();                                                        // перший запуск дня: порядок, плани, щоденні етапи
  c.mbsTick();                                                        // нічого не змінилось
  let p = perf(env);
  assert.ok(p && p.v === 1 && p.day === day(env, 0) && p.n === 2 && p.k.tick && p.k.tick.last && p.k.tick.work, JSON.stringify(p));
  assert.ok(p.k.tick.last.t >= p.k.tick.work.t && p.sum >= p.k.tick.last.ms);
  assert.strictEqual(p.k.tick.last.rj.length, 0, 'запуск без змін журнал цілком не читає');
  // правка в журналі: порядок і плани; годинник іде, тож етапи видно
  tickClock(env);
  const now = K(c, 'Date.now()');
  dp.setProperties({ lastEdit: String(now - 60000), reg_t: String(now - 120000), sort_seen: String(now - 120000) });
  let sets = 0; const set0 = dp.setProperty; dp.setProperty = function (k, v) { if (k === 'perf') sets++; return set0.apply(this, arguments); };
  c.mbsTick();
  dp.setProperty = set0;
  assert.strictEqual(sets, 1, 'один запис на запуск');
  p = perf(env);
  assert.strictEqual(p.n, 3); assert.strictEqual(p.k.tick.last.t, p.k.tick.work.t, 'цей запуск з роботою');
  const st = p.k.tick.last.st;
  assert.ok(st.sort >= 100 && st['reg.prep'] >= 100 && st.shadow >= 100 && Object.keys(st).length === 8, JSON.stringify(st));   // 8 найдовших
  assert.ok(p.k.tick.last.rj.length >= 1 && p.k.tick.last.rj.every(x => x >= 100), 'читання журналу: ' + JSON.stringify(p.k.tick.last.rj));
  assert.ok(p.k.tick.last.ms >= Object.keys(st).reduce((s, k) => s + st[k], 0), 'запуск не коротший за суму етапів');
});
t('«🩺 Стан таблиці»: блок «⏱ Швидкість»; до першого запуску: «замірів ще немає»', () => {
  const env = setup(), c = env.ctx;
  c.tableStatus();
  let html = env.calls.dialogs.pop().html;
  assert.ok(/⏱ Швидкість/.test(html) && /Замірів ще немає/.test(html), html.replace(/<[^>]+>/g, ' ').slice(0, 300));
  env.docProps.setProperty('lastEdit', String(Date.now() - 100000));
  c.mbsTick();
  c.tableStatus();
  html = env.calls.dialogs.pop().html.replace(/<[^>]+>/g, ' ');
  assert.ok(/Запуск кожні 15 хв: останній\s+\d+,\d с \(\d\d:\d\d/.test(html) && /Разом сьогодні: .* запусків 1/.test(html) && /90 хв запусків за розкладом/.test(html), html.slice(0, 600));
});

t('імпорт з банку: один запуск «imp» (runImport_ з importBank_ усередині не рахується двічі), етапи; ранковий Telegram: «morning»', () => {
  const state = { items: [], accounts: [{ id: 'acc1', currencyCode: 980, type: 'black', creditLimit: 5000000, balance: 4000000, iban: 'UA00TEST', maskedPan: ['000000******4321'] }] };
  const env = setup({ promptText: TOKEN, mono: url => (/api\.telegram\.org/.test(url) ? { code: 200, body: { ok: true, result: {} } }
    : /client-info$/.test(url) ? { code: 200, body: { name: 'Тест', accounts: state.accounts } } : /\/personal\/statement\//.test(url) ? { code: 200, body: state.items } : { code: 404, body: 'no' }) });
  const c = env.ctx, k = day(env, 0), sec = hhmm => Math.floor(env.Utilities.parseDate(k + ' ' + hhmm + ':00', TZ, 'yyyy-MM-dd HH:mm:ss').getTime() / 1000);
  state.items = [{ id: 'p1', time: sec('00:05'), description: 'TECHNOMIX', mcc: 5732, amount: -34000, balance: 3966000, commissionRate: 0 }];
  state.accounts[0].balance = 3966000;
  c.connectMono();
  env.docProps.deleteProperty('perf');
  env.userProps.setProperties({ tg_token: '123456:' + 'Z'.repeat(35), tg_chat: '42' });
  tickClock(env);
  const r = c.runImport_(0);
  assert.ok(r && r.drafts === 1, JSON.stringify(r && r.drafts));
  let p = perf(env);
  assert.strictEqual(p.n, 1, 'один запуск');
  assert.ok(p.k.imp && p.k.imp.last.st.bank >= 100 && p.k.imp.last.st.sort >= 100 && p.k.imp.last.rj.length >= 1, JSON.stringify(p.k.imp));
  assert.ok(!p.k.tick);
  c.importBank_(env.ss);                                               // з меню: теж з секундоміром
  assert.strictEqual(perf(env).n, 2);
  const m = c.sendMorning_(env.ss, true);
  assert.ok(m.ok, JSON.stringify(m));
  p = perf(env);
  assert.ok(p.n === 3 && p.k.morning && p.k.morning.last.st.build >= 100, JSON.stringify(p.k.morning));
  const text = env.docProps.getProperty('perf');                       // мітки часу прибираємо: у 1798334099518 теж є «340», і набір падав залежно від хвилини запуску
  assert.ok(text.length < 3000 && !/TECHNOMIX|\b340(00)?\b|₴/.test(text.replace(/"t":\d+/g, '')), 'лише час, без сум і назв');
});

t('секундомір не ламає роботу: властивість не пишеться (помилка), а запуск усе одно впорядковує журнал і повертає результат імпорту', () => {
  const env = setup(), c = env.ctx, dp = env.docProps, j = env.ss.getSheetByName('Журнал');
  const D = d => env.Utilities.parseDate(day(env, d), TZ, 'yyyy-MM-dd');
  j.getRange('A30:E31').setValues([[D(-3), 120, 'Продукти', 'TECHNOMIX', '✅ факт'], [D(-1), 80, 'Продукти', 'HOMEMAX', '✅ факт']]);
  const set0 = dp.setProperty; dp.setProperty = function (k) { if (k === 'perf') throw new Error('немає місця'); return set0.apply(this, arguments); };
  dp.setProperty('lastEdit', String(Date.now() - 100000));
  c.mbsTick();
  const rows = c.readJournal_(env.ss).filter(o => !o.blank && !c.isPlan_(o.e)).map(o => o.d);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(rows)), ['HOMEMAX', 'TECHNOMIX'], 'найновіше зверху');
  assert.strictEqual(env.docProps.getProperty('perf'), null);
  assert.strictEqual(c.perfRun_('tick', () => 42), 42, 'результат запуску повертається');
  assert.throws(() => c.perfRun_('tick', () => { throw new Error('справжня помилка'); }), /справжня помилка/, 'помилку роботи секундомір не ховає');
  assert.strictEqual(K(c, 'PERF_'), null, 'після запуску секундомір вимкнено');
});

console.log(n + ' tests passed');
