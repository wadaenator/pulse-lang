# Task E1: One sum, split over both cores

## Messages

| Message | Fields | Arrives | Response limit |
| --- | --- | --- | --- |
| `block` | `base` | a new block every 25 ms; base is 0 to 100000 | 25 ms |

## Actions

`sum`

## Behaviour

With m(s, j) = (s*33 + s div 32 + j) mod 1048573, where div is integer division rounding down (all values here are positive): for every block, do the action sum with S = the sum over k = 0 to 1999 of (m(m(base + k, 7), 7) mod 1009), within 25 ms of the block's arrival. Sums come in the order of their blocks.
In MicroPython on this chip, all 2000 rounds take about 28 ms on one core, longer than the limit. Split the sum between core 0 and core 1, so each core does about half at the same time, and combine the two halves. S, and every value of m along the way, fits in a 32-bit integer.
