# Task D1: Fast reflex on core 0, checksum on core 1

## Messages

| Message | Fields | Arrives | Response limit |
| --- | --- | --- | --- |
| `touch` | `x` | a touch event, at irregular times at least 2 ms apart | 0.1 ms |
| `block` | `base` | a new data block every 100 ms; base is 0 to 100000 | 100 ms |

## Actions

`ack`, `sum`

## Behaviour

Every touch must be answered with the action ack and the touch's x within 0.1 ms (100 µs) of its arrival.
Every block must be answered within 100 ms with the action sum and S = the sum over k = 0 to 1999 of ((base + k*k) mod 1009) * (k mod 7 + 1). Sums come in the order of their blocks.
There are no clock ticks. One block's checksum takes far longer than 100 µs on one core in every language (C about 0.3 ms, Pulse about 0.5 ms, MicroPython about 15 ms), so the checksum must run on core 1 while core 0 stays free for touches.
