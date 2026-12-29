run = 0
prevd = -1
ready = 0

def handle(msg, a, now):
    global run, prevd, ready
    if msg == 'loom':
        d = a[0]
        r = a[1]
        if r > 60 and d == prevd:
            run += 1
        elif r > 60:
            run = 1
        else:
            run = 0
        prevd = d
        if run >= 3 and now >= ready:
            act('escape', d)
            ready = now + 300
            run = 0
