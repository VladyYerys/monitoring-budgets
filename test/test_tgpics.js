// Графіки картинками в Telegram (версія 0.5.22, крок 50): після тексту ранкового, імпорту, тижня, місяця й імпорту за період іде
// відповідний графік окремим тихим повідомленням; вимикач на кожне сповіщення: «🔔 Сповіщення», колонка «Графік». Картинка не вийшла:
// текст уже пішов, причина в «🩺 Стан таблиці» і в самоперевірці. Справжню картинку малює Google; тут перевіряється, що саме скрипт
// просить намалювати (який графік, розмір, шрифти), куди й у якому порядку надсилає і що робить, коли щось не виходить. Дані вигадані.
const assert = require('assert'), vm = require('vm');
const { makeEnv, parseA1 } = require('./gasmock');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const K = (c, s) => vm.runInContext(s, c);
// значення з коду таблиці живуть в іншому контексті (vm): порівнюємо як JSON
const eq = (a, b, msg) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), msg);
const BOT = '123456789:' + 'A'.repeat(35), TZ = 'Europe/Kiev', NT = '🔔 Сповіщення';
const FC = 'Залишок: факт і прогноз', PACE = 'Мої гроші: витрачено проти темпу', B60 = 'Залишок на кінець дня: 60 днів', GROUPS = 'Витрати за групами: цей місяць проти середнього',
  ML = 'З моїх чи з ліміту: 6 міс.', HOLES6 = '«Чорні діри»: 6 місяців';

/**
 * «Пораховані» дані графіка k на «Даних графіків» (мок формул не рахує; формули лишаються на місці). Вісь X: дати, дні місяця чи назви;
 * серії: числа, подекуди #N/A (пропуск лінії, як у справжній таблиці); два останні рядки без підпису осі X (поза вікном графіка).
 */
function fill(env, k) {
  const c = env.ctx, d = env.ss.getSheetByName('Дані графіків'), s = c.dashSpecs_(c.chartsGroups_(env.ss).length, c.chartsHolesN_(env.ss), c.modOn_('credit'))[k];
  const put = (r, col, v) => d.put(r, col, v, d.cell(r, col).f), t0 = env.Utilities.parseDate(today(env), TZ, 'yyyy-MM-dd').getTime();
  let col = 0;
  Array.from(s.ranges).forEach(a => {
    const g = parseA1(a);
    for (let j = 0; j < g.nc; j++, col++) for (let i = 1; i < g.nr; i++) {
      const out = i >= g.nr - 2, x = s.dates ? new Date(t0 + (i - 10) * 86400000) : s.type === 'LINE' ? i : 'Назва ' + i;
      put(g.r + i, g.c + j, col === 0 ? (out ? '' : x) : out || (col === 2 && i % 7 === 0) ? '#N/A' : 100 * i + col);
    }
  });
  return s;
}

