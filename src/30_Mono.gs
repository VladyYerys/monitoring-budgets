/** 30_Mono.gs: Mono (особистий токен): картки й рахунки ФОП; імпорт з усіх банків за розкладом; повідомлення. */

/*
 * Токен Mono людина створює сама на api.monobank.ua і вводить через меню. Він зберігається лише в налаштуваннях
 * скрипта в її Google-акаунті (UserProperties): не в таблиці, не в копіях, не в репозиторії. Код лише читає виписку й баланс.
 * Сім'я: кожен учасник відкриває ту саму таблицю у своєму акаунті й підключає свій Mono: токени окремо, розклади окремо.
 * Можна вести кілька рахунків одного токена (наприклад, картку й рахунок ФОП). Контрольні точки: лише для основної картки.
 * Розклад (mbsImport) імпортує все, що підключив цей користувач: Mono і ПриватБанк.
 * «🗓 Імпорт з банку за період…»: місяці назад, по 31 добі у фоні (mbsPeriod), див. розділ нижче.
 */

const MONO_API = 'https://api.monobank.ua';
const MONO_MAX_SPAN = 2682000;                        // 31 доба + 1 година, с
// версія 0.5.29 (B-69): Google обриває запуск на шостій хвилині. Рахунок, розбір якого довелося б почати пізніше IMPORT_BUDGET_MS від початку запуску,
// лишаємо наступному запуску за IMPORT_MORE_MIN хв (він питає банк лише про ці рахунки); так не довше IMPORT_MORE_MAX разів поспіль
const IMPORT_BUDGET_MS = 250 * 1000, IMPORT_MORE_MIN = 1, IMPORT_MORE_MAX = 3, IMPORT_MORE_PROP = 'imp_more', IMPORT_MORE_FRESH = 30 * 60;
const HOLD_MAX_DAYS = 31;                             // версія 0.5.29 (B-41): довше банк оплату «в обробці» не тримає, і довшої виписки за раз не віддає
const IMPORT_HOURS = [8, 12, 18, 23], IMPORT_MINUTE = 45; // за часом таблиці (Google запускає в межах ~15 хв від цієї хвилини); версія 0.5.28: і зранку
const IMPORT_RETRY_MIN = [10, 30];
const IMPORT_SLOTS = IMPORT_HOURS.map(h => pad2_(h) + ':' + pad2_(IMPORT_MINUTE)).join(', ');

/** Паузи перед повтором, коли Mono приймає сервер Google за VPN (наступний запит часто йде з іншої адреси), мс. */
const MONO_VPN_WAIT = [5000, 20000];
function monoVpnText_() {
  return 'Mono тимчасово заблокував з\'єднання: сервери Google, з яких працює скрипт таблиці, для Mono іноді схожі на VPN. ' +
    'Це не у вас і не з токеном. Зачекайте 5 хвилин, оновіть сторінку таблиці й запустіть «🏦 Імпорт з банку зараз» ще раз. ' +
    'За розкладом скрипт сам повторить за 10 і 30 хв.';
}

/** Помилка Mono з тіла відповіді: { code: errCode, text: errText / errTitle / errorDescription }. */
function monoErr_(body) {
  try {
    const o = JSON.parse(body);
    return { code: String(o.errCode || ''), text: String(o.errText || o.errTitle || o.errorDescription || o.message || '').slice(0, 200) };
  } catch (e) { return { code: '', text: String(body || '').slice(0, 200) }; }
}

function monoFetch_(token, path) {
  let busy = 0, vpn = 0;
  for (;;) {
    const r = UrlFetchApp.fetch(MONO_API + path, { headers: { 'X-Token': token }, muteHttpExceptions: true });
    const code = r.getResponseCode();
    if (code === 200) return JSON.parse(r.getContentText());
    const e = monoErr_(r.getContentText());
    if (code === 429) { if (busy++ === 0) { Utilities.sleep(61 * 1000); continue; } throw new Error('Mono: забагато запитів, спробуйте за хвилину.'); }
    if (e.code === 'VPN_BLOCKED') { if (vpn < MONO_VPN_WAIT.length) { Utilities.sleep(MONO_VPN_WAIT[vpn++]); continue; } throw new Error(monoVpnText_()); }
    if (code === 401 || code === 403) throw new Error('Mono не прийняв токен (код ' + code + '). Створіть новий на api.monobank.ua і підключіть знову.');
    throw new Error('Mono відповів кодом ' + code + (e.text ? ': ' + e.text : '') + (e.code ? ' (' + e.code + ')' : ''));
  }
}

/* ---------- рахунки Mono ---------- */

const CARD_TYPES = { black: 'Чорна', white: 'Біла', platinum: 'Platinum', iron: 'Iron', yellow: 'Жовта', fop: 'ФОП',
  eAid: 'єПідтримка', madeInUkraine: 'Зроблено в Україні' };
function cardName_(type) { return CARD_TYPES[type] || type || 'картка'; }
function cardLast4_(pan) { return (String(pan || '').match(/(\d{4})\s*$/) || [])[1] || ''; }
function cardLabel_(type, last4) { const l = cardLast4_(last4); return 'Mono ' + cardName_(type) + (l ? ' *' + l : ''); }
function cardLabelOf_(acc) { return cardLabel_(acc.type, (acc.maskedPan || [])[0] || (acc.type === 'fop' ? acc.iban : '')); }

/** Гривневі рахунки: спершу з кредитним лімітом (для кредитної картки), далі решта, рахунки ФОП у кінці. */
function cardCandidates_(accounts, credit) {
  const uah = (accounts || []).filter(a => Number(a.currencyCode) === 980);
  const score = a => (a.type === 'fop' ? 0 : 2) + (credit && Number(a.creditLimit) > 0 ? 1 : 0);
  return uah.slice().sort((a, b) => (score(b) - score(a)) || (Number(b.creditLimit) - Number(a.creditLimit)) || (Number(b.balance) - Number(a.balance)));
}

/** Збережений рахунок у відповіді банку: за id, потім за IBAN (картку перевипустили). */
function findCard_(accounts, saved) {
  const list = accounts || [];
  let a = list.filter(x => saved.id && x.id === saved.id)[0];
  if (a) return { acc: a, changed: false };
  a = list.filter(x => saved.iban && x.iban === saved.iban && Number(x.currencyCode) === 980)[0];
  return a ? { acc: a, changed: true } : { acc: null, changed: false };
}

function accountsText_(accounts) {
  const cur = { 980: '₴', 840: '$', 978: '€' };
  return (accounts || []).map(a => cardName_(a.type) + '/' + (cur[a.currencyCode] || a.currencyCode) +
    (Number(a.creditLimit) > 0 ? ' (ліміт ' + money_(a.creditLimit / 100) + ')' : '')).join(', ');
}

/** Збережені рахунки Mono цього користувача: [{id, iban, type, last4, name}]. Стара форма (одна картка) читається теж. */
function monoAccs_() {
  const up = PropertiesService.getUserProperties();
  const list = jsonProp_(up, 'mono_accs');
  if (list && list.length) return list;
  const id = up.getProperty('mono_account');
  return id ? [{ id: id, iban: up.getProperty('mono_iban') || '', type: up.getProperty('mono_type') || '', last4: up.getProperty('mono_pan') || '',
    name: cardLabel_(up.getProperty('mono_type'), up.getProperty('mono_pan')) }] : [];
}
function savedCardLabel_() { return monoAccs_().map(a => a.name).join(', '); }

/**
 * Комісія за переказ з кредитного ліміту за видом основної картки Mono (версія 0.5.11): Platinum 3,5 %, інші 4 %.
 * «Налаштування» B10 змінюється сама, лише поки ви її не міняли (там шаблонні 3,5 % чи попередня автоматична ставка).
 */
const MONO_RATE = { platinum: 0.035 }, MONO_RATE_DEF = 0.04, RATE_TEMPLATE = 0.035;
function monoRate_(type) { return Object.prototype.hasOwnProperty.call(MONO_RATE, type) ? MONO_RATE[type] : MONO_RATE_DEF; }

/** → нова ставка, якщо змінено, інакше null */
function rateAuto_(ss) {
  const set = ss.getSheetByName(SETTINGS_SHEET), dp = PropertiesService.getDocumentProperties();
  if (!set || !PropertiesService.getUserProperties().getProperty('mono_token')) return null;
  const accs = monoAccs_().filter(a => a.type && a.type !== 'fop');
  if (!accs.length) return null;
  const kinds = {};
  accList_(ss).forEach(a => { kinds[a.name] = a.kind; });
  const main = accs.find(a => kinds[a.name] === K_MAIN) || accs[0], want = monoRate_(main.type);
  const cell = set.getRange(SET.rate), v = cell.getValue(), cur = Number(v), last = dp.getProperty('rate_auto');
  const same = (a, b) => Math.abs(Number(a) - Number(b)) < 1e-9;
  const auto = last === null ? (v === '' || same(cur, RATE_TEMPLATE)) : same(cur, last);             // ви не міняли
  if (!auto) return null;
  dp.setProperty('rate_auto', String(want));
  if (v !== '' && same(cur, want)) return null;
  cell.setValue(want);
  return want;
}

function cardIsCredit_(ss) {
  const s = ss.getSheetByName(SETTINGS_SHEET);
  return !s || String(s.getRange(SET.card).getValue()) !== CARD_DEBIT;
}

/* ---------- меню ---------- */

function connectMono() {
  if (!menuOk_('🏦 Mono')) return;
  const ss = SpreadsheetApp.getActive(), ui = SpreadsheetApp.getUi();
  const r = ui.prompt('🏦 Підключити Mono', 'Вставте особистий токен з api.monobank.ua.\n' +
    'Він зберігається лише в налаштуваннях скрипта у вашому Google-акаунті: не в таблиці й не в копіях.', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const token = String(r.getResponseText() || '').trim();
  if (!/^[A-Za-z0-9_\-]{20,}$/.test(token)) { show_('🏦 Mono', ['Це не схоже на токен (довгий рядок латинських літер і цифр). Спробуйте ще раз.']); return; }
  let info;
  try { info = monoFetch_(token, '/personal/client-info'); } catch (e) { show_('🏦 Mono', ['⚠️ ' + esc_(e.message)]); return; }
  try { jarsRemember_(info.jars); } catch (e) { /* банки запам'ятає імпорт */ }
  const cands = cardCandidates_(info.accounts, cardIsCredit_(ss));
  if (!cands.length) { show_('🏦 Mono', ['⚠️ Гривневих рахунків не знайдено. Рахунки: ' + esc_(accountsText_(info.accounts))]); return; }
  let chosen = [cands[0]];
  if (cands.length > 1) {
    const q = ui.prompt('🏦 Які рахунки вести?', cands.map((a, i) => (i + 1) + ') ' + cardLabelOf_(a) + (a.type === 'fop' ? ' (рахунок ФОП)' : '') +
      (Number(a.creditLimit) > 0 ? ', ліміт ' + money_(a.creditLimit / 100) : '')).join('\n') + '\n\nНомери через кому (порожньо: 1):', ui.ButtonSet.OK_CANCEL);
    if (q.getSelectedButton() !== ui.Button.OK) return;
    const nums = String(q.getResponseText() || '1').split(/[,\s]+/).map(Number).filter(n => n >= 1 && n <= cands.length);
    chosen = (nums.length ? nums : [1]).filter((n, i, a) => a.indexOf(n) === i).map(n => cands[n - 1]);
  }
  const who = askWho_('🏦 Mono', 'це рахунки');
  if (who === null) return;
  const saved = chosen.map(a => {
    const fop = a.type === 'fop', acc = accEnsure_(ss, { key: 'mono:' + md5Short_(a.id), name: fop ? 'Mono ФОП *' + cardLast4_(a.iban) : cardLabelOf_(a), bank: 'Mono',
      who: who, kind: fop ? K_FOP : undefined });
    return { id: a.id, iban: a.iban || '', type: a.type || '', last4: cardLast4_(fop ? a.iban : (a.maskedPan || [])[0]), name: acc.name, kind: acc.kind };
  });
  const up = PropertiesService.getUserProperties();
  up.setProperties({ mono_token: token, mono_accs: JSON.stringify(saved.map(s => ({ id: s.id, iban: s.iban, type: s.type, last4: s.last4, name: s.name }))) });
  ['mono_account', 'mono_iban', 'mono_type', 'mono_pan'].forEach(k => up.deleteProperty(k));
  try { rateAuto_(ss); } catch (e) { /* ставку поставить імпорт */ }
  const main = chosen.find((a, i) => saved[i].kind === K_MAIN);
  show_('🏦 Mono підключено', ['Рахунки: <b>' + saved.map(s => esc_(s.name) + ' (' + esc_(s.kind) + ')').join(', ') + '</b>.',
    main ? 'Зараз на основній картці <b>' + money_((main.balance - main.creditLimit) / 100) + '</b>' + (Number(main.creditLimit) ? ', кредитний ліміт <b>' +
      money_(main.creditLimit / 100) + '</b>' : '') + '.' : '',
    'Вид рахунку можна змінити на аркуші «' + ACC_SHEET + '». Далі: «🏦 Імпорт з банку зараз» (перший імпорт: сьогодні й 2 попередні дні).',
    'Щодня самі: «🚀 Підключення», крок 1, «Імпорт з банку щодня» (' + IMPORT_SLOTS + ').']);
}

function disconnectMono() {
  if (!menuOk_('🏦 Mono')) return;
  ['mono_token', 'mono_accs', 'mono_account', 'mono_pan', 'mono_iban', 'mono_type'].forEach(k => PropertiesService.getUserProperties().deleteProperty(k));
  if (!PropertiesService.getUserProperties().getProperty('pb_token')) { removeTriggers_(TRG.imp); removeTriggers_(TRG.impRetry); }
  removeTriggers_(TRG.period); PropertiesService.getUserProperties().deleteProperty('period_job');
  show_('🏦 Mono відключено', ['Токен стерто. Сам токен можна відкликати й на api.monobank.ua. Рахунки на аркуші «' + ACC_SHEET + '» лишились (там історія).']);
}

function enableDailyImport() {
  if (!menuOk_('🏦 Імпорт за розкладом')) return;
  const up = PropertiesService.getUserProperties();
  if (!up.getProperty('mono_token') && !up.getProperty('pb_token')) { show_('🏦 Імпорт за розкладом', ['Спершу підключіть Mono або ПриватБанк («🚀 Підключення», крок 1).']); return; }
  importTriggers_(SpreadsheetApp.getActive().getSpreadsheetTimeZone());
  show_('🏦 Імпорт за розкладом', ['Увімкнено: щодня близько <b>' + IMPORT_SLOTS + '</b> (для ваших рахунків; кожен учасник сім\'ї вмикає свій).',
    tgReady_() ? 'Після кожного імпорту: повідомлення в Telegram.' : 'Telegram не підключено: повідомлень не буде.',
    'Не вдалося: повтор сам через ' + IMPORT_RETRY_MIN.join(' і ще через ') + ' хв. Історія запусків: «🩺 Стан таблиці».']);
}

function disableDailyImport() {
  if (!menuOk_('🏦 Імпорт за розкладом')) return;
  removeTriggers_(TRG.imp); removeTriggers_(TRG.impRetry);
  show_('🏦 Імпорт за розкладом', ['Вимкнено. Вручну: «🏦 Імпорт з банку зараз».']);
}

function importTriggers_(tz) {
  removeTriggers_(TRG.imp); removeTriggers_(TRG.impRetry);
  IMPORT_HOURS.forEach(h => ScriptApp.newTrigger(TRG.imp).timeBased().atHour(h).nearMinute(IMPORT_MINUTE).everyDays(1).inTimezone(tz).create());
}

/**
 * Версія 0.5.28 (B-40): розклад імпорту цього користувача під нинішні години (додалась ранкова). Розкладу немає (вимкнено): нічого.
 * Викликається з кроку таблиці й з самого імпорту за розкладом: у сім'ї в кожного свій розклад, тож кожен оновлює свій. → чи змінено
 */
function importSlotsFix_(tz) {
  const n = ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === TRG.imp).length;
  if (!n || n === IMPORT_HOURS.length) return false;
  removeTriggers_(TRG.imp);                                                // повтор після невдалої спроби (mbsImportRetry) не чіпаємо
  IMPORT_HOURS.forEach(h => ScriptApp.newTrigger(TRG.imp).timeBased().atHour(h).nearMinute(IMPORT_MINUTE).everyDays(1).inTimezone(tz).create());
  return true;
}

