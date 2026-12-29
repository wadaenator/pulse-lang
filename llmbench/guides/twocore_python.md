
## Two cores in Python

Define `handle(msg, a, now)` as before; it runs on core 0. Also define `core1()`, with no arguments, which runs on core 1: it is started once before the first message and must never return (loop forever). On the chip it runs as MicroPython's second thread, truly in parallel with core 0; MicroPython there has no global interpreter lock.

These are already defined for you, and are safe to use from both cores:

- `act(name, value)`, as before, from either core.
- `send(v)` puts the integer `v` in the other core's inbox (up to 16 values); it waits while that inbox is full.
- `recv()` takes the oldest integer from this core's inbox, or returns `None` if it is empty. Call it often in `core1()`'s loop.
- `lock` is one lock shared by both cores: `with lock:` or `lock.acquire()` and `lock.release()`.
- `time_us()` gives microseconds since the start.

A list, dictionary or variable that one core changes while the other uses it, without `lock`, can be corrupted on the chip, even if the test on the computer passes. No imports are allowed in this round either.
