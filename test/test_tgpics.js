// Графіки картинками в Telegram (версії 0.5.22 і 0.5.23, кроки 50 і 51): після тексту сповіщення йде графік про те саме, окремим тихим
// повідомленням; у кожного сповіщення свої графіки, у ранковому другий щодня інший. Вимикач: «🔔 Сповіщення», колонка «Графік».
// Картинка не вийшла: текст уже пішов, причина в «🩺 Стан таблиці» і в самоперевірці. Справжню картинку малює Google; тут перевіряється,
// що саме скрипт просить намалювати (дані, розміри, підписи осей, кольори), що пише під картинкою, куди й у якому порядку надсилає
// і що робить, коли щось не виходить. Дані вигадані, «сьогодні» застигло на середі 10.03.2027.
const assert = require('assert'), vm = require('vm');
const { makeEnv, parseA1 } = require('./gasmock');
const kit = require('./perfkit');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const K = (c, s) => vm.runInContext(s, c);
// значення з коду таблиці живуть в іншому контексті (vm): порівнюємо як JSON
const eq = (a, b, msg) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), msg);
const BOT = '123456789:' + 'A'.repeat(35), TZ = 'Europe/Kiev', NT = '🔔 Сповіщення', DAY = 86400000;
const T0 = Date.UTC(2027, 2, 10, 10, 0), TODAY = '2027-03-10';        // 12:00 за Києвом
const FACT = '✅ факт', DRAFT = '🏦 чернетка', DONE = '☑ план виконано';
const BLUE = '#3987E5', ORANGE = '#D95926', GREEN = '#199E70', RED = '#E66767', NAVY = '#184F95', MUTE = '#646B77', LIGHT = '#8FB8F0', WHITE = '#FFFFFF';
const FC = 'Залишок: факт і прогноз', PACE = 'Мої гроші: витрачено проти темпу', B60 = 'Залишок на кінець дня: 60 днів', GROUPS = 'Цей місяць за групами витрат',
  ML = 'З моїх чи з ліміту: 6 місяців', HOLES6 = '«Чорні діри»: 6 місяців', DAYS14 = 'Витрати по днях: 14 днів', BUDGETS = 'Бюджети: скільки лишилось',
  TODAY_T = 'Сьогодні за категоріями', WEEK_DAYS = 'Тиждень по днях', WEEK_CATS = 'Найбільші категорії тижня', MONTH_CATS = 'Лютий 2027 за категоріями',
  MONTHS6 = 'Надходження і списання: 6 місяців', PLANFACT = 'Регулярні: план і факт', PERIOD = 'Операції з банку за місяцями';

const key = d => new Date(T0 + d * DAY).toISOString().slice(0, 10), dd = k => k.slice(8) + '.' + k.slice(5, 7);
const specs = env => { const c = env.ctx; return c.dashSpecs_(c.chartsGroups_(env.ss).length, c.chartsHolesN_(env.ss), c.modOn_('credit')); };

/**
 * «Пораховані» числа графіка k на «Даних графіків» (мок формул не рахує; формули лишаються на місці). table: рядки [вісь X, серії…];
 * чого в table немає: порожня вісь X і #N/A в серіях, як у справжній таблиці поза вікном графіка. head: назви серій у першому рядку.
 */
function put(env, k, table, head) {
  const d = env.ss.getSheetByName('Дані графіків'), s = specs(env)[k];
  let col = 0;
  Array.from(s.ranges).forEach(a => {
    const g = parseA1(a);
    for (let j = 0; j < g.nc; j++, col++) {
      if (head && head[col] !== undefined) d.put(g.r, g.c + j, head[col], d.cell(g.r, g.c + j).f);
      for (let i = 1; i < g.nr; i++) {
        const row = table[i - 1], v = row && row[col] !== undefined && row[col] !== null ? row[col] : col === 0 ? '' : '#N/A';
        d.put(g.r + i, g.c + j, v, d.cell(g.r + i, g.c + j).f);
      }
    }
  });
}
const D = (env, k) => env.Utilities.parseDate(k + ' 00:00:00', TZ, 'yyyy-MM-dd HH:mm:ss');

/** Числа для графіків з «Charts». lim: межа кредитного ліміту (на аркуші вона з мінусом). */
function sheetData(env, lim) {
  const L = lim === undefined ? -60000 : lim, fc = [], pace = [], b60 = [];
  // 30 днів факту до сьогодні, далі прогноз до кінця наступного місяця (30.04): спершу вниз до −52 000 (30.03), потім угору
  for (let i = 1; i <= 82; i++) fc.push([D(env, key(i - 31)), i <= 31 ? -30000 - 200 * (i - 1) : null, i < 31 ? null : i <= 51 ? -36000 - 800 * (i - 31) : -52000 + 990 * (i - 51), L]);
  for (let day = 1; day <= 31; day++) pace.push([day, day <= 10 ? 400 * day : null, 600 * day, 18600]);
  for (let k = 0; k < 60; k++) { const bal = -20000 + 470 * k; b60.push([D(env, key(k - 59)), Math.max(0, bal), Math.min(0, bal), L]); }
  put(env, 'fc', fc); put(env, 'pace', pace); put(env, 'b60', b60);
  put(env, 'groups', [['🍎 Їжа', 1185, 1500], ['🏠 Дім', 0, 0], ['🚗 Транспорт', 1220, 900], ['💊 Здоров\'я й догляд', 0, 0], ['👨‍👩‍👧 Діти й тварини', 0, 0], ['🛍 Покупки', 0, 0],
    ['🎉 Розваги й подарунки', 430, 0], ['📱 Підписки й навчання', 0, 0], ['🤝 Благодійність', 0, 0], ['📦 Інше', 0, 310]]);
  // «Таксі» найбільша за 6 місяців, але в довіднику третя: порядок і колір тримаються за довідником
  put(env, 'holes6', [['жов 26', 300, 200, 400, 50, 20], ['лис 26', 310, 180, 380, 50, 30], ['гру 26', 280, 220, 300, 50, 10], ['січ 27', 330, 150, 350, 50, 40],
    ['лют 27', 290, 260, 370, 50, 25], ['бер 27', 120, 90, 200, 50, 5]], ['Місяць', 'Кава', 'Доставка', 'Таксі', 'Підписки', 'Дрібниці', '']);
  put(env, 'ml', [['жов 26', 15000, 3000], ['лис 26', 14100, 2600], ['гру 26', 16300, 4100], ['січ 27', 13900, 1900], ['лют 27', 14800, 2300], ['бер 27', 4200, 1300]]);
}

/** Журнал: два тижні лютого, виконані регулярні плани лютого, березень до сьогодні (факти й дві чернетки з банку). */
function journal(env) {
  const c = env.ctx, j = env.ss.getSheetByName('Журнал'), at = c.readJournal_(env.ss).find(o => o.blank).row;
  const done = (name, factKey, amt) => c.doneNote_('[Регулярний] ' + name + ': 02.2027', factKey, amt);
  const list = [
    ['2027-02-03', 9400, 'Оренда житла', done('Оренда тест', '2027-02-04', 9650), DONE],
    ['2027-02-12', 3100, 'Комуналка', done('Комуналка тест', '2027-02-12', 2890), DONE],
    ['2027-02-18', 340, 'Підписки', done('Хмарне сховище', '2027-02-18', 340), DONE],
    ['2027-02-22', 300, 'Продукти', 'HOMEMAX', FACT, -300], ['2027-02-24', 140, 'Таксі', 'Таксі тест', FACT], ['2027-02-26', 410, 'Продукти', 'HOMEMAX', FACT, -410],
    ['2027-02-27', 260, 'Розваги', 'Кіно тест', FACT, -260],
    ['2027-03-01', 320, 'Продукти', 'HOMEMAX', FACT], ['2027-03-02', 1130, 'Пальне', 'АЗС тест', FACT], ['2027-03-04', 280, 'Продукти', 'HOMEMAX', FACT],
    ['2027-03-05', 430, 'Розваги', 'Кіно тест', FACT], ['2027-03-06', 150, 'Продукти', 'HOMEMAX', FACT], ['2027-03-06', 90, 'Таксі', 'Таксі тест', FACT],
    ['2027-03-08', 210, 'Продукти', 'HOMEMAX', FACT], ['2027-03-09', 130, 'Продукти', 'HOMEMAX', FACT], ['2027-03-09', 240, '', 'TECHNOMIX', DRAFT, -240],
    ['2027-03-10', 95, 'Продукти', 'HOMEMAX', FACT], ['2027-03-10', 60, 'Кава та перекуси', 'Кав\'ярня тест', FACT], ['2027-03-10', 385, 'Техніка', 'TECHNOMIX', DRAFT, -385],
  ];
  list.forEach((x, i) => {
    j.getRange(at + i, 1, 1, 5).setValues([[D(env, x[0]), x[1], x[2], x[3], x[4]]]);
    if (x[5]) j.getRange(at + i, 25, 1, 6).setValues([['b' + i, x[3], x[5], 5411, dd(x[0]) + '.' + x[0].slice(0, 4) + ' 10:00', 0]]);
  });
  kit.recalc(env);
}

/** Бюджети категорій у «Довіднику» (колонка F) і «Можна на день» на «Головному». */
function plans(env) {
  const c = env.ctx, dict = env.ss.getSheetByName(K(c, 'DICT_SHEET')), first = K(c, 'D_FIRST'), names = dict.getRange(first, 1, 80, 1).getValues().map(r => r[0]);
  [['Продукти', 1400], ['Розваги', 400], ['Таксі', 300]].forEach(x => dict.getRange(first + names.indexOf(x[0]), 6).setValue(x[1]));
  main(env, 'Можна на день', 300);
}
function main(env, label, v) {
  const sh = env.ss.getSheetByName(K(env.ctx, 'MAIN_SHEET')), r = 1 + sh.getRange(1, 1, 120, 1).getValues().findIndex(x => x[0] === label);
  sh.put(r, 2, v, sh.cell(r, 2).f);
}
/** «Історія місяців»: три місяці до лютого. */
function history(env) {
  const c = env.ctx, H = K(c, 'H_COLS'), sh = env.ss.getSheetByName(K(c, 'HISTORY_SHEET')), first = K(c, 'H_FIRST');
  [['2026-12', 21000, 26400, 30100], ['2027-01', 19800, 24300, 28700], ['2027-02', 18300, 23600, 29900]].forEach((x, i) => {
    const row = H.map(() => '');
    row[0] = x[0]; row[H.indexOf('Витрати')] = x[1]; row[H.indexOf('Усі списання')] = x[2]; row[H.indexOf('Всього надходжень')] = x[3];
    sh.getRange(first + i, 1, 1, H.length).setValues([row]);
  });
}

