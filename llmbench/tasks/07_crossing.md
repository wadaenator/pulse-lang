# Task 07: Pedestrian crossing lights

## Messages

| Message | Fields | Arrives | Response limit |
| --- | --- | --- | --- |
| `tick` | `n` | clock tick every 100 ms | 50 ms |
| `request` | `k` | a pedestrian presses the button, at most once a second | 50 ms |

## Actions

`light`

## Behaviour

The traffic light has three phases: green (0), yellow (1) and red (2). It starts green, with no request waiting and a phase tick count of 0.
A request message sets the waiting flag and does nothing else.
On each tick, first add 1 to the phase tick count, then: in green, if a request is waiting and the count is at least 50, go to yellow; in yellow, when the count reaches 20, go to red and clear the waiting flag; in red, when the count reaches 40, go to green.
Entering a phase sets the count to 0 and does the action light with the phase's number.
