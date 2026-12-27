/** 31_Telegram.gs: Telegram: підключення бота, надсилання, ранковий підсумок текстом (режим «Усе») з тривогами й самоперевіркою. */

/*
 * Бота людина створює сама в @BotFather. Токен бота і номер чату: лише в налаштуваннях скрипта (UserProperties),
 * не в таблиці. Токен ніколи не потрапляє в текст помилки. Що надсилати, вирішує режим на «🔔 Сповіщеннях» (версія 0.6.0, 51_Quiet.gs):
 * «Картинка» і «Тиша» обходяться без цих текстів, «Усе»: ранковий підсумок, після імпорту з банку, тижневий і місячний звіти, збої.
 * Усе приходить без звуку; звук має лише рядок, коли горить (voiceSend_).
 * Окремий бот для кожної таблиці: так повідомлення не переплутаються.
 * Сім'я: додайте бота в сімейну групу Telegram і напишіть у групі /start: підсумок піде в групу.
 * Графіки (версії 0.5.22 і 0.5.23): після тексту сповіщення йде його графік картинкою, окремим тихим повідомленням (tgPics_ у 50_Pics.gs;
 * тут лише надсилання: tgPhotos_). Вимикач на кожне сповіщення: «🔔 Сповіщення», колонка «Графік».
 */

const TG_HOUR = 7;                                                    // типова година ранкового (змінити: «🔔 Сповіщення», B3)
const TG_API = 'https://api.telegram.org/bot';
const TG_MAX = 3900;

function tgCall_(token, method, payload) {
  const hide = s => String(s).split(token).join('•••');
  let res;
  try {
    res = UrlFetchApp.fetch(TG_API + token + '/' + method, { method: 'post', contentType: 'application/json',
      payload: JSON.stringify(payload || {}), muteHttpExceptions: true });
  } catch (e) { throw new Error('немає зв\'язку з Telegram: ' + hide(e && e.message || e)); }
  return tgAnswer_(res, hide);
}

/** Відповідь Telegram: result або помилка (hide прибирає з тексту токен). */
function tgAnswer_(res, hide) {
  let body = null;
  try { body = JSON.parse(res.getContentText()); } catch (e) { /* не JSON */ }
  if (!body || !body.ok) throw new Error('Telegram відповів ' + res.getResponseCode() + (body && body.description ? ': ' + hide(body.description) : ''));
  return body.result;
}

const TG_URL_MAX = 1900;                                             // UrlFetchApp: адреса запиту до 2 КБ
const TG_CAPTION_MAX = 1000;                                         // Telegram: підпис під фото до 1024 знаків
/** Адреса запиту до бота з параметрами в ній (порожні пропускаються). */
function tgUrl_(token, method, params) {
  const q = Object.keys(params || {}).filter(k => params[k] !== '' && params[k] !== null && params[k] !== undefined)
    .map(k => encodeURIComponent(k) + '=' + encodeURIComponent(String(params[k]))).join('&');
  return TG_API + token + '/' + method + (q ? '?' + q : '');
}
/**
 * Файли в Telegram (multipart/form-data): текстові параметри в адресі запиту, у тілі лише файли. Так підпис кирилицею не залежить від того,
 * як UrlFetchApp кодує текстові поля multipart. files: { ім'я поля: Blob }.
 */
function tgUpload_(token, method, params, files) {
  const hide = s => String(s).split(token).join('•••'), url = tgUrl_(token, method, params);
  if (url.length > TG_URL_MAX) throw new Error('задовгі параметри запиту (' + url.length + ' символів)');
  let res;
  try { res = UrlFetchApp.fetch(url, { method: 'post', payload: files, muteHttpExceptions: true }); }
  catch (e) { throw new Error('немає зв\'язку з Telegram: ' + hide(e && e.message || e)); }
  return tgAnswer_(res, hide);
}

/** Бот підключено (токен і чат є). */
function tgConnected_() {
  const up = PropertiesService.getUserProperties();
  return !!(up.getProperty('tg_token') && up.getProperty('tg_chat'));
}
/** Можна надсилати: бот підключено і модуль «📨 Telegram» увімкнено. */
function tgReady_() { return tgConnected_() && modOn_('tg'); }

/** Повідомлення в чат. Без звуку; loud: зі звуком (рядок, коли горить). */
function tgSend_(text, loud) {
  const up = PropertiesService.getUserProperties(), token = up.getProperty('tg_token'), chat = up.getProperty('tg_chat');
  if (!token || !chat) throw new Error('бот не підключено («🚀 Підключення», крок 2)');
  if (!modOn_('tg')) throw new Error('модуль «📨 Telegram» вимкнено (' + MOD_WHERE + ')');
  if (text.length > TG_MAX) text = text.slice(0, TG_MAX - 20).replace(/\n[^\n]*$/, '') + '\n…(скорочено)';
  return tgCall_(token, 'sendMessage', { chat_id: chat, text: text, parse_mode: 'HTML', disable_web_page_preview: true, disable_notification: !loud });
}

/* ---------- картинки (які графіки, вигляд і дані: 50_Pics.gs) ---------- */

/**
 * Картинки в чат без звуку. Одна: sendPhoto з підписом. Кілька: альбомом (sendMediaGroup, підписи всіх рядками під першою); альбом не вийшов:
 * по одній. pics: [{ blob, title, cap (підпис з цифрами), icon }]. Підпис з цифрами не вміщається в адресу запиту: лишаються назви.
 * → скільки надіслано; жодної: помилка.
 */