function importNow() {
  if (!menuOk_('🏦 Імпорт з банку')) return;
  let r;
  try { r = importBank_(SpreadsheetApp.getActive()); } catch (e) { show_('🏦 Імпорт з банку', ['⚠️ ' + esc_(e.message)]); return; }
  show_('🏦 Імпорт з банку', importReport_(r));
  rctAfter_(SpreadsheetApp.getActive());
}

/* ---------- 🔎 сирі дані Mono: що банк реально віддає (нічого не пише в таблицю) ---------- */

const RAW_DAYS = 31;
const rawIban_ = x => { x = String(x || ''); return x.length > 10 ? x.slice(0, 4) + '…' + x.slice(-4) : x; };
const rawCode_ = x => { x = String(x || ''); return x.length === 10 ? x.slice(0, 2) + '…' + x.slice(-2) : x; };   // ІПН людини: середина прихована; ЄДРПОУ (8): повністю
const RAW_SALARY = /заробітн|зарплат|з\/п|salary/i, RAW_PARTS = /частин|погашенн|purchase in parts/i;

/**
 * Чиста функція: операції Mono → рядки вікна й перевірки припущень (де «заробітна плата»; чи є окремий рядок покупки частинами).
 * save (версія 0.5.21): { own: ключі своїх банок, cat: категорія накопичень }: своя банка чи депозит без правила, як в імпорті.
 * → { rows: [{ t, amt, desc, comment, mcc, omcc, name, code, iban, hold, cat, why, flag }], sum: { … } }
 */
function rawRows_(items, rules, acc, timeOf, hist, save) {
  const rows = items.slice().sort((a, b) => b.time - a.time).map(it => {
    const amt = round2_(it.amount / 100), refund = amt > 0 && REFUND_RE.test(String(it.description || ''));
    const cz = refund ? { cat: REFUND_NOTE + ' (мінусом)', rule: null } : categorize_(it, amt, rules, acc);
    const sv = !refund && save && save.cat && !cz.rule && (!cz.cat || cz.cat === CAT_TRANSFER) ? saveOwn_(it.description, amt, save.own) : null;
    const h = !sv && (!cz.cat || cz.cat === CAT_TRANSFER) ? histGuess_(hist || {}, amt, it.description) : null;
    const where = ['description', 'comment', 'counterName'].filter(k => RAW_SALARY.test(String(it[k] || '')));
    const pt = partsOf_(it.description, it.mcc), parts = !!pt || RAW_PARTS.test(String(it.description || '') + ' ' + String(it.comment || ''));
    return { t: timeOf(it), amt: amt, desc: String(it.description || ''), comment: String(it.comment || ''), mcc: Number(it.mcc || 0), omcc: Number(it.originalMcc || 0),
      name: String(it.counterName || ''), code: rawCode_(it.counterEdrpou), iban: rawIban_(it.counterIban), hold: !!it.hold,
      cat: sv ? save.cat + (sv.dir === 'in' ? '' : ' (мінусом)') : cz.cat || (h && h.cat) || '',
      why: sv ? (sv.dep ? 'депозит' : 'своя банка') + ': накопичення' + (sv.dir === 'in' ? ' (чи план накопичень поруч)' : ' назад') :
        refund ? 'категорія покупки з журналу (той самий магазин, до 60 днів)' : cz.rule ? 'правило: ' + cz.rule.text.slice(0, 30) + (cz.rule.text.length > 30 ? '…' : '') : h && h.cat ? 'історія: ' + h.text : isTransfer_(it) ? 'схоже на переказ' : cz.cat ? '' : 'немає правила',
      salary: where, parts: pt ? { first: 'перший платіж', pay: 'погашення', final: 'повне погашення' }[pt.kind] + (pt.shop ? ': ' + pt.shop : '') :
        parts ? (/погашенн/i.test(String(it.description || '')) ? 'погашення' : 'покупка?') : '' };
  });
  const cnt = f => rows.filter(f).length, sal = rows.filter(r => r.salary.length);
  return { rows: rows, sum: {
    n: rows.length, comment: cnt(r => r.comment), name: cnt(r => r.name), code: cnt(r => r.code), iban: cnt(r => r.iban), omcc: cnt(r => r.omcc && r.omcc !== r.mcc),
    salary: sal.length, salaryIn: ['comment', 'description', 'counterName'].map(k => [k, sal.filter(r => r.salary.indexOf(k) >= 0).length]),
    pay: cnt(r => !!r.parts && r.parts !== 'покупка?'), buy: cnt(r => r.parts === 'покупка?'), none: cnt(r => !r.cat || r.cat === CAT_TRANSFER) } };
}

/** HTML вікна: підсумок перевірок, пошук, таблиця. */
function rawHtml_(name, days, data) {
  const s = data.sum, F = { comment: 'коментар (comment)', description: 'опис (description)', counterName: 'отримувач (counterName)' };
  const head = ['Час', 'Сума', 'Опис', 'Коментар', 'MCC', 'Отримувач', 'ЄДРПОУ / ІПН', 'IBAN', 'Шаблон поставить', 'Чому'];
  const td = x => '<td>' + esc_(x) + '</td>';
  const rows = data.rows.map(r => '<tr' + (r.salary.length || r.parts ? ' class="hl"' : !r.cat || r.cat === CAT_TRANSFER ? ' class="no"' : '') + '>' + td(r.t + (r.hold ? ' ⏳' : '')) +
    '<td class="n">' + esc_(money_(r.amt)) + '</td>' + td(r.desc) + td(r.comment) + td(r.mcc + (r.omcc && r.omcc !== r.mcc ? ' (було ' + r.omcc + ')' : '')) + td(r.name) + td(r.code) + td(r.iban) +
    td(r.cat || '(порожньо)') + td(r.why + (r.parts ? ' · частинами: ' + r.parts : '') + (r.salary.length ? ' · «зарплата» в: ' + r.salary.map(k => F[k]).join(', ') : '')) + '</tr>').join('');
  return '<div style="font:13px/1.45 Arial,sans-serif">' +
    '<p><b>' + esc_(name) + '</b>, за ' + days + ' дн.: операцій <b>' + s.n + '</b>; з коментарем ' + s.comment + ', з отримувачем ' + s.name + ', з кодом ЄДРПОУ / ІПН ' + s.code +
    ', з IBAN ' + s.iban + (s.omcc ? ', MCC уточнено банком ' + s.omcc : '') + '. Без категорії чи «переказ»: <b>' + s.none + '</b>.</p>' +
    '<p>🔎 «Заробітна плата»: ' + (s.salary ? '<b>' + s.salary + '</b> опер.; знайдено в: ' + s.salaryIn.filter(x => x[1]).map(x => F[x[0]] + ' ' + x[1]).join(', ') : 'немає за ці дні') + '.<br>' +
    '🔎 Покупки частинами: погашень <b>' + s.pay + '</b>, інших рядків «частинами» (можлива сама покупка) <b>' + s.buy + '</b>.</p>' +
    '<p style="color:#5f6368">Нічого не записано в таблицю. IBAN і ІПН людей з прихованою серединою. Правило за отримувачем: аркуш «' + RULES_SHEET +
    '», «Де шукати: отримувач», текст: назва чи код. Жовті: зарплата чи частинами; рожеві: без категорії.</p>' +
    '<input id="q" placeholder="Пошук: опис, коментар, отримувач…" style="width:100%;padding:6px;margin:4px 0" oninput="f(this.value)">' +
    '<div style="max-height:430px;overflow:auto"><table id="t" style="border-collapse:collapse;width:100%">' +
    '<tr>' + head.map(h => '<th>' + h + '</th>').join('') + '</tr>' + rows + '</table></div></div>' +
    '<style>th,td{border-bottom:1px solid #eee;padding:3px 6px;text-align:left;vertical-align:top}th{position:sticky;top:0;background:#f8f9fa}' +
    'td.n{text-align:right;white-space:nowrap}tr.hl td{background:#fff8e1}tr.no td{background:#fdecea}</style>' +
    '<script>function f(q){q=q.toLowerCase();var r=document.getElementById("t").rows;for(var i=1;i<r.length;i++)' +
    'r[i].style.display=!q||r[i].textContent.toLowerCase().indexOf(q)>=0?"":"none"}</script>';
}

/** Меню «🔎 Сирі дані Mono»: рахунок, кількість днів → вікно. Таблицю не змінює. */
function monoRawNow() {
  if (!menuOk_('🔎 Сирі дані Mono')) return;
  const ss = SpreadsheetApp.getActive(), ui = SpreadsheetApp.getUi(), token = PropertiesService.getUserProperties().getProperty('mono_token');
  const T = '🔎 Сирі дані Mono';
  if (!token) { show_(T, ['Mono ще не підключено: «🚀 Підключення», крок 1.']); return; }
  const accs = monoAccs_();
  if (!accs.length) { show_(T, ['Немає збережених рахунків Mono: «🚀 Підключення», крок 1.']); return; }
  let s = accs[0];
  if (accs.length > 1) {
    const a = ui.prompt(T, 'Який рахунок? ' + accs.map((x, i) => (i + 1) + ') ' + x.name).join(', ') + '.\nВведіть номер (порожньо: 1):', ui.ButtonSet.OK_CANCEL);
    if (a.getSelectedButton() !== ui.Button.OK) return;
    s = accs[Math.max(1, Math.min(accs.length, Number(String(a.getResponseText()).trim()) || 1)) - 1];
  }
  const d = ui.prompt(T, 'За скільки днів показати (1–' + RAW_DAYS + ')? Порожньо: ' + RAW_DAYS + '.\nMono дає 1 запит на хвилину: якщо щойно був імпорт, зачекайте до хвилини.', ui.ButtonSet.OK_CANCEL);
  if (d.getSelectedButton() !== ui.Button.OK) return;
  const days = Math.max(1, Math.min(RAW_DAYS, Math.round(Number(String(d.getResponseText()).trim()) || RAW_DAYS)));
  const tz = ss.getSpreadsheetTimeZone(), now = Math.floor(Date.now() / 1000), from = Math.max(now - days * 86400, now - MONO_MAX_SPAN + 60);
  const timeOf = it => Utilities.formatDate(new Date(it.time * 1000), tz, 'dd.MM.yyyy HH:mm');
  let items;
  try { ss.toast('Завантажую з Mono…', T, 10); items = fetchStatement_(token, s.id, from, now); } catch (e) { show_(T, ['⚠️ ' + esc_(e.message)]); return; }
  const acc = accList_(ss).find(x => x.key === 'mono:' + md5Short_(s.id)) || { name: s.name, kind: K_MAIN, who: '' };
  const jr = readJournal_(ss), save = { own: jarsOwn_(jarsSaved_(), jr.map(o => (o.bank && o.bank[0] ? o.bank[1] : '')).concat(items.map(it => it.description))),
    cat: saveCat_(catTypes_(ss)) };
  const data = rawRows_(items, readRules_(ss), acc, timeOf, histMap_(jr), save);
  const html = HtmlService.createHtmlOutput(rawHtml_(s.name, days, data)).setWidth(1150).setHeight(700);
  try { ui.showModalDialog(html, T); } catch (e) { Logger.log(JSON.stringify(data.sum)); }
}

