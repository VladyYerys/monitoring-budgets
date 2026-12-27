/** 53_Goal.gs: «🎯 Мої цілі»: куди ви йдете, коли дійдете і що рухає цю дату (версія 0.7.0). */

/*
 * Аркуш «🎯 Мої цілі» перший серед вкладок і має дві колонки (A…B), тож на телефоні видно весь. Угорі те саме, що в ранковій картинці: ціль, дата,
 * скільки вже є, найближча перемога й ваше бачення одним реченням. Далі «П'ять хвилин» (54_Five.gs), «Моє бачення» (58_Goals.gs), під ними клітинки для вводу (GL.name…GL.have):
 * що, скільки, валюта, до коли, навіщо, з якої банки рахувати.
 * Ще до трьох цілей поруч (58_Goals.gs): кожна своїм блоком нижче, з часткою вільних грошей; головній решта.
 *
 * Дату рахує goalRun_, місяць за місяцем від наступного: дохід з «Регулярних» мінус платежі, борги, податки ФОП і життя. Борг закінчився: його гроші
 * вільні. Спершу закривається мінус на картці, далі все вільне йде на ціль (разом з тим, що ви й так плануєте відкладати).
 *   Дохід: лише рядки надходжень «Регулярних». Гроші, які вам винні, не рахуються, доки не прийшли.
 *   Життя: бюджети або факт останніх повних місяців без оплат за планами, більше з двох: скільки справді йде, а не скільки хотілося б.
 *   Невідомо, скільки лишилось за боргом (порожні «Лишилось» і «Сума всього»): його платіж не закінчується ніколи, тож дата «не пізніше, ніж …»,
 *   і аркуш каже, у скількох покупок бракує суми; дописують її на «💳 Платежах», угорі (61_Fill.gs). Нічого не вигадуємо.
 * «Що буде, якщо» (what у goalRun_) це той самий рахунок з однією зміною.
 * Дата щодня пишеться на схований «Щоденник цілей»: видно, коли й чому вона зрушила.
 */

/** Скільки запитань на тиждень і місій у «П'яти хвилинах» (54_Five.gs). */
const FV_N = 5, FV_MIS = 3;
/** Скільки цілей поруч з головною (58_Goals.gs). */
const GM_N = 3;
/**
 * Рядки аркуша. Нова версія додає свій блок посередині, тож номери рухаються: будова ставиться заново (buildGoal_), а вписане вами переноситься за
 * підписами в колонці A (goalKeep_).
 */
const GL = (() => {
  const g = { title: 1, when: 2, bar: 3, pace: 4, win: 5, ask: 6, vline: 7 };
  let r = 8;
  const put = (k, n) => { g[k] = r; r += n || 1; };
  put('five'); put('q', FV_N); put('more'); put('all'); put('misHead'); put('mis', FV_MIS * 2); put('pick', 2);          // «П'ять хвилин» (версія 0.8.0)
  put('visHead'); ['vis', 'val', 'p0', 'p1', 'p2'].forEach(k => put(k)); put('visSay', 2);                                  // «Моє бачення» (версія 1.2.0, 58_Goals.gs)
  put('head'); ['name', 'sum', 'cur', 'by', 'why', 'jar'].forEach(k => put(k)); put('have', 2);
  for (let i = 0; i < GM_N; i++) put('m' + i, 5);
  put('moreAdd', 2);                                                     // ще цілі (версія 1.0.0)
  put('resHead'); ['resJar', 'resHave', 'resPer', 'resGoal', 'resRule'].forEach(k => put(k)); put('resSay', 2); put('work', 2);          // «Запас» (версія 0.10.0), друга робота (0.9.1)
  put('calcHead'); put('calc', 10); put('roadHead'); put('road', 13); put('owe', 2); put('note');
  return g;
})();
const GOAL_COL = 2, GOAL_KEY = 6, GOAL_CALC_N = 9, GOAL_ROAD_N = 12;   // GOAL_KEY: схована F, службові позначки рядків
const GOAL_LABELS = { name: 'Що', sum: 'Скільки', cur: 'Валюта', by: 'До коли', why: 'Навіщо', jar: 'Банка', have: 'Уже є' };
const GOAL_INPUTS = ['name', 'sum', 'cur', 'by', 'why', 'jar', 'have'];
const GOAL_HEADS = ['Куди йду', 'Головна ціль'], GOAL_CALC_HEAD = 'Як рахуємо', GOAL_ROAD_HEAD = 'Коли стає легше';
const GOAL_CUR = ['₴', '$', '€'], GOAL_CUR_CODE = { '$': 840, '€': 978 };
const GOAL_PROP = 'goal_state', GOAL_SNAP_PROP = 'goal_snap', GOAL_BASE_PROP = 'goal_base', GOAL_TOLD_PROP = 'goal_told', FX_PROP = 'fx', SAV_FX_PROP = 'sav_fx';
const GOAL_MONTHS = 600, GOAL_KEEP = 24, GOAL_FAR = 120;                 // рахуємо до 50 років; показуємо 24 місяці; далі, ніж за 10 років, дату не називаємо
const GOAL_LIFE_MONTHS = 3, GOAL_SHIFT_SAY = 3;                          // життя: скільки повних місяців; про зсув дати кажемо від трьох днів
const GOAL_LOG_COLS = ['Дата', 'Ціль', 'Дата цілі', 'Плюс з', 'Уже є', 'Лишається на місяць, ₴', 'Що змінилось', 'Рішення'], GOAL_LOG_MAX = 1500;
const GOAL_NOTES = {
  sum: 'Просто число. Валюту можна дописати тут же («20 000 $») або вибрати нижче.',
  by: 'До коли хочете дійти: дата, «грудень 2028» або рік. Порожньо: просто покажемо, коли вийде.',
  jar: 'Банка Mono чи інше накопичення («' + PAY_SHEET + '», «Собі й накопичення»), у якому збираєте. «Уже є» тоді бере скрипт.',
  have: 'Скільки вже зібрано. Вибрано банку: пише скрипт. Без банки: впишіть самі.',
};
const GOAL_NOTE = 'Дату рахує скрипт щодня й після кожної вашої правки. Дохід: той, що на «' + PAY_SHEET + '». Гроші, які вам винні чи які ви чекаєте за роботу, не рахуються, ' +
  'доки не прийшли. Усе вільне йде на ціль, разом із «Заощадженнями» й «Заплати собі». Це арифметика з ваших цифр, а не фінансова порада.';

/* ---------- дрібне ---------- */

const MONTHS_GEN = ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня', 'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'];
const MONTHS_IN = ['січні', 'лютому', 'березні', 'квітні', 'травні', 'червні', 'липні', 'серпні', 'вересні', 'жовтні', 'листопаді', 'грудні'];
function nextYm_(ym) { return addDays_(lastDayOf_(ym), 1).slice(0, 7); }
/** Скільки місяців від b до a. */
function ymDiff_(a, b) { return (Number(a.slice(0, 4)) - Number(b.slice(0, 4))) * 12 + Number(a.slice(5, 7)) - Number(b.slice(5, 7)); }
/** «вересня 2027»; той самий рік, що й today: «вересня». */
function ymGen_(ym, today) { return MONTHS_GEN[Number(ym.slice(5, 7)) - 1] + (today && today.slice(0, 4) === ym.slice(0, 4) ? '' : ' ' + ym.slice(0, 4)); }
function ymIn_(ym) { return MONTHS_IN[Number(ym.slice(5, 7)) - 1]; }
/** Чиста функція: 1 місяць, 2 місяці, 5 місяців. */
function plural_(n, one, few, many) { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many; }
function monthsN_(n) { return n + ' ' + plural_(n, 'місяць', 'місяці', 'місяців'); }
function daysN_(n) { return n + ' ' + plural_(n, 'день', 'дні', 'днів'); }
/** «20 000 $», «900 000 ₴». */
function goalMoney_(v, cur) { return money0_(v).replace('₴', cur || '₴'); }
/** Назви в лапках: «А», «Б» і ще 3. */
function namesText_(list, max) {
  const n = max || 3, a = list.slice(0, n).map(x => '«' + x + '»'), more = list.length - a.length;
  return more > 0 ? a.join(', ') + ' і ще ' + more : a.length > 1 ? a.slice(0, -1).join(', ') + ' і ' + a[a.length - 1] : a.join('');
}

/** Чиста функція: сума з клітинки: число, «20 000 $», «900 тис.», «1,2 млн». → { v: число або null, cur: '' | '₴' | '$' | '€' } */
function goalSum_(x) {
  if (typeof x === 'number') return { v: isFinite(x) && x > 0 ? round2_(x) : null, cur: '' };
  const s = String(x === null || x === undefined ? '' : x).toLowerCase().replace(/[\s\u00a0]/g, '');
  const cur = /\$|usd|дол/.test(s) ? '$' : /€|eur|євр/.test(s) ? '€' : /₴|грн|uah/.test(s) ? '₴' : '';
  const m = s.match(/(\d+(?:[.,]\d+)*)(млн|тис|к|k)?/);
  if (!m) return { v: null, cur: cur };
  let t = m[1];
  if (/^\d{1,3}([.,]\d{3})+$/.test(t)) t = t.replace(/[.,]/g, '');       // «20.000» і «20,000»: тисячі
  const v = Number(t.replace(',', '.')) * (m[2] === 'млн' ? 1e6 : m[2] ? 1e3 : 1);
  return { v: isFinite(v) && v > 0 ? round2_(v) : null, cur: cur };
}

