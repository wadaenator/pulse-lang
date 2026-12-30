# Core 0 stores each sample (id, v, arrival time) in a 64-slot ring and answers touches.
# Core 1 always takes the newest waiting sample, drops everything older, and skips
# any sample that is already too old to meet the 20 ms limit.
RING = 64
ids = [0] * RING
vs = [0] * RING
ts = [0] * RING
cnt = 0
inn = 0

def core1():
    j = 0
    while True:
        n = inn
        if n > j:
            idx = (n - 1) & 63
            t = ts[idx]
            if time_us() - t <= 18000:
                s = vs[idx]
                for q in range(35):
                    s = (s * 33 + s // 32 + q) % 1048573
                g = s % 1000
                act('out', g * 4096 + ids[idx] % 4096)
            j = n

def handle(msg, a, now):
    global cnt, inn
    if msg == 'sample':
        idx = cnt & 63
        ids[idx] = a[0]
        vs[idx] = a[1]
        ts[idx] = time_us()
        cnt += 1
        inn = cnt
    elif msg == 'touch':
        act('ack', a[0])
