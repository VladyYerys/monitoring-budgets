/** 57_Pay.gs: «➕ Платіж»: додати чи змінити платіж з телефона, перед записом видно, що станеться з метою; звірка боргів одним списком (версія 0.10.0). */

/*
 * Вкладка з клітинок, дві колонки. Джерело правди й далі «Регулярні» (і «Журнал» для разового): форма лише заповнює їхній рядок.
 *   Додати: що саме (PAY_KINDS), далі три-чотири клітинки. Категорію, «Як часто», «Вид», «Суму всього» (платіж × кількість), комісію й «З» ставить скрипт.
 *         Рядок «Що зміниться» рахується тим самим goalRun_: скільки лишається на місяць, дата мети до й після, чи вистачить картки. «↩ Скасувати»: останнє.
 *   Змінити: рядок зі списку: нова сума, лише цього разу, новий день, пропустити найближчий, закрити.
 *   Звірити борги: усі відкриті борги, одна клітинка на кожен: «Залишилось сплатити» з застосунку банку. Те саме, що вписати в «Лишилось» на «Регулярних».
 */

const PY = { title: 1, res: 2, head: 4, kind: 5, name: 6, sum: 7, n: 8, fee: 9, day: 10, cat: 11, say: 12, add: 13, undo: 14, chHead: 16, which: 17, what: 18, val: 19, chSay: 20, go: 21, dHead: 23, debt: 24, note: 55 };
const PAY_DEBTS = 30, PAY_KEY = 3, PAY_PROP = 'pay_last', PAY_EDIT_PROP = 'pay_edit', PAY_FIELDS = ['name', 'sum', 'n', 'fee', 'day', 'cat'];
const PAY_HINT = 'Кілька клітинок, і перед записом видно, що зміниться.', PAY_SAY = 'Впишіть, і тут буде видно, що зміниться.';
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
const PAY_DO = { sum: 'нова сума', one: 'нова сума лише цього разу', day: 'новий день', skip: 'пропустити найближчий', close: 'закрити' };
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

/** «Що зміниться». a: { x, f, rest, what, win (goalWin_), gap: { k, need } | null, today } */
function paySay_(a) {
  const x = a.x, id = x.k.id, out = [], m = money0_;
  if (id === 'lent' || id === 'get') return 'Стане «' + STATUS_WAIT + '»: видно з датою, а в прогноз і дату мети не йде, доки не прийде.';
  if (id === 'save') return 'Дату мети не рухає: відкладене йде на неї.';
  if (id === 'parts' || id === 'loan') { const last = addMonths_(payFirst_(x.day, a.today).slice(0, 7), x.n - 1); out.push('Усього ' + m(x.sum * x.n) + ', останній платіж у ' + ymIn_(last) + ' ' + last.slice(0, 4) + '.'); }
  const base = goalRun_(a.f, a.rest, null), r = goalRun_(a.f, a.rest, a.what), e = misEffect_(a.f, a.rest, base, a.what), b0 = base.months[0].free, b1 = r.months[0].free;
  if (Math.abs(b0 - b1) >= 1) out.push('Лишається на місяць: ' + m(b0) + ' → ' + m(b1) + '.');
  if (id === 'once' && typeof a.f.end === 'number' && x.date.slice(0, 7) <= a.today.slice(0, 7)) out.push('На картці на кінець місяця: ' + m(a.f.end) + ' → ' + m(a.f.end - x.sum) + '.');   // решта місяця в дату не йде: показуємо окремо
  out.push(e.text + '.');
  if (id === 'parts' && e.days > 0 && a.win && ymDiff_(a.win.ym, a.today.slice(0, 7)) <= 6 && ymDiff_(a.win.ym, a.today.slice(0, 7)) >= 0) out.push('Або зачекати: у ' + ymIn_(a.win.ym) + ' закриється ' + namesText_(a.win.names, 1) + ', ' + m(a.win.per) + ' на місяць вільні.');
  if (a.gap) out.push('⛔ ' + dd_(a.gap.k) + ' картки не вистачить: бракуватиме ' + m(a.gap.need) + '.');
  return out.join(' ');
}

