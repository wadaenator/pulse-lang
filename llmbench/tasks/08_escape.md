# Task 08: Escape reflex

## Messages

| Message | Fields | Arrives | Response limit |
| --- | --- | --- | --- |
| `loom` | `dir`, `rate` | direction 0 to 3 of the fastest-growing object and its growth rate, every 4 ms | 5 ms |

## Actions

`escape`

## Behaviour

Keep a run count and the previous direction (starting at 0 and -1), and a ready time (starting at 0).
On each reading: if the rate is above 60 and the direction equals the previous direction, add 1 to the run; otherwise set the run to 1 if the rate is above 60 and to 0 if not. Then store the direction as the previous direction.
If the run is now 3 or more and the current time is at least the ready time, do the action escape with the direction as value, set the ready time to the current time plus 300 ms, and set the run to 0.