function tgPhotos_(pics) {
  const up = PropertiesService.getUserProperties(), token = up.getProperty('tg_token'), chat = up.getProperty('tg_chat');
  if (!token || !chat) throw new Error('бот не підключено («🚀 Підключення», крок 2)');
  if (!modOn_('tg')) throw new Error('модуль «📨 Telegram» вимкнено (' + MOD_WHERE + ')');
  const base = { chat_id: chat, disable_notification: 'true' };
  const text = (p, full) => (p.icon || '📈') + ' ' + (full && p.cap ? p.cap : p.title);
  const photo = (p, full) => Object.assign({ caption: text(p, full) }, base);
  const album = full => Object.assign({ media: JSON.stringify(pics.map((p, i) => {
    const m = { type: 'photo', media: 'attach://p' + i };
    if (!i) m.caption = pics.map(x => text(x, full)).join('\n');
    return m;
  })) }, base);
  const fits = (method, params) => tgUrl_(token, method, params).length <= TG_URL_MAX;
  const full = pics.every(p => fits('sendPhoto', photo(p, true))) && (pics.length === 1 || fits('sendMediaGroup', album(true))) &&
    pics.map(p => text(p, true)).join('\n').length <= TG_CAPTION_MAX;
  const one = p => tgUpload_(token, 'sendPhoto', photo(p, full), { photo: p.blob });
  if (pics.length === 1) { one(pics[0]); return 1; }
  try {
    const files = {};
    pics.forEach((p, i) => { files['p' + i] = p.blob; });
    tgUpload_(token, 'sendMediaGroup', album(full), files);
    return pics.length;
  } catch (e) {
    let n = 0, last = e;
    pics.forEach(p => { try { one(p); n++; } catch (x) { last = x; } });
    if (!n) throw last;
    return n;
  }
}

/* ---------- меню ---------- */

/** Перший раз: токен від @BotFather; далі: /start у боті, і скрипт запам'ятає чат. */
function connectTelegram() {
  if (!menuOk_('📨 Telegram')) return;
  const ui = SpreadsheetApp.getUi(), up = PropertiesService.getUserProperties();
  let token = up.getProperty('tg_token');
  if (token) {
    const a = ui.alert('📨 Telegram', 'Бот @' + (up.getProperty('tg_bot') || '?') + ' уже збережено. Ввести НОВИЙ токен?\n«Ні»: лише знайти ваш чат (після /start у боті).',
      ui.ButtonSet.YES_NO_CANCEL);
    if (a === ui.Button.CANCEL || a === ui.Button.CLOSE) return;
    if (a === ui.Button.YES) token = null;
  }
  if (!token) {
    const r = ui.prompt('📨 Підключити Telegram-бота', 'Вставте токен бота від @BotFather (вигляд: 123456789:AAE…).\n' +
      'Він збережеться лише в налаштуваннях скрипта, не в таблиці. Нікому його не пересилайте.', ui.ButtonSet.OK_CANCEL);
    if (r.getSelectedButton() !== ui.Button.OK) return;
    const t = String(r.getResponseText() || '').trim();
    if (!/^\d{5,15}:[A-Za-z0-9_-]{30,}$/.test(t)) { show_('📨 Telegram', ['Це не схоже на токен бота. Скопіюйте його з @BotFather повністю.']); return; }
    let me;
    try { me = tgCall_(t, 'getMe'); } catch (e) { show_('📨 Telegram', ['⚠️ Токен не підійшов: ' + esc_(e.message)]); return; }
    up.setProperties({ tg_token: t, tg_bot: String(me.username || '') });
    up.deleteProperty('tg_chat');
    token = t;
  }
  const bot = up.getProperty('tg_bot') || '';
  let upd = [];
  try { upd = tgCall_(token, 'getUpdates', { limit: 100, allowed_updates: ['message'] }) || []; } catch (e) { show_('📨 Telegram', ['⚠️ ' + esc_(e.message)]); return; }
  const starts = upd.map(u => u.message).filter(m => m && m.chat && ['private', 'group', 'supergroup'].indexOf(m.chat.type) >= 0 &&
    /^\/start(@\w+)?\b/.test(String(m.text || '')));
  if (!starts.length) {
    show_('📨 Telegram: крок 2', ['Токен збережено ✓ (бот @' + esc_(bot) + ').',
      'Тепер у Telegram знайдіть @' + esc_(bot) + ', натисніть <b>Start</b> (або напишіть /start) і знову запустіть цей пункт меню: токен вводити вже не треба.',
      'Для сімейної групи: додайте бота в групу і напишіть там /start@' + esc_(bot) + '.']);
    return;
  }
  const m = starts[starts.length - 1];
  up.setProperty('tg_chat', String(m.chat.id));
  modSet_(SpreadsheetApp.getActive(), 'tg', true);                 // підключили: модуль увімкнено
  ensureMorningTrigger_();
  try { tgSend_(tgHello_(SpreadsheetApp.getActive()), true); }
  catch (e) { show_('📨 Telegram', ['⚠️ Чат знайдено, але надіслати не вдалося: ' + esc_(e.message)]); return; }
  show_('📨 Telegram підключено', [m.chat.type === 'private' ? 'Чат: особисті повідомлення.' : 'Чат: група «' + esc_(m.chat.title || '') + '».',
    'У Telegram уже має бути повідомлення «підключено».',
    'Далі: ' + ntModeText_(SpreadsheetApp.getActive()) + '. Змінити: «' + NOTIFY_SHEET + '», угорі. Подивитись зараз: «🧰 Ще → 📨 Telegram зараз → 🌅 Як уранці».']);
}
/** Перше повідомлення бота. */
function tgHello_(ss) { return '✅ <b>' + APP_NAME + '</b> підключено. Далі: ' + ntModeText_(ss) + '. Змінити: аркуш «' + NOTIFY_SHEET + '».'; }

function disconnectTelegram() {
  if (!menuOk_('📨 Telegram')) return;
  ['tg_token', 'tg_chat', 'tg_bot'].forEach(k => PropertiesService.getUserProperties().deleteProperty(k));
  removeTriggers_(TRG.morning); removeTriggers_(TRG.morningRetry);
  show_('📨 Telegram вимкнено', ['Токен і чат стерто, повідомлення вимкнено. Самого бота можна видалити в @BotFather (/deletebot).']);
}

/** Щоденний розклад на годину з «🔔 Сповіщень» (Google запускає ± 15 хв). */
function ensureMorningTrigger_() {
  const ss = SpreadsheetApp.getActive(), hour = ntSet_(ss).hour;
  removeTriggers_(TRG.morning);
  ScriptApp.newTrigger(TRG.morning).timeBased().atHour(hour).nearMinute(0).everyDays(1).inTimezone(ss.getSpreadsheetTimeZone()).create();
  PropertiesService.getDocumentProperties().setProperty('tg_hour', String(hour));
}

