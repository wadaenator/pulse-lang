# R1: pressure alarm with 5-above on / 20-below off debouncing.
alarm = 0        # 0 = off, 1 = on
above = 0        # consecutive readings above 800
below = 0        # consecutive readings below 700

def handle(msg, a, now):
    global alarm, above, below
    if msg != 'pressure':
        return
    p = a[0]
    if p > 800:
        above += 1
        below = 0
    elif p < 700:
        below += 1
        above = 0
    else:
        above = 0
        below = 0
    if alarm == 0:
        if above >= 5:
            alarm = 1
            above = 0
            below = 0
            act('alarm', 1)
    else:
        if below >= 20:
            alarm = 0
            above = 0
            below = 0
            act('alarm', 0)
