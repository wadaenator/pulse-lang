
## Two cores in C

Write `handle` as before; it runs on core 0. Also write `void core1_main(void)`, which runs on core 1. It is started once before the first message and must never return (loop forever). `bench.h` declares these helpers, which work on both cores:

    void act(int action, int32_t value);   /* from either core; the action counts when it is called */
    void bench_send(uint32_t v);           /* put v in the other core's inbox (16 words); waits while it is full */
    int  bench_recv(uint32_t *v);          /* take the oldest word from this core's inbox: returns 1, or 0 if it is empty */
    void bench_lock(void);                 /* one lock shared by both cores */
    void bench_unlock(void);
    uint32_t bench_time_us(void);          /* microseconds since the start */

- Pass data between the cores with `bench_send` and `bench_recv`, with `bench_lock`/`bench_unlock` around shared variables, or with C11 atomics from `<stdatomic.h>`. A plain or `volatile` variable that one core writes while the other reads or writes it is a data race: the test builds with ThreadSanitizer, which reports it as a failure.
- `<stdatomic.h>` is allowed in this round, besides `<stdint.h>`, `<stdlib.h>` and `<string.h>`.
- The tests build with `gcc -std=c11 -O1 -Wall -fsanitize=thread` and stop a run after 30 seconds.
