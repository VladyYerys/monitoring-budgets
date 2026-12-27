// Інструменти швидкості (фаза 0 оптимізації, 0.5.22). Усе на вигаданих даних:
//  - bigEnv(): таблиця з великим журналом (≈ 1 000 рядків за 7 місяців), правилами «Регулярних» і застиглим «сьогодні» (10.03.2027);
//  - SCENARIO: етапи, як у справжній таблиці (порядок, плани, імпорт, запуск після правки, ранковий Telegram, ваші правки);
//  - digest(): відбиток усіх аркушів (значення, формули, примітки) і властивостей: страховка «цифри ті самі» (test_golden.js);
//  - instrument() / measure(): скільки разів і скільки клітинок скрипт читає й пише (tools/perf_count.js).
const crypto = require('crypto'), vm = require('vm');
const { makeEnv } = require('./gasmock');
const TZ = 'Europe/Kiev', T0 = Date.UTC(2027, 2, 10, 10, 0), TOKEN = 'uTestToken' + 'x'.repeat(30);   // 10.03.2027 12:00 за Києвом
const FACT = '✅ факт', DRAFT = '🏦 чернетка', REG = '🔁 план регулярний', TRANSFER = '↔ Переказ (уточніть)';
const LIMIT = 5000000;                                                 // кредитний ліміт вигаданої картки, копійки
// суми, яких у вигаданих даних не має бути (щоб випадково не збіглися з чиїмись справжніми)
const SKIP_AMOUNTS = [720, 1260, 2500, 1240, 1250, 525, 177, 1799, 2250, 1850, 975, 500, 550, 22000, 12500, 10000];

/** «Зараз» скрипта застигає на t (мс): new Date() і Date.now() усередині коду таблиці. */
function freeze(env, t) {
  vm.runInContext('(() => { const R = globalThis.__RealDate || Date; globalThis.__RealDate = R; const T = ' + t + ';' +
    ' class D extends R { constructor(...a) { if (a.length) super(...a); else super(T); } static now() { return T; } }' +
    ' globalThis.Date = D; })();', env.ctx);
}

/** Генератор випадкових чисел з фіксованим початком: той самий журнал щоразу. */
function rnd(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }

const SHOPS = [['АТБ', 5411, 'Продукти'], ['Сільпо', 5411, 'Продукти'], ['TECHNOMIX', 5732, 'Техніка'], ['HOMEMAX', 5200, 'Дім і побут'], ['PETHOUSE', 5995, 'Тварини'],
  ['MEBLIMAX', 5712, 'Дім і побут'], ['Кав\'ярня тест', 5814, 'Кава та перекуси'], ['Аптека тест', 5912, 'Здоров\'я й аптека'], ['Таксі тест', 4121, 'Таксі'],
  ['АЗС тест', 5541, 'Пальне'], ['Кіно тест', 7832, 'Розваги'], ['Одяг тест', 5651, 'Одяг і взуття']];
// «Регулярні»: назва, категорія, сума, день, як часто, з, до, хто, увімкнено, (стан), вид, сума всього, комісія
const RULES = [
  ['Оренда тест', 'Оренда житла', 9400, 3, 'щомісяця'], ['Комуналка тест', 'Комуналка', 3100, 12, 'щомісяця'], ['Хмарне сховище', 'Підписки', 340, 18, 'щомісяця'],
  ['Онлайн-курс', 'Навчання', 1900, 27, 'щомісяця'], ['Зарплата тест', 'Зарплата', 31000, 7, 'щомісяця'], ['Аванс тест', 'Зарплата', 26000, 22, 'щомісяця'],
  ['Відпустка', 'Заплати собі', 2100, 8, 'щомісяця'], ['Мамі на ліки', 'Подарунки', 1700, 9, 'щомісяця'],
  ['Навушники', 'Кредит / розстрочка', 900, 25, 'щомісяця', '2026-11-25', '', '', 'так', '', 'частинами', 5400, 0],
  ['Їжа тест', 'Продукти', 9300, 1, 'щомісяця', '2026-12-01', '', '', 'так', '', 'бюджет на місяць', '', ''],
];

/**
 * Таблиця з великим вигаданим журналом. → { env, c, ss, state (Mono: items, accounts, jars), own (залишок своїх після останньої операції, коп.) }
 */