/** Чиста функція: «до коли» з клітинки: дата, «31.12.2028», «12.2028», «грудень 2028», «2028». → 'рррр-мм-дд' (місяць чи рік: останній день) або '' */
function goalDay_(x, tz) {
  const k = dateKey_(x, tz).trim().toLowerCase();
  if (/^\d{4}-\d\d-\d\d$/.test(k)) return k;
  let m = k.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (m) { const d = m[3] + '-' + pad2_(Number(m[2])); return Number(m[2]) >= 1 && Number(m[2]) <= 12 && Number(m[1]) >= 1 && pad2_(Number(m[1])) <= lastDayOf_(d).slice(8) ? d + '-' + pad2_(Number(m[1])) : ''; }
  m = k.match(/^(\d{1,2})[.\/](\d{4})$/);
  if (m) return Number(m[1]) >= 1 && Number(m[1]) <= 12 ? lastDayOf_(m[2] + '-' + pad2_(Number(m[1]))) : '';
  m = k.match(/([а-яіїє]{3,})\s*(\d{4})/);
  if (m) { const i = MONTHS_UA.findIndex((n, j) => n.slice(0, 3) === m[1].slice(0, 3) || MONTHS_GEN[j].slice(0, 3) === m[1].slice(0, 3)); return i >= 0 ? lastDayOf_(m[2] + '-' + pad2_(i + 1)) : ''; }
  m = k.match(/^(\d{4})$/);
  return m && Number(m[1]) > 2000 && Number(m[1]) < 2200 ? m[1] + '-12-31' : '';
}

/* ---------- курс (раз на день, відкритий метод Mono без токена) ---------- */

/** Чиста функція: відповідь /bank/currency → { '$': { buy, sell }, '€': { buy, sell } } до гривні. */
function fxParse_(list) {
  const out = {};
  (Array.isArray(list) ? list : []).forEach(x => {
    const c = Object.keys(GOAL_CUR_CODE).find(k => GOAL_CUR_CODE[k] === Number(x && x.currencyCodeA));
    if (!c || Number(x.currencyCodeB) !== 980) return;
    const buy = Number(x.rateBuy) || Number(x.rateCross) || 0, sell = Number(x.rateSell) || Number(x.rateCross) || 0;
    if (buy > 0 && sell > 0) out[c] = { buy: buy, sell: sell };
  });
  return out;
}

/** Збережений курс: { d, '$', '€' } або null. */
function fxGet_() { return jsonProp_(PropertiesService.getDocumentProperties(), FX_PROP); }

/** Курс на сьогодні: один запит на день; не вийшло: лишається вчорашній, наступна спроба за годину. → як fxGet_ */
function fxSync_(today) {
  const dp = PropertiesService.getDocumentProperties(), cur = fxGet_();
  if (cur && (cur.d === today || (cur.bad && Date.now() - Number(cur.bad) < 3600 * 1000))) return cur;
  let got = {};
  try {
    const r = UrlFetchApp.fetch(MONO_API + '/bank/currency', { muteHttpExceptions: true });
    if (r.getResponseCode() === 200) got = fxParse_(JSON.parse(r.getContentText()));
  } catch (e) { got = {}; }
  const next = got.$ ? Object.assign({ d: today }, got) : Object.assign({}, cur || {}, { bad: Date.now() });
  dp.setProperty(FX_PROP, JSON.stringify(next));
  return next;
}

/* ---------- з чого складається місяць ---------- */

/**
 * Чиста функція: увімкнені рядки «Регулярних» → [{ name, kind: 'in' | 'must' | 'save' | 'debt', per (на місяць), row, … }].
 * Борг: next, last ('рррр-мм'; last '' : невідомо, скільки лишилось, noEnd), lastAmt, lastDay, left, fee, once (один платіж: кредит готівкою).
 * Не беремо: бюджети (вони в «житті»), «мені винні» (не дохід, доки не прийшло), «на погашення ліміту» (лишається на картці) і категорії без типу.
 */
function goalLines_(rules, state, types, today) {
  const out = [], ym0 = today.slice(0, 7);
  (rules || []).forEach(r => {
    if (!r.on || r.budget || !(r.amt > 0) || r.kind === RK.lent) return;
    const s = (state || {})[r.i] || {}, type = (types || {})[r.cat] || '', k = r.per === REG_PER[1] ? 1 / 3 : r.per === REG_PER[2] ? 1 / 12 : 1, row = REG_FIRST + r.i;
    if (r.debt) {
      if (r.closed || s.left === 0) return;
      const end = s.left !== null && s.left !== undefined, pay = round2_(r.amt + r.fee);
      if (r.cash) {
        const due = String(s.next || '');
        if (due) out.push({ name: r.name, kind: 'debt', per: s.nextAmt || pay, next: due.slice(0, 7), last: due.slice(0, 7), lastDay: due, lastAmt: s.nextAmt || pay, left: s.left, fee: r.fee, once: true, owe: r.kind === RK.owe, cat: r.cat, row: row });
        return;
      }
      out.push({ name: r.name, kind: 'debt', per: round2_(pay * k), next: String(s.next || '').slice(0, 7) || nextYm_(ym0), last: end ? String(s.last || s.next || ym0).slice(0, 7) : '', lastDay: end ? s.last || '' : '',
        lastAmt: k === 1 && end ? s.lastAmt || pay : 0, left: end ? s.left : null, fee: r.fee, noEnd: !end, owe: r.kind === RK.owe, cat: r.cat, row: row });
      return;
    }
    if (r.to && r.to < today) return;
    const kind = type === T_IN || type === T_CORR_IN ? 'in' : type === T_SAVE && r.cat !== CAT_INVEST ? 'save' : type && type !== T_RESERVE ? 'must' : '';
    if (kind) out.push({ name: r.name, kind: kind, per: round2_(r.amt * k), from: r.from ? r.from.slice(0, 7) : '', to: r.to ? r.to.slice(0, 7) : '', tax: type === T_TAX, cat: r.cat, row: row });
  });
  return out;
}

/**
 * Чиста функція: життя на місяць за фактом: «Витрати» останніх повних місяців (до трьох, від старту обліку) понад те, що стоїть рядками «Регулярних»: інакше оренда
 * порахувалась би двічі, і платежем, і життям. У кожній категорії віднімаємо оплати, що закрили плани, але не менше за суму її рядків (plan: { категорія: ₴ на місяць }):
 * місяці, яких скрипт ще не вів, планів у журналі не мають. Чернетка без категорії теж життя. Версія 1.0.1: місяць з окремим бюджетом (свята): без цих грошей, але не дешевший за
 * звичайний, інакше дорогий грудень усю зиму відсував би ціль вдруге. → { per, n } або null
 */
function goalLife_(rows, used, rules, types, today, start, plan) {
  const vals = [], year = addMonths_(today.slice(0, 7), 12), seas = (rules || []).filter(r => r.budget && r.on && r.amt > 0 && r.to && r.to.slice(0, 7) < year);
  for (let ym = prevYm_(today.slice(0, 7)), k = 0; k < GOAL_LIFE_MONTHS && (!start || ym + '-01' >= start); k++, ym = prevYm_(ym)) {
    const from = ym + '-01', to = addDays_(lastDayOf_(ym), 1), by = {}, paid = {};
    (rows || []).forEach(o => {
      const draft = o.e === STATUS_DRAFT;
      if (!o.key || o.key < from || o.key >= to || (o.i !== T_SPEND && !(draft && !o.c)) || o.kind === K_FOP || o.c === CAT_WORK_OUT || isPlan_(o.e) || isDone_(o.e)) return;   // матеріали для роботи: не життя, їх повертає робота (0.9.1)
      by[o.c] = (by[o.c] || 0) + (draft ? Math.max(0, -Number((o.bank || [])[2]) || 0) : Number(o.m) === 0 ? Number(o.o) || 0 : 0);
    });
    coveredSpend_(rows, used, rules, types, from, to, today, paid);
    const cats = Object.keys(by);
    if (!(cats.reduce((a, c) => a + by[c], 0) > 0.5)) continue;
    const own = {}, extra = {};
    cats.forEach(c => { own[c] = Math.max(0, by[c] - Math.max(paid[c] || 0, Math.min(by[c], (plan || {})[c] || 0))); });
    seas.filter(r => r.to >= from && (!r.from || r.from < to)).forEach(r => { extra[r.cat] = (extra[r.cat] || 0) + r.amt; });
    vals.push({ v: cats.reduce((a, c) => a + own[c], 0), more: Object.keys(extra).reduce((a, c) => a + extra[c], 0), in: Object.keys(extra).reduce((a, c) => a + Math.min(own[c] || 0, extra[c]), 0) });
  }
  const plain = vals.filter(x => !x.more), usual = plain.length ? plain.reduce((a, x) => a + x.v, 0) / plain.length : 0;
  const one = x => (!x.more ? x.v : plain.length ? Math.max(Math.min(x.v, usual), x.v - x.more) : x.v - x.in);
  return vals.length ? { per: round2_(vals.reduce((a, x) => a + one(x), 0) / vals.length), n: vals.length } : null;
}

/**
 * Чиста функція: бюджети на місяць. rules: «Регулярні», lines: goalLines_, dict: бюджети «Довідника» (categoryPlans_), own: які з них пише скрипт за «Регулярними».
 * Бюджет «Довідника» рахуємо понад щомісячні рядки тієї ж категорії, а не понад плани саме наступного місяця: річна страховка чи подарунок не зменшують життя назавжди.
 * → { per, room: { категорія: скільки бюджету ще не розписано }, some: [бюджети на певні місяці, як-от свята: рядки з початком і кінцем] }
 */