/**
 * Таблиця з підключеним ботом. env.tg: усі запити до Telegram по черзі { m: метод, q: параметри з адреси, files: файли з тіла, text }.
 * o.bare: без даних графіків і журналу; o.at: «зараз» (мс).
 */
function setup(o) {
  o = o || {};
  const tg = [];
  const env = makeEnv({ mono: (url, q) => {
    const m = url.match(/api\.telegram\.org\/bot([^/]+)\/(\w+)(?:\?(.*))?$/);
    if (!m) return { code: 404, body: 'no' };
    const rec = { m: m[2], url: url, token: m[1], q: Object.fromEntries(new URLSearchParams(m[3] || '')), files: {}, text: '' };
    if (typeof q.payload === 'string') rec.text = JSON.parse(q.payload).text || '';
    else Object.keys(q.payload || {}).forEach(k => { const b = q.payload[k]; env.tgBlobs[k] = b; rec.files[k] = { name: b.getName(), type: b.getContentType(), kind: b.chart.kind, spec: b.chart.spec, opts: b.chart.spec.opts }; });
    tg.push(rec);
    return (env.tgAnswer && env.tgAnswer(rec)) || { code: 200, body: { ok: true, result: {} } };
  } });
  kit.freeze(env, o.at || T0);
  env.ss.insertSheet('Аркуш1');
  env.ctx.setupTemplate();
  env.ntMode('Усе');                                                 // графіки після текстів; «Картинка» (лише графіки): test_quiet.js
  env.userProps.setProperties({ tg_token: BOT, tg_chat: '77' });
  env.tg = tg; env.tgBlobs = {};
  env.ss.getSheetByName('Налаштування').getRange('B4').setValue(D(env, '2026-12-01'));     // старт обліку: звіти за лютий і за минулі тижні мають сенс
  if (!o.bare) { sheetData(env); journal(env); plans(env); history(env); }
  return env;
}
const nt = env => env.ss.getSheetByName(NT);
const rowOf = (env, id) => 5 + nt(env).getRange('G5:G40').getValues().findIndex(x => x[0] === id);
const pic = (env, id, v) => { nt(env).getRange(rowOf(env, id), 8).setValue(v); K(env.ctx, 'NT_CACHE_ = null'); };
const last = env => JSON.parse(env.docProps.getProperty('tgp_last') || 'null');
const titles = rec => Object.keys(rec.files).map(k => rec.files[k].opts.title);
const chartsOn = env => ['Charts', 'charts_mob'].map(s => env.ss.getSheetByName(s).getCharts().length).join('/');
/** Графік k як його просить намалювати скрипт: { spec (тип, таблиця, параметри), cap, title, way }. */
const draw = (env, k, opt) => { const c = env.ctx, r = c.tgpPng_(c.tgpCtx_(env.ss, opt || {}), k); assert.ok(r.blob, k + ': ' + JSON.stringify(r)); return { spec: r.blob.chart.spec, cap: r.cap, title: r.title, way: r.way, icon: r.icon }; };
const none = (env, k, opt) => { const c = env.ctx, r = c.tgpPng_(c.tgpCtx_(env.ss, opt || {}), k); assert.strictEqual(r.skip, true, k + ': ' + JSON.stringify(r)); return r.why; };
/** Сповіщення id: [скільки картинок, методи, назви графіків]. */
const send = (env, id, opt) => { env.tg.length = 0; const r = env.ctx.tgPics_(env.ss, id, opt); return [r.n, env.tg.map(x => x.m).join(), env.tg.length ? titles(env.tg[0]).join(' + ') : '']; };

t('вісь значень: круглі позначки й підписи «80 тис.»; далеко від нуля вісь за даними, близько з нулем; відсотки й штуки', () => {
  const c = makeEnv({}).ctx, ticks = (lo, hi, zero) => Array.from(c.tgpTicks_(lo, hi, zero));
  eq(ticks(0, 13500, true), [0, 5000, 10000, 15000]);
  eq(ticks(-85000, -41000, false), [-100000, -80000, -60000, -40000], 'далеко від нуля: без нуля, межі круглі');
  eq(ticks(-60000, -21000, true), [-60000, -40000, -20000, 0]);
  eq(ticks(300, 7400, true), [0, 2000, 4000, 6000, 8000]);
  eq(ticks(0, 100, true), [0, 25, 50, 75, 100]); eq(ticks(0, 107.5, true), [0, 50, 100, 150]);
  eq(ticks(0, 3, true), [0, 1, 2, 3], 'штуки: лише цілі'); eq(ticks(0, 7, true), [0, 2, 4, 6, 8]);
  eq(ticks(700, 700, true), [0, 200, 400, 600, 800], 'одне значення: вісь усе одно є'); eq(ticks(0, 0, true), [0, 1]);
  const txt = (v, top, unit) => c.tgpTickText_(v, top, unit);
  eq([txt(-80000, 100000), txt(0, 100000), txt(7500, 30000), txt(5000, 30000), txt(30000, 30000), txt(2000, 8000), txt(-400, 2000)], ['−80 тис.', '0', '7,5 тис.', '5 тис.', '30 тис.', '2 000', '−400']);
  eq([txt(50, 100, 'pct'), txt(0, 100, 'pct'), txt(150, 15000, 'count'), txt(12000, 12000, 'count')], ['50 %', '0 %', '150', '12 000']);
  // лінія: далеко від нуля вісь стискається до даних; стовпчики завжди від нуля
  const line = { kind: 'line', fit: true, title: 'Т', head: ['', 'А'], rows: [['01.03', -85000], ['02.03', -41000]], colors: [BLUE] };
  let o = c.tgpOpts_(line);
  eq([o.vAxis.viewWindow, o.vAxis.ticks.map(x => x.f)], [{ min: -101800, max: -38200 }, ['−100 тис.', '−80 тис.', '−60 тис.', '−40 тис.']], 'і трохи повітря з країв, щоб лінія не лягала на рамку');
  o = c.tgpOpts_(Object.assign({}, line, { rows: [['01.03', 52000], ['02.03', 61000]] }));
  eq(o.vAxis.ticks.map(x => x.f), ['50 тис.', '52,5 тис.', '55 тис.', '57,5 тис.', '60 тис.', '62,5 тис.'], 'і над нулем так само');
  o = c.tgpOpts_(Object.assign({}, line, { rows: [['01.03', 2000], ['02.03', 7000]] }));
  eq([o.vAxis.viewWindow, o.vAxis.ticks[0]], [{ min: -240, max: 8240 }, { v: 0, f: '0' }], 'нуль поруч: лишається на виду');
  o = c.tgpOpts_({ kind: 'column', title: 'Т', head: ['', 'А'], rows: [['01.03', 52000], ['02.03', 61000]], colors: [BLUE] });
  assert.strictEqual(o.vAxis.viewWindow.min, 0, 'стовпчики: довжина від нуля');
  eq(c.tgpRange_({ stacked: true, rows: [['а', 300, 830], ['б', 140, 0]] }), { lo: 0, hi: 1130 }, 'один на одному: сума рядка');
});

t('вигляд під телефон: розмір 1000×600, великі підписи, легенда вгорі (одна серія: без легенди), підписи осі X рівно й через одну, тонкі стовпчики; спрощений вигляд без власних полів', () => {
  const c = makeEnv({}).ctx, rows = n => Array.from({ length: n }, (x, i) => ['р' + i, 100 + i, 50]);
  let o = c.tgpOpts_({ kind: 'column', title: 'Назва', head: ['', 'А', 'Б'], rows: rows(14), colors: [MUTE, ORANGE] });
  eq([o.width, o.height, o.backgroundColor, o.title, o.fontName], [1000, 600, '#181B1F', 'Назва', 'Arial']);
  eq([o.titleTextStyle.fontSize, o.titleTextStyle.bold, o.legend.textStyle.fontSize, o.hAxis.textStyle.fontSize, o.vAxis.textStyle.fontSize], [32, true, 26, 26, 26]);
  eq([o.legend.position, o.legend.alignment, o.legend.maxLines], ['top', 'start', 2]);
  eq(o.chartArea, { left: 150, top: 160, width: 810, height: 360, backgroundColor: '#181B1F' }, 'легенда вгорі: графік нижче');
  eq([o.hAxis.slantedText, o.hAxis.showTextEvery, o.hAxis.maxAlternation], [false, 2, 1], '14 підписів: через один і рівно');
  eq([o.vAxis.gridlines.color, o.vAxis.minorGridlines.count, 'lineDashStyle' in o.vAxis.gridlines], ['#2C3235', 0, false], 'сітка тонка й суцільна');
  assert.strictEqual(o.bar.groupWidth, 42, '14 груп по два стовпчики: 72 % смуги');
  assert.strictEqual(o.isStacked, undefined);
  eq([7, 8, 16, 24, 31, 60, 82].map(n => c.tgpOpts_({ kind: 'line', title: 'Т', head: ['', 'А'], rows: rows(n), colors: [BLUE] }).hAxis.showTextEvery), [1, 1, 2, 3, 5, 7, 10]);
  // одна серія: легенди немає, графік вищий; 6 стовпчиків: не товщі за 60 пікселів (на телефоні близько 24)
  o = c.tgpOpts_({ kind: 'column', title: 'Т', head: ['', 'А'], rows: rows(6), colors: [BLUE] });
  eq([o.legend, o.chartArea.top, o.chartArea.height, o.bar.groupWidth], [{ position: 'none' }, 100, 420, 60]);
  o = c.tgpOpts_({ kind: 'column', stacked: true, title: 'Т', head: ['', 'А', 'Б'], rows: rows(6), colors: [BLUE, ORANGE] });
  eq([o.isStacked, o.bar.groupWidth], [true, 60], 'один на одному: теж не товщі');
  // смуги: місце зліва за найдовшою назвою, значення внизу
  o = c.tgpOpts_({ kind: 'bar', title: 'Т', head: ['', 'А'], rows: [['Продукти · 780', 780], ['Таксі · 90', 90]], colors: [ORANGE] });
  eq([o.chartArea.left, o.chartArea.width, o.chartArea.height, o.vAxis.textStyle.color, o.hAxis.ticks.map(x => x.f)], [250, 700, 430, '#C7CBD1', ['0', '200', '400', '600', '800']]);
  o = c.tgpOpts_({ kind: 'bar', title: 'Т', head: ['', 'А'], rows: [['я'.repeat(60), 5]], colors: [ORANGE] });
  assert.strictEqual(o.chartArea.left, 440, 'задовга назва: не більше 440');
  // числова вісь X (день місяця)
  o = c.tgpOpts_({ kind: 'line', numX: true, xTicks: [1, 15, 30], title: 'Т', head: ['', 'А'], rows: [[1, 5], [2, 9]], colors: [ORANGE] });
  eq([o.hAxis.ticks, 'showTextEvery' in o.hAxis], [[{ v: 1, f: '1' }, { v: 15, f: '15' }, { v: 30, f: '30' }], false]);
  // спрощений вигляд (якщо з повним сервіс графіків не намалював): ті самі кольори й шрифти, решту розставляє сам сервіс
  o = c.tgpOpts_({ kind: 'column', title: 'Т', head: ['', 'А', 'Б'], rows: rows(14), colors: [MUTE, ORANGE] }, true);
  eq(['chartArea' in o, 'bar' in o, 'ticks' in o.vAxis, 'viewWindow' in o.vAxis, o.vAxis.format, o.colors, o.titleTextStyle.fontSize], [false, false, false, false, '#,##0', [MUTE, ORANGE], 32]);
});

