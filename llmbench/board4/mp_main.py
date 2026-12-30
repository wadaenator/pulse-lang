# Round 4 in MicroPython: one run per boot, three runs per program. handle() runs on core 0 at the recorded
# times, core1() on core 1 as MicroPython's second thread. The result goes to a file and the board resets.
# E4 (the storm) is generated here with the same xorshift as on the computer.
import time, machine, struct, _thread, gc
import progs
RUNS = 3
STATE = 'r4state.txt'
KEY = 'r4:' + progs.KEY
uart = machine.UART(0, 115200)
def say(s):
    print(s); uart.write(s + '\n')
def load():
    try:
        with open(STATE) as f: lines = f.read().split('\n')
        if lines[0] == KEY: return [l for l in lines[1:] if l]
    except OSError: pass
    return []
done = load()
TOTAL = len(progs.PROGS) * RUNS
def mix(s, j): return (s * 33 + s // 32 + j) % 1048573
def Gf(v, W):
    s = v
    for j in range(W): s = (s * 33 + s // 32 + j) % 1048573
    return s
if len(done) < TOTAL:
    name, model, task, W = progs.PROGS[len(done) // RUNS]; run_no = len(done) % RUNS + 1
    gc.collect(); say('round 4 MicroPython: run %d of %d: python %s %s, run %d of %d (free memory %d KB)' % (len(done) + 1, TOTAL, model, task, run_no, RUNS, gc.mem_free() // 1024))
    tr = __import__('tr_' + task); mod = __import__(name)
    def make(acts, gid, tus, tdiff, n_max):
        # each core logs into its own preallocated arrays; nothing core 1 calls looks up module globals
        import array
        n0 = min(n_max, 6000)   # core 0 mostly answers touches and queries; core 1 does most outs
        lt = [array.array('i', bytes(4 * n0)), array.array('i', bytes(4 * n_max))]
        lv = [array.array('i', bytes(4 * n0)), array.array('i', bytes(4 * n_max))]
        la = [bytearray(n0), bytearray(n_max)]; cnt = [0, 0]; c1 = [None]; t0 = [0]; cap = [n0, n_max]
        def time_us(): return tdiff(tus(), t0[0])
        def act(n, v):
            c = 1 if gid() == c1[0] else 0; i = cnt[c]
            if i < cap[c]: lt[c][i] = time_us(); lv[c][i] = v; la[c][i] = acts.index(n); cnt[c] = i + 1
        return time_us, act, lt, lv, la, cnt, c1, t0
    big = 17000 if task == 'E4' else 4000
    gc.collect()
    time_us, act, lt, lv, la, cnt, core1_id, t0 = make(tr.ACTS, _thread.get_ident, time.ticks_us, time.ticks_diff, big)
    mod.act = act; mod.lock = _thread.allocate_lock(); mod.time_us = time_us
    err = ['']; started = [0]
    def make1(c1main, gid, err, started, core1_id):
        def run1():
            core1_id[0] = gid(); started[0] = 1
            try: c1main()
            except Exception as e: err[0] = 'core1 %s: %s' % (type(e).__name__, e)
        return run1
    run1 = make1(mod.core1, _thread.get_ident, err, started, core1_id)
    handle = mod.handle; worst_h = 0
    gc.collect()
    t0[0] = time.ticks_add(time.ticks_us(), 100000)
    _thread.start_new_thread(run1, ())
    w0 = time.ticks_ms()
    while not started[0] and time.ticks_diff(time.ticks_ms(), w0) < 1000: pass
    sv = None; tt = []; tx = []
    if task == 'E4':
        import array
        sv = array.array('i', bytes(4 * 16500)); ns = 0
        x = [2463534242]
        def xs():
            v = x[0]; v ^= (v << 13) & 0xffffffff; v ^= v >> 17; v ^= (v << 5) & 0xffffffff; x[0] = v; return v
        t = 5000; nextTouch = 5000 + xs() % 3000; last = 0
        for rate, ms in tr.STORM:
            end = t + ms * 1000; step = (2000000 + rate) // (2 * rate)
            while t < end:
                while nextTouch <= t:
                    tx.append(xs() % 1000); tt.append(nextTouch)
                    while time_us() < nextTouch: pass
                    handle('touch', (tx[-1],), nextTouch // 1000)
                    nextTouch += 4000 + xs() % 3000
                v = xs() % 1048573; sv[ns] = v
                while time_us() < t: pass
                h0 = time.ticks_us(); handle('sample', (ns, v), t // 1000); d = time.ticks_diff(time.ticks_us(), h0)
                if d > worst_h: worst_h = d
                ns += 1; last = t; t += step
    else:
        last = 0
        for i in range(tr.N):
            t, m, a0 = struct.unpack_from('<iii', tr.EV, i * 12)
            mn = tr.MSGS[m]; a = (a0,) if tr.NF[m] else ()
            while time_us() < t: pass
            h0 = time.ticks_us()
            try: handle(mn, a, t // 1000)
            except Exception as e:
                err[0] = err[0] or 'handle %s: %s' % (type(e).__name__, e); break
            d = time.ticks_diff(time.ticks_us(), h0)
            if d > worst_h: worst_h = d
            last = t
    nw = tr.NW if task in ('E1', 'E3') else 0
    if task == 'E2':
        for i in range(tr.N):
            if struct.unpack_from('<iii', tr.EV, i * 12)[1] == 1: nw += 2
    endt = last + 300000
    while time_us() < endt and not err[0] and (task == 'E4' or cnt[0] + cnt[1] < nw): time.sleep_ms(1)
    time.sleep_ms(30)
    # Merge the two per-core logs by time on the fly (each is already in time order), so no big list is built.
    def merged():
        i = 0; j = 0; n0 = cnt[0]; n1 = cnt[1]; t0l = lt[0]; t1l = lt[1]
        while i < n0 or j < n1:
            if j >= n1 or (i < n0 and t0l[i] <= t1l[j]): yield t0l[i], la[0][i], lv[0][i]; i += 1
            else: yield t1l[j], la[1][j], lv[1][j]; j += 1
    n = cnt[0] + cnt[1]; ok = True; info = ''
    gc.collect()
    if task in ('E1', 'E3'):
        lim = 25000 if task == 'E1' else 15000; worst = 0; s = 0; late = 0; i = 0
        ok = n == tr.NW
        for t, a, v in merged():
            if i >= tr.NW: break
            wt, wv = struct.unpack_from('<ii', tr.WANT, i * 8)
            if v != wv: ok = False; break
            lat = t - wt; worst = max(worst, lat); s += lat; late += lat > lim; i += 1
        info = '%d/%d worst_us=%d mean_us=%d late=%d' % (n, tr.NW, worst, s // max(1, tr.NW), late)
        if late: ok = False
    elif task == 'E2':
        import array
        st = array.array('i', bytes(4 * tr.N)); ns2 = 0; queries = array.array('i', bytes(4 * 1000)); nq = 0
        pre = array.array('i', bytes(4 * (tr.N + 1)))
        for i in range(tr.N):
            t, m, a0 = struct.unpack_from('<iii', tr.EV, i * 12)
            if m == 0: st[ns2] = t; pre[ns2 + 1] = pre[ns2] + Gf(a0, W) % 1000; ns2 += 1
            elif nq < 1000: queries[nq] = t; nq += 1
        torn = stale = late = bad = 0; worst = 0; kn = 0; kh = 0; qi = 0; first = None
        for t, a, v in merged():
            if first is None: first = (t, a, v); continue
            A = first; B = (t, a, v); first = None
            if qi >= nq: bad += 1; continue
            tq = queries[qi]; qi += 1
            while kn < ns2 and st[kn] <= tq - 2000: kn += 1
            while kh < ns2 and st[kh] <= tq: kh += 1
            if A[1] != 0 or B[1] != 1 or not (0 <= A[2] <= ns2): bad += 1; continue
            if pre[A[2]] != B[2]: torn += 1
            if A[2] < kn or A[2] > kh: stale += 1
            lat = B[0] - tq; worst = max(worst, lat); late += lat > 100
        bad += nq - qi
        ok = n == 2 * nq and not (torn or stale or late or bad)
        info = '%d/%d torn=%d stale=%d worst_answer_us=%d late=%d badpairs=%d' % (n, 2 * nq, torn, stale, worst, late, bad)
    else:
        STORM = tr.STORM
        def arrival_phase(i):
            t = 5000; base = 0; p = 0
            for rate, ms in STORM:
                end = t + ms * 1000; st = (2000000 + rate) // (2 * rate); k = (end - t + st - 1) // st
                if i < base + k: return t + (i - base) * st, p
                t += k * st; base += k; p += 1
            return -1, 5
        seen = bytearray(ns); per = [0] * 6; late_o = wrong = 0; ai = 0; worst_a = 0; late_a = 0
        for t, a, v in merged():
            if a == 0:
                if ai >= len(tx) or v != tx[ai]: wrong += 1
                else:
                    lat = t - tt[ai]; worst_a = max(worst_a, lat); late_a += lat > 100
                ai += 1; continue
            low = v & 4095; g = v >> 12; best = -1
            sid = low
            while sid < ns:
                if not seen[sid] and arrival_phase(sid)[0] <= t and Gf(sv[sid], W) % 1000 == g: best = sid
                sid += 4096
            if best < 0: wrong += 1; continue
            seen[best] = 1; at, p = arrival_phase(best)
            if t - at > 20000: late_o += 1
            else: per[p] += 1
        ok = ai == len(tx) and not (late_o or wrong or late_a)
        info = '%d/%d ontime_per_step=%s late_outs=%d wrong=%d worst_ack_us=%d late_acks=%d' % (sum(per), ns, ','.join(str(c) for c in per), late_o, wrong, worst_a, late_a)
    line = 'R python %s %s run%d %s %s handle_worst_us=%d%s' % (model, task, run_no, 'OK' if ok else 'FAIL', info, worst_h, (' ' + err[0].replace(' ', '_')) if err[0] else '')
    say(line)
    done.append(line)
    with open(STATE, 'w') as f: f.write(KEY + '\n' + '\n'.join(done) + '\n')
    time.sleep_ms(500)
    machine.reset()
p = 0
while True:
    p += 1
    say('=== LLM BENCH ROUND 4 (two cores, MicroPython Arm, 150 MHz): %d runs, printout %d ===' % (len(done), p))
    for l in done: say(l)
    say('=== end ===')
    time.sleep_ms(20000)
