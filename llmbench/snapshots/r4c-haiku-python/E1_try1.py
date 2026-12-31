# Task E1: split the 2000-round sum between core 0 (k=0..999) and core 1 (k=1000..1999).
# Handoff: req = seq*131072 + base (one integer, so core 1 sees a whole new job).
# Reply: res = partial sum (core 0 sets it to -1 before issuing the job).

seq = 0
req = 0
res = -1
last = 0

def part(base, lo, hi):
    t = 0
    for k in range(lo, hi):
        s = base + k
        s = (s * 33 + s // 32 + 7) % 1048573
        s = (s * 33 + s // 32 + 7) % 1048573
        t += s % 1009
    return t

def core1():
    global res
    last_seen = 0
    while True:
        r = req
        if r != last_seen:
            last_seen = r
            res = part(r % 131072, 1000, 2000)

def handle(msg, a, now):
    global seq, req, res
    if msg == 'block':
        base = a[0]
        seq = (seq + 1) % 4096
        res = -1
        req = seq * 131072 + base
        s0 = part(base, 0, 1000)
        r = res
        while r < 0:
            r = res
        act('sum', s0 + r)
