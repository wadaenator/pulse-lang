# Task E2: Running totals on core 1, consistent answers on core 0

## Messages

| Message | Fields | Arrives | Response limit |
| --- | --- | --- | --- |
| `sample` | `v` | a reading 0 to 1048572, every 0.5 ms | 2 ms |
| `query` |  | a request for the totals, at irregular times 3 to 7 ms apart | 0.1 ms |

## Actions

`n`, `total`

## Behaviour

With m(s, j) = (s*33 + s div 32 + j) mod 1048573, where div is integer division rounding down (all values here are positive), let G(v) be: start with s = v, then for j = 0 to 1799 set s = m(s, j); G is s mod 1000.
Keep two running totals over all samples so far: N, the number of samples, and TOTAL, the sum of G(v) over all samples.
G takes about 0.25 ms per sample on one core, so with a sample every 0.5 ms core 0 cannot compute it and still answer queries in time: compute G on core 1.
Answer every query within 0.1 ms (100 µs) with two actions, first n with N and then total with TOTAL. The two must belong together: TOTAL must be the sum of G over exactly the first N samples. Every sample that arrived at least 2 ms before the query must be counted. TOTAL, and every value of m along the way, fits in a 32-bit integer.
