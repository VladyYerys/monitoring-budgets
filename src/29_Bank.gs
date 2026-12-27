/** 29_Bank.gs: Спільний вхід для всіх банків: «Рахунки», операція → чернетка, захист від дублів, журнал «Банк». */

/*
 * Кожне джерело (Mono, ПриватБанк «Автоклієнт», виписка CSV чи Google Таблиця) готує операції в одному вигляді:
 *   { id, time (с), amount (коп., мінус: списання), description, comment, mcc, hold, balance?, commissionRate?,
 *     counterName?, counterIban?, counterEdrpou? (отримувач чи відправник, як дає Mono) }
 * і віддає їх у bankIngest_(). Далі все однаково: правила категорій, ваш рядок з тією ж сумою й датою ±1 день
 * не дублюється, та сама операція з іншого джерела (API і виписка) теж, банк скасував: чернетка зникає.
 * Без правила (переказ чи порожня категорія), по черзі (версія 0.4.9):
 *   1) між своїми: така ж сума з протилежним знаком на іншому вашому рахунку ±1 день → обидві «між своїми» (версія 0.5.26: і коли опис уже каже
 *      «З Білої картки»; той рахунок не в таблиці: див. «свої картки й рахунки поза таблицею» нижче);
 *   2) план: план з «Регулярних» чи «Боргів» ±5 днів, ±10 % суми, той самий напрям → чернетка з категорією плану й коментарем
 *      плану + опис банку; з версії 39 сам план лишається «☑ план виконано» (раніше рядок плану ставав цією чернеткою). З версії 0.5.15
 *      (pickPlan_): і раніше, у місяці плану (planEarly_) до дати плану (та сама сума ±1 %); відомий отримувач («Назва в банку», N, запам'ятовується сама) закриває за будь-якої суми, менша сума:
 *      частина, решта лишається планом; надходження з категорією з правила: будь-яка сума ±5 днів; один переказ на два плани; між своїми
 *      рахунками: план з тією ж сумою; не впевнено: підказка в чернетці й звіті;
 *   3) історія: цьому опису ви ≥ 3 рази ставили ту саму категорію (≥ 80 %) → вона; інакше підказка «зазвичай: …». З версії 0.5.21 «між своїми»
 *      за історією лише підказка: переказ без пари (скажімо, на іншу свою картку, яку не підключено) міг і не повернутись.
 * Категорію визначено (правило, комісія, ФОП, між своїми, план, історія) → одразу «✅ факт» («Налаштування», B35: так).
 * Чернетками лишаються: червоний переказ, порожня категорія, «⏳ в обробці» (сума ще може змінитися, банк може скасувати);
 * коли «в обробці» завершилось і категорія є, наступний імпорт сам ставить «✅ факт».
 * Повернення за покупку (версія 0.5.3): надходження з описом «Скасування. МАГАЗИН» (так пише Mono; також «Повернення», refund, reversal)
 * або без слова, але той самий магазин і MCC, що в покупці. Шукаємо покупку цього рахунку в журналі: той самий магазин, сума не
 * менша за повернення, до 60 днів тому. Рядок: категорія покупки, сума з мінусом («Одяг −1 200»), коментар «↩ повернення за покупку 12.11».
 * Немає покупки: категорія з правила для магазину; немає й правила: чернетка без категорії. Без слова: завжди чернетка (перевірте).
 * З категорією й словом «Скасування» повернення одразу «✅ факт» (версія 0.5.8), навіть «в обробці» (позначка «⏳» зникне, коли Mono проведе).
 * «Скасування … в обробці» за ще не списаною покупкою чи невідомою: пропуск, як і раніше.
 * Покупка частинами й розстрочка (версія 0.5.4, модуль «🤝 Борги й розстрочки»): «Платіж МАГАЗИН - monomarket» (перший платіж),
 * «Погашення МАГАЗИН - monomarket», «Повне погашення МАГАЗИН - monomarket» чи «Повне погашення» (розстрочка на картку). З версії 0.5.25 і
 * «Платіж МАГАЗИН» без «monomarket» (MCC 4829), і «X- monomarket», «X_monomarket»; «Платіж X» завжди перший платіж нової покупки (partsPick_).
 * Рядок боргу «Регулярних» шукаємо за «Назвою в банку» чи назвою, а з версії 0.5.21 і за сумою платежу (partsFind_: одна покупка під двома назвами,
 * кілька покупок одного магазину, «Повне погашення» за залишком); план цього боргу ±10 днів закривається незалежно від категорії й суми;
 * без плану: факт з категорією боргу й коментарем «[Регулярний] Назва: мм.рррр» (іде в «Сплачено»). Рядка немає: перший платіж
 * (чи перше погашення) додає його на «Регулярні» (сума всього порожня: її впише людина; та сама назва вже є: «МАГАЗИН (2)»). «Повне погашення»:
 * «Закрито» (P) = дата. «Погашення наступного платежу» без плану: перший ще не сплачений місяць. «Повернення платежу МАГАЗИН» (Mono скасував
 * платіж частинами): категорія й тег того платежу, мінусом, тож місяць боргу знову не сплачено.
 * Накопичення (версія 0.5.21): поповнення своєї банки Mono чи депозиту не витрата й не червоний переказ: план накопичень поруч («Заплати собі»…)
 * чи «Заощадження»; зняття мінусом у тій самій категорії, гроші повертаються в «мої». Своя банка: є у вашому Mono чи з неї знімали.
 * Номер операції має приставку джерела: Mono без приставки, «pb:» ПриватБанк, «csv:» виписка.
 * * «Рахунки»: назва · банк · чий · вид (основна картка / інша картка / рахунок ФОП) · ФОП · ключ (відбиток, без номерів) · останній імпорт.
 * Основна картка: з неї «Дні» й контрольні точки. Інші картки сім'ї: у «мої» й «Місяці». Рахунок ФОП: лише «ФОП».
 */

const CAT_FEE = 'Комісії й відсотки банку', HOLE_FEE = '🏦 Банківські комісії';
const ACC_HEAD = ['Назва (не перейменовуйте: так записано в журналі)', 'Банк', 'Чий', 'Вид', 'ФОП (для рахунку ФОП)', 'Ключ (службовий)', 'Останній імпорт', 'Примітка', 'Свої гроші зараз, ₴ (без ліміту)'];
const ACC_BAL = 9;                                                              // версія 1.0.1 (П-5): I: залишок з банку

/* ---------- «Рахунки» ---------- */

function buildAccounts_(ss) {
  const sh = ensureSize_(sheetOf_(ss, ACC_SHEET), ACC_LAST, ACC_BAL), set = ss.getSheetByName(SETTINGS_SHEET);
  sh.getRange(1, 1).setValue('💳 Рахунки').setFontWeight('bold').setFontSize(14);
  sh.getRange(2, 1).setValue('З\'являються самі, коли підключаєте банк чи імпортуєте виписку. Ви можете змінити «Чий», «Вид» і «ФОП». ' +
    'Основна картка: з неї «Дні» й залишки; інші картки: у «мої» й «Місяці»; рахунок ФОП: лише на аркуші «ФОП».').setFontColor('#5f6368');
  sh.getRange(4, 1, 1, ACC_HEAD.length).setValues([ACC_HEAD]).setFontWeight('bold').setWrap(true);
  sh.getRange('D' + ACC_FIRST + ':D' + ACC_LAST).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(ACC_KINDS).setAllowInvalid(false).build());
  if (set) sh.getRange('C' + ACC_FIRST + ':C' + ACC_LAST).setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInRange(set.getRange('B' + SET_MEMBERS_FIRST + ':B' + SET_SHARED_ROW)).setAllowInvalid(true).build());
  sh.getRange('G' + ACC_FIRST + ':G' + ACC_LAST).setNumberFormat('dd.mm.yyyy hh:mm');
  sh.getRange('F' + ACC_FIRST + ':F' + ACC_LAST).setFontColor('#9aa0a6');
  sh.setFrozenRows(4);
  return sh;
}

function accList_(ss) {
  const sh = ss.getSheetByName(ACC_SHEET);
  if (!sh) return [];
  return sh.getRange(ACC_FIRST, 1, ACC_LAST - ACC_FIRST + 1, 8).getValues().map((r, i) => ({ row: ACC_FIRST + i, name: String(r[0]).trim(), bank: String(r[1]),
    who: String(r[2] || ''), kind: String(r[3] || '') || K_MAIN, fop: String(r[4] || ''), key: String(r[5] || ''), last: r[6] })).filter(a => a.name);
}

/**
 * Рахунок за ключем; немає: новий рядок. Перший рахунок-картка стає основною, рахунок ФОП: «рахунок ФОП», решта: «інша картка».
 * Ваші зміни «Чий», «Вид», «ФОП» не перезаписуються. → { name, kind, who, fop }
 */
function accEnsure_(ss, o) {
  const sh = ss.getSheetByName(ACC_SHEET) || buildAccounts_(ss), list = accList_(ss);
  const have = list.find(a => a.key === o.key);
  if (have) return have;
  const all = sh.getRange(ACC_FIRST, 1, ACC_LAST - ACC_FIRST + 1, 1).getValues(), free = all.findIndex(r => !String(r[0]).trim());
  if (free < 0) throw new Error('На аркуші «' + ACC_SHEET + '» немає вільних рядків.');
  let name = o.name, n = 2;
  while (list.some(a => a.name === name)) name = o.name + ' (' + (n++) + ')';
  const kind = o.kind || (list.some(a => a.kind === K_MAIN) ? K_CARD : K_MAIN);
  sh.getRange(ACC_FIRST + free, 1, 1, 6).setValues([[name, o.bank, o.who || '', kind, o.fop || '', o.key]]);
  return { row: ACC_FIRST + free, name: name, bank: o.bank, who: o.who || '', kind: kind, fop: o.fop || '', key: o.key };
}

function accTouch_(ss, acc) {
  const sh = ss.getSheetByName(ACC_SHEET);
  if (sh && acc && acc.row) sh.getRange(acc.row, 7).setValue(new Date());
}

/** Версія 1.0.1 (П-5): свої гроші на рахунку зараз (без кредитного ліміту), як сказав банк: колонка I «Рахунків». */
function accBalance_(ss, acc, own) {
  const sh = ss.getSheetByName(ACC_SHEET);
  if (!sh || !acc || !acc.row) return;
  ensureSize_(sh, ACC_LAST, ACC_BAL);
  const head = sh.getRange(ACC_FIRST - 1, ACC_BAL), c = sh.getRange(acc.row, ACC_BAL);
  if (head.getValue() !== ACC_HEAD[ACC_BAL - 1]) head.setValue(ACC_HEAD[ACC_BAL - 1]).setFontWeight('bold').setWrap(true);
  if (c.getValue() !== own) c.setValue(own).setNumberFormat('#,##0.00');
}

/** У сімейному режимі: чиї рахунки (вікно); інакше порожньо. null: скасовано. */
function askWho_(title, what) {
  const ss = SpreadsheetApp.getActive();
  if (!familyMode_(ss)) return '';
  const ms = members_(ss), ui = SpreadsheetApp.getUi();
  if (!ms.length) return '';
  const a = ui.prompt(title, 'Чиї ' + what + '? ' + ms.map((m, i) => (i + 1) + ') ' + m).join(', ') + ', ' + (ms.length + 1) + ') ' + WHO_SHARED +
    '.\nВведіть номер:', ui.ButtonSet.OK_CANCEL);
  if (a.getSelectedButton() !== ui.Button.OK) return null;
  const k = Number(String(a.getResponseText()).trim());
  return k >= 1 && k <= ms.length ? ms[k - 1] : WHO_SHARED;
}

/* ---------- спільний вхід ---------- */

/** «Довідник»: категорія → тип (для напряму плану). */
function catTypes_(ss) {
  const d = ss.getSheetByName(DICT_SHEET), out = {};
  if (!d) return out;
  d.getRange(D_FIRST, 1, D_LAST - D_FIRST + 1, 2).getValues().forEach(r => { if (String(r[0]).trim()) out[String(r[0]).trim()] = String(r[1] || ''); });
  return out;
}

function srcOf_(id) { id = String(id || ''); return id.indexOf('csv:') === 0 ? 'csv' : id.indexOf('pb:') === 0 ? 'pb' : 'mono'; }

/**
 * Операції одного рахунку → журнал. src: { acc: {name, kind, who}, items, pending? («Скасування … в обробці»), dateOf, timeOf, balShift?, coverFrom?, coverTo?,
 *   coverHold? (версія 0.5.29: початок частини виписки, запитаної заради «⏳ в обробці»; у ній «банк скасував» діє лише для чернеток із цією позначкою),
 *   repair? (крок 44: лише дописати пропущене; без перекидань для грейсу, «Назви в банку», боргів і позначки імпорту на «Рахунках») }
 * → { plan, written, lost }
 */
function bankIngest_(ss, src) {
  const sh = ss.getSheetByName(JOURNAL), bankSh = ss.getSheetByName(BANK_SHEET), tz = ss.getSpreadsheetTimeZone(), repair = !!src.repair;
  const journal = readJournal_(ss), debtsOn = !repair && regIsX_(ss.getSheetByName(REG_SHEET));    // покупки частинами й розстрочки: рядки «Регулярних»
  const logged = src.logged || bankLogged_(ss);                            // версія 0.5.29 (B-69): імпорт кількох рахунків читає журнал «Банк» один раз
  const ready = !repair && graceReady_(ss);                                // нова формула L (крок 42): переказ «між своїми» вже в залишку картки
  const plan = planImport_({ items: src.items, pending: src.pending, journal: journal, logged: logged, rules: readRules_(ss), dateOf: src.dateOf, timeOf: src.timeOf,
    balShift: src.balShift, coverFrom: src.coverFrom, coverHold: src.coverHold, coverTo: src.coverTo, acc: src.acc, src: src.src || 'mono', types: catTypes_(ss), autoFact: autoFact_(ss),
    debts: debtsOn ? regDebtsForBank_(ss, journal) : null, room: () => regRoomN_(ss), today: todayKey_(ss), regs: repair ? null : regsForBank_(ss),
    graceTrips: ready, jarsSaved: jarsSaved_(), outside: ready ? ownOutsideFn_(ss, src.acc) : null, start: startKey_(ss),
    peers: src.peers || null, loanIds: debtsOn ? jsonProp_(PropertiesService.getDocumentProperties(), LOAN_IDS_PROP) || {} : null,
    archived: debtsOn ? regArchNames_() : null });
  (src.extraLog || []).forEach(l => { if (!logged.has(l[0])) plan.log.push(l); });
  const w = writeDrafts_(sh, journal, plan, tz, src.acc);
  plan.vanish.forEach(row => {
    sh.getRange(row, 1, 1, J_INPUT_N).setValues([['', '', '', '', '', '', '', '']]);
    sh.getRange(row, colNum_(JC.bankId), 1, J_MOVE_N).setValues([emptyBank_().concat(['', ''])]);
  });
  const stamp = new Date(), logRows = plan.log.map(l => [stamp].concat(l).concat([src.acc.name]));
  if (logRows.length) {
    const at = Math.max(bankSh.getLastRow() + 1, BANK_LOG_FIRST);
    ensureSize_(bankSh, at + logRows.length, BANK_LOG_N).getRange(at, 1, logRows.length, BANK_LOG_N).setValues(logRows);
    if (src.logged) plan.log.forEach(l => src.logged.add(String(l[0])));  // наступний рахунок цього ж імпорту бачить і щойно записане
  }
  if (repair) return { plan: plan, written: w.written, lost: w.lost, taken: w.taken };
  accTouch_(ss, src.acc);
  let learned = [];
  try { learned = regLearnBank_(ss, plan.learn); } catch (e) { /* «Назву в банку» запише наступний збіг */ }
  const debts = debtsOn ? regFromBank_(ss, plan) : { added: [], closed: [], dropped: [], lost: [] };
  if (debtsOn && plan.loans.length) { try { loanLink_(ss, plan.loans); } catch (e) { /* зв'язок позики з рядком: наступного разу за сумою */ } }
  let grace = null;
  if (w.written || plan.recats.length) {                                  // перекидання для грейсу: пари з уже записаними рядками, комісія закриває план
    try { grace = graceTripsSync_(ss); grace.closed.forEach(x => plan.planDone.push(x)); } catch (e) { /* наступного імпорту */ }
  }
  return { plan: plan, written: w.written, lost: w.lost, taken: w.taken, debts: debts, learned: learned, grace: grace };
}

/** Номери операцій, уже записані в журнал «Банк» (оброблені раніше: могли видалити чернетку). → Set */
function bankLogged_(ss) {
  const bankSh = ss.getSheetByName(BANK_SHEET), last = bankSh ? bankSh.getLastRow() : 0;
  return new Set(last >= BANK_LOG_FIRST ? bankSh.getRange(BANK_LOG_FIRST, 2, last - BANK_LOG_FIRST + 1, 1).getValues().map(r => String(r[0])) : []);
}

/**
 * Версія 0.5.20: дописати рядки в журнал «Банк» (коли, номер операції, дата, сума, опис, MCC, коментар, комісія, в обробці, що зроблено,
 * рядок журналу, рахунок). lines: без «коли». Аркуша немає: нічого.
 */
function bankLogAdd_(ss, lines) {
  const b = ss.getSheetByName(BANK_SHEET);
  if (!b || !lines.length) return;
  const stamp = new Date(), at = Math.max(b.getLastRow() + 1, BANK_LOG_FIRST);
  ensureSize_(b, at + lines.length, BANK_LOG_N).getRange(at, 1, lines.length, BANK_LOG_N).setValues(lines.map(l => [stamp].concat(l).concat(['', '', '', '', '', '', '', '', '', '', '', '']).slice(0, BANK_LOG_N)));
}

const REFUND_SKIP = 'пропущено: скасування';
/**
 * Версія 0.5.19 (крок 44): «Скасування … в обробці», які імпорт пропустив, хоча покупку вже було списано (покупка й скасування прийшли одним
 * імпортом, як в імпорті історії). За журналом «Банк» (номер «skip:…») дописує повернення, якщо покупка є в журналі; решта лишається
 * пропущеною. Номер операції вже в журналі чи в «Банку» (наступний імпорт її таки взяв): не чіпаємо. Час операції в «Банку» не записано: 12:00.
 * → { n, sum, months: ['рррр-мм'] }
 */
function refundRepair_(ss) {
  const bankSh = ss.getSheetByName(BANK_SHEET), out = { n: 0, sum: 0, months: [] };
  if (!bankSh || !ss.getSheetByName(JOURNAL)) return out;
  const last = bankSh.getLastRow();
  if (last < BANK_LOG_FIRST) return out;
  const tz = ss.getSpreadsheetTimeZone(), log = bankSh.getRange(BANK_LOG_FIRST, 1, last - BANK_LOG_FIRST + 1, BANK_LOG_N).getValues();
  const seen = new Set(log.map(r => String(r[1])));
  readJournal_(ss).forEach(r => { if (r.bank && r.bank[0]) seen.add(String(r.bank[0])); });
  const accs = accList_(ss), byAcc = {};
  log.forEach(r => {
    const tag = String(r[1]), id = tag.slice(5), key = dateKey_(r[2], tz).slice(0, 10), amt = Number(r[3]);
    if (tag.indexOf('skip:') !== 0 || String(r[9]).indexOf(REFUND_SKIP) !== 0 || !id || seen.has(id) || !/^\d{4}-\d\d-\d\d$/.test(key) || !(amt > 0)) return;
    const name = String(r[11] || '').trim(), acc = name ? accs.find(a => a.name === name) : accs.find(a => a.kind === K_MAIN);
    if (!acc) return;
    seen.add(id);
    (byAcc[acc.name] = byAcc[acc.name] || { acc: acc, items: [] }).items.push({ id: id, _key: key, amount: Math.round(amt * 100), description: String(r[4] || ''),
      mcc: Number(r[5]) || 0, comment: String(r[6] || ''), hold: true, time: Math.floor(Utilities.parseDate(key + ' 12:00:00', tz, 'yyyy-MM-dd HH:mm:ss').getTime() / 1000) });
  });
  Object.keys(byAcc).forEach(k => {
    const g = byAcc[k], res = bankIngest_(ss, { acc: g.acc, items: [], pending: g.items, dateOf: it => it._key, src: srcOf_(g.items[0].id), balShift: null, repair: true,
      timeOf: it => it._key.slice(8, 10) + '.' + it._key.slice(5, 7) + '.' + it._key.slice(0, 4) });
    res.plan.drafts.slice(0, res.written).forEach(d => {
      out.n++; out.sum = round2_(out.sum + Math.abs(Number(d.b) || 0));
      if (out.months.indexOf(d.key.slice(0, 7)) < 0) out.months.push(d.key.slice(0, 7));
    });
  });
  if (out.n) { try { sortCore_(ss); } catch (e) { /* порядок наведе розклад */ } }
  return out;
}

/**
 * Правила «Регулярних» для імпорту: назва → { bank («Назва в банку», N), any? }; з версії 0.5.27 і борги: { bank, debt: true, kind (вид, K) }, щоб імпорт знав,
 * хто який план закриває (planFit_). Бюджетів і вимкнених немає. Аркуша немає: null.
 */
function regsForBank_(ss) {
  if (!ss.getSheetByName(REG_SHEET)) return null;
  const out = {};
  // версія 0.5.28 (B-38): «усі платежі категорії» в «Назві в банку» не отримувач: імпорт підбирає такому плану операції, як плану без назви, і її не вчить (any)
  // версія 0.5.29 (B-52): і категорія правила (cat): операція відомого отримувача бере її й тоді, коли план місяця вже закрито
  regList_(ss).forEach(r => { if (r.on && !r.budget && !out[r.name]) out[r.name] = r.debt ? { bank: r.bank, debt: true, kind: r.kind } : regAny_(r.bank) ? { bank: '', any: true } :
    { bank: r.bank, cat: r.cat, per: r.per }; });                          // per (B-74): план рідший за місячний не закриває щомісячний платіж іншого магазину
  return out;
}

/** «Назва в банку» (N) правилам, де вона ще порожня (Б, версія 0.5.15). Таблиця до версії 30 (без N): нічого. → [«назва: отримувач»] */
function regLearnBank_(ss, list) {
  const sh = ss.getSheetByName(REG_SHEET), out = [];
  if (!sh || !regIsX_(sh) || !list || !list.length) return out;
  const n = REG_LAST - REG_FIRST + 1, v = sh.getRange(REG_FIRST, 1, n, colNum_(RC.bank)).getValues(), nb = colNum_(RC.bank) - 1;
  list.forEach(x => {
    const i = v.findIndex(r => String(r[0]).trim() === x.name && REG_DEBT_KINDS.indexOf(regKind_(r[10])) < 0);
    if (i < 0 || String(v[i][nb]).trim()) return;
    sh.getRange(REG_FIRST + i, colNum_(RC.bank)).setValue(x.bank);
    v[i][nb] = x.bank; out.push(x.name + ': ' + x.bank);
  });
  return out;
}

function isPendingReversal_(it) {
  return !!it.hold && Number(it.amount) > 0 && /скасуван|cancel|reversal/i.test(String(it.description || ''));
}

/** Чиста функція: категорія операції: комісія, правило; на рахунку ФОП: надходження → «Дохід ФОП», переказ → між своїми; інакше переказ → червоний. */
function categorize_(it, amt, rules, acc, own) {
  if (it._fee) return { cat: CAT_FEE, hole: HOLE_FEE, rule: null };
  const op = { desc: it.description, comment: it.comment, mcc: it.mcc, cname: it.counterName, ciban: it.counterIban, cedrpou: it.counterEdrpou };
  const rule = matchRule_(rules, op, amt, false, 'main');
  if (rule) return { cat: rule.category, hole: rule.hole, rule: rule };
  if (own && OWN_CARD_RE.test(String(it.description || ''))) return { cat: CAT_OWN_MOVE, hole: '', rule: null };   // версія 0.5.18: «З Білої картки»… навіть без правила
  const fop = acc && acc.kind === K_FOP;
  if (fop && amt > 0) return { cat: CAT_FOP_INCOME, hole: '', rule: null };       // рахунок ФОП: раніше за запасні правила («ТОВ» тут дохід, не зарплата)
  const spare = matchRule_(rules, op, amt, false, 'spare');
  if (spare) return { cat: spare.category, hole: spare.hole, rule: spare };
  if (fop) return { cat: isTransfer_(it) && amt < 0 ? CAT_OWN_MOVE : '', hole: '', rule: null };
  return { cat: isTransfer_(it) ? CAT_TRANSFER : '', hole: '', rule: null };
}

