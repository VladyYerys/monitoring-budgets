/** 61_Fill.gs: «✍️ Доповнити» на «💳 Платежах»: одна клітинка на все: «чайник 1 200» стає назвою, кількістю платежів і залишком; нова назва рядка (версія 1.2.0). */

/*
 * Виписка каже лише «ФОП Продавець, 150 ₴». Що це за покупка й скільки ще платити, знає застосунок банку. Тож питаємо раз і одним рядком, угорі «💳 Платежів»: пишете, як бачите
 * в банку, назву й повну ціну разом. Далі таблиця сама:
 *   ціну ділить на платіж: стільки платежів усього (fillN_). Не ділиться рівно: каже, що не так, і нічого не записує;
 *   називає рядок (regRename_: за назвою йдуть теги журналу, звірка й решта), а продавця лишає в «Назві в банку»: наступні платежі лягають сюди ж;
 *   сплачені рахує з журналу: «сплачено 2 з 10». У банку інакше: поправте число поруч, і залишок стане за ним. Першого платежу в журналі немає (купили ще до обліку): питає саме.
 *   «Лишилось 500» замість ціни: залишок. Лише назва: рядок лише перейменовано. 0: більше не плачу.
 * «Розстрочка на картку»: платіж банк бере з комісією, на нього сума позики не ділиться. Питаємо платіж: з нього видно, на скільки вона місяців (loanN_).
 * Що таблиця вже бачить (скільки платежів, чи є перший, сума позики), рахує payDraw_ (fillState_) і тримає властивість pay_fill: відповідь приходить одразу, без читання журналу.
 */

const FILL_PROP = 'pay_fill', FILL_MAX = 60, FILL_NAME = 40, FILL_EX = '«чайник 1 200»';
const FILL_HINT = 'У Mono: «Розстрочка і Покупка Частинами». Знайдіть за сумою платежу й напишіть поруч назву й повну ціну разом: ' + FILL_EX + '.';
/** «лишилось 500», «залишок 500», «ще 500» */
const FILL_LEFT_RE = /(^|[^а-яіїєґ])((?:за)?лиш(?:илос[ьяі]*|ок|ку|ається)|остал[а-я]*|ще(?=\s+\d))(?=$|[^а-яіїєґ])/i;
/** Слова перед ціною, які не належать до назви: «чайник за 1 200». */
const FILL_FOR_RE = /\s(?:за|повна ціна|ціна|коштує|коштував|коштувала|коштувало|вартість|всього|усього|разом|приблизно|десь|майже)\s*[:=–—-]?\s*$/i;
/** Це відповідь, а не назва. */
const FILL_NO_RE = /^(так|ні|ок|да|нет|хз|не знаю|забув|забула|нічого|все|сплачено)$/i;
/** «Розстрочка на картку» Mono: стільки від суми позики банк бере щомісяця. */
const LOAN_FEE = 0.019, LOAN_N_MAX = 24;

/* ---------- чисті функції ---------- */

