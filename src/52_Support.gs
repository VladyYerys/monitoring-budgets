/** 52_Support.gs: дозволи Google на старті й «📋 Скопіювати для підтримки» (версія 0.6.0). */

/*
 * Дозволи: на екрані згоди Google кожен дозвіл має свою галочку, і людина може якусь зняти. Тоді скрипт падає посеред роботи незрозумілою
 * помилкою. Тож «🚀 Підключення» спершу питає Google, чи дано все, і пояснює, чого бракує й навіщо воно.
 * Текст для підтримки: версії, модулі, розклади, помилки, скільки рядків. Без сум, назв, номерів карток і токенів: supScrub_ прибирає їх і з текстів
 * помилок. Нічого нікуди не надсилається: людина копіює текст і сама вирішує, кому його дати.
 */

/** Навіщо кожен дозвіл. Ключ: кінець адреси дозволу Google. */
const PERMS = {
  spreadsheets: 'Google Таблиці: сама ця таблиця',
  drive: 'Google Диск: нічні копії й виписки з папки',
  'script.external_request': 'Підключення до зовнішньої служби: Mono, ПриватБанк, Telegram',
  'script.scriptapp': 'Робота без вас: імпорт за розкладом і ранковий графік',
  'script.container.ui': 'Вікна й бічна панель у таблиці',
  calendar: 'Google Календар: лише для модуля «Календар платежів»',
  documents: 'Google Документи: лише для радника Gemini',
};

