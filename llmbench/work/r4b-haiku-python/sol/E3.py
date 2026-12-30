# Ring buffer from core 0 (producer) to core 1 (consumer); core 1 emits outs in sample order.
RING = 256
buf = [0] * RING
cnt = 0
inn = 0

def core1():
    j = 0
    while True:
        if j < inn:
            s = buf[j & 255]
            j += 1
            for q in range(14):
                s = (s * 33 + s // 32 + q) % 1048573
            act('out', s % 100000)

def handle(msg, a, now):
    global cnt, inn
    if msg == 'sample':
        buf[cnt & 255] = a[0]
        cnt += 1
        inn = cnt
