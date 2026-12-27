/** 59_Payments.gs: «💳 Платежі»: що заплатити найближчим часом, усі платежі групами й архів (версія 1.1.0). Форми «Додати» й «Змінити» на тій самій вкладці: 57_Pay.gs. */

/*
 * Джерело правди й далі «Регулярні» (з версії 66 схована, працює як раніше): тут її рядки простими словами, по одному на платіж. Формул тут немає.
 *   Угорі: скільки ще платити до кінця місяця, найближча перемога, «Доповнити» (61_Fill.gs: рядки, де бракує цифри; немає таких, немає й групи), три найближчі платежі
 *     з галочкою «сплачено».
 *   Групи (PL_GROUPS): заголовок з кількістю й сумою на місяць, галочка в C розгортає. У рядку що, коли й до коли; жовта клітинка B це те, що можна змінити просто тут:
 *     борг: скільки лишилось сплатити (звірка з банком), решта: сума. 0: більше не плачу, рядок іде в архів. Слово разом з числом чи замість нього: нова назва.
 *   Архів: сплачено, закрито, вимкнено, минув строк «До» і те, що вже переїхало на «🗄 Закриті борги». Галочка повертає рядок назад.
 * На кожну групу сталий запас рядків (PL), зайві сховано: адреса групи не рухається, коли платежів більшає. Що розгорнуто й скільки рядків показано: властивість pay_vis.
 * D (схована): ключ рядка «вид|номер|назва» (plKey_), «!» попереду: рядок просить уваги. Номер міг змінитись, тоді шукаємо за назвою.
 */

const PL_PROP = 'pay_vis', PL_OFF_PROP = 'pay_off', PL_SHOW_PROP = 'reg_show', PL_MOVED_PROP = 'pay_moved', PL_OWN_PROP = 'pay_own', PL_YELLOW = '#fff2cc', PL_HOT = '#b06000', PL_OK = '#188038', PL_GONE = 'gone';
/** Рядок щойно став іншим: дотик чи цифра могли бути ще для попереднього. Скільки після цього перепитуємо. */
const PL_TAP_MS = 8000, PL_TYPE_MS = 20000;
/** Що означає жовта клітинка: види ключа, які можна правити. */
const PL_EDIT = ['near', 'left', 'pay', 'sum', 'sav', 'lim', 'fill', 'paidn', 'cat'];
/** Сюди пишуть слова: клітинка текстом, інакше «12.05» стало б датою. */
const PL_TEXT = ['fill', 'pay', 'cat'];

/* ---------- чисті функції ---------- */

/** Чиста функція: ключ зі схованої D: { kind, id (усе після виду), i (номер рядка), name, hot (просить уваги), n (після табуляції: скільки платежів усього) }. */
function plKey_(v) {
  const s = String(v || ''), hot = s.charAt(0) === '!', z = (hot ? s.slice(1) : s).split('\t'), t = z[0], a = t.indexOf('|'), id = a < 0 ? '' : t.slice(a + 1), b = id.indexOf('|');
  return Object.assign({ kind: a < 0 ? t : t.slice(0, a), id: id, i: b < 0 ? -1 : Number(id.slice(0, b)), name: b < 0 ? id : id.slice(b + 1), hot: hot }, z[1] ? { n: Number(z[1]) } : {});
}

/** Чиста функція: вигляд рядка за ключем: [тло B, формат B, колір A]. */
function plStyle_(v) {
  const k = plKey_(v), day = k.kind === 'lim' && k.name !== '-' ? '" · ' + (k.name ? dd_(k.name) : 'дата?') + '"' : '';
  return [PL_EDIT.indexOf(k.kind) >= 0 ? PL_YELLOW : '#ffffff', PL_TEXT.indexOf(k.kind) >= 0 ? '@' : k.n ? '0" з ' + k.n + '"' : '#,##0' + day, k.hot ? PL_HOT : k.kind === PL_GONE || k.n ? PL_OK : '#202124'];
}

/** Чиста функція: чи це той самий рядок, коли список оновився: платіж за назвою, ліміт і накопичення за номером, найближчий за датою й назвою (сума могла змінитись). */
function plSame_(v) {
  const k = plKey_(v);
  return k.kind === PL_GONE ? k.id : k.kind === '' ? '' : k.kind === 'near' ? 'near|' + k.id.split('~').filter((x, i) => i !== 1).join('~') : k.kind === 'info' ? 'info|' + k.id : k.kind === 'lim' || k.kind === 'sav' ? k.kind + '|' + k.i : (k.kind === 'arch' || k.kind === 'old' ? 'arch|' : 'pay|') + k.name;
}

/**
 * Чиста функція: новий список на місцях старого, доки ви правите: жоден рядок не з'їжджає з-під пальця, і цифра не потрапить у сусідній платіж. shown, want: [[текст, значення, ключ]].
 * Чого вже немає: на найближчих його місце бере наступний план (near), у групах стоїть gone(ключ): «✓ назва: в архіві». Нові в кінець. Порядок наведе повне оновлення (payDraw_).
 */
function plHold_(shown, want, near, gone) {
  const rest = want.slice(), out = shown.map(s => { const id = plSame_(s[2]), i = rest.findIndex(w => plSame_(w[2]) === id); return i < 0 ? null : rest.splice(i, 1)[0]; });
  return out.map((r, i) => r || (near && rest.length ? rest.shift() : plKey_(shown[i][2]).kind === PL_GONE ? shown[i] : [gone(shown[i]), '', PL_GONE + '|' + plSame_(shown[i][2])])).concat(rest);
}

/** Чиста функція: коли платіж: «5-го», «5-го ✓» (цього місяця сплачено), «⏰ 10.12» (прострочено), «раз на рік, 14 березня», «з 05.03» (ще не почався). */
function plWhen_(r, s, today) {
  if (s.over) return '⏰ ' + dd_(s.over);
  if (r.per !== REG_PER[0] && s.next) return (r.per === REG_PER[2] ? 'раз на рік, ' : 'раз на квартал, ') + Number(s.next.slice(8)) + ' ' + MONTHS_GEN[Number(s.next.slice(5, 7)) - 1];
  if (r.from && r.from.slice(0, 7) > today.slice(0, 7)) return 'з ' + dd_(r.from);
  return r.day + '-го' + (s.paidNow ? ' ✓' : '');
}

const PL_ARCH_HINT = 'Галочка повертає рядок у список';
/** Чиста функція: чому рядок уже в архіві: 'off' (вимкнено), 'paid' (сплачено чи закрито), 'to' (минув строк) або ''. s: стан рядка (regWanted_) */
function plGone_(r, s, today) { return !r.on ? 'off' : r.debt && (r.closed || (r.amt > 0 && s.left === 0)) ? 'paid' : !r.debt && r.to && r.to < today ? 'to' : ''; }

