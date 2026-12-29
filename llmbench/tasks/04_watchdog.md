# Task 04: Heartbeat watchdog

## Messages

| Message | Fields | Arrives | Response limit |
| --- | --- | --- | --- |
| `beat` | `seq` | heartbeat from another unit, at most once per 10 ms, at irregular times | 10 ms |
| `tick` | `n` | clock tick every 10 ms | 10 ms |

## Actions

`alarm`

## Behaviour

The time of the last heartbeat starts at 0 and the alarm starts off. On a beat: store the current time as the last heartbeat; if the alarm is on, switch it off (action alarm, value 0).
On a tick: if the alarm is off and the current time minus the last heartbeat is 50 ms or more, switch it on (action alarm, value 1).
