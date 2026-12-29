target = 0
esum = 0
prev = 0

def tdiv(x, y):
    q = abs(x) // abs(y)
    if (x < 0) != (y < 0):
        q = -q
    return q

def handle(msg, a, now):
    global target, esum, prev
    if msg == 'target':
        target = a[0]
    elif msg == 'pos':
        e = target - a[0]
        esum += e
        if esum > 8000:
            esum = 8000
        elif esum < -8000:
            esum = -8000
        d = e - prev
        prev = e
        u = 3 * e + tdiv(esum, 8) + 2 * d
        if u > 1000:
            u = 1000
        elif u < -1000:
            u = -1000
        act('motor', u)