/** Що змінить правка наявного рядка: { err } або { what (null: дата та сама), say }. rule: regListAll_, st: стан боргу, plan: найближчий план журналу. */
function payDoWhat_(act, rule, st, plan, val, f) {
  const l = f.lines.find(y => y.name === rule.name), per = l ? l.per : rule.amt, bank = rule.debt && rule.kind !== RK.owe && rule.kind !== RK.lent, n = l && l.kind === 'debt' && l.last ? Math.max(1, ymDiff_(l.last, l.next) + 1) : 0;
  if ((act === PAY_DO.sum || act === PAY_DO.one) && !(val > 0)) return { err: 'Впишіть нову суму.' };
  if (act === PAY_DO.day && !(val >= 1 && val <= 31)) return { err: 'Впишіть день місяця, від 1 до 31.' };
  if ((act === PAY_DO.one || act === PAY_DO.skip) && !plan) return { err: 'Найближчого плану в журналі ще немає.' };
  if (act === PAY_DO.skip && bank) return { err: 'Платіж банку пропустити не можна: домовтесь з банком про нову дату.' };
  if (rule.debt && rule.closed && act !== PAY_DO.sum) return { err: 'Цей борг уже закрито.' };
  if (rule.kind === RK.lent || !l || l.kind === 'save') return { what: rule.budget && (act === PAY_DO.sum || act === PAY_DO.close) ? { life: round2_(Math.max(f.life.bud - rule.amt + (act === PAY_DO.sum ? val : 0), f.life.fact) - f.life.per) } : null };
  if (act === PAY_DO.day) return { what: null };
  if (l.kind === 'in') return { what: act === PAY_DO.sum ? { income: val - rule.amt } : act === PAY_DO.close ? { income: -per } : goalOne_(f, plan.key, rule.cat, act === PAY_DO.one ? Number(plan.b) - val : Number(plan.b)) };
  if (act === PAY_DO.sum) return { what: { drop: [rule.name], add: [{ name: rule.name, per: val, n: n && l.left ? Math.max(1, Math.ceil(l.left / Math.max(1, val - rule.fee))) : 0, from: nextYm_(f.today.slice(0, 7)) }] } };
  if (act === PAY_DO.close) return { what: { drop: [rule.name] } };
  return { what: act === PAY_DO.skip && rule.debt ? { once: 0 } : goalOne_(f, plan.key, '', act === PAY_DO.one ? val - Number(plan.b) : -Number(plan.b)) };
}

/** Відкриті борги для звірки: [{ name, text, left }] у порядку «Регулярних». */
function payDebts_(rules, state) {
  return rules.filter(r => r.debt && r.on && !r.closed && r.kind !== RK.lent && (state[r.i] || {}).left !== 0).map(r => { const s = state[r.i] || {}; return { name: r.name, text: r.name + '\n' + (r.amt > 0 ? money0_(r.amt + r.fee) + ' · ' : '') + r.day + '-го' + (r.bankLeft ? ' · звірено ' + dd_(r.bankLeft.day) : ''),
    left: typeof s.left === 'number' ? s.left : null }; });
}

/* ---------- аркуш ---------- */

function payRead_(sh, tz, today) {
  const v = sh.getRange(PY.kind, 2, PY.cat - PY.kind + 1, 1).getValues().map(r => r[0]), at = k => v[PY[k] - PY.kind], num = z => { const n = goalSum_(z).v; return n === null ? 0 : n; };
  const k = PAY_KINDS.find(z => z.name === String(at('kind'))) || PAY_KINDS[0], d = at('day'), once = PAY_ONCE.indexOf(k.id) >= 0, dn = typeof d === 'number' ? d : Number((/^\s*(\d{1,2})(?:[\s-]*го)?\s*$/i.exec(String(d)) || [])[1] || 0);
  return { k: k, name: workName_(at('name')), sum: num(at('sum')), n: k.id === 'owe' || k.id === 'lent' ? num(at('n')) : Math.round(num(at('n'))), fee: k.f.fee ? num(at('fee')) : 0, day: !once && dn >= 1 && dn <= 31 ? Math.round(dn) : 0, date: once ? workDay_(d, tz, today) : '', cat: String(at('cat') || '').trim() };
}

function payLaid_(sh) { return !!sh && [[PY.head, '➕ Додати'], [PY.chHead, '✏️ Змінити наявний'], [PY.dHead, '🏦 Звірити борги']].every(x => String(sh.getRange(x[0], 1).getValue()) === x[1]); }