/** Таблиця з підключеним ботом і даними графіків. env.tg: усі запити до Telegram по черзі { m: метод, q: параметри з адреси, files: файли з тіла, text }. */
function setup(extra, noData) {
  const tg = [];
  const env = makeEnv(Object.assign({ mono: (url, o) => {
    const m = url.match(/api\.telegram\.org\/bot([^/]+)\/(\w+)(?:\?(.*))?$/);
    if (!m) return { code: 404, body: 'no' };
    const rec = { m: m[2], url: url, token: m[1], q: Object.fromEntries(new URLSearchParams(m[3] || '')), files: {}, text: '' };
    if (typeof o.payload === 'string') rec.text = JSON.parse(o.payload).text || '';
    else Object.keys(o.payload || {}).forEach(k => { const b = o.payload[k]; env.tgBlobs[k] = b; rec.files[k] = { name: b.getName(), type: b.getContentType(), kind: b.chart.kind, opts: b.chart.spec.opts, bytes: b.getBytes().length }; });
    tg.push(rec);
    return (env.tgAnswer && env.tgAnswer(rec)) || { code: 200, body: { ok: true, result: {} } };
  } }, extra || {}));
  env.ss.insertSheet('Аркуш1');
  env.ctx.setupTemplate();
  env.userProps.setProperties({ tg_token: BOT, tg_chat: '77' });
  env.tg = tg; env.tgBlobs = {};
  if (!noData) ['fc', 'pace', 'b60', 'groups', 'holes6', 'ml'].forEach(k => fill(env, k));
  return env;
}
const nt = env => env.ss.getSheetByName(NT);
const rowOf = (env, id) => 5 + nt(env).getRange('G5:G40').getValues().findIndex(x => x[0] === id);
const pic = (env, id, v) => { nt(env).getRange(rowOf(env, id), 8).setValue(v); K(env.ctx, 'NT_CACHE_ = null'); };
const last = env => JSON.parse(env.docProps.getProperty('tgp_last') || 'null');
const today = env => env.Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
const titles = rec => Object.keys(rec.files).map(k => rec.files[k].opts.title);
const chartsOn = env => ['Charts', 'charts_mob'].map(s => env.ss.getSheetByName(s).getCharts().length).join('/');

t('ранковий: спершу текст, потім альбом з двох графіків без звуку; картинки під телефон (1000×600, шрифти вдвічі більші), графіки на аркушах не чіпаються', () => {
  const env = setup(), c = env.ctx, before = chartsOn(env);
  const r = c.sendMorning_(env.ss, true);
  assert.strictEqual(r.ok, true); assert.strictEqual(r.pics, 2); assert.strictEqual(r.picsErr, '');
  eq(env.tg.map(x => x.m), ['sendMessage', 'sendMediaGroup'], 'текст, потім один альбом');
  const a = env.tg[1], media = JSON.parse(a.q.media);
  assert.strictEqual(a.q.chat_id, '77'); assert.strictEqual(a.q.disable_notification, 'true');
  eq(media.map(x => [x.type, x.media]), [['photo', 'attach://p0'], ['photo', 'attach://p1']]);
  assert.strictEqual(media[0].caption, '📈 ' + FC + ' · ' + PACE); assert.strictEqual(media[1].caption, undefined, 'підпис альбому: лише під першою');
  eq(Object.keys(a.files), ['p0', 'p1'], 'у тілі запиту лише файли');
  eq([a.files.p0.name, a.files.p1.name, a.files.p0.type], ['fc.png', 'pace.png', 'image/png']);
  eq(titles(a), [FC, PACE]);
  assert.ok(a.url.length < 1900, 'адреса запиту в межах UrlFetchApp: ' + a.url.length);
  // що саме просимо намалювати: сервіс Charts з таблиці даних, яку скрипт сам прочитав з «Даних графіків»
  const o = a.files.p0.opts, desk = env.ss.getSheetByName('Charts').charts.find(x => /^Залишок: факт \(суцільна\)/.test(x.opts.title));
  assert.strictEqual(a.files.p0.kind, 'data'); assert.strictEqual(chartsOn(env), before, 'на аркушах стільки ж графіків');
  const spec = env.tgBlobs.p0.chart.spec, tab = spec.table, spec2 = env.tgBlobs.p1.chart.spec;
  eq([spec.type, spec.dims], ['LINE', [1000, 600]]);
  eq(tab.cols, [['STRING', 'Дата'], ['NUMBER', 'Залишок (факт)'], ['NUMBER', 'Прогноз'], ['NUMBER', 'Межа кредитного ліміту']]);
  assert.strictEqual(tab.rows.length, 90, 'рядки без дати (поза вікном) відкинуто: 92 мінус 2');
  assert.ok(/^\d\d\.\d\d$/.test(tab.rows[0][0]) && tab.rows[9][0] === today(env).slice(8) + '.' + today(env).slice(5, 7), 'дата текстом «дд.мм»: ' + tab.rows[9][0]);
  eq([tab.rows[0][1], tab.rows[0][2], tab.rows[6][2], tab.rows[6][3]], [101, 102, null, 703], '#N/A стає пропуском, числа як є');
  eq([spec2.type, spec2.table.cols[0], spec2.table.rows.length, spec2.table.rows[0][0]], ['LINE', ['NUMBER', 'День'], 29, 1], '«День 1…31»: числова вісь');
  eq([o.width, o.height], [1000, 600]);
  eq([o.titleTextStyle.fontSize, o.hAxis.textStyle.fontSize, o.legend.textStyle.fontSize, o.lineWidth], [24, 18, 18, 4]);
  eq([desk.opts.titleTextStyle.fontSize, desk.opts.hAxis.textStyle.fontSize, desk.opts.lineWidth], [12, 9, 2], 'графік на «Charts» як був');
  eq(o.series[1].lineDashStyle, desk.opts.series[1].lineDashStyle.map(x => x * 2), 'пунктир прогнозу теж більший');
  eq([o.backgroundColor, o.colors.join()], [desk.opts.backgroundColor, desk.opts.colors.join()], 'той самий стиль і кольори');
  assert.strictEqual(env.calls.png.map(x => x.kind).join(), 'data,data');
  // слід: «Останнє» на «🔔 Сповіщеннях», властивість, «🩺 Стан таблиці»
  assert.ok(/✅ надіслано \(вручну\) · 📈 2$/.test(nt(env).getRange(rowOf(env, 'morning'), 6).getValue()), nt(env).getRange(rowOf(env, 'morning'), 6).getValue());
  eq([last(env).id, last(env).n, last(env).way, last(env).bad], ['morning', 2, 'data', null]);
  assert.ok(c.tgStatusLines_(env.ss).some(x => /Графіки картинкою: останні .*Ранковий підсумок: 2 шт\. \(намальовано з даних під телефон\)/.test(x)), c.tgStatusLines_(env.ss).join(' | '));
  assert.strictEqual(K(c, 'PERF_STAGES.pic'), 'графіки в Telegram');
});

