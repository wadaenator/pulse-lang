# Core 0 acks and stores (value and time in one tuple). Core 1 keeps at most 16 samples waiting, drops the oldest,
# and checks the time again just before acting, so nothing goes out late.
ring = [(0, 0)] * 64
pos = [0]          # samples received; written by core 0 only

def handle(msg, a, now):
    if msg == 'touch':
        act('ack', a[0])
        return
    i = a[0]
    ring[i & 63] = (a[1], time_us())
    pos[0] = i + 1

def core1():
    n = 0
    r = ring
    p = pos
    while True:
        h = p[0]
        if n == h:
            continue
        if h - n > 16:
            n = h - 16
        s, at = r[n & 63]
        if time_us() - at < 18000:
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
            s = (s * 33 + (s >> 5) + 14) % 1048573
            s = (s * 33 + (s >> 5) + 15) % 1048573
            s = (s * 33 + (s >> 5) + 16) % 1048573
            s = (s * 33 + (s >> 5) + 17) % 1048573
            s = (s * 33 + (s >> 5) + 18) % 1048573
            s = (s * 33 + (s >> 5) + 19) % 1048573
            s = (s * 33 + (s >> 5) + 20) % 1048573
            s = (s * 33 + (s >> 5) + 21) % 1048573
            s = (s * 33 + (s >> 5) + 22) % 1048573
            s = (s * 33 + (s >> 5) + 23) % 1048573
            s = (s * 33 + (s >> 5) + 24) % 1048573
            s = (s * 33 + (s >> 5) + 25) % 1048573
            s = (s * 33 + (s >> 5) + 26) % 1048573
            s = (s * 33 + (s >> 5) + 27) % 1048573
            s = (s * 33 + (s >> 5) + 28) % 1048573
            s = (s * 33 + (s >> 5) + 29) % 1048573
            s = (s * 33 + (s >> 5) + 30) % 1048573
            s = (s * 33 + (s >> 5) + 31) % 1048573
            s = (s * 33 + (s >> 5) + 32) % 1048573
            s = (s * 33 + (s >> 5) + 33) % 1048573
            s = (s * 33 + (s >> 5) + 34) % 1048573
            if time_us() - at < 19500:
                act('out', (s % 1000) * 4096 + (n & 4095))
        n += 1
