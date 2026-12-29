heater = 0

def handle(msg, a, now):
    global heater
    if msg == 'temp':
        t = a[0]
        if heater == 0 and t < 195:
            heater = 1
            act('heater', 1)
        elif heater == 1 and t > 205:
            heater = 0
            act('heater', 0)
