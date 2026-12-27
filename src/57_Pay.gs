/** 57_Pay.gs: «💳 Платежі»: форми «Додати» й «Змінити»: перед записом видно, що станеться з ціллю (версія 0.10.0; з 1.1.0 на одній вкладці зі списком, 59_Payments.gs). */

/*
 * Вкладка з клітинок, три колонки: A текст, B жовте, C галочка; D схована. Джерело правди й далі «Регулярні» (і «Журнал» для разового): форма лише заповнює їхній рядок.
 *   Додати: що саме (PAY_KINDS), далі три-чотири клітинки. Категорію, «Як часто», «Вид», «Суму всього» (платіж × кількість), комісію й «З» ставить скрипт.
 *         Рядок «Що зміниться» рахується тим самим goalRun_: скільки лишається на місяць, дата цілі до й після, чи вистачить картки.
 *   Змінити: рядок зі списку: нова сума, лише цього разу, новий день, пропустити найближчий, дозволити переносити, закрити. Суму простіше вписати одразу в жовту клітинку групи.
 *   «↩ Скасувати» вгорі: остання зміна, у формі чи в списку.
 */

/** Групи списку: [id, назва, запас рядків]. Адреси сталі: зайві рядки сховано. Перша (версія 1.2.0) стоїть над найближчими: чого бракує, щоб дата була точною (61_Fill.gs). */
const PL_FILL = ['fill', '✍️ Доповнити', 50];
const PL_GROUPS = [['debts', 'Борги й частини', 60], ['bills', 'Рахунки й підписки', 50], ['buds', 'Бюджети', 30], ['self', 'Собі й накопичення', 40], ['in', 'Дохід', 24], ['arch', 'Архів', 30]];
const PL_NEAR = 3, PAY_KEY = 4;
/** Список: рядки вгорі, найближчі, у кожної групи заголовок (head), перший рядок (first) і запас (max); у «Доповнити» між ними підказка (hint); end: перший рядок після списку. */
const PL = (() => {
  const o = { title: 1, month: 2, win: 3, res: 4, undo: 5, g: { fill: { head: 6, hint: 7, first: 8, max: PL_FILL[2] } } };
  let r = o.g.fill.first + o.g.fill.max;
  o.nearHead = r; o.near = r + 1; o.allHead = o.near + PL_NEAR;
  r = o.allHead + 1;
  PL_GROUPS.forEach(x => { o.g[x[0]] = { head: r, first: r + 1, max: x[2] }; r += 1 + x[2]; });
  o.end = r;
  return o;
})();
/** Форми під списком. */
const PY = (r => ({ res: PL.res, undo: PL.undo, head: r, kind: r + 1, name: r + 2, sum: r + 3, n: r + 4, fee: r + 5, day: r + 6, cat: r + 7, say: r + 8, add: r + 9,
  chHead: r + 10, which: r + 11, what: r + 12, val: r + 13, chSay: r + 14, go: r + 15, show: r + 16 }))(PL.end);
const PAY_PROP = 'pay_last', PAY_EDIT_PROP = 'pay_edit', PAY_SAY_PROP = 'pay_say', PAY_FIELDS = ['name', 'sum', 'n', 'fee', 'day', 'cat'], PAY_ADD = '➕ Додати', PAY_CH = '✏️ Змінити', PAY_NEAR_T = 'Найближчі', PAY_ALL_T = 'Усі платежі';
const PAY_HINT = 'Жовте можна міняти. Галочка праворуч розгортає.', PAY_SAY = 'Впишіть, і тут буде видно, що зміниться.', PAY_FIRST = 'Додайте перший платіж нижче';
/** Що додаємо: підписи клітинок (немає підпису: клітинка схована). n: кількість платежів, а для боргу з людиною скільки всього. */
const PAY_KINDS = [
  { id: 'bill', name: 'Підписка чи рахунок', f: { name: 'Назва', sum: 'Сума на місяць', day: 'День місяця', cat: 'Категорія' } },
  { id: 'vary', name: 'Щоразу інша сума', f: { name: 'Назва', sum: 'Приблизно на місяць', day: 'До якого дня', cat: 'Категорія' } },
  { id: 'parts', name: 'Покупка частинами', f: { name: 'Магазин чи що це', sum: 'Платіж на місяць', n: 'Скільки платежів лишилось', day: 'День платежу' } },
  { id: 'loan', name: 'Розстрочка чи кредит', f: { name: 'Назва', sum: 'Платіж на місяць, з комісією', n: 'Скільки платежів лишилось', fee: 'З нього комісія', day: 'День платежу' } },
  { id: 'owe', name: 'Я винен людині', f: { name: 'Кому', n: 'Скільки всього', sum: 'По скільки на місяць', day: 'Якого дня' } },
  { id: 'lent', name: 'Мені винні', f: { name: 'Хто', n: 'Скільки всього', sum: 'По скільки повертає', day: 'Якого дня' } },
  { id: 'save', name: 'Відкладати щомісяця', f: { name: 'Назва або банка', sum: 'Сума на місяць', day: 'Якого дня' } },
  { id: 'in', name: 'Дохід щомісяця', f: { name: 'Назва', sum: 'Сума на місяць', day: 'День місяця', cat: 'Категорія' } },
  { id: 'bud', name: 'Бюджет на місяць', f: { cat: 'Категорія', sum: 'Скільки на місяць' } },
  { id: 'once', name: 'Разова витрата', f: { name: 'На що', sum: 'Сума', day: 'Коли (дата)', cat: 'Категорія' } },
  { id: 'get', name: 'Разове надходження', f: { name: 'Від кого чи за що', sum: 'Сума', day: 'Коли чекаєте (дата)' } },
];
const PAY_KIND_DEF = PAY_KINDS[0].name, PAY_ONCE = ['once', 'get'];
const PAY_DO = { sum: 'нова сума', one: 'нова сума лише цього разу', day: 'новий день', name: 'нова назва', skip: 'пропустити найближчий', flex: 'можна переносити', close: 'закрити' };
/** Категорія за словом у назві (далі «Правила», далі типова для виду). */
const PAY_WORDS = [[/оренд/i, 'Оренда житла'], [/комунал|світло|газ|опален|осбб|вода/i, 'Комуналка'], [/інтернет|мобільн|телефон|зв.язок/i, 'Інтернет і зв\'язок'], [/спорт|фітнес|басейн|тренув/i, 'Спорт'], [/садок|садік|гурток|школ|няня/i, 'Діти'],
  [/курс|навчан|англійськ|репетит/i, 'Навчання'], [/страхов|осаго|парк[іо]|техогляд/i, 'Транспорт'], [/бензин|пальне|заправ/i, 'Пальне'], [/день народж|подарун/i, 'Подарунки'], [/донат|благод|зсу/i, 'Благодійність'],
  [/лік[иа]|стомат|аптек|аналіз/i, 'Здоров\'я й аптека'], [/ремонт|меблі/i, 'Дім і побут'], [/відпуст|подорож|квитк/i, 'Подорожі'], [/зарплат|аванс|зп/i, 'Зарплата']];
