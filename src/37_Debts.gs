/** 37_Debts.gs: Борги, покупки частинами, розстрочки й бюджети на «Регулярних»: розрахунок, ліміти, рядки з банку, Telegram; перенесення зі старого аркуша «Борги». */

/*
 * З версії 30 окремого аркуша «Борги» немає: борг це рядок «Регулярних» з видом (K) частинами, розстрочка, кредит,
 * позика: я винен чи позика: мені винні.
 *   C сума платежу, M комісія за платіж (частинами: 0, пише скрипт; розстрочка й кредит: ви), L сума всього (без комісії).
 *   Сплачено: факти журналу з коментарем «[Регулярний] Назва: мм.рррр» (так їх пише скрипт і імпорт з банку), старі «[Борг] Назва…»,
 *     або факт тієї ж категорії ±5 днів від платежу і ±25 % суми (як для звичайних регулярних).
 *   Лишилось = сума всього − (сплачено − комісії сплачених платежів). Плани в журналі: сума + комісія, останній платіж: залишок + комісія;
 *     поки є залишок і до «До» (G). Закрито (P): планів немає.
 *   Графік (T): «N платежів · останній дд.мм.рррр (сума)»; прогрес (U): ▰▱ і «сплачено з усіх».
 * Бюджет на місяць (вид K): сума C для категорії B іде в «Довідник», F (план місяця, бюджети в Telegram і шапці журналу); планів у журналі не ставить.
 *   Прибрали рядок чи «ні»: F очищується, якщо там досі наша сума. «Стан»: витрачено місяця, норма, цей тиждень.
 * Ліміти (W…AC): рядок 5 «Mono: частинами й розстрочка» (рядки частинами й розстрочки з порожнім O входять самі), 6 «Mono: кредит готівкою»,
 *   7 «Усі мої борги» (усі залишки «я винен»), 8…14 ваші: назва в W, у рядку боргу та сама назва в O. Не більше (X), зайнято (Z), вільно (AA),
 *   стан (AB): ✓, ⚠ (зайнято 90 % і більше), ⛔ понад. Mono: «Доступно» (Y) з застосунку; не сходиться: «так» у AC запише X = Y + зайнято.
 * Новий рядок з банку: перший платіж «Платіж МАГАЗИН - monomarket» (частинами) чи перше «Погашення …» без рядка (розстрочка):
 *   назва й «Назва в банку» = магазин (така назва вже є, інша покупка: «магазин (2)»), сума = платіж, день і «З» = дата, «Сума всього» порожня
 *   (впишіть, тоді плани до кінця). Платіж шукає свій рядок і за сумою (версія 0.5.21).
 *   «Повне погашення …»: дата в «Закрито».
 * Крок 30 переносить рядки старого аркуша «Борги» (і ліміти Mono) сюди, перейменовує коментарі журналу «[Борг] Назва…» на
 * «[Регулярний] Назва…», а аркуш перейменовує на «🗄 Борги (архів)» і ховає (дані лишаються, копію таблиці робить оновлення).
 */

const DEBT_TAG = '[Борг] ';                                     // коментарі журналу до версії 30: теж рахуються
const DEBT_OWE = 'я винен', DEBT_LENT = 'мені винні';
const DEBT_PARTS = RK.parts, DEBT_INST = RK.inst;
/** Старий аркуш «Борги» (до версії 30): де що лежало. */
const DEBT_OLD = { head: 4, first: 5, last: 24, cols: 15, kindHead: 'Вид', limHead: 27, limTitle: '💳 Ліміти Mono (застосунок → «Кредити»)', lim: [28, 29] };
const DEBT_OLD_KIND = { 'покупка частинами': RK.parts, 'розстрочка': RK.inst, 'кредит готівкою': RK.credit, 'кредит': RK.credit };
const DEBTS_ARCHIVE = '🗄 Борги (архів)';

/* ---------- звірка з банком (версія 0.5.19) ---------- */
/*
 * «Лишилось» (R) не сходиться з банком (облік почато посеред розстрочки, частину платежів банк записав під іншою назвою):
 * впишіть у R суму «Залишилось сплатити» з застосунку банку. onEdit запам'ятовує її з часом звірки (властивість документа reg_bank,
 * за назвою рядка). Далі «Лишилось» = звірка мінус платежі цього боргу після неї (рядки журналу з черговістю AE новішою за звірку);
 * ваш «☑ план виконано» після звірки лише закриває місяць (гроші вже в сумі з банку). «Сплачено» = «Сума всього» мінус «Лишилось».
 * Стерли клітинку: знову розрахунок з журналу. Перейменували рядок: звірку вписати ще раз (стара прибирається сама).
 */
const REG_BANK_KEY = 'reg_bank', REG_BANK_MARK = '🏦 Звірка з банком';

/** Усі звірки: { назва: { v: сума, at: мс, was: що показувала таблиця } }. */
function regBankAll_(dp) {
  try { const x = JSON.parse((dp || PropertiesService.getDocumentProperties()).getProperty(REG_BANK_KEY) || '{}'); return x && typeof x === 'object' ? x : {}; }
  catch (e) { return {}; }
}

/** Чиста функція: сума з клітинки → число ≥ 0, null (порожньо) або undefined (не схоже на суму). «1 308,35», «29 599,20 ₴» теж. */
function regBankNum_(x) {
  if (x === '' || x === null || x === undefined) return null;
  if (typeof x === 'number') return isFinite(x) && x >= 0 ? round2_(x) : undefined;
  const s = String(x).replace(/[\s₴]|грн\.?/gi, '').replace(',', '.');   // \s у JS ловить і нерозривні пробіли
  if (s === '') return null;
  const v = Number(s);
  return isFinite(v) && v >= 0 && /^\d+(\.\d+)?$/.test(s) ? round2_(v) : undefined;
}

/** Чиста функція: рядок журналу записано після звірки b ({ at: мс, day: 'рррр-мм-дд' })? Черговість AE; ще без неї (новий рядок): дата не раніша за день звірки. */
function regBankAfter_(o, b) {
  const t = Number(o.ord);
  if (t > 0) return t > b.at;
  return !!o.key && o.key >= b.day;
}

/**
 * onEdit «Регулярних»: ви вписали суму в R (лише колонка R) рядка боргу: звірка з цим часом; стерли: звірки немає.
 * Кілька клітинок разом (протягнули, вставили стовпчик): лише стерти; суми так не приймаються (щоб випадково не розмножити одну суму на всі борги).
 * → [{ name, v } | { name, off: true } | { name, bad: true } | { many: true }]
 */
