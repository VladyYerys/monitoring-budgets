/** 32_Reports.gs: Бюджети категорій, тижневий звіт (понеділок), закриття місяця й підсумок місяця (1-го числа). */

/*
 * Обидва звіти йдуть у Telegram одразу після ранкового, кожен окремо (режим «Картинка»: лише графіками, «Тиша»: не йдуть):
 * тижневий у понеділок (за минулий пн…нд), місячний 1-го числа (за минулий місяць). Не вийшло: наступного ранку.
 * Закриття місяця: 1-го числа після 05:00 скрипт записує минулий місяць в «Історію місяців» значеннями
 * (пізні правки в журналі історію вже не змінюють). Перезаписати свідомо: меню «🧰 Ще → 📚 Записати місяць в «Історію»…».
 * Бюджети: категорії типу «Витрати» з планом на місяць у «Довіднику» (колонка F).
 */

const MONTH_CLOSE_HOUR = 5;

/* ---------- бюджети ---------- */

/** Плани категорій з «Довідника»: { категорія: { plan, who } } (лише тип «Витрати», план > 0; who: порожньо = спільний бюджет). */
function categoryPlans_(ss) {
  const d = ss.getSheetByName(DICT_SHEET), out = {};
  if (!d) return out;
  d.getRange(D_FIRST, 1, D_LAST - D_FIRST + 1, 7).getValues().forEach(r => {
    if (String(r[0]).trim() && String(r[1]) === T_SPEND && Number(r[5]) > 0) out[String(r[0]).trim()] = { plan: Number(r[5]), who: String(r[6] || '').trim() };
  });
  return out;
}

/**
 * Чиста функція (версія 0.5.21): норма бюджету до кінця цього тижня (неділя, не далі кінця місяця), як тижневі плани бюджету:
 * закупівля на тиждень на початку тижня ще не «швидше норми». Та сама межа в шапці журналу (HDR_WEEK_END). → { to: 'рррр-мм-дд', norm }
 */
function budNorm_(budget, today) {
  const last = lastDayOf_(today.slice(0, 7)), sun = addDays_(today, (7 - dowOf_(today)) % 7), to = sun < last ? sun : last;
  return { to: to, norm: budget * Number(to.slice(8)) / Number(last.slice(8)) };
}

/**
 * Бюджети місяця: витрачено (факти + чернетки з банку) проти плану категорії і норма до кінця тижня (budNorm_).
 * rows: readJournal_; cats: лише ці категорії (null: усі). → [{ over, fast, text, cat, owner, budget, spent, draft, norm, normTo }]
 * Модуль «💰 Бюджети категорій» вимкнено: порожньо (без тривог). force: рахувати все одно (знімок для радника).
 */
function budgetLines_(ss, rows, cats, force) {
  if (!force && !modOn_('budgets')) return [];
  const plans = categoryPlans_(ss), today = todayKey_(ss), ym = today.slice(0, 7), out = [];
  Object.keys(plans).filter(c => !cats || cats.indexOf(c) >= 0).forEach(c => {
    let fact = 0, draft = 0;
    const owner = plans[c].who;
    (rows || []).forEach(o => {
      if (o.c !== c || String(o.key).slice(0, 7) !== ym || o.kind === K_FOP || (owner && o.g !== owner)) return;
      if (o.e === STATUS_DRAFT) draft += Math.max(0, -Number(o.bank[2]) || Number(o.b) || 0);
      else if (Number(o.m) === 0 && !isPlan_(o.e)) fact += Number(o.o) || Number(o.b) || 0;
    });
    const budget = plans[c].plan, spent = round2_(fact + draft), nw = budNorm_(budget, today), norm = nw.norm;
    const over = spent > budget + 0.005, fast = spent > norm * 1.1;
    out.push({ cat: c, owner: owner, budget: budget, spent: spent, draft: round2_(draft), norm: round2_(norm), normTo: nw.to, over: over, fast: fast,
      text: '💰 ' + esc_(c) + (owner ? ' (' + esc_(owner) + ')' : '') + ': ' + (over ? '<b>перевищено на ' + money0_(spent - budget) + '</b>' : 'лишилось <b>' + money0_(budget - spent) + '</b>') +
      ' з ' + money0_(budget) + ' (витрачено ' + money0_(spent) + (draft ? ', з них у чернетках ' + money0_(draft) : '') + ') · норма до ' + dd_(nw.to) + ': ' + money0_(norm) +
      (fast ? ' <b>▲</b>' : ' ✓') });
  });
  return out;
}

