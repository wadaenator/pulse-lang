// extern: values to and messages from C code beside the program. The passage itself runs here between two real threads.
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process'), assert = require('assert');
const dir = path.join(__dirname, '..'), { compile, toC, toH } = require('../compiler'), { Runtime } = require('../runtime');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pulse-extern-'));
const gcc = (out, files, more = []) => execFileSync('gcc', ['-std=gnu11', '-O2', '-Wall', '-Wextra', '-Werror', '-fwrapv', '-pthread', ...more, '-I', dir, '-I', tmp, '-o', path.join(tmp, out), ...files], { stdio: 'pipe' });
{ // a declared range on state survives the analysis, however long the state keeps moving, and needs no run-time limit
  const src = s => `output :p: 0..30, to: log\nrt_process A, mailbox: 2, memory: 1.kb do\n  state x: 0..30 = 15\n  on {:go, k}, every: 1.ms, deadline: 900.us do\n    if k == 1 do\n      x = ${s[0]}\n    else\n      x = ${s[1]}\n    end\n    act :p, x\n  end\nend\n`;
  const a = compile(src(['max(x - 1, 0)', 'min(x + 1, 30)'])); assert(!/p_min\(30, p_m/.test(a.handlers[0].bodyC) && !/p_max\(0, p_min\(30/.test(a.handlers[0].bodyC), 'no needless limit');
  for (const p of [a, compile(src(['x - 1', 'x * 3 + 1']))]) { let n = 0; const rt = new Runtime(p, { onAct: (i, v) => { n++; assert(v >= 0 && v <= 30, 'left the range: ' + v); } }); let x = 7; for (let t = 0; t < 5e6; t += 1000) { x = (x * 1103515245 + 12345) % 2147483648; rt.post(0, [(x >> 16) & 1], t); } rt.advance(6e6); assert(n > 4000); }
  console.log('ok  a declared range on state is kept by the analysis and by the running program');
}
{ // refusals
  const P = (h, core = '') => `${h}\nrt_process A, mailbox: 2, memory: 1.kb${core} do\n  on {:k, v}, deadline: 5.ms do\n    act :o, v\n  end\nend\n`;
  const IN = 'input {:k, v}, from: extern, every: 10.ms', OUT = 'output :o, to: extern'; compile(P(IN + '\n' + OUT));
  for (const [s, re] of [[P(IN + '\n' + OUT, ', core: 1'), /other core/], [P(IN + '\noutput :o, to: extern(3)'), /no number/], [P('input {:k, v}, from: extern\n' + OUT), /needs every/], [P(IN + '\n' + IN + '\n' + OUT), /declared twice/], [P(IN + '\noutput :o: 0..9, to: extern'), /cannot prove/]]) assert.throws(() => compile(s), re);
  console.log('ok  5 wrong uses of extern are refused');
}
{ // two threads: nothing torn, in order, the newest kept, every loss counted; a full input says so
  fs.writeFileSync(tmp + '/ring.c', `#include <pthread.h>\n#include <stdio.h>\n#include <stdlib.h>\n#define N_INPUT 1\n#include "pulse_extern.h"\n#define N 3000000\nstatic long got, last = -1; static atomic_int done;
static void pulse_extern_call(int act, int32_t v) { if (act != v % 7) { puts("torn"); exit(1); } if (v <= last) { puts("order"); exit(1); } last = v; got++; if (v % 5000 == 0) for (volatile int i = 0; i < 3000; i++) { } }
static void *pulse(void *p) { long next = 0; for (int i = 0; i < N; i++) { ext_push(i % 7, i); int32_t a[4]; if (ext_take(0, a)) { if (a[0] != next || a[1] != ~a[0] || a[2] != a[0] * 3 || a[3] != 9) { puts("input"); exit(1); } next++; } } atomic_store(&done, 1); int32_t a[4]; while (next < 100000) if (ext_take(0, a)) { if (a[0] != next) { puts("input order"); exit(1); } next++; } return p; }
int main(void) { pthread_t t; pthread_create(&t, 0, pulse, 0); int32_t k = 0; long full = 0; for (;;) { int d = atomic_load(&done); ext_deliver(); if (k < 100000) { if (pulse_give(0, k, ~k, k * 3, 9)) k++; else full++; } else if (d) break; } pthread_join(t, 0); ext_deliver();
  for (int i = 0; i < 8; i++) if (!pulse_give(0, i, 0, 0, 0)) { puts("size"); return 1; }
  if (pulse_give(0, 9, 0, 0, 0)) { puts("not full"); return 1; }
  if (last != N - 1 || got + pulse_out_lost() != N) { printf("lost count: %ld %ld %u\\n", last, got, pulse_out_lost()); return 1; } printf("%ld %u\\n", got, pulse_out_lost()); return 0; }\n`);
  let s = ''; for (const f of [[], ['-fsanitize=thread']]) { gcc('ring', [tmp + '/ring.c'], f); s = execFileSync(tmp + '/ring').toString().trim(); }
  console.log('ok  the passage between two threads: in order, whole, the newest kept, every loss counted (' + s.split(' ')[1] + ' of 3000000 dropped on purpose)');
}
{ // the example: the header fits the user's C, a forgotten function is an error, and only values in range reach the C code
  const p = compile(fs.readFileSync(dir + '/pico_start/cat.pulse', 'utf8')); fs.writeFileSync(tmp + '/program.gen.c', toC(p)); fs.writeFileSync(tmp + '/program.gen.h', toH(p));
  fs.writeFileSync(tmp + '/host.c', `#include <stdio.h>\n#include <stdint.h>\nstatic void out(int, int32_t);\nstatic long long T;\n#define PULSE_REALTIME\n#define PULSE_ACT(t, a, v) out((a), (v))\n#define PULSE_BEGIN() do { } while (0)\n#define PULSE_END(h) do { } while (0)\n#include "program.gen.c"\n#include "pulse_sched.h"\nstatic void out(int a, int32_t v) { ext_push(a, v); }\nint user(void);\nint main(void) { sched_reset(); for (int k = 0; k < 400; k++) { user(); i32 a[4]; T += 20000; if (ext_take(0, a)) put(pulse_inputs[0].handler, a, T); advance(T + 5000); advance(T + 10000); ext_deliver(); } printf("\\n"); return 0; }\n`);
  const user = more => `#include <stdio.h>\n#include "program.gen.h"\nstatic int n; int user(void);\nvoid pulse_out_place(int32_t v) { printf("%d ", (int)v); }\n${more}\nint user(void) { n++; return pulse_give_key(n < 200 ? 'a' : 'd'); }\n`;
  fs.writeFileSync(tmp + '/user.c', user('void pulse_out_gap(int32_t v) { (void)v; }')); gcc('cat', [tmp + '/host.c', tmp + '/user.c']);
  const v = execFileSync(tmp + '/cat').toString().trim().split(' ').map(Number); assert.strictEqual(v.length, 400); assert.strictEqual(Math.min(...v), 0); assert.strictEqual(v[399], 30); assert.strictEqual(v[0], 14);
  fs.writeFileSync(tmp + '/user.cpp', fs.readFileSync(tmp + '/user.c', 'utf8').replace('int user(void);', 'extern "C" int user(void);')); execFileSync('gcc', ['-std=gnu11', '-O2', '-fwrapv', '-c', '-I', dir, '-I', tmp, '-o', tmp + '/host.o', tmp + '/host.c']); execFileSync('g++', ['-Wall', '-Wextra', '-Werror', '-I', tmp, '-o', tmp + '/catpp', tmp + '/user.cpp', tmp + '/host.o']);
  assert.strictEqual(execFileSync(tmp + '/catpp').toString(), execFileSync(tmp + '/cat').toString(), 'C++ beside Pulse');
  fs.writeFileSync(tmp + '/user.c', user('')); assert.throws(() => gcc('cat', [tmp + '/host.c', tmp + '/user.c']), e => /pulse_out_gap/.test(e.stderr.toString()));
  console.log('ok  the cat walks between C or C++ and Pulse, and a missing pulse_out_ function is a link error');
}