function regBankEdit_(e) {
  const sh = e.range.getSheet(), col = colNum_(RC.left);
  if (sh.getName() !== REG_SHEET || e.range.getColumn() !== col || e.range.getLastColumn() !== col || !regIsX_(sh)) return [];
  const r0 = Math.max(REG_FIRST, e.range.getRow()), r1 = Math.min(REG_LAST, e.range.getLastRow());
  if (r1 < r0) return [];
  const n = r1 - r0 + 1, v = sh.getRange(r0, 1, n, REG_IN_N).getValues(), cur = sh.getRange(r0, col, n, 1).getValues();
  const dp = PropertiesService.getDocumentProperties(), all = regBankAll_(dp), now = Date.now(), out = [];
  if (n > 1 && cur.some(x => regBankNum_(x[0]) !== null)) { dp.setProperty('reg_edit', String(now)); return [{ many: true }]; }   // скрипт поверне розрахунок
  v.forEach((r, i) => {
    const name = String(r[0]).trim();
    if (!name || REG_DEBT_KINDS.indexOf(regKind_(r[10])) < 0) return;
    const x = regBankNum_(cur[i][0]);
    if (x === undefined) { out.push({ name: name, bad: true }); return; }
    if (x === null) { if (all[name]) { delete all[name]; out.push({ name: name, off: true }); } return; }
    const was = n === 1 && e.oldValue !== undefined ? regBankNum_(e.oldValue) : null;
    all[name] = { v: x, at: now, was: typeof was === 'number' ? was : null };
    out.push({ name: name, v: x });
  });
  if (out.some(x => !x.bad)) { dp.setProperty(REG_BANK_KEY, JSON.stringify(all)); dp.setProperty('reg_edit', String(now)); }
  else dp.setProperty('reg_edit', String(now));                     // скрипт поверне розрахунок у R
  return out;
}

/** Підказка після правки R (toast). */
function regBankToast_(ss, res) {
  if (!res.length) return;
  const t = res.map(x => x.many ? 'Звірку вписуйте по одній клітинці «Лишилось» (так одна сума не розмножиться на кілька боргів). Скрипт поверне розрахунок' :
    x.bad ? '«' + x.name + '»: у «Лишилось» не сума, звірку не змінено' : x.off ? '«' + x.name + '»: звірку прибрано, знову розрахунок з журналу' :
    '«' + x.name + '»: звірка з банком ' + money_(x.v) + ' збережена. Далі «Лишилось» зменшують лише нові платежі');
  try { ss.toast(t.join('\n'), '🏦 Звірка з банком', 10); } catch (e) { /* без підказки */ }
}

/** Примітки в R рядків боргу зі звіркою (і прибрати наші там, де звірки вже немає). Ваші примітки не чіпає. → скільки змінено */
function regBankNotes_(sh, rules, state, tz) {
  const n = REG_LAST - REG_FIRST + 1, rng = sh.getRange(REG_FIRST, colNum_(RC.left), n, 1), cur = rng.getNotes(), want = cur.map(x => [x[0]]);
  const dmy = at => Utilities.formatDate(new Date(at), tz || 'Europe/Kiev', 'dd.MM.yyyy HH:mm');
  let k = 0;
  for (let i = 0; i < n; i++) {
    const rule = rules.find(x => x.i === i), s = rule && rule.debt && rule.on && state[i], b = s && s.bank;
    const text = b ? REG_BANK_MARK + ' ' + dmy(b.at) + ': ' + money_(b.v) + (b.was !== null && b.was !== undefined ? ' (таблиця тоді показувала ' + money_(b.was) + ')' : '') +
      '. Відтоді платежів цього боргу: ' + b.n + (b.n ? ' на ' + money_(b.body) : '') + '. «Лишилось» = звірка мінус нові платежі; ваш «☑ план виконано» лише закриває місяць. ' +
      'Стерти клітинку: знову розрахунок з журналу.' : '';
    const mine = String(cur[i][0] || '').indexOf(REG_BANK_MARK) === 0;
    if (text ? cur[i][0] !== text : mine) { want[i][0] = text; k++; }
  }
  if (k) rng.setNotes(want);
  return k;
}

/** Звірки рядків боргу, яких на аркуші більше немає (видалили, перейменували чи змінили вид): прибрати. → скільки прибрано */
function regBankClean_(sh) {
  const dp = PropertiesService.getDocumentProperties(), all = regBankAll_(dp);
  if (!Object.keys(all).length) return 0;
  const names = sh.getRange(REG_FIRST, 1, REG_LAST - REG_FIRST + 1, 11).getValues().filter(r => REG_DEBT_KINDS.indexOf(regKind_(r[10])) >= 0).map(r => String(r[0]).trim());
  const gone = Object.keys(all).filter(k => names.indexOf(k) < 0);
  if (!gone.length) return 0;
  gone.forEach(k => { delete all[k]; });
  dp.setProperty(REG_BANK_KEY, JSON.stringify(all));
  return gone.length;
}

/* ---------- розрахунок боргу (чисті функції) ---------- */

/** Коментар належить цьому боргу? «[Регулярний] Назва: …», «[Борг] Назва», «[Борг] Назва: …», «[Борг] Назва · …». */
function regDebtMine_(d, name) {
  d = String(d || '');
  const a = REG_TAG + name, b = DEBT_TAG + name;
  return d.indexOf(a + ':') === 0 || d === b || d.indexOf(b + ':') === 0 || d.indexOf(b + ' · ') === 0;
}

/** Місяць з коментаря «[Регулярний] Назва: мм.рррр…» чи «[Борг] Назва: мм.рррр…» → 'рррр-мм' або ''. */
function regTagYm_(d, name) {
  d = String(d || '');
  const tag = [REG_TAG, DEBT_TAG].find(t => d.indexOf(t + name + ':') === 0);
  if (!tag) return '';
  const m = /^: (\d\d)\.(\d{4})/.exec(d.slice((tag + name).length));
  return m ? m[2] + '-' + m[1] : '';
}

/** 1 платіж, 2 платежі, 5 платежів. */
function regPays_(n) {
  const a = n % 10, b = n % 100;
  return a === 1 && b !== 11 ? 'платіж' : a >= 2 && a <= 4 && (b < 12 || b > 14) ? 'платежі' : 'платежів';
}

/**
 * Борг: сплачені місяці (факти з тегом, потім за категорією й сумою), залишок і плани до horizon; графік далі до останнього платежу.
 * Дописує want і paid (як regWanted_), st: { next (з 0.5.21 і за межею журналу), nextAmt, paidYm, paidNow (0.5.21: сплачено цей місяць), paid, nPaid, bodyPaid,
 * left (null: без суми всього), count, last, lastAmt, short,
 * done: [{ key, plan, fact, date }] (версія 39: виконані місяці), bank (версія 0.5.19, є звірка: { v, at, day, was, calc, n, body }) }.
 * Раніше за дату плану, у його місяці: факт тієї ж категорії з назвою в коментарі. rule.bankLeft: звірка з банком (regList_).
 * Версія 0.5.21: кілька повних платежів з тегом одного місяця (частинами, розстрочка, кредит) закривають і наступні несплачені місяці (B-08);
 * «Повернення платежу» з тегом (мінусом) скасовує платіж, місяць знову не сплачено (B-25).
 */