function goalBuds_(rules, lines, dict, own, today) {
  const ym = today.slice(0, 7), year = addMonths_(ym, 12), act = rules.filter(r => r.budget && r.on && r.amt > 0 && (!r.to || r.to >= today)), by = {}, room = {};
  const some = act.filter(r => (r.to && r.to.slice(0, 7) < year) || (r.from && r.from.slice(0, 7) > ym)), per = act.filter(r => some.indexOf(r) < 0), sum = o => Object.keys(o).reduce((a, k) => a + o[k], 0);
  per.forEach(r => { by[r.cat] = (by[r.cat] || 0) + r.amt; });
  lines.filter(l => l.cat && (l.kind === 'must' || l.kind === 'debt') && !l.once && (!l.from || l.from <= nextYm_(ym))).forEach(l => { by[l.cat] = (by[l.cat] || 0) + l.per; });
  Object.keys(dict).forEach(c => { const v = own[c] && own[c].plan === dict[c].plan ? 0 : round2_(dict[c].plan - (by[c] || 0)); if (v > 0) room[c] = v; });
  return { per: round2_(per.reduce((a, r) => a + r.amt, 0) + sum(room)), room: room, some: some.map(r => ({ name: r.name, kind: 'must', per: r.amt, from: r.from ? r.from.slice(0, 7) : '', to: r.to ? r.to.slice(0, 7) : '', short: true, cat: '', row: REG_FIRST + r.i })) };
}

/** Податки ФОП на місяць (0: модуля чи ФОП немає): 1 і 2 група фіксовано, 3 група: відсоток від доходу ФОП останніх трьох повних місяців; ЄСВ. */
function goalTax_(ss, rows, today) {
  if (!modOn_('fop')) return 0;
  const list = fopList_(ss), rt = list.length ? fopRates_(ss, Number(today.slice(0, 4))) : null, m0 = today.slice(0, 7) + '-01', from = addDays_(prevYm_(prevYm_(prevYm_(today.slice(0, 7)))) + '-01', 0);
  if (!rt) return 0;
  return round2_(list.reduce((a, f) => {
    const own = f.own === null ? null : f.own;
    const ep = f.group === 3 ? fopIncome_(rows, f.name, list.length <= 1, from, m0) / 3 * (own === null ? rt.ep3 : own) / 100 : own === null ? (f.group === 1 ? rt.ep1 : rt.ep2) : own;
    const vz = !f.vz ? 0 : f.group === 3 ? fopIncome_(rows, f.name, list.length <= 1, from, m0) / 3 * rt.vz3 / 100 : rt.vz12;
    return a + ep + vz + (f.esv ? rt.esv : 0);
  }, 0));
}

/**
 * Усе для рахунку. m (що вже прочитано): { rules, w, rows, today, types, loans, D }. → { today, lines, life: { per, bud, fact, n }, tax, start (≤ 0: мінус на картці
 * на кінець цього місяця), end (скільки на картці на кінець місяця або null), ones: [разові плани наступних місяців { ym, sum }], onesBy і room: для «➕ Платежу» (goalOne_),
 * more: інші цілі як вписані (goalMore_), others: ті з них, що збираються { name, rest, share },
 * limit: борг за лімітом картки зараз, loans: [позики ще без платежу], loanSum: на скільки їх, closed: [сплачені борги], wait: waitList_ (чого чекаємо: у рахунок не йде), src: { rows, rules, types, today } }
 */
function goalFacts_(ss, m) {
  m = m || {};
  const today = m.today || todayKey_(ss), rows = m.rows || (ss.getSheetByName(JOURNAL) ? readJournal_(ss) : []), types = m.types || catTypes_(ss), D = m.D || mainByLabel_(ss);
  const calc = m.w ? m : regCalc_(ss, rows, today), rules = calc.rules, num = l => { const v = D(l); return typeof v === 'number' && isFinite(v) ? v : null; };
  const lines = goalLines_(rules, calc.w.state, types, today);
  const b = goalBuds_(rules, lines, categoryPlans_(ss), jsonProp_(PropertiesService.getDocumentProperties(), 'reg_bud') || {}, today), bud = b.per;
  b.some.forEach(l => lines.push(l));
  const res = resRead_(ss), rl = resLine_(res, lines.filter(l => l.kind === 'save'), today);      // запас: доки збирається, його частка на ціль не йде (56_Reserve.gs)
  if (rl) lines.push(rl);
  const plan = {};
  lines.filter(l => l.kind === 'must' && l.cat).forEach(l => { plan[l.cat] = (plan[l.cat] || 0) + l.per; });
  let fact = goalLife_(rows, (calc.w || {}).used, rules, types, today, startKey_(ss), plan);
  if (!fact) { const pace = num('Витрачаєте ≈ на день'); if (pace > 0) fact = { per: round2_(pace * 30), n: 0 }; }        // повного місяця ще немає: темп останніх 30 днів
  const tax = Math.max(0, round2_(goalTax_(ss, rows, today) - lines.filter(l => l.tax).reduce((a, l) => a + l.per, 0)));     // податок уже рядком «Регулярних»: удруге не рахуємо
  const end = [num('Як зараз: на картці на кінець місяця'), num('Прогноз на кінець місяця (за планом)')].find(x => x !== null);
  const closed = rules.filter(r => r.debt && (r.closed || (calc.w.state[r.i] || {}).left === 0)).map(r => r.name);
  const more = m.more || goalMore_(ss, today).list;                       // інші цілі: вільне ділиться за частками (58_Goals.gs)
  const ones = goalOnes_(rows, today, b.room);
  return { today: today, limit: modOn_('credit') ? Math.max(0, num('Борг за лімітом зараз') || 0) : 0, loanSum: (calc.loans || []).reduce((a, x) => a + (Number(x.total) || 0), 0), end: end === undefined ? null : end, room: b.room, onesBy: ones.by, ones: ones.list, more: more, others: goalRunners_(more).map(x => ({ name: x.name, rest: x.rest, share: x.share })), res: res, wait: waitList_(rows, rules, calc.w.state, today), src: { rows: rows, rules: rules, types: types, today: today }, closed: closed, lines: lines, life: { per: Math.max(bud, fact ? fact.per : 0), bud: bud, fact: fact ? fact.per : 0, n: fact ? fact.n : 0 }, tax: tax, start: Math.min(0, end || 0),
    loans: (calc.loans || []).map(x => (typeof x === 'string' ? x : x.name)) };
}

/* ---------- рахунок дати ---------- */

/** Чиста функція: один місяць: { ym, in, must, debt, tax, life, free, once (разове цього місяця, зі знаком), ended: [рядки, що закінчились минулого місяця] }. */
function goalMonth_(f, lines, what, ym) {
  const s = { ym: ym, in: Number(what.income) || 0, must: 0, debt: 0, res: 0, tax: f.tax || 0, life: Math.max(0, (f.life ? f.life.per : 0) + (Number(what.life) || 0)), free: 0, once: 0, ended: [] };
  lines.forEach(l => {
    if (l.kind === 'debt') {
      if (l.last && ym > l.last) { if (!l.once && nextYm_(l.last) === ym) s.ended.push(l.name); return; }
      if (ym >= l.next) s.debt += l.last === ym && l.lastAmt ? l.lastAmt : l.per;
      return;
    }
    if (l.kind === 'save' || (l.from && ym < l.from)) return;
    if (l.to && ym > l.to) { if (l.kind === 'must' && nextYm_(l.to) === ym) s.ended.push(l.name); return; }
    s[l.kind] += l.per;
  });
  (f.ones || []).concat(what.ones || []).forEach(x => { if (x.ym === ym) s.once = round2_(s.once + x.sum); });
  s.free = round2_(s.in - s.must - s.debt - s.res - s.tax - s.life);
  return s;
}

/**
 * Чиста функція: коли з'явиться плюс і коли назбирається rest (₴; null: цілі немає). f: goalFacts_.
 * Кілька цілей (версія 1.0.0): f.others: [{ rest, share (0…1) }] поруч з головною; головній решта часток. Спершу закривається мінус на картці, далі все вільне ділиться
 * за частками; цілі, яка зібралась, її частка переходить іншим. f.ones: разові плани майбутніх місяців [{ ym, sum зі знаком }]: рухають дату, але не «лишається на місяць».
 * what (що буде, якщо): { once: ₴ одразу (мінус: витратити; плюс: на головну), ones: ще разові, add: [{ name, per, n (скільки місяців; 0: без кінця), from: 'рррр-мм' }],
 *   drop: [назви рядків], income: ±₴ на місяць, life: ±₴ на місяць, by: 'рррр-мм-дд' (скільки буде до цього дня) }
 * → { months (24), plus: 'рррр-мм' або '', date: 'рррр-мм-дд' або '', dates: [дата кожної цілі], need: скільки бракує на місяць, коли плюсу немає ніколи, by: { sum, n } }
 */