function noteFor_(it, amt) {
  const who = String(it.counterName || '').trim(), desc = String(it.description || '');
  return [desc, who && norm_(desc).indexOf(norm_(who)) < 0 && norm_(who).indexOf(norm_(desc)) < 0 ? who : '', it.comment ? '«' + it.comment + '»' : '',
    it._feeSplit ? 'комісія ' + round2_(it._feeSplit / 100) + ' ₴, окремим рядком' : '',
    it.hold ? '⏳ в обробці' : '', amt > 0 ? 'надходження' : ''].filter(Boolean).join(' · ');
}

/** Чиста функція: ваш рядок журналу з тією ж сумою, напрямом і датою ±1 день (без номера банку, не план і не чернетка). */
function findManual_(journal, claimed, target, amt, key) {
  let best = null;
  journal.forEach(r => {
    if (r.blank || claimed[r.row] || (r.bank && r.bank[0])) return;
    if (r.e === STATUS_DRAFT || Number(r.m) === 1 || isPlan_(r.e) || isDone_(r.e) || r.key === '') return;
    if (Math.abs(Number(r.b) - target) >= 0.005) return;
    const l = Number(r.l);
    if (r.l !== '' && r.l !== null && r.l !== undefined && l !== 0 && (l < 0) !== (amt < 0)) return;
    const d = Math.abs(dayDiff_(r.key, key));
    if (d > 1) return;
    if (!best || d < best.d) best = { r: r, d: d };
  });
  return best;
}

/**
 * Чиста функція (версія 0.5.15): план «Регулярних», якому ви самі поставили «✅ факт» (коментар рівно «[Регулярний] Назва: мм.рррр», без номера банку),
 * а банк приніс оплату: той самий напрям, сума ±10 %, ±5 днів від дати рядка або раніше, у місяці плану (planEarly_). fits: (рядок) → чи може ця
 * операція закрити цей план (версія 0.5.27).
 */
function findConfirmedPlan_(journal, claimed, amt, key, types, fits) {
  let best = null;
  journal.forEach(r => {
    if (r.blank || claimed[r.row] || (r.bank && r.bank[0]) || !r.key || r.e !== STATUS_FACT || !/^\[Регулярний\] .+: \d\d\.\d{4}$/.test(String(r.d))) return;
    if (((types || {})[r.c] === T_IN) !== (amt > 0)) return;
    if (fits && !fits(r)) return;                                      // версія 0.5.27: хто який план закриває (planFit_)
    const b = Number(r.b) || 0, diff = Math.abs(b - Math.abs(amt));
    if (b <= 0 || diff > b * PLAN_TOL + 0.005) return;
    const dd = dayDiff_(key, r.key), from = planEarly_(r.key, r.ajKey);
    if (Math.abs(dd) > PLAN_DAYS && !(amt < 0 && dd < 0 && key >= from && dd >= -45)) return;   // надходження: лише ±5 днів
    const sc = diff / b + Math.abs(dd) / 100;
    if (!best || sc < best.sc) best = { r: r, sc: sc };
  });
  return best && best.r;
}

/** Чиста функція: та сама операція, що вже прийшла з іншого джерела (API і виписка): та сама сума зі знаком, дата ±1 день, той самий рахунок. */
function findOtherSource_(journal, claimed, id, amt, key, accName) {
  const src = srcOf_(id);
  return journal.find(r => r.bank && r.bank[0] && !claimed[r.row] && srcOf_(r.bank[0]) !== src && r.key &&
    Math.abs(Number(r.bank[2]) - amt) < 0.005 && Math.abs(dayDiff_(r.key, key)) <= 1 && (r.acct === accName || (!r.acct && !accName))) || null;
}

/* ---------- покупка частинами й розстрочка ---------- */

const PARTS_DAYS = 10;
/** Службові слова Mono перед магазином: «Погашення наступного платежу X» (дострокове погашення). Назва магазину без них. */
const PARTS_NEXT_RE = /^(?:наступного|чергового)\s+платежу(?:\s+|$)/i;
/** Чиста функція: магазин для порівняння (без регістру, розділових знаків і «наступного платежу»). */
function partsShop_(x) { return refundShop_(x).replace(PARTS_NEXT_RE, '').trim(); }
/** «monomarket» у кінці опису. Mono пише його по-різному: «X - monomarket», «X- monomarket», «X_monomarket» (версія 0.5.25, B-35). */
const PARTS_MONO_RE = /\s*[-–_]\s*monomarket$/i;
/** MCC, з яким Mono показує платежі частинами. Без «monomarket» «Платіж МАГАЗИН» вважаємо покупкою частинами лише з ним: інші банки так пишуть і звичайні платежі. */
const PARTS_MCC = 4829;
/** Чиста функція: опис без «monomarket» у кінці. → { body, mono } */
function partsBody_(desc) {
  const s = String(desc || '').replace(/\s+/g, ' ').trim();
  return { body: s.replace(PARTS_MONO_RE, '').trim(), mono: PARTS_MONO_RE.test(s) };
}
/**
 * Чиста функція: платіж частинами з опису Mono. → null | { kind: 'first' | 'pay' | 'final', shop, mono }
 * Версія 0.5.25 (B-35): «Платіж X» це завжди перший платіж покупки частинами, і без «monomarket» (ФОП, ТОВ, платіжний сервіс…), якщо MCC 4829.
 */
function partsOf_(desc, mcc) {
  const b = partsBody_(desc), body = b.body, mono = b.mono;
  const shop = x => String(x || '').trim().replace(PARTS_NEXT_RE, '').trim();   // «Погашення наступного платежу X»: магазин X (версія 0.5.15)
  let m = body.match(/^повне погашення(?:\s+(.+))?$/i);
  if (m) return { kind: 'final', shop: shop(m[1]), mono: mono };
  m = body.match(/^погашення(?:\s+(.+))?$/i);
  if (m && PARTS_NEXT_RE.test(String(m[1] || '').trim())) return { kind: 'pay', shop: shop(m[1]), mono: mono, next: true };   // наступний платіж наперед
  if (m) return { kind: 'pay', shop: shop(m[1]), mono: mono };
  m = body.match(/^платіж\s+(?!за\s)(.+)$/i);
  if (m && (mono || Number(mcc) === PARTS_MCC)) return { kind: 'first', shop: m[1].trim(), mono: mono };
  return null;
}

/**
 * Чиста функція (версія 0.5.25): ваше активне правило каже інше про «Платіж X» без «monomarket» (текст правила сам починається з «Платіж»,
 * категорія не «Кредит / розстрочка»): тоді це не покупка частинами, а ваша категорія.
 */
function partsRuleOff_(rules, desc) {
  const s = norm_(desc);
  if (s.indexOf('платіж ') !== 0 || PARTS_MONO_RE.test(String(desc || '').trim())) return false;
  return (rules || []).some(r => r.active === 'так' && r.category !== CAT_PARTS && r.where !== 'MCC' && r.where !== 'коментар' &&
    r.terms.some(t => { const k = norm_(t); return k.indexOf('платіж ') === 0 && s.indexOf(k) >= 0; }));
}

/** Чиста функція: рядок боргу «Регулярних» для платежу (partsFind_). → рядок або null */
function partsDebt_(debts, pt, abs) { const f = partsFind_(debts, pt, abs); return f ? f.debt : null; }

/**
 * Чиста функція: рядок боргу для платежу частинами (версія 0.5.21, B-19: і за сумою). Mono пише звичайний платіж назвою магазину, а дострокове
 * погашення назвою товару, і в одному магазині буває кілька покупок. Тож серед рядків з цією назвою («Назва в банку» чи назва; старі
 * «наступного платежу X» теж за X) той, чий платіж дорівнює сумі (до 1 ₴), а «Повне погашення»: чий залишок дорівнює сумі. Жоден з такою
 * назвою не підходить: відкритий борг частинами чи розстрочка під іншою назвою з платежем (повне погашення: залишком) рівно цієї суми,
 * якщо такий один. Інакше: перший з цією назвою (як раніше). Без магазину: повне погашення: єдиний борг з таким залишком; інакше (і платіж)
 * єдина відкрита розстрочка з таким платежем (±5 %; разом з комісією).
 * debts: [{ name, bank, dir, kind, monthly, left (null: невідомо), closed }]. → null або { debt, how: 'amt' | 'left' | 'exact' | 'name' | 'inst' }
 */
function partsFind_(debts, pt, abs) { return partsCands_(debts, pt, abs)[0] || null; }

/** Те саме, але всі рівноцінні рядки (версія 0.5.25: дві покупки в магазині з тим самим платежем). → [{ debt, how }], від першого на аркуші */
function partsCands_(debts, pt, abs) {
  const list = (debts || []).filter(d => !d.closed && d.dir === DEBT_OWE && !d.cash), final = pt.kind === 'final';   // «Кредит готівкою» має свої операції (cashOf_)
  const eq = (a, b, tol) => typeof a === 'number' && Math.abs(a - b) <= tol + 1e-9, left = d => (typeof d.left === 'number' ? d.left : null);
  const fits = (d, tol) => (final ? eq(left(d), abs, tol) : eq(Number(d.monthly), abs, tol));
  const s = partsShop_(pt.shop), one = arr => (arr.length === 1 ? arr[0] : null);
  if (s) {
    const same = x => { const t = partsShop_(x); return !!t && (t === s || (t.length >= 3 && s.length >= 3 && (t.indexOf(s) === 0 || s.indexOf(t) === 0))); };
    const named = list.filter(d => d.bank && same(d.bank)).concat(list.filter(d => !(d.bank && same(d.bank)) && same(d.name)));
    const byAmt = named.filter(d => fits(d, 1));
    if (byAmt.length) return byAmt.map(d => ({ debt: d, how: final ? 'left' : 'amt' }));
    const other = one(list.filter(d => named.indexOf(d) < 0 && (d.kind === DEBT_PARTS || d.kind === DEBT_INST) && fits(d, final ? 1 : 0.005)));
    if (other) return [{ debt: other, how: 'exact' }];                              // та сама сума до копійки: той самий борг під іншою назвою
    return named.length ? [{ debt: named[0], how: 'name' }] : [];
  }
  if (final) { const d = one(list.filter(x => fits(x, 1))); if (d) return [{ debt: d, how: 'left' }]; }   // залишок невідомий: як раніше, за платежем
  const old = (a, b) => (String(a.from || '') < String(b.from || '') ? -1 : String(a.from || '') > String(b.from || '') ? 1 : 0);
  const byPay = list.filter(d => d.kind === DEBT_INST && d.monthly > 0 && Math.abs(d.monthly - abs) <= Math.max(1, abs * 0.05));
  if (byPay.length === 1) return [{ debt: byPay[0], how: 'inst' }];
  // версія 0.5.27 (B-65): дві позики з тим самим платежем: обидві (partsPick_ візьме ту, чий несплачений місяць раніший)
  if (!final && byPay.length > 1 && byPay.every(loanDebt_)) return byPay.sort(old).map(d => ({ debt: d, how: 'inst' }));
  // версія 0.5.26 (B-46): «Розстрочка на картку»: погашення більше за залишок без комісії; рядок ще без платежу (C): перше погашення; найдавніша спершу
  const loans = list.filter(loanDebt_).sort(old);
  if (final) {                                                           // версія 0.5.27 (B-65): позика, чий залишок найближчий до суми, а не найдавніша з придатних
    const fit = loans.filter(d => left(d) !== null && left(d) > 0 && abs >= left(d) * 0.95 && abs <= left(d) * LOAN_MAX)
      .map((d, i) => ({ d: d, i: i, k: Math.abs(abs / left(d) - 1) })).sort((a, b) => a.k - b.k || a.i - b.i);
    const l = fit.length ? fit[0].d : loans.find(d => left(d) === null);
    return l ? [{ debt: l, how: 'loan' }] : [];
  }
  const l = loans.find(d => (!(d.monthly > 0) || d.est) && !(d.total > 0 && abs > d.total * 1.02));   // платежу ще немає чи він приблизний (B-62)
  return l ? [{ debt: l, how: 'loan' }] : [];
}

/** Оплата, що запізнилась: скільки днів після дати плану вона ще закриває саме його (борги; версія 0.5.25, B-48). */
const DEBT_LATE = 45;

/**
 * Чиста функція (версія 0.5.25, B-35): який рядок боргу бере платіж. cands: partsCands_; pool: журнал і вже розібрані операції цього імпорту;
 * claimed: { рядок плану: зайнято }; closing: уже закриті цим імпортом [{ name }]. → рядок боргу або null (нова покупка чи рядка немає)
 * «Платіж X» завжди перший платіж покупки. Наявний рядок підходить, якщо за ним ще немає платежів до цього дня (рядок ви додали самі), або є його
 * несплачений план поруч (план на аркуші, а платіж пізніше чи раніше на кілька днів). Інакше це ще одна покупка, навіть на ту саму суму.
 * Решта платежів: з рівноцінних той, чий несплачений місяць найраніший (дві однакові покупки гасяться по черзі).
 */
function partsPick_(cands, pt, abs, key, pool, claimed, closing) {
  const mine = d => pool.filter(o => o.key && regDebtMine_(o.d, d.name));
  if (pt.kind === 'first') {
    const c = cands.find(x => {
      if (x.how === 'name' && partsOther_(x.debt, abs)) return false;            // той самий магазин, інша сума: інша покупка (B-19)
      const rows = mine(x.debt), paid = round2_(rows.reduce((s, o) => s + (!isPlan_(o.e) && !isDone_(o.e) && o.key <= key ? Number(o.b) || 0 : 0), 0));
      if (paid <= 0.005) return true;
      return rows.some(o => (isPlan_(o.e) || handDone_(o)) && !(claimed || {})[o.row] && dayDiff_(o.key, key) <= PARTS_DAYS && dayDiff_(key, o.key) <= DEBT_LATE);
    });
    return c ? c.debt : null;
  }
  const open = cands.filter(x => !(closing || []).some(y => y.name === x.debt.name)), list = open.length ? open : cands;
  if (list.length < 2) return list.length ? list[0].debt : null;
  return list.map((x, i) => {
    const pl = partsPlan_(pool, claimed || {}, abs, key, x.debt, pt.next);
    return { d: x.debt, i: i, k: pl ? pl.key : partsNextYm_(pool, x.debt.name, key) + '-99' };
  }).sort((a, b) => (a.k < b.k ? -1 : a.k > b.k ? 1 : a.i - b.i))[0].d;
}

/**
 * Чиста функція (версія 0.5.21): платіж іншої покупки в тому ж магазині? Сума не збігається з платежем рядка (понад 1 ₴ і 10 %) і не його залишок
 * (останній платіж). Тоді «Платіж X - monomarket» це нова покупка: окремий рядок «X (2)».
 */
function partsOther_(debt, abs) {
  const m = Number(debt.monthly) || 0, l = typeof debt.left === 'number' ? debt.left : null;
  return Math.abs(m - abs) > Math.max(1, m * 0.1) && !(l !== null && Math.abs(l - abs) <= 1);
}

/** Чиста функція (версія 0.5.29): борги цього імпорту разом з назвами перенесених в архів (ctx.archived): лише щоб назва нового рядка не повторила стару. */
function partsTaken_(ctx, all) { return ctx.archived && ctx.archived.length ? all.concat(ctx.archived.map(x => ({ name: String(x) }))) : all; }

/** Чиста функція: назва нового рядка боргу: магазин, а вже є (чи була й переїхала в архів): «магазин (2)», «(3)»… */
function partsName_(base, debts) {
  const has = x => (debts || []).some(d => d.name === x);
  if (!has(base)) return base;
  for (let k = 2; k < 100; k++) if (!has(base + ' (' + k + ')')) return base + ' (' + k + ')';
  return base;
}

/**
 * Чиста функція (версія 0.5.21, B-08): місяць для «Погашення наступного платежу» без плану: перший від місяця платежу, за який ще немає
 * факту з тегом цього боргу (журнал і вже розібрані операції цього імпорту). Ваш «☑» не враховуємо: його ставлять і на цей самий платіж.
 */
function partsNextYm_(rows, name, key) {
  const paid = {};
  (rows || []).forEach(o => { if (!isPlan_(o.e) && !isDone_(o.e) && Number(o.b) > 0) { const ym = regTagYm_(o.d, name); if (ym) paid[ym] = true; } });
  let ym = key.slice(0, 7);
  for (let k = 0; k < 120 && paid[ym]; k++) ym = addDays_(lastDayOf_(ym), 1).slice(0, 7);
  return ym;
}

/** Чиста функція (версія 0.5.21, B-25): «Повернення платежу X - monomarket» (Mono скасував платіж частинами). → null | { shop, mono } */
function partsBackOf_(desc) {
  const b = partsBody_(desc), m = b.body.match(/^повернення платежу(?:\s+(.+))?$/i);
  return m ? { shop: String(m[1] || '').trim(), mono: b.mono } : null;
}
const PARTS_BACK_NOTE = '↩ повернення платежу';
/** Нова покупка частинами, старша за стільки днів (імпорт історії): рядка на «Регулярних» не додаємо; журнал «Банк»: додано рядок чи немає місця (0.5.25). */
const PARTS_OLD = 62, PARTS_NEWROW = ', новий рядок на «Регулярні»', PARTS_NOROW = ', ⚠️ на «Регулярних» немає вільного рядка';

/**
 * Чиста функція (B-25): платіж частинами, який скасовано: рядок з банку «Платіж X…» чи «Погашення X…» з тією ж сумою, від key−15 днів до key,
 * ще не скасований (taken: { рядок: 1 }); найпізніший. rows: журнал і вже розібрані операції цього імпорту.
 */
function partsPaidRow_(rows, shop, abs, key, taken) {
  const s = partsShop_(shop);
  let best = null;
  (rows || []).forEach(o => {
    const desc = String(o.bank && o.bank[1] || ''), pt = partsOf_(desc, o.bank && o.bank[3]);
    if (!pt || taken[o.row] || !o.key || o.key > key || o.key < addDays_(key, -15) || Math.abs(Math.abs(Number(o.bank[2]) || Number(o.b) || 0) - abs) > 0.005 || isPlan_(o.e)) return;
    const t = partsShop_(pt.shop);
    if (s && t && t !== s && t.indexOf(s) !== 0 && s.indexOf(t) !== 0) return;
    if (!best || o.key >= best.key) best = o;
  });
  return best;
}

/**
 * Чиста функція: план боргу в журналі. Відомий борг: його план («[Регулярний] Назва: …», старі «[Борг] Назва: …») ±10 днів (будь-яка сума);
 * невідомий: план типу «Борги» з тегом ±5 днів і ±1 % суми.
 * Версія 0.5.25 (B-48): прострочений план цього боргу (до DEBT_LATE днів) теж, і спершу найстаріший: платіж закриває найдавніший несплачений місяць.
 */
function partsPlan_(journal, claimed, abs, key, debt, next) {
  let best = null, bestS = 0;
  journal.forEach(r => {
    const d = String(r.d);
    if (claimed[r.row] || !isPlan_(r.e) || !r.key || (d.indexOf(REG_TAG) !== 0 && d.indexOf(DEBT_TAG) !== 0)) return;
    const gap = dayDiff_(r.key, key), dd = Math.abs(gap), diff = Math.abs(Number(r.b) - abs);
    // «Погашення наступного платежу X» (версія 39): найближчий несплачений план X, навіть наступного місяця (до 45 днів уперед)
    if (debt) { if ((d.indexOf(REG_TAG + debt.name + ':') !== 0 && d.indexOf(DEBT_TAG + debt.name + ':') !== 0) || gap < -DEBT_LATE || gap > (next ? 45 : PARTS_DAYS)) return; }
    else if (dd > PLAN_DAYS || diff > Math.max(1, abs * 0.01) || (d.indexOf(DEBT_TAG) !== 0 && r.i !== T_DEBT)) return;
    const sc = debt ? gap : dd * 1e6 + diff;
    if (!best || sc < bestS) { best = r; bestS = sc; }
  });
  return best;
}

/* ---------- «Розстрочка на картку» (версія 0.5.26, B-46) ---------- */
/*
 * Позика Mono на картку: надходження «Розстрочка на картку», далі погашення без назви: «Погашення наступного платежу», «Повне погашення».
 * Надходження: «Отримано в борг / кредит» (у «мої» не йде) і рядок боргу на «Регулярних» (вид «розстрочка», L: сума позики, день і «З»: через місяць).
 * Скільки платежів і яка комісія, банк в операціях не каже: платіж (C) вписуєте ви або його бере перше погашення. Не додає, якщо такий рядок уже є
 * (loanRow_: ви додали самі), позику вже погашено (loanPaid_: імпорт історії) або вона давніша за PARTS_OLD днів.
 */
const LOAN_RE = /^\s*розстрочка на картку/i, LOAN_NAME = 'Розстрочка на картку', LOAN_MAX = 1.6;
/**
 * Версія 0.5.27 (B-62): платіж і «Суму всього» нової позики скрипт рахує за вашими минулими (loanTerms_) і позначає приміткою на назві рядка, що
 * починається з LOAN_EST; «Стан» просить звірити. Змінили C чи L, або прийшло погашення рівно на цей платіж: позначка зникає.
 * (B-65) Який рядок чия позика: властивість документа loan_ids { назва рядка: номер операції банку }.
 */
const LOAN_EST = '≈ ', LOAN_EST_STATE = '≈ платіж і сума за вашими минулими позиками: звірте з Mono → «Кредити»', LOAN_IDS_PROP = 'loan_ids';
function loanEstNote_(t) {
  return LOAN_EST + 'Платіж (C) і «Суму всього» (L) таблиця порахувала за вашими минулими позиками: ' + (t.n ? t.n + ' ' + regPays_(t.n) + ', ' : '') + 'разом ' +
    String(Math.round(t.ratio * 1000) / 10).replace('.', ',') + ' % суми. Звірте з Mono → «Кредити». Змінили C чи L, або прийшло погашення на цю суму: позначка зникне.';
}
/** Чиста функція: рядок боргу «Розстрочка на картку» (за «Назвою в банку» чи назвою), ще відкритий. */
function loanDebt_(d) { return d.dir === DEBT_OWE && !d.closed && d.kind === DEBT_INST && (LOAN_RE.test(String(d.bank || '')) || LOAN_RE.test(String(d.name || ''))); }

/**
 * Чиста функція: рядок боргу цієї позики (сума abs, день key), якого не зайняла інша позика цього імпорту (taken): «Сума всього» від позики до +60 %.
 * Версія 0.5.27 (B-65): рядок, уже зв'язаний з іншою операцією банку (ids: { назва: номер операції }), не підходить, хоч сума й схожа.
 */
function loanRow_(debts, abs, key, taken, ids, id) {
  return debts.find(d => loanDebt_(d) && !taken['=' + d.name] && !(ids && ids[d.name] && String(ids[d.name]) !== String(id || '')) &&
    (!(d.total > 0) || (d.total >= abs * 0.98 && d.total <= abs * LOAN_MAX)) && (!d.from || Math.abs(dayDiff_(d.from, key)) <= PARTS_OLD)) || null;
}

/**
 * Чиста функція (версія 0.5.27, B-62): умови ваших позик «Розстрочка на картку» за історією операцій. rows: журнал (і операції цього імпорту).
 * ratio: у скільки разів повернене більше за позичене: позика, далі одне «Повне погашення» без інших погашень між ними (повернули одразу все з комісією),
 *   або серія рівних погашень, що разом дають таку ж частку. Потрібні щонайменше дві позики з тим самим ratio (різниця до 0,004).
 * n: скільки платежів: серії рівних погашень без назви («Погашення наступного платежу» … «Повне погашення» на ту саму суму ±1 ₴) однакової довжини
 *   (від двох платежів); серії різної довжини чи жодної: 0 (платіж не рахуємо).
 * → { ratio, n } або null
 */