function regDebtWanted_(rule, rows, facts, claimed, today, horizon, want, paid, st) {
  const name = rule.name, fee = rule.fee, pay = round2_(rule.amt + fee), amtOf = o => Number(o.o) || Number(o.b) || 0;
  const keyOf = ym => REG_TAG + name + ': ' + ym.slice(5) + '.' + ym.slice(0, 4), next = ym => addDays_(lastDayOf_(ym), 1).slice(0, 7);
  const months = {}, tagRows = {}, own = {}, done = st.done = [], bk = rule.bankLeft || null;
  let sum = 0, n = 0, start = rule.from ? rule.from.slice(0, 7) : addDays_(today, -REG_CLOSE_DAYS).slice(0, 7), aftN = 0, aftBody = 0;
  const from0 = rule.from ? addDays_(rule.from, -PARTS_DAYS) : '';             // версія 0.5.15: сплачене рахується лише від «З» (−10 днів)
  const after = o => {                                                        // версія 0.5.19: платіж після звірки з банком (0.5.21: повернення платежу мінусом)
    if (!bk || !regBankAfter_(o, bk)) return;
    const a = amtOf(o);
    if (a < 0) { aftN--; aftBody += a; } else { aftN++; aftBody += Math.max(0, a - fee); }
  };
  const take = o => {                                                         // факт з тегом цього боргу; повернення платежу (мінусом) його скасовує
    const a = amtOf(o);
    claimed[o.row] = true; sum += a; n += a < 0 ? -1 : 1; after(o);
    const ym = regTagYm_(o.d, name);
    if (ym) { (tagRows[ym] = tagRows[ym] || []).push({ key: o.key, amt: a }); if (ym < start) start = ym; }
  };
  const early = o => from0 && o.key && o.key < from0 && !(bk && regBankAfter_(o, bk));
  facts.forEach(o => { if (!claimed[o.row] && regDebtMine_(o.d, name) && !early(o)) take(o); });
  // версія 0.5.21 (B-25): «Повернення платежу X» (з тегом боргу, мінусом; у facts його немає)
  rows.forEach(o => {
    if (!claimed[o.row] && !o.blank && o.key && Number(o.b) < 0 && !isPlan_(o.e) && !isDone_(o.e) && (o.e !== '' || o.key <= today) && regDebtMine_(o.d, name) && !early(o)) take(o);
  });
  // версія 0.5.21 (B-08): частинами, розстрочка, кредит: кілька повних платежів з тегом одного місяця (дострокове «Погашення наступного платежу»
  // в тому ж місяці) закривають і наступні несплачені місяці, по одному на платіж; ваш «☑» на такий місяць уже не рахується вдруге
  const fixed = [RK.parts, RK.inst, RK.credit].indexOf(rule.kind) >= 0 && pay > 0.005, full = x => Math.abs(x.amt - pay) <= Math.max(1, pay * 0.01);
  const tot = ym => round2_(tagRows[ym].reduce((x, y) => x + y.amt, 0)), tagged = Object.keys(tagRows).filter(ym => tot(ym) > 0.005).sort();
  tagged.forEach(ym => { months[ym] = true; });
  tagged.forEach(ym => {
    const list = tagRows[ym].slice().sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    if (!(fixed && list.length > 1 && list.every(full))) { own[ym] = { fact: tot(ym), date: list[list.length - 1].key }; return; }
    own[ym] = { fact: list[0].amt, date: list[0].key };
    let m = ym;
    list.slice(1).forEach(x => {
      for (let k = 0; k < 120; k++) { m = next(m); if (!months[m]) break; }
      months[m] = true; own[m] = { fact: x.amt, date: x.key };
    });
  });
  const future = [], hz = horizon.slice(0, 7);
  for (let ym = start, k = 0; ym <= hz && k < 600; k++, ym = next(ym)) {
    const key = keyOf(ym);
    if (months[ym]) { paid.push(key); st.paidYm = ym; if (own[ym]) done.push({ key: key, plan: null, fact: own[ym].fact, date: own[ym].date }); continue; }
    const date = regDate_(rule, ym, today);
    if (!date || date > horizon) continue;
    const plan = planRow_(rows, key), end = plan ? plan.key : date, from = planEarly_(end, plan ? plan.ajKey : '');   // версія 0.5.21 (B-16): і з вашим текстом
    if (date <= addDays_(today, REG_CLOSE_DAYS) || from <= today) {
      const near = x => Math.abs(dayDiff_(x, date)) <= REG_CLOSE_DAYS || (!!plan && Math.abs(dayDiff_(x, plan.key)) <= REG_CLOSE_DAYS);
      const early = x => x >= from && x < end;                                  // версія 39: раніше, у місяці плану, з назвою рядка в коментарі
      const named = o => name.length >= 3 && String(o.d).toLowerCase().indexOf(name.toLowerCase()) >= 0;
      const hit = facts.find(o => !claimed[o.row] && o.c === rule.cat && !regTaggedOther_(o.d, name) && (
        (near(o.key) && (Math.abs(amtOf(o) - pay) <= pay * REG_TOL + 0.005 || (o.d && o.d.indexOf(name) >= 0))) ||
        (early(o.key) && named(o))));
      if (hit) {
        claimed[hit.row] = true; sum += amtOf(hit); n++; after(hit); months[ym] = true; paid.push(key); st.paidYm = ym;
        done.push({ key: key, plan: null, fact: round2_(amtOf(hit)), date: hit.key });
        continue;
      }
    }
    const man = doneByHand_(rows, key);                                        // версія 0.5.17: ви самі поставили «☑ план виконано»: сплачено його сумою
    if (man) { sum += Number(man.b) || 0; n++; months[ym] = true; paid.push(key); st.paidYm = ym; continue; }
    if (date < today) { if (plan && plan.key >= today) future.push({ date: plan.key, key: key, b: Number(plan.b) || 0 }); continue; }
    future.push({ date: date, key: key, b: 0 });
  }
  st.paid = round2_(sum); st.nPaid = n; st.bodyPaid = Math.max(0, round2_(sum - n * fee));
  st.paidNow = paid.indexOf(keyOf(today.slice(0, 7))) >= 0;                  // версія 0.5.21 (B-17): сплачено саме цей місяць (не лише останній сплачений)
  if (rule.closed) { st.left = 0; st.count = 0; return; }
  let rem = rule.total > 0 ? Math.max(0, round2_(rule.total - st.bodyPaid)) : null, cnt = 0;
  if (bk) {                                                           // звірка з банком: її сума мінус платежі після неї; «☑» вручну лише закриває місяць
    st.bank = { v: bk.v, at: bk.at, day: bk.day, was: bk.was === undefined ? null : bk.was, calc: rem, n: aftN, body: round2_(aftBody) };
    rem = Math.max(0, round2_(bk.v - aftBody));
    if (rule.total > 0) {
      st.bodyPaid = Math.max(0, round2_(rule.total - rem)); st.paid = st.bodyPaid;
      if (rule.amt > 0) st.nPaid = Math.max(0, Math.round(st.bodyPaid / rule.amt));
    }
  }
  st.left = rem;
  if (rem === 0) { st.count = 0; return; }
  future.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)).forEach(f => {
    if (rem !== null && rem <= 0.005) return;
    const body = rem === null ? rule.amt : Math.min(rule.amt, rem), amount = f.b ? round2_(f.b) : round2_(body + fee);
    want.push({ key: f.key, date: f.date, amount: amount, cat: rule.cat, who: rule.who, rule: rule.i });
    if (!st.next || f.date < st.next) { st.next = f.date; st.nextAmt = amount; }
    if (rem !== null) rem = round2_(rem - body);
    cnt++; st.last = f.date; st.lastAmt = amount;
  });
  if (rem !== null && rem > 0.005) {                                 // далі за horizon: лише графік (планів у журналі ще немає); сплачені наперед місяці пропускаємо
    for (let ym = next(hz), k = 0; k < 600 && rem > 0.005; k++, ym = next(ym)) {
      if (rule.to && ym > rule.to.slice(0, 7)) break;
      const date = regDate_(rule, ym, today);
      if (!date || months[ym]) continue;
      const body = Math.min(rule.amt, rem);
      if (!st.next) { st.next = date; st.nextAmt = round2_(body + fee); }   // версія 0.5.21 (B-17): наступний і за межею журналу
      rem = round2_(rem - body); cnt++; st.last = date; st.lastAmt = round2_(body + fee);
    }
  } else if (rem === null && !st.next) {                             // без «Суми всього»: наступний за графіком
    for (let ym = next(hz), k = 0; k < 13 && !st.next; k++, ym = next(ym)) {
      const date = regDate_(rule, ym, today);
      if (date && !months[ym]) { st.next = date; st.nextAmt = pay; }
    }
  }
  st.count = rem === null ? null : cnt;
  st.short = rem !== null && rem > 0.005 ? rem : 0;
}