t('ранковий: текст, потім альбом з двох графіків без звуку: «Залишок: факт і прогноз» і графік дня; під картинками головні цифри; графіки на аркушах не чіпає', () => {
  const env = setup(), c = env.ctx, before = chartsOn(env);
  const r = c.sendMorning_(env.ss, true);
  assert.strictEqual(r.ok, true); assert.strictEqual(r.pics, 2); assert.strictEqual(r.picsErr, '');
  eq(env.tg.map(x => x.m), ['sendMessage', 'sendMediaGroup'], 'текст, потім один альбом');
  const a = env.tg[1], media = JSON.parse(a.q.media);
  assert.strictEqual(a.q.chat_id, '77'); assert.strictEqual(a.q.disable_notification, 'true');
  eq(media.map(x => [x.type, x.media]), [['photo', 'attach://p0'], ['photo', 'attach://p1']]);
  assert.strictEqual(media[0].caption, '📈 Залишок: зараз −36 000 ₴ · найнижче за прогнозом −52 000 ₴ (30.03)\n' +
    '📈 Залишок за 60 днів: зараз 7 730 ₴ · найменший −20 000 ₴ (10.01) · найбільший 7 730 ₴ (10.03)');
  assert.strictEqual(media[1].caption, undefined, 'підпис альбому: лише під першою');
  eq(Object.keys(a.files), ['p0', 'p1'], 'у тілі запиту лише файли');
  eq([a.files.p0.name, a.files.p1.name, a.files.p0.type], ['fc.png', 'b60.png', 'image/png']);
  eq(titles(a), [FC, B60]);
  assert.ok(a.url.length < 1900, 'адреса запиту в межах UrlFetchApp: ' + a.url.length);
  // що саме просимо намалювати: сервіс Charts з таблиці даних, яку скрипт сам зібрав з «Даних графіків»
  const spec = a.files.p0.spec, tab = spec.table, o = spec.opts;
  assert.strictEqual(a.files.p0.kind, 'data'); assert.strictEqual(chartsOn(env), before, 'на аркушах стільки ж графіків');
  eq([spec.type, spec.dims], ['LINE', [1000, 600]]);
  eq(tab.cols, [['STRING', ''], ['NUMBER', 'Факт'], ['NUMBER', 'Прогноз'], ['NUMBER', 'Межа ліміту'], ['NUMBER', 'Сьогодні']]);
  assert.strictEqual(tab.rows.length, 82, 'рядки без дати (після кінця наступного місяця) відкинуто');
  eq([tab.rows[0], tab.rows[30], tab.rows[81]], [['08.02', -30000, null, -60000, null], ['10.03', -36000, -36000, -60000, -36000], ['30.04', null, -21310, -60000, null]],
    'дата текстом «дд.мм», #N/A стає пропуском, сьогодні окремою точкою');
  eq(o.colors, [BLUE, LIGHT, MUTE, WHITE]);
  eq(o.series, { 1: { lineDashStyle: [16, 11] }, 2: { lineDashStyle: [4, 9], lineWidth: 4 }, 3: { pointSize: 18, lineWidth: 0 } }, 'прогноз пунктиром, межа тонкою крапкою, сьогодні точкою');
  eq([o.lineWidth, o.pointSize, o.interpolateNulls, o.hAxis.showTextEvery], [5, 0, false, 10]);
  eq([o.vAxis.viewWindow, o.vAxis.ticks.map(x => x.f)], [{ min: -61800, max: 1800 }, ['−60 тис.', '−40 тис.', '−20 тис.', '0']]);
  const desk = env.ss.getSheetByName('Charts').charts.find(x => /^Залишок: факт \(суцільна\)/.test(x.opts.title));
  eq([desk.opts.titleTextStyle.fontSize, desk.opts.hAxis.textStyle.fontSize, desk.opts.lineWidth], [12, 9, 2], 'графік на «Charts» як був');
  assert.strictEqual(env.calls.png.map(x => x.kind).join(), 'data,data');
  // слід: «Останнє» на «🔔 Сповіщеннях», властивість, «🩺 Стан таблиці»
  assert.ok(/✅ надіслано \(вручну\) · 📈 2$/.test(nt(env).getRange(rowOf(env, 'morning'), 6).getValue()), nt(env).getRange(rowOf(env, 'morning'), 6).getValue());
  eq([last(env).id, last(env).n, last(env).way, last(env).bad], ['morning', 2, 'data', null]);
  assert.ok(c.tgStatusLines_(env.ss).some(x => /Графіки картинкою: останні .*Ранковий підсумок: 2 шт\. \(намальовано з даних під телефон\)/.test(x)), c.tgStatusLines_(env.ss).join(' | '));
  assert.strictEqual(K(c, 'PERF_STAGES.pic'), 'графіки в Telegram');
});

t('ранковий: другий графік щодня інший, за тиждень усі сім по колу; чого в таблиці немає (без модуля ліміту, без бюджетів), того в колі немає; немає даних: наступний', () => {
  const seen = [];
  for (let d = 0; d < 7; d++) {
    const env = setup({ at: T0 + d * DAY });
    const r = env.ctx.tgPics_(env.ss, 'morning');
    eq([r.n, r.keys[0]], [2, 'fc'], 'день ' + d);
    seen.push(r.keys[1]);
  }
  eq(seen, ['b60', 'days14', 'pace', 'budgets', 'groups', 'ml', 'holes6'], 'коло починається з дня, а далі по порядку');
  eq(K(makeEnv({}).ctx, 'TGP_ROTA').slice().sort(), seen.slice().sort());
  // без модуля ліміту («З моїх чи з ліміту» немає) і без бюджетів: коло з п'яти, щодня теж інший
  const short = [];
  for (let d = 0; d < 5; d++) {
    const env = setup({ at: T0 + d * DAY }), c = env.ctx;
    c.modSet_(env.ss, 'credit', false); c.modSet_(env.ss, 'budgets', false);
    short.push(c.tgPics_(env.ss, 'morning').keys[1]);
  }
  eq(short.slice().sort(), ['b60', 'days14', 'groups', 'holes6', 'pace']);
  // графік дня ще без даних (порожній журнал): береться наступний з кола; прогнозу немає: два з кола
  const env = setup({ at: T0 + DAY, bare: true }), c = env.ctx;
  sheetData(env);
  eq(c.tgPics_(env.ss, 'morning').keys, ['fc', 'pace'], '«Витрати по днях» без витрат: наступний');
  put(env, 'fc', []);
  eq(c.tgPics_(env.ss, 'morning').keys, ['pace', 'groups'], 'бюджетів у довіднику немає: теж далі');
  eq(last(env).bad, null, 'немає даних: не збій');
});