const PAY_CAT = { bill: 'Підписки', vary: 'Комуналка', parts: CAT_PARTS, loan: CAT_PARTS, owe: 'Повернення боргу', lent: 'Мені повернули борг', save: 'Заощадження', in: 'Інші надходження', once: 'Інші витрати', get: 'Інші надходження' };

/* ---------- чисті функції ---------- */

/** Категорія для назви: { types: catTypes_, rules: readRules_ }. Надходження лише в надходження, витрата лише у витрати. '' : не знаємо */
function payCat_(id, name, types, rules) {
  const inc = id === 'in' || id === 'get', ok = c => !!c && c in types && (types[c] === T_IN) === inc, by = PAY_WORDS.find(w => w[0].test(name));
  if (['parts', 'loan', 'owe', 'lent'].indexOf(id) >= 0) return PAY_CAT[id];
  if (id === 'save') return /собі/i.test(name) && CAT_SELF in types ? CAT_SELF : /інвест|овдп|акці/i.test(name) && CAT_INVEST in types ? CAT_INVEST : PAY_CAT.save;
  if (by && ok(by[1])) return by[1];
  const r = name ? matchRule_(rules || [], { desc: name, comment: name, cname: name, mcc: 0 }, inc ? 1 : -1, false) : null;
  return r && ok(r.category) && !looseCat_(r.category) && r.category !== CAT_OWN_MOVE ? r.category : ok(PAY_CAT[id]) ? PAY_CAT[id] : '';
}

/** Перша дата платежу дня day від today. */
function payFirst_(day, today) {
  const at = ym => ym + '-' + pad2_(Math.min(day, Number(lastDayOf_(ym).slice(8)))), k = at(today.slice(0, 7));
  return k >= today ? k : at(nextYm_(today.slice(0, 7)));
}

/** Чого ще бракує у формі: підпис клітинки або ''. x: payRead_ */
function payNeed_(x) {
  const f = x.k.f, miss = ['name', 'cat', 'sum', 'n', 'day'].find(k => f[k] && (k === 'name' ? !x.name : k === 'cat' ? x.k.id === 'bud' && !x.cat : k === 'day' ? (PAY_ONCE.indexOf(x.k.id) >= 0 ? !x.date : !x.day) : !(x[k] > 0)));
  if (miss) return f[miss];
  if (x.k.id === 'loan' && x.fee >= x.sum) return f.fee + ': менше за платіж';
  return '';
}

/** Що це змінить у рахунку дати: параметр what для goalRun_ або null (дата не рухається). f: goalFacts_, had: наявний бюджет цієї категорії */
function payWhat_(x, f, today, had) {
  const id = x.k.id, first = x.day ? payFirst_(x.day, today) : '', soon = first.slice(0, 7) === today.slice(0, 7), many = (per, n) => {
    const left = n > 0 ? n - (soon ? 1 : 0) : 0, w = { once: soon ? goalNow_(f, per) : 0, add: n > 0 && !left ? [] : [{ name: x.name, per: per, n: left, from: nextYm_(today.slice(0, 7)) }] };
    return w;
  };
  if (id === 'bill' || id === 'vary') return many(x.sum, 0);
  if (id === 'parts' || id === 'loan') return many(x.sum, x.n);
  if (id === 'owe') return many(x.sum, Math.ceil(x.n / x.sum));
  if (id === 'in') return { income: x.sum };
  if (id === 'once') return goalOne_(f, x.date, x.cat, x.sum);
  if (id === 'bud') return { life: round2_(Math.max(f.life.bud + x.sum - (had || 0), f.life.fact) - f.life.per) };
  return null;
}

/** «Що зміниться». a: { x, f, rest, what, win (goalWin_), gap: { k, need } | null, rule (ваш принцип, visRule_), today } */
function paySay_(a) {
  const x = a.x, id = x.k.id, out = [], m = money0_;
  if (id === 'lent' || id === 'get') return 'Стане «' + STATUS_WAIT + '»: видно з датою, а в прогноз і дату цілі не йде, доки не прийде.';
  if (id === 'save') return 'Дату цілі не рухає: відкладене йде на неї.';
  if (id === 'parts' || id === 'loan') { const last = addMonths_(payFirst_(x.day, a.today).slice(0, 7), x.n - 1); out.push('Усього ' + m(x.sum * x.n) + ', останній платіж у ' + ymIn_(last) + ' ' + last.slice(0, 4) + '.'); }
  const base = goalRun_(a.f, a.rest, null), r = goalRun_(a.f, a.rest, a.what), e = misEffect_(a.f, a.rest, base, a.what), b0 = base.months[0].free, b1 = r.months[0].free;
  if (Math.abs(b0 - b1) >= 1) out.push('Лишається на місяць: ' + m(b0) + ' → ' + m(b1) + '.');
  if (id === 'once' && typeof a.f.end === 'number' && x.date.slice(0, 7) <= a.today.slice(0, 7)) out.push('На картці на кінець місяця: ' + m(a.f.end) + ' → ' + m(a.f.end - x.sum) + '.');   // решта місяця в дату не йде: показуємо окремо
  out.push(e.text + '.');
  if (id === 'parts' && e.days > 0 && a.win && ymDiff_(a.win.ym, a.today.slice(0, 7)) <= 6 && ymDiff_(a.win.ym, a.today.slice(0, 7)) >= 0) out.push('Або зачекати: у ' + ymIn_(a.win.ym) + ' закриється ' + namesText_(a.win.names, 1) + ', ' + m(a.win.per) + ' на місяць вільні.');
  if ((id === 'parts' || id === 'loan') && a.rule) out.push('Ваш принцип: «' + a.rule + '».');
  if (a.gap) out.push('⛔ ' + dd_(a.gap.k) + ' картки не вистачить: бракуватиме ' + m(a.gap.need) + '.');
  return out.join(' ');
}

