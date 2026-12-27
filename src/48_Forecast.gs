/** 48_Forecast.gs: Прогноз «моїх» по періодах (версії 34–35): що перенести на наступну зарплату, бюджети на місяць тижневими планами. */

/*
 * Період «моїх» триває від зарплати до наступної (10_Journal.gs, колонка AJ). Період закінчується в мінусі, а наступний
 * у плюсі: скрипт підбирає гнучкі плани цього періоду (позначка «↔ Можна переносити» на «Регулярних» або ваші разові плани),
 * які можна пересунути на наступну зарплату. Порада йде в «Прогноз» журналу («↔ можна на дд.мм»), шапку (K3) і Telegram.
 * Бюджет на місяць («Регулярні», вид «бюджет на місяць») прогноз раніше не бачив; тепер він тижневими планами до кінця місяця:
 * залишок бюджету (мінус уже витрачене в категорії цього місяця) ділиться на тижні пропорційно дням (з версії 0.5.21 весь залишок,
 * як у «Стані» бюджету, без обмеження нормою на дні, що лишились). Імпорт з банку такі плани не закриває: це не платіж, а межа,
 * що потроху витрачається; щодня вони перераховуються.
 */

/* ---------- «⏳ чекаємо»: гроші, які ще не прийшли (версія 0.9.0) ---------- */

const WAIT_PROP = 'wait_own';
/** Чиста функція: категорії надходжень, на які можна покластись: зарплата й усе, що щомісяця стоїть на «Регулярних» («мені винні» ні). → { категорія: true } */
function sureIn_(rules, types) {
  const out = { 'Зарплата': true };
  (rules || []).forEach(r => { if (r.on && !r.debt && !r.budget && (types || {})[r.cat] === T_IN) out[r.cat] = true; });
  return out;
}

/**
 * Ваші плани надходжень, яких немає на «Регулярних» (замовлення, борг, премія): статус «⏳ чекаємо», доки гроші не прийдуть. Раз на рядок: повернули «план»
 * (ви певні), і він лишається. rows міняє на місці. → скільки змінено
 */
function waitSync_(ss, rows, rules, types, today) {
  const sh = ss.getSheetByName(JOURNAL), dp = PropertiesService.getDocumentProperties(), sure = sureIn_(rules, types), seen = jsonProp_(dp, WAIT_PROP) || [];
  let n = 0, own = false;
  rows.forEach(o => {
    const id = String(o.ord || '');
    if (o.blank || !o.key || !id || !(Number(o.b) > 0) || (types || {})[o.c] !== T_IN || sure[o.c] || (o.bank && o.bank[0]) || [REG_TAG, DEBT_TAG, FOP_TAG, WORK_TAG].some(t => o.d.indexOf(t) === 0)) return;
    if (o.e === STATUS_WAIT && seen.indexOf(id) < 0) { seen.push(id); own = true; return; }     // ви самі поставили «чекаємо»: повернете «план», лишиться «план»
    if (!(o.e === STATUS_PLAN || (o.e === '' && o.key > today)) || seen.indexOf(id) >= 0) return;
    sh.getRange(o.row, colNum_(JC.status)).setValue(STATUS_WAIT);
    o.e = STATUS_WAIT; o.m = J_DONE_M; o.ai = 0; seen.push(id); n++;
  });
  if (n || own) dp.setProperty(WAIT_PROP, JSON.stringify(seen.slice(-200)));
  return n;
}

/** Чиста функція: усе, чого чекаємо: [{ name, date, sum, over (дата минула) }] за датою. «Мені винні» з «Регулярних»: увесь залишок; решта: рядки «⏳ чекаємо» журналу. */
function waitList_(rows, rules, state, today) {
  const out = (rules || []).filter(r => r.on && r.kind === RK.lent && !r.closed && (state[r.i] || {}).left !== 0).map(r => {
    const s = state[r.i] || {}, row = rows.filter(o => o.e === STATUS_WAIT && o.key && o.d.indexOf(REG_TAG + r.name + ':') === 0).sort((a, b) => (a.key < b.key ? -1 : 1))[0];
    return { name: r.name, date: row ? row.key : s.next || '', sum: round2_(s.left > 0 ? s.left : r.amt) };
  });
  rows.forEach(o => { if (o.e === STATUS_WAIT && o.key && o.d.indexOf(REG_TAG) !== 0) out.push({ name: waitName_(o), date: o.key, sum: round2_(Number(o.b) || 0) }); });
  return out.map(x => Object.assign(x, { over: !!x.date && x.date < today })).sort((a, b) => (a.date || '9') < (b.date || '9') ? -1 : 1);
}

/* ---------- що переносити ---------- */

/** Чиста функція: чи можна переносити плани правила. dict: { категорія: [тип, група] } */
function regFlex_(rule, dict) {
  if (rule.flexSet === REG_FLEX.yes) return true;
  if (rule.flexSet === REG_FLEX.no) return false;
  if (rule.kind === RK.owe || (rule.kind === RK.pay && rule.cat === REG_KIND_CAT[RK.owe])) return true;   // борг людині (і платежем «Повернення боргу»)
  if (rule.debt || rule.budget) return false;
  const d = (dict || {})[rule.cat] || [];
  return d[0] === T_SAVE || REG_FLEX_GROUPS.indexOf(d[1]) >= 0;
}