/**
 * Чиста функція: рядки «Регулярних» за групами вкладки. a: { every: regListAll_, state, types, today, rows (журнал), off: { назва: день, коли вимкнули }, old: plOld_, sav: savingsRows_,
 *   lims: regLimits_, limDay: { рядок: день }, wait: partsWait_, fill: fillState_ }
 * → { g: { група: { n (скільки платежів), per (₴ на місяць), rows: [[текст, значення, ключ]] } }, names: [чинні рядки для «Змінити»] }; група fill («Доповнити»): n без щойно доповнених
 */
function plGroups_(a) {
  const g = {}, names = [], arch = [], T = a.today, m = money0_, day4 = d => pad2_(d.day);
  [PL_FILL].concat(PL_GROUPS).forEach(x => { g[x[0]] = { n: 0, per: 0, up: 0, list: [] }; });
  // ord: порядок у групі; o.hot: колір (прострочено), o.info: рядок без платежу (ліміт)
  const put = (id, text, val, key, ord, o) => {
    const x = o || {}, q = g[id];
    if (!x.info) q.n++;
    q.list.push({ ord: (x.info ? '0' : '2') + ord, row: [nbsp_(text), val === null || val === undefined ? '' : val, (x.hot ? '!' : '') + key] });
  };
  // бракує цифри: рядок угорі, у «Доповнити», а у своїй групі лише рахується. x: [текст, значення, ключ, порядок, колір, щойно доповнено]
  const up = (id, x) => { g[id].n++; g[id].up++; put('fill', x[0], x[1], x[2], x[3], { hot: x[4] }); if (x[5]) g.fill.n--; };
  (a.lims || []).forEach(l => {
    const mono = l.row < REG_LIM_FIRST + 2, open = a.every.some(r => r.on && r.debt && !plGone_(r, a.state[r.i] || {}, T) && (l.row === REG_LIM_FIRST ? r.kind === RK.parts || r.kind === RK.inst : r.cash > 0));
    if (l.max === null && !(mono && (l.avail !== null || (open && l.row === REG_LIM_FIRST)))) return;
    const name = l.row === REG_LIM_FIRST ? 'Ліміт Mono на частини' : l.row === REG_LIM_FIRST + 1 ? 'Ліміт Mono: кредит готівкою' : l.name;
    put('debts', name + '\n' + (l.max === null ? 'скільки «Доступно» в Mono?' : l.over ? 'зайнято ' + m(l.used) + ' з ' + m(l.max) : mono && l.avail !== null ? 'доступно з ' + m(l.max) + (l.mismatch ? '; за таблицею ' + m(l.free) : '') : 'вільно ' + m(l.free) + ' з ' + m(l.max)),
      mono ? l.avail : '', mono ? 'lim|' + l.row + '|' + (l.avail === null ? '-' : (a.limDay || {})[l.row] || '') : 'info|' + l.row, pad2_(l.row), { info: true });
  });
  a.every.forEach(r => {
    if (!r.name || (r.ex && !r.on) || (r.name === GRACE_RULE && !(r.amt > 0))) return;      // приклади шаблону; комісії за грейс цього місяця немає
    const s = a.state[r.i] || {}, id = r.i + '|' + r.name, k = r.per === REG_PER[1] ? 1 / 3 : r.per === REG_PER[2] ? 1 / 12 : 1, pay = round2_(r.amt + r.fee), type = (a.types || {})[r.cat] || '', gone = plGone_(r, s, T);
    if (gone) {
      const paid = /^\d{4}-\d\d-\d\d$/.test(r.closed), day = gone === 'off' ? (a.off || {})[r.name] || '' : gone === 'to' ? r.to : paid ? r.closed : s.paidYm ? lastDayOf_(s.paidYm) : '';
      arch.push({ day: day, key: 'arch|' + id, per: r.budget ? r.amt : pay * k, text: r.name + '\n' + (gone === 'off' ? 'вимкнено' + (day ? ' ' + dmy_(day) : '') : gone === 'to' ? 'закінчилось ' + dmy_(day) : paid ? 'закрито ' + dmy_(day) :
        'сплачено' + (s.paidYm ? ' у ' + ymIn_(s.paidYm) + ' ' + s.paidYm.slice(0, 4) : '')) });
      return;
    }
    names.push(r.name);
    if (r.debt) {
      const lent = r.kind === RK.lent, to = lent ? 'in' : 'debts', F = a.fill || { seen: {}, done: {} }, miss = fillRow_(r, s, F.seen[r.name], F.done[r.name], F.keep);
      if (r.amt > 0 && !lent && !r.cash) g.debts.per += pay * k;
      if (miss) { up(to, miss); return; }
      put(to, r.name + (lent ? ' (мені винні)' : '') + '\n' + m(r.cash && s.nextAmt ? s.nextAmt : pay) + ' · ' + (r.cash && s.next ? 'до ' + dd_(s.next) : plWhen_(r, s, T)) +
        (!r.cash && s.last ? ' · до ' + ymGen_(s.last.slice(0, 7), T) : ''), s.left, 'left|' + id, (lent ? 'я' : '') + (s.last || '9') + r.name, { hot: !!s.over });
      return;
    }
    const to = r.budget ? 'buds' : TYPES_IN.indexOf(type) >= 0 ? 'in' : type === T_SAVE || type === T_RESERVE ? 'self' : 'bills', when = plWhen_(r, s, T), end = r.to ? ' · до ' + (r.to.slice(0, 7) === T.slice(0, 7) ? dd_(r.to) : ymGen_(r.to.slice(0, 7), T)) : '';
    g[to].per += r.budget && r.from && r.from > T ? 0 : r.amt * k;
    if (!r.cat) { up(to, [r.name + '\nяка категорія? Напр. «Підписки»', '', 'cat|' + id, '4' + r.name]); return; }
    if (!(r.amt > 0)) { up(to, [r.name + '\nскільки на місяць?', '', 'sum|' + id, '4' + r.name]); return; }
    if (r.budget) {
      const spent = budSpent_(r, a.rows, T).spent;
      put(to, r.name + ' · ' + (r.from && r.from > T ? when : spent > r.amt + 0.5 ? 'витрачено ' + m(spent) : 'ще є ' + m(r.amt - spent)) + end, r.amt, 'sum|' + id, String(1000 + r.i));
      return;
    }
    put(to, r.name + ' · ' + when + end, r.amt, (r.name === GRACE_RULE ? 'info|' : 'sum|') + id, (r.per === REG_PER[0] ? '0' + day4(r) : '1' + (s.next || '')) + r.name, { hot: !!s.over });
  });
  (a.wait || []).forEach(w => put('debts', w.name + '\n' + (w.monthly > 0 ? m(w.monthly) + ' на місяць · ' : '') + 'чекає вільного рядка', '', 'info|' + w.name, 'я' + w.name, { info: true, hot: true }));
  (a.sav || []).filter(x => x.where !== SAV_OFF).forEach(x => put('self', (x.where === SAV_JAR ? 'Банка «' + x.name + '»' : x.name) + (Number(x.goal) > 0 ? ' · з ' + m(x.goal) : ''), x.now === '' ? '' : Number(x.now) || 0,
    (x.where === SAV_JAR ? 'info|' : 'sav|') + x.row + '|' + x.name, 'я' + pad2_(x.row)));
  (a.old || []).forEach(x => arch.push({ day: x.day, key: 'old|' + x.row + '|' + x.name, per: x.per, text: x.name + '\n' + (x.closed ? 'закрито ' : 'в архіві з ') + (x.day ? dmy_(x.day) : 'давна') }));
  const max = PL.g.arch.max - 1, list = arch.map((x, i) => ({ x: x, i: i })).sort((p, q) => (p.x.day === q.x.day ? p.i - q.i : p.x.day > q.x.day ? -1 : 1)).map(p => p.x);
  g.arch.n = list.length;
  if (list.length) g.arch.list.push({ ord: '0', row: [PL_ARCH_HINT, '', 'info|'] });
  list.slice(0, list.length > max ? max - 1 : max).forEach((x, i) => g.arch.list.push({ ord: String(1000 + i), row: [nbsp_(x.text), x.per > 0 ? round2_(x.per) : '', x.key] }));
  if (list.length > max) g.arch.list.push({ ord: '9999', row: ['і ще ' + (list.length - max + 1) + ' давніших', '', 'info|'] });
  PL_GROUPS.filter(x => g[x[0]].up).forEach(x => { const q = g[x[0]]; q.list.push({ ord: '00', row: [nbsp_((q.up < q.n ? 'Ще ' + q.up : 'Усі ' + q.up) + ' угорі, у «Доповнити»'), '', 'info|fill'] }); });
  Object.keys(g).forEach(id => {
    g[id].rows = g[id].list.sort((x, y) => (x.ord < y.ord ? -1 : x.ord > y.ord ? 1 : 0)).map(x => x.row).slice(0, PL.g[id].max);
    g[id].per = Math.round(g[id].per); delete g[id].list;
  });
  return { g: g, names: names };
}

