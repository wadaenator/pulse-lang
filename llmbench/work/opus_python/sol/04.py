last = 0
alarm = 0

def handle(msg, a, now):
    global last, alarm
    if msg == 'beat':
        last = now
        if alarm == 1:
            alarm = 0
            act('alarm', 0)
    elif msg == 'tick':
        if alarm == 0 and now - last >= 50:
            alarm = 1
            act('alarm', 1)
