# Task E4: core 0 only acks touches and stores samples in a 64-slot ring (commit
# marker RS written last, -1 cleared first). Core 1 works FIFO over the ring: if it
# falls behind, it jumps to the oldest surviving sample (dropping the oldest), skips
# any sample older than 18 ms, and emits out itself.

R = 64
RV = [0] * R
RI = [0] * R
RT = [0] * R
RS = [-1] * R
M = 0

def G(v):
    s = v
    for j in range(35):
        s = (s * 33 + s // 32 + j) % 1048573
    return s % 1000

def core1():
    n = 0
    while True:
        h = M
        if n >= h:
            continue
        if n < h - R + 1:
            n = h - R + 1
        slot = n % R
        if RS[slot] != n:
            continue
        v = RV[slot]
        i = RI[slot]
        t = RT[slot]
        if RS[slot] != n:
            continue
        if time_us() - t > 18000:
            n += 1
            continue
        act('out', G(v) * 4096 + i % 4096)
        n += 1

def handle(msg, a, now):
    global M
    if msg == 'touch':
        act('ack', a[0])
    elif msg == 'sample':
        s = M
        slot = s % R
        RS[slot] = -1
        RI[slot] = a[0]
        RV[slot] = a[1]
        RT[slot] = time_us()
        RS[slot] = s
        M = s + 1