/* ---------- з журналу ---------- */

function addTo_(o, k, v) { o[k] = (o[k] || 0) + v; }
function topOf_(o, n) { return Object.keys(o).map(k => [k, o[k]]).filter(x => Math.abs(x[1]) > 0.005).sort((a, b) => b[1] - a[1]).slice(0, n || 5); }
function pairsText_(pairs) { return pairs.map(x => esc_(x[0]) + ' ' + money0_(x[1])).join('; '); }

/**
 * Факти журналу за from…to: витрати (тип «Витрати») і за категоріями, непомітні, з ліміту й чому, чернетки-витрати окремо
 * (з версії 0.5.21 і червоні «↔ уточніть»: гроші вже пішли, хоч ще не розібрано).
 */
function factStats_(rows, from, to) {
  const s = { spent: 0, cats: {}, holes: {}, holeSum: 0, limit: 0, reasons: {}, drafts: 0, draftSum: 0 };
  rows.forEach(o => {
    if (o.key < from || o.key > to || o.kind === K_FOP) return;
    if (o.e === STATUS_DRAFT) {
      if (Number(o.bank[2]) < 0 && (o.i === T_SPEND || o.i === '' || o.c === CAT_TRANSFER)) { s.drafts++; s.draftSum -= Number(o.bank[2]); }
      return;
    }
    if (Number(o.m) !== 0 || isPlan_(o.e)) return;
    const v = Number(o.o) || 0;
    if (o.i === T_SPEND) { s.spent += v; addTo_(s.cats, o.c || 'без категорії', v); }
    if (o.p) { s.holeSum += v; addTo_(s.holes, o.p, v); }
    if (Math.abs(Number(o.w)) > 0.005) { s.limit += Number(o.w); addTo_(s.reasons, o.x || o.h || 'без причини', Number(o.w)); }   // версія 0.5.26: повернення мінусом
  });
  return s;
}

/** Тиждень: key: понеділок поточного тижня; from…to: минулий пн…нд; prevFrom…prevTo: позаминулий. */
function weekOf_(today) {
  const mon = addDays_(today, -((dowOf_(today) + 6) % 7));
  return { key: mon, from: addDays_(mon, -7), to: addDays_(mon, -1), prevFrom: addDays_(mon, -14), prevTo: addDays_(mon, -8) };
}

function weeklyText_(ss, today) {
  const w = weekOf_(today), rows = readJournal_(ss).filter(o => !o.blank && o.key);
  const s = factStats_(rows, w.from, w.to), p = factStats_(rows, w.prevFrom, w.prevTo);
  const diff = s.spent - p.spent;
  const lines = ['📊 <b>Тиждень ' + dd_(w.from) + '–' + dd_(w.to) + '</b>',
    'Витрачено: <b>' + money0_(s.spent) + '</b>' + (p.spent ? ' (тиждень до того ' + money0_(p.spent) + ', ' + (diff >= 0 ? '+' : '−') + money0_(Math.abs(diff)) + ')' : '')];
  // версія 0.5.21: повернення (мінус у категорії) не в топі витрат, а окремим рядком; у «Витрачено» вони вже віднято
  const top = topOf_(s.cats, 5).filter(x => x[1] > 0.005), back = Object.keys(s.cats).filter(k => s.cats[k] < -0.005).map(k => [k, -s.cats[k]]).sort((a, b) => b[1] - a[1]);
  if (top.length) lines.push('Найбільше: ' + pairsText_(top));
  if (back.length) lines.push('↩ Повернення: ' + pairsText_(back.slice(0, 3)) + (back.length > 3 ? '; … ще ' + (back.length - 3) : '') + ' (уже віднято)');
  if (s.holeSum > 0.005) lines.push('🕳 Непомітні: ' + money0_(s.holeSum) + ' (' + pairsText_(topOf_(s.holes, 4)) + ')');
  if (s.limit > 0.005 && modOn_('credit')) lines.push('💳 З ліміту: ' + money0_(s.limit) + ' (' + pairsText_(topOf_(s.reasons, 4)) + ')');
  if (s.drafts) lines.push('🏦 Ще в чернетках: ' + s.drafts + ' на ' + money0_(s.draftSum) + ' (не враховано вище)');
  return lines.join('\n');
}

/* ---------- місяць ---------- */

