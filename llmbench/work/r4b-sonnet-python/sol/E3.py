ring = [0] * 256
head = [0]        # written by core 0 only

def handle(msg, a, now):
    h = head[0]
    ring[h & 255] = a[0]
    head[0] = h + 1

def core1():
    tail = 0
    while True:
        if tail != head[0]:
            s = ring[tail & 255]
            for j in range(14):
                s = (s * 33 + (s >> 5) + j) % 1048573
            act('out', s % 100000)
            tail += 1
