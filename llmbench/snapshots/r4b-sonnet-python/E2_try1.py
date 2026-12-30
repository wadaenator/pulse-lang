ring = [0] * 256
head = [0]        # written by core 0 only
tot = [0, 0]      # N, TOTAL: guarded by lock

def handle(msg, a, now):
    if msg == 'query':
        lock.acquire()
        n = tot[0]
        t = tot[1]
        lock.release()
        act('n', n)
        act('total', t)
    else:
        h = head[0]
        ring[h & 255] = a[0]
        head[0] = h + 1

def core1():
    tail = 0
    total = 0
    while True:
        if tail != head[0]:
            s = ring[tail & 255]
            for j in range(35):
                s = (s * 33 + (s >> 5) + j) % 1048573
            total += s % 1000
            tail += 1
            lock.acquire()
            tot[0] = tail
            tot[1] = total
            lock.release()