function telegramTestNow() {
  if (!menuOk_('📄 Підсумок текстом')) return;
  const r = sendMorning_(SpreadsheetApp.getActive(), true);
  show_('📄 Підсумок текстом', r.ok ? ['Надіслано ✓, гляньте Telegram.', 'Тривог: ' + r.alerts + ', зауважень самоперевірки: ' + r.issues + '.',
    r.pics ? 'Графіків картинкою: ' + r.pics + '.' : r.picsErr ? '⚠️ Графік картинкою не вийшов: ' + esc_(r.picsErr) : '']
    : ['⚠️ Не надіслано: ' + esc_(r.error)]);
}

/* ---------- за розкладом ---------- */

function mbsMorning() {
  if (!quietOk_() || !modOn_('tg')) return;
  const ss = SpreadsheetApp.getActive(), dp = PropertiesService.getDocumentProperties(), today = todayKey_(ss);
  if (dp.getProperty('tg_sent_day') === today) return;
  const r = sendMorning_(ss, false);
  if (r.ok) return;
  if (dp.getProperty('tg_retry_day') !== today) {
    dp.setProperty('tg_retry_day', today);
    removeTriggers_(TRG.morningRetry);
    ScriptApp.newTrigger(TRG.morningRetry).timeBased().after(20 * 60 * 1000).create();
  }
}

function mbsMorningRetry() {
  removeTriggers_(TRG.morningRetry);
  if (!quietOk_()) return;
  const ss = SpreadsheetApp.getActive();
  if (PropertiesService.getDocumentProperties().getProperty('tg_sent_day') === todayKey_(ss)) return;
  const r = sendMorning_(ss, false);
  if (!r.ok) throw new Error('Підсумок у Telegram не надіслано: ' + r.error);
}

/** test: повний підсумок текстом з меню (у будь-якому режимі). За розкладом: як каже режим на «🔔 Сповіщеннях». */
function sendMorning_(ss, test) { return perfRun_('morning', () => sendMorningDo_(ss, test)); }   // версія 0.5.22: секундомір запуску

function sendMorningDo_(ss, test) {
  const dp = PropertiesService.getDocumentProperties(), tz = ss.getSpreadsheetTimeZone(), bank = ss.getSheetByName(BANK_SHEET);
  const stamp = () => Utilities.formatDate(new Date(), tz, 'dd.MM HH:mm');
  const status = t => { try { if (bank) bank.getRange('B3').setValue(t); } catch (e) { /* ignore */ } };
  let rep;
  if (!test && ntSet_(ss).mode !== NT_MODE.all) {                       // версія 0.6.0: «Картинка» і «Тиша» без тексту
    let q;
    try { status('готую… ' + stamp()); SpreadsheetApp.flush(); q = sendQuiet_(ss, false); }
    catch (e) { const msg = String(e && e.message || e); status('⚠️ не надіслано ' + stamp() + ': ' + msg); return { ok: false, error: msg }; }
    status((q.skipped ? '⏭ не надсилав ' + stamp() + ': ' + q.skipped : '✅ надіслано ' + stamp() + ' (графік)') + (q.voice ? ' · зі звуком: горить' : ''));
    try { extraReports_(ss); } catch (e) { /* тиждень / місяць: наступного ранку */ }
    perfLap_('extra');
    return { ok: true, skipped: q.skipped, alerts: 0, issues: 0, text: q.voice || q.text || '', pics: q.pics, picsErr: q.picsErr, mode: q.mode };
  }
  try {
    status('готую підсумок… ' + stamp());
    SpreadsheetApp.flush();
    rep = buildMorning_(ss, { test: test });
    perfLap_('build');
    const why = test ? '' : ntSkip_(ss, 'morning', { alerts: rep.alerts.length, yOps: rep.yOps });   // «🔔 Сповіщення»: вимкнено чи умова
    if (why) {
      status('⏭ не надсилав ' + stamp() + ': ' + why);
      ntMark_(ss, 'morning', '⏭ ' + why);
      dp.setProperty('tg_sent_day', rep.today);
      try { extraReports_(ss); } catch (e) { /* тиждень / місяць: наступного ранку */ }
      return { ok: true, skipped: why, alerts: rep.alerts.length, issues: rep.issues.length, text: rep.text };
    }
    if (!test) voiceSend_(ss, { rows: rep.rows, D: mainByLabel_(ss), today: rep.today });   // рядок, коли горить: зі звуком, перед тихим текстом
    tgSend_(rep.text);
    ntMark_(ss, 'morning', '✅ надіслано' + (test ? ' (вручну)' : ''));
    perfLap_('tg');
  } catch (e) {
    const msg = String(e && e.message || e);
    status('⚠️ не надіслано ' + stamp() + ': ' + msg);
    return { ok: false, error: msg };
  }
  status('✅ надіслано ' + stamp() + (test ? ' (вручну)' : ''));
  if (!test) { dp.setProperty('tg_sent_day', rep.today); dp.setProperty('tg_prev_day', rep.today); }
  const pics = tgPics_(ss, 'morning', { mark: '✅ надіслано' + (test ? ' (вручну)' : ''), rows: rep.rows });   // графіки: після позначки «сьогодні надіслано», щоб збій картинки не дав повтору тексту
  if (!test && pics.n) { try { goalTold_(); } catch (e) { /* завтра порівняємо з учорашнім днем */ } }   // версія 1.0.1
  if (!test) {
    try { extraReports_(ss); } catch (e) { /* тиждень / місяць: наступного ранку */ }
    perfLap_('extra');
  }
  return { ok: true, alerts: rep.alerts.length, issues: rep.issues.length, text: rep.text, pics: pics.n, picsErr: pics.err };
}

/* ---------- зміст ---------- */

function mList_(arr, max) { return arr.slice(0, max).join('; ') + (arr.length > max ? '; … ще ' + (arr.length - max) : ''); }
/** План у ранковому: дата, назва плану (регулярний: з «Регулярних», версія 0.5.21; інакше категорія), сума. */
function mLabel_(o) { return dd_(o.key) + ' ' + esc_(planName_(o)) + ' ' + money0_(o.b); }

