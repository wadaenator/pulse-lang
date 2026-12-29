on = 0
hi = 0
lo = 0

def handle(msg, a, now):
    global on, hi, lo
    p = a[0]
    if p > 800:
        hi = hi + 1 if hi < 5 else 5
    else:
        hi = 0
    if p < 700:
        lo = lo + 1 if lo < 20 else 20
    else:
        lo = 0
    if on == 0 and hi >= 5:
        on = 1
        act('alarm', 1)
    elif on == 1 and lo >= 20:
        on = 0
        act('alarm', 0)
