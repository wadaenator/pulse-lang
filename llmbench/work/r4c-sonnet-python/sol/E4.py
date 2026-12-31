Q = [0] * 1024    # sample values
W = [0] * 1024    # arrival times in microseconds
head = [0]        # number of samples received; written by core 0 only

def core1():
    q = Q
    w = W
    h = head
    tail = 0
    while True:
        n = h[0]
        if tail != n:
            if n - tail > 512:
                tail = n - 512
            i = tail & 1023
            if time_us() - w[i] < 17000:
                s = q[i]
                j = 0
                while j < 35:
                    s = (s * 33 + (s >> 5) + j) % 1048573
                    j += 1
                act('out', (s % 1000) * 4096 + (tail & 4095))
            tail += 1     # too old: dropped, oldest first

def handle(msg, a, now):
    if msg == 'touch':
        act('ack', a[0])
    else:
        n = head[0]
        i = n & 1023
        Q[i] = a[1]
        W[i] = time_us()
        head[0] = n + 1
