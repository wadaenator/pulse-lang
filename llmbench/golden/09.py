e = 100
busy = 0
def handle(msg, a, now):
    global e, busy
    if msg == 'energy':
        e = a[0]; return
    d = a[0]
    if e < 80 and now >= busy:
        dr = 1 if d >= 0 else -1
        if abs(d) < 90:
            act('pounce', dr); busy = now + 350
        else:
            act('walk', dr)
