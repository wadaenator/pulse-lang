# Writing the tasks in Python

Write one Python file that defines this function. It will run under MicroPython on the microcontroller, so use only the core language:

    count = 0                      # state lives in module-level variables

    def handle(msg, a, now):
        global count
        if msg == 'sample':        # a is a tuple with the message's fields in the task's order
            count += 1
            if count % 16 == 0:
                act('max', a[0])

- `handle(msg, a, now)` is called once for every message. `msg` is the message name as a string, `a` is a tuple of its integer fields, and `now` is the current time in milliseconds.
- `act(name, value)` is already defined for you. Call it for each action, in order, with the action's name as a string and an integer value; it takes effect at once.
- Keep state in module-level variables or lists, set to the task's starting values, and declare them `global` inside `handle` when you assign to them.
- Do not import anything; no `import` or `from` lines are allowed. Use only built-in functions such as `abs`, `min`, `max` and `len`.
- Python's `//` and `%` round toward minus infinity, but the tasks truncate toward zero (so -7 / 2 is -3). Divide the absolute values with `//` and give the result the sign of the true quotient; `int(x / y)` uses floating point and is not allowed.
- Values must be plain integers: no floats, no `True` or `False` as action values.
- The tests run with Python 3 and stop a run that takes longer than 20 seconds.
