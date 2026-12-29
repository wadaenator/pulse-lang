# R5: eight software timers, checked on each tick.
exp = [0] * 8
run = [False] * 8

def handle(msg, a, now):
    if msg == 'start':
        i = a[0]
        exp[i] = now + a[1]
        run[i] = True
    elif msg == 'cancel':
        run[a[0]] = False
    elif msg == 'tick':
        for i in range(8):
            if run[i] and exp[i] <= now:
                run[i] = False
                act('expired', i)
