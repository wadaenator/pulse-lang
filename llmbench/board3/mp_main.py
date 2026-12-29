# Round 3 in MicroPython: one two-core program per boot. handle() runs on core 0 at the recorded times; core1()
# runs on core 1 as MicroPython's second thread. After each program the board saves its result and resets,
# so no core-1 loop is left running. When all are done it prints the results every 20 s.
import time, machine, struct, _thread, os
import progs
STATE = 'r3state.txt'
KEY = 'v3:' + str(len(progs.PROGS)) + ':' + ','.join(p[0] + p[1] + p[2] for p in progs.PROGS)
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
say('round 3 MicroPython: %d of %d programs done' % (len(done), len(progs.PROGS)))
if len(done) < len(progs.PROGS):
    name, model, task = progs.PROGS[len(done)]
    say('program %d of %d: python %s %s: loading' % (len(done) + 1, len(progs.PROGS), model, task))
    tr = __import__('tr_' + task); mod = __import__(name)
    # The inboxes are single-writer rings and each core keeps its own action log, so the cores never wait on a
    # lock held by the other (MicroPython's locks spin, and a core polling one can starve the other).
    # Everything core 1 calls is a closure: it reaches its data through closure cells, never through this
    # module's globals (on the board, a helper called from the solution's module could not see them).
    def make(acts, gid, tus, tms, tdiff):
        ring = [[0] * 17, [0] * 17]; rw = [0, 0]; rr = [0, 0]
        logs = [([], [], []), ([], [], [])]; c1 = [None]; t0 = [0]
        def time_us(): return tdiff(tus(), t0[0])
        def me(): return 1 if gid() == c1[0] else 0
        def act(n, v):
            L = logs[me()]; L[0].append(time_us()); L[1].append(acts.index(n)); L[2].append(v)
        def send(v):
            o = 1 - me(); w = rw[o]; n = (w + 1) % 17; t = tms()
            while n == rr[o]:
                if tdiff(tms(), t) > 2000: raise RuntimeError('send waited 2 s: core %d never took its messages' % o)
            ring[o][w] = v; rw[o] = n
        def recv():
            m = me(); r = rr[m]
            if r == rw[m]: return None
            v = ring[m][r]; rr[m] = (r + 1) % 17; return v
        return time_us, act, send, recv, logs, c1, t0
    acts = tr.ACTS
    time_us, act, send, recv, logs, core1_id, t0 = make(acts, _thread.get_ident, time.ticks_us, time.ticks_ms, time.ticks_diff)
    mod.act = act; mod.send = send; mod.recv = recv; mod.lock = _thread.allocate_lock(); mod.time_us = time_us
    ev = []
    for i in range(tr.N):
        t, m, a0, a1, a2 = struct.unpack_from('<iiiii', tr.EV, i * 20)
        ev.append((t, tr.MSGS[m], (a0, a1, a2)[:tr.NF[m]]))
    err = ['']; started = [0]
    def make1(c1main, gid, err, started, core1_id):
        def run1():
            core1_id[0] = gid(); started[0] = 1
            try: c1main()
            except Exception as e: err[0] = 'core1 %s: %s' % (type(e).__name__, e)
        return run1
    run1 = make1(mod.core1, _thread.get_ident, err, started, core1_id)
    time.sleep_ms(3000)
    import gc; gc.collect()
    say('  starting core 1')
    t0[0] = time.ticks_add(time.ticks_us(), 100000)
    _thread.start_new_thread(run1, ())
    w0 = time.ticks_ms()
    while not started[0] and time.ticks_diff(time.ticks_ms(), w0) < 1000: pass
    if not started[0]: say('  core 1 did not start')
    say('  replaying %d messages' % tr.N)
    handle = mod.handle; worst_h = 0
    for t, m, a in ev:
        while time_us() < t: pass
        h0 = time.ticks_us()
        try: handle(m, a, t // 1000)
        except Exception as e:
            err[0] = err[0] or 'handle %s: %s' % (type(e).__name__, e); say('  stopped: ' + err[0]); break
        d = time.ticks_diff(time.ticks_us(), h0)
        if d > worst_h: worst_h = d
    nacts = lambda: len(logs[0][0]) + len(logs[1][0])
    say('  messages done, %d of %d actions so far%s' % (nacts(), tr.NW, ('; ' + err[0]) if err[0] else ''))
    end = ev[-1][0] + 300000
    while time_us() < end and nacts() < tr.NW and not err[0]: time.sleep_ms(1)
    time.sleep_ms(20)
    allv = sorted([(logs[c][0][i], logs[c][1][i], logs[c][2][i]) for c in (0, 1) for i in range(len(logs[c][0]))])
    lt = [x[0] for x in allv]; la = [x[1] for x in allv]; lv = [x[2] for x in allv]
    ok = len(lt) == tr.NW; worst = [0] * len(acts); late = [0] * len(acts); sl = [0] * len(acts); nl = [0] * len(acts)
    for a in range(len(acts)):
        gi = 0
        for w in range(tr.NW):
            wt, wa, wv = struct.unpack_from('<ibi', tr.WANT, w * 9)
            if wa != a: continue
            while gi < len(lt) and la[gi] != a: gi += 1
            if gi >= len(lt) or lv[gi] != wv: ok = False; break
            lat = lt[gi] - wt
            if lat > worst[a]: worst[a] = lat
            sl[a] += max(lat, 0); nl[a] += 1
            if lat > tr.LIM[a]: late[a] += 1
            gi += 1
    line = 'R python %s %s %d/%d %s %s %s %s handle_worst_us=%d%s' % (model, task, len(lt), tr.NW, 'OK' if ok else 'WRONG', ' '.join(str(x) for x in worst), ' '.join('%.1f' % (sl[i] / nl[i] if nl[i] else 0) for i in range(len(acts))), ' '.join(str(x) for x in late), worst_h, (' ' + err[0].replace(' ', '_')) if err[0] else '')
    done.append(line)
    say(line)
    say('  saving and restarting')
    with open(STATE, 'w') as f: f.write(KEY + '\n' + '\n'.join(done) + '\n')
    time.sleep_ms(1500)
    machine.reset()
p = 0
while True:
    p += 1
    say('=== LLM BENCH ROUND 3 (two cores, MicroPython Arm, 150 MHz): %d programs, printout %d ===' % (len(done), p))
    say('lang model task acts/wanted values worst_us_by_action mean_us_by_action late_by_action handle_worst')
    for l in done: say(l)
    say('=== end ===  (to run again: delete r3state.txt, or flash the firmware anew after a nuke)')
    time.sleep_ms(20000)