/** Чиста функція: невиконані плани витрат за датою, прострочені першими. Не беремо: надходження, «чекаємо», бюджети, гроші, що лишаються на картці, і між своїми. */
function plPlans_(rows, types) {
  const out = c => { const t = (types || {})[c] || ''; return TYPES_IN.indexOf(t) < 0 && t !== T_RESERVE && c !== CAT_OWN_MOVE; };
  return (rows || []).filter(o => isPlan_(o.e) && o.e !== STATUS_WAIT && !!o.key && Number(o.b) > 0 && !isBudPlan_(o) && out(o.c)).sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : Number(b.b) - Number(a.b)));
}

/** Чиста функція: два рядки вгорі. plans: plPlans_, win: goalWin_. → { month, win } */
function plTop_(plans, win, today) {
  const end = lastDayOf_(today.slice(0, 7)), l = plans.filter(o => o.key <= end), n = l.length, y = win && win.ym.slice(0, 4) !== today.slice(0, 4) ? ' ' + win.ym.slice(0, 4) : '';
  return { month: n ? 'До кінця місяця ще ' + n + ' ' + regPays_(n) + ', ' + money0_(l.reduce((a, o) => a + Number(o.b), 0)) : plans.length ? 'Цього місяця все сплачено ✓' : 'Платежів попереду немає',
    win: win ? tgpCap1_('у ' + ymIn_(win.ym)) + y + ' ' + (win.names.length > 1 ? 'закриються ' : 'закриється ') + namesText_(win.names, 2) + ': плюс ' + money0_(win.per) + ' на місяць' : '' };
}

/** Чиста функція: рядок найближчого плану: [текст, сума, ключ]. */
function plNear_(o, today) { const late = o.key < today; return [nbsp_((late ? '⏰ ' : '') + dd_(o.key) + ' · ' + fiveName_(o)), Number(o.b), (late ? '!' : '') + 'near|' + fiveRowKey_(o)]; }

/** Чиста функція: на скільки зрушила дата цілі між двома станами (goal_state): « Ціль ближче на 3 дні.» або ''. */
function plShift_(was, now) {
  const sh = goalShift_(was, now);
  if (!sh || !sh.days) return '';
  if (Math.abs(sh.days) >= 9999) return sh.days < 0 ? ' З\'явився плюс: ' + ymName_(now.plus) + '.' : ' Плюсу поки не видно.';
  return ' ' + (sh.of === 'date' ? 'Ціль ' : 'Плюс ') + (sh.days < 0 ? 'ближче' : 'далі') + ' на ' + goalSpan_(Math.abs(sh.days)) + '.';
}

/* ---------- дані з таблиці ---------- */

/** Закриті борги, що вже переїхали на «🗄 Закриті борги» (regArchive_) і їх не повернули: [{ row, name, day, closed (є дата «Закрито»), per }]. */
function plOld_(ss) {
  const a = ss.getSheetByName(REG_ARCH_SHEET), n = a ? a.getLastRow() - REG_ARCH_HEAD : 0, tz = ss.getSpreadsheetTimeZone(), day = v => { const k = dateKey_(v, tz); return /^\d{4}-\d\d-\d\d$/.test(k) ? k : ''; };
  if (n < 1) return [];
  return a.getRange(REG_ARCH_HEAD + 1, 1, n, REG_N + 1).getValues().map((r, i) => ({ row: REG_ARCH_HEAD + 1 + i, name: String(r[1]).trim(), back: String(r[0]).indexOf(PL_BACK) === 0, closed: !!day(r[colNum_(RC.closed)]), day: day(r[colNum_(RC.closed)]) || day(r[0]),
    per: round2_((Number(r[3]) || 0) + (Number(r[colNum_(RC.fee)]) || 0)) })).filter(x => x.name && !x.back);
}
const PL_BACK = '↩';                                                    // позначка в A рядка архіву: рядок повернули на «Регулярні»

/** Усе для вкладки. m: { rules, state, rows, today, types } із синхронізації планів; немає: порахувати. keep: ви щойно правили список */
function plData_(ss, m, keep) {
  if (!m) { const rows = readJournal_(ss), c = regCalc_(ss, rows); m = { rules: c.rules, state: c.w.state, rows: rows, today: c.today, types: catTypes_(ss) }; }
  const every = regListAll_(ss), dp = PropertiesService.getDocumentProperties(), calc = { rules: m.rules, w: { state: m.state }, loans: every.filter(r => regLoanBlank_(r) && r.on && !r.closed) };
  const plans = plPlans_(m.rows, m.types), top = plTop_(plans, goalWin_(goalLines_(m.rules, m.state, m.types, m.today), m.today), m.today), off = plOffDays_(dp, every, m.today);
  let lims = [];
  try { lims = regLimits_(ss, calc); } catch (e) { /* ліміти: наступного разу */ }
  const x = plGroups_({ every: every, state: m.state, types: m.types, today: m.today, rows: m.rows, off: off, old: plOld_(ss), sav: savingsRows_(ss), lims: lims, limDay: jsonProp_(dp, REG_LIM_DAY) || {}, wait: partsWait_(),
    fill: fillState_(dp, every, m.state, m.rows, m.today, keep) });
  const own = JSON.stringify(plOwn_(m.rows).map(x => planRuleOf_(x.d)).filter((n, i, l) => l.indexOf(n) === i));
  if (own !== (dp.getProperty(PL_OWN_PROP) || '[]')) dp.setProperty(PL_OWN_PROP, own);
  return { top: top, near: plans.slice(0, PL_NEAR).map(o => plNear_(o, m.today)), g: x.g, names: x.names, used: every.filter(r => r.name && !(r.ex && !r.on)).length };
}

