sc = [100] * 50
best = 0
wh = 25
def handle(msg, a, now):
    global best, wh
    i, l = a
    c = 0
    for k in range(20):
        c += abs(l - sc[(i + 3 * k + 40) % 50]) * (20 - k)
    sc[i] = l
    if c > best:
        best = c; wh = i
    if i == 49:
        act('look', wh); best = 0
