// Builds the sources of the timing firmwares from every passing solution (plus the reference solutions).
// C and Pulse go into one RP2350 firmware (each solution its own translation unit); Python into frozen MicroPython modules.
const fs = require('fs'), path = require('path');
const ROUND = process.env.ROUND || '1';
const { ALL, trace, expected } = require('../harness/tasks'), { run: hostRun } = require('../harness/exec');
const T = ALL.filter(t => ROUND === '2' ? /^R/.test(t.id) : !/^R/.test(t.id));
const PULSE = require('path').join(__dirname, '..', '..'), { compile, toC } = require(PULSE + '/compiler.js'), targets = require(PULSE + '/targets.js');
const N_EV = 1000, LOOPS = 5;
const ROOT = path.join(__dirname, '..'), OUT = path.join(__dirname, ROUND === '2' ? 'gen2' : 'gen'); fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT + '/c', { recursive: true }); fs.mkdirSync(OUT + '/mp', { recursive: true });
// passing solutions: final passing file of each agent and task
const sols = [];
for (const f of fs.readdirSync(ROOT + '/logs')) {
  const who = f.replace('.jsonl', ''), mm = who.match(ROUND === '2' ? /^r2-(haiku|sonnet|opus)-(pulse|c|python)$/ : /^(haiku|sonnet|opus)_(pulse|c|python)$/);
  if (!mm) continue; const [, model, lang] = mm;
  for (const r of fs.readFileSync(ROOT + '/logs/' + f, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse)) if (r.pass) {
    const ext = { pulse: '.pulse', c: '.c', python: '.py' }[lang];
    sols.push({ model, lang, task: r.task, src: fs.readFileSync(`${ROOT}/snapshots/${who}/${r.task}_try${r.attempt}${ext}`, 'utf8') });
  }
}
for (const t of T) for (const [lang, ext] of [['pulse', 'pulse'], ['c', 'c'], ['python', 'py']]) sols.push({ model: 'reference', lang, task: t.id, src: fs.readFileSync(`${ROOT}/golden/${t.id}.${ext}`, 'utf8') });
// truncated traces and the action count expected for them (LOOPS replays, each shifted in time)
const tr = {}, want = {};
for (const t of T) {
  const ev = trace(t).slice(0, N_EV); tr[t.id] = ev;
  const span = ev[ev.length - 1][0] + 1000; let n = 0, sum = 0; const all = [];
  for (let L = 0; L < LOOPS; L++) for (const [tt, m, a] of ev) all.push([tt + L * span, m, a]);
  t.ref(all, (tt, a, v) => { n++; sum = (sum * 31 + t.acts.indexOf(a) * 7 + v) | 0; });
  want[t.id] = { n, sum, span };
}
// events: C table per task, in a separate file
let evc = '#include <stdint.h>\n#include "ev.h"\n', evh = 'typedef struct { int32_t t; int8_t m; int32_t a[3]; } Ev;\n';
for (const t of T) {
  evc += `const Ev ev_${t.id}[${tr[t.id].length}] = {${tr[t.id].map(([tt, m, a]) => `{${tt},${t.msgs.findIndex(x => x.name === m)},{${a.concat([0, 0, 0]).slice(0, 3).join(',')}}}`).join(',')}};\n`;
  evh += `extern const Ev ev_${t.id}[${tr[t.id].length}];\n`;
}
fs.writeFileSync(OUT + '/c/ev.c', evc); fs.writeFileSync(OUT + '/c/ev.h', evh);
fs.writeFileSync(OUT + '/c/bench.h', '#include <stdint.h>\nvoid act(int action, int32_t value);\nvoid handle(int msg, const int32_t *a, int32_t now);\n');
const looped = {}; for (const t of T) { const ev = tr[t.id], span = want[t.id].span, all = []; for (let L = 0; L < LOOPS; L++) for (const [tt, m, a] of ev) all.push([tt + L * span, m, a]); looped[t.id] = all; }
function wantFor(s, t) { const got = hostRun(s.lang, s.src, t, looped[t.id]); let n = 0, sum = 0; for (const [, a, v] of got) { n++; sum = (sum * 31 + t.acts.indexOf(a) * 7 + v) | 0; } return { n, sum: sum >>> 0 }; }
const entries = [];
let k = 0;
for (const s of sols.filter(s => s.lang !== 'python')) {
  const t = T.find(x => x.id === s.task), name = `p${k++}`, defs = t.msgs.map((m, i) => `#define MSG_${m.name.toUpperCase()} ${i}`).concat(t.acts.map((a, i) => `#define ACT_${a.toUpperCase()} ${i}`)).join('\n');
  const common = `#include <stdint.h>\n#include "ev.h"\n#include "timing.h"\nstatic uint32_t bench_n__, bench_s__;\nstatic void bench_note__(int a, int32_t v) { bench_n__++; bench_s__ = bench_s__ * 31u + (uint32_t)(a * 7 + v); }\n`;
  const runner = (call) => `void run_${name}(Result *r) {\n  const Ev *ev = ev_${t.id}; int n = ${tr[t.id].length};\n  uint32_t worst = 0; uint64_t total = 0;\n  for (int L = 0; L < ${LOOPS}; L++) for (int i = 0; i < n; i++) {\n    int32_t now = ev[i].t + L * ${want[t.id].span}; int32_t a[4] = { ev[i].a[0], ev[i].a[1], ev[i].a[2], 0 };\n    uint32_t s = save_and_disable_interrupts(); uint32_t c0 = cycles();\n    ${call}\n    uint32_t d = cycles() - c0; restore_interrupts(s); total += d; if (d > worst) worst = d;\n  }\n${s.lang === 'pulse' ? `  advance((int64_t)(${LOOPS} * ${want[t.id].span} + 10000) * 1000);\n` : ''}  r->worst = worst; r->total = total; r->events = ${LOOPS} * n; r->acts = bench_n__; r->sum = bench_s__;\n}\n`;
  let c;
  if (s.lang === 'c') {
    c = `${defs}\n#include <stdlib.h>\n#include <string.h>\n#define act act_${name}\n#define handle handle_${name}\n${common}void act(int a, int32_t v) { bench_note__(a, v); }\n#include "sol_${name}.inc"\n${runner('handle(ev[i].m, a, now);')}`;
    fs.writeFileSync(`${OUT}/c/sol_${name}.inc`, s.src.replace(/#include\s+"bench.h"/, '#include "bench.h"'));
  } else {
    let prog; try { prog = compile(s.src, { target: targets['rp2350-arm'], acts: t.acts }); } catch (e) { console.log('skip', s.model, s.task, e.message); continue; }
    const hid = t.msgs.map(m => prog.handlers.find(h => h.m === m.name).id);
    c = `#define table table_${name}\n#define box_size box_size_${name}\n${toC(prog, s.src)}\n${common}#define PULSE_ACT(tt, act, v) bench_note__((act), (v))\n#define PULSE_BEGIN() do { } while (0)\n#define PULSE_END(h) do { } while (0)\n#include "pulse_sched.h"\nstatic const int HID[] = {${hid.join(',')}};\n${runner('advance((int64_t)now * 1000); put(HID[ev[i].m], a, (int64_t)now * 1000);')}`;
  }
  fs.writeFileSync(`${OUT}/c/${name}.c`, c);
  entries.push({ name, lang: s.lang, model: s.model, task: s.task, want: wantFor(s, t) });
}
fs.writeFileSync(OUT + '/c/progs.h', entries.map(e => `void run_${e.name}(Result *);`).join('\n') + `\nstatic const struct { void (*run)(Result *); const char *lang, *model, *task; uint32_t want_n, want_sum; } PROGS[] = {\n${entries.map(e => `  {run_${e.name}, "${e.lang}", "${e.model}", "${e.task}", ${e.want.n}u, ${e.want.sum}u},`).join('\n')}\n};\n`);
// MicroPython: one module per solution, one module per trace
const mp = [];
for (const t of T) {
  const b = Buffer.alloc(tr[t.id].length * 18); tr[t.id].forEach(([tt, m, a], i) => { b.writeInt32LE(tt, i * 18); b.writeInt8(t.msgs.findIndex(x => x.name === m), i * 18 + 4); b.writeInt8(t.msgs.length, i * 18 + 5); for (let j = 0; j < 3; j++) b.writeInt32LE(a[j] || 0, i * 18 + 6 + j * 4); });
  fs.writeFileSync(`${OUT}/mp/tr_${t.id}.py`, `N = ${tr[t.id].length}\nNF = ${JSON.stringify(t.msgs.map(m => m.fields.length))}\nMSGS = ${JSON.stringify(t.msgs.map(m => m.name))}\nACTS = ${JSON.stringify(t.acts)}\nSPAN = ${want[t.id].span}\nWANT_N = ${want[t.id].n}\nWANT_SUM = ${want[t.id].sum >>> 0}\nDATA = b'${[...b].map(x => '\\x' + x.toString(16).padStart(2, '0')).join('')}'\n`);
}
let j = 0;
for (const s of sols.filter(s => s.lang === 'python')) { const n = `s${j++}`; fs.writeFileSync(`${OUT}/mp/${n}.py`, 'act = None\n' + s.src); mp.push({ n, model: s.model, task: s.task, want: wantFor(s, T.find(x => x.id === s.task)) }); }
fs.writeFileSync(OUT + '/mp/progs.py', 'PROGS = ' + JSON.stringify(mp.map(m => [m.n, m.model, m.task, m.want.n, m.want.sum])) + '\n');
console.log('C/Pulse programs:', entries.length, 'Python:', mp.length);