t('«Витрати по днях: 14 днів»: факти й чернетки з банку до вчора, як «Вчора витрачено» ранкового; до «можна на день» синім, понад червоним; без «можна на день» одним кольором', () => {
  const env = setup(), c = env.ctx;
  let g = draw(env, 'days14');
  eq([g.spec.type, g.title, g.icon, g.spec.table.cols], ['COLUMN', DAYS14, '📊', [['STRING', ''], ['NUMBER', 'До 300 грн на день'], ['NUMBER', 'Понад це']]]);
  eq(g.spec.table.rows, [['24.02', 140, 0], ['25.02', 0, 0], ['26.02', 300, 110], ['27.02', 260, 0], ['28.02', 0, 0], ['01.03', 300, 20], ['02.03', 300, 830], ['03.03', 0, 0],
    ['04.03', 280, 0], ['05.03', 300, 130], ['06.03', 240, 0], ['07.03', 0, 0], ['08.03', 210, 0], ['09.03', 300, 70]]);
  assert.strictEqual(g.cap, 'Витрати по днях: вчора 370 ₴ · у середньому 271 ₴ на день · можна на день зараз 300 ₴');
  eq([g.spec.opts.colors, g.spec.opts.isStacked, g.spec.opts.hAxis.showTextEvery, g.spec.opts.vAxis.viewWindow.min], [[BLUE, RED], true, 2, 0]);
  // те саме число, що «Вчора витрачено» в тексті ранкового (факт 130 і чернетка з банку 240)
  assert.ok(/Вчора витрачено: <b>370 ₴<\/b> \(з них у чернетках 1 на 240 ₴/.test(c.buildMorning_(env.ss, {}).text), c.buildMorning_(env.ss, {}).text.split('\n')[1]);
  main(env, 'Можна на день', 0);
  g = draw(env, 'days14');
  eq([g.spec.table.cols, g.spec.table.rows[6], g.spec.opts.colors, g.spec.opts.isStacked, g.spec.opts.legend], [[['STRING', ''], ['NUMBER', 'Витрати за день']], ['02.03', 1130], [BLUE], undefined, { position: 'none' }]);
  assert.strictEqual(g.cap, 'Витрати по днях: вчора 370 ₴ · у середньому 271 ₴ на день');
  const bare = setup({ bare: true });
  assert.strictEqual(none(bare, 'days14'), 'за останні 14 днів витрат немає');
});

t('імпорт: удень бюджети, увечері сьогоднішні категорії, на ніч темп місяця; чого немає, замість того наступне', () => {
  const at = h => setup({ at: Date.UTC(2027, 2, 10, h - 2, 45) });
  let env = at(12);
  eq(send(env, 'import'), [1, 'sendPhoto', BUDGETS]);
  assert.strictEqual(env.tg[0].q.caption, '📊 Бюджети місяця: перевищено 1 з 3 (Розваги на 30 ₴) · швидше норми: Продукти'); eq(Object.keys(env.tg[0].files), ['photo']);
  env.ctx.modSet_(env.ss, 'budgets', false);
  eq(send(env, 'import'), [1, 'sendPhoto', TODAY_T], 'бюджети вимкнено: сьогоднішні категорії');
  env = at(18);
  eq(send(env, 'import'), [1, 'sendPhoto', TODAY_T]);
  assert.strictEqual(env.tg[0].q.caption, '📊 Сьогодні витрачено 540 ₴: найбільше Техніка 385 ₴');
  env = at(23);
  eq(send(env, 'import'), [1, 'sendPhoto', PACE]);
  assert.strictEqual(env.tg[0].q.caption, '📈 Мої гроші місяця: на 10-й день витрачено 4 000 ₴ з 18 600 ₴ (за рівним темпом було б 6 000 ₴)');
  // увечері без витрат за сьогодні й без бюджетів: темп місяця; немає зовсім нічого: без картинки й без зауваження
  env = setup({ at: Date.UTC(2027, 2, 10, 16, 45), bare: true });
  sheetData(env);
  eq(send(env, 'import'), [1, 'sendPhoto', PACE]);
  env = setup({ at: Date.UTC(2027, 2, 10, 16, 45), bare: true });
  const r = env.ctx.tgPics_(env.ss, 'import', { mark: '✅ 18:45' });
  eq([r.n, r.err, r.skip, env.tg.length, last(env)], [0, '', 'для графіка ще немає даних', 0, null]);
});

t('«Бюджети»: смужка на кожен бюджет у відсотках від свого, найближчі до межі вгорі, біля назви скільки лишилось; «Сьогодні за категоріями»: від найбільшої, з чернетками', () => {
  const env = setup(), c = env.ctx;
  let g = draw(env, 'budgets');
  eq([g.spec.type, g.title, g.spec.table.cols.map(x => x[1])], ['BAR', BUDGETS, ['', 'Витрачено', 'Лишилось', 'Понад бюджет']]);
  eq(g.spec.table.rows, [['Розваги · −30', 100, 0, 7.5], ['Продукти · 215', 84.64, 15.36, 0], ['Таксі · 210', 30, 70, 0]]);
  eq([g.spec.opts.colors, g.spec.opts.isStacked, g.spec.opts.hAxis.ticks.map(x => x.f), g.spec.opts.hAxis.viewWindow], [[BLUE, NAVY, RED], true, ['0 %', '50 %', '100 %'], { min: 0, max: 110 }], 'поле не далі за найдовшу смужку');
  eq([g.spec.opts.legend.position, g.spec.opts.chartArea.left, g.spec.opts.bar.groupWidth], ['top', 250, 60]);
  // ті самі числа, що в рядках бюджетів ранкового тексту
  const lines = c.budgetLines_(env.ss, c.readJournal_(env.ss), null);
  eq(lines.map(x => [x.cat, x.spent, x.budget, x.over, x.fast]).sort(), [['Продукти', 1185, 1400, false, true], ['Розваги', 430, 400, true, true], ['Таксі', 90, 300, false, false]]);
  // перевищення у кілька разів малюється щонайбільше ще на один бюджет; усі в межах: так і сказано
  const dict = env.ss.getSheetByName(K(c, 'DICT_SHEET')), first = K(c, 'D_FIRST'), names = dict.getRange(first, 1, 80, 1).getValues().map(x => x[0]);
  dict.getRange(first + names.indexOf('Розваги'), 6).setValue(100);
  g = draw(env, 'budgets');
  eq([g.spec.table.rows[0], g.spec.opts.hAxis.ticks.map(x => x.f), g.spec.opts.hAxis.viewWindow.max], [['Розваги · −330', 100, 0, 100], ['0 %', '50 %', '100 %', '150 %', '200 %'], 200]);
  dict.getRange(first + names.indexOf('Розваги'), 6).setValue(900); dict.getRange(first + names.indexOf('Продукти'), 6).setValue(4000);
  g = draw(env, 'budgets');
  eq([g.cap, g.spec.opts.hAxis.viewWindow], ['Бюджети місяця: усі 3 у межах', { min: 0, max: 100 }]);
  c.modSet_(env.ss, 'budgets', false);
  assert.strictEqual(none(env, 'budgets'), 'модуль бюджетів вимкнено');
  // сьогодні
  g = draw(env, 'today');
  eq([g.spec.type, g.title, g.spec.table.cols, g.spec.table.rows], ['BAR', TODAY_T, [['STRING', ''], ['NUMBER', 'Витрачено']], [['Техніка · 385', 385], ['Продукти · 95', 95], ['Кава та перекуси · 60', 60]]]);
  eq([g.spec.opts.colors, g.spec.opts.legend, g.cap], [[ORANGE], { position: 'none' }, 'Сьогодні витрачено 540 ₴: найбільше Техніка 385 ₴']);
  assert.strictEqual(none(setup({ at: T0 + 3 * DAY }), 'today'), 'сьогодні витрат ще немає');
});

t('тиждень: по днях проти тижня до того і найбільші категорії: ті самі числа, що в тексті «📊 Тиждень»; фактів немає: графіки «зараз»', () => {
  const env = setup(), c = env.ctx;
  eq(send(env, 'week'), [2, 'sendMediaGroup', WEEK_DAYS + ' + ' + WEEK_CATS]);
  assert.strictEqual(JSON.parse(env.tg[0].q.media)[0].caption, '📊 Тиждень 01.03–07.03: 2 400 ₴, на 116 % більше, ніж тиждень до того (1 110 ₴)\n📊 Найбільше за тиждень: Пальне 1 130 ₴');
  const a = env.tg[0].files.p0.spec, b = env.tg[0].files.p1.spec;
  eq([a.type, a.table.cols], ['COLUMN', [['STRING', ''], ['NUMBER', 'Тиждень до того'], ['NUMBER', 'Тиждень 01.03–07.03']]]);
  eq(a.table.rows, [['пн', 300, 320], ['вт', 0, 1130], ['ср', 140, 0], ['чт', 0, 280], ['пт', 410, 430], ['сб', 260, 240], ['нд', 0, 0]]);
  eq([a.opts.colors, a.opts.isStacked, a.opts.hAxis.showTextEvery, a.opts.bar.groupWidth], [[MUTE, ORANGE], undefined, 1, 83], 'минулий тиждень сірим, цей кольором');
  eq([b.type, b.table.cols.map(x => x[1])], ['BAR', ['', 'Цей тиждень', 'Тиждень до того']]);
  eq(b.table.rows, [['Пальне · 1 130', 1130, 0], ['Продукти · 750', 750, 710], ['Розваги · 430', 430, 260], ['Таксі · 90', 90, 140]]);
  eq(b.opts.colors, [ORANGE, MUTE]);
  const text = c.weeklyText_(env.ss, TODAY);
  assert.ok(text.indexOf('2 400 ₴') > 0 && text.indexOf('1 110 ₴') > 0 && /Пальне 1 130 ₴/.test(text), text);
  // тиждень без фактів (порожній журнал): запасні графіки «зараз»
  const bare = setup({ bare: true });
  sheetData(bare);
  eq(send(bare, 'week'), [2, 'sendMediaGroup', GROUPS + ' + ' + B60]);
  // чернетки в тижневі графіки не йдуть (у тексті тижня вони окремим рядком)
  const s = c.tgpSpend_(c.readJournal_(env.ss).filter(o => !o.blank && o.key), '2027-03-08', TODAY, false), s2 = c.tgpSpend_(c.readJournal_(env.ss).filter(o => !o.blank && o.key), '2027-03-08', TODAY, true);
  eq([s.total, s2.total, s2.cats['без категорії'], s2.days['2027-03-09']], [495, 1120, 240, 370]);
});

t('місяць: категорії від найбільшої (з «Історії категорій», а до запису з журналу) і надходження проти списань за місяці; давніший місяць з меню: лише його графіки', () => {
  const env = setup(), c = env.ctx;
  eq(send(env, 'month', { ym: '2027-02' }), [2, 'sendMediaGroup', MONTH_CATS + ' + ' + MONTHS6]);
  assert.strictEqual(JSON.parse(env.tg[0].q.media)[0].caption, '📊 Лютий 2027: витрати 1 110 ₴ · найбільше Продукти (64 %)\n' +
    '📊 Лютий 2027: надходження 29 900 ₴ · усі списання 23 600 ₴ (з них витрати 18 300 ₴) · різниця +6 300 ₴');
  const a = env.tg[0].files.p0.spec, b = env.tg[0].files.p1.spec;
  eq([a.type, a.table.rows, a.opts.colors, a.opts.legend], ['BAR', [['Продукти · 710', 710], ['Розваги · 260', 260], ['Таксі · 140', 140]], [ORANGE], { position: 'none' }]);
  eq([b.type, b.table.cols.map(x => x[1]), b.table.rows], ['COLUMN', ['', 'Надходження', 'Усі списання'], [['гру 26', 30100, 26400], ['січ 27', 28700, 24300], ['лют 27', 29900, 23600]]]);
  eq([b.opts.colors, b.opts.vAxis.ticks.map(x => x.f)], [[GREEN, ORANGE], ['0', '10 тис.', '20 тис.', '30 тис.', '40 тис.']]);
  // місяць уже записано в «Історію категорій»: звідти (журнал могли правити пізніше), лише тип «Витрати»
  const cs = env.ss.getSheetByName(K(c, 'H_CAT_SHEET')), first = K(c, 'H_FIRST');
  cs.getRange(first, 1, 4, 6).setValues([['2027-02', 'Продукти', 'Витрати', '🍎 Їжа', 0, 800], ['2027-02', 'Таксі', 'Витрати', '🚗 Транспорт', 0, 140],
    ['2027-02', 'Зарплата', 'Надходження', '', 0, 31000], ['2027-01', 'Розваги', 'Витрати', '🎉 Розваги й подарунки', 0, 999]]);
  let g = draw(env, 'monthCats', { ym: '2027-02' });
  eq([g.spec.table.rows, g.cap], [[['Продукти · 800', 800], ['Таксі · 140', 140]], 'Лютий 2027: витрати 940 ₴ · найбільше Продукти (85 %)']);
  assert.strictEqual(draw(env, 'monthCats').title, MONTH_CATS, 'без місяця: минулий');
  // давніший місяць: його категорії й місяці до нього включно; графіків «зараз» у запасі немає
  eq(Array.from(c.tgpKeys_('month', c.tgpCtx_(env.ss, { ym: '2027-01' }))), ['monthCats', 'months6']);
  eq(Array.from(c.tgpKeys_('month', c.tgpCtx_(env.ss, { ym: '2027-02' }))), ['monthCats', 'months6', 'ml', 'b60']);
  g = draw(env, 'months6', { ym: '2027-01' });
  eq([g.spec.table.rows.map(x => x[0]), g.cap.slice(0, 31)], [['гру 26', 'січ 27'], 'Січень 2027: надходження 28 700']);
  assert.strictEqual(draw(env, 'monthCats', { ym: '2027-01' }).title, 'Січень 2027 за категоріями');
  assert.strictEqual(none(env, 'months6', { ym: '2026-12' }), 'в «Історія місяців» ще менше двох місяців');
  assert.strictEqual(none(env, 'monthCats', { ym: '2026-11' }), 'за листопад 2026 витрат немає');
  // більше восьми категорій: сім найбільших і «Решта» останнім рядком
  const top = c.tgpTop_({ а: 9, б: 8, в: 7, г: 6, д: 5, е: 4, є: 3, ж: 2, з: 1, и: 0 }, 8);
  eq(Array.from(top).map(x => Array.from(x)), [['а', 9], ['б', 8], ['в', 7], ['г', 6], ['д', 5], ['е', 4], ['є', 3], ['Решта', 3]]);
  // історії немає зовсім: запасні графіки «зараз»
  const bare = setup({ bare: true });
  sheetData(bare);
  eq(send(bare, 'month'), [2, 'sendMediaGroup', ML + ' + ' + B60]);
});

t('«📏 План і факт»: тепер теж з графіком (план сірим, факт кольором, найбільші розбіжності вгорі); імпорт за період: скільки операцій з банку за місяцями', () => {
  const env = setup(), c = env.ctx;
  eq(send(env, 'planfact', { ym: '2027-02' }), [1, 'sendPhoto', PLANFACT]);
  assert.strictEqual(env.tg[0].q.caption, '📊 План і факт, лютий 2027: планів 3 · план 12 840 ₴ → факт 12 880 ₴ (+40 ₴)');
  const p = env.tg[0].files.photo.spec;
  eq([p.type, p.table.cols.map(x => x[1]), p.table.rows], ['BAR', ['', 'План', 'Факт'], [['Оренда тест · +250', 9400, 9650], ['Комуналка тест · −210', 3100, 2890], ['Хмарне сховище', 340, 340]]]);
  eq(p.opts.colors, [MUTE, ORANGE]);
  assert.ok(/Виконано планів: <b>3<\/b> · план 12 840 ₴ · факт 12 880 ₴/.test(c.planFactText_(env.ss, '2027-02')), c.planFactText_(env.ss, '2027-02'));
  eq(send(env, 'planfact', { ym: '2027-01' }), [0, '', ''], 'виконаних планів за місяць немає: без картинки');
  // за розкладом 1-го числа: місяць і «план і факт» кожен зі своїми графіками, після свого тексту
  const first = setup({ at: Date.UTC(2027, 2, 1, 3, 30) });
  first.docProps.setProperty('rep_week', '2027-03-01');                    // тижневий цього ранку вже був
  first.ctx.extraReports_(first.ss);
  eq(first.tg.map(x => x.m + (x.m === 'sendMessage' ? ':' + x.text.slice(0, 2) : ':' + titles(x).join('+'))),
    ['sendMessage:📅', 'sendMediaGroup:' + MONTH_CATS + '+' + MONTHS6, 'sendMessage:📏', 'sendPhoto:' + PLANFACT]);
  assert.ok(/✅ надіслано · 📈 1$/.test(nt(first).getRange(rowOf(first, 'planfact'), 6).getValue()));
  // імпорт за період
  eq(send(env, 'period', { fromKey: '2027-01-20' }), [1, 'sendPhoto', PERIOD]);
  assert.strictEqual(env.tg[0].q.caption, '📊 Операцій з банку в журналі з 20.01.2027: 5');
  const q = env.tg[0].files.photo.spec;
  eq([q.type, q.table.rows, q.opts.vAxis.ticks.map(x => x.f), q.opts.colors], ['COLUMN', [['січ 27', 0], ['лют 27', 3], ['бер 27', 2]], ['0', '1', '2', '3'], [BLUE]]);
  eq(draw(env, 'periodOps').spec.table.rows.map(x => x[0]), ['жов 26', 'лис 26', 'гру 26', 'січ 27', 'лют 27', 'бер 27'], 'без дати початку: 6 місяців');
  const bare = setup({ bare: true });
  sheetData(bare);
  eq(send(bare, 'period', { fromKey: '2027-01-20' }), [1, 'sendPhoto', B60], 'операцій з банку немає: залишок за 60 днів');
  // кому графік не відповідає
  ['importFail', 'update', 'm.forecast', 'немає такого'].forEach(id => eq(send(env, id), [0, '', ''], id));
  eq(K(c, 'NT.filter(x => x.pics).map(x => x.id + x.pics)'), ['morning2', 'import1', 'period1', 'week2', 'month2', 'planfact1']);
});

t('графіки з «Charts» у новому вигляді: темп без зайвої лінії, залишок однією лінією з межею ліміту (далека межа не малюється), групи від найбільшої, три «чорні діри» й решта', () => {
  const env = setup(), c = env.ctx;
  let g = draw(env, 'pace');
  eq([g.spec.type, g.spec.table.cols, g.spec.table.rows.length, g.spec.table.rows[0], g.spec.table.rows[9], g.spec.table.rows[10]],
    ['LINE', [['NUMBER', ''], ['NUMBER', 'Витрачено'], ['NUMBER', 'Рівний темп']], 31, [1, 400, 600], [10, 4000, 6000], [11, null, 6600]], '«День 1…31»: числова вісь; після сьогодні пропуск');
  eq([g.spec.opts.colors, g.spec.opts.series, g.spec.opts.hAxis.ticks.map(x => x.v), g.spec.opts.vAxis.ticks.map(x => x.f)],
    [[ORANGE, MUTE], { 1: { lineDashStyle: [16, 11], lineWidth: 4 } }, [1, 5, 10, 15, 20, 25, 30], ['0', '5 тис.', '10 тис.', '15 тис.', '20 тис.']]);
  g = draw(env, 'b60');
  eq([g.spec.type, g.spec.table.cols.map(x => x[1]), g.spec.table.rows.length, g.spec.table.rows[0], g.spec.table.rows[59]],
    ['LINE', ['', 'Залишок на кінець дня'], 60, ['10.01', -20000], ['10.03', 7730]], 'плюс і мінус з аркуша зведено в одну лінію; межа −60 тис. далі за розмах графіка: без неї');
  eq([g.spec.opts.colors, g.spec.opts.series, g.spec.opts.hAxis.showTextEvery, g.spec.opts.legend, g.spec.opts.vAxis.ticks.map(x => x.f)],
    [[BLUE], undefined, 7, { position: 'none' }, ['−20 тис.', '−10 тис.', '0', '10 тис.']]);
  sheetData(env, -30000);                                                  // межа поруч: малюється тонкою сірою крапкою
  g = draw(env, 'b60');
  eq([g.spec.table.cols.map(x => x[1]), g.spec.table.rows[0], g.spec.opts.colors, g.spec.opts.series], [['', 'Залишок на кінець дня', 'Межа ліміту'], ['10.01', -20000, -30000], [BLUE, MUTE],
    { 1: { lineDashStyle: [4, 9], lineWidth: 4 } }]);
  assert.strictEqual(draw(env, 'fc').spec.table.cols.length, 5, 'прогноз уже за межею: межа на графіку');
  sheetData(env);
  g = draw(env, 'groups');
  eq([g.spec.type, g.spec.table.cols.map(x => x[1]), g.spec.table.rows], ['BAR', ['', 'Цей місяць', 'Середній місяць'],
    [['🚗 Транспорт · 1 220', 1220, 900], ['🍎 Їжа · 1 185', 1185, 1500], ['🎉 Розваги й под… · 430', 430, 0], ['📦 Інше · 0', 0, 310]]]);
  eq([g.spec.opts.colors, g.cap], [[ORANGE, MUTE], 'Цей місяць за групами (сіре: середній місяць попереднього кварталу): найбільше 🚗 Транспорт 1 220 ₴ · разом 2 835 ₴']);
  g = draw(env, 'holes6');
  eq([g.spec.type, g.spec.table.cols.map(x => x[1]), g.spec.table.rows[0], g.spec.table.rows[5]], ['COLUMN', ['', 'Кава', 'Доставка', 'Таксі', 'Решта'], ['жов 26', 300, 200, 400, 70], ['бер 27', 120, 90, 200, 55]]);
  eq([g.spec.opts.colors, g.spec.opts.isStacked, g.cap], [[BLUE, ORANGE, GREEN, MUTE], true, 'Непомітні витрати: бер 27 465 ₴ · лют 27 995 ₴']);
  g = draw(env, 'ml');
  eq([g.spec.type, g.spec.table.cols.map(x => x[1]), g.spec.table.rows[5], g.spec.opts.colors, g.spec.opts.bar.groupWidth, g.cap],
    ['COLUMN', ['', 'З моїх', 'З ліміту'], ['бер 27', 4200, 1300], [BLUE, ORANGE], 60, 'Витрати, бер 27: з моїх 4 200 ₴ · з ліміту 1 300 ₴']);
  // межа ліміту далеко від залишку: лінії немає (вона стисла б графік), у підписі прогнозу скільки до неї
  sheetData(env, -400000);
  g = draw(env, 'fc');
  eq([g.spec.table.cols.map(x => x[1]), g.spec.opts.colors, g.spec.opts.series], [['', 'Факт', 'Прогноз', 'Сьогодні'], [BLUE, LIGHT, WHITE], { 1: { lineDashStyle: [16, 11] }, 2: { pointSize: 18, lineWidth: 0 } }]);
  assert.strictEqual(g.cap, 'Залишок: зараз −36 000 ₴ · найнижче за прогнозом −52 000 ₴ (30.03) · до межі ліміту 348 000 ₴');
  eq(draw(env, 'b60').spec.table.cols.map(x => x[1]), ['', 'Залишок на кінець дня']);
  // без модуля ліміту: колонки межі на аркуші немає, графіка «З моїх чи з ліміту» теж
  c.modSet_(env.ss, 'credit', false);
  eq(draw(env, 'b60').spec.table.cols.length, 2);
  assert.ok(/у вашій таблиці цього графіка немає/.test(none(env, 'ml')));
  // на аркуші ще порожньо (щойно зібрана таблиця): графіка немає, і це не збій
  const bare = setup({ bare: true });
  ['fc', 'pace', 'b60', 'groups', 'holes6', 'ml'].forEach(k => assert.ok(/немає/.test(none(bare, k)), k));
  eq(K(c, 'Object.keys(TGP_CHARTS)').length, 17);
});

t('кольори: пари перевірено на розрізнюваність і для людей з порушенням сприйняття кольорів; помаранчевий з червоним і зелений з червоним разом не йдуть', () => {
  const env = setup(), all = {};
  ['fc', 'pace', 'b60', 'groups', 'holes6', 'ml', 'days14', 'today', 'budgets', 'weekDays', 'weekCats', 'planfact', 'periodOps'].forEach(k => { all[k] = draw(env, k).spec.opts.colors; });
  ['monthCats', 'months6'].forEach(k => { all[k] = draw(env, k, { ym: '2027-02' }).spec.opts.colors; });
  // дозволені поєднання (скрипт validate_palette з набору dataviz: різниця ≥ 8 при дейтеранопії та протанопії і ≥ 15 при звичайному зорі; сірий і «доріжка» окремо)
  const ok = [[BLUE, ORANGE], [BLUE, GREEN], [ORANGE, GREEN], [BLUE, RED], [BLUE, LIGHT], [LIGHT, ORANGE], [LIGHT, RED], [BLUE, NAVY], [NAVY, RED]].map(x => x.slice().sort().join());
  const hues = [BLUE, ORANGE, GREEN, RED, LIGHT, NAVY];
  Object.keys(all).forEach(k => {
    const cs = all[k].filter(x => hues.indexOf(x) >= 0);
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) assert.ok(ok.indexOf([cs[i], cs[j]].sort().join()) >= 0, k + ': ' + cs[i] + ' з ' + cs[j]);
    all[k].forEach(x => assert.ok(hues.concat([MUTE, WHITE]).indexOf(x) >= 0, k + ': колір поза набором ' + x));
  });
  eq([all.ml, all.months6, all.budgets, all.days14], [[BLUE, ORANGE], [GREEN, ORANGE], [BLUE, NAVY, RED], [BLUE, RED]]);
  eq(K(env.ctx, 'TGS.mute'), MUTE);
});

