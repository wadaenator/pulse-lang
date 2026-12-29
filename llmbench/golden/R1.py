on = 0
hi = 0
lo = 0
def handle(msg, a, now):
    global on, hi, lo
    p = a[0]
    hi = hi + 1 if p > 800 else 0
    lo = lo + 1 if p < 700 else 0
    if not on and hi >= 5:
        on = 1; act('alarm', 1)
    elif on and lo >= 20:
        on = 0; act('alarm', 0)