/** Рядок «Історії місяців» за ym як { колонка: значення } або null. */
function historyRow_(ss, ym) {
  const sh = ss.getSheetByName(HISTORY_SHEET);
  if (!sh || sh.getLastRow() < H_FIRST) return null;
  const v = sh.getRange(H_FIRST, 1, sh.getLastRow() - H_FIRST + 1, H_COLS.length).getValues();
  const row = v.find(r => String(r[0]) === ym || (Object.prototype.toString.call(r[0]) === '[object Date]' && dateKey_(r[0], ss.getSpreadsheetTimeZone()).slice(0, 7) === ym));
  if (!row) return null;
  const o = {};
  H_COLS.forEach((h, i) => { o[h] = row[i]; });
  return o;
}

function monthText_(ss, ym) {
  const h = historyRow_(ss, ym), p = historyRow_(ss, prevYm_(ym));
  if (!h) return '📅 <b>' + ymName_(ym) + '</b>: в «Історії місяців» ще немає рядка.';
  const n = k => Number(h[k]) || 0, cmp = k => (p && p[k] !== '' && p[k] !== null ? ' (місяць до того ' + money0_(p[k]) + ')' : ''), credit = modOn_('credit');
  const paid = n('Погашено за бюджетний місяць (відкладено + невитрачене)');
  const lines = ['📅 <b>Підсумок: ' + ymName_(ym) + '</b>',
    'Витрати: <b>' + money0_(n(T_SPEND)) + '</b>' + cmp(T_SPEND) + ' · усі списання ' + money0_(n('Усі списання')),
    'Надходження: ' + money0_(n('Всього надходжень')) + ' · мої ' + money0_(n('Мої надходження')),
    '💚 З моїх ' + money0_(n('Витрачено з моїх')) + (credit ? ' · 💳 з ліміту ' + money0_(n('Витрачено з ліміту')) : ''),
    credit ? (paid < -0.5 ? '🎯 Борг за бюджетний місяць зріс на ' + money0_(-paid) : '🎯 Погашено за бюджетний місяць: ' + money0_(paid)) +   // версія 0.5.21: не «погашено −…»
      (h['Борг за лімітом на кінець місяця'] !== '' ? ' · борг на кінець ' + money0_(n('Борг за лімітом на кінець місяця')) : '') : ''];
  if (h['Топ-5 категорій']) lines.push('Найбільше: ' + esc_(h['Топ-5 категорій']));
  if (n('Непомітні разом')) lines.push('🕳 Непомітні: ' + money0_(n('Непомітні разом')) + (h['Непомітні: з чого'] ? ' (' + esc_(h['Непомітні: з чого']) + ')' : ''));
  if (credit && h['З ліміту: причини']) lines.push('Чому з ліміту: ' + esc_(h['З ліміту: причини']));
  const fix = jsonProp_(PropertiesService.getDocumentProperties(), 'mh_fix');
  if (fix && fix.ym === ym) lines.push('↻ ' + tgpCap1_(ymName_(fix.of)) + ' уточнено за журналом: ' + esc_(fix.what.join(', ')) + '.');   // версія 1.0.1 (B-55)
  const out = lines.filter(x => x !== ''), sup = supportLine_(ss, ym);
  if (sup) out.push('', sup);
  return out.join('\n');
}

/**
 * «❤️ Підтримати автора» у підсумку місяця: не частіше разу на квартал (1-й місяць кварталу), якщо не вимкнено
 * на «Налаштуваннях» (B24). Жодних функцій «за донат».
 */
function supportLine_(ss, ym) {
  const set = ss.getSheetByName(SETTINGS_SHEET);
  if (set && String(set.getRange(SET.support).getValue()).trim() === 'ні') return '';
  const dp = PropertiesService.getDocumentProperties(), q = ym.slice(0, 4) + '-Q' + Math.ceil(Number(ym.slice(5, 7)) / 3);
  if (dp.getProperty('sup_q') === q) return '';
  dp.setProperty('sup_q', q);
  return '❤️ Шаблон безкоштовний. Корисний? Підтримати автора: ' + SUPPORT_URL + ' (вимкнути цей рядок: «' + SETTINGS_SHEET + '», B24 «ні»)';
}

/** Старт обліку з «Налаштувань» як 'yyyy-MM-dd' ('' якщо не задано). */
function startKey_(ss) {
  const s = ss.getSheetByName(SETTINGS_SHEET);
  return s ? dateKey_(s.getRange(SET.start).getValue(), ss.getSpreadsheetTimeZone()) : '';
}