/** Дні, коли рядки вимкнули: { назва: 'рррр-мм-дд' або '' (вимкнено ще до цієї вкладки) }: на самих «Регулярних» дати біля «ні» немає. */
function plOffDays_(dp, every, today) {
  const was = jsonProp_(dp, PL_OFF_PROP), now = {};
  every.filter(r => r.name && !r.on && !r.ex).forEach(r => { now[r.name] = was ? (r.name in was ? was[r.name] : today) : ''; });
  const s = JSON.stringify(now);
  if (s !== dp.getProperty(PL_OFF_PROP) && s.length < 8500) dp.setProperty(PL_OFF_PROP, s);
  return now;
}

/* ---------- аркуш ---------- */

function plVis_() { const v = jsonProp_(PropertiesService.getDocumentProperties(), PL_PROP) || {}; return { n: v.n || {}, open: v.open || {}, was: v.was || {} }; }

/** Показати рядки за станом v: n (скільки рядків у групі), open (що розгорнуто), was (скільки показано зараз: без змін аркуша не чіпаємо). */
function plVisPut_(sh, v) {
  const rows = (key, r0, n, max) => { if (v.was[key] === n) return; if (n) sh.showRows(r0, n); if (n < max) sh.hideRows(r0 + n, max - n); v.was[key] = n; };
  const group = id => { const p = PL.g[id], pre = p.hint ? 1 : 0, n = Math.min(v.n[id] || 0, p.max); rows(id, p.head, n ? 1 + (v.open[id] ? pre + n : 0) : 0, 1 + pre + p.max); };
  rows('undo', PL.undo, v.n.undo ? 1 : 0, 1);
  group('fill');
  rows('near', PL.nearHead, v.n.near ? v.n.near + 1 : 0, PL_NEAR + 1);
  rows('all', PL.allHead, PL_GROUPS.some(x => v.n[x[0]] > 0) ? 1 : 0, 1);
  PL_GROUPS.forEach(x => group(x[0]));
  rows('ch', PY.which, v.open.ch ? PY.go - PY.which + 1 : 0, PY.go - PY.which + 1);
  if (v.was.add !== (v.open.add ? 1 : 0)) {
    if (v.open.add) { sh.showRows(PY.kind, PY.add - PY.kind + 1); payForm_(sh, PAY_KINDS.find(k => k.name === String(sh.getRange(PY.kind, 2).getValue())) || PAY_KINDS[0]); }
    else sh.hideRows(PY.kind, PY.add - PY.kind + 1);
    v.was.add = v.open.add ? 1 : 0;
  }
  PropertiesService.getDocumentProperties().setProperty(PL_PROP, JSON.stringify(v));
}

/** Рядки want ([текст, значення, ключ]) з рядка r0, решту до max порожніми; лише змінене, одним записом A…D: текст і ключ не розійдуться. box: з якого рядка в C галочка (−1: немає). cur: A…D аркуша */
function plPut_(sh, r0, want, max, cur, box) {
  const chk = i => (box >= 0 && i >= box ? false : ''), next = Array.from({ length: max }, (x, i) => (want[i] ? [want[i][0], want[i][1], chk(i), want[i][2]] : ['', '', chk(i), ''])), old = cur.slice(r0 - 1, r0 - 1 + max), b = bandOf_(next, old);
  if (!b) return;
  const n = b[1] - b[0] + 1, part = next.slice(b[0], b[1] + 1), st = bandOf_(part.map(r => plStyle_(r[3])), old.slice(b[0], b[1] + 1).map(r => plStyle_(r[3])));
  sh.getRange(r0 + b[0], 1, n, PAY_KEY).setValues(part);
  if (!st) return;
  const s = part.slice(st[0], st[1] + 1).map(r => plStyle_(r[3])), at = c => sh.getRange(r0 + b[0] + st[0], c, s.length, 1);
  at(2).setBackgrounds(s.map(x => [x[0]])).setNumberFormats(s.map(x => [x[1]]));
  at(1).setFontColors(s.map(x => [x[2]]));
}

/**
 * Оновити вкладку: після синхронізації планів (m: plData_) чи самостійно. 10 хв після вашої правки рядки стоять на своїх місцях (plHold_): ви саме йдете списком згори вниз. Далі: повний порядок.
 */
