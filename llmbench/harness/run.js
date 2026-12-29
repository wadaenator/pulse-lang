#!/usr/bin/env node
// Benchmark harness: node run.js <task id> <pulse|c|python> <solution file>
// Checks one solution against its task and logs the attempt. At most 5 attempts per task.
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const { ALL: T, trace, expected } = require('./tasks');
const PULSE = require('path').join(__dirname, '..', '..'), MAX = 5;
const [id, lang, file] = process.argv.slice(2);
const task = T.find(t => t.id === id || t.name === id);
const say = s => process.stdout.write(s + '\n');
if (!task || !['pulse', 'c', 'python'].includes(lang) || !file) { say('usage: node run.js <task 01-12 or R1-R5> <pulse|c|python> <file>'); process.exit(2); }
const who = process.env.BENCH_AGENT || path.basename(process.cwd());
const logf = path.join(__dirname, '..', 'logs', who + '.jsonl');
const prior = fs.existsSync(logf) ? fs.readFileSync(logf, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse).filter(r => r.task === task.id && r.lang === lang) : [];
if (prior.some(r => r.pass)) { say(`Task ${task.id} already passed; no more attempts are counted.`); process.exit(0); }
if (prior.length >= MAX) { say(`No attempts left for task ${task.id} (${MAX} used).`); process.exit(1); }
const src = fs.readFileSync(file, 'utf8'), attempt = prior.length + 1;
const ev = trace(task), want = expected(task), resp = {}; for (const m of task.msgs) resp[m.name] = m.response;
const at = new Map(ev.map(e => [e[0], e[1]]));
let got = [], kind = 'ok', msg = '';