/** Чиста функція: o (рядок журналу, план) → чи можна його переносити. Регулярні: за правилом; ваші разові плани: так (крім боргів, податків, надходжень і відкладень). */
function planFlexFn_(rules, dict) {
  const by = {};
  (rules || []).forEach(r => { if (!(r.name in by)) by[r.name] = regFlex_(r, dict); });
  const tags = [BUD_TAG, DEBT_TAG, FOP_TAG];
  return o => {
    if (Number(o.ai) >= 0 || o.r === MINE_SET_ASIDE) return false;
    const d = String(o.d || '');
    if (d.indexOf(REG_TAG) === 0) { const n = planName_(o); return n in by ? by[n] : false; }
    if (tags.some(t => d.indexOf(t) === 0)) return false;
    return [T_DEBT, T_TAX].indexOf(o.i) < 0 && TYPES_IN.indexOf(o.i) < 0;
  };
}

/**
 * Чиста функція: що з гнучких планів перенести на наступну зарплату, щоб період не закінчувався в мінусі.
 * rows: readJournal_ (s, t, ai, aj, m, key, b, d, row); flex(o): чи можна переносити. Для кожного періоду з планами від сьогодні,
 * що закінчується в мінусі, коли наступний у плюсі: найменший гнучкий план, що покриває мінус сам, інакше найбільші по черзі,
 * поки не покриють мінус і поки наступний період лишається в плюсі.
 * → { moves: [{ o, to }], periods: [{ key, to, need, sum, items: [o] }] } (key і to: 'yyyy-MM-dd', to: наступна зарплата)
 */
function periodMoves_(rows, today, flex, tz) {
  const tot = {}, plans = [];
  rows.forEach(o => {
    const k = dateKey_(o.aj, tz);
    if (!/^\d{4}-\d\d-\d\d$/.test(k)) return;
    tot[k] = (tot[k] || 0) + (Number(o.s) || 0) - (Number(o.t) || 0) + (Number(o.ai) || 0);
    if (Number(o.m) === 1 && o.key) plans.push({ o: o, k: k });   // версія 0.5.28 (B-38): і плани з минулою датою (вони в нинішньому періоді)
  });
  const keys = Object.keys(tot).sort(), out = { moves: [], periods: [] };
  keys.forEach((k, i) => {
    const next = keys[i + 1], need = -tot[k];
    if (!next || !(need > 0.5) || !plans.some(p => p.k === k)) return;
    const room = tot[next];
    if (!(room > 0.5)) return;
    const cands = plans.filter(p => p.k === k && Number(p.o.b) > 0 && flex(p.o)).map(p => p.o)
      .sort((a, b) => Number(b.b) - Number(a.b) || (a.key < b.key ? -1 : a.key > b.key ? 1 : a.row - b.row));
    const one = cands.filter(o => Number(o.b) >= need - 0.5 && Number(o.b) <= room + 0.5).pop();
    const items = [];
    let sum = 0;
    if (one) { items.push(one); sum = Number(one.b); }
    else cands.forEach(o => { const a = Number(o.b); if (sum < need - 0.5 && sum + a <= room + 0.5) { items.push(o); sum += a; } });
    tot[k] += sum; tot[next] -= sum;
    items.forEach(o => out.moves.push({ o: o, to: next }));
    out.periods.push({ key: k, to: next, need: need, sum: sum, items: items });
  });
  return out;
}

/** Чиста функція: коротко для шапки (K3): перший період у мінусі. '' : усе гаразд. */
function forecastAdviceText_(mv) {
  const p = mv.periods[0];
  if (!p) return '';
  if (!p.items.length) return '↔ Переносити нічого: позначте плани «' + REG_FLEX.head.replace('↔ ', '') + '» на аркуші «' + REG_SHEET + '»';
  return '↔ Перенеси на ' + dd_(p.to) + ': ' + p.items.slice(0, 3).map(o => planName_(o) + ' ' + money0_(o.b).replace(' ₴', '')).join(', ') +
    (p.items.length > 3 ? ' … ще ' + (p.items.length - 3) : '') + (p.sum < p.need - 0.5 ? ' (усе одно бракує ' + money0_(p.need - p.sum) + ')' : '');
}