/** Чого Google не дозволив. null: дозволено все (чи дізнатись не можна), інакше { url: екран згоди, names: [навіщо потрібне те, чого бракує] }. */
function permsMissing_() {
  try {
    if (typeof ScriptApp.getAuthorizationInfo !== 'function') return null;
    const info = ScriptApp.getAuthorizationInfo(ScriptApp.AuthMode.FULL);
    if (info.getAuthorizationStatus() === ScriptApp.AuthorizationStatus.NOT_REQUIRED) return null;
    let got = null, url = '';
    try { got = Array.from(info.getAuthorizedScopes()).map(String); } catch (e) { got = null; }          // список дозволів віддає не кожен акаунт: тоді без назв
    try { url = String(info.getAuthorizationUrl() || ''); } catch (e) { url = ''; }
    return { url: /^https:\/\//.test(url) ? url : '', names: got ? Object.keys(PERMS).filter(k => !got.some(g => (g.split('/auth/')[1] || (/\/calendar\/feeds/.test(g) ? 'calendar' : '')) === k)).map(k => PERMS[k]) : [] };   // у Календаря є ще давня адреса
  } catch (e) { return null; }
}

/** Бракує дозволів: пояснити й дати посилання на екран згоди. → true, якщо далі йти нема з чим */
function permsAsk_(title) {
  const p = permsMissing_();
  if (!p) return false;
  const what = 'Google дав не всі дозволи: на екрані згоди лишилась знята галочка.', why = p.names.length ? 'Бракує: ' + p.names.join('; ') + '.' : '';
  const next = 'поставте всі галочки, натисніть «Продовжити», а тоді знову «🚀 Підключення».', safe = 'Код працює лише у вашому Google-акаунті: ні автор, ні хтось інший ваших даних не бачить.';
  try {
    SpreadsheetApp.getUi().showModalDialog(HtmlService.createHtmlOutput('<div style="font:14px/1.5 Arial,sans-serif"><p>⚠️ <b>' + what + '</b></p>' + (why ? '<p>' + esc_(why) + '</p>' : '') +
      '<p>' + (p.url ? link_(p.url, 'Відкрийте екран згоди ще раз') : 'Відкрийте екран згоди ще раз') + ', ' + next + '</p><p style="color:#5f6368">' + safe + '</p></div>').setWidth(520).setHeight(300), title);
  } catch (e) {                                                          // знято саме «вікна»: лишається просте повідомлення або екран Google
    try { if (typeof ScriptApp.requireAllScopes === 'function') ScriptApp.requireAllScopes(ScriptApp.AuthMode.FULL); } catch (x) { /* покаже наступне повідомлення */ }
    try { const ui = SpreadsheetApp.getUi(); ui.alert(title, what + (why ? '\n' + why : '') + '\nВідкрийте екран згоди ще раз' + (p.url ? ': ' + p.url : '') + '\n' + next + '\n' + safe, ui.ButtonSet.OK); } catch (x) { /* без інтерфейсу */ }
  }
  return true;
}

/* ---------- текст для підтримки ---------- */

/** Чиста функція: прибрати з тексту помилки те, що може бути особистим: адреси, токени, пошту, суми, довгі номери, назви в лапках (крім наших аркушів). */
function supScrub_(s, keep) {
  return String(s === null || s === undefined ? '' : s).replace(/<[^>]+>/g, ' ').replace(/https?:\/\/\S+/g, '(адреса)').replace(/\S+@\S+/g, '(пошта)').replace(/[A-Za-z0-9_:\-]{24,}/g, '•••')
    .replace(/«([^«»]*)»/g, (x, t) => ((keep || []).indexOf(t) >= 0 ? x : '«…»')).replace(/[−-]?\d[\d  ]*(?:[.,]\d+)?\s*(?:₴|грн)/g, '# ₴').replace(/\*?\d{4,}/g, '#').replace(/\s+/g, ' ').trim().slice(0, 220);
}

/** Стан таблиці словами для того, хто допомагатиме. Лише версії, розклади, модулі, помилки й кількості. */
function supportText_(ss) {
  const dp = PropertiesService.getDocumentProperties(), up = PropertiesService.getUserProperties(), tz = ss.getSpreadsheetTimeZone(), out = [];
  const at = t => (t && isFinite(new Date(t).getTime()) ? Utilities.formatDate(new Date(t), tz, 'dd.MM HH:mm') : 'ще не було'), clean = s => supScrub_(s, SHEET_ORDER.concat(MODS.map(m => m.name))), yes = x => (x ? 'так' : 'ні');
  const add = (name, fn) => { let t; try { t = fn(); } catch (e) { t = 'не прочиталось: ' + clean(e && e.message || e); } if (t) out.push(name + ': ' + t); };
  out.push(APP_NAME + ' ' + TEMPLATE_VERSION + ', таблиця ' + (dp.getProperty('schema_v') || 0) + ' з ' + schemaLast_() + ', ' + Utilities.formatDate(new Date(), tz, 'dd.MM.yyyy HH:mm'));
  add('Таблиця', () => 'регіон ' + (typeof ss.getSpreadsheetLocale === 'function' ? ss.getSpreadsheetLocale() : '?') + ', пояс ' + tz + ', роздільник «' + fsep_(ss) + '»');
  add('Дозволи Google', () => { const p = permsMissing_(); return p ? 'бракує' + (p.names.length ? ': ' + p.names.map(x => x.split(':')[0]).join(', ') : '') : 'усі'; });
  add('Розклади', () => { const n = {}; ScriptApp.getProjectTriggers().forEach(t => { const h = t.getHandlerFunction(); n[h] = (n[h] || 0) + 1; }); return Object.keys(n).sort().map(h => h + ' ' + n[h]).join(', ') || 'жодного'; });
  add('Модулі', () => MODS.map(m => (modOn_(m.id) ? '+' : '−') + m.id).join(' '));
  add('Сповіщення', () => { const s = ntSet_(ss); return s.mode + ' ' + ntHour_(s.hour) + ', коли горить: ' + yes(s.voice) + '; Telegram: ' + yes(tgConnected_()) + '; останнє: ' + (clean(dp.getProperty('nt_last')) || 'ще не було'); });
  add('Графік не вийшов', () => { const l = tgpLast_(dp); return l && l.bad ? at(l.bad.t) + ' ' + l.bad.id + ': ' + clean(l.bad.err) : ''; });
  add('Банк', () => 'Mono ' + yes(up.getProperty('mono_token')) + ', Приват ' + yes(up.getProperty('pb_token')) + ', рахунків у таблиці ' + accList_(ss).length + '; останній вдалий імпорт ' + at(dp.getProperty('bank_last_ok')));
  add('Помилка банку', () => (dp.getProperty('bank_last_error') && (dp.getProperty('bank_last_error_at') || '') >= (dp.getProperty('bank_last_ok') || '') ? at(dp.getProperty('bank_last_error_at')) + ' ' + clean(dp.getProperty('bank_last_error')) : ''));
  add('Імпорти за розкладом', () => impHist_(null).slice(-6).map(h => at(h.t) + (h.ok ? ' ✓' : ' ✗ ' + clean(h.msg))).join('; '));
  add('Запуски', () => [['sort', 'порядок'], ['import', 'імпорт'], ['backup', 'копія']].map(x => { const b = readBeat_(x[0]); return b ? x[1] + ' ' + at(b.t) + (b.ok ? ' ✓' : ' ✗ ' + clean(b.msg)) : ''; }).filter(Boolean).join('; '));
  add('Оновлення зупинилось', () => { const f = jsonProp_(dp, 'schema_fail'); return f ? 'до ' + f.to + ': ' + clean(f.msg) : ''; });
  add('Нова версія', () => { const v = jsonProp_(dp, 'ver_info'); return v ? (verNewer_(v) ? 'вийшла ' + clean(v.version) : 'немає') + (v.err ? ', перевірка: ' + clean(v.err) : '') : ''; });
  add('«Перевірка»', () => { const c = checkState_(ss); return c.none ? 'аркуша немає' : c.bad.length ? c.bad.map(x => x.split('»: ')[0].replace(/^«/, '')).join('; ') : 'усе OK'; });
  add('Рядків', () => 'журнал ' + readJournal_(ss).filter(o => !o.blank).length + ' з ' + (J_LAST - J_FIRST + 1) + ', «' + REG_SHEET + '» ' + (ss.getSheetByName(REG_SHEET) ? regOwn_(ss).length : 0) + ' з ' + (REG_LAST - REG_FIRST + 1));
  add('Швидкість', () => perfStatusLines_(ss).map(x => x.replace(/<[^>]+>/g, '')).join(' | '));
  return out.join('\n');
}

/** Кнопка для вікна «🩺 Стан таблиці» (HTML). */
function supportButton_(ss) {
  return '<button style="font:14px Arial,sans-serif;padding:6px 12px;cursor:pointer" onclick="supCopy()">📋 Скопіювати для підтримки</button> <span id="supok" style="color:#5f6368">версії, модулі, розклади й помилки; без сум, назв і токенів</span>' +
    '<textarea id="sup" readonly rows="6" style="display:none;width:100%;margin-top:8px;font:11px monospace">' + esc_(supportText_(ss)) + '</textarea>' +
    '<script>function supCopy(){var t=document.getElementById("sup"),s=document.getElementById("supok");function ok(){s.textContent="✓ Скопійовано. Вставте в чат підтримки."}' +
    'function fb(){t.style.display="block";t.select();var d=false;try{d=document.execCommand("copy")}catch(e){}if(d)ok();else s.textContent="Виділено нижче: натисніть Cmd+C або Ctrl+C"}' +
    'try{navigator.clipboard.writeText(t.value).then(ok,fb)}catch(e){fb()}}</script>' +
    '<br><span style="color:#5f6368">Куди писати: </span>' + link_(HELP_URL, HELP_NAME) + '.';
}