t('яке сповіщення який графік: імпорт, тиждень, місяць (з лімітом і без), імпорт за період; «план і факт», збій імпорту й оновлення: без картинки', () => {
  const env = setup(), c = env.ctx, send = id => { env.tg.length = 0; const r = c.tgPics_(env.ss, id); return [r.n, env.tg.map(x => x.m).join(), env.tg.length ? titles(env.tg[0]).join(' + ') : '']; };
  eq(send('morning'), [2, 'sendMediaGroup', FC + ' + ' + PACE]);
  eq(send('import'), [1, 'sendPhoto', PACE]);
  assert.strictEqual(env.tg[0].q.caption, '📈 ' + PACE); eq(Object.keys(env.tg[0].files), ['photo']);
  eq(send('week'), [2, 'sendMediaGroup', GROUPS + ' + ' + B60]);
  assert.strictEqual(c.modOn_('credit'), true);
  eq(send('month'), [2, 'sendMediaGroup', B60 + ' + ' + ML]);
  eq(send('period'), [1, 'sendPhoto', B60]);
  ['planfact', 'importFail', 'update', 'm.forecast', 'немає такого'].forEach(id => eq(send(id), [0, '', ''], id));
  // без модуля ліміту графіка «З моїх чи з ліміту» немає: місяць бере наступний зі списку
  c.modSet_(env.ss, 'credit', false);
  eq(send('month'), [2, 'sendMediaGroup', B60 + ' + ' + HOLES6]);
  eq(K(c, 'NT.filter(x => x.pics).map(x => x.id)'), ['morning', 'import', 'period', 'week', 'month']);
  assert.strictEqual(K(c, 'TGP_MAX'), 2);
});

