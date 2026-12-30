# Task E4: Overload: more work than both cores can do

## Messages

| Message | Fields | Arrives | Response limit |
| --- | --- | --- | --- |
| `sample` | `id`, `v` | id counts 0, 1, 2, ...; v is 0 to 1048572. The rate rises in six steps of 0.4 s: 1000, 3000, 5000, 7000, 10000 and 15000 samples per second | 20 ms |
| `touch` | `x` | a touch, at irregular times 4 to 7 ms apart, throughout | 0.1 ms |

## Actions

`ack`, `out`

## Behaviour

Every touch: do ack with x within 0.1 ms (100 µs). This matters most.
With m(s, j) = (s*33 + s div 32 + j) mod 1048573, where div is integer division rounding down (all values here are positive), let G(v) be: start with s = v, then for j = 0 to 1799 set s = m(s, j); G is s mod 1000.
Every sample: compute G = G(v), and do out with the value G * 4096 + (id mod 4096), within 20 ms of the sample's arrival.
One G takes about 0.25 ms, so one core manages roughly 4000 samples per second; core 0 must also answer touches within 0.1 ms, which leaves it little room for G. The later steps send far more than that: the program cannot keep up, and must not try to. The rules under overload:
- An out more than 20 ms after its sample counts as a failure. A sample you cannot finish in time must be dropped instead; dropping is allowed and not counted as a failure.
- Prefer the newest samples: when you must drop, drop the oldest waiting ones.
- Outs may come in any order, but never twice for the same sample.
- Within these rules, do as many on-time outs as you can; the touch limit still holds the whole time.
The test checks every rule above; how many samples were handled in time is reported, not judged.
