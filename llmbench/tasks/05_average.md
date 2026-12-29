# Task 05: Block average

## Messages

| Message | Fields | Arrives | Response limit |
| --- | --- | --- | --- |
| `sample` | `v` | a reading every 5 ms | 20 ms |

## Actions

`avg`

## Behaviour

Count the samples as they arrive. After every 8th sample (the 8th, 16th, 24th and so on), do the action avg with the sum of the last 8 samples divided by 8, truncated toward zero.