/* ---------- 🗓 імпорт за період: місяці назад, по 31 добі у фоні ---------- */

/*
 * «N місяців» = з того ж числа N місяців тому, наступного дня, по сьогодні (1 місяць: 30 днів і сьогодні, одне вікно).
 * Mono віддає виписку максимум за 31 добу й 1 запит на хвилину. Тому період ділимо на вікна по 31 добі, новіші спершу:
 * перше вікно одразу з меню, далі розклад mbsPeriod раз на хвилину, по вікну за запуск. Таблицю можна закрити.
 * Дублів немає: ті самі номери операцій, що й у щоденному імпорті (уже в журналі чи в журналі «Банк»: пропуск);
 * ваш рядок з тією ж сумою ±1 день отримує номер операції, як завжди. Категорії, «✅ факт», між своїми, історія: як у щоденному.
 * Не чіпає: «Старт обліку», контрольні точки, час останнього імпорту; старих чернеток не прибирає (вікно без «банк скасував»).
 * Зупиняється: усе пройдено; у журналі закінчились вільні рядки; Mono не віддає (код 4xx); 3 невдачі поспіль (ліміт, VPN, збій); вручну.
 * Стан у налаштуваннях скрипта цього користувача (UserProperties, як і токен): 'period_job', підсумок 'period_last'.
 */
const PERIOD_MAX_MONTHS = 12, PERIOD_DEF_MONTHS = 3, PERIOD_SPAN = 31 * 86400, PERIOD_WAIT_MS = 65 * 1000, PERIOD_FAILS = 3;
const PERIOD_T = '🗓 Імпорт з банку за період';
const PERIOD_SUM = ['seen', 'drafts', 'facts', 'transfers', 'uncategorized', 'matched', 'other', 'pairs', 'paired', 'plans', 'learned', 'fees', 'lost', 'refunds', 'parts'];

/** Чиста функція: та сама дата n місяців тому ('yyyy-MM-dd'); 31-ше в коротшому місяці → його останній день. */
function monthsBack_(key, n) {
  let y = Number(key.slice(0, 4)), m = Number(key.slice(5, 7)) - n;
  while (m < 1) { m += 12; y--; }
  const ym = y + '-' + pad2_(m);
  return ym + '-' + pad2_(Math.min(Number(key.slice(8, 10)), Number(lastDayOf_(ym).slice(8))));
}

/** Чиста функція: скільки вікон по 31 добі в [from, to] (с). */
function periodWindows_(fromSec, toSec) { return Math.max(1, Math.ceil((toSec - fromSec) / PERIOD_SPAN)); }

/** Помилка Mono, після якої далі не йдемо (токен, код 4xx: найчастіше «так далеко банк не віддає»). Ліміт, VPN, 5xx, мережа: повторити. */
function periodFatal_(msg) { return /токен|кодом 4\d\d/.test(String(msg || '')); }

function periodLater_() {
  removeTriggers_(TRG.period);
  ScriptApp.newTrigger(TRG.period).timeBased().after(PERIOD_WAIT_MS).create();
}

/** Одне вікно: виписка → bankIngest_ (як щоденний імпорт, без контрольних точок і без «банк скасував»). → звіт вікна */
function periodStep_(ss, job) {
  const tz = ss.getSpreadsheetTimeZone(), up = PropertiesService.getUserProperties(), dp = PropertiesService.getDocumentProperties();
  const token = up.getProperty('mono_token'), k = job.key;
  if (!token || !monoAccs_().some(x => 'mono:' + md5Short_(x.id) === k)) throw new Error('Mono відключено або цієї картки більше немає серед підключених');
  const acc = accList_(ss).find(x => x.key === k) || accEnsure_(ss, { key: k, name: job.name, bank: 'Mono' });
  const to = job.next, from = Math.max(job.from, to - PERIOD_SPAN);
  const dateOf = it => Utilities.formatDate(new Date(it.time * 1000), tz, 'yyyy-MM-dd');
  const timeOf = it => Utilities.formatDate(new Date(it.time * 1000), tz, 'dd.MM.yyyy HH:mm');
  const items = fetchStatement_(token, job.id, from, to);
  const exp = expandOps_(items, dp.getProperty('mono_fee_included:' + k) || dp.getProperty('mono_fee_included'));
  if (exp.learned) dp.setProperty('mono_fee_included:' + k, exp.learned);
  const ls = limitShifts_(exp.ops, job.shift, job.edge || null);          // версія 0.5.21 (B-29): ліміт на час операції, вікна йдуть назад
  const res = bankIngest_(ss, { acc: acc, items: exp.ops, pending: exp.skipped, dateOf: dateOf, timeOf: timeOf, balShift: job.shift, src: 'mono' });
  const r = accReport_(acc, exp.ops, res, dateOf, todayKey_(ss));
  r.fees = exp.fees;
  r.win = [Utilities.formatDate(new Date(from * 1000), tz, 'yyyy-MM-dd'), Utilities.formatDate(new Date(to * 1000), tz, 'yyyy-MM-dd')];
  PERIOD_SUM.forEach(x => { job.rep[x] = (job.rep[x] || 0) + (r[x] || 0); });
  periodNotes_(job.rep, partsLoanLines_(r));                              // версія 0.5.29 (B-73): позики, покупки частинами, гроші зі своїх рахунків
  job.done++; job.next = from; job.fails = 0; job.shift = ls.shift; job.edge = ls.edge;
  try { sortCore_(ss); } catch (e) { /* порядок наведе розклад */ }
  return r;
}

/**
 * Крок роботи з обробкою помилок і плануванням наступного. → { state: 'more' | 'done' | 'stop', job, r?, err? }
 * Запуск рахується спробою ще до запиту, і наступний запуск планується заздалегідь: якщо Google обірве виконання
 * (6 хв, дуже велика виписка), робота не зависне, а третя така спроба поспіль зупинить її з поясненням.
 */
function periodRun_(ss, job) {
  const up = PropertiesService.getUserProperties();
  job.fails = (job.fails || 0) + 1;
  if (job.fails > PERIOD_FAILS) return { state: 'stop', job: job, err: job.err || 'три спроби поспіль обірвались', last: periodEnd_(ss, job, job.err || 'три спроби поспіль обірвались') };
  up.setProperty('period_job', JSON.stringify(job));
  periodLater_();
  let r = null;
  try { r = periodStep_(ss, job); }
  catch (e) {
    const msg = String(e && e.message || e);
    if (!up.getProperty('period_job')) { removeTriggers_(TRG.period); return { state: 'stop', job: job, err: 'зупинено вручну' }; }
    if (periodFatal_(msg) || job.fails >= PERIOD_FAILS || /відключено/.test(msg)) return { state: 'stop', job: job, err: msg, last: periodEnd_(ss, job, msg) };
    job.err = msg.slice(0, 200);
    up.setProperty('period_job', JSON.stringify(job));
    return { state: 'more', job: job, err: msg };
  }
  if (!up.getProperty('period_job')) { removeTriggers_(TRG.period); return { state: 'stop', job: job, r: r, err: 'зупинено вручну' }; }   // зупинили з меню, поки йшло вікно
  if (r.lost) return { state: 'stop', job: job, r: r, err: 'у журналі закінчились вільні рядки (не вмістилось ' + r.lost + ')', last: periodEnd_(ss, job, 'у журналі закінчились вільні рядки') };
  if (job.next <= job.from) return { state: 'done', job: job, r: r, last: periodEnd_(ss, job, '') };
  delete job.err;
  up.setProperty('period_job', JSON.stringify(job));
  periodLater_();
  return { state: 'more', job: job, r: r };
}

/** Кінець роботи: прибрати розклад і стан, зберегти підсумок; у Telegram, якщо працювало у фоні. → підсумок */
function periodEnd_(ss, job, err) {
  const up = PropertiesService.getUserProperties();
  removeTriggers_(TRG.period);
  up.deleteProperty('period_job');
  const last = { t: new Date().toISOString(), ok: !err, err: String(err || '').slice(0, 200), name: job.name, months: job.months, fromKey: job.fromKey,
    done: job.done, total: job.total, rep: job.rep };
  up.setProperty('period_last', JSON.stringify(last));
  const mode = ntSet_(ss).mode;
  if (job.total > 1 && tgReady_() && (mode === NT_MODE.pic || (mode === NT_MODE.all && ntOn_('period', ss)))) {
    try {
      if (mode === NT_MODE.pic) picsSent_(ss, 'period', { fromKey: last.fromKey });
      else { tgSend_(periodText_(last)); ntMark_(ss, 'period', '✅ надіслано'); tgPics_(ss, 'period', { mark: '✅ надіслано', fromKey: last.fromKey }); }
    } catch (e) { /* підсумок є в «Стані таблиці» */ }
  }
  return last;
}

/** Підсумок одним рядком (без HTML-розмітки, з екрануванням): для «Стану таблиці», вікна й Telegram. */
function periodSummary_(rep) {
  rep = rep || {};
  return 'нових операцій ' + (rep.drafts || 0) + (rep.facts ? ', з них одразу «✅ факт» ' + rep.facts : '') + (rep.promoted ? ', чернеток стало «✅ факт» ' + rep.promoted : '') + (rep.transfers ? ', переказів ' + rep.transfers : '') +
    (rep.uncategorized ? ', без категорії ' + rep.uncategorized : '') + (rep.refunds ? ', повернень ' + rep.refunds : '') + (rep.parts ? ', частинами ' + rep.parts : '') +
    (rep.paired ? '; старих переказів стало «між своїми»: ' + rep.paired : '') + '; уже були в журналі: ' + ((rep.matched || 0) + (rep.other || 0)) +
    '; операцій у виписках: ' + (rep.seen || 0) + (rep.lost ? '; ⚠️ не вмістилось: ' + rep.lost : '');
}

function periodText_(last) {
  return '🗓 <b>Імпорт за період</b> ' + (last.ok ? '✓' : '⚠️') + '\n' + esc_(last.name) + ' · з ' + dd_(last.fromKey) + '.' + last.fromKey.slice(0, 4) +
    ' · вікон ' + last.done + ' з ' + last.total + '\n' + esc_(periodSummary_(last.rep)) + (last.ok ? '' : '\nЗупинено: ' + esc_(last.err)) +
    ((last.rep || {}).transfers || (last.rep || {}).uncategorized ? '\nПерекази й операції без категорії: чернетки в «' + JOURNAL + '», оберіть категорію.' : '') +
    periodNoteLines_(last.rep).map(x => '\n' + x).join('');
}

/** Меню: почати (картка, скільки місяців) або, якщо вже триває, показати стан і зупинити. */
function monoPeriodNow() {
  if (!menuOk_(PERIOD_T)) return;
  const ss = SpreadsheetApp.getActive(), ui = SpreadsheetApp.getUi(), up = PropertiesService.getUserProperties(), T = PERIOD_T;
  const busy = jsonProp_(up, 'period_job');
  if (busy) {
    const a = ui.alert(T, 'Уже триває: ' + busy.name + ', з ' + dd_(busy.fromKey) + '.' + busy.fromKey.slice(0, 4) + '. Пройдено вікон ' + busy.done + ' з ' + busy.total +
      ' (по одному за хвилину).\n' + periodSummary_(busy.rep) + (busy.err ? '\nОстання спроба: ' + busy.err : '') + '\n\nЗупинити? Що вже завантажилось, лишиться в журналі.', ui.ButtonSet.YES_NO);
    if (a === ui.Button.YES) { periodEnd_(ss, busy, 'зупинено вручну'); show_(T, ['Зупинено. Що встигло завантажитись, лишилось у журналі.']); }
    return;
  }
  const token = up.getProperty('mono_token'), accs = monoAccs_();
  if (!token || !accs.length) {
    show_(T, ['Mono ще не підключено: «🚀 Підключення», крок 1. Інші банки: виписка CSV і «🧰 Ще → 📥 Імпорт виписок з папки».']); return;
  }
  if (!ss.getSheetByName(JOURNAL) || !ss.getSheetByName(BANK_SHEET) || !ss.getSheetByName(RULES_SHEET) || !ss.getSheetByName(ACC_SHEET)) {
    show_(T, ['Немає аркушів журналу чи банку: «🧰 Ще → 🛠 Оновлення таблиці → ⬆️ Оновити зараз».']); return;
  }
  let s = accs[0];
  if (accs.length > 1) {
    const a = ui.prompt(T, 'Яку картку? ' + accs.map((x, i) => (i + 1) + ') ' + x.name).join(', ') + '.\nВведіть номер (порожньо: 1):', ui.ButtonSet.OK_CANCEL);
    if (a.getSelectedButton() !== ui.Button.OK) return;
    s = accs[Math.max(1, Math.min(accs.length, Number(String(a.getResponseText()).trim()) || 1)) - 1];
  }
  const q = ui.prompt(T, 'За скільки місяців назад завантажити (1–' + PERIOD_MAX_MONTHS + ')? Порожньо: ' + PERIOD_DEF_MONTHS + '.\n' +
    'Mono віддає 31 день за раз і 1 запит на хвилину: перший місяць прийде одразу, решта сама у фоні, по місяцю за хвилину. Таблицю можна закрити. ' +
    'Що вже є в журналі, не задвоїться.', ui.ButtonSet.OK_CANCEL);
  if (q.getSelectedButton() !== ui.Button.OK) return;
  const months = Math.max(1, Math.min(PERIOD_MAX_MONTHS, Math.round(Number(String(q.getResponseText()).trim()) || PERIOD_DEF_MONTHS)));
  show_(T, periodBegin_(ss, s, months, addDays_(monthsBack_(todayKey_(ss), months), 1)));
}

