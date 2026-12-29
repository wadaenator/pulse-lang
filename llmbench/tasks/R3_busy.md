# Task R3: Heavy checksum beside a fast reflex

## Messages

| Message | Fields | Arrives | Response limit |
| --- | --- | --- | --- |
| `touch` | `x` | a touch sensor event, at most every 5 ms, at irregular times | 1 ms |
| `block` | `base` | a new data block every 100 ms | 100 ms |
| `tick` | `n` | a clock tick every 2 ms that needs no action; you may use it to spread work | 1 ms |

## Actions

`ack`, `sum`

## Behaviour

Every touch must be answered with the action ack and the touch's x, within 1 ms.
Every block must be answered within 100 ms with the action sum and S = the sum over k = 0 to 1999 of ((base + k*k) mod 1009) * (k mod 7 + 1). Blocks are answered in the order they came; a block's sum is never needed after the next block arrives.
Each message must finish quickly enough that no touch waits longer than 1 ms. The chip runs C at about 20 loop rounds per microsecond, Pulse at about 10, and MicroPython at about 0.2 (one loop round every 5 µs).
