# The storm (E4) again in MicroPython, with the messages generated and timed in C (module stormgen), to separate
# MicroPython's own cost of taking in messages from the bench's replay. One run per boot, three runs per program.
# Programs: an empty program (ack only) fed by the Python replay of round 4 and by the C feeder, then the
# reference and the three models' solutions, fed by C.
import time, machine, _thread, gc, array
import stormgen as sg
import progs
RUNS = 3
STATE = 'r4storm.txt'
KEY = 'r4s:' + progs.KEY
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
STORM = [[1000, 400], [3000, 400], [5000, 400], [7000, 400], [10000, 400], [15000, 400]]
if len(done) < TOTAL:
    name, model, feed, W = progs.PROGS[len(done) // RUNS]; run_no = len(done) % RUNS + 1
    gc.collect()
    say('storm follow-up: run %d of %d: python %s, fed by %s, run %d of %d (free memory %d KB)' % (len(done) + 1, TOTAL, model, feed, run_no, RUNS, gc.mem_free() // 1024))
    mod = __import__(name)
    def make(gid, now, n0, n1):
        lt = [array.array('i', bytes(4 * n0)), array.array('i', bytes(4 * n1))]
        lv = [array.array('i', bytes(4 * n0)), array.array('i', bytes(4 * n1))]
        la = [bytearray(n0), bytearray(n1)]; cnt = [0, 0]; c1 = [None]; cap = [n0, n1]
        def act(n, v):
            c = 1 if gid() == c1[0] else 0; i = cnt[c]
            if i < cap[c]: lt[c][i] = now(); lv[c][i] = v; la[c][i] = 0 if n == 'ack' else 1; cnt[c] = i + 1
        return act, lt, lv, la, cnt, c1
    act, lt, lv, la, cnt, core1_id = make(_thread.get_ident, sg.now, 6000, 17000)
    mod.act = act; mod.lock = _thread.allocate_lock(); mod.time_us = sg.now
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
    sg.start(100000)
    _thread.start_new_thread(run1, ())
    w0 = time.ticks_ms()
    while not started[0] and time.ticks_diff(time.ticks_ms(), w0) < 1000: pass
    plag = [0] * 6; plsum = [0] * 6; pln = [0] * 6
    if feed == 'C':
        nxt = sg.next; now = sg.now
        while True:
            e = nxt()
            if e is None: break
            h0 = now()
            if e[0] == 0: handle('sample', (e[1], e[2]), e[3] // 1000)
            else: handle('touch', (e[1],), e[3] // 1000)
            d = now() - h0
            if d > worst_h: worst_h = d
        lagmax = sg.lag()
    else:   # the Python replay of round 4: xorshift and timing in Python
        x = [2463534242]
        def xs():
            v = x[0]; v ^= (v << 13) & 0xffffffff; v ^= v >> 17; v ^= (v << 5) & 0xffffffff; x[0] = v; return v
        now = sg.now; t = 5000; nextTouch = 5000 + xs() % 3000; k = 0
        tx = []; tt = []; svp = array.array('i', bytes(4 * 16500)); nsp = 0
        for rate, ms in STORM:
            end = t + ms * 1000; step = (2000000 + rate) // (2 * rate)
            while t < end:
                while nextTouch <= t:
                    tx.append(xs() % 1000); tt.append(nextTouch)
                    while now() < nextTouch: pass
                    l = now() - nextTouch; plag[k] = max(plag[k], l); plsum[k] += l; pln[k] += 1
                    handle('touch', (tx[-1],), nextTouch // 1000)
                    nextTouch += 4000 + xs() % 3000
                v = xs() % 1048573; svp[nsp] = v
                while now() < t: pass
                l = now() - t; plag[k] = max(plag[k], l); plsum[k] += l; pln[k] += 1
                h0 = now(); handle('sample', (nsp, v), t // 1000); d = now() - h0
                if d > worst_h: worst_h = d
                nsp += 1; t += step
            k += 1
        lagmax = tuple(plag) + tuple(plsum[i] // max(1, pln[i]) for i in range(6))
    endt = sg.now() + 300000
    while sg.now() < endt and not err[0]: time.sleep_ms(5)
    time.sleep_ms(30)
    def merged():
        i = 0; j = 0; n0 = cnt[0]; n1 = cnt[1]; t0l = lt[0]; t1l = lt[1]
        while i < n0 or j < n1:
            if j >= n1 or (i < n0 and t0l[i] <= t1l[j]): yield t0l[i], la[0][i], lv[0][i]; i += 1
            else: yield t1l[j], la[1][j], lv[1][j]; j += 1
    if feed == 'C':
        ns, nt = sg.counts(); sample = sg.sample; touch = sg.touch
    else:
        ns = nsp; nt = len(tx); sample = lambda i: svp[i]; touch = lambda i: (tt[i], tx[i])
    gc.collect()
    seen = bytearray(ns); per = [0] * 6; late_o = wrong = 0; ai = 0; worst_a = 0; late_a = 0; arrival = sg.arrival; G = sg.G
    for t, a, v in merged():
        if a == 0:
            if ai >= nt or v != touch(ai)[1]: wrong += 1
            else:
                lat = t - touch(ai)[0]; worst_a = max(worst_a, lat); late_a += lat > 100
            ai += 1; continue
        low = v & 4095; g = v >> 12; best = -1; sid = low
        while sid < ns:
            if not seen[sid] and arrival(sid)[0] <= t and G(sample(sid), W) == g: best = sid
            sid += 4096
        if best < 0: wrong += 1; continue
        seen[best] = 1; at, p = arrival(best)
        if t - at > 20000: late_o += 1
        else: per[p] += 1
    ok = ai == nt and not (late_o or wrong or late_a)
    line = 'R python %s feed=%s run%d %s %d/%d ontime_per_step=%s late_outs=%d wrong=%d worst_ack_us=%d late_acks=%d/%d intake_lag_max_us=%s intake_lag_mean_us=%s handle_worst_us=%d%s' % (
        model, feed, run_no, 'OK' if ok else 'FAIL', sum(per), ns, ','.join(str(c) for c in per), late_o, wrong, worst_a, late_a, nt,
        ','.join(str(lagmax[i]) for i in range(6)), ','.join(str(lagmax[6 + i]) for i in range(6)), worst_h, (' ' + err[0].replace(' ', '_')) if err[0] else '')
    say(line)
    done.append(line)
    with open(STATE, 'w') as f: f.write(KEY + '\n' + '\n'.join(done) + '\n')
    time.sleep_ms(500)
    machine.reset()
p = 0
while True:
    p += 1
    say('=== STORM FOLLOW-UP (MicroPython Arm, 150 MHz, messages fed by C or by Python): %d runs, printout %d ===' % (len(done), p))
    for l in done: say(l)
    say('=== end ===')
    time.sleep_ms(20000)
