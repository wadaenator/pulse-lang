# MicroPython scale test: the same schedule as Pulse's scale firmware (pulse/scale/scale.c).
# N independent cats, a tick every 1 ms, each replaying the recorded senses from its own starting point.
# Each cat has its own brain state and its own scheduler; the brain module's state lists are switched to the
# cat's own lists before each cat runs (6 assignments per cat per tick).
# One cycle: long marker (6 s spin, 2 s idle), IDLE, then for N = 1, 2, 4, 8, 16, 32: short marker (3 s spin,
# 2 s idle) and a phase with N cats, the core idling between ticks. A cat that falls behind is not skipped:
# the loop runs late ticks back to back, and the report says how much cat time it managed.
import time, machine, struct
import brain, trace, pulse_rt

PHASE_MS = 40000
NS = (1, 2, 4, 8, 16, 32)
STATE = [k for k in dir(brain) if not k.startswith('_') and k not in ('table', 'box_size') and isinstance(getattr(brain, k), list)]
uart = machine.UART(0, 115200)
def say(s):
    print(s); uart.write(s + '\n')

acts = 0
def on_act(t, a, v):
    global acts
    acts += 1

def fresh(v):
    return [fresh(x) for x in v] if isinstance(v, list) else v
INIT = {k: fresh(getattr(brain, k)) for k in STATE}
cats = []
for k in range(max(NS)):
    cats.append(({n: fresh(INIT[n]) for n in STATE}, pulse_rt.Scheduler(brain.table, brain.box_size, brain.US_PER_STEP, on_act), (k * 6203) % 20000))

ticks = 0
def on_timer(t):
    global ticks
    ticks += 1

S = trace.SENSES; NT = trace.N; unpack = struct.unpack_from
MS = [unpack('<H', S, i * 10)[0] for i in range(NT)]
def first_at(ms):
    i = 0
    while i < NT and MS[i] < ms: i += 1
    return i

def marker(spin_ms):
    t0 = time.ticks_ms()
    while time.ticks_diff(time.ticks_ms(), t0) < spin_ms: pass
    t0 = time.ticks_ms()
    while time.ticks_diff(time.ticks_ms(), t0) < 2000: machine.idle()

time.sleep_ms(2000)
timer = machine.Timer(freq=1000, callback=on_timer)
m = 0; idx = [0] * max(NS)
while True:
    for p in range(-1, len(NS)):
        n = 0 if p < 0 else NS[p]
        say("\n[%.1f s] %s marker" % (time.ticks_ms() / 1000, "long (start of cycle)" if n == 0 else "short"))
        marker(6000 if n == 0 else 3000)
        say("[%.1f s] === %d cats, %d s (MicroPython native, %d MHz) ===" % (time.ticks_ms() / 1000, n, PHASE_MS // 1000, machine.freq() // 1000000))
        for k in range(n):
            idx[k] = first_at((m + cats[k][2]) % 20000 + 1)
        late0 = sum(c[1].late for c in cats[:n]); drop0 = sum(c[1].dropped for c in cats[:n])
        start = time.ticks_ms(); done = ticks; work = 0; slowest = 0; late_ticks = 0; handled = 0; a0 = acts
        while time.ticks_diff(time.ticks_ms(), start) < PHASE_MS:
            if ticks == done:
                while ticks == done: machine.idle()
            elif ticks - done > 1:
                late_ticks += 1
            done += 1
            if n == 0:
                done = ticks; continue
            t0 = time.ticks_us(); m += 1; t = m * 1000
            for k in range(n):
                st, sched, off = cats[k]
                for name in STATE: setattr(brain, name, st[name])
                sched.advance(t)
                lm = (m - 1 + off) % 20000 + 1
                if lm == 1: idx[k] = 0
                i = idx[k]
                while i < NT:
                    ms, h, a, b, c = unpack('<Hhhhh', S, i * 10)
                    if ms != lm: break
                    sched.put(h, a, b, c, t); i += 1
                idx[k] = i
            handled += 1
            d = time.ticks_diff(time.ticks_us(), t0); work += d
            if d > slowest: slowest = d
        if n == 0:
            say("--- IDLE finished ---"); continue
        lt = sum(c[1].late for c in cats[:n]) - late0; dr = sum(c[1].dropped for c in cats[:n]) - drop0
        say("--- %d cats finished: awake %.3f%% of the time, %.2f us per tick (%.3f us per cat), slowest tick %d us, cat time handled %.1f s of %d s, ticks started late %d, actions %d, late messages %d, dropped %d ===" %
            (n, 100 * work / (PHASE_MS * 1000), work / max(handled, 1), work / max(handled, 1) / n, slowest, handled / 1000, PHASE_MS // 1000, late_ticks, acts - a0, lt, dr))
