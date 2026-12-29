# Task 11: Sliding-window maximum

## Messages

| Message | Fields | Arrives | Response limit |
| --- | --- | --- | --- |
| `sample` | `v` | a reading every 2 ms, -10000 to 10000 | 30 ms |

## Actions

`max`

## Behaviour

Remember the last 32 samples. After every 16th sample (the 16th, 32nd, 48th and so on), do the action max with the largest of the last 32 samples (or of all samples so far, if fewer than 32 have arrived).
