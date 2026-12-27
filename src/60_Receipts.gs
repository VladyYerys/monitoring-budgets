/** 60_Receipts.gs: модуль «🧾 Чеки»: покупки їжі з «Журналу» знаходять свої чеки у Варенику, а біля суми видно «🧾 20 товарів» (версія 1.0.2). */

/*
 * Банк знає, скільки й де витрачено, а чек знає, на що саме. Вареник (бот у Telegram, який читає чеки) дістає з таблиці лише покупки категорії «Продукти» і шукає до них чеки.
 * Типово вимкнено, без нього нічого не змінюється. Увімкнути: «🚀 Підключення», крок 5; таблиця попросить ключ (Вареник → Профіль → «Ключ для таблиці бюджету»).
 *   Туди      дата й час, сума, назва магазину і відбиток номера операції (сам номер не йде). Переказ людині: замість імені слово «Переказ».
 *   Ніколи    токени, залишки, рахунки й картки, інші категорії, коментарі, «хто», плани.
 *   Назад     скільки товарів у чеку і до трьох груп: примітка «🧾 …» до суми в «Журналі». Рядків не додаємо й не ділимо, вашої примітки не чіпаємо.
 *   Коли      після кожного імпорту з банку, один запит: уперше все, що є (до RCT_MAX покупок), далі останні RCT_DAYS днів.
 *   Збій      імпорту не заважає: причина в «🩺 Стан таблиці», наступна спроба з наступним імпортом.
 *   Вимкнули  покупки у Варенику стираються, ключ і примітки теж.
 * Ключ лежить у налаштуваннях скрипта вашого Google-акаунта (UserProperties), як і токени банків. У сім'ї обмінюється той, хто вписав ключ.
 */

const RCT_MOD = 'receipts', RCT_T = '🧾 Чеки', RCT_CAT = 'Продукти', RCT_MARK = '🧾 ';
const RCT_API = 'https://basket.vladyyerys.com/api/v1/public/table/purchases';
const RCT_DAYS = 45, RCT_MAX = 400;
const RCT_LATE_MS = 280 * 1000;                                          // пізніше від початку запуску обмін не починаємо: Google обриває запуск на шостій хвилині
const RCT_KEY = 'vrk_key', RCT_LAST = 'rct_last', RCT_FIRST = 'rct_first';   // ключ (UserProperties); останній обмін; перший день з банку, про який Вареник уже знає
const RCT_WHY = { 401: 'ключ більше не діє: створіть новий (Вареник → Профіль), зніміть і знову поставте галочку модуля',
  402: 'обмін входить у «Вареник зі сметаною»', 403: 'обмін ще на пробі в автора, для інших його не відкрито', 429: 'забагато запитів: спробую з наступним імпортом' };

function rctKey_() { return PropertiesService.getUserProperties().getProperty(RCT_KEY) || ''; }
function rctMine_(note) { return String(note || '').indexOf(RCT_MARK) === 0; }

/* ---------- що надсилаємо ---------- */

/** Час операції з колонки AC («05.11.2026 12:30»); виписка без часу: полудень дня рядка. */
function rctMoment_(v, key, tz) {
  if (isDate_(v)) return v;
  const m = /(\d\d)\.(\d\d)\.(\d{4})\s+(\d\d):(\d\d)/.exec(String(v || ''));
  return Utilities.parseDate(m ? m[3] + '-' + m[2] + '-' + m[1] + ' ' + m[4] + ':' + m[5] + ':00' : key + ' 12:00:00', tz, 'yyyy-MM-dd HH:mm:ss');
}

