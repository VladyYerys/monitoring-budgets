/** 55_Work.gs: «💼 Робота»: друга робота окремо: хто, скільки й коли винен, межа на матеріали, скільки вона дає чистими (версія 0.9.1). */

/*
 * Модуль «💼 Друга робота» (типово «ні»): вмикається галочкою на «🎯 Моя мета» або в «🚀 Підключенні», крок 5. Усе лише клітинками, тож працює з телефона.
 *   Нове завдання: що або для кого, матеріали (ваші гроші), заробіток, коли заплатять. Відповідь одразу: чи в межі на матеріали й що станеться з датою мети,
 *         якщо заплатять і якщо ні. «Додати»: завдання в списку, а в «Журналі» рядок «⏳ чекаємо» з тегом [Робота]: видно, але в прогноз не йде.
 *   Гроші прийшли: операцію банку з категорією «Гроші за роботу» таблиця сама додає до завдання, коли сумніву немає (та сама сума, його назва в описі чи
 *         воно єдине); інакше питає в «П'яти хвилинах». Спершу рахуються свої за матеріали, решта заробіток. Усе прийшло: завдання закрито.
 *   Чистими: гроші за роботу мінус «Матеріали для роботи», середнє останніх повних місяців. Матеріали не «життя»: у дату мети й у темп «як зараз» не йдуть.
 * Джерело правди: рядок завдання тут і операції журналу з його тегом. Рядок «⏳ чекаємо» веде скрипт; пересунули його дату в «Журналі»: дата тут теж.
 * Що вже бачили, пам'ятає властивість work: { sig: { назва: 'дата|сума' рядка журналу }, got: { назва: скільки прийшло }, no: [операції без завдання] }.
 */

const WS = { wait: '⏳ чекаємо', came: '✓ прийшли', cash: '💵 готівкою', off: '✕ скасовано' };
const WORK_N = 20, WORK_PROP = 'work', WORK_EVE_PROP = 'eve', WORK_KEEP = 45, WORK_BACK = 60, WORK_EARLY = 7, WORK_NET = 3, WORK_EVE = [20, 23];   // рядків; закриті тримаємо 45 днів; операції за 60 днів, за тиждень до завдання; чистими за 3 місяці; вечір
/** Рядки аркуша й колонки списку (H…J сховані: назва в журналі, коли додано, коли закрито; «a» попереду: закрив скрипт). */
const WK = { title: 1, big: 2, split: 3, next: 4, bar: 5, net: 6, goal: 7, form: 9, what: 10, mat: 11, earn: 12, due: 13, say: 14, add: 15, head: 17, list: 18, rules: 39, cap: 40, want: 41, note: 42 };
const WC = { name: 1, rest: 2, due: 3, state: 4, mat: 5, earn: 6, got: 7, key: 8, added: 9, closed: 10 };
const WORK_HEADS = ['Завдання', 'Ще винні', 'Чекаємо до', 'Стан', 'Матеріали', 'Заробіток', 'Прийшло'];
const WORK_OFFER = '💼 Є друга робота чи замовлення: вести окремо', WORK_ON = '💼 Друга робота: вкладка «' + WORK_SHEET + '»', WORK_PICK = '💼 ', WORK_NONE = 'без завдання';
const WORK_CATS = [[CAT_WORK_OUT, T_SPEND, '💼 Робота'], [CAT_WORK_IN, T_IN, '💵 Надходження', '', MINE_IN]];

/* ---------- чисті функції ---------- */

/** Назва завдання з коментаря журналу «[Робота] Назва · …» або ''. */
function workTagOf_(d) { return String(d).indexOf(WORK_TAG) === 0 ? String(d).slice(WORK_TAG.length).split(' · ')[0].trim() : ''; }
function workName_(s) { return String(s === null || s === undefined ? '' : s).replace(/\s*·\s*/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40); }

/** Сума не рветься на два рядки: «1 400 $» з нерозривними пробілами. */
function nbsp_(s) { return String(s).replace(/(\d) (?=\d{3}(?!\d)|[₴$€%])/g, '$1\u00a0'); }
/** «Коли заплатять»: як goalDay_, а ще «31.01» без року: найближчий такий день (до двох місяців тому: ще цей рік). */
function workDay_(x, tz, today) {
  const m = /^\s*(\d{1,2})[.\/](\d{1,2})\.?\s*$/.exec(typeof x === 'string' ? x : '');
  if (!m) return goalDay_(x, tz);
  const at = y => goalDay_(m[1] + '.' + m[2] + '.' + y, tz), y = Number(today.slice(0, 4)), k = at(y);
  return k && k < addDays_(today, -60) ? at(y + 1) : k;
}

/** Скільки прийшло за кожне завдання: операції журналу з його тегом (факти й чернетки з банку). */
function workGot_(rows) {
  const by = {};
  rows.forEach(o => { const n = o.blank ? '' : workTagOf_(o.d); if (n && !isPlan_(o.e) && !isDone_(o.e) && Number(o.b)) by[n] = round2_((by[n] || 0) + Number(o.b)); });
  return by;
}

/** Завдання з порахованим: got (прийшло), total, open, rest (ще винні), own (з них свої за матеріали). */
function workCalc_(tasks, by) {
  return tasks.map(t => {
    const got = by[t.name] || 0, total = round2_(t.mat + t.earn), open = t.state !== WS.came && t.state !== WS.off;
    return Object.assign({}, t, { got: got, total: total, open: open, rest: open ? round2_(Math.max(0, total - got)) : 0, own: open ? round2_(Math.max(0, t.mat - got)) : 0 });
  });
}

/** Сума операції «за роботу» чи «матеріали»: факт або чернетка з банку. */
function workSum_(o) { return isPlan_(o.e) || isDone_(o.e) || o.blank ? 0 : o.e === STATUS_DRAFT ? Math.abs(Number((o.bank || [])[2]) || Number(o.b) || 0) : Number(o.m) === 1 ? 0 : Number(o.b) || 0; }