/** Що змінить правка наявного рядка: { err } або { what (null: дата та сама), say }. rule: regListAll_, st: стан боргу, plan: найближчий план журналу, name: нова назва (fillName_). */
function payDoWhat_(act, rule, st, plan, val, f, name) {
  const l = f.lines.find(y => y.name === rule.name), per = l ? l.per : rule.amt, bank = rule.debt && rule.kind !== RK.owe && rule.kind !== RK.lent, n = l && l.kind === 'debt' && l.last ? Math.max(1, ymDiff_(l.last, l.next) + 1) : 0;
  if ((act === PAY_DO.sum || act === PAY_DO.one) && !(val > 0)) return { err: 'Впишіть нову суму.' };
  if (act === PAY_DO.day && !(val >= 1 && val <= 31)) return { err: 'Впишіть день місяця, від 1 до 31.' };
  if (act === PAY_DO.name) return rule.name === GRACE_RULE ? { err: 'Цей рядок веде таблиця: назва лишається.' } : name ? { what: null } : { err: 'Впишіть нову назву словами.' };
  if ((act === PAY_DO.one || act === PAY_DO.skip) && !plan) return { err: 'Найближчого плану в журналі ще немає.' };
  if (act === PAY_DO.skip && bank) return { err: 'Платіж банку пропустити не можна: домовтесь з банком про нову дату.' };
  if (rule.debt && rule.closed && act !== PAY_DO.sum) return { err: 'Цей борг уже закрито.' };
  if (act === PAY_DO.flex) return bank || rule.budget || (l && l.kind === 'in') || rule.kind === RK.lent ? { err: 'Платіж банку, бюджет чи дохід переносити не можна.' } : { what: null };
  if (rule.kind === RK.lent || !l || l.kind === 'save') return { what: rule.budget && (act === PAY_DO.sum || act === PAY_DO.close) ? { life: round2_(Math.max(f.life.bud - rule.amt + (act === PAY_DO.sum ? val : 0), f.life.fact) - f.life.per) } : null };
  if (act === PAY_DO.day) return { what: null };
  if (l.kind === 'in') return { what: act === PAY_DO.sum ? { income: val - rule.amt } : act === PAY_DO.close ? { income: -per } : goalOne_(f, plan.key, rule.cat, act === PAY_DO.one ? Number(plan.b) - val : Number(plan.b)) };
  if (act === PAY_DO.sum) return { what: { drop: [rule.name], add: [{ name: rule.name, per: val, n: n && l.left ? Math.max(1, Math.ceil(l.left / Math.max(1, val - rule.fee))) : 0, from: nextYm_(f.today.slice(0, 7)) }] } };
  if (act === PAY_DO.close) return { what: { drop: [rule.name] } };
  return { what: act === PAY_DO.skip && rule.debt ? { once: 0 } : goalOne_(f, plan.key, '', act === PAY_DO.one ? val - Number(plan.b) : -Number(plan.b)) };
}

/* ---------- аркуш ---------- */

function payRead_(sh, tz, today) {
  const v = sh.getRange(PY.kind, 2, PY.cat - PY.kind + 1, 1).getValues().map(r => r[0]), at = k => v[PY[k] - PY.kind], num = z => { const n = goalSum_(z).v; return n === null ? 0 : n; };
  const k = PAY_KINDS.find(z => z.name === String(at('kind'))) || PAY_KINDS[0], d = at('day'), once = PAY_ONCE.indexOf(k.id) >= 0, dn = typeof d === 'number' ? d : Number((/^\s*(\d{1,2})(?:[\s-]*го)?\s*$/i.exec(String(d)) || [])[1] || 0);
  return { k: k, name: workName_(at('name')), sum: num(at('sum')), n: k.id === 'owe' || k.id === 'lent' ? num(at('n')) : Math.round(num(at('n'))), fee: k.f.fee ? num(at('fee')) : 0, day: !once && dn >= 1 && dn <= 31 ? Math.round(dn) : 0, date: once ? workDay_(d, tz, today) : '', cat: String(at('cat') || '').trim() };
}

/** Будова вкладки саме цієї версії? */
function payLaid_(sh) {
  if (!sh || sh.getMaxRows() < PY.show || sh.getMaxColumns() < PAY_KEY) return false;
  const v = sh.getRange(1, 1, PY.show, 1).getValues(), at = r => String(v[r - 1][0]);
  return at(PL.g.fill.head).indexOf(PL_FILL[1]) === 0 && at(PL.nearHead) === PAY_NEAR_T && at(PL.allHead) === PAY_ALL_T && PL_GROUPS.every(x => at(PL.g[x[0]].head).indexOf(x[1]) === 0) && at(PY.head) === PAY_ADD && at(PY.chHead) === PAY_CH;
}

/** Вписане у форму «Додати» за підписом «Що додаєте» (і зі старої «➕ Платіж»): сім значень або null. */
function payKeep_(sh) {
  const n = Math.min(sh.getMaxRows(), 400), i = sh.getRange(1, 1, n, 1).getValues().findIndex(r => String(r[0]) === PAY_KIND_T);
  return i < 0 || i + 8 > n ? null : sh.getRange(i + 1, 2, 7, 1).getValues();
}

