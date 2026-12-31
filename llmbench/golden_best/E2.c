#include <stdatomic.h>
#include "bench.h"
/* Core 1 stores the running total after sample n in slot n % 64, then publishes n. A query reads n, then its slot:
   the slot is reused only 64 samples (32 ms) later, so the pair always matches and nobody takes a lock. */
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
static int32_t ring[Q]; static atomic_uint head, tail, pub_n; static atomic_int total_at[Q];
void handle(int msg, const int32_t *a, int32_t now) {
  (void)now;
  if (msg == MSG_QUERY) {
    uint32_t n = atomic_load_explicit(&pub_n, memory_order_acquire); int32_t t = atomic_load_explicit(&total_at[n % Q], memory_order_relaxed);
    act(ACT_N, (int32_t)n); act(ACT_TOTAL, t); return;
  }
  uint32_t h = atomic_load_explicit(&head, memory_order_relaxed);
  while (h - atomic_load_explicit(&tail, memory_order_acquire) >= Q) { }
  ring[h % Q] = a[0]; atomic_store_explicit(&head, h + 1, memory_order_release);
}
void core1_main(void) {
  int32_t total = 0;
  for (uint32_t t = 0;;) {
    if (t == atomic_load_explicit(&head, memory_order_acquire)) continue;
    uint32_t s = (uint32_t)ring[t % Q]; atomic_store_explicit(&tail, ++t, memory_order_release);
    total += (int32_t)(rounds(s, 0, 1800) % 1000u);
    atomic_store_explicit(&total_at[t % Q], total, memory_order_relaxed); atomic_store_explicit(&pub_n, t, memory_order_release);
  }
}