/** Почати імпорт за період з дати fromKey по сьогодні: перше вікно одразу, решта у фоні. Також з «🧹 Зачистити дані». → рядки для вікна */
function periodBegin_(ss, s, months, fromKey) {
  const T = PERIOD_T, up = PropertiesService.getUserProperties(), token = up.getProperty('mono_token');
  let info;
  try { ss.toast('Перевіряю картку в Mono…', T, 10); info = monoFetch_(token, '/personal/client-info'); } catch (e) { return ['⚠️ ' + esc_(e.message)]; }
  try { jarsRemember_(info.jars); } catch (e) { /* банки запам'ятає щоденний імпорт */ }
  const found = findCard_(info.accounts, s);
  if (!found.acc) return ['⚠️ ' + esc_(s.name) + ': рахунку більше немає в банку (перевипустили?): «🏦 Підключити Mono» ще раз.'];
  const tz = ss.getSpreadsheetTimeZone(), dp = PropertiesService.getDocumentProperties(), k = 'mono:' + md5Short_(s.id), nowSec = Math.floor(Date.now() / 1000);
  const fromSec = Math.floor(Utilities.parseDate(fromKey + ' 00:00:00', tz, 'yyyy-MM-dd HH:mm:ss').getTime() / 1000);
  const job = { key: k, id: found.acc.id, name: s.name, months: months, fromKey: fromKey, from: fromSec, next: nowSec, total: periodWindows_(fromSec, nowSec), done: 0, fails: 0,
    shift: balanceShift_([], found.acc, dp.getProperty('mono_balance_mode:' + k) || dp.getProperty('mono_balance_mode')).shift, rep: {}, started: new Date().toISOString() };
  up.setProperty('period_job', JSON.stringify(job));
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30 * 1000)) {
    periodLater_();
    return ['Інша дія скрипта ще триває. Почну сам за хвилину, у фоні: ' + esc_(s.name) + ', з ' + dd_(fromKey) + '.' + fromKey.slice(0, 4) + ', вікон ' + job.total + '.'];
  }
  let res;
  try { ss.toast('Завантажую перший місяць…', T, 30); res = periodRun_(ss, job); } finally { lock.releaseLock(); }
  return periodReport_(res);
}

/** Вікно після першого кроку з меню. */
function periodReport_(res) {
  const j = res.job, r = res.r, lines = ['Картка: <b>' + esc_(j.name) + '</b>. Період: з <b>' + dd_(j.fromKey) + '.' + j.fromKey.slice(0, 4) + '</b> по сьогодні (' + j.months +
    ' міс.), вікон по 31 дню: ' + j.total + '.'];
  if (r) lines.push('Вікно ' + dd_(r.win[0]) + '–' + dd_(r.win[1]) + ': операцій у виписці ' + r.seen + '; нових <b>' + r.drafts + '</b>' +
    (r.facts ? ' (одразу «✅ факт» ' + r.facts + ')' : '') + '; уже були в журналі: ' + (r.matched + r.other) + '.');
  if (res.state === 'more') {
    const left = j.total - j.done;
    if (res.err) lines.push('⚠️ Mono зараз не відповів: ' + esc_(res.err) + '. Спробую сам за хвилину.');
    lines.push('Решта (' + left + ' ' + (left === 1 ? 'вікно' : left < 5 ? 'вікна' : 'вікон') + ') сама у фоні, по вікну за хвилину: приблизно ' + (left + 1) + ' хв. Таблицю можна закрити.',
      'Підсумок: ' + (tgReady_() ? 'повідомлення в Telegram і ' : '') + '«🩺 Стан таблиці». Зупинити: цей самий пункт меню.');
  } else if (res.state === 'done') {
    lines.push('<b>Готово.</b> Разом: ' + esc_(periodSummary_(j.rep)) + '.');
  } else {
    lines.push('⚠️ Зупинено: ' + esc_(res.err) + '. Що встигло завантажитись, лишилось у журналі. ' + (res.job.done ? 'Разом: ' + esc_(periodSummary_(j.rep)) + '.' : ''));
  }
  if (j.rep.transfers || j.rep.uncategorized) lines.push('Перекази й операції без категорії лишились чернетками в «' + JOURNAL + '»: оберіть категорію.');
  if (res.state !== 'more') periodNoteLines_(j.rep).forEach(x => lines.push(x));   // версія 0.5.29 (B-73)
  return lines;
}

/** Рядки для «🩺 Стан таблиці». */
function periodStatusLines_(ss) {
  const up = PropertiesService.getUserProperties(), tz = ss.getSpreadsheetTimeZone(), job = jsonProp_(up, 'period_job'), last = jsonProp_(up, 'period_last');
  if (job) return ['Імпорт за період: <b>триває</b>, ' + esc_(job.name) + ', з ' + dd_(job.fromKey) + '.' + job.fromKey.slice(0, 4) + ', вікон ' + job.done + ' з ' + job.total +
    (hasTrigger_(TRG.period) ? '' : ' ⚠️ розкладу немає: запустіть «' + PERIOD_T + '…» ще раз') + (job.err ? '; остання спроба: ' + esc_(job.err) : '')];
  if (!last) return [];
  return ['Імпорт за період (' + Utilities.formatDate(new Date(last.t), tz, 'dd.MM.yyyy HH:mm') + ', ' + esc_(last.name) + ', з ' + dd_(last.fromKey) + '.' + last.fromKey.slice(0, 4) + '): ' +
    (last.ok ? '✓ ' : '⚠️ ' + esc_(last.err) + '; ') + esc_(periodSummary_(last.rep))];
}

function mbsPeriod() { if (quietOk_()) return periodTick_(); }

/** З розкладу: одне вікно; зайнято іншою дією: ще через хвилину. */
function periodTick_() {
  const ss = SpreadsheetApp.getActive(), up = PropertiesService.getUserProperties();
  removeTriggers_(TRG.period);
  if (!up.getProperty('period_job')) return null;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30 * 1000)) { periodLater_(); return null; }
  try {
    const job = jsonProp_(up, 'period_job');                         // читаємо під замком: попередній запуск міг щойно зберегти поступ
    return job ? periodRun_(ss, job) : null;
  } finally { lock.releaseLock(); }
}

/* ---------- за розкладом ---------- */

function mbsImport() { if (quietOk_()) return runImport_(0); }
function mbsImportRetry() { if (quietOk_()) return runImport_(Number(PropertiesService.getDocumentProperties().getProperty('imp_retry') || 1)); }

function runImport_(attempt) { return perfRun_('imp', () => runImportDo_(attempt)); }   // версія 0.5.22: секундомір запуску

function runImportDo_(attempt) {
  const ss = SpreadsheetApp.getActive(), tz = ss.getSpreadsheetTimeZone(), dp = PropertiesService.getDocumentProperties();
  const at = Utilities.formatDate(new Date(), tz, 'HH:mm'), wait = IMPORT_RETRY_MIN[attempt];
  try { importSlotsFix_(tz); } catch (e) { /* розклад лишається як був */ }       // версія 0.5.28: ранковий імпорт і для того, хто вмикав розклад раніше
  removeTriggers_(TRG.impRetry);
  if (wait) { dp.setProperty('imp_retry', String(attempt + 1)); ScriptApp.newTrigger(TRG.impRetry).timeBased().after(wait * 60 * 1000).create(); }
  else dp.deleteProperty('imp_retry');
  let r = null, err = '';
  try { r = importBank_(ss); } catch (e) { err = String(e && e.message || e); }
  const rec = { t: new Date().toISOString(), ok: !err, try: attempt + 1, msg: err.slice(0, 200), n: r ? r.drafts : 0, tg: '' };
  if (!err) {
    beat_('import', true);
    removeTriggers_(TRG.impRetry); dp.deleteProperty('imp_retry');
    // версія 0.5.29 (B-69): не всі рахунки встигли за один запуск: решту дороблю за хвилину (той самий номер спроби)
    if (r && (r.more || []).length) { dp.setProperty('imp_retry', String(attempt)); ScriptApp.newTrigger(TRG.impRetry).timeBased().after(IMPORT_MORE_MIN * 60 * 1000).create(); }
    if (r && (r.drafts || r.changed || r.updated)) dp.setProperty('reg_edit', String(Date.now()));   // бюджети тижнями й порада: mbsTick (regIfDue_) перерахує
    if (tgReady_()) {
      const why = ntSkip_(ss, 'import', { ops: (r.newOps || []).length + (r.partsNew || []).length + (r.partsClosed || []).length + (r.errors || []).length + (r.lost || 0) + (r.changed || 0) });
      if (why) { rec.tg = 'skip'; ntMark_(ss, 'import', '⏭ ' + at + ': ' + why); }                 // «🔔 Сповіщення»: скажімо, нових операцій немає
      else {
        const box = {};                                                                              // журнал, прочитаний для тексту, піде й графіку
        try { tgSend_(importText_(ss, r, { at: at, attempt: attempt }, box)); rec.tg = 'ok'; ntMark_(ss, 'import', '✅ ' + at); } catch (e) { rec.tg = String(e && e.message || e).slice(0, 120); }
        if (rec.tg === 'ok') tgPics_(ss, 'import', { mark: '✅ ' + at, rows: box.rows });               // версія 0.5.22: графік картинкою після тексту
      }
    }
    perfLap_('tg');
    impHist_(rec);
    if (rctAfter_(ss)) perfLap_('rct');                                    // модуль «🧾 Чеки» (60_Receipts.gs): типово вимкнений
    return r;
  }
  beat_('import', false, err);
  const whyFail = tgReady_() ? ntSkip_(ss, 'importFail', { final: !wait }) : '';
  if (whyFail) ntMark_(ss, 'importFail', '⏭ ' + at + ': ' + whyFail);
  if (tgReady_() && !whyFail) {
    try {
      ntMark_(ss, 'importFail', '✅ ' + at + ': ' + err.slice(0, 80));
      tgSend_('⚠️ <b>Імпорт з банку не вдався</b> · ' + at + (attempt ? ' (спроба ' + (attempt + 1) + ')' : '') + '\nПричина: ' + esc_(err) + '\n' +
        (wait ? '🔁 Повторю сам за ' + wait + ' хв.' : '❗ Повтори теж не вдались. Запустіть вручну: «🏦 Імпорт з банку зараз».'));
      rec.tg = 'ok';
    } catch (e) { rec.tg = String(e && e.message || e).slice(0, 120); }
  }
  impHist_(rec);
  if (!wait) throw new Error('Імпорт з банку не вдався (і повтори теж): ' + err);
  return null;
}

function impHist_(rec) {
  const dp = PropertiesService.getDocumentProperties();
  const h = jsonProp_(dp, 'imp_hist') || [];
  if (rec) h.push(rec);
  dp.setProperty('imp_hist', JSON.stringify(h.slice(-15)));
  return h;
}

/* ---------- імпорт з усіх банків цього користувача ---------- */

/**
 * Версія 0.6.0: з якого дня не імпортується один з банків (інший при цьому працює, тож «останній вдалий» свіжий) і скільки операцій не вмістилось у журнал.
 * Властивість bank_bad: { b: { банк: 'рррр-мм-дд' }, lost }. Читає рядок, коли горить (51_Quiet.gs). Усе гаразд: властивості немає.
 */
function bankBad_(dp, errs, lost, today) {
  const was = (jsonProp_(dp, 'bank_bad') || {}).b || {}, b = {};
  errs.forEach(x => { const n = String(x).split(':')[0]; b[n] = was[n] || today; });
  if (errs.length || lost) dp.setProperty('bank_bad', JSON.stringify({ b: b, lost: lost || 0 })); else dp.deleteProperty('bank_bad');
}

/** Mono і ПриватБанк (що підключено). Помилка одного джерела не зупиняє інше; обидва впали: помилка. */
function importBank_(ss) { return perfRun_('imp', () => importBankDo_(ss)); }           // версія 0.5.22: секундомір (і з меню теж)