/**
 * { text, alerts[], issues[], today }: усе, що піде в ранкове повідомлення. Блоки по черзі дописують
 * рядки підсумку (m.lines), тривоги (m.alerts) і зауваження самоперевірки (m.issues).
 */
function buildMorning_(ss, opts) {
  opts = opts || {};
  const tz = ss.getSpreadsheetTimeZone(), today = opts.today || todayKey_(ss);
  const D = mainByLabel_(ss);
  const m = { ss: ss, tz: tz, opts: opts, today: today, yday: addDays_(today, -1), D: D, rows: readJournal_(ss).filter(o => !o.blank && o.key),
    dp: PropertiesService.getDocumentProperties(), up: PropertiesService.getUserProperties(), lines: [], alerts: [], issues: [], okJobs: [], checkLine: '' };
  m.need = lbl => { const v = D(lbl); if (v === null) m.issues.push('на «' + MAIN_SHEET + '» немає значення «' + lbl + '»'); return v; };
  try { m.flex = planFlexFn_(regList_(ss), regDict_(ss).dict); } catch (e) { m.flex = null; }        // що можна переносити (версія 35)
  MORNING_BLOCKS.forEach(b => { if (!b[0] || ntOn_(b[0], ss)) b[1](m); });      // вимкнений блок на «🔔 Сповіщення»: його немає в підсумку
  const yOps = m.rows.filter(o => o.key === m.yday && !isPlan_(o.e) && !isDone_(o.e) && Number(o.m) !== 1).length;
  return { text: morningText_(m), alerts: m.alerts, issues: m.issues, today: today, yOps: yOps, rows: m.rows };
}

/** Блоки ранкового підсумку: [id рядка на «🔔 Сповіщення» (порожньо: завжди), функція]. Самоперевірка рахується завжди, показ: morningText_. */
const MORNING_BLOCKS = [['', morningSummary_], ['m.family', morningFamily_], ['m.mine', morningMineAlerts_], ['m.limitIn', morningLimitIn_], ['m.grace', morningGrace_], ['m.soon', morningSoon_],
  ['m.budgets', morningBudgets_], ['m.due', morningDue_], ['m.bank', morningBank_], ['m.income', morningIncome_], ['m.forecast', morningForecast_],
  ['m.debts', m => regDebtsMorning_(m)], ['', m => regArchiveMorning_(m)], ['m.fop', m => fopMorning_(m)], ['', morningSelfCheck_], ['m.version', m => morningVersion_(m)]];

/** Сім'я: учора по учасниках (витрати, факти). */
function morningFamily_(m) {
  if (!familyMode_(m.ss)) return;
  const by = {};
  m.rows.filter(o => o.key === m.yday && Number(o.m) === 0 && o.i === T_SPEND && o.kind !== K_FOP).forEach(o => { const k = o.g || WHO_SHARED; by[k] = (by[k] || 0) + (Number(o.o) || 0); });
  const parts = Object.keys(by).filter(k => by[k] > 0.005).map(k => esc_(k) + ' ' + money0_(by[k]));
  if (parts.length) m.lines.push('👥 Вчора: ' + parts.join(' · '));
}

function morningSummary_(m) {
  const D = m.D, y = m.rows.filter(o => o.key === m.yday);
  const spent = y.filter(o => Number(o.m) === 0 && o.i === T_SPEND && o.kind !== K_FOP).reduce((s, o) => s + (Number(o.o) || 0), 0);
  const fromLimit = y.reduce((s, o) => s + (Number(o.m) === 0 || o.e === STATUS_DRAFT ? Number(o.w) || 0 : 0), 0);   // версія 0.6.0 (B-51): і чернетки, гроші вже пішли
  const yDrafts = y.filter(o => o.e === STATUS_DRAFT && Number(o.bank[2]) < 0 && (o.i === T_SPEND || o.i === ''));
  const yDraftSum = -yDrafts.reduce((s, o) => s + Number(o.bank[2]), 0);
  m.lastOk = m.dp.getProperty('bank_last_ok') || '';
  m.stale = !!m.up.getProperty('mono_token') && hasTrigger_(TRG.imp) && (!m.lastOk ||
    new Date(m.lastOk).getTime() < Utilities.parseDate(m.yday + ' 21:00:00', m.tz, 'yyyy-MM-dd HH:mm:ss').getTime());
  const own = m.need('Доступно моїх сьогодні'), perDay = D('Можна на день');                       // версія 0.5.21: «можна на день» уже з планами періоду
  const daysLeft = D(MAIN_PER.days) !== null ? D(MAIN_PER.days) : D('Днів до кінця місяця'), pEnd = D(MAIN_PER.end) !== null ? dateKey_(D(MAIN_PER.end), m.tz) : '';
  const fEnd = D(MAIN_PER.fEnd) !== null ? dateKey_(D(MAIN_PER.fEnd), m.tz) : '', fTot = D(MAIN_PER.fTot), fDay = D(MAIN_PER.fDay);
  m.credit = modOn_('credit');
  m.own = own; m.limit = m.credit ? D('Кредитний ліміт') : 0; m.margin = Number(D('Межа «близько до ліміту»') || 0);
  const drafts = draftsFrom_(m.ss, m.rows);
  m.staleDrafts = drafts.filter(o => o.key < addDays_(m.today, -2) && o.key >= addDays_(m.today, -7));
  m.old = drafts.filter(o => o.key < addDays_(m.today, -7));
  const num = x => (x === null ? 'немає даних' : money0_(x));
  const wd = WEEKDAYS[dowOf_(m.today)];
  const asNow = D('Як зараз: на картці на кінець місяця'), pace = D('Витрачаєте ≈ на день');
  m.lines.push((m.opts.test ? '🧪 <i>Тест (надіслано вручну)</i>\n' : '') + '🌅 <b>Підсумок · ' + wd + ' ' + dd_(m.today) + '</b>',
    'Вчора витрачено: <b>' + money0_(spent + yDraftSum) + '</b>' + (yDrafts.length ? ' (з них у чернетках ' + yDrafts.length + ' на ' + money0_(yDraftSum) + ', підтвердіть)' : '') +
      (fromLimit > 0.005 ? ', з ліміту ' + money0_(fromLimit) : '') + (m.stale ? ', ⚠️ <b>неповні дані</b> (див. тривоги)' : ''),
    '💚 Доступно «моїх»: <b>' + num(own) + '</b>' + (perDay !== null && Number(own) > 0 ? (Number(perDay) >= 0.5 ? ' · ≈ <b>' + money0_(perDay) + '</b> на день з планами' :
      ' · з планами вільних на день немає') + (daysLeft ? ' (' + daysLeft + ' дн.' + (/^\d{4}-/.test(pEnd) ? ' до ' + dd_(pEnd) : '') + ')' : '') : ''),
    '📅 На картці на кінець місяця за планом: <b>' + num(D('Прогноз на кінець місяця (за планом)')) + '</b>',
    fTot !== null && /^\d{4}-/.test(fEnd) ? '🗓 Період «моїх» до ' + dd_(fEnd) + ' (до зарплати): на кінець за планом <b>' + money0_(fTot) + '</b>' +
      (fDay !== null && Number(fDay) > 0 && fEnd !== pEnd ? ' · ≈ ' + money0_(fDay) + ' на день' : '') : '',   // той самий період: «на день» уже вище
    asNow !== null && pace !== null ? '🧭 Якщо тратити як зараз (≈ ' + money0_(pace) + ' на день): на кінець місяця ' + money0_(asNow) : '',
    D('Прогноз на кінець наступного місяця (за планом)') !== null ? '📆 Кінець наступного місяця за планом: ' + money0_(D('Прогноз на кінець наступного місяця (за планом)')) : '',
    m.limit ? '💳 Борг за лімітом: <b>' + num(D('Борг за лімітом зараз')) + '</b> (ліміт ' + money0_(m.limit) + ')' : '💳 На картці: <b>' + num(D('На картці зараз')) + '</b>',
    '🏦 Чернетки чекають підтвердження: <b>' + drafts.length + '</b>' + (m.old.length ? ' (з них старших за тиждень ' + m.old.length + ')' : ''));
}

