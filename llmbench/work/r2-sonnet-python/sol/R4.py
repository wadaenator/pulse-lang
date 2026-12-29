state = 0
length = 0
left = 0
total = 0

def handle(msg, a, now):
    global state, length, left, total
    b = a[0]
    if b == 255:
        state = 1
    elif state == 1:
        if b < 1 or b > 16:
            state = 0
            act('bad', 0)
        else:
            length = b
            left = b
            total = 0
            state = 2
    elif state == 2:
        total += b
        left -= 1
        if left == 0:
            state = 3
    elif state == 3:
        state = 0
        if total % 255 == b:
            act('packet', total)
        else:
            act('bad', length)