/** Чиста функція: колонки Q…U рядка боргу: [сплачено, лишилось, платежів лишилось, графік, прогрес]. */
function regDebtCells_(rule, s) {
  s = s || {};
  const dmy = k => (/^\d{4}-\d\d-\d\d$/.test(String(k)) ? k.slice(8) + '.' + k.slice(5, 7) + '.' + k.slice(0, 4) : String(k || ''));
  const done = !!rule.closed || s.left === 0, noTotal = s.left === null || s.left === undefined;
  let sched;
  if (rule.closed) sched = '✓ закрито ' + dmy(rule.closed);
  else if (s.left === 0) sched = '✓ сплачено';
  else if (noTotal) sched = '⚠️ впишіть «Суму всього» (L)';
  else sched = (s.count > 0 ? s.count + ' ' + regPays_(s.count) + ' · останній ' + dmy(s.last) + ' (' + money0_(s.lastAmt) + ')' : '') +
    (s.short ? (s.count > 0 ? ' · ' : '') + '⚠️ до «До» не вміщається ' + money0_(s.short) : '');
  let prog = '';
  if (rule.total > 0 || done) {
    const part = done ? 10 : Math.max(0, Math.min(10, Math.round(10 * Math.min(1, (s.bodyPaid || 0) / rule.total))));
    prog = '▰'.repeat(part) + '▱'.repeat(10 - part) + (done ? ' ✓' : ' ' + (s.nPaid || 0) + ' з ' + ((s.nPaid || 0) + (Number(s.count) || 0)));
  }
  return [round2_(s.paid || 0), done ? 0 : noTotal ? '' : s.left, done ? 0 : noTotal ? '' : s.count, sched, prog];
}

/** Понеділок тижня дати 'рррр-мм-дд'. */
function regMonday_(k) { return addDays_(k, -((new Date(k + 'T12:00:00Z').getUTCDay() + 6) % 7)); }

/**
 * Чиста функція: «Стан» бюджету: лишилось чи понад, витрачено (факти й чернетки з банку), «швидше норми» (з версії 0.5.21 проти норми
 * до кінця тижня, budNorm_, і з нею в дужках, щоб не читалось як «понад норму на»), цей тиждень.
 */
function regBudgetText_(rule, rows, today) {
  const ym = today.slice(0, 7), monthN = Number(lastDayOf_(ym).slice(8)), mon = regMonday_(today);
  let spent = 0, wk = 0;
  (rows || []).forEach(o => {
    if (o.c !== rule.cat || !o.key || o.key > today || o.kind === K_FOP || (rule.who && o.g !== rule.who)) return;
    const v = o.e === STATUS_DRAFT ? Math.max(0, -Number((o.bank || [])[2]) || Number(o.b) || 0) : Number(o.m) === 0 && !isPlan_(o.e) ? Number(o.o) || Number(o.b) || 0 : 0;
    if (!v) return;
    if (o.key.slice(0, 7) === ym) spent += v;
    if (o.key >= mon) wk += v;
  });
  const b = rule.amt, nw = budNorm_(b, today), wNorm = b * 7 / monthN;
  return '💰 бюджет: ' + (spent > b + 0.005 ? '⛔ понад на ' + money0_(spent - b) : 'лишилось ' + money0_(b - spent)) + ' з ' + money0_(b) +
    ' (витрачено ' + money0_(spent) + (spent > nw.norm * 1.1 ? ', ▲ швидше норми (до ' + dd_(nw.to) + ': ' + money0_(nw.norm) + ')' : '') + ') · тиждень ' + money0_(wk) +
    ' з ' + money0_(wNorm);
}

/**
 * Бюджети з «Регулярних» у «Довідник», F (і G «чий бюджет», якщо вказано «Хто»). Кілька рядків однієї категорії: сума.
 * Рядок прибрали чи «ні»: F очищується, якщо там досі наша сума (властивість reg_bud). → скільки клітинок записано
 */
function regBudgetsSync_(ss, rules, today) {
  const d = ss.getSheetByName(DICT_SHEET), dp = PropertiesService.getDocumentProperties();
  if (!d) return 0;
  const was = jsonProp_(dp, 'reg_bud') || {}, now = {};
  rules.filter(r => r.budget && r.on && (!r.to || r.to >= today)).forEach(r => {
    const x = now[r.cat] || (now[r.cat] = { plan: 0, who: r.who });
    x.plan = round2_(x.plan + r.amt);
  });
  if (!Object.keys(now).length && !Object.keys(was).length) return 0;
  const v = d.getRange(D_FIRST, 1, D_LAST - D_FIRST + 1, 7).getValues();
  let k = 0;
  v.forEach((r, i) => {
    const c = String(r[0]).trim(), want = now[c], old = was[c], g = String(r[6] || '').trim();
    if (!c || (!want && !old)) return;
    if (want) {
      if (Number(r[5]) !== want.plan || r[5] === '') { d.getRange(D_FIRST + i, 6).setValue(want.plan); k++; }
      if (want.who ? g !== want.who : old && old.who && g === old.who) { d.getRange(D_FIRST + i, 7).setValue(want.who || ''); k++; }
    } else if (Number(r[5]) === Number(old.plan)) {
      d.getRange(D_FIRST + i, 6).setValue(''); k++;
      if (old.who && g === old.who) d.getRange(D_FIRST + i, 7).setValue('');
    }
  });
  dp.setProperty('reg_bud', JSON.stringify(now));
  return k;
}

/* ---------- усе разом: для Telegram, «Головного», радника ---------- */

/** Правила й розрахунок на сьогодні (як regPlansSync_, без запису). → { rules, w, today, horizon } */
function regCalc_(ss, rows, today) {
  today = today || todayKey_(ss);
  rows = rows || (ss.getSheetByName(JOURNAL) ? readJournal_(ss) : []);
  const rules = ss.getSheetByName(REG_SHEET) ? regList_(ss) : [], horizon = lastDayOf_(addDays_(lastDayOf_(today.slice(0, 7)), 1).slice(0, 7));
  return { rules: rules, w: regWanted_(rules, rows, today, horizon), today: today, horizon: horizon };
}

