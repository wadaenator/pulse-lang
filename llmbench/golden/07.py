ph = 0
n = 0
w = 0
def handle(msg, a, now):
    global ph, n, w
    if msg == 'request':
        w = 1; return
    n += 1
    if ph == 0:
        if w and n >= 50:
            ph = 1; n = 0; act('light', 1)
    elif ph == 1:
        if n >= 20:
            ph = 2; n = 0; w = 0; act('light', 2)
    elif n >= 40:
        ph = 0; n = 0; act('light', 0)
