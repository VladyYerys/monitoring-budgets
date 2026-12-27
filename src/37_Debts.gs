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
 * Новий рядок з банку: перший платіж «Платіж МАГАЗИН» (частинами, з «monomarket» чи без) чи перше «Погашення …» без рядка (розстрочка):
 *   назва й «Назва в банку» = магазин (така назва вже є, інша покупка: «магазин (2)»), сума = платіж, день і «З» = дата, «Сума всього» порожня
 *   (впишіть, тоді плани до кінця). Платіж шукає свій рядок і за сумою (версія 0.5.21).
 *   Вільного рядка немає (версія 0.5.25, B-35): місце звільняє нечіпаний приклад шаблону; немає й прикладів: покупка чекає (властивість parts_wait),
 *   про неї щоранку каже Telegram, і рядок додається сам, щойно з'явиться місце. Перший платіж повернуто: рядок прибирається.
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
 * Версія 0.5.25: ваш «☑» на місяці важливіший за приблизну суму: з фактом він сходиться на ±10 %, а більший переказ рівно на суму цього й ще одного
 * плану ділиться між ними (решту бере другий; B-43); прострочений план закриває й пізніший платіж на ту саму суму, до DEBT_LATE днів (B-48).
 */
function regDebtWanted_(rule, rows, facts, claimed, today, horizon, want, paid, st) {
  if (rule.cash) return regCashWanted_(rule, rows, facts, claimed, today, horizon, want, paid, st);   // версія 0.5.27 (B-61): «Кредит готівкою на N днів»
  const name = rule.name, fee = rule.fee, pay = round2_(rule.amt + fee), amtOf = o => Number(o.o) || Number(o.b) || 0;
  const keyOf = ym => REG_TAG + name + ': ' + ym.slice(5) + '.' + ym.slice(0, 4), next = ym => addDays_(lastDayOf_(ym), 1).slice(0, 7);
  const months = {}, tagRows = {}, own = {}, done = st.done = [], bk = rule.bankLeft || null, linked = !!rule.bank && [RK.parts, RK.inst, RK.credit].indexOf(rule.kind) >= 0;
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
      const mark = donePlan_(rows, key), own = mark ? Number(mark.b) || pay : plan ? Number(plan.b) || pay : pay;   // ваш «☑»: його сума
      const late = o => !!plan && o.key > plan.key && dayDiff_(o.key, plan.key) <= DEBT_LATE;
      const free = o => !claimed[o.row] && (!o.only || o.only === name) && (o.c === rule.cat || o.only === name) && !regTaggedOther_(o.d, name);
      const off = o => Math.min(Math.abs(amtOf(o) - own), mark ? Infinity : Math.abs(amtOf(o) - pay)), exact = o => off(o) <= Math.max(1, own * PLAN_EXACT);
      let hit = facts.find(o => free(o) && (near(o.key) || late(o)) && exact(o)), took = null;
      if (!hit) {                                                                // один переказ на два плани: своє сюди, решта другому (B-43)
        let pair = null;
        hit = facts.find(o => free(o) && near(o.key) && amtOf(o) > own + 1 && !!(pair = pairPlan_(rows, name, key, amtOf(o) - own, o)));
        if (hit) {
          const rest = round2_(amtOf(hit) - own);
          took = round2_(own); facts.push(Object.assign({}, hit, { row: hit.row + '#решта', b: rest, o: rest, bank: null, only: planRuleOf_(pair.d) }));
        }
      }
      // версія 0.5.27 (B-66): борг банку з «Назвою в банку»: операція з банку без назви рядка закриває місяць лише тією самою сумою (вище), не «±25 %»
      const loose = o => !(linked && o.bank && o.bank[0]);
      if (!hit) hit = facts.find(o => free(o) && ((near(o.key) && ((loose(o) && off(o) <= own * (mark ? PLAN_TOL : REG_TOL) + 0.005) || (o.d && o.d.indexOf(name) >= 0))) ||
        ((early(o.key) || late(o)) && named(o))));
      if (hit) {
        const a = took === null ? amtOf(hit) : took;
        claimed[hit.row] = true; sum += a; n++; after(took === null ? hit : Object.assign({}, hit, { b: took, o: took })); months[ym] = true; paid.push(key); st.paidYm = ym;
        done.push({ key: key, plan: null, fact: round2_(a), date: hit.key });
        continue;
      }
    }
    const man = donePlan_(rows, key);                                          // версія 0.5.17: ви самі поставили «☑ план виконано»: сплачено його сумою
    if (man) { sum += Number(man.b) || 0; n++; months[ym] = true; paid.push(key); st.paidYm = ym; if (doneParse_(man.d)) (st.hand = st.hand || []).push(key); continue; }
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
  // версія 0.5.25: копійки від округлення (1 000 ₴ на 3 платежі по 333,33) ідуть в останній платіж, а не ще одним місяцем на 0,01 ₴
  const tail = Math.min(1, round2_(rule.amt * 0.02)), bodyOf = r => (r <= rule.amt + tail + 1e-9 ? r : rule.amt);
  if (rem !== null && rem <= tail && st.nPaid > 0) rem = 0;
  st.left = rem;
  if (rem === 0) { st.count = 0; return; }
  future.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)).forEach(f => {
    if (rem !== null && rem <= 0.005) return;
    const body = rem === null ? rule.amt : bodyOf(rem), amount = f.b ? round2_(f.b) : round2_(body + fee);
    want.push({ key: f.key, date: f.date, amount: amount, cat: rule.cat, who: rule.who, rule: rule.i, wait: rule.kind === RK.lent });   // «мені винні»: чекаємо, а не є (0.9.0)
    if (!st.next || f.date < st.next) { st.next = f.date; st.nextAmt = amount; }
    if (rem !== null) rem = round2_(rem - body);
    cnt++; st.last = f.date; st.lastAmt = amount;
  });
  if (rem !== null && rem > 0.005) {                                 // далі за horizon: лише графік (планів у журналі ще немає); сплачені наперед місяці пропускаємо
    for (let ym = next(hz), k = 0; k < 600 && rem > 0.005; k++, ym = next(ym)) {
      if (rule.to && ym > rule.to.slice(0, 7)) break;
      const date = regDate_(rule, ym, today);
      if (!date || months[ym]) continue;
      const body = bodyOf(rem);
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

/**
 * Версія 0.5.27 (B-61): «Кредит готівкою на N днів» (rule.cash = N): тіло повертають коли завгодно, відсотки банк списує кожні N днів. «З» (F): день позики.
 * Сплачено: факти з тегом рядка від дня позики (відсотки сюди не йдуть: вони «Комісії й відсотки банку»), ваш «☑» на плані: його сума без відсотків.
 * Лишилось = «Сума всього» − сплачено (чи звірка з банком мінус платежі після неї). План один: залишок і відсотки за період (M, зменшені пропорційно
 * залишку) у день строку: день позики чи останнього списання відсотків + N днів; строк минув, а списання ще не імпортовано: найближчий наступний.
 * Залишку немає чи рядок закрито: планів немає. Решта планів цього рядка (минулий строк, інший місяць) прибирається.
 */
function regCashWanted_(rule, rows, facts, claimed, today, horizon, want, paid, st) {
  const name = rule.name, days = rule.cash, from = rule.from || '', bk = rule.bankLeft || null, amtOf = o => Number(o.o) || Number(o.b) || 0;
  let sum = 0, n = 0, aft = 0, aftN = 0;
  const mine = o => regDebtMine_(o.d, name) && (!from || !o.key || o.key >= from || (bk && regBankAfter_(o, bk)));
  const take = o => { const a = amtOf(o); claimed[o.row] = true; sum += a; n += a < 0 ? -1 : 1; if (bk && regBankAfter_(o, bk)) { aft += a; aftN += a < 0 ? -1 : 1; } };
  facts.forEach(o => { if (!claimed[o.row] && mine(o)) take(o); });
  rows.forEach(o => { if (!claimed[o.row] && !o.blank && o.key && Number(o.b) < 0 && !isPlan_(o.e) && !isDone_(o.e) && (o.e !== '' || o.key <= today) && mine(o)) take(o); });
  rows.forEach(o => {                                                      // ваш «☑ план виконано» на плані цієї позики: тіло сплачено (без відсотків)
    if (isDone_(o.e) && o.key && mine(o) && (!doneParse_(o.d) || String(o.d).indexOf(' · ' + HAND_MARK) > 0) && !(bk && regBankAfter_(o, bk))) { sum += Math.max(0, (Number(o.b) || 0) - rule.fee); n++; }
  });
  st.done = []; st.paid = round2_(sum); st.nPaid = n; st.bodyPaid = Math.max(0, round2_(sum)); st.paidNow = false;
  const keys = rows.filter(o => isPlan_(o.e) && o.key && regDebtMine_(o.d, name)).map(o => String(o.d).split(' · ')[0]);
  const drop = keep => keys.forEach(k => { if (k !== keep && paid.indexOf(k) < 0) paid.push(k); });
  if (rule.closed) { st.left = 0; st.count = 0; drop(''); return; }
  let rem = rule.total > 0 ? Math.max(0, round2_(rule.total - st.bodyPaid)) : null;
  if (bk) {
    st.bank = { v: bk.v, at: bk.at, day: bk.day, was: bk.was === undefined ? null : bk.was, calc: rem, n: aftN, body: round2_(aft) };
    rem = Math.max(0, round2_(bk.v - aft));
    if (rule.total > 0) { st.bodyPaid = Math.max(0, round2_(rule.total - rem)); st.paid = st.bodyPaid; }
  }
  if (rem !== null && rem <= 1 && n > 0) rem = 0;                            // копійки
  st.left = rem;
  if (rem === 0) { st.count = 0; drop(''); return; }
  let due = addDays_(cashLastInt_(rows, rule, from) || from || today, days);
  for (let k = 0; k < 400 && due < today; k++) due = addDays_(due, days);
  const body = rem === null ? rule.amt : rem, fee = rule.total > 0 && rem !== null ? round2_(rule.fee * rem / rule.total) : rule.fee;
  const amount = round2_(body + fee), key = REG_TAG + name + ': ' + due.slice(5, 7) + '.' + due.slice(0, 4);
  st.next = due; st.nextAmt = amount; st.count = 1; st.last = due; st.lastAmt = amount; st.short = 0;
  if (due <= horizon) want.push({ key: key, date: due, amount: amount, cat: rule.cat, who: rule.who, rule: rule.i });
  drop(key);
}

/** Чиста функція: день останнього списання відсотків за цією позикою (опис банку «Списання процентів <назва>») від дня позики. → 'рррр-мм-дд' або '' */
function cashLastInt_(rows, rule, from) {
  const k = cashKey_(rule.bank || rule.name);
  let last = '';
  (rows || []).forEach(o => {
    if (!o.bank || !o.bank[0] || !o.key || (from && o.key < from) || o.key <= last || !(Number(o.bank[2]) < 0) || !/списання/i.test(String(o.bank[1]))) return;
    const ch = cashOf_(o.bank[1], -1);
    if (ch && ch.kind === 'interest' && cashKey_(ch.name) === k) last = o.key;
  });
  return last;
}

/** Чиста функція (версія 0.5.25, B-43): план key, якому ви самі поставили «☑ план виконано» (і якщо скрипт уже дописав до нього «✓ факт …»). → рядок або undefined */
function donePlan_(rows, key) {
  return rows.find(o => isDone_(o.e) && !!o.key && planOf_(o.d, key) && (!doneParse_(o.d) || String(o.d).indexOf(' · ' + HAND_MARK) > 0));
}

/**
 * Чиста функція (версія 0.5.25, B-43): ще один план «Регулярних» поруч (±5 днів від дня переказу f чи дати плану key) рівно на rest (±1 ₴): переказ міг
 * закрити обидва. Ваш «☑» будь-якої категорії або несплачений план тієї ж категорії, що в переказу; не цього рядка name. → рядок або undefined
 */
function pairPlan_(rows, name, key, rest, f) {
  const me = rows.find(o => (isPlan_(o.e) || isDone_(o.e)) && o.key && planOf_(o.d, key)), day = me ? me.key : f.key;
  const hand = o => isDone_(o.e) && (!doneParse_(o.d) || String(o.d).indexOf(' · ' + HAND_MARK) > 0);
  return rows.find(o => o.key && (hand(o) || (isPlan_(o.e) && o.c === f.c)) && String(o.d).indexOf(REG_TAG) === 0 && !regDebtMine_(o.d, name) &&
    Math.abs(Number(o.b) - rest) <= 1 && (Math.abs(dayDiff_(o.key, f.key)) <= PLAN_DAYS || Math.abs(dayDiff_(o.key, day)) <= PLAN_DAYS));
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
  const monthN = Number(lastDayOf_(today.slice(0, 7)).slice(8)), s = budSpent_(rule, rows, today), spent = s.spent, wk = s.wk;
  const b = rule.amt, nw = budNorm_(b, today), wNorm = b * 7 / monthN;
  return '💰 бюджет: ' + (spent > b + 0.005 ? '⛔ понад на ' + money0_(spent - b) : 'лишилось ' + money0_(b - spent)) + ' з ' + money0_(b) +
    ' (витрачено ' + money0_(spent) + (spent > nw.norm * 1.1 ? ', ▲ швидше норми (до ' + dd_(nw.to) + ': ' + money0_(nw.norm) + ')' : '') + ') · тиждень ' + money0_(wk) +
    ' з ' + money0_(wNorm);
}

/** Чиста функція: скільки вже витрачено з бюджету цього місяця й цього тижня (факти й чернетки з банку). → { spent, wk } */
function budSpent_(rule, rows, today) {
  const ym = today.slice(0, 7), mon = regMonday_(today);
  let spent = 0, wk = 0;
  (rows || []).forEach(o => {
    if (o.c !== rule.cat || !o.key || o.key > today || o.kind === K_FOP || (rule.who && o.g !== rule.who)) return;
    const v = o.e === STATUS_DRAFT ? Math.max(0, -Number((o.bank || [])[2]) || Number(o.b) || 0) : Number(o.m) === 0 && !isPlan_(o.e) ? Number(o.o) || Number(o.b) || 0 : 0;
    if (!v) return;
    if (o.key.slice(0, 7) === ym) spent += v;
    if (o.key >= mon) wk += v;
  });
  return { spent: spent, wk: wk };
}

/**
 * Бюджети з «Регулярних» у «Довідник», F (і G «чий бюджет», якщо вказано «Хто»). Кілька рядків однієї категорії: сума.
 * Рядок прибрали чи «ні»: F очищується, якщо там досі наша сума (властивість reg_bud). → скільки клітинок записано
 */
function regBudgetsSync_(ss, rules, today) {
  const d = ss.getSheetByName(DICT_SHEET), dp = PropertiesService.getDocumentProperties();
  if (!d) return 0;
  const was = jsonProp_(dp, 'reg_bud') || {}, now = {};
  rules.filter(r => r.budget && r.on && (!r.to || r.to >= today) && (!r.from || r.from.slice(0, 7) <= today.slice(0, 7))).forEach(r => {   // бюджет, що почнеться пізніше (свята), ще не діє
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
      want.had = old ? old.had || 0 : Number(r[5]) > 0 && Number(r[5]) !== want.plan ? Number(r[5]) : 0;       // ваше число з «Довідника»: повернеться, коли бюджет закінчиться
      if (Number(r[5]) !== want.plan || r[5] === '') { d.getRange(D_FIRST + i, 6).setValue(want.plan); k++; }
      if (want.who ? g !== want.who : old && old.who && g === old.who) { d.getRange(D_FIRST + i, 7).setValue(want.who || ''); k++; }
    } else if (Number(r[5]) === Number(old.plan)) {
      d.getRange(D_FIRST + i, 6).setValue(old.had || ''); k++;
      if (old.who && g === old.who) d.getRange(D_FIRST + i, 7).setValue('');
    }
  });
  dp.setProperty('reg_bud', JSON.stringify(now));
  return k;
}

/* ---------- усе разом: для Telegram, «Головного», радника ---------- */

/** Правила й розрахунок на сьогодні (як regPlansSync_, без запису). → { rules, w, today, horizon, loans: [рядки «Розстрочка на картку» ще без платежу] } */
function regCalc_(ss, rows, today) {
  today = today || todayKey_(ss);
  rows = rows || (ss.getSheetByName(JOURNAL) ? readJournal_(ss) : []);
  const every = ss.getSheetByName(REG_SHEET) ? regListAll_(ss) : [], rules = every.filter(regReady_), horizon = lastDayOf_(addDays_(lastDayOf_(today.slice(0, 7)), 1).slice(0, 7));
  return { rules: rules, w: regWanted_(rules, rows, today, horizon), today: today, horizon: horizon, loans: every.filter(r => regLoanBlank_(r) && r.on && !r.closed) };
}

/** Борги (увімкнені рядки з видом боргу): [{ row, name, kind, dir, total, monthly, fee, day, from, who, cat, bank, lim, closed, paid, left, count, last, next }]. */
function regDebts_(ss, calc) {
  calc = calc || regCalc_(ss);
  return calc.rules.filter(r => r.debt && r.on).map(r => {
    const s = calc.w.state[r.i] || {};
    return { row: REG_FIRST + r.i, name: r.name, kind: r.kind, dir: r.kind === RK.lent ? DEBT_LENT : DEBT_OWE, total: r.total, monthly: r.amt, fee: r.fee,
      day: r.day, from: r.from, who: r.who, cat: r.cat, bank: r.bank, lim: r.lim, closed: r.closed, paid: s.paid || 0,
      left: s.left === undefined ? null : s.left, count: s.count === undefined ? null : s.count, last: s.last || '', next: s.next || '' };
  }).concat((calc.loans || []).filter(r => r.total > 0).map(r => ({ row: REG_FIRST + r.i, name: r.name, kind: r.kind, dir: DEBT_OWE, total: r.total, monthly: 0, fee: 0,   // версія 0.5.27 (B-62)
    day: r.day, from: r.from, who: r.who, cat: r.cat || CAT_PARTS, bank: r.bank, lim: r.lim, closed: '', paid: 0, left: r.total, count: null, last: '', next: '' })));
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
    '&": «Доступно» (Y) давнє? Впишіть свіже. Або загальний ≈ "&' + T(Y + '+' + Z) + '&"? «так» у AC запише",IF(AND(' + xs + '="",' + ys + '<>""),"загальний ≈ "&' + T(Y + '+' + Z) + '&"? «так» у AC запише в X",' + gen + '))' : gen;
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
    'Y доступно зараз (поруч стає день, коли вписали); не сходиться: «так» у AC запише X = Y + зайнято. Рядок ' + (REG_LIM_FIRST + 2) + ' «' + REG_LIM_ALL + '»: усі залишки «я винен». ' +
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
  const ds = calc.rules.filter(r => r.debt && r.on).map(r => ({ r: r, left: Number((calc.w.state[r.i] || {}).left) || 0 }))
    .concat((calc.loans || []).filter(r => r.total > 0).map(r => ({ r: r, left: r.total })));   // версія 0.5.27 (B-62): позика ще без платежу теж займає ліміт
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

/**
 * Версія 1.0.1 (B-59): «Доступно в Mono» (Y5:Y6) вписуєте ви, і цифра старіє: поруч з числом видно день, коли її вписано («41 000 · 10.03»). Це лише формат: число лишається числом.
 * day: 'рррр-мм-дд'; '' : дня не знаємо («дата?»). Версія 1.1.0: день ще й у властивості lim_day: його показують «💳 Платежі».
 */
const REG_LIM_DAY = 'lim_day';
function regLimitDay_(sh, r, day) {
  const c = sh.getRange(r, colNum_(RL.avail)), v = c.getValue(), dp = PropertiesService.getDocumentProperties(), o = jsonProp_(dp, REG_LIM_DAY) || {};
  c.setNumberFormat(v === '' || v === null ? '#,##0' : '#,##0" · ' + (day ? dd_(day) : 'дата?') + '"');
  o[r] = day; dp.setProperty(REG_LIM_DAY, JSON.stringify(o));
}
/** Правка «Доступно в Mono» (mbsEdit). → true: була */
function regLimitDayEdit_(range) {
  const sh = range.getSheet(), c = colNum_(RL.avail), a = Math.max(range.getRow(), REG_LIM_FIRST), b = Math.min(range.getLastRow(), REG_LIM_FIRST + 1);
  if (sh.getName() !== REG_SHEET || range.getColumn() > c || range.getLastColumn() < c || a > b) return false;
  for (let r = a; r <= b; r++) regLimitDay_(sh, r, todayKey_(sh.getParent()));
  return true;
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
  const every = regListAll_(ss), rules = every.filter(regReady_);
  let st = {};
  try {
    const today = todayKey_(ss), horizon = lastDayOf_(addDays_(lastDayOf_(today.slice(0, 7)), 1).slice(0, 7));
    st = regWanted_(rules, rows || readJournal_(ss), today, horizon).state;
  } catch (e) { st = {}; }
  const isLoan = r => r.kind === RK.inst && (LOAN_RE.test(r.bank) || LOAN_RE.test(r.name));
  return rules.filter(r => r.debt).map(r => ({ row: REG_FIRST + r.i, name: r.name, kind: r.kind, dir: r.kind === RK.lent ? DEBT_LENT : DEBT_OWE,
    monthly: round2_(r.amt + r.fee), bank: r.bank, closed: r.closed || (r.on ? '' : 'вимкнено'), cat: r.cat, who: r.who,
    left: st[r.i] && typeof st[r.i].left === 'number' ? st[r.i].left : null, total: r.total, from: r.from,
    loan: isLoan(r), est: r.est ? LOAN_EST : '', cash: r.cash || 0, fee: r.fee }))               // версія 0.5.27: позика (B-62, B-65), «Кредит готівкою» (B-61)
    // версія 0.5.26 (B-46): «Розстрочка на картку» ще без платежу (C): погашення її вже знаходить
    .concat(every.filter(r => !regReady_(r) && regLoanBlank_(r)).map(r => ({ row: REG_FIRST + r.i, name: r.name, kind: r.kind, dir: DEBT_OWE, monthly: 0, bank: r.bank,
      closed: r.closed || (r.on ? '' : 'вимкнено'), cat: r.cat || CAT_PARTS, who: r.who, left: r.total > 0 ? r.total : null, total: r.total, from: r.from, loan: true })))
    .concat(partsWait_().filter(w => !every.some(r => r.name === w.name)).map(w => ({ row: null, wait: true, name: w.name, kind: w.kind, dir: DEBT_OWE, monthly: w.monthly,   // чекають місця
      bank: w.bank, closed: '', cat: w.cat || CAT_PARTS, who: w.who || '', left: w.loan || w.cash ? w.total : null, total: w.total || 0, from: w.from, loan: !!w.loan,
      est: w.est || '', cash: w.cash || 0, fee: w.fee || 0 })))
    .concat(every.filter(r => r.name && !(regReady_(r) && r.debt) && !regLoanBlank_(r))
      .map(r => ({ row: REG_FIRST + r.i, name: r.name, kind: r.kind, dir: '', closed: 'не борг', monthly: 0, left: null })));
}

/** onEdit «Регулярних» (версія 0.5.27, B-62): ви змінили платіж (C) чи «Суму всього» (L) рядка з приміткою «≈ …»: це вже ваші числа, примітка зникає. → скільки */
function loanEstEdit_(range) {
  const c0 = range.getColumn(), c1 = range.getLastColumn(), L = colNum_(RC.total);
  if (!((c0 <= 3 && c1 >= 3) || (c0 <= L && c1 >= L))) return 0;
  const r0 = Math.max(REG_FIRST, range.getRow()), r1 = Math.min(REG_LAST, range.getLastRow());
  if (r1 < r0) return 0;
  const sh = range.getSheet(), notes = sh.getRange(r0, 1, r1 - r0 + 1, 1).getNotes();
  let k = 0;
  notes.forEach((x, i) => { if (String(x[0] || '').indexOf(LOAN_EST) === 0) { sh.getRange(r0 + i, 1).setNote(''); k++; } });
  return k;
}

/** Чиста функція (версія 0.5.26, B-46): рядок «Розстрочка на картку», у якому ще немає платежу (C). r: рядок regListAll_ */
function regLoanBlank_(r) { return !!r.name && r.kind === RK.inst && !(r.amt > 0) && (LOAN_RE.test(r.bank) || LOAN_RE.test(r.name)); }
/**
 * Чиста функція (версія 0.5.27, B-62): колонки Q…U такого рядка, доки платежу немає: уся позика ще в боргу («Лишилось» = «Сума всього»), тож вона
 * одразу в підсумку боргів і в ліміті. r: рядок аркуша A…P. → [сплачено, лишилось, платежів, графік, прогрес] або null (це не така позика)
 */
function regLoanBlankCells_(r) {
  const total = Number(r[11]) || 0;
  if (!String(r[0]).trim() || regKind_(r[10]) !== RK.inst || Number(r[2]) > 0 || !(total > 0) || String(r[8]).trim() === 'ні' || (r[15] !== '' && r[15] !== null && r[15] !== undefined) ||
    !(LOAN_RE.test(String(r[13] || '')) || LOAN_RE.test(String(r[0])))) return null;
  return [0, total, '', '⚠️ впишіть платіж (C): без нього в прогнозі цього боргу немає', ''];
}

/* ---------- місце для нових покупок (версія 0.5.25, B-35) ---------- */

const PARTS_WAIT_PROP = 'parts_wait';
/** Нові покупки частинами, яким не вистачило рядка на «Регулярних»: [{ name, bank, monthly, day, from, kind, cat, who }]. */
function partsWait_() { const x = jsonProp_(PropertiesService.getDocumentProperties(), PARTS_WAIT_PROP); return Array.isArray(x) ? x : []; }
function partsWaitSet_(list) {
  const dp = PropertiesService.getDocumentProperties();
  if (list.length) dp.setProperty(PARTS_WAIT_PROP, JSON.stringify(list.slice(0, 60))); else if (dp.getProperty(PARTS_WAIT_PROP)) dp.deleteProperty(PARTS_WAIT_PROP);
}

/**
 * Чиста функція: куди можна поставити новий рядок: порожні рядки, далі нечіпані приклади шаблону (з «ні», знизу; спершу ті, де й сума ще з прикладу).
 * v: рядки A…P, notes: примітки A. → [{ i, ex: назва прикладу, що поступиться, або '' }]
 */
function regRoom_(v, notes) {
  const free = [], same = [], other = [];
  v.forEach((r, i) => {
    if (!r.some(x => x !== '' && x !== null)) { free.push({ i: i, ex: '' }); return; }
    if (regRank_(r, notes[i]) !== 2) return;
    const name = String(r[0]).trim(), d = REG_EXAMPLES.find(x => x[0] === name);
    (d && Number(r[2]) === d[2] ? same : other).unshift({ i: i, ex: name });
  });
  return free.concat(same, other);
}

/** Рядки «Регулярних» A…P, примітки A і вільне місце. → { v, notes, room } */
function regRoomRead_(sh) {
  const n = REG_LAST - REG_FIRST + 1, v = sh.getRange(REG_FIRST, 1, n, REG_IN_N).getValues(), notes = sh.getRange(REG_FIRST, 1, n, 1).getNotes().map(x => x[0]);
  return { v: v, notes: notes, room: regRoom_(v, notes) };
}
function regRoomN_(ss) { const sh = ss.getSheetByName(REG_SHEET); return sh && regIsX_(sh) ? regRoomRead_(sh).room.length : 0; }

/**
 * Версія 0.5.29 (B-70): на «Регулярних» лишилось менше REG_ARCH_ROOM вільних рядків (порожні й приклади з «ні»): борги, закриті понад REG_ARCH_DAYS днів тому
 * (колонка «Закрито» з датою) і без платежів з того часу, переїжджають на аркуш «🗄 Закриті борги»: значеннями, з датою перенесення; їхні рядки звільняються
 * для нових покупок. Плани, факти й «☑ план виконано» в журналі не чіпаємо. Місця досить: нічого. → [назви]
 * Не плутати з «🗄 Борги (архів)» (DEBTS_ARCHIVE): то старий аркуш «Борги» до версії 30, в іншому вигляді; його не чіпаємо.
 * Назва перенесеного боргу лишається зайнятою (REG_ARCH_NAMES): у журналі є його платежі з цією назвою в коментарі, тож нова покупка в тому ж магазині
 * стає «МАГАЗИН (2)», як і тоді, коли закритий рядок ще був на аркуші.
 * Версія 1.1.0: так само й решта «Архіву» вкладки «💳 Платежі»: борг, за яким сплачено все чи який вимкнено («ні»), теж через REG_ARCH_DAYS днів; звичайний платіж, бюджет чи дохід
 * з «ні» або з минулим «До» одразу, щойно в журналі немає його планів: пізній платіж за ним рядка не шукає. Звідти їх можна повернути (plBackOld_).
 */
const REG_ARCH_SHEET = '🗄 Закриті борги', REG_ARCH_DAYS = 30, REG_ARCH_ROOM = 3, REG_ARCH_HEAD = 3, REG_ARCH_PROP = 'reg_arch_note';
const REG_ARCH_NOTE = '🗄 Закриті рядки, перенесені з «' + REG_SHEET + '», коли там бракувало місця. Їх видно в «Архіві» на «' + PAY_SHEET + '», звідти можна й повернути. Платежі лишились у журналі.';
const REG_ARCH_NAMES = 'reg_arch_names', REG_ARCH_NAMES_MAX = 150;      // назви перенесених боргів: нова покупка в тому ж магазині такої самої назви не отримає
function regArchive_(ss, today) {
  const sh = ss.getSheetByName(REG_SHEET);
  if (!sh || !regIsX_(sh)) return [];
  const rr = regRoomRead_(sh);
  if (rr.room.length >= REG_ARCH_ROOM) return [];
  const tz = ss.getSpreadsheetTimeZone(), now = today || todayKey_(ss), edge = addDays_(now, -REG_ARCH_DAYS), w = REG_N, names = [];
  const all = sh.getRange(REG_FIRST, 1, REG_LAST - REG_FIRST + 1, w).getValues(), closed = colNum_(RC.closed) - 1, kindCol = colNum_(RC.kind) - 1, left = colNum_(RC.left) - 1;
  const cand = [], off = jsonProp_(PropertiesService.getDocumentProperties(), PL_OFF_PROP) || {}, day = v => { const k = dateKey_(v, tz); return /^\d{4}-\d\d-\d\d$/.test(k) ? k : ''; };
  all.forEach((r, i) => {
    const name = String(r[0]).trim(), k = day(r[closed]), debt = REG_DEBT_KINDS.indexOf(regKind_(r[kindCol])) >= 0, no = String(r[8]).trim() === MOD_NO;
    if (!name || name === GRACE_RULE || regRank_(r.slice(0, REG_IN_N), rr.notes[i]) === 2) return;
    // «понад»: рівно REG_ARCH_DAYS днів ще зарано; день вимкнення знає вкладка «💳 Платежі» ('' : вимкнено ще до неї, тоді вирішують платежі, нижче)
    const old = !debt ? no || (!!day(r[6]) && day(r[6]) < now) : k ? k < edge : no ? name in off && !(off[name] >= edge) : r[left] === 0;
    if (old) cand.push({ i: i, name: name, closed: k, v: r, debt: debt });
  });
  if (!cand.length) return [];
  // платіж чи повернення з тегом цього боргу після закриття (і за останні REG_ARCH_DAYS днів): ще не архів
  const rows = ss.getSheetByName(JOURNAL) ? readJournal_(ss) : [];
  const live = c => rows.some(o => !o.blank && o.key && (isPlan_(o.e) || (c.debt && o.key >= edge)) && regDebtMine_(o.d, c.name));
  const move = cand.filter(c => !live(c));
  if (!move.length) return [];
  let a = ss.getSheetByName(REG_ARCH_SHEET);
  if (!a) {
    a = ss.insertSheet(REG_ARCH_SHEET, ss.getSheets().length);
    a.getRange(1, 1).setValue(REG_ARCH_NOTE);
    a.getRange(REG_ARCH_HEAD, 1, 1, w + 1).setValues([['Перенесено'].concat(REG_COLS, REG_X_COLS)]).setFontWeight('bold');
    a.setFrozenRows(REG_ARCH_HEAD);
  }
  const at = Math.max(a.getLastRow() + 1, REG_ARCH_HEAD + 1), stamp = Utilities.parseDate(today || todayKey_(ss), tz, 'yyyy-MM-dd');
  ensureSize_(a, at + move.length, w + 1).getRange(at, 1, move.length, w + 1).setValues(move.map(c => [stamp].concat(c.v)));
  const dp = PropertiesService.getDocumentProperties(), bank = regBankAll_(dp), loans = jsonProp_(dp, LOAN_IDS_PROP) || {};
  let bankCh = false, loanCh = false;
  move.forEach(c => {
    regRowClear_(sh, c.i); names.push(c.name);
    if (bank[c.name]) { delete bank[c.name]; bankCh = true; }
    if (loans[c.name] !== undefined) { delete loans[c.name]; loanCh = true; }
  });
  if (bankCh) dp.setProperty(REG_BANK_KEY, JSON.stringify(bank));
  if (loanCh) dp.setProperty(LOAN_IDS_PROP, JSON.stringify(loans));
  dp.setProperty(REG_ARCH_PROP, JSON.stringify((jsonProp_(dp, REG_ARCH_PROP) || []).concat(names).slice(-30)));   // для ранкового повідомлення (один раз)
  const kept = regArchNames_().filter(x => names.indexOf(x) < 0).concat(names);
  dp.setProperty(REG_ARCH_NAMES, JSON.stringify(kept.slice(-REG_ARCH_NAMES_MAX)));
  return names;
}

/** Назви боргів, перенесених в архів (найновіші REG_ARCH_NAMES_MAX): для назви нового рядка (partsName_). → [назва] */
function regArchNames_() {
  try { const v = jsonProp_(PropertiesService.getDocumentProperties(), REG_ARCH_NAMES); return Array.isArray(v) ? v.map(String) : []; } catch (e) { return []; }
}

/** Ранкове повідомлення: що переїхало в архів (один раз). */
function regArchiveMorning_(m) {
  const names = jsonProp_(m.dp, REG_ARCH_PROP) || [];
  if (!names.length) return;
  m.alerts.push('🗄 Звільнив місце для нових платежів: давно закрите тепер лише в «Архіві» на «' + PAY_SHEET + '»: <b>' +
    esc_(names.slice(0, 8).join(', ')) + (names.length > 8 ? ' і ще ' + (names.length - 8) : '') + '</b>. Платежі в журналі на місці.');
  if (!m.opts.test) m.dp.deleteProperty(REG_ARCH_PROP);
}

/** Очистити рядок i «Регулярних» (A…V і примітка A). */
function regRowClear_(sh, i) {
  sh.getRange(REG_FIRST + i, 1, 1, regWidth_(sh)).clearContent();
  sh.getRange(REG_FIRST + i, 1).setNote('');
}

/** Те, що треба пам'ятати про покупку чи позику, якій не вистачило рядка (partsWait_). */
function partsWaitOf_(d) {
  return { name: d.name, bank: d.bank, monthly: d.monthly, day: d.day, from: d.from, kind: d.kind, cat: d.cat, who: d.who, loan: !!d.loan, total: d.total || 0,
    cash: d.cash || 0, fee: d.fee || 0, lim: d.lim || '', est: d.est || '' };
}

/** Нові рядки боргу на вільні місця (чи замість прикладів). debts: [{ name, bank, monthly, day, from, kind, cat, who, loan?, total?, cash?, fee?, lim?, est? }]. → { added: [назви], swapped: [приклади], left: [не вмістились] } */
function regDebtRowsAdd_(ss, sh, debts) {
  const out = { added: [], swapped: [], left: [] };
  if (!debts.length) return out;
  const tz = ss.getSpreadsheetTimeZone(), rd = regRoomRead_(sh), names = rd.v.map(r => String(r[0]).trim());
  const need = debts.filter(d => names.indexOf(d.name) < 0).length, room = rd.room.slice(0, need).sort((a, b) => a.i - b.i);   // згори вниз, у порядку покупок
  debts.forEach(d => {
    if (names.indexOf(d.name) >= 0) return;
    const at = room.shift();
    if (!at) { out.left.push(d); return; }
    if (at.ex) { regRowClear_(sh, at.i); out.swapped.push(at.ex); }
    sh.getRange(REG_FIRST + at.i, 1, 1, REG_IN_N).setValues([[d.name, d.cat || CAT_PARTS, d.monthly || '', d.day || Number(d.from.slice(8, 10)), REG_PER[0],
      Utilities.parseDate(d.from, tz, 'yyyy-MM-dd'), '', d.who || '', MOD_YES, '', d.kind, (d.loan || d.cash) && d.total > 0 ? d.total : '',
      d.kind === RK.parts ? 0 : d.fee > 0 ? d.fee : '', d.bank || '', d.lim || '', '']]);
    if (d.est) sh.getRange(REG_FIRST + at.i, 1).setNote(d.est);            // версія 0.5.27 (B-62): платіж і сума за минулими позиками: «звірте»
    names[at.i] = d.name; out.added.push(d.name);
  });
  return out;
}

/** Покупки, що чекали місця: на «Регулярні», щойно є куди (з синхронізації планів). → [назви] */
function regWaitSync_(ss, sh) {
  const wait = partsWait_();
  if (!wait.length || !regIsX_(sh)) return [];
  const r = regDebtRowsAdd_(ss, sh, wait);
  partsWaitSet_(r.left);
  if (r.added.length) try { bankLogAdd_(ss, wait.filter(d => r.added.indexOf(d.name) >= 0).map(d => ['', d.from, d.monthly, d.bank || d.name, '', '', '', '',
    '💳 на «' + REG_SHEET + '» з\'явилось місце: додано рядок «' + d.name + '»', '', ''])); } catch (e) { /* журнал «Банк»: не критично */ }
  return r.added;
}

/**
 * Після імпорту з банку: нові рядки (перший платіж частинами чи погашення без рядка), «Закрито» з «Повне погашення», скасовані покупки (версія
 * 0.5.25: повернуто перший платіж; рядок без «Суми всього» прибирається, з нею лишається вам). Немає місця: покупка чекає (partsWait_).
 * Версія 0.5.26 (B-46): fillDebts: платіж (C) позики, якого ще не було, з першого погашення.
 * → { added, closed, dropped, kept, lost: [назви без місця], swapped: [приклади, що поступились], unsure: [назви, де день узято з дати оплати], filled, full }
 */
function regFromBank_(ss, plan) {
  const sh = ss.getSheetByName(REG_SHEET), out = { added: [], closed: [], dropped: [], kept: [], lost: [], swapped: [], unsure: [], filled: [], fees: [], full: false }, drops = plan.dropDebts || [], fills = plan.fillDebts || [],
    tops = plan.topDebts || [];
  out.kept = (plan.keptDebts || []).slice();
  if (!sh || !regIsX_(sh) || (!plan.newDebts.length && !plan.closeDebts.length && !drops.length && !fills.length && !tops.length)) return out;
  const tz = ss.getSpreadsheetTimeZone(), n = REG_LAST - REG_FIRST + 1;
  let wait = partsWait_();
  const waits = x => wait.some(w => w.name === x.name), gone = drops.filter(waits), paid = plan.closeDebts.filter(waits);   // чекала місця, а вже скасована чи погашена
  if (gone.length || paid.length) {
    wait = wait.filter(w => !gone.concat(paid).some(x => x.name === w.name)); partsWaitSet_(wait);
    out.dropped = gone.map(x => x.name); out.closed = paid.map(x => x.name);
  }
  const v = sh.getRange(REG_FIRST, 1, n, REG_IN_N).getValues(), names = v.map(r => String(r[0]).trim());
  drops.forEach(d => {
    const i = names.indexOf(d.name);
    if (i < 0 || REG_DEBT_KINDS.indexOf(regKind_(v[i][10])) < 0) return;
    if (String(v[i][11] === null ? '' : v[i][11]).trim() !== '') { out.kept.push(d.name); return; }
    regRowClear_(sh, i); names[i] = ''; out.dropped.push(d.name);
  });
  const fresh = plan.newDebts.filter(d => names.indexOf(d.name) < 0), r = regDebtRowsAdd_(ss, sh, fresh);
  out.added = r.added; out.swapped = r.swapped; out.lost = r.left.map(d => d.name); out.full = r.left.length > 0;
  out.unsure = fresh.filter(d => r.added.indexOf(d.name) >= 0 && !d.sure).map(d => d.name);   // рядок з погашення, не з першого платежу: день узято з дати оплати
  if (r.left.length) partsWaitSet_(wait.concat(r.left.filter(d => !wait.some(w => w.name === d.name)).map(partsWaitOf_)));
  const now = fresh.length || drops.length ? sh.getRange(REG_FIRST, 1, n, 1).getValues().map(x => String(x[0]).trim()) : names;
  let topped = 0;
  tops.filter(t => t.reopen).forEach(t => {                               // версія 0.5.27 (B-61): нова позика готівкою в рядку повернутої: нова сума, «З», відсотки; «Закрито» стираємо
    const i = now.indexOf(t.name);
    if (i < 0) return;
    sh.getRange(REG_FIRST + i, 3, 1, 4).setValues([[t.sum, t.day, REG_PER[0], Utilities.parseDate(t.from, tz, 'yyyy-MM-dd')]]);
    sh.getRange(REG_FIRST + i, 9).setValue(MOD_YES);
    sh.getRange(REG_FIRST + i, colNum_(RC.total), 1, 2).setValues([[t.sum, t.fee > 0 ? t.fee : '']]);
    sh.getRange(REG_FIRST + i, colNum_(RC.closed)).setValue('');
    topped++;
  });
  plan.closeDebts.forEach(c => {
    let i = c.row ? c.row - REG_FIRST : -1;
    if (i < 0 || i >= n || now[i] !== c.name) i = now.indexOf(c.name);
    if (i < 0) return;
    const cell = sh.getRange(REG_FIRST + i, colNum_(RC.closed));
    if (cell.getValue() !== '' && cell.getValue() !== null) return;
    cell.setValue(Utilities.parseDate(c.key, tz, 'yyyy-MM-dd'));
    out.closed.push(c.name);
  });
  tops.filter(t => !t.reopen).forEach(t => {                              // версія 0.5.27 (B-61): ще одна позика поверх відкритого «Кредиту готівкою»: сума рядка більшає
    const i = now.indexOf(t.name);
    if (i < 0) { const w = partsWait_(); if (w.some(x => x.name === t.name)) partsWaitSet_(w.map(x => (x.name === t.name ? Object.assign({}, x, { monthly: round2_((x.monthly || 0) + t.add), total: round2_((x.total || 0) + t.add) }) : x))); return; }
    [3, colNum_(RC.total)].forEach(c => { const cell = sh.getRange(REG_FIRST + i, c); cell.setValue(round2_((Number(cell.getValue()) || 0) + t.add)); });
    topped++;
  });
  fills.forEach(f => {                                                    // платіж позики з першого погашення; ваш уже вписаний не міняємо
    const i = now.indexOf(f.name), w = partsWait_();
    if (i < 0) {
      const k = f.fee ? 'fee' : f.monthly ? 'monthly' : '';
      if (k && w.some(x => x.name === f.name)) partsWaitSet_(w.map(x => (x.name === f.name ? Object.assign({}, x, { [k]: f[k] }) : x)));
      return;
    }
    if (f.fee) {                                                          // версія 0.5.27 (B-61): відсотки за період (M) з першого списання банку
      const cell = sh.getRange(REG_FIRST + i, colNum_(RC.fee));
      if (!(Number(cell.getValue()) > 0)) { cell.setValue(f.fee); out.fees.push(f.name); }
      return;
    }
    const a = sh.getRange(REG_FIRST + i, 1), est = String(a.getNote() || '').indexOf(LOAN_EST) === 0;
    if (f.ok) { if (est) { a.setNote(''); topped++; } return; }           // версія 0.5.27 (B-62): приблизний платіж підтвердився
    const cell = sh.getRange(REG_FIRST + i, 3);
    if (!(Number(cell.getValue()) > 0) || (f.fix && est)) cell.setValue(f.monthly);
    out.filled.push(f.name);
  });
  if (out.added.length || out.closed.length || out.dropped.length || out.filled.length || out.fees.length || topped) { try { regPlansSync_(ss); } catch (e) { /* плани оновить розклад */ } }
  return out;
}

/* ---------- покупки частинами, які вже в журналі без рядка (крок 52, версія 0.5.25, B-35) ---------- */

/** Рядок журналу: операція банку за покупкою частинами? → null | { pt (partsOf_), abs } */
function partsRowOf_(o, rules) {
  if (!o || o.blank || !o.bank || !o.bank[0] || !o.key || isPlan_(o.e) || isDone_(o.e) || !(Number(o.bank[2]) < 0) || partsRuleOff_(rules, o.bank[1])) return null;
  const pt = partsOf_(o.bank[1], o.bank[3]);
  return pt ? { pt: pt, abs: round2_(-Number(o.bank[2])) } : null;
}

/**
 * Чиста функція: що дописати за операціями від дня from. rows: журнал; debts: рядки боргу (regDebtsForBank_; late: рядок створено з дострокового
 * погашення); names: усі назви «Регулярних»; rules: «Правила»; today.
 *  - «Платіж X» (перший платіж), який Mono вже повернув: покупку скасовано, лише категорія;
 *  - «Платіж X» без рядка боргу: новий рядок (день і «З» з нього) і тег на операції; дві однакові покупки: два рядки («X», «X (2)»);
 *  - операція з тегом рядка, якого немає (на «Регулярних» не було місця): рядок з тією самою назвою;
 *  - вже погашені («Повне погашення» пізніше): лише категорія.
 * Категорію, яку ви обрали самі, не міняє. → { fresh: [новий борг], put: [{ row, c, d }], firsts: { назва боргу: перший платіж }, off: скільки скасованих }
 */
function partsRepairPlan_(rows, debts, names, rules, from, today) {
  const out = { fresh: [], put: [], firsts: {}, off: 0 }, has = x => names.indexOf(x) >= 0 || out.fresh.some(d => d.name === x);
  const tagOf = o => planRuleOf_(o.d), tagTxt = (name, key) => REG_TAG + name + ': ' + key.slice(5, 7) + '.' + key.slice(0, 4), loose = o => looseCat_(o.c) || o.c === CAT_MONO;
  const clean = d => String(d).split(' · ').filter(x => !(x.indexOf('💡 ') === 0 && x.indexOf('оберіть категорію') > 0)).join(' · ');
  const ops = rows.map(o => ({ o: o, x: partsRowOf_(o, rules) })).filter(z => z.x && z.o.key >= from)
    .sort((a, b) => (a.o.key < b.o.key ? -1 : a.o.key > b.o.key ? 1 : bankMinutes_(a.o.bank[4]) - bankMinutes_(b.o.bank[4]) || a.o.row - b.o.row));
  const taken = {}, finals = ops.filter(z => z.x.pt.kind === 'final'), usedF = {}, moved = {};
  rows.forEach(o => {                                                      // «Повернення платежу X»: який платіж скасовано
    const pb = o.bank && o.bank[0] && o.key >= from && Number(o.bank[2]) > 0 ? partsBackOf_(o.bank[1]) : null, pay = pb && partsPaidRow_(rows, pb.shop, Number(o.bank[2]), o.key, taken);
    if (pay) taken[pay.row] = 1;
  });
  const closed = (name, shop, abs, key) => finals.some(z => {              // «Повне погашення» цієї покупки: за тегом чи магазином (ціле число платежів)
    if (usedF[z.o.row] || z.o.key < key) return false;
    const k = z.x.abs / abs, ok = tagOf(z.o) ? tagOf(z.o) === name : partsShop_(z.x.pt.shop) === partsShop_(shop) && Math.abs(k - Math.round(k)) * abs <= 1;
    if (ok) usedF[z.o.row] = 1;
    return ok;
  });
  const debt = (name, z, kind) => ({ row: null, name: name, bank: z.x.pt.shop, dir: DEBT_OWE, monthly: z.x.abs, left: null, day: Number(z.o.key.slice(8, 10)), from: z.o.key, kind: kind,
    cat: CAT_PARTS, closed: '', who: z.o.g || '' });
  const orphans = ops.filter(z => z.x.pt.kind === 'pay' && tagOf(z.o) && !has(tagOf(z.o)));   // погашення з тегом, а рядка немає
  const put = (o, name) => {
    const p = { row: o.row, c: loose(o) ? CAT_PARTS : o.c, d: (name ? tagTxt(name, o.key) + ' · ' : '') + clean(o.d) };
    p.o = Object.assign({}, o, { c: p.c, d: p.d });
    out.put.push(p);
  };
  ops.filter(z => z.x.pt.kind === 'first').forEach(z => {
    const o = z.o, pt = z.x.pt, abs = z.x.abs, tag = tagOf(o);
    if (taken[o.row]) { if (loose(o) && !tag) { put(o, ''); out.off++; } return; }
    if (tag) {
      if (!has(tag) && !closed(tag, pt.shop, abs, o.key)) out.fresh.push(debt(tag, z, DEBT_PARTS));
      if (!out.firsts[tag]) out.firsts[tag] = o;
      return;
    }
    const all = debts.concat(out.fresh), known = partsPick_(partsCands_(all, pt, abs), pt, abs, o.key, rows.concat(out.put.map(p => p.o).filter(Boolean)), {}, []);
    if (known) {
      if (!out.firsts[known.name]) out.firsts[known.name] = o;
      if (loose(o) || known.late || !known.row) put(o, known.name);        // категорія вже «Кредит / розстрочка» і рядок ваш: і так рахується
      return;
    }
    const twin = orphans.find(q => !has(tagOf(q.o)) && q.o.key >= o.key && Math.abs(q.x.abs - abs) <= 0.005 && partsShop_(q.x.pt.shop) === partsShop_(pt.shop));
    const name = twin ? tagOf(twin.o) : partsName_(pt.shop.slice(0, 60).replace(/[*?:]/g, '').trim(), all.concat(names.concat(orphans.map(q => tagOf(q.o))).map(x => ({ name: x }))));   // назва з тегу погашення іншої суми зайнята
    if (closed(name, pt.shop, abs, o.key)) { if (loose(o)) put(o, ''); return; }
    out.fresh.push(debt(name, z, DEBT_PARTS));
    put(o, name);
    // дві однакові покупки того самого магазину, а погашення досі йшли в одну: кожне друге сюди, у наступні місяці
    const base = all.find(d => !d.closed && Math.abs((Number(d.monthly) || 0) - abs) <= 0.005 && partsShop_(d.bank || d.name) === partsShop_(pt.shop));
    let ym = o.key.slice(0, 7);
    if (base) ops.filter(q => q.x.pt.kind === 'pay' && !moved[q.o.row] && q.o.key >= o.key && tagOf(q.o) === base.name && Math.abs(q.x.abs - abs) <= 0.005).forEach((q, i) => {
      if (i % 2 === 0) return;
      ym = addDays_(lastDayOf_(ym), 1).slice(0, 7); moved[q.o.row] = 1;
      out.put.push({ row: q.o.row, c: q.o.c, d: tagTxt(name, ym) + String(q.o.d).slice(String(q.o.d).split(' · ')[0].length) });
    });
  });
  const last = {};
  orphans.forEach(z => { const t = tagOf(z.o); if (!last[t] || z.o.key > last[t]) last[t] = z.o.key; });
  orphans.forEach(z => {                                                   // першого платежу в журналі немає: рядок з погашення (якщо останнє не давніше 40 днів)
    const name = tagOf(z.o);
    if (has(name) || dayDiff_(today, last[name]) > 40 || closed(name, z.x.pt.shop, z.x.abs, z.o.key)) return;
    out.fresh.push(debt(name, z, z.x.pt.mono ? DEBT_PARTS : DEBT_INST));
  });
  return out;
}

/**
 * Крок 52: покупки частинами, які імпорт записав, але не додав у борги (немає місця, «Платіж X» без «monomarket», «X- monomarket», «X_monomarket»).
 * 1) рядки «X- monomarket» і «X_monomarket» стають «X» (і теги журналу, і звірка з банком); 2) partsRepairPlan_: категорія, тег, нові рядки;
 * 3) рядок, який імпорт створив з дострокового погашення (день і «З» за ним): день і «З» з першого платежу. Плани потім.
 * → { renamed: [текст], added: [{ name, monthly, day }], left: [назви], swapped, off, days: [текст], cats: скільки операцій отримали категорію }
 */
function partsRepair_(ss) {
  const j = ss.getSheetByName(JOURNAL), reg = ss.getSheetByName(REG_SHEET), out = { renamed: [], added: [], left: [], swapped: [], off: 0, days: [], cats: 0 };
  if (!j || !reg || !regIsX_(reg)) return out;
  const n = REG_LAST - REG_FIRST + 1, tz = ss.getSpreadsheetTimeZone(), read = () => reg.getRange(REG_FIRST, 1, n, REG_IN_N).getValues();
  let v = read();
  const isDebt = r => REG_DEBT_KINDS.indexOf(regKind_(r[10])) >= 0, names = v.map(r => String(r[0]).trim()), map = {}, dp = PropertiesService.getDocumentProperties();
  v.forEach((r, i) => {
    if (!isDebt(r) || !(PARTS_MONO_RE.test(names[i]) || PARTS_MONO_RE.test(String(r[13]).trim()))) return;
    const old = names[i], base = partsBody_(old).body, nw = !base || base === old ? old : partsName_(base, names.map(x => ({ name: x })));
    reg.getRange(REG_FIRST + i, colNum_(RC.bank)).setValue(partsBody_(r[13]).body);
    if (nw === old) return;
    reg.getRange(REG_FIRST + i, 1).setValue(nw);
    names[i] = nw; map[old] = nw; out.renamed.push('«' + old + '» → «' + nw + '»');
  });
  const from = addDays_(todayKey_(ss), -PARTS_OLD);
  readJournal_(ss).forEach(o => {                                          // теги «X- monomarket» без рядка (місця не було): теж «X»
    const t = o.key >= from && o.bank && o.bank[0] ? planRuleOf_(o.d) : '';
    if (t && !map[t] && names.indexOf(t) < 0 && PARTS_MONO_RE.test(t)) map[t] = partsName_(partsBody_(t).body, names.concat(Object.keys(map).map(k => map[k])).map(x => ({ name: x })));
  });
  if (Object.keys(map).length) {
    regRenameTags_(j, map);
    const all = regBankAll_(dp), was = Object.keys(map).filter(k => all[k]);
    was.forEach(k => { all[map[k]] = all[k]; delete all[k]; });
    if (was.length) dp.setProperty(REG_BANK_KEY, JSON.stringify(all));
  }
  const rows = readJournal_(ss), auto = autoFact_(ss), today = todayKey_(ss), rules = readRules_(ss);
  v = read();
  // рядок, який імпорт створив з дострокового погашення: «З» це день платежу боргу «Погашення …», і «День» той самий
  const late = {};
  v.forEach((r, i) => {
    const from = dateKey_(r[5], tz) || '';
    if (!isDebt(r) || !from || Number(r[3]) !== Number(from.slice(8, 10))) return;
    if (rows.some(o => { const x = o.key === from ? partsRowOf_(o, rules) : null; return x && x.pt.kind === 'pay' && regDebtMine_(o.d, names[i]); })) late[names[i]] = { i: i, from: from };
  });
  const debts = regDebtsForBank_(ss, rows).map(d => Object.assign(d, { late: !!late[d.name] }));
  const p = partsRepairPlan_(rows, debts, names.filter(Boolean), rules, from, today);
  const byRow = {};
  rows.forEach(o => { byRow[o.row] = o; });
  p.put.forEach(x => {
    const o = byRow[x.row], e = auto && o.e === STATUS_DRAFT && String(o.d).indexOf('⏳') < 0 && !looseCat_(x.c) ? STATUS_FACT : o.e;
    j.getRange(x.row, 3, 1, 3).setValues([[x.c, x.d, e]]);
    if (x.c !== o.c) out.cats++;
  });
  out.off = p.off;
  Object.keys(late).forEach(name => {
    const f = p.firsts[name], x = late[name];
    if (!f || f.key >= x.from) return;
    const day = Number(f.key.slice(8, 10));
    reg.getRange(REG_FIRST + x.i, 4).setValue(day);
    reg.getRange(REG_FIRST + x.i, 6).setValue(Utilities.parseDate(f.key, tz, 'yyyy-MM-dd'));
    if (regKind_(v[x.i][10]) === RK.inst && !(Number(v[x.i][12]) > 0)) reg.getRange(REG_FIRST + x.i, 11).setValue(RK.parts);
    out.days.push('«' + name + '» ' + day + '-го' + (day !== Number(x.from.slice(8, 10)) ? ' (було ' + Number(x.from.slice(8, 10)) + '-го)' : ''));
  });
  const r = regDebtRowsAdd_(ss, reg, p.fresh);
  out.swapped = r.swapped; out.left = r.left.map(d => d.name);
  out.added = p.fresh.filter(d => r.added.indexOf(d.name) >= 0).map(d => ({ name: d.name, monthly: d.monthly, day: d.day }));
  if (r.left.length) partsWaitSet_(partsWait_().concat(r.left.map(partsWaitOf_)));
  return out;
}

/* ---------- Telegram і «⚡ Швидке підключення» ---------- */

/** Ранковий підсумок (модуль «🤝 Борги й розстрочки»): залишки, нагадування за день і в день платежу, ліміти понад і близько. */
function regDebtsMorning_(m) {
  if (!m.ss.getSheetByName(REG_SHEET)) return;
  // версія 0.5.27 (B-67): «впишіть платіж» і «немає вільного рядка» кажуть про точність прогнозу, тож приходять і з вимкненим модулем (підсумки: лише з ним)
  const on = modOn_('debts'), calc = on ? regCalc_(m.ss, m.rows, m.today) : { loans: regListAll_(m.ss).filter(r => regLoanBlank_(r) && r.on && !r.closed) }, ds = on ? regDebts_(m.ss, calc) : [];
  if (ds.length) {
    const left = lent => ds.filter(d => (d.kind === RK.lent) === lent).reduce((s, d) => s + Math.max(0, Number(d.left) || 0), 0);
    const owe = left(false), lent = left(true), names = ds.map(d => d.name);
    if (owe > 0.005 || lent > 0.005) m.lines.push('🤝 Борги: ' + [owe > 0.005 ? 'я винен ' + money0_(owe) : '', lent > 0.005 ? 'мені винні ' + money0_(lent) : ''].filter(Boolean).join(' · '));
    m.rows.filter(o => isPlan_(o.e) && (o.d.indexOf(DEBT_TAG) === 0 || (o.d.indexOf(REG_TAG) === 0 && names.indexOf(o.d.slice(REG_TAG.length).split(':')[0].trim()) >= 0))).forEach(o => {
      const d = dayDiff_(o.key, m.today);
      if (d === 1 || d === 0) m.alerts.push('🤝 <b>' + esc_(o.d.slice(o.d.indexOf('] ') + 2)) + '</b>: ' + money0_(o.b) + ' (' + esc_(o.c) + '), ' + (d === 0 ? 'сьогодні' : 'завтра') + '.');
    });
  }
  if (calc.loans.length) m.alerts.push('💳 ' + calc.loans.map(r => '<b>' + esc_(r.name) + '</b>' + (r.total > 0 ? ' (' + money0_(r.total) + ')' : '')).join(', ') +
    ': ' + PAY_LOAN_ASK + '. Доти прогноз цього боргу не бачить.');   // версія 0.5.26 (B-46)
  const wait = partsWait_();                                              // версія 0.5.25 (B-35): покупки, яким не вистачило рядка
  if (wait.length) m.alerts.push('💳 Немає вільного рядка для покупок частинами: ' + wait.map(w => '<b>' + esc_(w.name) + '</b> (' + (w.monthly > 0 ? money0_(w.monthly) + ' на місяць' : 'позика ' + money0_(w.total)) + ')').join(', ') +
    '. Поки що їх немає в боргах і прогнозі. ' + payFull_());
  if (on) regLimits_(m.ss, calc).forEach(l => {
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
    if (m.left.length) out.push('⚠️ не вмістились: ' + m.left.join(', ') + '. Звільніть рядки на «' + REG_SHEET + '» і «🧰 Ще → 🛠 Оновлення таблиці → ⬆️ Оновити зараз»; «' + DEBTS_SHEET + '» поки лишається');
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
