# Task D2: Bursts of samples through a filter on core 1, in order

## Messages

| Message | Fields | Arrives | Response limit |
| --- | --- | --- | --- |
| `sample` | `v` | a reading 0 to 1000; samples come in bursts of 8, 0.1 ms apart, one burst every 16 ms | 20 ms |

## Actions

`out`

## Behaviour

For every sample, do the action out with F = the sum over j = 0 to 99 of ((v + j*j) mod 101) * (j mod 5 + 1), within 20 ms of the sample's arrival.
The outputs must come in the same order as the samples, and none may be lost or repeated.
The message handler on core 0 must stay short: in MicroPython one F takes about 0.7 ms, so a burst of 8 takes about 6 ms, longer than core 0 can be kept busy. Do the filtering on core 1.