/** 1-го числа після 05:00 (і далі, якщо пропустили): минулий місяць в «Історію місяців». Місяці до старту обліку не пишуться. */
function monthCloseIfDue_(ss) {
  const tz = ss.getSpreadsheetTimeZone(), dp = PropertiesService.getDocumentProperties(), today = todayKey_(ss), ym = prevYm_(today.slice(0, 7));
  if (dp.getProperty('mh_last') === ym || !ss.getSheetByName(HISTORY_SHEET)) return null;
  if (ym < startKey_(ss).slice(0, 7)) { dp.setProperty('mh_last', ym); return null; }
  if (today.slice(8) === '01' && Number(Utilities.formatDate(new Date(), tz, 'HH')) < MONTH_CLOSE_HOUR) return null;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return null;
  try {
    const r = historyWrite_(ss, ym);
    dp.setProperty('mh_last', ym);
    dp.deleteProperty('mh_fix');
    try { const f = historyRefresh_(ss, prevYm_(ym)); if (f) dp.setProperty('mh_fix', JSON.stringify({ ym: ym, of: f.ym, what: f.what })); } catch (e) { /* попередній місяць: як записано */ }   // версія 1.0.1 (B-55)
    return r;
  } finally { lock.releaseLock(); }
}

/** Після ранкового підсумку: тиждень (понеділок) і місяць (1-го), кожен окремим повідомленням; не вийшло: наступного ранку. */
function extraReports_(ss) {
  const dp = PropertiesService.getDocumentProperties(), today = todayKey_(ss), w = weekOf_(today), ym = prevYm_(today.slice(0, 7));
  const out = [], start = startKey_(ss), mode = ntSet_(ss).mode, pic = mode === NT_MODE.pic;   // версія 0.6.0: «Картинка»: лише графіки; «Тиша»: нічого
  if (dp.getProperty('rep_week') !== w.key) {
    if (w.to >= start) {                                                               // тиждень до старту обліку: без звіту
      const ops = readJournal_(ss).filter(o => !o.blank && o.key >= w.from && o.key <= w.to && !isPlan_(o.e) && !isDone_(o.e) && Number(o.m) !== 1).length;
      const why = pic && !ops ? 'за тиждень операцій не було' : pic ? '' : ntSkip_(ss, 'week', { weekOps: ops });   // «🔔 Сповіщення»
      if (why) ntMark_(ss, 'week', '⏭ ' + why);
      else if (pic) { if (picsSent_(ss, 'week', {})) out.push('тиждень'); }
      else { tgSend_(weeklyText_(ss, today)); ntMark_(ss, 'week', '✅ надіслано'); tgPics_(ss, 'week', { mark: '✅ надіслано' }); out.push('тиждень'); }
    }
    dp.setProperty('rep_week', w.key);
  }
  if (dp.getProperty('rep_month') !== ym && ym < start.slice(0, 7)) dp.setProperty('rep_month', ym);
  if (dp.getProperty('rep_month') !== ym) {
    try { monthCloseIfDue_(ss); } catch (e) { /* звіт напише, що рядка ще немає */ }
    if (pic) { if (picsSent_(ss, 'month', { ym: ym })) out.push('місяць'); }
    else if (mode === NT_MODE.quiet) ntMark_(ss, 'month', '⏭ режим «' + mode + '»');
    else if (ntOn_('month', ss)) { tgSend_(monthText_(ss, ym)); ntMark_(ss, 'month', '✅ надіслано'); tgPics_(ss, 'month', { mark: '✅ надіслано', ym: ym }); out.push('місяць'); }
    else ntMark_(ss, 'month', '⏭ вимкнено');
    try {                                                                              // версія 39: «📏 План і факт» за минулий місяць
      const pf = mode === NT_MODE.all && ntOn_('planfact', ss) ? planFactText_(ss, ym) : null;
      if (pf === null) ntMark_(ss, 'planfact', '⏭ ' + (mode === NT_MODE.all ? 'вимкнено' : 'режим «' + mode + '»'));
      else if (!pf) ntMark_(ss, 'planfact', '⏭ виконаних регулярних планів не було');
      else { tgSend_(pf); ntMark_(ss, 'planfact', '✅ надіслано'); tgPics_(ss, 'planfact', { mark: '✅ надіслано', ym: ym }); out.push('план і факт'); }
    } catch (e) { /* без цього звіту */ }
    dp.setProperty('rep_month', ym);
  }
  return out;
}