/** Борги (увімкнені рядки з видом боргу): [{ row, name, kind, dir, total, monthly, fee, day, from, who, cat, bank, lim, closed, paid, left, count, last, next }]. */
function regDebts_(ss, calc) {
  calc = calc || regCalc_(ss);
  return calc.rules.filter(r => r.debt && r.on).map(r => {
    const s = calc.w.state[r.i] || {};
    return { row: REG_FIRST + r.i, name: r.name, kind: r.kind, dir: r.kind === RK.lent ? DEBT_LENT : DEBT_OWE, total: r.total, monthly: r.amt, fee: r.fee,
      day: r.day, from: r.from, who: r.who, cat: r.cat, bank: r.bank, lim: r.lim, closed: r.closed, paid: s.paid || 0,
      left: s.left === undefined ? null : s.left, count: s.count === undefined ? null : s.count, last: s.last || '', next: s.next || '' };
  });
}

/* ---------- ліміти (W…AC) ---------- */

/** Формули рядка ліміту r: зайнято (Z), вільно (AA), стан (AB). */
function regLimitF_(r) {
  const R = c => '$' + c + '$' + REG_FIRST + ':$' + c + '$' + REG_LAST, left = R(RC.left), W = '$' + RL.name + r, xs = '$' + RL.max + r, ys = '$' + RL.avail + r;
  const X = 'N(' + xs + ')', Y = 'N(' + ys + ')', Z = 'N($' + RL.used + r + ')', T = x => 'TEXT(' + x + ',"#,##0")';
  const base = 'SUMIFS(' + left + ',' + R(RC.lim) + ',' + W + ')';
  const used = r === REG_LIM_FIRST ? base + '+SUMIFS(' + left + ',' + R(RC.lim) + ',"",' + R(RC.kind) + ',"' + RK.parts + '")+SUMIFS(' + left + ',' + R(RC.lim) + ',"",' +
    R(RC.kind) + ',"' + RK.inst + '")' : r === REG_LIM_FIRST + 2 ? 'SUM(' + left + ')-SUMIFS(' + left + ',' + R(RC.kind) + ',"' + RK.lent + '")' : base;
  const gen = 'IF(' + xs + '="",IF(' + Z + '>0,"впишіть «не більше» (X)",""),IF(' + Z + '>' + X + ',"⛔ понад ліміт на "&' + T(Z + '-' + X) +
    ',IF(' + Z + '*10>=' + X + '*9,"⚠ вільно лише "&' + T(X + '-' + Z) + ',"✓ вільно "&' + T(X + '-' + Z) + ')))';
  const st = r < REG_LIM_FIRST + 2 ? 'IF(AND(' + ys + '<>"",' + xs + '<>"",ABS(' + X + '-' + Z + '-' + Y + ')>=1),"⚠️ не сходиться з Mono на "&' + T(X + '-' + Z + '-' + Y) +
    '&": загальний ≈ "&' + T(Y + '+' + Z) + '&"? «так» у AC запише",IF(AND(' + xs + '="",' + ys + '<>""),"загальний ≈ "&' + T(Y + '+' + Z) + '&"? «так» у AC запише в X",' + gen + '))' : gen;
  return [['=IF(' + W + '="","",' + used + ')', '=IF(OR(' + W + '="",' + xs + '=""),"",' + X + '-' + Z + ')', '=IF(' + W + '="","",' + st + ')']];
}

/** Таблиця лімітів праворуч (W…AC): заголовки, перші три назви (якщо порожньо), формули, списки. Ваші X, Y і назви не чіпає. */
function regLimitsBuild_(sh) {
  const c0 = colNum_(RL.name), n = REG_LIM_LAST - REG_LIM_FIRST + 1;
  ensureSize_(sh, REG_LAST, colNum_(RH.last));
  sh.getRange(REG_HEAD, c0, 1, REG_LIM_COLS.length).setValues([REG_LIM_COLS]).setFontWeight('bold').setWrap(true)
    .setBackground(HDR_HEAD_BG).setFontColor(HDR_HEAD_FG).setHorizontalAlignment('center').setVerticalAlignment('middle');
  const names = sh.getRange(REG_LIM_FIRST, c0, n, 1).getValues();
  REG_LIM_START.forEach((x, i) => { if (String(names[i][0]).trim() === '') sh.getRange(REG_LIM_FIRST + i, c0).setValue(x); });
  for (let r = REG_LIM_FIRST; r <= REG_LIM_LAST; r++) setF_(sh.getRange(r, colNum_(RL.used), 1, 3), regLimitF_(r));
  sh.getRange(RL.ok + REG_LIM_FIRST + ':' + RL.ok + (REG_LIM_FIRST + 1)).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['так']).setAllowInvalid(true).build());
  sh.getRange(REG_LIM_FIRST, colNum_(RL.max), n, 4).setNumberFormat('#,##0');
  sh.getRange(REG_LIM_FIRST, colNum_(RL.max), n, 1).setBackground('#fff2cc');
  sh.getRange(REG_LIM_FIRST, colNum_(RL.avail), 2, 1).setBackground('#fff2cc');
  sh.getRange(REG_LIM_FIRST, c0, 3, 1).setFontWeight('bold');
  sh.getRange(REG_LIM_FIRST, colNum_(RL.state), n, 1).setWrap(true).setFontColor('#3c4043');
  sh.getRange(REG_HEAD, c0).setNote('Ліміти боргів. Рядки ' + REG_LIM_FIRST + '–' + (REG_LIM_FIRST + 1) + ': ліміти Mono (застосунок → «Кредити»): X загальний ліміт, ' +
    'Y доступно зараз; не сходиться: «так» у AC запише X = Y + зайнято. Рядок ' + (REG_LIM_FIRST + 2) + ' «' + REG_LIM_ALL + '»: усі залишки «я винен». ' +
    'Нижче ваші: назва тут, а в рядку боргу та сама назва в колонці O «Входить у ліміт». Понад ліміт: ⛔ тут, у шапці й у Telegram.');
  [[RL.name, 210], [RL.max, 110], [RL.avail, 110], [RL.used, 100], [RL.free, 100], [RL.state, 260], [RL.ok, 90], ['V', 18], ['AD', 18]]
    .forEach(x => { try { sh.setColumnWidth(colNum_(x[0]), x[1]); } catch (e) { /* ширина не критична */ } });
}

/** Ліміти з таблиці, зайнято порахувано з залишків (як формули). → [{ row, name, max (null: не вписано), avail, used, free, over, near, mismatch }] */
function regLimits_(ss, calc) {
  const sh = ss.getSheetByName(REG_SHEET);
  if (!sh || !regIsX_(sh)) return [];
  calc = calc || regCalc_(ss);
  const n = REG_LIM_LAST - REG_LIM_FIRST + 1, v = sh.getRange(REG_LIM_FIRST, colNum_(RL.name), n, 3).getValues();
  const ds = calc.rules.filter(r => r.debt && r.on).map(r => ({ r: r, left: Number((calc.w.state[r.i] || {}).left) || 0 }));
  const num = x => (x === '' || x === null || x === undefined || isNaN(Number(x)) ? null : Number(x));
  return v.map((x, i) => {
    const name = String(x[0]).trim();
    if (!name) return null;
    const used = round2_(ds.filter(d => (i === 2 ? d.r.kind !== RK.lent : d.r.lim === name || (i === 0 && !d.r.lim && (d.r.kind === RK.parts || d.r.kind === RK.inst))))
      .reduce((s, d) => s + d.left, 0));
    const max = num(x[1]), avail = i < 2 ? num(x[2]) : null;
    return { row: REG_LIM_FIRST + i, name: name, max: max, avail: avail, used: used, free: max === null ? null : round2_(max - used),
      over: max !== null && used > max + 0.005, near: max !== null && max > 0 && used <= max + 0.005 && used * 10 >= max * 9,
      mismatch: max !== null && avail !== null && Math.abs(max - used - avail) >= 1 };
  }).filter(Boolean);
}