function importBankDo_(ss) {
  guard_(ss);
  journalTouch_();                                                       // імпорт пише в журнал: копія для захисту звірить (версія 0.5.22, фаза 2)
  if (!ss.getSheetByName(JOURNAL) || !ss.getSheetByName(BANK_SHEET) || !ss.getSheetByName(RULES_SHEET) || !ss.getSheetByName(ACC_SHEET))
    throw new Error('Немає аркушів журналу чи банку: «🧰 Ще → 🛠 Оновлення таблиці → ⬆️ Оновити зараз».');
  const up = PropertiesService.getUserProperties(), dp = PropertiesService.getDocumentProperties();
  const jobs = [];
  if (up.getProperty('mono_token') && monoAccs_().length) jobs.push(['Mono', importMono_]);
  if (up.getProperty('pb_token')) jobs.push(['ПриватБанк', importPrivat_]);
  if (!jobs.length) throw new Error('Банк не підключено: «🚀 Підключення», крок 1 (Mono, ПриватБанк для ФОП або виписка).');
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(60 * 1000)) throw new Error('Інша дія скрипта ще триває, спробуйте за хвилину.');
  const rep = emptyReport_(), errs = [];
  try {
    // версія 0.5.29 (B-70): на «Регулярних» мало місця: давно закриті борги в архів, щоб нова покупка частинами з цього імпорту мала рядок
    try { rep.archived = regArchive_(ss, todayKey_(ss)); } catch (e) { rep.archived = []; }
    jobs.forEach(j => {
      try { mergeReport_(rep, j[1](ss)); } catch (e) { errs.push(j[0] + ': ' + String(e && e.message || e)); }
    });
    perfLap_('bank');
    if (errs.length === jobs.length) throw new Error(errs.join('; '));
    rep.errors = errs;
    try { rep.recat = draftsRecat_(ss); } catch (e) { rep.recat = 0; }             // старі чернетки, для яких тепер є правило
    try { rep.rate = rateAuto_(ss); } catch (e) { rep.rate = null; }               // комісія за переказ з ліміту за видом картки
    if (rep.accounts.some(a => a !== rep.accounts[0])) reportRefresh_(rep, readJournal_(ss));
    perfLap_('recat');
    rep.sorted = sortCore_(ss);
    perfLap_('sort');
    const bankSh = ss.getSheetByName(BANK_SHEET), stamp = new Date();
    bankSh.getRange('B2').setValue(stamp);
    bankSh.getRange('D2').setValue(importSummary_(rep));
    bankSh.getRange('F2').setValue(accList_(ss).map(a => a.name).join(', '));
    dp.setProperties({ bank_last_ok: stamp.toISOString(), bank_last_error: errs.join('; ') });
    if (errs.length) dp.setProperty('bank_last_error_at', stamp.toISOString());
    bankBad_(dp, errs, rep.lost, todayKey_(ss));
    perfLap_('log');
    return rep;
  } catch (e) {
    dp.setProperties({ bank_last_error: String(e && e.message || e), bank_last_error_at: new Date().toISOString() });
    try { ss.getSheetByName(BANK_SHEET).getRange('D2').setValue('⚠️ ' + String(e && e.message || e)); } catch (x) { /* ignore */ }
    throw e;
  } finally { lock.releaseLock(); }
}

function emptyReport_() {
  return { drafts: 0, lost: 0, transfers: 0, uncategorized: 0, matched: 0, other: 0, updated: 0, redated: 0, changed: 0, seen: 0, fees: 0, skipped: 0, vanished: 0, settled: 0, promoted: 0, stale: [],
    pairs: 0, paired: 0, plans: 0, learned: 0, facts: 0, refunds: 0, parts: 0, saves: 0, deps: 0, partsNew: [], partsClosed: [], partsGone: [], partsKept: [], partsLost: [], partsSwap: [], partsUnsure: [], partsFill: [], partsFees: [], loans: [], cash: [], noDebt: [], ownIn: [], partial: 0, planDone: [], planMiss: [], payees: [], shared: [],
    checkpoints: [], own: null, limit: null, newOps: [], todayOps: { out: 0, inc: 0, n: 0 }, notes: [], accounts: [], bal: [] };
}

/**
 * Версія 0.5.26: кілька рахунків в одному імпорті: переказ з першого був червоним, доки друга картка не дала йому пару «між своїми». Категорії нових
 * операцій і лічильники звіту за журналом після всіх рахунків. rows: рядки журналу.
 */
function reportRefresh_(rep, rows) {
  const by = {}, ops = rep.newOps || [];
  rows.forEach(o => { if (o.bank && o.bank[0]) by[String(o.bank[0])] = o.c; });
  if (!ops.some(o => o.id && by[o.id] !== undefined)) return rep;
  ops.forEach(o => { if (o.id && by[o.id] !== undefined) o.cat = by[o.id]; });
  rep.transfers = ops.filter(o => o.cat === CAT_TRANSFER).length;
  rep.uncategorized = ops.filter(o => !o.cat).length;
  return rep;
}

function mergeReport_(rep, r) {
  ['drafts', 'lost', 'transfers', 'uncategorized', 'matched', 'other', 'updated', 'redated', 'changed', 'seen', 'fees', 'skipped', 'vanished', 'pairs', 'paired', 'plans', 'learned', 'facts', 'refunds', 'parts', 'partial',
    'saves', 'deps', 'settled', 'promoted']
    .forEach(k => { rep[k] = (rep[k] || 0) + (r[k] || 0); });
  ['checkpoints', 'newOps', 'notes', 'accounts', 'partsNew', 'partsClosed', 'partsGone', 'partsKept', 'partsLost', 'partsSwap', 'partsUnsure', 'partsFill', 'partsFees', 'loans', 'cash', 'noDebt', 'ownIn',
    'planDone', 'planMiss', 'payees', 'shared', 'stale', 'more'].forEach(k => { rep[k] = (rep[k] || []).concat(r[k] || []); });
  ['out', 'inc', 'n'].forEach(k => { rep.todayOps[k] = round2_(rep.todayOps[k] + ((r.todayOps || {})[k] || 0)); });
  if (r.own !== null && r.own !== undefined) { rep.own = r.own; rep.limit = r.limit; }
  if (r.savings) rep.savings = r.savings;
  return rep;
}

/** Звіт одного рахунку з результату bankIngest_. */
function accReport_(acc, items, res, dateOf, today) {
  const p = res.plan, r = emptyReport_();
  Object.assign(r, { drafts: res.written + (res.taken || 0), lost: res.lost, transfers: p.stats.transfers, uncategorized: p.stats.uncategorized, matched: p.marks.length,
    other: p.stats.other, updated: p.stats.resized, redated: p.stats.redated, changed: p.stats.changed, seen: items.length, vanished: p.vanish.length, accounts: [acc.name],
    settled: p.stats.settled || 0, promoted: p.stats.promoted || 0, stale: p.stale || [],
    pairs: p.stats.own || 0, paired: p.stats.paired || 0, plans: p.stats.plans || 0, learned: p.stats.learned || 0, facts: (p.stats.facts || 0) - (p.stats.pairFacts || 0) - (p.stats.promoted || 0), refunds: p.stats.refunds || 0, skipped: p.stats.skipped || 0,
    parts: p.stats.parts || 0, saves: p.stats.saves || 0, deps: p.stats.deps || 0,
    partsNew: ((res.debts || {}).added || []).filter(x => !(p.loans || []).concat(p.cash || []).some(l => l.name === x)), partsClosed: (res.debts || {}).closed || [],
    partsGone: (res.debts || {}).dropped || [], partsKept: (res.debts || {}).kept || [], partsLost: (res.debts || {}).lost || [], partsSwap: (res.debts || {}).swapped || [],
    partsUnsure: (res.debts || {}).unsure || [], partsFill: (res.debts || {}).filled || [], partsFees: (res.debts || {}).fees || [], loans: p.loans || [], cash: p.cash || [], noDebt: p.noDebt || [],
    ownIn: p.ownIn || [], partial: p.stats.partial || 0, planDone: p.planDone || [], planMiss: p.planMiss || [], payees: res.learned || [], shared: (p.shared || []).map(x => x.name + ': ' + x.bank) });
  const op = (d, cat) => ({ id: String(d.bank[0] || ''), key: d.key, time: String(d.bank[4] || '').slice(11, 16), amt: Number(d.bank[2]) || 0, cat: cat || '', desc: String(d.bank[1] || ''), acc: acc.name });
  r.newOps = p.drafts.slice(0, res.written).map(d => op(d, d.c)).concat((p.takes || []).map(t => op(t, t.c)));
  items.forEach(it => { if (dateOf(it) !== today) return; const a = Number(it.amount) / 100; r.todayOps.n++;
    if (a < 0) r.todayOps.out = round2_(r.todayOps.out - a); else r.todayOps.inc = round2_(r.todayOps.inc + a); });
  return r;
}

/**
 * Усі рахунки Mono цього користувача. Між виписками різних рахунків: 61 с (обмеження Mono). Версія 0.5.26: спершу всі виписки, потім розбір: переказ на
 * свою другу картку одразу «між своїми», а не закриває схожий план, доки пари ще не видно. Виписку одного з рахунків Mono не віддав: решту записуємо,
 * далі помилка й повтор за розкладом, як і раніше.
 */
function importMono_(ss) {
  const tz = ss.getSpreadsheetTimeZone(), up = PropertiesService.getUserProperties(), dp = PropertiesService.getDocumentProperties();
  const token = up.getProperty('mono_token'), saved = monoAccs_(), accs = accList_(ss), rep = emptyReport_();
  const today = todayKey_(ss), nowSec = Math.floor(Date.now() / 1000), days = [addDays_(today, -2), addDays_(today, -1), today];
  const startSec = Math.floor(Utilities.parseDate(days[0] + ' 00:00:00', tz, 'yyyy-MM-dd HH:mm:ss').getTime() / 1000);
  const dateOf = it => Utilities.formatDate(new Date(it.time * 1000), tz, 'yyyy-MM-dd');
  const timeOf = it => Utilities.formatDate(new Date(it.time * 1000), tz, 'dd.MM.yyyy HH:mm');
  const info = monoFetch_(token, '/personal/client-info');
  try { jarsRemember_(info.jars); } catch (e) { /* банки: наступного разу */ }      // версія 0.5.21: свої банки (B-10)
  const got = [], runT0 = PERF_ ? PERF_.t0 : Date.now();
  let fail = null, holds = {}, asked = 0;
  try { holds = holdOldest_(ss, today); } catch (e) { /* вікно як завжди: три дні */ }
  // версія 0.5.29 (B-69): минулий запуск не встиг розібрати всі рахунки: цей питає банк лише про решту
  let pend = jsonProp_(up, IMPORT_MORE_PROP);
  if (!pend || !Array.isArray(pend.keys) || !pend.keys.length || nowSec - Number(pend.t || 0) > IMPORT_MORE_FRESH) pend = null;
  saved.forEach((s, i) => {
    if (fail) return;
    const k0 = 'mono:' + md5Short_(s.id);
    if (pend && pend.keys.indexOf(k0) < 0) return;
    const found = findCard_(info.accounts, s), a = found.acc;
    if (!a) { rep.notes.push(s.name + ': рахунку більше немає в банку (перевипустили?): «🏦 Підключити Mono» ще раз'); return; }
    const k = k0, acc = accList_(ss).find(x => x.key === k) || accEnsure_(ss, { key: k, name: s.name, bank: 'Mono' });
    const own0 = round2_((Number(a.balance) - Number(a.creditLimit || 0)) / 100);
    rep.bal.push({ name: acc.name, kind: acc.kind, own: own0 });
    try { accBalance_(ss, acc, own0); } catch (e) { /* залишок на «Рахунках» не критичний */ }   // версія 1.0.1 (П-5)
    if (found.changed) { dp.deleteProperty('bank_last_to:' + k); rep.notes.push(s.name + ': картку перевипущено, веду нову'); }
    if (asked++ > 0) Utilities.sleep(61 * 1000);
    // версія 0.5.29 (B-41): є рядок «⏳ в обробці» цього рахунку: питаємо від його дня (банк тримає деякі оплати довше за три дні)
    const hk = [holds[acc.name], acc.kind === K_MAIN ? holds[''] : ''].filter(Boolean).sort()[0] || '';
    const start = hk && hk < days[0] ? Math.floor(Utilities.parseDate(hk + ' 00:00:00', tz, 'yyyy-MM-dd HH:mm:ss').getTime() / 1000) : startSec;
    const lastTo = Number(dp.getProperty('bank_last_to:' + k) || (i === 0 ? dp.getProperty('bank_last_to') : 0) || 0);
    const baseSec = found.changed ? startSec : importWindowFrom_(nowSec, startSec, lastTo);   // вікно без «⏳»: у ньому «банк скасував» діє для всіх чернеток, у розтягнутій частині лише для «⏳»
    const fromSec = found.changed ? startSec : importWindowFrom_(nowSec, start, lastTo);
    let items = null;
    try { items = fetchStatement_(token, a.id, fromSec, nowSec); } catch (e) { if (!got.length) throw e; fail = e; return; }
    got.push({ found: found, a: a, k: k, acc: acc, fromSec: fromSec, baseSec: Math.max(baseSec, fromSec), items: items });
  });
  got.forEach(x => {                                                       // комісія окремо: сума переказу та сама, що прийшла на другу картку
    x.exp = expandOps_(x.items, dp.getProperty('mono_fee_included:' + x.k) || dp.getProperty('mono_fee_included'));
    if (x.exp.learned) dp.setProperty('mono_fee_included:' + x.k, x.exp.learned);
  });
  const peersOf = me => got.filter(x => x !== me).reduce((all, x) => all.concat(x.exp.ops.filter(it => !it._fee && (isTransfer_(it) || ownText_(it.description)))
    .map(it => peerRow_(it, x.acc, dateOf, timeOf))), []);
  perfLap_('bank.get');
  const left = [], canWait = !pend || Number(pend.n || 0) < IMPORT_MORE_MAX, logged = got.length > 1 ? bankLogged_(ss) : null;
  let doneN = 0;
  got.forEach(x => {
    const found = x.found, a = x.a, k = x.k, acc = x.acc, fromSec = x.fromSec, items = x.items, exp = x.exp;
    if (doneN > 0 && canWait && Date.now() - runT0 > IMPORT_BUDGET_MS) { left.push(x); return; }   // часу лишилось мало: цей рахунок наступним запуском
    doneN++;
    const dayFrom = sec => { const d = Utilities.formatDate(new Date(sec * 1000), tz, 'yyyy-MM-dd'); return sec <= Utilities.parseDate(d + ' 00:00:00', tz, 'yyyy-MM-dd HH:mm:ss').getTime() / 1000 ? d : addDays_(d, 1); };
    const coverFrom = dayFrom(x.baseSec), coverHold = fromSec < x.baseSec ? dayFrom(fromSec) : null, whole = !found.changed && !items.partial;   // неповна виписка: «банк скасував» не робимо
    const bs = balanceShift_(items, a, dp.getProperty('mono_balance_mode:' + k) || dp.getProperty('mono_balance_mode'));
    if (bs.learned) dp.setProperty('mono_balance_mode:' + k, bs.learned);
    limitShifts_(exp.ops, bs.shift, null);                                 // версія 0.5.21 (B-29): ліміт на час операції (AD)
    const res = bankIngest_(ss, { acc: acc, items: exp.ops, pending: exp.skipped, dateOf: dateOf, timeOf: timeOf, balShift: bs.shift, src: 'mono', peers: got.length > 1 ? peersOf(x) : null, logged: logged,
      coverFrom: whole ? coverFrom : null, coverHold: whole ? coverHold : null, coverTo: whole ? today : null });
    const r = accReport_(acc, exp.ops, res, dateOf, today);
    r.fees = exp.fees;
    if (acc.kind === K_MAIN) {
      const own = (a.balance - a.creditLimit) / 100, limit = a.creditLimit / 100;
      r.checkpoints = upsertCheckpoints_(ss, checkpointPlan_(exp.ops, own, limit, days, dateOf));
      r.own = own; r.limit = limit;
    }
    mergeReport_(rep, r);
    dp.setProperty('bank_last_to:' + k, String(nowSec));
    perfLap_('bank.in');
  });
  if (left.length) {
    up.setProperty(IMPORT_MORE_PROP, JSON.stringify({ keys: left.map(x => x.k), n: (pend ? Number(pend.n || 0) : 0) + 1, t: nowSec }));
    rep.more = left.map(x => x.acc.name);
  } else if (up.getProperty(IMPORT_MORE_PROP)) up.deleteProperty(IMPORT_MORE_PROP);
  try { rep.savings = savingsSync_(ss, info.jars, { dep: rep.deps > 0 }); } catch (e) { rep.savings = null; }   // «💰 Накопичення»: залишки банок
  if (fail) throw fail;
  return rep;
}

