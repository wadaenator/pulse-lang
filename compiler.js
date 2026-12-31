/* Pulse compiler: source text -> checked program -> (a) runnable closures, (b) C99.
   Every value is a 32-bit integer. There is no heap, no while, no recursion. */
(function (root) {
  class PulseError extends Error { constructor(line, msg) { super(`Line ${line}: ${msg}`); this.line = line; } }
  const fail = (t, m) => { throw new PulseError(t.line || t, m); };
  const KEY = new Set('rt_process do end on state neuron if else repeat as send act spike skip after_deadline and or not now abs min max fn return'.split(' '));
  const BANNED = { while: 'has no upper limit on its running time. Use "repeat N as i do"', for: 'is not available. Use "repeat N as i do"', loop: 'has no upper limit on its running time. Use "repeat N as i do"', receive: 'can block forever. Use "on {:message} do"', spawn: 'creates processes at run time. Declare them with "rt_process"', def: 'is not available. Use "fn name(a, b) do ... return value end"' };
  const CAT_ACTS = ['walk', 'dash', 'jump', 'climb', 'pounce', 'look'];
  let ACTS = CAT_ACTS;   // the actions a program may use; compile(src, { acts: [...] }) sets another list
  const MSG_BYTES = 40;

  function lex(src) {
    const out = [], re = /[ \t\r]+|#[^\n]*|(\n)|(\d+)(?:\.(us|ms|s|bytes|kb)\b)?|:([a-z_]\w*)|([A-Za-z_]\w*)|(\.\.|==|!=|<=|>=|<<|>>|[-+*\/%<>=(){}\[\],:&|^])|(.)/g;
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
    const want = k => { if (!at(k)) { if (BANNED[T[p].v]) fail(T[p], `"${T[p].v}" ${BANNED[T[p].v]}`); fail(T[p], `expected ${{ num: 'a number', id: 'a name', atom: 'a name with a colon in front, such as :touch' }[k] || `"${k}"`} but found "${T[p].v}"`); } return next(); };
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
    const PREC = [['or'], ['and'], ['|'], ['^'], ['&'], ['==', '!=', '<', '>', '<=', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%']];
    function expr(l = 0) {
      if (l === PREC.length) return unary();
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
      if (t.k === 'id' && at('(')) { next(); const a = []; if (!at(')')) { a.push(expr()); while (opt(',')) a.push(expr()); } want(')'); return { t: 'fcall', n: t.v, a, line: t.line }; }
      if (t.k === 'id') { if (BANNED[t.v]) fail(t, `"${t.v}" ${BANNED[t.v]}`); if (opt('[')) { const i = expr(); want(']'); return { t: 'idx', n: t.v, i, line: t.line }; } return { t: 'var', n: t.v, line: t.line }; }
      fail(t, `expected a value but found "${t.v}"`);
    }
    function range() {   // : low..high, after a message field or a state name
      const num = () => { const neg = opt('-'), t = want('num'); if (t.unit) fail(t, 'a range needs plain numbers'); if (t.v > 2147483647 + (neg ? 1 : 0)) fail(t, 'number does not fit in 32 bits'); return neg ? -t.v : t.v; };
      if (!opt(':')) return null; const t = peek(), lo = num(); want('..'); const hi = num(); if (lo > hi) fail(t, `the range ${lo}..${hi} is empty: put the lowest number first`); return [lo, hi];
    }
    function tuple(pattern) {
      want('{'); const m = want('atom'), a = [], r = [];
      while (opt(',')) { a.push(pattern ? want('id').v : expr()); if (pattern) r.push(range()); }
      want('}'); if (a.length > 4) fail(m, 'a message carries at most 4 values');
      return { m: m.v, a, r, line: m.line };
    }
    function block(...ends) { const s = []; while (!ends.includes(peek().k)) s.push(stmt()); return s; }
    function stmt() {
      const t = next(), line = t.line;
      switch (t.k) {
        case 'skip': return { t: 'skip', line };
        case 'send': { const to = want('id').v; want(','); const msg = tuple(); let delay = 0; if (at('id') && peek().v === 'after') { next(); const d = want('num'); delay = time(d); if (delay < 1) fail(d, 'a delay must be at least 1 microsecond'); } return { t: 'send', to, msg, delay, line }; }
        case 'return': fail(t, 'return can only end a fn');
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
    const procs = [], inputs = [], outputs = [], fns = [];
    // A device: a name, optionally with one number, such as touch, timer, pin(0), adc(34), speaker(26)
    function device() { const d = want('id'); let n = null; if (opt('(')) { n = want('num').v; want(')'); } return { dev: d.v, n, line: d.line }; }
    while (!at('eof')) {
      if (at('id') && peek().v === 'input') {   // input {:name, fields}, from: device, every: time [, active: low]
        const t = next(), pat = tuple(true); let d = null, every = null, low = false;
        while (opt(',')) { const k = want('id'); want(':');
          if (k.v === 'from') d = device(); else if (k.v === 'every') every = time(want('num')); else if (k.v === 'active') { const a = want('id').v; if (a !== 'low' && a !== 'high') fail(k, 'active must be low or high'); low = a === 'low'; } else fail(k, `unknown option "${k.v}" for an input. Allowed: from, every, active`); }
        if (!d) fail(t, `the input {:${pat.m}} needs a device, such as from: pin(0)`); if (!every) fail(t, `the input {:${pat.m}} needs every:, the interval at which the device is read or the shortest time between its messages`);
        inputs.push({ m: pat.m, fields: pat.a, ranges: pat.r, ...d, every, low, line: t.line }); continue;
      }
      if (at('id') && peek().v === 'output') {  // output :name, to: device [, active: low]
        const t = next(), a = want('atom'), r = range(); let d = null, low = false;
        while (opt(',')) { const k = want('id'); want(':');
          if (k.v === 'to') d = device(); else if (k.v === 'active') { const v = want('id').v; if (v !== 'low' && v !== 'high') fail(k, 'active must be low or high'); low = v === 'low'; } else fail(k, `unknown option "${k.v}" for an output. Allowed: to, active`); }
        if (!d) fail(t, `the output :${a.v} needs a device, such as to: pin(4)`);
        outputs.push({ name: a.v, ...d, low, range: r, line: t.line }); continue;
      }
      if (at('fn')) {   // fn name(a, b) do ... return expr end : no state, no actions, no recursion
        const t = next(), name = want('id').v, params = []; want('(');
        if (!at(')')) { params.push(want('id').v); while (opt(',')) params.push(want('id').v); } want(')'); want('do');
        const req = [], ens = [];   // contracts: requires <condition on the values>, ensures <condition on them and result>
        while (at('id') && (peek().v === 'requires' || peek().v === 'ensures') && T[p + 1].k !== '=') { const w = next(), c = expr(); c.line = c.line || w.line; (w.v === 'requires' ? req : ens).push(c); }
        const body = block('return'); want('return'); const ret = expr(); want('end');
        fns.push({ name, params, body, ret, req, ens, line: t.line }); continue;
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
          if (t.k === 'state') { const r = range(); want('='); const neg = opt('-'), init = want('num').v * (neg ? -1 : 1); if (r && (init < r[0] || init > r[1])) fail(t, `${n} starts at ${init}, outside its range ${r[0]}..${r[1]}`); P.state.push({ n, size, arr, init, range: r, line: t.line }); }
          else { const o = options(['leak', 'threshold', 'rest']); if (!o.leak || o.leak.v > 256 || !o.threshold) fail(t, 'a neuron needs leak: 0 to 256 and threshold:'); P.neurons.push({ n, size, leak: o.leak.v, threshold: o.threshold.v, rest: Math.floor(time(o.rest, 0) / 1000), line: t.line }); }
        } else if (t.k === 'on') {
          const pat = tuple(true), o = options(['every', 'burst', 'deadline']); want('do');
          if (!o.deadline) fail(t, `{:${pat.m}} needs a deadline`);
          const body = block('after_deadline', 'end'), late = opt('after_deadline') ? block('end') : null; want('end');
          P.on.push({ m: pat.m, params: pat.a, ranges: pat.r, every: time(o.every, 0), burst: o.burst ? o.burst.v : 1, deadline: time(o.deadline), body, late, line: t.line });
        } else { if (BANNED[t.v]) fail(t, `"${t.v}" ${BANNED[t.v]}`); fail(t, `expected state, neuron or on, but found "${t.v}"`); }
      }
      want('end'); procs.push(P);
    }
    if (!procs.length) fail(1, 'no rt_process found');
    procs.inputs = inputs; procs.outputs = outputs; procs.fns = fns;
    return procs;
  }

  const div = (a, b) => b === 0 ? 0 : (a / b) | 0, mod = (a, b) => b === 0 ? 0 : (a % b) | 0;
  const clamp = (i, n) => i < 0 ? 0 : i >= n ? n - 1 : i;
  const OPS = {
    '+': (a, b) => (a + b) | 0, '-': (a, b) => (a - b) | 0, '*': Math.imul, '/': div, '%': mod,
    '==': (a, b) => +(a === b), '!=': (a, b) => +(a !== b), '<': (a, b) => +(a < b), '>': (a, b) => +(a > b), '<=': (a, b) => +(a <= b), '>=': (a, b) => +(a >= b),
    and: (a, b) => +(a !== 0 && b !== 0), or: (a, b) => +(a !== 0 || b !== 0),
    '&': (a, b) => a & b, '|': (a, b) => a | b, '^': (a, b) => a ^ b, '<<': (a, b) => a << (b & 31), '>>': (a, b) => a >> (b & 31)
  };
  // Leak for dt ms: leak^dt in 8-bit fixed point, six squarings, so constant time.
  function decay(v, leak, dt) { if (dt > 63) return 0; let p = leak; for (let b = 0; b < 6; b++) { if (dt >> b & 1) v = Math.imul(v, p) >> 8; p = (p * p) >> 8; } return v; }

  function compile(src, opt = {}) {
    const declared = [...src.matchAll(/^\s*output\s+:([a-z_]\w*)/gm)].map(m => m[1]);
    ACTS = opt.acts || (declared.length ? declared : CAT_ACTS);
    const T = opt.target, procs = parse(src), inputs = procs.inputs, outputs = procs.outputs;
    const IN_DEV = ['timer', 'pin', 'adc', 'touch', 'extern'], OUT_DEV = ['pin', 'screen', 'speaker', 'log', 'extern'];
    for (const I of inputs) { if (!IN_DEV.includes(I.dev)) fail(I, `unknown input device "${I.dev}". Known: ${IN_DEV.join(', ')}`); if ((I.dev === 'pin' || I.dev === 'adc') && I.n == null) fail(I, `${I.dev} needs a number, such as ${I.dev}(${I.dev === 'pin' ? 0 : 34})`); }
    for (const O of outputs) { if (!OUT_DEV.includes(O.dev)) fail(O, `unknown output device "${O.dev}". Known: ${OUT_DEV.join(', ')}`); if ((O.dev === 'pin' || O.dev === 'speaker') && O.n == null) fail(O, `${O.dev} needs a number, such as ${O.dev}(${O.dev === 'pin' ? 4 : 26})`); }
    // extern: messages from and values to C code of the user, which runs on the other core so that it cannot hold up a handler
    for (const D of [...inputs, ...outputs]) if (D.dev === 'extern') { if (D.n != null) fail(D, 'extern takes no number');
      const P = procs.find(P => P.core === 1); if (P) fail(P, `a program with extern leaves the other core to your C code, so ${P.name} cannot use core: 1`); }
    for (const I of inputs) if (inputs.filter(x => x.m === I.m).length > 1) fail(I, `the input {:${I.m}} is declared twice`);
    for (const O of outputs) if (outputs.filter(x => x.name === O.name).length > 1) fail(O, `the output :${O.name} is declared twice`);
    // An input is read by the board at its every: interval and gives at most one message per interval, so the
    // rate the compiler checks is guaranteed on the hardware too. Its handler takes that rate.
    for (const I of inputs) { const H = procs.flatMap(P => P.on).find(h => h.m === I.m);
      if (!H) fail(I, `the input {:${I.m}} has no handler: add on {:${I.m}${I.fields.map(f => ', ' + f).join('')}} to a process`);
      if (H.params.length !== I.fields.length) fail(H, `{:${I.m}} has ${H.params.length} fields but its input gives ${I.fields.length}`);
      if (H.every && H.every !== I.every) fail(H, `{:${I.m}} says every: ${H.every / 1000} ms but its input is read every ${I.every / 1000} ms: leave every: out, the input sets it`);
      H.ranges = H.ranges.map((r, i) => r || I.ranges[i]);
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

    const show = e => e.t === 'num' ? `${e.v}` : e.t === 'now' ? 'now' : e.t === 'not' ? `not ${show(e.a)}` : e.t === 'var' ? e.n : e.t === 'idx' ? `${e.n}[${show(e.i)}]` : e.t === 'call' ? `${e.f}(${e.a.map(show).join(', ')})` : e.t === 'fcall' ? `${e.n}(${e.a.map(show).join(', ')})` : `${e.a.t === 'bin' && PRE(e.a.op) < PRE(e.op) ? `(${show(e.a)})` : show(e.a)} ${e.op} ${e.b.t === 'bin' && PRE(e.b.op) <= PRE(e.op) ? `(${show(e.b)})` : show(e.b)}`;
    const PRE = o => [['or'], ['and'], ['|'], ['^'], ['&'], ['==', '!=', '<', '>', '<=', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%']].findIndex(l => l.includes(o));
    // ---- value ranges ----
    // Follows the lowest and highest value every expression can have, through fns, loops, messages and state.
    // A declared range ({:sample, v: 0..1023}, state left: 0..40 = 0) is always kept: a value outside it is moved
    // to the nearest end, unless the analysis proves that this cannot happen. Undeclared values that only the
    // program itself produces get the range it can produce; values from outside can be anything.
    // The code generator uses the ranges to replace / and % by a constant with a multiplication (see quick()).
    const FULL = [-2147483648, 2147483647], BIT = [0, 1];
    const join = (a, b) => !a ? b : !b ? a : a[0] <= b[0] && a[1] >= b[1] ? a : [Math.min(a[0], b[0]), Math.max(a[1], b[1])];
    const same = (a, b) => a === b || (!!a && !!b && a[0] === b[0] && a[1] === b[1]);
    const fit = (lo, hi) => lo < FULL[0] || hi > FULL[1] ? FULL : [lo + 0, hi + 0];   // could wrap: anything
    const inside = (a, b) => a[0] >= b[0] && a[1] <= b[1];
    {
      const fnOf = {}; for (const F of procs.fns) fnOf[F.name] = F;
      const memo = new Map(), upTo = h => { let k = 1; while (k - 1 < h) k *= 2; return k - 1; };
      let changed = false, wide = false, dry = false, broken = [];   // broken: requires that a call may not meet
      const sure = r => r[0] > 0 || r[1] < 0, never = r => r[0] === 0 && r[1] === 0;
      const grow = (o, k, r, most) => { const n = join(o[k], r); if (!same(n, o[k])) { o[k] = wide ? most || FULL : n; changed = true; } };   // most: a declared range, which every store already keeps
      const bin = (op, a, b) => {
        const k = b[0] === b[1] ? b[0] : null;
        switch (op) {
          case '+': return fit(a[0] + b[0], a[1] + b[1]);
          case '-': return fit(a[0] - b[1], a[1] - b[0]);
          case '*': { const v = [a[0] * b[0], a[0] * b[1], a[1] * b[0], a[1] * b[1]]; return fit(Math.min(...v), Math.max(...v)); }
          case '/': { if (k > 0) return fit(Math.trunc(a[0] / k), Math.trunc(a[1] / k)); if (a[0] >= 0 && b[0] >= 0) return [0, a[1]]; const m = Math.max(Math.abs(a[0]), Math.abs(a[1])); return fit(-m, m); }
          case '%': { const m = Math.max(0, Math.max(Math.abs(b[0]), Math.abs(b[1])) - 1); return [a[0] >= 0 ? 0 : Math.max(a[0], -m), a[1] <= 0 ? 0 : Math.min(a[1], m)]; }
          case '&': return a[0] >= 0 && b[0] >= 0 ? [0, Math.min(a[1], b[1])] : a[0] >= 0 ? [0, a[1]] : b[0] >= 0 ? [0, b[1]] : FULL;
          case '|': case '^': return a[0] >= 0 && b[0] >= 0 ? [0, upTo(Math.max(a[1], b[1]))] : FULL;
          case '<<': { if (k === null) return FULL; const m = 2 ** (k & 31); return fit(a[0] * m, a[1] * m); }
          case '>>': { if (k !== null) { const m = 2 ** (k & 31); return [Math.floor(a[0] / m), Math.floor(a[1] / m)]; } return a[0] >= 0 ? [0, a[1]] : [a[0], Math.max(a[1], -1)]; }
          case '<': return a[1] < b[0] ? [1, 1] : a[0] >= b[1] ? [0, 0] : BIT;
          case '<=': return a[1] <= b[0] ? [1, 1] : a[0] > b[1] ? [0, 0] : BIT;
          case '>': return bin('<', b, a); case '>=': return bin('<=', b, a);
          case '==': return k !== null && a[0] === a[1] && a[0] === k ? [1, 1] : a[1] < b[0] || b[1] < a[0] ? [0, 0] : BIT;
          case '!=': { const q = bin('==', a, b); return [1 - q[1], 1 - q[0]]; }
          case 'and': return sure(a) && sure(b) ? [1, 1] : never(a) || never(b) ? [0, 0] : BIT;
          case 'or': return sure(a) || sure(b) ? [1, 1] : never(a) && never(b) ? [0, 0] : BIT;
        }
        return BIT;
      };
      const look = (P, env, n) => env.has(n) ? env.get(n) : P.sym[n] && P.sym[n].k === 'state' ? (P.sym[n].got || [P.sym[n].init, P.sym[n].init]) : [0, 0];
      function R(P, e, env) {
        switch (e.t) {
          case 'num': return [e.v | 0, e.v | 0];
          case 'now': return FULL;
          case 'not': { const a = R(P, e.a, env); return sure(a) ? [0, 0] : never(a) ? [1, 1] : BIT; }
          case 'var': return look(P, env, e.n);
          case 'idx': R(P, e.i, env); return look(P, new Map(), e.n);
          case 'call': { const [x, y] = e.a.map(a => R(P, a, env)); if (e.f === 'min') return [Math.min(x[0], y[0]), Math.min(x[1], y[1])]; if (e.f === 'max') return [Math.max(x[0], y[0]), Math.max(x[1], y[1])]; const m = Math.max(Math.abs(x[0]), Math.abs(x[1])); return x[0] === FULL[0] ? FULL : [x[0] >= 0 ? x[0] : x[1] <= 0 ? -x[1] : 0, m]; }
          case 'fcall': { const F = fnOf[e.n], a = e.a.map(x => R(P, x, env)); if (!F || a.length !== F.params.length || F.busy) return FULL;
            const none = { sym: {} }, entry = new Map(F.params.map((n, i) => [n, a[i]]));
            for (const c of F.req) if (!sure(R(none, c, entry))) broken.push({ line: e.line, F, c, a });
            const key = e.n + '|' + a.join('|'); if (memo.has(key)) return memo.get(key);
            for (const c of F.req) narrow(none, c, entry, true);
            F.busy = true; const env2 = new Map(entry); walkAll(none, F.body, env2); let r = R(none, F.ret, env2); F.busy = false;
            entry.set('result', r); for (const c of F.ens) narrow(none, c, entry, true); r = entry.get('result'); memo.set(key, r); return r; }
          case 'bin': { const a = R(P, e.a, env), b = R(P, e.b, env); if (!dry) { e.la = join(e.la, a); e.lb = join(e.lb, b); } return bin(e.op, a, b); }
        }
        return FULL;
      }
      // In a branch, a comparison tells more about a local variable
      function narrow(P, c, env, yes) {
        if (c.t === 'not') return narrow(P, c.a, env, !yes);
        if (c.t !== 'bin') return;
        if (c.op === (yes ? 'and' : 'or')) { narrow(P, c.a, env, yes); narrow(P, c.b, env, yes); return; }
        const flip = { '<': '>', '>': '<', '<=': '>=', '>=': '<=', '==': '==', '!=': '!=' }, neg = { '<': '>=', '>': '<=', '<=': '>', '>=': '<', '==': '!=', '!=': '==' };
        if (!flip[c.op]) return;
        for (const [v, o, op0] of [[c.a, c.b, c.op], [c.b, c.a, flip[c.op]]]) if (v.t === 'var' && env.has(v.n)) {
          const op = yes ? op0 : neg[op0], x = env.get(v.n), y = R(P, o, env); let [lo, hi] = x;
          if (op === '<') hi = Math.min(hi, y[1] - 1); else if (op === '<=') hi = Math.min(hi, y[1]); else if (op === '>') lo = Math.max(lo, y[0] + 1); else if (op === '>=') lo = Math.max(lo, y[0]); else if (op === '==') { lo = Math.max(lo, y[0]); hi = Math.min(hi, y[1]); }
          if (lo <= hi) env.set(v.n, [lo, hi]);
        }
      }
      const merge = (a, b) => { const m = new Map(); for (const n of new Set([...a.keys(), ...b.keys()])) m.set(n, join(a.get(n) || [0, 0], b.get(n) || [0, 0])); return m; };
      const into = (env, m) => { env.clear(); for (const [k, v] of m) env.set(k, v); };
      function walkAll(P, list, env) {
        for (const s of list) switch (s.t) {
          case 'set': { const r = R(P, s.e, env), g = !env.has(s.n) && P.sym[s.n]; if (s.i) R(P, s.i, env);
            if (g && g.k === 'state') { s.er = join(s.er, r); grow(g, 'got', g.range ? [Math.min(Math.max(r[0], g.range[0]), g.range[1]), Math.max(Math.min(r[1], g.range[1]), g.range[0])] : r, g.range); } else env.set(s.n, r); break; }
          case 'if': { R(P, s.c, env); const a = new Map(env), b = new Map(env); narrow(P, s.c, a, true); narrow(P, s.c, b, false); walkAll(P, s.a, a); walkAll(P, s.b, b); into(env, merge(a, b)); break; }
          case 'repeat': { let cur = new Map(env);
            for (let k = 0; ; k++) { const e = new Map(cur); e.set(s.i, [0, Math.max(0, s.n - 1)]); walkAll(P, s.b, e); const m = merge(cur, e); let stable = true; for (const [n, v] of m) if (!same(v, cur.get(n) || [0, 0])) { stable = false; if (k >= 3) m.set(n, FULL); } if (stable) { into(env, m); break; } cur = m; }
            break; }
          case 'spike': { R(P, s.i, env); R(P, s.e, env); const a = new Map(env); walkAll(P, s.b, a); into(env, merge(env, a)); break; }
          case 'act': { const r = R(P, s.e, env); s.ar = join(s.ar, r); break; }
          case 'send': { const Q = find[s.to], h = Q && Q.h[s.msg.m]; s.msg.a.forEach((x, i) => { const r = R(P, x, env); if (h && h.got) grow(h.got, i, r); }); break; }
        }
      }
      for (const F of procs.fns) {
        const known = (e, ok) => { if (!e || typeof e !== 'object') return; if (e.t === 'now') fail(F, 'a contract cannot read now'); if (e.t === 'var' && !ok.includes(e.n)) fail(F, `the contract of ${F.name} uses "${e.n}", which is not one of its values${ok.includes('result') ? '' : ' (result is only known in ensures)'}`); for (const k in e) if (k !== 'line' && k !== 'la' && k !== 'lb') known(e[k], ok); };
        if (F.ens.length && F.params.includes('result')) fail(F, 'result is the name of the returned value in ensures, so a value cannot have that name');
        F.req.forEach(c => known(c, F.params)); F.ens.forEach(c => known(c, [...F.params, 'result']));
      }
      for (const H of handlers) H.got = H.params.map(() => null);
      for (let pass = 0; ; pass++) {
        changed = false; wide = pass >= 4; memo.clear(); broken = [];
        for (const H of handlers) {
          const P = procs[H.pid]; H.pr = H.params.map((n, i) => { const d = H.ranges[i], g = H.every ? FULL : H.got[i] || [0, 0]; return !d ? g : inside(g, d) ? g : d; });
          H.guard = H.params.map((n, i) => { const d = H.ranges[i]; return d && !inside(H.every ? FULL : H.got[i] || d, d) ? d : null; });
          for (const b of [H.body, H.late]) if (b) walkAll(P, b, new Map(H.params.map((n, i) => [n, H.pr[i]])));
        }
        if (!changed) break;
      }
      // Contracts. A requires must hold at every call; an ensures must hold for every value its requires allow.
      const span = r => r[0] === r[1] ? `${r[0]}` : `${r[0]}..${r[1]}`;
      const callFail = b => fail(b.line || b.F, `cannot prove that ${b.F.name} gets what it requires: ${show(b.c)}. Here ${b.F.params.map((n, i) => `${n} can be ${span(b.a[i])}`).join(', ')}`);
      if (broken.length) callFail(broken[0]);
      dry = true;
      for (const F of procs.fns) {
        F.open = []; if (!F.ens.length) continue;
        memo.clear(); broken = []; const none = { sym: {} }, entry = new Map(F.params.map(n => [n, FULL])); for (const c of F.req) narrow(none, c, entry, true);
        F.domain = F.params.map(n => entry.get(n)); const env = new Map(entry); walkAll(none, F.body, env); entry.set('result', R(none, F.ret, env));
        if (broken.length) callFail(broken[0]);
        F.open = F.ens.filter(c => !sure(R(none, c, entry))); F.proof = F.open.length ? null : 'ranges';
      }
      dry = false; memo.clear();
    }
    // x / c and x % c for a constant c > 0 and 0 <= x <= hi, without a divide: the quotient is (x * K) >> (32 + s).
    // With e = K * c - 2^(32 + s) >= 0 this is exact when e * hi < 2^(32 + s); BigInt keeps the check itself exact.
    const quick = e => {
      const a = e.la, b = e.lb; if (!a || !b || a[0] < 0 || b[0] !== b[1] || b[0] < 1) return null; const c = b[0], hi = a[1];
      if (hi < c) return { zero: true }; if ((c & (c - 1)) === 0) return { pow: Math.log2(c) };
      for (let s = 0; s < 31; s++) { const D = 1n << BigInt(32 + s), K = (D + BigInt(c) - 1n) / BigInt(c); if (K >= 1n << 32n) break; if ((K * BigInt(c) - D) * BigInt(hi) < D) return { K: String(K), s, c }; }
      return null;
    };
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
          case 'fcall': {
            const F = FNS[e.n]; if (!F) fail(e, BANNED[e.n] ? `"${e.n}" ${BANNED[e.n]}` : `there is no fn called ${e.n}${FNALL[e.n] ? ' above this point: a fn can only use fns declared before it, so it cannot recurse' : ''}`);
            if (e.a.length !== F.params.length) fail(e, `${e.n} takes ${F.params.length} values, not ${e.a.length}`);
            const a = e.a.map(E), n = a.reduce((t, x) => t + x.n, F.n + 2);
            return { f: (L, r) => F.f(a.map(x => x.f(L, r)), r), c: `fn_${e.n}(${a.map(x => x.c).join(', ')})`, n };
          }
          case 'bin': { const a = E(e.a), b = E(e.b), o = OPS[e.op], n = a.n + b.n + 1, q = e.op === '/' || e.op === '%' ? quick(e) : null, c = q ? (q.zero ? (e.op === '/' ? '0' : a.c) : q.pow !== undefined ? (e.op === '/' ? `(${a.c} >> ${q.pow})` : `(${a.c} & ${e.lb[0] - 1})`) : e.op === '/' ? `p_qdiv(${a.c}, ${q.K}u, ${q.s})` : `p_qmod(${a.c}, ${q.K}u, ${q.s}, ${q.c})`) : e.op === '/' ? `p_div(${a.c}, ${b.c})` : e.op === '%' ? `p_mod(${a.c}, ${b.c})` : e.op === '<<' ? `p_shl(${a.c}, ${b.c})` : e.op === '>>' ? `p_shr(${a.c}, ${b.c})` : `(${a.c} ${e.op === 'and' ? '&&' : e.op === 'or' ? '||' : e.op} ${b.c})`; return { f: (L, r) => o(a.f(L, r), b.f(L, r)), c, n }; }
        }
      }
      function B(list, ind) {
        const s = list.map(x => S(x, ind)), fs = s.map(x => x.f);
        return { f: (L, r) => { for (let i = 0; i < fs.length; i++) fs[i](L, r); }, c: s.map(x => x.c).join(''), n: s.reduce((a, x) => a + x.n, 0), k: s.reduce((a, x) => add(a, x.k || {}), {}), exact: s.every(x => x.exact !== false) };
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
              if (g.range && !inside(s.er || FULL, g.range)) { const [lo, hi] = g.range, m = n + 2; return { f: (L, r) => { r.steps += m; r.G[g.at + clamp(i.f(L, r), g.size)] = Math.max(lo, Math.min(hi, e.f(L, r))); }, c: `${pad}S += ${m}; ${g.c}[${s.i ? `clampi(${i.c}, ${g.size})` : 0}] = p_max(${lo}, p_min(${hi}, ${e.c}));\n`, n: m }; }
              return { f: (L, r) => { r.steps += n; r.G[g.at + clamp(i.f(L, r), g.size)] = e.f(L, r); }, c: `${pad}S += ${n}; ${g.c}[${s.i ? `clampi(${i.c}, ${g.size})` : 0}] = ${e.c};\n`, n };
            }
            if (s.i) fail(s, `"${s.n}" is not a list in ${P.name}`);
            const i = slot(s.n), n = e.n + 1; return { f: (L, r) => { r.steps += n; L[i] = e.f(L, r); }, c: `${pad}S += ${n}; v_${s.n} = ${e.c};\n`, n };
          }
          case 'if': { const c = E(s.c), a = B(s.a, ind + 1), b = B(s.b, ind + 1), n = c.n + 1; return { f: (L, r) => { r.steps += n; (c.f(L, r) ? a : b).f(L, r); }, c: `${pad}S += ${n}; if (${c.c}) {\n${a.c}${pad}}${s.b.length ? ` else {\n${b.c}${pad}}` : ''}\n`, n: n + Math.max(a.n, b.n), k: most(a.k, b.k), exact: false }; }
          case 'repeat': { if (P.sym[s.i]) fail(s, `${s.i} is already a state name`); const i = slot(s.i); guard.push(s.i); const b = B(s.b, ind + 1); guard.pop();
            const f = (L, r) => { for (let k = 0; k < s.n; k++) { r.steps += COST.loop; L[i] = k; b.f(L, r); } }, n = s.n * (b.n + COST.loop), k = add({}, b.k, s.n);
            if (opt.fast) {   // same results and the same step count, less loop overhead: count constant-cost loops once, write short bodies out
              let body = b.c, head = '', tick = `S += ${COST.loop}; `;
              if (b.exact) { body = body.replace(/S \+= \d+; ?/g, ''); head = `${pad}S += ${n};\n`; tick = ''; }
              const u = !/\bfor \(/.test(body) && body.length < 2000 && b.n <= 80 && [10, 8, 5, 4, 2].find(u => s.n % u === 0) || 1;
              const rounds = Array.from({ length: u }, (_, q) => `${pad}  ${tick}v_${s.i} = k_${s.i}${q ? ' + ' + q : ''};\n${body}`).join('');
              return { f, c: `${head}${pad}for (i32 k_${s.i} = 0; k_${s.i} < ${s.n}; k_${s.i} += ${u}) {\n${rounds}${pad}}\n`, n, k, exact: b.exact };
            }
            return { f, exact: b.exact, c: `${pad}for (i32 k_${s.i} = 0; k_${s.i} < ${s.n}; k_${s.i}++) {\n${pad}  S += ${COST.loop}; v_${s.i} = k_${s.i};\n${b.c}${pad}}\n`, n, k }; }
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
              c: `${pad}S += ${n}; if (neuron(&${g.c}[clampi(${i.c}, ${g.size})], ${e.c}, ${g.leak}, ${g.threshold}, ${g.rest})) {\n${b.c}${pad}}\n`, n: n + b.n, k: b.k, exact: false
            };
          }
          case 'send': {
            const Q = find[s.to]; if (!Q) fail(s, `there is no process called ${s.to}`);
            const h = Q.h[s.msg.m]; if (!h) fail(s, `${s.to} does not handle {:${s.msg.m}}`);
            if (h.params.length !== s.msg.a.length) fail(s, `{:${s.msg.m}} carries ${h.params.length} values, not ${s.msg.a.length}`);
            const a = s.msg.a.map(E), n = a.reduce((t, x) => t + x.n, COST.send), id = h.id, d = s.delay;
            if (d) return { f: (L, r) => { r.steps += n; r.out.push({ h: id, a: a.map(x => x.f(L, r)), delay: d }); }, c: `${pad}S += ${n}; p_send_after(${id}, ${d}, ${[0, 1, 2, 3].map(i => a[i] ? a[i].c : '0').join(', ')});\n`, n, k: { ['d' + id]: d } };
            return { f: (L, r) => { r.steps += n; r.out.push({ h: id, a: a.map(x => x.f(L, r)) }); }, c: `${pad}S += ${n}; p_send(${id}, ${[0, 1, 2, 3].map(i => a[i] ? a[i].c : '0').join(', ')});\n`, n, k: { [id]: 1 } };
          }
          case 'act': { const O = outputs.find(o => o.name === s.name);
            if (O && O.range && s.ar && !inside(s.ar, O.range)) fail(s, `cannot prove that :${s.name} stays in ${O.range[0]}..${O.range[1]}: ${show(s.e)} can be ${s.ar[0]}..${s.ar[1]}. Limit it first, for example with min and max`);
            const e = E(s.e), n = e.n + COST.act; return { f: (L, r) => { r.steps += n; r.out.push({ act: s.id, a: e.f(L, r) }); }, c: `${pad}S += ${n}; p_act(${s.id}, ${e.c}); /* ${s.name} */\n`, n, k: { act: 1 } }; }
        }
      }
      const guard = [];
      return B(stmts, 2);
    }
    // fns: compiled in the order they are declared, so a fn can only use the fns above it (no recursion).
    // A call costs its fn's worst-case steps, counted at the call; the fn itself counts nothing.
    const FNS = {}, FNALL = {}; for (const F of procs.fns) { if (FNALL[F.name]) fail(F, `fn ${F.name} is declared twice`); FNALL[F.name] = F; }
    for (const F of procs.fns) {
      const scope = new Map(); for (const x of F.params) { if (scope.has(x)) fail(F, `${x} is used twice`); scope.set(x, scope.size); }
      const pseudo = { name: 'fn ' + F.name, sym: {}, h: {} };
      const checkPure = list => { for (const st of list) { if (['act', 'send', 'spike'].includes(st.t)) fail(st, `a fn cannot ${st.t}: it only computes a value`); if (st.t === 'if') { checkPure(st.a); checkPure(st.b); } if (st.t === 'repeat') checkPure(st.b); } };
      checkPure(F.body); const noNow = e => { if (!e || typeof e !== 'object') return; if (e.t === 'now') fail(F, `a fn cannot read now; pass it in as a value`); for (const k in e) if (k !== 'line') noNow(e[k]); }; noNow(F.body); noNow(F.ret);
      const b = gen(pseudo, null, F.body, scope), retE = gen(pseudo, null, [{ t: 'set', n: '__ret', e: F.ret, line: F.line }], scope);
      const nL = scope.size, rs = scope.get('__ret');
      F.n = b.n + retE.n; const bf = b.f, rf = retE.f;
      F.f = (args, r) => { const L = new Int32Array(nL + 1); for (let i = 0; i < args.length; i++) L[i] = args[i]; const s0 = r.steps; bf(L, r); rf(L, r); r.steps = s0; return L[rs]; };
      const names = [...scope.keys()].filter(x => x !== '__ret');
      F.c = `static i32 fn_${F.name}(${F.params.map(x => 'i32 v_' + x).join(', ') || 'void'}) {\n  ${names.filter(x => !F.params.includes(x)).map(x => `i32 v_${x} = 0;`).join(' ')} i32 v___ret = 0;\n${(b.c + retE.c).replace(/S \+= \d+; /g, '')}  return v___ret;\n}\n`;
      FNS[F.name] = F;
      if (F.open.length) {   // not settled by ranges: try every allowed value if there are few enough, else look for a counterexample
        const holds = cs => { const sc = new Map(F.params.map((n, i) => [n, i])); sc.set('result', F.params.length); const f = cs.map((c, i) => gen(pseudo, null, [{ t: 'set', n: '__c' + i, e: c, line: F.line }], sc).f), at = cs.map((c, i) => sc.get('__c' + i)); return (v, res) => { const L = new Int32Array(sc.size); v.forEach((x, i) => { L[i] = x; }); L[F.params.length] = res; const r = { steps: 0 }; for (const g of f) g(L, r); return at.findIndex(i => L[i] === 0); }; };
        const okIn = holds(F.req), okOut = holds(F.open), D = F.domain, total = D.reduce((a, d) => a * (d[1] - d[0] + 1), 1), run = v => F.f(v, { steps: 0 });
        const bad = (v, i, res) => fail(F.open[i], `${F.name} does not ensure ${show(F.open[i])}: for ${F.params.map((n, k) => `${n} = ${v[k]}`).join(', ') || 'no values'} the result is ${res}`);
        const test = v => { if (okIn(v, 0) >= 0) return; const res = run(v), i = okOut(v, res); if (i >= 0) bad(v, i, res); };
        if (total <= 1 << 20 && total * F.n <= 1e8) { const v = D.map(d => d[0]); for (let k = 0; k < total; k++) { test(v); for (let i = 0; i < v.length; i++) { if (v[i] < D[i][1]) { v[i]++; break; } v[i] = D[i][0]; } } F.proof = `all ${total} cases`; }
        else {
          let x = 88172645; const rnd = () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return x >>> 0; }, one = d => { const w = d[1] - d[0] + 1, k = rnd() % 6; return k === 0 ? d[0] : k === 1 ? d[1] : k === 2 ? Math.max(d[0], Math.min(d[1], rnd() % 5 - 2)) : k === 3 ? Math.min(d[1], d[0] + rnd() % 100) : d[0] + rnd() % w; };
          for (let k = 0, m = Math.min(20000, 2e7 / (F.n + 1)); k < m; k++) test(D.map(one));
          fail(F.open[0], `cannot prove that ${F.name} ensures ${show(F.open[0])}. No counterexample was found, but there are too many cases to try them all: limit its values with requires, or promise less`);
        }
      }
    }
    for (const H of handlers) {
      const P = procs[H.pid], scope = new Map();
      for (const x of H.params) { if (scope.has(x)) fail(H, `${x} is used twice`); if (P.sym[x]) fail(H, `${x} is already the name of a state or neuron in ${P.name}`); scope.set(x, scope.size); }
      const a = gen(P, H, H.body, scope), late = H.late && gen(P, H, H.late, new Map(scope));
      const guards = H.guard.map((d, i) => d && { i, lo: d[0], hi: d[1], n: H.params[i] }).filter(Boolean), gn = 2 * guards.length;
      const enter = f => !gn ? f : (L, r) => { r.steps += gn; for (const g of guards) L[g.i] = Math.max(g.lo, Math.min(g.hi, L[g.i])); f(L, r); };
      const gc = gn ? `    S += ${gn};${guards.map(g => ` v_${g.n} = p_max(${g.lo}, p_min(${g.hi}, v_${g.n}));`).join('')}\n` : '';
      H.run = enter(a.f); H.runLate = late && enter(late.f); H.bodyC = gc + a.c; H.lateC = late && gc + late.c;
      H.steps = 5 + gn + Math.max(a.n, late ? late.n : 0); H.stepsBody = 5 + gn + a.n; H.out = late ? (() => { const o = { ...a.k }; for (const k in late.k) o[k] = Math.max(o[k] || 0, late.k[k]); return o; })() : a.k;
      H.locals = scope; H.nLocals = scope.size + 32; H.worst = H.steps * usPerStep;
      const total = Object.entries(H.out).reduce((x, [k, y]) => x + (k[0] === 'd' ? 1 : y), 0); H.maxOut = total; if (total > 64) fail(H, `{:${H.m}} could send ${total} messages at once. The limit is 64`);
    }
    // no message loops: otherwise the total work could be endless
    const seen = {}; const walk = (id, path) => { if (seen[id] === 1) fail(handlers[id], `messages can go round in a circle: ${path.concat(id).map(i => handlers[i].proc + ' :' + handlers[i].m).join(' -> ')}`); if (seen[id] === 2) return; seen[id] = 1; for (const k in handlers[id].out) if (k !== 'act' && k[0] !== 'd') walk(+k, path.concat(id)); seen[id] = 2; order.unshift(id); };
    const order = []; handlers.forEach(h => walk(h.id, []));
    // A delayed send (send ... after T) keeps at most one message waiting per handler: a new one replaces it.
    // So a handler fed by delayed sends runs at most once per shortest delay, whatever sends to it, and a loop
    // through a delayed send cannot run away: that is how a process sets a timer or splits long work.
    const minDelay = {}; for (const h of handlers) for (const k in h.out) if (k[0] === 'd') { const id = +k.slice(1); minDelay[id] = Math.min(minDelay[id] || Infinity, h.out[k]); }
    handlers.forEach(h => { h.rate = (h.every ? 1e6 / h.every : 0) + (minDelay[h.id] ? 1e6 / minDelay[h.id] : 0); h.internal = !!minDelay[h.id]; });
    for (const id of order) for (const k in handlers[id].out) if (k !== 'act' && k[0] !== 'd') { handlers[k].rate += handlers[id].rate * handlers[id].out[k]; handlers[k].internal = true; }
    for (const h of handlers) if (!h.rate) fail(h, `{:${h.m}} is never sent by another process, so it needs "every:"`);
    const longest = Math.max(...handlers.map(h => h.worst));
    const ms = v => v >= 1000 ? `${+(v / 1000).toFixed(2)} ms` : `${+v.toFixed(v < 10 ? 1 : 0)} µs`;
    const cores = [...new Set(procs.map(P => P.core))];
    for (const h of handlers) { const same = handlers.filter(x => x !== h && x.core === h.core); h.block = Math.max(0, ...same.map(x => x.worst)); h.quickest = h.worst + h.block + extra; if (h.quickest > h.deadline) fail(h, `{:${h.m}} can take ${ms(h.quickest)}, but its deadline is ${ms(h.deadline)}. Its own work takes at most ${ms(h.worst)}${h.block ? `; it may first have to wait ${ms(h.block)} for {:${same.reduce((a, x) => x.worst > a.worst ? x : a).m}}${cores.length > 1 ? ' on core ' + h.core : ''}` : ''}${T ? `, and the scheduler and interrupts can add ${ms(extra)}` : ''}`) }
    const loads = [0, 1].map(c => handlers.filter(h => h.core === c).reduce((a, h) => a + h.rate * h.worst / 1e6, 0) + (c === 0 ? inputs.reduce((a, I) => a + intakeOf(I) / I.every, 0) : 0)), load = Math.max(...loads);
    loads.forEach((l, c) => { if (l > 1) fail(1, cores.length > 1 ? `core ${c} could be needed ${Math.round(l * 100)}% of the time. The limit is 100%` : `this program could need ${Math.round(l * 100)}% of the chip. The limit is 100%`); });
    return { procs, handlers, init, words, load, loads, cores: cores.length, inputs, outputs, fns: procs.fns, fast: !!opt.fast, longest, usPerStep, extra, dispatchCycles: dispatch, target: T, memory: procs.reduce((a, p) => a + p.used, 0), acts: ACTS, id: (p, m) => find[p] && find[p].h[m] ? find[p].h[m].id : -1 };
  }

  function toC(prog, src) {
    const maxOut = Math.max(1, ...prog.handlers.map(h => h.maxOut)), box = prog.procs.map(p => p.mailbox);
    // Integer overflow always wraps (no undefined behaviour), whatever flags the build uses.
    // Timing mode: stop GCC rewriting loops and deleting work, so step counts track real cycles. Define PULSE_FAST to opt out.
    const TIMING_MODE = '#pragma GCC optimize ("-fwrapv")\n#ifndef PULSE_FAST\n#pragma GCC optimize ("-fno-tree-loop-optimize", "-fno-tree-ch", "-fno-unroll-loops", "-fno-tree-dce", "-fno-tree-dse")\n#endif\n';
    let c = `/* Generated by the Pulse compiler. Do not edit. */\n#define N_CORES ${prog.cores > 1 ? 2 : 1}\n#define N_PROC ${prog.procs.length}\n#define N_HANDLER ${prog.handlers.length}\n#define MAX_OUT ${maxOut}\n#define POOL ${box.reduce((a, b) => a + b, 0)}\n#define US_PER_STEP ${prog.usPerStep}\n${prog.fast ? '#ifndef PULSE_FAST\n#define PULSE_FAST\n#endif\n' : ''}${TIMING_MODE}#include "pulse_rt.h"\n\n`;
    for (const P of prog.procs) for (const n in P.sym) { const s = P.sym[n]; c += s.k === 'state' ? `static i32 ${s.c}[${s.size}] = {${Array(s.size).fill(s.init).join(', ')}};\n` : `static Neuron ${s.c}[${s.size}] = {${Array(s.size).fill('{0, 0, -100000}').join(', ')}};\n`; }
    const fn = (h, code, late) => { const names = [...h.locals.keys()]; return `\n/* ${h.proc} on {:${h.m}}${late ? ', after its deadline' : ''} */\nstatic void h${h.id}${late ? '_late' : ''}(const i32 *a) {\n  ${names.map(n => `i32 v_${n} = ${h.params.includes(n) ? `a[${h.params.indexOf(n)}]` : 0}; (void)v_${n};`).join('\n  ')}\n  (void)a;\n${code.replace(/^  /gm, '')}}\n`; };
    const on1 = (h, code) => h.core === 1 ? code.replace(/\bS \+=/g, 'S1 +=').replace(/\bNOW\b/g, 'NOW1').replace(/\bp_send\(/g, 'p_send1(').replace(/\bp_send_after\(/g, 'p_send_after1(').replace(/\bp_act\(/g, 'p_act1(').replace(/\bneuron\(/g, 'neuron1(') : code;
    for (const F of prog.fns || []) c += '\n' + F.c;
    for (const h of prog.handlers) { c += fn(h, on1(h, h.bodyC)); if (h.lateC != null) c += fn(h, on1(h, h.lateC), true); }
    if (prog.inputs.length || prog.outputs.length) {
      const DEV = { timer: 'PIO_TIMER', pin: 'PIO_PIN', adc: 'PIO_ADC', touch: 'PIO_TOUCH', screen: 'PIO_SCREEN', speaker: 'PIO_SPEAKER', log: 'PIO_LOG', extern: 'PIO_EXTERN' };
      c += `\n/* devices: inputs give messages at most once per period; outputs take the value of an act */\n#include "pulse_io.h"\n#define N_INPUT ${prog.inputs.length}\nstatic const PulseInput pulse_inputs[${Math.max(1, prog.inputs.length)}] = {${prog.inputs.map(I => `{${prog.handlers.find(h => h.m === I.m).id}, ${DEV[I.dev]}, ${I.n == null ? -1 : I.n}, ${I.every}, ${I.low ? 1 : 0}, "${I.m}"}`).join(', ') || '{0}'}};\n`;
      c += `#define N_OUTPUT ${prog.acts.length}\nstatic const PulseOutput pulse_outputs[${prog.acts.length}] = {${prog.acts.map(a => { const O = prog.outputs.find(o => o.name === a); return O ? `{${DEV[O.dev]}, ${O.n == null ? -1 : O.n}, ${O.low ? 1 : 0}, "${a}"}` : `{PIO_NONE, -1, 0, "${a}"}`; }).join(', ')}};\n`;
    }
    if (usesExtern(prog)) c += `\n#define PULSE_HAS_EXTERN\n#include "pulse_extern.h"\n${extOut(prog).map(a => `void pulse_out_${a.name}(int32_t value);`).join('\n')}\nstatic void pulse_extern_call(int act, int32_t v) {\n  switch (act) {\n${extOut(prog).map(a => `    case ${a.id}: pulse_out_${a.name}(v); break;`).join('\n')}\n    default: (void)v; break;\n  }\n}\n`;
    c += `\nconst int box_size[N_PROC] = {${box.join(', ')}};\nconst Handler table[N_HANDLER] = {\n${prog.handlers.map(h => `  {h${h.id}, ${h.lateC != null ? `h${h.id}_late` : '0'}, ${h.pid}, ${h.deadline}, ${h.stepsBody}, "${h.proc}:${h.m}", ${h.core}},`).join('\n')}\n};\n`;
    return c;
  }
  const usesExtern = prog => [...prog.inputs, ...prog.outputs].some(d => d.dev === 'extern');
  const extOut = prog => prog.acts.map((name, id) => ({ name, id })).filter(a => prog.outputs.some(o => o.name === a.name && o.dev === 'extern'));
  // The header for the C code beside a program with extern: what it can call and what it has to write.
  function toH(prog) {
    const outs = extOut(prog).map(a => { const r = prog.outputs.find(o => o.name === a.name).range; return `void pulse_out_${a.name}(int32_t value);${r ? `   /* ${r[0]}..${r[1]} */` : ''}`; });
    const ins = prog.inputs.map((I, id) => ({ I, id })).filter(x => x.I.dev === 'extern').map(({ I, id }) => `/* at most one per ${I.every / 1000} ms is taken; false when ${8} are waiting */\nstatic inline bool pulse_give_${I.m}(${I.fields.map(f => 'int32_t v_' + f).join(', ') || 'void'}) { return pulse_give(${[id, ...[0, 1, 2, 3].map(k => I.fields[k] ? 'v_' + I.fields[k] : '0')].join(', ')}); }`);
    return `/* Generated by the Pulse compiler. Do not edit. Include this in the C code beside your Pulse program.\n   That code runs on core 0 and Pulse on core 1, so it may be slow without making Pulse late. */\n#ifndef PULSE_PROGRAM_H\n#define PULSE_PROGRAM_H\n#include <stdbool.h>\n#include <stdint.h>\n#ifdef __cplusplus\nextern "C" {\n#endif\n\n/* You write these. setup and loop may be left out. */\nvoid setup(void);   /* once, before Pulse starts */\nvoid loop(void);    /* again and again */\n${outs.join('\n')}\n\n/* You call these, from setup or loop. */\nbool pulse_give(int input, int32_t a, int32_t b, int32_t c, int32_t d);\nuint32_t pulse_out_lost(void);   /* values dropped because this code was too slow */\n${ins.join('\n')}\n#ifdef __cplusplus\n}\n#endif\n#endif\n`;
  }
  const api = { compile, toC, toH, usesExtern, PulseError, ACTS: CAT_ACTS };
  if (typeof module !== 'undefined') module.exports = api; else root.Pulse = api;
})(this);
