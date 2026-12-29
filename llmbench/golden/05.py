def tdiv(a, b):
    q = abs(a) // abs(b)
    return q if (a < 0) == (b < 0) else -q
s = 0
n = 0
def handle(msg, a, now):
    global s, n
    s += a[0]; n += 1
    if n == 8:
        act('avg', tdiv(s, 8)); s = 0; n = 0
