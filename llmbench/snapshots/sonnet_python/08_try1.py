run = 0
prev = -1
ready = 0

def handle(msg, a, now):
    global run, prev, ready
    if msg == 'loom':
        d = a[0]
        if a[1] > 60:
            if d == prev:
                run += 1
            else:
                run = 1
        else:
            run = 0
        prev = d
        if run >= 3 and now >= ready:
            act('escape', d)
            ready = now + 300
            run = 0
