
## Two cores in Python, round 4

Define `handle(msg, a, now)` (core 0) and `core1()` (core 1, no arguments; started once before the first message; it must never return). On the chip `core1()` runs as MicroPython's second thread, truly in parallel with core 0; MicroPython there has no global interpreter lock. Already defined for you:

- `act(name, value)`, from either core.
- `lock`, one lock shared by both cores: `with lock:` or `lock.acquire()` and `lock.release()`. On this chip a MicroPython lock spins: a core that takes the lock again and again in a tight loop can keep the other core from ever getting it.
- `time_us()`, microseconds since the start, the same clock on both cores.

There is no inbox: share data through your own module-level variables, lists and so on. Replacing one variable or one list element is a single step that the other core sees whole; anything that takes several steps (two variables that must match, a list being appended to while the other core reads it) is not, unless you make it so. No imports are allowed.