function bigEnv(opts) {
  const state = { items: [], accounts: [{ id: 'acc1', currencyCode: 980, type: 'black', creditLimit: LIMIT, balance: 0, iban: 'UA00TEST', maskedPan: ['000000******4321'] }],
    jars: [{ id: 'jar1', title: 'На відпустку 🌴', balance: 1470000, goal: 6000000, currencyCode: 980 }] };
  const env = makeEnv(Object.assign({ promptText: TOKEN }, opts || {}));
  env.ctx.UrlFetchApp.fetch = url => {
    env.calls.fetch.push(url);
    const R = (code, body) => ({ getResponseCode: () => code, getContentText: () => (typeof body === 'string' ? body : JSON.stringify(body)) });
    if (/api\.telegram\.org/.test(url)) return R(200, { ok: true, result: {} });
    if (/client-info$/.test(url)) return R(200, { name: 'Тест', accounts: state.accounts, jars: state.jars });
    const m = url.match(/\/personal\/statement\/([^/]+)\/(\d+)\/(\d+)$/);
    if (m) return R(200, state.items.filter(it => it.time >= +m[2] && it.time <= +m[3]).sort((a, b) => b.time - a.time));
    return R(404, 'no');
  };
  freeze(env, T0);
  env.ss.insertSheet('Аркуш1');
  env.ctx.setupTemplate();
  env.ntMode('Усе');                                                    // еталон і заміри з текстами й графіками; «Картинка» і «Тиша»: test_quiet.js
  const c = env.ctx, ss = env.ss, U = env.Utilities, P = (k, hm) => U.parseDate(k + ' ' + (hm || '00:00') + ':00', TZ, 'yyyy-MM-dd HH:mm:ss');
  ss.getSheetByName('Налаштування').getRange('B4').setValue(P('2026-12-01'));
  // правила
  const reg = ss.getSheetByName('Регулярні'), free = 5 + reg.getRange('A5:A54').getValues().findIndex(x => !x[0]);
  RULES.forEach((x, i) => {
    const row = x.concat(Array(13 - x.length).fill(''));
    if (!row[8]) row[8] = 'так';
    if (row[5]) row[5] = P(row[5]);
    reg.getRange(free + i, 1, 1, 9).setValues([row.slice(0, 9)]);
    if (row[10]) reg.getRange(free + i, 11, 1, 3).setValues([row.slice(10, 13)]);
  });
  // журнал
  const r = rnd(20270310), rows = [], bank = [];
  let own = 2000000, id = 0;                                           // свої на картці, копійки
  const amount = (lo, hi) => { for (;;) { const a = lo + Math.floor(r() * (hi - lo)); if (SKIP_AMOUNTS.indexOf(a) < 0) return r() < 0.3 ? a + Math.floor(r() * 99) / 100 : a; } };
  const op = (key, hm, desc, mcc, sum, cat, e, note) => {              // sum зі знаком, ₴
    own += Math.round(sum * 100); id++;
    const t = P(key, hm);
    rows.push([P(key), Math.abs(sum), cat, note || desc, e, '', '', '']);
    bank.push(['g' + id, desc, sum, mcc, key.slice(8) + '.' + key.slice(5, 7) + '.' + key.slice(0, 4) + ' ' + hm, own / 100, t.getTime(), '']);
  };
  const hand = (key, sum, cat, note) => { rows.push([P(key), sum, cat, note, FACT, '', '', '']); bank.push(['', '', '', '', '', '', '', '']); };
  const pad = n => (n < 10 ? '0' : '') + n, hmOf = k => pad(8 + Math.floor(k * 2.2)) + ':' + pad(Math.floor(r() * 60));
  for (let key = '2026-08-01'; key < '2027-03-10'; key = c.addDays_(key, 1)) {
    const dd = Number(key.slice(8)), ym = key.slice(5, 7) + '.' + key.slice(0, 4);
    if (dd === 3) op(key, '08:10', 'Олена Коваленко', 4829, -9400, 'Оренда житла', FACT, 'Олена Коваленко · оренда');
    if (dd === 7) op(key, '08:20', 'Від: ТОВ ТЕСТ', 4829, 31000, 'Зарплата', FACT);
    if (dd === 8) op(key, '08:30', 'Поповнення «На відпустку 🌴»', 4829, -2100, 'Заплати собі', FACT);
    if (dd === 12 && key < '2027-03-01') op(key, '08:40', 'Комунальні тест', 4900, -(2900 + Math.floor(r() * 5) * 90), 'Комуналка', FACT);
    if (dd === 18 && key < '2027-03-01') op(key, '08:50', 'CLOUDTEST', 5817, -340, 'Підписки', FACT);
    if (dd === 22) op(key, '09:00', 'Від: ТОВ ТЕСТ', 4829, 26000, 'Зарплата', FACT);
    if (dd === 25 && key >= '2026-11-25') op(key, '09:10', 'ІГОР ТЕСТЕНКО', 4829, -900, 'Кредит / розстрочка', FACT, '[Регулярний] Навушники: ' + ym + ' · ІГОР ТЕСТЕНКО');
    const n = 3 + Math.floor(r() * 4);
    for (let k = 0; k < n; k++) {
      const s = SHOPS[Math.floor(r() * SHOPS.length)], a = amount(40, 800), x = r();
      if (x < 0.05) op(key, hmOf(k), s[0], s[1], -a, '', DRAFT);
      else if (x < 0.08) op(key, hmOf(k), 'Переказ на картку', 4829, -a, TRANSFER, DRAFT);
      else if (x < 0.12) hand(key, a, s[2], 'готівка: ' + s[0]);
      else op(key, hmOf(k), s[0], s[1], -a, s[2], FACT);
    }
  }
  op('2027-03-08', '19:05', 'TECHNOMIX', 5732, -1640, 'Техніка', FACT);
  const j = ss.getSheetByName('Журнал');
  j.getRange(5, 1, rows.length, 8).setValues(rows);
  j.getRange(5, 25, bank.length, 8).setValues(bank);
  state.accounts[0].balance = own + LIMIT;
  env.docProps.setProperty('lastEdit', String(T0 - 3600000));
  recalc(env);
  return { env: env, c: c, ss: ss, state: state, own: own, rows: rows.length, P: P };
}

