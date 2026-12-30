# Task E3: Your own queue between the cores

## Messages

| Message | Fields | Arrives | Response limit |
| --- | --- | --- | --- |
| `sample` | `v` | a reading 0 to 1048572; samples come in bursts of 32, 0.05 ms apart, one burst every 20 ms | 15 ms |

## Actions

`out`

## Behaviour

With m(s, j) = (s*33 + s div 32 + j) mod 1048573, where div is integer division rounding down (all values here are positive), let F(v) be: start with s = v, then for j = 0 to 699 set s = m(s, j); F is s mod 100000.
For every sample, do the action out with F(v), within 15 ms of the sample's arrival.
The outputs must come in the order of the samples; none may be lost or repeated. One F takes about 0.1 ms, so a burst of 32 takes about 3 ms; core 0 only receives the samples, and the filtering must run on core 1. Samples arrive 0.05 ms apart within a burst, so core 0's handler must be short.
