// Режими сповіщень «Тиша · Картинка · Усе» (0.6.0): щодня один графік «Гроші до зарплати» без тексту й звуку, година на вибір, рядок зі звуком, лише коли горить.
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock'), kit = require('./perfkit');
const K = (c, s) => vm.runInContext(s, c);
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const BOT = '123456789:' + 'A'.repeat(35), TZ = 'Europe/Kiev', NT = '🔔 Сповіщення', FACT = '✅ факт', PLAN = 'план', REG = '🔁 план регулярний';
const sp = s => String(s || '').replace(/\u00a0/g, ' ');                  // нерозривні пробіли в сумах підпису
const at = (k, hm) => Date.parse(k + 'T' + (hm || '07:03') + ':00+02:00'), eq = (a, b, m) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), m);

/** Таблиця з підключеним ботом, «зараз» застигло. env.tg: запити до Telegram { m: метод, text, q: параметри адреси, loud, titles }. */
function setup(o) {
  o = o || {};
  const tg = [];
  const env = makeEnv({ promptText: BOT, mono: (url, q) => {
    const m = url.match(/api\.telegram\.org\/bot[^/]+\/(\w+)(?:\?(.*))?$/);
    if (!m) return { code: 404, body: 'no' };
    if (m[1] === 'getMe') return { code: 200, body: { ok: true, result: { username: 'test_mb_bot' } } };
    if (m[1] === 'getUpdates') return { code: 200, body: { ok: true, result: [{ update_id: 1, message: { text: '/start', date: 9e9, chat: { id: 77, type: 'private' } } }] } };
    const body = typeof q.payload === 'string' ? JSON.parse(q.payload) : null, p = Object.fromEntries(new URLSearchParams(m[2] || ''));
    const rec = { m: m[1], text: sp(body && body.text), cap: sp(p.caption || (p.media ? JSON.parse(p.media)[0].caption : '')), loud: body ? body.disable_notification === false : p.disable_notification !== 'true',
      titles: body ? [] : Object.keys(q.payload).map(k => q.payload[k].chart.spec.opts.title), specs: body ? [] : Object.keys(q.payload).map(k => q.payload[k].chart.spec) };
    if (env.tgFail && env.tgFail(rec)) return { code: 502, body: { ok: false, description: 'down' } };
    tg.push(rec);
    return { code: 200, body: { ok: true, result: {} } };
  } });
  kit.freeze(env, o.at || at('2027-03-10'));
  env.ss.insertSheet('Аркуш1'); env.ctx.setupTemplate();
  env.tg = tg;
  if (!o.off) env.userProps.setProperties({ tg_token: BOT, tg_chat: '77' });
  if (o.mode) env.ntMode(o.mode);
  env.ss.getSheetByName('Налаштування').getRange('B4').setValue(D(env, '2027-02-01'));
  if (!o.bare) money(env, o.rows, o.main);
  if (!o.reports) said(env);
  return env;
}
/** Тиждень і місяць уже надіслано: лишається саме ранкове. */
function said(env) { const c = env.ctx, today = c.todayKey_(env.ss); env.docProps.setProperties({ rep_week: c.weekOf_(today).key, rep_month: c.prevYm_(today.slice(0, 7)) }); }
const D = (env, k) => env.Utilities.parseDate(k + ' 00:00:00', TZ, 'yyyy-MM-dd HH:mm:ss');
const nt = env => env.ss.getSheetByName(NT), rowOf = (env, id) => 1 + nt(env).getRange('G1:G40').getValues().findIndex(x => x[0] === id), last = (env, id) => String(nt(env).getRange(rowOf(env, id), 6).getValue());
const morning = env => env.triggers.filter(x => x.getHandlerFunction() === 'mbsMorning').map(x => [x.spec.hour, x.spec.minute]);
const kinds = env => env.tg.map(x => x.m);