function goalRun_(f, rest, what) {
  const w = what || {}, drop = {}, ym0 = f.today.slice(0, 7), none = rest === null || rest === undefined, out = { months: [], plus: '', date: '', dates: [], need: 0, by: null };
  (w.drop || []).forEach(n => { drop[n] = true; });
  const lines = f.lines.filter(l => !drop[l.name]).concat((w.add || []).map(a => {
    const from = a.from || nextYm_(ym0);
    return { name: a.name || 'новий платіж', kind: 'debt', per: a.per, next: from, last: a.n > 0 ? addMonths_(from, a.n - 1) : '', lastAmt: 0 };
  }));
  const oth = (none ? [] : f.others || []).map(x => ({ left: Math.max(0, x.rest), share: x.share, date: '' })), start = round2_(Math.min(0, Number(f.start) || 0) + (Number(w.once) || 0));
  const top = { left: none ? 0 : Math.max(0, rest), share: Math.max(0, 1 - oth.reduce((a, x) => a + x.share, 0)), date: '' }, goals = none ? [] : [top].concat(oth), all = top.left;
  let hole = Math.max(0, -start), low = 0, n = 0;                        // hole: мінус, який закриваємо першим
  top.left = round2_(top.left - Math.max(0, start));
  if (w.path) out.path = [];
  goals.forEach(g => { if (g.left <= 0 && !(g === top && hole > 0)) g.date = f.today; });
  for (let k = 0, ym = nextYm_(ym0); k < GOAL_MONTHS; k++, ym = nextYm_(ym)) {
    const s = goalMonth_(f, lines, w, ym), sum = round2_(s.free + s.once), days = Number(lastDayOf_(ym).slice(8));
    low = s.free;
    if (!out.plus && s.free > 0.5) out.plus = ym;
    if (sum < 0) hole = round2_(hole - sum);
    else if (sum > 0) {
      const fill = Math.min(hole, sum);
      hole = round2_(hole - fill);
      let a = sum - fill, spent = fill;
      if (hole <= 0) for (let i = 0; i <= goals.length; i++) {            // ділимо, доки комусь ще треба: зібралась одна, її частка іншим
        const act = goals.filter(g => !g.date), part = act.reduce((x, g) => x + g.share, 0), of = g => (part > 0 ? g.share / part : g === act[0] ? 1 : 0);
        if (!act.length) break;
        const step = Math.min(a, ...act.filter(g => of(g) > 0).map(g => Math.max(0, g.left) / of(g)));
        act.forEach(g => { g.left -= step * of(g); }); spent += step; a -= step;
        act.filter(g => g.left <= 0.005).forEach(g => { g.date = ym + '-' + pad2_(Math.max(1, Math.min(days, Math.ceil(spent / sum * days - 1e-9)))); });
        if (a <= 0.005) break;
      }
    }
    if (w.path && k < GOAL_FAR && (!top.date || top.date.slice(0, 7) >= ym)) out.path.push([ym, round2_(all - top.left - hole)]);
    if (w.by && ym <= w.by.slice(0, 7)) out.by = { sum: round2_(all - top.left - hole), n: ++n };
    if (k < GOAL_KEEP) out.months.push(s);
    else if (goals.every(g => g.date) && !(w.by && ym < w.by.slice(0, 7))) break;
  }
  out.date = none ? '' : top.date; out.dates = goals.map(g => g.date);
  if (!out.plus) out.need = Math.ceil(-low);
  return out;
}
function addMonths_(ym, n) { const t = Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1 + n; return Math.floor(t / 12) + '-' + pad2_(t % 12 + 1); }

/** Чиста функція: зсув між двома рахунками: { days (плюс: далі), of: 'date' | 'plus' } або null (порівняти нічого). */
function goalShift_(a, b) {
  if (!a || !b) return null;
  if (a.date && b.date) return { days: dayDiff_(b.date, a.date), of: 'date' };
  if (a.plus && b.plus) return { days: ymDiff_(b.plus, a.plus) * 30, of: 'plus' };
  if (!a.plus !== !b.plus) return { days: a.plus ? 9999 : -9999, of: 'plus' };
  return null;
}

/** Чиста функція: найближча перемога: перший місяць, у якому закінчуються борги. → { ym, day, names, per } або null */
function goalWin_(lines, today) {
  const l = (lines || []).filter(x => x.kind === 'debt' && x.last && !x.once && (x.lastDay || lastDayOf_(x.last)) >= today).sort((a, b) => (a.last < b.last ? -1 : a.last > b.last ? 1 : 0));
  if (!l.length) return null;
  const same = l.filter(x => x.last === l[0].last);
  return { ym: l[0].last, day: same.length === 1 ? same[0].lastDay || '' : '', names: same.map(x => x.name), per: round2_(same.reduce((a, x) => a + x.per, 0)) };
}

/* ---------- що змінилось від учора ---------- */

/** Відбиток того, що рухає дату: дохід, рядки { назва: [₴, 0 платіж, 1 борг, 2 борг одним платежем, 3 бюджет на певні місяці] }, життя, зібране, ціль, курс, частки інших цілей, разові
 * плани наступних місяців, мінус на картці на кінець місяця. */
function goalSnap_(f, g, have, fx) {
  const l = {};
  f.lines.filter(x => x.kind !== 'in').forEach(x => { l[x.name.slice(0, 40)] = [Math.round(x.per), x.kind === 'debt' ? (x.once ? 2 : 1) : x.short ? 3 : 0]; });
  return { in: Math.round(f.lines.filter(x => x.kind === 'in').reduce((a, x) => a + x.per, 0)), l: l, life: Math.round(f.life.per), have: Math.round(have || 0), goal: [g.sum, g.cur, g.by, g.name].join('|'),
    fx: g.cur !== '₴' && fx && fx[g.cur] ? fx[g.cur].sell : 0, sh: Math.round((f.others || []).reduce((a, x) => a + x.share, 0) * 100),
    ones: Math.round((f.ones || []).reduce((a, x) => a + x.sum, 0)), hole: Math.round(-(f.start || 0)) };
}

/**
 * Чиста функція: чим відбиток b відрізняється від a: [{ t: текст, d: куди це рухає дату (1 далі, −1 ближче, 0 будь-куди), w: вага, ₴ на місяць }]. Разове й мінус на картці
 * зважуємо як шосту частину: стільки це на місяць за пів року.
 */
function goalWhyList_(a, b, cur) {
  if (!a || !b) return [];
  const out = [], m = v => money0_(v), keys = Object.keys(Object.assign({}, a.l, b.l)), add = (t, d, w) => out.push({ t: t, d: d, w: Math.abs(w) }), sign = v => (v > 0 ? 1 : -1), num = v => typeof v === 'number';
  if (a.goal !== b.goal) add('змінили ціль', 0, 1e9);
  if ((a.sh || 0) !== (b.sh || 0)) add('частка головної цілі ' + (100 - (a.sh || 0)) + ' → ' + (100 - (b.sh || 0)) + ' %', sign((b.sh || 0) - (a.sh || 0)), 1e6);
  if (a.in !== b.in) add('дохід ' + m(a.in) + ' → ' + m(b.in) + ' на місяць', sign(a.in - b.in), b.in - a.in);
  const mon = x => (x[1] > 1 ? '' : ' на місяць'), w = x => (x[1] > 1 ? x[0] / 6 : x[0]);
  keys.filter(k => a.l[k] && !b.l[k]).sort((x, y) => a.l[y][0] - a.l[x][0]).forEach(k => add(a.l[k][1] === 3 ? 'бюджет «' + k + '» закінчився' : (a.l[k][1] ? 'закрито «' : 'більше немає «') + k + '», ' + m(a.l[k][0]) + mon(a.l[k]) + ' вільні', -1, a.l[k][1] === 3 ? 0 : w(a.l[k])));
  keys.filter(k => !a.l[k] && b.l[k]).sort((x, y) => b.l[y][0] - b.l[x][0]).forEach(k => add((b.l[k][1] === 3 ? 'бюджет «' : 'новий платіж «') + k + '», ' + m(b.l[k][0]) + mon(b.l[k]), 1, w(b.l[k])));
  keys.filter(k => a.l[k] && b.l[k] && a.l[k][0] !== b.l[k][0]).forEach(k => add('«' + k + '»: ' + m(a.l[k][0]) + ' → ' + m(b.l[k][0]), sign(b.l[k][0] - a.l[k][0]), b.l[k][0] - a.l[k][0]));
  if (num(a.ones) && num(b.ones) && a.ones - b.ones >= 1) add('разовий план на ' + m(a.ones - b.ones), 1, (a.ones - b.ones) / 6);
  if (Math.abs(b.have - a.have) >= 1) add((b.have > a.have ? 'зібрано ще ' : 'з цілі взято ') + goalMoney_(Math.abs(b.have - a.have), cur), sign(a.have - b.have), (b.have - a.have) * (b.fx || 1) / 6);
  if (Math.abs(b.life - a.life) > Math.max(1, a.life * 0.03)) add('життя ' + m(a.life) + ' → ' + m(b.life) + ' на місяць', sign(b.life - a.life), b.life - a.life);
  if (num(a.hole) && num(b.hole) && Math.abs(b.hole - a.hole) >= Math.max(100, a.hole * 0.03)) add('мінус на картці на кінець місяця ' + m(a.hole) + ' → ' + m(b.hole), sign(b.hole - a.hole), (b.hole - a.hole) / 6);
  if (a.fx && b.fx && Math.abs(b.fx - a.fx) > a.fx * 0.005) add('курс ' + a.fx.toFixed(2).replace('.', ',') + ' → ' + b.fx.toFixed(2).replace('.', ','), sign(b.fx - a.fx), 1);
  return out;
}
/** Те саме рядками для «Щоденника цілей», від найважливішого. */
function goalWhy_(a, b, cur) { return goalWhyList_(a, b, cur).map(x => x.t); }
/** Чиста функція (версія 1.0.1): одна причина для картинки: найвагоміша з тих, що рухають дату саме туди, куди вона зрушила. '' : такої не видно */
function goalWhyTop_(list, days) { const l = list.filter(x => !x.d || !days || x.d === (days > 0 ? 1 : -1)).sort((x, y) => y.w - x.w); return l.length ? l[0].t : ''; }

/* ---------- аркуш ---------- */

/** Вписана головна ціль і бачення: { name, sum, cur, by, why, jar, typed (вписане «Уже є»), vis, val, rules: [принципи] }. */
function goalRead_(sh, tz) {
  const v = sh.getRange(GL.vis, GOAL_COL, GL.have - GL.vis + 1, 1).getValues(), at = k => v[GL[k] - GL.vis][0], s = goalSum_(at('sum')), c = String(at('cur') || '').trim(), own = visRead_(VIS_KEYS.map(at));
  return { vis: own.vis, val: own.val, rules: own.rules, name: String(at('name') || '').trim(), sum: s.v, cur: GOAL_CUR.indexOf(c) >= 0 ? c : s.cur || '₴', by: goalDay_(at('by'), tz), why: String(at('why') || '').trim(), jar: String(at('jar') || '').trim(), typed: goalSum_(at('have')).v || 0 };
}

/** Чиста функція: скільки вже зібрано, у валюті цілі. sav: savingsRows_, own: { ключ банки: { cur, v } } валютних банок, fx: курс. null: немає курсу. */
function goalHave_(g, sav, own, fx) {
  if (!g.jar) return g.typed;
  const k = jarKey_(g.jar), r = (sav || []).find(x => jarKey_(x.name) === k), o = (own || {})[k];
  if (!r) return g.typed;                                               // рядка банки вже немає: лишається останнє відоме
  if (o && o.cur === g.cur) return round2_(o.v);
  if (g.cur === '₴') return round2_(Number(r.now) || 0);
  return fx && fx[g.cur] ? round2_((Number(r.now) || 0) / fx[g.cur].sell) : null;
}

