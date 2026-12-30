val = [0] * 1024
stamp = [0] * 1024
head = [0]        # number of samples received; written by core 0 only

def handle(msg, a, now):
    if msg == 'touch':
        act('ack', a[0])
    else:
        i = a[0]
        k = i & 1023
        val[k] = a[1]
        stamp[k] = now
        head[0] = i + 1

def core1():
    tail = 0
    while True:
        h = head[0]
        if tail != h:
            if h - tail > 32:      # overload: drop the oldest waiting ones
                tail = h - 32
            k = tail & 1023
            s = val[k]
            t = stamp[k]
            if time_us() // 1000 - t < 17 and head[0] - tail < 1024:
                for j in range(35):
                    s = (s * 33 + (s >> 5) + j) % 1048573
                act('out', (s % 1000) * 4096 + (tail & 4095))
            tail += 1
