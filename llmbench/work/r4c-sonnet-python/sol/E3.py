Q = [0] * 256
head = [0]        # written by core 0 only

def core1():
    q = Q
    h = head
    tail = 0
    while True:
        if tail != h[0]:
            s = q[tail & 255]
            j = 0
            while j < 14:
                s = (s * 33 + (s >> 5) + j) % 1048573
                j += 1
            act('out', s % 100000)
            tail += 1

def handle(msg, a, now):
    i = head[0]
    Q[i & 255] = a[0]
    head[0] = i + 1