/** Чиста функція: назва магазину без номерів карток і телефонів; переказ людині без імені. */
function rctShop_(desc, mcc) {
  if (isTransfer_({ description: desc, mcc: mcc })) return 'Переказ';
  return String(desc || '').replace(/\+?\d[\d \-*•]{6,}\d/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
}

/** Покупки їжі з банку від найновішої: [{ id, key, at, amount (повернення: мінус), shop }]. Без «⏳ в обробці» (сума ще зміниться), планів і рахунку ФОП. */
function rctRows_(rows, tz) {
  return rows.filter(o => !o.blank && o.key && o.c === RCT_CAT && o.bank && o.bank[0] && Number(o.bank[2]) && !isPlan_(o.e) && !isDone_(o.e) && o.kind !== K_FOP && o.d.indexOf('⏳') < 0)
    .map(o => {
      const at = rctMoment_(o.bank[4], o.key, tz);
      return { id: String(o.bank[0]), key: Utilities.formatDate(at, tz, 'yyyy-MM-dd'), at: at, amount: round2_(-Number(o.bank[2])), shop: rctShop_(o.bank[1], o.bank[3]) };
    }).sort((a, b) => b.at.getTime() - a.at.getTime());
}

/**
 * Чиста функція: з якого дня й що надіслати. first: перший день з банку в журналі; was: він же під час минулого повного обміну ('': ще не було).
 * Уперше, або коли з'явились давніші операції (імпорт за період): усе. Далі останні RCT_DAYS днів. Понад RCT_MAX: найновіші, і лише цілими днями.
 */
function rctPick_(list, first, was, today) {
  const from = addDays_(today, -RCT_DAYS), since = !was || first < was || first > from ? first : from, items = list.filter(x => x.key >= since);
  if (items.length <= RCT_MAX) return { since: since, items: items };
  const cut = items[RCT_MAX].key;                                        // перша, що не вмістилась: її день уже неповний
  return { since: addDays_(cut, 1), items: items.filter(x => x.key > cut) };
}

/* ---------- обмін ---------- */

/** Запит до Вареника. Помилка: зрозумілий текст без ключа, e.code: код відповіді Вареника (0: немає зв'язку або відповів не він). */
function rctCall_(key, method, body) {
  const opt = { method: method, muteHttpExceptions: true, headers: { 'X-Varenyk-Key': key } }, fail = (code, text) => { const e = new Error(text); e.code = code; throw e; };
  if (body) { opt.contentType = 'application/json'; opt.payload = JSON.stringify(body); }
  let r = null, j = null;
  try { r = UrlFetchApp.fetch(RCT_API, opt); } catch (e) { fail(0, 'немає зв\'язку з Вареником'); }
  const code = r.getResponseCode();
  try { j = JSON.parse(r.getContentText()); } catch (e) { j = null; }
  if (code !== 200 || !j) fail(j ? code : 0, (j && RCT_WHY[code]) || 'Вареник не відповів (код ' + code + ')');   // не JSON: відповів не Вареник, а захист перед ним; ключ тут ні до чого
  return j;
}

/** Чиста функція: «🧾 20 товарів» і другим рядком групи. */
function rctNote_(r) {
  const n = Math.round(Number(r.count) || 0), g = (Array.isArray(r.groups) ? r.groups : []).map(x => String(x).slice(0, 40)).slice(0, 3);
  return RCT_MARK + n + ' ' + plural_(n, 'товар', 'товари', 'товарів') + (g.length ? '\n' + g.join(' · ') : '');
}

/** Один обмін: покупки туди, примітки назад. locked: замок скрипта вже взято. → { t, n: покупок, k: з чеком } */
function rctSync_(ss, locked) {
  const dp = PropertiesService.getDocumentProperties(), tz = ss.getSpreadsheetTimeZone(), rows = readJournal_(ss), out = { t: Date.now(), n: 0, k: 0 };
  const first = rows.filter(o => !o.blank && o.key && o.bank && o.bank[0]).map(o => o.key).sort()[0];
  const p = first ? rctPick_(rctRows_(rows, tz), first, dp.getProperty(RCT_FIRST) || '', todayKey_(ss)) : { items: [] };
  if (!p.items.length) return out;
  const idOf = {}, want = {};
  const got = rctCall_(rctKey_(), 'post', { since: p.since, purchases: p.items.map(x => {
    const op = md5Short_(x.id);
    idOf[op] = x.id; want[x.id] = '';
    return { op: op, at: x.at.toISOString(), amount: x.amount, shop: x.shop };
  }) });
  (Array.isArray(got.rows) ? got.rows : []).forEach(r => { if (r && idOf[r.op] && Number(r.count) > 0) { want[idOf[r.op]] = rctNote_(r); out.k++; } });
  out.n = p.items.length;
  dp.setProperty(RCT_FIRST, first);
  rctPut_(ss, want, locked);
  return out;
}

/** Запам'ятати, чим скінчився обмін (для «🩺 Стан таблиці»). Ключ більше не діє: стираємо, щоб галочка попросила новий. */
function rctDone_(r, e) {
  const dp = PropertiesService.getDocumentProperties(), was = jsonProp_(dp, RCT_LAST) || {};
  if (e && e.code === 401) PropertiesService.getUserProperties().deleteProperty(RCT_KEY);
  dp.setProperty(RCT_LAST, JSON.stringify(e ? Object.assign({}, was, { err: String(e.message || e).slice(0, 200), et: Date.now() }) : r));
}

/** Після імпорту з банку (30_Mono.gs). Ключа немає: нічого. Модуль вимкнули, коли Вареник не відповідав, чи з іншого акаунта: стираємо тепер. */
function rctAfter_(ss) {
  try {
    if (!rctKey_() || (PERF_ && Date.now() - PERF_.t0 > RCT_LATE_MS)) return false;
    if (!modOn_(RCT_MOD)) { rctForget_(); return false; }
    try { rctDone_(rctSync_(ss)); } catch (e) { rctDone_(null, e); }
    return true;
  } catch (e) { return false; }                                          // імпорт уже завершено, його результат важливіший
}

/** Стерти покупки у Варенику, а тоді й ключ. */
function rctForget_() {
  const key = rctKey_();
  if (!key) return;
  try { rctCall_(key, 'delete'); } catch (e) { if (e.code !== 401) throw e; }   // ключ і так не діє: стирати вже нічого
  PropertiesService.getUserProperties().deleteProperty(RCT_KEY);
}

/* ---------- примітки в журналі ---------- */

/** Наші примітки до сум. want: { номер операції: текст або '' }, решта наших лишається; null: прибрати всі. Чужа примітка лишається. → чи щось змінено */
function rctPut_(ss, want, locked) {
  const lock = locked ? null : LockService.getScriptLock();
  if (lock && !lock.tryLock(10 * 1000)) return false;                    // журнал саме хтось упорядковує: примітки поставить наступний обмін
  try {
    const sh = ss.getSheetByName(JOURNAL), n = journalSpan_(ss, sh);
    const ids = sh.getRange(J_FIRST, colNum_(JC.bankId), n, 1).getValues(), cur = sh.getRange(J_FIRST, colNum_(JC.sum), n, 1).getNotes();
    return rctWrite_(sh, cur, cur.map((r, i) => {
      const id = String(ids[i][0] || ''), now = String(r[0] || '');
      return [now && !rctMine_(now) ? now : want && id ? (Object.prototype.hasOwnProperty.call(want, id) ? want[id] : now) : ''];
    }));
  } finally { if (lock) lock.releaseLock(); }
}

function rctWrite_(sh, cur, next) {
  const b = bandOf_(next, cur);
  if (b) sh.getRange(J_FIRST + b[0], colNum_(JC.sum), b[1] - b[0] + 1, 1).setNotes(next.slice(b[0], b[1] + 1));
  return !!b;
}

/** Після сортування (13_Order.gs): значення переїхали, а примітки Таблиці лишають на місці. Наші йдуть за своєю операцією. was, now: номери операцій до і після. */
function rctCarry_(sh, was, now) {
  const cur = sh.getRange(J_FIRST, colNum_(JC.sum), now.length, 1).getNotes(), byId = {};
  cur.forEach((r, i) => { if (was[i] && rctMine_(r[0])) byId[was[i]] = r[0]; });
  return rctWrite_(sh, cur, cur.map((r, i) => [r[0] && !rctMine_(r[0]) ? r[0] : byId[now[i]] || '']));
}

/* ---------- модуль ---------- */

/** Галочка в панелі: ключа ще немає, питаємо. → чи є ключ */
function rctAsk_() {
  if (rctKey_()) return true;
  const ui = SpreadsheetApp.getUi(), a = ui.prompt(RCT_T, 'Вставте ключ: Вареник → Профіль → «Ключ для таблиці бюджету».\n' +
    'Туди підуть лише покупки «' + RCT_CAT + '»: дата, сума, магазин. Ключ зберігається у вашому Google-акаунті, не в таблиці.', ui.ButtonSet.OK_CANCEL);
  const key = String(a.getResponseText() || '').trim();
  if (a.getSelectedButton() !== ui.Button.OK || !/^vrk_[A-Za-z0-9_-]{16,}$/.test(key)) return false;
  PropertiesService.getUserProperties().setProperty(RCT_KEY, key);
  return true;
}

function rctText_(r) { return !r || !r.n ? 'покупок «' + RCT_CAT + '» з банку ще немає' : r.n + ' ' + plural_(r.n, 'покупка', 'покупки', 'покупок') + ', з чеком ' + r.k; }

/** MOD_APPLY (42_Modules.gs): увімкнули чи вимкнули. → рядок звіту */
function rctApply_(ss, on, was) {
  const dp = PropertiesService.getDocumentProperties();
  if (!on) {
    if (dp.getProperty(RCT_FIRST)) rctPut_(ss, null, true);
    [RCT_FIRST, RCT_LAST].forEach(k => dp.deleteProperty(k));
    if (!rctKey_()) return 'вимкнено';
    try { rctForget_(); return 'вимкнено: покупки у Варенику стерто, ключ теж'; } catch (e) { return '⚠️ вимкнено, але ' + esc_(e.message) + ': покупки там зітру після наступного імпорту'; }
  }
  if (!modHas_(ss, RCT_MOD)) modBlockAdd_(ss);                            // таблиця зі старішим блоком модулів: рядок з'являється, коли модуль уперше ввімкнули
  if (!rctKey_()) return 'увімкнено, але ключа ще немає: ' + MOD_WHERE + ', зніміть і знову поставте галочку';
  if (was === true) return 'увімкнено ✓: ' + rctState_(ss);
  try { const r = rctSync_(ss, true); rctDone_(r); return 'увімкнено ✓: ' + rctText_(r); } catch (e) { rctDone_(null, e); return '⚠️ увімкнено, але ' + esc_(e.message); }
}

/** Коли був обмін і чим скінчився. */
function rctState_(ss) {
  const r = jsonProp_(PropertiesService.getDocumentProperties(), RCT_LAST), at = t => Utilities.formatDate(new Date(t), ss.getSpreadsheetTimeZone(), 'dd.MM HH:mm');
  if (!r) return rctKey_() ? 'обміну ще не було' : 'ключа ще немає: ' + MOD_WHERE + ', зніміть і знову поставте галочку';
  return (r.t ? at(r.t) + ', ' + rctText_(r) : 'обміну ще не було') + (r.err ? '. ⚠️ ' + at(r.et) + ': ' + esc_(r.err) : '');
}
/** Рядок для «🩺 Стан таблиці»; модуль вимкнено: порожньо. */
function rctLine_(ss) { return modOn_(RCT_MOD) ? RCT_T + ': ' + rctState_(ss) : ''; }