/**
 * Перерахувати ціль і записати на аркуш (лише змінене), у «Щоденник» і властивість goal_state; оновити «П'ять хвилин» (54_Five.gs). m: що вже прочитано
 * (goalFacts_), opt: fiveDraw_. Модуль вимкнено чи аркуша немає: null. → стан (goalState_)
 */
function goalSync_(ss, m, opt) {
  const sh = ss.getSheetByName(GOAL_SHEET);
  if (!sh || !modOn_('goal') || goalHold_(sh)) return null;
  const dp = PropertiesService.getDocumentProperties(), tz = ss.getSpreadsheetTimeZone(), today = (m && m.today) || todayKey_(ss), g = goalRead_(sh, tz);
  const own = jsonProp_(dp, SAV_FX_PROP), fx = g.cur !== '₴' || own ? fxSync_(today) : null, have = goalHave_(g, g.jar ? savingsRows_(ss) : [], own, fx);
  const more = goalMore_(ss, today), f = goalFacts_(ss, Object.assign({}, m, { today: today, more: more.list })), s = goalCount_(f, g, have, fx);
  const snap = goalSnap_(f, g, have, fx), last = jsonProp_(dp, GOAL_PROP), base = goalBase_(dp, last, today);
  s.shift = base ? goalShift_(base, s) : null;
  s.why_ = base ? goalWhy_(base.snap, snap, g.cur) : [];
  const told = jsonProp_(dp, GOAL_TOLD_PROP);                            // версія 1.0.1: і від дати, яку ви бачили в останній ранковій картинці
  const from = told && told.snap ? told : base, sh_ = from ? goalShift_(from, s) : null;
  s.tell = from ? { shift: sh_, why: goalWhyTop_(goalWhyList_(from.snap, snap, g.cur), sh_ ? sh_.days : 0) } : null;
  goalWrite_(sh, s, g);
  try { goalOweDraw_(sh, nbsp_(goalOwe_(f))); } catch (e) { /* борги: наступного разу */ }
  try { moreDraw_(sh, more, s); } catch (e) { /* інші цілі: наступного разу */ }
  try { goalLogPut_(ss, s); } catch (e) { /* щоденник: наступного разу */ }
  const was = jsonProp_(dp, GOAL_SNAP_PROP);
  dp.setProperty(GOAL_SNAP_PROP, JSON.stringify(snap));
  dp.setProperty(GOAL_PROP, goalPack_(s));
  dp.deleteProperty('goal_due');
  try { goalNewsSend_(ss, was, snap, last, s, f.closed); } catch (e) { /* перемогу видно й у таблиці */ }
  try { fiveDraw_(ss, sh, f.src, f, s, opt); } catch (e) { /* запитання й місії: наступного разу */ }
  try { resDraw_(ss, sh, f, s); incNews_(ss, f, s); } catch (e) { /* «Запас» і день доходу: наступного разу */ }
  try { workDraw_(ss, f.src.rows, today, f, s); } catch (e) { /* «💼 Робота»: наступного разу */ }
  return s;
}

/** Чиста функція: стан цілі одним рядком: Google вміщає у властивість 9 КБ. Не вміщається: без шляху для картинки, далі без списку змін (він уже в «Щоденнику»). */
function goalPack_(s) {
  const big = t => t.length + (t.match(/[^\x00-\x7f]/g) || []).length > 8600;      // кирилиця: по два байти
  return [{}, { path: undefined }, { path: undefined, why_: (s.why_ || []).slice(0, 2), win: s.win ? Object.assign({}, s.win, { names: s.win.names.slice(0, 2) }) : null }].map(x => JSON.stringify(Object.assign({}, s, x))).find((t, i) => i === 2 || !big(t));
}

/** Останній стан учорашнього (чи давнішого) дня: { d, date, plus, snap }: з ним порівнюємо сьогоднішню дату. Перший рахунок нового дня його й запам'ятовує. */
function goalBase_(dp, last, today) {
  const cur = jsonProp_(dp, GOAL_BASE_PROP);
  if (!last || last.d === today) return cur && cur.d < today ? cur : null;
  const b = { d: last.d, date: last.date, plus: last.plus, snap: jsonProp_(dp, GOAL_SNAP_PROP) };
  dp.setProperty(GOAL_BASE_PROP, JSON.stringify(b));
  return b;
}

/** Версія 1.0.1: ранкова картинка пішла: запам'ятати, яку дату ви бачили. Наступна каже, що змінилось саме від неї (goalCap_), навіть коли зміну ви зробили ввечері. */
function goalTold_() {
  const dp = PropertiesService.getDocumentProperties(), s = jsonProp_(dp, GOAL_PROP);
  if (s && s.sum) dp.setProperty(GOAL_TOLD_PROP, JSON.stringify({ d: s.d, date: s.date, plus: s.plus, snap: jsonProp_(dp, GOAL_SNAP_PROP) }));
}

/** Чиста функція: стан цілі з фактів. kind: none (цілі немає), sum (не вписано, скільки), rate (немає курсу), income (немає доходу), done, date, plus, minus. */
function goalCount_(f, g, have, fx) {
  const rate = g.cur === '₴' ? 1 : fx && fx[g.cur] ? fx[g.cur].sell : 0, inc = f.lines.some(l => l.kind === 'in'), blind = f.lines.filter(l => l.noEnd).map(l => l.name).concat(f.loans || []);   // скільки рядків без суми
  const s = { d: f.today, res: f.res && f.res.on ? f.res.have : null, name: g.name, sum: g.sum, cur: g.cur, by: g.by, why: g.why, vis: g.vis || '', say: visSay_(g, f.today), rule: visRule_(g.rules), jar: g.jar, have: have, rate: rate, kind: '', date: '', plus: '', need: 0, more: 0, start: Math.round(f.start),
    wait: Math.round((f.wait || []).reduce((a, x) => a + x.sum, 0)), noEnd: blind.slice(0, 8), blind: blind.length, win: goalWin_(f.lines, f.today), months: [], parts: null };
  const rest = g.sum && rate && have !== null ? round2_(Math.max(0, g.sum - have) * rate) : null, run = goalRun_(f, rest, { by: g.by, path: true }), m0 = run.months[0];
  // наступний місяць, той самий, що перший рядок «Коли стає легше»
  s.parts = { in: Math.round(m0.in), must: Math.round(m0.must), debt: Math.round(m0.debt), save: Math.round(f.lines.filter(l => l.kind === 'save').reduce((a, l) => a + l.per, 0)), res: Math.round(m0.res), tax: Math.round(f.tax), life: Math.round(f.life.per), fact: f.life.fact > f.life.bud, n: f.life.n };
  s.all = goalAllState_(f, g, have, run);
  s.months = run.months.map(x => ({ ym: x.ym, free: Math.round(x.free), ended: x.ended }));
  s.plus = run.plus; s.date = run.date; s.need = run.need;
  if (rest !== null) s.path = goalPath_(run.path, have, g.sum, rate);
  if (g.by && rest !== null && run.by && run.by.n > 0 && run.by.sum < rest) s.more = Math.ceil((rest - run.by.sum) / run.by.n / 100) * 100;
  s.kind = !g.name && !g.sum ? 'none' : !g.sum ? 'sum' : !rate || have === null ? 'rate' : have >= g.sum ? 'done' : !inc ? 'income' : s.months[0].free > 0.5 ? 'date' : s.plus ? 'plus' : 'minus';
  s.far = s.kind === 'date' && (!s.date || ymDiff_(s.date.slice(0, 7), f.today.slice(0, 7)) > GOAL_FAR);
  if (s.far) { const five = goalRun_(f, rest, { by: lastDayOf_(addMonths_(f.today.slice(0, 7), 60)) }).by; s.five = Math.ceil(Math.max(0, rest - five.sum) / five.n / 100) * 100; }
  return s;
}

/** Чиста функція: шлях до цілі для картинки: до 48 точок [місяць, скільки буде зібрано у валюті цілі]; остання точка: день, коли дійдете. */
function goalPath_(path, have, sum, rate) {
  const step = Math.max(1, Math.ceil(path.length / 48)), last = path.length - 1;
  return path.filter((x, i) => i === last || (i + 1) % step === 0).map(x => [x[0], Math.round(Math.min(sum, have + Math.max(0, x[1]) / rate))]);
}

/** Чиста функція: «у 8 покупок бракує суми». s: стан цілі */
function goalBlind_(s) { const n = s.blind || s.noEnd.length; return 'у ' + n + ' ' + plural_(n, 'покупки', 'покупок', 'покупок') + ' бракує суми'; }

