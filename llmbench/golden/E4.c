#include <stdatomic.h>
#include "bench.h"
/* Core 0 acks touches and appends samples to a large ring with their arrival time; it never waits.
   Core 1 takes samples oldest first and skips any that can no longer finish in time, so the oldest are dropped. */
#define W 1800
#define Q 1024
#define BUDGET_US 19500                          /* finish within 20 ms; one G takes about 250 µs */
static int32_t r_id[Q], r_v[Q]; static uint32_t r_t[Q]; static atomic_int head, tail;
void handle(int msg, const int32_t *a, int32_t now) {
  (void)now;
  if (msg == MSG_TOUCH) { act(ACT_ACK, a[0]); return; }
  int h = atomic_load(&head);
  if (h - atomic_load(&tail) >= Q) return;       /* full: cannot happen at these rates, since core 1 skips stale samples */
  r_id[h % Q] = a[0]; r_v[h % Q] = a[1]; r_t[h % Q] = bench_time_us(); atomic_store(&head, h + 1);
}
void core1_main(void) {
  for (;;) { int t = atomic_load(&tail); if (t == atomic_load(&head)) continue;
    int32_t id = r_id[t % Q], v = r_v[t % Q]; uint32_t at = r_t[t % Q]; atomic_store(&tail, t + 1);
    if (bench_time_us() - at > BUDGET_US - 400) continue;   /* too old to finish in time: drop */
    int32_t g = 0; int32_t s = v; for (int32_t j = 0; j < W; j++) s = (s * 33 + s / 32 + j) % 1048573; g = s % 1000;
    if (bench_time_us() - at <= BUDGET_US) act(ACT_OUT, g * 4096 + id % 4096); }
}