t('вимикач «Графік» на «🔔 Сповіщеннях»: «ні» лише для цього сповіщення, текст іде як раніше; аркуш ще без колонки (до кроку 50): графіки є, ваші «ні» діють', () => {
  const env = setup(), c = env.ctx;
  pic(env, 'morning', 'ні');
  const r = c.sendMorning_(env.ss, true);
  assert.strictEqual(r.ok, true); assert.strictEqual(r.pics, 0); assert.strictEqual(r.picsErr, '');
  eq(env.tg.map(x => x.m), ['sendMessage']); assert.strictEqual(env.calls.png.length, 0, 'графік навіть не малюється');
  assert.strictEqual(last(env), null);
  assert.ok(/✅ надіслано \(вручну\)$/.test(nt(env).getRange(rowOf(env, 'morning'), 6).getValue()));
  assert.strictEqual(c.tgPics_(env.ss, 'import').n, 1, 'інші сповіщення з графіком');
  assert.strictEqual(c.tgPics_(env.ss, 'morning', { force: true }).n, 2, 'force (меню): попри «ні»');
  pic(env, 'planfact', 'ні');
  eq(send(env, 'planfact', { ym: '2027-02' }), [0, '', ''], '«план і факт» теж має свій вимикач');
  // стара будова: 7 колонок
  const sh = nt(env);
  sh.getRange('H1:H40').clearContent().clearDataValidations(); sh.maxC = 7;
  sh.getRange(rowOf(env, 'week'), 4).setValue('ні'); K(c, 'NT_CACHE_ = null');
  assert.strictEqual(c.ntOn_('week', env.ss), false, '«Надсилати: ні» читається й зі старого аркуша');
  assert.strictEqual(c.ntOn_('morning', env.ss), true);
  assert.strictEqual(c.ntPicOn_('morning', env.ss), true); assert.strictEqual(c.ntPicOn_('planfact', env.ss), true); assert.strictEqual(c.ntPicOn_('update', env.ss), false);
  env.ss.deleteSheet(sh); K(c, 'NT_CACHE_ = null');
  assert.strictEqual(c.ntPicOn_('import', env.ss), true, 'аркуша немає: як і текст, типово так');
});