/** Скільки цього місяця вже в матеріалах: більше з двох: витрачено (категорія) чи заплановано в завданнях, доданих цього місяця. */
function workUsed_(rows, tasks, today) {
  const ym = today.slice(0, 7), spent = rows.filter(o => o.c === CAT_WORK_OUT && String(o.key).slice(0, 7) === ym && o.key <= today).reduce((a, o) => a + workSum_(o), 0);
  return Math.max(round2_(spent), round2_(tasks.filter(t => t.state !== WS.off && String(t.added).slice(0, 7) === ym).reduce((a, t) => a + t.mat, 0)));
}

/** Чистими на місяць: гроші за роботу мінус матеріали, середнє повних місяців (до трьох) від першого руху; повного ще немає: цей місяць, n 0. → { per, n } або null */
function workNet_(rows, today) {
  const by = {}, ym0 = today.slice(0, 7);
  rows.forEach(o => { const s = o.c === CAT_WORK_IN ? 1 : o.c === CAT_WORK_OUT ? -1 : 0, v = s && o.key && o.key <= today ? workSum_(o) : 0; if (v) by[o.key.slice(0, 7)] = (by[o.key.slice(0, 7)] || 0) + s * v; });
  const first = Object.keys(by).sort()[0], v = [];
  if (!first) return null;
  for (let ym = prevYm_(ym0), k = 0; k < WORK_NET && ym >= first; k++, ym = prevYm_(ym)) v.push(by[ym] || 0);
  return v.length ? { per: Math.round(v.reduce((a, b) => a + b, 0) / v.length), n: v.length } : { per: Math.round(by[ym0] || 0), n: 0 };
}

/** Завдання, за які ще можуть прийти гроші: відкриті й ті, де ви сказали «прийшли на картку», а операції з банку ще немає. left: скільки. */
function workDue_(tasks) { return tasks.filter(t => (t.open ? t.rest > 0 : t.state === WS.came && t.closed.charAt(0) === 'm' && t.total - t.got > 0.5)).map(t => Object.assign({ left: round2_(t.total - t.got) }, t)); }
/** За яке завдання прийшли гроші (сума b, слова опису says)? Одне таке: воно; сумнів: null. l: workDue_ */
function workPickTask_(l, b, says) {
  const one = a => (a.length === 1 ? a[0] : null);
  return one(l.filter(t => Math.abs(t.left - b) <= 1)) || one(l.filter(t => planWordHits_(t.name, says) > 0 && b <= t.left + 1)) || (l.length === 1 && b <= l[0].left + 1 ? l[0] : null);
}

/** Відповідь на нове завдання, доки ви його вписуєте. a: { name, mat, earn, due, today, cap, used, f, rest (goalRun_), goal (є мета) } → { ok, text } */
function workSay_(a) {
  if (!a.mat && !a.earn) return { ok: false, text: 'Впишіть матеріали, заробіток і дату: тут буде видно, чи це в межі й що станеться з метою.' };
  const out = [], left = a.cap - a.used - a.mat;
  if (a.mat > 0) out.push('Матеріали ' + money0_(a.mat) + (!a.cap ? '.' : left >= 0 ? ': у межі, на місяць лишиться ' + money0_(left) + '.' : ': понад межу на ' + money0_(-left) + '. Попросіть частину наперед.'));
  if (a.goal) {
    const base = goalRun_(a.f, a.rest, null), yes = misEffect_(a.f, a.rest, base, { once: a.earn }), no = misEffect_(a.f, a.rest, base, { once: -a.mat });
    if (base.date) out.push('Заплатять: ' + (yes.days < 0 ? 'мета ближче на ' + goalSpan_(-yes.days) : 'мета на місці') + (a.mat > 0 ? '. Не заплатять: ' + (no.days > 0 ? 'далі на ' + goalSpan_(no.days) : 'теж на місці') : '') + '.');
    else if (a.earn > 0) out.push('Заплатять: ' + money0_(a.earn) + ' ваші, одразу на мету чи на борг.');
  } else if (a.earn > 0) out.push('Заробіток ' + money0_(a.earn) + (a.mat > 0 ? ', коли свої повернуться.' : '.'));
  if (!a.earn) out.push('Заробітку не вписано: повернуться лише свої.');
  const no = !a.name ? 'Впишіть, що або для кого.' : !a.due ? 'Впишіть, коли чекаєте гроші.' : '';
  out.push(no || (a.due < a.today ? 'Дата вже минула: перевірте.' : 'Беремо? Поставте галочку.'));
  return { ok: !no, text: out.join(' ') };
}

