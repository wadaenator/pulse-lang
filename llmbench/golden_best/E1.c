#include <stdatomic.h>
#include "bench.h"
/* Both cores sum half. x mod 1009 is summed as (sum of x) - 1009 * (sum of x / 1009), modulo 2^32. */
/* One round without a division: q = x / 1048573 exactly for x < 2^26 (all x here are below 35 million), by one
   multiply-high and a shift. M sits in a variable so that the compiler uses a single multiply-subtract. */
#define KQ 67109057u                             /* ceil(2^46 / 1048573) */
static uint32_t mod_m = 1048573u;
#define ROUND(s, j) do { uint32_t x_ = (s) * 33u + ((s) >> 5) + (j); (s) = x_ - ((uint32_t)(((uint64_t)x_ * KQ) >> 32) >> 14) * M; } while (0)
#define K 100000u
static atomic_uint job_seq, job_base, done_seq, half;
static uint32_t part(uint32_t x, uint32_t end) {
  uint32_t M = *(volatile uint32_t *)&mod_m, sum = 0, quo = 0;
  for (; x != end; x++) { uint32_t s = x; ROUND(s, 7u); ROUND(s, 7u); sum += s; quo += s / 1009u; }
  return sum - quo * 1009u;
}
void handle(int msg, const int32_t *a, int32_t now) {
  (void)msg; (void)now;
  uint32_t b = (uint32_t)a[0], seq = atomic_load_explicit(&job_seq, memory_order_relaxed) + 1;
  atomic_store_explicit(&job_base, b, memory_order_relaxed); atomic_store_explicit(&job_seq, seq, memory_order_release);
  uint32_t s = part(b, b + K / 2);
  while (atomic_load_explicit(&done_seq, memory_order_acquire) != seq) { }
  act(ACT_SUM, (int32_t)(s + atomic_load_explicit(&half, memory_order_relaxed)));
}
void core1_main(void) {
  for (uint32_t seen = 0;;) {
    uint32_t seq = atomic_load_explicit(&job_seq, memory_order_acquire); if (seq == seen) continue;
    uint32_t b = atomic_load_explicit(&job_base, memory_order_relaxed);
    atomic_store_explicit(&half, part(b + K / 2, b + K), memory_order_relaxed);
    atomic_store_explicit(&done_seq, seq, memory_order_release); seen = seq;
  }
}
