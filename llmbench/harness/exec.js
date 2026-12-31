// Runs one solution on the computer over a given list of events and returns its actions [[t_ms, name, value]].
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const PULSE = path.join(__dirname, '..', '..', 'pulse');
function run(lang, src, task, ev) {
  if (lang === 'pulse') {
    const { compile } = require(PULSE + '/compiler.js'), targets = require(PULSE + '/targets.js'), { Runtime } = require(PULSE + '/runtime.js');
    const prog = compile(src, { target: targets['rp2350-arm'], acts: task.acts }), got = [];
    const hid = {}; for (const m of task.msgs) hid[m.name] = prog.handlers.find(h => h.m === m.name).id;
    const rt = new Runtime(prog, { onAct: (a, v, t) => got.push([t / 1000, prog.acts[a], v]) });
    for (const [t, m, a] of ev) rt.post(hid[m], a.slice(), t * 1000);
    rt.advance((ev[ev.length - 1][0] + 10000) * 1000); return got;
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bexec-'));
  if (lang === 'c') {
    const hdr = task.msgs.map((m, i) => `#define MSG_${m.name.toUpperCase()} ${i}`).concat(task.acts.map((a, i) => `#define ACT_${a.toUpperCase()} ${i}`)).join('\n');
    fs.writeFileSync(dir + '/bench.h', `#include <stdint.h>\n${hdr}\nvoid act(int action, int32_t value);\nvoid handle(int msg, const int32_t *a, int32_t now);\n`);
    fs.writeFileSync(dir + '/ev.txt', ev.map(([t, m, a]) => [t, task.msgs.findIndex(x => x.name === m)].concat(a.concat([0, 0, 0]).slice(0, 3)).join(' ')).join('\n') + '\n');
    fs.writeFileSync(dir + '/driver.c', `#include <stdio.h>\n#include "bench.h"\nstatic int32_t cur;\nvoid act(int action, int32_t value) { printf("%d %d %d\\n", (int)cur, action, (int)value); }\nint main(int c, char **v) { FILE *f = fopen(v[1], "r"); int t, m, a0, a1, a2; while (fscanf(f, "%d %d %d %d %d", &t, &m, &a0, &a1, &a2) == 5) { cur = t; int32_t a[3] = { a0, a1, a2 }; handle(m, a, cur); } return 0; }\n`);
    fs.writeFileSync(dir + '/solution.c', '#include <stdlib.h>\n#include <string.h>\n' + src);
    execFileSync('gcc', ['-std=c11', '-O1', '-w', '-I', dir, '-o', dir + '/t', dir + '/solution.c', dir + '/driver.c'], { stdio: 'pipe' });
    return execFileSync(dir + '/t', [dir + '/ev.txt'], { timeout: 60000, maxBuffer: 256e6 }).toString().trim().split('\n').filter(Boolean).map(l => { const [t, a, v] = l.split(' ').map(Number); return [t, task.acts[a], v]; });
  }
  fs.writeFileSync(dir + '/ev.json', JSON.stringify(ev)); fs.writeFileSync(dir + '/sol.py', src);
  fs.writeFileSync(dir + '/driver.py', `import json, sys\nout = []\ncur = [0]\ndef act(name, value): out.append((cur[0], name, value))\nns = {'act': act}\nexec(compile(open(sys.argv[1]).read(), 'solution.py', 'exec'), ns)\nfor t, m, a in json.load(open(sys.argv[2])):\n    cur[0] = t\n    ns['handle'](m, tuple(a), t)\nprint(json.dumps(out))\n`);
  return JSON.parse(execFileSync('python3', ['-I', dir + '/driver.py', dir + '/sol.py', dir + '/ev.json'], { timeout: 120000, maxBuffer: 256e6 }).toString());
}
module.exports = { run };
