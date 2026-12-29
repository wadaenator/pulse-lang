on = 0
def handle(msg, a, now):
    global on
    if not on and a[0] < 195:
        on = 1; act('heater', 1)
    elif on and a[0] > 205:
        on = 0; act('heater', 0)