/** Порада на «Регулярних» (AQ…AR: коментар плану → «↔ можна на дд.мм», AQ2: коротко). Пише лише змінене. → periodMoves_ або null */
function forecastAdviceSync_(ss, rules, rows, today) {
  const sh = ss.getSheetByName(REG_SHEET);
  if (!sh || !regHasFlex_(sh)) return null;
  const tz = ss.getSpreadsheetTimeZone(), mv = periodMoves_(rows, today, planFlexFn_(rules, regDict_(ss).dict), tz);
  const n = REG_LAST - REG_FIRST + 1;
  const map = mv.moves.filter(x => x.o.d.indexOf(REG_TAG) === 0).slice(0, n).map(x => [x.o.d, '↔ можна на ' + dd_(x.to)]);
  const vals = map.concat(Array.from({ length: n - map.length }, () => ['', '']));
  const rng = sh.getRange(REG_FIRST, colNum_(REG_ADV.key), n, 2), was = rng.getValues().map(r => [String(r[0] || ''), String(r[1] || '')]);
  if (JSON.stringify(was) !== JSON.stringify(vals)) rng.setValues(vals);
  const text = forecastAdviceText_(mv), c = sh.getRange(REG_ADV_ROW, colNum_(REG_ADV.key));
  if (String(c.getValue() || '') !== text) c.setValue(text);
  return mv;
}

/**
 * Чиста функція: тижневі плани бюджетів на місяць до horizon. Цей місяць: бюджет мінус уже витрачене в категорії (факти й чернетки
 * з банку, як «Стан» бюджету; кілька бюджетів однієї категорії ділять витрачене пропорційно), з сьогодні до кінця місяця; далі повний
 * бюджет. Версія 0.5.21 (B-22, ваш варіант 1): без обмеження нормою на дні, що лишились (недовитрачене не вважається зекономленим,
 * тижні разом = «лишилось» у «Стані»); бюджет діє лише частину місяця («З» чи «До» посеред місяця): пропорційно дням, як і раніше.
 * Тижні з понеділка, сума пропорційно дням, останній тиждень добирає округлення.
 * → [{ key: '[Бюджет] Назва: тиждень з дд.мм', date, amount, cat, who }]
 */
function budWanted_(rules, rows, today, horizon) {
  const act = (rules || []).filter(r => r.budget && r.on && r.amt > 0 && (!r.to || r.to >= today)), out = [], ym = today.slice(0, 7), spent = [];
  if (!act.length) return out;
  const cats = act.map(r => r.cat);
  rows.forEach(o => {
    if (!o.key || o.key.slice(0, 7) !== ym || o.key > today || o.kind === K_FOP || cats.indexOf(o.c) < 0) return;
    const v = o.e === STATUS_DRAFT ? Math.max(0, -Number((o.bank || [])[2]) || Number(o.b) || 0) : Number(o.m) === 0 && !isPlan_(o.e) ? Number(o.o) || Number(o.b) || 0 : 0;
    if (v) spent.push({ c: o.c, g: o.g, v: v });
  });
  act.forEach(r => {
    const peers = act.filter(x => x.cat === r.cat && x.who === r.who).reduce((a, x) => a + x.amt, 0);
    const used = spent.filter(x => x.c === r.cat && (!r.who || x.g === r.who)).reduce((a, x) => a + x.v, 0) * r.amt / peers;
    for (let m = ym; m <= horizon.slice(0, 7); m = addDays_(lastDayOf_(m), 1).slice(0, 7)) {
      const m0 = m + '-01', from = [today, m0, r.from || ''].sort().pop(), to = [lastDayOf_(m), horizon].concat(r.to ? [r.to] : []).sort()[0];
      if (from > to) continue;
      const share = r.amt * (dayDiff_(to, from) + 1) / Number(lastDayOf_(m).slice(8)), whole = (!r.from || r.from <= m0) && to === lastDayOf_(m);
      const left = Math.round(m === ym ? (whole ? r.amt - used : Math.min(r.amt - used, share)) : whole ? r.amt : share);
      if (left < 1) continue;
      const segs = [];
      for (let d = from; d <= to;) {
        const mon = regMonday_(d), e = [addDays_(mon, 6), to].sort()[0];
        segs.push({ s: d, e: e, k: [mon, m0].sort().pop() });
        d = addDays_(e, 1);
      }
      const days = dayDiff_(to, from) + 1;
      let given = 0;
      segs.forEach((g, i) => {
        const a = i === segs.length - 1 ? left - given : Math.round(left * (dayDiff_(g.e, g.s) + 1) / days);
        given += a;
        if (a >= 1) out.push({ key: BUD_TAG + r.name + ': тиждень з ' + dd_(g.k), date: g.s, amount: a, cat: r.cat, who: r.who || '' });
      });
    }
  });
  return out;
}

/** Тижневі плани бюджетів у журналі: оновлює свої, минулі прибирає. → { added, updated, removed } */
function budPlansSync_(ss, rules, rows, today, horizon) {
  const mine = rows.filter(o => o.e === STATUS_REG && o.d.indexOf(BUD_TAG) === 0);
  const want = budWanted_(rules, rows, today, horizon);
  if (!want.length && !mine.length) return { added: 0, updated: 0, removed: 0 };
  return tagPlansSync_(ss, BUD_TAG, want, rows, mine.filter(o => o.key < today).map(o => o.d));
}

/** Чиста функція: план-бюджет (не платіж: не в «сьогодні за планом», «план настав», календарі). */
function isBudPlan_(o) { return String(o && o.d || '').indexOf(BUD_TAG) === 0; }