/** Вкладка «➕ Платіж»: будова й вигляд. */
function buildPay_(ss) {
  const sh = ensureSize_(sheetOf_(ss, PAY_SHEET), PY.note + 3, PAY_KEY), V = () => SpreadsheetApp.newDataValidation(), pair = r => sh.getRange(r, 1, 1, 2), dict = ss.getSheetByName(DICT_SHEET), reg = ss.getSheetByName(REG_SHEET);
  sh.getRange(1, 1, 3, PAY_KEY).setBackground(DK.tile).setFontColor(DK.text).setVerticalAlignment('middle').setWrap(true);
  pair(PY.title).merge().setFontSize(16).setFontWeight('bold'); sh.getRange(PY.title, 1).setValue('➕ Платіж'); sh.setRowHeight(PY.title, 34);
  pair(PY.res).merge(); if (sh.getRange(PY.res, 1).getValue() === '') sh.getRange(PY.res, 1).setValue(PAY_HINT);
  [[PY.head, '➕ Додати', ''], [PY.chHead, '✏️ Змінити наявний', ''], [PY.dHead, '🏦 Звірити борги', 'лишилось сплатити']].forEach(x => pair(x[0]).setValues([[x[1], x[2]]]).setFontWeight('bold').setBackground(HDR_HEAD_BG).setFontColor(HDR_HEAD_FG));
  const inp = (r, n) => sh.getRange(r, 2, n, 1).setBackground('#fff2cc').setHorizontalAlignment('left').setWrap(true), box = r => sh.getRange(r, 1).setDataValidation(V().requireCheckbox().build()).setHorizontalAlignment('center').setBackground('#e6f4ea').setValue(false);
  inp(PY.kind, PY.cat - PY.kind + 1); inp(PY.which, 3); inp(PY.debt, PAY_DEBTS);
  sh.getRange(PY.kind, 1, PY.cat - PY.kind + 1, 1).setFontWeight('bold').setWrap(true).setVerticalAlignment('middle');
  sh.getRange(PY.kind, 1).setValue('Що додаєте');
  sh.getRange(PY.kind, 2).setDataValidation(V().requireValueInList(PAY_KINDS.map(k => k.name)).setAllowInvalid(false).build());
  if (sh.getRange(PY.kind, 2).getValue() === '') sh.getRange(PY.kind, 2).setValue(PAY_KIND_DEF);
  sh.getRange(PY.sum, 2, 3, 1).setNumberFormat('#,##0.##');
  if (dict) sh.getRange(PY.cat, 2).setDataValidation(V().requireValueInRange(dict.getRange('A' + D_FIRST + ':A' + D_LAST)).setAllowInvalid(false).build());
  [PY.say, PY.chSay].forEach(r => pair(r).merge().setWrap(true).setFontColor('#5f6368').setVerticalAlignment('middle'));
  box(PY.add); sh.getRange(PY.add, 2).setValue('Додати').setFontWeight('bold');
  box(PY.undo); sh.getRange(PY.undo, 2).setWrap(true);
  sh.getRange(PY.which, 1, 3, 1).setValues([['Який'], ['Що зробити'], ['Нове значення']]).setFontWeight('bold');
  if (reg) sh.getRange(PY.which, 2).setDataValidation(V().requireValueInRange(reg.getRange('A' + REG_FIRST + ':A' + REG_LAST)).setAllowInvalid(false).build());
  sh.getRange(PY.what, 2).setDataValidation(V().requireValueInList(Object.keys(PAY_DO).map(k => PAY_DO[k])).setAllowInvalid(false).build());
  sh.getRange(PY.val, 2).setNumberFormat('#,##0.##');
  box(PY.go); sh.getRange(PY.go, 2).setValue('Зробити').setFontWeight('bold');
  sh.getRange(PY.debt, 1, PAY_DEBTS, 1).setWrap(true); sh.getRange(PY.debt, 2, PAY_DEBTS, 1).setNumberFormat('#,##0').setVerticalAlignment('middle');
  sh.getRange(PY.debt, PAY_KEY, PAY_DEBTS, 1).setNumberFormat('@');
  pair(PY.note).merge().setWrap(true).setFontColor('#5f6368');
  sh.getRange(PY.note, 1).setValue('Цифра в застосунку банку, «Залишилось сплатити». Вписали: далі таблиця віднімає лише нові платежі. Усе це ті самі рядки, що на «' + REG_SHEET + '»: там видно їх разом.');
  sh.setColumnWidth(1, 190); sh.setColumnWidth(2, 190); sh.setRowHeight(PY.note, 64);
  try { sh.setHiddenGridlines(true); } catch (e) { /* вигляд не критичний */ }
  try { sh.hideColumns(PAY_KEY, sh.getMaxColumns() - PAY_KEY + 1); } catch (e) { /* службова колонка: схована */ }
  payForm_(sh, PAY_KINDS.find(k => k.name === String(sh.getRange(PY.kind, 2).getValue())) || PAY_KINDS[0]);
  return sh;
}

