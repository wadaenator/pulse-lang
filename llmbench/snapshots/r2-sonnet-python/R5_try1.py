exp = [-1] * 8

def handle(msg, a, now):
    if msg == 'start':
        exp[a[0]] = now + a[1]
    elif msg == 'cancel':
        exp[a[0]] = -1
    elif msg == 'tick':
        i = 0
        while i < 8:
            e = exp[i]
            if e >= 0 and e <= now:
                exp[i] = -1
                act('expired', i)
            i += 1
