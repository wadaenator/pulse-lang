# Task R2: Median filter

## Messages

| Message | Fields | Arrives | Response limit |
| --- | --- | --- | --- |
| `sample` | `v` | a reading -1000 to 1000 every 1 ms | 10 ms |

## Actions

`median`

## Behaviour

After every 10th sample (the 10th, 20th, 30th and so on), do the action median with the median of the last 9 samples, that is, the 5th smallest of them (counting repeated values separately).
