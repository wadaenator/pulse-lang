# Core 0 appends samples to a ring (it alone moves head); core 1 alone moves tail and publishes the totals as one tuple.
W = 35
Q = 64
ring = [0] * Q
pos = [0, 0]        # head (core 0), tail (core 1)
pub = [(0, 0)]      # (n, total): replacing the tuple is one store, so a reader sees one pair

def handle(msg, a, now):
    if msg == 'sample':
        h = pos[0]
        while h - pos[1] >= Q:
            pass
        ring[h % Q] = a[0]
        pos[0] = h + 1
    else:
        n, t = pub[0]
        act('n', n)
        act('total', t)

def core1():
    n = 0
    total = 0
    while True:
        t = pos[1]
        if t == pos[0]:
            continue
        v = ring[t % Q]
        pos[1] = t + 1
        s = v
        for j in range(W):
            s = (s * 33 + s // 32 + j) % 1048573
        g = s % 1000
        n += 1
        total += g
        pub[0] = (n, total)
