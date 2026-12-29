target = 0
total = 0
prev = 0

def handle(msg, a, now):
    global target, total, prev
    if msg == 'target':
        target = a[0]
    elif msg == 'pos':
        e = target - a[0]
        total = max(-8000, min(8000, total + e))
        d = e - prev
        prev = e
        q = abs(total) // 8
        if total < 0:
            q = -q
        u = 3 * e + q + 2 * d
        act('motor', max(-1000, min(1000, u)))
