/** 13_Order.gs: Журнал: автодата, автокатегорія, «навчання» правил, порядок рядків і розклад (mbsTick). */

/*
 * Автодата: внесли суму чи категорію, а дату ні: стане сьогоднішня.
 * Автокатегорія: категорія порожня, а в коментарі є слово з «Правил» (де шукати: коментар або будь-де).
 * «Навчання»: змінили категорію рядка з банку → на «Правилах» з'являється пропозиція «✨ нове, підтвердіть». Чернетка з категорією: одразу «✅ факт»
 * (версія 0.8.0; «Налаштування», B35 «ні»: лишається чернеткою, доки не підтвердите).
 * Порядок: майбутнє (найближче зверху) → жовтий рядок-лінія → 3 порожні рядки для вводу → минуле від нового до старого.
 * Сортує сам: за хвилину після правки (коли 45 с тиші) і кожні 15 хв (страховка: новий день, зміни від скрипта).
 * Недописаний рядок (без суми чи категорії) чекає до 10 хв, потім більше не блокує порядок.
 */

const IDLE_MS = 45 * 1000, INCOMPLETE_WAIT_MS = 10 * 60 * 1000, SORT_SOON_MS = 60 * 1000, TICK_MIN = 15;
const INPUT_ROWS = 3;

function onEdit(e) {
  if (!e || !e.range) return;
  if (!quietOk_(true)) return;
  const sh = e.range.getSheet();
  if (sh.getName() === REG_SHEET) {                                  // «Регулярні»: плани оновить mbsTick (regIfDue_)
    const c0 = e.range.getColumn();
    if (e.range.getLastRow() >= REG_FIRST && c0 === colNum_(RC.left) && e.range.getLastColumn() === c0) {   // версія 0.5.19: звірка з банком у «Лишилось»
      try { regBankToast_(sh.getParent(), regBankEdit_(e)); } catch (x) { /* звірку можна вписати ще раз */ }
      return;
    }
    if (e.range.getLastRow() >= REG_FIRST && (c0 <= REG_IN_N || c0 === colNum_(REG_FLEX.col) || (c0 >= colNum_(RL.name) && c0 <= colNum_(RL.ok)))) {
      PropertiesService.getDocumentProperties().setProperty('reg_edit', String(Date.now()));
      try { loanEstEdit_(e.range); } catch (x) { /* позначку «≈» прибере й підтверджене погашення */ }   // версія 0.5.27 (B-62): ви вписали свій платіж чи суму
      try { regStyleRows_(sh.getParent(), e.range.getRow(), e.range.getLastRow()); } catch (x) { /* стиль поставить оновлення планів */ }   // «так»/«ні», категорія: колір одразу
    }
    return;
  }
  if (sh.getName() === NOTIFY_SHEET) { try { ntEdit_(e); } catch (x) { NT_CACHE_ = null; } return; }   // «🔔 Сповіщення»: режим, година; наступне сповіщення прочитає заново
  if (sh.getName() === FOP_SHEET) { try { fopEdit_(e); } catch (x) { /* рік і плани: наступного запуску */ } return; }
  if (sh.getName() !== JOURNAL) return;
  try { protectEdit_(e); } catch (x) { /* захист не критичний: копія таблиці щоночі */ }    // стерли записане: повертаємо (14_Protect.gs)
  const r0 = e.range.getRow(), r1 = e.range.getLastRow(), c0 = e.range.getColumn(), c1 = e.range.getLastColumn();
  if (r1 < J_FIRST || c0 > J_INPUT_N) { if (r1 >= J_FIRST) journalTouch_(); return; }   // правка праворуч від A…H (банк, формули): копія для захисту звірить
  PropertiesService.getDocumentProperties().setProperty('lastEdit', String(Date.now()));
  const top = Math.max(r0, J_FIRST), n = Math.min(r1, J_LAST) - top + 1;
  if (n < 1 || n > 50 || c1 < 2) return;
  const ss = sh.getParent(), vals = sh.getRange(top, 1, n, 6).getValues(), today = todayString_();
  let rules = null;
  vals.forEach((v, i) => {
    const row = top + i;
    if (v[0] === '' && (v[1] !== '' || v[2] !== '')) sh.getRange(row, 1).setValue(Utilities.parseDate(today, ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd'));
    if (v[2] === '' && v[3] !== '' && c0 <= 4) {
      if (!rules) rules = readRules_(ss);
      const hit = matchRule_(rules, { comment: String(v[3]) }, 0, true);
      if (hit) {
        sh.getRange(row, 3).setValue(hit.category);
        if (hit.hole && v[5] === '') sh.getRange(row, 6).setValue(hit.hole);
      }
    }
  });
  if (c0 <= 3 && c1 >= 3 && vals.some(v => !looseCat_(String(v[2] || '')))) {
    const bank = sh.getRange(top, colNum_(JC.bankId), n, 4).getValues(), auto = vals.some(v => v[4] === STATUS_DRAFT) && autoFact_(ss);
    // версія 0.8.0 (П-1): обрали категорію чернетці, і операцію вже враховано: без ще одного дотику (54_Five.gs, draftReady_)
    vals.forEach((v, i) => { if (bank[i][0] && draftReady_(String(v[4]), String(v[2] || ''), String(v[3] || ''), auto)) sh.getRange(top + i, colNum_(JC.status)).setValue(STATUS_FACT); });
    // версія 1.0.1: надходженню обрали категорію витрат: мінусом у ній, як в імпорті; передумали: знову плюсом (inflowSign_)
    if (vals.some((v, i) => bank[i][0] && Number(bank[i][2]) > 0)) {
      const types = catTypes_(ss), kinds = sh.getRange(top, colNum_(JC.acctKind), n, 1).getValues();
      vals.forEach((v, i) => { const z = bank[i][0] ? inflowSign_({ b: v[1], d: v[3], amt: bank[i][2], kind: String(kinds[i][0] || '') }, String(v[2] || ''), types) : null; if (z) { sh.getRange(top + i, 2).setValue(z.b); sh.getRange(top + i, 4).setValue(z.d); } });
    }
    if (n === 1 && bank[0][0] && bank[0][1]) learnRule_(ss, String(bank[0][1]), String(vals[0][2]), today, bank[0][3], bank[0][2]);
  }
}

/* ---------- розклад ---------- */

/** Страховка кожні 15 хв + запуск після кожної правки (mbsEdit → mbsSoon за хвилину). Повторний виклик дублів не створює. */
function ensureTickTriggers_(ss) {
  if (!hasTrigger_(TRG.tick)) ScriptApp.newTrigger(TRG.tick).timeBased().everyMinutes(TICK_MIN).create();
  if (!hasTrigger_(TRG.edit)) ScriptApp.newTrigger(TRG.edit).forSpreadsheet(ss).onEdit().create();
  ensureChangeTrigger_(ss);                                         // видалені рядки журналу повертаються (14_Protect.gs)
}

/** Правка в журналі (A…H): упорядкувати за хвилину. Правка блоку «🧩 Модулі» («Налаштування»): застосувати одразу. «так» у ліміті Mono на «Регулярних» (AC): підтвердити. */
function mbsEdit(e) {
  if (!e || !e.range || !quietOk_(true)) return;
  if (isModulesEdit_(e.range)) { journalTouch_(); try { modulesIfChanged_(e.range.getSheet().getParent()); } catch (x) { /* застосує mbsTick */ } return; }
  if (isRegLimitEdit_(e.range)) { journalTouch_(); try { regLimitConfirm_(e.range.getSheet().getParent()); } catch (x) { /* «так» лишилось: спробуйте ще раз */ } return; }
  const name = e.range.getSheet().getName();
  if (name === GOAL_SHEET) { try { goalEdit_(e); } catch (x) { /* порахує mbsTick (goal_due) */ } return; }   // версія 0.7.0: ціль змінено: дата одразу
  if (name === PAY_SHEET) { try { payEdit_(e); } catch (x) { payFail_(e.range.getSheet()); } return; }   // версія 1.1.0: «💳 Платежі»: жовті клітинки, галочки й форми
  if (name === WORK_SHEET) { try { workEdit_(e); } catch (x) { /* порахує mbsTick (reg_edit) */ } return; }   // версія 0.9.1: завдання другої роботи
  if (name === REG_SHEET) { try { regLimitDayEdit_(e.range); } catch (x) { /* лише день біля числа */ } }   // версія 1.0.1 (B-59)
  if (name === REG_SHEET && e.range.getLastRow() >= REG_FIRST) { soonPlan_(SORT_SOON_MS); return; }
  if (name !== JOURNAL || e.range.getLastRow() < J_FIRST || e.range.getColumn() > J_INPUT_N) return;
  soonPlan_(SORT_SOON_MS);
}

function soonPlan_(ms) {
  const dp = PropertiesService.getDocumentProperties();
  if (Number(dp.getProperty('sort_soon') || 0) > Date.now() - 2 * 60 * 1000) return;
  ScriptApp.newTrigger(TRG.soon).timeBased().after(ms).create();
  dp.setProperty('sort_soon', String(Date.now() + ms));
}

function mbsSoon() {
  removeTriggers_(TRG.soon);
  if (!quietOk_(true)) return;
  const dp = PropertiesService.getDocumentProperties();
  dp.deleteProperty('sort_soon');
  const quiet = Date.now() - Number(dp.getProperty('lastEdit') || 0);
  if (quiet < IDLE_MS) { soonPlan_(IDLE_MS - quiet + 5000); return; }
  mbsTick();
}

/**
 * Кожні 15 хв і після правки: нова версія таблиці (кроки), модулі, порядок журналу (коли 45 с тиші), закриття місяця
 * в «Історії місяців», плани ФОП і боргів, календар платежів, чекліст, знімок для радника (раз на день), перевірка
 * нової версії шаблону (раз на день). Нічого не змінилось: лише кілька властивостей, без читання журналу.
 */
function mbsTick() {
  if (!quietOk_(true)) return;
  perfRun_('tick', mbsTickDo_);                                           // версія 0.5.22: секундомір запуску («🩺 Стан таблиці», «⏱ Швидкість»)
}

function mbsTickDo_() {
  beat_('sort', true);
  const ss = SpreadsheetApp.getActive();
  let worked = false;                                                     // цей запуск щось робив (не лише перевірив, що змін немає)
  const did = () => { worked = true; perfWork_(); };
  try { if (schemaTick_(ss)) { did(); perfLap_('schema'); return; } } catch (e) { /* звіт: «🩺 Стан таблиці» */ }   // кроки таблиці ставлять позначку самі (schemaRun_)
  try { if (modulesIfChanged_(ss) !== null) did(); } catch (e) { did(); }
  try { ntIfEdited_(ss); } catch (e) { /* година сповіщень: наступного запуску */ }
  perfLap_('mods');
  const dp = PropertiesService.getDocumentProperties();
  const last = Number(dp.getProperty('lastEdit') || 0);
  if (Date.now() - last < IDLE_MS) return;
  const today = todayString_();
  if (last > Number(dp.getProperty('sort_seen') || 0) || dp.getProperty('sort_day') !== today) {
    const r = sortJournal_(ss);
    if (r !== null) dp.setProperties({ sort_seen: String(last), sort_day: today });
    did();
  }
  perfLap_('sort');
  // етап не на часі: повертає null; інакше щось робив (чи впав на півдорозі): копію для захисту тоді звіряємо обов'язково
  const step = (name, fn) => { try { if (fn(ss) !== null) did(); } catch (e) { did(); } perfLap_(name); };
  step('month', monthCloseIfDue_);                                        // закриття місяця в «Історії місяців»
  step('month', monthsYearIfDue_);                                        // новий рік на «Місяцях» (раз на рік)
  step('fop', fopIfDue_);                                                 // плани ФОП
  step('reg', regIfDue_);                                                 // регулярні плани (і дата цілі)
  step('goal', goalIfDue_);                                               // дата цілі: змінилась банка чи клітинки цілі
  step('five', fiveIfDue_);                                               // «П'ять хвилин»: новий тиждень, відповідь боту
  step('eve', eveningIfDue_);                                             // увечері, лише в день витрат на роботу
  step('cal', calIfDue_);                                                 // помилка в cal_err
  step('start', startIfDue_);                                             // чекліст
  step('adv', advisorIfDue_);                                             // знімок: помилка в adv_err
  step('ver', verIfDue_);                                                 // перевірка версії
  step('header', headerIfDue_);                                           // шапка
  step('charts', chartsIfDue_);                                           // групи графіків
  const w = worked;
  step('shadow', s => shadowIfStale_(s, w));                              // копія для захисту: лише якщо журнал могли змінити (фаза 2)
  step('jfix', journalFixIfDue_);                                         // формули журналу
}

function sortNow() {
  if (!menuOk_('🔃 Порядок журналу')) return;
  const r = sortJournal_(SpreadsheetApp.getActive());
  if (r === null) show_('🔃 Порядок журналу', ['Скрипт зайнятий іншою дією, спробуйте за хвилину.']);
}

/* ---------- сортування ---------- */

function sortJournal_(ss) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20 * 1000)) return null;
  try { return sortCore_(ss); } finally { lock.releaseLock(); }
}