/** Чернетки від старту обліку («Налаштування», B4), версія 0.5.21: давніші не рахуються ні в шапці, ні в Telegram. */
function draftsFrom_(ss, rows) {
  const start = startKey_(ss);
  return rows.filter(o => o.e === STATUS_DRAFT && (!/^\d{4}-\d\d-\d\d$/.test(start) || o.key >= start));
}

function morningMineAlerts_(m) {
  if (m.own !== null && Number(m.own) < 0) m.alerts.push('▲▲ <b>«Мої» закінчились</b>: мінус ' + money0_(-m.own) + (m.credit ? ': далі витрати йдуть з ліміту до наступної зарплати.' :
    ': витрачено більше, ніж надійшло з останньої зарплати.'));
  if (!m.credit) return;
  const ym = m.today.slice(0, 7), noReason = m.rows.filter(o => Number(o.m) === 0 && Number(o.w) > 0.005 && !o.h && o.key.slice(0, 7) === ym);   // версія 0.5.21: факти цього місяця
  if (noReason.length) m.alerts.push('❓ <b>З ліміту без причини: ' + noReason.length + '</b>: ' +
    mList_(noReason.map(o => dd_(o.key) + ' ' + esc_(o.c) + ' ' + money0_(o.w)), 5) + '. Вкажіть причину в колонці H.');
}

/** Коли за планом «мої» підуть у мінус (версія 34; окремий рядок на «🔔 Сповіщення»), і що перенести на наступну зарплату. */
function morningLimitIn_(m) {
  const a = planLimitAlert_(m.rows, m.today, m.credit, m.flex, m.tz, m.own !== null && Number(m.own) < 0);
  if (a) m.alerts.push(a);
}

function morningSoon_(m) {
  const soon = m.rows.filter(o => (isPlan_(o.e) || Number(o.m) === 1) && o.e !== STATUS_WAIT && !isBudPlan_(o) && (o.key === m.today || o.key === addDays_(m.today, 1)));
  if (soon.length) m.lines.push('🗓 Сьогодні/завтра за планом: ' + mList_(soon.map(mLabel_), 6));
  const wait = m.rows.filter(o => o.e === STATUS_WAIT && o.key && o.key <= addDays_(m.today, 7));    // версія 0.9.0: ще не прийшли, у прогнозі їх немає
  if (wait.length) m.lines.push('⏳ Чекаємо (у прогноз не йде): ' + mList_(wait.map(mLabel_), 4));
}

function morningBudgets_(m) {
  const bud = budgetLines_(m.ss, m.rows, null);
  bud.filter(x => x.over).forEach(x => m.alerts.push('💰 <b>Бюджет перевищено</b>: ' + x.text.replace(/^💰 /, '') + '.'));
  bud.filter(x => x.fast && !x.over).forEach(x => m.alerts.push('💰 <b>Швидше норми</b>: ' + x.text.replace(/^💰 /, '') + '.'));
}

function morningDue_(m) {
  const due = m.rows.filter(o => isPlan_(o.e) && o.e !== STATUS_WAIT && !isBudPlan_(o) && o.key < m.today);
  // версія 0.5.28 (B-38): такі плани рахуються сьогоднішнім днем (у «моїх» періоду й у прогнозі), доки ви не вирішите
  if (due.length) m.alerts.push('⏰ <b>Плани з минулою датою: ' + due.length + '</b> на ' + money0_(due.reduce((s, o) => s + (Number(o.b) || 0), 0)) + ' (рахуються сьогоднішнім днем): ' +
    mList_(due.map(mLabel_), 5) + '. Сплатили: «' + STATUS_DONE + '»; ще ні: змініть дату; не треба: видаліть рядок.');
}