/** Правка «так» в AC рядків Mono (5–6)? */
function isRegLimitEdit_(range) {
  const sh = range.getSheet(), c = colNum_(RL.ok);
  return sh.getName() === REG_SHEET && range.getColumn() <= c && range.getLastColumn() >= c && range.getRow() <= REG_LIM_FIRST + 1 && range.getLastRow() >= REG_LIM_FIRST;
}

/** «так» в AC: загальний ліміт (X) = доступно в Mono (Y) + зайнято; AC очищується. → [повідомлення] */
function regLimitConfirm_(ss) {
  const sh = ss.getSheetByName(REG_SHEET), out = [];
  if (!sh || !regIsX_(sh)) return out;
  let lims = null;
  [REG_LIM_FIRST, REG_LIM_FIRST + 1].forEach(r => {
    const cell = sh.getRange(r, colNum_(RL.ok));
    if (String(cell.getValue()).trim().toLowerCase() !== 'так') return;
    cell.setValue('');
    const avail = sh.getRange(r, colNum_(RL.avail)).getValue(), label = String(sh.getRange(r, colNum_(RL.name)).getValue());
    if (avail === '' || avail === null || isNaN(Number(avail))) { out.push(label + ': спершу впишіть «Доступно в Mono» (Y)'); return; }
    lims = lims || regLimits_(ss);
    const l = lims.find(x => x.row === r), total = round2_(Number(avail) + (l ? l.used : 0));
    sh.getRange(r, colNum_(RL.max)).setValue(total);
    out.push(label + ': загальний ліміт ' + money0_(total));
  });
  return out;
}

/* ---------- банк: покупки частинами й розстрочки ---------- */

/**
 * Рядки боргу для імпорту з банку (вимкнені як закриті): платіж разом з комісією; залишок (версія 0.5.21: «Повне погашення» шукає борг і за ним;
 * null: невідомо). Решта рядків «Регулярних» лише назвою (закриті «не борг»): нова покупка не візьме зайняту назву. rows: журнал (якщо вже прочитано).
 */
function regDebtsForBank_(ss, rows) {
  const rules = regList_(ss);
  let st = {};
  try {
    const today = todayKey_(ss), horizon = lastDayOf_(addDays_(lastDayOf_(today.slice(0, 7)), 1).slice(0, 7));
    st = regWanted_(rules, rows || readJournal_(ss), today, horizon).state;
  } catch (e) { st = {}; }
  return rules.filter(r => r.debt).map(r => ({ row: REG_FIRST + r.i, name: r.name, kind: r.kind, dir: r.kind === RK.lent ? DEBT_LENT : DEBT_OWE,
    monthly: round2_(r.amt + r.fee), bank: r.bank, closed: r.closed || (r.on ? '' : 'вимкнено'), cat: r.cat, who: r.who,
    left: st[r.i] && typeof st[r.i].left === 'number' ? st[r.i].left : null }))
    .concat(rules.filter(r => !r.debt && r.name).map(r => ({ row: REG_FIRST + r.i, name: r.name, kind: r.kind, dir: '', closed: 'не борг', monthly: 0, left: null })));
}

/** Після імпорту з банку: нові рядки (перший платіж частинами чи погашення без рядка) і «Закрито» з «Повне погашення». → { added, closed, full } */
function regFromBank_(ss, plan) {
  const sh = ss.getSheetByName(REG_SHEET), tz = ss.getSpreadsheetTimeZone(), out = { added: [], closed: [], full: false };
  if (!sh || !regIsX_(sh) || (!plan.newDebts.length && !plan.closeDebts.length)) return out;
  const D = k => Utilities.parseDate(k, tz, 'yyyy-MM-dd'), n = REG_LAST - REG_FIRST + 1;
  const v = sh.getRange(REG_FIRST, 1, n, REG_IN_N).getValues(), names = v.map(r => String(r[0]).trim());
  const free = i => !names[i] && !v[i].some(x => x !== '' && x !== null);
  plan.newDebts.forEach(d => {
    if (names.indexOf(d.name) >= 0) return;
    let i = -1;
    for (let k = 0; k < n && i < 0; k++) if (free(k)) i = k;
    if (i < 0) { out.full = true; return; }
    const row = [d.name, d.cat || CAT_PARTS, d.monthly, Number(d.from.slice(8, 10)), REG_PER[0], D(d.from), '', d.who || '', MOD_YES, '',
      d.kind, '', d.kind === RK.parts ? 0 : '', d.bank || '', '', ''];
    sh.getRange(REG_FIRST + i, 1, 1, REG_IN_N).setValues([row]);
    names[i] = d.name; v[i] = row; out.added.push(d.name);
  });
  plan.closeDebts.forEach(c => {
    let i = c.row ? c.row - REG_FIRST : -1;
    if (i < 0 || i >= n || names[i] !== c.name) i = names.indexOf(c.name);
    if (i < 0) return;
    const cell = sh.getRange(REG_FIRST + i, colNum_(RC.closed));
    if (cell.getValue() !== '' && cell.getValue() !== null) return;
    cell.setValue(D(c.key));
    out.closed.push(c.name);
  });
  if (out.added.length || out.closed.length) { try { regPlansSync_(ss); } catch (e) { /* плани оновить розклад */ } }
  return out;
}

/* ---------- Telegram і «⚡ Швидке підключення» ---------- */

/** Ранковий підсумок (модуль «🤝 Борги й розстрочки»): залишки, нагадування за день і в день платежу, ліміти понад і близько. */
function regDebtsMorning_(m) {
  if (!modOn_('debts') || !m.ss.getSheetByName(REG_SHEET)) return;
  const calc = regCalc_(m.ss, m.rows, m.today), ds = regDebts_(m.ss, calc);
  if (ds.length) {
    const left = lent => ds.filter(d => (d.kind === RK.lent) === lent).reduce((s, d) => s + Math.max(0, Number(d.left) || 0), 0);
    const owe = left(false), lent = left(true), names = ds.map(d => d.name);
    if (owe > 0.005 || lent > 0.005) m.lines.push('🤝 Борги: ' + [owe > 0.005 ? 'я винен ' + money0_(owe) : '', lent > 0.005 ? 'мені винні ' + money0_(lent) : ''].filter(Boolean).join(' · '));
    m.rows.filter(o => isPlan_(o.e) && (o.d.indexOf(DEBT_TAG) === 0 || (o.d.indexOf(REG_TAG) === 0 && names.indexOf(o.d.slice(REG_TAG.length).split(':')[0].trim()) >= 0))).forEach(o => {
      const d = dayDiff_(o.key, m.today);
      if (d === 1 || d === 0) m.alerts.push('🤝 <b>' + esc_(o.d.slice(o.d.indexOf('] ') + 2)) + '</b>: ' + money0_(o.b) + ' (' + esc_(o.c) + '), ' + (d === 0 ? 'сьогодні' : 'завтра') + '.');
    });
  }
  regLimits_(m.ss, calc).forEach(l => {
    if (l.over) m.alerts.push('⛔ Ліміт «' + esc_(l.name) + '»: зайнято ' + money0_(l.used) + ' з ' + money0_(l.max) + ', понад на <b>' + money0_(l.used - l.max) + '</b>.');
    else if (l.near) m.lines.push('⚠ Ліміт «' + esc_(l.name) + '»: вільно лише ' + money0_(l.free) + ' з ' + money0_(l.max) + '.');
  });
}

