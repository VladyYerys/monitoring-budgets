/** 54_Five.gs: «⏱ П'ять хвилин» на «🎯 Моя мета»: нове за тиждень, одна місія з трьох, п'ятниця, відповідь боту цифрою, перемоги (версія 0.8.0). */

/*
 * Раз на тиждень, з телефона. Блок стоїть одразу під датою мети:
 *   Нове: запитання, на які відповідаєте лише ви (fiveAsk_), до FV_N за раз: скільки лишилось за боргом; план з минулою датою: сплачено чи перенести;
 *         операція з банку без категорії; схоже на щомісячний платіж; закрився платіж: кому віддати його гроші; чим незвичайний наступний місяць; свята
 *         (58_Goals.gs). Відповідь у B: скрипт одразу робить те саме, що ви зробили б у «Журналі» чи
 *         на «Регулярних». Відповіли на всі: з'являються наступні. «Це все»: до наступного тижня.
 *   Місія: три на вибір, таблиця підбирає їх за станом (fiveMissions_): мінус, майже нуль чи плюс. Біля кожної, що станеться з датою мети (той самий
 *         рахунок goalRun_ з однією зміною). Галочка: рішення в «Щоденнику мети». Перенести платіж скрипт може сам, решту робите ви.
 * Тиждень починається тоді, коли ви обрали в B заголовка (типово п'ятниця 18:00): нові місії, підсумок минулої і тихе повідомлення «П'ять хвилин?».
 * На нього можна відповісти боту 1, 2 чи 3: mbsTick читає відповіді раз на 15 хв, лише дві доби після повідомлення й лише доки місію не обрано.
 * Перемога (закрито борг, з'явився плюс, чверть, половина мети): тихий рядок одразу. Режим «Тиша»: не приходить нічого.
 * Стан тижня: властивість five { wk, when, mis (misD день, misS дата мети, для якої пораховано), pick, done, last, sug, short, seen, wait, mile, plus,
 *         free (закриті платежі, про які питаємо), mon (незвичайний місяць; monD: про який уже питали), holi і xmas (свята: рік, про який питаємо й уже питали) }.
 */

const FV_HEAD = '⏱ П\'ять хвилин', FV_ALL = 'Це все на цей тиждень', FV_MIS_HEAD = 'Одна місія на тиждень';
const FV_PROP = 'five', FV_NO_PROP = 'five_no', FV_EDIT_PROP = 'five_edit';
/** Коли починається тиждень: [день тижня (0: неділя), година]; «без нагадування»: п'ятниця, без повідомлення. */
const FV_WHEN = { 'пт о 18:00': [5, 18], 'сб о 11:00': [6, 11], 'нд о 19:00': [0, 19], 'без нагадування': [5, 0] };
const FV_WHEN_DEF = 'пт о 18:00', FV_MUTE = 'без нагадування';
const FV_DAYS = 14, FV_IDLE_MS = 10 * 60 * 1000, FV_WAIT_MS = 48 * 3600 * 1000, FV_LATE_MS = 4 * 3600 * 1000;   // операції за 14 днів; список не рухаємо, доки ви відповідаєте
const FV_CAME = 'прийшли', FV_CASH = 'прийшли готівкою', FV_MONTH = 'перенести на місяць', FV_OFF = 'більше не чекаю';
const FV_PAID = 'вже сплачено', FV_WEEK = 'перенести на тиждень', FV_PAYDAY = 'після зарплати', FV_YES = 'так, щомісяця', FV_NO = 'ні, не треба';
const FV_SUG_N = 2, FV_SUG_MONTHS = 3, FV_REST = { sub: 56, hole: 14, debt: 28, ask: 7, res: 14 }, FV_REST_NO = 21, FV_EARN = [
  ['earn1', 'Підніміть ціну своєї роботи або спитайте про підвищення'], ['earn2', 'Візьміть одне додаткове замовлення чи зміну'], ['earn3', 'Відмовтесь від роботи, яка майже нічого не дає']];

function fiveGet_() { return jsonProp_(PropertiesService.getDocumentProperties(), FV_PROP) || {}; }
function fivePut_(x) { PropertiesService.getDocumentProperties().setProperty(FV_PROP, JSON.stringify(x)); }
/** «12.05.2028» */
function dmy_(k) { return dd_(k) + '.' + k.slice(0, 4); }

/* ---------- тиждень ---------- */

/** Чиста функція: з якого дня йде нинішній тиждень «П'яти хвилин»: останній раз, коли настав обраний день і година. */
function fiveWeek_(today, hour, when) {
  const w = FV_WHEN[when] || FV_WHEN[FV_WHEN_DEF], back = (dowOf_(today) - w[0] + 7) % 7;
  return addDays_(today, -(back === 0 && hour < w[1] ? 7 : back));
}
function hourNow_(ss) { return Number(Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'HH')); }

/** З mbsTick: відповідь боту цифрою, а в обраний день новий тиждень. null: не на часі. */
function fiveIfDue_(ss) {
  if (!modOn_('goal')) return null;
  const x = fiveGet_();
  if (!x.wk) return null;                                                // блоку ще немає
  const said = x.wait ? fiveReplies_(ss, x) : null, wk = fiveWeek_(todayKey_(ss), hourNow_(ss), x.when);
  if (x.wk >= wk) return said;
  fiveStart_(ss, wk);
  return true;
}