function loanTerms_(rows) {
  const ev = (rows || []).filter(o => o.bank && o.bank[0] && o.key && !isPlan_(o.e) && Number(o.bank[2])).map(o => {
    const a = Number(o.bank[2]), pt = a < 0 ? partsOf_(o.bank[1], o.bank[3]) : null;
    return a > 0 && LOAN_RE.test(String(o.bank[1])) ? { k: 'in', key: o.key, t: bankMinutes_(o.bank[4]), abs: a } :
      pt && !pt.shop && pt.kind !== 'first' ? { k: pt.kind, key: o.key, t: bankMinutes_(o.bank[4]), abs: -a } : null;
  }).filter(Boolean).sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : a.t - b.t));
  const ratios = [], lens = [], ins = ev.filter(x => x.k === 'in'), pays = ev.filter(x => x.k !== 'in'), used = {}, got = {};
  const before = (z, x) => z.key < x.key || (z.key === x.key && z.t <= x.t);
  pays.forEach((x, i) => {                                                  // серія рівних погашень, остання «Повне погашення»
    if (x.k !== 'final') return;
    const same = [];
    for (let j = i - 1; j >= 0; j--) if (!used[j] && pays[j].k === 'pay' && Math.abs(pays[j].abs - x.abs) <= 1) same.push(j);
    if (!same.length) return;
    same.forEach(j => { used[j] = 1; }); used[i] = 1;
    const len = same.length + 1, total = x.abs * len, first = pays[same[same.length - 1]];
    lens.push(len);
    const k = ins.map((z, q) => q).filter(q => !got[q] && before(ins[q], first) && total >= ins[q].abs && total <= ins[q].abs * LOAN_MAX)
      .sort((p, q) => total / ins[p].abs - total / ins[q].abs)[0];
    if (k !== undefined) { got[k] = 1; ratios.push(total / ins[k].abs); }
  });
  pays.forEach((x, i) => {                                                  // позику повернули одним «Повним погашенням» (з комісією)
    if (x.k !== 'final' || used[i]) return;
    const k = ins.map((z, q) => q).filter(q => !got[q] && before(ins[q], x) && x.abs >= ins[q].abs && x.abs <= ins[q].abs * LOAN_MAX)
      .sort((p, q) => x.abs / ins[p].abs - x.abs / ins[q].abs)[0];
    if (k !== undefined) { got[k] = 1; ratios.push(x.abs / ins[k].abs); }
  });
  if (ratios.length < 2) return null;
  const sorted = ratios.slice().sort((a, b) => a - b), mid = sorted[Math.floor(sorted.length / 2)], close = ratios.filter(r => Math.abs(r - mid) <= 0.004);
  if (close.length < 2 || close.length * 2 < ratios.length) return null;
  const ratio = Math.round(close.reduce((s, r) => s + r, 0) / close.length * 10000) / 10000;
  return { ratio: ratio, n: lens.length && lens.every(l => l === lens[0]) ? lens[0] : 0 };
}

/**
 * Чиста функція: позику x { key, time, abs } уже погашено? Погашення без назви й без тегу боргу після неї, разом не менші за позику, останнє «Повне
 * погашення». Враховані додаються в taken { рядок: 1 }, щоб наступна позика їх не взяла.
 */
function loanPaid_(rows, x, taken) {
  const t0 = bankMinutes_(x.time), ops = rows.filter(o => o.bank && o.bank[0] && o.key && Number(o.bank[2]) < 0 && !taken[o.row] && !isPlan_(o.e) && String(o.d).indexOf(REG_TAG) !== 0 &&
    (o.key > x.key || (o.key === x.key && bankMinutes_(o.bank[4]) >= t0)))
    .map(o => ({ o: o, pt: partsOf_(o.bank[1], o.bank[3]) })).filter(z => z.pt && !z.pt.shop)
    .sort((a, b) => (a.o.key < b.o.key ? -1 : a.o.key > b.o.key ? 1 : bankMinutes_(a.o.bank[4]) - bankMinutes_(b.o.bank[4])));
  let sum = 0, used = [];
  for (const z of ops) {
    sum = round2_(sum - Number(z.o.bank[2])); used.push(z.o.row);
    if (z.pt.kind !== 'final') continue;
    if (sum >= x.abs * 0.98 && sum <= x.abs * LOAN_MAX) { used.forEach(r => { taken[r] = 1; }); return true; }
    sum = 0; used = [];                                                    // це погашення іншої позики
  }
  return false;
}

/** Крок 53 (B-46): червоні «Розстрочка на картку»: «Отримано в борг / кредит»; ще не погашеній за останні два місяці рядок боргу. → { cats, loans } */
function loanRepair_(ss) {
  const j = ss.getSheetByName(JOURNAL), res = { cats: 0, loans: [] };
  if (!j || catTypes_(ss)[CAT_LOAN_IN] !== T_IN) return res;
  const rows = readJournal_(ss), auto = autoFact_(ss), reg = ss.getSheetByName(REG_SHEET), x30 = !!reg && regIsX_(reg);
  const ctx = { debts: x30 ? regDebtsForBank_(ss, rows) : null, today: todayKey_(ss), journal: rows }, out = { newDebts: [], closeDebts: [], drafts: [], loans: [] };
  rows.filter(r => !r.blank && r.bank && r.bank[0] && r.key && Number(r.bank[2]) > 0 && looseCat_(r.c) && !isPlan_(r.e) && LOAN_RE.test(String(r.bank[1])))
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : bankMinutes_(a.bank[4]) - bankMinutes_(b.bank[4])))
    .forEach(r => {
      j.getRange(r.row, colNum_(JC.cat)).setValue(CAT_LOAN_IN);
      if (auto && r.e === STATUS_DRAFT && String(r.d).indexOf('⏳') < 0) j.getRange(r.row, colNum_(JC.status)).setValue(STATUS_FACT);
      res.cats++;
      loanAdd_(ctx, out, { id: String(r.bank[0]), key: r.key, time: r.bank[4], abs: Number(r.bank[2]), who: r.g || '' }, () => null);
    });
  if (out.newDebts.length) regFromBank_(ss, out);
  res.loans = out.loans;
  return res;
}

/** Позика з імпорту: рядок боргу в out.newDebts (якщо потрібен) і запис для звіту. x: { key, time, abs, who } */
function loanAdd_(ctx, out, x, room) {
  if (!ctx.debts || (ctx.today && dayDiff_(ctx.today, x.key) > PARTS_OLD)) return;
  const taken = out.loanTaken = out.loanTaken || {}, all = ctx.debts.concat(out.newDebts), had = {};
  const pool = ctx.journal.concat(out.drafts.map((d, i) => Object.assign({ row: 'd' + i }, d)));
  pool.forEach(o => { if (o.bank && o.bank[0]) had[String(o.bank[0])] = 1; });
  const later = (ctx.items || []).filter(it => Number(it.amount) < 0 && !it._fee && !had[String(it.id)])   // погашення далі в цьому ж імпорті (історія)
    .map(it => ({ row: 'i' + it.id, key: ctx.dateOf(it), d: '', e: '', bank: [String(it.id), String(it.description || ''), round2_(it.amount / 100), Number(it.mcc || 0), ctx.timeOf ? ctx.timeOf(it) : '', ''] }));
  if (loanPaid_(pool.concat(later), x, taken)) return;
  // версія 0.5.27 (B-65): рядок і позика зв'язані номером операції банку: нова позика не «впізнає» себе в чужому рядку зі схожою сумою
  const ids = ctx.loanIds || null, linked = ids && x.id ? Object.keys(ids).find(k => String(ids[k]) === String(x.id)) : '';
  const have = (linked && all.find(d => d.name === linked && loanDebt_(d))) || loanRow_(all, x.abs, x.key, taken, ids, x.id);
  const next = addDays_(lastDayOf_(x.key.slice(0, 7)), 1).slice(0, 7), day = Number(x.key.slice(8, 10));
  const name = have ? have.name : partsName_(LOAN_NAME, partsTaken_(ctx, all));
  taken['=' + name] = 1;
  // версія 0.5.27 (B-62): платіж і суму з комісією рахуємо за вашими минулими позиками (якщо вони однакові); інакше їх впишете ви чи перше погашення
  const terms = have ? null : (ctx.loanTerms !== undefined ? ctx.loanTerms : loanTerms_(pool.concat(later))), total = terms ? round2_(x.abs * terms.ratio) : x.abs;
  const monthly = terms && terms.n ? round2_(total / terms.n) : 0;
  if (!have) out.newDebts.push({ row: null, name: name, bank: LOAN_NAME, dir: DEBT_OWE, monthly: monthly, total: total, left: total, day: day,
    from: next + '-' + pad2_(Math.min(day, Number(lastDayOf_(next).slice(8)))), kind: DEBT_INST, cat: CAT_PARTS, closed: '', who: x.who, sure: true, loan: true,
    est: terms ? loanEstNote_(terms) : '', noRow: room() !== null && out.newDebts.length >= room() });
  out.loans.push({ key: x.key, abs: x.abs, name: name, have: !!have, id: x.id || '', monthly: monthly, total: terms ? total : 0, n: terms ? terms.n : 0 });
}

/** Версія 0.5.27 (B-65): запам'ятати, який рядок «Регулярних» чия позика (номер операції банку); рядків, яких уже немає, не тримаємо. loans: [{ name, id }] */
function loanLink_(ss, loans) {
  const sh = ss.getSheetByName(REG_SHEET), dp = PropertiesService.getDocumentProperties();
  if (!sh) return 0;
  const names = sh.getRange(REG_FIRST, 1, REG_LAST - REG_FIRST + 1, 1).getValues().map(r => String(r[0]).trim()), was = dp.getProperty(LOAN_IDS_PROP) || '{}', map = jsonProp_(dp, LOAN_IDS_PROP) || {};
  let k = 0;
  (loans || []).forEach(l => { if (l.id && l.name && names.indexOf(l.name) >= 0 && String(map[l.name] || '') !== String(l.id)) { map[l.name] = String(l.id); k++; } });
  Object.keys(map).forEach(n => { if (names.indexOf(n) < 0) delete map[n]; });
  const now = JSON.stringify(map);
  if (now !== was) dp.setProperty(LOAN_IDS_PROP, now);
  return k;
}

/* ---------- «Кредит готівкою на N днів» (версія 0.5.27, B-61) ---------- */
/*
 * Позика Mono з відсотками за період. В операціях: надходження «Кредит готівкою на 13 днів»; кожні 13 днів «Списання процентів Кредит готівкою на
 * 13 днів»; тіло повертають «Часткове дострокове погашення Кредит готівкою на 13 днів» і «Погашення Кредит готівкою на 13 днів».
 * Надходження: «Отримано в борг / кредит» (у «мої» не йде) і рядок боргу на «Регулярних»: вид «кредит», «З» (F) день позики, C і L сума позики,
 * M відсотки за один період (за ставкою з попередньої такої позики; її немає: порожньо, впише перше списання відсотків), O ліміт «Mono: кредит готівкою».
 * План один (regCashWanted_, 37_Debts.gs): тіло й відсотки в день строку; не погасили: строк сам переходить на наступні N днів.
 * Погашення: «Кредит / розстрочка» з тегом рядка, зменшують залишок; залишку немає: «Закрито». Відсотки: «Комісії й відсотки банку», у борг не йдуть.
 * Ще одна позика поверх відкритої: сума рядка більшає. Нова після повернутої: її рядком стає той самий (нова сума й «З», «Закрито» стирається).
 * Уже погашена (імпорт історії) чи давніша за PARTS_OLD днів: лише категорії, без рядка.
 * Період в описі не названо: 30 днів. Ваше правило для такого опису з іншою категорією важливіше.
 */
const CASH_RE = /кредит готівкою(?:\s+на\s+(\d+)\s+дн\S*)?/i, CASH_DAYS = 30;
const CASH_IN_RE = /^(кредит готівкою(?:\s+на\s+\d+\s+дн\S*)?)$/i;
const CASH_PAY_RE = /^(?:(часткове|повне)\s+)?(?:дострокове\s+)?погашення\s+(?:кредиту\s+)?(кредит готівкою.*)$/i;
const CASH_INT_RE = /^списання\s+(?:процентів|відсотків)\s+(?:за\s+)?(кредит готівкою.*)$/i;

/** Чиста функція: скільки днів у періоді «Кредиту готівкою» з назви (рядка чи операції); це не він: 0. */
function cashDays_(s) { const m = String(s || '').match(CASH_RE); return m ? Number(m[1]) || CASH_DAYS : 0; }
/** Чиста функція: назва позики для порівняння (малі літери, один пробіл). */
function cashKey_(s) { const m = String(s || '').replace(/\s+/g, ' ').match(CASH_RE); return m ? m[0].toLowerCase() : ''; }

/** Чиста функція: операція за «Кредитом готівкою». amt: сума зі знаком. → null | { kind: 'in' | 'pay' | 'final' | 'interest', name, days } */
function cashOf_(desc, amt) {
  const s = String(desc || '').replace(/\s+/g, ' ').trim();
  let name = '', kind = '';
  if (amt > 0) { const m = s.match(CASH_IN_RE); if (m) { name = m[1]; kind = 'in'; } }
  else if (amt < 0) {
    const i = s.match(CASH_INT_RE), p = i ? null : s.match(CASH_PAY_RE);
    if (i) { name = i[1]; kind = 'interest'; }
    else if (p) { name = p[2]; kind = /^повне/i.test(p[1] || '') ? 'final' : 'pay'; }
  }
  return kind ? { kind: kind, name: name.trim(), days: cashDays_(name) } : null;
}

/** Чиста функція: відкритий рядок боргу цієї позики (за «Назвою в банку» чи назвою), у якому ще є залишок. debts: regDebtsForBank_ */
function cashRow_(debts, name) {
  const k = cashKey_(name);
  return (debts || []).find(d => !d.closed && d.dir === DEBT_OWE && d.cash > 0 && d.left !== 0 && (cashKey_(d.bank) === k || (!d.bank && cashKey_(d.name) === k))) || null;
}

/** Операції цієї позики з рядків журналу (і ще не записаних операцій імпорту), від найдавнішої. → [{ o, ch (cashOf_), abs, t (хвилини) }] */
function cashOps_(rows, name) {
  const k = cashKey_(name);
  return (rows || []).map(o => ({ o: o, ch: o.bank && o.bank[0] && o.key && !isPlan_(o.e) && Number(o.bank[2]) ? cashOf_(o.bank[1], Number(o.bank[2])) : null }))
    .filter(z => z.ch && cashKey_(z.ch.name) === k).map(z => Object.assign(z, { abs: Math.abs(Number(z.o.bank[2])), t: bankMinutes_(z.o.bank[4]) }))
    .sort((a, b) => (a.o.key < b.o.key ? -1 : a.o.key > b.o.key ? 1 : a.t - b.t));
}

/**
 * Чиста функція: позику x { key, time, abs, name } уже повернули? Погашення цієї позики після неї й до наступної такої позики разом не менші за неї
 * (імпорт історії: рядка боргу не треба).
 */
function cashPaid_(rows, x) {
  const t0 = bankMinutes_(x.time), after = z => z.o.key > x.key || (z.o.key === x.key && z.t >= t0);
  let sum = 0;
  for (const z of cashOps_(rows, x.name).filter(after)) {
    if (z.ch.kind === 'in') { if (z.o.key === x.key && z.t === t0 && Math.abs(z.abs - x.abs) < 0.005) continue; break; }
    if (z.ch.kind !== 'interest') sum = round2_(sum + z.abs);
  }
  return sum >= x.abs * 0.98;
}

/**
 * Чиста функція: ставка за день з попередньої такої позики: перше списання відсотків після позики, до якого тіло ще не гасили: відсотки / (сума × днів).
 * Найновіша така пара. Немає: 0.
 */
function cashRate_(rows, name) {
  const ops = cashOps_(rows, name);
  let rate = 0;
  ops.forEach((z, i) => {
    if (z.ch.kind !== 'in') return;
    const next = ops[i + 1];
    if (!next || next.ch.kind !== 'interest') return;
    const days = dayDiff_(next.o.key, z.o.key);
    if (days > 0 && z.abs > 0) rate = next.abs / (z.abs * days);
  });
  return rate > 0 && rate < 0.05 ? rate : 0;
}

/**
 * Позика «Кредит готівкою» з імпорту: рядок боргу в out.newDebts (чи більша сума відкритого рядка: out.topDebts) і запис для звіту (out.cash).
 * x: { id, key, time, abs, who, name, days }
 */
function cashAdd_(ctx, out, x, room) {
  if (!ctx.debts || (ctx.today && dayDiff_(ctx.today, x.key) > PARTS_OLD)) return;
  const all = ctx.debts.concat(out.newDebts), had = {};
  const pool = ctx.journal.concat(out.drafts.map((d, i) => Object.assign({ row: 'd' + i }, d)));
  pool.forEach(o => { if (o.bank && o.bank[0]) had[String(o.bank[0])] = 1; });
  const later = (ctx.items || []).filter(it => !it._fee && !had[String(it.id)] && String(it.id) !== String(x.id))   // погашення далі в цьому ж імпорті (історія)
    .map(it => ({ row: 'i' + it.id, key: ctx.dateOf(it), d: '', e: '', bank: [String(it.id), String(it.description || ''), round2_(it.amount / 100), Number(it.mcc || 0), ctx.timeOf ? ctx.timeOf(it) : '', ''] }));
  if (cashPaid_(pool.concat(later), x)) return;
  const have = cashRow_(all, x.name), due = addDays_(x.key, x.days);
  if (have) {                                                             // ще одна позика поверх відкритої
    if (have.row === null && !have.wait) { have.total = round2_((have.total || 0) + x.abs); have.monthly = round2_((have.monthly || 0) + x.abs); have.left = round2_((have.left || 0) + x.abs); }
    else out.topDebts.push({ name: have.name, add: x.abs });
    out.cash.push({ key: x.key, abs: x.abs, name: have.name, have: true, due: '', fee: 0, days: x.days });
    return;
  }
  const rate = cashRate_(pool, x.name), fee = rate ? round2_(x.abs * rate * x.days) : 0, k = cashKey_(x.name);
  // попередню таку позику вже повернуто, її рядок на місці: він стає рядком нової (рядків на «Регулярних» небагато, а така позика буває щомісяця)
  const was = all.find(d => d.row && d.cash > 0 && d.dir === DEBT_OWE && d.closed !== 'вимкнено' && (d.closed || d.left === 0) && (cashKey_(d.bank) === k || (!d.bank && cashKey_(d.name) === k)));
  if (was) {
    Object.assign(was, { closed: '', total: x.abs, monthly: x.abs, left: x.abs, from: x.key, fee: fee });
    out.closeDebts = out.closeDebts.filter(c => c.name !== was.name);
    out.topDebts = out.topDebts.filter(t => t.name !== was.name).concat([{ name: was.name, reopen: true, sum: x.abs, fee: fee, from: x.key, day: Number(due.slice(8, 10)) }]);
    out.cash.push({ key: x.key, abs: x.abs, name: was.name, have: false, again: true, due: due, fee: fee, days: x.days });
    return;
  }
  const name = partsName_(x.name.slice(0, 60), partsTaken_(ctx, all));
  out.newDebts.push({ row: null, name: name, bank: x.name, dir: DEBT_OWE, monthly: x.abs, total: x.abs, left: x.abs, day: Number(due.slice(8, 10)), from: x.key, kind: RK.credit, cat: CAT_PARTS,
    closed: '', who: x.who, sure: true, cash: x.days, fee: fee, lim: REG_LIM_CASH, noRow: room() !== null && out.newDebts.length >= room() });
  out.cash.push({ key: x.key, abs: x.abs, name: name, have: false, due: due, fee: fee, days: x.days });
}

/* ---------- накопичення: свої банки Mono й депозит (версія 0.5.21, B-10) ---------- */
/*
 * Банка Mono в описі: «Поповнення «Назва»», «Регулярне поповнення «Назва»» (гроші з картки в банку); «Часткове зняття банки «Назва»»,
 * «Виплата банки «Назва»» (з банки на картку: так буває лише зі своєю банкою). Депозит: «Поповнення депозиту», «Відкриття депозиту»;
 * назад «Повернення депозиту», «Закриття депозиту», «Виплата депозиту» (відсотки за депозитом не тут: це надходження).
 * Своя банка: є у вашому Mono (client-info, назви в docProps 'mono_jars' після імпорту) або з неї вже знімали гроші на картку. Чужа чи
 * благодійна банка (збір друзів чи фонду) лишається переказом: оберіть категорію самі.
 * Накопичення окремо від витрат: поповнення своєї банки чи депозиту йде в категорію накопичень («Заощадження»; план накопичень поруч за датою
 * й сумою, як «Заплати собі», закривається ним), зняття: мінусом у категорії останнього поповнення тієї ж банки, тож гроші повертаються в «мої».
 * Скільки зараз у кожній банці: «💰 Накопичення» на «Регулярних» (49_Savings.gs).
 */
const SAVE_IN_RE = /^(?:регулярне\s+)?поповнення\s+[«"“](.+)[»"”]$/i;
const SAVE_OUT_RE = /^(?:(?:часткове\s+)?зняття\s+(?:з\s+)?банки|виплата\s+(?:з\s+)?банки)\s+[«"“](.+)[»"”]$/i;
const SAVE_DEP_IN_RE = /^(?:поповнення|відкриття)\s+депозиту(?:\s|$)/i;
const SAVE_DEP_OUT_RE = /^(?:повернення|закриття|виплата|зняття\s+з)\s+депозиту(?:\s|$)/i;
const SAVE_MARK = '🫙 накопичення', SAVE_CAT = 'Заощадження', SAVE_PLAN_TYPES = [T_SAVE, T_RESERVE], OWN_PLAN_TYPES = [T_SAVE, T_RESERVE, T_DEBT];
const JARS_PROP = 'mono_jars', JARS_KEEP = 200;