/** Чиста функція: початок вікна виписки (с). Перекриття 1 доба; не довше 31 доби. */
function importWindowFrom_(nowSec, startSec, lastTo) {
  const from = lastTo ? Math.min(startSec, lastTo - 86400) : startSec;
  return Math.max(from, nowSec - MONO_MAX_SPAN + 60);
}

function fetchStatement_(token, accountId, fromSec, toSec) {
  const seen = {}, all = [], PAGES = 6;
  let to = toSec;
  for (let page = 0; page < PAGES; page++) {
    const items = monoFetch_(token, '/personal/statement/' + accountId + '/' + fromSec + '/' + to);
    items.forEach(it => { if (!seen[it.id]) { seen[it.id] = 1; all.push(it); } });
    if (items.length < 500) return all;
    to = items[items.length - 1].time;
    if (page < PAGES - 1) Utilities.sleep(61 * 1000);
  }
  all.partial = true;                                 // версія 0.5.29: шість повних сторінок: старіших операцій могло не вмістити
  return all;
}

/**
 * Версія 0.5.29 (B-41): найстаріша чернетка «⏳ в обробці» кожного рахунку за останні HOLD_MAX_DAYS днів: { назва рахунку ('': без назви, основна картка): 'рррр-мм-дд' }.
 * Імпорт питає виписку від цього дня, а не лише за три останні. Лише рядки з Mono. Читає тільки A:E і дані банку журналу.
 */
function holdOldest_(ss, today) {
  const sh = ss.getSheetByName(JOURNAL), out = {};
  if (!sh) return out;
  const tz = ss.getSpreadsheetTimeZone(), n = journalSpan_(ss, sh), from = addDays_(today, -HOLD_MAX_DAYS), y = colNum_(JC.bankId), w = colNum_(JC.acct) - y + 1;
  const a = sh.getRange(J_FIRST, 1, n, 5).getValues(), b = sh.getRange(J_FIRST, y, n, w).getValues();
  a.forEach((r, i) => {
    const id = String(b[i][0] || ''), e = String(r[4] || '');
    // лише чернетки: факт з «⏳» (скажімо, «Скасування … в обробці», яке банк так і лишає) уже пораховано, заради позначки довшу виписку не питаємо
    if (!id || srcOf_(id) !== 'mono' || String(r[3]).indexOf('⏳ в обробці') < 0 || e !== STATUS_DRAFT) return;
    const key = dateKey_(r[0], tz), name = String(b[i][w - 1] || '');
    if (!key || key < from || key > today) return;
    if (!out[name] || key < out[name]) out[name] = key;
  });
  return out;
}

/**
 * Чиста функція: операції банку → рядки для журналу. Операція з комісією стає двома: сума і окремий рядок комісії
 * (номер «…#fee»). Чи входить комісія в amount, визначаємо за залишком після операції; висновок запам'ятовується.
 */
function expandOps_(items, savedMode) {
  const skipped = items.filter(isPendingReversal_);
  const sorted = items.filter(it => !isPendingReversal_(it)).sort((a, b) => a.time - b.time);
  let mode = savedMode === 'так' || savedMode === 'ні' ? savedMode : '', learned = '';
  sorted.forEach((it, i) => {
    const fee = Number(it.commissionRate || 0), prev = sorted[i - 1];
    if (!fee || it.amount >= 0 || !prev || typeof it.balance !== 'number' || typeof prev.balance !== 'number') return;
    const delta = it.balance - prev.balance;
    if (Math.abs(delta - it.amount) <= 1) learned = 'так';
    else if (Math.abs(delta - (it.amount - fee)) <= 1) learned = 'ні';
  });
  if (learned) mode = learned;
  const included = mode !== 'ні', ops = [];
  let fees = 0;
  sorted.forEach(it => {
    const fee = Number(it.commissionRate || 0), bal = typeof it.balance === 'number' ? it.balance : null;
    if (!fee || it.amount >= 0) { ops.push(Object.assign({}, it, { _bal: bal })); return; }
    const total = included ? -it.amount : -it.amount + fee;
    ops.push(Object.assign({}, it, { amount: -(total - fee), commissionRate: 0, _feeSplit: fee, _bal: bal === null ? null : bal + fee }));
    ops.push({ id: it.id + '#fee', time: it.time, description: 'Комісія · ' + String(it.description || ''), mcc: it.mcc, amount: -fee,
      hold: it.hold, comment: '', _fee: true, _parent: it.id, _total: total, _bal: bal });
    fees++;
  });
  return { ops: ops, learned: learned && learned !== savedMode ? learned : '', mode: mode || '?', fees: fees, skipped: skipped };
}

/** Чиста функція: як перевести «залишок після операції» з виписки у ваш залишок (мінус: у кредиті). */
function balanceShift_(items, acc, saved) {
  const withBal = items.filter(it => typeof it.balance === 'number').sort((a, b) => a.time - b.time);
  const last = withBal[withBal.length - 1];
  let mode = saved === 'own' || saved === 'limit' ? saved : '', learned = '';
  if (last) {
    if (Math.abs(last.balance - acc.balance) <= 1) learned = 'limit';
    else if (Math.abs(last.balance - (acc.balance - acc.creditLimit)) <= 1) learned = 'own';
  }
  if (learned) mode = learned;
  return { shift: mode === 'own' ? 0 : Number(acc.creditLimit || 0), learned: learned && learned !== saved ? learned : '' };
}

const LIMIT_JUMP_MIN = 50000, LIMIT_JUMP_STEP = 10000;              // копійки: зміна ліміту від 500 ₴, кратна 100 ₴

/**
 * Чиста функція (версія 0.5.21, B-29): кредитний ліміт на час кожної операції, щоб «Банк: залишок після операції» (AD) був вашим залишком
 * тоді, а не залишком банку мінус нинішній ліміт. Банк пише залишок разом з лімітом, а ліміт змінювався: залишок стрибав без операції на круглу
 * суму (від 500 ₴, кратну 100 ₴). Назад від найновішої операції: такий стрибок між сусідніми операціями = зміна ліміту між ними.
 * ops: операції вікна (expandOps_, з _bal), кожній пише _shift (копійки). shift: ліміт на операції одразу після найновішої з ops (чи нинішній);
 * edge: { id, bal, amt } тієї операції (null: найновіша з ops остання). → { shift, edge } для старішого вікна (імпорт за період іде назад)
 */
function limitShifts_(ops, shift, edge) {
  const jump = j => Math.abs(j) >= LIMIT_JUMP_MIN && Math.abs(j) % LIMIT_JUMP_STEP === 0;
  const list = chainOrder_((ops || []).filter(it => typeof it._bal === 'number'));
  let next = edge || null, cur = Number(shift) || 0;
  for (let i = list.length - 1; i >= 0; i--) {
    const it = list[i];
    if (next && next.id === String(it.id)) { it._shift = cur; continue; }   // та сама операція на межі вікон
    if (next) { const j = next.bal - it._bal - next.amt; if (jump(j)) cur -= j; }
    it._shift = cur;
    next = { id: String(it.id), bal: it._bal, amt: Number(it.amount) || 0 };
  }
  return { shift: cur, edge: next };
}

/**
 * Версія 0.5.21 (B-29, крок 49): AD у рядках журналу, записаних раніше (банк мінус нинішній на той момент ліміт), назад від найновішого рядка
 * кожного рахунку: круглий стрибок AD без операції (від 500 ₴, кратний 100 ₴) = зміна ліміту між рядками. Рядки з правильним AD не змінюються.
 * → { n: скільки рядків змінено, jumps: [[дата першого рядка після зміни, ₴]] }
 */
function adLimitFix_(ss) {
  const sh = ss.getSheetByName(JOURNAL), out = { n: 0, jumps: [] };
  if (!sh) return out;
  const tz = ss.getSpreadsheetTimeZone(), by = {};
  const tOf = (o, b) => {
    if (Number(o.ord) > 0) return Math.floor(Number(o.ord) / 1000);
    const m = /^(\d\d)\.(\d\d)\.(\d{4}) (\d\d):(\d\d)$/.exec(String(b[4] || ''));
    return m ? Math.floor(Utilities.parseDate(m[3] + '-' + m[2] + '-' + m[1] + ' ' + m[4] + ':' + m[5] + ':00', tz, 'yyyy-MM-dd HH:mm:ss').getTime() / 1000) : 0;
  };
  readJournal_(ss).forEach(o => {
    const b = o.bank || [];
    if (!b[0] || typeof b[5] !== 'number' || typeof b[2] !== 'number') return;
    const t = tOf(o, b);
    if (!t) return;
    const k = o.kind === K_MAIN ? '' : o.acct;
    (by[k] = by[k] || []).push({ id: String(b[0]), time: t, amount: Math.round(b[2] * 100), _bal: Math.round(b[5] * 100), o: o });
  });
  const rng = sh.getRange(J_FIRST, colNum_(JC.bankBal), J_LAST - J_FIRST + 1, 1), vals = rng.getValues();
  Object.keys(by).forEach(k => {
    const ops = chainOrder_(by[k]);
    limitShifts_(ops, 0, null);
    ops.forEach((x, i) => {
      if (i && x._shift !== ops[i - 1]._shift) out.jumps.push([x.o.key, (x._shift - ops[i - 1]._shift) / 100]);
      const v = round2_((x._bal - x._shift) / 100);
      if (Math.abs(v - x.o.bank[5]) >= 0.005) { vals[x.o.row - J_FIRST][0] = v; out.n++; }
    });
  });
  if (out.n) rng.setValues(vals);
  return out;
}

/** Чиста функція: операції за часом; однакового часу: ланцюжком залишків (залишок попередньої + сума = залишок наступної). */
function chainOrder_(ops) {
  const a = ops.slice().sort((x, y) => x.time - y.time), out = [];
  const after = (x, p) => !!p && Math.abs(x._bal - (Number(x.amount) || 0) - p._bal) <= 1;
  for (let i = 0; i < a.length;) {
    let k = i;
    while (k < a.length && a[k].time === a[i].time) k++;
    const g = a.slice(i, k);
    while (g.length) {
      let at = g.findIndex(x => after(x, out[out.length - 1]));
      if (at < 0) at = g.findIndex(x => !g.some(y => y !== x && after(x, y)));   // перша в групі: не йде після жодної іншої з неї
      out.push(g.splice(Math.max(0, at), 1)[0]);
    }
    i = k;
  }
  return out;
}

/** Чиста функція: залишок на початок кожного з днів = залишок зараз − операції від цього дня. */
function checkpointPlan_(items, ownNow, limit, days, dateOf) {
  return days.map(day => {
    const after = items.filter(it => dateOf(it) >= day).reduce((s, it) => s + it.amount, 0) / 100;
    return { key: day, own: round2_(ownNow - after), limit: round2_(limit) };
  });
}

/** Контрольні точки на «Залишках банку»: оновлює наявну дату або пише в перший вільний рядок. */
function upsertCheckpoints_(ss, cps) {
  const sh = ss.getSheetByName(CP_SHEET), tz = ss.getSpreadsheetTimeZone();
  const vals = sh.getRange(CP_FIRST, 1, CP_LAST - CP_FIRST + 1, 3).getValues(), keys = vals.map(v => dateKey_(v[0], tz));
  return cps.map(cp => {
    let i = keys.indexOf(cp.key);
    const old = i >= 0 ? vals[i] : null;
    if (old && old[1] !== '' && old[2] !== '' && Math.abs(Number(old[1]) - cp.own) < 0.005 && Math.abs(Number(old[2]) - cp.limit) < 0.005)
      return { key: cp.key, own: cp.own, limit: cp.limit, state: 'без змін' };
    if (i < 0) {
      i = keys.findIndex((k, j) => k === '' && vals[j][1] === '' && vals[j][2] === '');
      if (i < 0) return { key: cp.key, state: '⚠️ немає місця' };
      keys[i] = cp.key;
    }
    sh.getRange(CP_FIRST + i, 1, 1, 3).setValues([[Utilities.parseDate(cp.key, tz, 'yyyy-MM-dd'), cp.own, cp.limit]]);
    vals[i] = [cp.key, cp.own, cp.limit];
    return { key: cp.key, own: cp.own, limit: cp.limit, state: old ? 'оновлено (було ' + old[1] + ')' : 'додано' };
  });
}