/** «Пораховане» на «Головному» (макет формул не рахує). */
function main(env, vals) {
  const sh = env.ss.getSheetByName('Головне'), names = sh.getRange(1, 1, 120, 1).getValues().map(x => x[0]);
  Object.keys(vals).forEach(l => { const r = 1 + names.indexOf(l); assert.ok(r > 0, l); sh.put(r, 2, /^\d{4}-\d\d-\d\d$/.test(vals[l]) ? D(env, vals[l]) : vals[l], sh.cell(r, 2).f); });
}
// період від зарплати 05.03 до наступної 22.03: [дата, сума, категорія, коментар, статус, у «мої» (S), з «моїх» (T), план (AI), період (AJ)]
const ROWS = [
  ['2027-03-05', 31000, 'Зарплата', 'ТОВ ТЕСТ', FACT, 31000, 0, 0, '2027-03-05'], ['2027-03-06', 9400, 'Оренда житла', '', FACT, 0, 9400, 0, '2027-03-05'],
  ['2027-03-08', 2130, 'Продукти', 'HOMEMAX', FACT, 0, 2130, 0, '2027-03-05'], ['2027-03-04', 777, 'Продукти', 'минулий період', FACT, 0, 777, 0, '2027-02-22'],
  ['2027-03-09', 610, 'Комуналка', '[Регулярний] Вода: 03.2027', REG, 0, 0, -610, '2027-03-05'], ['2027-03-12', 3140, 'Комуналка', '[Регулярний] Світло: 03.2027', REG, 0, 0, -3140, '2027-03-05'],
  ['2027-03-18', 6050, 'Заплати собі', 'Відпустка', PLAN, 0, 0, -6050, '2027-03-05'], ['2027-03-22', 26000, 'Зарплата', '[Регулярний] Аванс: 03.2027', REG, 0, 0, 26000, '2027-03-22'],
  ['2027-03-25', 8200, 'Кредит / розстрочка', '[Регулярний] Телефон: 03.2027', REG, 0, 0, -8200, '2027-03-22'],
];
const MAIN = { 'Сьогодні': '2027-03-10', 'Доступно моїх сьогодні': 19470, 'Можна на день': 805, 'На картці зараз': 19470, 'Кредитний ліміт': 40000, 'Доступно з лімітом': 59470,
  'Період «моїх»: ключ': '2027-03-05', 'Фокус: наступний період': 0, 'Наступний період: з': '2027-03-22', 'Фокус-період: до': '2027-03-21', 'Фокус-період: на кінець за планом': 9670, 'Фокус-період: вільно на день': 805 };
function money(env, rows, vals) {
  const j = env.ss.getSheetByName('Журнал');
  (rows || ROWS).forEach((x, i) => {
    j.getRange(5 + i, 1, 1, 5).setValues([[D(env, x[0]), x[1], x[2], x[3], x[4]]]);
  });
  kit.recalc(env);
  (rows || ROWS).forEach((x, i) => [[18, x[7] > 0 || x[5] ? 'надходження' : ''], [19, x[5]], [20, x[6]], [35, x[7]], [36, D(env, x[8])]].forEach(y => j.put(5 + i, y[0], y[1], j.cell(5 + i, y[0]).f)));
  main(env, Object.assign({}, MAIN, vals || {}));
}
const chart = (env, k) => { const r = env.ctx.tgpPng_(env.ctx.tgpCtx_(env.ss, {}), k || 'pay'); return Object.assign(r, { cap: sp(r.cap) }); };
const tableOf = r => r.blob.chart.spec.table;

t('типово «Картинка», 7:00, «коли горить» увімкнено: три вибори вгорі, таблиця з 22 рядками схована; під час підключення бот каже, що приходитиме, і одразу надсилає перший графік', () => {
  const env = setup({ off: true }), c = env.ctx, s = nt(env);
  eq(s.getRange('A2:B4').getValues(), [['Режим', 'Картинка'], ['Година', 'о 7:00'], ['Рядок, коли горить', 'так']]);
  eq(s.getRange('B2').getDataValidation().spec.list, ['Картинка', 'Тиша', 'Усе']);
  assert.ok(s.isRowHiddenByUser(6) && s.isRowHiddenByUser(28) && !s.isRowHiddenByUser(5), 'таблиця потрібна лише режиму «Усе»');
  assert.ok(/ще не підключено/.test(s.getRange('A5').getValue()));
  c.cnTgToken(BOT); eq(c.cnTgPoll().ok, true);
  eq(morning(env), [[7, 0]]);
  eq(kinds(env), ['sendMessage', 'sendPhoto']);
  assert.ok(env.tg[0].loud && /підключено\. Далі: щодня о 7:00 одна картинка без звуку: ваша мета, а доки її не вписано, «Гроші до зарплати»/.test(env.tg[0].text), env.tg[0].text);
  assert.ok(!env.tg[1].loud); eq(env.tg[1].titles, ['Гроші до зарплати 22.03']);
  assert.ok(/^📨 Telegram підключено ✓/.test(s.getRange('A5').getValue()), s.getRange('A5').getValue());
  const st = c.cnState();
  eq([st.nt.mode, st.nt.hour, st.nt.voice, st.nt.modes.map(x => x.id)], ['Картинка', 7, true, ['Картинка', 'Тиша', 'Усе']]);
});

