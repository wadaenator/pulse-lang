# R3: touches are acknowledged at once; the block checksum is spread over
# tick messages in small bounded chunks so no touch waits long.
CHUNK = 50          # iterations per tick (about 0.75 ms of MicroPython work)
active = False
base = 0
k = 0
acc = 0

def handle(msg, a, now):
    global active, base, k, acc
    if msg == 'touch':
        act('ack', a[0])
        return
    if msg == 'block':
        # a block not yet finished is dropped: its sum is no longer needed
        base = a[0]
        k = 0
        acc = 0
        active = True
        return
    if msg == 'tick':
        if active:
            end = k + CHUNK
            if end > 2000:
                end = 2000
            while k < end:
                acc += ((base + k * k) % 1009) * (k % 7 + 1)
                k += 1
            if k >= 2000:
                active = False
                act('sum', acc)
