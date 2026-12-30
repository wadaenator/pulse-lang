job = (0, 0)      # (seq, base) published by core 0
res0 = (0, 0)     # (seq, partial sum) of core 0
seq = 0

def part(base, lo, hi):
    s = 0
    P = 1048573
    k = base + lo
    e = base + hi
    while k < e:
        x = (k * 33 + (k >> 5) + 7) % P
        x = (x * 33 + (x >> 5) + 7) % P
        s += x % 1009
        k += 1
    return s

def handle(msg, a, now):
    global job, res0, seq
    if msg == 'block':
        seq += 1
        b = a[0]
        job = (seq, b)
        r = part(b, 0, 1000)
        res0 = (seq, r)

def core1():
    done = 0
    while True:
        j = job
        if j[0] != done:
            sq = j[0]
            r = part(j[1], 1000, 2000)
            while True:
                q = res0
                if q[0] == sq:
                    break
            act('sum', r + q[1])
            done = sq
