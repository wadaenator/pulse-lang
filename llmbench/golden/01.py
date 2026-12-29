st = 0
n = 0
def handle(msg, a, now):
    global st, n
    if a[0] != st:
        n += 1
        if n >= 20:
            st = a[0]; n = 0
            if st: act('press', 1)
            else: act('release', 0)
    else:
        n = 0
