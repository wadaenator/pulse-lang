# E2: core 0 queues samples in a ring; core 1 computes G and publishes (N, TOTAL) under the lock
SIZE = 256
MASK = 255
buf = [0] * SIZE
head = 0          # written only by core 0
N = 0
TOTAL = 0

def handle(msg, a, now):
    global head
    if msg == 'sample':
        h = head
        buf[h & MASK] = a[0]
        head = h + 1
    elif msg == 'query':
        lock.acquire()
        n = N
        t = TOTAL
        lock.release()
        act('n', n)
        act('total', t)

def core1():
    global N, TOTAL
    tail = 0
    while True:
        if tail != head:
            s = buf[tail & MASK]
            for j in range(35):
                s = (s * 33 + (s >> 5) + j) % 1048573
            g = s % 1000
            tail += 1
            lock.acquire()
            N = tail
            TOTAL = TOTAL + g
            lock.release()
