# E3: single-producer single-consumer ring; core 1 computes F in order and acts
SIZE = 256
MASK = 255
buf = [0] * SIZE
head = 0          # written only by core 0

def handle(msg, a, now):
    global head
    if msg == 'sample':
        h = head
        buf[h & MASK] = a[0]
        head = h + 1

def core1():
    tail = 0
    while True:
        if tail != head:
            s = buf[tail & MASK]
            for j in range(14):
                s = (s * 33 + (s >> 5) + j) % 1048573
            act('out', s % 100000)
            tail += 1