t('вимикач «Графік» на «🔔 Сповіщеннях»: «ні» лише для цього сповіщення, текст іде як раніше; аркуш ще без колонки (до кроку 50): графіки є, ваші «ні» діють', () => {
  const env = setup(), c = env.ctx;
  pic(env, 'morning', 'ні');
  let r = c.sendMorning_(env.ss, true);
  assert.strictEqual(r.ok, true); assert.strictEqual(r.pics, 0); assert.strictEqual(r.picsErr, '');
  eq(env.tg.map(x => x.m), ['sendMessage']); assert.strictEqual(env.calls.png.length, 0, 'графік навіть не малюється');
  assert.strictEqual(last(env), null);
  assert.ok(/✅ надіслано \(вручну\)$/.test(nt(env).getRange(rowOf(env, 'morning'), 6).getValue()));
  assert.strictEqual(c.tgPics_(env.ss, 'import').n, 1, 'інші сповіщення з графіком');
  assert.strictEqual(c.tgPics_(env.ss, 'morning', { force: true }).n, 2, 'force (меню): попри «ні»');
  // стара будова: 7 колонок
  const sh = nt(env);
  sh.getRange('H1:H40').clearContent().clearDataValidations(); sh.maxC = 7;
  sh.getRange(rowOf(env, 'week'), 4).setValue('ні'); K(c, 'NT_CACHE_ = null');
  assert.strictEqual(c.ntOn_('week', env.ss), false, '«Надсилати: ні» читається й зі старого аркуша');
  assert.strictEqual(c.ntOn_('morning', env.ss), true);
  assert.strictEqual(c.ntPicOn_('morning', env.ss), true); assert.strictEqual(c.ntPicOn_('planfact', env.ss), false);
  env.ss.deleteSheet(sh); K(c, 'NT_CACHE_ = null');
  assert.strictEqual(c.ntPicOn_('import', env.ss), true, 'аркуша немає: як і текст, типово так');
});