/** Стан для «⚡ Швидкого підключення»: відкритих, частинами й розстрочок, без суми всього, ліміти. */
function regDebtsState_(ss) {
  const calc = regCalc_(ss), ds = regDebts_(ss, calc), open = ds.filter(d => !d.closed && d.left !== 0);
  const parts = open.filter(d => d.kind === RK.parts || d.kind === RK.inst).length, noSum = open.filter(d => !(d.total > 0)).length;
  const lims = regLimits_(ss, calc), p = lims.find(l => l.row === REG_LIM_FIRST);
  const lim = lims.some(l => l.over) ? '⛔ ліміт перевищено' : !p || p.max === null ? 'ліміт частинами не вписано' : p.mismatch ? 'ліміт не сходиться з Mono' : 'ліміт вписано';
  return ['відкритих: ' + open.length, parts ? 'частинами й розстрочок: ' + parts : '', noSum ? '⚠️ без суми всього: ' + noSum : '', lim].filter(Boolean).join(', ');
}

/* ---------- перенесення зі старого аркуша «Борги» (крок 30, «📦 Перенести дані») ---------- */

/** Стара будова «Регулярних» (службові N…U до версії 30)? */
function regOldHelpers_(sh) {
  return !!sh && !regIsX_(sh) && sh.getMaxColumns() >= colNum_(RH_OLD.last) && (String(sh.getRange(REG_HEAD, colNum_(RH_OLD.per)).getValue()) === 'на місяць' ||
    String(sh.getRange(REG_FIRST, colNum_(RH_OLD.per)).getFormula()).indexOf('=IF(') === 0);
}

/** Прибрати старі службові N…U (формули, підписи, підсумки шапки) і показати колонки: тепер там колонки боргу. */
function regOldClear_(sh) {
  const c = colNum_(RH_OLD.per), w = colNum_(RH_OLD.last) - c + 1;
  sh.getRange(1, c, Math.min(sh.getMaxRows(), REG_LAST + 3), w).clearContent();
  try { sh.showColumns(c, w); } catch (e) { /* уже на виду */ }
}

/**
 * Рядки старого аркуша «Борги» (src; можна з іншої таблиці) → вільні рядки «Регулярних» таблиці ss. Приклади шаблону з тією ж назвою
 * поступаються місцем; бракує місця: спершу інші приклади, яких ви не чіпали (знизу). Уже перенесені (та сама назва з видом боргу) пропускає.
 * Назва зайнята вашим рядком: «Назва (борг)». Ліміти Mono (B, C рядків 28–29) → X, Y рядків 5–6, якщо там порожньо.
 * opt.journal (типово так): коментарі журналу «[Борг] Назва…» → «[Регулярний] Назва: мм.рррр…».
 * → { moved: [назви], renamed: { стара: нова }, skipped, left: [не вмістились], lims, notes, freed }
 */
function debtsMigrate_(src, ss, opt) {
  opt = opt || {};
  const sh = ss.getSheetByName(REG_SHEET), out = { moved: [], renamed: {}, skipped: 0, left: [], lims: 0, notes: 0, freed: 0 };
  if (!src || !sh || !regIsX_(sh)) return out;
  const tzS = src.getParent().getSpreadsheetTimeZone(), tz = ss.getSpreadsheetTimeZone();
  const nc = Math.min(src.getMaxColumns(), DEBT_OLD.cols), nr = Math.min(src.getMaxRows(), DEBT_OLD.last) - DEBT_OLD.first + 1;
  const old = nr > 0 ? src.getRange(DEBT_OLD.first, 1, nr, nc).getValues().map(r => r.concat(Array(DEBT_OLD.cols - r.length).fill('')))
    .filter(r => String(r[0]).trim()) : [];
  const n = REG_LAST - REG_FIRST + 1, v = sh.getRange(REG_FIRST, 1, n, REG_IN_N).getValues(), notes = sh.getRange(REG_FIRST, 1, n, 1).getNotes();
  const clear = i => { sh.getRange(REG_FIRST + i, 1, 1, REG_N).setValues([Array(REG_N).fill('')]); sh.getRange(REG_FIRST + i, 1).setNote(''); v[i] = Array(REG_IN_N).fill(''); out.freed++; };
  const isDebt = r => REG_DEBT_KINDS.indexOf(regKind_(r[10])) >= 0;
  const oldNames = old.map(r => String(r[0]).trim());
  const todo = old.filter(r => !v.some((x, i) => String(x[0]).trim() === String(r[0]).trim() && isDebt(x) && regRank_(x, notes[i][0]) !== 2));
  out.skipped = old.length - todo.length;
  v.forEach((r, i) => { if (oldNames.indexOf(String(r[0]).trim()) >= 0 && regRank_(r, notes[i][0]) === 2) clear(i); });
  const empty = i => !v[i].some(x => x !== '' && x !== null), freeRows = () => v.map((r, i) => i).filter(empty);
  for (let i = n - 1; i >= 0 && freeRows().length < todo.length; i--) if (regRank_(v[i], notes[i][0]) === 2) clear(i);
  const free = freeRows(), names = new Set(v.map(r => String(r[0]).trim()).filter(Boolean));
  const D = x => { const k = dateKey_(x, tzS); return k ? Utilities.parseDate(k, tz, 'yyyy-MM-dd') : ''; };
  todo.forEach(r => {
    const was = String(r[0]).trim();
    if (!free.length) { out.left.push(was); return; }
    const lent = String(r[1]).trim() === DEBT_LENT, ok = String(r[11] || '').trim(), kind = lent ? RK.lent : DEBT_OLD_KIND[ok] || RK.owe;
    let name = was;
    if (names.has(name)) { name = was + ' (борг)'; for (let k = 2; names.has(name); k++) name = was + ' (борг ' + k + ')'; }
    names.add(name);
    if (name !== was) out.renamed[was] = name;
    const i = free.shift(), closed = r[13] === '' || r[13] === null ? '' : (D(r[13]) || r[13]);
    sh.getRange(REG_FIRST + i, 1, 1, REG_IN_N).setValues([[name, String(r[7] || '').trim(), Number(r[3]) || '', Math.max(1, Math.min(31, Math.round(Number(r[4]) || 1))),
      REG_PER[0], D(r[5]), '', String(r[6] || '').trim(), MOD_YES, '', kind, Number(r[2]) || '', kind === RK.parts ? 0 : '', String(r[12] || '').trim(),
      ok === 'кредит готівкою' ? REG_LIM_CASH : '', closed]]);
    sh.getRange(REG_FIRST + i, 1).setNote('');
    v[i] = [name];
    out.moved.push(name);
  });
  if (src.getMaxRows() >= DEBT_OLD.lim[1] && src.getMaxColumns() >= 3 && String(src.getRange(DEBT_OLD.limHead, 1).getValue()) === DEBT_OLD.limTitle) {
    DEBT_OLD.lim.forEach((row, k) => {
      const at = REG_LIM_FIRST + k;
      [[2, RL.max], [3, RL.avail]].forEach(p => {
        const x = src.getRange(row, p[0]).getValue(), cell = sh.getRange(at, colNum_(p[1]));
        if (x !== '' && x !== null && (cell.getValue() === '' || cell.getValue() === null)) { cell.setValue(x); out.lims++; }
      });
    });
  }
  if (opt.journal !== false && out.moved.length) out.notes = debtsRetag_(ss, todo.map(r => String(r[0]).trim()).filter(x => out.left.indexOf(x) < 0), out.renamed);
  return out;
}