/** Новий тиждень: підсумок минулої місії, схожі на щомісячні платежі, нові місії й запитання, повідомлення. */
function fiveStart_(ss, wk) {
  const x = fiveGet_(), rows = readJournal_(ss), today = todayKey_(ss), was = goalState_(ss);
  x.last = x.pick ? { id: x.pick.id, text: x.pick.nm || x.pick.short, res: fiveResult_(x.pick, was, rows, today, regListAll_(ss)) } : null;
  fiveSeen_(x, today);
  x.wk = wk; x.pick = null; x.mis = null; x.done = ''; delete x.wait;
  x.sug = fiveSuggest_(ss, rows, today);
  delete x.short;
  try { const sh = fiveShort_(ss, rows, today); if (sh) x.short = sh; } catch (e) { /* запас: без запитання */ }
  fiveAhead_(x, today);
  fivePut_(x);
  const s = goalSync_(ss, { rows: rows, today: today }, { force: true }), dp = PropertiesService.getDocumentProperties();
  const late = Date.now() - Utilities.parseDate(wk + ' ' + pad2_((FV_WHEN[x.when] || FV_WHEN[FV_WHEN_DEF])[1]) + ':00:00', ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd HH:mm:ss').getTime() > FV_LATE_MS;
  if (!s || !s.sum || x.when === FV_MUTE || late || !tgReady_() || ntSet_(ss).mode === NT_MODE.quiet) return;
  try {
    tgSend_(fiveText_(s, fiveGet_(), Number(dp.getProperty('five_left') || 0), fiveLink_(ss), goalWeekShift_(ss, s)));
    const y = fiveGet_();
    y.wait = { t: Date.now(), u: 0 };
    fivePut_(y);
  } catch (e) { /* блок у таблиці все одно оновлено */ }
}

/** Чиста функція: запитання наперед (58_Goals.gs): наступний місяць наприкінці нинішнього і свята з листопада. Міняє x. */
function fiveAhead_(x, today) {
  const ym = monAsk_(today), y = xmasAsk_(today, x.xmas);
  if (ym && x.monD !== ym) { x.mon = { ym: ym, what: '', n: 0 }; x.monD = ym; }
  else if (x.mon && x.mon.ym <= today.slice(0, 7)) delete x.mon;         // місяць уже йде: пізно питати
  if (y) x.holi = y; else delete x.holi;
}

/** Непланове минулого тижня більше за запас: запитання, звідки взяти (56_Reserve.gs) або null. */
function fiveShort_(ss, rows, today) {
  const res = resRead_(ss), ops = res.on ? resOps_(rows, addDays_(today, -7), today, resCtx_(ss, rows, today)) : [], need = round2_(resSum_(ops) - res.have);
  if (!ops.length || need < RES_MIN) return null;
  const s = jsonProp_(PropertiesService.getDocumentProperties(), GOAL_PROP) || {}, f = s.date ? goalFacts_(ss, { rows: rows, today: today }) : null, rest = f && s.sum && s.rate && s.have !== null ? round2_(Math.max(0, s.sum - s.have) * s.rate) : null;
  const days = rest === null ? 0 : misEffect_(f, rest, goalRun_(f, rest, null), { once: -need }).days, hole = fiveHoles_(rows, today)[0];
  return resShort_(ops, res, hole ? hole[0] : '', days);
}

/** Обране якийсь час не пропонуємо знову, решту показаного лише тоді, коли бракує інших: x.seen { id: до якого дня; «~» попереду: не обрали }. */
function fiveSeen_(x, today) {
  const seen = {};
  Object.keys(x.seen || {}).filter(k => String(x.seen[k]).replace('~', '') > today).forEach(k => { seen[k] = x.seen[k]; });
  (x.mis || []).forEach(y => { const kind = y.id.split(':')[0], took = !!x.pick && x.pick.id === y.id; if (FV_REST[kind]) seen[y.id] = took ? addDays_(today, FV_REST[kind]) : '~' + addDays_(today, FV_REST_NO); });
  x.seen = seen;
}

/** На скільки зрушила дата мети за тиждень, за «Щоденником»: днів (мінус: ближче) або 0. */
function goalWeekShift_(ss, s) {
  const sh = ss.getSheetByName(GOAL_LOG), last = sh ? sh.getLastRow() : 0, n = Math.min(12, last - 1), tz = ss.getSpreadsheetTimeZone();
  if (!s.date || n < 1) return 0;
  const was = sh.getRange(last - n + 1, 1, n, 3).getValues().map(r => ({ d: dateKey_(r[0], tz), name: String(r[1]), date: dateKey_(r[2], tz) })).filter(r => r.d <= addDays_(s.d, -6) && r.name === s.name && /^\d{4}-/.test(r.date)).pop();
  return was ? dayDiff_(s.date, was.date) : 0;
}

/** Посилання просто на вкладку. */
function fiveLink_(ss) { return String(ss.getUrl()).replace(/#.*$/, '') + '#gid=' + ss.getSheetByName(GOAL_SHEET).getSheetId(); }

/** Чиста функція: повідомлення п'ятниці (HTML). n: скільки запитань чекає; shift: зсув дати за тиждень, днів. */
function fiveText_(s, x, n, link, shift) {
  const t = goalTexts_(s), out = ['⏱ <b>П\'ять хвилин?</b>', esc_(t.cap.split('\n')[0]) + (Math.abs(shift || 0) >= GOAL_SHIFT_SAY ? ' · за тиждень ' + (shift < 0 ? 'ближче' : 'далі') + ' на ' + goalSpan_(Math.abs(shift)) : '')];
  const all = goalAllText_(s.all, s.d);
  if (all) out.push(esc_(all));
  if (x.last) out.push(esc_(fiveLast_(x.last)));
  out.push('');
  if (n > 0) out.push('Нового: ' + n + ', по дотику на кожне.');
  const m = x.mis || [];
  if (m.length) out.push('Одна місія на тиждень:', ...m.map((y, i) => (i + 1) + '. ' + esc_(y.short)));
  out.push('', (m.length ? 'Відповідайте цифрою або ' : '') + '<a href="' + esc_(link) + '">' + (m.length ? 'відкрийте' : 'Відкрити') + ' «Моя мета»</a>');
  return out.join('\n').replace(/\n{3,}/g, '\n\n');
}

/** Відповіді боту: остання цифра 1…3 у нашому чаті після повідомлення. null: нічого нового. */
function fiveReplies_(ss, x) {
  if (x.pick || Date.now() - x.wait.t > FV_WAIT_MS || !tgReady_()) { delete x.wait; fivePut_(x); return null; }
  const up = PropertiesService.getUserProperties(), token = up.getProperty('tg_token'), chat = up.getProperty('tg_chat');
  let upd;
  try { upd = tgCall_(token, 'getUpdates', Object.assign({ limit: 50, timeout: 0, allowed_updates: ['message'] }, x.wait.u ? { offset: x.wait.u } : {})) || []; } catch (e) { return null; }   // наступного запуску
  if (!upd.length) return null;
  x.wait.u = upd[upd.length - 1].update_id + 1;
  fivePut_(x);
  const hit = upd.map(u => u.message).filter(m => m && m.chat && String(m.chat.id) === chat && Number(m.date) * 1000 >= x.wait.t - 60000)
    .map(m => /^\s*([1-9])\s*[.)!]?\s*$/.exec(String(m.text || ''))).filter(Boolean).pop();
  if (!hit) return null;
  const r = fivePick_(ss, Number(hit[1]) - 1);
  try { tgSend_(r.ok ? '✓ Записав: ' + esc_(r.text) : 'Є місії від 1 до ' + (x.mis || []).length + '.'); } catch (e) { /* рішення вже записано */ }
  return true;
}

/* ---------- запитання ---------- */

/**
 * Чиста функція: запитання від найважливішого: [{ key, kind, text, list (відповіді), cats ('in' | 'out': список категорій), num (чекаємо число) }].
 * a: { rows, today, start, noEnd: [назви боргів без «Лишилось»], loans: [позики без платежу], sug, payday ('рррр-мм-дд' наступної зарплати), bank (операції приходять
 *   з банку), short, freed: [{ name, per, list }], mon, holi (58_Goals.gs), work: { due: [назви завдань, за які чекаємо], ask: [операції, про які не ясно, за яке вони завдання], cats: [категорії] } }
 */
function fiveAsk_(a) {
  const out = [], q = s => '«' + s + '»';
  (a.freed || []).forEach(x => out.push({ key: 'freed|' + x.name, kind: 'freed', list: x.list, text: '🏆 ' + q(x.name) + ' закрито\n' + money0_(x.per) + ' на місяць вільні: куди їх?' }));   // версія 1.0.0
  a.noEnd.filter(n => a.loans.indexOf(n) < 0).forEach(n => out.push({ key: 'left|' + n, kind: 'left', num: true, text: q(n) + '\nскільки лишилось сплатити?' }));
  a.loans.forEach(n => out.push({ key: 'pay|' + n, kind: 'pay', num: true, text: q(n) + '\nякий платіж на місяць?' }));
  a.rows.filter(o => Number(o.m) === 1 && isPlan_(o.e) && o.key && o.key < a.today && !isBudPlan_(o) && TYPES_IN.indexOf(o.i) < 0 && Number(o.b) > 0)
    .sort((x, y) => Number(y.b) - Number(x.b)).forEach(o => out.push({ key: 'late|' + fiveRowKey_(o), kind: 'late', list: [FV_PAID, FV_WEEK].concat(a.payday ? [FV_PAYDAY + ' ' + dd_(a.payday)] : []),
      text: q(fiveName_(o)) + '\nплан ' + dd_(o.key) + ' · ' + money0_(o.b) + ': сплачено?' + fiveHint_(o) }));
  // гроші, яких чекали, а дата минула: без докорів, лише нова дата (версія 0.9.0)
  a.rows.filter(o => o.e === STATUS_WAIT && o.key && o.key < a.today && Number(o.b) > 0).sort((x, y) => (x.key < y.key ? -1 : 1)).forEach(o => out.push({ key: 'wait|' + fiveRowKey_(o), kind: 'wait',
    list: [FV_CAME].concat(a.bank ? [FV_CASH] : [], [FV_WEEK, FV_MONTH], o.d.indexOf(REG_TAG) === 0 ? [] : [FV_OFF]), text: q(waitName_(o)) + '\nчекали ' + dd_(o.key) + ' · ' + money0_(o.b) + ': прийшли?' }));
  // гроші за роботу: за яке завдання (версія 0.9.1)
  const wk = a.work && a.work.due.length ? a.work : null, tasks = wk ? wk.due.map(n => WORK_PICK + n) : [];
  if (wk) wk.ask.forEach(o => out.push({ key: 'work|' + o.bank[0], kind: 'work', list: tasks.concat([WORK_NONE]), mark: tasks.join(), text: tgpCut_(String(o.bank[1]).trim(), 28) + '\n' + dd_(o.key) + ' · +' + money0_(o.b) + ': за яку роботу?' }));
  if (a.short) out.push({ key: 'short|' + a.short.need, kind: 'short', list: a.short.list, text: 'Поза планом за тиждень ' + money0_(a.short.sum) + '\nу запасі бракує ' + money0_(a.short.need) + ': звідки взяти?' });   // версія 0.10.0
  if (a.mon) out.push(monQ_(a.mon));
  if (a.holi) out.push(xmasQ_(a.holi));
  (a.sug || []).forEach(x => out.push({ key: 'reg|' + x.name, kind: 'reg', list: [FV_YES, FV_NO], text: q(x.name) + '\n' + money0_(x.amount) + ' · ' + x.day + '-го: щомісяця?' }));
  const g = {}, ops = [], from = addDays_(a.today, -FV_DAYS);
  a.rows.filter(o => o.e === STATUS_DRAFT && looseCat_(o.c) && o.bank && o.bank[0] && o.key >= a.start && o.key >= from && o.key <= a.today).forEach(o => {
    // той самий магазин: одне запитання на всі покупки; переказ людям: кожен окремо
    const p = isTransfer_({ mcc: o.bank[3], description: o.bank[1] }) ? '' : payeeKey_(String(o.bank[1] || '')), k = p ? p + (Number(o.bank[2]) > 0 ? '+' : '-') : String(o.bank[0]);
    if (!g[k]) ops.push(g[k] = []);
    g[k].push(o);
  });
  const sum = l => l.reduce((s, o) => s + Math.abs(Number(o.bank[2]) || Number(o.b) || 0), 0);
  ops.sort((x, y) => sum(y) - sum(x)).forEach(l => {
    const o = l[0], days = l.map(x => x.key).sort(), hint = /(?:за історією|зазвичай): ([^(·]+)/.exec(o.d), name = tgpCut_(String(o.bank[1] || o.d || 'операція').replace(/\s+/g, ' ').trim(), 28);
    const job = Number(o.bank[2]) > 0 ? tasks : [];                      // надходження: спершу ваші завдання
    out.push({ key: 'op|' + l.map(x => x.bank[0]).slice(0, 12).join(','), kind: 'op', cats: job.length ? '' : Number(o.bank[2]) > 0 ? 'in' : 'out', list: job.length ? job.concat(wk.cats) : null, mark: job.join(), text: name + '\n' + (days.length > 1 ? days.length + ' рази · '.replace('рази', plural_(days.length, 'раз', 'рази', 'разів')) : dd_(days[0]) + ' · ') +
      (Number(o.bank[2]) > 0 ? '+' : '') + money0_(sum(l)) + (hint ? '\nзазвичай: ' + hint[1].trim() : '') });
  });
  return out;
}
/** Чиста функція (версія 1.0.1): як назвати план: рядок «Регулярних» назвою, ваш власний початком коментаря («страховка авто»), без коментаря категорією. */
function fiveName_(o) { const own = /^\[/.test(o.d || '') ? '' : String(o.d || '').split(' · ')[0].trim(); return own ? tgpCut_(own, 32) : planName_(o); }
/** Чиста функція (версія 1.0.1): синхронізація бачить операцію, схожу на оплату цього плану («💡 схоже, вже сплачено»): третім рядком запитання. */
function fiveHint_(o) { const m = String((o.bank || [])[1] || '').indexOf(PLAN_HINT) === 0 ? /(\d\d\.\d\d) [^«]*«([^»]+)»/.exec(o.bank[1]) : null; return m ? '\nсхоже, так: ' + m[1] + ' «' + tgpCut_(m[2].trim(), 20) + '»' : ''; }
/** Чиста функція (версія 1.0.1): категорії для операції: списання: без надходжень; надходження: спершу вони, решта для повернень. dir: 'in' | 'out' */
function fiveCats_(types, dir) {
  const all = Object.keys(types).filter(c => c !== CAT_TRANSFER), inc = all.filter(c => TYPES_IN.indexOf(types[c]) >= 0), rest = all.filter(c => inc.indexOf(c) < 0);
  return dir === 'in' ? inc.concat(rest) : rest;
}
/** Чиста функція: як назвати рядок «⏳ чекаємо»: назва правила «Регулярних» або початок коментаря. */
function waitName_(o) { return o.d.indexOf(REG_TAG) === 0 ? planName_(o) : workTagOf_(o.d) || String(o.d).split(' · ')[0].trim() || o.c; }
/** Чиста функція: той самий день наступного місяця (31-го немає: останній). */
function plusMonth_(k) { const last = lastDayOf_(nextYm_(k.slice(0, 7))); return last.slice(0, 8) + (k.slice(8) < last.slice(8) ? k.slice(8) : last.slice(8)); }
/** Ключ запитання зі схованої колонки F (після табуляції: список відповідей). */
function fiveKey_(v) { return String(v || '').split('\t')[0]; }
/** Позначка рядка плану, що не міняється від сортування. */
function fiveRowKey_(o) { return [o.key, Number(o.b), o.c, String(o.d).split(' · ')[0]].join('~'); }

/** Чиста функція: порядок на аркуші: ті, що вже стоять і без відповіді, лишаються першими в тому самому порядку, далі нові. cur: [ключі рядків] */
function fiveOrder_(cur, asks) {
  const at = {};
  cur.forEach((k, i) => { if (k) at[k] = i; });
  return asks.map((x, i) => ({ x: x, w: x.key in at ? at[x.key] : 1000 + i })).sort((a, b) => a.w - b.w).map(y => y.x);
}

/**
 * Схожі на щомісячні платежі, яких немає на «Регулярних» (раз на тиждень): три різні місяці поспіль і категорія; без «ні», їжі та інших бюджетів. Версія 1.0.1: та сама сума
 * в той самий день, що й у наявного рядка, це він під іншою назвою («Кіно» і «KINO»), а не ще один платіж; поповнення своїх банок не платіж.
 */
function fiveSuggest_(ss, rows, today) {
  if (!ss.getSheetByName(REG_SHEET)) return [];
  const own = regOwn_(ss), no = jsonProp_(PropertiesService.getDocumentProperties(), FV_NO_PROP) || [], from = addDays_(today, -CN_SCAN_DAYS), ops = [];
  const bud = {};
  own.filter(r => r.budget || regAny_(r.bank)).forEach(r => { bud[r.cat] = 1; });   // бюджет і «усі платежі категорії»: окремі платежі вже враховано
  rows.forEach(o => {
    if (o.blank || !o.key || o.key < from || o.key > today || isPlan_(o.e) || isDone_(o.e) || !(Number(o.b) > 0) || o.kind === K_FOP || !(o.bank && o.bank[0]) || looseCat_(o.c) || bud[o.c] || o.d.indexOf(REG_TAG) === 0) return;
    if (TYPES_IN.indexOf(o.i) >= 0 || o.i === T_SAVE || o.c === CAT_OWN_MOVE || !payeeKey_(String(o.bank[1] || ''))) return;
    ops.push({ key: o.key, amt: -Number(o.b), desc: String(o.bank[1]), cat: o.c });
  });
  const near = (a, b) => Math.min(Math.abs(a - b), 31 - Math.abs(a - b)) <= 3, twin = x => own.some(r => r.on && !r.budget && near(r.day, x.day) && Math.abs(r.amt + (r.fee || 0) - x.amount) <= Math.max(1, x.amount * 0.03));
  return regSuggest_(ops, own).filter(x => x.months >= FV_SUG_MONTHS && x.cat && no.indexOf(x.name) < 0 && !twin(x)).slice(0, FV_SUG_N).map(x => ({ name: x.name, cat: x.cat, amount: x.amount, day: x.day }));
}

/* ---------- відповіді ---------- */

/** Відповідь на запитання рядка r (v: значення B). → { ok, text, date: true (рахунок дати змінився), next: запитання, яке стає на місце цього } */
function fiveAnswer_(ss, key, v) {
  const at = key.indexOf('|'), kind = key.slice(0, at), id = key.slice(at + 1), dp = PropertiesService.getDocumentProperties();
  if (kind === 'left' || kind === 'pay') {
    const x = goalSum_(v), zero = kind === 'left' && (v === 0 || String(v).trim() === '0'), sum = zero ? 0 : x.v, reg = ss.getSheetByName(REG_SHEET), rule = regListAll_(ss).find(r => r.name === id);
    if (sum === null) return { ok: false, text: 'напишіть суму числом' };
    if (!rule) return { ok: false, text: 'такого рядка на «' + REG_SHEET + '» вже немає' };
    const cell = reg.getRange(REG_FIRST + rule.i, kind === 'left' ? colNum_(RC.left) : 3), was = cell.getValue();
    cell.setValue(sum);
    if (kind === 'left') regBankEdit_({ range: cell, oldValue: was });
    else dp.setProperty('reg_edit', String(Date.now()));
    return { ok: true, date: true, text: (kind === 'left' ? 'лишилось ' : 'на місяць ') + money0_(sum) };
  }
  if (kind === 'short') {                                                // звідки взяти, коли запасу не вистачило: рішення в «Щоденник мети»
    const x = fiveGet_(); delete x.short; fivePut_(x);
    try { goalDecide_(ss, 'Непланове понад запас ' + money0_(Number(id)) + ': ' + String(v)); } catch (e) { /* щоденник не критичний */ }
    return { ok: true, text: 'записано' };
  }
  if (kind === 'freed') {                                                // закрився платіж: кому віддати (58_Goals.gs)
    const x = fiveGet_(), y = (x.free || []).find(z => z.name === id);
    x.free = (x.free || []).filter(z => z.name !== id); fivePut_(x);
    if (!y) return { ok: true, text: 'записано' };
    const r = freedPut_(ss, y, String(v));
    try { goalDecide_(ss, 'Закрито «' + id + '»: ' + money0_(y.per) + ' ' + String(v)); } catch (e) { /* щоденник не критичний */ }
    return r;
  }
  if (kind === 'mon') return monAnswer_(ss, v);
  if (kind === 'xmas') return xmasPut_(ss, id, v);
  if (kind === 'reg') {
    const x = fiveGet_(), s = (x.sug || []).find(y => y.name === id);
    x.sug = (x.sug || []).filter(y => y.name !== id); fivePut_(x);
    if (String(v) !== FV_YES) { const no = (jsonProp_(dp, FV_NO_PROP) || []).concat([id]).slice(-60); dp.setProperty(FV_NO_PROP, JSON.stringify(no)); return { ok: true, text: 'більше не питаю' }; }
    if (!s) return { ok: false, text: 'пропозиція вже застаріла' };
    const n = regAddRows_(ss, [Object.assign({ per: REG_PER[0] }, s)]);
    dp.setProperty('reg_edit', String(Date.now()));
    return n ? { ok: true, date: true, text: 'на «' + REG_SHEET + '»' } : { ok: false, text: 'на «' + REG_SHEET + '» немає вільного рядка' };
  }
  const j = ss.getSheetByName(JOURNAL), rows = readJournal_(ss), put = (o, col, val) => j.getRange(o.row, colNum_(col)).setValue(val);
  if (kind === 'late') {
    const o = rows.find(y => isPlan_(y.e) && fiveRowKey_(y) === id), today = todayKey_(ss);
    if (!o) return { ok: true, text: 'плану вже немає' };
    if (String(v) === FV_PAID) put(o, JC.status, STATUS_DONE);
    else {
      const pay = String(v).indexOf(FV_PAYDAY) === 0 ? fivePayday_(rows, today) : '', to = pay || addDays_(today, 7);
      put(o, JC.date, Utilities.parseDate(to, ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd'));
      dp.setProperty('lastEdit', String(Date.now()));
      return { ok: true, text: 'перенесено на ' + dd_(to) };
    }
    dp.setProperty('lastEdit', String(Date.now()));
    return { ok: true, text: 'виконано' };
  }
  if (kind === 'wait') {
    const o = rows.find(y => y.e === STATUS_WAIT && fiveRowKey_(y) === id), today = todayKey_(ss), a = String(v);
    if (!o) return { ok: true, text: 'рядка вже немає' };
    dp.setProperty('lastEdit', String(Date.now()));
    if (workTagOf_(o.d) && workSet_(ss, rows, workTagOf_(o.d), a, a === FV_MONTH ? plusMonth_(today) : addDays_(today, 7))) return { ok: true, date: true, text: a === FV_CAME || a === FV_CASH ? 'чудово' : a === FV_OFF ? 'більше не чекаємо' : 'чекаємо ' + dd_(a === FV_MONTH ? plusMonth_(today) : addDays_(today, 7)) };
    if (a === FV_CASH || (a === FV_CAME && !rows.some(y => y.bank && y.bank[0]))) {                // готівка чи без банку: надходження запише таблиця
      put(o, JC.date, Utilities.parseDate(today, ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd')); put(o, JC.status, STATUS_FACT);
      return { ok: true, date: true, text: 'записано' };
    }
    if (a === FV_CAME) { put(o, JC.status, STATUS_DONE); return { ok: true, date: true, text: 'чудово' }; }
    if (a === FV_OFF) {
      j.getRange(o.row, 1, 1, J_INPUT_N).setValues([Array(J_INPUT_N).fill('')]); j.getRange(o.row, colNum_(JC.bankId), 1, J_MOVE_N).setValues([emptyBank_().concat(['', ''])]);
      return { ok: true, date: true, text: 'рядок прибрано' };
    }
    const to = a === FV_MONTH ? plusMonth_(today) : addDays_(today, 7);
    put(o, JC.date, Utilities.parseDate(to, ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd'));
    return { ok: true, date: true, text: 'чекаємо ' + dd_(to) };
  }
  if (kind === 'work' || String(v).indexOf(WORK_PICK) === 0) {            // гроші за роботу: до обраного завдання (55_Work.gs)
    dp.setProperty('lastEdit', String(Date.now()));
    return workAnswer_(ss, j, rows, id.split(','), String(v));
  }
  // операція з банку: категорія, статус (П-1) і правило на майбутнє, як після вашої правки в «Журналі»
  const cat = String(v).trim(), ids = id.split(','), auto = autoFact_(ss), types = catTypes_(ss), mine = rows.filter(o => o.bank && ids.indexOf(String(o.bank[0])) >= 0 && o.e === STATUS_DRAFT);
  if (!cat || !(cat in types)) return { ok: false, text: 'оберіть категорію зі списку' };
  mine.forEach(o => {
    const z = inflowSign_({ b: o.b, d: o.d, amt: o.bank[2], kind: o.kind }, cat, types);     // надходження у витратах: мінусом, як повернення (29_Bank.gs)
    put(o, JC.cat, cat);
    if (z) { put(o, JC.sum, z.b); put(o, JC.note, z.d); o.d = z.d; }
    if (draftReady_(o.e, cat, o.d, auto)) put(o, JC.status, STATUS_FACT);
  });
  if (mine.length) {
    dp.setProperty('lastEdit', String(Date.now()));
    if (!looseCat_(cat)) learnRule_(ss, String(mine[0].bank[1]), cat, todayKey_(ss), mine[0].bank[3], mine[0].bank[2]);
  }
  return { ok: true, text: cat };
}

/** Чиста функція (П-1, версія 0.8.0): чернетці обрали справжню категорію: її вже враховано, без ще одного дотику. «⏳ в обробці» чекає банку; «Налаштування», B35 «ні»: як раніше. */
function draftReady_(status, cat, note, auto) { return !!auto && status === STATUS_DRAFT && !looseCat_(cat) && String(note || '').indexOf('⏳') < 0; }

/** Дата наступної зарплати за планами журналу або ''. */
function fivePayday_(rows, today) { return rows.filter(o => Number(o.m) === 1 && o.key > today && o.r === MINE_IN && Number(o.b) > 0).map(o => o.key).sort()[0] || ''; }

/** Дописати правила на «Регулярні» у вільні рядки: [{ name, cat, amount, day, per, who }]. → скільки вмістилось */
function regAddRows_(ss, list) {
  const sh = ss.getSheetByName(REG_SHEET), v = sh.getRange(REG_FIRST, 1, REG_LAST - REG_FIRST + 1, 1).getValues();
  let k = 0;
  v.forEach((r, i) => {
    if (k >= list.length || String(r[0]).trim()) return;
    const x = list[k++];
    sh.getRange(REG_FIRST + i, 1, 1, 9).setValues([[String(x.name).trim().slice(0, 60), x.cat, round2_(Number(x.amount)), Math.round(Number(x.day)),
      REG_PER.indexOf(x.per) >= 0 ? x.per : REG_PER[0], '', '', familyMode_(ss) && x.who ? x.who : '', MOD_YES]]);
  });
  return k;
}

/* ---------- місії ---------- */

/** Чиста функція: що станеться з датою мети (чи з плюсом), якщо зробити what. base: goalRun_ як зараз. → { text, days (мінус: ближче) } */
function misEffect_(f, rest, base, what) {
  const r = goalRun_(f, rest, what), sh = goalShift_(base, r), free = (r.months[0] || {}).free - (base.months[0] || {}).free, m = money0_;
  const same = free > 0.5 ? 'Щомісяця на ' + m(free) + ' більше' : free < -0.5 ? 'Щомісяця на ' + m(-free) + ' менше' : 'Дата плюсу та сама';
  const far = !!base.date && ymDiff_(base.date.slice(0, 7), f.today.slice(0, 7)) > GOAL_FAR;                // за десятьма роками день уже нічого не каже: лише на скільки ближче
  if (base.date && r.date) return { days: sh.days, text: !sh.days ? 'Дата мети та сама' : 'Мета ' + (sh.days < 0 ? 'ближче' : 'далі') + ' на ' + goalSpan_(Math.abs(sh.days)) + (far ? '' : ': ' + dmy_(base.date) + ' → ' + dmy_(r.date)) };
  if (base.plus && r.plus) return { days: sh.days, text: r.plus < base.plus ? 'Плюс раніше: ' + ymName_(base.plus) + ' → ' + ymName_(r.plus) : r.plus > base.plus ? 'Плюс пізніше: ' + ymName_(base.plus) + ' → ' + ymName_(r.plus) : same };
  if (r.plus) return { days: -9999, text: 'З\'явиться плюс: ' + ymName_(r.plus) };
  if (base.plus) return { days: 9999, text: 'Плюсу вже не буде: щомісяця бракуватиме ' + m(r.need) };
  return { days: 0, text: Math.abs(r.need - base.need) >= 1 ? 'До плюсу бракуватиме ' + m(r.need) + ' замість ' + m(base.need) : 'До плюсу так само бракує ' + m(base.need) };
}

/** Чиста функція: наслідок місії реченням; pre: його початок («Якщо так щотижня: мета ближче…»). */
function misSay_(f, rest, base, w, pre) {
  const t = misEffect_(f, rest, base, w).text;
  return pre ? pre + t.replace(/^(Мета|Плюс|Щомісяця|До|Дата|З)/, x => x.charAt(0).toLowerCase() + x.slice(1)) : t;
}
/** Чиста функція (версія 1.0.1): та сама місія, коли дата мети зрушила: наслідок рахуємо заново. Борг уже закрито, підписку вимкнено, гроші прийшли: рахувати нічого, лишається як було. */
function misFresh_(y, f, rest, base) {
  const gone = y.w && ((y.w.drop || []).some(n => !f.lines.some(l => l.name === n)) || (y.act && y.act.ask && !(f.wait || []).some(x => x.name === y.act.ask)));
  return y.w && !gone ? Object.assign({}, y, { eff: misSay_(f, rest, base, y.w, y.pre) }) : y;
}

/** Чиста функція: «чорні діри» останніх чотирьох тижнів без підписок і комісій: [[назва, ₴]] від більшої. */
function fiveHoles_(rows, today) {
  const from = addDays_(today, -28), h = {};
  rows.forEach(o => { if (o.p && o.key >= from && o.key < today && !isPlan_(o.e) && !isDone_(o.e)) { const v = o.e === STATUS_DRAFT ? Math.max(0, -Number((o.bank || [])[2]) || 0) : Number(o.o) || 0; if (v > 0) addTo_(h, o.p.replace(/^[^\wа-яіїєґ]+/i, '').trim() || o.p, v); } });
  return topOf_(h, 8).filter(x => !/підписк|комісі/i.test(x[0]) && x[1] >= 200);
}

/**
 * Чиста функція: три місії на тиждень: [{ id, short (коротко: для Telegram і щоденника), text, eff, act, w і pre (що змінюється в рахунку й початок речення: misSay_) }].
 * a: { f (goalFacts_), rest, s (стан мети), rows, today, own (вільні «мої» до зарплати за планом), payday, moves (periodMoves_), subs: [правила підписок],
 *   seen: fiveSeen_, skip (id минулої), earn (раз на місяць: місія про дохід), jar }
 */
function fiveMissions_(a) {
  const base = goalRun_(a.f, a.rest, null), eff = (w, pre) => ({ eff: misSay_(a.f, a.rest, base, w, pre), w: w, pre: pre || '' }), free = a.s.months.length ? a.s.months[0].free : 0, all = {};
  const inc = Math.max(1, a.s.parts ? a.s.parts.in : 0), rank = id => { const s = String(a.seen[id] || ''), soft = s.charAt(0) === '~'; return !s || s.replace('~', '') <= a.today ? 0 : soft ? 1 : 2; };   // 0: давно не пропонували, 1: нещодавно (лише якщо бракує інших), 2: вже обирали
  // перенести платіж на після зарплати: єдина, яку скрипт робить сам
  const p = (a.moves && a.moves.periods || []).find(x => x.items.length);
  if (p) {
    const names = namesText_(p.items.map(fiveName_), 2);
    all.move = { id: 'move', short: 'Перенести ' + names + ' (' + money0_(p.sum) + ') на ' + dd_(p.to), text: 'Перенести ' + names + ', ' + money0_(p.sum) + ', на ' + dd_(p.to) + ', після надходження. Перенесу сам, щойно оберете.',
      eff: 'До зарплати не бракуватиме ' + money0_(Math.min(p.need, p.sum)) + '. Дата мети та сама', act: { move: p.items.map(o => ({ k: fiveRowKey_(o), from: o.key })), to: p.to } };
  }
  // гроші, яких чекаєте, а дата минула: нагадати (версія 0.9.1)
  const w = (a.f.wait || []).filter(x => x.over && x.sum >= 200).sort((x, y) => y.sum - x.sum)[0];
  if (w && rank('ask:' + w.name) < 2) all.ask = { id: 'ask:' + w.name, short: 'Нагадати про «' + w.name + '»: ' + money0_(w.sum), text: 'Нагадати про «' + w.name + '»: ' + money0_(w.sum) + ' чекаєте з ' + dd_(w.date) + '. Одне коротке повідомлення.',
    ...eff({ once: w.sum }, 'Прийдуть і підуть на мету: '), act: { ask: w.name } };
  // запас: доповнити, коли є з чого (версія 0.10.0, 56_Reserve.gs)
  const rs = a.f.res;
  if (rs && rs.on && rs.goal > 0 && rs.have < rs.goal && free > 0.5 && rank('res') < 2) {
    const p = Math.min(Math.ceil(rs.goal - rs.have), Math.max(RES_MIN, Math.round((rs.per || inc * 0.02) / 100) * 100));
    all.res = { id: 'res', short: 'Доповнити запас на ' + money0_(p), text: 'Доповнити запас на ' + money0_(p) + (rs.jar ? ' («' + rs.jar + '»)' : '') + ': у ньому ' + money0_(rs.have) + ' з ' + money0_(rs.goal) + '.', eff: 'Наступний сюрприз оплатить він, а не мета', act: { res: p } };
  }
  // найдорожчий борг, якщо його залишок під силу (до половини місячного доходу) і дострокове погашення не віддаляє мети
  const d = a.f.lines.filter(l => l.kind === 'debt' && l.left > 0.5 && l.left <= inc / 2 && (l.fee > 0 || l.once)).sort((x, y) => y.fee / y.left - x.fee / x.left)[0];
  if (d && rank('debt:' + d.name) < 2 && misEffect_(a.f, a.rest, base, { once: -d.left, drop: [d.name] }).days <= 0) all.debt = { id: 'debt:' + d.name, short: 'Закрити «' + d.name + '»: ' + money0_(d.left), text: 'Закрити «' + d.name + '» достроково: ' + money0_(d.left) + '. Це ваш найдорожчий борг' + (d.fee > 0 ? ': ' + money0_(d.fee) + ' комісії щомісяця' : '') + '.',
    ...eff({ once: -d.left, drop: [d.name] }), act: { debt: d.name } };
  // підписка: найдорожча з тих, яких давно не пропонували (друга: запасна, коли місій менше трьох)
  a.subs.filter(r => rank('sub:' + r.name) < 2).sort((x, y) => rank('sub:' + x.name) - rank('sub:' + y.name) || y.per - x.per).slice(0, 2).forEach((sub, i) => {
    all[i ? 'sub2' : 'sub'] = { id: 'sub:' + sub.name, short: 'Вимкнути «' + sub.name + '»: ' + money0_(sub.per) + ' на місяць', text: 'Вимкнути «' + sub.name + '»: ' + money0_(sub.per) + ' на місяць, ' + money0_(sub.per * 12) + ' на рік. Скасуйте в застосунку, тоді на «' + REG_SHEET + '» поставте «ні».',
      ...eff({ drop: [sub.name] }), act: { sub: sub.name } };
  });
  // найбільша «чорна діра» останніх чотирьох тижнів: один тиждень без неї
  fiveHoles_(a.rows, a.today).filter(x => rank('hole:' + x[0]) < 2).sort((x, y) => rank('hole:' + x[0]) - rank('hole:' + y[0])).slice(0, 2).forEach((hole, i) => {
    const wk = Math.round(hole[1] / 4 / 10) * 10;
    all[i ? 'hole2' : 'hole'] = { id: 'hole:' + hole[0], nm: 'Тиждень без «' + hole[0] + '»', short: 'Тиждень без «' + hole[0] + '»: зазвичай ' + money0_(wk), text: 'Тиждень без «' + hole[0] + '»: зазвичай це ' + money0_(wk) + ' на тиждень.',
    ...eff({ life: -round2_(hole[1] / 28 * 30) }, 'Якщо так щотижня: '), act: { hole: hole[0], week: wk } };
  });
  // плюс: вільне відкласти зараз, доки не розійшлось
  const put = Math.floor((a.own || 0) / 100) * 100;
  if (free > 0.5 && put >= 300 && a.s.sum) all.goal = { id: 'goal', short: 'Відкласти на мету ' + money0_(put), text: 'Відкласти на мету ' + money0_(put) + (a.jar ? ' у банку «' + a.jar + '»' : '') + ': це вільне до ' + (a.payday ? dd_(a.payday) : 'кінця місяця') + ' після всіх планів і бюджетів.',
    eff: 'Саме з цього складається ваша дата', act: { goal: put } };
  const e = FV_EARN[(Number(a.today.slice(5, 7)) + 2) % 3];
  all.earn = { id: e[0], short: e[1], text: e[1] + '.', ...eff({ income: 1000 }, 'Кожна 1 000 ₴ на місяць: '), act: { earn: 1 } };
  const order = free <= 0.5 || a.f.start < -0.5 ? ['move', 'ask', 'debt', 'sub', 'hole', 'earn'] : free < inc * 0.05 ? ['ask', 'res', 'sub', 'hole', 'move', 'debt', 'earn'] : ['goal', 'ask', 'res', 'sub', 'hole', 'debt', 'move', 'earn'];
  const got = order.concat(['sub2', 'hole2']).filter(k => all[k] && (all[k].id !== a.skip || k === 'move' || k === 'goal')).map((k, i) => [k, rank(all[k].id), i]).sort((x, y) => x[1] - y[1] || x[2] - y[2]).map(x => x[0]).slice(0, FV_MIS);
  if (a.earn && got.indexOf('earn') < 0) got[Math.min(got.length, FV_MIS - 1)] = 'earn';
  return got.map(k => all[k]);
}

/** Дані для місій з таблиці. m: { rows, today, rules, types }, f і s: щойно пораховане. */
function fiveMisData_(ss, m, f, s, x) {
  const today = m.today, rows = m.rows, D = mainByLabel_(ss), tz = ss.getSpreadsheetTimeZone(), num = l => { const v = D(l); return typeof v === 'number' && isFinite(v) ? v : 0; };
  let moves = null;
  try { moves = periodMoves_(rows, today, planFlexFn_(m.rules, regDict_(ss).dict), tz); } catch (e) { moves = null; }
  if (moves) moves.periods = moves.periods.filter(p => p.key <= today);  // лише нинішній період: наступні ще зміняться
  const adv = advRules_(ss), subs = f.lines.filter(l => l.kind === 'must' && /підписк/i.test(l.cat || '')), rate = s.rate || 1;
  return { f: f, rest: s.sum && s.rate && s.have !== null ? round2_(Math.max(0, s.sum - s.have) * rate) : null, s: s, rows: rows, today: today, own: Math.max(0, num('Фокус-період: на кінець за планом') - adv.floor),
    payday: fivePayday_(rows, today), moves: moves, subs: subs, seen: x.seen || {}, skip: x.last && x.last.id || '', earn: Number(x.wk.slice(8)) <= 7, jar: s.jar || '' };
}

/** Чиста функція: «Минула місія: Вимкнути «Хмара»: 340 ₴ на місяць. Рядок ще ввімкнено». */
function fiveLast_(l) { return 'Минула місія: ' + l.text + (l.res ? '. ' + tgpCap1_(l.res) : ''); }

/** Чиста функція: чим закінчилась минула місія, за тим, що видно в таблиці. '' : не видно. */
function fiveResult_(p, s, rows, today, rules) {
  const a = p.act || {}, rule = n => (rules || []).find(r => r.name === n);
  if (a.hole) {
    const v = rows.filter(o => o.p && o.p.indexOf(a.hole) >= 0 && o.key >= p.d && o.key < addDays_(p.d, 7) && !isPlan_(o.e) && !isDone_(o.e)).reduce((n, o) => n + (o.e === STATUS_DRAFT ? Math.max(0, -Number((o.bank || [])[2]) || 0) : Number(o.o) || 0), 0);
    return money0_(v) + ' замість ' + money0_(a.week) + (v < a.week * 0.5 ? ' 👏' : '');
  }
  if (a.sub) { const r = rule(a.sub); return !r || !r.on ? 'вимкнено ✓' : 'рядок ще ввімкнено'; }
  if (a.debt) { const r = rule(a.debt); return !r || r.closed ? 'закрито ✓' : ''; }
  if (a.move) return 'перенесено ✓';
  if (a.ask) return rows.some(o => o.e === STATUS_WAIT && waitName_(o) === a.ask) ? 'ще чекаємо' : 'прийшли ✓';
  if (a.res && s && typeof p.res === 'number' && typeof s.res === 'number') { const d = round2_(s.res - p.res); return d > 0.5 ? 'у запасі +' + money0_(d) + ' ✓' : ''; }
  if (a.goal && s && typeof p.have === 'number' && s.have !== null) { const d = round2_(s.have - p.have); return d > 0.5 ? 'на меті +' + goalMoney_(d, s.cur) + ' ✓' : ''; }
  return '';
}

/** Обрати місію i (з аркуша чи відповіддю боту). Повторно ту саму: нічого; іншу: попередню знято. → { ok, text } */
function fivePick_(ss, i) {
  const x = fiveGet_(), y = (x.mis || [])[i];
  if (!y) return { ok: false, text: '' };
  if (x.pick && x.pick.i === i) return { ok: true, text: x.pick.short };
  if (x.pick) fiveUndo_(ss, x);
  const s = jsonProp_(PropertiesService.getDocumentProperties(), GOAL_PROP) || {}, today = todayKey_(ss), act = Object.assign({}, y.act);
  x.pick = { i: i, id: y.id, nm: y.nm, short: y.short, d: today, act: act, have: typeof s.have === 'number' ? s.have : null, res: typeof s.res === 'number' ? s.res : null };
  delete x.wait;
  if (act.move) {
    const rows = readJournal_(ss), j = ss.getSheetByName(JOURNAL), to = Utilities.parseDate(act.to, ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd');
    act.move = act.move.map(v => { const o = rows.find(r => isPlan_(r.e) && fiveRowKey_(r) === v.k); if (!o) return null; j.getRange(o.row, colNum_(JC.date)).setValue(to); return { k: fiveRowKey_(Object.assign({}, o, { key: act.to })), from: v.from }; }).filter(Boolean);
    PropertiesService.getDocumentProperties().setProperty('lastEdit', String(Date.now()));
  }
  fivePut_(x);
  try { goalDecide_(ss, y.short); } catch (e) { /* щоденник не критичний */ }
  try { fiveDrawMis_(ss.getSheetByName(GOAL_SHEET), x); } catch (e) { /* намалює наступний рахунок */ }
  return { ok: true, text: y.short };
}

/** Зняти вибір: перенесене повернути на свої дати. */
function fiveUndo_(ss, x) {
  const a = x.pick && x.pick.act || {};
  if (a.move && a.move.length) {
    const rows = readJournal_(ss), j = ss.getSheetByName(JOURNAL), tz = ss.getSpreadsheetTimeZone();
    a.move.forEach(v => { const o = rows.find(r => isPlan_(r.e) && fiveRowKey_(r) === v.k); if (o) j.getRange(o.row, colNum_(JC.date)).setValue(Utilities.parseDate(v.from, tz, 'yyyy-MM-dd')); });
    PropertiesService.getDocumentProperties().setProperty('lastEdit', String(Date.now()));
  }
  x.pick = null;
}

/** Дописати рішення в «Щоденник мети» (рядок сьогоднішнього дня; немає: новий). */
function goalDecide_(ss, text) {
  const sh = ss.getSheetByName(GOAL_LOG) || buildGoalLog_(ss), tz = ss.getSpreadsheetTimeZone(), today = todayKey_(ss), last = sh.getLastRow(), same = last > 1 && dateKey_(sh.getRange(last, 1).getValue(), tz) === today;
  const r = same ? last : last + 1;
  ensureSize_(sh, r + 20, 0);
  if (!same) sh.getRange(r, 1).setValue(Utilities.parseDate(today, tz, 'yyyy-MM-dd'));
  const was = String(sh.getRange(r, GOAL_LOG_COLS.length).getValue() || '');
  sh.getRange(r, GOAL_LOG_COLS.length).setValue(was ? was + '; ' + text : text);
}

/* ---------- аркуш ---------- */

/** Будова блоку: заголовок зі списком «коли», вісім запитань, «Це все», три місії. Викликає buildGoal_. */
function buildFive_(ss, sh) {
  const V = () => SpreadsheetApp.newDataValidation(), pair = r => sh.getRange(r, 1, 1, 2), x = fiveGet_();
  pair(GL.five).setValues([[FV_HEAD, FV_WHEN[x.when] ? x.when : FV_WHEN_DEF]]).setFontWeight('bold').setBackground(HDR_HEAD_BG).setFontColor(HDR_HEAD_FG);
  sh.getRange(GL.five, 2).setDataValidation(V().requireValueInList(Object.keys(FV_WHEN)).setAllowInvalid(false).build()).setFontWeight('normal').setHorizontalAlignment('right')
    .setNote('Коли починається новий тиждень і приходить тихе «П\'ять хвилин?». Змінити можна тут.');
  sh.getRange(GL.q, 1, FV_N, 2).setWrap(true).setVerticalAlignment('middle');
  sh.getRange(GL.q, 2, FV_N, 1).setBackground('#fff2cc').setHorizontalAlignment('left');
  sh.getRange(GL.q, GOAL_KEY, FV_N, 1).setNumberFormat('@');
  pair(GL.more).merge().setFontColor('#5f6368').setWrap(true);
  const box = r => sh.getRange(r, 1).setDataValidation(V().requireCheckbox().build()).setHorizontalAlignment('center').setBackground('#e6f4ea');
  box(GL.all).setValue(false); sh.getRange(GL.all, 2).setValue(FV_ALL).setFontWeight('bold');
  pair(GL.misHead).merge().setFontWeight('bold').setBackground('#f1f3f4'); sh.getRange(GL.misHead, 1).setValue(FV_MIS_HEAD);
  for (let i = 0; i < FV_MIS; i++) { const r = GL.mis + i * 2; pair(r).merge().setWrap(true).setVerticalAlignment('bottom'); box(r + 1).setValue(false); sh.getRange(r + 1, 2).setWrap(true).setFontColor('#5f6368').setVerticalAlignment('middle'); }
  pair(GL.pick).merge().setWrap(true).setFontColor('#188038');
  if (!x.wk) fivePut_(Object.assign(x, { wk: fiveWeek_(todayKey_(ss), hourNow_(ss), x.when), when: FV_WHEN[x.when] ? x.when : FV_WHEN_DEF }));
}

/** Позначка рядка в схованій колонці: ключ і список відповідей: інший список (нова дата зарплати): рядок оновити. */
function fiveTag_(q) { return q.key + (q.list ? '\t' + (q.mark || q.list.join('|')) : ''); }
/** Запитання q у рядок r (null: порожньо). types: категорії «Довідника» (для операції без категорії). */
function fiveRowPut_(sh, r, q, types) {
  const b = sh.getRange(r, 2), list = q && q.cats ? fiveCats_(types || {}, q.cats) : q && q.list;
  b.clearDataValidations();
  sh.getRange(r, 1, 1, 2).setValues([[q ? q.text : '', '']]);
  sh.getRange(r, GOAL_KEY).setValue(q ? fiveTag_(q) : '');
  if (list && list.length) b.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(list).setAllowInvalid(false).build());
  b.setNumberFormat(q && q.num ? '#,##0' : '@');
}
/** Чиста функція: закриті платежі, про які питаємо, кому віддати їхні гроші. s: стан мети */
function fiveFreed_(x, s) { const l = freedList_(s); return l.length ? (x.free || []).map(y => ({ name: y.name, per: y.per, list: l })) : []; }

/**
 * Показати запитання й місії (кінець goalSync_). m: { rows, rules, today, types, loans }, f, s: щойно пораховане. opt.force: перемалювати й тоді, коли ви
 * щойно відповідали (усі відповіді дано або «Це все»). Без цього список не рухається 10 хв після вашої правки: рядок не тікає з-під пальця.
 * opt.keep: відповіли на останнє й нового немає: «✓ …» з результатом лишаються на екрані до наступного рахунку.
 */
function fiveDraw_(ss, sh, m, f, s, opt) {
  if (!goalLaid_(sh)) return;
  const x = fiveGet_(), dp = PropertiesService.getDocumentProperties(), force = !!(opt && opt.force);
  // місії тижня; доки жодної не обрано, раз на день свіжі цифри (але не після повідомлення: номери в ньому мають лишитись тими самими)
  const sig = [s.date, s.plus, s.need].join('|'), open = !x.pick && !x.wait;
  if (f.lines.length && (!x.mis || (open && (x.misD !== m.today || force)) || x.misS !== sig)) {
    const d = fiveMisData_(ss, m, f, s, x);
    if (!x.mis || open) x.mis = fiveMissions_(d);
    else { const base = goalRun_(f, d.rest, null); x.mis = x.mis.map(y => misFresh_(y, f, d.rest, base)); }   // дата зрушила після вибору: ті самі місії, свіжий наслідок кожної
    x.misD = m.today; x.misS = sig;
    fivePut_(x);
  }
  fiveDrawMis_(sh, x);
  if (!force && Date.now() - Number(dp.getProperty(FV_EDIT_PROP) || 0) < FV_IDLE_MS) return;
  const cur = sh.getRange(GL.q, 1, FV_N, GOAL_KEY).getValues(), tags = cur.map(r => String(r[GOAL_KEY - 1] || '')), keys = tags.map(fiveKey_);
  const asks = x.done ? [] : fiveOrder_(keys, fiveAsk_({ rows: m.rows, today: m.today, start: startKey_(ss), noEnd: s.noEnd, loans: f.loans || [], sug: x.sug, payday: fivePayday_(m.rows, m.today),
    short: x.short, freed: fiveFreed_(x, s), mon: x.mon, holi: x.holi, bank: m.rows.some(o => o.bank && o.bank[0]), work: workFive_(ss, m.rows, m.today, m.types) }));
  const show = asks.slice(0, FV_N), stay = !!(opt && opt.keep) && !asks.length && !x.done;
  for (let i = 0; i < FV_N && !stay; i++) {
    const q = show[i], r = GL.q + i, same = q ? tags[i] === fiveTag_(q) && String(cur[i][0]) === q.text && cur[i][1] === '' : !tags[i] && cur[i][0] === '' && cur[i][1] === '';
    if (!same) fiveRowPut_(sh, r, q, m.types);
  }
  try { if (show.length) sh.autoResizeRows(GL.q, show.length); } catch (e) { /* висота не критична */ }
  if (!stay) goalRowsShow_(sh, 'q', GL.q, show.length, FV_N);
  const more = x.done ? '✓ Розібрано ' + dd_(x.done) + '. Наступне: ' + dd_(addDays_(x.wk, 7)) + '.' : asks.length > FV_N ? 'Ще ' + (asks.length - FV_N) + ': з\'являться, щойно відповісте на ці.' : asks.length ? 'Відповідь у жовтій клітинці, решту зробить таблиця.' : '✓ Нового немає.';
  if (String(sh.getRange(GL.more, 1).getValue()) !== more) sh.getRange(GL.more, 1).setValue(more);
  if (sh.getRange(GL.all, 1).getValue() !== !!x.done) sh.getRange(GL.all, 1).setValue(!!x.done);
  dp.setProperty('five_left', String(asks.length));
}

/** Місії: текст, наслідок, галочка; під ними обране або підсумок минулої. */
function fiveDrawMis_(sh, x) {
  const m = x.mis || [], cur = sh.getRange(GL.mis, 1, FV_MIS * 2 + 1, 2).getValues(), set = (r, c, v) => { if (cur[r - GL.mis][c - 1] !== v) sh.getRange(r, c).setValue(v); };
  for (let i = 0; i < FV_MIS; i++) {
    const r = GL.mis + i * 2, y = m[i], t = y ? (i + 1) + '. ' + y.text : i ? '' : 'Місії з\'являться, щойно на «' + REG_SHEET + '» будуть ваш дохід і платежі.';
    set(r, 1, t); set(r + 1, 2, y ? y.eff + '.' : ''); set(r + 1, 1, !!(x.pick && x.pick.i === i));
    if (String(cur[i * 2][0]) !== t) sh.setRowHeight(r, 10 + 18 * Math.max(1, Math.ceil(t.length / 52)));
  }
  try { if (m.some((y, i) => String(cur[i * 2 + 1][1]) !== y.eff + '.')) for (let i = 0; i < FV_MIS; i++) sh.autoResizeRows(GL.mis + i * 2 + 1, 1); } catch (e) { /* висота не критична */ }
  goalRowsShow_(sh, 'mis', GL.mis, Math.max(1, m.length * 2), FV_MIS * 2);
  const text = x.pick ? '✓ Місія тижня: ' + x.pick.short + '. Підсумок ' + dd_(addDays_(x.wk, 7)) + '.' : x.last ? fiveLast_(x.last) : m.length ? 'Поставте одну галочку.' : '';
  if (String(cur[FV_MIS * 2][0]) !== text) { sh.getRange(GL.pick, 1).setValue(text); sh.setRowHeight(GL.pick, 10 + 18 * Math.max(1, Math.ceil(text.length / 52))); }
}

/** Правка в блоці «П'ять хвилин» (goalEdit_). → true: оброблено */
function fiveEdit_(ss, sh, r0, r1, c0, c1) {
  if (r1 < GL.five || r0 > GL.pick) return false;
  const x = fiveGet_(), dp = PropertiesService.getDocumentProperties(), hit = (r, c) => r >= r0 && r <= r1 && c >= c0 && c <= c1;
  if (hit(GL.five, 2)) { const v = String(sh.getRange(GL.five, 2).getValue()); if (FV_WHEN[v]) { x.when = v; x.wk = [x.wk, fiveWeek_(todayKey_(ss), hourNow_(ss), v)].sort().pop(); fivePut_(x); } }
  let date = false, force = false, any = false, keep = false;
  for (let r = Math.max(r0, GL.q); r <= Math.min(r1, GL.q + FV_N - 1); r++) {
    if (!hit(r, 2)) continue;
    const key = fiveKey_(sh.getRange(r, GOAL_KEY).getValue()), v = sh.getRange(r, 2).getValue();
    if (!key || v === '' || v === null) continue;
    dp.setProperty(FV_EDIT_PROP, String(Date.now()));
    let a;
    try { a = fiveAnswer_(ss, key, v); } catch (e) { a = { ok: false, text: String(e && e.message || e).slice(0, 80) }; }
    const name = String(sh.getRange(r, 1).getValue()).split('\n')[0].replace(/^✓ |^⚠️ /, '');
    any = true;
    date = date || !!a.date;
    if (a.ok && a.next) fiveRowPut_(sh, r, a.next);                      // те саме питання йде далі: скільки, що ще
    else if (a.ok) { sh.getRange(r, GOAL_KEY).setValue(''); sh.getRange(r, 1).setValue('✓ ' + name + '\n' + a.text); }
    else { sh.getRange(r, 1).setValue('⚠️ ' + name + '\n' + a.text); sh.getRange(r, 2).setValue(''); }
  }
  if (any && !sh.getRange(GL.q, GOAL_KEY, FV_N, 1).getValues().some(r => String(r[0] || ''))) force = keep = true;      // відповіли на всі: наступні
  if (hit(GL.all, 1)) { const on = sh.getRange(GL.all, 1).getValue() === true, y = fiveGet_(); y.done = on ? todayKey_(ss) : ''; fivePut_(y); force = true; keep = false; }
  for (let i = 0; i < FV_MIS; i++) {
    const r = GL.mis + i * 2 + 1;
    if (!hit(r, 1)) continue;
    const on = sh.getRange(r, 1).getValue() === true, y = fiveGet_();
    if (on) { if (!fivePick_(ss, i).ok) sh.getRange(r, 1).setValue(false); }
    else if (y.pick && y.pick.i === i) { fiveUndo_(ss, y); fivePut_(y); fiveDrawMis_(sh, y); }
  }
  if (date || force) goalSync_(ss, null, { force: force, keep: keep }); else if (any) dp.setProperty('goal_due', '1');
  if (any) { try { soonPlan_(SORT_SOON_MS); } catch (e) { /* журнал упорядкує mbsTick */ } }
  return true;
}

/* ---------- перемоги ---------- */

/**
 * Чиста функція: чим порадувати: закрито борг, з'явився плюс, чверть, половина, три чверті мети. was і now: відбитки (goalSnap_), s0 і s: стани мети до й після,
 * closed: [назви закритих боргів], x: { mile: { мета: % }, plus: коли вже казали }. → { lines: [текст], mile, plus, freed: [{ name, per } закриті щомісячні платежі] }
 */
function goalNews_(was, now, s0, s, closed, x) {
  const out = { lines: [], mile: Object.assign({}, x.mile), plus: x.plus || '', freed: [] }, m = v => money0_(v);
  if (!was || !now || !s) return out;
  const sh = goalShift_(s0, s), near = sh && sh.days <= -GOAL_SHIFT_SAY && sh.days > -9999 ? ' ' + (sh.of === 'date' ? 'Мета' : 'Плюс') + ' ближче на ' + goalSpan_(-sh.days) + '.' : '';
  Object.keys(was.l || {}).filter(k => (was.l[k][1] === 1 || was.l[k][1] === 2) && !now.l[k] && closed.some(n => n.slice(0, 40) === k)).forEach((k, i) => {
    out.lines.push('🏆 «' + k + '» закрито.' + (was.l[k][1] === 1 ? ' ' + m(was.l[k][0]) + ' на місяць тепер ваші.' : '') + (i ? '' : near));
    if (was.l[k][1] === 1 && was.l[k][0] >= FREED_MIN) out.freed.push({ name: k, per: was.l[k][0] });
  });
  (s.all || []).filter(y => y.i >= 0 && y.done).forEach(y => { const b = ((s0 || {}).all || []).find(z => z.i === y.i && z.name === y.name); if (b && !b.done) out.lines.push('🎉 ' + y.name + ': зібрано! Її частка йде іншим цілям.'); });
  if (s.sum && s.name && s.have !== null) {
    const p = Math.floor(s.have / s.sum * 4 + 1e-9) * 25, had = out.mile[s.name];
    if (had === undefined) out.mile[s.name] = Math.min(100, p);         // перший рахунок: лише запам'ятати
    else if (p > had) { out.mile[s.name] = Math.min(100, p); out.lines.push(p >= 100 ? '🎉 ' + s.name + ': зібрано!' : '🎯 ' + s.name + ': ' + (p === 25 ? 'перша чверть' : p === 50 ? 'половина' : 'три чверті') + '. Є ' + goalMoney_(s.have, s.cur) + ' з ' + goalMoney_(s.sum, s.cur) + '.'); }
  }
  const minus = k => k === 'plus' || k === 'minus';
  if (s0 && minus(s0.kind) && s.kind === 'date' && (!x.plus || dayDiff_(s.d, x.plus) > 60)) { out.plus = s.d; out.lines.push('🌱 З\'явився плюс: щомісяця лишається ' + m(s.months[0].free) + '.' + (s.date && !s.far ? ' ' + s.name + ': ' + ymName_(s.date.slice(0, 7)) + '.' : '')); }
  return out;
}

/** Надіслати перемоги тихо (режим «Тиша» чи без бота: лише запам'ятати). */
function goalNewsSend_(ss, was, now, s0, s, closed) {
  const x = fiveGet_(), n = goalNews_(was, now, s0, s, closed, x);
  const free = freedList_(s).length ? n.freed.filter(y => s.months[0].free > y.per && !(x.free || []).some(z => z.name === y.name)) : [];   // кому віддати, питаємо лише тоді, коли є що ділити (58_Goals.gs)
  if (free.length) x.free = (x.free || []).concat(free).slice(-4);
  if (free.length || JSON.stringify(n.mile) !== JSON.stringify(x.mile || {}) || n.plus !== (x.plus || '')) { x.mile = n.mile; x.plus = n.plus; fivePut_(x); }
  if (!n.lines.length || !tgReady_() || ntSet_(ss).mode === NT_MODE.quiet) return;
  try { tgSend_(n.lines.map(esc_).join('\n')); } catch (e) { /* побачить у таблиці */ }
}
