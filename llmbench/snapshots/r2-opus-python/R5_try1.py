run = [0] * 8
exp = [0] * 8

def handle(msg, a, now):
    if msg == 'start':
        i = a[0]
        if 0 <= i < 8:
            run[i] = 1
            exp[i] = now + a[1]
    elif msg == 'cancel':
        i = a[0]
        if 0 <= i < 8:
            run[i] = 0
    elif msg == 'tick':
        for i in range(8):
            if run[i] and exp[i] <= now:
                run[i] = 0
                act('expired', i)