function morningBank_(m) {
  if (m.stale) m.alerts.push('🏦 <b>Імпорт з банку не відпрацював</b>, останній вдалий ' +
    (m.lastOk ? Utilities.formatDate(new Date(m.lastOk), m.tz, 'dd.MM HH:mm') : 'ніколи') + ': цифри за вчора й «мої» можуть бути неповні. «🏦 Імпорт з банку зараз»; причина: «🩺 Стан таблиці».');
  if (m.staleDrafts.length) m.alerts.push('🏦 <b>Чернетки з банку старші за 2 дні: ' + m.staleDrafts.length + '</b> (найстаріша ' +
    dd_(m.staleDrafts.map(o => o.key).sort()[0]) + '): підтвердіть («✅ факт») або видаліть.');
  m.bankBlock = true;                                          // про чернетки старші за 2 дні пише цей блок: самоперевірка рядок «Перевірки» не повторює (0.5.21)
  const transfers = m.rows.filter(o => o.c === CAT_TRANSFER && o.e !== STATUS_DRAFT), noCat = m.rows.filter(o => o.c === '' && o.e !== STATUS_DRAFT);
  if (transfers.length || noCat.length) m.alerts.push('↔ <b>Червоні рядки</b>' + (transfers.length ? ': переказ (уточніть): ' + transfers.length : '') +
    (noCat.length ? (transfers.length ? '; ' : ': ') + 'без категорії: ' + noCat.length : '') + '. Поки червоні, не в статистиці.');
}

/** Грейс Mono: скільки внести до строку; тривога за 5 днів і ближче. */
function morningGrace_(m) {
  if (!m.credit || !m.limit) return;
  const due = Number(m.D('Грейс: внести до строку') || 0), dl = m.D('Грейс: строк');
  if (!(due > 0.5) || dl === null) return;
  const key = dateKey_(dl, m.tz), left = dayDiff_(key, m.today), fee = Number(m.D('Грейс: комісія, якщо все переказами') || 0);
  const est = Number(m.D('Грейс: переказами (оцінка)') || 0), feeEst = Number(m.D('Грейс: комісія (оцінка)') || 0);
  const line = '💳 Грейс до ' + dd_(key) + ': внести <b>' + money0_(due) + '</b>' + (est > 0.5 ? '; переказами ≈ ' + money0_(est) + ' (комісія ≈ ' + money0_(feeEst) + ')' :
    ' (планові надходження покривають)') + (fee > 0.5 ? '; якщо все переказами: комісія ' + money0_(fee) : '');
  if (left >= 0 && left <= 5) m.alerts.push('⏳ <b>Грейс закінчується</b> через ' + left + ' дн.: ' + line.replace(/^💳 /, ''));
  else m.lines.push(line);
}

/** Прийшли «мої» надходження (зарплата, дохід ФОП): нагадати відкласти на погашення ліміту до орієнтира. */
function morningIncome_(m) {
  if (!m.credit) return;
  const goal = Number(m.D('Орієнтир погашення на місяць') || 0), saved = Number(m.D('Відкладено на погашення (бюджетний місяць)') || 0);
  if (!(goal > 0) || saved >= goal) return;
  const prev = m.dp.getProperty('tg_prev_day'), from = prev && prev < m.today && prev >= addDays_(m.today, -7) ? prev : m.yday;
  const inc = m.rows.filter(o => o.key >= from && o.key < m.today && o.r === MINE_IN && !isPlan_(o.e) && !isDone_(o.e) && Number(o.b) >= 1000);
  if (!inc.length) return;
  m.alerts.push('💰 <b>Прийшли надходження</b> ' + money0_(inc.reduce((s, o) => s + Number(o.b), 0)) + ' → відкладіть <b>' + money0_(goal - saved) +
    '</b> на погашення ліміту (цього місяця вже ' + money0_(saved) + ' з ' + money0_(goal) + ').');
}

/*
 * Прогноз (версія 0.5.21): найнижча точка «як зараз» буває аж за місяць, а платежі не пройдуть уже за тиждень. Тож у тривогах:
 *   ⛔ розрив за планом, як у шапці журналу (K2): з якого по який день бракує навіть з лімітом, скільки, що закриє («Головне»);
 *   📉 «як зараз» (план мінус звичний темп, «Дні»): перший день за лімітом (чи нижче межі B8), до якого дня й скільки бракує, найглибша точка окремо;
 *   💡 що перенести: для першого розриву (за планом, а немає: «як зараз»), на після найближчого надходження.
 */
function morningForecast_(m) {
  const lim = !!m.limit, days = daysNow_(m.ss, m.tz).map(x => (lim ? x : { key: x.key, now: x.now, lim: 0 }));   // модуль ліміту вимкнено: картка без ліміту, як і раніше
  const gap = planGap_(m.D, m.tz), now = nowGap_(days, m.today, m.margin);
  if (gap) m.alerts.push('⛔ <b>Розрив за планом</b> ' + dd_(gap.from) + (gap.to > gap.from ? '–' + dd_(gap.to) : '') + ': ' + (lim ? 'бракує навіть з лімітом до ' : 'на картці бракує до ') +
    '<b>' + money0_(gap.need) + '</b>' + (gap.close ? ' · закриє надходження ' + dd_(gap.close) : '') + '.');
  if (now && now.over) m.alerts.push('📉 <b>Якщо тратити як зараз</b>: ' + (lim ? 'за лімітом' : 'картка в мінусі') + ' з <b>' + dd_(now.from) + '</b>' +
    (now.to > now.from ? ' до ' + dd_(now.to) : '') + ' (бракує до ' + money0_(-now.low) + ')' +
    (now.minKey > now.to && now.min < now.low - 0.5 ? '; найглибше ' + dd_(now.minKey) + ': ' + money0_(-now.min) : '') + '.');
  else if (now) m.alerts.push('📉 <b>Якщо тратити як зараз</b>: з <b>' + dd_(now.from) + '</b> на картці' + (lim ? ' з лімітом' : '') + ' лишиться менше межі ' +
    money0_(m.margin) + ' (найменше ' + dd_(now.lowKey) + ': ' + money0_(now.low) + ').');
  const first = gap ? { key: gap.to, need: gap.need } : now ? { key: now.lowKey, need: now.over ? -now.low : m.margin - now.low } : null;
  if (first) m.alerts.push(gapTip_(gapMoves_(m.rows, m.today, first.key, first.need, m.flex), first.need, modOn_('advisor')));
}

