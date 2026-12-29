# Pulse runtime and earliest-deadline-first scheduler for MicroPython: the same rules as pulse_rt.h and pulse_sched.h.
import micropython
NOW = 0
outbox = []

@micropython.native
def p_abs(a):
    return -a if a < 0 else a
@micropython.native
def p_min(a, b):
    return a if a < b else b
@micropython.native
def p_max(a, b):
    return a if a > b else b
@micropython.native
def p_div(a, b):
    if b == 0: return 0
    q = a // b
    if q < 0 and q * b != a: q += 1
    return q
@micropython.native
def p_mod(a, b):
    if b == 0: return 0
    return a - b * p_div(a, b)
@micropython.native
def clampi(i, n):
    return 0 if i < 0 else (n - 1 if i >= n else i)
@micropython.native
def p_send(h, a, b, c, d):
    outbox.append((-1, h, a, b, c, d))
@micropython.native
def p_act(act, a):
    outbox.append((act, 0, a, 0, 0, 0))
@micropython.native
def neuron(n, inp, leak, threshold, rest):
    if NOW - n[2] < rest: return False
    dt = NOW - n[1]; v = n[0]; p = leak
    if dt > 63: v = 0
    else:
        for b in range(6):
            if dt >> b & 1: v = (v * p) >> 8
            p = (p * p) >> 8
    v += inp
    n[0] = v if v > 0 else 0; n[1] = NOW
    if n[0] < threshold: return False
    n[0] = 0; n[2] = NOW
    return True

class Scheduler:
    def __init__(self, table, box_size, us_per_step, on_act):
        self.table = table; self.box = box_size; self.us = us_per_step; self.on_act = on_act
        self.pool = []; self.count = [0] * len(box_size); self.seq = 0
        self.clk = 0; self.job_end = 0; self.busy = False; self.late = 0; self.dropped = 0

    @micropython.native
    def put(self, h, a, b, c, t):
        pid = self.table[h][2]; pool = self.pool
        if self.count[pid] >= self.box[pid]:
            o = -1
            for i in range(len(pool)):
                if self.table[pool[i][2]][2] == pid and (o < 0 or pool[i][1] < pool[o][1]): o = i
            pool[o] = pool[-1]; pool.pop(); self.count[pid] -= 1; self.dropped += 1
        pool.append((t + self.table[h][3], self.seq, h, a, b, c)); self.seq += 1; self.count[pid] += 1

    @micropython.native
    def flush(self, t):
        global outbox
        out = outbox; outbox = []
        for m in out:
            if m[0] >= 0: self.on_act(t, m[0], m[2])
            else: self.put(m[1], m[2], m[3], m[4], t)

    @micropython.native
    def advance(self, T):
        global NOW
        pool = self.pool
        while True:
            if self.busy:
                if self.job_end > T: return
                self.busy = False; self.clk = self.job_end; self.flush(self.clk)
            if not pool:
                if self.clk < T: self.clk = T
                return
            if self.clk >= T: return
            b = 0
            for i in range(1, len(pool)):
                if pool[i][0] < pool[b][0] or (pool[i][0] == pool[b][0] and pool[i][1] < pool[b][1]): b = i
            m = pool[b]; pool[b] = pool[-1]; pool.pop()
            H = self.table[m[2]]; self.count[H[2]] -= 1
            late = self.clk + H[4] * self.us > m[0]
            if late: self.late += 1
            NOW = self.clk // 1000
            f = H[1] if late and H[1] is not None else H[0]
            s = f((m[3], m[4], m[5], 0))
            self.job_end = self.clk + (5 + s) * self.us; self.busy = True
