/* Pulse compiler: source text -> checked program -> (a) runnable closures, (b) C99.
   Every value is a 32-bit integer. There is no heap, no while, no recursion. */
(function (root) {
  class PulseError extends Error { constructor(line, msg) { super(`Line ${line}: ${msg}`); this.line = line; } }
  const fail = (t, m) => { throw new PulseError(t.line || t, m); };
  const KEY = new Set('rt_process do end on state neuron if else repeat as send act spike skip after_deadline and or not now abs min max'.split(' '));
  const BANNED = { while: 'has no upper limit on its running time. Use "repeat N as i do"', for: 'is not available. Use "repeat N as i do"', loop: 'has no upper limit on its running time. Use "repeat N as i do"', receive: 'can block forever. Use "on {:message} do"', spawn: 'creates processes at run time. Declare them with "rt_process"', def: 'is not available, because functions could recurse' };
  const CAT_ACTS = ['walk', 'dash', 'jump', 'climb', 'pounce', 'look'];
  let ACTS = CAT_ACTS;   // the actions a program may use; compile(src, { acts: [...] }) sets another list
  const MSG_BYTES = 40;

  function lex(src) {
    const out = [], re = /[ \t\r]+|#[^\n]*|(\n)|(\d+)(?:\.(us|ms|s|bytes|kb)\b)?|:([a-z_]\w*)|([A-Za-z_]\w*)|(==|!=|<=|>=|[-+*\/%<>=(){}\[\],:])|(.)/g;
    let m, line = 1;
    while ((m = re.exec(src))) {
      if (m[1]) line++;
      else if (m[2]) out.push({ k: 'num', v: +m[2], unit: m[3], line });
      else if (m[4]) out.push({ k: 'atom', v: m[4], line });
      else if (m[5]) out.push({ k: KEY.has(m[5]) ? m[5] : 'id', v: m[5], line });
      else if (m[6]) out.push({ k: m[6], v: m[6], line });
      else if (m[7]) fail(line, `unexpected character "${m[7]}"`);
    }
    out.push({ k: 'eof', v: 'end of file', line });
    return out;
  }

  function parse(src) {
    const T = lex(src); let p = 0;
    const peek = () => T[p], next = () => T[p++], at = k => T[p].k === k;
    const want = k => { if (!at(k)) { if (BANNED[T[p].v]) fail(T[p], `"${T[p].v}" ${BANNED[T[p].v]}`); fail(T[p], `expected "${k}" but found "${T[p].v}"`); } return next(); };
    const opt = k => at(k) ? next() : null;
    // options look like   name: value
    function options(allowed) {
      const o = {};
      while (opt(',')) {
        const n = next(), name = n.v; want(':');
        if (!allowed.includes(name)) fail(n, `unknown option "${name}". Allowed: ${allowed.join(', ')}`);
        const v = want('num'); o[name] = v;
      }
      return o;
    }
    const time = (t, d) => !t ? d : t.unit === 'us' ? t.v : t.unit === 'ms' ? t.v * 1000 : t.unit === 's' ? t.v * 1e6 : fail(t, 'a time needs a unit, such as 5.ms or 200.us');
    const PREC = [['or'], ['and'], ['==', '!=', '<', '>', '<=', '>='], ['+', '-'], ['*', '/', '%']];
    function expr(l = 0) {
      if (l === 5) return unary();
      let a = expr(l + 1);
      while (PREC[l].includes(peek().k)) { const o = next(); a = { t: 'bin', op: o.k, a, b: expr(l + 1), line: o.line }; }
      return a;
    }
    function unary() {
      const t = next();
      if (t.k === 'not') return { t: 'not', a: unary(), line: t.line };
      if (t.k === '-') return { t: 'bin', op: '-', a: { t: 'num', v: 0 }, b: unary(), line: t.line };
      if (t.k === '(') { const e = expr(); want(')'); return e; }
      if (t.k === 'num') {
        if (t.v > 2147483647) fail(t, 'number does not fit in 32 bits');
        if (t.unit && !['ms', 's'].includes(t.unit)) fail(t, `"${t.unit}" cannot be used in a calculation. The clock counts milliseconds`);
        return { t: 'num', v: t.unit === 's' ? t.v * 1000 : t.v };
      }
      if (t.k === 'now') return { t: 'now' };
      if (['abs', 'min', 'max'].includes(t.k)) {
        want('('); const a = [expr()]; while (opt(',')) a.push(expr()); want(')');
        if (a.length !== (t.k === 'abs' ? 1 : 2)) fail(t, `wrong number of values for ${t.k}`);
        return { t: 'call', f: t.k, a };
      }
      if (t.k === 'id') { if (BANNED[t.v]) fail(t, `"${t.v}" ${BANNED[t.v]}`); if (opt('[')) { const i = expr(); want(']'); return { t: 'idx', n: t.v, i, line: t.line }; } return { t: 'var', n: t.v, line: t.line }; }
      fail(t, `expected a value but found "${t.v}"`);
    }
    function tuple(pattern) {
      want('{'); const m = want('atom'), a = [];
      while (opt(',')) a.push(pattern ? want('id').v : expr());
      want('}'); if (a.length > 4) fail(m, 'a message carries at most 4 values');
      return { m: m.v, a, line: m.line };
    }
    function block(...ends) { const s = []; while (!ends.includes(peek().k)) s.push(stmt()); return s; }
    function stmt() {
      const t = next(), line = t.line;
      switch (t.k) {
        case 'skip': return { t: 'skip', line };
        case 'send': { const to = want('id').v; want(','); return { t: 'send', to, msg: tuple(), line }; }
        case 'act': { const a = want('atom'); if (!ACTS.includes(a.v)) fail(a, ACTS === CAT_ACTS ? `the cat cannot "${a.v}". It can: ${ACTS.join(', ')}` : `"${a.v}" is not one of this program's actions: ${ACTS.join(', ')}`); want(','); return { t: 'act', id: ACTS.indexOf(a.v), name: a.v, e: expr(), line }; }
        case 'if': { const c = expr(); want('do'); const a = block('else', 'end'), b = opt('else') ? block('end') : []; want('end'); return { t: 'if', c, a, b, line }; }
        case 'repeat': { const n = next(); if (n.k !== 'num' || n.unit) fail(n, 'repeat needs a fixed number, so its running time is known'); if (n.v > 1000) fail(n, 'repeat is limited to 1000 rounds'); want('as'); const i = want('id').v; want('do'); const b = block('end'); want('end'); return { t: 'repeat', n: n.v, i, b, line }; }
        case 'spike': { const n = want('id').v; let i = { t: 'num', v: 0 }; if (opt('[')) { i = expr(); want(']'); } want(','); const e = expr(); want('do'); const b = block('end'); want('end'); return { t: 'spike', n, i, e, b, line }; }
        case 'id': {
          if (BANNED[t.v]) fail(t, `"${t.v}" ${BANNED[t.v]}`);
          let i = null; if (opt('[')) { i = expr(); want(']'); }
          want('='); return { t: 'set', n: t.v, i, e: expr(), line };
        }
      }
      fail(t, `did not expect "${t.v}" here`);
    }
    const procs = [], inputs = [], outputs = [];
    // A device: a name, optionally with one number, such as touch, timer, pin(0), adc(34), speaker(26)
    function device() { const d = want('id'); let n = null; if (opt('(')) { n = want('num').v; want(')'); } return { dev: d.v, n, line: d.line }; }
    while (!at('eof')) {
      if (at('id') && peek().v === 'input') {   // input {:name, fields}, from: device, every: time [, active: low]
        const t = next(), pat = tuple(true); let d = null, every = null, low = false;
        while (opt(',')) { const k = want('id'); want(':');
          if (k.v === 'from') d = device(); else if (k.v === 'every') every = time(want('num')); else if (k.v === 'active') { const a = want('id').v; if (a !== 'low' && a !== 'high') fail(k, 'active must be low or high'); low = a === 'low'; } else fail(k, `unknown option "${k.v}" for an input. Allowed: from, every, active`); }
        if (!d) fail(t, `the input {:${pat.m}} needs a device, such as from: pin(0)`); if (!every) fail(t, `the input {:${pat.m}} needs every:, the interval at which the device is read or the shortest time between its messages`);
        inputs.push({ m: pat.m, fields: pat.a, ...d, every, low, line: t.line }); continue;
      }
      if (at('id') && peek().v === 'output') {  // output :name, to: device [, active: low]
        const t = next(), a = want('atom'); let d = null, low = false;
        while (opt(',')) { const k = want('id'); want(':');
          if (k.v === 'to') d = device(); else if (k.v === 'active') { const v = want('id').v; if (v !== 'low' && v !== 'high') fail(k, 'active must be low or high'); low = v === 'low'; } else fail(k, `unknown option "${k.v}" for an output. Allowed: to, active`); }
        if (!d) fail(t, `the output :${a.v} needs a device, such as to: pin(4)`);
        outputs.push({ name: a.v, ...d, low, line: t.line }); continue;
      }
      const h = want('rt_process'), P = { name: want('id').v, line: h.line, state: [], neurons: [], on: [] };
      const o = options(['mailbox', 'memory', 'core']); want('do');
      if (!o.mailbox) fail(h, `${P.name} needs a mailbox size, such as mailbox: 8`);
      if (!o.memory || !['bytes', 'kb'].includes(o.memory.unit)) fail(h, `${P.name} needs a memory limit, such as memory: 512.bytes`);
      if (o.mailbox.v < 1 || o.mailbox.v > 256) fail(h, 'mailbox size must be 1 to 256');
      P.mailbox = o.mailbox.v; P.memory = o.memory.v * (o.memory.unit === 'kb' ? 1024 : 1);
      P.core = o.core ? o.core.v : 0; if (o.core && (o.core.unit || P.core < 0 || P.core > 1)) fail(h, 'core must be 0 or 1');
      while (!at('end')) {
        const t = next();
        if (t.k === 'state' || t.k === 'neuron') {
          const n = want('id').v; let size = 1; const arr = !!opt('['); if (arr) { size = want('num').v; want(']'); if (size < 1 || size > 4096) fail(t, 'array size must be 1 to 4096'); }
          if (t.k === 'state') { want('='); const neg = opt('-'); P.state.push({ n, size, arr, init: want('num').v * (neg ? -1 : 1), line: t.line }); }
          else { const o = options(['leak', 'threshold', 'rest']); if (!o.leak || o.leak.v > 256 || !o.threshold) fail(t, 'a neuron needs leak: 0 to 256 and threshold:'); P.neurons.push({ n, size, leak: o.leak.v, threshold: o.threshold.v, rest: Math.floor(time(o.rest, 0) / 1000), line: t.line }); }
        } else if (t.k === 'on') {
          const pat = tuple(true), o = options(['every', 'burst', 'deadline']); want('do');
          if (!o.deadline) fail(t, `{:${pat.m}} needs a deadline`);
          const body = block('after_deadline', 'end'), late = opt('after_deadline') ? block('end') : null; want('end');
          P.on.push({ m: pat.m, params: pat.a, every: time(o.every, 0), burst: o.burst ? o.burst.v : 1, deadline: time(o.deadline), body, late, line: t.line });
        } else { if (BANNED[t.v]) fail(t, `"${t.v}" ${BANNED[t.v]}`); fail(t, `expected state, neuron or on, but found "${t.v}"`); }
      }
      want('end'); procs.push(P);
    }
    if (!procs.length) fail(1, 'no rt_process found');
    procs.inputs = inputs; procs.outputs = outputs;
    return procs;
  }

  const div = (a, b) => b === 0 ? 0 : (a / b) | 0, mod = (a, b) => b === 0 ? 0 : (a % b) | 0;
  const clamp = (i, n) => i < 0 ? 0 : i >= n ? n - 1 : i;
  const OPS = {
    '+': (a, b) => (a + b) | 0, '-': (a, b) => (a - b) | 0, '*': Math.imul, '/': div, '%': mod,
    '==': (a, b) => +(a === b), '!=': (a, b) => +(a !== b), '<': (a, b) => +(a < b), '>': (a, b) => +(a > b), '<=': (a, b) => +(a <= b), '>=': (a, b) => +(a >= b),
    and: (a, b) => +(a !== 0 && b !== 0), or: (a, b) => +(a !== 0 || b !== 0)
  };
  // Leak for dt ms: leak^dt in 8-bit fixed point, six squarings, so constant time.
  function decay(v, leak, dt) { if (dt > 63) return 0; let p = leak; for (let b = 0; b < 6; b++) { if (dt >> b & 1) v = Math.imul(v, p) >> 8; p = (p * p) >> 8; } return v; }

  function compile(src, opt = {}) {
    const declared = [...src.matchAll(/^\s*output\s+:([a-z_]\w*)/gm)].map(m => m[1]);
    ACTS = opt.acts || (declared.length ? declared : CAT_ACTS);
    const T = opt.target, procs = parse(src), inputs = procs.inputs, outputs = procs.outputs;
    const IN_DEV = ['timer', 'pin', 'adc', 'touch'], OUT_DEV = ['pin', 'screen', 'speaker', 'log'];
    for (const I of inputs) { if (!IN_DEV.includes(I.dev)) fail(I, `unknown input device "${I.dev}". Known: ${IN_DEV.join(', ')}`); if ((I.dev === 'pin' || I.dev === 'adc') && I.n == null) fail(I, `${I.dev} needs a number, such as ${I.dev}(${I.dev === 'pin' ? 0 : 34})`); }
    for (const O of outputs) { if (!OUT_DEV.includes(O.dev)) fail(O, `unknown output device "${O.dev}". Known: ${OUT_DEV.join(', ')}`); if ((O.dev === 'pin' || O.dev === 'speaker') && O.n == null) fail(O, `${O.dev} needs a number, such as ${O.dev}(${O.dev === 'pin' ? 4 : 26})`); }
    for (const O of outputs) if (outputs.filter(x => x.name === O.name).length > 1) fail(O, `the output :${O.name} is declared twice`);
    // An input is read by the board at its every: interval and gives at most one message per interval, so the
    // rate the compiler checks is guaranteed on the hardware too. Its handler takes that rate.
    for (const I of inputs) { const H = procs.flatMap(P => P.on).find(h => h.m === I.m);
      if (!H) fail(I, `the input {:${I.m}} has no handler: add on {:${I.m}${I.fields.map(f => ', ' + f).join('')}} to a process`);
      if (H.params.length !== I.fields.length) fail(H, `{:${I.m}} has ${H.params.length} fields but its input gives ${I.fields.length}`);
      if (H.every && H.every !== I.every) fail(H, `{:${I.m}} says every: ${H.every / 1000} ms but its input is read every ${I.every / 1000} ms: leave every: out, the input sets it`);
      H.every = I.every; H.input = I; }
    // A target turns steps into real time on a chip, and adds the scheduler's dispatch cost and the longest interrupt.
    const usPerStep = T ? T.cyclesPerStep / T.hz * 1e6 : (opt.usPerStep || 10);
    // Dispatch cost. The default scheduler (pulse_sched.h) keeps one queue per handler, so a dispatch compares the
    // heads of N_HANDLER queues: base + cost per handler (board suite 4, 2026-12-29). The original scheduler
    // (pulse_sched_scan.h, option scheduler: 'scan') scans every waiting message: base + cost per message that can be
    // waiting, the sum of all mailboxes minus one (board suite 3). A profile without queue figures falls back to the scan
    // figures, which are higher, so the bound stays safe.
    const pool = procs.reduce((a, P) => a + (P.mailbox || 0), 0);
    const nHandlers = procs.reduce((a, P) => a + (P.on ? P.on.length : 0), 0);
    const scan = T => T.dispatchBase != null ? T.dispatchBase + T.dispatchPerMessage * Math.max(0, pool - 1) : (T.dispatchCycles || 0);
    const dispatch = !T ? 0 : opt.scheduler !== 'scan' && T.queueBase != null ? T.queueBase + T.queuePerHandler * nHandlers : scan(T);
    // Taking in a device message (reading it and queueing it) also costs time on the core that reads the devices,
    // core 0: once per message in the load, and once for every input in the wait before a handler can start.
    // T.intakeCycles is a number, or per device: { adc: ..., default: ... } (measured on the board)
    const intakeOf = I => !T ? 0 : (typeof T.intakeCycles === 'object' ? (T.intakeCycles[I.dev] != null ? T.intakeCycles[I.dev] : T.intakeCycles.default || 0) : T.intakeCycles || 0) / T.hz * 1e6;
    const intake = 0, intakeAll = inputs.reduce((a, I) => a + intakeOf(I), 0);
    const extra = T ? (2 * dispatch + (T.interruptCycles || 0)) / T.hz * 1e6 + intakeAll : 0;
    const find = {}, handlers = [];
    procs.forEach((P, pid) => {
      if (find[P.name]) fail(P, `process ${P.name} is declared twice`);
      P.pid = pid; P.h = {}; find[P.name] = P;
      P.on.forEach(H => { if (P.h[H.m]) fail(H, `{:${H.m}} is handled twice in ${P.name}`); P.h[H.m] = H; H.id = handlers.length; H.pid = pid; H.proc = P.name; H.core = P.core; H.sends = []; handlers.push(H); if (H.burst > P.mailbox) fail(H, `a burst of ${H.burst} does not fit in a mailbox of ${P.mailbox}`); });
    });
    let words = 0; const init = [];
    for (const P of procs) {
      P.sym = {};
      for (const s of P.state) { if (P.sym[s.n]) fail(s, `${s.n} is declared twice`); P.sym[s.n] = { k: 'state', at: words, ...s, c: `${P.name}_${s.n}` }; for (let i = 0; i < s.size; i++) init[words++] = s.init; }
      for (const s of P.neurons) { if (P.sym[s.n]) fail(s, `${s.n} is declared twice`); P.sym[s.n] = { k: 'neuron', at: words, ...s, c: `${P.name}_${s.n}` }; for (let i = 0; i < s.size; i++) { init[words++] = 0; init[words++] = 0; init[words++] = -100000; } }
      const st = P.state.reduce((a, s) => a + s.size, 0) * 4 + P.neurons.reduce((a, s) => a + s.size, 0) * 12;
      P.used = st + P.mailbox * MSG_BYTES;
      if (P.used > P.memory) fail(P, `${P.name} needs ${P.used} bytes but its limit is ${P.memory}`);
    }
    // Step charges per statement, calibrated on the RP2350 (RISC-V, timing mode) so each step costs about 2 cycles.
    // A neuron's leak is 6 squarings plus bookkeeping, about 70 cycles; a loop round about 4.
    // Without a chip profile the original abstract costs stay, so the simulated garden runs as before.
    const COST = T ? { loop: 2, store: 2, spike: 35, send: 5, act: 3, ...(T.cost || {}) } : { loop: 1, store: 1, spike: 14, send: 4, act: 2 };
    // code generation: each node gives a closure (f), C text (c) and a step count (n)
    function gen(P, H, stmts, scope) {
      const slot = n => scope.has(n) ? scope.get(n) : (scope.set(n, scope.size), scope.size - 1);
      function E(e) {
        switch (e.t) {
          case 'num': { const v = e.v | 0; return { f: () => v, c: `${v}`, n: 0 }; }
          case 'now': return { f: (L, r) => r.now, c: 'NOW', n: 1 };
          case 'not': { const a = E(e.a); return { f: (L, r) => +(a.f(L, r) === 0), c: `(!${a.c})`, n: a.n + 1 }; }
          case 'call': { const a = e.a.map(E), n = a.reduce((s, x) => s + x.n, 1), [x, y] = a; const f = e.f === 'abs' ? (L, r) => Math.abs(x.f(L, r)) | 0 : e.f === 'min' ? (L, r) => Math.min(x.f(L, r), y.f(L, r)) : (L, r) => Math.max(x.f(L, r), y.f(L, r)); return { f, c: `p_${e.f}(${a.map(x => x.c).join(', ')})`, n }; }
          case 'var': {
            if (scope.has(e.n)) { const i = slot(e.n); return { f: L => L[i], c: `v_${e.n}`, n: 0 }; }
            const s = P.sym[e.n]; if (!s || s.k !== 'state') fail(e, `"${e.n}" has no value here`); if (s.arr) fail(e, `"${e.n}" is a list, so it needs an index such as ${e.n}[0]`);
            return { f: (L, r) => r.G[s.at], c: `${s.c}[0]`, n: 1 };
          }
          case 'idx': { const s = P.sym[e.n], i = E(e.i); if (!s || s.k !== 'state') fail(e, `"${e.n}" is not a list in ${P.name}`); return { f: (L, r) => r.G[s.at + clamp(i.f(L, r), s.size)], c: `${s.c}[clampi(${i.c}, ${s.size})]`, n: i.n + 2 }; }
          case 'bin': { const a = E(e.a), b = E(e.b), o = OPS[e.op], n = a.n + b.n + 1, c = e.op === '/' ? `p_div(${a.c}, ${b.c})` : e.op === '%' ? `p_mod(${a.c}, ${b.c})` : `(${a.c} ${e.op === 'and' ? '&&' : e.op === 'or' ? '||' : e.op} ${b.c})`; return { f: (L, r) => o(a.f(L, r), b.f(L, r)), c, n }; }
        }
      }
      function B(list, ind) {
        const s = list.map(x => S(x, ind)), fs = s.map(x => x.f);
        return { f: (L, r) => { for (let i = 0; i < fs.length; i++) fs[i](L, r); }, c: s.map(x => x.c).join(''), n: s.reduce((a, x) => a + x.n, 0), k: s.reduce((a, x) => add(a, x.k || {}), {}) };
      }
      const add = (a, b, m = 1) => { const o = { ...a }; for (const k in b) o[k] = (o[k] || 0) + b[k] * m; return o; };
      const most = (a, b) => { const o = { ...a }; for (const k in b) o[k] = Math.max(o[k] || 0, b[k]); return o; };
      function S(s, ind) {
        const pad = '  '.repeat(ind);
        switch (s.t) {
          case 'skip': return { f: () => { }, c: '', n: 0 };
          case 'set': {
            const e = E(s.e), g = !scope.has(s.n) && P.sym[s.n];
            if (g) {
              if (g.k !== 'state') fail(s, `${s.n} is a neuron. Use "spike ${s.n}, amount do"`);
              if (!!s.i !== g.arr) fail(s, g.arr ? `${s.n} is a list, so it needs an index` : `${s.n} is not a list`);
              const i = s.i ? E(s.i) : { f: () => 0, c: '0', n: 0 }, n = e.n + i.n + COST.store;
              return { f: (L, r) => { r.steps += n; r.G[g.at + clamp(i.f(L, r), g.size)] = e.f(L, r); }, c: `${pad}S += ${n}; ${g.c}[${s.i ? `clampi(${i.c}, ${g.size})` : 0}] = ${e.c};\n`, n };
            }
            if (s.i) fail(s, `"${s.n}" is not a list in ${P.name}`);
            const i = slot(s.n), n = e.n + 1; return { f: (L, r) => { r.steps += n; L[i] = e.f(L, r); }, c: `${pad}S += ${n}; v_${s.n} = ${e.c};\n`, n };
          }
          case 'if': { const c = E(s.c), a = B(s.a, ind + 1), b = B(s.b, ind + 1), n = c.n + 1; return { f: (L, r) => { r.steps += n; (c.f(L, r) ? a : b).f(L, r); }, c: `${pad}S += ${n}; if (${c.c}) {\n${a.c}${pad}}${s.b.length ? ` else {\n${b.c}${pad}}` : ''}\n`, n: n + Math.max(a.n, b.n), k: most(a.k, b.k) }; }
          case 'repeat': { if (P.sym[s.i]) fail(s, `${s.i} is already a state name`); const i = slot(s.i); guard.push(s.i); const b = B(s.b, ind + 1); guard.pop(); return { f: (L, r) => { for (let k = 0; k < s.n; k++) { r.steps += COST.loop; L[i] = k; b.f(L, r); } }, c: `${pad}for (i32 k_${s.i} = 0; k_${s.i} < ${s.n}; k_${s.i}++) {\n${pad}  S += ${COST.loop}; v_${s.i} = k_${s.i};\n${b.c}${pad}}\n`, n: s.n * (b.n + COST.loop), k: add({}, b.k, s.n) }; }
          case 'spike': {
            const g = P.sym[s.n]; if (!g || g.k !== 'neuron') fail(s, `"${s.n}" is not a neuron in ${P.name}`);
            const i = E(s.i), e = E(s.e), b = B(s.b, ind + 1), n = i.n + e.n + COST.spike;
            return {
              f: (L, r) => {
                r.steps += n; const j = g.at + clamp(i.f(L, r), g.size) * 3, G = r.G, x = e.f(L, r);
                if (((r.now - G[j + 2]) | 0) < g.rest) return;
                G[j] = Math.max(0, (decay(G[j], g.leak, (r.now - G[j + 1]) | 0) + x) | 0); G[j + 1] = r.now;
                if (G[j] >= g.threshold) { G[j] = 0; G[j + 2] = r.now; if (r.onSpike) r.onSpike(P.pid, (j - g.at) / 3); b.f(L, r); }
              },
              c: `${pad}S += ${n}; if (neuron(&${g.c}[clampi(${i.c}, ${g.size})], ${e.c}, ${g.leak}, ${g.threshold}, ${g.rest})) {\n${b.c}${pad}}\n`, n: n + b.n, k: b.k
            };
          }
          case 'send': {
            const Q = find[s.to]; if (!Q) fail(s, `there is no process called ${s.to}`);
            const h = Q.h[s.msg.m]; if (!h) fail(s, `${s.to} does not handle {:${s.msg.m}}`);
            if (h.params.length !== s.msg.a.length) fail(s, `{:${s.msg.m}} carries ${h.params.length} values, not ${s.msg.a.length}`);
            const a = s.msg.a.map(E), n = a.reduce((t, x) => t + x.n, COST.send), id = h.id;
            return { f: (L, r) => { r.steps += n; r.out.push({ h: id, a: a.map(x => x.f(L, r)) }); }, c: `${pad}S += ${n}; p_send(${id}, ${[0, 1, 2, 3].map(i => a[i] ? a[i].c : '0').join(', ')});\n`, n, k: { [id]: 1 } };
          }
          case 'act': { const e = E(s.e), n = e.n + COST.act; return { f: (L, r) => { r.steps += n; r.out.push({ act: s.id, a: e.f(L, r) }); }, c: `${pad}S += ${n}; p_act(${s.id}, ${e.c}); /* ${s.name} */\n`, n, k: { act: 1 } }; }
        }
      }
      const guard = [];
      return B(stmts, 2);
    }
    for (const H of handlers) {
      const P = procs[H.pid], scope = new Map();
      for (const x of H.params) { if (scope.has(x)) fail(H, `${x} is used twice`); if (P.sym[x]) fail(H, `${x} is already the name of a state or neuron in ${P.name}`); scope.set(x, scope.size); }
      const a = gen(P, H, H.body, scope), late = H.late && gen(P, H, H.late, new Map(scope));
      H.run = a.f; H.runLate = late && late.f; H.bodyC = a.c; H.lateC = late && late.c;
      H.steps = 5 + Math.max(a.n, late ? late.n : 0); H.stepsBody = 5 + a.n; H.out = late ? (() => { const o = { ...a.k }; for (const k in late.k) o[k] = Math.max(o[k] || 0, late.k[k]); return o; })() : a.k;
      H.locals = scope; H.nLocals = scope.size + 32; H.worst = H.steps * usPerStep;
      const total = Object.values(H.out).reduce((x, y) => x + y, 0); H.maxOut = total; if (total > 64) fail(H, `{:${H.m}} could send ${total} messages at once. The limit is 64`);
    }
    // no message loops: otherwise the total work could be endless
    const seen = {}; const walk = (id, path) => { if (seen[id] === 1) fail(handlers[id], `messages can go round in a circle: ${path.concat(id).map(i => handlers[i].proc + ' :' + handlers[i].m).join(' -> ')}`); if (seen[id] === 2) return; seen[id] = 1; for (const k in handlers[id].out) if (k !== 'act') walk(+k, path.concat(id)); seen[id] = 2; order.unshift(id); };
    const order = []; handlers.forEach(h => walk(h.id, []));
    handlers.forEach(h => { h.rate = h.every ? 1e6 / h.every : 0; h.internal = false; });
    for (const id of order) for (const k in handlers[id].out) if (k !== 'act') { handlers[k].rate += handlers[id].rate * handlers[id].out[k]; handlers[k].internal = true; }
    for (const h of handlers) if (!h.rate) fail(h, `{:${h.m}} is never sent by another process, so it needs "every:"`);
    const longest = Math.max(...handlers.map(h => h.worst));
    const ms = v => +(v / 1000).toFixed(4);
    const cores = [...new Set(procs.map(P => P.core))];
    for (const h of handlers) { const same = handlers.filter(x => x !== h && x.core === h.core); h.block = Math.max(0, ...same.map(x => x.worst)); h.quickest = h.worst + h.block + extra; if (h.quickest > h.deadline) fail(h, `{:${h.m}} can take ${ms(h.quickest)} ms (its own ${ms(h.worst)} ms plus waiting for the longest other handler${cores.length > 1 ? ' on core ' + h.core : ''}${T ? ', two dispatches and the longest interrupt on ' + T.name : ''}), but its deadline is ${h.deadline / 1000} ms`); }
    const loads = [0, 1].map(c => handlers.filter(h => h.core === c).reduce((a, h) => a + h.rate * h.worst / 1e6, 0) + (c === 0 ? inputs.reduce((a, I) => a + intakeOf(I) / I.every, 0) : 0)), load = Math.max(...loads);
    loads.forEach((l, c) => { if (l > 1) fail(1, cores.length > 1 ? `core ${c} could be needed ${Math.round(l * 100)}% of the time. The limit is 100%` : `this program could need ${Math.round(l * 100)}% of the chip. The limit is 100%`); });
    return { procs, handlers, init, words, load, loads, cores: cores.length, inputs, outputs, longest, usPerStep, extra, dispatchCycles: dispatch, target: T, memory: procs.reduce((a, p) => a + p.used, 0), acts: ACTS, id: (p, m) => find[p] && find[p].h[m] ? find[p].h[m].id : -1 };
  }

  function toC(prog, src) {
    const maxOut = Math.max(1, ...prog.handlers.map(h => h.maxOut)), box = prog.procs.map(p => p.mailbox);
    // Integer overflow always wraps (no undefined behaviour), whatever flags the build uses.
    // Timing mode: stop GCC rewriting loops and deleting work, so step counts track real cycles. Define PULSE_FAST to opt out.
    const TIMING_MODE = '#pragma GCC optimize ("-fwrapv")\n#ifndef PULSE_FAST\n#pragma GCC optimize ("-fno-tree-loop-optimize", "-fno-tree-ch", "-fno-unroll-loops", "-fno-tree-dce", "-fno-tree-dse")\n#endif\n';
    let c = `/* Generated by the Pulse compiler. Do not edit. */\n#define N_CORES ${prog.cores > 1 ? 2 : 1}\n#define N_PROC ${prog.procs.length}\n#define N_HANDLER ${prog.handlers.length}\n#define MAX_OUT ${maxOut}\n#define POOL ${box.reduce((a, b) => a + b, 0)}\n#define US_PER_STEP ${prog.usPerStep}\n${TIMING_MODE}#include "pulse_rt.h"\n\n`;
    for (const P of prog.procs) for (const n in P.sym) { const s = P.sym[n]; c += s.k === 'state' ? `static i32 ${s.c}[${s.size}] = {${Array(s.size).fill(s.init).join(', ')}};\n` : `static Neuron ${s.c}[${s.size}] = {${Array(s.size).fill('{0, 0, -100000}').join(', ')}};\n`; }
    const fn = (h, code, late) => { const names = [...h.locals.keys()]; return `\n/* ${h.proc} on {:${h.m}}${late ? ', after its deadline' : ''} */\nstatic void h${h.id}${late ? '_late' : ''}(const i32 *a) {\n  ${names.map(n => `i32 v_${n} = ${h.params.includes(n) ? `a[${h.params.indexOf(n)}]` : 0}; (void)v_${n};`).join('\n  ')}\n  (void)a;\n${code.replace(/^  /gm, '')}}\n`; };
    const on1 = (h, code) => h.core === 1 ? code.replace(/\bS \+=/g, 'S1 +=').replace(/\bNOW\b/g, 'NOW1').replace(/\bp_send\(/g, 'p_send1(').replace(/\bp_act\(/g, 'p_act1(').replace(/\bneuron\(/g, 'neuron1(') : code;
    for (const h of prog.handlers) { c += fn(h, on1(h, h.bodyC)); if (h.lateC != null) c += fn(h, on1(h, h.lateC), true); }
    if (prog.inputs.length || prog.outputs.length) {
      const DEV = { timer: 'PIO_TIMER', pin: 'PIO_PIN', adc: 'PIO_ADC', touch: 'PIO_TOUCH', screen: 'PIO_SCREEN', speaker: 'PIO_SPEAKER', log: 'PIO_LOG' };
      c += `\n/* devices: inputs give messages at most once per period; outputs take the value of an act */\n#include "pulse_io.h"\n#define N_INPUT ${prog.inputs.length}\nstatic const PulseInput pulse_inputs[${Math.max(1, prog.inputs.length)}] = {${prog.inputs.map(I => `{${prog.handlers.find(h => h.m === I.m).id}, ${DEV[I.dev]}, ${I.n == null ? -1 : I.n}, ${I.every}, ${I.low ? 1 : 0}, "${I.m}"}`).join(', ') || '{0}'}};\n`;
      c += `#define N_OUTPUT ${prog.acts.length}\nstatic const PulseOutput pulse_outputs[${prog.acts.length}] = {${prog.acts.map(a => { const O = prog.outputs.find(o => o.name === a); return O ? `{${DEV[O.dev]}, ${O.n == null ? -1 : O.n}, ${O.low ? 1 : 0}, "${a}"}` : `{PIO_NONE, -1, 0, "${a}"}`; }).join(', ')}};\n`;
    }
    c += `\nconst int box_size[N_PROC] = {${box.join(', ')}};\nconst Handler table[N_HANDLER] = {\n${prog.handlers.map(h => `  {h${h.id}, ${h.lateC != null ? `h${h.id}_late` : '0'}, ${h.pid}, ${h.deadline}, ${h.stepsBody}, "${h.proc}:${h.m}", ${h.core}},`).join('\n')}\n};\n`;
    return c;
  }
  const api = { compile, toC, PulseError, ACTS: CAT_ACTS };
  if (typeof module !== 'undefined') module.exports = api; else root.Pulse = api;
})(this);
