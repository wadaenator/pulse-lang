on = 0
hi = 0
lo = 0

def handle(msg, a, now):
    global on, hi, lo
    if msg != 'pressure':
        return
    p = a[0]
    if p > 800:
        hi += 1
    else:
        hi = 0
    if p < 700:
        lo += 1
    else:
        lo = 0
    if on == 0:
        if hi >= 5:
            on = 1
            act('alarm', 1)
    else:
        if lo >= 20:
            on = 0
            act('alarm', 0)
