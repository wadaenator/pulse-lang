/* The garden. Metres, seconds; physics in 1 ms steps. The brain only sees sensor messages. */
(function (root) {
  const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const SIZE = { hawk: .55, snake: .22, dog: .8, pot: .3 }, MUSCLE = 15; // ms from command to movement
  class World {
    constructor(prog, o = {}) {
      this.r = rng(o.seed || 1); this.noise = rng((o.seed || 1) ^ 0x5bd1e995); this.auto = o.auto !== false; this.ms = 0; this.lives = 9; this.energy = 100; this.dead = false; this.cause = {};
      this.cat = { x: 0, y: 0, vy: 0, dir: 1, mode: 'sit', until: 0, vx: 0, look: 25, hurt: -9999 };
      this.threats = []; this.mouse = null; this.nextMouse = 1500; this.nextThreat = 1500; this.todo = []; this.events = [];
      this.met = 0; this.dodged = 0; this.mice = 0; this.react = []; this.trace = o.trace ? [] : null;
      this.rt = new o.Runtime(prog, { policy: o.policy, onRun: o.onRun, onSpike: o.onSpike, onAct: (a, v, t, origin) => { this.todo.push({ a, v, at: Math.ceil(t / 1000) + MUSCLE }); if (a >= 1 && a <= 3 && this.warn) { const d = t / 1000 - this.warn; this.warn = 0; this.react.push(d); this.lastReact = { ms: d, at: this.ms, act: prog.acts[a] }; } if (this.trace && o.trace) this.trace.push(['act', t, a, v]); } });
      const id = (p, m) => prog.id(p, m); this.id = { loom: id('Fear', 'loom'), body: id('Hunger', 'body'), mouse: id('Hunger', 'mouse'), patch: id('Eye', 'patch') };
    }
    send(h, a) { if (this.trace && h >= 0) this.trace.push(['in', this.ms * 1000, h, ...a]); this.rt.post(h, a, this.ms * 1000); }
    add(kind) {
      const c = this.cat, r = this.r, s = r() < .5 ? -1 : 1, t = { kind, s, born: this.ms, hit: false, done: false };
      if (kind === 'hawk') Object.assign(t, { x: c.x + s * 2.6, y: 5.5, v: 13 + r() * 4, go: this.ms + 500 });
      if (kind === 'snake') Object.assign(t, { base: c.x + s * (.75 + r() * .5), y: .12, v: 3.2 + r() * .8, go: this.ms + 500 + r() * 500 }), t.x = t.base;
      if (kind === 'dog') Object.assign(t, { x: c.x + s * 9, y: .4, v: 7.5 + r() * 2, go: this.ms });
      if (kind === 'pot') Object.assign(t, { x: c.x + (r() - .5) * .3, y: 4.2, v: 0, go: this.ms + 300 });
      this.threats.push(t); return t;
    }
    do({ a, v }) {
      const c = this.cat, n = ['walk', 'dash', 'jump', 'climb', 'pounce', 'look'][a], free = c.mode === 'sit' || c.mode === 'walk', up = c.mode === 'fence';
      if (n === 'look') { c.look = v; return; }
      if (n === 'walk' && free) { c.mode = 'walk'; c.dir = Math.sign(v) || 1; c.until = this.ms + 120; }
      if (n === 'dash' && (free || up)) { c.high = up; c.mode = 'dash'; c.dir = Math.sign(v) || 1; c.until = this.ms + 200; }
      if (n === 'jump' && free) { c.mode = 'jump'; c.vy = 4.4; c.vx = 0; }
      if (n === 'climb' && free) { c.mode = 'climb'; c.t0 = this.ms; }
      if (n === 'pounce' && free) { c.mode = 'jump'; c.vy = 1.7; c.dir = Math.sign(v) || 1; c.vx = c.dir * 2.4; c.pounce = true; }
    }
    step() {
      if (this.dead) return; const dt = .001, c = this.cat, ms = ++this.ms;
      this.rt.advance(ms * 1000);
      for (let i = 0; i < this.todo.length; i++) if (this.todo[i].at <= ms) { this.do(this.todo[i]); this.todo.splice(i--, 1); }
      // cat
      if (c.mode === 'walk') { c.x += c.dir * 1.5 * dt; if (ms > c.until) c.mode = 'sit'; }
      else if (c.mode === 'dash') { c.x += c.dir * 6.5 * dt; if (ms > c.until) c.mode = c.high ? 'fence' : 'sit'; }
      else if (c.mode === 'jump') { c.vy -= 9.81 * dt; c.y += c.vy * dt; c.x += c.vx * dt; if (c.y <= 0 && c.vy < 0) { c.y = 0; c.vx = 0; c.pounce = false; c.mode = 'sit'; } }
      else if (c.mode === 'climb') { const p = Math.min(1, (ms - c.t0) / 190); c.y = 1.25 * (1 - (1 - p) ** 2); if (p === 1) { c.mode = 'fence'; c.until = ms + 1000; } }
      else if (c.mode === 'fence' && ms > c.until) { c.mode = 'jump'; c.vy = 0; c.vx = 0; }
      // threats
      let sense = null, top = 0;
      for (const t of this.threats) {
        const dx = c.x - t.x, cy = c.y + .2;
        let vis = 0;
        if (ms >= t.go && !t.done) {
          if (t.kind === 'hawk') { if (!t.lock) { const ty = cy - t.y, L = Math.hypot(dx, ty) || 1; t.ux = dx / L; t.uy = ty / L; if (L < 1.3) t.lock = 1; } if (t.y < .25 || t.up) { t.up = 1; t.uy = Math.min(.8, t.uy + dt * 6); } t.x += t.ux * t.v * dt; t.y += t.uy * t.v * dt; vis = !t.up; if (t.up && t.y > 5) t.done = 1; }
          if (t.kind === 'snake') { const out = Math.abs(t.x - t.base); if (!t.back) { t.x -= t.s * t.v * dt; vis = 1; if (out > 1.5) t.back = 1; } else { t.x += t.s * 1.5 * dt; if (out < .03) t.done = 1; } }
          if (t.kind === 'dog') { t.x -= t.s * t.v * dt; vis = Math.sign(dx) === -t.s; if (dx * t.s > 8) t.done = 1; }
          if (t.kind === 'pot') { t.v += 9.81 * dt; t.y -= t.v * dt; vis = 1; if (t.y < .1) { t.y = .1; t.done = 1; t.broken = ms; } }
          const w = t.kind === 'dog' ? .52 : t.kind === 'pot' ? .34 : .34, h = t.kind === 'dog' ? .5 : t.kind === 'snake' ? .3 : .36;
          if (!t.hit && !t.back && !t.up && Math.abs(c.x - t.x) < w && Math.abs(cy - t.y) < h) { t.hit = true; if (ms - c.hurt > 600) { c.hurt = ms; this.lives--; this.cause[t.kind] = (this.cause[t.kind] || 0) + 1; this.events.push({ ms, text: 'hit', kind: t.kind }); if (this.lives <= 0) this.dead = true; } }
        }
        if (vis) { const d = Math.max(.15, Math.hypot(dx, cy - t.y)), rate = Math.round(SIZE[t.kind] * t.v / (d * d) * 100); if (rate > top) { top = rate; this.close = t.born + t.kind; const above = t.y - cy > .5; sense = [above ? (t.x < c.x || (t.x === c.x && t.s < 0) ? 2 : 3) : (t.x < c.x ? 0 : 1), Math.min(rate, 2000), Math.round(SIZE[t.kind] * 100)]; } }
        if (t.done && !t.counted) { t.counted = true; this.met++; if (!t.hit) { this.dodged++; this.events.push({ ms, text: 'dodged', kind: t.kind }); } }
      }
      this.threats = this.threats.filter(t => !t.done || (t.broken && ms - t.broken < 900));
      if (this.auto && ms >= this.nextThreat) { const k = ['hawk', 'snake', 'dog', 'pot'][Math.floor(this.r() * 4)]; this.add(k); this.nextThreat = ms + Math.max(1300, 2600 - ms / 60) + this.r() * 1400; }
      // food
      if (!this.mouse && ms >= this.nextMouse) this.mouse = { x: c.x + (this.r() < .5 ? -1 : 1) * (2 + this.r() * 2), dir: 1, turn: 0 };
      const m = this.mouse; if (m) { if (ms > m.turn) { m.dir = this.r() < .5 ? -1 : 1; m.turn = ms + 300 + this.r() * 900; } m.x += m.dir * .5 * dt; if (Math.abs(m.x - c.x) > 7) this.mouse = null; else if (c.pounce && Math.abs(m.x - c.x) < .28 && c.y < .25) { this.mouse = null; this.mice++; this.energy = Math.min(100, this.energy + 30); this.nextMouse = ms + 2000 + this.r() * 3000; this.events.push({ ms, text: 'caught', kind: 'mouse' }); } }
      this.energy -= 1.8 * dt; if (this.energy <= 0) { this.lives--; this.cause.hunger = (this.cause.hunger || 0) + 1; this.energy = 40; if (this.lives <= 0) this.dead = true; }
      // senses
      const N = this.noise;
      if (ms % 4 === 0) { if (!sense) this.warn = 0; else if (sense[1] > 75 && !this.warn && this.seen !== this.close) { this.warn = ms; this.seen = this.close; } // reaction time runs from the first clear warning of each threat
        const s = sense || [Math.floor(N() * 4), 0, 20]; this.send(this.id.loom, [s[0], Math.max(0, s[1] + Math.round((N() - .5) * 30)) + (N() < .02 ? 90 : 0), s[2]]); }
      if (ms % 100 === 0) this.send(this.id.body, [Math.round(this.energy)]);
      if (ms % 20 === 0 && this.mouse) this.send(this.id.mouse, [Math.round((this.mouse.x - c.x) * 100)]);
      if (ms % 200 === 0) for (let i = 0; i < 50; i++) { const x = c.x + (i - 24.5) * .24; let l = 100 + Math.round(N() * 8); if (this.mouse && Math.abs(this.mouse.x - x) < .12) l += 60; for (const t of this.threats) if (Math.abs(t.x - x) < .3) l += 90; this.send(this.id.patch, [i, l]); }
    }
  }
  if (typeof module !== 'undefined') module.exports = { World }; else root.World = World;
})(this);
