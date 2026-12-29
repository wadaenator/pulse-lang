# Task 01: Debounced push button

## Messages

| Message | Fields | Arrives | Response limit |
| --- | --- | --- | --- |
| `button` | `level` | level is 0 or 1, one sample every 1 ms | 2 ms |

## Actions

`press`, `release`

## Behaviour

A noisy push button is sampled every 1 ms. The debounced state starts as released (0).
Keep a count of consecutive samples that differ from the debounced state; a sample equal to the state resets the count to 0.
When the count reaches 20, the debounced state flips to the sample's value and the count resets to 0. On flipping to 1, do the action press with value 1; on flipping to 0, do release with value 0.
