# Task 06: Line follower steering

## Messages

| Message | Fields | Arrives | Response limit |
| --- | --- | --- | --- |
| `sensors` | `l`, `c`, `r` | three light sensors, 0 to 1000 each, every 5 ms | 5 ms |

## Actions

`steer`

## Behaviour

On each reading: steer = (r - l) * 60 / 1000, truncated toward zero; if c is above 700, steer = steer / 2, truncated toward zero.
Do the action steer with that value only when it differs from the last value sent. Before anything is sent, the last value counts as 0.
