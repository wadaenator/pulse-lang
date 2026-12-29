run = 0
prev_dir = -1
ready = 0

def handle(msg, a, now):
    global run, prev_dir, ready
    if msg == 'loom':
        d, r = a[0], a[1]
        if r > 60 and d == prev_dir:
            run += 1
        elif r > 60:
            run = 1
        else:
            run = 0
        prev_dir = d
        if run >= 3 and now >= ready:
            act('escape', d)
            ready = now + 300
            run = 0
