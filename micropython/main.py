# The Pulse cat brain, hand-written in plain MicroPython, for comparison with Pulse.
# Same handlers, neuron maths and deadline-first choice as brain.pulse, on generated senses
# at the same rates: loom every 4 ms, mouse every 20 ms, body every 100 ms, 50 patches every 200 ms.
# Phases of 60 s: BUSY (spin between ticks), SLEEP (idle between ticks), IDLE (no brain).
import time, machine, gc
from random import getrandbits

PHASE_MS = 60000
LEAK, THR, REST = 236, 1000, 60
DL = (5000, 5000, 40000, 80000, 50000, 30000, 190000)   # deadlines in us, by handler
SIZES = (55, 22, 80, 30)                                 # hawk, snake, dog, flowerpot

uart = machine.UART(0, 115200)
def say(s):
    print(s)
    uart.write(s + '\n')

v = [0] * 4; last = [0] * 4; fired = [-100000] * 4
scene = [100] * 50
busy = 0; energy = 100; best = 0; where = 25
now = 0; tus = 0; acts = 0; seq = 0
q = []

def send(h, a=0, b=0, c=0):
    global seq
    q.append((tus + DL[h], seq, h, a, b, c)); seq += 1

def act():
    global acts
    acts += 1

def decay(x, dt):
    if dt > 63: return 0
    p = LEAK
    for b in range(6):
        if dt >> b & 1: x = x * p >> 8
        p = p * p >> 8
    return x

def spike(j, x):
    if now - fired[j] < REST: return False
    y = decay(v[j], now - last[j]) + x
    if y < 0: y = 0
    v[j] = y; last[j] = now
    if y >= THR:
        v[j] = 0; fired[j] = now
        return True
    return False

def loom(field, rate, size):
    if rate > 60 and spike(field, rate * 2): send(1, field, size)

def escape(field, size, _):
    global busy
    if now >= busy:
        act()
        if field < 2: busy = now + (1300 if size > 50 else 600)
        else: busy = now + 220

def go(d, close, _):
    global busy
    if now >= busy:
        act()
        if close: busy = now + 350

def look(w, _, __):
    act()

def body(level, _, __):
    global energy
    energy = level

def mouse(dist, _, __):
    if energy < 80: send(2, 1 if dist >= 0 else -1, 1 if abs(dist) < 90 else 0)

def patch(i, light, _):
    global best, where
    contrast = 0
    for k in range(20):
        near = scene[(i + k * 3 + 40) % 50]
        contrast += abs(light - near) * (20 - k)
    scene[i] = light
    if contrast > best: best = contrast; where = i
    if i == 49:
        send(3, where); best = 0

H = (loom, escape, go, look, body, mouse, patch)

def run_queue():
    while q:
        b = 0
        for k in range(1, len(q)):
            if q[k] < q[b]: b = k
        m = q.pop(b)
        H[m[2]](m[3], m[4], m[5])

def tick(m):
    global now, tus
    now = m; tus = m * 1000
    if m % 4 == 0:
        if m % 2000 < 250:                    # a threat approaching
            f = (m // 2000) % 4; rate = 120 + getrandbits(8)
        else:
            f = getrandbits(2); rate = getrandbits(4)
        send(0, f, rate, SIZES[(m // 2000) % 4])
    if m % 20 == 0: send(5, getrandbits(9) - 256)
    if m % 100 == 0: send(4, (m // 100) % 100)
    if m % 200 == 0:
        for i in range(50): send(6, i, 100 + getrandbits(3))
    run_queue()

ticks = 0
def on_timer(t):
    global ticks
    ticks += 1

NAMES = ("BUSY: core spins between ticks", "SLEEP: core idles between ticks", "IDLE: no brain, core idles")
time.sleep_ms(2000)
timer = machine.Timer(freq=1000, callback=on_timer)
m = 1; mode = 0
while True:
    say("\n=== MicroPython %s, for %d s (%d MHz) ===" % (NAMES[mode], PHASE_MS // 1000, machine.freq() // 1000000))
    say("Read the meter in the second half of this phase.")
    start = time.ticks_ms(); work = 0; slowest = 0; missed = 0; a0 = acts; done = ticks
    while time.ticks_diff(time.ticks_ms(), start) < PHASE_MS:
        if mode == 0:
            while ticks == done: pass
        else:
            while ticks == done: machine.idle()
        if ticks - done > 1: missed += ticks - done - 1
        done = ticks
        if mode != 2:
            t0 = time.ticks_us(); tick(m); m += 1
            d = time.ticks_diff(time.ticks_us(), t0); work += d
            if d > slowest: slowest = d
    say("--- %s finished ---" % NAMES[mode])
    if mode != 2:
        say("Awake doing brain work: %.3f%% of the time" % (100 * work / (PHASE_MS * 1000)))
        say("Slowest tick: %d us (budget 1000 us)" % slowest)
        say("Actions this phase: %d, ticks missed: %d" % (acts - a0, missed))
    mode = (mode + 1) % 3