t('способи зняти картинку по черзі: з даних сервісом Charts → новий графік таблиці → наш графік з «Charts» збільшеним → як є; спосіб запам\'ятовується на день; порожня картинка теж збій', () => {
  const env = setup(), c = env.ctx, bad = {};
  env.opts.chartPng = kind => { if (bad[kind] === 'empty') return 0; if (bad[kind]) throw new Error('не малюється ' + kind); return 2048; };
  const kinds = () => { const k = env.calls.png.map(x => x.kind).join(); env.calls.png.length = 0; return k; };
  const desk = () => env.ss.getSheetByName('Charts').charts.find(x => /^Мої гроші цього місяця/.test(x.opts.title));
  eq(K(c, 'TGP_WAYS'), ['data', 'new', 'mod', 'sheet']);
  // сервіс Charts не намалював: графік таблиці з тих самих діапазонів, не вставлений в аркуш
  bad.data = true;
  let r = c.tgPics_(env.ss, 'import');
  eq([r.n, r.way, r.err], [1, 'new', '']);
  let f = env.tg[0].files.photo;
  eq([f.kind, f.opts.title, f.opts.width, f.opts.height, f.opts.titleTextStyle.fontSize], ['new', PACE, 1000, 600, 24]);
  eq(env.calls.png[0].ranges, desk().ranges, 'ті самі діапазони, що в графіка на «Charts»');
  assert.strictEqual(kinds(), 'new'); assert.strictEqual(env.docProps.getProperty('tgp_way'), 'new|' + today(env));
  // і він не малюється: наш графік з «Charts» з тими самими параметрами (сам графік на аркуші не міняється)
  bad.new = true; env.tg.length = 0;
  r = c.tgPics_(env.ss, 'import');
  eq([r.n, r.way, r.err], [1, 'mod', '']); assert.strictEqual(kinds(), 'mod');
  f = env.tg[0].files.photo;
  eq([f.kind, f.opts.title, f.opts.width, f.opts.height, f.opts.titleTextStyle.fontSize], ['mod', PACE, 1000, 600, 24]);
  eq([desk().opts.width, desk().opts.titleTextStyle.fontSize], [690, 12], 'графік на «Charts» як був');
  assert.strictEqual(env.docProps.getProperty('tgp_way'), 'mod|' + today(env));
  // сьогодні одразу тим, що спрацював; наступного дня знову з найкращого
  bad.data = bad.new = false;
  c.tgPics_(env.ss, 'import'); assert.strictEqual(kinds(), 'mod');
  env.docProps.setProperty('tgp_way', 'mod|2020-01-01');
  c.tgPics_(env.ss, 'import'); assert.strictEqual(kinds(), 'data');
  assert.strictEqual(env.docProps.getProperty('tgp_way'), 'data|' + today(env));
  // перші три не виходять (третій дає порожню картинку): графік з аркуша як є, ширший і з довгою назвою; підпис усе одно короткий
  bad.data = bad.new = true; bad.mod = 'empty'; env.docProps.deleteProperty('tgp_way'); env.tg.length = 0;
  r = c.tgPics_(env.ss, 'import');
  eq([r.n, r.way], [1, 'sheet']);
  eq([env.tg[0].files.photo.kind, env.tg[0].files.photo.opts.width, env.tg[0].q.caption], ['sheet', 690, '📈 ' + PACE]);
  assert.ok(c.tgStatusLines_(env.ss).some(x => /1 шт\. \(з «Charts» як є\)\.$/.test(x)), c.tgStatusLines_(env.ss).join(' | '));
  // графіка на «Charts» немає (видалили): «mod» і «sheet» беруть його з «charts_mob»
  const dash = env.ss.getSheetByName('Charts'); dash.charts = dash.charts.filter(x => !/^Мої гроші цього місяця/.test(x.opts.title));
  bad.mod = false; env.docProps.deleteProperty('tgp_way'); env.tg.length = 0;
  r = c.tgPics_(env.ss, 'import');
  eq([r.n, r.way, env.tg[0].files.photo.opts.width], [1, 'mod', 1000]);
  // щойно зібрана таблиця: на «Даних графіків» ще порожньо (у моку формули не рахуються): сервісу Charts нема з чого малювати, далі за списком
  const env2 = setup(null, true);
  r = env2.ctx.tgPics_(env2.ss, 'import');
  eq([r.n, r.way, r.err], [1, 'new', '']);
  const pr = env2.ctx.dashPng_(env2.ss, 'pace', null, true);
  assert.ok(/у «Дані графіків» для цього графіка ще немає даних/.test(pr.errs.data), JSON.stringify(pr.errs));
});

t('з даних, інші види графіків: площа з лінією межі (у сервісі Charts немає COMBO), смуги за групами, стовпчики по місяцях одним діапазоном; опис графіка на «Charts» не міняється', () => {
  const env = setup(), c = env.ctx, dash = env.ss.getSheetByName('Charts');
  const one = k => { const r = c.dashPng_(env.ss, k); assert.strictEqual(r.way, 'data', k + ': ' + JSON.stringify(r.errs || r.err)); return r.blob.chart.spec; };
  const b60 = one('b60'), on = dash.charts.find(x => /^Залишок на кінець дня/.test(x.opts.title));
  eq([b60.type, b60.table.cols.map(x => x[0]).join(), b60.table.cols.map(x => x[1]).slice(1)], ['AREA', 'STRING,NUMBER,NUMBER,NUMBER', ['Залишок у плюсі', 'Залишок у мінусі (кредит)', 'Межа кредитного ліміту']]);
  eq([b60.opts.series[2].areaOpacity, 'type' in b60.opts.series[2], 'seriesType' in b60.opts, b60.opts.areaOpacity, b60.opts.series[2].lineDashStyle], [0, false, false, 0.3, [12, 8]],
    'лінія межі: без заливки й пунктиром');
  eq([on.opts.series[2].type, on.opts.seriesType, on.opts.series[2].lineDashStyle, on.type], ['line', 'area', [6, 4], 'COMBO'], 'графік на «Charts» лишився COMBO');
  assert.strictEqual(b60.table.rows.length, 58);
  const g = one('groups');
  eq([g.type, g.table.cols[0][0], g.table.rows[0][0], typeof g.table.rows[0][1], g.opts.title], ['BAR', 'STRING', 'Назва 1', 'number', GROUPS]);
  const h6 = one('holes6'), nH = c.chartsHolesN_(env.ss);
  eq([h6.type, h6.table.cols.length, h6.table.rows.length, h6.opts.isStacked, h6.opts.title], ['COLUMN', 1 + Math.max(nH, 1), 4, true, HOLES6]);
  const ml = one('ml');
  eq([ml.type, ml.table.cols.length, ml.opts.isStacked, ml.dims], ['COLUMN', 3, true, [1000, 600]]);
  // графіка немає в цій таблиці (без модуля ліміту): не помилка, а «пропустити»
  c.modSet_(env.ss, 'credit', false);
  eq(c.dashPng_(env.ss, 'ml'), { skip: true });
  assert.strictEqual(one('b60').table.cols.length, 3, 'без ліміту: без лінії межі');
});