/** Формульні колонки журналу, від яких залежить код (M стан, N план, O факт, I тип), значеннями, як їх порахувала б таблиця (макет формул не рахує). */
function recalc(env) {
  const c = env.ctx, j = env.ss.getSheetByName('Журнал'), types = c.catTypes_(env.ss), today = c.todayKey_(env.ss);
  const n = 3000, v = j.getRange(5, 1, n, 5).getValues(), f = j.getRange(5, 9, n, 7).getFormulas(), tz = env.ss.getSpreadsheetTimeZone();
  const out = v.map((x, i) => {
    const a = x[0], b = x[1], cat = String(x[2] || ''), e = String(x[4] || '');
    const m = a === '' || b === '' ? 0 : e === '☑ план виконано' || e === '⏳ чекаємо' ? 3 : e === DRAFT || cat === TRANSFER || cat === '' ? 2 : e === 'план' || e === REG ? 1 :
      e === '' && c.dateKey_(a, tz) > today ? 1 : 0;
    const type = cat === '' ? '' : cat === TRANSFER ? '↔ уточніть' : types[cat] || '⚠ невідома категорія';
    return { I: type, M: m, N: m === 1 ? Number(b) || 0 : 0, O: b === '' ? '' : m >= 1 ? 0 : b, f: f[i] };
  });
  out.forEach((x, i) => { const r = 5 + i; j.put(r, 9, x.I, x.f[0]); j.put(r, 13, x.M, x.f[4]); j.put(r, 14, x.N, x.f[5]); j.put(r, 15, x.O, x.f[6]); });
}

/**
 * «Жива» таблиця: формульні колонки журналу (I, M, N, O) рахуються заново перед кожним читанням журналу, як у справжній таблиці одразу після
 * запису чи сортування. Без цього код, що в одному запуску сортує журнал і тут же синхронізує плани, бачив би «Факт» (O) рядка, який стояв на
 * цьому місці до сортування. Для сценаріїв, де це важить (кроки оновлення); решті тестів вистачає recalc() між діями.
 */
function live(env) {
  env.ctx.__recalcNow = () => recalc(env);
  vm.runInContext('(() => { const f = readJournal_; readJournal_ = function () { __recalcNow(); return f.apply(this, arguments); }; })()', env.ctx);
  return env;
}

/* ---------- відбиток ---------- */