/** Тексти вгорі вкладки. x: { tasks (workCalc_), used, cap, net, want: { v, cur, rate }, f, rest, goal, today } */
function workTexts_(x) {
  const open = x.tasks.filter(t => t.open && t.rest > 0), sum = k => round2_(open.reduce((a, t) => a + t[k], 0)), wait = sum('rest'), own = sum('own'), m = money0_;
  const t = { title: '💼 Друга робота', big: open.length ? 'Чекаємо ' + m(wait) : x.tasks.length ? 'Усі розрахувались ✓' : 'Додайте перше завдання', split: '', next: '', bar: '', net: '', goal: '', wait: wait };
  if (open.length) t.split = own > 0.5 ? 'Свої назад ' + m(own) + (wait - own > 0.5 ? ' · заробіток ' + m(wait - own) : ', заробітку в цьому немає') : 'Свої вже повернулись, далі лише заробіток.';
  const by = open.filter(y => y.due).sort((a, b) => (a.due < b.due ? -1 : 1)), late = by.filter(y => y.due < x.today), one = by[0];
  if (late.length) t.next = '⏰ Дата минула: ' + late.slice(0, 2).map(y => '«' + y.name + '» ' + m(y.rest) + ', чекали ' + dd_(y.due)).join('; ') + '. Прийшли чи нова дата?';
  else if (one) t.next = 'Найближче: ' + dd_(one.due) + ' «' + one.name + '», ' + m(one.rest) + '.';
  else if (open.length) t.next = 'Впишіть, коли чекаєте гроші: «' + open[0].name + '».';
  if (x.cap > 0) { const p = x.used / x.cap, k = Math.min(10, Math.round(p * 10)); t.bar = '▰'.repeat(k) + '▱'.repeat(10 - k) + ' матеріали цього місяця: ' + m(x.used) + ' з ' + m(x.cap) + (p > 1 ? '. Далі краще передоплатою.' : ''); }
  else if (x.used > 0) t.bar = 'Матеріали цього місяця: ' + m(x.used) + '. Межу можна вписати внизу.';
  const w = x.want && x.want.v ? { t: goalMoney_(x.want.v, x.want.cur), v: x.want.cur === '₴' ? x.want.v : round2_(x.want.v * (x.want.rate || 0)) } : null, n = x.net;
  if (n) t.net = (n.per >= 0 ? 'Чистими ' + (n.n ? '≈ ' + m(n.per) + ' на місяць (за ' + monthsN_(n.n) + ')' : m(n.per) + ' цього місяця') : 'Поки вклали на ' + m(-n.per) + (n.n ? ' на місяць' : '') + ' більше, ніж прийшло') +
    (w && w.v ? (n.per >= w.v ? '. Бажані ' + w.t + ' є ✓' : '. До бажаних ' + w.t + ' бракує ' + m(w.v - Math.max(0, n.per))) : '') + '.';
  if (x.goal) {
    const base = goalRun_(x.f, x.rest, null), far = r => !r.date || ymDiff_(r.date.slice(0, 7), x.today.slice(0, 7)) > GOAL_FAR, name = r => ymName_(r.date.slice(0, 7)), out = [];
    const a = n && n.per > 0 && n.n ? goalRun_(x.f, x.rest, { income: n.per }) : null, b = w && w.v && !(n && n.n && n.per >= w.v) ? goalRun_(x.f, x.rest, { income: w.v }) : null;
    if (a && !far(a)) out.push('З такою роботою мета: ' + name(a) + (far(base) ? '' : ' замість ' + ymGen_(base.date.slice(0, 7), '')));
    if (b && !far(b)) out.push((out.length ? 'з ' : 'З ') + w.t + ' на місяць: ' + name(b));
    if (out.length) t.goal = out.join(', ') + '.';
  }
  return t;
}

/* ---------- аркуш ---------- */

/** Усе вписане. → { tasks: [{ i, name, due, state, mat, earn, key, added, closed }], form: { name, mat, earn, due }, cap, want: { v, cur } } */
function workRead_(sh, tz, today) {
  const v = sh.getRange(WK.list, 1, WORK_N, WC.closed).getValues(), f = sh.getRange(WK.what, 2, 4, 1).getValues().map(r => r[0]), r = sh.getRange(WK.cap, 2, 2, 2).getValues(), n = x => goalSum_(x).v || 0, c = String(r[1][1] || '').trim();
  const s = x => String(x === null || x === undefined ? '' : x), states = Object.keys(WS).map(k => WS[k]);
  return {
    tasks: v.map((x, i) => ({ i: i, name: workName_(x[0]), raw: s(x[0]), due: workDay_(x[WC.due - 1], tz, today), state: states.indexOf(s(x[WC.state - 1])) >= 0 ? s(x[WC.state - 1]) : '', mat: n(x[WC.mat - 1]), earn: n(x[WC.earn - 1]),
      key: s(x[WC.key - 1]), added: s(x[WC.added - 1]), closed: s(x[WC.closed - 1]) })).filter(t => t.name),
    form: { name: workName_(f[0]), mat: n(f[1]), earn: n(f[2]), due: workDay_(f[3], tz, today) }, cap: n(r[0][0]), want: { v: n(r[1][0]), cur: GOAL_CUR.indexOf(c) >= 0 ? c : GOAL_CUR[1] } };
}

