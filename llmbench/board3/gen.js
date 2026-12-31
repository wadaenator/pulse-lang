// Round 3 board build: every passing two-core solution (and the references), C and Pulse in one firmware, Python in another.
// C: handle() on core 0 at the recorded times, core1_main() on core 1. Pulse: one scheduler per core (pulse_sched_mc.h).
// Each act is timed against the message that caused it; values and order are checked against the reference.
const fs = require('fs'), path = require('path');
const PULSE = path.join(__dirname, '..', '..', 'pulse'), { compile, toC } = require(PULSE + '/compiler.js'), targets = require(PULSE + '/targets.js');
const { ALL, trace, expected } = require('../harness/tasks');
const ROOT = path.join(__dirname, '..'), OUT = path.join(__dirname, 'gen'), T = ALL.filter(t => t.mc && !t.r4);
fs.mkdirSync(OUT + '/c', { recursive: true }); fs.mkdirSync(OUT + '/mp', { recursive: true });
const sols = [];
for (const t of T) for (const [lang, ext] of [['pulse', 'pulse'], ['c', 'c'], ['python', 'py']]) sols.push({ model: 'reference', lang, task: t.id, src: fs.readFileSync(`${ROOT}/golden/${t.id}.${ext}`, 'utf8') });
for (const f of fs.readdirSync(ROOT + '/logs')) {
  const mm = f.match(/^r3-(haiku|sonnet|opus)-(pulse|c|python)\.jsonl$/); if (!mm) continue; const [, model, lang] = mm;
  for (const l of fs.readFileSync(ROOT + '/logs/' + f, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse)) if (l.pass) {
    const snap = `${ROOT}/snapshots/r3-${model}-${lang}/${l.task}_try${l.attempt}.${lang === 'python' ? 'py' : lang}`;
    sols.push({ model, lang, task: l.task, src: fs.readFileSync(fs.existsSync(snap) ? snap : l.file, 'utf8') });
  }
}
// task tables
let tc = '#include <stdint.h>\n#include "tasks.h"\n', th = 'typedef struct { int64_t t; int8_t m; int32_t a[3]; } Ev;\ntypedef struct { int64_t t; int8_t act; int32_t v; } Want;\n';
for (const t of T) {
  const ev = trace(t), want = expected(t), lim = t.acts.map(a => Math.round(1000 * (t.actFrom ? t.msgs.find(m => m.name === t.actFrom[a]).response : t.msgs[0].response)));
  tc += `const Ev ev_${t.id}[${ev.length}] = {\n${ev.map(([tt, m, a]) => `{${Math.round(tt * 1000)},${t.msgs.findIndex(x => x.name === m)},{${a.concat([0, 0, 0]).slice(0, 3).join(',')}}}`).join(',\n')}};\n`;
  tc += `const Want want_${t.id}[${want.length}] = {\n${want.map(([tt, a, v]) => `{${Math.round(tt * 1000)},${t.acts.indexOf(a)},${v}}`).join(',\n')}};\nconst int32_t lim_${t.id}[${lim.length}] = {${lim.join(',')}};\n`;
  th += `extern const Ev ev_${t.id}[${ev.length}];\nextern const Want want_${t.id}[${want.length}];\nextern const int32_t lim_${t.id}[${lim.length}];\n#define N_EV_${t.id} ${ev.length}\n#define N_WANT_${t.id} ${want.length}\n#define N_ACTS_${t.id} ${t.acts.length}\n`;
}
fs.writeFileSync(OUT + '/c/tasks.c', tc); fs.writeFileSync(OUT + '/c/tasks.h', th);
const entries = []; let k = 0;
for (const s of sols.filter(s => s.lang !== 'python')) {
  const t = T.find(x => x.id === s.task), n = `p${k++}`;
  if (s.lang === 'c') {
    const hdr = t.msgs.map((m, i) => `#define MSG_${m.name.toUpperCase()} ${i}`).concat(t.acts.map((a, i) => `#define ACT_${a.toUpperCase()} ${i}`)).join('\n');
    fs.writeFileSync(`${OUT}/c/${n}.c`, `#include <stdint.h>\n#include <stdlib.h>\n#include <string.h>\n${hdr}\n#define handle ${n}_handle\n#define core1_main ${n}_core1\nvoid handle(int msg, const int32_t *a, int32_t now);\nvoid core1_main(void);\nvoid act(int action, int32_t value);\nvoid bench_send(uint32_t v);\nint bench_recv(uint32_t *v);\nvoid bench_lock(void); void bench_unlock(void);\nuint32_t bench_time_us(void);\n#define main ${n}_unused_main\n/* ---- solution: ${s.model}, ${s.task} ---- */\n${s.src.replace(/#include\s+"bench\.h"/g, '')}\n`);
    entries.push({ n, s, kind: 'c' });
  } else {
    const prog = compile(s.src, { target: targets['rp2350-arm'], acts: t.acts });
    const hid = t.msgs.map(m => prog.handlers.find(h => h.m === m.name).id);
    let c = toC(prog, s.src).replace(/#define N_CORES 1/, '#define N_CORES 2');
    fs.writeFileSync(`${OUT}/c/${n}.c`, `#include <stdint.h>\nvoid act(int action, int32_t value);\nvoid bench_lock(void); void bench_unlock(void);\n#define PULSE_ACT(t, a, v) act((a), (v))\n#define PULSE_BEGIN() do { } while (0)\n#define PULSE_END(h) do { } while (0)\n${process.env.PLANNED ? '' : 'uint32_t bench_time_us(void);\n#define PULSE_NOW() ((int64_t)bench_time_us())\n'}#define PULSE_LOCK() bench_lock()\n#define PULSE_UNLOCK() bench_unlock()\n#define table table_${n}\n#define box_size box_size_${n}\n${c}\n#include "pulse_sched_mc.h"\nstatic const int HID[] = {${hid.join(',')}};\nvoid ${n}_reset(void) { sched_reset(); }\nvoid ${n}_post(int msg, const int32_t *a3, int64_t t) { i32 a[4] = { a3[0], a3[1], a3[2], 0 }; put_from(0, HID[msg], a, t); }\nvoid ${n}_adv(int core, int64_t T) { advance_core(core, T); }\n`);
    entries.push({ n, s, kind: 'pulse' });
  }
}
fs.writeFileSync(OUT + '/c/progs.h', `#include "tasks.h"\n${entries.map(e => e.kind === 'c' ? `void ${e.n}_handle(int, const int32_t *, int32_t); void ${e.n}_core1(void);` : `void ${e.n}_reset(void); void ${e.n}_post(int, const int32_t *, int64_t); void ${e.n}_adv(int, int64_t);`).join('\n')}
typedef struct { const char *lang, *model, *task; void (*handle)(int, const int32_t *, int32_t); void (*core1)(void); void (*reset)(void); void (*post)(int, const int32_t *, int64_t); void (*adv)(int, int64_t); const Ev *ev; int n_ev; const Want *want; int n_want; const int32_t *lim; int n_acts; } Prog;
static const Prog PROGS[] = {
${entries.map(e => { const t = e.s.task; const tail = `ev_${t}, N_EV_${t}, want_${t}, N_WANT_${t}, lim_${t}, N_ACTS_${t}`; return e.kind === 'c' ? `  {"c", "${e.s.model}", "${t}", ${e.n}_handle, ${e.n}_core1, 0, 0, 0, ${tail}},` : `  {"pulse", "${e.s.model}", "${t}", 0, 0, ${e.n}_reset, ${e.n}_post, ${e.n}_adv, ${tail}},`; }).join('\n')}
};
#define N_PROGS ${entries.length}
`);
// MicroPython
const mp = []; let j = 0;
for (const s of sols.filter(s => s.lang === 'python')) { const n = `s${j++}`; fs.writeFileSync(`${OUT}/mp/${n}.py`, 'act = send = recv = lock = time_us = None\n' + s.src); mp.push([n, s.model, s.task]); }
for (const t of T) {
  const ev = trace(t), want = expected(t), b = Buffer.alloc(ev.length * 20), w = Buffer.alloc(want.length * 9);
  ev.forEach(([tt, m, a], i) => { b.writeInt32LE(Math.round(tt * 1000), i * 20); b.writeInt32LE(t.msgs.findIndex(x => x.name === m), i * 20 + 4); for (let q = 0; q < 3; q++) b.writeInt32LE(a[q] || 0, i * 20 + 8 + q * 4); });
  want.forEach(([tt, a, v], i) => { w.writeInt32LE(Math.round(tt * 1000), i * 9); w.writeInt8(t.acts.indexOf(a), i * 9 + 4); w.writeInt32LE(v, i * 9 + 5); });
  const hex = x => [...x].map(c => '\\x' + c.toString(16).padStart(2, '0')).join('');
  const lim = t.acts.map(a => Math.round(1000 * (t.actFrom ? t.msgs.find(m => m.name === t.actFrom[a]).response : t.msgs[0].response)));
  fs.writeFileSync(`${OUT}/mp/tr_${t.id}.py`, `N = ${ev.length}\nNW = ${want.length}\nMSGS = ${JSON.stringify(t.msgs.map(m => m.name))}\nNF = ${JSON.stringify(t.msgs.map(m => m.fields.length))}\nACTS = ${JSON.stringify(t.acts)}\nLIM = ${JSON.stringify(lim)}\nEV = b'${hex(b)}'\nWANT = b'${hex(w)}'\n`);
}
fs.writeFileSync(OUT + '/mp/progs.py', 'PROGS = ' + JSON.stringify(mp) + '\n');
fs.copyFileSync(__dirname + '/mp_main.py', OUT + '/mp/main.py');
const files = fs.readdirSync(OUT + '/mp').filter(f => f.endsWith('.py') && f !== 'manifest.py').sort();
fs.writeFileSync(OUT + '/mp/manifest.py', `include("$(PORT_DIR)/boards/manifest.py")\nfreeze(".", ${JSON.stringify(files).replace('[', '(').replace(']', ')')})\n`);
console.log(`C/Pulse programs: ${entries.length}  Python: ${mp.length}`);