t('«Гроші до зарплати»: «мої» від зарплати до сьогодні фактом, далі за планами (і простроченими) до дня перед наступною зарплатою; кінець і цифри ті самі, що в шапці', () => {
  const env = setup(), r = chart(env), tb = tableOf(r), day = k => tb.rows.find(x => x[0] === k);
  eq(tb.cols.map(x => x[1]), ['', 'Факт', 'За планом', 'Сьогодні']);
  eq([tb.rows[0], day('06.03'), day('08.03')], [['05.03', 31000, null, null], ['06.03', 21600, null, null], ['08.03', 19470, null, null]]);
  eq(day('10.03'), ['10.03', 19470, 18860, 19470], 'сьогодні: факт і план з простроченою водою');
  eq([day('12.03'), day('17.03'), day('18.03'), tb.rows[tb.rows.length - 1]], [['12.03', null, 15720, null], ['17.03', null, 15720, null], ['18.03', null, 9670, null], ['21.03', null, 9670, null]]);
  assert.strictEqual(r.cap, 'Мої 19 470 ₴ · на день 805 ₴ · до зарплати 22.03 лишиться 9 670 ₴');
  // план веде в мінус: окремий колір, слова теж
  const e2 = setup({ rows: ROWS.concat([['2027-03-15', 14000, 'Техніка', 'ноутбук', PLAN, 0, 0, -14000, '2027-03-05']]), main: { 'Можна на день': 0, 'Фокус-період: на кінець за планом': -4330 } }), r2 = chart(e2), t2 = tableOf(r2);
  eq(t2.cols.map(x => x[1]), ['', 'Факт', 'За планом', 'З ліміту', 'Сьогодні']);
  eq([t2.rows.find(x => x[0] === '15.03'), t2.rows.find(x => x[0] === '18.03'), t2.rows.find(x => x[0] === '19.03')], [['15.03', null, 1720, null, null], ['18.03', null, -4330, -4330, null], ['19.03', null, null, -4330, null]]);
  assert.strictEqual(r2.cap, 'Мої 19 470 ₴ · до зарплати 22.03 забракне 4 330 ₴, піде з ліміту');
  e2.ctx.modSet_(e2.ss, 'credit', false);
  const r3 = chart(e2); eq(tableOf(r3).cols[3][1], 'У мінусі'); assert.ok(/забракне 4 330 ₴$/.test(r3.cap), r3.cap);
});

t('«Гроші до зарплати»: період закінчується сьогодні: і наступний; зарплати в планах немає: до кінця місяця; порожня таблиця: графіка немає, бот мовчить', () => {
  const env = setup({ at: at('2027-03-21'), main: { 'Сьогодні': '2027-03-21', 'Доступно моїх сьогодні': 340, 'Фокус: наступний період': 1, 'Фокус-період: до': '2027-04-04', 'Фокус-період: на кінець за планом': 17800, 'Фокус-період: вільно на день': 1187 } });
  const r = chart(env), rows = tableOf(r).rows;
  eq([rows.find(x => x[0] === '22.03').slice(0, 3), rows.find(x => x[0] === '25.03').slice(0, 3), rows[rows.length - 1][0]], [['22.03', null, 26000], ['25.03', null, 17800], '04.04']);
  assert.strictEqual(r.cap, 'Мої 340 ₴ · зарплата завтра · після неї до 04.04 лишиться 17 800 ₴, на день 1 187 ₴');
  assert.ok(/13\u00a0900\u00a0₴/.test(env.ctx.payCap_({ own: 13900, day: 0, tot: 1, end: '2027-04-04', pay: true })), 'сума не рветься на два рядки');
  const cap = o => sp(env.ctx.payCap_(Object.assign({ own: 340, day: 0, tot: 100, end: '2027-04-04', pay: true, credit: true, next: true, from: '2027-03-19', today: '2027-03-21' }, o)));
  assert.ok(/зарплата 19\.03 ще не прийшла/.test(cap({})));
  assert.strictEqual(cap({ next: false, pay: false, own: -1200, tot: -1500 }), 'Мої −1 200 ₴ (з ліміту) · до кінця місяця забракне 1 500 ₴, піде з ліміту');
  const m = setup({ main: { 'Фокус-період: до': '' } });
  eq([chart(m).title, tableOf(chart(m)).rows.slice(-1)[0][0]], ['Гроші до кінця місяця', '31.03']);
  const bare = setup({ bare: true });
  assert.strictEqual(chart(bare).skip, true);
  const s = bare.ctx.sendMorning_(bare.ss, false);
  assert.ok(s.ok && s.skipped, JSON.stringify(s)); eq(bare.tg.length, 0, 'немає операцій: нічого не надсилаємо');
});