t('способи зняти графік з «Charts» по черзі: з даних (повний вигляд → спрощений) → новий графік таблиці → наш графік з «Charts» збільшеним → як є; спосіб запам\'ятовується на день; порожня картинка теж збій', () => {
  const env = setup({ at: Date.UTC(2027, 2, 10, 21, 45) }), c = env.ctx, bad = {};        // 23:45: після імпорту йде «темп місяця», він є і на «Charts»
  env.opts.chartPng = (kind, spec) => {
    const k = kind === 'data' && !spec.opts.chartArea ? 'plain' : kind;
    if (bad[k] === 'empty') return 0; if (bad[k]) throw new Error('не малюється ' + k); return 2048;
  };
  const kinds = () => { const k = env.calls.png.map(x => x.kind).join(); env.calls.png.length = 0; return k; };
  const desk = () => env.ss.getSheetByName('Charts').charts.find(x => /^Мої гроші цього місяця/.test(x.opts.title));
  eq(K(c, 'TGP_WAYS'), ['data', 'new', 'mod', 'sheet']);
  // повний вигляд сервіс графіків не намалював: той самий графік у спрощеному вигляді
  bad.data = true;
  let r = c.tgPics_(env.ss, 'import');
  eq([r.n, r.way, r.err, r.keys], [1, 'plain', '', ['pace']]);
  let f = env.tg[0].files.photo;
  eq([f.kind, f.opts.title, 'chartArea' in f.opts, f.spec.table.rows.length, env.tg[0].q.caption.slice(0, 23)], ['data', PACE, false, 31, '📈 Мої гроші місяця: на']);
  assert.ok(c.tgStatusLines_(env.ss).some(x => /1 шт\. \(намальовано з даних, спрощений вигляд\)\.$/.test(x)), c.tgStatusLines_(env.ss).join(' | '));
  assert.strictEqual(env.docProps.getProperty('tgp_way'), 'data|' + TODAY); env.calls.png.length = 0;
  // сервіс Charts не малює зовсім: графік таблиці з тих самих діапазонів, не вставлений в аркуш
  bad.plain = true; env.tg.length = 0;
  r = c.tgPics_(env.ss, 'import');
  eq([r.n, r.way, r.err], [1, 'new', '']);
  f = env.tg[0].files.photo;
  eq([f.kind, f.opts.title, f.opts.width, f.opts.height, f.opts.titleTextStyle.fontSize, env.tg[0].q.caption], ['new', PACE, 1000, 600, 24, '📈 ' + PACE]);
  eq(env.calls.png[0].ranges, desk().ranges, 'ті самі діапазони, що в графіка на «Charts»');
  assert.strictEqual(kinds(), 'new'); assert.strictEqual(env.docProps.getProperty('tgp_way'), 'new|' + TODAY);
  // і він не малюється: наш графік з «Charts» з тими самими параметрами (сам графік на аркуші не міняється)
  bad.new = true; env.tg.length = 0;
  r = c.tgPics_(env.ss, 'import');
  eq([r.n, r.way, r.err], [1, 'mod', '']); assert.strictEqual(kinds(), 'mod');
  f = env.tg[0].files.photo;
  eq([f.kind, f.opts.title, f.opts.width, f.opts.height, f.opts.titleTextStyle.fontSize], ['mod', PACE, 1000, 600, 24]);
  eq([desk().opts.width, desk().opts.titleTextStyle.fontSize], [690, 12], 'графік на «Charts» як був');
  assert.strictEqual(env.docProps.getProperty('tgp_way'), 'mod|' + TODAY);
  // сьогодні одразу тим, що спрацював; наступного дня знову з найкращого
  bad.data = bad.plain = bad.new = false;
  c.tgPics_(env.ss, 'import'); assert.strictEqual(kinds(), 'mod');
  env.docProps.setProperty('tgp_way', 'mod|2020-01-01');
  c.tgPics_(env.ss, 'import'); assert.strictEqual(kinds(), 'data');
  assert.strictEqual(env.docProps.getProperty('tgp_way'), 'data|' + TODAY);
  // перші не виходять (третій дає порожню картинку): графік з аркуша як є, ширший і з довгою назвою; підпис усе одно короткий
  bad.data = bad.plain = bad.new = true; bad.mod = 'empty'; env.docProps.deleteProperty('tgp_way'); env.tg.length = 0;
  r = c.tgPics_(env.ss, 'import');
  eq([r.n, r.way], [1, 'sheet']);
  eq([env.tg[0].files.photo.kind, env.tg[0].files.photo.opts.width, env.tg[0].q.caption], ['sheet', 690, '📈 ' + PACE]);
  assert.ok(c.tgStatusLines_(env.ss).some(x => /1 шт\. \(з «Charts» як є\)\.$/.test(x)), c.tgStatusLines_(env.ss).join(' | '));
  // графіка на «Charts» немає (видалили): «mod» і «sheet» беруть його з «charts_mob»
  const dash = env.ss.getSheetByName('Charts'); dash.charts = dash.charts.filter(x => !/^Мої гроші цього місяця/.test(x.opts.title));
  bad.mod = false; env.docProps.deleteProperty('tgp_way'); env.tg.length = 0;
  r = c.tgPics_(env.ss, 'import');
  eq([r.n, r.way, env.tg[0].files.photo.opts.width], [1, 'mod', 1000]);
  // графік з журналу малює лише сервіс Charts: запасних способів з аркуша в нього немає, зате є спрощений вигляд
  bad.plain = false; bad.data = true; env.tg.length = 0; env.calls.png.length = 0;
  let w = c.tgPics_(env.ss, 'week');
  eq([w.n, w.way, w.err, kinds()], [2, 'plain', '', 'data,data']);
  bad.plain = true;
  w = c.tgPics_(env.ss, 'planfact', { ym: '2027-02' });
  eq([w.n, kinds()], [0, '']); assert.ok(/графік «Регулярні: план і факт»: не малюється plain/.test(w.err), w.err);
});