/** Вкладка «💼 Робота»: будова й вигляд; вписане лишається. */
function buildWork_(ss) {
  const sh = ensureSize_(sheetOf_(ss, WORK_SHEET), WK.note + 3, WC.closed), V = () => SpreadsheetApp.newDataValidation(), three = r => sh.getRange(r, 1, 1, 3);
  sh.getRange(1, 1, WK.goal + 1, WORK_HEADS.length).setBackground(DK.tile).setFontColor(DK.text).setVerticalAlignment('middle').setWrap(true);
  for (let r = WK.title; r <= WK.goal; r++) { three(r).merge(); if (r > WK.big && sh.getRange(r, 1).getValue() === '') sh.setRowHeight(r, 8); }
  three(WK.title).setFontSize(16).setFontWeight('bold'); three(WK.big).setFontSize(20).setFontWeight('bold'); three(WK.net).setFontColor(DK.muted); three(WK.goal).setFontColor(DK.muted);
  const head = (r, w) => sh.getRange(r, 1, 1, w).setFontWeight('bold').setBackground(HDR_HEAD_BG).setFontColor(HDR_HEAD_FG);
  head(WK.form, WORK_HEADS.length); sh.getRange(WK.form, 1).setValue('➕ Нове завдання');
  sh.getRange(WK.what, 1, 4, 1).setValues([['Що або для кого'], ['Матеріали, мої гроші'], ['Заробіток'], ['Коли заплатять']]).setFontWeight('bold');
  for (let r = WK.what; r <= WK.due; r++) sh.getRange(r, 2, 1, 2).merge();
  sh.getRange(WK.what, 2, 4, 2).setBackground('#fff2cc').setHorizontalAlignment('left');
  sh.getRange(WK.mat, 2, 2, 1).setNumberFormat('#,##0'); sh.getRange(WK.due, 2).setNumberFormat('dd.mm.yyyy').setNote('Дата, «31.01» чи «січень 2027». Не прийдуть до цього дня: «П\'ять хвилин» спитають нову.');
  three(WK.say).merge().setWrap(true).setFontColor('#5f6368').setVerticalAlignment('middle');
  sh.getRange(WK.add, 1).setDataValidation(V().requireCheckbox().build()).setHorizontalAlignment('center').setBackground('#e6f4ea').setValue(false);
  sh.getRange(WK.add, 2).setValue('Додати').setFontWeight('bold');
  head(WK.head, WORK_HEADS.length).setValues([WORK_HEADS]);
  const col = (c, r0, n) => sh.getRange(r0 || WK.list, c, n || WORK_N, 1);
  [WC.name, WC.due, WC.state, WC.mat, WC.earn].forEach(c => col(c).setBackground('#fff2cc'));
  [WC.rest, WC.mat, WC.earn, WC.got].forEach(c => col(c).setNumberFormat('#,##0'));
  col(WC.due).setNumberFormat('dd.mm.yyyy'); col(WC.name).setWrap(true); col(WC.rest).setFontWeight('bold');
  sh.getRange(WK.list, 2, WORK_N, WORK_HEADS.length - 1).setHorizontalAlignment('center').setVerticalAlignment('middle');
  sh.getRange(WK.list, WC.key, WORK_N, 3).setNumberFormat('@');
  col(WC.state).setDataValidation(V().requireValueInList(Object.keys(WS).map(k => WS[k])).setAllowInvalid(false).build())
    .setNote('«' + WS.came + '»: на картку (операція прийде з банку) · «' + WS.cash + '»: таблиця запише надходження сама · «' + WS.off + '»: більше не чекаєте.');
  head(WK.rules, WORK_HEADS.length); sh.getRange(WK.rules, 1).setValue('Мої правила');
  sh.getRange(WK.cap, 1, 2, 1).setValues([['Межа на матеріали, на місяць'], ['Хочу чистими, на місяць']]).setFontWeight('bold').setWrap(true);
  sh.getRange(WK.cap, 2, 2, 1).setBackground('#fff2cc').setNumberFormat('#,##0').setHorizontalAlignment('left');
  sh.getRange(WK.want, 3).setBackground('#fff2cc').setDataValidation(V().requireValueInList(GOAL_CUR).setAllowInvalid(false).build()).setHorizontalAlignment('left');
  if (sh.getRange(WK.want, 3).getValue() === '') sh.getRange(WK.want, 3).setValue(GOAL_CUR[1]);
  three(WK.note).merge().setWrap(true).setFontColor('#5f6368');
  sh.getRange(WK.note, 1).setValue('Покупкам для роботи ставте категорію «' + CAT_WORK_OUT + '», грошам за неї «' + CAT_WORK_IN + '». Спершу рахуються свої за матеріали, решта заробіток. Гроші, які ще не прийшли, у «мої», прогноз і дату мети не йдуть.');
  sh.setColumnWidth(1, 170); sh.setColumnWidths(2, WORK_HEADS.length - 1, 100); sh.setRowHeight(WK.note, 80);
  try { sh.setHiddenGridlines(true); } catch (e) { /* вигляд не критичний */ }
  try { sh.hideColumns(WC.key, sh.getMaxColumns() - WC.key + 1); } catch (e) { /* службові колонки: сховані */ }
  return sh;
}
/** Будова саме цієї версії? */
function workLaid_(sh) { return !!sh && [[WK.form, '➕ Нове завдання'], [WK.head, WORK_HEADS[0]], [WK.rules, 'Мої правила']].every(x => String(sh.getRange(x[0], 1).getValue()) === x[1]); }

/** Модуль увімкнули чи вимкнули (42_Modules.gs). */
function workApply_(ss, on) {
  const had = !!ss.getSheetByName(WORK_SHEET);
  if (on) {
    const cats = dictAddCats_(ss, WORK_CATS).filter(x => x.indexOf('⚠️') === 0);
    if (!workLaid_(ss.getSheetByName(WORK_SHEET))) buildWork_(ss);
    if (!had) { try { sheetAt_(ss, WORK_SHEET, 2); } catch (e) { /* порядок вкладок не критичний */ } }
    PropertiesService.getDocumentProperties().setProperties({ goal_due: '1', reg_edit: String(Date.now()) });
    try { if (modOn_('backup') && PropertiesService.getDocumentProperties().getProperty('prot') === 'on') applyProtection_(ss); } catch (e) { /* захист не критичний */ }
    sheetShow_(ss, WORK_SHEET, true);
    workSwitch_(ss);
    return 'увімкнено ✓: вкладка «' + WORK_SHEET + '»' + (cats.length ? '. ' + cats.join('; ') : '');
  }
  sheetShow_(ss, WORK_SHEET, false);
  workSwitch_(ss);
  return 'вимкнено: вкладку сховано, завдання лишаються';
}

/** Галочка й напис на «🎯 Моя мета». wait: скільки чекаємо (відомо: показати). */
function workSwitch_(ss, wait) {
  const sh = ss.getSheetByName(GOAL_SHEET);
  if (!sh || !goalLaid_(sh)) return;
  const on = modOn_('work'), c = sh.getRange(GL.work, 1, 1, 2), v = c.getValues()[0], text = !on ? WORK_OFFER : WORK_ON + (wait > 0 ? ', чекаємо ' + money0_(wait) : '');
  if (v[0] !== on) sh.getRange(GL.work, 1).setValue(on);
  if (v[1] !== text) sh.getRange(GL.work, 2).setValue(text);
}
/** Галочка на «🎯 Моя мета» (goalEdit_): увімкнути чи вимкнути модуль. */
function workToggle_(ss, on) {
  const b = modBlock_(ss), i = MODS.findIndex(m => m.id === 'work');
  if (!b || !modHas_(ss, 'work')) { modSet_(ss, 'work', on); workApply_(ss, on); } else { b.sh.getRange(b.first + i, 2).setValue(on ? MOD_YES : MOD_NO); modulesApply_(ss, false); }
  if (on) workSync_(ss);
}

