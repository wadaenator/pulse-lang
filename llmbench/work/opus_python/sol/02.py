on = 0

def handle(msg, a, now):
    global on
    if msg == 'temp':
        t = a[0]
        if on == 0 and t < 195:
            on = 1
            act('heater', 1)
        elif on == 1 and t > 205:
            on = 0
            act('heater', 0)