function payDraw_(ss, m) {
  const sh = ss.getSheetByName(PAY_SHEET), dp = PropertiesService.getDocumentProperties();
  if (!sh || (!payLaid_(sh) && codeNew_())) return;                       // іншу версію вкладки ставить крок таблиці
  if (!payLaid_(sh)) {                                                    // рядок видалили чи вставили: вкладка стає як була, вписане у форму лишається
    buildPay_(ss);
    try { if (modOn_('backup') && dp.getProperty('prot') === 'on') applyProtection_(ss); } catch (e) { /* захист не критичний */ }
  }
  const hold = Date.now() - Number(dp.getProperty(PAY_EDIT_PROP) || 0) < FV_IDLE_MS, x = plData_(ss, m, hold), room = 'Показати «' + REG_SHEET + '»: ' + PL_RARE + '. Рядків ' + x.used + ' з ' + (REG_LAST - REG_FIRST + 1);
  payNames_(sh, x.names);
  // усе пораховано: тепер прочитати вкладку й одразу записати, щоб не затерти ваш дотик
  const cur = sh.getRange(1, 1, PL.end - 1, PAY_KEY).getValues(), v = plVis_(), moved = [], undo = payUndoLine_(sh, dp), arch = x.g.arch.rows.map(r => plSame_(r[2]));
  const line = (r, t) => { if (String(cur[r - 1][0]) !== t) payText_(sh, r, t); };
  const gone = s => { const k = plKey_(s[2]), n = String(s[0]).split('\n')[0]; return nbsp_(k.kind === 'near' ? '✓ ' + n.replace(/^⏰\s*/, '') : k.kind === 'arch' || k.kind === 'old' ? PL_BACK + ' ' + k.name + ': знову в списку' : '✓ ' + (k.name || n) + (arch.indexOf('arch|' + k.name) >= 0 ? ': в архіві' : ': прибрано')); };
  const put = (id, r0, rows, max, box) => {
    const shown = cur.slice(r0 - 1, r0 - 1 + Math.min(v.n[id] || 0, max)).map(r => [r[0], r[1], r[3]]), end = s => (id === 'fill' ? gone(s).replace(': прибрано', '') : gone(s));   // доповнене не прибрали: воно тепер у своїй групі
    const want = hold && shown.length ? plHold_(shown, rows, id === 'near', end).slice(0, max) : rows;
    shown.forEach((s, i) => { if (plSame_(s[2]) !== plSame_(want[i] ? want[i][2] : '')) moved.push(r0 + i); });
    plPut_(sh, r0, want, max, cur, box);
    v.n[id] = want.length;
  };
  line(PL.month, nbsp_(x.names.length ? x.top.month : PAY_FIRST)); line(PL.win, nbsp_(x.top.win));
  if (!undo && String(cur[PL.res - 1][0]) !== PAY_HINT && Date.now() - Number(dp.getProperty(PAY_SAY_PROP) || 0) >= FV_IDLE_MS) { payText_(sh, PL.res, PAY_HINT); sh.getRange(PL.res, 1).setFontColor('#5f6368'); }
  if (!x.names.length && v.open.add === undefined) { v.open.add = 1; sh.getRange(PY.head, 3).setValue(true); }   // платежів ще немає: форма одразу розгорнута
  v.n.undo = undo ? 1 : 0;
  put('near', PL.near, x.near, PL_NEAR, 0);
  [PL_FILL].concat(PL_GROUPS).forEach(z => {
    const id = z[0], q = x.g[id], p = PL.g[id], h = id === 'fill' ? [fillHead_(q.n), ''] : [z[1] + ' · ' + q.n, id === 'arch' || !(q.per > 0) ? '' : q.per];
    v.open[id] = cur[p.head - 1][2] === true ? 1 : 0;                      // джерело правди: галочка на вкладці
    if (id === 'fill' && !q.rows.length && !v.open.fill) { v.open.fill = 1; sh.getRange(p.head, 3).setValue(true); }   // усе доповнено: група зникла; наступна нова покупка: знову розгорнута
    if (bandOf_([h], [cur[p.head - 1].slice(0, 2)])) sh.getRange(p.head, 1, 1, 2).setValues([h]);
    put(id, p.first, q.rows, p.max, id === 'arch' ? 1 : -1);
  });
  if (moved.length) dp.setProperty(PL_MOVED_PROP, JSON.stringify({ t: Date.now(), rows: moved }));
  if (String(sh.getRange(PY.show, 1).getValue()) !== room) sh.getRange(PY.show, 1).setValue(room);
  plVisPut_(sh, v);
}
const PL_RARE = 'як часто, хто, назва в банку, ліміт';

/** Галочка заголовка групи чи форми: розгорнути або згорнути; «Показати «Регулярні»». Журналу не читаємо: має бути швидко. → true: це була вона */
function plToggle_(ss, sh, hit) {
  const on = r => sh.getRange(r, 3).getValue() === true, h = [PL_FILL].concat(PL_GROUPS).map(x => [x[0], PL.g[x[0]].head]).concat([['add', PY.head], ['ch', PY.chHead]]).filter(x => hit(x[1], x[1], 3));
  if (h.length) { const v = plVis_(); h.forEach(x => { v.open[x[0]] = on(x[1]) ? 1 : 0; delete v.was[x[0]]; }); plVisPut_(sh, v); return true; }
  if (!hit(PY.show, PY.show, 3)) return false;
  regShow_(ss, on(PY.show));
  return true;
}

/** «Регулярні» на виду чи сховані: вибір запам'ятовує властивість reg_show (модуль «🗂 Усі аркуші» показує їх теж). */
function regShow_(ss, on) {
  const dp = PropertiesService.getDocumentProperties();
  if (on) dp.setProperty(PL_SHOW_PROP, '1'); else dp.deleteProperty(PL_SHOW_PROP);
  sheetShow_(ss, REG_SHEET, regShown_(ss));
}
function regShown_(ss, all) { return (all === undefined ? modOn_('service') : all) || PropertiesService.getDocumentProperties().getProperty(PL_SHOW_PROP) === '1' || !ss.getSheetByName(PAY_SHEET); }

/* ---------- правки в списку ---------- */

/** Рядок «Регулярних» за ключем: той самий номер і назва, інакше за назвою (спершу чинний). → рядок regListAll_ або undefined */
function plRule_(ss, k) { const l = regListAll_(ss).filter(r => r.name === k.name); return l.find(r => r.i === k.i) || l.find(r => r.on && !r.closed) || l[0]; }

/** Рядок «↩ Скасувати» вгорі: остання зміна, доки їй немає двох днів. → чи є що скасовувати */
function payUndoLine_(sh, dp) {
  const last = jsonProp_(dp, PAY_PROP), t = last && Date.now() - last.t < PAY_UNDO_MS ? '↩ Скасувати: ' + last.text : '';
  payText_(sh, PL.undo, t);
  return !!t;
}
const PAY_UNDO_MS = 48 * 3600 * 1000;

/** Запам'ятати останню зміну для «↩ Скасувати». */
function payLast_(x) { PropertiesService.getDocumentProperties().setProperty(PAY_PROP, JSON.stringify(Object.assign(x, { t: Date.now() }))); }

/** Правлені рядки списку, прочитані ще до черги: ключ саме того рядка, який ви бачили. → { a (перший рядок), v (A…D), one, tick, cell, moved (рядки, які щойно стали іншими: дотик міг бути ще для попереднього) } або null */
function plRead_(sh, e) {
  const r0 = e.range.getRow(), r1 = e.range.getLastRow(), c0 = e.range.getColumn(), c1 = e.range.getLastColumn(), a = Math.max(r0, PL.g.fill.first), n = Math.min(r1, PL.end - 1) - a + 1;
  if (n < 1 || (c0 > 3 || c1 < 2)) return null;
  const mv = jsonProp_(PropertiesService.getDocumentProperties(), PL_MOVED_PROP) || { t: 0, rows: [] }, age = Date.now() - mv.t, v = sh.getRange(a, 1, n, PAY_KEY).getValues(), one = n === 1 && r0 === r1 && c0 === c1, col = c0 - 1;
  // вписане вами беремо з самої правки: оновлення вкладки могло вже повернути в клітинку стару цифру
  if (one && e.value !== undefined && (col === 2 || goalSum_(e.value).v !== null || typeof v[0][col] !== 'number' || PL_TEXT.indexOf(plKey_(v[0][PAY_KEY - 1]).kind) >= 0)) v[0][col] = col === 2 ? String(e.value).toUpperCase() === 'TRUE' : e.value;
  return { a: a, v: v, one: one, old: e.oldValue, tick: c0 <= 3 && c1 >= 3, cell: c0 <= 2 && c1 >= 2, moved: age < (c1 >= 3 ? PL_TAP_MS : PL_TYPE_MS) ? mv.rows : [] };
}

/**
 * Правка в найближчих і групах: жовта клітинка (B) чи галочка (C). z: plRead_.
 * → { ok, text, sync (перерахувати плани), tell (сказати, що з датою цілі), draw (лише перемалювати) } або { quiet: true }: борг звірено, решту порахує найближчий запуск
 */