const sha = s => crypto.createHash('sha1').update(s).digest('hex').slice(0, 16);
/** Відбиток стану: { sheets: { назва: { n, v, f, notes } }, order, props }. Версія коду в значеннях замінюється на {V}. */
function digest(env) {
  const V = vm.runInContext('TEMPLATE_VERSION', env.ctx), U = env.Utilities, sheets = {};
  const str = x => (Object.prototype.toString.call(x) === '[object Date]' ? 'd:' + U.formatDate(x, TZ, 'yyyy-MM-dd HH:mm:ss') : typeof x === 'number' ? 'n:' + x :
    typeof x === 'boolean' ? 'b:' + x : String(x).split(V).join('{V}'));
  env.ss.getSheets().forEach(sh => {
    const rng = sh.getRange(1, 1, Math.max(sh.getLastRow(), 1), Math.max(sh.getLastColumn(), 1)), vals = rng.getValues(), fs = rng.getFormulas(), notes = rng.getNotes();
    const v = [], f = [], nt = [];
    const stamp = sh.getName() === 'Налаштування' ? '39,1' : '';           // B40: до якого кроку дійшла таблиця (copyStamp_): новий крок еталона не міняє
    vals.forEach((row, i) => row.forEach((x, k) => {
      if (stamp === i + ',' + k) return;
      if (fs[i][k]) f.push(i + ',' + k + '=' + fs[i][k]);
      else if (x !== '' && x !== null && x !== undefined) v.push(i + ',' + k + '=' + str(x));
      if (notes[i] && notes[i][k]) nt.push(i + ',' + k + '=' + notes[i][k]);
    }));
    sheets[sh.getName()] = { n: v.length + f.length, v: sha(v.join('\n')), f: sha(f.join('\n')), notes: sha(nt.join('\n')) };
  });
  // без службових позначок, що на цифри не впливають: perf (секундомір), reg_style (який стиль «Регулярних» уже поставлено, версія 0.5.24),
  // reg_fix (коли звіряли будову «Регулярних»), months_year (на якому році «Місяці»), і версія таблиці зі звітом кроків: новий крок еталона не міняє
  const SKIP = ['perf', 'reg_style', 'reg_fix', 'months_year', 'parts_v52', 'own_v53', 'compat_v54', 'schema_v', 'schema_last'];
  const props = p => { const o = p.getProperties(); return sha(Object.keys(o).filter(k => SKIP.indexOf(k) < 0).sort().map(k => k + '=' + String(o[k]).split(V).join('{V}')).join('\n')); };
  return { sheets: sheets, order: sha(env.ss.getSheets().map(s => s.getName()).join('|')), props: props(env.docProps) + ':' + props(env.userProps) };
}

/** Повний вміст аркуша рядками «рядок,колонка=значення» (щоб побачити, що саме розійшлося: GOLDEN_DUMP=папка). */
function dump(env, name) {
  const sh = env.ss.getSheetByName(name), U = env.Utilities;
  const rng = sh.getRange(1, 1, Math.max(sh.getLastRow(), 1), Math.max(sh.getLastColumn(), 1)), vals = rng.getValues(), fs = rng.getFormulas(), out = [];
  vals.forEach((row, i) => row.forEach((x, k) => {
    const s = fs[i][k] ? fs[i][k] : Object.prototype.toString.call(x) === '[object Date]' ? U.formatDate(x, TZ, 'yyyy-MM-dd HH:mm') : x;
    if (s !== '' && s !== null && s !== undefined) out.push((i + 1) + ',' + (k + 1) + '=' + s);
  }));
  return out.join('\n');
}

/* ---------- сценарій ---------- */

/** Операції для імпорту 09–10.03.2027 (після останньої операції журналу); own: свої перед ними, копійки. */
function newOps(b) {
  const sec = (key, hm) => Math.floor(b.P(key, hm).getTime() / 1000);
  let bal = b.own + LIMIT;
  const it = (id, key, hm, desc, mcc, uah, extra) => { bal += Math.round(uah * 100); return Object.assign({ id: id, time: sec(key, hm), description: desc, mcc: mcc, amount: Math.round(uah * 100), balance: bal, commissionRate: 0 }, extra || {}); };
  const items = [
    it('n1', '2027-03-09', '09:12', 'АТБ', 5411, -318.4), it('n2', '2027-03-09', '10:40', 'Невідомий магазин тест', 7999, -147),
    it('n3', '2027-03-09', '11:05', 'Переказ на картку', 4829, -820, { commissionRate: 2000 }), it('n4', '2027-03-09', '12:30', 'Комунальні тест', 4900, -3140),
    it('n5', '2027-03-09', '13:10', 'CLOUDTEST', 5817, -340), it('n6', '2027-03-09', '14:00', 'Поповнення «На відпустку 🌴»', 4829, -2100),
    it('n7', '2027-03-09', '15:20', 'Скасування. TECHNOMIX', 5732, 1640), it('n8', '2027-03-09', '18:45', 'Від: Олена Коваленко', 4829, 700),
    it('n9', '2027-03-10', '08:15', 'Поповнення «Збір на дрон»', 4829, -300), it('n10', '2027-03-10', '09:30', 'Сільпо', 5411, -410.25, { hold: true }),
    it('n11', '2027-03-10', '10:05', 'PETHOUSE', 5995, -265), it('n12', '2027-03-10', '11:20', 'Олена Коваленко', 4829, -1700, { comment: 'мамі на ліки' }),
  ];
  return { items: items, balance: bal };
}