/** Вкладка «💳 Платежі»: будова й вигляд. Інша будова (старіша версія): аркуш заново, вписане у форму лишається. */
function buildPay_(ss) {
  const had = ss.getSheetByName(PAY_SHEET), keep = had && !payLaid_(had) ? payKeep_(had) : null, dp = PropertiesService.getDocumentProperties(), open = plVis_().open;
  if (had && !payLaid_(had)) {
    const all = had.getRange(1, 1, had.getMaxRows(), had.getMaxColumns());
    all.breakApart(); all.clearDataValidations(); all.clearNote();
    had.clear();
    had.showRows(1, had.getMaxRows()); had.showColumns(1, had.getMaxColumns());
  }
  const sh = ensureSize_(sheetOf_(ss, PAY_SHEET), PY.show + 3, PAY_KEY), V = () => SpreadsheetApp.newDataValidation(), dict = ss.getSheetByName(DICT_SHEET), row = (r, n) => sh.getRange(r, 1, n || 1, 3);
  const box = (r, n) => sh.getRange(r, 3, n || 1, 1).setDataValidation(V().requireCheckbox().build()).setHorizontalAlignment('center').setVerticalAlignment('middle');
  const head = (r, v) => row(r).setValues([v]).setFontWeight('bold').setBackground(HDR_HEAD_BG).setFontColor(HDR_HEAD_FG).setVerticalAlignment('middle');
  // верх
  row(1, PL.win).setBackground(DK.tile).setFontColor(DK.text).setVerticalAlignment('middle').setWrap(true);
  [PL.title, PL.month, PL.win, PL.res].forEach(r => row(r).merge());
  row(PL.title).setFontSize(16).setFontWeight('bold'); sh.getRange(PL.title, 1).setValue(PAY_SHEET); sh.setRowHeight(PL.title, 34);
  row(PL.month).setFontSize(12).setFontWeight('bold'); row(PL.win).setFontColor('#56C596');
  row(PL.res).setWrap(true).setFontColor('#5f6368').setVerticalAlignment('middle');
  if (sh.getRange(PL.res, 1).getValue() === '') sh.getRange(PL.res, 1).setValue(PAY_HINT);
  sh.getRange(PL.undo, 1, 1, 2).merge().setWrap(true).setFontColor('#5f6368').setVerticalAlignment('middle'); box(PL.undo).setBackground('#e6f4ea').setValue(false);
  // список
  head(PL.nearHead, [PAY_NEAR_T, 'скільки', 'сплачено']); head(PL.allHead, [PAY_ALL_T, 'на місяць', 'показати']);
  [PL.nearHead, PL.allHead].forEach(r => sh.getRange(r, 2, 1, 2).setHorizontalAlignment('right').setFontWeight('normal').setFontSize(9));
  const list = (r, n) => {
    sh.getRange(r, 1, n, 1).setWrap(true).setVerticalAlignment('middle');
    sh.getRange(r, 2, n, 1).setHorizontalAlignment('right').setVerticalAlignment('middle').setNumberFormat('#,##0');
    sh.getRange(r, PAY_KEY, n, 1).setNumberFormat('@');
  };
  list(PL.near, PL_NEAR); box(PL.near, PL_NEAR).setBackground('#e6f4ea'); sh.setRowHeights(PL.near, PL_NEAR, 32);
  if (open.fill === undefined) open.fill = 1;                             // «Доповнити» одразу розгорнута: там чекають на вас
  [PL_FILL].concat(PL_GROUPS).forEach(x => {
    const p = PL.g[x[0]];
    list(p.head, 1); list(p.first, p.max); sh.setRowHeights(p.first, p.max, 28);
    row(p.first, p.max).setBorder(null, null, true, null, null, true, '#e8eaed', SpreadsheetApp.BorderStyle ? SpreadsheetApp.BorderStyle.SOLID : null);
    if (String(sh.getRange(p.head, 1).getValue()) === '') sh.getRange(p.head, 1).setValue(x[1]);
    row(p.head).setBackground(p.hint ? '#fef7e0' : '#f1f3f4').setFontWeight('bold'); box(p.head).setValue(!!open[x[0]]); sh.getRange(p.head, PAY_KEY).setValue('info|'); sh.setRowHeight(p.head, 32);
  });
  row(PL.g.fill.hint).merge().setWrap(true).setFontColor('#5f6368').setVerticalAlignment('middle'); payText_(sh, PL.g.fill.hint, FILL_HINT);
  box(PL.g.arch.first + 1, PL.g.arch.max - 1).setBackground('#e6f4ea');
  // форми
  const inp = (r, n) => { for (let i = 0; i < n; i++) sh.getRange(r + i, 2, 1, 2).merge(); sh.getRange(r, 2, n, 2).setBackground(PL_YELLOW).setHorizontalAlignment('left').setWrap(true); sh.getRange(r, 1, n, 1).setFontWeight('bold').setWrap(true).setVerticalAlignment('middle'); };
  [[PY.head, PAY_ADD, 'add'], [PY.chHead, PAY_CH, 'ch']].forEach(x => { row(x[0]).setBackground('#f1f3f4').setFontWeight('bold').setVerticalAlignment('middle'); sh.getRange(x[0], 1).setValue(x[1]); box(x[0]).setValue(!!open[x[2]]); sh.setRowHeight(x[0], 32); });
  inp(PY.kind, PY.cat - PY.kind + 1); inp(PY.which, 3);
  sh.getRange(PY.kind, 1).setValue(PAY_KIND_T);
  sh.getRange(PY.kind, 2).setDataValidation(V().requireValueInList(PAY_KINDS.map(k => k.name)).setAllowInvalid(false).build());
  if (sh.getRange(PY.kind, 2).getValue() === '') sh.getRange(PY.kind, 2).setValue(keep && PAY_KINDS.some(k => k.name === String(keep[0][0])) ? keep[0][0] : PAY_KIND_DEF);
  if (keep) sh.getRange(PY.name, 2, PAY_FIELDS.length, 1).setValues(keep.slice(1));
  if (dict) sh.getRange(PY.cat, 2).setDataValidation(V().requireValueInRange(dict.getRange('A' + D_FIRST + ':A' + D_LAST)).setAllowInvalid(false).build());
  [PY.say, PY.chSay].forEach(r => row(r).merge().setWrap(true).setFontColor('#5f6368').setVerticalAlignment('middle'));
  [[PY.add, 'Додати'], [PY.go, 'Зробити']].forEach(x => { sh.getRange(x[0], 1, 1, 2).merge().setHorizontalAlignment('right').setFontWeight('bold').setVerticalAlignment('middle'); sh.getRange(x[0], 1).setValue(x[1]); box(x[0]).setBackground('#e6f4ea').setValue(false); sh.setRowHeight(x[0], 32); });
  sh.getRange(PY.which, 1, 3, 1).setValues([['Який'], ['Що зробити'], ['Нове значення']]);
  sh.getRange(PY.what, 2).setDataValidation(V().requireValueInList(Object.keys(PAY_DO).map(k => PAY_DO[k])).setAllowInvalid(false).build());
  sh.getRange(PY.show, 1, 1, 2).merge().setWrap(true).setFontColor('#5f6368').setVerticalAlignment('middle'); box(PY.show).setValue(dp.getProperty(PL_SHOW_PROP) === '1'); sh.setRowHeight(PY.show, 48);
  [[1, 196], [2, 104], [3, 58]].forEach(x => sh.setColumnWidth(x[0], x[1]));
  try { sh.setHiddenGridlines(true); } catch (e) { /* вигляд не критичний */ }
  try { sh.hideColumns(PAY_KEY, sh.getMaxColumns() - PAY_KEY + 1); } catch (e) { /* службова колонка: схована */ }
  dp.deleteProperty(PAY_NAMES_PROP); dp.setProperty(PAY_EDIT_PROP, '0');  // список порожній: заповнити одразу
  plVisPut_(sh, { n: {}, open: open, was: {} });
  return sh;
}
const PAY_LOAN_ASK = 'впишіть на «' + PAY_SHEET + '», угорі, у «Доповнити», платіж з банку (Mono → «Кредити»)';
const PAY_KIND_T = 'Що додаєте', PAY_NAMES_PROP = 'pay_names';