function plEdit_(ss, sh, z, today) {
  const res = [];
  z.v.forEach((x, i) => {
    const r = z.a + i, k = plKey_(x[3]), tick = z.tick && x[2] === true, back = t => ({ ok: false, text: t, draw: true });
    if (!k.kind || (!tick && !z.cell)) return;
    if (z.moved.indexOf(r) >= 0 && (tick || x[1] !== '')) { if (tick) sh.getRange(r, 3).setValue(false); res.push(back('Список щойно оновився: гляньте на рядок і повторіть.')); return; }
    if (tick) {
      const got = k.kind === 'near' ? plPaid_(ss, k.id) : k.kind === 'arch' ? plBack_(ss, k, today) : k.kind === 'old' ? plBackOld_(ss, k, today) : null;
      if (got && got.ok) sh.getRange(r, 1, 1, PAY_KEY).setValues([[nbsp_(k.kind === 'near' ? '✓ ' + String(x[0]).replace(/^⏰\s*/, '') : PL_BACK + ' ' + k.name + ': знову в списку'), k.kind === 'near' ? x[1] : '', false, PL_GONE + '|' + plSame_(x[3])]]);
      else sh.getRange(r, 3).setValue(false);
      if (got) res.push(got);
      return;
    }
    const val = x[1], zero = val === 0 || String(val).trim() === '0';
    if (k.kind === 'arch' && val !== '') { res.push(plOwe_(ss, k, val, today)); return; }
    if (PL_EDIT.indexOf(k.kind) < 0) { if (String(val) !== '' || (z.one && z.old !== undefined)) res.push(back('Це рахує таблиця: повернув, як було.')); return; }
    if (val === '') { res.push(back('Порожнє не записую. Більше не платите: впишіть 0.')); return; }
    const quick = { fill: plFill_, paidn: plPaidN_, pay: plLoan_, left: plLeft_, cat: plCat_ }[k.kind];
    if (quick && (!zero || k.kind === 'paidn')) {                          // відповідь одразу в рядку, решту рахує запуск за хвилину: можна йти списком далі
      const t = quick(ss, k, val, today);
      if (t.row) plRowPut_(sh, r, t.row, t.mark);
      else if (t.bad) plRowPut_(sh, r, ['⚠️ ' + String(x[0]).split('\n')[0].replace(/^(⚠️|✓) /, '') + '\n' + t.bad, null, String(x[3])], PL_HOT);
      if (t.ok && r < PL.nearHead) plFillHead_(sh);
      if (t.calc && (jsonProp_(PropertiesService.getDocumentProperties(), GOAL_PROP) || {}).sum) t.text += ' Дату цілі порахую за хвилину.';
      res.push(t);
      return;
    }
    res.push(k.kind === 'near' ? plOnce_(ss, k.id, val, zero) : k.kind === 'lim' ? plLimit_(ss, k, val, today) : k.kind === 'sav' ? plSaving_(ss, k, val) : plSum_(ss, k, val, zero, today));
  });
  const loud = res.filter(x => !x.quiet);
  if (!loud.length) return res.length ? res[res.length - 1] : null;
  return loud.length === 1 ? loud[0] : { ok: loud.some(x => x.ok), sync: loud.some(x => x.sync), draw: true, text: loud.filter(x => x.ok).length + ' з ' + loud.length + ' записано. ' + loud[loud.length - 1].text };
}

/** Рядок списку одразу після відповіді: x: [текст, значення (null: не чіпати), ключ]; mark: колір тексту, доки не перемалюється весь список. */
function plRowPut_(sh, r, x, mark) {
  const k = String(x[2]), st = plStyle_(k);
  if (x[1] !== null) sh.getRange(r, 2).setBackground(st[0]).setNumberFormat(st[1]).setValue(x[1]);
  sh.getRange(r, 1).setValue(nbsp_(x[0])).setFontColor(mark || st[2]);
  sh.getRange(r, PAY_KEY).setValue(mark && k.charAt(0) !== '!' ? '!' + k : k);      // колір стане звичайним разом з новим текстом (plPut_ міняє вигляд за ключем)
}
/** Заголовок «Доповнити» одразу після відповіді: скільки ще рядків чекає. */
function plFillHead_(sh) {
  const p = PL.g.fill, v = sh.getRange(p.first, 1, p.max, PAY_KEY).getValues();
  sh.getRange(p.head, 1).setValue(fillHead_(v.filter(r => PL_EDIT.indexOf(plKey_(r[PAY_KEY - 1]).kind) >= 0 && (r[1] === '' || String(r[0]).indexOf('⚠️') === 0)).length));
}

/** Нова сума рядка (жовта клітинка групи): звичайний платіж, бюджет, дохід; борг без платежу; 0: більше не плачу. */
function plSum_(ss, k, val, zero, today) {
  const r = plRule_(ss, k), x = goalSum_(val);
  if (!r) return { ok: false, text: 'Цей рядок уже змінився: оновлюю список.', draw: true };
  if (zero) return Object.assign(payDo_(ss, { act: PAY_DO.close, rule: r }, today), { sync: true, tell: true });
  if (x.v === null) return { ok: false, text: '«' + k.name + '»: напишіть суму числом.', draw: true };
  if (Math.abs(x.v - r.amt - (r.debt ? r.fee : 0)) < 0.005) return { quiet: true, ok: true };
  return Object.assign(payDo_(ss, { act: PAY_DO.sum, rule: r, val: x.v }, today), { sync: true, tell: true });
}

/**
 * Плани рядка, у яких ви самі змінили суму чи дату лише цього місяця (REG_KEEP_PROP: що хотів скрипт): щоб «Скасувати» повернуло й це, а не суму з «Регулярних».
 * name: лише цей рядок (без неї усі). → [{ d (коментар), key, b, c, g, id, sig, wait (план «⏳ чекаємо») }]
 */