t('жоден спосіб не вийшов чи Telegram не прийняв: текст надіслано один раз, день позначено, повтору немає; причина в «Стані» і в самоперевірці наступного ранку', () => {
  const env = setup(), c = env.ctx;
  env.opts.chartPng = () => { throw new Error('сервіс графіків недоступний'); };
  c.mbsMorning();                                                        // за розкладом
  assert.strictEqual(env.tg.filter(x => x.m === 'sendMessage' && /Самоперевірка/.test(x.text)).length, 1, 'ранковий текст пішов один раз');
  assert.strictEqual(env.tg.filter(x => /sendPhoto|sendMediaGroup/.test(x.m)).length, 0);
  assert.strictEqual(env.docProps.getProperty('tg_sent_day'), today(env), 'день позначено надісланим');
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
  env.opts.chartPng = () => { throw new Error('сервіс графіків недоступний'); };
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
  env.docProps.setProperty('tgp_last', JSON.stringify({ t: Date.now(), id: 'import', n: 1, way: 'new', bad: { t: Date.now() - 50 * 3600 * 1000, id: 'morning', err: 'давня помилка' } }));
  assert.strictEqual(c.tgpIssue_(env.docProps, TZ), '');
});

t('альбом не приймається, а по одній так: обидва графіки доходять; запуск уже довгий: цього разу без графіків; задовга адреса запиту не надсилається', () => {
  const env = setup(), c = env.ctx;
  env.tgAnswer = rec => (rec.m === 'sendMediaGroup' ? { code: 400, body: { ok: false, description: 'Bad Request: media not found' } } : null);
  const r = c.tgPics_(env.ss, 'morning');
  eq([r.n, r.err], [2, '']);
  eq(env.tg.map(x => x.m + ':' + (x.q.caption || '')), ['sendMediaGroup:', 'sendPhoto:📈 ' + FC, 'sendPhoto:📈 ' + PACE]);
  env.tgAnswer = null; env.tg.length = 0; env.calls.png.length = 0;
  // запуск триває вже 5 хв (межа Google: 6 хв на запуск): картинки не починаємо
  K(c, 'PERF_ = { kind: "imp", t0: Date.now() - 5 * 60 * 1000, last: Date.now(), st: {}, rj: [], work: false }');
  const late = c.tgPics_(env.ss, 'import');
  K(c, 'PERF_ = null');
  assert.strictEqual(late.n, 0); assert.ok(/запуск уже тривав понад 4 хв/.test(late.err), late.err);
  assert.strictEqual(env.tg.length + env.calls.png.length, 0);
  assert.throws(() => c.tgUpload_(BOT, 'sendPhoto', { chat_id: '77', caption: 'я'.repeat(400) }, {}), /задовгі параметри запиту/);
  assert.strictEqual(env.tg.length, 0);
});

