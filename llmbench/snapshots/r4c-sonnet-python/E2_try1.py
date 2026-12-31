Q = [0] * 256     # samples waiting for core 1
T = [0] * 256     # T[n & 255]: total of the first n samples
head = [0]        # written by core 0 only
done = [0]        # written by core 1 only

def core1():
    q = Q
    t = T
    h = head
    d = done
    n = 0
    total = 0
    while True:
        if n != h[0]:
            s = q[n & 255]
            j = 0
            while j < 35:
                s = (s * 33 + (s >> 5) + j) % 1048573
                j += 1
            total += s % 1000
            n += 1
            t[n & 255] = total
            d[0] = n      # publishes the pair (n, T[n & 255]) in one step

def handle(msg, a, now):
    if msg == 'sample':
        i = head[0]
        Q[i & 255] = a[0]
        head[0] = i + 1
    else:
        n = done[0]
        total = T[n & 255]
        act('n', n)
        act('total', total)
