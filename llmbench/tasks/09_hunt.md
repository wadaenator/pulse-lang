# Task 09: Mouse hunt

## Messages

| Message | Fields | Arrives | Response limit |
| --- | --- | --- | --- |
| `energy` | `e` | energy level 0 to 100, every 100 ms | 50 ms |
| `mouse` | `d` | signed distance to the mouse in mm, every 20 ms | 30 ms |

## Actions

`walk`, `pounce`

## Behaviour

Energy starts at 100 and a busy-until time starts at 0. An energy message stores the level.
On a mouse message, if the energy is below 80 and the current time is at least the busy-until time: let dir be 1 if d is 0 or more and -1 otherwise. If the absolute value of d is below 90, do the action pounce with dir and set busy-until to the current time plus 350 ms; otherwise do the action walk with dir.
