# Task R5: Eight software timers

## Messages

| Message | Fields | Arrives | Response limit |
| --- | --- | --- | --- |
| `start` | `id`, `ms` | start timer id (0 to 7) for ms milliseconds (1 to 500), at most every 3 ms | 3 ms |
| `cancel` | `id` | stop timer id (0 to 7), at most every 3 ms | 3 ms |
| `tick` | `n` | a clock tick every 2 ms | 3 ms |

## Actions

`expired`

## Behaviour

There are 8 timers, numbered 0 to 7, all stopped at first.
- start sets timer id to expire at the current time plus ms. If that timer is already running, the new time replaces the old one.
- cancel stops timer id if it is running; otherwise it does nothing. Neither message causes an action.
- On each tick, every running timer whose expiry time is at or before the current time expires: do the action expired with its number and stop it. When several expire on the same tick, report them in increasing number order.
A timer only expires on a tick.