/** Чиста функція: ключ назви банки для порівняння: малі літери й цифри, без емодзі, «₴» і розділових знаків. */
function jarKey_(title) { return String(title || '').toLowerCase().replace(/[ʼ’`']/g, '').replace(/[^a-zа-яёіїєґ0-9%]+/g, ' ').trim(); }

/** Чиста функція: банка чи депозит в описі банку. → { dir: 'in' (з картки в накопичення) | 'out' (назад на картку), jar: ключ банки або '', dep } або null */
function saveOf_(desc) {
  const s = String(desc || '').trim();
  let m = SAVE_IN_RE.exec(s);
  if (m) return { dir: 'in', jar: jarKey_(m[1]), dep: false };
  m = SAVE_OUT_RE.exec(s);
  if (m) return { dir: 'out', jar: jarKey_(m[1]), dep: false };
  if (SAVE_DEP_IN_RE.test(s)) return { dir: 'in', jar: '', dep: true };
  if (SAVE_DEP_OUT_RE.test(s)) return { dir: 'out', jar: '', dep: true };
  return null;
}

/** Чиста функція: ключі своїх банок: назви з Mono (saved) і банки, з яких гроші знімали на картку (описи descs). → { ключ: 1 } */
function jarsOwn_(saved, descs) {
  const own = {};
  (saved || []).forEach(k => { k = jarKey_(k); if (k) own[k] = 1; });
  (descs || []).forEach(d => { const s = saveOf_(d); if (s && s.dir === 'out' && s.jar) own[s.jar] = 1; });
  return own;
}

/** Чиста функція: своя банка чи депозит, і напрям той самий, що в суми (поповнення: списання). → saveOf_ або null */
function saveOwn_(desc, amt, own) {
  const s = saveOf_(desc);
  return s && (s.dep || (!!s.jar && !!(own || {})[s.jar])) && (s.dir === 'in') === (amt < 0) ? s : null;
}

/** Чиста функція: категорія накопичень з «Довідника»: «Заощадження», інакше «Заплати собі», інакше перша з типом «Заощадження»; немає: ''. */
function saveCat_(types) {
  types = types || {};
  if (types[SAVE_CAT] === T_SAVE) return SAVE_CAT;
  if (types[CAT_SELF] === T_SAVE) return CAT_SELF;
  return Object.keys(types).find(c => types[c] === T_SAVE) || '';
}

/**
 * Чиста функція: категорія для зняття з банки чи депозиту: категорія накопичень останнього поповнення тієї ж банки (депозиту) до дати key,
 * інакше saveCat_. rows: рядки журналу (readJournal_) чи чернетки імпорту. Версія 0.5.26 (B-45): amt: скільки знято; з категорії виймаємо не більше,
 * ніж туди з цієї банки поклали (решту в «Заощадження»): інакше «Відкладено на погашення» ставало від'ємним.
 */
function saveBackCat_(rows, sv, types, key, amt) {
  const last = {}, net = {};
  (rows || []).forEach(r => {
    if (!r || !r.bank || !r.bank[0] || isPlan_(r.e) || isDone_(r.e) || !r.c || SAVE_PLAN_TYPES.indexOf((types || {})[r.c]) < 0 || (key && r.key > key)) return;
    const s = saveOf_(r.bank[1]);
    if (!s || s.dep !== sv.dep || s.jar !== sv.jar) return;
    net[r.c] = round2_((net[r.c] || 0) + (s.dir === 'in' ? 1 : -1) * Math.abs(Number(r.b) || 0));
    if (s.dir === 'in' && (!last[r.c] || r.key > last[r.c])) last[r.c] = r.key;
  });
  const cats = Object.keys(last).sort((a, b) => (last[a] > last[b] ? -1 : last[a] < last[b] ? 1 : 0));
  return (typeof amt === 'number' ? cats.find(c => net[c] >= amt - 0.005) : cats[0]) || saveCat_(types);
}

/**
 * Крок 53 (B-45): зняття з банки, яке імпорт записав у категорію «на погашення ліміту» (тип «Резерв»), хоч туди з цієї банки поклали менше:
 * категорія за новим правилом (saveBackCat_). Ваші рядки без позначки імпорту не чіпає. → [{ key, abs, was, now }]
 */
function saveRepair_(ss) {
  const j = ss.getSheetByName(JOURNAL), out = [];
  if (!j) return out;
  const rows = readJournal_(ss), types = catTypes_(ss), start = startKey_(ss);
  rows.filter(r => !r.blank && r.bank && r.bank[0] && r.key >= start && types[r.c] === T_RESERVE && String(r.d).indexOf(SAVE_MARK + ' назад') >= 0 && (saveOf_(r.bank[1]) || {}).dir === 'out')
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : bankMinutes_(a.bank[4]) - bankMinutes_(b.bank[4])))
    .forEach(r => {
      const abs = Math.abs(Number(r.b) || 0), now = saveBackCat_(rows.filter(q => q !== r), saveOf_(r.bank[1]), types, r.key, abs);
      if (!now || now === r.c) return;
      j.getRange(r.row, colNum_(JC.cat)).setValue(now);
      out.push({ key: r.key, abs: abs, was: r.c, now: now }); r.c = now;
    });
  return out;
}

/** Ключі банок з Mono, збережені імпортом. */
function jarsSaved_() {
  try { const x = JSON.parse(PropertiesService.getDocumentProperties().getProperty(JARS_PROP) || '[]'); return Array.isArray(x) ? x : []; } catch (e) { return []; }
}

/** Банки з відповіді Mono (client-info, jars) → ключі в docProps (до JARS_KEEP, нові в кінці; закриті лишаються: їхні старі операції теж свої). → скільки нових */
function jarsRemember_(jars) {
  const keys = (Array.isArray(jars) ? jars : []).map(j => jarKey_(j && j.title)).filter(Boolean), was = jarsSaved_();
  const add = keys.filter((k, i) => keys.indexOf(k) === i && was.indexOf(k) < 0);
  if (add.length) PropertiesService.getDocumentProperties().setProperty(JARS_PROP, JSON.stringify(was.concat(add).slice(-JARS_KEEP)));
  return add.length;
}

/* ---------- свої картки й рахунки поза таблицею (версія 0.5.26, B-36, B-37) ---------- */
/*
 * Переказ між своїми нейтральний («Переказ між своїми рахунками»: ні в «мої», ні у витрати) лише тоді, коли його видно з обох боків: пара на іншому
 * вашому рахунку в таблиці. Рахунку в таблиці немає (не підключено, валютний):
 *   - гроші з нього («З Білої картки», «З гривневого рахунку ФОП», «З доларової картки»): «Переказ з власного рахунку», ідуть у «мої». Те, що раніше
 *     пішло на свою картку «між своїми» й ще не повернулось, повертається теж «між своїми» (ownFloat_);
 *   - кругла сума від OWN_ASK з картки може бути й позикою (розстрочка на ту картку): чернетка «між своїми» з питанням, поки що не в «моїх»;
 *   - гроші на неї («На білу картку»): червоне «уточніть»: з «моїх» пішли, куди саме, таблиця не бачить.
 * Картку підключили й завантажили її історію: пари знаходяться, і ті самі рядки стають «між своїми».
 * Рахунок ФОП у таблиці: у «мої» він не йде, тож переказ з нього на картку теж «Переказ з власного рахунку», а на рахунку ФОП «між своїми».
 */

/** Опис Mono для переказу між своїми картками: «З Білої картки», «На чорну картку», «З Платинової картки»… */
const OWN_CARD_RE = /^\s*(?:з|на)\s+(?:біл|чорн|залізн|платинов|жовт|platinum|iron|black|white)\S*\s+картк/i;
/** Надходження зі своїх рахунків, які не картка в гривні: «З гривневого рахунку ФОП», «З доларової картки». */
const OWN_OTHER_RE = /^\s*з\s+(?:гривнев|доларов|євр|валютн)\S*\s+(?:рахунк|картк)/i;
/** Колір картки в описі чи назві рахунку → вид рахунку Mono (client-info). */
const OWN_COLORS = [['white', /біл|white/i], ['black', /чорн|black/i], ['iron', /залізн|iron/i], ['platinum', /платинов|platinum/i], ['yellow', /жовт|yellow/i]];
/** Кругла сума (тисячі) від OWN_ASK з картки поза таблицею: питаємо, чи це не позика. */
const OWN_ASK = 5000, OWN_ASK_MARK = '💡 ваші гроші чи позика?';
const OWN_ASK_NOTE = OWN_ASK_MARK + ' Ваші: «' + CAT_FROM_OWN + '», розстрочка чи позика: «' + CAT_LOAN_IN + '»';
const OWN_OUT_NOTE = '💡 цієї картки немає в таблиці: підключіть її («🚀 Підключення», крок 1) або оберіть, на що пішли гроші';

/** Чиста функція: опис переказу зі своєї картки чи рахунку (на свою картку). */
function ownText_(desc) { return OWN_CARD_RE.test(String(desc || '')) || OWN_OTHER_RE.test(String(desc || '')); }
/** Чиста функція: коментар без наших підказок про свою картку. */
function ownClean_(d) { return String(d || '').split(' · ').filter(x => x.indexOf(OWN_ASK_MARK) !== 0 && x !== OWN_OUT_NOTE).join(' · '); }

/** Чиста функція: опис про свій рахунок, якого немає серед accs (рахунки таблиці, крім того, що імпортується: [{ name, kind }]). */
function ownOutside_(desc, accs) {
  const s = String(desc || ''), has = f => (accs || []).some(f);
  if (OWN_OTHER_RE.test(s)) return !(/фоп/i.test(s) && has(a => a.kind === K_FOP));
  if (!OWN_CARD_RE.test(s)) return false;
  const c = OWN_COLORS.find(x => x[1].test(s));
  return !!c && !has(a => a.kind !== K_FOP && c[1].test(String(a.name || '')));
}

/** Перевірка ownOutside_ для рахунку acc (сім'я: лише рахунки тієї ж людини). «Рахунки» читаються, лише коли є такий опис. → (опис) => так / ні */
function ownOutsideFn_(ss, acc) {
  let list = null;
  return desc => {
    if (!ownText_(desc)) return false;
    if (!list) list = accList_(ss).filter(a => a.name !== (acc || {}).name && (!(acc || {}).who || !a.who || a.who === acc.who));
    return ownOutside_(desc, list);
  };
}

/** Перше число місяця «Старту обліку» ('рррр-мм-01') або ''. */
function startKey_(ss) {
  const s = ss.getSheetByName(SETTINGS_SHEET), k = s ? dateKey_(s.getRange(SET.start).getValue(), ss.getSpreadsheetTimeZone()) : '';
  return k ? k.slice(0, 7) + '-01' : '';
}

/** Чиста функція: кругла сума з картки (не з рахунку ФОП чи валютного), про яку питаємо. */
function ownAsk_(desc, amt) { return OWN_CARD_RE.test(String(desc || '')) && Number(amt) >= OWN_ASK && Math.abs(Number(amt) % 1000) < 0.005; }

/** Чиста функція: що ви двічі й частіше однаково відповіли про круглі суми з такої картки (категорія) або ''. */
function ownAskCat_(journal) {
  const cats = journal.filter(r => r.bank && r.bank[0] && r.e === STATUS_FACT && ownAsk_(r.bank[1], r.bank[2]) && r.c !== CAT_OWN_MOVE && !looseCat_(r.c)).map(r => r.c);
  return cats.length >= 2 && cats.every(c => c === cats[0]) ? cats[0] : '';
}

/**
 * Крок 53 (B-36): уже записані надходження зі своїх рахунків, яких немає в таблиці: «Переказ з власного рахунку» («мої»). З місяця старту обліку; лише
 * «між своїми» чи червоні, без пари на іншому рахунку. Перекидання для грейсу, повернення того, що пішло «між своїми», і круглі суми (може бути позика:
 * скажете ви) не чіпає. → { put, ask: [{ key, abs, desc }] }
 */
function ownRepair_(ss) {
  const out = { put: [], ask: [] }, j = ss.getSheetByName(JOURNAL);
  if (!j || catTypes_(ss)[CAT_FROM_OWN] !== T_IN || !graceReady_(ss)) return out;
  const rows = readJournal_(ss), start = startKey_(ss), accs = accList_(ss), auto = autoFact_(ss);
  const ours = r => !r.blank && r.bank && r.bank[0] && r.key && !isPlan_(r.e) && !isDone_(r.e);
  rows.filter(r => ours(r) && r.key >= start && Number(r.bank[2]) > 0 && (looseCat_(r.c) || r.c === CAT_OWN_MOVE) && r.kind !== K_FOP && ownText_(r.bank[1]) && String(r.d).indexOf(GRACE_MARK) < 0 &&
    ownOutside_(r.bank[1], accs.filter(a => a.name !== r.acct)))
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : bankMinutes_(a.bank[4]) - bankMinutes_(b.bank[4])))
    .forEach(r => {
      const abs = Number(r.bank[2]), desc = String(r.bank[1]).trim(), x = { key: r.key, abs: abs, desc: desc };
      if (rows.some(q => ours(q) && q.acct !== r.acct && Math.abs(Number(q.bank[2]) + abs) < 0.005 && Math.abs(dayDiff_(q.key, r.key)) <= 1 && (looseCat_(q.c) || q.c === CAT_OWN_MOVE))) return;
      if (OWN_CARD_RE.test(desc) && ownFloat_(rows.filter(q => q !== r), q => q.acct === r.acct, start, r.key) >= abs - 0.005) return;
      if (ownAsk_(desc, abs)) { out.ask.push(x); return; }
      j.getRange(r.row, colNum_(JC.cat)).setValue(CAT_FROM_OWN); r.c = CAT_FROM_OWN;
      if (auto && r.e === STATUS_DRAFT && String(r.d).indexOf('⏳') < 0) { j.getRange(r.row, colNum_(JC.status)).setValue(STATUS_FACT); r.e = STATUS_FACT; }
      out.put.push(x);
    });
  return out;
}

/**
 * Чиста функція: скільки грошей цього рахунку (mine) з дня from до key пішло на свої картки «між своїми» і ще не повернулось. Без перекидань для
 * грейсу, рядків з питанням і тих, чию пару видно на іншому рахунку. rows: рядки журналу й чернетки імпорту.
 */
function ownFloat_(rows, mine, from, key) {
  const ok = r => r.bank && r.bank[0] && r.key && r.c === CAT_OWN_MOVE && !isPlan_(r.e) && !isDone_(r.e);
  const list = rows.filter(r => ok(r) && mine(r) && r.key >= (from || '') && r.key <= key && String(r.d).indexOf(GRACE_MARK) < 0 && String(r.d).indexOf(OWN_ASK_MARK) < 0);
  if (!list.some(r => Number(r.bank[2]) < 0)) return 0;
  const other = rows.filter(r => ok(r) && !mine(r));
  let n = 0;
  list.filter(r => !other.some(q => Math.abs(Number(q.bank[2]) + Number(r.bank[2])) < 0.005 && Math.abs(dayDiff_(q.key, r.key)) <= 1))
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : bankMinutes_(a.bank[4]) - bankMinutes_(b.bank[4])))
    .forEach(r => { n = Math.max(0, round2_(n - Number(r.bank[2]))); });
  return n;
}

/* ---------- перекидання для грейсу (версія 0.5.18) ---------- */

/** Позначка в коментарі: переказ з кредитних коштів на свою картку й назад (щоб борг місяця пішов на новий грейс), і його комісія. */
const GRACE_MARK = '💳 грейс: з ліміту на свою картку й назад';
const GRACE_PLAN_BEFORE = 5, GRACE_PLAN_AFTER = 35;
/** Версія 0.5.20: переказ на картку (не поповнення банки), який міг бути перекиданням, навіть якщо ви вже поставили йому «між своїми». */
const GRACE_OUT_RE = /переказ/i;

/**
 * Чиста функція: пари «перекидання для грейсу» на одній картці. outs: перекази з кредитних коштів (є комісія) на чужу на вигляд картку
 * («Переказ на картку»); ins: надходження зі своєї картки («З Білої картки»). Пара: ±1 день, сума ±1 % (не менше 1 ₴); спершу найближчі за сумою.
 * Елементи: { id, key, abs, t? }. → [[out, in]]
 */
function graceTripPairs_(outs, ins) {
  const all = [], usedO = {}, usedI = {}, out = [];
  outs.forEach(o => ins.forEach(x => {
    const dd = Math.abs(dayDiff_(x.key, o.key)), diff = Math.abs(x.abs - o.abs);
    if (dd > 1 || diff > Math.max(1, o.abs * 0.01) + 1e-9) return;
    const gap = o.t && x.t ? (x.t - o.t) / 3600 : 0;                     // години від переказу до надходження: спершу «туди», потім «назад»
    all.push({ o: o, x: x, sc: diff * 1000 + dd * 10 + Math.min(9, gap >= 0 ? gap : 3 - gap) });
  }));
  all.sort((a, b) => a.sc - b.sc).forEach(p => {
    if (usedO[p.o.id] || usedI[p.x.id]) return;
    usedO[p.o.id] = usedI[p.x.id] = true;
    out.push([p.o, p.x]);
  });
  return out;
}

/** Чиста функція: «дд.мм.рррр гг:хх» (час операції з банку) → хвилини від 2000 року; без часу: 0. */
function bankMinutes_(s) {
  const m = /(\d\d)\.(\d\d)\.(\d{4})\s+(\d\d):(\d\d)/.exec(String(s || ''));
  return m ? Math.round(Date.UTC(+m[3], +m[2] - 1, +m[1], +m[4], +m[5]) / 60000) - 15778080 : 0;
}

/** Нова формула L (крок 42): перекази між своїми з банку вже в залишку картки. Без неї перекидання не позначаємо (грейс втратив би погашення). */
function graceReady_(ss) {
  return !!ss.getSheetByName(JOURNAL) && journalHas_(ss, JC.signed, 'C{r}="' + CAT_OWN_MOVE + '"');
}

/**
 * Після імпорту й кроком 42 (версія 0.5.18), у журналі за останні 60 днів:
 * 1) рядки з банку «З Білої картки», «На чорну картку»… (свої картки Mono) без категорії: «Переказ між своїми рахунками»;
 * 2) перекидання для грейсу на одній картці: «Переказ на картку» з кредитних коштів (є рядок комісії) і «З … картки» ±1 день, сума ±1 %:
 *    обидва «між своїми» (і «✅ факт», якщо «одразу факт»), у коментарі позначка; комісія теж з позначкою;
 * 3) комісії перекидань без плану: закривають найближчий план «Комісія за грейс» (від 5 днів до, до 35 днів після): «☑ план виконано»
 *    з датою й сумою всіх комісій дня, самі комісії з тегом плану. → { own, trips, fee, closed: [текст для звіту] }
 */
function graceTripsSync_(ss) {
  const res = { own: 0, trips: 0, fee: 0, closed: [] }, j = ss.getSheetByName(JOURNAL);
  if (!j || !graceReady_(ss)) return res;
  const rows = readJournal_(ss), auto = autoFact_(ss), byId = {}, from = addDays_(todayKey_(ss), -60);
  rows.forEach(r => { if (r.bank && r.bank[0]) byId[String(r.bank[0])] = r; });
  const set = (r, c, e, d) => {
    if (c && c !== r.c) { j.getRange(r.row, colNum_(JC.cat)).setValue(c); r.c = c; }
    if (e && e !== r.e) { j.getRange(r.row, colNum_(JC.status)).setValue(e); r.e = e; }
    if (d && d !== r.d) { j.getRange(r.row, colNum_(JC.note)).setValue(d); r.d = d; }
  };
  const fresh = r => !r.blank && r.bank && r.bank[0] && r.key && r.key >= from && !isPlan_(r.e) && !isDone_(r.e);
  const fact = r => auto && r.e === STATUS_DRAFT && String(r.d).indexOf('⏳') < 0 ? STATUS_FACT : null;
  const marked = r => String(r.d).indexOf(GRACE_MARK) >= 0, own = r => OWN_CARD_RE.test(String(r.bank[1] || '')), all = accList_(ss);
  const outside = r => ownOutside_(r.bank[1], all.filter(a => a.name !== r.acct));                 // версія 0.5.26: картки немає в таблиці: не нейтрально
  rows.forEach(r => { if (fresh(r) && looseCat_(r.c) && own(r) && !outside(r)) { set(r, CAT_OWN_MOVE, fact(r), null); res.own++; } });
  const accs = {};
  rows.forEach(r => {
    if (!fresh(r) || marked(r)) return;
    const a = Number(r.bank[2]), g = accs[r.acct || ''] = accs[r.acct || ''] || { o: [], i: [] };
    const tm = bankMinutes_(r.bank[4]) * 60;
    if (a < 0 && (looseCat_(r.c) || (r.c === CAT_OWN_MOVE && (own(r) || GRACE_OUT_RE.test(String(r.bank[1] || ''))))) && byId[String(r.bank[0]) + '#fee'])
      g.o.push({ id: r.row, key: r.key, abs: -a, t: tm, r: r });
    else if (a > 0 && (looseCat_(r.c) || r.c === CAT_OWN_MOVE || r.c === CAT_FROM_OWN) && own(r)) g.i.push({ id: r.row, key: r.key, abs: a, t: tm, r: r });
  });
  Object.keys(accs).forEach(k => graceTripPairs_(accs[k].o, accs[k].i).forEach(p => {
    [p[0].r, p[1].r].forEach(r => set(r, CAT_OWN_MOVE, fact(r), ownClean_(r.d) + ' · ' + GRACE_MARK));
    const fee = byId[String(p[0].r.bank[0]) + '#fee'];
    if (fee && !marked(fee)) set(fee, null, null, fee.d + ' · ' + GRACE_MARK);
    res.trips++;
  }));
  const days = {};
  rows.forEach(r => {
    if (!fresh(r) || !marked(r) || String(r.bank[0]).slice(-4) !== '#fee' || String(r.d).indexOf(REG_TAG) === 0) return;
    (days[r.key] = days[r.key] || []).push(r);
  });
  Object.keys(days).sort().forEach(k => {
    const fees = days[k], sum = round2_(fees.reduce((x, r) => x + Math.abs(Number(r.bank[2]) || 0), 0));
    res.fee = round2_(res.fee + sum);
    const plan = rows.filter(o => o.e === STATUS_REG && String(o.d).indexOf(REG_TAG + GRACE_RULE + ':') === 0 && o.key &&
      o.key >= addDays_(k, -GRACE_PLAN_BEFORE) && o.key <= addDays_(k, GRACE_PLAN_AFTER)).sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : a.row - b.row))[0];
    if (!plan) return;
    fees.forEach(r => set(r, null, null, plan.d + ' · ' + r.d));
    j.getRange(plan.row, colNum_(JC.bankDesc)).setValue('');
    res.closed.push(planDoneText_(GRACE_RULE, plan.key, Number(plan.b) || 0, sum, k));
    set(plan, null, STATUS_DONE, doneNote_(plan.d, k, sum));
  });
  return res;
}

/* ---------- повернення за покупку ---------- */

const REFUND_RE = /^\s*(?:скасування|повернення|refund|reversal|cancel(?:lation)?)(?=[\s.:,-]|$)[\s.:,-]*/i;
const REFUND_DAYS = 60, REFUND_NOTE = '↩ повернення';

/** Чиста функція: назва магазину для порівняння (без регістру, лапок і розділових знаків). */
function refundShop_(s) {
  return String(s || '').toLowerCase().replace(/[«»"'ʼ’`]/g, '').replace(/[^0-9a-zа-яіїєґ]+/gi, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Чиста функція: чи це повернення за покупку і за яку. → null | { word, shop (текст після «Скасування.»), buy: рядок покупки | null }
 * Покупка: рядок з банку цього рахунку (mine), списання, той самий магазин, не дешевша за повернення, від key−60 днів до key,
 * з категорією (не переказ). Без слова «Скасування»: лише не переказ (MCC, опис), покупку знайдено й MCC той самий. Спершу покупка, у якій ще
 * лишилось щонайменше стільки неповерненого (claimed: { рядок: уже повернено цим імпортом }), далі точно залишок, далі разом з іншими поверненнями
 * того магазину того ж дня (group: квиток і збір окремо, версія 0.5.19), далі найновіша.
 * anyCat (версія 0.5.19, чи брати «в обробці»): покупка й без категорії (лише не переказ і не між своїми).
 */
function refundOf_(it, journal, key, claimed, mine, anyCat, group) {
  const amt = round2_(Number(it.amount) / 100);
  if (!(amt > 0) || it._fee) return null;
  const desc = String(it.description || ''), m = desc.match(REFUND_RE), word = !!m, raw = word ? desc.slice(m[0].length).trim() : desc;
  if (!word && isTransfer_(it)) return null;                       // переказ від людини з тією ж сумою: не повернення
  const shop = refundShop_(raw), from = addDays_(key, -REFUND_DAYS);
  let best = null, bestScore = null;
  if (shop.length >= 2) journal.forEach(r => {
    if (!r.bank || !r.bank[0] || !r.key || r.key > key || r.key < from || !(Number(r.bank[2]) < 0) || isPlan_(r.e)) return;
    if ((anyCat ? r.c === CAT_TRANSFER : looseCat_(r.c)) || r.c === CAT_OWN_MOVE || (mine && !mine(r))) return;
    const s = refundShop_(r.bank[1]);
    if (!(s === shop || (s.length >= 3 && shop.length >= 3 && (s.indexOf(shop) === 0 || shop.indexOf(s) === 0)))) return;
    const paid = -Number(r.bank[2]);
    if (amt > paid + 0.005 || (!word && Number(r.bank[3]) !== Number(it.mcc || 0))) return;
    const left = paid - (claimed && Number(claimed[r.row]) || 0);
    const score = [amt > left + 0.005 ? 1 : 0, Math.abs(left - amt) < 0.005 ? 0 : group && Math.abs(left - group) < 0.005 ? 1 : 2, -dayDiff_(r.key, from)];
    if (!bestScore || score[0] < bestScore[0] || (score[0] === bestScore[0] && (score[1] < bestScore[1] || (score[1] === bestScore[1] && score[2] < bestScore[2])))) {
      best = r; bestScore = score;
    }
  });
  if (!word && !best) return null;
  return { word: word, shop: raw, buy: best };
}

/* ---------- без правила: між своїми, план, історія ---------- */

const PLAN_DAYS = 5, PLAN_TOL = 0.10, HIST_MIN = 3, HIST_SHARE = 0.8;
/**
 * Версія 0.5.15. PLAN_EXACT: «та сама сума» (у періоді від зарплати, між своїми, два плани одним переказом). PLAN_LATE: оплата відомому
 * отримувачу на стільки днів пізніше теж закриває план. PART_MARK: частина плану («[Регулярний] X: мм.рррр · частина · …»), решта лишається планом.
 * BOTH_MARK: один переказ на два плани; другий рядок має номер операції з TWIN_ID і суму банку 0 (сума всього в першому).
 */
const PLAN_EXACT = 0.01, PLAN_LATE = 15, PART_MARK = 'частина', BOTH_MARK = 'разом з', TWIN_ID = '#2', DONE_MARK = '✓ факт';
/** Версія 0.5.27 (B-63): відомому отримувачу план закривається «за будь-якої суми», але не більшої за план у стільки разів (далі це вже щось інше). */
const PAYEE_MAX = 2;
const STEADY_FROM = 20, STEADY_TO = 70;                 // версія 0.5.29 (B-74): «платить щомісяця»: попередня операція цього отримувача стільки днів тому
/** MCC платежів у банк і фінансові установи (погашення кредиту в іншому банку): для боргів це теж «переказ», не покупка (версія 0.5.27). */
const FIN_MCC = [6012, 6050, 6051];
/** Версія 0.5.20: виконаний план, який ви самі позначили «☑» (операцію прив'язали пізніше): відв'яжете операцію, і він знову ваш «☑», не план. */
const HAND_MARK = 'ваш ☑';
const looseCat_ = c => !c || c === CAT_TRANSFER;

/* ---------- отримувач («Назва в банку» на «Регулярних») ---------- */

/** Службові слова опису переказу: без них лишається отримувач (або нічого, як у «Переказ на картку»). */
const PAYEE_SKIP = ['переказ', 'переказу', 'перекази', 'на', 'з', 'із', 'від', 'картку', 'картки', 'карту', 'рахунок', 'рахунку', 'поповнення', 'оплата',
  'платіж', 'card', 'to', 'p2p', 'transfer', 'банку', 'банки'];

const MONTH_WORDS = 'січ(?:ень|ня)|лют(?:ий|ого)|берез(?:ень|ня)|квіт(?:ень|ня)|трав(?:ень|ня)|черв(?:ень|ня)|лип(?:ень|ня)|серп(?:ень|ня)|верес(?:ень|ня)|жовт(?:ень|ня)|' +
  'листопада?|груд(?:ень|ня)|january|february|march|april|may|june|july|august|september|october|november|december';
/** «за грудень», «за грудень 2026 року», «for December»; «грудень 2026»; «за 12.2026». */
const MONTH_NAME_RE = [new RegExp('(^|[^a-zа-яіїєґ])(?:за|for)\\s+(?:' + MONTH_WORDS + ')(?:\\s+\\d{4})?(?:\\s*(?:року|рік|р\\.))?(?![a-zа-яіїєґ])', 'gi'),
  new RegExp('(^|[^a-zа-яіїєґ])(?:' + MONTH_WORDS + ')\\s+\\d{4}(?:\\s*(?:року|рік|р\\.))?(?![a-zа-яіїєґ\\d])', 'gi'), /(^|[^a-zа-яіїєґ])за\s+\d{1,2}[./]\d{4}(?!\d)/gi];
/**
 * Чиста функція (версія 0.5.25, B-42): текст без місяця й року, за який платіж: «Обслуговування картки за грудень» → «Обслуговування картки».
 * Наступного місяця назва та сама, тож отримувач, історія й запропоноване правило його впізнають.
 */
function noMonth_(s) {
  const x = String(s === null || s === undefined ? '' : s), y = MONTH_NAME_RE.reduce((t, re) => t.replace(re, '$1'), x);
  return y === x ? x : y.replace(/\s+/g, ' ').trim();
}

/** Чиста функція: ключ отримувача для порівняння (малі літери, без цифр, місяця й службових слів) або '' (загальний опис). */
function payeeKey_(s) {
  const w = noMonth_(s).toLowerCase().replace(/[ʼ’`']/g, '').replace(/[^a-zа-яіїєґ]+/g, ' ').trim().split(' ').filter(x => x && PAYEE_SKIP.indexOf(x) < 0);
  const k = w.join(' ');
  return k.replace(/ /g, '').length >= 3 ? k : '';
}

/** Чиста функція: той самий отримувач (ключі рівні, або один містить інший від 4 літер). */
function payeeSame_(a, b) {
  const x = payeeKey_(a), y = payeeKey_(b);
  if (!x || !y) return false;
  return x === y || (Math.min(x.length, y.length) >= 4 && (x.indexOf(y) >= 0 || y.indexOf(x) >= 0));
}

/** Чиста функція: що записати в «Назву в банку»: ім'я отримувача з банку, інакше опис (без номерів карток і місяця); загальний опис: ''. */
function payeeShow_(who, desc) {
  if (ownText_(desc)) return '';                                          // версія 0.5.26: «З Білої картки»: не отримувач плану
  const clean = s => noMonth_(s).replace(/[\d*#№]{2,}/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  return payeeKey_(who) ? clean(who) : payeeKey_(desc) ? clean(desc) : '';
}

/** Чиста функція: назва правила з коментаря плану «[Регулярний] Назва: мм.рррр…» або ''. */
function planRuleOf_(d) {
  d = String(d || '');
  if (d.indexOf(REG_TAG) !== 0) return '';
  const m = /^(.+?): \d\d\.\d{4}/.exec(d.slice(REG_TAG.length));
  return m ? m[1] : '';
}

/**
 * Чиста функція: з якого дня оплата «раніше» ще закриває план (версія 39): з 1-го числа місяця плану мінус REG_EARLY (зарплата в останній день
 * попереднього), або від зарплати, з якої почався період плану (AJ мінус REG_EARLY), якщо це ще раніше. → 'yyyy-MM-dd'
 */
function planEarly_(planKey, ajKey) {
  const m = addDays_(String(planKey).slice(0, 7) + '-01', -REG_EARLY), aj = /^\d{4}-\d\d-\d\d$/.test(String(ajKey || '')) && ajKey <= planKey ? addDays_(ajKey, -REG_EARLY) : '';
  return aj && aj < m ? aj : m;
}

/**
 * Чиста функція: коментар виконаного плану: «[Регулярний] Оренда: 12.2026 · ✓ факт 16.12.2026 · 10 200 ₴» (з нього рахує «📏 План і факт»).
 * Версія 0.5.21 (B-16): ваш текст, дописаний до коментаря плану, лишається в кінці: «… · 10 200 ₴ · уточнити суму».
 */
function doneNote_(key, factKey, amt) {
  const k = String(key).split(' · ')[0], tail = planTail_(key, k);
  return k + ' · ' + DONE_MARK + ' ' + factKey.slice(8, 10) + '.' + factKey.slice(5, 7) + '.' + factKey.slice(0, 4) + ' · ' + money0_(amt) + (tail ? ' · ' + tail : '');
}

/** Чиста функція: з коментаря виконаного плану → { key, fact, date } або null. */
function doneParse_(d) {
  const m = new RegExp('^(.+?) · ' + DONE_MARK + ' (\\d\\d)\\.(\\d\\d)\\.(\\d{4}) · (−?)([\\d\\s]+) ₴').exec(String(d || ''));
  return m ? { key: m[1], date: m[4] + '-' + m[3] + '-' + m[2], fact: (m[5] ? -1 : 1) * Number(m[6].replace(/\s/g, '')) } : null;
}

/** Чиста функція: рядок звіту про закритий план: «Оренда» 25.12: 10 000 ₴ (план 9 500 ₴, +500 ₴), раніше на 9 дн. */
function planDoneText_(name, planKey, plan, amt, opKey) {
  const diff = round2_(amt - plan), early = -dayDiff_(opKey, planKey);
  return '«' + name + '» ' + dd_(planKey) + ': ' + money0_(amt) + (Math.abs(diff) >= 1 ? ' (план ' + money0_(plan) + ', ' + (diff > 0 ? '+' : '') + money0_(diff) + ')' : '') +
    (early > PLAN_DAYS ? ', раніше на ' + early + ' дн.' : '');
}

/**
 * Чиста функція (версія 0.5.27, B-63): на що вже йшли перекази цьому отримувачу. rows: журнал і вже розібрані операції цього імпорту; sign: напрям
 * операції (−1 списання, 1 надходження). Рядки з банку того ж напряму, де опис чи коментар називає отримувача: names { назва правила з тегу: скільки },
 * cats { категорія факту без тегу: скільки } (комісії й червоні не рахуються). Опис загальний («Переказ на картку»): порожньо.
 */
function payeeUses_(rows, who, desc, sign) { return payeeUsesIdx_(payeeIndex_(rows), who, desc, sign); }

/** Рядки з банку для payeeUses_ з готовими ключами отримувача (великий імпорт: ключ рядка рахуємо раз). → [{ k (з опису банку), t (з коментаря), up, nm, cat }] */
function payeeIndex_(rows) {
  const out = [];
  (rows || []).forEach(r => {
    if (!r.bank || !r.bank[0] || !r.key || isPlan_(r.e) || isDone_(r.e) || !Number(r.bank[2])) return;
    const nm = planRuleOf_(r.d);
    out.push({ k: payeeKey_(r.bank[1]), t: payeeKey_(r.d), up: Number(r.bank[2]) > 0, nm: nm,
      cat: !nm && r.e === STATUS_FACT && !looseCat_(r.c) && r.c !== CAT_FEE && r.c !== CAT_OWN_MOVE ? r.c : '' });
  });
  return out;
}

/** Те саме за готовим списком payeeIndex_. */
function payeeUsesIdx_(idx, who, desc, sign) {
  const out = { names: {}, cats: {} }, x = payeeKey_(who) || payeeKey_(desc);
  if (!x) return out;
  const same = y => !!y && (x === y || (Math.min(x.length, y.length) >= 4 && (x.indexOf(y) >= 0 || y.indexOf(x) >= 0)));
  idx.forEach(r => {
    if (r.up !== (sign > 0) || !(same(r.k) || (x.length >= 4 && r.t.indexOf(x) >= 0))) return;
    if (r.nm) out.names[r.nm] = (out.names[r.nm] || 0) + 1;
    else if (r.cat) out.cats[r.cat] = (out.cats[r.cat] || 0) + 1;
  });
  return out;
}

/**
 * Чиста функція (версія 0.5.27, B-63): цьому отримувачу платите не лише за план name? Так, якщо в журналі є його операція з тегом іншого чинного
 * правила, яке цього отримувача своїм не знає (його «Назва в банку» порожня чи інша: борги, плани без назви), або фактів іншої категорії без тегу від
 * min штук (типово 2). Інше правило з тією самою «Назвою в банку» не заважає: обидва плани отримувача знають, і з двох виграє ближча сума.
 * uses: payeeUses_; regs: { назва: { bank } } (немає: кожен інший тег рахується).
 */
function payeeShared_(uses, regs, name, cat, bank, min) {
  if (typeof uses === 'function') uses = uses();
  if (!uses) return false;
  const live = n => !regs || !!regs[n], knows = n => !!(regs && regs[n] && regs[n].bank && bank && payeeSame_(regs[n].bank, bank));
  if (Object.keys(uses.names).some(n => n !== name && live(n) && !knows(n))) return true;
  return Object.keys(uses.cats).reduce((s, c) => s + (c !== cat ? uses.cats[c] : 0), 0) >= (min || 2);
}

/**
 * Чиста функція (версія 0.5.27, B-64, B-66): чи може ця операція закрити цей план. → 'ok' | 'hint' (лише підказка) | '' (ні)
 *   борг банку (частинами, розстрочка, кредит) з «Назвою в банку»: свої операції («Платіж X», «Погашення …»; їх розбирає partsOf_ раніше) чи переказ
 *     саме цьому отримувачу; решта: ні;
 *   борг банку без «Назви в банку» (рядок ви додали самі) і позика людині: переказ чи платіж у банк, не покупка карткою;
 *   накопичення («Заощадження», «Резерв»): банка, депозит, своя картка, переказ без імені; покупка карткою: ні; переказ названій людині: лише підказка;
 *   платежі, підписки, доходи: будь-яка операція свого напряму (як і раніше).
 * Покупка карткою з категорією з вашого правила (op.cat) цих обмежень не має: ви самі сказали, що це.
 * rule: regs[назва] чи null; type: тип категорії плану; pay: отримувач операції = «Назва в банку» плану;
 * op: { cat, transfer (true переказ, false покупка, undefined невідомо: без обмежень), named (є ім'я отримувача), save, own }.
 */
function planFit_(rule, type, op, pay) {
  const debt = !!(rule && rule.debt), person = debt && (rule.kind === RK.owe || rule.kind === RK.lent);
  if (debt && !person && rule.bank && !pay) return '';
  if (op.transfer === undefined || op.cat) return 'ok';
  if (debt && !op.transfer) return '';
  if ((type === T_SAVE || type === T_RESERVE) && !op.save && !op.own) {
    if (!op.transfer) return '';
    if (op.named && !pay) return 'hint';
  }
  return 'ok';
}

/**
 * Чиста функція (версія 0.5.15): який план «Регулярних» (чи боргу) закриває операція. Кандидати: плани того ж напряму (op.cat: лише цієї категорії).
 * Вікна: ±5 днів від дати плану; раніше, у місяці плану (planEarly_: з 1-го числа мінус REG_EARLY, чи від зарплати, якщо раніше) до дати плану (А);
 * відомому отримувачу ще й до PLAN_LATE днів пізніше.
 * Збіг, від сильнішого: 1) «Назва в банку» правила = отримувач (будь-яка сума; менше на 10 %: частина, решта лишається планом) (Б, Г);
 *   надходження з категорією з правила ±5 днів: будь-яка сума (В); 2) ±5 днів і ±10 %; 3) у періоді: категорія з правила ±10 % або та сама сума ±1 %.
 * Між своїми (op.own): лише та сама сума ±1 % чи отримувач (Д). «Назва в банку» відома, а отримувач інший: не цей план.
 * Нічого: два плани, що разом дають ту саму суму ±1 ₴ (відомому отримувачу ±1 %) (Г); переказ без категорії, схожий план ±25 %: підказка;
 * два однакові плани різних категорій: питаємо.
 * Версія 0.5.20: ваш «☑ план виконано» (без «✓ факт» від скрипта) теж кандидат, але лише на ту саму суму ±1 ₴ (сам чи в парі) і ±5 днів від
 * дати плану: ви сказали, що сплатили, а операції ще немає. Слова з коментаря банку («за інтернет») проти назви правила: за рівних умов
 * перемагає план, який там названо.
 * Версія 0.5.25 (B-48): спершу старіший несплачений місяць. Прострочений план боргу закриває та сама сума (до PLAN_LATE днів). Операція, що інакше
 * закрила б наступний місяць того самого правила, закриває прострочений (звичайний платіж: до PLAN_LATE днів, борг: до DEBT_LATE).
 * Версія 0.5.27: хто який план закриває (planFit_). Відомий отримувач: не більше ніж удвічі більша сума (PAYEE_MAX); людині, якій платите за кількома
 * планами (payeeShared_), план підбирається за сумою ±10 % чи назвою плану в коментарі (B-63). Назву плану шукаємо й в описі покупки карткою:
 * «Google» закриває план «Google», а не ближчий за сумою (B-64). Один переказ на два плани: без відомого отримувача й слів з коментаря обидва плани
 * мають бути в межах ±5 днів від переказу (B-66).
 * op: { amt, key, cat, own, desc, who, comment?, only? (версія 0.5.21: лише плани цих типів), transfer?, named?, save?, uses? (payeeUses_ чи функція, що його дає) };
 * regs: { назва: { bank, debt?, kind? } }; left: { рядок: залишок плану після частини в цьому імпорті }.
 * → { kind: 'one' | 'part' | 'two' | 'amb' | 'hint', rows, plan, plans?, tier, near, diff } або null
 */
function pickPlan_(journal, claimed, op, regs, types, left) {
  const abs = Math.abs(op.amt), inc = op.amt > 0, list = [];
  const opKey = payeeKey_(op.who) || payeeKey_(op.desc), opPayee = !!opKey;
  const says = planWords_(op.comment).concat(op.transfer === false ? planWords_(op.desc) : []);   // у переказі опис це людина, не назва плану
  const sameKey = k => !!k && (k === opKey || (Math.min(k.length, opKey.length) >= 4 && (k.indexOf(opKey) >= 0 || opKey.indexOf(k) >= 0)));
  // версія 0.5.29 (B-74): цей отримувач платить щомісяця: у журналі є його операція цієї ж категорії 20–70 днів тому
  const steadyMemo = {};
  const steady = cat => (steadyMemo[cat] !== undefined ? steadyMemo[cat] : (steadyMemo[cat] = opPayee && journal.some(x => x.bank && x.bank[0] && x.key && x.c === cat && !isPlan_(x.e) && !isDone_(x.e) &&
    dayDiff_(op.key, x.key) >= STEADY_FROM && dayDiff_(op.key, x.key) <= STEADY_TO && sameKey(payeeKey_(x.bank[1])))));
  // версія 0.5.29 (B-49): кому досі платили за це правило (операції з його тегом у журналі)
  let paidMemo = null;
  const paidBy = name => {
    if (!paidMemo) {
      paidMemo = {};
      journal.forEach(x => { if (!x.bank || !x.bank[0] || isPlan_(x.e) || isDone_(x.e)) return; const nm = planRuleOf_(x.d), k = nm ? payeeKey_(x.bank[1]) : ''; if (k) (paidMemo[nm] = paidMemo[nm] || []).push(k); });
    }
    return paidMemo[name] || [];
  };
  journal.forEach(r => {
    const hand = handDone_(r);
    if (claimed[r.row] || !(isPlan_(r.e) || hand) || !r.key || !r.c || (r.bank && r.bank[0])) return;
    const d = String(r.d);
    if (d.indexOf(REG_TAG) !== 0 && d.indexOf(DEBT_TAG) !== 0) return;
    if (op.cat && r.c !== op.cat) return;
    if (op.only && op.only.indexOf((types || {})[r.c]) < 0) return;          // версія 0.5.21: лише плани цих типів (поповнення банки: накопичення)
    if (((types || {})[r.c] === T_IN) !== inc) return;
    const plan = left && left[r.row] !== undefined ? left[r.row] : Number(r.b) || 0;
    if (plan <= 0) return;
    const name = planRuleOf_(d), rule = name && regs ? regs[name] || null : null;
    const dd = dayDiff_(op.key, r.key), near = Math.abs(dd) <= PLAN_DAYS;
    const early = !inc && !near && dd < 0 && dd >= -45 && op.key >= planEarly_(r.key, r.ajKey), late = !near && dd > 0 && dd <= PLAN_LATE;   // надходження раніше не шукаємо
    const debt = (types || {})[r.c] === T_DEBT, over = !inc && !near && dd > 0 && dd <= (debt ? DEBT_LATE : PLAN_LATE);   // план прострочено (B-48)
    const pay0 = !!(rule && rule.bank && (payeeSame_(rule.bank, op.who) || payeeSame_(rule.bank, op.desc)));
    const fit = planFit_(rule, (types || {})[r.c], op, pay0);
    if (!fit) return;
    const other = !!(rule && rule.bank && !pay0 && opPayee);
    const diff = Math.abs(plan - abs) / plan, hits = says.length ? planWordHits_(name, says) : 0;
    // версія 0.5.29 (B-74): план рідший за місячний (щокварталу, щороку), а цей отримувач платить щомісяця: це його звичайний платіж, а не оплата плану
    if (rule && rule.per && rule.per !== REG_PER[0] && !pay0 && !hits && steady(r.c)) return;
    const pay = pay0 && abs <= plan * PAYEE_MAX + 0.005 && (diff <= PLAN_TOL + 1e-9 || hits > 0 || !payeeShared_(op.uses, regs, name, r.c, rule.bank));
    let tier = 0, part = false;
    if (!other && fit === 'ok') {
      if (pay && (near || early || late)) { tier = 1; part = abs < plan * (1 - PLAN_TOL) - 0.005; }
      else if (inc && op.cat && near) tier = 1;
      else if (near && diff <= PLAN_TOL + 1e-9) tier = 2;
      else if ((early || over) && (diff <= PLAN_EXACT + 1e-9 || (op.cat && diff <= PLAN_TOL + 1e-9))) tier = over && !(debt && late) ? -3 : 3;   // −3: лише замість новішого місяця
      if (op.own && !pay && diff > PLAN_EXACT + 1e-9) tier = 0;
      if (hand && (part || !near || Math.abs(plan - abs) > 1 + 1e-9)) tier = 0;   // ваш «☑»: лише та сама сума ±5 днів від дати плану
      if (tier < 0 && op.own) tier = 0;
    }
    list.push({ r: r, plan: plan, name: name, tier: tier, part: part, pay: pay, pay0: pay0, other: other, diff: diff, dd: dd, near: near, win: near || early, hand: hand, debt: debt, over: over,
      hits: hits, fit: fit });
  });
  list.forEach(x => { x.late = x.tier === -3; if (x.late) x.tier = list.some(y => y !== x && y.name === x.name && y.tier === 3 && y.r.key > x.r.key) ? 3 : 0; });
  const ok = list.filter(x => x.tier > 0).sort((a, b) => a.tier - b.tier || b.hits - a.hits || a.diff - b.diff || Math.abs(a.dd) - Math.abs(b.dd) || a.r.row - b.r.row);
  if (ok.length && ok[0].tier === 1 && ok[0].pay && ok[0].diff > PLAN_TOL + 1e-9) {
    // версія 0.5.27 (B-63): відомий отримувач, але сума зовсім інша (частина чи значно більше), а поруч є план без «Назви в банку» рівно на цю суму: це він
    const k = ok.findIndex(x => x.tier === 2 && x.near && !x.pay0 && x.diff <= PLAN_EXACT + 1e-9 && x.hits >= ok[0].hits);
    if (k > 0) ok.unshift(ok.splice(k, 1)[0]);
  }
  if (ok.length) {
    // версія 0.5.25 (B-48): той самий рядок «Регулярних», старіший несплачений місяць раніше
    const old = ok[0].hand || !ok[0].name || (ok[0].near && !ok[0].debt) ? [] : ok.filter(x => x.name === ok[0].name && !x.hand && x.r.key < ok[0].r.key).sort((a, b) => (a.r.key < b.r.key ? -1 : 1));
    if (old.length) { const j = ok.indexOf(old[0]); ok.unshift(ok.splice(j, 1)[0]); }
    // запізніла оплата: дата не підкаже, який з двох однакових планів (і прострочений, який сам її не взяв би)
    const b = ok[0], c = ok.slice(1).find(x => !x.name || x.name !== b.name) || (b.tier === 3 ? list.find(x => x.late && x.tier === 0 && x.name !== b.name) : null);
    if (c && !b.pay && (c.tier || 3) === b.tier && c.hits === b.hits && Math.abs(c.diff - b.diff) < 0.005 && (b.over || c.over || Math.abs(Math.abs(c.dd) - Math.abs(b.dd)) <= 1) && c.r.c !== b.r.c)
      return { kind: 'amb', rows: [b.r, c.r], plan: b.plan };
    return { kind: b.part ? 'part' : 'one', rows: [b.r], plan: b.plan, tier: b.tier, near: b.near, diff: b.diff };
  }
  if (!inc) {                                                        // один переказ на два плани: разом та сама сума ±1 ₴ (відомому отримувачу ±1 %)
    const w = list.filter(x => x.fit === 'ok' && x.win && !x.other && (!x.hand || x.near));
    let best = null;
    for (let i = 0; i < w.length; i++) for (let j = i + 1; j < w.length; j++) {
      const gap = Math.abs(w[i].plan + w[j].plan - abs), pay = (w[i].pay0 || w[j].pay0) && !w[i].hand && !w[j].hand;
      if (gap > (pay ? Math.max(1, abs * PLAN_EXACT) : 1) + 1e-9) continue;
      if (!pay && !w[i].hits && !w[j].hits && !(w[i].near && w[j].near)) continue;   // версія 0.5.27 (B-66): випадковий збіг сум далеких планів не пара
      const sc = (pay ? 0 : 1000) - 100 * ((w[i].hits ? 1 : 0) + (w[j].hits ? 1 : 0)) + gap + Math.abs(w[i].dd) + Math.abs(w[j].dd);
      if (!best || sc < best.sc) best = { sc: sc, a: w[i], b: w[j] };
    }
    if (best) {
      const p = [best.a, best.b].sort((x, y) => (x.r.key < y.r.key ? -1 : x.r.key > y.r.key ? 1 : x.r.row - y.r.row));
      return { kind: 'two', rows: [p[0].r, p[1].r], plans: [p[0].plan, p[1].plan], plan: abs };
    }
  }
  if (op.cat) return null;
  // версія 0.5.29 (B-49): підказка лише там, де операція могла б цей план закрити: сума ±10 % (було ±25 %), не план чужого отримувача й не план, який досі
  // платили іншому названому отримувачу (за операціями з тегом плану)
  const paidElse = x => opPayee && !!x.name && paidBy(x.name).length > 0 && !paidBy(x.name).some(sameKey);
  const h = list.filter(x => x.win && !x.hand && !x.other && x.diff <= PLAN_TOL + 1e-9 && !paidElse(x)).sort((a, b) => a.diff - b.diff || Math.abs(a.dd) - Math.abs(b.dd))[0];
  return h ? { kind: 'hint', rows: [h.r], plan: h.plan } : null;
}

/** Чиста функція (версія 0.5.20): ваш «☑ план виконано» (коментар рівно «[Регулярний] Назва: мм.рррр», без «✓ факт …» від скрипта, без номера банку). */
function handDone_(r) {
  return !!r && isDone_(r.e) && !(r.bank && r.bank[0]) && /^\[Регулярний\] .+: \d\d\.\d{4}$/.test(String(r.d || ''));
}

/** Загальні слова, які нічого не кажуть про план. */
const PLAN_WORDS_SKIP = PAYEE_SKIP.concat(['оплата', 'оплати', 'плата', 'платіж', 'платежу', 'місяць', 'місяця', 'перший', 'другий', 'третій', 'частина',
  'частинами', 'частину', 'борг', 'боргу', 'регулярний', 'для', 'щомісяця']);

/** Чиста функція (версія 0.5.20): слова тексту для порівняння з назвою плану: малі літери, від 4 літер, без загальних. */
function planWords_(s) {
  return String(s || '').toLowerCase().replace(/[ʼ’`']/g, '').replace(/[^a-zа-яіїєґ]+/g, ' ').trim().split(' ')
    .filter(x => x.length >= 4 && PLAN_WORDS_SKIP.indexOf(x) < 0);
}

/** Чиста функція (версія 0.5.20): скільки слів назви плану є в коментарі (спільний початок слова: від 4 літер, без двох останніх; «бабусі» й «бабуся»). */
function planWordHits_(name, says) {
  const same = (a, b) => { let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; return i >= Math.max(4, Math.min(a.length, b.length) - 2); };
  return planWords_(name).filter(x => says.some(y => same(x, y))).length;
}

/** Чиста функція: рядок з банку, яким уже закрито план «Регулярних» (його категорія від плану; «між своїми» його не перефарбовує). */
function planTook_(r) { return !!(r && r.bank && r.bank[0]) && String(r.d).indexOf(REG_TAG) === 0 && !isPlan_(r.e); }

/** Скільки хвилин між двома боками переказу в одному банку, якщо опис не каже «З … картки» (версія 0.5.26). */
const OWN_PAIR_MIN = 60;

/** Операція іншого рахунку з цього ж імпорту, якої ще немає в журналі, у вигляді рядка для findOwnPair_ (версія 0.5.26). */
function peerRow_(it, acc, dateOf, timeOf) {
  return { row: 'peer:' + it.id, peer: true, key: dateOf(it), b: 0, c: '', d: '', e: STATUS_DRAFT, acct: acc.name, kind: acc.kind,
    bank: [String(it.id), String(it.description || ''), round2_(Number(it.amount) / 100), Number(it.mcc || 0), timeOf(it), ''] };
}

/**
 * Чиста функція: пара переказу на іншому вашому рахунку: та сама сума з протилежним знаком, ±1 день; рядок ще без категорії, вже «між своїми», уже
 * закрив план або зі своєї картки й уже в «моїх» чи позначений позикою (версія 0.5.26). op: { id, amt, key, time ('дд.мм.рррр гг:хх'), desc }; mine: рядки
 * цього рахунку. Найближча за часом; того ж банку й без «З … картки» в описі: лише в межах години (чужі перекази на ту саму суму не пара); рядок
 * «між своїми», що вже має ближчу пару на цьому рахунку, не займаємо.
 */
function findOwnPair_(journal, claimed, op, mine) {
  const t0 = bankMinutes_(op.time), src = srcOf_(op.id), said = ownText_(op.desc);
  const gapOf = (r, k, m) => { const t = bankMinutes_(r.bank[4]); return m && t ? Math.abs(t - m) : Math.abs(dayDiff_(r.key, k)) * 1440 + 720; };
  const near = (r, amt, k) => r.bank && r.bank[0] && r.key && !isPlan_(r.e) && !isDone_(r.e) && Math.abs(Number(r.bank[2]) + amt) < 0.005 && Math.abs(dayDiff_(r.key, k)) <= 1;
  let best = null;
  journal.forEach(r => {
    if (claimed[r.row] || mine(r) || !near(r, op.amt, op.key)) return;
    const own = ownText_(r.bank[1]), gap = gapOf(r, op.key, t0);
    if (!(looseCat_(r.c) || r.c === CAT_OWN_MOVE || planTook_(r) || (own && (r.c === CAT_FROM_OWN || r.c === CAT_LOAN_IN)))) return;
    if (!said && !own && t0 && bankMinutes_(r.bank[4]) && srcOf_(r.bank[0]) === src && gap > OWN_PAIR_MIN) return;
    if (r.c === CAT_OWN_MOVE && journal.some(q => mine(q) && q.c === CAT_OWN_MOVE && near(q, Number(r.bank[2]), r.key) && gapOf(q, r.key, bankMinutes_(r.bank[4])) <= gap)) return;
    if (!best || gap < best.gap) best = { r: r, gap: gap };
  });
  return best && best.r;
}

/** Ключ історії: напрям і опис банку без цифр (з версії 0.5.25 і без місяця: «… за грудень» і «… за січень» та сама історія). */
const histKey_ = (amt, desc) => (amt < 0 ? '-' : '+') + norm_(noMonth_(desc));

/** Чиста функція: що ви ставили операціям з таким описом. → { ключ: { n, cats: { категорія: скільки } } } */
function histMap_(journal) {
  const m = {};
  journal.forEach(r => {
    if (!r.bank || !r.bank[0] || r.e !== STATUS_FACT || looseCat_(r.c) || r.c === CAT_FEE || !Number(r.bank[2])) return;   // 0: другий рядок «разом з»
    const k = histKey_(Number(r.bank[2]) || 0, r.bank[1]);
    if (k.length < 4) return;
    const x = m[k] || (m[k] = { n: 0, cats: {} });
    x.n++; x.cats[r.c] = (x.cats[r.c] || 0) + 1;
  });
  return m;
}

/**
 * Чиста функція: { cat (впевнено: ≥ 3 і ≥ 80 %), hint: «зазвичай: Оренда (5 з 6), Борги (1)» } або null.
 * Версія 0.5.21 (B-26): «Переказ між своїми рахунками» за історією лише підказка: переказ без пари на іншому вашому рахунку міг і не повернутись
 * (гроші витрачено з іншої картки); пару закриє імпорт другого рахунку.
 */
function histGuess_(hist, amt, desc) {
  const x = hist[histKey_(amt, desc)];
  if (!x) return null;
  const top = Object.keys(x.cats).sort((a, b) => x.cats[b] - x.cats[a]), k0 = x.cats[top[0]];
  const sure = x.n >= HIST_MIN && k0 / x.n >= HIST_SHARE && top[0] !== CAT_OWN_MOVE;
  return { cat: sure ? top[0] : '', text: top[0] + ' (' + k0 + ' з ' + x.n + ')' + (top[1] ? ', ' + top[1] + ' (' + x.cats[top[1]] + ')' : '') };
}

/**
 * Чиста функція: що зробити з операціями рахунку.
 * ctx: {items, journal (readJournal_), logged:Set, rules, dateOf, timeOf, balShift, coverFrom, coverTo, acc, types: {категорія: тип}, autoFact,
 *   regs: {назва правила «Регулярних»: { bank }} (версія 0.5.15; немає: без отримувачів), jarsSaved: [ключі банок з Mono] (версія 0.5.21; немає: лише ті, з яких знімали),
 *   room: скільки нових рядків уміщає «Регулярні» (число чи функція), today: сьогодні (версія 0.5.25: нова покупка частинами),
 *   outside: (опис) => переказ зі своєї картки чи рахунку, якого немає в таблиці, start: перше число місяця старту обліку, peers: операції інших карток
 *   цього ж імпорту (peerRow_; версія 0.5.26)}
 * → {drafts, marks, takes (до версії 39: план ставав чернеткою), recats (інший рахунок → «між своїми»), updates, shrinks (план зменшено до залишку),
 *   closes (версія 39: план виконано, «☑ план виконано», факт окремою чернеткою з коментарем плану), vanish, log, stats,
 *   planDone, planMiss (рядки звіту), learn ([{ name, bank }]: «Назва в банку» для правил, де її ще немає),
 *   ownIn ([{ key, abs, desc, ask }]: гроші зі своїх рахунків поза таблицею), loans, fillDebts, noDebt (позики на картку й погашення без боргу, версія 0.5.26)}
 */
function planImport_(ctx) {
  const acc = ctx.acc || { name: '', kind: K_MAIN, who: '' };
  const out = { drafts: [], marks: [], takes: [], recats: [], updates: [], shrinks: [], closes: [], log: [], vanish: [],
    newDebts: [], closeDebts: [], dropDebts: [], keptDebts: [], fillDebts: [], topDebts: [], planDone: [], planMiss: [], learn: [], shared: [], ownIn: [], loans: [], cash: [], noDebt: [],
    stale: [],                                                          // версія 0.5.29: рядки, з яких знято давню «⏳» («дд.мм опис сума»)
    stats: { transfers: 0, uncategorized: 0, changed: 0, resized: 0, redated: 0, other: 0, own: 0, plans: 0, partial: 0, learned: 0, facts: 0, refunds: 0, skipped: 0, parts: 0,
      saves: 0, deps: 0, paired: 0, pairFacts: 0, settled: 0, stale: 0, promoted: 0 } };                     // paired: рядків, що вже були в журналі, а тепер отримали пару (версія 0.5.26)
  const HOLD_NOTE = ' · ⏳ в обробці', statusOf = (cat, hold) => ctx.autoFact && !hold && !looseCat_(cat) ? STATUS_FACT : STATUS_DRAFT;
  const clean = d => String(d).replace(HOLD_NOTE, '').replace('⏳ в обробці', '').replace(/ · $/, '');
  // версія 0.5.29 (B-41): «в обробці» понад HOLD_MAX_DAYS днів уже не «в обробці»: за такий час банк операцію провів (скасованої у виписці не було б)
  const holdOld = key => !!ctx.today && !!key && dayDiff_(ctx.today, key) > HOLD_MAX_DAYS;
  if (ctx.today && ctx.items.some(it => it.hold && holdOld(ctx.dateOf(it)))) {
    ctx = Object.assign({}, ctx, { items: ctx.items.map(it => (it.hold && holdOld(ctx.dateOf(it)) ? Object.assign({}, it, { hold: false }) : it)) });
  }
  const hist = histMap_(ctx.journal), pairClaimed = {}, planClaimed = {}, planLeft = {};
  let payIdx = null, payN = 0;                                           // рядки з отримувачами для payeeUsesIdx_ (рахуємо, лише коли знадобиться)
  // версія 0.5.21 (B-10): свої банки (з Mono й ті, з яких знімали) і депозит: накопичення, не переказ і не витрата
  const ownJars = jarsOwn_(ctx.jarsSaved, ctx.journal.map(r => (r.bank && r.bank[0] ? r.bank[1] : '')).concat(ctx.items.map(it => it.description))), svCat = saveCat_(ctx.types);
  const mine = r => r.acct === acc.name || (!r.acct && acc.kind === K_MAIN);
  if (ctx.coverFrom && ctx.coverTo) {                     // чернетки цього рахунку, яких у виписці за повністю охоплені дні вже немає: банк скасував
    // версія 0.5.29 (B-41): дні, запитані лише заради «⏳ в обробці» (coverHold … coverFrom): там прибираємо тільки чернетки з цією позначкою, решту не чіпаємо
    const inCover = r => r.key >= ctx.coverFrom || (!!ctx.coverHold && r.key >= ctx.coverHold && String(r.d).indexOf('⏳ в обробці') >= 0);
    const ids = {};
    ctx.items.concat(ctx.pending || []).forEach(it => { ids[String(it.id)] = 1; });
    ctx.journal.forEach(r => {
      const id = r.bank && r.bank[0] ? String(r.bank[0]) : '';
      if (!id || r.e !== STATUS_DRAFT || ids[id] || (id.slice(-TWIN_ID.length) === TWIN_ID && ids[id.slice(0, -TWIN_ID.length)]) || !mine(r) || srcOf_(id) !== (ctx.src || 'mono') ||
        !inCover(r) || r.key > ctx.coverTo) return;
      out.vanish.push(r.row);
      out.log.push([id, r.key, '', String(r.bank[1] || ''), '', '', '', '', 'банк скасував операцію: чернетку прибрано', r.row]);
    });
  }
  if (ctx.today) {                                        // версія 0.5.29 (B-41): рядок цього рахунку з «⏳» понад HOLD_MAX_DAYS днів, якого в цій виписці немає: позначку знімаємо
    const ids = {};
    ctx.items.concat(ctx.pending || []).forEach(it => { ids[String(it.id)] = 1; });
    ctx.journal.forEach(r => {
      const id = r.bank && r.bank[0] ? String(r.bank[0]) : '';
      if (!id || ids[id] || !mine(r) || srcOf_(id) !== (ctx.src || 'mono') || String(r.d).indexOf('⏳ в обробці') < 0 || isPlan_(r.e) || isDone_(r.e) || !holdOld(r.key) ||
        out.vanish.indexOf(r.row) >= 0) return;
      const fact = r.e === STATUS_DRAFT && !!ctx.autoFact && !looseCat_(r.c);
      out.updates.push({ row: r.row, b: null, key: null, bank: null, e: fact ? STATUS_FACT : null, d: clean(r.d) });
      out.stats.stale++; if (fact) { out.stats.facts++; out.stats.promoted++; }
      out.stale.push(dd_(r.key) + ' ' + String(r.bank[1] || '').slice(0, 40) + ' ' + money0_(Math.abs(Number(r.b) || 0)));
      out.log.push([id, r.key, '', String(r.bank[1] || ''), '', '', '', '', '«в обробці» понад ' + HOLD_MAX_DAYS + ' день: позначку знято' + (fact ? ', ✅ факт' : ''), r.row]);
    });
  }
  const byId = {};
  ctx.journal.forEach(r => { if (r.bank && r.bank[0]) byId[String(r.bank[0])] = r; });
  const pairRows = ctx.journal.concat((ctx.peers || []).filter(r => !byId[String(r.bank[0])]));   // версія 0.5.26: і операції інших карток цього ж імпорту
  const claimed = {}, feeInRow = {}, refundClaimed = {}, pendTake = [], backTaken = {};
  let roomN;                                                             // скільки нових рядків уміщає «Регулярні» (рахуємо, лише коли є нова покупка); null: невідомо
  const room = () => { if (roomN === undefined) roomN = typeof ctx.room === 'function' ? ctx.room() : typeof ctx.room === 'number' ? ctx.room : null; return roomN; };
  // перекидання для грейсу (версія 0.5.18): переказ з кредитних коштів на свою картку й назад на цій самій картці: обидва «між своїми», без планів.
  // Кандидати: нові операції й ще не позначені рядки цього рахунку в журналі (переказ міг прийти минулим імпортом).
  const tripOut = {}, tripIn = {};
  if (ctx.graceTrips) {
    const fresh = ctx.items.filter(it => !byId[String(it.id)] && !it._fee), catOf = it => categorize_(it, round2_(it.amount / 100), ctx.rules, acc, true).cat;
    const tOf = it => bankMinutes_(ctx.timeOf ? ctx.timeOf(it) : '') * 60, own = d => OWN_CARD_RE.test(String(d || ''));
    const ownOut = (c, d) => looseCat_(c) || (c === CAT_OWN_MOVE && (own(d) || GRACE_OUT_RE.test(String(d || ''))));   // версія 0.5.20: і «Переказ на картку», який ви вже поставили «між своїми»
    const jr = ctx.journal.filter(r => mine(r) && r.bank && r.bank[0] && r.key && !isPlan_(r.e) && !isDone_(r.e) && String(r.d).indexOf(GRACE_MARK) < 0);
    const outs = fresh.filter(it => it.amount < 0 && Number(it._feeSplit) > 0 && isTransfer_(it) && !saveOf_(it.description) && ownOut(catOf(it), it.description))   // банка й депозит: не перекидання
      .map(it => ({ id: 'i' + it.id, key: ctx.dateOf(it), abs: -round2_(it.amount / 100), t: tOf(it), it: it }))
      .concat(jr.filter(r => Number(r.bank[2]) < 0 && byId[String(r.bank[0]) + '#fee'] && !saveOf_(r.bank[1]) && ownOut(r.c, r.bank[1]))
        .map(r => ({ id: 'r' + r.row, key: r.key, abs: -Number(r.bank[2]), t: bankMinutes_(r.bank[4]) * 60, r: r })));
    const ins = fresh.filter(it => it.amount > 0 && own(it.description) && [CAT_OWN_MOVE, CAT_TRANSFER, ''].indexOf(catOf(it)) >= 0)
      .map(it => ({ id: 'i' + it.id, key: ctx.dateOf(it), abs: round2_(it.amount / 100), t: tOf(it), it: it }))
      .concat(jr.filter(r => Number(r.bank[2]) > 0 && own(r.bank[1]) && (looseCat_(r.c) || r.c === CAT_OWN_MOVE || r.c === CAT_FROM_OWN))
        .map(r => ({ id: 'r' + r.row, key: r.key, abs: Number(r.bank[2]), t: bankMinutes_(r.bank[4]) * 60, r: r })));
    const recat = r => out.recats.push({ row: r.row, c: CAT_OWN_MOVE, e: r.e === STATUS_DRAFT && ctx.autoFact && String(r.d).indexOf('⏳') < 0 ? STATUS_FACT : r.e,
      d: ownClean_(r.d) + ' · ' + GRACE_MARK });
    graceTripPairs_(outs, ins).forEach(p => {
      if (p[0].it) tripOut[String(p[0].it.id)] = 1;
      else {
        recat(p[0].r);
        const fee = byId[String(p[0].r.bank[0]) + '#fee'];
        if (fee && String(fee.d).indexOf(GRACE_MARK) < 0) out.recats.push({ row: fee.row, c: '', e: '', d: fee.d + ' · ' + GRACE_MARK });
      }
      if (p[1].it) tripIn[String(p[1].it.id)] = 1; else recat(p[1].r);
    });
  }
  // «Скасування … в обробці»: повернення за вже списану покупку беремо, решту пропускаємо. Версія 0.5.19: покупка може прийти в цьому ж імпорті
  // (імпорт історії, перший імпорт) і бути без категорії: гроші однаково повернулись на картку
  const pend = ctx.pending || [];
  const buys = !pend.length ? [] : ctx.journal.concat(ctx.items.filter(it => Number(it.amount) < 0 && !it._fee && !byId[String(it.id)] && !isTransfer_(it))
    .map(it => ({ row: 'i' + it.id, key: ctx.dateOf(it), c: '', d: it.hold ? '⏳' : '', e: STATUS_FACT, acct: acc.name,
      bank: [String(it.id), String(it.description || ''), round2_(it.amount / 100), Number(it.mcc || 0), '', ''] })));
  pend.forEach(it => {
    const id = String(it.id), key = ctx.dateOf(it), rf = byId[id] ? null : refundOf_(it, buys, key, null, mine, true);
    if (byId[id] || (rf && rf.buy && String(rf.buy.d || '').indexOf('⏳') < 0)) { pendTake.push(it); return; }
    out.stats.skipped++;
    if (!ctx.logged.has('skip:' + id)) out.log.push(['skip:' + id, key, round2_(it.amount / 100), String(it.description || ''), Number(it.mcc || 0), '', 0, 'так',
      'пропущено: скасування ще не списаної оплати (у залишку банку його немає)', '']);
  });
  // повернення того самого магазину того ж дня разом (квиток і збір окремими операціями): разом можуть дорівнювати покупці (версія 0.5.19)
  const refundDay = {}, dayKey = it => { const m = String(it.description || '').match(REFUND_RE);
    return m && Number(it.amount) > 0 ? ctx.dateOf(it) + '|' + refundShop_(String(it.description).slice(m[0].length)) : ''; };
  ctx.items.concat(pendTake).forEach(it => { const k = dayKey(it); if (k) refundDay[k] = round2_((refundDay[k] || 0) + Number(it.amount) / 100); });
  ctx.items.concat(pendTake).sort((a, b) => a.time - b.time).forEach(it => {
    const id = String(it.id), amt = round2_(it.amount / 100), abs = Math.abs(amt), key = ctx.dateOf(it);
    const sft = typeof ctx.balShift !== 'number' ? null : typeof it._shift === 'number' ? it._shift : ctx.balShift;   // версія 0.5.21 (B-29): ліміт на час операції
    const own = typeof it._bal === 'number' && sft !== null ? round2_((it._bal - sft) / 100) : '';
    const bank = [id, String(it.description || ''), amt, Number(it.mcc || 0), ctx.timeOf(it), own];
    const base = [id, key, amt, String(it.description || ''), Number(it.mcc || 0), String(it.comment || ''),
      round2_((it._feeSplit || it.commissionRate || 0) / 100), it.hold ? 'так' : ''];
    const row = byId[id];
    if (row) {                                            // уже в журналі: без дубля; чернетку уточнюємо
      const twin = byId[id + TWIN_ID], fee = Number(it._feeSplit) / 100 || 0;
      // ваш рядок разом із комісією (версія 0.5.19): комісії окремим рядком немає, тож і сума банку в ньому з комісією (залишок картки, L)
      const feeIn = !twin && fee > 0 && !byId[id + '#fee'] && Math.abs(Math.abs(Number(row.b)) - round2_(abs + fee)) < 0.005;
      const whole = twin ? round2_(abs - (Number(twin.b) || 0)) : feeIn ? round2_(abs + fee) : abs;   // «разом з»: у першому рядку решта суми
      if (feeIn) { bank[2] = round2_(amt - fee); if (own !== '') bank[5] = round2_(own - fee); feeInRow[id] = row.row; }
      const want = Number(row.b) < 0 ? -whole : whole;    // повернення записане мінусом
      const draft = row.e === STATUS_DRAFT, sumDiff = Math.abs(Number(row.b) - want) >= 0.005, keyDiff = draft && row.key !== key;
      const old = row.bank || [];
      const balDiff = own !== '' && (old[5] === '' || old[5] === null || old[5] === undefined || Math.abs(Number(old[5]) - bank[5]) >= 0.005);
      const feeDiff = feeIn && Math.abs(Number(old[2]) - bank[2]) >= 0.005;   // ваш рядок з комісією, позначений до 0.5.19: сума банку ще без неї
      if (sumDiff && !draft) { out.stats.changed++; out.log.push(base.concat(['⚠️ сума в банку ' + abs + ', у журналі ' + row.b + ', перевірте', row.row])); }
      const held = row.d.indexOf('⏳ в обробці') >= 0;
      const refund = Number(row.b) < 0 && row.d.indexOf(REFUND_NOTE) === 0 && row.d.indexOf('перевірте') < 0;   // повернення «Скасування. …»: факт і «в обробці»
      const promote = draft && ctx.autoFact && !looseCat_(row.c) && ((!it.hold && held) || refund);
      // «в обробці» проведено: прибрати позначку. Версія 0.5.29 (B-41): і в чернетки без категорії чи з «ні» в B35 (раніше вона лишалась назавжди)
      const settled = !it.hold && held && !promote;
      // promoted (версія 0.5.29): чернетка, що вже була в журналі й стала фактом; у звіті окремо від нових «одразу «✅ факт»»
      if (promote) { out.stats.facts++; out.stats.promoted++; out.log.push(base.concat([refund ? '↩ повернення: ✅ факт' : '«в обробці» завершилось: ✅ факт', row.row])); }
      else if (settled && draft) { out.stats.settled++; out.log.push(base.concat(['«в обробці» завершилось: оберіть категорію, і рядок стане «✅ факт»', row.row])); }
      if ((sumDiff && draft) || keyDiff || balDiff || feeDiff || promote || settled) {
        out.updates.push({ row: row.row, b: sumDiff && draft ? want : null, key: keyDiff ? key : null, bank: bank,
          e: promote ? STATUS_FACT : null, d: (promote && !it.hold) || settled ? clean(row.d) : null });
        if (sumDiff && draft) { out.stats.resized++; out.log.push(base.concat(['сума уточнилась: ' + row.b + ' → ' + want, row.row])); }
        if (keyDiff) { out.stats.redated++; out.log.push(base.concat(['дату уточнено: ' + row.key + ' → ' + key, row.row])); }
      }
      return;
    }
    if (ctx.logged.has(id)) return;                       // уже оброблена раніше (могли видалити чернетку)
    if (it._fee && feeInRow[it._parent]) { out.log.push(base.concat(['комісія вже у вашому рядку', feeInRow[it._parent]])); return; }
    const other = findOtherSource_(ctx.journal, claimed, id, amt, key, acc.name);
    if (other) { claimed[other.row] = 1; out.stats.other++; out.log.push(base.concat(['✓ уже є (прийшла з іншого джерела: ' + other.bank[0] + ')', other.row])); return; }
    const ts = Number(it.time) * 1000 || '';
    const fitOf = r => {                                                // версія 0.5.27: покупка карткою не закриває борг і накопичення, які ви позначили «✅ факт»
      if (!ctx.regs) return true;
      const nm = planRuleOf_(r.d), rg = nm ? ctx.regs[nm] || null : null, c0 = categorize_(it, amt, ctx.rules, acc, false).cat;
      const pay0 = !!(rg && rg.bank && (payeeSame_(rg.bank, it.counterName) || payeeSame_(rg.bank, it.description)));
      return planFit_(rg, (ctx.types || {})[r.c], { cat: looseCat_(c0) || c0 === CAT_OWN_MOVE ? '' : c0, transfer: isTransfer_(it) || FIN_MCC.indexOf(Number(it.mcc)) >= 0,
        named: !!(payeeKey_(it.counterName) || payeeKey_(it.description)), save: !!saveOf_(it.description), own: ownText_(it.description) }, pay0) === 'ok';
    };
    const done = !it._fee ? findConfirmedPlan_(ctx.journal, claimed, amt, key, ctx.types, fitOf) : null;
    if (done) {                                       // ви самі поставили плану «✅ факт»: він стає виконаним планом, факт з банку окремим рядком (версія 39)
      claimed[done.row] = 1; planClaimed[done.row] = 1; out.stats.plans++;
      const e = statusOf(done.c, it.hold), note1 = noteFor_(it, amt);
      if (e === STATUS_FACT) out.stats.facts++;
      const log = base.concat(['✓ план, який ви позначили «✅ факт», виконано: факт з банку окремим рядком (' + done.d.slice(0, 40) + ')', '']);
      out.drafts.push({ key: key, b: abs, c: done.c, d: done.d + ' · ' + note1, e: e, f: done.f || '', g: done.g || acc.who || '', bank: bank, log: log, ts: ts });
      out.closes.push({ row: done.row, d: doneNote_(done.d, key, abs) });
      out.log.push(log);
      out.planDone.push(planDoneText_(planRuleOf_(done.d) || done.c, done.key, Number(done.b) || 0, abs, key));
      return;
    }
    const findRow = target => findManual_(ctx.journal, claimed, target, amt, key);
    let best = findRow(abs), withFee = false;
    if (!best && amt > 0) best = findRow(-abs);                         // ваш рядок повернення з мінусом
    if (!best && it._feeSplit) { best = findRow(round2_(abs + it._feeSplit / 100)); withFee = !!best; }
    if (best) {
      claimed[best.r.row] = 1;
      if (withFee) {                                      // ваш рядок разом із комісією (версія 0.5.19): сума банку теж з нею, бо окремого рядка комісії не буде
        feeInRow[id] = best.r.row; bank[2] = round2_(amt - it._feeSplit / 100);
        if (own !== '') bank[5] = round2_(own - it._feeSplit / 100);
      }
      out.marks.push({ row: best.r.row, bank: bank });
      out.log.push(base.concat(['✓ уже є у журналі (ваш рядок' + (withFee ? ', разом із комісією' : '') + ')', best.r.row]));
      return;
    }
    // версія 0.5.27 (B-61): «Кредит готівкою на N днів»: позика, її погашення й відсотки; ваше правило з іншою категорією для такого опису важливіше
    const ch = !it._fee && (ctx.types || {})[CAT_LOAN_IN] === T_IN ? cashOf_(it.description, amt) : null;
    const chCat = ch ? (ch.kind === 'in' ? CAT_LOAN_IN : ch.kind === 'interest' ? CAT_FEE : CAT_PARTS) : '', chRule = ch ? categorize_(it, amt, ctx.rules, acc, false) : null;
    if (ch && !(chRule.rule && chRule.cat !== chCat && !looseCat_(chRule.cat))) {
      const note0 = noteFor_(it, amt), row0 = ch.kind === 'in' ? null : cashRow_((ctx.debts || []).concat(out.newDebts), ch.name), e = statusOf(chCat, it.hold);
      let d = note0, what = '';
      if (ch.kind === 'in') {
        cashAdd_(ctx, out, { id: id, key: key, time: bank[4], abs: abs, who: acc.who || '', name: ch.name, days: ch.days }, room);
        what = 'позика готівкою: не в «мої»';
      } else if (ch.kind === 'interest') {                                 // відсотки за період: витрата, у борг не йдуть; першими вписуємо їх у M, якщо там порожньо
        what = 'відсотки за позикою' + (row0 ? ' «' + row0.name + '»' : '');
        if (row0 && !(row0.fee > 0) && row0.total > 0 && typeof row0.left === 'number' && Math.abs(row0.left - row0.total) < 0.005) { row0.fee = abs; out.fillDebts.push({ name: row0.name, fee: abs }); }
      } else {
        out.stats.parts++;
        if (row0) {
          d = REG_TAG + row0.name + ': ' + key.slice(5, 7) + '.' + key.slice(0, 4) + ' · ' + note0;
          if (typeof row0.left === 'number') {
            row0.left = Math.max(0, round2_(row0.left - abs));
            if (row0.left <= 1) { row0.left = 0; out.closeDebts.push({ row: row0.row, name: row0.name, key: key }); }
          }
        }
        what = 'погашення позики' + (row0 ? ' «' + row0.name + '»' + (row0.left === 0 ? ': повністю' : typeof row0.left === 'number' ? ', лишилось ' + money0_(row0.left) : '') : ', рядка боргу немає');
      }
      if (e === STATUS_FACT) out.stats.facts++;
      const log = base.concat([(e === STATUS_FACT ? '✅ факт' : 'чернетка') + ' 💵 → ' + chCat + ' (' + what + ')', '']);
      out.drafts.push({ key: key, b: abs, c: chCat, d: d, e: e, f: ch.kind === 'interest' ? HOLE_FEE : '', g: acc.who || '', bank: bank, log: log, ts: ts });
      out.log.push(log);
      return;
    }
    const pt = amt < 0 && !it._fee && !partsRuleOff_(ctx.rules, it.description) ? partsOf_(it.description, it.mcc) : null;
    if (pt) {                                                             // платіж частинами чи за розстрочкою: рядок боргу на «Регулярних», його план
      const allDebts = (ctx.debts || []).filter(d => !out.dropDebts.some(x => x.name === d.name)).concat(out.newDebts), note0 = noteFor_(it, amt);   // без щойно скасованих
      const pool = ctx.journal.concat(out.drafts.map((x, i) => Object.assign({ row: 'd' + i }, x)));
      const oldLoan = !!(out.loanTaken && out.loanTaken['i' + id]);        // версія 0.5.26: погашення позики, якій рядка не треба (уже погашена)
      const known = oldLoan ? null : partsPick_(partsCands_(allDebts, pt, abs), pt, abs, key, pool, planClaimed, out.closeDebts);
      const pl = oldLoan ? null : partsPlan_(ctx.journal, planClaimed, abs, key, known, pt.next);
      out.stats.parts++;
      if (known && known.loan && pt.kind === 'pay' && (!(known.monthly > 0) || (known.est && Math.abs(known.monthly - abs) > Math.max(1, abs * 0.05)))) {
        // версія 0.5.26: платіж позики невідомий: беремо з погашення; версія 0.5.27 (B-62): приблизний платіж не збігся: теж з погашення
        out.fillDebts.push({ name: known.name, monthly: abs, fix: !!known.est }); known.monthly = abs;
      } else if (known && known.est && pt.kind === 'pay' && Math.abs(known.monthly - abs) <= 1) { known.est = ''; out.fillDebts.push({ name: known.name, ok: true }); }   // приблизне підтвердилось
      else if (!known && !pl && !pt.shop && ctx.debts && !oldLoan) out.noDebt.push({ key: key, abs: abs, kind: pt.kind });
      if (pl) {
        planClaimed[pl.row] = 1; out.stats.plans++;
        const e = statusOf(pl.c, it.hold);
        if (e === STATUS_FACT) out.stats.facts++;
        const log = base.concat(['💳 платіж частинами: план виконано (' + pl.d.slice(0, 40) + ')', '']);
        out.drafts.push({ key: key, b: abs, c: pl.c, d: pl.d + ' · ' + note0, e: e, f: pl.f || '', g: pl.g || acc.who || '', bank: bank, log: log, ts: ts });
        out.closes.push({ row: pl.row, d: doneNote_(pl.d, key, abs) });
        out.log.push(log);
        out.planDone.push(planDoneText_(planRuleOf_(pl.d) || pl.c, pl.key, Number(pl.b) || 0, abs, key));
      } else {
        let debt = known;
        // нова покупка частинами чи розстрочка: рядок на «Регулярних» (давніші за PARTS_OLD днів, з імпорту історії: лише категорія, чи борг ще живий, не видно)
        if (!debt && ctx.debts && pt.shop && pt.kind !== 'final' && !(ctx.today && dayDiff_(ctx.today, key) > PARTS_OLD)) {
          const shop = pt.shop.slice(0, 60).replace(/[*?:]/g, '').trim();
          debt = { row: null, name: partsName_(shop, partsTaken_(ctx, allDebts)), bank: pt.shop, dir: DEBT_OWE, monthly: abs, left: null,
            day: Number(key.slice(8, 10)), from: key, kind: pt.mono || pt.kind === 'first' ? DEBT_PARTS : DEBT_INST, cat: CAT_PARTS, closed: '', who: acc.who || '',
            sure: pt.kind === 'first', noRow: room() !== null && out.newDebts.length >= room() };
          out.newDebts.push(debt);
        }
        const c = debt ? debt.cat : CAT_PARTS, e = statusOf(c, it.hold);
        if (e === STATUS_FACT) out.stats.facts++;
        // версія 0.5.21 (B-08): «Погашення наступного платежу» без плану: перший ще не сплачений місяць, а не місяць платежу двічі
        const ym = debt && pt.next ? partsNextYm_(ctx.journal.concat(out.drafts), debt.name, key) : key.slice(0, 7);
        const d = (debt && ctx.debts ? REG_TAG + debt.name + ': ' + ym.slice(5, 7) + '.' + ym.slice(0, 4) + ' · ' : '') + note0;
        const log = base.concat([(e === STATUS_FACT ? '✅ факт' : 'чернетка') + ' 💳 платіж частинами → ' + c + (debt ? ' («' + debt.name + '»' + (debt.row ? '' : debt.noRow || debt.wait ?
          PARTS_NOROW : PARTS_NEWROW) + ')' : ''), '']);
        out.drafts.push({ key: key, b: abs, c: c, d: d, e: e, f: '', g: acc.who || '', bank: bank, log: log, ts: ts });
        out.log.push(log);
        if (pt.kind === 'final' && debt) out.closeDebts.push({ row: debt.row, name: debt.name, key: key });
        return;
      }
      if (pt.kind === 'final' && known) out.closeDebts.push({ row: known.row, name: known.name, key: key });
      return;
    }
    const pb = amt > 0 && !it._fee ? partsBackOf_(it.description) : null;
    if (pb) {                                                             // версія 0.5.21 (B-25): Mono скасував платіж частинами: категорія й тег того платежу, мінусом
      const pool = ctx.journal.concat(out.drafts.map((x, i) => Object.assign({ row: 'd' + i }, x)));
      const pay = partsPaidRow_(pool, pb.shop, abs, key, backTaken), note0 = noteFor_(it, amt);
      let tagTxt = pay && String(pay.d).indexOf(REG_TAG) === 0 ? String(pay.d).split(' · ')[0] : '';
      if (!tagTxt && ctx.debts) {
        const all = (ctx.debts || []).concat(out.newDebts), f = partsFind_(all, { kind: 'pay', shop: pb.shop }, abs) ||
          partsFind_(all.map(x => Object.assign({}, x, { closed: '' })), { kind: 'pay', shop: pb.shop }, abs);   // і вимкнений чи закритий: платіж міг бути до того
        if (f) tagTxt = REG_TAG + f.debt.name + ': ' + (pay ? pay.key : key).slice(5, 7) + '.' + (pay ? pay.key : key).slice(0, 4);
      }
      if (pay) backTaken[pay.row] = 1;
      // версія 0.5.25 (B-35): повернуто перший платіж («Платіж X»), інших немає: покупку скасовано, рядка на «Регулярних» не треба
      const nm = planRuleOf_(tagTxt), first = pay && (partsOf_(pay.bank[1], pay.bank[3]) || {}).kind === 'first';
      if (nm && first && round2_(pool.reduce((x, o) => x + (!isPlan_(o.e) && !isDone_(o.e) && regDebtMine_(o.d, nm) ? Number(o.b) || 0 : 0), 0) - abs) <= 0.005) {
        const k = out.newDebts.findIndex(x => x.name === nm);
        if (k >= 0) {
          out.newDebts.splice(k, 1);                                      // рядка ще не було: і не буде
          out.drafts.forEach(x => { if (x.log && regDebtMine_(x.d, nm)) x.log[8] = String(x.log[8]).replace(PARTS_NEWROW, '').replace(PARTS_NOROW, ''); });
        } else if ((ctx.debts || []).some(x => x.name === nm && x.total > 0)) out.keptDebts.push(nm);   // ви вписали «Суму всього»: рядок ваш
        else out.dropDebts.push({ name: nm, key: key });
      }
      const c = pay && pay.c && !looseCat_(pay.c) ? pay.c : CAT_PARTS, e = statusOf(c, it.hold);
      if (e === STATUS_FACT) out.stats.facts++;
      const log = base.concat([(e === STATUS_FACT ? '✅ факт' : 'чернетка') + ' ' + PARTS_BACK_NOTE + ' → ' + c + ', мінусом' + (pay ? ' (за ' + dd_(pay.key) + ')' : '') +
        (tagTxt ? '; місяць боргу знову не сплачено' : ''), '']);
      out.drafts.push({ key: key, b: -abs, c: c, d: [tagTxt, PARTS_BACK_NOTE + (pay ? ' за ' + dd_(pay.key) : ''), note0].filter(Boolean).join(' · '), e: e, f: '',
        g: acc.who || '', bank: bank, log: log, ts: ts });
      out.log.push(log);
      return;
    }
    // покупка могла прийти в цьому ж імпорті (версія 0.5.19): шукаємо й серед уже розібраних операцій; «Повернення депозиту» й банки не повернення покупки (0.5.21)
    const rf = amt > 0 && !saveOf_(it.description) ? refundOf_(it, out.drafts.length ? ctx.journal.concat(out.drafts.map((d, i) => ({ row: 'd' + i, key: d.key, c: d.c, d: d.d, e: d.e,
      acct: acc.name, bank: d.bank }))) : ctx.journal, key, refundClaimed, mine, false, refundDay[dayKey(it)]) : null;
    if (rf) {                                                             // повернення за покупку: категорія покупки, сума з мінусом
      let cat = rf.buy ? rf.buy.c : '', why = rf.buy ? 'за покупку ' + dd_(rf.buy.key) : '';
      if (!cat) {
        const rr = matchRule_(ctx.rules, { desc: rf.shop, comment: it.comment, mcc: it.mcc, cname: it.counterName, ciban: it.counterIban, cedrpou: it.counterEdrpou }, -amt, false);
        if (rr) { cat = rr.category; why = 'правило: ' + rr.text.slice(0, 40); }
      }
      if (rf.buy) refundClaimed[rf.buy.row] = round2_((Number(refundClaimed[rf.buy.row]) || 0) + amt);
      const e = rf.word ? statusOf(cat, false) : STATUS_DRAFT;                // «Скасування. …» з категорією: факт одразу, навіть «в обробці»
      out.stats.refunds++;
      if (e === STATUS_FACT) out.stats.facts++;
      if (!cat) out.stats.uncategorized++;
      const note = [REFUND_NOTE + (rf.buy ? ' за покупку ' + dd_(rf.buy.key) : cat ? '' : ': оберіть категорію покупки') + (rf.word ? '' : ' (перевірте: схоже на повернення)'),
        noteFor_(it, -amt)].filter(Boolean).join(' · ');
      const log = base.concat([(e === STATUS_FACT ? '✅ факт' : 'чернетка') + ' ' + REFUND_NOTE + (cat ? ' → ' + cat + ', мінусом' : ' (без категорії)') + (why ? ' (' + why + ')' : ''), '']);
      out.drafts.push({ key: key, b: -abs, c: cat, d: note, e: e, f: '', g: acc.who || '', bank: bank, log: log, ts: ts });
      out.log.push(log);
      return;
    }
    const cz = categorize_(it, amt, ctx.rules, acc, !!ctx.graceTrips), rule = cz.rule;
    let cat = cz.cat, why = rule ? 'правило: ' + rule.text.slice(0, 40) : cat === CAT_OWN_MOVE ? 'між своїми картками (опис банку)' : '', note = noteFor_(it, amt), ownMove = false;
    const desc = String(it.description || ''), trip = !!(tripOut[id] || tripIn[id] || (it._fee && tripOut[String(it._parent)]));
    if (trip) {                                                           // перекидання для грейсу: позначка; переказ «між своїми», план не шукаємо
      note += ' · ' + GRACE_MARK;
      if (!it._fee) { cat = CAT_OWN_MOVE; why = 'перекидання для грейсу (з ліміту на свою картку й назад)'; out.stats.own++; }
    }
    // версія 0.5.21 (B-10): своя банка чи депозит без вашого правила: накопичення (поповнення: план накопичень поруч чи «Заощадження»; зняття: мінусом)
    const save = !it._fee && !rule && looseCat_(cat) && acc.kind !== K_FOP && svCat ? saveOwn_(it.description, amt, ownJars) : null;
    if (save) {
      cat = save.dir === 'in' ? svCat : saveBackCat_(ctx.journal.concat(out.drafts), save, ctx.types, key, abs);
      why = (save.dep ? 'депозит' : 'своя банка') + (save.dir === 'in' ? ': накопичення' : ': з накопичень назад, мінусом');
      note += ' · ' + SAVE_MARK + (save.dir === 'in' ? '' : ' назад');
      out.stats.saves++;
      if (save.dep) out.stats.deps++;
    }
    // версія 0.5.26 (B-46): «Розстрочка на картку»: позика: не в «мої», борг на «Регулярні» (якщо його там ще немає й ще не погашено)
    const loan = !it._fee && !rule && looseCat_(cat) && amt > 0 && LOAN_RE.test(desc) && (ctx.types || {})[CAT_LOAN_IN] === T_IN;
    if (loan) { cat = CAT_LOAN_IN; why = 'позика на картку: не в «мої»'; loanAdd_(ctx, out, { id: id, key: key, time: bank[4], abs: abs, who: acc.who || '' }, room); }
    // 1) між своїми. Версія 0.5.26 (B-37): пару шукаємо й тоді, коли опис уже каже «З Білої картки»; (B-36) картки немає в таблиці: гроші з неї в «мої»
    let fromOwn = false, ask = false;
    if ((looseCat_(cat) || cat === CAT_OWN_MOVE) && !it._fee) {
      const hasFrom = (ctx.types || {})[CAT_FROM_OWN] === T_IN, pair = findOwnPair_(pairRows, pairClaimed, { id: id, amt: amt, key: key, time: bank[4], desc: desc }, mine);
      if (pair) {                                                         // обидва рядки; рахунок ФОП у «мої» не йде, тож на картку з нього: «Переказ з власного рахунку»
        const fop = acc.kind === K_FOP, pairFop = pair.kind === K_FOP, pc = fop && !pairFop && amt < 0 && hasFrom ? CAT_FROM_OWN : CAT_OWN_MOVE, pd = ownClean_(pair.d);
        pairClaimed[pair.row] = 1;
        if (!fop && pairFop && amt > 0 && hasFrom) { fromOwn = true; cat = CAT_TRANSFER; why = ''; }
        else { cat = CAT_OWN_MOVE; ownMove = !trip; if (!trip) { why = 'між своїми: ' + (pair.acct || 'основна картка'); if (!pair.peer) out.stats.own++; } }   // пару рахуємо раз
        if (!pair.peer && !planTook_(pair) && (pair.c !== pc || pair.e === STATUS_DRAFT)) {   // той рахунок уже закрив ним план: його категорію лишаємо
          const e = pair.e === STATUS_DRAFT && pair.d.indexOf('⏳') < 0 ? statusOf(pc, false) : pair.e;
          if (e === STATUS_FACT && pair.e !== STATUS_FACT) { out.stats.facts++; out.stats.pairFacts++; }
          if (pair.c !== pc) out.stats.paired++;
          out.recats.push(Object.assign({ row: pair.row, c: pc, e: e }, pd !== pair.d ? { d: pd } : {}));
        }
      } else if (!trip && ctx.outside && ownText_(desc) && ctx.outside(desc)) {
        // повернулось те, що пішло «між своїми»; решта: ще шукаємо план (зарплата через іншу картку) і вашу звичку, далі «Переказ з власного рахунку»
        if (amt > 0 && OWN_CARD_RE.test(desc) && ownFloat_(ctx.journal.concat(out.drafts.map(x => Object.assign({ acct: acc.name }, x))), mine, ctx.start, key) >= abs - 0.005) {
          cat = CAT_OWN_MOVE; why = 'повернулось те, що пішло «між своїми»';
        } else { fromOwn = amt > 0 && hasFrom; cat = CAT_TRANSFER; why = ''; if (amt < 0) note += ' · ' + OWN_OUT_NOTE; }
      }
    }
    // 2) план: тієї ж категорії (з правилом) чи будь-який (без правила); між своїми зі своєї картки: план з тією ж сумою (версія 0.5.15, Д)
    // версія 0.5.21: поповнення своєї банки чи депозиту: лише план накопичень (тип «Заощадження» чи «Резерв») поруч за датою й сумою, без підказок
    // версія 0.5.26: переказ на свою картку не витрата: виконує лише план накопичень чи боргу, а підказка «схоже на план» лише про накопичення, ±10 %
    if (!it._fee && acc.kind !== K_FOP && (looseCat_(cat) || rule || (ownMove && amt < 0) || (save && save.dir === 'in'))) {
      const who = String(it.counterName || '');
      let usesMemo;
      const uses = () => {                                               // версія 0.5.27 (B-63): на що вже йшли перекази цьому отримувачу (журнал і цей імпорт)
        if (usesMemo) return usesMemo;
        payIdx = payIdx || payeeIndex_(ctx.journal); payIdx = payIdx.concat(payeeIndex_(out.drafts.slice(payN))); payN = out.drafts.length;
        return (usesMemo = payeeUsesIdx_(payIdx, who, desc, amt));
      };
      const op = { amt: amt, key: key, cat: looseCat_(cat) || ownMove || save ? '' : cat, own: ownMove, desc: desc, who: who,
        comment: String(it.comment || ''), only: save ? SAVE_PLAN_TYPES : ownMove ? OWN_PLAN_TYPES : null,
        transfer: isTransfer_(it) || FIN_MCC.indexOf(Number(it.mcc)) >= 0, named: !!(payeeKey_(who) || payeeKey_(desc)), save: !!save,
        uses: ctx.regs && (payeeKey_(who) || payeeKey_(desc)) ? uses : null };   // функція: журнал перебираємо, лише коли отримувач збігся з «Назвою в банку»
      let pk = pickPlan_(ctx.journal, planClaimed, op, ctx.regs, ctx.types, planLeft);
      if (pk && (pk.kind === 'hint' || pk.kind === 'amb') && (save || saveOf_(it.description) ||
        (ownMove && (Math.abs(pk.plan - abs) > pk.plan * PLAN_TOL + 0.005 || pk.rows.some(r => SAVE_PLAN_TYPES.indexOf((ctx.types || {})[r.c]) < 0))))) pk = null;   // B-18, B-31
      const nameOf = r => planRuleOf_(r.d) || String(r.d).replace(/^\[[^\]]*\]\s*/, '').split(':')[0] || r.c;
      const learn = (r, sure) => {                                       // Б: отримувач у «Назву в банку», якщо її ще немає (та сама сума ±5 днів чи за правилом)
        const nm = planRuleOf_(r.d), rg = nm && ctx.regs ? ctx.regs[nm] : null, show = payeeShow_(it.counterName, it.description);
        if (!rg || rg.bank || rg.any || rg.debt || !show || ownMove || !sure) return;
        if (payeeShared_(op.uses, ctx.regs, nm, r.c, show, 1)) { out.shared.push({ name: nm, bank: show }); return; }   // цій людині платите й за інше (B-63)
        rg.bank = show; out.learn.push({ name: nm, bank: show });
      };
      if (pk && pk.kind === 'one') {                                     // план виконано (версія 39: лишається «☑ план виконано», факт окремим рядком)
        const pl = pk.rows[0];
        planClaimed[pl.row] = 1; out.stats.plans++;
        const log = base.concat(['план виконано: ' + pl.c + ' (' + pl.d.slice(0, 40) + ')' + (ownMove ? ', між своїми' : ''), '']);
        const e = statusOf(pl.c, it.hold);
        if (e === STATUS_FACT) out.stats.facts++;
        out.drafts.push({ key: key, b: abs, c: pl.c, d: pl.d + ' · ' + note, e: e, f: pl.f || '', g: pl.g || acc.who || '', bank: bank, log: log, ts: ts });
        out.closes.push({ row: pl.row, d: doneNote_(pl.d, key, abs) + (handDone_(pl) ? ' · ' + HAND_MARK : '') });
        out.log.push(log);
        out.planDone.push(planDoneText_(nameOf(pl), pl.key, pk.plan, abs, key));
        out.shrinks = out.shrinks.filter(s => s.row !== pl.row);          // раніше в цьому імпорті була частина: тепер план закрито
        learn(pl, (pk.near && pk.diff <= PLAN_EXACT + 1e-9) || !!op.cat);
        return;
      }
      if (pk && pk.kind === 'part') {                                    // Г: частина плану; решта лишається планом
        const pl = pk.rows[0], rest = round2_(pk.plan - abs), e = statusOf(pl.c, it.hold);
        planLeft[pl.row] = rest; out.stats.partial++;
        if (e === STATUS_FACT) out.stats.facts++;
        const log = base.concat(['частина плану: ' + pl.c + ' (' + pl.d.slice(0, 40) + '), лишилось ' + rest, pl.row]);
        out.drafts.push({ key: key, b: abs, c: pl.c, d: pl.d + ' · ' + PART_MARK + ' · ' + note, e: e, f: pl.f || '', g: pl.g || acc.who || '', bank: bank, log: log, ts: ts });
        out.shrinks.push({ row: pl.row, b: rest });
        out.log.push(log);
        out.planDone.push('«' + nameOf(pl) + '» ' + dd_(pl.key) + ': частина ' + money0_(abs) + ' з ' + money0_(pk.plan) + ', лишилось ' + money0_(rest));
        return;
      }
      if (pk && pk.kind === 'two') {                                     // Г: один переказ на два плани
        const a = pk.rows[0], b2 = pk.rows[1], pa = round2_(pk.plans[0]), pb = round2_(abs - pa), na = nameOf(a), nb = nameOf(b2);
        planClaimed[a.row] = 1; planClaimed[b2.row] = 1; out.stats.plans += 2;
        out.shrinks = out.shrinks.filter(s => s.row !== a.row && s.row !== b2.row);
        [[a, pa, nb, bank], [b2, pb, na, [id + TWIN_ID, bank[1], 0, bank[3], bank[4], '']]].forEach(x => {
          const e = statusOf(x[0].c, it.hold);
          if (e === STATUS_FACT) out.stats.facts++;
          const log = base.concat(['план виконано разом з «' + x[2] + '»: ' + x[0].c + ' (' + x[0].d.slice(0, 40) + ')', '']);
          out.drafts.push({ key: key, b: x[1], c: x[0].c, d: x[0].d + ' · ' + BOTH_MARK + ' «' + x[2] + '» · ' + note, e: e, f: x[0].f || '', g: x[0].g || acc.who || '',
            bank: x[3], log: log, ts: ts });
          out.closes.push({ row: x[0].row, d: doneNote_(x[0].d, key, x[1]) + (handDone_(x[0]) ? ' · ' + HAND_MARK : '') });
          out.log.push(log);
        });
        out.planDone.push('«' + na + '» ' + dd_(a.key) + ' і «' + nb + '» ' + dd_(b2.key) + ' одним переказом ' + money0_(abs));
        return;
      }
      const opText = (amt < 0 ? 'переказ ' : 'надходження ') + money0_(abs) + ' ' + dd_(key) + (it.description ? ' «' + String(it.description).slice(0, 32) + '»' : '');
      if (pk && pk.kind === 'hint') {                                    // Е: схожий план, але не впевнено
        const pl = pk.rows[0];
        note += ' · 💡 схоже на план «' + nameOf(pl) + '» ' + dd_(pl.key) + ' (' + money0_(pk.plan) + '): оберіть категорію «' + pl.c + '», і план закриється';
        out.planMiss.push(opText + ': план не знайшов, схожий «' + nameOf(pl) + '» ' + dd_(pl.key) + ' (' + money0_(pk.plan) + ')');
      }
      if (pk && pk.kind === 'amb') {
        const x = pk.rows.map(r => '«' + nameOf(r) + '» (' + r.c + ')');
        note += ' · 💡 підходить до двох планів: ' + x.join(' і ') + ': оберіть категорію';
        out.planMiss.push(opText + ': підходить до двох планів ' + x.join(' і ') + ', оберіть категорію в чернетці');
      }
    }
    if (fromOwn && looseCat_(cat) && ownAsk_(desc, amt)) {                // кругла сума: може бути розстрочка на ту картку; ви вже двічі відповіли: так само
      const was = ownAskCat_(ctx.journal);
      ask = !was;
      cat = was || CAT_OWN_MOVE; why = was ? 'як ви відповідали раніше' : 'кругла сума зі своєї картки: ваші гроші чи позика?';
      if (ask) note += ' · ' + OWN_ASK_NOTE;
    }
    // 2б) версія 0.5.29 (B-52): отримувач записаний «Назвою в банку» правила «Регулярних», а плану для цієї операції немає (місяць уже закрито): категорія правила
    if (looseCat_(cat) && !it._fee && !fromOwn && ctx.regs && acc.kind !== K_FOP && !saveOf_(it.description) && !ownText_(desc)) {
      const rc = regPayeeCat_(ctx.regs, ctx.types, it.counterName, desc, amt);
      if (rc) { cat = rc.cat; why = 'отримувач з «' + REG_SHEET + '»: ' + rc.name; out.stats.byPayee = (out.stats.byPayee || 0) + 1; }
    }
    if (looseCat_(cat) && !it._fee) {                                     // 3) історія
      const h = histGuess_(hist, amt, it.description);
      if (h && h.cat) { cat = h.cat; why = 'за історією: ' + h.text; note += ' · за історією: ' + h.text; out.stats.learned++; }
      else if (h && !ownText_(desc) && payeeKey_(desc)) note += ' · зазвичай: ' + h.text;   // версія 0.5.29 (B-49): не для опису без отримувача («Переказ на картку»: там різні люди)
    }
    if (fromOwn && looseCat_(cat)) { cat = CAT_FROM_OWN; why = 'зі свого рахунку, якого немає в таблиці чи який не йде в «мої»: у «мої»'; }
    if (fromOwn && (ask || cat === CAT_FROM_OWN)) out.ownIn.push({ key: key, abs: abs, desc: desc.trim(), ask: ask });
    if (cat === CAT_TRANSFER) out.stats.transfers++;
    if (!cat) out.stats.uncategorized++;
    // версія 0.5.20: надходження з категорією витрат чи заощаджень (правило «усі», історія): мінусом у ній, як повернення, а не ще одна витрата
    const tp = (ctx.types || {})[cat], back = amt > 0 && !it._fee && !!tp && TYPES_IN.indexOf(tp) < 0 && cat !== CAT_OWN_MOVE && cat !== CAT_TRANSFER;
    if (back && !save) note += ' · ↩ мінусом: надходження в «' + cat + '»';         // зняття з банки: «🫙 накопичення назад» уже каже
    const e = ask ? STATUS_DRAFT : statusOf(cat, it.hold);
    if (e === STATUS_FACT) out.stats.facts++;
    const log = base.concat([(e === STATUS_FACT ? '✅ факт' : 'чернетка') + (cat ? ' → ' + cat + (back ? ', мінусом' : '') : ' (без категорії)') + (why ? ' (' + why + ')' : ''), '']);
    out.drafts.push({ key: key, b: back ? -abs : abs, c: cat, d: note, e: e, f: cz.hole, g: acc.who || '', bank: bank, log: log, ts: ts });
    out.log.push(log);
  });
  return out;
}

/**
 * Чиста функція (версія 0.5.29, B-52): категорія правила «Регулярних», чия «Назва в банку» це отримувач операції. Лише звичайні правила (не борги й не «усі
 * платежі категорії»), напрям операції як у типу категорії (надходження: дохід). Отримувач у кількох правилах різних категорій: null. → { cat, name } | null
 */
function regPayeeCat_(regs, types, who, desc, amt) {
  let hit = null, many = false;
  Object.keys(regs || {}).forEach(name => {
    const rg = regs[name];
    if (!rg || !rg.bank || rg.debt || rg.any || !rg.cat || (!payeeSame_(rg.bank, who) && !payeeSame_(rg.bank, desc))) return;
    if ((amt > 0) !== (TYPES_IN.indexOf((types || {})[rg.cat]) >= 0)) return;
    if (hit && hit.cat !== rg.cat) many = true;
    if (!hit) hit = { cat: rg.cat, name: name };
  });
  return many ? null : hit;
}

/**
 * Версія 0.5.29 (B-57): чернетки з банку «Видача готівки <магазин>», яким стара черга правил дала категорію магазину: тепер категорія правила про видачу
 * готівки. Лише чернетки: «✅ факт» ви могли поставити самі. → ['дд.мм опис сума: «було» → «стало»']
 */
function cashDraftsFix_(ss) {
  const j = ss.getSheetByName(JOURNAL), out = [];
  if (!j || !ss.getSheetByName(RULES_SHEET)) return out;
  const rules = readRules_(ss);
  readJournal_(ss).forEach(o => {
    if (o.blank || o.e !== STATUS_DRAFT || !o.bank || !o.bank[0] || !CASH_OUT_RE.test(String(o.bank[1] || '')) || !(Number(o.bank[2]) < 0)) return;
    const r = matchRule_(rules, { desc: String(o.bank[1]), comment: '', mcc: Number(o.bank[3] || 0) }, Number(o.bank[2]), false, 'main');
    if (!r || !r.category || r.category === o.c || !r.terms.some(t => CASH_TERM_RE.test(t))) return;
    j.getRange(o.row, colNum_(JC.cat)).setValue(r.category);
    out.push(dd_(o.key) + ' ' + String(o.bank[1]).slice(0, 32) + ' ' + money0_(Math.abs(Number(o.b) || 0)) + ': «' + (o.c || 'без категорії') + '» → «' + r.category + '»');
  });
  return out;
}

/**
 * Версія 0.5.29 (B-49): підказки імпорту в коментарях рядків, які ще без категорії, перевіряємо нинішніми правилами: «💡 схоже на план «X» …» лишається, лише
 * якщо імпорт і зараз дав би її саме про цей план; «зазвичай: …» зникає в рядків з описом без отримувача. → { plan, usual } (скільки прибрано)
 */
function importHintsRecheck_(ss) {
  const j = ss.getSheetByName(JOURNAL), out = { plan: 0, usual: 0 };
  if (!j) return out;
  const rows = readJournal_(ss), types = catTypes_(ss);
  let regs = null;
  try { regs = regsForBank_(ss); } catch (e) { regs = null; }
  rows.forEach(o => {
    if (o.blank || !o.bank || !o.bank[0] || isPlan_(o.e) || isDone_(o.e) || !looseCat_(o.c) || !Number(o.bank[2])) return;
    const d = String(o.d);
    if (d.indexOf('💡 схоже на план «') < 0 && d.indexOf('зазвичай: ') < 0) return;
    const desc = String(o.bank[1] || ''), amt = Number(o.bank[2]);
    let keepPlan = '';
    if (d.indexOf('💡 схоже на план «') >= 0) {
      const com = (d.match(/ · «([^»]*)»/) || [])[1] || '';
      const pk = pickPlan_(rows, {}, { amt: amt, key: o.key, cat: '', own: false, desc: desc, who: regRowPayee_(o), comment: com, only: null,
        transfer: isTransfer_({ mcc: o.bank[3], description: desc }) || FIN_MCC.indexOf(Number(o.bank[3])) >= 0, named: !!payeeKey_(desc), save: !!saveOf_(desc), uses: null }, regs, types, {});
      if (pk && pk.kind === 'hint') keepPlan = planRuleOf_(pk.rows[0].d) || '';
    }
    const parts = d.split(' · ').filter(x => {
      if (x.indexOf('💡 схоже на план «') === 0) { const ok = !!keepPlan && x.indexOf('💡 схоже на план «' + keepPlan + '»') === 0; if (!ok) out.plan++; return ok; }
      if (x.indexOf('зазвичай: ') === 0 && !payeeKey_(desc)) { out.usual++; return false; }
      return true;
    });
    const nd = parts.join(' · ');
    if (nd !== d) j.getRange(o.row, colNum_(JC.note)).setValue(nd);
  });
  return out;
}

/** Пише план: чернетки у вільні рядки після останнього заповненого; номер банку й рахунок вашим рядкам; уточнення. */
function writeDrafts_(sh, journal, plan, tz, acc) {
  const name = acc && acc.name || '';
  let lastUsed = -1;
  journal.forEach((r, i) => { if (!r.blank || r.bank.some(x => x !== '' && x !== null) || (r.ord !== '' && r.ord !== null) || r.acct) lastUsed = i; });
  const room = (J_LAST - J_FIRST + 1) - (lastUsed + 1), fit = plan.drafts.slice(0, Math.max(0, room)), y = colNum_(JC.bankId), af = colNum_(JC.acct);
  if (fit.length) {
    const r0 = J_FIRST + lastUsed + 1;
    sh.getRange(r0, 1, fit.length, J_INPUT_N).setValues(fit.map(d => [Utilities.parseDate(d.key, tz, 'yyyy-MM-dd'), d.b, d.c, d.d, d.e || STATUS_DRAFT, d.f, d.g || '', '']));
    sh.getRange(r0, y, fit.length, J_MOVE_N).setValues(fit.map(d => d.bank.concat([d.ts || Date.now(), name])));
    fit.forEach((d, i) => { d.log[9] = r0 + i; });
  }
  plan.drafts.slice(fit.length).forEach(d => { d.log[0] = 'немає місця:' + d.log[0]; d.log[8] = '⚠️ не вмістилось у журнал (немає вільних рядків)'; });
  plan.marks.forEach(mk => {
    sh.getRange(mk.row, y, 1, BANK_N).setValues([mk.bank]);
    if (name) sh.getRange(mk.row, af).setValue(name);
    if (mk.key) sh.getRange(mk.row, 1).setValue(Utilities.parseDate(mk.key, tz, 'yyyy-MM-dd'));     // ваш «✅ факт» плану: дата й сума з банку
    if (mk.b !== null && mk.b !== undefined) sh.getRange(mk.row, 2).setValue(mk.b);
  });
  (plan.takes || []).forEach(tk => {                                     // план → чернетка з банку (категорія, «Хто», «чорна діра» лишаються)
    sh.getRange(tk.row, 1, 1, 2).setValues([[Utilities.parseDate(tk.key, tz, 'yyyy-MM-dd'), tk.b]]);
    sh.getRange(tk.row, 4, 1, 2).setValues([[tk.d, tk.e || STATUS_DRAFT]]);
    sh.getRange(tk.row, y, 1, J_MOVE_N).setValues([tk.bank.concat([tk.ts || Date.now(), name])]);
  });
  (plan.recats || []).forEach(rc => { if (rc.c) sh.getRange(rc.row, 3).setValue(rc.c); if (rc.e) sh.getRange(rc.row, 5).setValue(rc.e); if (rc.d) sh.getRange(rc.row, 4).setValue(rc.d); });
  (plan.shrinks || []).forEach(s => { sh.getRange(s.row, 2).setValue(s.b); });         // частина плану сплачена: план на залишок
  (plan.closes || []).forEach(c => {                                    // план виконано (версія 39): лишається сірим, ні в що не рахується
    sh.getRange(c.row, 4, 1, 2).setValues([[c.d, STATUS_DONE]]);
    sh.getRange(c.row, colNum_(JC.bankDesc)).setValue('');                // підказка «схоже, вже сплачено» більше не потрібна
  });
  plan.updates.forEach(u => {
    if (u.b !== null) sh.getRange(u.row, 2).setValue(u.b);
    if (u.key) sh.getRange(u.row, 1).setValue(Utilities.parseDate(u.key, tz, 'yyyy-MM-dd'));
    if (u.d !== null && u.d !== undefined) sh.getRange(u.row, 4).setValue(u.d);
    if (u.e) sh.getRange(u.row, 5).setValue(u.e);
    if (u.bank) sh.getRange(u.row, y, 1, BANK_N).setValues([u.bank]);   // давня «⏳» (0.5.29): дані банку ті самі
  });
  return { written: fit.length, lost: plan.drafts.length - fit.length, taken: (plan.takes || []).length };
}

/**
 * Чиста функція (версія 1.0.1): знак суми, коли категорію операції з банку обрали ви (у «Журналі» чи в «П'яти хвилинах»). Надходження з категорією витрат, боргів чи накопичень:
 * мінусом у ній, як в імпорті (B-30), бо це гроші назад, а не ще одна витрата. Передумали й обрали категорію надходжень: знову плюсом. o: { b (сума рядка), d (коментар),
 * amt (сума банку зі знаком), kind (вид рахунку) } → { b, d } або null: міняти нічого
 */
function inflowSign_(o, cat, types) {
  const b = Number(o.b), tp = (types || {})[cat];
  if (!(Number(o.amt) > 0) || !b || o.kind === K_FOP || !tp || looseCat_(cat) || cat === CAT_OWN_MOVE) return null;
  const back = TYPES_IN.indexOf(tp) < 0, d = String(o.d || '').replace(/ · ↩ мінусом: надходження в «[^»]*»/, '');
  return back && b > 0 ? { b: -b, d: d + ' · ↩ мінусом: надходження в «' + cat + '»' } : !back && b < 0 ? { b: -b, d: d } : null;
}

/**
 * Чернетки з банку без категорії (порожня чи «↔ уточніть»), для яких тепер є правило (ви додали нове чи шаблон додав стартове):
 * категорія з правила, і «✅ факт», якщо «одразу факт» увімкнено й операція не «в обробці». Платіж частинами: «Кредит / розстрочка».
 * Версія 0.5.21: своя банка чи депозит без правила: накопичення, як в імпорті (saveOwn_); надходження з категорією витрат чи накопичень
 * мінусом у ній, як в імпорті (B-30). Ваші рядки (без номера банку) і повернення без категорії не чіпає. Спершу слова, потім MCC. → скільки
 */
function draftsRecat_(ss) { return draftsRecatDo_(ss, false).n; }

/** Те саме з подробицями; onlySave (крок 47): лише банки й депозит. → { n, saves, ins, outs, minus } */
function draftsRecatDo_(ss, onlySave) {
  const j = ss.getSheetByName(JOURNAL), out = { n: 0, saves: 0, ins: 0, outs: 0, minus: 0 };
  if (!j || !ss.getSheetByName(RULES_SHEET)) return out;
  const rules = readRules_(ss), auto = autoFact_(ss), types = catTypes_(ss), rows = readJournal_(ss);
  const own = jarsOwn_(jarsSaved_(), rows.map(o => (o.bank && o.bank[0] ? o.bank[1] : ''))), svCat = saveCat_(types);
  let accs = null, regs;                                                 // regs: «Регулярні» читаємо, лише коли правила «Правил» категорії не дали
  const outside = o => ownText_(o.bank[1]) && ownOutside_(o.bank[1], (accs || (accs = accList_(ss))).filter(a => a.name !== o.acct));   // версія 0.5.26: картки немає в таблиці
  rows.forEach(o => {
    if (o.blank || o.e !== STATUS_DRAFT || !(o.c === '' || o.c === CAT_TRANSFER) || !o.bank || !o.bank[0]) return;
    if (String(o.d).indexOf(REFUND_NOTE) === 0) return;
    const amt = Number(o.bank[2]), desc = String(o.bank[1] || '');
    if (!amt) return;
    let cat = '', save = null;
    if (!onlySave) {
      cat = amt < 0 && !partsRuleOff_(rules, desc) && partsOf_(desc, o.bank[3]) ? CAT_PARTS : '';
      if (!cat) { const r = matchRule_(rules, { desc: desc, comment: '', mcc: Number(o.bank[3] || 0) }, amt, false, o.kind === K_FOP && amt > 0 ? 'main' : ''); if (r) cat = r.category; }
    }
    if (!cat && o.kind !== K_FOP && svCat && (save = saveOwn_(desc, amt, own))) cat = save.dir === 'in' ? svCat : saveBackCat_(rows.filter(r => r.row !== o.row), save, types, o.key, amt);
    // версія 0.5.29 (B-52): отримувач записаний «Назвою в банку» правила «Регулярних»: категорія правила
    if ((!cat || looseCat_(cat)) && !onlySave && o.kind !== K_FOP && !ownText_(desc) && !saveOf_(desc)) {
      if (regs === undefined) { try { regs = regsForBank_(ss); } catch (e) { regs = null; } }
      const rc = regs ? regPayeeCat_(regs, types, regRowPayee_(o), desc, amt) : null;
      if (rc) cat = rc.cat;
    }
    if (!cat || looseCat_(cat) || (cat === CAT_OWN_MOVE && outside(o))) return;
    const tp = types[cat], back = amt > 0 && !!tp && TYPES_IN.indexOf(tp) < 0 && cat !== CAT_OWN_MOVE;
    j.getRange(o.row, colNum_(JC.cat)).setValue(cat);
    if (back && Number(o.b) > 0) j.getRange(o.row, colNum_(JC.sum)).setValue(-Number(o.b));
    if (save || back) j.getRange(o.row, colNum_(JC.note)).setValue(o.d + ' · ' + (save ? SAVE_MARK + (save.dir === 'in' ? '' : ' назад') : '↩ мінусом: надходження в «' + cat + '»'));
    if (auto && String(o.d).indexOf('⏳') < 0) { j.getRange(o.row, colNum_(JC.status)).setValue(STATUS_FACT); o.e = STATUS_FACT; }
    o.c = cat;                                                         // зняття далі в цьому ж проході бачить категорію поповнення
    out.n++;
    if (save) { out.saves++; if (save.dir === 'in') out.ins++; else out.outs++; }
    if (back) out.minus++;
  });
  return out;
}

/** Підтвердити всі чернетки, де вже є категорія (крім червоних переказів). */
function confirmDrafts() {
  if (!menuOk_('✅ Чернетки')) return;
  const ui = SpreadsheetApp.getUi(), sh = SpreadsheetApp.getActive().getSheetByName(JOURNAL);
  const recat = draftsRecat_(SpreadsheetApp.getActive());                      // спершу правила для чернеток без категорії
  if (recat) SpreadsheetApp.getActive().toast('За правилами отримали категорію: ' + recat, '✅ Чернетки', 5);
  const ce = sh.getRange(J_FIRST, 3, J_LAST - J_FIRST + 1, 3).getValues();
  const rows = [];
  ce.forEach((v, i) => { if (v[2] === STATUS_DRAFT && v[0] !== '' && v[0] !== CAT_TRANSFER) rows.push(J_FIRST + i); });
  const red = ce.filter(v => v[0] === CAT_TRANSFER).length;
  if (!rows.length) { show_('✅ Чернетки', ['Немає чернеток з категорією.' + (red ? ' Червоних переказів: ' + red + '.' : '')]); return; }
  const ok = ui.alert('✅ Підтвердити чернетки', 'Поставити «✅ факт» у ' + rows.length + ' чернетках з категорією?' +
    (red ? '\nЧервоні перекази (' + red + ') не чіпаються.' : ''), ui.ButtonSet.YES_NO);
  if (ok !== ui.Button.YES) return;
  rows.forEach(r => sh.getRange(r, 5).setValue(STATUS_FACT));
}

/* ---------- аркуш «Банк» ---------- */

function buildBankLog_(ss) {
  const sh = sheetOf_(ss, BANK_SHEET);
  sh.getRange(1, 1).setValue('🏦 Банк: що прийшло з банку').setFontWeight('bold').setFontSize(14);
  sh.getRange(2, 1, 2, 6).setValues([['Останній імпорт', '', 'Результат', '', 'Рахунки', ''], ['Telegram', '', '', '', '', '']]);
  sh.getRange('B2').setNumberFormat('dd.mm.yyyy hh:mm');
  sh.getRange(4, 1, 1, BANK_LOG_N).setValues([['Коли', 'Номер операції', 'Дата', 'Сума', 'Опис', 'MCC', 'Коментар', 'Комісія', 'В обробці', 'Що зроблено',
    'Рядок журналу', 'Рахунок']]).setFontWeight('bold');
  sh.getRange('A' + BANK_LOG_FIRST + ':A' + sh.getMaxRows()).setNumberFormat('dd.mm.yyyy hh:mm');
  sh.getRange('B' + BANK_LOG_FIRST + ':B' + sh.getMaxRows()).setNumberFormat('@');
  sh.setFrozenRows(4);
  return sh;
}