/** Підписи й клітинки під обраний вид (форму розгорнуто: спершу всі рядки на виду, тоді зайві сховати). */
function payForm_(sh, k) {
  sh.showRows(PY.name, PAY_FIELDS.length);
  PAY_FIELDS.forEach(x => { const r = PY[x]; sh.getRange(r, 1).setValue(k.f[x] || ''); if (!k.f[x]) { sh.hideRows(r, 1); sh.getRange(r, 2).setValue(''); } });
  sh.getRange(PY.sum, 2, 3, 1).setNumberFormat('#,##0'); sh.getRange(PY.day, 2).setNumberFormat(PAY_ONCE.indexOf(k.id) >= 0 ? 'dd.mm.yyyy' : '0');
  sh.getRange(PY.cat, 2).setNote(k.id === 'bud' ? '' : 'Порожньо: таблиця обере сама за назвою.');
}

/** Список «Який» у «Змінити»: лише чинні рядки. */
function payNames_(sh, names) {
  const dp = PropertiesService.getDocumentProperties(), l = names.filter((n, i) => names.indexOf(n) === i).sort((a, b) => a.localeCompare(b, 'uk')).slice(0, 200), sig = md5Short_(l.join('\n')), c = sh.getRange(PY.which, 2);
  if (dp.getProperty(PAY_NAMES_PROP) === sig) return;
  if (l.length) c.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(l).setAllowInvalid(false).build()); else c.clearDataValidations();
  dp.setProperty(PAY_NAMES_PROP, sig);
}

/** Написати в об'єднаний рядок: під формою (PY.say, PY.chSay) або вгорі: він сам під довгий текст не розтягується. */
function payText_(sh, r, text) {
  const t = nbsp_(text), c = sh.getRange(r, 1), w = r === PL.month ? 38 : r === PL.undo ? 41 : 52;
  if (String(c.getValue()) !== t) { c.setValue(t); sh.setRowHeight(r, t === '' ? 6 : 10 + 18 * Math.max(1, Math.ceil(t.length / w))); }
}

/* ---------- запис ---------- */

/** Рядок на «Регулярні»: вільне місце або нечіпаний приклад (спершу з тією самою назвою). r: { name, cat, amt, day, from, to, who, kind, total, fee }. → { i, name } або null: місця немає */
function payPut_(ss, r) {
  const sh = ss.getSheetByName(REG_SHEET);
  let rd = regRoomRead_(sh);
  if (!rd.room.length && regArchive_(ss).length) rd = regRoomRead_(sh);      // місця немає: давно закрите й вимкнене поступається (1.1.0)
  const names = rd.v.map(v => String(v[0]).trim()), low = names.map(n => n.toLowerCase());
  let i = rd.v.findIndex((v, k) => low[k] === r.name.toLowerCase() && regRank_(v, rd.notes[k]) === 2), name = r.name;
  if (i < 0) {
    for (let k = 2; low.indexOf(name.toLowerCase()) >= 0; k++) name = r.name + ' (' + k + ')';
    if (!rd.room.length) return null;
    i = rd.room[0].i;
  }
  if (rd.v[i].some(x => x !== '' && x !== null)) regRowClear_(sh, i);
  sh.getRange(REG_FIRST + i, 1, 1, REG_IN_N).setValues([[name, r.cat, round2_(r.amt), r.day, REG_PER[0], r.from ? Utilities.parseDate(r.from, ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd') : '', r.to ? Utilities.parseDate(r.to, ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd') : '', r.who || '', MOD_YES, '', r.kind || '', r.total || '', r.kind === RK.parts ? 0 : r.fee || '', '', '', '']]);
  return { i: i, name: name };
}