/* ---------- журнал ---------- */

/** Операція банку: гроші за завдання name. Категорія, тег, статус. o міняє на місці. */
function workLink_(j, o, name) {
  const note = WORK_TAG + name + ' · ' + String((o.bank || [])[1] || o.d).replace(/\s*·\s*(💡|зазвичай:|за історією:).*$/, ''), st = o.e === STATUS_DRAFT && String(o.d).indexOf('⏳') < 0 ? STATUS_FACT : o.e;
  j.getRange(o.row, colNum_(JC.cat), 1, 3).setValues([[CAT_WORK_IN, note, st]]);
  o.c = CAT_WORK_IN; o.d = note; o.e = st; o.m = st === STATUS_FACT ? 0 : o.m;
}

/** Надходження з банку без тега завдання від дня from: з категорією «Гроші за роботу»; loose: і без категорії чи «Інші надходження». */
function workOps_(rows, from, loose) {
  return rows.filter(o => !o.blank && o.bank && o.bank[0] && Number(o.bank[2]) > 0 && o.key && o.key >= from && !isPlan_(o.e) && !isDone_(o.e) && !workTagOf_(o.d) && String(o.d).indexOf(REG_TAG) !== 0 &&
    (o.c === CAT_WORK_IN || (loose && (looseCat_(o.c) || o.c === 'Інші надходження'))));
}
/** З якого дня гроші можуть бути за ці завдання: за тиждень до найдавнішого з них (давніші: робота, якої в списку немає). */
function workFrom_(due, today) { return addDays_(due.map(t => t.added || today).sort()[0] || today, -WORK_EARLY); }

/**
 * Журнал за завданнями: перейменовані теги, гроші, що прийшли, рядки «⏳ чекаємо», стани. rows міняє на місці. opt.quiet: ви щойно самі це зробили, без повідомлень.
 * → { tasks (workCalc_), ask: [операції, про які не ясно, за яке вони завдання], dirty (рядки журналу переставлено: читати знову) } або null (модуля чи вкладки немає)
 */
function workPlans_(ss, rows, today, opt) {
  const sh = ss.getSheetByName(WORK_SHEET), j = ss.getSheetByName(JOURNAL);
  if (!sh || !j || !modOn_('work') || !workLaid_(sh)) return null;
  const tz = ss.getSpreadsheetTimeZone(), dp = PropertiesService.getDocumentProperties(), mem = jsonProp_(dp, WORK_PROP), m = Object.assign({ sig: {}, got: {}, no: [] }, mem || {}), D = k => Utilities.parseDate(k, tz, 'yyyy-MM-dd');
  const tasks = workRead_(sh, tz, today).tasks, set = (t, c, v) => sh.getRange(WK.list + t.i, c).setValue(v), wait = n => rows.find(o => o.e === STATUS_WAIT && workTagOf_(o.d) === n), seen = {};
  tasks.forEach(t => { const base = t.name; for (let k = 2; seen[t.name.toLowerCase()]; k++) t.name = base.slice(0, 36) + ' (' + k + ')'; seen[t.name.toLowerCase()] = 1; if (t.raw !== t.name) set(t, WC.name, t.name); });
  tasks.filter(t => t.key && t.key !== t.name && !tasks.some(y => y.name === t.key)).forEach(t => {                    // змінили назву: теги в журналі за нею
    rows.filter(o => workTagOf_(o.d) === t.key).forEach(o => { o.d = WORK_TAG + t.name + o.d.slice((WORK_TAG + t.key).length); j.getRange(o.row, colNum_(JC.note)).setValue(o.d); });
    ['sig', 'got'].forEach(k => { if (m[k][t.key] !== undefined) { m[k][t.name] = m[k][t.key]; delete m[k][t.key]; } });
  });
  tasks.forEach(t => {
    if (t.key !== t.name) set(t, WC.key, t.name);
    if (!t.state) { t.state = WS.wait; set(t, WC.state, t.state); }
    if (!t.added) { t.added = today; set(t, WC.added, today); }
  });
  const calc = () => workCalc_(tasks, workGot_(rows)), of = (l, t) => l.find(y => y.i === t.i);
  // ваші відповіді: гроші прийшли готівкою чи на картку
  const bank = rows.some(o => o.bank && o.bank[0]);
  calc().filter(t => (t.state === WS.cash || (t.state === WS.came && !t.closed)) && t.total - t.got > 0.5).forEach(t => {
    const src = of(tasks, t), rest = round2_(t.total - t.got), op = t.state === WS.came ? workOps_(rows, addDays_(today, -WORK_BACK), true).filter(o => Math.abs(Number(o.bank[2]) - rest) <= 1) : [];
    if (op.length === 1) workLink_(j, op[0], t.name);
    else if (t.state === WS.cash || !bank) workFact_(ss, j, rows, wait(t.name), t.name, rest, today);
    src.state = WS.came; src.closed = 'm' + today;
    set(src, WC.state, src.state); set(src, WC.closed, src.closed);
  });
  // гроші з банку з категорією «Гроші за роботу»: до свого завдання, якщо сумніву немає
  const ask = [];
  workOps_(rows, workFrom_(workDue_(calc()), today)).filter(o => m.no.indexOf(String(o.bank[0])) < 0).forEach(o => {
    const due = workDue_(calc()), t = due.length ? workPickTask_(due, Number(o.b), planWords_(o.d)) : null;
    if (t) workLink_(j, o, t.name); else if (due.length) ask.push(o);
  });
  // стани: усе прийшло (закрив скрипт), суму змінили чи операцію прибрали (знову чекаємо)
  calc().forEach(t => {
    const s = of(tasks, t), all = t.state === WS.cash || (t.total > 0 && t.got >= t.total - 0.5), state = t.open && all ? WS.came : t.state === WS.came && t.closed.charAt(0) === 'a' && !all ? WS.wait : t.state;
    const closed = state === WS.wait ? '' : t.open && all ? 'a' + today : t.closed || 'm' + today;
    if (state !== s.state) { s.state = state; set(s, WC.state, state); }
    if (closed !== s.closed) { s.closed = closed; set(s, WC.closed, closed); }
  });
  // дату чи суму рядка «⏳ чекаємо» змінили просто в «Журналі»: сюди теж
  calc().filter(t => t.open && t.rest > 0 && m.sig[t.name]).forEach(t => {
    const o = wait(t.name), s = of(tasks, t), was = m.sig[t.name].split('|');
    if (!o) return;
    if (was[0] === t.due && o.key && o.key !== t.due) { s.due = o.key; set(s, WC.due, D(o.key)); }
    const d = round2_((Number(o.b) || 0) - t.rest);
    if (Math.abs(Number(was[1]) - t.rest) < 0.005 && Math.abs(d) >= 0.005 && Number(o.b) > 0) { s.earn = round2_(Math.max(0, t.earn + d)); s.mat = round2_(t.total + d - s.earn); set(s, WC.earn, s.earn); set(s, WC.mat, s.mat); }
  });
  const now = calc(), sure = n => rows.some(o => o.e === STATUS_PLAN && workTagOf_(o.d) === n);                       // ви певні й поставили «план»: рядок ваш
  const want = now.filter(t => t.open && t.rest > 0 && t.due && !sure(t.name)).map(t => ({ key: WORK_TAG + t.name, date: t.due, amount: t.rest, cat: CAT_WORK_IN, who: '', wait: true }));
  const keep = {}; want.forEach(w => { keep[w.key] = true; });
  const drop = rows.filter(o => o.e === STATUS_WAIT && workTagOf_(o.d) && !keep[WORK_TAG + workTagOf_(o.d)]).map(o => WORK_TAG + workTagOf_(o.d));
  const st = tagPlansSync_(ss, WORK_TAG, want, rows, drop), got = {}, sig = {};
  now.forEach(t => { got[t.name] = t.got; if (t.open && t.rest > 0) sig[t.name] = t.due + '|' + t.rest; });
  const news = mem && !(opt && opt.quiet) ? now.filter(t => t.got - (m.got[t.name] || 0) >= 1).map(t => workNews_(t, m.got[t.name] || 0)) : [];
  const v = JSON.stringify({ sig: sig, got: got, no: m.no.slice(-60) });
  if (v !== dp.getProperty(WORK_PROP)) dp.setProperty(WORK_PROP, v);
  if (news.length && tgReady_() && ntSet_(ss).mode !== NT_MODE.quiet) { try { tgSend_(news.map(esc_).join('\n')); } catch (e) { /* видно на вкладці */ } }
  return { tasks: now, ask: ask, dirty: !!(st.added || st.removed || st.updated) };
}