t('меню «🖼 Графіки (перевірка)»: кожен графік окремим фото, у вікні спосіб для кожного; графіка немає у вашій таблиці: так і сказано; бот не підключено: підказка', () => {
  const env = setup(), c = env.ctx, before = chartsOn(env), dlg = () => env.calls.dialogs[env.calls.dialogs.length - 1].html.replace(/<br>/g, '\n');
  env.opts.chartPng = (kind, spec) => { if (kind === 'data' && /60 днів/.test(spec.opts.title)) throw new Error('не малюється'); return 2048; };
  c.telegramPicsNow();
  eq(env.tg.map(x => x.m + ':' + x.q.caption), [FC, PACE, B60, GROUPS, HOLES6, ML].map(x => 'sendPhoto:📈 ' + x));
  let h = dlg();
  assert.ok(h.indexOf('✓ «' + FC + '»: надіслано, спосіб «намальовано з даних під телефон».') >= 0, h);
  assert.ok(h.indexOf('✓ «' + B60 + '»: надіслано, спосіб «зібрано заново під телефон» (не вийшло: намальовано з даних під телефон: не малюється).') >= 0, h);
  assert.ok(h.indexOf('✓ ' + HOLES6 + ': надіслано') >= 0, 'назва, що вже в лапках, без подвійних');
  assert.strictEqual(env.docProps.getProperty('tgp_way'), null, 'перевірка нічого не запам\'ятовує');
  assert.strictEqual(chartsOn(env), before);
  // без модуля ліміту
  c.modSet_(env.ss, 'credit', false); env.tg.length = 0;
  c.telegramPicsNow(); h = dlg();
  assert.ok(h.indexOf('○ «' + ML + '»: у вашій таблиці цього графіка немає') >= 0, h);
  assert.strictEqual(env.tg.length, 5);
  // пункт є в меню
  c.onOpen();
  assert.ok(env.calls.menu.indexOf('telegramPicsNow') >= 0);
  env.userProps.deleteProperty('tg_chat'); env.tg.length = 0;
  c.telegramPicsNow();
  assert.ok(/Telegram не підключено/.test(dlg())); assert.strictEqual(env.tg.length, 0);
});

t('тиждень з меню й імпорт за розкладом: графік після тексту; підсумок іншого місяця з меню: без графіка (графіки показують «зараз»)', () => {
  const env = setup(), c = env.ctx;
  c.weeklyNow();
  eq(env.tg.map(x => x.m), ['sendMessage', 'sendMediaGroup']);
  assert.ok(/Надіслано ✓\. Графіків картинкою: 2\./.test(env.calls.dialogs[env.calls.dialogs.length - 1].html));
  // «📅 Підсумок місяця…» за позаминулий місяць: текст без графіка; за минулий: з графіком
  const prev = c.prevYm_(today(env).slice(0, 7)), older = c.prevYm_(prev);
  env.tg.length = 0; env.opts.promptText = older; c.monthNow();
  eq(env.tg.map(x => x.m), ['sendMessage']);
  env.tg.length = 0; env.opts.promptText = prev; c.monthNow();
  eq(env.tg.map(x => x.m), ['sendMessage', 'sendMediaGroup']);
  eq(titles(env.tg[1]), [B60, ML]);
});