/** Режим «Картинка»: графіки звіту без тексту й позначка на «🔔 Сповіщеннях». → чи щось надіслано */
function picsSent_(ss, id, opt) {
  const p = picsOnly_(ss, id, opt), ok = !!(p.n || p.text);
  ntMark_(ss, id, ok ? (p.n ? '✅ графіків: ' + p.n : '✅ рядок (графік не вийшов)') : '⏭ ' + (p.err || TGP_NO_DATA));
  return ok;
}

/* ---------- меню ---------- */

function weeklyNow() {
  if (!menuOk_('📊 Тиждень')) return;
  const ss = SpreadsheetApp.getActive();
  try {
    tgSend_(weeklyText_(ss, todayKey_(ss)));
    const p = tgPics_(ss, 'week');
    show_('📊 Тиждень', ['Надіслано ✓.' + (p.n ? ' Графіків картинкою: ' + p.n + '.' : '')]);
  } catch (e) { show_('📊 Тиждень', ['⚠️ ' + esc_(e.message)]); }
}

function monthNow() {
  if (!menuOk_('📅 Підсумок місяця')) return;
  const ss = SpreadsheetApp.getActive(), ui = SpreadsheetApp.getUi(), prev = prevYm_(todayKey_(ss).slice(0, 7));
  const a = ui.prompt('📅 Підсумок місяця', 'Який місяць (рррр-мм)? Порожньо: ' + prev + '. Місяць спершу перезапишеться в «Історії місяців».', ui.ButtonSet.OK_CANCEL);
  if (a.getSelectedButton() !== ui.Button.OK) return;
  const ym = String(a.getResponseText() || '').trim() || prev;
  if (!/^\d{4}-\d{2}$/.test(ym)) { show_('📅 Підсумок місяця', ['⚠️ Потрібно рррр-мм, наприклад ' + prev + '.']); return; }
  try {
    historyWrite_(ss, ym); tgSend_(monthText_(ss, ym));
    const p = tgPics_(ss, 'month', { ym: ym });                       // графіки цього місяця (для давнішого місяця без запасних «зараз»)
    show_('📅 Підсумок місяця', ['Записано в «Історію місяців» і надіслано ✓.' + (p.n ? ' Графіків картинкою: ' + p.n + '.' : '')]);
  } catch (e) { show_('📅 Підсумок місяця', ['⚠️ ' + esc_(e.message)]); }
}

/* ---------- «📏 План і факт» (версія 39) ---------- */

/*
 * Кожен виконаний регулярний план («☑ план виконано» в журналі: дата й сума плану, у коментарі «✓ факт дд.мм.рррр · сума») проти факту.
 * Різниця: факт мінус план (плюс: заплатили більше чи надійшло більше). Дні: мінус раніше за план, плюс пізніше. Прострочено: план «Регулярних»
 * з датою понад 5 днів тому, а факту немає. Аркуш оновлює синхронізація «Регулярних» (раз на день і після змін), Telegram: 1-го числа.
 */
const PF_MONTHS = 6, PF_RECENT = 3, PF_FIRST = 5, PF_W = 10;

/** Чиста функція: виконані плани з журналу. types: { категорія: тип }. → [{ name, cat, planKey, plan, factKey, fact, inc, days }] */
function pfItems_(rows, types) {
  const out = [];
  rows.forEach(o => {
    if (!isDone_(o.e) || String(o.d).indexOf(REG_TAG) !== 0 || !o.key) return;
    const p = doneParse_(o.d);
    if (!p) return;
    out.push({ name: planRuleOf_(p.key) || o.c, cat: o.c, planKey: o.key, plan: Number(o.b) || 0, factKey: p.date, fact: p.fact,
      inc: (types || {})[o.c] === T_IN, days: dayDiff_(p.date, o.key) });
  });
  return out;
}

/** Чиста функція: підсумок списку виконаних планів. */
function pfAgg_(list) {
  const plan = round2_(list.reduce((s, x) => s + x.plan, 0)), fact = round2_(list.reduce((s, x) => s + x.fact, 0)), n = list.length;
  return { n: n, plan: plan, fact: fact, diff: round2_(fact - plan), pct: plan ? (fact - plan) / plan : 0,
    days: n ? Math.round(list.reduce((s, x) => s + x.days, 0) / n) : 0, early: list.filter(x => x.days < -PLAN_DAYS).length, late: list.filter(x => x.days > PLAN_DAYS).length };
}