function check() {
  if (task.check === 'props') return task.props(ev, got);
  if (task.check === 'perAction') {
    for (const a of task.acts) {
      const W = want.filter(x => x[1] === a), G = got.filter(x => x[1] === a);
      for (let i = 0; i < Math.max(W.length, G.length); i++) {
        const w = W[i], g = G[i];
        if (!g) return `only ${G.length} ${a} actions, expected ${W.length}; the first missing one is ${a} ${w[2]} for the message at ${w[0]} ms`;
        if (!w) return `${G.length} ${a} actions, expected ${W.length}; the first extra one is ${a} ${g[2]} at ${g[0]} ms`;
        const lim = resp[at.get(w[0])];
        if (g[2] !== w[2]) return `${a} number ${i + 1}: expected value ${w[2]} for the message at ${w[0]} ms, got ${g[2]} at ${g[0]} ms`;
        if (g[0] < w[0] - 1e-9 || g[0] > w[0] + lim) return `${a} number ${i + 1}: expected between ${w[0]} and ${w[0] + lim} ms, came at ${g[0]} ms`;
      }
    }
    return '';
  }
  for (let i = 0; i < Math.max(want.length, got.length); i++) {
    const w = want[i], g = got[i];
    if (!g) return `only ${got.length} actions, expected ${want.length}; the first missing one is ${w[1]} ${w[2]} at ${w[0]} ms`;
    if (!w) return `${got.length} actions, expected ${want.length}; the first extra one is ${g[1]} ${g[2]} at ${g[0]} ms`;
    const lim = resp[at.get(w[0])];
    if (g[1] !== w[1] || g[2] !== w[2]) return `action ${i + 1}: expected ${w[1]} ${w[2]} at ${w[0]} ms, got ${g[1]} ${g[2]} at ${g[0]} ms`;
    if (g[0] < w[0] - 1e-9 || g[0] > w[0] + lim) return `action ${i + 1}: ${w[1]} ${w[2]} expected between ${w[0]} and ${w[0] + lim} ms, came at ${g[0]} ms`;
  }
  return '';
}
try {
  if (lang === 'pulse') {
    delete require.cache[require.resolve(PULSE + '/compiler.js')];
    const { compile, PulseError } = require(PULSE + '/compiler.js'), targets = require(PULSE + '/targets.js'), { Runtime } = require(PULSE + '/runtime.js');
    let prog;
    try { prog = compile(src, { target: targets['rp2350-arm'], acts: task.acts }); }
    catch (e) { kind = e instanceof PulseError || e.name === 'PulseError' ? 'refused' : 'compile'; throw e; }
    const hid = {};
    for (const m of task.msgs) {
      const hs = prog.handlers.filter(h => h.m === m.name);
      if (hs.length !== 1) { kind = 'interface'; throw new Error(`the program needs exactly one handler for {:${m.name}, ${m.fields.join(', ')}}; it has ${hs.length}`); }
      const h = hs[0];
      if (h.params.length !== m.fields.length) { kind = 'interface'; throw new Error(`{:${m.name}} must have ${m.fields.length} fields (${m.fields.join(', ')}), not ${h.params.length}`); }
      if (h.deadline > m.response * 1000) { kind = 'interface'; throw new Error(`{:${m.name}} has a deadline of ${h.deadline / 1000} ms, but the task allows at most ${m.response} ms`); }
      hid[m.name] = h.id;
    }
    const rt = new Runtime(prog, { onAct: (a, v, t) => got.push([t / 1000, prog.acts[a], v]) });
    for (const [t, m, a] of ev) rt.post(hid[m], a.slice(), t * 1000);
    rt.advance((ev[ev.length - 1][0] + 10000) * 1000);
  } else {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bench-'));
    if (lang === 'c') {
      const hdr = task.msgs.map((m, i) => `#define MSG_${m.name.toUpperCase()} ${i}`).concat(task.acts.map((a, i) => `#define ACT_${a.toUpperCase()} ${i}`)).join('\n');
      fs.writeFileSync(dir + '/bench.h', `#include <stdint.h>\n${hdr}\nvoid act(int action, int32_t value);\nvoid handle(int msg, const int32_t *a, int32_t now);\n`);
      const rows = ev.map(([t, m, a]) => `{${t},${task.msgs.findIndex(x => x.name === m)},{${a.concat([0, 0, 0]).slice(0, 3).join(',')}}}`).join(',\n');
      fs.writeFileSync(dir + '/driver.c', `#include <stdio.h>\n#include "bench.h"\nstatic const struct { int32_t t; int m; int32_t a[3]; } EV[] = {\n${rows}};\nstatic int32_t cur;\nvoid act(int action, int32_t value) { printf("%d %d %d\\n", (int)cur, action, (int)value); }\nint main(void) { for (unsigned i = 0; i < sizeof EV / sizeof EV[0]; i++) { cur = EV[i].t; int32_t a[3] = { EV[i].a[0], EV[i].a[1], EV[i].a[2] }; handle(EV[i].m, a, cur); } return 0; }\n`);
      fs.copyFileSync(file, dir + '/solution.c');
      try { execFileSync('gcc', ['-std=c11', '-O1', '-Wall', '-fsanitize=address,undefined', '-fno-sanitize-recover=all', '-I', dir, '-o', dir + '/t', dir + '/solution.c', dir + '/driver.c'], { stdio: 'pipe' }); }
      catch (e) { kind = 'compile'; throw new Error(String(e.stderr).split('\n').filter(l => /error/.test(l)).slice(0, 6).join('\n') || 'compile failed'); }
      let out; try { out = execFileSync(dir + '/t', { timeout: 10000, stdio: 'pipe', maxBuffer: 64e6 }).toString(); }
      catch (e) { kind = 'runtime'; throw new Error(e.signal === 'SIGTERM' ? 'timed out after 10 s (an endless loop?)' : String(e.stderr).split('\n').filter(l => /runtime error|ERROR|SUMMARY/.test(l)).slice(0, 4).join('\n') || 'crashed'); }
      got = out.trim().split('\n').filter(Boolean).map(l => { const [t, a, v] = l.split(' ').map(Number); return [t, task.acts[a], v]; });
    } else {
      if (/^\s*(import|from)\s/m.test(src)) { kind = 'interface'; throw new Error('imports are not allowed; use built-ins only'); }
      fs.writeFileSync(dir + '/ev.json', JSON.stringify(ev));
      fs.writeFileSync(dir + '/driver.py', `import json, sys\nACTS = ${JSON.stringify(task.acts)}\nout = []\ncur = [0]\ndef act(name, value):\n    if name not in ACTS: raise ValueError('unknown action %r' % (name,))\n    if not isinstance(value, int) or isinstance(value, bool): raise TypeError('action value must be an int, got %r' % (value,))\n    out.append((cur[0], name, value))\nns = {'act': act}\nexec(compile(open(sys.argv[1]).read(), 'solution.py', 'exec'), ns)\nfor t, m, a in json.load(open(sys.argv[2])):\n    cur[0] = t\n    ns['handle'](m, tuple(a), t)\nprint(json.dumps(out))\n`);
      let out; try { out = execFileSync('python3', ['-I', dir + '/driver.py', path.resolve(file), dir + '/ev.json'], { timeout: 20000, stdio: 'pipe', maxBuffer: 64e6 }).toString(); }
      catch (e) { kind = 'runtime'; throw new Error(e.signal === 'SIGTERM' ? 'timed out after 20 s (an endless loop?)' : String(e.stderr).trim().split('\n').slice(-3).join('\n')); }
      got = JSON.parse(out);
    }
  }
  msg = check(); if (msg) kind = 'wrong';
} catch (e) { msg = (e && e.message) || String(e); if (kind === 'ok') kind = 'runtime'; }
const pass = kind === 'ok';
fs.appendFileSync(logf, JSON.stringify({ when: new Date().toISOString(), task: task.id, lang, attempt, pass, kind, msg: msg.slice(0, 400), bytes: Buffer.byteLength(src), file: path.resolve(file) }) + '\n');
fs.mkdirSync(path.join(__dirname, '..', 'snapshots', who), { recursive: true });
fs.writeFileSync(path.join(__dirname, '..', 'snapshots', who, `${task.id}_try${attempt}${path.extname(file)}`), src);
say(pass ? `PASS: task ${task.id} (${task.name}), attempt ${attempt} of ${MAX}. ${want.length} actions matched.` : `FAIL (${kind}): task ${task.id}, attempt ${attempt} of ${MAX}; ${MAX - attempt} left.\n${msg}`);
process.exit(pass ? 0 : 1);
