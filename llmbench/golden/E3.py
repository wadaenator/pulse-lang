W = 14
Q = 64
ring = [0] * Q
pos = [0, 0]   # head (written only by core 0), tail (written only by core 1)

def handle(msg, a, now):
    h = pos[0]
    while h - pos[1] >= Q:
        pass
    ring[h % Q] = a[0]
    pos[0] = h + 1

def core1():
    while True:
        t = pos[1]
        if t == pos[0]:
            continue
        v = ring[t % Q]
        pos[1] = t + 1
        s = v
        for j in range(W):
            s = (s * 33 + s // 32 + j) % 1048573
        act('out', s % 100000)
