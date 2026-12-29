# LLM benchmark timing for MicroPython: replays each task's first 1,000 messages 5 times through every passing
# Python solution (plain bytecode, as written), timing each call with ticks_us, then prints the results every 20 s.
import time, machine, struct
import progs
LOOPS = 5
uart = machine.UART(0, 115200)
def say(s):
    print(s); uart.write(s + '\n')
time.sleep_ms(3000)
res = []
for name, model, task, want_n, want_sum in progs.PROGS:
    tr = __import__('tr_' + task); mod = __import__(name)
    st = [0, 0]
    def act(a, v, st=st, acts=tr.ACTS):
        st[0] += 1; st[1] = (st[1] * 31 + acts.index(a) * 7 + v) & 0xffffffff
    mod.act = act
    worst = 0; total = 0; n = 0; data = tr.DATA; nf = tr.NF; msgs = tr.MSGS; unpack = struct.unpack_from; diff = time.ticks_diff; us = time.ticks_us
    for L in range(LOOPS):
        for i in range(tr.N):
            t, m, _, a0, a1, a2 = unpack('<ibbiii', data, i * 18)
            k = nf[m]; a = (a0,) if k == 1 else (a0, a1) if k == 2 else (a0, a1, a2)
            msg = msgs[m]; now = t + L * tr.SPAN
            t0 = us(); mod.handle(msg, a, now); d = diff(us(), t0)
            total += d; n += 1
            if d > worst: worst = d
    ok = st[0] == want_n and st[1] == want_sum
    res.append((model, task, n, worst, total / n, st[0], 'OK' if ok else 'WRONG'))
r = 0
while True:
    r += 1
    say('\n=== LLM BENCH (MicroPython %s, %d MHz, plain bytecode): %d programs, printout %d ===' % ('Arm', machine.freq() // 1000000, len(res), r))
    say('lang model task events worst_us mean_us actions ok')
    for model, task, n, w, m, a, ok in res:
        say('R python %s %s %d %d %.1f %d %s' % (model, task, n, w, m, a, ok))
    say('=== end ===')
    time.sleep_ms(20000)
