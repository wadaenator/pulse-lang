// Same gardens, same brain, two schedulers.
const fs = require('fs'), { compile } = require('./compiler'), { Runtime } = require('./runtime'), { World } = require('./world');
const prog = compile(fs.readFileSync(__dirname + '/brain.pulse', 'utf8')), N = +process.argv[2] || 200, LIMIT = 120000;
const q = (a, p) => a[Math.min(a.length - 1, Math.floor(a.length * p))], res = {};
for (const policy of ['deadline', 'arrival']) {
  const R = { met: 0, dodged: 0, react: [], life: [], alive: 0, lives: 0, mice: 0, cause: {}, late: 0, ran: 0, dropped: 0, busy: 0, time: 0, reflexLate: 0, reflexRan: 0 };
  for (let s = 1; s <= N; s++) {
    const w = new World(prog, { Runtime, policy, seed: s * 7919 }); while (!w.dead && w.ms < LIMIT) w.step();
    R.met += w.met; R.dodged += w.dodged; R.react.push(...w.react); R.life.push(w.ms / 1000); R.alive += !w.dead; R.lives += w.lives; R.mice += w.mice; for (const k in w.cause) R.cause[k] = (R.cause[k] || 0) + w.cause[k];
    const t = w.rt.stats; R.late += t.late; R.ran += t.ran; R.dropped += t.dropped; R.busy += t.busy / 1000; R.time += w.ms; for (const h of [prog.id('Fear', 'loom'), prog.id('Motor', 'escape')]) { R.reflexLate += t.lateBy[h]; R.reflexRan += t.ranBy[h]; }
  }
  R.react.sort((a, b) => a - b); R.life.sort((a, b) => a - b);
  res[policy] = { runs: N, dodgedPct: +(100 * R.dodged / R.met).toFixed(1), met: R.met, survivedAll: R.alive, medianLifeS: q(R.life, .5), livesLeft: +(R.lives / N).toFixed(2), reactMs: { p50: q(R.react, .5), p99: q(R.react, .99), max: R.react[R.react.length - 1], n: R.react.length }, reflexLatePct: +(100 * R.reflexLate / R.reflexRan).toFixed(3), dropped: R.dropped, chipBusyPct: +(100 * R.busy / R.time).toFixed(1), mice: R.mice, cause: R.cause };
}
fs.writeFileSync(__dirname + '/results.json', JSON.stringify(res, null, 1)); console.log(JSON.stringify(res, null, 1));
