/* Runs a compiled Pulse program on a simulated chip. Times are whole microseconds.
   Handlers run to completion. policy "deadline" = earliest deadline first, "arrival" = first come, first served. */
(function (root) {
  class Runtime {
    constructor(prog, o = {}) {
      this.p = prog; this.policy = o.policy || 'deadline'; this.onAct = o.onAct || (() => { }); this.onRun = o.onRun; this.onSpike = o.onSpike;
      this.G = Int32Array.from(prog.init); this.q = []; this.count = prog.procs.map(() => 0);
      this.clock = 0; this.job = null; this.seq = 0; this.steps = 0; this.now = 0; this.out = [];
      this.stats = { ran: 0, late: 0, dropped: 0, busy: 0, lateBy: prog.handlers.map(() => 0), ranBy: prog.handlers.map(() => 0) };
      this.L = new Int32Array(256);
    }
    put(h, a, t, origin) {
      const H = this.p.handlers[h], P = this.p.procs[H.pid];
      if (this.count[H.pid] >= P.mailbox) { // full: drop the oldest message of this process
        const i = this.q.findIndex(m => m.pid === H.pid); this.q.splice(i, 1); this.count[H.pid]--; this.stats.dropped++;
      }
      this.q.push({ h, pid: H.pid, a, t, due: t + H.deadline, origin, seq: this.seq++ }); this.count[H.pid]++;
    }
    post(h, a, t) { if (h < 0) return; this.advance(t); this.put(h, a, t, t); }
    advance(T) {
      for (; ;) {
        if (this.job) { // finish: only now do its messages and actions leave
          if (this.job.end > T) return;
          const j = this.job; this.job = null; this.clock = j.end;
          for (const o of j.out) if (o.act !== undefined) this.onAct(o.act, o.a, j.end, j.m.origin); else this.put(o.h, o.a, j.end, j.m.origin);
        }
        if (!this.q.length) { if (this.clock < T) this.clock = T; return; }
        if (this.clock >= T) return;
        let b = 0; if (this.policy === 'deadline') for (let i = 1; i < this.q.length; i++) if (this.q[i].due < this.q[b].due) b = i;
        const m = this.q.splice(b, 1)[0], H = this.p.handlers[m.h]; this.count[m.pid]--;
        const late = this.clock + H.stepsBody * this.p.usPerStep > m.due;
        this.now = Math.floor(this.clock / 1000); this.steps = 5; this.out = [];
        this.L.fill(0); for (let i = 0; i < m.a.length; i++) this.L[i] = m.a[i];
        (late && H.runLate ? H.runLate : H.run)(this.L, this);
        if (this.steps > H.steps) throw new Error('step bound broken in ' + H.m);
        const s = this.stats, d = this.steps * this.p.usPerStep; s.ran++; s.busy += d; s.ranBy[m.h]++; if (late) { s.late++; s.lateBy[m.h]++; }
        this.job = { m, end: this.clock + d, out: this.out };
        if (this.onRun) this.onRun(m.pid, m.h, this.clock, this.clock + d, late);
      }
    }
  }
  if (typeof module !== 'undefined') module.exports = { Runtime }; else root.PulseRuntime = Runtime;
})(this);