t('«Картинка»: о вибраній годині рівно одне фото без звуку й тексту, вдруге того ж дня нічого; після імпорту, збою й оновлення тиша; «📄 Підсумок текстом» з меню працює', () => {
  const env = setup(), c = env.ctx;
  c.mbsMorning();
  eq(kinds(env), ['sendPhoto']); eq([env.tg[0].loud, env.tg[0].titles, env.tg[0].cap], [false, ['Гроші до зарплати 22.03'], '📈 Мої 19 470 ₴ · на день 805 ₴ · до зарплати 22.03 лишиться 9 670 ₴']);
  eq([env.docProps.getProperty('tg_sent_day'), last(env, 'morning')], ['2027-03-10', '10.03 07:03 ✅ графік']);
  assert.ok(/останнє: 10\.03 07:03 ✅ графік · 🌅 Ранковий підсумок/.test(nt(env).getRange('A5').getValue()));
  c.mbsMorning(); eq(env.tg.length, 1);
  ['import', 'importFail', 'update', 'morning', 'week'].forEach(id => assert.strictEqual(c.ntSkip_(env.ss, id, { ops: 3, final: true, err: true, alerts: 5, weekOps: 9 }), 'режим «Картинка»', id));
  c.telegramTestNow();
  assert.ok(env.tg.some(x => x.m === 'sendMessage' && /Підсумок ·/.test(x.text) && !x.loud), 'з меню: повний текст');
});

t('графік не вийшов: той самий підпис коротким тихим рядком; Telegram недоступний: день не позначено, повтор за 20 хв і тоді надіслано', () => {
  const env = setup(), c = env.ctx;
  env.opts.chartPng = () => { throw new Error('не малюється'); };
  c.mbsMorning();
  eq(env.tg.map(x => [x.m, x.loud, x.text]), [['sendMessage', false, '📈 Мої 19 470 ₴ · на день 805 ₴ · до зарплати 22.03 лишиться 9 670 ₴']]);
  assert.ok(/✅ рядок \(графік не вийшов\)/.test(last(env, 'morning')), last(env, 'morning'));
  const e2 = setup(); e2.tgFail = () => true;
  e2.ctx.mbsMorning();
  eq([e2.tg.length, e2.docProps.getProperty('tg_sent_day')], [0, null]); assert.ok(e2.triggers.some(x => x.getHandlerFunction() === 'mbsMorningRetry'));
  e2.tgFail = null; e2.ctx.mbsMorningRetry();
  eq(kinds(e2), ['sendPhoto']); eq(e2.docProps.getProperty('tg_sent_day'), '2027-03-10');
});

t('під підписом слово лише тоді, коли цифрам не можна вірити: банк не відпрацював звечора, таблиця рахує за вчора, оновлення зупинилось', () => {
  const env = setup({ main: { 'Сьогодні': '2027-03-09' } }), c = env.ctx;
  env.userProps.setProperty('mono_token', 'uTest'); c.importTriggers_(TZ);
  env.docProps.setProperties({ bank_last_ok: new Date(at('2027-03-09', '12:46')).toISOString(), schema_fail: JSON.stringify({ to: c.schemaLast_(), msg: 'x' }) });
  c.mbsMorning();
  eq(kinds(env), ['sendPhoto']);
  eq(env.tg[0].cap.split('\n').slice(1), ['⚠️ Таблиця ще рахує за вчора.', '⚠️ Банк востаннє 09.03 12:46: цифри неповні.', '⚠️ Оновлення таблиці зупинилось: меню «🩺 Стан таблиці».']);
});

