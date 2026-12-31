# Core 0 only stores; core 1 filters in order. The rounds are written out, so there is no loop to pay for.
ring = [0] * 64
pos = [0]          # samples received; written by core 0 only

def handle(msg, a, now):
    h = pos[0]
    ring[h & 63] = a[0]
    pos[0] = h + 1

def core1():
    n = 0
    r = ring
    p = pos
    while True:
        while n == p[0]:
            pass
        s = r[n & 63]
        s = (s * 33 + (s >> 5) + 0) % 1048573
        s = (s * 33 + (s >> 5) + 1) % 1048573
        s = (s * 33 + (s >> 5) + 2) % 1048573
        s = (s * 33 + (s >> 5) + 3) % 1048573
        s = (s * 33 + (s >> 5) + 4) % 1048573
        s = (s * 33 + (s >> 5) + 5) % 1048573
        s = (s * 33 + (s >> 5) + 6) % 1048573
        s = (s * 33 + (s >> 5) + 7) % 1048573
        s = (s * 33 + (s >> 5) + 8) % 1048573
        s = (s * 33 + (s >> 5) + 9) % 1048573
        s = (s * 33 + (s >> 5) + 10) % 1048573
        s = (s * 33 + (s >> 5) + 11) % 1048573
        s = (s * 33 + (s >> 5) + 12) % 1048573
        s = (s * 33 + (s >> 5) + 13) % 1048573
        n += 1
        act('out', s % 100000)