/** Підписи й клітинки під обраний вид. */
function payForm_(sh, k) {
  PAY_FIELDS.forEach(x => { const r = PY[x]; sh.getRange(r, 1).setValue(k.f[x] || ''); if (k.f[x]) sh.showRows(r, 1); else { sh.hideRows(r, 1); sh.getRange(r, 2).setValue(''); } });
  sh.getRange(PY.day, 2).setNumberFormat(PAY_ONCE.indexOf(k.id) >= 0 ? 'dd.mm.yyyy' : '0');
  sh.getRange(PY.cat, 2).setNote(k.id === 'bud' ? '' : 'Порожньо: таблиця обере сама за назвою.');
}

/** Написати в рядок під формою (r: PY.say чи PY.chSay) або вгорі (PY.res). */
function payText_(sh, r, text) {
  const t = nbsp_(text), c = sh.getRange(r, 1);
  if (String(c.getValue()) !== t) { c.setValue(t); sh.setRowHeight(r, 10 + 18 * Math.max(1, Math.ceil(t.length / 54))); }
}

/** Борги для звірки й «Скасувати»: після синхронізації планів. Список не рухається 10 хв після вашої правки. */
function payDraw_(ss, rules, state) {
  const sh = ss.getSheetByName(PAY_SHEET), dp = PropertiesService.getDocumentProperties();
  if (!payLaid_(sh)) return;
  const last = jsonProp_(dp, PAY_PROP), undo = last && Date.now() - last.t < 48 * 3600 * 1000 ? '↩ Скасувати: ' + last.text : '';
  if (String(sh.getRange(PY.undo, 2).getValue()) !== undo) sh.getRange(PY.undo, 2).setValue(undo);
  goalRowsShow_(sh, 'payUndo', PY.undo, undo ? 1 : 0, 1);
  if (Date.now() - Number(dp.getProperty(PAY_EDIT_PROP) || 0) < FV_IDLE_MS) return;
  const list = payDebts_(rules, state).slice(0, PAY_DEBTS), cur = sh.getRange(PY.debt, 1, PAY_DEBTS, PAY_KEY).getValues(), want = Array.from({ length: PAY_DEBTS }, (x, i) => (list[i] ? [list[i].text, list[i].left === null ? '' : list[i].left, list[i].name] : ['', '', '']));
  if (want.some((r, i) => r.some((v, j) => String(cur[i][j]) !== String(v)))) sh.getRange(PY.debt, 1, PAY_DEBTS, PAY_KEY).setValues(want);
  goalRowsShow_(sh, 'payDebt', PY.debt, list.length, PAY_DEBTS);
  goalRowsShow_(sh, 'payHead', PY.dHead, list.length ? 1 : 0, 1); goalRowsShow_(sh, 'payNote', PY.note, list.length ? 1 : 0, 1);
}

/* ---------- запис ---------- */

