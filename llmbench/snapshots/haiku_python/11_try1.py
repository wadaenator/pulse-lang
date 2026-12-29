buf = [0] * 32
n = 0

def handle(msg, a, now):
    global n
    if msg == 'sample':
        buf[n % 32] = a[0]
        n += 1
        if n % 16 == 0:
            m = min(n, 32)
            best = buf[0]
            for j in range(1, m):
                if buf[j] > best:
                    best = buf[j]
            act('max', best)