/** Чиста функція: тексти аркуша й підпису картинки. → { title, when, bar, pace, win, ask, vis, tone, cap } */
function goalTexts_(s) {
  const t = { title: '🎯 ' + (s.name || 'Куди ви йдете?'), when: '', bar: '', pace: '', win: '', ask: '', vis: s.vis ? '«' + s.vis + '»' : '', tone: 'quiet', cap: '' }, near = s.noEnd.length > 0;
  const dateName = s.date ? ymName_(s.date.slice(0, 7)) : '', soon = !!s.date && ymDiff_(s.date.slice(0, 7), s.d.slice(0, 7)) <= GOAL_FAR;
  const pct = s.sum && s.have !== null ? Math.min(100, Math.floor(s.have / s.sum * 100 + 1e-9)) : 0;
  if (s.sum && s.have !== null) t.bar = '▰'.repeat(Math.round(pct / 10)) + '▱'.repeat(10 - Math.round(pct / 10)) + ' ' + pct + ' % · є ' + goalMoney_(s.have, s.cur) + ' з ' + goalMoney_(s.sum, s.cur);
  const far = s.win && s.win.ym.slice(0, 4) !== s.d.slice(0, 4) ? ' ' + s.win.ym.slice(0, 4) : '';       // не цього року: з роком
  if (s.win) t.win = s.win.day ? 'Найближче: ' + dd_(s.win.day) + far.replace(' ', '.') + ' закриється «' + s.win.names[0] + '», ' + money0_(s.win.per) + ' на місяць вільні.' :
    'Найближче: у ' + ymIn_(s.win.ym) + far + ' ' + (s.win.names.length > 1 ? 'закриються ' : 'закриється ') + namesText_(s.win.names) + ', ' + money0_(s.win.per) + ' на місяць вільні.';
  if (near) t.ask = 'Дата неточна: ' + goalBlind_(s) + '. Допишіть на «' + PAY_SHEET + '», угорі.';
  const late = !!s.by && !!s.date && s.date > s.by, inTime = !!s.by && !!s.date && !late;
  const more = !late ? '' : s.more > 0 ? 'Хотіли до ' + ymGen_(s.by.slice(0, 7)) + ': для цього треба ще ' + money0_(s.more) + ' на місяць.' : 'Хотіли до ' + ymGen_(s.by.slice(0, 7)) + ': не встигаємо. Поставте нову дату в «' + GOAL_LABELS.by + '».';
  if (s.kind === 'none') { t.when = 'Впишіть нижче: що, скільки, до коли'; t.pace = 'І таблиця порахує день, коли ви там будете.'; t.win = ''; t.ask = ''; }
  else if (s.kind === 'sum') { t.when = 'Впишіть, скільки потрібно'; t.pace = 'Рядок «' + GOAL_LABELS.sum + '». Можна на око: поправити легко.'; t.ask = ''; }
  else if (s.kind === 'rate') { t.when = 'Чекаю курс валюти'; t.pace = 'Mono ще не віддав курс. Порахую сам, щойно прийде.'; }
  else if (s.kind === 'done') { t.when = 'Зібрано! 🎉'; t.pace = 'Ви це зробили. Тепер можна радіти, а завтра обрати, куди далі.'; t.win = ''; t.ask = ''; t.tone = 'good'; }
  else if (s.kind === 'income') { t.when = 'Не бачу вашого доходу'; t.pace = 'Додайте його на «' + PAY_SHEET + '», «Дохід щомісяця»: без доходу дати не порахувати.'; t.ask = ''; }
  else if (s.kind === 'date') {
    t.when = s.far ? 'Понад десять років' : tgpCap1_((near ? 'не пізніше, ніж ' : '') + dateName); t.tone = s.far ? 'warn' : 'good';
    const early = inTime ? ymDiff_(s.by.slice(0, 7), s.date.slice(0, 7)) : 0;
    t.pace = more || (s.far ? 'Щоб дійти за п\'ять років, треба ще ' + money0_(s.five) + ' на місяць.' : inTime ? 'У темпі' + (early > 0 ? ': на ' + monthsN_(early) + ' раніше, ніж хотіли.' : '.') : '');
  } else if (s.kind === 'plus') {
    t.when = 'Плюс ' + (near ? 'не пізніше, ніж ' : '') + 'з ' + ymGen_(s.plus, ''); t.tone = 'warn';
    t.pace = soon ? 'Далі ціль: ' + dateName + ', якщо нічого не міняти. Кожен закритий платіж її наближає.' : 'Це перша сходинка. Коли з\'явиться плюс, порахую й дату цілі.';
  } else {
    t.when = near ? 'Спершу допишіть суми покупок' : 'До плюсу бракує ' + money0_(s.need) + ' на місяць'; t.tone = 'warn';
    t.pace = near ? 'Тоді буде видно місяць, з якого лишається плюс.' : 'Стільки треба вивільнити або заробити, щоб ціль рушила.';
  }
  if (s.sum && s.kind !== 'none') t.cap = goalCap_(s, t, { pct: pct, dateName: s.far ? '' : dateName, near: near, inTime: inTime });
  return t;
}

/** Підпис ранкової картинки: один-два короткі рядки. */
function goalCap_(s, t, x) {
  const out = [], own = s.say === undefined ? s.why : s.say, by = s.tell || { shift: s.shift, why: (s.why_ || [])[0] || '' }, sh = by.shift, why = by.why;
  let one = t.title + ': ';
  if (s.kind === 'date') one += (x.dateName ? (x.near ? 'не пізніше, ніж ' : '') + x.dateName : 'понад десять років') + (x.inTime ? ', у темпі' : '') + (x.pct > 0 ? ' · є ' + x.pct + ' %' : '');
  else if (s.kind === 'plus') one += 'плюс з ' + ymGen_(s.plus, s.d) + (x.pct > 0 ? ' · є ' + x.pct + ' %' : '');
  else one += t.when.charAt(0).toLowerCase() + t.when.slice(1);
  out.push(one);
  if (sh && Math.abs(sh.days) >= GOAL_SHIFT_SAY && Math.abs(sh.days) < 9999 && why) out.push((sh.days < 0 ? '🟢 Ближче на ' : '↔ Далі на ') + goalSpan_(Math.abs(sh.days)) + ': ' + why);
  else if (own && s.kind !== 'done' && dowOf_(s.d) === 1) out.push('«' + tgpCut_(own, 90) + '»');   // щопонеділка вашими словами: навіщо, бачення чи принцип, щотижня інше
  else if (s.kind !== 'done' && t.win) out.push(t.win.replace(/\.$/, ''));
  else if (s.kind === 'minus' && x.near) out.push('На «Платежах», угорі: ' + goalBlind_(s));
  return out.join('\n');
}
/** Чиста функція: «12 днів», від двох місяців «3 місяці», від двох років «2 роки». */
function goalSpan_(days) {
  const m = Math.round(days / 30.4), y = Math.round(m / 12);
  return days < 60 ? daysN_(days) : m < 24 ? monthsN_(m) : y + ' ' + plural_(y, 'рік', 'роки', 'років');
}

/** Чиста функція: рядки «Як рахуємо» (9 × [назва, сума]) і «Коли стає легше» (12 × [місяць, текст]). */
function goalTables_(s) {
  const p = s.parts, ok = s.kind !== 'none' || p.in > 0, calc = !ok ? [] : [['Дохід', p.in], ['Платежі', -p.must], ['Борги й частини', -p.debt], ['Податки ФОП', -p.tax],
    ['Життя (' + (p.fact ? (p.n ? 'факт, ' + p.n + ' міс.' : 'темп 30 днів') : 'бюджети') + ')', -p.life]].concat(p.res > 0 ? [['У запас', -p.res]] : [], [['Лишається', p.in - p.must - p.debt - p.tax - p.life - p.res]], s.start < 0 ? [['Спершу закрити мінус на картці', s.start]] : [], s.wait > 0 ? [['Чекаємо (у дату не йде)', s.wait]] : []);
  const road = [];
  let was = null;
  (ok ? s.months : []).forEach(m => {
    const change = was === null || Math.abs(m.free - was) >= 1;
    if (!change || road.length >= GOAL_ROAD_N) return;
    const plus = m.free > 0.5 && (was === null || was <= 0.5) && road.length > 0;
    road.push([ymName_(m.ym), money0_(m.free) + (plus ? ' · плюс' : '') + (m.ended.length ? ' · закрито ' + namesText_(m.ended, 2) : '')]);
    was = m.free;
  });
  const pad = (a, n) => a.concat(Array.from({ length: Math.max(0, n - a.length) }, () => ['', ''])).slice(0, n);
  return { calc: pad(calc, GOAL_CALC_N), road: pad(road, GOAL_ROAD_N) };
}

/** Чиста функція: усі борги одним рядком і скільки вони коштують: f: goalFacts_. '' : боргів немає */
function goalOwe_(f) {
  const l = f.lines.filter(x => x.kind === 'debt'), sum = a => Math.round(a.reduce((n, x) => n + (x.left || 0), 0)), m = money0_, lim = Math.round(f.limit || 0), bank = sum(l.filter(x => !x.owe)) + Math.round(f.loanSum || 0), men = sum(l.filter(x => x.owe)), all = lim + bank + men, blind = l.filter(x => x.noEnd).length;
  if (all < 1 && !blind) return '';
  const from = addDays_(f.today, -30), cost = f.src.rows.filter(o => o.c === CAT_FEE && o.key > from && o.key <= f.today && !isPlan_(o.e) && !isDone_(o.e) && o.kind !== K_FOP).reduce((a, o) => a + workSum_(o), 0) + l.filter(x => !x.once).reduce((a, x) => a + (x.fee || 0), 0);
  const parts = [lim ? 'ліміт ' + m(lim) : '', bank ? 'частинами й кредити ' + m(bank) : '', men ? 'людям ' + m(men) : ''].filter(Boolean);
  return '💳 Усі борги разом: ' + m(all) + (parts.length > 1 ? ' (' + parts.join(', ') + ')' : '') + '.' + (blind ? ' Ще ' + blind + ' без суми: ' + (blind > 1 ? 'їх' : 'його') + ' тут немає.' : '') + (cost >= 1 ? ' Комісії й відсотки: ≈ ' + m(cost) + ' на місяць.' : '');
}

