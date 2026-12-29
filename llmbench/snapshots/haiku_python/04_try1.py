last_beat = 0
alarm = 0

def handle(msg, a, now):
    global last_beat, alarm
    if msg == 'beat':
        last_beat = now
        if alarm == 1:
            alarm = 0
            act('alarm', 0)
    elif msg == 'tick':
        if alarm == 0 and now - last_beat >= 50:
            alarm = 1
            act('alarm', 1)