/** Чиста функція: назва рядка з вписаного: без знаків, які ламають теги журналу й формули; слово малими стає з великої. '' : слів немає */
function fillName_(s) {
  const t = String(s === null || s === undefined ? '' : s).replace(/[\s\u00a0]+/g, ' ').replace(/[\[\]{}*?~:;«»"“”=<>|]+/g, ' ').replace(/ · /g, ' ').replace(/ +/g, ' ').replace(/^[\s,.+\-–—@'(/\\]+|[\s,.\-–—(/\\]+$/g, '');
  if (!/[a-zа-яіїєґё]{2}/i.test(t) || FILL_NO_RE.test(t)) return '';
  const cut = t.slice(0, FILL_NAME).trim();
  return /^[a-zа-яіїєґё'’]+( |$)/.test(cut) ? tgpCap1_(cut) : cut;         // «iPhone» лишається «iPhone»
}

/** Чиста функція: «1 200», «1200,50», «1.200» → число. */
function fillNum_(s) {
  const t = String(s).replace(/\s/g, '');
  return round2_(Number(/^\d{1,3}([.,]\d{3})+$/.test(t) ? t.replace(/[.,]/g, '') : t.replace(',', '.')));
}

/**
 * Чиста функція: що можна прочитати у вписаному: [{ name, price (null: немає), left (null: немає) }], найімовірніше перше. «Телефон 15 999»: це 15 999 або «Телефон 15» за 999:
 * обидва прочитання, а вибирає платіж (fillPick_).
 */
function fillRead_(v) {
  if (typeof v === 'number') return isFinite(v) && v >= 0 ? [{ name: '', price: round2_(v), left: null }] : [];
  let s = ' ' + String(v === null || v === undefined ? '' : v).replace(/[\s\u00a0\u202f]+/g, ' ').trim() + ' ', left = null;
  const NUM = '(\\d{1,3}(?: \\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d+)*)\\s*(?:₴|грн\\.?|гривень|гривні|гривня|uah)?', END = '(?=$|[\\s,;:)])', at = FILL_LEFT_RE.exec(s);
  if (at) {                                                              // число після слова «лишилось», а як там немає, то останнє перед ним
    const cut = at.index + at[1].length, head = s.slice(0, cut), tail = s.slice(cut + at[2].length), a = new RegExp('^[\\s:=–—-]*(?:ще\\s+)?' + NUM + END, 'i').exec(tail), b = a ? null : new RegExp('[\\s:=–—-]' + NUM + '\\s*$', 'i').exec(head);
    if (!a && !b) return [];
    left = fillNum_((a || b)[1]);
    s = a ? head + ' ' + tail.slice(a[0].length) : head.slice(0, b.index) + ' ' + tail;
  }
  const out = [], re = new RegExp('(^|[\\s,;:=(–—-])' + NUM + END, 'gi');
  for (let m = re.exec(s); m; m = re.exec(s)) {
    const parts = m[2].split(' '), before = (s.slice(0, m.index) + m[1]).replace(FILL_FOR_RE, ' '), rest = k => fillName_(before + ' ' + parts.slice(0, k).join(' ') + ' ' + s.slice(m.index + m[0].length));
    const l = parts.map((x, k) => ({ name: rest(k), price: fillNum_(parts.slice(k).join('')), left: left })).filter(x => isFinite(x.price));
    out.unshift(...l);                                                   // ціну зазвичай пишуть останньою
    re.lastIndex = m.index + Math.max(1, m[0].length);
  }
  const name = fillName_(s), bare = [{ name: name, price: null, left: left }];       // число може бути й частиною назви: «ноутбук 15 лишилось 500»
  return out.length ? out.concat(left === null ? [] : bare) : name || left !== null ? bare : [];
}

/** Чиста функція: на скільки однакових платежів pay ділиться ціна price: копійки округлює банк, а до пів гривні (не більше половини відсотка платежу) могли округлити й ви. 0: не ділиться */
function fillN_(price, pay) {
  const n = pay > 0 && price > 0 ? Math.round(price / pay) : 0;
  return n >= 2 && n <= FILL_MAX && Math.abs(n * pay - price) <= Math.max(0.01 * n + 0.02, Math.min(0.5, pay * 0.005)) + 1e-9 ? n : 0;
}
/** Чиста функція: «1 039,80 ₴», «1 200 ₴»: копійки лише там, де вони є. */
function fillMoney_(v) { return money_(v).replace(/,00(?=[\s\u00a0]₴)/, ''); }

/** Чиста функція: на скільки місяців позика sum з платежем pay: щомісяця частка суми й комісія LOAN_FEE. 0: інші умови, не вгадуємо */
function loanN_(sum, pay) {
  if (sum > 0 && pay > 0) for (let n = 1; n <= LOAN_N_MAX; n++) if (Math.abs(sum / n + sum * LOAN_FEE - pay) <= 0.02 + 1e-9) return n;
  return 0;
}

/** Чиста функція: вписане для покупки з платежем pay → { name, price, left, n } (n: платежів усього; price null: ціни не вписали) або { err }. */
function fillPick_(v, pay) {
  const l = fillRead_(v), x = l[0], hit = l.find(y => y.price !== null && fillN_(y.price, pay));
  if (hit) return Object.assign({ n: fillN_(hit.price, pay) }, hit);
  if (!x) return { err: 'напишіть назву й повну ціну: ' + FILL_EX };
  if (x.left !== null || x.price === null) return { name: l[l.length - 1].name, price: null, left: x.left, n: 0 };
  if (Math.abs(x.price - pay) <= 0.02) return { err: 'це сам платіж, а треба повну ціну' };
  const near = Math.round(x.price / pay);
  return { err: fillMoney_(x.price) + ' не ділиться на ' + fillMoney_(pay) + (near >= 2 && near <= FILL_MAX ? ': ' + near + ' ' + regPays_(near) + ' це ' + fillMoney_(near * pay) : '') + '. Перевірте ціну або напишіть «лишилось 500»' };
}

/** Чиста функція: назва магазину з назви рядка: «Магазин (2)» → «Магазин». */
function fillShop_(name) { return String(name).replace(/ \(\d+\)$/, ''); }
/** Чиста функція: рядок ще зветься так, як продавець у виписці (назви йому не давали)? */
function fillPlain_(r) { return !!r.bank && partsShop_(fillShop_(r.name)) === partsShop_(r.bank); }
/** Чиста функція: «Розстрочка на картку» (за «Назвою в банку» чи назвою). r: regListAll_ */
function fillLoan_(r) { return r.kind === RK.inst && (LOAN_RE.test(r.bank) || LOAN_RE.test(r.name)); }

/**
 * Чиста функція: рядок «Доповнити» для боргу, якому бракує цифри: [текст, значення, ключ, порядок, колір (просить уваги), доповнено] або null: усе є. s: стан боргу (regWanted_),
 * seen: [скільки платежів бачимо, чи є серед них перший, сума позики], done: { ask, … } щойно доповнений (fillState_), keep: ви ще в списку, доповнене стоїть на місці
 */
function fillRow_(r, s, seen, done, keep) {
  const id = r.i + '|' + r.name, day = r.day + '-го', pay = round2_(r.amt + r.fee), blind = s.left === null || s.left === undefined, w = ' · ', big = v => String(1e9 - Math.round(v * 100)), name = fillPlain_(r) ? '' : r.name + '\n';
  if (done && r.amt > 0 && !blind) {
    const n = fillN_(r.total, r.amt);
    if (done.ask && !r.bankLeft && n) return [r.name + w + n + ' ' + regPays_(n) + '\nу виписці бачу ' + (seen ? seen[0] : 0) + '. Скільки сплачено?', '', 'paidn|' + id + '\t' + n, '1' + big(pay), true];
    if (keep) { const d = fillDone_(r.name, n, s.nPaid, s.left); return [d[0], d[1], d[2] + '|' + id + (n ? '\t' + n : ''), '1' + big(pay), false, true]; }
  }
  if (fillLoan_(r) && (!(r.amt > 0) || r.est)) {
    const sum = seen && seen[2] ? money0_(seen[2]) : r.total > 0 && !r.est ? money0_(r.total) : '', own = LOAN_RE.test(r.name) ? '' : r.name + '\n';
    return [own + (r.est ? '≈ ' + fillMoney_(pay) + w + day + '\nпозика' + (sum ? ' ' + sum : '') + ': платіж у банку такий?' : 'Позика на картку' + (sum ? ' ' + sum : '') + '\nякий платіж у банку?'), '', 'pay|' + id, '2' + big(r.est ? pay : r.total)];
  }
  if (!(r.amt > 0)) return [r.name + '\nякий платіж на місяць?', '', 'pay|' + id, '3' + r.name];
  if (!blind) return null;
  if ((r.kind === RK.parts || r.kind === RK.inst) && !fillLoan_(r)) return [name ? name + fillMoney_(pay) + w + day + ': повна ціна?' : fillMoney_(pay) + w + day + '\nу виписці: ' + r.name, '', 'fill|' + id, '1' + big(pay)];
  return [r.name + (r.kind === RK.lent ? ' (мені винні)' : '') + '\n' + money0_(pay) + w + day + w + 'скільки лишилось?', '', 'left|' + id, '3' + r.name];
}

/** Чиста функція: доповнений рядок: [текст, скільки сплачено або лишилось, початок ключа]. n: платежів усього (0: невідомо), paid: скільки сплачено, left: скільки лишилось */
function fillDone_(name, n, paid, left) {
  const say = left > 0.005 ? 'лишилось ' + money0_(left) : 'сплачено все';
  return n ? ['✓ ' + name + '\n' + fillPaid_(n, paid) + ' · ' + say, Math.min(n, paid), 'paidn'] : ['✓ ' + name + '\n' + say, round2_(left), 'left'];
}
function fillPaid_(n, paid) { return 'сплачено ' + Math.min(n, paid) + ' з ' + n; }

/** Чиста функція: заголовок групи. n: скільки рядків чекає на вас */
function fillHead_(n) { return PL_FILL[1] + (n ? ' · ' + n : ': усе є ✓'); }

/* ---------- пам'ять ---------- */

function fillGet_(dp) { const x = jsonProp_(dp, FILL_PROP) || {}; return { seen: x.seen || {}, done: x.done || {} }; }
function fillPut_(dp, x) { const s = JSON.stringify(x); if (s.length < 4300 && s !== dp.getProperty(FILL_PROP)) dp.setProperty(FILL_PROP, s); }

/**
 * Що таблиця бачить про кожну покупку, якій бракує цифри. every: regListAll_, state: regWanted_, rows: журнал; keep: ви ще правите список: доповнене лишається на місці.
 * → { seen: { назва: [скільки платежів, 1: серед них і перший (або він ще попереду), сума позики] }, done: { назва: { t, ask: 1 (чекаємо, скільки сплачено) } }, keep }
 */
function fillState_(dp, every, state, rows, today, keep) {
  const was = fillGet_(dp), out = { seen: {}, done: {} }, ids = jsonProp_(dp, LOAN_IDS_PROP) || {};
  every.filter(r => r.name && r.debt && r.on && !r.closed && !r.ex).forEach(r => {
    const s = state[r.i] || {}, d = was.done[r.name], loan = fillLoan_(r);
    if (d && (keep || (d.ask && !r.bankLeft && r.total > 0))) out.done[r.name] = d;
    if (!(s.left === null || s.left === undefined || r.est || out.done[r.name])) return;
    const mine = loan || r.from > today ? null : rows.some(o => o.bank && o.bank[0] && regDebtMine_(o.d, r.name) && (!r.from || o.key >= addDays_(r.from, -PARTS_DAYS)) && (partsOf_(o.bank[1], o.bank[3]) || {}).kind === 'first');
    out.seen[r.name] = [s.nPaid || 0, mine === false ? 0 : 1].concat(loan ? [fillLoanSum_(rows, ids[r.name], r.from)] : []);
  });
  fillPut_(dp, out);
  return Object.assign({ keep: keep }, out);
}

/** Чиста функція: скільки позичили: надходження з цим номером операції; немає зв'язку: єдине «Розстрочка на картку» за місяць до першого платежу. 0: не видно */
function fillLoanSum_(rows, id, from) {
  const l = rows.filter(o => o.bank && o.bank[0] && Number(o.bank[2]) > 0 && LOAN_RE.test(String(o.bank[1]))), o = id ? l.find(x => String(x.bank[0]) === String(id)) : null, near = o || !from ? [] : l.filter(x => { const d = dayDiff_(from, x.key); return d >= 27 && d <= 32; });
  return o ? Number(o.bank[2]) : near.length === 1 ? Number(near[0].bank[2]) : 0;
}

/* ---------- відповіді ---------- */

/** Записати відповідь: клітинки рядка r «Регулярних» [[колонка, значення, що було]], назва, пам'ять. → { name, cells } */
function fillWrite_(ss, r, set, name) {
  const sh = ss.getSheetByName(REG_SHEET), row = REG_FIRST + r.i, cells = [], all = set.slice();
  if (name && name !== r.name && !r.bank && [RK.parts, RK.inst].indexOf(r.kind) >= 0) all.push([colNum_(RC.bank), fillShop_(r.name), '']);   // за продавцем знайдуться наступні платежі, хоч би як рядок звався
  all.forEach(x => { sh.getRange(row, x[0]).setValue(x[1]); cells.push([row, x[0], x[2]]); });
  const got = name ? regRename_(ss, r, name) : r.name;
  PropertiesService.getDocumentProperties().setProperties({ reg_edit: String(Date.now()), lastEdit: String(Date.now()) });
  return { name: got, cells: cells };
}

/** Відповідь: { text (угорі), row: [текст, значення, ключ] (рядок одразу, plRowPut_), calc: дата цілі від цього зміниться } */
function fillSay_(name, i, d, n) { return { quiet: true, ok: true, calc: true, text: d[0].replace('\n', ': ') + '.', row: [d[0], d[1], d[2] + '|' + i + '|' + name + (n ? '\t' + n : '')] }; }
const fillBad_ = t => ({ quiet: true, ok: false, text: tgpCap1_(t) + (/[?.]$/.test(t) ? '' : '.'), bad: t });
const fillGone_ = () => ({ ok: false, text: 'Цей рядок уже змінився: оновлюю список.', draw: true });

/** «чайник 1 200», «лишилось 500» чи лише назва. k: plKey_ */
function plFill_(ss, k, val) {
  const r = plRule_(ss, k), dp = PropertiesService.getDocumentProperties();
  if (!r) return fillGone_();
  const q = fillPick_(val, r.amt), mem = fillGet_(dp), seen = mem.seen[r.name] || [0, 0], was = mem.done[r.name] || {};
  if (q.err) return fillBad_(q.err);
  if (q.n && q.n < seen[0]) return fillBad_(money0_(q.price) + ' це ' + q.n + ' ' + regPays_(q.n) + ', а у виписці їх уже ' + seen[0] + '. Перевірте ціну');
  const own = plOwnOf_(ss, r.name), prev = regBankAll_(dp)[r.name] || null, done = q.n || q.left !== null, x = fillWrite_(ss, r, q.n ? [[colNum_(RC.total), q.price, r.total || '']] : [], q.name), m = q.left === null && was.m !== undefined && was.m <= q.n ? was.m : undefined;
  if (q.left !== null) fiveAnswer_(ss, 'left|' + x.name, q.left);
  else if (q.n && m !== undefined) fiveAnswer_(ss, 'left|' + x.name, fillLeft_(q.price, m, r.amt, q.n));   // ціну виправили, а «сплачено» вже сказали
  else if (q.n && prev) { const all = regBankAll_(dp); delete all[x.name]; dp.setProperty(REG_BANK_KEY, JSON.stringify(all)); }   // стара звірка була за іншою ціною
  const mem2 = fillGet_(dp), ask = q.n && q.left === null && m === undefined && !seen[1];
  if (done) mem2.done[x.name] = Object.assign({ t: Date.now() }, ask ? { ask: 1 } : {}, m !== undefined ? { m: m } : {}); else delete mem2.done[x.name];
  fillPut_(dp, mem2);
  payLast_({ kind: 'fill', name: x.name, was: r.name, had: mem.done[r.name], prev: prev, cells: x.cells, own: own, text: '«' + x.name + '»' + (q.n ? ', ' + money0_(q.price) : q.left !== null ? ': лишилось ' + money0_(q.left) : '') });
  if (!done) { const t = fillRow_(Object.assign({}, r, { name: x.name, bank: r.bank || fillShop_(r.name) }), {}, seen, null, false); return Object.assign(fillSay_(x.name, r.i, [t[0], '', 'fill'], 0), { calc: false, text: '✓ Тепер «' + x.name + '». А яка повна ціна?' }); }
  if (ask) { const t = fillRow_(Object.assign({}, r, { name: x.name, total: q.price, bankLeft: null }), { left: 1 }, seen, { ask: 1 }, false); return { quiet: true, ok: true, text: '«' + x.name + '»: усього ' + q.n + ' ' + regPays_(q.n) + '. Скільки вже сплачено в Mono? Впишіть там само.', row: [t[0], '', '!' + t[2]] }; }
  const paid = q.left !== null ? Math.max(0, q.n - Math.round(q.left / r.amt)) : m !== undefined ? m : seen[0], left = q.left !== null ? q.left : fillLeft_(q.price, paid, r.amt, q.n);
  return fillSay_(x.name, r.i, fillDone_(x.name, q.n, paid, left), q.n);
}
/** Чиста функція: лишилось після m з n платежів. */
function fillLeft_(price, m, pay, n) { return m >= n ? 0 : Math.max(0, round2_(price - m * pay)); }

/** «3 з 10»: сплачено 3 платежі з 10. → [3, 10] або null */
function fillOf_(v) { const m = /^\s*(\d{1,2})\s*(?:з|із|\/)\s*(\d{1,2})\s*$/i.exec(String(v)); return m ? [Number(m[1]), Number(m[2])] : null; }

/** Скільки лишилось за боргом: число; слово разом з ним чи замість нього: нова назва («чайник 500»). «3 з 10»: сплачено стільки платежів. */
function plLeft_(ss, k, val) {
  const of = fillOf_(val), full = of ? plRule_(ss, k) : null;
  if (of) return full && fillN_(full.total, full.amt) === of[1] ? plPaidN_(ss, k, of[0]) : fillBad_('напишіть, скільки лишилось сплатити, числом');
  const q = typeof val === 'string' ? fillRead_(val)[0] : null, dp = PropertiesService.getDocumentProperties(), rule = q && q.name ? plRule_(ss, k) : null, was = regBankAll_(dp)[k.name] || null, own = plOwnOf_(ss, k.name);
  const sum = !q ? val : q.left !== null ? q.left : q.price, only = rule && sum === null, name = rule ? regRename_(ss, rule, q.name) : k.name;
  if (only) dp.setProperties({ reg_edit: String(Date.now()), lastEdit: String(Date.now()) });
  const t = only ? { ok: true } : fiveAnswer_(ss, 'left|' + name, sum === null || sum === undefined ? '' : sum), v = only ? 0 : goalSum_(sum).v || 0;
  if (!t.ok) return fillBad_(t.text);
  const say = only ? 'тепер «' + name + '»' : 'лишилось ' + money0_(v), mem = fillGet_(dp), had = mem.done[name];
  if (!only && mem.seen[name]) { mem.done[name] = { t: Date.now() }; fillPut_(dp, mem); }                  // рядок стояв у «Доповнити»: там і лишається, доки ви в списку
  payLast_(Object.assign(rule ? { kind: 'fill', was: k.name } : { kind: 'bank' }, { name: name, had: had, own: own, text: only ? '«' + k.name + '»: ' + say : '«' + name + '»: ' + say }, only ? {} : { prev: was }));
  return { quiet: true, ok: true, calc: !only, text: '✓ ' + (only ? '«' + k.name + '»: ' : '«' + name + '»: ') + say + '.', row: ['✓ ' + name + '\n' + (only ? 'нова назва' : 'звірено'), only ? '' : v, 'left|' + k.i + '|' + name], mark: PL_OK };
}

/** Поруч із «сплачено 2 з 10»: скільки платежів сплачено насправді. Не число платежів: це нова ціна чи «лишилось». */
function plPaidN_(ss, k, val) {
  const r = plRule_(ss, k), s = String(val).trim(), of = fillOf_(s), m = of ? of[0] : /^\d{1,3}$/.test(s) ? Number(s) : -1, dp = PropertiesService.getDocumentProperties();
  if (!r) return fillGone_();
  const n = fillN_(r.total, r.amt);
  if (m < 0 || !n) return plFill_(ss, k, val);
  if (m > n) return m <= FILL_MAX ? fillBad_('усього ' + n + ' ' + regPays_(n) + ': скільки з них сплачено?') : plFill_(ss, k, val);
  const prev = regBankAll_(dp)[r.name] || null, own = plOwnOf_(ss, r.name), left = fillLeft_(r.total, m, r.amt, n), t = fiveAnswer_(ss, 'left|' + r.name, left);
  if (!t.ok) return fillBad_(t.text);
  const mem = fillGet_(dp), had = mem.done[r.name];
  if (k.kind === 'paidn') { mem.done[r.name] = { t: Date.now(), m: m }; fillPut_(dp, mem); }   // у «Боргах і частинах» рядок лишається там
  payLast_({ kind: 'bank', name: r.name, had: had, prev: prev, own: own, text: '«' + r.name + '»: ' + fillPaid_(n, m) });
  return fillSay_(r.name, r.i, fillDone_(r.name, n, m, left), n);
}

/** Платіж позики з банку: з нього й суми видно, на скільки місяців; умови інші: просимо залишок. Звичайному рядку без суми: просто нова сума. */
function plLoan_(ss, k, val, today) {
  const r = plRule_(ss, k), dp = PropertiesService.getDocumentProperties();
  if (!r) return fillGone_();
  if (!fillLoan_(r)) return plSum_(ss, k, val, false, today);
  const q = fillRead_(val).find(x => x.price !== null), mem = fillGet_(dp), seen = mem.seen[r.name] || [0, 1, 0], S = seen[2] || (r.est ? 0 : r.total), pay = q ? q.price : 0;
  if (!(pay > 0)) return fillBad_('напишіть платіж числом, з копійками');
  if (S > 0 && (pay > S * 1.1 || pay < S / FILL_MAX)) return fillBad_('позика ' + money0_(S) + ', а платіж ' + money0_(pay) + ': перевірте');
  const n = loanN_(S, pay), sh = ss.getSheetByName(REG_SHEET), a = sh.getRange(REG_FIRST + r.i, 1), note = r.est ? String(a.getNote() || '') : '', total = n ? round2_(n * pay) : S || r.total, own = plOwnOf_(ss, r.name), prev = regBankAll_(dp)[r.name] || null;
  if (note) a.setNote('');
  const x = fillWrite_(ss, r, [[3, pay, r.amt || ''], [colNum_(RC.total), total || '', r.total || '']], q.name), mem2 = fillGet_(dp);
  mem2.done[x.name] = { t: Date.now() }; fillPut_(dp, mem2);
  payLast_({ kind: 'fill', name: x.name, was: r.name, had: mem.done[r.name], prev: prev, cells: x.cells, own: own, note: note, text: '«' + x.name + '»: платіж ' + fillMoney_(pay) });
  if (n) return fillSay_(x.name, r.i, fillDone_(x.name, n, seen[0], fillLeft_(total, seen[0], pay, n)), n);
  return { quiet: true, ok: true, text: '✓ «' + x.name + '»: ' + fillMoney_(pay) + ' на місяць. Комісії не впізнав: впишіть там само, скільки лишилось сплатити.', row: ['✓ ' + x.name + '\n' + fillMoney_(pay) + ' · скільки лишилось?', '', '!left|' + r.i + '|' + x.name] };
}

/** Категорія словами: точна назва або єдина, що так починається чи містить це слово. */
function plCat_(ss, k, val) {
  const r = plRule_(ss, k), t = String(val).trim().toLowerCase(), all = Object.keys(catTypes_(ss)), one = l => (l.length === 1 ? l[0] : ''), has = f => one(all.filter(c => f(c.toLowerCase())));
  if (!r) return fillGone_();
  const c = !t ? '' : has(x => x === t) || has(x => x.indexOf(t) === 0) || has(x => x.indexOf(t) >= 0);
  if (!c) return fillBad_('такої категорії не знайшов. Напишіть, напр., «Підписки»');
  ss.getSheetByName(REG_SHEET).getRange(REG_FIRST + r.i, 2).setValue(c);
  payLast_({ kind: 'raw', name: r.name, cells: [[REG_FIRST + r.i, 2, r.cat]], text: '«' + r.name + '»: ' + c });
  PropertiesService.getDocumentProperties().setProperties({ reg_edit: String(Date.now()), lastEdit: String(Date.now()) });
  return { ok: true, sync: true, tell: true, text: '✓ «' + r.name + '»: ' + c + '.' };
}

/* ---------- нова назва ---------- */

/**
 * Перейменувати рядок «Регулярних». Назва це ключ, тож за нею йдуть: теги журналу (плани, факти, «☑»), звірка з банком, номер позики, день вимкнення, ваші суми планів, стан
 * «Доповнити», відбитки дати цілі й «П'ять хвилин»: інакше завтра це виглядало б як закритий борг і новий поруч. want: бажана назва; зайнята (чи була в закритого боргу): «Назва (2)».
 * → назва, яка вийшла
 */
function regRename_(ss, r, want) {
  const sh = ss.getSheetByName(REG_SHEET), j = ss.getSheetByName(JOURNAL), dp = PropertiesService.getDocumentProperties(), old = r.name, low = x => String(x).toLowerCase();
  const taken = regListAll_(ss).filter(x => x.name && x.i !== r.i).map(x => x.name).concat(regArchNames_(), partsWait_().map(w => w.name)).map(low);
  let name = want;
  for (let k = 2; taken.indexOf(low(name)) >= 0; k++) name = want + ' (' + k + ')';
  if (!want || name === old) return old;
  sh.getRange(REG_FIRST + r.i, 1).setValue(name);
  const tags = [], move = (o, a, b) => { if (o && Object.prototype.hasOwnProperty.call(o, a)) { o[b] = o[a]; delete o[a]; return true; } return false; };
  if (j) regRenameTags_(j, { [old]: name }, tags);
  const prop = (key, f) => { const v = jsonProp_(dp, key); if (v && f(v)) dp.setProperty(key, JSON.stringify(v)); }, id = d => md5Short_(d.split(' · ')[0]).slice(0, 12), a40 = old.slice(0, 40), b40 = name.slice(0, 40);
  [REG_BANK_KEY, LOAN_IDS_PROP, PL_OFF_PROP].forEach(key => prop(key, v => move(v, old, name)));
  prop(REG_KEEP_PROP, v => tags.filter(t => move(v, id(t[0]), id(t[1]))).length);
  prop(FILL_PROP, v => [move(v.seen, old, name), move(v.done, old, name)].some(Boolean));
  prop(PL_OWN_PROP, v => { const i = v.indexOf(old); if (i >= 0) v[i] = name; return i >= 0; });
  prop(GOAL_SNAP_PROP, v => move(v.l, a40, b40));
  [GOAL_BASE_PROP, GOAL_TOLD_PROP].forEach(key => prop(key, v => !!v.snap && move(v.snap.l, a40, b40)));
  prop(FV_PROP, v => fillDeep_(v, old, name));
  return name;
}

/** Чиста функція: у стані «П'яти хвилин» (місії, обране, закриті платежі) стара назва стає новою: сама собою, після двокрапки («debt:Назва») чи в лапках у тексті. → чи щось змінилось */
function fillDeep_(x, old, name) {
  let n = 0;
  const one = s => { const t = s === old ? name : s.slice(-old.length - 1) === ':' + old ? s.slice(0, -old.length) + name : s.split('«' + old + '»').join('«' + name + '»'); if (t !== s) n++; return t; };
  const go = v => { Object.keys(v).forEach(k => { if (typeof v[k] === 'string') v[k] = one(v[k]); else if (v[k] && typeof v[k] === 'object') go(v[k]); }); };
  go(x);
  if (x.seen) Object.keys(x.seen).forEach(k => { const t = one(k); if (t !== k) { x.seen[t] = x.seen[k]; delete x.seen[k]; } });
  return n > 0;
}
