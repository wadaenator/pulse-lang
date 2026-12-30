
## Two cores in C, round 4

Write `handle` (core 0) and `void core1_main(void)` (core 1; started once before the first message; it must never return). `bench.h` declares:

    void act(int action, int32_t value);   /* from either core; the action counts when it is called */
    void bench_lock(void);                 /* one spin lock shared by both cores */
    void bench_unlock(void);
    uint32_t bench_time_us(void);          /* microseconds since the start, the same clock on both cores */

- There is no inbox: share data through your own variables, protected by `bench_lock`/`bench_unlock` or by C11 atomics from `<stdatomic.h>` (`atomic_int`, `atomic_load`, `atomic_store`, `atomic_fetch_add`, ...). A plain or `volatile` variable that one core writes while the other uses it is a data race; the test builds with ThreadSanitizer and fails the run if it sees one.
- `<stdatomic.h>`, `<stdint.h>`, `<stdlib.h>` and `<string.h>` are allowed.
- `handle` runs to completion before the next message is delivered; a long `handle` delays every later message.
- The tests build with `gcc -std=c11 -O1 -Wall -fsanitize=thread` and stop a run after 30 seconds.