/** Рядок на «Регулярні»: вільне місце або нечіпаний приклад (спершу з тією самою назвою). r: { name, cat, amt, day, from, to, who, kind, total, fee }. → { i, name } або null: місця немає */
function payPut_(ss, r) {
  const sh = ss.getSheetByName(REG_SHEET), rd = regRoomRead_(sh), names = rd.v.map(v => String(v[0]).trim()), low = names.map(n => n.toLowerCase());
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
function payFull_() { return 'На «' + REG_SHEET + '» немає вільного рядка: видаліть там зайвий рядок або приклад.'; }

/** Скасувати останнє додане чи змінене. */
function payUndo_(ss) {
  const dp = PropertiesService.getDocumentProperties(), last = jsonProp_(dp, PAY_PROP), sh = ss.getSheetByName(REG_SHEET);
  if (!last) return { ok: false, text: 'Скасовувати нічого.' };
  dp.deleteProperty(PAY_PROP);
  if (last.kind === 'row') {
    const o = readJournal_(ss).find(r => (r.e === STATUS_PLAN || r.e === STATUS_WAIT) && fiveRowKey_(r) === last.key), j = ss.getSheetByName(JOURNAL);
    if (!o) return { ok: false, text: 'Рядок у «' + JOURNAL + '» вже змінено: приберіть його там.' };
    j.getRange(o.row, 1, 1, J_INPUT_N).setValues([Array(J_INPUT_N).fill('')]); j.getRange(o.row, colNum_(JC.bankId), 1, J_MOVE_N).setValues([emptyBank_().concat(['', ''])]);
  } else {
    const r = regListAll_(ss).find(y => y.name === last.name);
    if (!r) return { ok: false, text: 'Такого рядка на «' + REG_SHEET + '» вже немає.' };
    if (last.kind === 'reg') regRowClear_(sh, r.i); else sh.getRange(REG_FIRST + r.i, last.col || 3).setValue(last.was);
  }
  dp.setProperties({ reg_edit: String(Date.now()), lastEdit: String(Date.now()) });
  return { ok: true, text: '↩ Скасовано: ' + last.text + '.' };
}

/** Що й де змінюємо (розділ «Змінити»). → { rule, plan, act, val, f, w: payDoWhat_ } або { err } */
function payPick_(ss, sh, today, rows) {
  const v = sh.getRange(PY.which, 2, 3, 1).getValues().map(r => r[0]), name = String(v[0] || '').trim(), act = String(v[1] || ''), val = goalSum_(v[2]).v || 0;
  if (!name || !act) return { err: 'Оберіть платіж і що з ним зробити.' };
  const calc = regCalc_(ss, rows, today), rule = regListAll_(ss).find(r => r.name === name);
  if (!rule) return { err: 'Такого рядка на «' + REG_SHEET + '» вже немає.' };
  const plan = rows.filter(o => isPlan_(o.e) && o.key && o.d.indexOf(REG_TAG + name + ':') === 0).sort((a, b) => (a.key < b.key ? -1 : 1))[0] || null, f = goalFacts_(ss, Object.assign({}, calc, { rows: rows, today: today }));
  const w = payDoWhat_(act, rule, calc.w.state[rule.i] || {}, plan, val, f);
  return w.err ? { err: w.err } : { rule: rule, plan: plan, act: act, val: val, f: f, w: w };
}

/** Зробити зміну. → { ok, text } */
function payDo_(ss, p, today) {
  const reg = ss.getSheetByName(REG_SHEET), j = ss.getSheetByName(JOURNAL), tz = ss.getSpreadsheetTimeZone(), r = p.rule, row = REG_FIRST + r.i, dp = PropertiesService.getDocumentProperties(), m = money0_;
  let last = null, text;
  const set = (col, v, was) => { reg.getRange(row, col).setValue(v); last = { kind: 'set', i: r.i, name: r.name, col: col, was: was }; };
  if (p.act === PAY_DO.sum) { const v = round2_(p.val - (r.debt ? r.fee : 0)); set(3, v, r.amt); text = '«' + r.name + '»: ' + m(r.amt + r.fee) + ' → ' + m(p.val) + ' на місяць'; }
  else if (p.act === PAY_DO.day) { set(4, Math.round(p.val), r.day); text = '«' + r.name + '»: тепер ' + Math.round(p.val) + '-го'; }
  else if (p.act === PAY_DO.close) { if (r.debt) set(colNum_(RC.closed), Utilities.parseDate(today, tz, 'yyyy-MM-dd'), ''); else set(9, MOD_NO, MOD_YES); text = '«' + r.name + '» закрито'; }
  else if (p.act === PAY_DO.one) { j.getRange(p.plan.row, 2).setValue(p.val); text = '«' + r.name + '» ' + dd_(p.plan.key) + ': цього разу ' + m(p.val); }
  else if (r.debt) { const to = plusMonth_(p.plan.key); j.getRange(p.plan.row, 1).setValue(Utilities.parseDate(to, tz, 'yyyy-MM-dd')); text = '«' + r.name + '»: платіж ' + dd_(p.plan.key) + ' перенесено на ' + dd_(to) + ', того місяця їх буде два'; }
  else { j.getRange(p.plan.row, colNum_(JC.status)).setValue(STATUS_DONE); text = '«' + r.name + '» ' + dd_(p.plan.key) + ': пропускаємо'; }
  if (last) dp.setProperty(PAY_PROP, JSON.stringify(Object.assign(last, { t: Date.now(), text: text })));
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
  payText_(sh, PY.say, paySay_({ x: x, f: f, rest: rest, what: what, win: s.win || null, gap: what && x.k.id !== 'in' && x.k.id !== 'bud' ? payGap_(ss, x.sum, first) : null, today: today }));
}

/** Правка на «➕ Платіж» (mbsEdit). */
function payEdit_(e) {
  const sh = e.range.getSheet(), ss = sh.getParent(), tz = ss.getSpreadsheetTimeZone(), today = todayKey_(ss), dp = PropertiesService.getDocumentProperties(), r0 = e.range.getRow(), r1 = e.range.getLastRow(), c0 = e.range.getColumn(), c1 = e.range.getLastColumn();
  if (!payLaid_(sh)) return false;
  const hit = (a, b, c) => r0 <= b && r1 >= a && c0 <= c && c1 >= c, on = r => hit(r, r, 1) && sh.getRange(r, 1).getValue() === true;
  dp.setProperty(PAY_EDIT_PROP, String(Date.now()));
  // борги: одна цифра на рядок; синхронізацію робить найближчий запуск, щоб не чекати після кожної
  if (hit(PY.debt, PY.debt + PAY_DEBTS - 1, 2)) {
    for (let r = Math.max(r0, PY.debt); r <= Math.min(r1, PY.debt + PAY_DEBTS - 1); r++) {
      const v = sh.getRange(r, 1, 1, PAY_KEY).getValues()[0], name = String(v[2] || '');
      if (!name || v[1] === '') continue;
      const a = fiveAnswer_(ss, 'left|' + name, v[1]);
      sh.getRange(r, 1).setValue(a.ok ? '✓ ' + name + '\nзвірено' : '⚠️ ' + name + '\n' + a.text);
    }
    dp.setProperty('goal_due', '1');
    try { soonPlan_(SORT_SOON_MS); } catch (x) { /* порахує mbsTick */ }
    return true;
  }
  let done = null;
  if (hit(PY.kind, PY.kind, 2)) payForm_(sh, payRead_(sh, tz, today).k);
  ['sum', 'n', 'fee'].filter(k => hit(PY[k], PY[k], 2)).forEach(k => { const c = sh.getRange(PY[k], 2), v = c.getValue(), n = typeof v === 'string' && v !== '' ? goalSum_(v).v : null; if (n !== null) c.setValue(n); });
  const x = payRead_(sh, tz, today);
  if (hit(PY.day, PY.day, 2) && x.date && Object.prototype.toString.call(sh.getRange(PY.day, 2).getValue()) !== '[object Date]') sh.getRange(PY.day, 2).setValue(Utilities.parseDate(x.date, tz, 'yyyy-MM-dd'));
  if (hit(PY.name, PY.name, 2) && x.name && x.k.f.cat && x.k.id !== 'bud' && !x.cat) { x.cat = payCat_(x.k.id, x.name, catTypes_(ss), readRules_(ss)); if (x.cat) sh.getRange(PY.cat, 2).setValue(x.cat); }
  if (on(PY.add)) {
    sh.getRange(PY.add, 1).setValue(false);
    const need = payNeed_(x);
    if (need) { payText_(sh, PY.say, 'Ще впишіть: ' + need + '.'); return true; }
    done = payAdd_(ss, x, today);
    if (done.ok) { sh.getRange(PY.name, 2, PY.cat - PY.name + 1, 1).setValues(Array.from({ length: PY.cat - PY.name + 1 }, () => [''])); payText_(sh, PY.say, PAY_SAY); }
  } else if (on(PY.undo)) { sh.getRange(PY.undo, 1).setValue(false); done = payUndo_(ss); }
  else if (hit(PY.which, PY.val, 2) || on(PY.go)) {
    const go = on(PY.go), p = payPick_(ss, sh, today, readJournal_(ss));
    if (go) sh.getRange(PY.go, 1).setValue(false);
    if (p.err) { payText_(sh, PY.chSay, p.err); return true; }
    if (go) { done = payDo_(ss, p, today); sh.getRange(PY.which, 2, 3, 1).setValues([[''], [''], ['']]); payText_(sh, PY.chSay, ''); }
    else {
      const s = jsonProp_(dp, GOAL_PROP) || {}, rest = s.sum && s.rate && s.have !== null ? round2_(Math.max(0, s.sum - s.have) * s.rate) : null, base = goalRun_(p.f, rest, null);
      payText_(sh, PY.chSay, (p.w.what ? misEffect_(p.f, rest, base, p.w.what).text : 'Дата мети та сама') + '. Поставте галочку, і зроблю.');
    }
  } else if (hit(PY.kind, PY.cat, 2)) paySayNow_(ss, sh, x, today);
  if (done) {
    payText_(sh, PY.res, done.text);
    if (done.ok) { dp.setProperty(PAY_EDIT_PROP, '0'); regPlansSync_(ss); }
  }
  return true;
}