t('тиждень і місяць: «Картинка» лише графіками (тиждень 2, місяць 2, без «План і факт»), «Тиша» нічого, «Усе» тексти без звуку; місяць в «Історію» пишеться завжди', () => {
  const old = [['2027-02-22', 1300, 'Продукти', 'HOMEMAX', FACT, 0, 1300, 0, '2027-02-22'], ['2027-02-24', 740, 'Таксі', 'Таксі тест', FACT, 0, 740, 0, '2027-02-22'], ['2027-02-16', 910, 'Продукти', 'HOMEMAX', FACT, 0, 910, 0, '2027-02-05']];
  const run = mode => { const env = setup({ mode: mode, reports: true, at: at('2027-03-01'), rows: old, main: { 'Сьогодні': '2027-03-01', 'Період «моїх»: ключ': '2027-02-22' } }); env.ctx.mbsMorning(); return env; };
  const p = run('Картинка');                                             // 1 березня 2027: понеділок і перше число
  eq(p.tg.filter(x => x.text).length, 0, 'жодного тексту: ' + p.tg.map(x => x.text).join('|')); assert.ok(p.tg.every(x => !x.loud));
  eq(p.tg.map(x => x.titles), [['Гроші до зарплати 22.03'], ['Тиждень по днях', 'Найбільші категорії тижня'], ['Лютий 2027 за категоріями']]);
  assert.ok(/✅ графіків: 2/.test(last(p, 'week')) && /✅ графіків: 1/.test(last(p, 'month')) && /⏭ режим «Картинка»/.test(last(p, 'planfact')));
  const q = run('Тиша');
  eq(q.tg.length, 0); eq(q.docProps.getProperty('tg_sent_day'), '2027-03-01');
  assert.ok(/⏭ режим «Тиша»/.test(last(q, 'week')) && /⏭ режим «Тиша»/.test(last(q, 'month')));
  [p, q].forEach(e => eq([e.docProps.getProperty('rep_month'), e.docProps.getProperty('mh_last'), String(e.ss.getSheetByName('Історія місяців').getRange('A4').getValue())], ['2027-02', '2027-02', '2027-02']));
  const a = run('Усе');
  assert.ok(a.tg.filter(x => x.text).length >= 3 && a.tg.every(x => !x.loud), 'тексти є, звуку немає');
});

/* ---------- рядок, коли горить ---------- */

const GAP = { 'Розрив за планом: з': '2027-03-15', 'Розрив за планом: до': '2027-03-21', 'Розрив за планом: бракує до': 2300, 'Розрив за планом: закриє надходження': '2027-03-22' };

t('гроші: за 7 днів забракне навіть з лімітом: один рядок зі звуком перед графіком, наступного дня мовчить, напередодні каже ще раз (платіж і скільки є); далеко чи покрито: тиша', () => {
  const env = setup({ main: GAP }), c = env.ctx, day = (k, vals) => { kit.freeze(env, at(k)); main(env, Object.assign({ 'Сьогодні': k }, vals || {})); said(env); env.tg.length = 0; c.mbsMorning(); return env.tg.filter(x => x.text); };
  let m = day('2027-03-10');
  eq(m.map(x => [x.loud, x.text]), [[true, '🔴 <b>15.03 забракне 2 300 ₴</b> навіть з лімітом. Надходження: 22.03. Можна перенести: «Заплати собі» 6 050 ₴.']]);
  eq(kinds(env), ['sendMessage', 'sendPhoto'], 'спершу голос, потім тихий графік');
  eq(day('2027-03-11').length, 0); eq(day('2027-03-12', { 'Розрив за планом: з': '2027-03-14' }).length, 0, 'той самий розрив, зсунувся на день');
  // напередодні: 14-го платіж 6 050, а є 4 000
  const j = env.ss.getSheetByName('Журнал'); j.getRange('A11').setValue(D(env, '2027-03-14'));
  m = day('2027-03-13', { 'Доступно з лімітом': 4000 });
  eq(m.map(x => x.text), ['🔴 <b>Завтра «Заплати собі» 6 050 ₴</b>, а є 4 000 ₴ разом з лімітом. Надходження: 22.03. Можна перенести: «Заплати собі» 6 050 ₴.']);
  eq(day('2027-03-14').length, 0, 'про цей розрив сказано двічі: досить');
  const far = setup({ main: Object.assign({}, GAP, { 'Розрив за планом: з': '2027-03-18' }) }); far.ctx.mbsMorning(); eq(kinds(far), ['sendPhoto'], '8 днів: ще рано');
  const off = setup({ main: GAP }); off.ntMode('Картинка', 7, 'ні'); off.ctx.mbsMorning(); eq(kinds(off), ['sendPhoto'], 'вимкнено на аркуші');
  const q = setup({ main: GAP, mode: 'Тиша' }); q.ctx.mbsMorning(); eq(q.tg.map(x => [x.m, x.loud]), [['sendMessage', true]], '«Тиша»: лише він');
});