t('жоден спосіб не вийшов чи Telegram не прийняв: текст надіслано один раз, день позначено, повтору немає; причина в «Стані» і в самоперевірці наступного ранку', () => {
  const env = setup(), c = env.ctx;
  env.opts.chartPng = () => { throw new Error('сервіс графіків недоступний'); };
  c.mbsMorning();                                                        // за розкладом
  assert.strictEqual(env.tg.filter(x => x.m === 'sendMessage' && /Самоперевірка/.test(x.text)).length, 1, 'ранковий текст пішов один раз');
  assert.strictEqual(env.tg.filter(x => /sendPhoto|sendMediaGroup/.test(x.m)).length, 0);
  assert.strictEqual(env.docProps.getProperty('tg_sent_day'), TODAY, 'день позначено надісланим');
  assert.strictEqual(env.triggers.some(x => x.getHandlerFunction() === 'mbsMorningRetry'), false, 'повтору за 20 хв немає');
  assert.ok(/· 📈 не вийшло$/.test(nt(env).getRange(rowOf(env, 'morning'), 6).getValue()));
  env.docProps.deleteProperty('tgp_last'); env.tg.length = 0;
  let r = c.sendMorning_(env.ss, true);                                  // те саме з меню
  assert.strictEqual(r.ok, true, 'ранковий вважається надісланим'); assert.strictEqual(r.pics, 0);
  assert.ok(/графік «Залишок: факт і прогноз»: сервіс графіків недоступний/.test(r.picsErr), r.picsErr);
  eq([last(env).id, last(env).n, last(env).bad.id], ['morning', 0, 'morning']);
  assert.ok(c.tgStatusLines_(env.ss).some(x => /Графіки картинкою: останнього разу \(.*\) жодного\. ⚠️ Не вийшло .*сервіс графіків недоступний/.test(x)), c.tgStatusLines_(env.ss).join(' | '));
  let m = c.buildMorning_(env.ss, {});
  assert.ok(m.issues.some(x => /графік картинкою не вийшов .*\(🌅 Ранковий підсумок\): .*сервіс графіків недоступний.*Вимкнути: «🔔 Сповіщення», колонка «Графік»/.test(x)), m.issues.join(' | '));
  // інше сповіщення з графіком пройшло: збій ранкового ще видно, доки ранковий сам не піде з графіком
  delete env.opts.chartPng;
  assert.strictEqual(c.tgPics_(env.ss, 'import').n, 1);
  eq([last(env).id, last(env).n, last(env).bad.id], ['import', 1, 'morning']);
  assert.ok(c.tgpIssue_(env.docProps, TZ).indexOf('Ранковий підсумок') > 0);
  // один з двох не вийшов (прогноз), а графік дня і наступний з кола пішли: надіслано два, але зауваження лишається
  env.opts.chartPng = (kind, spec) => { if (/факт і прогноз|факт \(суцільна\)/.test(spec.opts.title)) throw new Error('прогноз не малюється'); return 2048; };
  env.tg.length = 0;
  r = c.sendMorning_(env.ss, true);
  eq([r.pics, titles(env.tg[1])], [2, [B60, DAYS14]]); assert.ok(/графік «Залишок: факт і прогноз»: прогноз не малюється/.test(r.picsErr), r.picsErr);
  eq([last(env).n, last(env).bad.id], [2, 'morning']);
  // картинка є, але Telegram відмовив (і альбому, і кожній окремо): токена в причині немає
  delete env.opts.chartPng; env.tg.length = 0;
  env.tgAnswer = rec => (/sendPhoto|sendMediaGroup/.test(rec.m) ? { code: 400, body: { ok: false, description: 'Bad Request: wrong file ' + BOT } } : null);
  r = c.sendMorning_(env.ss, true);
  assert.strictEqual(r.ok, true); assert.strictEqual(r.pics, 0);
  assert.ok(/Telegram відповів 400: Bad Request: wrong file •••/.test(r.picsErr) && r.picsErr.indexOf(BOT) < 0, r.picsErr);
  eq(env.tg.map(x => x.m), ['sendMessage', 'sendMediaGroup', 'sendPhoto', 'sendPhoto'], 'альбом не пройшов: спроба по одній');
  assert.ok(JSON.stringify(env.docProps.getProperties()).indexOf(BOT) < 0, 'токена немає у властивостях документа');
  // наступного разу вийшло: зауваження зникає
  env.tgAnswer = null;
  assert.strictEqual(c.tgPics_(env.ss, 'morning').n, 2);
  m = c.buildMorning_(env.ss, {});
  assert.strictEqual(m.issues.some(x => /графік картинкою/.test(x)), false);
  // старе зауваження (понад 2 доби) теж не показується
  env.docProps.setProperty('tgp_last', JSON.stringify({ t: T0, id: 'import', n: 1, way: 'new', bad: { t: T0 - 50 * 3600 * 1000, id: 'morning', err: 'давня помилка' } }));
  assert.strictEqual(c.tgpIssue_(env.docProps, TZ), '');
});

t('альбом не приймається, а по одній так: обидва графіки доходять зі своїми підписами; підпис з цифрами не вміщається в адресу запиту: лишаються назви; запуск уже довгий: без графіків', () => {
  const env = setup(), c = env.ctx;
  env.tgAnswer = rec => (rec.m === 'sendMediaGroup' ? { code: 400, body: { ok: false, description: 'Bad Request: media not found' } } : null);
  const r = c.tgPics_(env.ss, 'morning');
  eq([r.n, r.err], [2, '']);
  eq(env.tg.map(x => x.m + ':' + (x.q.caption || '').slice(0, 25)), ['sendMediaGroup:', 'sendPhoto:📈 Залишок: зараз −36 000', 'sendPhoto:📈 Залишок за 60 днів: за']);
  env.tgAnswer = null; env.tg.length = 0;
  // довгі підписи (довгі назви категорій): адреса запиту вийшла б понад межу UrlFetchApp, тож під картинками лише назви графіків
  const blob = () => ({ getBytes: () => new Array(2048).fill(0), getContentType: () => 'image/png', getName: () => 'x.png', chart: { kind: 'data', spec: { opts: {} } } });
  const long = 'Дуже довга назва категорії з емодзі 🛍 і ще словами '.repeat(3);
  assert.strictEqual(c.tgPhotos_([{ blob: blob(), title: 'Перший', cap: long, icon: '📊' }, { blob: blob(), title: 'Другий', cap: long, icon: '📈' }]), 2);
  eq([env.tg[0].m, JSON.parse(env.tg[0].q.media)[0].caption], ['sendMediaGroup', '📊 Перший\n📈 Другий']);
  assert.ok(env.tg[0].url.length < 1900, String(env.tg[0].url.length));
  env.tg.length = 0;
  assert.strictEqual(c.tgPhotos_([{ blob: blob(), title: 'Перший', cap: 'Коротко: 5 ₴', icon: '📊' }, { blob: blob(), title: 'Другий', cap: '', icon: '📈' }]), 2);
  assert.strictEqual(JSON.parse(env.tg[0].q.media)[0].caption, '📊 Коротко: 5 ₴\n📈 Другий', 'без підпису з цифрами: назва');
  env.tg.length = 0;
  assert.strictEqual(c.tgPhotos_([{ blob: blob(), title: 'Сам', cap: long.repeat(3), icon: '📊' }]), 1);
  eq([env.tg[0].m, env.tg[0].q.caption], ['sendPhoto', '📊 Сам']);
  env.tg.length = 0;
  assert.strictEqual(c.tgPhotos_([{ blob: blob(), title: 'Цифри', cap: '1234567890 '.repeat(100), icon: '📊' }]), 1);
  assert.strictEqual(env.tg[0].q.caption, '📊 Цифри', 'в адресу вміщається, але для підпису Telegram задовго (до 1024 знаків)');
  env.tg.length = 0; env.calls.png.length = 0;
  // запуск триває вже 5 хв (межа Google: 6 хв на запуск): картинки не починаємо
  K(c, 'PERF_ = { kind: "imp", t0: Date.now() - 5 * 60 * 1000, last: Date.now(), st: {}, rj: [], work: false }');
  const late = c.tgPics_(env.ss, 'import');
  K(c, 'PERF_ = null');
  assert.strictEqual(late.n, 0); assert.ok(/запуск уже тривав понад 4 хв/.test(late.err), late.err);
  assert.strictEqual(env.tg.length + env.calls.png.length, 0);
  assert.throws(() => c.tgUpload_(BOT, 'sendPhoto', { chat_id: '77', caption: 'я'.repeat(400) }, {}), /задовгі параметри запиту/);
  assert.strictEqual(env.tg.length, 0);
});

t('журнал для графіків читається раз: ранковий та імпорт віддають уже прочитаний, тиждень читає сам лише один раз на обидва графіки', () => {
  const env = setup(), c = env.ctx, C = kit.instrument(env);
  const reads = fn => kit.measure(C, fn).journal;
  const rows = c.readJournal_(env.ss).filter(o => !o.blank && o.key);
  assert.strictEqual(reads(() => c.tgPics_(env.ss, 'week', { rows: rows })), 0, 'журнал передали: не читає');
  assert.strictEqual(reads(() => c.tgPics_(env.ss, 'week')), 1, 'сам: один раз на два графіки');
  assert.strictEqual(reads(() => c.tgPics_(env.ss, 'morning', { rows: rows })), 0);
  const m = c.buildMorning_(env.ss, {});
  assert.ok(Array.isArray(Array.from(m.rows)) && m.rows.length === rows.length, 'ранковий віддає свій журнал графікам');
});