/** Коментарі журналу «[Борг] Назва…» → «[Регулярний] Назва: мм.рррр…» (без місяця: місяць з дати рядка). → скільки рядків */
function debtsRetag_(ss, names, renamed) {
  const sh = ss.getSheetByName(JOURNAL);
  if (!sh || !names.length) return 0;
  let k = 0;
  readJournal_(ss).forEach(o => {
    if (o.d.indexOf(DEBT_TAG) !== 0) return;
    const rest = o.d.slice(DEBT_TAG.length);
    const was = names.filter(x => rest === x || rest.indexOf(x + ':') === 0 || rest.indexOf(x + ' · ') === 0).sort((a, b) => b.length - a.length)[0];
    if (!was) return;
    const tail = rest.slice(was.length), ym = o.key ? o.key.slice(5, 7) + '.' + o.key.slice(0, 4) : '';
    sh.getRange(o.row, 4).setValue(REG_TAG + (renamed[was] || was) + (tail.indexOf(':') === 0 || !ym ? tail : ': ' + ym + tail));
    k++;
  });
  if (k) { try { shadowKeep_(ss); } catch (e) { /* копія для захисту оновиться за розкладом */ } }
  return k;
}

/** Старий аркуш «Борги» → «🗄 Борги (архів)», схований, з поясненням у A1. → нова назва або '' */
function debtsArchive_(ss) {
  const sh = ss.getSheetByName(DEBTS_SHEET);
  if (!sh) return '';
  let name = DEBTS_ARCHIVE;
  for (let k = 2; ss.getSheetByName(name); k++) name = DEBTS_ARCHIVE + ' ' + k;
  sh.setName(name);
  try { sh.getRange(1, 1).setValue('🗄 Архів: рядки перенесено на «' + REG_SHEET + '» (колонка K «Вид» і далі). Аркуш більше не рахується, його можна видалити.'); } catch (e) { /* ignore */ }
  try { if (ss.getSheets().length > 1) sh.hideSheet(); } catch (e) { /* аркуш активний */ }
  return name;
}

/**
 * Версія 30: «Регулярні» з колонками боргу й лімітами; рядки «Боргів» переносяться сюди, аркуш «Борги» стає архівом;
 * «Головне», шапка журналу й «Регулярних» рахують звідси. Ваші рядки «Регулярних» не змінюються (крім прикладів шаблону).
 */
function regUnify30_(ss) {
  const out = [];
  let sh = ss.getSheetByName(REG_SHEET);
  if (!sh) { sh = buildRegular_(ss); out.push('«' + REG_SHEET + '» створено'); }
  else if (!regIsX_(sh)) {
    if (regOldHelpers_(sh)) regOldClear_(sh);
    regColumns_(ss, sh);
    out.push('«' + REG_SHEET + '»: колонки K…U (вид, сума всього, комісія, назва в банку, ліміт, закрито; сплачено, лишилось, платежів, графік, прогрес) і ліміти W…AC');
  } else regLimitsBuild_(sh);
  let archived = '';
  const old = ss.getSheetByName(DEBTS_SHEET);
  if (old) {
    const m = debtsMigrate_(old, ss);
    out.push('з «' + DEBTS_SHEET + '» перенесено ' + m.moved.length + (m.skipped ? ' (уже були: ' + m.skipped + ')' : '') +
      (Object.keys(m.renamed).length ? '; назви зайняті, тому: ' + Object.keys(m.renamed).map(k => '«' + k + '» → «' + m.renamed[k] + '»').join(', ') : '') +
      (m.freed ? '; місце звільнили прикладами шаблону: ' + m.freed : '') + (m.lims ? '; ліміти Mono: ' + m.lims : '') + (m.notes ? '; коментарів журналу «' + DEBT_TAG.trim() + '» → «' + REG_TAG.trim() + '»: ' + m.notes : ''));
    if (m.left.length) out.push('⚠️ не вмістились: ' + m.left.join(', ') + '. Звільніть рядки на «' + REG_SHEET + '» і «🛠 Оновлення таблиці → ⬆️ Оновити зараз»; «' + DEBTS_SHEET + '» поки лишається');
  }
  const ex = regExamples30_(ss);                                    // після перенесення: приклади з тими самими назвами вже поступились
  if (ex.kinds || ex.added) out.push('приклади: вид у ' + ex.kinds + ', нових ' + ex.added + ' (частинами, бюджет, комісія за ліміт)');
  regHeader_(ss);
  mainDebtsFix_(ss);
  if (headerIsNew_(ss)) headerParts_(ss);
  if (old && !debtsLeft_(ss)) archived = debtsArchive_(ss);
  if (ss.getSheetByName(JOURNAL)) regPlansSync_(ss);
  if (archived) out.push('аркуш «' + DEBTS_SHEET + '» тепер «' + archived + '» (схований; дані там лишились, його можна видалити)');
  return ['Оновлено: ' + (out.join('; ') || 'нічого') + '.', 'Усе в одній вкладці «' + REG_SHEET + '»: колонка K «Вид» (частинами з комісією 0, розстрочка з вашою комісією, ' +
    'кредит, позика, бюджет на місяць), праворуч ліміти боргів, у шапці бюджети цього тижня й ліміти.'];
}

/** На старому аркуші ще є рядки, яких немає на «Регулярних» (не вмістились)? */
function debtsLeft_(ss) {
  const old = ss.getSheetByName(DEBTS_SHEET), sh = ss.getSheetByName(REG_SHEET);
  if (!old || !sh) return false;
  const nr = Math.min(old.getMaxRows(), DEBT_OLD.last) - DEBT_OLD.first + 1;
  if (nr < 1) return false;
  const have = new Set(sh.getRange(REG_FIRST, 1, REG_LAST - REG_FIRST + 1, 11).getValues().filter(r => REG_DEBT_KINDS.indexOf(regKind_(r[10])) >= 0).map(r => String(r[0]).trim()));
  const names = old.getRange(DEBT_OLD.first, 1, nr, 1).getValues().map(r => String(r[0]).trim()).filter(Boolean);
  return names.some(x => !have.has(x) && !have.has(x + ' (борг)') && !Array.from(have).some(h => h.indexOf(x + ' (борг') === 0));
}