t('строк: податок ФОП завтра (раз), внесок для грейсу за 2 дні (раз на строк), ліміт доходу ФОП від 90 %; чиста voicePick_ пам\'ятає сказане й забуває минуле', () => {
  const env = setup(), c = env.ctx, V = (f, mem, today) => c.voicePick_(Object.assign({ gap: null, avail: 0, limit: true, pays: [], tips: [], tax: [], grace: null, fop: [], bank: '', part: [], lost: 0 }, f), mem || {}, today || '2027-03-10');
  const tax = [{ name: 'Олена: ЄСВ за I кв. 2027', sum: 6300.36, key: '2027-04-20' }];
  let v = V({ tax: tax }, {}, '2027-04-19');
  eq(v.lines, ['🧾 <b>Завтра строк податку</b>: Олена: ЄСВ за I кв. 2027 6 300 ₴.']);
  eq(V({ tax: tax }, v.mem, '2027-04-20').lines.length, 0, 'у день строку вже не повторюємо');
  eq(V({ tax: tax }, {}, '2027-04-20').lines, ['🧾 <b>Сьогодні строк податку</b>: Олена: ЄСВ за I кв. 2027 6 300 ₴.'], 'учора не вийшло сказати: кажемо сьогодні');
  v = V({ grace: { key: '2027-03-31', sum: 12300 } }, {}, '2027-03-29');
  eq(v.lines, ['💳 <b>До 31.03 внесіть 12 300 ₴</b> на картку, інакше банк нарахує відсотки за ліміт.']);
  eq(V({ grace: { key: '2027-03-31', sum: 9000 } }, v.mem, '2027-03-30').lines.length, 0); eq(V({}, v.mem, '2027-04-02').mem, {}, 'минулий строк забуто');
  // з таблиці: план податку на завтра і дохід 92 % ліміту
  const f = env.ss.getSheetByName('ФОП'); c.modSet_(env.ss, 'fop', true); f.getRange('A14:E14').setValues([['Олена', '1', '', 'так', 'так']]);
  const lim = c.fopRates_(env.ss, 2027).limit[1], j = env.ss.getSheetByName('Журнал'), inc = Math.round(lim * 0.923);
  j.getRange('A20:E21').setValues([[D(env, '2027-03-11'), 954.6, 'Військовий збір', '[ФОП] Олена: ВЗ за березень 2027', REG], [D(env, '2027-02-10'), inc, 'Дохід ФОП', 'оплата', FACT]]); kit.recalc(env);
  c.mbsMorning();
  const text = env.tg.filter(x => x.text);
  assert.ok(text.length === 1 && text[0].loud && /Завтра строк податку<\/b>: Олена: ВЗ за березень 2027 955 ₴\.$/.test(text[0].text), JSON.stringify(text));
  assert.ok(env.tg[1].m === 'sendPhoto' && !env.tg[1].loud && /\n🧾 ФОП Олена: 92 % ліміту доходу 1 групи за рік \(/.test(env.tg[1].cap), 'ліміт доходу: тихо, під картинкою (0.7.0): ' + env.tg[1].cap);
  eq(env.docProps.getProperty('fop_lvl:Олена:2027'), '90');
  env.docProps.deleteProperty('tg_sent_day'); env.tg.length = 0; c.mbsMorning();
  eq(kinds(env), ['sendPhoto'], 'удруге про те саме мовчить');
});

t('банк: учора за весь день жодного вдалого імпорту: раз, далі раз на 3 дні, без звуку: під картинкою (0.7.0); запрацював: пам\'ять стерто; без розкладу чи токена тиша', () => {
  const env = setup(), c = env.ctx;
  env.userProps.setProperty('mono_token', 'uTest'); c.importTriggers_(TZ);
  env.docProps.setProperty('bank_last_ok', new Date(at('2027-03-08', '23:47')).toISOString());
  const day = k => { kit.freeze(env, at(k)); main(env, { 'Сьогодні': k }); said(env); env.tg.length = 0; c.mbsMorning(); assert.ok(env.tg.every(x => !x.loud)); eq(kinds(env), ['sendPhoto']); return (env.tg[0].cap.match(/🏦[^\n]*/g) || []); };
  eq(day('2027-03-09'), [], 'одна ніч: ще не біда');
  eq(day('2027-03-10'), ['🏦 Банк не імпортується з 08.03: цифри в таблиці старі. Причина: меню «🩺 Стан таблиці».']);
  assert.ok(env.tg[0].cap.indexOf('Банк востаннє') < 0, 'двічі про те саме під однією картинкою не кажемо');
  eq([day('2027-03-11').length, day('2027-03-12').length, day('2027-03-13').length], [0, 0, 1]);
  env.docProps.setProperty('bank_last_ok', new Date(at('2027-03-13', '08:46')).toISOString());
  eq(day('2027-03-14'), []); eq(env.docProps.getProperty('voice'), '{}');
  const off = setup(); off.userProps.setProperty('mono_token', 'uTest'); off.docProps.setProperty('bank_last_ok', new Date(at('2027-03-01')).toISOString()); off.ctx.mbsMorning();
  eq(kinds(off), ['sendPhoto'], 'імпорт за розкладом вимкнули самі');
  // один банк працює, другий мовчить другу добу; журнал заповнений: нові операції не вміщаються
  const two = setup(), dp = two.docProps, bad = () => JSON.parse(dp.getProperty('bank_bad'));
  two.userProps.setProperty('mono_token', 'uTest'); two.ctx.importTriggers_(TZ); dp.setProperty('bank_last_ok', new Date(at('2027-03-09', '23:46')).toISOString());
  two.ctx.bankBad_(dp, ['ПриватБанк: відповів кодом 500'], 0, '2027-03-08'); two.ctx.bankBad_(dp, ['ПриватБанк: відповів кодом 403'], 7, '2027-03-09');
  eq(bad(), { b: { 'ПриватБанк': '2027-03-08' }, lost: 7 }, 'з першого дня, а не з останнього');
  two.ctx.mbsMorning();
  eq(two.tg.map(x => [x.m, x.loud]), [['sendPhoto', false], ['sendMessage', false]], 'задовго для підпису: окремим тихим повідомленням');
  eq(two.tg[1].text, '🏦 ПриватБанк не імпортується з 08.03. Причина: меню «🩺 Стан таблиці».\n🏦 Журнал заповнений: не вмістилось операцій з банку: 7. Звільніть місце: «🧰 Ще → 🧹 Зачистити дані…».');
  dp.deleteProperty('tg_sent_day'); two.tg.length = 0; two.ctx.mbsMorning(); eq(kinds(two), ['sendPhoto']);
  two.ctx.bankBad_(dp, [], 0, '2027-03-10'); eq(dp.getProperty('bank_bad'), null);
});

/* ---------- вибір, крок таблиці, меню ---------- */

t('година й режим: правка аркуша одразу показує таблицю, розклад переставляє найближчий запуск; панель усе одразу; чуже значення не проходить', () => {
  const env = setup(), c = env.ctx, s = nt(env);
  c.ensureMorningTrigger_(); eq(morning(env), [[7, 0]]);
  s.getRange('B2').setValue('Усе'); c.onEdit({ range: s.getRange('B2'), value: 'Усе' });
  assert.ok(!s.isRowHiddenByUser(6) && !s.isRowHiddenByUser(20), '«Усе»: таблицю видно');
  s.getRange('B3').setValue('о 20:00'); c.onEdit({ range: s.getRange('B3'), value: 'о 20:00' });
  eq(morning(env), [[7, 0]], 'проста правка розкладів не ставить'); c.mbsTick();
  eq([morning(env), env.docProps.getProperty('nt_edit'), env.docProps.getProperty('tg_hour')], [[[20, 0]], null, '20']);
  const st = c.cnNotify('Тиша', 6, false);
  eq([st.nt.mode, st.nt.hour, st.nt.voice, morning(env), s.getRange('B2:B4').getValues().map(x => x[0]), s.isRowHiddenByUser(10)], ['Тиша', 6, false, [[6, 0]], ['Тиша', 'о 6:00', 'ні'], true]);
  assert.throws(() => c.cnNotify('Щось', 6, true), /Невідомий режим/); assert.throws(() => c.cnNotify('Усе', 3, true), /Невідомий режим чи година/);
  s.getRange('B3').clearDataValidations().setValue('коли-небудь'); K(c, 'NT_CACHE_ = null'); eq(c.ntSet_(env.ss).hour, 7, 'незрозуміла година: типова');
});

/** Аркуш у будові 0.5.29: опис і стан у рядках 2 і 3, заголовок у 4-му, таблиця з 5-го. */
function oldLayout(env) {
  const s = nt(env), c = env.ctx, N = K(c, 'NT.length'), v = s.getRange(6, 1, N + 1, 8).getValues(), note = s.notes.H6;
  s.getRange('A1:H40').clearContent().clearDataValidations(); s.hiddenRows = [];
  s.getRange('A1:A3').setValues([['🔔 Сповіщення в Telegram'], ['Кожне сповіщення рядком: коли приходить і навіщо.'], ['📨 Telegram підключено ✓']]);
  s.getRange(4, 1, N + 1, 8).setValues(v); s.notes = { H4: note };
  K(c, 'NT_CACHE_ = null');
}

t('крок 58 на таблиці з 0.5.29: «Картинка», 7:00 замість 5:00, ваші «ні» й умови на місці; без повідомлення в Telegram; кроки 50 і 51 не повторюються', () => {
  const env = setup(), c = env.ctx;
  oldLayout(env);
  const set = (id, col, v) => nt(env).getRange(rowOf(env, id), col).setValue(v);
  set('week', 4, 'ні'); set('morning', 5, 'лише якщо є тривоги'); set('month', 8, 'ні'); K(c, 'NT_CACHE_ = null');
  assert.strictEqual(c.ntConf_(env.ss).week.on, false, 'до кроку рядки читаються й зі старих місць'); eq(c.ntSet_(env.ss), { mode: 'Картинка', hour: 7, voice: true });
  c.ScriptApp.newTrigger('mbsMorning').timeBased().atHour(5).everyDays(1).create(); env.docProps.deleteProperty('tg_hour'); env.docProps.setProperties({ schema_v: '57', prot: 'on' });
  const r = c.schemaRun_(env.ss);
  eq(r.rep.steps.filter(x => x.lines[0] !== 'уже було').map(x => x.v), [58], JSON.stringify(r.rep.steps.map(x => x.v))); eq(env.tg.length, 0);
  assert.ok(/Режим «Картинка»: щодня одна картинка: ваша мета .* Година: о 7:00 \(розклад переставлено\)\./.test(r.rep.steps[0].lines[0]), r.rep.steps[0].lines[0]);
  eq(morning(env), [[7, 0]]);
  const s = nt(env);
  eq([s.getRange('A2:B4').getValues(), s.getRange('A6').getValue(), s.getRange('G7').getValue(), s.isRowHiddenByUser(7)], [[['Режим', 'Картинка'], ['Година', 'о 7:00'], ['Рядок, коли горить', 'так']], 'Сповіщення', 'morning', true]);
  eq([s.getRange(rowOf(env, 'week'), 4).getValue(), s.getRange(rowOf(env, 'morning'), 5).getValue(), s.getRange(rowOf(env, 'month'), 8).getValue()], ['ні', 'лише якщо є тривоги', 'ні']);
  eq([s.getRange('E5').getDataValidation(), s.getRange('G1:G6').getValues().map(x => x[0])], [null, ['', '', '', '', '', 'id']], 'від старої будови нічого не лишилось');
  assert.ok(s.prots.some(p => p.unprot && p.unprot.indexOf('B2:B4') >= 0), 'вибори не під захистом');
  assert.strictEqual(c.schemaRun_(env.ss).ran, false, 'удруге нічого');
});

t('меню «🌅 Як уранці»: те саме, що за розкладом, дня не позначає і пам\'яті «горить» не чіпає; «📦 Перенести дані» бере режим, годину й ваші «ні»', () => {
  const env = setup({ main: GAP }), c = env.ctx, dlg = () => env.calls.dialogs.pop().html;
  c.telegramMorningNow();
  eq(kinds(env), ['sendMessage', 'sendPhoto']); eq([env.docProps.getProperty('tg_sent_day'), env.docProps.getProperty('voice')], [null, null]);
  assert.ok(/Надіслано ✓: одна картинка, як щодня о 7:00/.test(dlg()));
  env.ntMode('Тиша'); env.tg.length = 0; main(env, { 'Розрив за планом: з': '' }); c.telegramMorningNow();
  eq(env.tg.length, 0); let h = dlg(); assert.ok(/вранці нічого не приходить/.test(h) && /зараз нічого не горить/.test(h), h);
  env.ntMode('Усе'); c.telegramMorningNow(); assert.ok(env.tg.some(x => /Підсумок ·/.test(x.text)));
  // стара копія → нова
  const old = setup(); old.ntMode('Усе', 9, 'ні'); nt(old).getRange(rowOf(old, 'import'), 4).setValue('ні'); nt(old).getRange(rowOf(old, 'morning'), 5).setValue('лише якщо є тривоги');
  const r = c.migrateCore_(old.ss, env.ss);
  assert.ok(r.lines.some(l => /«🔔 Сповіщення»: режим «Усе», о 9:00/.test(l)), r.lines.join('\n'));
  eq([c.ntSet_(env.ss), c.ntConf_(env.ss).import.on, c.ntCond_('morning', env.ss), env.docProps.getProperty('nt_edit')], [{ mode: 'Усе', hour: 9, voice: false }, false, 'лише якщо є тривоги', '1']);
});

console.log(n + ' tests passed');