function plOwn_(rows, name) {
  const keep = jsonProp_(PropertiesService.getDocumentProperties(), REG_KEEP_PROP) || {}, tag = name === undefined ? REG_TAG : REG_TAG + name + ':';
  return rows.filter(o => (o.e === STATUS_REG || o.e === STATUS_WAIT) && String(o.d).indexOf(tag) === 0)
    .map(o => { const id = md5Short_(String(o.d).split(' · ')[0]).slice(0, 12); return Object.assign({ d: o.d, key: o.key, b: Number(o.b), c: o.c, g: o.g, id: id, sig: keep[id] }, o.e === STATUS_WAIT ? { wait: 1 } : {}); })
    .filter(x => x.sig && x.sig !== x.key + '|' + round2_(x.b)).slice(0, name === undefined ? 99 : 6);
}
/** Те саме для звірки боргу: журнал читаємо, лише коли в цього боргу справді є такий план (назви пише payDraw_): звірка має бути швидка. */
function plOwnOf_(ss, name) { return (jsonProp_(PropertiesService.getDocumentProperties(), PL_OWN_PROP) || []).indexOf(name) >= 0 ? plOwn_(readJournal_(ss), name) : []; }
/** Повернути їх: наявний план отримує вашу суму й дату, прибраний з'являється знову; синхронізація планів їх лишить. */
function plOwnBack_(ss, own) {
  if (!(own || []).length) return;
  const dp = PropertiesService.getDocumentProperties(), keep = jsonProp_(dp, REG_KEEP_PROP) || {}, rows = readJournal_(ss), j = ss.getSheetByName(JOURNAL);
  own.forEach(x => {
    const o = rows.find(r => (r.e === STATUS_REG || r.e === STATUS_WAIT) && r.d === x.d), at = o ? o.row : payJournal_(ss, x.key, x.b, x.c, x.d, x.wait ? STATUS_WAIT : STATUS_REG);
    if (o) j.getRange(at, 1, 1, 2).setValues([[Utilities.parseDate(x.key, ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd'), x.b]]); else if (at && x.g) j.getRange(at, 7).setValue(x.g);
    keep[x.id] = x.sig;
  });
  dp.setProperty(REG_KEEP_PROP, JSON.stringify(keep));
}

/** План журналу за ключем найближчого (fiveRowKey_). */
function plPlan_(ss, id) { return readJournal_(ss).find(o => isPlan_(o.e) && fiveRowKey_(o) === id); }

/** «Сплачено» на найближчому: «☑ план виконано», як у «Журналі». */
function plPaid_(ss, id) {
  const o = plPlan_(ss, id), j = ss.getSheetByName(JOURNAL), dp = PropertiesService.getDocumentProperties();
  if (!o) return { ok: false, text: 'Цього плану в «' + JOURNAL + '» вже немає: оновлюю.', draw: true };
  const own = plOwn_([o], planRuleOf_(o.d));
  j.getRange(o.row, colNum_(JC.status)).setValue(STATUS_DONE);
  payLast_({ kind: 'plan', own: own, day: o.key, cat: o.c, d: String(o.d).split(' · ')[0], done: 1, was: o.e, text: '«' + fiveName_(o) + '» ' + dd_(o.key) + ': сплачено' });
  dp.setProperties({ reg_edit: String(Date.now()), lastEdit: String(Date.now()) });
  return { ok: true, sync: true, text: '✓ «' + fiveName_(o) + '» ' + dd_(o.key) + ', ' + money0_(o.b) + ': сплачено.' };
}

/** Інша сума найближчого плану: лише цього разу. */
function plOnce_(ss, id, val, zero) {
  const o = plPlan_(ss, id), v = goalSum_(val).v, dp = PropertiesService.getDocumentProperties();
  if (!o) return { ok: false, text: 'Цього плану в «' + JOURNAL + '» вже немає: оновлюю.', draw: true };
  if (zero || v === null) return { ok: false, text: zero ? 'Уже сплатили: галочка праворуч. Пропустити: «Змінити» внизу.' : '«' + fiveName_(o) + '»: напишіть суму числом.', draw: true };
  if (Math.abs(v - Number(o.b)) < 0.005) return { quiet: true, ok: true };
  ss.getSheetByName(JOURNAL).getRange(o.row, 2).setValue(v);
  payLast_({ kind: 'plan', day: o.key, cat: o.c, d: String(o.d).split(' · ')[0], sum: Number(o.b), text: '«' + fiveName_(o) + '» ' + dd_(o.key) + ': ' + money0_(v) });
  dp.setProperties({ reg_edit: String(Date.now()), lastEdit: String(Date.now()) });
  return { ok: true, sync: true, text: '✓ «' + fiveName_(o) + '» ' + dd_(o.key) + ': цього разу ' + money0_(v) + '. Щомісячну суму міняють у групі.' };
}

/** «Доступно в Mono» (ліміт): на «Регулярні», з днем; загального ліміту ще немає: доступне плюс зайняте. */
function plLimit_(ss, k, val, today) {
  const sh = ss.getSheetByName(REG_SHEET), zero = val === 0 || String(val).trim() === '0', v = zero ? 0 : goalSum_(val).v, a = sh.getRange(k.i, colNum_(RL.max)), b = sh.getRange(k.i, colNum_(RL.avail)), cells = [[k.i, colNum_(RL.avail), b.getValue()]];
  if (v === null) return { ok: false, text: 'Ліміт: напишіть суму числом.', draw: true };
  b.setValue(v); regLimitDay_(sh, k.i, today);
  const l = regLimits_(ss).find(x => x.row === k.i), used = l ? l.used : 0;
  if (a.getValue() === '') { cells.push([k.i, colNum_(RL.max), '']); a.setValue(round2_(v + used)); }
  payLast_({ kind: 'raw', cells: cells, text: '«Доступно» ' + money0_(v) });
  PropertiesService.getDocumentProperties().setProperty('reg_edit', String(Date.now()));
  const max = Number(a.getValue()) || 0, off = round2_(max - used - v);
  return { ok: true, draw: true, text: '✓ Доступно в Mono: ' + money0_(v) + '.' + (Math.abs(off) >= 1 ? ' За таблицею вільно ' + money0_(max - used) + ': звірте, скільки лишилось за боргами.' : '') };
}

/** Скільки на депозиті чи в іншому накопиченні (банки Mono пише імпорт). */
function plSaving_(ss, k, val) {
  const sh = ss.getSheetByName(REG_SHEET), zero = val === 0 || String(val).trim() === '0', v = zero ? 0 : goalSum_(val).v, c = sh.getRange(k.i, colNum_(RS.now)), u = sh.getRange(k.i, colNum_(RS.upd));
  if (v === null) return { ok: false, text: '«' + k.name + '»: напишіть суму числом.', draw: true };
  if (String(sh.getRange(k.i, colNum_(RS.name)).getValue()).trim() !== k.name) return { ok: false, text: 'Цей рядок уже змінився: оновлюю список.', draw: true };
  payLast_({ kind: 'raw', cells: [[k.i, colNum_(RS.now), c.getValue()]], text: '«' + k.name + '» ' + money0_(v) });
  c.setValue(v); u.setValue(new Date());
  PropertiesService.getDocumentProperties().setProperties({ goal_due: '1', reg_edit: String(Date.now()) });
  return { ok: true, sync: true, tell: true, text: '✓ «' + k.name + '»: ' + money0_(v) + '.' };
}

/** «Повернути» з архіву: знову ввімкнено, без «Закрито» й минулого «До». Борг, за яким сплачено все, повертає лише нова цифра (plOwe_). */
function plBack_(ss, k, today, quiet) {
  const r = plRule_(ss, k), sh = ss.getSheetByName(REG_SHEET), tz = ss.getSpreadsheetTimeZone(), cells = [];
  if (!r) return { ok: false, text: 'Цей рядок уже змінився: оновлюю список.', draw: true };
  const set = (col, v, was) => { sh.getRange(REG_FIRST + r.i, col).setValue(v); cells.push([REG_FIRST + r.i, col, was]); };
  if (!r.on) set(9, MOD_YES, MOD_NO);
  if (r.debt && r.closed) set(colNum_(RC.closed), '', r.closed);
  if (!r.debt && r.to && r.to < today) set(7, '', r.to);
  if (!cells.length && !quiet) return { ok: false, text: '«' + r.name + '»: сплачено все. Винні ще: впишіть поруч, скільки.', draw: true };
  if (r.debt && !quiet) {                                                // борг закрили датою, а за розрахунком сплачено все: без цифри він одразу повернувся б в архів
    const s = regCalc_(ss, null, today).w.state[r.i] || {};
    if (s.left === 0) { cells.forEach(c => sh.getRange(c[0], c[1]).setValue(plCell_(c[2], tz))); return { ok: false, text: '«' + r.name + '»: сплачено все. Винні ще: впишіть поруч, скільки.', draw: true }; }
  }
  payLast_({ kind: 'raw', name: r.name, cells: cells, text: '«' + r.name + '» повернуто з архіву' });
  PropertiesService.getDocumentProperties().setProperties({ reg_edit: String(Date.now()), lastEdit: String(Date.now()) });
  return { ok: true, sync: true, tell: true, text: PL_BACK + ' «' + r.name + '» знову в списку.' };
}

/** Число поруч з боргом в архіві: стільки ще винні. Борг повертається в список зі звіркою. */
function plOwe_(ss, k, val, today) {
  const r = plRule_(ss, k), v = goalSum_(val).v;
  if (!r || !r.debt) return { ok: false, text: r ? 'Щоб повернути рядок, поставте галочку.' : 'Цей рядок уже змінився: оновлюю список.', draw: true };
  if (v === null) return { ok: false, text: '«' + k.name + '»: напишіть, скільки ще винні, числом.', draw: true };
  const prev = regBankAll_(PropertiesService.getDocumentProperties())[r.name] || null;
  plBack_(ss, k, today, true);
  const last = jsonProp_(PropertiesService.getDocumentProperties(), PAY_PROP) || {}, t = fiveAnswer_(ss, 'left|' + r.name, v);
  if (!t.ok) return { ok: false, text: '«' + r.name + '»: ' + t.text + '.', draw: true };
  payLast_({ kind: 'bank', name: r.name, prev: prev, cells: last.cells || [], text: '«' + r.name + '»: лишилось ' + money0_(v) });
  return { ok: true, sync: true, tell: true, text: PL_BACK + ' «' + r.name + '» знову в списку: лишилось ' + money0_(v) + '.' };
}

/** «Повернути» рядок, що вже переїхав на «🗄 Закриті борги»: копія у вільний рядок «Регулярних»; в архіві лишається з позначкою. */
function plBackOld_(ss, k, today) {
  const a = ss.getSheetByName(REG_ARCH_SHEET), sh = ss.getSheetByName(REG_SHEET), v = a && k.i <= a.getLastRow() ? a.getRange(k.i, 1, 1, REG_N + 1).getValues()[0] : null;
  if (!v || String(v[1]).trim() !== k.name) return { ok: false, text: 'Цей рядок уже змінився: оновлюю список.', draw: true };
  if (plRule_(ss, k)) return { ok: false, text: 'Рядок «' + k.name + '» вже є в списку.', draw: true };
  const at = regRoomRead_(sh).room[0];
  if (!at) return { ok: false, text: payFull_() };
  if (at.ex) regRowClear_(sh, at.i);
  const row = v.slice(1, 1 + REG_IN_N);
  row[8] = MOD_YES; row[9] = ''; row[colNum_(RC.closed) - 1] = '';
  if (row[6] && dateKey_(row[6], ss.getSpreadsheetTimeZone()) < today) row[6] = '';
  sh.getRange(REG_FIRST + at.i, 1, 1, REG_IN_N).setValues([row]);
  a.getRange(k.i, 1).setValue(PL_BACK + ' повернуто ' + dmy_(today));
  payLast_({ kind: 'reg', name: k.name, arch: k.i, text: '«' + k.name + '» повернуто з архіву' });
  PropertiesService.getDocumentProperties().setProperties({ reg_edit: String(Date.now()), lastEdit: String(Date.now()) });
  return { ok: true, sync: true, tell: true, text: PL_BACK + ' «' + k.name + '» знову в списку.' };
}

/** Значення для «Скасувати»: день 'рррр-мм-дд' знову датою. */
function plCell_(v, tz) { return typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) ? Utilities.parseDate(v, tz, 'yyyy-MM-dd') : v; }

/** Скасувати зміну, зроблену в списку (payUndo_). last: kind 'raw' (клітинки «Регулярних»), 'bank' (звірка боргу), 'plan' (рядок журналу). → '' або що завадило */
function plUndo_(ss, last) {
  const sh = ss.getSheetByName(REG_SHEET), tz = ss.getSpreadsheetTimeZone(), dp = PropertiesService.getDocumentProperties();
  if (last.kind === 'plan') {
    const j = ss.getSheetByName(JOURNAL), o = readJournal_(ss).find(y => y.key === last.day && y.c === last.cat && String(y.d).split(' · ')[0] === last.d && (last.done ? isDone_(y.e) : isPlan_(y.e)));
    if (!o) return 'Рядок у «' + JOURNAL + '» вже змінено: поправте його там.';
    if (last.done) j.getRange(o.row, colNum_(JC.status)).setValue(last.was); else if (last.back) j.getRange(o.row, 1).setValue(Utilities.parseDate(last.back, tz, 'yyyy-MM-dd')); else j.getRange(o.row, 2).setValue(last.sum);
    return '';
  }
  if (last.name && !regListAll_(ss).some(r => r.name === last.name)) return 'Такого платежу вже немає.';
  if (last.kind === 'bank' || (last.kind === 'fill' && last.prev !== undefined)) {
    const all = regBankAll_(dp);
    if (last.prev) all[last.name] = last.prev; else delete all[last.name];
    dp.setProperty(REG_BANK_KEY, JSON.stringify(all));
  }
  (last.cells || []).forEach(c => {
    // рядок міг переїхати від сортування «Регулярних»: шукаємо за назвою; ліміти й накопичення стоять на місці
    const r = last.name ? (regListAll_(ss).find(y => y.name === last.name && REG_FIRST + y.i === c[0]) || regListAll_(ss).find(y => y.name === last.name)) : null;
    sh.getRange(r ? REG_FIRST + r.i : c[0], c[1]).setValue(plCell_(c[2], tz));
  });
  let name = last.name;
  if (last.kind === 'fill') {                                            // «Доповнити» й «нова назва» (61_Fill.gs)
    const r = regListAll_(ss).find(y => y.name === last.name);
    if (last.note) sh.getRange(REG_FIRST + r.i, 1).setNote(last.note);
    if (last.was && last.was !== last.name) name = regRename_(ss, r, last.was);
  }
  if (name) { const mem = fillGet_(dp); if (last.had) mem.done[name] = last.had; else delete mem.done[name]; fillPut_(dp, mem); }   // рядок «Доповнити»: як був до цієї відповіді
  return '';
}
