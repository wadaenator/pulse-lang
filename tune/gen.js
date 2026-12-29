// Writes prog.c: a Pulse program's C plus an observe() that reads every state array and the outbox, so GCC cannot drop work.
const c = require('../compiler'), fs = require('fs');
const src = fs.readFileSync(process.argv[2], 'utf8'), T = process.argv[4] && require('../targets')[process.argv[4]];
const code = c.toC(c.compile(src, T ? { target: T } : {}));
// Edge values for the harness: every number in the program, and one either side, so rare branches get taken.
const lits = [...new Set([...src.replace(/#.*$/gm, '').matchAll(/\b\d+\b/g)].flatMap(m => [+m[0] - 1, +m[0], +m[0] + 1]))].filter(v => Math.abs(v) < 1e6);
const arrs = [...code.matchAll(/^static (i32|Neuron) (\w+)\[(\d+)\]/gm)];
let o = 'static volatile i32 sink;\nstatic void observe(void) { i32 v = 0;\n';
for (const [, t, n, k] of arrs) o += `  for (int i = 0; i < ${k}; i++) v += ${n}[i]${t === 'Neuron' ? '.v' : ''};\n`;
o += '  for (int i = 0; i < n_out; i++) v += outbox[i].a[0] + outbox[i].h; sink = v; n_out = 0; }\n';
o += `static const i32 LIT[] = {${lits.join(', ')}};\n#define N_LIT ${lits.length}\n`;
fs.writeFileSync(process.argv[3], code + '\n' + o);
