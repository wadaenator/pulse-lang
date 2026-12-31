/* Runs a compiled Pulse program on a simulated chip. Times are whole microseconds.
   Handlers run to completion. policy "deadline" = earliest deadline first, "arrival" = first come, first served.
   A program whose processes sit on two cores gets one scheduler per core; they run side by side in simulated time,
   and a message sent to a process on the other core joins that core's queue when the sending handler finishes. */
(function (root) {
  class Runtime {
    constructor(prog, o = {}) {
      this.p = prog; this.policy = o.policy || 'deadline'; this.onAct = o.onAct || (() => { }); this.onRun = o.onRun; this.onSpike = o.onSpike;
      this.G = Int32Array.from(prog.init); this.count = prog.procs.map(() => 0);
      const n = Math.max(1, ...prog.procs.map(p => (p.core || 0) + 1));
      this.cores = Array.from({ length: n }, () => ({ q: [], clock: 0, job: null }));
      this.timers = new Map();   // handler -> { t, a }: at most one delayed message per handler; a new one replaces it
      this.seq = 0; this.steps = 0; this.now = 0; this.out = [];
      this.stats = { ran: 0, late: 0, dropped: 0, busy: 0, busyBy: this.cores.map(() => 0), lateBy: prog.handlers.map(() => 0), ranBy: prog.handlers.map(() => 0) };
      this.L = new Int32Array(256);
    }
    get q() { return this.cores[0].q; } get clock() { return this.cores[0].clock; } get job() { return this.cores[0].job; }
    put(h, a, t, origin) {
      const H = this.p.handlers[h], P = this.p.procs[H.pid], C = this.cores[P.core || 0];
      if (this.count[H.pid] >= P.mailbox) { // full: drop the oldest message of this process
        const i = C.q.findIndex(m => m.pid === H.pid); C.q.splice(i, 1); this.count[H.pid]--; this.stats.dropped++;
      }
      if (!C.job && C.clock < t) C.clock = t;
      C.q.push({ h, pid: H.pid, a, t, due: t + H.deadline, origin, seq: this.seq++ }); this.count[H.pid]++;
    }
    post(h, a, t) { if (h < 0) return; this.advance(t); this.put(h, a, t, t); }
    advance(T) {
      for (; ;) {
        let best = -1, bt = Infinity, end = false;
        this.cores.forEach((C, c) => {
          if (C.job) { if (C.job.end <= T && C.job.end < bt) { best = c; bt = C.job.end; end = true; } }
          else if (C.q.length && C.clock < T && C.clock < bt) { best = c; bt = C.clock; end = false; }
        });
        let tb = null; for (const [h, tm] of this.timers) if (tm.t <= T && (tb === null || tm.t < this.timers.get(tb).t)) tb = h;
        if (tb !== null && (best < 0 || this.timers.get(tb).t < bt || (this.timers.get(tb).t === bt && !end))) { const tm = this.timers.get(tb); this.timers.delete(tb); this.put(tb, tm.a, tm.t, tm.t); continue; }
        if (best < 0) { for (const C of this.cores) if (!C.job && !C.q.length && C.clock < T) C.clock = T; return; }
        const C = this.cores[best];
        if (end) { // finish: only now do its messages and actions leave
          const j = C.job; C.job = null; C.clock = j.end;
          for (const o of j.out) if (o.act !== undefined) this.onAct(o.act, o.a, j.end, j.m.origin); else if (o.delay) this.timers.set(o.h, { t: j.end + o.delay, a: o.a }); else this.put(o.h, o.a, j.end, j.m.origin);
          continue;
        }
        let b = 0; if (this.policy === 'deadline') for (let i = 1; i < C.q.length; i++) if (C.q[i].due < C.q[b].due) b = i;
        const m = C.q.splice(b, 1)[0], H = this.p.handlers[m.h]; this.count[m.pid]--;
        const late = C.clock + H.stepsBody * this.p.usPerStep > m.due;
        this.now = Math.floor(C.clock / 1000); this.steps = 5; this.out = [];
        this.L.fill(0); for (let i = 0; i < m.a.length; i++) this.L[i] = m.a[i];
        (late && H.runLate ? H.runLate : H.run)(this.L, this);
        if (this.steps > H.steps) throw new Error('step bound broken in ' + H.m);
        const s = this.stats, d = this.steps * this.p.usPerStep; s.ran++; s.busy += d; s.busyBy[best] += d; s.ranBy[m.h]++; if (late) { s.late++; s.lateBy[m.h]++; }
        C.job = { m, end: C.clock + d, out: this.out };
        if (this.onRun) this.onRun(m.pid, m.h, C.clock, C.clock + d, late, best);
      }
    }
  }
  if (typeof module !== 'undefined') module.exports = { Runtime }; else root.PulseRuntime = Runtime;
})(this);