/** Саме сортування (блокування вже взяте). Пише A…H, Y…AE; формули I, J, L…X лишаються на місці (вони рядкові). Після: копія для захисту. */
function sortCore_(ss) {
  const sh = ss.getSheetByName(JOURNAL);
  if (!sh) return false;
  const y = colNum_(JC.bankId), tz = ss.getSpreadsheetTimeZone();
  const io = journalInputs_(ss, sh), ah = io.ah, bk = io.bk;              // версія 0.5.24: з таблиці читається лише зайнята частина журналу
  const rows = ah.map((v, i) => ({ v: v, b: bk[i].slice(0, BANK_N), s: bk[i][BANK_N], a: bk[i][BANK_N + 1], key: dateKey_(v[0], tz) }));
  const waitInc = Date.now() - Number(PropertiesService.getDocumentProperties().getProperty('lastEdit') || 0) < INCOMPLETE_WAIT_MS;
  const plan = planOrder_(rows, todayString_(), { now: Date.now(), waitIncomplete: waitInc });
  if (!plan) { shadowKeep_(ss, ah, bk); return false; }                // копія для захисту від стирання (14_Protect.gs)
  const val = x => (x === undefined || x === null ? '' : x), nv = plan.map(x => x.v), nb = plan.map(x => (x.b || emptyBank_()).concat([val(x.s), val(x.a)]));
  // пишуться всі рядки до останнього зайнятого, як і раніше (не лише ті, що переїхали): так у вхідних колонках після сортування лишаються
  // значення, а не набрані формули на зразок «=B40», які інакше дивилися б уже на інший рядок
  sh.getRange(J_FIRST, 1, plan.length, J_INPUT_N).setValues(nv);
  sh.getRange(J_FIRST, y, plan.length, J_MOVE_N).setValues(nb);
  if (modOn_(RCT_MOD)) { try { rctCarry_(sh, rows.map(x => String(x.b[0] || '')), nb.map(x => String(x[0] || ''))); } catch (e) { /* «🧾 …» поставить наступний обмін */ } }   // 60_Receipts.gs
  shadowKeep_(ss, nv.concat(ah.slice(nv.length)), nb.concat(bk.slice(nb.length)));
  return true;
}

