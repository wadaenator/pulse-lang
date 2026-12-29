y = 0
hold_until = 0

def tdiv(a, b):
    q = abs(a) // abs(b)
    return q if (a >= 0) == (b >= 0) else -q

def handle(msg, a, now):
    global y, hold_until
    if msg == 'raw':
        v = a[0]
        prev = y
        y = y + tdiv(v - y, 4)
        if prev < 500 and y >= 500 and now >= hold_until:
            act('trigger', y)
            hold_until = now + 100