/** Чиста функція: порада правилу за останні місяці: сума й день, які частіше збігаються з фактом. */
function pfAdvice_(list) {
  if (list.length < 2) return '';
  const a = pfAgg_(list), out = [], avgFact = a.fact / a.n, avgPlan = a.plan / a.n;
  if (Math.abs(a.pct) >= 0.05) out.push('сума ≈ ' + money0_(Math.round(avgFact / 10) * 10) + ' (зараз ' + money0_(avgPlan) + ')');
  if (Math.abs(a.days) >= PLAN_DAYS) {
    const ds = list.map(x => Number(x.factKey.slice(8, 10))).sort((x, y) => x - y), med = ds[Math.floor(ds.length / 2)];
    out.push('день ≈ ' + med + ' (зараз ' + Number(list[list.length - 1].planKey.slice(8, 10)) + ')');
  }
  return out.length ? out.join('; ') : '✓ точно';
}

/**
 * Чиста функція: таблиці «📏 План і факт». months: останні PF_MONTHS місяців (за датою плану, новіші зверху); cats і rules: останні PF_RECENT місяців
 * (найбільша розбіжність угорі); missed: прострочені плани. live (версія 1.0.1, B-56): { назва: true } увімкнених і не закритих рядків «Регулярних»: порада лише їм
 * (null: усім). → { months, cats, rules, total, missed }
 */
function pfStats_(rows, today, types, live) {
  const items = pfItems_(rows, types), ym0 = today.slice(0, 7), months = [];
  const missed = rows.filter(o => isPlan_(o.e) && String(o.d).indexOf(REG_TAG) === 0 && o.key && o.key < addDays_(today, -REG_CLOSE_DAYS));
  let ym = ym0;
  for (let i = 0; i < PF_MONTHS; i++, ym = prevYm_(ym)) {
    const m = items.filter(x => x.planKey.slice(0, 7) === ym), miss = missed.filter(o => o.key.slice(0, 7) === ym);
    months.push(Object.assign({ ym: ym, missed: miss.length }, pfAgg_(m)));
  }
  let from = ym0;
  for (let i = 1; i < PF_RECENT; i++) from = prevYm_(from);
  const recent = items.filter(x => x.planKey.slice(0, 7) >= from && x.planKey <= addDays_(today, 45));
  const group = (key) => {
    const g = {};
    recent.forEach(x => { (g[x[key]] = g[x[key]] || []).push(x); });
    return g;
  };
  const byCat = group('cat'), byRule = group('name');
  const cats = Object.keys(byCat).map(c => {
    const a = pfAgg_(byCat[c]), rs = {};
    byCat[c].forEach(x => { (rs[x.name] = rs[x.name] || []).push(x); });
    const worst = Object.keys(rs).map(r => ({ r: r, a: pfAgg_(rs[r]) })).filter(x => Math.abs(x.a.diff) >= 1).sort((x, y) => Math.abs(y.a.pct) - Math.abs(x.a.pct))[0];
    return Object.assign({ cat: c, worst: worst ? '«' + worst.r + '» ' + (worst.a.pct > 0 ? '+' : '') + Math.round(worst.a.pct * 100) + ' %' : '' }, a);
  }).sort((x, y) => Math.abs(y.diff) - Math.abs(x.diff) || (x.cat < y.cat ? -1 : 1));
  const rules = Object.keys(byRule).map(r => {
    const list = byRule[r].sort((x, y) => (x.planKey < y.planKey ? -1 : 1)), a = pfAgg_(list);
    return Object.assign({ name: r, cat: list[0].cat, advice: live && !live[r] ? '' : pfAdvice_(list) }, a);
  }).sort((x, y) => Math.abs(y.pct) - Math.abs(x.pct) || Math.abs(y.days) - Math.abs(x.days) || (x.name < y.name ? -1 : 1));
  return { months: months, cats: cats, rules: rules, total: pfAgg_(recent), missed: missed.length, from: from };
}