function emptyBank_() { return ['', '', '', '', '', '']; }

/**
 * Чиста функція: новий порядок або null (міняти нічого не треба, або є недописаний рядок і ще чекаємо).
 * rows: [{v: A…H, b: банк Y…AD, s: черговість, key}]. Черговість s (мс): у рядків з банку: час операції,
 * у ручних: коли сортування вперше їх побачило. У межах дня: майбутнє у порядку запису, минуле: найновіше зверху.
 */
function planOrder_(rows, today, opt) {
  const empty = c => c === '' || c === null || c === undefined;
  const blank = x => x.v.every(empty);
  const hasBank = x => !!(x.b && x.b.some(c => !empty(c))) || !empty(x.a);
  const used = rows.map((x, i) => ({ x: x, i: i })).filter(o => !blank(o.x));
  if ((!opt || opt.waitIncomplete !== false) && used.some(o => o.x.key === '' || (!hasBank(o.x) && (empty(o.x.v[1]) || empty(o.x.v[2]))))) return null;
  let fresh = false;
  used.forEach(o => {
    o.k = o.x.key || today;
    // версія 0.5.28 (B-38): план з минулою датою рахується сьогоднішнім днем і стоїть угорі, одразу під рядками для вводу (дата в рядку та сама)
    o.late = o.k < today && isPlan_(o.x.v[4]) && !empty(o.x.v[1]) ? 1 : 0;
    if (o.late) { o.was = o.k; o.k = today; }
    if (empty(o.x.s) || isNaN(Number(o.x.s))) { o.x.s = opt.now + o.i; fresh = true; }
  });
  const byKey = (a, b) => (a.k < b.k ? -1 : a.k > b.k ? 1 : 0);
  // версія 0.5.21 (B-12): операція, її комісія («…#fee») і другий рядок «разом з» («…#2») мають той самий час: порядок між ними сталий
  // (операція, «разом з», комісія; у минулому навпаки, найновіше зверху), а за рівного всього лишається нинішній, а не перевертається щоразу
  const rank = o => { const id = String(o.x.b && o.x.b[0] || ''); return id.slice(-4) === '#fee' ? 2 : id.slice(-TWIN_ID.length) === TWIN_ID ? 1 : 0; };
  const seq = (a, b) => (Number(a.x.s) - Number(b.x.s)) || (rank(a) - rank(b));
  const future = used.filter(o => o.k > today).sort((a, b) => byKey(a, b) || seq(a, b) || (a.i - b.i));
  const past = used.filter(o => o.k <= today).sort((a, b) => byKey(b, a) || (b.late - a.late) || (a.late && b.late ? (a.was < b.was ? -1 : a.was > b.was ? 1 : 0) : 0) ||
    seq(b, a) || (a.i - b.i));
  const gap = Math.min(1 + INPUT_ROWS, rows.length - used.length);
  const none = () => ({ v: ['', '', '', '', '', '', '', ''], b: null, s: '', a: '' });
  const order = future.map(o => o.x);
  for (let k = 0; k < gap; k++) order.push(none());
  past.forEach(o => order.push(o.x));
  let lastIdx = -1;
  rows.forEach((x, i) => { if (!blank(x) || hasBank(x) || !empty(x.s)) lastIdx = i; });
  while (order.length < Math.max(lastIdx + 1, used.length + gap)) order.push(none());
  const clean = x => blank(x) && !hasBank(x) && empty(x.s);
  const same = !fresh && order.every((x, i) => x === rows[i] || (blank(x) && clean(rows[i])));
  return same ? null : order;
}