/* ---------- звіти про імпорт ---------- */

function importSummary_(r) {
  return 'нових операцій ' + r.drafts + (r.transfers ? ' (переказів ' + r.transfers + ')' : '') + (r.uncategorized ? ', без категорії ' + r.uncategorized : '') +
    (r.facts ? ' · одразу «✅ факт» ' + r.facts : '') + (r.promoted ? ' · чернеток стало «✅ факт» ' + r.promoted : '') + (r.plans ? ' · закрито планів ' + r.plans : '') + (r.partial ? ' · частково ' + r.partial : '') + (r.pairs ? ' · між своїми ' + r.pairs : '') + (r.paired ? ' · старих переказів стало «між своїми» ' + r.paired : '') + (r.learned ? ' · за історією ' + r.learned : '') + (r.refunds ? ' · повернень ' + r.refunds : '') + (r.parts ? ' · частинами ' + r.parts : '') + (r.saves ? ' · накопичення ' + r.saves : '') + (r.recat ? ' · за правилами ' + r.recat : '') +
    ' · ваших рядків знайдено ' + r.matched + (r.other ? ' · з іншого джерела ' + r.other : '') + (r.lost ? ' · ⚠️ не вмістилось ' + r.lost : '') +
    (r.changed ? ' · ⚠️ розбіжностей сум ' + r.changed : '') + ((r.errors || []).length ? ' · ⚠️ ' + r.errors.join('; ') : '');
}

function importReport_(r) {
  const lines = ['Рахунки: ' + esc_(r.accounts.filter((a, i, x) => x.indexOf(a) === i).join(', ') || 'немає') + '. Операцій у виписках: ' + r.seen + '.',
    '<b>Нових операцій: ' + r.drafts + '</b>' + (r.transfers ? ': з них переказів (червоні): <b>' + r.transfers + '</b>' : '') +
      (r.uncategorized ? ', без категорії: <b>' + r.uncategorized + '</b>' : '') + '.',
    'Ваших рядків знайдено у виписці (без дубля): <b>' + r.matched + '</b>.' + (r.other ? ' Уже були з іншого джерела: <b>' + r.other + '</b>.' : '')];
  if (r.facts) lines.push('Одразу «✅ факт» (категорію визначено): <b>' + r.facts + '</b>. Вимкнути: «' + SETTINGS_SHEET + '», B35.');
  if (r.plans || r.partial) lines.push('Закрито планів («Регулярні»): <b>' + r.plans + '</b>' + (r.partial ? ', частково: <b>' + r.partial + '</b>' : '') +
    ': факт з банку окремим рядком з категорією плану, план лишився сірим «' + STATUS_DONE + '» (для «' + PF_SHEET + '»).' + ((r.planDone || []).length ? '<br>' + r.planDone.slice(0, 10).map(x => '✓ ' + esc_(x)).join('<br>') : ''));
  (r.planMiss || []).slice(0, 6).forEach(x => lines.push('💡 ' + esc_(x) + '.'));
  if ((r.payees || []).length) lines.push('🔁 Запам\'ятав отримувача («' + REG_SHEET + '», колонка ' + RC.bank + ' «Назва в банку»): ' + esc_(r.payees.join('; ')) +
    '. Наступні перекази йому закриватимуть план і за іншої суми (до подвійної); не той: виправте чи зітріть.');
  if ((r.shared || []).length) lines.push('ℹ️ Отримувача не запам\'ятовую, бо йому ви платите не лише за цей план: ' + esc_(r.shared.join('; ')) +
    '. Такі перекази й далі підбираю за сумою і словами з коментаря.');
  if (r.pairs) lines.push('Між своїми рахунками (пара сум на двох рахунках): <b>' + r.pairs + '</b>' + (r.paired ? '; переказів, що вже були в журналі й тепер теж «між своїми»: <b>' + r.paired + '</b>' : '') + '.');
  if (r.learned) lines.push('Категорія за історією (≥ 3 рази й ≥ 80 % однаково): <b>' + r.learned + '</b>.');
  if (r.refunds) lines.push('↩ Повернень за покупки: <b>' + r.refunds + '</b>: мінусом у категорії покупки (витрати категорії зменшились).');
  if (r.saves) lines.push('🫙 Свої банки й депозит: <b>' + r.saves + '</b>: накопичення, не витрата (поповнення в «' + SAVE_CAT + '» чи в план накопичень поруч, ' +
    'зняття мінусом). Скільки де: «' + REG_SHEET + '», «💰 Накопичення».');
  if (r.savings && (r.savings.added || []).length) lines.push('💰 Нові банки в «Накопиченнях» («' + REG_SHEET + '»): <b>' + esc_(r.savings.added.join(', ')) +
    '</b>. Не потрібна: «' + SAV_OFF + '» у колонці «Де».');
  if (r.savings && r.savings.dep) lines.push('💰 Депозит: рядок «' + SAV_DEP_NAME + '» у «Накопиченнях» («' + REG_SHEET + '»), скільки на ньому впишіть самі.');
  if (r.recat) lines.push('🏷 Старі чернетки отримали категорію за правилами: <b>' + r.recat + '</b>.');
  if (r.rate) lines.push('💳 Комісія за переказ з ліміту за видом картки: <b>' + String(Math.round(r.rate * 1000) / 10).replace('.', ',') + ' %</b> («Налаштування», B10).');
  if (r.parts) lines.push('💳 Платежів частинами й за розстрочками: <b>' + r.parts + '</b> (рахуються в «Сплачено» на «' + REG_SHEET + '», колонка ' + RC.paid + ').');
  if ((r.partsNew || []).length) lines.push('💳 Нова покупка частинами на «' + REG_SHEET + '»: <b>' + esc_(r.partsNew.join(', ')) +
    '</b>. Впишіть суму покупки в «Суму всього» (колонка ' + RC.total + '): тоді будуть плани до останнього платежу, графік, прогрес і ліміт.' +
    ((r.partsUnsure || []).length ? ' День платежу (D) узято з дати оплати, перевірте його: ' + esc_(r.partsUnsure.join(', ')) + '.' : '') +
    ((r.partsSwap || []).length ? ' Місце звільнили приклади з «ні»: ' + esc_(r.partsSwap.join(', ')) + '.' : ''));
  if ((r.partsLost || []).length) lines.push('⚠️ ' + partsLostText_(r.partsLost));
  if ((r.archived || []).length) lines.push('🗄 На «' + REG_SHEET + '» бракувало місця: борги, закриті понад ' + REG_ARCH_DAYS + ' днів тому, переїхали на аркуш «' + REG_ARCH_SHEET + '»: <b>' +
    esc_(r.archived.join(', ')) + '</b>.');
  if ((r.partsGone || []).length) lines.push('↩ Mono повернув перший платіж, покупку частинами скасовано: <b>' + esc_(r.partsGone.join(', ')) + '</b> (рядок з «' + REG_SHEET + '» прибрано).');
  if ((r.partsKept || []).length) lines.push('↩ Mono повернув перший платіж: <b>' + esc_(r.partsKept.join(', ')) + '</b>. Рядок з вашою «Сумою всього» лишився: покупку скасовано, поставте «ні» чи видаліть його.');
  if ((r.partsClosed || []).length) lines.push('✓ Повністю погашено: <b>' + esc_(r.partsClosed.join(', ')) + '</b> (на «' + REG_SHEET + '» «Закрито»).');
  loanLines_(r).concat(ownInLines_(r, true)).forEach(x => lines.push(x));
  r.notes.forEach(n => lines.push('ℹ️ ' + esc_(n) + '.'));
  (r.errors || []).forEach(n => lines.push('⚠️ ' + esc_(n)));
  if (r.fees) lines.push('Комісій окремими рядками «' + CAT_FEE + '»: ' + r.fees + '.');
  if (r.updated) lines.push('Уточнено суму в чернетках (операції «в обробці»): ' + r.updated + '.');
  if (r.redated) lines.push('Уточнено дату в чернетках: ' + r.redated + '.');
  if (r.vanished) lines.push('Прибрано чернеток, які банк скасував: ' + r.vanished + ' (деталі на аркуші «' + BANK_SHEET + '»).');
  if (r.promoted) lines.push('⏳ Банк провів операції «в обробці»: чернеток стало «' + STATUS_FACT + '»: <b>' + r.promoted + '</b>.');
  if (r.settled) lines.push('⏳ «В обробці» завершилось, а категорії ще немає: <b>' + r.settled + '</b>. Оберіть категорію в чернетці, і вона стане «' + STATUS_FACT + '».');
  if ((r.stale || []).length) lines.push('⏳ «в обробці» понад ' + HOLD_MAX_DAYS + ' день: позначку знято: <b>' + esc_(r.stale.slice(0, 6).join('; ')) + (r.stale.length > 6 ? '; … ще ' + (r.stale.length - 6) : '') +
    '</b>. За такий час банк операцію вже провів. Якщо її скасовано (у застосунку банку її немає), видаліть рядок.');
  if (r.skipped) lines.push('Пропущено «Скасування … в обробці»: ' + r.skipped + '.');
  if (r.changed) lines.push('⚠️ Розбіжність суми з підтвердженим рядком: ' + r.changed + ': деталі на аркуші «' + BANK_SHEET + '».');
  if (r.lost) lines.push('⚠️ Не вмістилось у журнал: ' + r.lost + ': потрібні вільні рядки.');
  if ((r.more || []).length) lines.push('⏳ За один запуск не встиг (Google дає скрипту 6 хвилин): <b>' + esc_(r.more.join(', ')) + '</b>. За розкладом таблиця доробить сама за хвилину; ' +
    'запускали вручну: запустіть «🏦 Імпорт з банку зараз» ще раз.');
  if (r.checkpoints.length) lines.push('<b>Контрольні точки основної картки (на початок дня / ліміт):</b><br>' + r.checkpoints.map(c =>
    dd_(c.key) + ': ' + (c.own !== undefined ? money_(c.own) + ' / ' + money_(c.limit) : '') + ': ' + esc_(c.state)).join('<br>'));
  if (r.own !== null) lines.push('Зараз на основній картці: ' + money_(r.own) + (r.limit ? ' (ліміт ' + money_(r.limit) + ')' : '') + '.');
  return lines;
}

/** Версія 0.5.26 (B-46): позики на картку й погашення без назви, для яких боргу в таблиці немає (HTML, рядками). */
function loanLines_(r) {
  const fill = 'впишіть на «' + REG_SHEET + '» платіж (C), день (D) і скільки всього віддати з комісією (L): Mono → «Кредити»', out = [];
  // версія 0.5.27 (B-62): платіж і суму з комісією за минулими позиками таблиця ставить сама й просить звірити
  const est = x => 'платіж ' + (x.monthly > 0 ? money_(x.monthly) + (x.n ? ' × ' + x.n : '') + ', ' : '') + 'разом з комісією ' + money_(x.total) + ' (≈ за вашими минулими позиками: звірте з Mono → «Кредити»' +
    (x.monthly > 0 ? '' : '; платіж (C) впишіть самі чи його впише перше погашення') + ')';
  (r.loans || []).forEach(x => out.push('💳 «' + LOAN_NAME + '» ' + money0_(x.abs) + ' (' + dd_(x.key) + '): позика, у «мої» не йде. ' + (x.have ? 'Її рядок «' + esc_(x.name) + '» на «' + REG_SHEET + '» уже є.' :
    'Рядок боргу <b>' + esc_(x.name) + '</b>: ' + (x.total > 0 ? est(x) + '.' : fill + '. Доти прогноз її не бачить.'))));
  // версія 0.5.27 (B-61): «Кредит готівкою на N днів»
  (r.cash || []).forEach(x => out.push('💵 «' + esc_(x.name) + '» ' + money0_(x.abs) + ' (' + dd_(x.key) + '): позика, у «мої» не йде. ' + (x.have ? 'Відкритий рядок <b>' + esc_(x.name) + '</b> на «' + REG_SHEET +
    '» став більшим на цю суму.' : (x.again ? 'Рядок <b>' + esc_(x.name) + '</b> (попередню таку позику повернуто) тепер про цю' : 'Рядок боргу <b>' + esc_(x.name) + '</b>') + ': план на ' + dd_(x.due) + ': ' +
    money_(round2_(x.abs + x.fee)) + (x.fee > 0 ? ' (тіло й відсотки за ' + x.days +
    ' дн. за ставкою минулої позики)' : ' (лише тіло; відсотки за ' + x.days + ' дн. впише перше списання банку)') + '. Не погасите: строк сам перейде на наступні ' + x.days + ' дн.')));
  if ((r.partsFees || []).length) out.push('💵 ' + esc_(r.partsFees.join(', ')) + ': відсотки за період (' + RC.fee + ') узято з першого списання банку.');
  if ((r.partsFill || []).length) out.push('💳 ' + esc_(r.partsFill.join(', ')) + ': платіж (C) узято з погашення; перевірте «Суму всього» (' + RC.total + '): вона має бути з комісією.');
  (r.noDebt || []).slice(0, 4).forEach(x => out.push(x.kind === 'final' ? 'ℹ️ «Повне погашення» ' + money0_(x.abs) + ' (' + dd_(x.key) + '): такого боргу на «' + REG_SHEET + '» не було.' :
    '⚠️ Погашення ' + money0_(x.abs) + ' (' + dd_(x.key) + ') без назви, а такого боргу на «' + REG_SHEET + '» немає, тож прогноз його не бачить. Додайте рядок з видом «' + RK.inst +
    '»: платіж (C), день (D), скільки ще віддати (' + RC.total + ').'));
  return out;
}