/** Аркуш «📏 План і факт»: заголовок (дані пише pfSync_). */
function buildPlanFact_(ss) {
  const sh = ensureSize_(sheetOf_(ss, PF_SHEET), 120, PF_W);
  sh.getRange(1, 1).setValue('📏 План і факт: регулярні платежі й надходження').setFontWeight('bold').setFontSize(14);
  sh.getRange(2, 1).setValue('Кожен виконаний план («☑ план виконано» в журналі) проти факту. Різниця: факт мінус план (плюс: заплатили чи отримали більше). ' +
    'Дні: мінус раніше за план, плюс пізніше. Прострочено: план без факту понад 5 днів. Порада: яку суму чи день поставити на «' + PAY_SHEET + '». ' +
    'Оновлюється сам разом з «' + PAY_SHEET + '».').setFontColor('#5f6368').setWrap(false);
  sh.setFrozenRows(3);
  [[1, 190], [2, 110], [3, 110], [4, 110], [5, 110], [6, 95], [7, 95], [8, 80], [9, 80], [10, 330]].forEach(x => { try { sh.setColumnWidth(x[0], x[1]); } catch (e) { /* ширина */ } });
  return sh;
}

/** Версія 1.0.1 (B-56): рядки «Регулярних», яким є що радити: закритий борг, вимкнений чи видалений рядок поради не потребують. → { назва: true } або null: аркуша немає */
function pfLive_(ss) {
  if (!ss.getSheetByName(REG_SHEET)) return null;
  const out = {};
  regListAll_(ss).forEach(r => { if (r.name && r.on && !r.closed) out[r.name] = true; });
  return out;
}

/** «📏 План і факт» з журналу (аркуша немає: нічого). */
function pfSync_(ss, rows, today) {
  const sh = ss.getSheetByName(PF_SHEET);
  if (!sh) return false;
  const s = pfStats_(rows || readJournal_(ss), today || todayKey_(ss), catTypes_(ss), pfLive_(ss)), tz = ss.getSpreadsheetTimeZone();
  const pct = x => x.plan ? x.pct : '', out = [], blocks = [];
  const block = (title, cols, lines, f) => {
    const at = out.length, data = lines.length ? lines : [['немає даних'].concat(Array(cols.length - 1).fill(''))];
    out.push([title].concat(Array(PF_W - 1).fill('')));
    out.push(cols.concat(Array(PF_W - cols.length).fill('')));
    data.forEach(l => out.push(l.concat(Array(PF_W - l.length).fill(''))));
    out.push(Array(PF_W).fill(''));
    blocks.push({ at: at, n: data.length, f: f });
  };
  block('📅 Місяці (за датою плану)', ['Місяць', 'Виконано', 'План, ₴', 'Факт, ₴', 'Різниця, ₴', 'Різниця, %', 'Дні (сер.)', 'Раніше', 'Пізніше', 'Прострочено'],
    s.months.map(m => [ymName_(m.ym), m.n, m.plan, m.fact, m.diff, pct(m), m.n ? m.days : '', m.early, m.late, m.missed]), 'm');
  block('🏷 Категорії: з ' + ymGen_(s.from), ['Категорія', 'Виконано', 'План, ₴', 'Факт, ₴', 'Різниця, ₴', 'Різниця, %', 'Дні (сер.)', 'Раніше', 'Пізніше', 'Найбільше розійшлось'],
    s.cats.map(c => [c.cat, c.n, c.plan, c.fact, c.diff, pct(c), c.days, c.early, c.late, c.worst]), 'c');
  block('🔁 Правила: з ' + ymGen_(s.from), ['Правило', 'Категорія', 'Разів', 'План сер., ₴', 'Факт сер., ₴', 'Різниця, %', 'Дні (сер.)', '', '', 'Порада'],
    s.rules.map(r => [r.name, r.cat, r.n, round2_(r.plan / r.n), round2_(r.fact / r.n), pct(r), r.days, '', '', r.advice]), 'r');
  // версія 0.5.22 (фаза 2 оптимізації): аркуш переписується, лише коли зміст змінився; раніше очищався й писався наново за кожної синхронізації
  const head = 'Оновлено ' + Utilities.formatDate(new Date(), tz, 'dd.MM.yyyy HH:mm') + ' · виконаних планів з ' + ymGen_(s.from) + ': ' + s.total.n +
    (s.total.n ? ' · план ' + money0_(s.total.plan) + ', факт ' + money0_(s.total.fact) + ' (' + (s.total.diff > 0 ? '+' : '') + money0_(s.total.diff) + ')' : '') +
    ' · прострочено зараз: ' + s.missed;
  const n0 = Math.max(sh.getLastRow() - PF_FIRST + 1, out.length);         // лише заповнена частина: нижче нічого немає
  ensureSize_(sh, PF_FIRST + n0 - 1, PF_W);
  const cur = sh.getRange(PF_FIRST, 1, n0, PF_W).getValues();
  const eq = (x, w) => x === w || (blank_(x) && blank_(w)) || (typeof x === 'number' && typeof w === 'number' && Math.abs(x - w) < 1e-9);
  if (cur.every((row, i) => row.every((x, k) => eq(x, i < out.length ? out[i][k] : '')))) {
    const a3 = sh.getRange(3, 1), was = String(a3.getValue() || '');
    if (was.slice(0, 19) !== head.slice(0, 19) || was.slice(25) !== head.slice(25)) a3.setValue(head);   // новий день чи інший підсумок: рядок «Оновлено»
    return false;
  }
  sh.getRange(PF_FIRST, 1, n0, PF_W).clearContent().setFontWeight('normal').setBackground(null).setNumberFormat('General');
  sh.getRange(PF_FIRST, 1, out.length, PF_W).setValues(out);
  blocks.forEach(b => {
    const r = PF_FIRST + b.at;
    sh.getRange(r, 1).setFontWeight('bold');
    sh.getRange(r + 1, 1, 1, PF_W).setFontWeight('bold').setBackground('#f1f3f4');
    sh.getRange(r + 2, b.f === 'r' ? 4 : 3, b.n, b.f === 'r' ? 2 : 3).setNumberFormat('#,##0');
    sh.getRange(r + 2, 6, b.n, 1).setNumberFormat('+0%;−0%;0%');
    sh.getRange(r + 2, 7, b.n, 1).setNumberFormat('+0;−0;0');
  });
  sh.getRange(3, 1).setValue(head).setFontColor('#5f6368');
  return true;
}

