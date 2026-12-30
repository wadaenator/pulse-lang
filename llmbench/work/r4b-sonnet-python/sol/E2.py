ring = [0] * 256
cum = [0] * 256   # cum[n & 255] = TOTAL after n samples (core 1)
head = [0]        # written by core 0 only
done = [0]        # written by core 1 only, after cum
last = [0]        # time of the newest sample

def handle(msg, a, now):
    if msg == 'query':
        need = head[0]
        if now - last[0] < 2:
            need -= 3     # newest 3 samples are younger than 2 ms
        n = done[0]
        t = cum[n & 255]
        while n < need:   # fallback if core 1 fell behind: add the rest here
            v = ring[n & 255]
            for j in range(35):
                v = (v * 33 + (v >> 5) + j) % 1048573
            t += v % 1000
            n += 1
        act('n', n)
        act('total', t)
    else:
        h = head[0]
        ring[h & 255] = a[0]
        last[0] = now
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
            cum[tail & 255] = total
            done[0] = tail
