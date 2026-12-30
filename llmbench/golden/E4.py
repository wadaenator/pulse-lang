# Core 0 acks touches and appends samples with their arrival time; it never waits.
# Core 1 takes samples oldest first and skips those too old to finish in time, so the oldest are dropped.
W = 35
Q = 1024
r_id = [0] * Q
r_v = [0] * Q
r_t = [0] * Q
pos = [0, 0]   # head (core 0), tail (core 1)

def handle(msg, a, now):
    if msg == 'touch':
        act('ack', a[0])
        return
    h = pos[0]
    if h - pos[1] >= Q:
        return
    i = h % Q
    r_id[i] = a[0]
    r_v[i] = a[1]
    r_t[i] = time_us()
    pos[0] = h + 1

def core1():
    while True:
        t = pos[1]
        if t == pos[0]:
            continue
        i = t % Q
        sid = r_id[i]
        v = r_v[i]
        at = r_t[i]
        pos[1] = t + 1
        if time_us() - at > 19000:
            continue
        s = v
        for j in range(W):
            s = (s * 33 + s // 32 + j) % 1048573
        g = s % 1000
        if time_us() - at <= 19500:
            act('out', g * 4096 + sid % 4096)
