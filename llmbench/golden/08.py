run = 0
pd = -1
ready = 0
def handle(msg, a, now):
    global run, pd, ready
    d, rate = a
    if rate > 60 and d == pd: run += 1
    else: run = 1 if rate > 60 else 0
    pd = d
    if run >= 3 and now >= ready:
        act('escape', d); ready = now + 300; run = 0