const GOAL_TONE = { quiet: '#D8D9DA', good: '#56C596', warn: '#E8B04A' };
/** Записати на аркуш лише змінене. */
function goalWrite_(sh, s, g) {
  const t = goalTexts_(s), x = goalTables_(s), top = [t.title, t.when, t.bar, t.pace, t.win, t.ask, t.vis], cur = sh.getRange(1, 1, GL.road + GOAL_ROAD_N - 1, 2).getValues();
  top.forEach((v, i) => { if (String(cur[i][0]) !== v) { sh.getRange(i + 1, 1).setValue(v); sh.setRowHeight(i + 1, goalRowH_(i + 1, v)); } });
  if (String(cur[GL.when - 1][0]) !== t.when) sh.getRange(GL.when, 1).setFontColor(GOAL_TONE[t.tone]);
  const put = (r, rows) => { if (rows.some((row, i) => row.some((v, j) => String(cur[r - 1 + i][j]) !== String(v)))) sh.getRange(r, 1, rows.length, 2).setValues(rows); };
  put(GL.calc, x.calc); put(GL.road, x.road);
  goalRowsShow_(sh, 'calc', GL.calc, x.calc.filter(r => r[0] !== '').length, GOAL_CALC_N);
  goalRowsShow_(sh, 'road', GL.road, x.road.filter(r => r[0] !== '').length, GOAL_ROAD_N);
  const have = g.jar && s.have !== null ? s.have : null;                 // вибрано банку: «Уже є» пише скрипт
  if (have !== null && cur[GL.have - 1][1] !== have) sh.getRange(GL.have, GOAL_COL).setValue(have);
  return t;
}

function goalOweDraw_(sh, t) {
  const c = sh.getRange(GL.owe, 1);
  if (String(c.getValue()) !== t) { c.setValue(t); if (t) sh.setRowHeight(GL.owe, 10 + 18 * Math.max(1, Math.ceil(t.length / 54))); }
  goalRowsShow_(sh, 'owe', GL.owe, t ? 1 : 0, 1);
}

/** Показати перші n рядків блоку (з max), решту порожніх сховати. Скільки показано, пам'ятає властивість goal_vis: без змін аркуша не чіпаємо. */
function goalRowsShow_(sh, key, r0, n, max) {
  const dp = PropertiesService.getDocumentProperties(), v = jsonProp_(dp, 'goal_vis') || {};
  if (v[key] === n) return;
  if (n) sh.showRows(r0, n);
  if (n < max) sh.hideRows(r0 + n, max - n);
  v[key] = n;
  dp.setProperty('goal_vis', JSON.stringify(v));
}

/** Висота рядка вгорі: об'єднані клітинки під довгий текст самі не розтягуються. */
function goalRowH_(r, text) {
  const w = r === GL.title ? 34 : r === GL.when ? 27 : 54, h = r === GL.title ? 26 : r === GL.when ? 32 : 18;
  return text === '' ? 8 : 8 + h * Math.max(1, Math.ceil(text.length / w));
}

/** Стан на сьогодні: збережений або порахований заново. Цілі немає: null. */
function goalState_(ss) {
  if (!modOn_('goal') || !ss.getSheetByName(GOAL_SHEET)) return null;
  const s = jsonProp_(PropertiesService.getDocumentProperties(), GOAL_PROP), x = s && s.d === todayKey_(ss) ? s : goalSync_(ss);
  return x && x.sum ? x : null;
}

/** З mbsTick: лише коли попросили (змінилась банка чи клітинки цілі); щодня й після правок рахує синхронізація планів. */
function goalIfDue_(ss) {
  if (!PropertiesService.getDocumentProperties().getProperty('goal_due')) return null;
  return goalSync_(ss) || null;
}

/** Правка на «🎯 Мої цілі» (mbsEdit): суму й дату словами перетворити на число й дату, порахувати одразу. */
function goalEdit_(e) {
  const sh = e.range.getSheet(), ss = sh.getParent(), tz = ss.getSpreadsheetTimeZone(), r0 = e.range.getRow(), r1 = e.range.getLastRow(), c0 = e.range.getColumn(), c1 = e.range.getLastColumn();
  if (goalHold_(sh)) return false;
  if (fiveEdit_(ss, sh, r0, r1, c0, c1) && r1 < GL.vis) return true;       // «П'ять хвилин» (54_Five.gs)
  if (r0 <= GL.work && r1 >= GL.work && c0 === 1) workToggle_(ss, sh.getRange(GL.work, 1).getValue() === true);   // друга робота (55_Work.gs)
  if (resEdit_(sh, r0, r1, c0, c1) && r0 > GL.have) { PropertiesService.getDocumentProperties().setProperty('goal_due', '1'); goalSync_(ss); return true; }   // «Запас» (56_Reserve.gs)
  if (r0 > GL.have && moreEdit_(sh, r0, r1, c0, c1)) { PropertiesService.getDocumentProperties().setProperty('goal_due', '1'); goalSync_(ss); return true; }   // інші цілі (58_Goals.gs)
  if (r1 < GL.vis || r0 > GL.have || c1 < GOAL_COL || c0 > GOAL_COL) return false;
  if (r1 >= GL.name) {
    const cell = k => sh.getRange(GL[k], GOAL_COL), sum = cell('sum').getValue(), by = cell('by').getValue();
    if (typeof sum === 'string' && sum !== '') { const x = goalSum_(sum); if (x.v !== null) { cell('sum').setValue(x.v); if (x.cur) cell('cur').setValue(x.cur); } }
    if (typeof by === 'number' || (typeof by === 'string' && by !== '')) { const k = goalDay_(by, tz); if (k) cell('by').setValue(Utilities.parseDate(k, tz, 'yyyy-MM-dd')); }
    if (cell('name').getValue() !== '' && cell('cur').getValue() === '') cell('cur').setValue(GOAL_CUR[0]);
  }
  PropertiesService.getDocumentProperties().setProperty('goal_due', '1');   // не встигли порахувати зараз: порахує наступний запуск
  goalSync_(ss);
  return true;
}

/** Рядок підпису text у колонці A (перші 140 рядків) або 0. */
function goalRowOf_(sh, text) { return 1 + sh.getRange(1, 1, Math.min(sh.getMaxRows(), 140), 1).getValues().findIndex(r => String(r[0]) === text); }
/** Будова аркуша саме цієї версії? */
function goalLaid_(sh) {
  if (!sh || sh.getMaxRows() < GL.roadHead) return false;
  const v = sh.getRange(1, 1, GL.roadHead, 1).getValues(), at = (k, t) => String(v[GL[k] - 1][0]) === t;
  return GOAL_INPUTS.every(k => at(k, GOAL_LABELS[k])) && at('five', FV_HEAD) && at('visHead', VIS_HEAD) && at('calcHead', GOAL_CALC_HEAD) && at('roadHead', GOAL_ROAD_HEAD);
}
/** Код щойно змінився, а вкладка ще від іншої версії: доки кроки її не перебудують (schemaTick_, до 15 хв), нічого в неї не пишемо й правок не розбираємо. */
function goalHold_(sh) { return codeNew_() && !goalLaid_(sh); }
/** Вписане вами за підписами в A: { name: [значення], …, res, more, vis }: будова між версіями рухається, а підписи ті самі. */
function goalKeep_(sh) {
  const v = sh.getRange(1, 1, Math.min(sh.getMaxRows(), 140), GOAL_COL).getValues(), out = {};
  GOAL_INPUTS.forEach(k => { const r = v.find(x => String(x[0]) === GOAL_LABELS[k]); if (r) out[k] = r.slice(GOAL_COL - 1); });
  out.res = resKeep_(v); out.more = moreKeep_(v); out.vis = visKeep_(v);
  return out;
}
/** Повернути вписане на місця нової будови (список валюти на час запису знімаємо). */
function goalPut_(sh, keep) {
  GOAL_INPUTS.filter(k => keep[k]).forEach(k => {
    const g = sh.getRange(GL[k], GOAL_COL, 1, 1), dv = g.getDataValidations();
    g.clearDataValidations();
    try { g.setValues([keep[k]]); } finally { g.setDataValidations(dv); }
  });
  resPut_(sh, keep.res || {}); morePut_(sh, keep.more || []);
  Object.keys(keep.vis || {}).forEach(k => sh.getRange(GL[k], GOAL_COL).setValue(keep.vis[k]));
}
/** Чиста функція: вписане з двох вкладок (goalKeep_): main, а чого там немає, з also. */
function goalKeepBoth_(main, also) {
  const full = x => !!x && x[0] !== '' && x[0] !== null, out = { res: Object.assign({}, also.res, main.res), vis: Object.assign({}, also.vis, main.vis) };
  GOAL_INPUTS.forEach(k => { if (main[k] || also[k]) out[k] = full(main[k]) ? main[k] : also[k] || main[k]; });
  out.more = GM_HEADS.map((h, i) => { const a = (main.more || [])[i], b = (also.more || [])[i]; return a && a.some(y => y !== '') ? a : b || a || null; });
  return out;
}