/** Розрив за планом з «Головного» (як шапка журналу, K2). D: mainByLabel_. → null або { from, to, need, close } ('рррр-мм-дд'; close: '' якщо невідомо) */
function planGap_(D, tz) {
  const P = MAIN_PER, key = l => { const v = D(l); return v === null ? '' : dateKey_(v, tz); }, ok = k => /^\d{4}-\d\d-\d\d$/.test(k);
  const from = key(P.gapFrom), to = key(P.gapTo), close = key(P.gapClose), need = Number(D(P.gapMax) || 0);
  if (!ok(from) || !(need > 0.5)) return null;
  return { from: from, to: ok(to) && to > from ? to : from, need: need, close: ok(close) ? close : '' };
}

/** «Дні» значеннями: [{ key, lim (G), now (M «як зараз») }] для днів з датою й числом. */
function daysNow_(ss, tz) {
  const sh = ss.getSheetByName(DAYS_SHEET);
  if (!sh) return [];
  return sh.getRange(DAYS_FIRST, 1, DAYS_ROWS, 13).getValues().map(r => ({ key: r[0] === '' || r[0] === null ? '' : dateKey_(r[0], tz), lim: Number(r[6]) || 0,
    now: typeof r[12] === 'number' ? r[12] : NaN })).filter(x => /^\d{4}-\d\d-\d\d$/.test(x.key) && isFinite(x.now));
}

/**
 * Чиста функція (версія 0.5.21): перший відрізок «як зараз» з сьогодні, коли картки з лімітом (now + lim) бракує: за лімітом (менше нуля),
 * а такого немає, то менше межі margin. days: [{ key, now, lim }] (daysNow_). → null або { from, to, low, lowKey, over, min, minKey }:
 * from…to: відрізок, low і lowKey: найменше в ньому, min і minKey: найменше в усьому вікні.
 */
function nowGap_(days, today, margin) {
  const d = (days || []).filter(x => x.key >= today && isFinite(x.now)).map(x => ({ key: x.key, v: Number(x.now) + (Number(x.lim) || 0) }));
  let i = d.findIndex(x => x.v < 0);
  const over = i >= 0, edge = over ? 0 : Number(margin) || 0;
  if (!over) i = d.findIndex(x => x.v < edge);
  if (i < 0) return null;
  let to = i, low = d[i];
  while (to + 1 < d.length && d[to + 1].v < edge) { to++; if (d[to].v < low.v) low = d[to]; }
  const min = d.reduce((a, x) => (x.v < a.v ? x : a), d[0]);
  return { from: d[i].key, to: d[to].key, low: low.v, lowKey: low.key, over: over, min: min.v, minKey: min.key };
}

/**
 * Чиста функція (версія 0.5.13): що перенести, щоб не піти в касовий розрив до дати lowKey. Найбільші плани витрат з сьогодні
 * до lowKey (без боргів і розстрочок, податків, надходжень і відкладень), поки не набереться need; next: перше надходження після lowKey.
 * flex (версія 35, необов'язково): замість цього лише плани, які можна переносити (позначка «↔ Можна переносити» на «Регулярних»; борг людині теж).
 */
function gapMoves_(rows, today, lowKey, need, flex) {
  const plans = rows.filter(o => Number(o.m) === 1 && !!o.key), by = (a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);   // версія 0.5.28: і плани з минулою датою (вони «сьогодні»)
  const next = plans.filter(o => o.key > lowKey && o.r === MINE_IN && Number(o.b) > 0).sort(by)[0] || null;
  const cands = plans.filter(o => o.key <= lowKey && Number(o.ai) < 0 && o.r !== MINE_SET_ASIDE &&
    (flex ? flex(o) : [T_DEBT, T_TAX].indexOf(o.i) < 0 && TYPES_IN.indexOf(o.i) < 0)).sort((a, b) => Number(b.b) - Number(a.b) || by(a, b));
  const moves = [];
  let sum = 0;
  for (const o of cands) { if (sum >= need) break; moves.push(o); sum += Number(o.b) || 0; }
  return { moves: moves, sum: sum, next: next };
}

/** Назва плану: регулярний (і борг до версії 30): його назва з «Регулярних», інакше категорія. */
function planName_(o) {
  const d = String(o.d || ''), tag = [REG_TAG, DEBT_TAG].find(x => d.indexOf(x) === 0), n = tag ? d.slice(tag.length).split(':')[0].trim() : '';
  return n || o.c || 'без категорії';
}

/** Підказка до прогнозу: що перенести (і куди), або чому нічого. */
function gapTip_(g, need, advisor) {
  const ai = advisor ? ' Детальніше: радник Gemini, запитайте «Як не піти в касовий розрив?».' : '';
  if (!g.moves.length) return '💡 Переносити нічого: до цієї дати лише борги, розстрочки, податки й плани з твердою датою (дозволити: «' + PAY_SHEET + '», «' + PAY_CH + '», «' + PAY_DO.flex +
    '»). Зменшіть бюджети категорій або домовтеся про інший день платежу.' + ai;
  return '💡 <b>Щоб не піти в розрив</b>, перенесіть ' + (g.next ? 'на після ' + dd_(g.next.key) + ' (надходження ' + money0_(g.next.b) + ')' : 'на пізніше') + ': ' +
    mList_(g.moves.map(o => dd_(o.key) + ' «' + esc_(planName_(o)) + '» ' + money0_(o.b)), 4) +
    (g.sum >= need ? '.' : '. Цього замало (' + money0_(g.sum) + ' з ' + money0_(need) + '): ще зменшіть бюджети категорій.') + ai;
}

/**
 * Чиста функція (версії 0.5.13 і 34): перший план у найближчі 31 день, на якому «мої» за прогнозом (J) ідуть з плюса в мінус, і скільки
 * з ліміту до наступної зарплати (з версії 34 «мої» рахуються від зарплати до зарплати; без періодів: до наступного надходження).
 * flex (необов'язково): що з гнучких планів перенести на наступну зарплату (48_Forecast.gs). gone (версія 0.6.0, B-51): «мої» закінчились уже зараз,
 * тож це про наступний період. → текст або null
 */
