# Task 10: Visual contrast scan

## Messages

| Message | Fields | Arrives | Response limit |
| --- | --- | --- | --- |
| `patch` | `i`, `light` | bursts of 50 patches (i = 0 to 49, one per ms), one burst every 200 ms; light is 0 to 255 | 190 ms |

## Actions

`look`

## Behaviour

Keep a scene of 50 values, all starting at 100, plus best (starting at 0) and where (starting at 25).
On each patch: contrast = the sum over k = 0 to 19 of |light - scene[(i + 3*k + 40) mod 50]| * (20 - k). Then scene[i] = light. If contrast is greater than best, set best = contrast and where = i.
If i is 49, do the action look with where, then set best to 0.
