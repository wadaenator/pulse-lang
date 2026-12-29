def tdiv(a, b):
    q = abs(a) // abs(b)
    return q if (a < 0) == (b < 0) else -q
y = 0
hold = 0
def handle(msg, a, now):
    global y, hold
    p = y
    y = y + tdiv(a[0] - y, 4)
    if p < 500 and y >= 500 and now >= hold:
        act('trigger', y); hold = now + 100
