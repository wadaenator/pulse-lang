# Core 0 stores samples in a ring; core 1 computes G and publishes (N, TOTAL) as a double-buffered pair.
buf = [0] * 64
cnt = 0
inn = 0
slotN = [0, 0]
slotT = [0, 0]
cur = 0

def core1():
    global cur
    j = 0
    total = 0
    while True:
        if j < inn:
            s = buf[j & 63]
            for q in range(35):
                s = (s * 33 + s // 32 + q) % 1048573
            total += s % 1000
            j += 1
            nxt = 1 - cur
            slotN[nxt] = j
            slotT[nxt] = total
            cur = nxt

def handle(msg, a, now):
    global cnt, inn
    if msg == 'sample':
        buf[cnt & 63] = a[0]
        cnt += 1
        inn = cnt
    elif msg == 'query':
        c = cur
        act('n', slotN[c])
        act('total', slotT[c])