/** Надходження готівкою: рядок «⏳ чекаємо» стає фактом сьогоднішнього дня; рядка немає: новий. */
function workFact_(ss, j, rows, o, name, sum, today) {
  let row = o ? o.row : 0;
  if (!row) { let last = -1; rows.forEach((r, i) => { if (!r.blank || (r.bank || []).some(x => x !== '' && x !== null) || (r.ord !== '' && r.ord !== null)) last = i; }); if (last + 1 >= rows.length) return; row = rows[last + 1].row; o = rows[last + 1]; }
  const note = WORK_TAG + name + ' · готівка';
  j.getRange(row, 1, 1, 5).setValues([[Utilities.parseDate(today, ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd'), sum, CAT_WORK_IN, note, STATUS_FACT]]);
  Object.assign(o, { key: today, b: sum, c: CAT_WORK_IN, d: note, e: STATUS_FACT, m: 0, blank: false });
}

/** Чиста функція: рядок про гроші, що прийшли. t: завдання (workCalc_), was: скільки прийшло раніше. */
function workNews_(t, was) {
  const sum = round2_(t.got - was), own = round2_(Math.min(t.mat, t.got) - Math.min(t.mat, was)), earn = round2_(sum - own), m = money0_;
  const parts = (own > 0.5 ? 'Свої назад ' + m(own) : '') + (earn > 0.5 ? (own > 0.5 ? ', заробіток ' : 'Заробіток ') + m(earn) : '');
  return (t.open ? '💼' : '🏆') + ' «' + t.name + '»: прийшло ' + m(sum) + '. ' + parts + '.' + (t.open && t.rest > 0 ? ' Ще чекаємо ' + m(t.rest) + '.' : ' Розрахувались повністю.');
}

/** Усе разом: журнал, дата мети, вкладка. Після правок на «💼 Робота» і кнопок. opt: як у workPlans_ */
function workSync_(ss, opt) {
  const today = todayKey_(ss);
  let rows = readJournal_(ss);
  const w = workPlans_(ss, rows, today, opt || { quiet: true });
  if (w && w.dirty) rows = readJournal_(ss);
  const s = goalSync_(ss, { rows: rows, today: today });
  if (!s) workDraw_(ss, rows, today, null, null);
  return w;
}

/** Для «П'яти хвилин»: { due: [назви завдань, за які чекаємо], ask: [операції, про які не ясно, за яке завдання], cats: [категорії, спершу надходження] } або null. */
function workFive_(ss, rows, today, types) {
  const sh = ss.getSheetByName(WORK_SHEET);
  if (!sh || !modOn_('work') || !workLaid_(sh)) return null;
  const due = workDue_(workCalc_(workRead_(sh, ss.getSpreadsheetTimeZone(), today).tasks, workGot_(rows))), no = (jsonProp_(PropertiesService.getDocumentProperties(), WORK_PROP) || {}).no || [], c = types || catTypes_(ss), all = Object.keys(c);
  return { due: due.map(t => t.name), ask: due.length ? workOps_(rows, workFrom_(due, today)).filter(o => no.indexOf(String(o.bank[0])) < 0) : [], cats: all.filter(x => c[x] === T_IN).concat(all.filter(x => c[x] !== T_IN)) };
}
/** Відповідь на «прийшли?» про завдання name: стан чи нова дата на вкладці, журнал за ними. → чи знайшли завдання */
function workSet_(ss, rows, name, a, to) {
  const sh = ss.getSheetByName(WORK_SHEET), tz = ss.getSpreadsheetTimeZone(), today = todayKey_(ss), t = sh && modOn_('work') && workLaid_(sh) ? workRead_(sh, tz, today).tasks.find(y => y.name === name) : null;
  if (!t) return false;
  if ([FV_CAME, FV_CASH, FV_OFF].indexOf(a) >= 0) sh.getRange(WK.list + t.i, WC.state).setValue(a === FV_CAME ? WS.came : a === FV_CASH ? WS.cash : WS.off);
  else sh.getRange(WK.list + t.i, WC.due).setValue(Utilities.parseDate(to, tz, 'yyyy-MM-dd'));
  workPlans_(ss, rows, today, { quiet: true });
  return true;
}
/** Відповідь «за яку роботу?»: операції ids до завдання або «без завдання» (більше не питаємо). */
function workAnswer_(ss, j, rows, ids, v) {
  const dp = PropertiesService.getDocumentProperties(), mine = rows.filter(o => o.bank && ids.indexOf(String(o.bank[0])) >= 0);
  if (v === WORK_NONE) { const m = Object.assign({ sig: {}, got: {}, no: [] }, jsonProp_(dp, WORK_PROP) || {}); m.no = m.no.concat(ids).slice(-60); dp.setProperty(WORK_PROP, JSON.stringify(m)); return { ok: true, text: WORK_NONE }; }
  mine.forEach(o => workLink_(j, o, v.slice(WORK_PICK.length)));
  workPlans_(ss, rows, todayKey_(ss), { quiet: true });
  return { ok: true, date: true, text: mine.length ? v.slice(WORK_PICK.length) : 'операції вже немає' };
}

/** Записати на вкладку пораховане. f, s: факти й стан мети (goalSync_) або null. */
function workDraw_(ss, rows, today, f, s) {
  const sh = ss.getSheetByName(WORK_SHEET);
  if (!sh || !modOn_('work') || !workLaid_(sh)) return null;
  const x = workRead_(sh, ss.getSpreadsheetTimeZone(), today), tasks = workCalc_(x.tasks, workGot_(rows)), goal = !!(s && s.sum && s.rate && s.have !== null && f), rest = goal ? round2_(Math.max(0, s.sum - s.have) * s.rate) : null;
  const fx = x.want.v && x.want.cur !== '₴' ? fxSync_(today) : null, used = workUsed_(rows, x.tasks, today);
  const t = workTexts_({ tasks: tasks, used: used, cap: x.cap, net: workNet_(rows, today), want: Object.assign({ rate: fx && fx[x.want.cur] ? fx[x.want.cur].sell : 0 }, x.want), f: f, rest: rest, goal: goal, today: today });
  const top = [t.title, t.big, t.split, t.next, t.bar, t.net, t.goal].map(nbsp_), cur = sh.getRange(1, 1, top.length, 1).getValues();
  top.forEach((v, i) => { if (String(cur[i][0]) !== v) { sh.getRange(i + 1, 1).setValue(v); sh.setRowHeight(i + 1, v === '' ? 8 : 8 + (i === 0 ? 26 : i === 1 ? 32 : 18) * Math.max(1, Math.ceil(v.length / (i === 0 ? 34 : i === 1 ? 27 : 54)))); } });
  const v = sh.getRange(WK.list, 1, WORK_N, WC.got).getValues();
  let last = 0;
  v.forEach((r, i) => {
    const y = tasks.find(z => z.i === i), a = y ? (y.open ? y.rest : '') : '', b = y && y.got ? y.got : '';
    if (r[WC.rest - 1] !== a) sh.getRange(WK.list + i, WC.rest).setValue(a);
    if (r[WC.got - 1] !== b) sh.getRange(WK.list + i, WC.got).setValue(b);
    if (r.some(z => z !== '')) last = i + 1;
  });
  goalRowsShow_(sh, 'work', WK.list, Math.min(WORK_N, last + 3), WORK_N);
  workSay2_(sh, x, workSay_(Object.assign({ today: today, cap: x.cap, used: used, f: f, rest: rest, goal: goal }, x.form)));
  workSwitch_(ss, t.wait);
  return t;
}
/** Відповідь під формою. */
function workSay2_(sh, x, a) {
  const c = sh.getRange(WK.say, 1), t = nbsp_(x.form.name || x.form.mat || x.form.earn ? a.text : 'Впишіть, і тут буде видно, чи це в межі й що станеться з метою.');
  if (String(c.getValue()) !== t) { c.setValue(t); sh.setRowHeight(WK.say, 10 + 18 * Math.max(1, Math.ceil(t.length / 54))); }
}

/** Правка на «💼 Робота» (mbsEdit): суму й дату словами на число й дату; «Додати»: завдання в список; далі все перерахувати. */
function workEdit_(e) {
  const sh = e.range.getSheet(), ss = sh.getParent(), tz = ss.getSpreadsheetTimeZone(), today = todayKey_(ss), r0 = e.range.getRow(), r1 = e.range.getLastRow(), c0 = e.range.getColumn(), c1 = e.range.getLastColumn();
  if (!workLaid_(sh)) return false;
  const inC = c => c >= c0 && c <= c1, day = (r, c) => { const cell = sh.getRange(r, c), v = cell.getValue(); if (typeof v === 'number' || (typeof v === 'string' && v !== '')) { const k = workDay_(v, tz, today); if (k) cell.setValue(Utilities.parseDate(k, tz, 'yyyy-MM-dd')); } };
  const sum = (r, c, cur) => { const cell = sh.getRange(r, c), v = cell.getValue(); if (typeof v !== 'string' || v === '') return; const x = goalSum_(v); if (x.v !== null) { cell.setValue(x.v); if (cur && x.cur) sh.getRange(r, c + 1).setValue(x.cur); } };
  for (let r = r0; r <= r1; r++) {
    if (inC(2) && (r === WK.mat || r === WK.earn || r === WK.cap)) sum(r, 2);
    if (inC(2) && r === WK.due) day(r, 2);
    if (inC(2) && r === WK.want) sum(r, 2, true);
    if (r >= WK.list && r < WK.list + WORK_N) { if (inC(WC.due)) day(r, WC.due); [WC.mat, WC.earn].filter(inC).forEach(c => sum(r, c)); }
  }
  if (r0 <= WK.add && r1 >= WK.add && inC(1) && sh.getRange(WK.add, 1).getValue() === true) {
    sh.getRange(WK.add, 1).setValue(false);
    workAdd_(ss, sh, workRead_(sh, tz, today), today);
  }
  PropertiesService.getDocumentProperties().setProperty('reg_edit', String(Date.now()));   // не встигли зараз: порахує найближчий запуск
  workSync_(ss);
  return true;
}

/** Завдання з форми у вільний рядок списку (немає: замість найдавнішого закритого). → чи додано */
function workAdd_(ss, sh, x, today) {
  const f = x.form, tz = ss.getSpreadsheetTimeZone(), used = {};
  if (!workSay_(Object.assign({ cap: 0, used: 0, today: today }, f)).ok) return false;
  x.tasks.forEach(t => { used[t.i] = true; });
  let i = Array.from({ length: WORK_N }, (y, k) => k).find(k => !used[k]);
  if (i === undefined) { const old = x.tasks.filter(t => t.closed).sort((a, b) => (a.closed.slice(1) < b.closed.slice(1) ? -1 : 1))[0]; if (!old) { sh.getRange(WK.say, 1).setValue('⚠️ Вільного рядка немає: закрийте котресь завдання.'); return false; } i = old.i; }
  sh.getRange(WK.list + i, 1, 1, WC.closed).setValues([[f.name, '', Utilities.parseDate(f.due, tz, 'yyyy-MM-dd'), WS.wait, f.mat || '', f.earn || '', '', '', today, '']]);
  sh.getRange(WK.what, 2, 4, 1).setValues([[''], [''], [''], ['']]);
  return true;
}

/** Прибрати закриті понад 45 днів тому (операції в журналі лишаються). Раз на день, коли вкладки не чіпали. */
function workTidy_(ss, today) {
  const sh = ss.getSheetByName(WORK_SHEET);
  if (!sh || !workLaid_(sh)) return;
  workRead_(sh, ss.getSpreadsheetTimeZone(), today).tasks.filter(t => t.closed && t.closed.slice(1) < addDays_(today, -WORK_KEEP)).forEach(t => sh.getRange(WK.list + t.i, 1, 1, WC.closed).setValues([Array(WC.closed).fill('')]));
}

/* ---------- вечір ---------- */

/** Чиста функція: рядок про витрати на роботу. ops: нові операції «Матеріали для роботи». '' : не було. */
function workEve_(ops, used, cap, goal) {
  if (!ops.length) return '';
  const sum = round2_(ops.reduce((a, o) => a + workSum_(o), 0)), m = money0_;
  if (sum < 0.5) return '';
  return '💼 На роботу: ' + m(sum) + '.' + (cap > 0 ? ' За місяць ' + m(used) + ' з ' + m(cap) + (used > cap ? ', далі краще передоплатою' : '') + '.' : '') + (goal ? ' Мета на місці.' : '');
}

/** З mbsTick: увечері, лише коли сьогодні (чи вчора пізно) було про що сказати: один тихий рядок. */
function eveningIfDue_(ss) {
  const h = hourNow_(ss), dp = PropertiesService.getDocumentProperties(), today = todayKey_(ss), e = jsonProp_(dp, WORK_EVE_PROP) || {};
  if (h < WORK_EVE[0] || h >= WORK_EVE[1] || e.d === today || !modOn_('work')) return null;
  const sh = ss.getSheetByName(WORK_SHEET), said = e.ids || [], put = ids => dp.setProperty(WORK_EVE_PROP, JSON.stringify({ d: today, ids: ids.slice(-60) }));
  if (!sh || !workLaid_(sh)) return null;
  const rows = readJournal_(ss), x = workRead_(sh, ss.getSpreadsheetTimeZone(), today), id = o => String(o.bank[0] || o.ord || o.row);
  const ops = rows.filter(o => o.c === CAT_WORK_OUT && o.key >= addDays_(today, -1) && o.key <= today && workSum_(o) && said.indexOf(id(o)) < 0);
  put(said.concat(ops.map(id)));
  workTidy_(ss, today);
  const s = jsonProp_(dp, GOAL_PROP), text = workEve_(ops, workUsed_(rows, x.tasks, today), x.cap, !!(modOn_('goal') && s && s.date));
  if (!text || !tgReady_() || ntSet_(ss).mode === NT_MODE.quiet) return null;
  try { tgSend_(esc_(text)); } catch (err) { /* завтра */ }
  return true;
}