/** Версія 0.5.26 (B-36): гроші зі своїх рахунків, яких немає в таблиці: пішли в «мої» чи чекають вашої відповіді (HTML, рядками). long: вікно, не Telegram. */
function ownInLines_(r, long) {
  const all = r.ownIn || [], one = x => dd_(x.key) + ' ' + money0_(x.abs) + ' «' + esc_(x.desc) + '»', mine = all.filter(x => !x.ask), out = [];
  const list = mine.slice(0, 6).map(one).join('; ') + (mine.length > 6 ? '; … ще ' + (mine.length - 6) : '');
  if (mine.length) out.push(long ? '↔ Зі своїх рахунків, яких немає в таблиці, у «мої»: <b>' + list + '</b> («' + CAT_FROM_OWN + '»). ' + (mine.some(x => OWN_CARD_RE.test(x.desc)) ?
    'Підключите ту картку («🚀 Підключення», крок 1): такі перекази стануть «між своїми», а покупки з неї теж порахуються.' : '') : '↔ Зі своїх рахунків у «мої»: ' + list);
  all.filter(x => x.ask).slice(0, 5).forEach(x => out.push('💡 «' + esc_(x.desc) + '» ' + money0_(x.abs) + ' (' + dd_(x.key) + '): ваші гроші чи позика? Поки що не в «моїх». Ваші: категорія «' + CAT_FROM_OWN +
    '»; розстрочка чи позика: «' + CAT_LOAN_IN + '» і рядок боргу на «' + REG_SHEET + '».'));
  return out;
}

/** Версія 0.5.25 (B-35): новим покупкам частинами не вистачило рядка на «Регулярних» (HTML). */
function partsLostText_(names) {
  return 'Нова покупка частинами без рядка: <b>' + esc_(names.join(', ')) + '</b>. На «' + REG_SHEET + '» зайняті всі ' + (REG_LAST - REG_FIRST + 1) +
    ' рядків, тож у боргах і прогнозі її немає. Очистіть непотрібний рядок (скажімо, закритий борг), і таблиця додасть її сама.';
}

/** Рядки про покупки частинами, позики й гроші зі своїх рахунків (HTML): спільні для Telegram після імпорту й, з версії 0.5.29 (B-73), підсумку імпорту за період. */
function partsLoanLines_(r) {
  const lines = [];
  if ((r.partsNew || []).length) lines.push('💳 Нова покупка частинами: ' + esc_(r.partsNew.join(', ')) + ': впишіть «Суму всього» на «' + REG_SHEET + '» (' + RC.total + ')' +
    ((r.partsUnsure || []).length ? ' і перевірте день платежу (D)' : '') + '.');
  if ((r.partsLost || []).length) lines.push('⚠️ ' + partsLostText_(r.partsLost));
  if ((r.partsGone || []).length) lines.push('↩ Покупку частинами скасовано (Mono повернув перший платіж): ' + esc_(r.partsGone.join(', ')) + '.');
  if ((r.partsKept || []).length) lines.push('↩ Mono повернув перший платіж «' + esc_(r.partsKept.join('», «')) + '»: покупку скасовано, поставте рядку «ні».');
  if ((r.partsClosed || []).length) lines.push('✓ Повністю погашено: ' + esc_(r.partsClosed.join(', ')));
  loanLines_(r).concat(ownInLines_(r, false)).forEach(x => lines.push(x));
  return lines;
}

/**
 * Версія 0.5.29 (B-73): рядки вікна імпорту за період у підсумок роботи (rep.notes). Підсумок живе у властивості користувача (до 9 КБ), тому не більше
 * PERIOD_NOTES рядків і PERIOD_NOTES_LEN знаків; решта: одним рядком «ще N».
 */
const PERIOD_NOTES = 12, PERIOD_NOTES_LEN = 3500;
function periodNotes_(rep, lines) {
  const have = rep.notes || [];
  let more = rep.notesMore || 0, size = have.join('').length;
  lines.forEach(x => {
    if (have.indexOf(x) >= 0) return;
    if (have.length >= PERIOD_NOTES || size + x.length > PERIOD_NOTES_LEN) { more++; return; }
    have.push(x); size += x.length;
  });
  rep.notes = have; rep.notesMore = more;
  return rep;
}
/** Рядки підсумку з приміток (HTML). */
function periodNoteLines_(rep) {
  const n = (rep || {}).notes || [], more = (rep || {}).notesMore || 0;
  return n.concat(more ? ['… і ще ' + more + ': деталі на аркуші «' + BANK_SHEET + '» і в «' + REG_SHEET + '».'] : []);
}

/** Повідомлення в Telegram після імпорту за розкладом. */
function importText_(ss, r, meta, box) {
  const ops = r.newOps || [], today = todayKey_(ss);
  let own = null, rows = [];
  try { SpreadsheetApp.flush(); own = mainByLabel_(ss)('Доступно моїх сьогодні'); rows = readJournal_(ss).filter(o => !o.blank); if (box) box.rows = rows; } catch (e) { /* без цього */ }
  // версія 0.5.26: перекази між своїми картками не «списано» й не «надійшло»
  reportRefresh_(r, rows);
  const move = o => o.cat === CAT_OWN_MOVE, moves = ops.filter(move).length, mv = rows.filter(o => o.key === today && o.c === CAT_OWN_MOVE && o.bank && o.bank[0]).map(o => Number(o.bank[2]) || 0);
  const out = ops.filter(o => o.amt < 0 && !move(o)).reduce((x, o) => x - o.amt, 0), inc = ops.filter(o => o.amt > 0 && !move(o)).reduce((x, o) => x + o.amt, 0);
  const t0 = r.todayOps || { out: 0, inc: 0, n: 0 }, sumOf = f => mv.filter(f).reduce((x, y) => x + Math.abs(y), 0);
  const t = { out: Math.max(0, round2_(t0.out - sumOf(y => y < 0))), inc: Math.max(0, round2_(t0.inc - sumOf(y => y > 0))), n: Math.max(0, t0.n - mv.length) };
  const signed = x => (x > 0 ? '+' : '') + money0_(x), many = r.accounts.filter((a, i, x) => x.indexOf(a) === i).length > 1;
  const lines = ['🏦 <b>Банк · ' + meta.at + '</b> ✓' + (meta.attempt ? ' (з ' + (meta.attempt + 1) + '-ї спроби)' : '')];
  lines.push(ops.length ? 'Нових операцій: <b>' + ops.length + '</b>' + (out ? ' · списано <b>' + money0_(out) + '</b>' : '') +
    (inc ? ' · надійшло <b>' + money0_(inc) + '</b>' : '') + (moves ? ' · між своїми ' + moves : '') : 'Нових операцій немає.');
  ops.slice(0, 10).forEach(o => lines.push('• ' + (o.key && o.key !== today ? dd_(o.key) + ' ' : '') + esc_(o.time) + ' ' + esc_(o.cat || 'без категорії') +
    ' <b>' + signed(o.amt) + '</b>' + (o.desc ? ': ' + esc_(String(o.desc).slice(0, 32)) : '') + (many ? ' (' + esc_(o.acc) + ')' : '')));
  if (ops.length > 10) lines.push('• … ще ' + (ops.length - 10));
  lines.push('📆 Сьогодні: списано <b>' + money0_(t.out) + '</b>' + (t.inc ? ', надійшло ' + money0_(t.inc) : '') + ' (' + t.n + ' опер.)');
  if (r.own !== null) lines.push((own !== null ? '💚 Мої: <b>' + money0_(own) + '</b> · ' : '') + '💳 на основній картці <b>' + money0_(r.own) + '</b>' +
    (r.limit ? ' (з лімітом доступно ' + money0_(Number(r.own) + Number(r.limit)) + ')' : ''));
  const oth = (r.bal || []).filter(x => x.kind !== K_MAIN);              // версія 1.0.1 (П-5): решта рахунків; гроші ФОП ще не «мої»
  if (oth.length) lines.push('👛 Інші рахунки: ' + oth.map(x => esc_(x.name) + ' ' + money0_(x.own) + (x.kind === K_FOP ? ' (ще не «мої»)' : '')).join(' · '));
  const bud = budgetLines_(ss, rows, ops.map(o => o.cat).filter(Boolean));
  if (bud.length) lines.push(bud.map(x => x.text).join('\n'));
  const drafts = draftsFrom_(ss, rows).length;                           // версія 0.6.0 (B-50): від старту обліку, як у шапці й зранку
  if (drafts) lines.push('🏦 Чернетки чекають «✅ факт»: <b>' + drafts + '</b>');
  if (r.facts || r.promoted) lines.push(r.facts ? '✅ Одразу факт: ' + r.facts + (r.promoted ? ' · банк провів, чернеток стало фактом: ' + r.promoted : '') : '✅ Банк провів, чернеток стало фактом: ' + r.promoted);
  if (r.paired) lines.push('↔ Старих переказів стало «між своїми»: ' + r.paired);
  if (r.plans || r.partial) {
    const done = r.planDone || [];
    lines.push('✓ Закрито планів: ' + r.plans + (r.partial ? ', частково ' + r.partial : '') + (done.length ? ': ' + esc_(done.slice(0, 4).join('; ')) + (done.length > 4 ? '; …' : '') : ''));
  }
  (r.planMiss || []).slice(0, 3).forEach(x => lines.push('💡 ' + esc_(x)));
  if ((r.payees || []).length) lines.push('🔁 Запам\'ятав отримувача: ' + esc_(r.payees.join('; ')));
  if ((r.shared || []).length) lines.push('ℹ️ Отримувача не запам\'ятовую (йому платите не лише за цей план): ' + esc_(r.shared.join('; ')));
  if (r.refunds) lines.push('↩ Повернень за покупки: ' + r.refunds);
  // версія 0.5.29 (B-41): «в обробці», яке завершилось, скасоване банком і надто давнє
  if (r.settled) lines.push('⏳ Банк провів, а категорії ще немає: ' + r.settled + ': оберіть категорію.');
  if (r.vanished) lines.push('🧹 Банк скасував операції, чернеток прибрано: ' + r.vanished + '.');
  if ((r.stale || []).length) lines.push('⏳ «В обробці» понад ' + HOLD_MAX_DAYS + ' день, позначку знято: ' + esc_(r.stale.slice(0, 3).join('; ')) + (r.stale.length > 3 ? '; …' : '') + '.');
  partsLoanLines_(r).forEach(x => lines.push(x));
  if (r.transfers) lines.push('↔ Нових переказів: ' + r.transfers + ': оберіть категорію.');
  (r.errors || []).forEach(e => lines.push('⚠️ ' + esc_(e)));
  if (r.lost) lines.push('⚠️ Не вмістилось у журнал: ' + r.lost + '.');
  if (r.changed) lines.push('⚠️ Сума в банку не збігається з вашим рядком: ' + r.changed + ': деталі на аркуші «' + BANK_SHEET + '».');
  if ((r.more || []).length) lines.push('⏳ За один запуск не встиг: ' + esc_(r.more.join(', ')) + ': дороблю за хвилину.');   // версія 0.5.29 (B-69)
  return lines.join('\n');
}

/** Стан імпорту для «🩺 Стан таблиці». */
function bankStatusLines_(ss) {
  const tz = ss.getSpreadsheetTimeZone(), up = PropertiesService.getUserProperties(), dp = PropertiesService.getDocumentProperties();
  const fmt = iso => iso ? Utilities.formatDate(new Date(iso), tz, 'dd.MM.yyyy HH:mm') : 'ще не було';
  const sched = ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === TRG.imp).length;
  const lines = ['Mono (ваш акаунт): ' + (up.getProperty('mono_token') ? '<b>підключено</b>: ' + esc_(savedCardLabel_()) : 'не підключено'),
    'ПриватБанк для ФОП (ваш акаунт): ' + (up.getProperty('pb_token') ? '<b>підключено</b>: ' + esc_(privatAccs_().map(a => a.name).join(', ')) : 'не підключено'),
    'Рахунки в таблиці: ' + esc_(accList_(ss).map(a => a.name + ' (' + a.kind + (a.who ? ', ' + a.who : '') + ')').join('; ') || 'ще немає'),
    'Імпорт за розкладом (ваш): <b>' + (sched ? IMPORT_SLOTS : 'вимкнено') + '</b>' + (sched ? (tgReady_() ? ', після кожного: Telegram' : ', Telegram не підключено') : ''),
    'Останній успішний імпорт: <b>' + fmt(dp.getProperty('bank_last_ok')) + '</b>'];
  const hist = impHist_(null).slice(-8).reverse();
  if (hist.length) lines.push('<b>Запуски за розкладом</b> (новіші зверху):<br>' + hist.map(h => fmt(h.t) + ': ' +
    (h.ok ? '✓ нових ' + (h.n || 0) : '⚠️ ' + esc_(h.msg || 'помилка')) + (h.try > 1 ? ' (спроба ' + h.try + ')' : '') +
    (h.tg && h.tg !== 'ok' ? ' · Telegram: ' + esc_(h.tg) : '')).join('<br>'));
  const errAt = dp.getProperty('bank_last_error_at');
  if (dp.getProperty('bank_last_error') && errAt && errAt >= (dp.getProperty('bank_last_ok') || '')) lines.push('⚠️ Остання помилка (' + fmt(errAt) + '): ' + esc_(dp.getProperty('bank_last_error')));
  return lines.concat(periodStatusLines_(ss));
}
