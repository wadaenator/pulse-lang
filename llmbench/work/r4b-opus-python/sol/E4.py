SZ = 512
MASK = 511
sq = [-1] * SZ     # per-slot sequence number, written last (seqlock style)
ids = [0] * SZ
vs = [0] * SZ
ts = [0] * SZ
w = 0              # samples published by core 0

PRE = 17500        # us: older than this when picked up -> drop
POST = 19300       # us: older than this when finished -> drop

def handle(msg, a, now):
    global w
    if msg == 'touch':
        act('ack', a[0])
    elif msg == 'sample':
        t = time_us()
        q = w
        i = q & MASK
        sq[i] = -1
        ids[i] = a[0]
        vs[i] = a[1]
        ts[i] = t
        sq[i] = q
        w = q + 1

def core1():
    P = 1048573
    r = 0
    while True:
        wv = w
        if r == wv:
            continue
        if wv - r > SZ - 8:
            r = wv - (SZ - 8)
        i = r & MASK
        if sq[i] != r:
            r += 1
            continue
        sid = ids[i]
        s = vs[i]
        t = ts[i]
        if sq[i] != r:
            r += 1
            continue
        r += 1
        if time_us() - t > PRE:
            continue
        j = 0
        while j < 35:
            s = (s * 33 + (s >> 5) + j) % P
            j += 1
        if time_us() - t > POST:
            continue
        act('out', (s % 1000) * 4096 + (sid & 4095))
