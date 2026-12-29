# Task 03: Integer PID position controller

## Messages

| Message | Fields | Arrives | Response limit |
| --- | --- | --- | --- |
| `pos` | `p` | measured position, every 10 ms | 5 ms |
| `target` | `v` | new set point, at most once per 200 ms | 5 ms |

## Actions

`motor`

## Behaviour

The target starts at 0; the error sum and the previous error start at 0. A target message only stores the new target.
On each position p: e = target - p; sum = sum + e, then clamped to the range -8000..8000; d = e - previous error; previous error = e;
u = 3*e + sum/8 + 2*d, where the division truncates toward zero; then u is clamped to -1000..1000. Do the action motor with value u on every position message.