/**
 * Етапи, як у справжній таблиці. Кожен: { name, run(b) → що запам'ятати (текст, звіт) }. Після кожного викликача чекає recalc().
 */
/** Запити до Telegram з файлами (графіки картинкою) за весь сценарій: метод і розшифровані параметри без токена. */
const tgFiles = b => b.env.calls.fetch.filter(u => /\/(sendPhoto|sendMediaGroup)\?/.test(u)).map(u => decodeURIComponent(u.replace(/^.*\/(send\w+)\?/, '$1 ')));
const SCENARIO = [
  { name: '1 порядок журналу', run: b => ({ sorted: b.c.sortCore_(b.ss) }) },
  { name: '2 плани', run: b => { const r = b.c.regPlansSync_(b.ss); return { added: r.added, updated: r.updated, removed: r.removed, bud: r.budgets && r.budgets.added }; } },
  // «сьогодні» застигло, тож позначку «скрипт міг писати в журнал» ставимо годиною раніше: так, ніби таблицю зібрали давно
  { name: '3 перший запуск дня', run: b => { b.env.docProps.setProperties({ sort_day: b.c.todayKey_(b.ss), sort_seen: String(T0), jdirty: String(T0 - 3600000) }); b.c.mbsTick(); return {}; } },
  { name: '4 запуск без змін', run: b => { b.c.mbsTick(); return {}; } },
  { name: '5 імпорт з банку', run: b => {
    b.c.connectMono();
    const x = newOps(b); b.state.items = x.items; b.state.accounts[0].balance = x.balance;
    b.env.userProps.setProperties({ tg_token: '123456:' + 'Z'.repeat(35), tg_chat: '42' });
    const r = b.c.runImport_(0);
    return { drafts: r.drafts, facts: r.facts, plans: r.plans, saves: r.saves, refunds: r.refunds, matched: r.matched, uncategorized: r.uncategorized, transfers: r.transfers,
      pics: tgFiles(b) };
  } },
  { name: '6 запуск після імпорту', run: b => { b.env.docProps.setProperties({ lastEdit: String(T0 - 60000), reg_t: String(T0 - 120000), sort_seen: String(T0 - 120000) }); b.c.mbsTick(); return {}; } },
  { name: '7 імпорт без нових операцій', run: b => { const r = b.c.runImport_(0); return { drafts: r.drafts, matched: r.matched }; } },
  { name: '8 ранковий Telegram', run: b => { const n0 = b.env.calls.png.length, r = b.c.sendMorning_(b.ss, true);
    return { ok: r.ok, alerts: r.alerts, issues: r.issues, text: sha(String(r.text)), len: String(r.text).length, pics: r.pics, picsErr: r.picsErr,
      png: b.env.calls.png.slice(n0).map(x => [x.kind, x.title, x.w, x.h, x.type, x.ranges.join(' ')]), sent: tgFiles(b) }; } },
  { name: '9 ваші правки й запуск', run: b => {
    const j = b.ss.getSheetByName('Журнал'), rows = b.c.readJournal_(b.ss);
    const plan = rows.find(o => o.e === REG && o.d.indexOf('[Регулярний] Онлайн-курс: 03.2027') === 0);
    if (plan) j.getRange(plan.row, 2, 1, 3).setValues([[1750, plan.c, plan.d + ' · уточнити суму']]);
    const draft = rows.find(o => o.bank && o.bank[0] === 'n2');
    if (draft) j.getRange(draft.row, 3).setValue('Дрібні покупки');
    b.env.docProps.setProperties({ lastEdit: String(T0 - 60000), reg_t: String(T0 - 120000), sort_seen: String(T0 - 120000) });
    b.c.mbsTick();
    return { plan: !!plan, draft: !!draft };
  } },
];

