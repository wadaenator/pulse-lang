def tdiv(a, b):
    q = abs(a) // abs(b)
    return q if (a < 0) == (b < 0) else -q
last = 0
def handle(msg, a, now):
    global last
    l, c, r = a
    s = tdiv((r - l) * 60, 1000)
    if c > 700: s = tdiv(s, 2)
    if s != last:
        last = s; act('steer', s)
