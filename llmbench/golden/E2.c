#include <stdatomic.h>
#include "bench.h"
/* A ring of samples from core 0 to core 1, and the two totals published under the lock. */
#define W 1800
#define Q 64
static int32_t ring[Q]; static atomic_int head, tail;      /* head: written by core 0, tail: by core 1 */
static int32_t pub_n, pub_total;
void handle(int msg, const int32_t *a, int32_t now) {
  (void)now;
  if (msg == MSG_SAMPLE) { int h = atomic_load(&head); while (h - atomic_load(&tail) >= Q) { } ring[h % Q] = a[0]; atomic_store(&head, h + 1); }
  else { bench_lock(); int32_t n = pub_n, t = pub_total; bench_unlock(); act(ACT_N, n); act(ACT_TOTAL, t); }
}
void core1_main(void) {
  int32_t n = 0, total = 0;
  for (;;) { int t = atomic_load(&tail); if (t == atomic_load(&head)) continue;
    int32_t v = ring[t % Q], g = 0; atomic_store(&tail, t + 1);
    int32_t s = v; for (int32_t j = 0; j < W; j++) s = (s * 33 + s / 32 + j) % 1048573; g = s % 1000;
    n++; total += g; bench_lock(); pub_n = n; pub_total = total; bench_unlock(); }
}