/* ---------- лічильник звернень ---------- */

const LOCAL = new Set(['grid', 'offset', 'getCell', 'getSheet', 'getRow', 'getNumRows', 'getColumn', 'getLastRow', 'getLastColumn', 'getNumColumns', 'getA1Notation', 'constructor']);
const READ = /^(get|is|createTextFinder)/;
/** Лічити звернення скрипта до таблиці (верхнього рівня: вкладені виклики макета не рахуються). → лічильник для measure() */
function instrument(env) {
  const C = { on: false, depth: 0, m: {}, s: {}, props: 0, fetch: 0, rj: 0 };
  const rp = Object.getPrototypeOf(env.ss.getSheets()[0].getRange(1, 1));
  Object.getOwnPropertyNames(rp).forEach(k => {
    const f = rp[k];
    if (typeof f !== 'function' || LOCAL.has(k)) return;
    rp[k] = function () {
      if (C.on && C.depth === 0) {
        // isBlank питає таблицю «чи порожньо» й клітинок не читає: рахується як звернення без клітинок
        const x = C.m[k] = C.m[k] || { n: 0, cells: 0, one: 0 }, cells = k === 'isBlank' ? 0 : this.nr * this.nc; x.n++; x.cells += cells; if (cells === 1) x.one++;
        const sh = C.s[this.sh.name] = C.s[this.sh.name] || { reads: 0, readCells: 0, readOne: 0, writes: 0, writeCells: 0 };   // те саме за аркушами
        if (READ.test(k)) { sh.reads++; sh.readCells += cells; if (cells === 1) sh.readOne++; } else { sh.writes++; sh.writeCells += cells; }
      }
      C.depth++;
      try { return f.apply(this, arguments); } finally { C.depth--; }
    };
  });
  [env.docProps, env.userProps].forEach(p => ['getProperty', 'setProperty', 'deleteProperty', 'getProperties', 'setProperties'].forEach(k => {
    const f = p[k]; p[k] = function () { if (C.on) C.props++; return f.apply(this, arguments); }; }));
  const rj = env.ctx.readJournal_; env.ctx.readJournal_ = function () { if (C.on) C.rj++; return rj.apply(this, arguments); };
  const fetch0 = env.ctx.UrlFetchApp.fetch; env.ctx.UrlFetchApp.fetch = function () { if (C.on) C.fetch++; return fetch0.apply(this, arguments); };
  return C;
}
/** Виконати fn і повернути: { reads, readCells, writes, writeCells, one (записів по одній клітинці), journal (читань журналу), props, fetch, ms, sheet(назва), probes }. */
function measure(C, fn) {
  C.m = {}; C.s = {}; C.props = 0; C.fetch = 0; C.rj = 0;
  const t0 = process.hrtime.bigint(); C.on = true;
  let out;
  try { out = fn(); } finally { C.on = false; }
  const sum = (re, neg, f) => Object.keys(C.m).filter(k => re.test(k) !== neg).reduce((s, k) => s + f(C.m[k]), 0);
  return { out: out, reads: sum(READ, false, x => x.n), readCells: sum(READ, false, x => x.cells), writes: sum(READ, true, x => x.n), writeCells: sum(READ, true, x => x.cells),
    one: Object.keys(C.m).filter(k => /^set(Value|Formula|Note)$/.test(k)).reduce((s, k) => s + C.m[k].n, 0), journal: C.rj, props: C.props, fetch: C.fetch,
    sheet: name => C.s[name] || { reads: 0, readCells: 0, readOne: 0, writes: 0, writeCells: 0 },
    probes: (C.m.isBlank || { n: 0 }).n,                                  // скільки разів таблицю питали «чи порожньо нижче» (без читання клітинок)
    ms: Math.round(Number(process.hrtime.bigint() - t0) / 1e6) };
}

/** Місяць закривається 1-го після 05:00 (monthCloseIfDue_): прогін між північчю й п'ятою ранку 1-го числа бере полудень того ж дня. */
function afterClose(env) {
  const day = env.Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'), h = Number(env.Utilities.formatDate(new Date(), TZ, 'HH'));
  if (day.slice(8) === '01' && h < 6 || h === 23) freeze(env, env.Utilities.parseDate(day + ' 12:00:00', TZ, 'yyyy-MM-dd HH:mm:ss').getTime());
}

module.exports = { TZ, T0, bigEnv, recalc, live, digest, dump, SCENARIO, instrument, measure, freeze, afterClose, sha };
