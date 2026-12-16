// Скільки скрипт читає й пише в таблицю на кожному етапі (фаза 0 оптимізації). Великий вигаданий журнал, той самий сценарій,
// що й у страховці test/test_golden.js. Це обсяг роботи, а не секунди Google: секунди показує «🩺 Стан таблиці», «⏱ Швидкість».
// node tools/perf_count.js          таблиця
// node tools/perf_count.js --json   те саме для порівняння «до й після»
const kit = require('../test/perfkit');
const b = kit.bigEnv(), C = kit.instrument(b.env), rows = [];
kit.SCENARIO.forEach(s => {
  const m = kit.measure(C, () => s.run(b));
  kit.recalc(b.env);
  rows.push({ stage: s.name, reads: m.reads, readCells: m.readCells, writes: m.writes, writeCells: m.writeCells, one: m.one, journal: m.journal, props: m.props, fetch: m.fetch, probes: m.probes });
});
if (process.argv.indexOf('--json') >= 0) { console.log(JSON.stringify({ rows: b.rows, stages: rows })); process.exit(0); }
const k = x => (x >= 1000 ? (Math.round(x / 100) / 10).toFixed(1).replace('.', ',') + ' тис.' : String(x));
const pad = (s, n) => String(s).padEnd(n), lp = (s, n) => String(s).padStart(n);
console.log('Журнал: ' + b.rows + ' рядків (вигадані дані). Увесь журнал: ' + k(3000 * 37) + ' клітинок; читається лише зайнята частина із запасом\n');
// «журнал»: скільки разів скрипт читав журнал; «чи порожньо»: скільки з читань це запитання до таблиці «нижче порожньо?» (без клітинок, версія 0.5.24)
console.log(pad('Етап', 30) + lp('читань', 8) + lp('клітинок', 12) + lp('записів', 9) + lp('клітинок', 12) + lp('по одній', 10) + lp('журнал', 8) + lp('чи порожньо', 13) + lp('властивості', 13));
rows.forEach(r => console.log(pad(r.stage, 30) + lp(r.reads, 8) + lp(k(r.readCells), 12) + lp(r.writes, 9) + lp(k(r.writeCells), 12) + lp(r.one, 10) + lp(r.journal, 8) + lp(r.probes, 13) + lp(r.props, 13)));
