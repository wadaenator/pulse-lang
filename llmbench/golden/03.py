def tdiv(a, b):
    q = abs(a) // abs(b)
    return q if (a < 0) == (b < 0) else -q
tg = 0
s = 0
pe = 0
def cl(x, lo, hi):
    return lo if x < lo else hi if x > hi else x
def handle(msg, a, now):
    global tg, s, pe
    if msg == 'target':
        tg = a[0]; return
    e = tg - a[0]
    s = cl(s + e, -8000, 8000)
    d = e - pe
    pe = e
    act('motor', cl(3 * e + tdiv(s, 8) + 2 * d, -1000, 1000))
