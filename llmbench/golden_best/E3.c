#include <stdatomic.h>
#include "bench.h"
/* A single-writer, single-reader ring; core 1 filters and acts in order. */
/* One round without a division: q = x / 1048573 exactly for x < 2^26 (all x here are below 35 million), by one
   multiply-high and a shift. M sits in a variable so that the compiler uses a single multiply-subtract. */
#define KQ 67109057u                             /* ceil(2^46 / 1048573) */
static uint32_t mod_m = 1048573u;
#define ROUND(s, j) do { uint32_t x_ = (s) * 33u + ((s) >> 5) + (j); (s) = x_ - ((uint32_t)(((uint64_t)x_ * KQ) >> 32) >> 14) * M; } while (0)
static uint32_t rounds(uint32_t s, uint32_t j, uint32_t end) {   /* end - j is a multiple of 10 */
  uint32_t M = *(volatile uint32_t *)&mod_m;
  while (j != end) { ROUND(s, j); j++; ROUND(s, j); j++; ROUND(s, j); j++; ROUND(s, j); j++; ROUND(s, j); j++;
                     ROUND(s, j); j++; ROUND(s, j); j++; ROUND(s, j); j++; ROUND(s, j); j++; ROUND(s, j); j++; }
  return s;
}
#define Q 64u
static int32_t ring[Q]; static atomic_uint head, tail;
void handle(int msg, const int32_t *a, int32_t now) {
  (void)msg; (void)now;
  uint32_t h = atomic_load_explicit(&head, memory_order_relaxed);
  while (h - atomic_load_explicit(&tail, memory_order_acquire) >= Q) { }
  ring[h % Q] = a[0]; atomic_store_explicit(&head, h + 1, memory_order_release);
}
void core1_main(void) {
  for (uint32_t t = 0;;) {
    if (t == atomic_load_explicit(&head, memory_order_acquire)) continue;
    uint32_t s = (uint32_t)ring[t % Q]; atomic_store_explicit(&tail, ++t, memory_order_release);
    act(ACT_OUT, (int32_t)(rounds(s, 0, 700) % 100000u));
  }
}
