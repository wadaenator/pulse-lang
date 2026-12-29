# Pulse cat brain compiled to MicroPython native code, in real time: the same test as Pulse's power firmware.
# A tick every 1 ms replays the recorded senses. Phases of 60 s: BUSY (spin), SLEEP (idle), IDLE (no brain).
# Each phase is preceded by the same power-meter marker as the Pulse firmware.
import time, machine, struct
import brain, trace, pulse_rt

PHASE_MS = 60000
uart = machine.UART(0, 115200)
def say(s):
    print(s); uart.write(s + '\n')

checking = True; got = []; acts = 0
def on_act(t, a, v):
    global acts
    acts += 1
    if checking: got.append([t, a, v])

sched = pulse_rt.Scheduler(brain.table, brain.box_size, brain.US_PER_STEP, on_act)
ticks = 0
def on_timer(t):
    global ticks
    ticks += 1

expect = [w for w in trace.WANTED if w[0] <= 20000000]
NAMES = ("BUSY: core spins between ticks", "SLEEP: core idles between ticks", "IDLE: no brain, core idles")
time.sleep_ms(2000)
timer = machine.Timer(freq=1000, callback=on_timer)
m = 1; base = 0; i = 0; mode = 0; S = trace.SENSES; N = trace.N; unpack = struct.unpack_from
def marker():
    # 3 s spinning, then 2 s idle: a step the analysis script finds in the meter log
    say("\n[%.1f s] marker before phase: 3 s spin, 2 s idle" % (time.ticks_ms() / 1000))
    t0 = time.ticks_ms()
    while time.ticks_diff(time.ticks_ms(), t0) < 3000: pass
    t0 = time.ticks_ms()
    while time.ticks_diff(time.ticks_ms(), t0) < 2000: machine.idle()
while True:
    marker(); done = ticks
    say("\n=== MicroPython native %s, for %d s (%d MHz) ===" % (NAMES[mode], PHASE_MS // 1000, machine.freq() // 1000000))
    say("Read the meter in the second half of this phase.")
    start = time.ticks_ms(); work = 0; slowest = 0; behind_max = 0; late_ticks = 0; cat_ms = 0; a0 = acts; done = ticks
    while time.ticks_diff(time.ticks_ms(), start) < PHASE_MS:
        if ticks == done:
            if mode == 0:
                while ticks == done: pass
            else:
                while ticks == done: machine.idle()
        elif ticks - done > 1:
            late_ticks += 1
            if ticks - done > behind_max: behind_max = ticks - done
        done += 1
        if mode == 2: done = ticks; continue
        t0 = time.ticks_us(); t = m * 1000
        sched.advance(t)
        while i < N:
            ms, h, a, b, c = unpack('<Hhhhh', S, i * 10)
            if base + ms != m: break
            sched.put(h, a, b, c, t); i += 1
        m += 1; cat_ms += 1
        if m > base + 20000: base += 20000; i = 0; checking = False
        d = time.ticks_diff(time.ticks_us(), t0); work += d
        if d > slowest: slowest = d
    if mode == 2: done = ticks
    say("--- %s finished ---" % NAMES[mode])
    if mode != 2:
        say("Awake doing brain work: %.3f%% of the time" % (100 * work / (PHASE_MS * 1000)))
        say("Slowest tick: %d us (budget 1000 us)" % slowest)
        say("Cat time handled: %.1f s of %d s; ticks started late: %d, furthest behind: %d ms" % (cat_ms / 1000, PHASE_MS // 1000, late_ticks, behind_max))
        say("Actions this phase: %d" % (acts - a0))
    if not checking:
        say("Same behaviour as the simulator for the first 20 s: %s (%d of %d actions)" % ("YES" if got == expect else "NO", sum(1 for x, y in zip(got, expect) if x == y), len(expect)))
    mode = (mode + 1) % 3
