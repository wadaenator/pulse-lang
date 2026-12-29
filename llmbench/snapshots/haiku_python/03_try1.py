target = 0
esum = 0
prev_e = 0

def tdiv(a, b):
    q = abs(a) // abs(b)
    return q if (a >= 0) == (b >= 0) else -q

def handle(msg, a, now):
    global target, esum, prev_e
    if msg == 'target':
        target = a[0]
    elif msg == 'pos':
        e = target - a[0]
        esum = esum + e
        if esum > 8000:
            esum = 8000
        elif esum < -8000:
            esum = -8000
        d = e - prev_e
        prev_e = e
        u = 3 * e + tdiv(esum, 8) + 2 * d
        if u > 1000:
            u = 1000
        elif u < -1000:
            u = -1000
        act('motor', u)