/** Рядок у журнал: перший вільний під усіма. → рядок аркуша або 0 */
function payJournal_(ss, key, sum, cat, note, status) {
  const j = ss.getSheetByName(JOURNAL), rows = readJournal_(ss);
  let last = -1;
  rows.forEach((r, i) => { if (!r.blank || (r.bank || []).some(x => x !== '' && x !== null) || (r.ord !== '' && r.ord !== null)) last = i; });
  if (last + 1 >= rows.length) return 0;
  j.getRange(rows[last + 1].row, 1, 1, 5).setValues([[Utilities.parseDate(key, ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd'), sum, cat, note, status]]);
  return rows[last + 1].row;
}

/** Додати з форми. → { ok, text } */
function payAdd_(ss, x, today) {
  const id = x.k.id, dp = PropertiesService.getDocumentProperties(), types = catTypes_(ss), m = money0_, cat = x.cat || payCat_(id, x.name, types, readRules_(ss));
  let last, text;
  if (PAY_ONCE.indexOf(id) >= 0) {
    if (!payJournal_(ss, x.date, x.sum, cat, x.name, id === 'get' ? STATUS_WAIT : STATUS_PLAN)) return { ok: false, text: 'У «' + JOURNAL + '» немає вільного рядка.' };
    last = { kind: 'row', key: fiveRowKey_({ key: x.date, b: x.sum, c: cat, d: x.name }) }; text = '«' + x.name + '», ' + m(x.sum) + ', ' + dd_(x.date);
    dp.setProperty('lastEdit', String(Date.now()));
  } else if (id === 'bud') {
    const old = regListAll_(ss).find(r => r.budget && r.on && r.cat === cat && !r.who);
    if (old) { ss.getSheetByName(REG_SHEET).getRange(REG_FIRST + old.i, 3).setValue(x.sum); last = { kind: 'set', i: old.i, name: old.name, was: old.amt }; text = 'бюджет «' + cat + '»: ' + m(old.amt) + ' → ' + m(x.sum); }
    else { const p = payPut_(ss, { name: cat, cat: cat, amt: x.sum, day: 1, kind: RK.budget }); if (!p) return { ok: false, text: payFull_() }; last = { kind: 'reg', name: p.name }; text = 'бюджет «' + cat + '», ' + m(x.sum) + ' на місяць'; }
  } else {
    const debt = { parts: RK.parts, loan: RK.inst, owe: RK.owe, lent: RK.lent }[id], body = id === 'loan' ? x.sum - x.fee : x.sum;
    const p = payPut_(ss, { name: x.name, cat: cat, amt: body, day: x.day, from: debt ? payFirst_(x.day, today) : '', kind: debt || '', total: !debt ? '' : id === 'owe' || id === 'lent' ? x.n : round2_(body * x.n), fee: x.fee });
    if (!p) return { ok: false, text: payFull_() };
    last = { kind: 'reg', name: p.name }; text = '«' + p.name + '», ' + m(x.sum) + ', ' + x.day + '-го';
  }
  dp.setProperty(PAY_PROP, JSON.stringify(Object.assign(last, { t: Date.now(), text: text })));
  dp.setProperty('reg_edit', String(Date.now()));
  return { ok: true, text: '✓ Додано: ' + text + (cat && id !== 'bud' ? ' · ' + cat : '') + '.' };
}
function payFull_() { return 'Усі ' + (REG_LAST - REG_FIRST + 1) + ' рядків зайняті. Закрийте платіж, якого вже немає: на «' + PAY_SHEET + '» впишіть біля нього 0. Він піде в архів і звільнить місце.'; }

/** Скасувати останню зміну: у формі чи в списку (plUndo_). */
function payUndo_(ss) {
  const dp = PropertiesService.getDocumentProperties(), last = jsonProp_(dp, PAY_PROP), sh = ss.getSheetByName(REG_SHEET);
  if (!last) return { ok: false, text: 'Скасовувати нічого.' };
  dp.deleteProperty(PAY_PROP);
  if (last.kind === 'row') {
    const o = readJournal_(ss).find(r => (r.e === STATUS_PLAN || r.e === STATUS_WAIT) && fiveRowKey_(r) === last.key), j = ss.getSheetByName(JOURNAL);
    if (!o) return { ok: false, text: 'Рядок у «' + JOURNAL + '» вже змінено: приберіть його там.' };
    j.getRange(o.row, 1, 1, J_INPUT_N).setValues([Array(J_INPUT_N).fill('')]); j.getRange(o.row, colNum_(JC.bankId), 1, J_MOVE_N).setValues([emptyBank_().concat(['', ''])]);
  } else if (['raw', 'bank', 'plan', 'fill'].indexOf(last.kind) >= 0) {
    const bad = plUndo_(ss, last);
    if (bad) return { ok: false, text: bad };
  } else {
    const r = plRule_(ss, { i: typeof last.i === 'number' ? last.i : -1, name: last.name }), a = last.arch ? ss.getSheetByName(REG_ARCH_SHEET) : null;
    if (!r) return { ok: false, text: plOld_(ss).some(x => x.name === last.name) ? '«' + last.name + '» уже в «Архіві»: поверніть там галочкою.' : 'Такого платежу вже немає.' };
    if (last.kind === 'reg') regRowClear_(sh, r.i); else sh.getRange(REG_FIRST + r.i, last.col || 3).setValue(last.was);
    if (a) a.getRange(last.arch, 1).setValue(Utilities.parseDate(todayKey_(ss), ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd'));   // знову лише в архіві
  }
  plOwnBack_(ss, last.own);
  dp.setProperties({ reg_edit: String(Date.now()), lastEdit: String(Date.now()) });
  return { ok: true, text: '↩ Скасовано: ' + last.text + '.' };
}

/** Що й де змінюємо (розділ «Змінити», v: його три клітинки). → { rule, plan, act, val, f, w: payDoWhat_ } або { err } */
function payPick_(ss, v, today, rows) {
  const name = String(v[0] || '').trim(), act = String(v[1] || ''), val = goalSum_(v[2]).v || 0, nw = act === PAY_DO.name ? fillName_(v[2]) : '';
  if (!name || !act) return { err: 'Оберіть платіж і що з ним зробити.' };
  const calc = regCalc_(ss, rows, today), rule = plRule_(ss, { i: -1, name: name });
  if (!rule) return { err: 'Такого платежу вже немає.' };
  const plan = rows.filter(o => isPlan_(o.e) && o.key && o.d.indexOf(REG_TAG + name + ':') === 0).sort((a, b) => (a.key < b.key ? -1 : 1))[0] || null, f = goalFacts_(ss, Object.assign({}, calc, { rows: rows, today: today }));
  const w = payDoWhat_(act, rule, calc.w.state[rule.i] || {}, plan, val, f, nw);
  return w.err ? { err: w.err } : { rule: rule, plan: plan, act: act, val: val, name: nw, f: f, w: w, rows: rows };
}

/** Зробити зміну. → { ok, text } */
function payDo_(ss, p, today) {
  const reg = ss.getSheetByName(REG_SHEET), j = ss.getSheetByName(JOURNAL), tz = ss.getSpreadsheetTimeZone(), r = p.rule, row = REG_FIRST + r.i, dp = PropertiesService.getDocumentProperties(), m = money0_;
  const own = plOwn_(p.rows || readJournal_(ss), r.name);
  let last = null, text;
  const set = (col, v, was) => { reg.getRange(row, col).setValue(v); last = { kind: 'set', i: r.i, name: r.name, col: col, was: was }; };
  if (p.act === PAY_DO.sum) { const v = round2_(p.val - (r.debt ? r.fee : 0)); set(3, v, r.amt > 0 ? r.amt : ''); text = '«' + r.name + '»: ' + (r.amt > 0 ? m(r.amt + r.fee) + ' → ' : '') + m(p.val) + (r.per === REG_PER[1] ? ' раз на квартал' : r.per === REG_PER[2] ? ' раз на рік' : ' на місяць'); }
  else if (p.act === PAY_DO.name) { const got = regRename_(ss, r, p.name); last = { kind: 'fill', name: got, was: r.name }; text = '«' + r.name + '»: тепер «' + got + '»'; }
  else if (p.act === PAY_DO.day) { set(4, Math.round(p.val), r.day); text = '«' + r.name + '»: тепер ' + Math.round(p.val) + '-го'; }
  else if (p.act === PAY_DO.flex) { set(colNum_(REG_FLEX.col), REG_FLEX.yes, r.flexSet); text = '«' + r.name + '» можна переносити: забракне грошей до зарплати, і таблиця порадить сплатити його після неї'; }
  else if (p.act === PAY_DO.close) { if (r.debt) set(colNum_(RC.closed), Utilities.parseDate(today, tz, 'yyyy-MM-dd'), ''); else set(9, MOD_NO, MOD_YES);
    const k = r.per === REG_PER[1] ? 1 / 3 : r.per === REG_PER[2] ? 1 / 12 : 1, free = r.budget || r.cash || r.kind === RK.lent || TYPES_IN.indexOf(catTypes_(ss)[r.cat]) >= 0 ? 0 : (r.amt + r.fee) * k;
    text = '«' + r.name + '» закрито' + (free >= 1 ? ': плюс ' + m(free) + ' на місяць' : ''); }
  else if (p.act === PAY_DO.one) { j.getRange(p.plan.row, 2).setValue(p.val); last = { kind: 'plan', day: p.plan.key, cat: p.plan.c, d: String(p.plan.d).split(' · ')[0], sum: Number(p.plan.b) }; text = '«' + r.name + '» ' + dd_(p.plan.key) + ': цього разу ' + m(p.val); }
  else if (r.debt) { const to = plusMonth_(p.plan.key); j.getRange(p.plan.row, 1).setValue(Utilities.parseDate(to, tz, 'yyyy-MM-dd')); last = { kind: 'plan', day: to, cat: p.plan.c, d: String(p.plan.d).split(' · ')[0], back: p.plan.key }; text = '«' + r.name + '»: платіж ' + dd_(p.plan.key) + ' перенесено на ' + dd_(to) + ', того місяця їх буде два'; }
  else { j.getRange(p.plan.row, colNum_(JC.status)).setValue(STATUS_DONE); last = { kind: 'plan', day: p.plan.key, cat: p.plan.c, d: String(p.plan.d).split(' · ')[0], done: 1, was: p.plan.e }; text = '«' + r.name + '» ' + dd_(p.plan.key) + ': пропускаємо'; }
  dp.setProperty(PAY_PROP, JSON.stringify(Object.assign(last, { t: Date.now(), text: text }, own.length ? { own: own } : {})));
  dp.setProperties({ reg_edit: String(Date.now()), lastEdit: String(Date.now()) });
  return { ok: true, text: '✓ ' + text + '.' };
}

/** Чи забракне картки після витрати sum від дня key: найнижчий день «Днів» разом з лімітом. → { k, need } або null (вистачає чи й так бракує) */
function payGap_(ss, sum, key) {
  const sh = ss.getSheetByName(DAYS_SHEET), D = mainByLabel_(ss), tz = ss.getSpreadsheetTimeZone(), lim = modOn_('credit') ? Number(D('Кредитний ліміт')) || 0 : 0;
  if (!sh || !(sum > 0)) return null;
  let low = null;
  sh.getRange(DAYS_FIRST, 1, DAYS_ROWS, 12).getValues().forEach(r => { const k = dateKey_(r[0], tz), v = r[11]; if (/^\d{4}-/.test(k) && k >= key && typeof v === 'number' && isFinite(v) && (!low || v < low.v)) low = { k: k, v: v }; });
  return low && low.v + lim >= 0 && low.v + lim < sum - 0.5 ? { k: low.k, need: round2_(sum - low.v - lim) } : null;
}

/** Порахувати «Що зміниться» для форми. */
function paySayNow_(ss, sh, x, today) {
  const need = payNeed_(x);
  if (need) return payText_(sh, PY.say, x.name || x.sum || x.n || x.cat ? 'Ще впишіть: ' + need + '.' : PAY_SAY);
  const f = goalFacts_(ss, { today: today }), s = jsonProp_(PropertiesService.getDocumentProperties(), GOAL_PROP) || {}, rest = s.sum && s.rate && s.have !== null ? round2_(Math.max(0, s.sum - s.have) * s.rate) : null;
  const had = x.k.id === 'bud' ? (f.src.rules.find(r => r.budget && r.on && r.cat === x.cat && !r.who) || {}).amt || 0 : 0, what = payWhat_(x, f, today, had), first = x.date || (x.day ? payFirst_(x.day, today) : today);
  payText_(sh, PY.say, paySay_({ x: x, f: f, rest: rest, what: what, win: s.win || null, rule: s.rule, gap: what && x.k.id !== 'in' && x.k.id !== 'bud' ? payGap_(ss, x.sum, first) : null, today: today }));
}

/**
 * Правки записуються по черзі: імпорт чи попередня правка саме переставляє журнал, і номер рядка за мить уже інший. Не дочекались: нічого не записано, так і кажемо.
 * fn(newer): newer() каже, що за цей час ви вписали ще щось: плани перерахує остання правка.
 */
function payQueue_(sh, fn) {
  const lock = LockService.getScriptLock(), dp = PropertiesService.getDocumentProperties(), id = String(Date.now() + Math.random());
  dp.setProperty(PAY_SEQ_PROP, id);
  if (!lock.tryLock(1500)) {
    payRes_(sh, { ok: true, text: '⏳ Таблиця саме рахує: запишу за мить.' });
    if (!lock.tryLock(PAY_WAIT_MS)) { payFail_(sh, 'Таблиця зайнята, нічого не записано. Повторіть за хвилину.'); return; }
  }
  try { fn(() => dp.getProperty(PAY_SEQ_PROP) !== id); SpreadsheetApp.flush(); } finally { lock.releaseLock(); }
}
const PAY_SEQ_PROP = 'pay_seq', PAY_DONE_PROP = 'pay_done', PAY_WAIT_MS = 60 * 1000;

/**
 * Форма: записуємо те, що було в ній у мить дотику (v), навіть якщо поки чекали черги, ви вже вписуєте наступне; і лише раз, хоч би скільки разів торкнулись, поки таблиця думала.
 * box: рядок галочки; fn: зробити й повернути { ok, text } або текст, чого бракує; say: де відповісти; r0, n: клітинки форми (спорожнюємо, якщо в них досі те саме).
 */
function payOnce_(ss, sh, box, say, r0, n, fn) {
  const dp = PropertiesService.getDocumentProperties(), read = () => JSON.stringify(sh.getRange(r0, 2, n, 1).getValues()), sig = read(), t0 = Date.now();
  payQueue_(sh, newer => {
    const was = jsonProp_(dp, PAY_DONE_PROP) || {}, off = () => sh.getRange(box, 3).setValue(false);
    if (was.sig === sig && was.t > t0) { off(); return; }                  // поки чекали, цей самий дотик уже записано
    const done = fn();
    if (typeof done === 'string') { off(); payText_(sh, say, done); return; }
    if (done.ok) { dp.setProperty(PAY_DONE_PROP, JSON.stringify({ sig: sig, t: Date.now() })); if (read() === sig) sh.getRange(r0, 2, n, 1).setValues(Array.from({ length: n }, () => [''])); }
    off(); payText_(sh, say, done.text);
    payDone_(ss, sh, Object.assign(done, { sync: done.ok }), newer);
  });
}

/** Відповідь у рядку вгорі: стоїть, доки зміну можна скасувати, а без неї 10 хв (payDraw_). */
function payRes_(sh, done) { payText_(sh, PY.res, done.text); sh.getRange(PY.res, 1).setFontColor(done.ok ? '#188038' : PL_HOT); PropertiesService.getDocumentProperties().setProperty(PAY_SAY_PROP, String(Date.now())); }

/** Правка впала на півдорозі (Google не відповів чи зайнято): сказати, а список поверне найближчий запуск. */
function payFail_(sh, text) {
  try { PropertiesService.getDocumentProperties().setProperty('reg_edit', String(Date.now())); payRes_(sh, { ok: false, text: text || 'Не вийшло. Спробуйте ще раз за хвилину.' }); [PY.undo, PY.add, PY.go].forEach(r => sh.getRange(r, 3).setValue(false)); } catch (x) { /* Google не відповідає */ }
  paySoon_();
}
function paySoon_() { try { soonPlan_(SORT_SOON_MS); } catch (e) { /* порахує mbsTick */ } }

/** Відповідь на правку: рядок угорі, далі перерахунок (done.sync) чи лише новий список (done.draw). newer: payQueue_ */
function payDone_(ss, sh, done, newer) {
  const dp = PropertiesService.getDocumentProperties(), was = done.tell ? jsonProp_(dp, GOAL_PROP) : null;
  payRes_(sh, done);
  if (!done.sync && !done.draw) return;
  if (newer && newer()) { if (done.sync) paySoon_(); return; }   // ви вже вписали наступне: перерахує воно (а як ні, запуск за хвилину)
  try { if (!done.sync) { payDraw_(ss); return; } regPlansSync_(ss); } catch (e) { dp.setProperty('reg_edit', String(Date.now())); paySoon_(); return; }   // уже записано: перерахує запуск за хвилину
  const t = was ? plShift_(was, jsonProp_(dp, GOAL_PROP)) : '';
  if (t) payText_(sh, PY.res, done.text + t);
}

/** Правка на «💳 Платежі» (mbsEdit). */
function payEdit_(e) {
  const sh = e.range.getSheet(), ss = sh.getParent(), tz = ss.getSpreadsheetTimeZone(), today = todayKey_(ss), dp = PropertiesService.getDocumentProperties(), r0 = e.range.getRow(), r1 = e.range.getLastRow(), c0 = e.range.getColumn(), c1 = e.range.getLastColumn();
  if (!payLaid_(sh)) { if (!codeNew_()) { dp.setProperty('reg_edit', String(Date.now())); paySoon_(); } return false; }   // полагодить payDraw_
  const hit = (a, b, c) => r0 <= b && r1 >= a && c0 <= c && c1 >= c, on = r => hit(r, r, 3) && (r0 === r1 && c0 === c1 && e.value !== undefined ? String(e.value).toUpperCase() === 'TRUE' : sh.getRange(r, 3).getValue() === true);
  if (plToggle_(ss, sh, hit)) return true;
  if (r1 >= PL.g.fill.first && r0 < PL.end) {                              // список (59_Payments.gs) і «Доповнити» (61_Fill.gs)
    const z = plRead_(sh, e);
    if (!z) return true;
    dp.setProperty(PAY_EDIT_PROP, String(Date.now()));
    payQueue_(sh, newer => {
      const got = plEdit_(ss, sh, z, today);
      if (got && got.quiet && got.text) {                                  // борг звірено: видно одразу, решту рахує найближчий запуск, щоб не чекати після кожної цифри
        payRes_(sh, got);
        if (got.ok) { const v = plVis_(); v.n.undo = payUndoLine_(sh, dp) ? 1 : 0; plVisPut_(sh, v); dp.setProperty('goal_due', '1'); paySoon_(); }
      } else if (got && !got.quiet) payDone_(ss, sh, got, newer);
    });
    return true;
  }
  if (on(PY.undo)) {
    dp.setProperty(PAY_EDIT_PROP, String(Date.now()));
    payQueue_(sh, newer => { const u = payUndo_(ss); sh.getRange(PY.undo, 3).setValue(false); payDone_(ss, sh, Object.assign(u, { sync: u.ok, draw: true }), newer); });
    return true;
  }
  if (hit(PY.kind, PY.kind, 2)) payForm_(sh, payRead_(sh, tz, today).k);
  ['sum', 'n', 'fee'].filter(k => hit(PY[k], PY[k], 2)).forEach(k => { const c = sh.getRange(PY[k], 2), v = c.getValue(), n = typeof v === 'string' && v !== '' ? goalSum_(v).v : null; if (n !== null) c.setValue(n); });
  const x = payRead_(sh, tz, today);
  if (hit(PY.day, PY.day, 2) && x.date && Object.prototype.toString.call(sh.getRange(PY.day, 2).getValue()) !== '[object Date]') sh.getRange(PY.day, 2).setValue(Utilities.parseDate(x.date, tz, 'yyyy-MM-dd'));
  if (hit(PY.name, PY.name, 2) && x.name && x.k.f.cat && x.k.id !== 'bud' && !x.cat) { x.cat = payCat_(x.k.id, x.name, catTypes_(ss), readRules_(ss)); if (x.cat) sh.getRange(PY.cat, 2).setValue(x.cat); }
  const pick = () => sh.getRange(PY.which, 2, 3, 1).getValues().map(r => r[0]);
  if (on(PY.add)) payOnce_(ss, sh, PY.add, PY.say, PY.name, PY.cat - PY.name + 1, () => { const need = payNeed_(x); return need ? 'Ще впишіть: ' + need + '.' : payAdd_(ss, x, today); });
  else if (on(PY.go)) {
    const v = pick();
    payOnce_(ss, sh, PY.go, PY.chSay, PY.which, 3, () => { const p = payPick_(ss, v, today, readJournal_(ss)); return p.err || payDo_(ss, p, today); });
  } else if (hit(PY.which, PY.val, 2)) {
    const p = payPick_(ss, pick(), today, readJournal_(ss)), s = jsonProp_(dp, GOAL_PROP) || {}, rest = s.sum && s.rate && s.have !== null ? round2_(Math.max(0, s.sum - s.have) * s.rate) : null;
    payText_(sh, PY.chSay, p.err || (p.w.what ? misEffect_(p.f, rest, goalRun_(p.f, rest, null), p.w.what).text : 'Дата цілі та сама') + '. Поставте галочку, і зроблю.');
  } else if (hit(PY.kind, PY.cat, 2)) paySayNow_(ss, sh, x, today);
  return true;
}
