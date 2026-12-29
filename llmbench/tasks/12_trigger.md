# Task 12: Filtered threshold trigger

## Messages

| Message | Fields | Arrives | Response limit |
| --- | --- | --- | --- |
| `raw` | `v` | a raw reading 0 to 1000 every 1 ms | 3 ms |

## Actions

`trigger`

## Behaviour

Keep a filtered value y (starting at 0) and a hold-until time (starting at 0).
On each reading v: previous = y; y = y + (v - y) / 4, truncated toward zero. If previous is below 500, y is 500 or more, and the current time is at least the hold-until time, do the action trigger with y and set hold-until to the current time plus 100 ms.