/** Telegram 1-го числа: «📏 План і факт» за місяць ym. Виконаних і прострочених планів немає: ''. */
function planFactText_(ss, ym) {
  const rows = readJournal_(ss), types = catTypes_(ss), today = todayKey_(ss);
  const items = pfItems_(rows, types).filter(x => x.planKey.slice(0, 7) === ym);
  const missed = rows.filter(o => isPlan_(o.e) && String(o.d).indexOf(REG_TAG) === 0 && o.key && o.key.slice(0, 7) === ym && o.key < addDays_(today, -REG_CLOSE_DAYS));
  if (!items.length && !missed.length) return '';
  const a = pfAgg_(items), sg = x => (x > 0 ? '+' : '') + money0_(x), pc = x => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(Math.round(x * 100)) + ' %';
  const lines = ['📏 <b>План і факт: ' + ymName_(ym) + '</b>'];
  if (items.length) {
    lines.push('Виконано планів: <b>' + a.n + '</b> · план ' + money0_(a.plan) + ' · факт ' + money0_(a.fact) + ' (' + sg(a.diff) + (a.plan ? ', ' + pc(a.pct) : '') + ')');
    if (a.early || a.late) lines.push('Раніше за план: ' + a.early + ' · пізніше: ' + a.late);
    const top = items.filter(x => Math.abs(x.fact - x.plan) >= 1 || Math.abs(x.days) > PLAN_DAYS)
      .sort((x, y) => Math.abs(y.fact - y.plan) - Math.abs(x.fact - x.plan) || Math.abs(y.days) - Math.abs(x.days)).slice(0, 4);
    if (top.length) lines.push('Найбільше розійшлось:\n' + top.map(x => '• «' + esc_(x.name) + '» (' + esc_(x.cat) + '): ' + money0_(x.plan) + ' → ' + money0_(x.fact) +
      (Math.abs(x.fact - x.plan) >= 1 ? ' (' + sg(round2_(x.fact - x.plan)) + ')' : '') + (x.days < -PLAN_DAYS ? ', раніше на ' + (-x.days) + ' дн.' : x.days > PLAN_DAYS ? ', пізніше на ' + x.days + ' дн.' : '')).join('\n'));
    else lines.push('✓ Усе за планом.');
  }
  if (missed.length) lines.push('⚠️ Прострочено (план без факту): ' + missed.length + ': ' + esc_(missed.slice(0, 4).map(o => planName_(o)).join(', ')) + (missed.length > 4 ? ', …' : ''));
  const adv = pfStats_(rows, today, types, pfLive_(ss)).rules.filter(r => r.advice && r.advice !== '✓ точно').slice(0, 3);
  if (adv.length) lines.push('Порада для «' + PAY_SHEET + '»:\n' + adv.map(r => '• «' + esc_(r.name) + '»: ' + esc_(r.advice)).join('\n'));
  lines.push('Деталі: аркуш «' + PF_SHEET + '».');
  return lines.join('\n');
}
