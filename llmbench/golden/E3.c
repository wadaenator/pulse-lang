#include <stdatomic.h>
#include "bench.h"
/* Single-producer, single-consumer ring: core 0 writes the slot, then publishes head; core 1 reads, then advances tail. */
#define W 700
#define Q 64
static int32_t ring[Q]; static atomic_int head, tail;
void handle(int msg, const int32_t *a, int32_t now) {
  (void)msg; (void)now;
  int h = atomic_load(&head); while (h - atomic_load(&tail) >= Q) { }
  ring[h % Q] = a[0]; atomic_store(&head, h + 1);
}
void core1_main(void) {
  for (;;) { int t = atomic_load(&tail); if (t == atomic_load(&head)) continue;
    int32_t s = ring[t % Q]; atomic_store(&tail, t + 1);
    for (int32_t j = 0; j < W; j++) s = (s * 33 + s / 32 + j) % 1048573;
    act(ACT_OUT, s % 100000); }
}