function planLimitAlert_(rows, today, credit, flex, tz, gone) {
  // версія 0.5.28 (B-38): плани з минулою датою рахуються сьогоднішнім днем: теж можуть бути тим платежем, на якому «мої» скінчаться
  const plans = rows.filter(o => Number(o.m) === 1 && !!o.key && o.key <= addDays_(today, 31)).sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : a.row - b.row))
    .map(o => (o.key < today ? Object.assign({}, o, { key: today }) : o));
  const first = plans.find(o => typeof o.j === 'number' && o.j < 0 && Number(o.ai) < 0 && o.j - Number(o.ai) >= 0);
  if (!first) return null;
  const kOf = v => (tz ? dateKey_(v, tz) : typeof v === 'string' ? v : ''), pk = kOf(first.aj), per = /^\d{4}-\d\d-\d\d$/.test(pk);
  const next = plans.find(o => o.key > first.key && o.r === MINE_IN && Number(o.b) > 0 && (!per || kOf(o.aj) > pk));
  const until = plans.filter(o => o.key >= first.key && (!next || o.key < next.key) && typeof o.j === 'number'), low = Math.min.apply(null, until.map(o => Number(o.j)));
  const days = dayDiff_(first.key, today);
  let out = (gone ? '▲ <b>У наступному періоді «мої» за планом закінчаться</b> ' : '▲ <b>За планом «мої» закінчаться</b> ' + (days === 0 ? 'сьогодні' : days === 1 ? 'завтра' : 'через ' + days + ' дн.') + ', ') + dd_(first.key) +
    ' («' + esc_(planName_(first)) + '» ' + money0_(first.b) + '): до ' + (next ? dd_(next.key) + ' (надходження ' + money0_(next.b) + ')' : 'кінця планів') +
    (credit ? ' з ліміту' : ' понад «мої»') + ' до ' + money0_(-Math.min(0, low)) + '.';
  if (flex && per) {
    const p = periodMoves_(rows, today, flex, tz).periods.find(x => x.key === pk);
    if (p && p.items.length) out += ' ↔ Можна перенести на ' + dd_(p.to) + ': ' + mList_(p.items.map(o => '«' + esc_(planName_(o)) + '» ' + money0_(o.b)), 4) +
      (p.sum < p.need - 0.5 ? ' (усе одно бракує ' + money0_(p.need - p.sum) + ')' : '') + '.';
  }
  return out;
}

/** Самоперевірка: «сьогодні» в таблиці, розклади (імпорт, копія, порядок), «Перевірка», календар. */
function morningSelfCheck_(m) {
  const seen = m.D('Сьогодні');
  if (seen !== null && dateKey_(seen, m.tz) !== m.today) m.issues.push('таблиця ще рахує «сьогодні» = ' + esc_(dateKey_(seen, m.tz)) + ': цифри можуть бути на вчора');
  const ago = b => Utilities.formatDate(new Date(b.t), m.tz, 'dd.MM HH:mm');
  const job = (fn, name, title, maxH) => {
    if (!hasTrigger_(fn)) return title + ': розклад вимкнено';
    const b = readBeat_(name);
    if (!b) return null;
    if (!b.ok) return title + ': помилка ' + ago(b) + ': ' + esc_(b.msg);
    if (Date.now() - new Date(b.t).getTime() > maxH * 3600 * 1000) return title + ': не відпрацював, останній раз ' + ago(b);
    return null;
  };
  [[TRG.imp, 'import', 'Імпорт з банку', 14], [TRG.backup, 'backup', 'Нічна копія', 26], [TRG.tick, 'sort', 'Порядок журналу', 2]].forEach(j => {
    if (j[0] === TRG.imp && !m.up.getProperty('mono_token')) return;
    if (j[0] === TRG.backup && !modOn_('backup')) return;
    const r = job(j[0], j[1], j[2], j[3]);
    if (r) m.issues.push(r); else m.okJobs.push(j[2]);
  });
  try { calIssues_(m.ss).forEach(x => m.issues.push(x)); } catch (e) { /* ignore */ }
  try { const x = tgpIssue_(m.dp, m.tz); if (x) m.issues.push(x); } catch (e) { /* ignore */ }
  const cs = checkState_(m.ss, m.bankBlock ? [CHECK_STALE] : []);
  if (cs.bad.length) m.issues.push('«' + CHECK_SHEET + '»: потребують уваги ' + cs.bad.length + ': ' + mList_(cs.bad.map(esc_), 5));
  else if (!cs.none) m.checkLine = '«' + CHECK_SHEET + '» ' + cs.ok + ' OK';
}

function morningText_(m) {
  const tail = [];
  if (m.alerts.length) tail.push('', '⚠️ <b>Тривоги</b>');
  m.alerts.forEach(a => tail.push(a));
  const chk = ntOn_('m.check', m.ss) && (m.issues.length || ntCond_('m.check', m.ss) !== NT_ISSUES);   // «🔔 Сповіщення»: самоперевірка
  if (chk) {
    tail.push('', '🔧 <b>Самоперевірка</b>: ' + (m.issues.length ? 'є зауваження' : 'усе OK') +
      (m.okJobs.length || m.checkLine ? ' (' + m.okJobs.concat(m.checkLine ? [m.checkLine] : []).map(x => x + ' ✓').join(', ') + ')' : ''));
    m.issues.forEach(x => tail.push('⚠️ ' + x));
  }
  return m.lines.filter(x => x !== '').concat(tail).join('\n');                    // старші за тиждень чернетки: у рядку «🏦 Чернетки», не вдруге (0.5.21)
}

function tgStatusLines_(ss) {
  const up = PropertiesService.getUserProperties(), dp = PropertiesService.getDocumentProperties();
  if (!modOn_('tg')) return ['Модуль вимкнено (' + MOD_WHERE + ')' + (tgConnected_() ? ' (бот @' + esc_(up.getProperty('tg_bot') || '?') + ' лишився підключеним)' : '') + '.'];
  const last = dp.getProperty('nt_last');
  return [tgReady_() ? 'Бот @' + esc_(up.getProperty('tg_bot') || '?') + ' підключено ✓; ' + (hasTrigger_(TRG.morning) ? ntModeText_(ss) : '<b>щоденний розклад вимкнено</b>') +
    (last ? '; останнє: ' + esc_(last) : '') + '.' : 'Не підключено: «🚀 Підключення», крок 2.']
    .concat(tgReady_() ? [tgpStatus_(dp, ss.getSpreadsheetTimeZone())] : []);
}