t('крок 50 на старій таблиці: колонка «Графік» з «так», ваші «ні» й умови на місці, клітинки «Графік» відкриті для правки; на новій таблиці крок уже зроблено', () => {
  const env = setup(), c = env.ctx, step = K(c, 'STEPS').find(x => x.v === 50);
  assert.strictEqual(K(c, 'schemaLast_()'), 50); assert.strictEqual(step.done(env.ss), true, 'нова таблиця: колонка вже є');
  const sh = nt(env);
  eq(sh.getRange('H4:H5').getValues().map(x => x[0]), ['Графік', 'так']);
  eq(['morning', 'import', 'period', 'week', 'month', 'planfact', 'update', 'm.soon'].map(id => sh.getRange(rowOf(env, id), 8).getValue()), ['так', 'так', 'так', 'так', 'так', '', '', '']);
  eq(sh.getRange(rowOf(env, 'week'), 8).getDataValidation().spec.list, ['так', 'ні']);
  assert.strictEqual(sh.getRange(rowOf(env, 'planfact'), 8).getDataValidation(), null, 'де графіка немає: нічого вибирати');
  assert.ok(sh.isColumnHiddenByUser(7) && !sh.isColumnHiddenByUser(8), 'службова G схована, «Графік» на виду');
  const note = sh.notes.H4;
  assert.ok(note.indexOf('🌅 Ранковий підсумок: «' + FC + '», «' + PACE + '»') >= 0 && note.indexOf('📅 Місяць: «' + B60 + '», «' + ML + '», ' + HOLES6) >= 0 && /🖼 Графіки \(перевірка\)/.test(note), note);
  // стара таблиця: колонка H порожня (аркуш зазвичай ширший за потрібне) або її немає зовсім (7 колонок); свої «ні» й умова
  sh.getRange('H1:H40').clearContent().clearDataValidations(); delete sh.notes.H4; K(c, 'NT_CACHE_ = null');
  assert.strictEqual(step.done(env.ss), false, 'заголовка «Графік» немає: крок потрібен');
  assert.strictEqual(c.ntPicOn_('morning', env.ss), true, 'до кроку: графіки типово є');
  sh.maxC = 7;
  sh.getRange(rowOf(env, 'week'), 4).setValue('ні'); sh.getRange(rowOf(env, 'morning'), 5).setValue('лише якщо є тривоги');
  sh.getRange(rowOf(env, 'import'), 6).setValue('09.03 18:45 ✅ 18:45');
  env.docProps.setProperty('schema_v', '49'); K(c, 'NT_CACHE_ = null');
  assert.strictEqual(step.done(env.ss), false);
  assert.strictEqual(c.schemaTick_(env.ss), true);
  assert.strictEqual(env.docProps.getProperty('schema_v'), '50'); assert.strictEqual(step.done(env.ss), true);
  const s2 = nt(env);
  eq(s2.getRange('H4:H5').getValues().map(x => x[0]), ['Графік', 'так']);
  eq([s2.getRange(rowOf(env, 'week'), 4).getValue(), s2.getRange(rowOf(env, 'morning'), 5).getValue(), s2.getRange(rowOf(env, 'import'), 6).getValue()],
    ['ні', 'лише якщо є тривоги', '09.03 18:45 ✅ 18:45'], 'ваше лишилось');
  const p = s2.prots.find(x => /Monitoring Budgets/.test(x.getDescription()));
  assert.ok(p && p.unprot.some(a => /^H5:H\d+$/.test(a)) && p.unprot.some(a => /^D5:E\d+$/.test(a)), JSON.stringify(p && p.unprot));
  const rep = JSON.parse(env.docProps.getProperty('schema_last')), lines = rep.steps.find(x => x.v === 50).lines.join(' ');
  assert.ok(/відповідний графік картинкою/.test(lines) && /нова колонка «Графік»/.test(lines) && lines.indexOf('🏦 Після імпорту з банку: «' + PACE + '»') >= 0, lines);
  // ваше «ні» в «Графіку» переживає повторне збирання аркуша
  pic(env, 'import', 'ні'); c.buildNotify_(env.ss);
  assert.strictEqual(s2.getRange(rowOf(env, 'import'), 8).getValue(), 'ні'); assert.strictEqual(c.ntPicOn_('import', env.ss), false);
});

console.log(n + ' tests passed');
