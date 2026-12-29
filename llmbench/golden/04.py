last = 0
on = 0
def handle(msg, a, now):
    global last, on
    if msg == 'beat':
        last = now
        if on:
            on = 0; act('alarm', 0)
    elif not on and now - last >= 50:
        on = 1; act('alarm', 1)