/** Аркуш «🎯 Мої цілі»: будова й вигляд; вписане вами лишається. Інша будова (старіша версія) чи назва: аркуш заново, ваше на нові місця. */
function buildGoal_(ss) {
  const old = ss.getSheetByName(GOAL_SHEET) ? null : ss.getSheetByName(GOAL_SHEET_OLD);
  if (old) old.setName(GOAL_SHEET);                                       // до версії 1.2.0 вона звалась інакше
  const had = ss.getSheetByName(GOAL_SHEET), keep = had && !goalLaid_(had) ? goalKeep_(had) : null;
  if (keep) {
    const all = had.getRange(1, 1, had.getMaxRows(), had.getMaxColumns());
    all.breakApart(); all.clearDataValidations(); all.clearNote();
    had.clear();
    had.showRows(1, had.getMaxRows());
  }
  PropertiesService.getDocumentProperties().deleteProperty('goal_vis');
  const sh = ensureSize_(sheetOf_(ss, GOAL_SHEET), GL.note + 5, GOAL_KEY), n = 1, V = () => SpreadsheetApp.newDataValidation(), row = (r, c, w) => sh.getRange(r, c || 1, 1, w || 2);
  const top = sh.getRange(1, 1, GL.vline, GOAL_KEY);
  top.setBackground(DK.tile).setFontColor(DK.text).setVerticalAlignment('middle').setWrap(true);
  [GL.title, GL.when, GL.bar, GL.pace, GL.win, GL.ask, GL.vline].forEach(r => { row(r).merge(); if (r > GL.when && sh.getRange(r, 1).getValue() === '') sh.setRowHeight(r, 8); });
  row(GL.title).setFontSize(16).setFontWeight('bold');
  row(GL.when).setFontSize(20).setFontWeight('bold');
  row(GL.bar).setFontSize(11);
  row(GL.pace).setFontColor(DK.muted);
  row(GL.ask).setFontColor(DKC.amber);
  row(GL.vline).setFontColor(DK.muted).setFontStyle('italic');
  row(GL.head, 1, n + 1).setValues([GOAL_HEADS]).setFontWeight('bold').setBackground(HDR_HEAD_BG).setFontColor(HDR_HEAD_FG);
  GOAL_INPUTS.forEach(k => { const c = sh.getRange(GL[k], 1).setValue(GOAL_LABELS[k]).setFontWeight('bold'); if (GOAL_NOTES[k]) c.setNote(GOAL_NOTES[k]); });
  sh.getRange(GL.name, GOAL_COL, GL.have - GL.name + 1, n).setBackground('#fff2cc').setHorizontalAlignment('left').setWrap(true);
  sh.getRange(GL.sum, GOAL_COL, 1, n).setNumberFormat('#,##0');
  sh.getRange(GL.have, GOAL_COL, 1, n).setNumberFormat('#,##0');
  sh.getRange(GL.by, GOAL_COL, 1, n).setNumberFormat('dd.mm.yyyy');
  sh.getRange(GL.cur, GOAL_COL, 1, n).setDataValidation(V().requireValueInList(GOAL_CUR).setAllowInvalid(false).build());
  const reg = ss.getSheetByName(REG_SHEET);
  if (reg && savingsOk_(reg)) sh.getRange(GL.jar, GOAL_COL, 1, n).setDataValidation(V().requireValueInRange(reg.getRange(RS.name + SAV_FIRST + ':' + RS.name + SAV_LAST)).setAllowInvalid(true).build());
  sh.getRange(GL.work, 1).setDataValidation(V().requireCheckbox().build()).setHorizontalAlignment('center').setBackground('#e6f4ea').setValue(modOn_('work'));
  sh.getRange(GL.work, 2).setValue(modOn_('work') ? WORK_ON : WORK_OFFER).setWrap(true).setVerticalAlignment('middle');
  row(GL.calcHead).setValues([[GOAL_CALC_HEAD, 'на місяць, ₴']]).setFontWeight('bold').setBackground('#f1f3f4');
  sh.getRange(GL.calc, 2, GOAL_CALC_N, 1).setNumberFormat('#,##0;"−"#,##0;0').setHorizontalAlignment('left');
  row(GL.roadHead).setValues([[GOAL_ROAD_HEAD, 'лишається на місяць']]).setFontWeight('bold').setBackground('#f1f3f4');
  sh.getRange(GL.road, 2, GOAL_ROAD_N, 1).setWrap(true);
  row(GL.owe).merge().setWrap(true).setVerticalAlignment('middle');
  row(GL.note).merge();
  sh.getRange(GL.note, 1).setWrap(true).setFontColor('#5f6368').setValue(GOAL_NOTE);
  sh.setColumnWidth(1, 190); sh.setColumnWidths(GOAL_COL, n, 190);
  try { sh.setHiddenGridlines(true); } catch (e) { /* вигляд не критичний */ }
  try { sh.hideColumns(GOAL_COL + 1, sh.getMaxColumns() - GOAL_COL); } catch (e) { /* службова колонка: схована */ }
  buildVision_(sh);
  buildMore_(ss, sh);
  buildReserve_(ss, sh);
  buildFive_(ss, sh);
  if (keep) goalPut_(sh, keep);
  return sh;
}

/* ---------- картинка (50_Pics.gs, графік goal) ---------- */

/** Чи є ціль, про яку можна намалювати. Стан читаємо раз на запуск. */
function tgpGoalOn_(ctx) { if (ctx.goal === undefined) ctx.goal = goalState_(ctx.ss); return !!ctx.goal && ['date', 'plus', 'minus', 'done'].indexOf(ctx.goal.kind) >= 0; }

/**
 * Ціль картинкою. Є дата: шлях до неї (зібране з «Щоденника», далі за планом, межа: ціль). Поки мінус: скільки лишається щомісяця, від нинішнього мінуса до плюсу;
 * мінус щомісяця той самий: однакові стовпчики нічого не кажуть, тож «Гроші до зарплати» з рядком цілі в підписі.
 * Цілі немає чи бракує доходу або курсу: без картинки (тоді йде «Гроші до зарплати»).
 */
function tgpGoal_(ctx) {
  if (!tgpGoalOn_(ctx)) return { none: ctx.goal ? goalTexts_(ctx.goal).when : 'ціль ще не вписано («' + GOAL_SHEET + '»)' };
  const s = ctx.goal, t = goalTexts_(s), cap = t.cap.replace(/^🎯 /, ''), name = tgpCut_(s.name || 'Ціль', 26), ym0 = ctx.today.slice(0, 7);
  if (s.kind === 'date' || s.kind === 'done') {
    const was = goalLogMonths_(ctx.ss, s.name).filter(x => x.ym < ym0).slice(-12), rows = was.map(x => [tgpYm_(x.ym), x.have, null, s.sum, null]);
    rows.push([tgpYm_(ym0), s.have, s.have, s.sum, s.have]);
    if (s.kind === 'done' && rows.length < 3) return { kind: 'bar', stacked: true, icon: '🎯', title: name + ': зібрано!', head: ['', 'Зібрано, ' + s.cur], rows: [[name, s.have]], colors: [DKC.green], cap: cap };
    (s.path || []).forEach(x => rows.push([tgpYm_(x[0]), null, x[1], s.sum, null]));
    return { kind: 'line', icon: '🎯', title: name + ': ' + (s.kind === 'done' ? 'зібрано!' : t.when.charAt(0).toLowerCase() + t.when.slice(1)), head: ['', 'Зібрано', 'За планом', 'Ціль, ' + s.cur, 'Зараз'], rows: rows,
      colors: [DKC.green, TGS.light, TGS.mute, TGS.white], series: { 1: { lineDashStyle: TGS.dash }, 2: { lineDashStyle: TGS.dots, lineWidth: TGS.ref }, 3: { pointSize: TGS.dot, lineWidth: 0 } }, cap: cap };
  }
  if (s.kind === 'minus' && s.months.every(m => Math.abs(m.free - s.months[0].free) < 1)) {
    const p = tgpPay_(ctx);
    if (!p.none) return Object.assign(p, { icon: '🎯', cap: cap + '\n' + p.cap });
  }
  const plus = s.plus ? s.months.findIndex(m => m.ym === s.plus) : -1, n = Math.min(s.months.length, Math.max(12, plus + 4));
  return { kind: 'column', stacked: true, icon: '🎯', title: name + ': ' + t.when.charAt(0).toLowerCase() + t.when.slice(1), head: ['', 'Бракує на місяць', 'Лишається на місяць'],
    rows: s.months.slice(0, n).map(m => [tgpYm_(m.ym), m.free < 0 ? m.free : null, m.free >= 0 ? m.free : null]), colors: [DKC.orange, DKC.green], cap: cap };
}

/* ---------- щоденник ---------- */

function buildGoalLog_(ss) {
  const sh = ensureSize_(sheetOf_(ss, GOAL_LOG), 50, GOAL_LOG_COLS.length);
  sh.getRange(1, 1, 1, GOAL_LOG_COLS.length).setValues([GOAL_LOG_COLS]).setFontWeight('bold').setWrap(true);
  const n = sh.getMaxRows() - 1, col = (c, w, f) => sh.getRange(2, c, n, w).setNumberFormat(f);
  col(1, 1, 'dd.mm.yyyy'); col(3, 1, 'dd.mm.yyyy'); col(5, 2, '#,##0');
  sh.setFrozenRows(1);
  return sh;
}

/** Рядок сьогоднішнього дня (один на день): нинішня дата цілі й що змінилось від учора. «Рішення» не чіпає. */
function goalLogPut_(ss, s) {
  if (!s.sum) return;
  const sh = ss.getSheetByName(GOAL_LOG) || buildGoalLog_(ss), tz = ss.getSpreadsheetTimeZone(), last = sh.getLastRow(), D = k => (k ? Utilities.parseDate(k, tz, 'yyyy-MM-dd') : '');
  const cur = last > 1 ? sh.getRange(last, 1, 1, 7).getValues()[0] : null, same = !!cur && dateKey_(cur[0], tz) === s.d, r = same ? last : last + 1;
  const v = [D(s.d), s.name, D(s.date), s.plus ? ymName_(s.plus) : '', s.have === null ? '' : s.have, s.months.length ? s.months[0].free : '', (s.why_ || []).slice(0, 4).join('; ')];
  if (same && v.every((x, i) => sameCell_(x, cur[i]))) return;
  ensureSize_(sh, r + 20, 0);
  sh.getRange(r, 1, 1, 7).setValues([v]);
  if (r > GOAL_LOG_MAX + 100) sh.deleteRows(2, 100);
}

/** Останній стан кожного місяця щоденника: [{ ym, have }] від давнього до нового (для картинки). */
function goalLogMonths_(ss, name) {
  const sh = ss.getSheetByName(GOAL_LOG), tz = ss.getSpreadsheetTimeZone(), last = sh ? sh.getLastRow() : 0, by = {};
  if (last < 2) return [];
  sh.getRange(2, 1, last - 1, 5).getValues().forEach(r => { const k = dateKey_(r[0], tz); if (/^\d{4}-\d\d-\d\d$/.test(k) && String(r[1]) === name && typeof r[4] === 'number') by[k.slice(0, 7)] = r[4]; });
  return Object.keys(by).sort().map(ym => ({ ym: ym, have: by[ym] }));
}