t('меню «🖼 Графіки (перевірка)»: кожен графік окремим фото зі своїм підписом, у вікні що надіслано, чого у вашій таблиці немає і що не вийшло; бот не підключено: підказка', () => {
  const env = setup(), c = env.ctx, before = chartsOn(env), dlg = () => env.calls.dialogs[env.calls.dialogs.length - 1].html.replace(/<br>/g, '\n');
  env.opts.chartPng = (kind, spec) => { if (kind === 'data' && /60 днів/.test(spec.opts.title)) throw new Error('не малюється'); return 2048; };
  c.telegramPicsNow();
  eq(env.tg.map(x => x.m).filter((x, i, a) => a.indexOf(x) === i), ['sendPhoto'], 'кожен окремо');
  eq(env.tg.map(x => titles(x)[0]), [FC, DAYS14, PACE, BUDGETS, GROUPS, ML, HOLES6, B60, TODAY_T, WEEK_DAYS, WEEK_CATS, MONTH_CATS, MONTHS6, PLANFACT, PERIOD]);
  assert.strictEqual(env.tg[1].q.caption, '📊 Витрати по днях: вчора 370 ₴ · у середньому 271 ₴ на день · можна на день зараз 300 ₴');
  let h = dlg();
  assert.ok(h.indexOf('✓ «' + FC + '»: надіслано.') >= 0, h);
  assert.ok(h.indexOf('✓ «' + B60 + '»: надіслано, спосіб «зібрано заново під телефон» (не вийшло: повний вигляд: не малюється; намальовано з даних під телефон: не малюється).') >= 0, h);
  assert.ok(h.indexOf('✓ ' + HOLES6 + ': надіслано') >= 0, 'назва, що вже в лапках, без подвійних');
  assert.ok(/Надіслано 15\./.test(h), h);
  assert.strictEqual(env.docProps.getProperty('tgp_way'), null, 'перевірка нічого не запам\'ятовує');
  assert.strictEqual(chartsOn(env), before);
  // без модуля ліміту й без виконаних планів минулого місяця
  c.modSet_(env.ss, 'credit', false); env.tg.length = 0;
  const j = env.ss.getSheetByName('Журнал'), at = c.readJournal_(env.ss).find(o => /Оренда тест/.test(o.d)).row;
  j.getRange(at, 1, 3, 5).clearContent(); kit.recalc(env);
  c.telegramPicsNow(); h = dlg();
  assert.ok(h.indexOf('○ «' + ML + '»: у вашій таблиці цього графіка немає') >= 0, h);
  assert.ok(h.indexOf('○ «' + PLANFACT + '»: за лютий 2027 виконаних планів немає.') >= 0, h);
  assert.strictEqual(env.tg.length, 13);
  // пункт є в меню
  c.onOpen();
  assert.ok(env.calls.menu.indexOf('telegramPicsNow') >= 0);
  env.userProps.deleteProperty('tg_chat'); env.tg.length = 0;
  c.telegramPicsNow();
  assert.ok(/Telegram не підключено/.test(dlg())); assert.strictEqual(env.tg.length, 0);
});

t('тиждень і підсумок місяця з меню: графік після тексту; давніший місяць: графіки саме цього місяця', () => {
  const env = setup(), c = env.ctx;
  c.weeklyNow();
  eq(env.tg.map(x => x.m), ['sendMessage', 'sendMediaGroup']);
  eq(titles(env.tg[1]), [WEEK_DAYS, WEEK_CATS]);
  assert.ok(/Надіслано ✓\. Графіків картинкою: 2\./.test(env.calls.dialogs[env.calls.dialogs.length - 1].html));
  env.tg.length = 0; env.opts.promptText = '2027-02'; c.monthNow();
  eq(env.tg.map(x => x.m), ['sendMessage', 'sendMediaGroup']);
  eq(titles(env.tg[1]), [MONTH_CATS, MONTHS6]);
  env.tg.length = 0; env.opts.promptText = '2027-01'; c.monthNow();
  eq([env.tg.map(x => x.m), titles(env.tg[1])], [['sendMessage', 'sendPhoto'], [MONTHS6]], 'за січень витрат у журналі немає: лише місяці');
  assert.ok(/^📊 Січень 2027: надходження/.test(env.tg[1].q.caption), env.tg[1].q.caption);
});

t('кроки таблиці 50 і 51 на старій таблиці: колонка «Графік» з «так» (тепер і для «📏 План і факт»), нова підказка, ваші «ні» й умови на місці; на новій таблиці кроки вже зроблено', () => {
  const env = setup(), c = env.ctx, s50 = K(c, 'STEPS').find(x => x.v === 50), s51 = K(c, 'STEPS').find(x => x.v === 51);
  assert.ok(K(c, 'schemaLast_()') >= 51); assert.strictEqual(s50.done(env.ss), true, 'нова таблиця: колонка вже є'); assert.strictEqual(s51.done(env.ss), true);
  const sh = nt(env);
  eq(sh.getRange('H6:H7').getValues().map(x => x[0]), ['Графік', 'так']);
  eq(['morning', 'import', 'period', 'week', 'month', 'planfact', 'update', 'm.soon'].map(id => sh.getRange(rowOf(env, id), 8).getValue()), ['так', 'так', 'так', 'так', 'так', 'так', '', '']);
  eq(sh.getRange(rowOf(env, 'planfact'), 8).getDataValidation().spec.list, ['так', 'ні']);
  assert.strictEqual(sh.getRange(rowOf(env, 'update'), 8).getDataValidation(), null, 'де графіка немає: нічого вибирати');
  assert.ok(sh.isColumnHiddenByUser(7) && !sh.isColumnHiddenByUser(8), 'службова G схована, «Графік» на виду');
  const note = sh.notes.H6;
  assert.ok(note.indexOf('🌅 Ранковий підсумок: ваша мета (є мета на «🎯 Моя мета») і «' + FC + '»; без мети: «' + FC + '» і другий графік, щодня інший по колу: «' + DAYS14 + '», «' + PACE + '», «' + BUDGETS + '»') >= 0, note);
  assert.ok(note.indexOf('🏦 Після імпорту з банку: один графік: до 15:00 «' + BUDGETS + '», до 21:00 «' + TODAY_T + '», пізніше «' + PACE + '»') >= 0, note);
  assert.ok(note.indexOf('📊 Тиждень: «' + WEEK_DAYS + '» і «' + WEEK_CATS + '»') >= 0 && note.indexOf('📅 Місяць: «Місяць за категоріями» і «' + MONTHS6 + '»') >= 0, note);
  assert.ok(note.indexOf('📏 План і факт: «' + PLANFACT + '»') >= 0 && note.indexOf('🗓 Імпорт за період: «' + PERIOD + '»') >= 0 && /🖼 Графіки \(перевірка\)/.test(note), note);
  // таблиця з версії 0.5.22 (крок 50 зроблено): «План і факт» ще без вибору, підказка стара; ваші «ні»
  sh.getRange(rowOf(env, 'planfact'), 8).clearContent().clearDataValidations(); sh.notes.H6 = 'стара підказка';
  pic(env, 'import', 'ні'); sh.getRange(rowOf(env, 'week'), 4).setValue('ні'); sh.getRange(rowOf(env, 'morning'), 5).setValue('лише якщо є тривоги');
  sh.getRange(rowOf(env, 'import'), 6).setValue('09.03 18:45 ✅ 18:45');
  env.docProps.setProperty('schema_v', '50'); K(c, 'NT_CACHE_ = null');
  eq([s50.done(env.ss), s51.done(env.ss)], [true, false]);
  assert.strictEqual(c.schemaTick_(env.ss), true);
  assert.strictEqual(env.docProps.getProperty('schema_v'), String(K(c, 'schemaLast_()'))); assert.strictEqual(s51.done(env.ss), true);
  let s2 = nt(env);
  eq([s2.getRange(rowOf(env, 'planfact'), 8).getValue(), s2.getRange(rowOf(env, 'import'), 8).getValue(), s2.getRange(rowOf(env, 'week'), 4).getValue(), s2.getRange(rowOf(env, 'morning'), 5).getValue(),
    s2.getRange(rowOf(env, 'import'), 6).getValue()], ['так', 'ні', 'ні', 'лише якщо є тривоги', '09.03 18:45 ✅ 18:45'], 'нове «так» для «План і факт», ваше лишилось');
  assert.ok(s2.notes.H6.indexOf('щодня інший') > 0);
  let rep = JSON.parse(env.docProps.getProperty('schema_last')), lines = rep.steps.find(x => x.v === 51).lines.join(' ');
  assert.ok(/свої в кожного сповіщення/.test(lines) && lines.indexOf('📊 Тиждень: «' + WEEK_DAYS + '» і «' + WEEK_CATS + '»') >= 0 && /головні цифри стоять у підписі/.test(lines), lines);
  // таблиця до 0.5.22: колонки H немає зовсім (7 колонок): обидва кроки підряд
  s2.getRange('H1:H40').clearContent().clearDataValidations(); delete s2.notes.H6; s2.maxC = 7;
  env.docProps.setProperty('schema_v', '49'); K(c, 'NT_CACHE_ = null');
  eq([s50.done(env.ss), s51.done(env.ss)], [false, false]);
  assert.strictEqual(c.ntPicOn_('morning', env.ss), true, 'до кроку: графіки типово є');
  assert.strictEqual(c.schemaTick_(env.ss), true);
  s2 = nt(env);
  eq([s50.done(env.ss), s51.done(env.ss), s2.getRange('H6').getValue(), s2.getRange(rowOf(env, 'planfact'), 8).getValue(), s2.getRange(rowOf(env, 'week'), 4).getValue()], [true, true, 'Графік', 'так', 'ні']);
  const p = s2.prots.find(x => /Monitoring Budgets/.test(x.getDescription()));
  assert.ok(p && p.unprot.some(a => /^H7:H\d+$/.test(a)) && p.unprot.some(a => /^D7:E\d+$/.test(a)), JSON.stringify(p && p.unprot));
  rep = JSON.parse(env.docProps.getProperty('schema_last'));
  eq(rep.steps.map(x => x.v).filter(v => v === 50 || v === 51), [50, 51]);
  lines = rep.steps.find(x => x.v === 50).lines.join(' ');
  assert.ok(/відповідний графік картинкою/.test(lines) && /нова колонка «Графік»/.test(lines), lines);
  // ваше «ні» в «Графіку» переживає повторне збирання аркуша
  pic(env, 'planfact', 'ні'); c.buildNotify_(env.ss);
  assert.strictEqual(s2.getRange(rowOf(env, 'planfact'), 8).getValue(), 'ні'); assert.strictEqual(c.ntPicOn_('planfact', env.ss), false);
});

console.log(n + ' tests passed');
