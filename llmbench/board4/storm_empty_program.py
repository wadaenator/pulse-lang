act = lock = time_us = None
# Does nothing but answer touches: the ceiling of taking in messages.
def handle(msg, a, now):
    if msg == 'touch':
        act('ack', a[0])

def core1():
    while True:
        pass
