/* Pulse board suite: times the cat brain and the statement benchmarks, in timing mode and in the fast tuned build, forever.
   Prints the slowest case seen so far for every handler, and the cycles per counted step, every 30 seconds over USB. */
#include <stdio.h>
#include "pico/stdlib.h"
#include "hardware/sync.h"
#include "cycles.h"
int suite_cat_timing(Res **, uint32_t, uint32_t, int), suite_cat_fast(Res **, uint32_t, uint32_t, int);
int suite_calib_timing(Res **, uint32_t, uint32_t, int), suite_calib_fast(Res **, uint32_t, uint32_t, int);
static struct { const char *name; int (*f)(Res **, uint32_t, uint32_t, int); double profile; } S4[] = {
  { "cat brain, timing mode", suite_cat_timing, 0 }, { "benchmarks, timing mode", suite_calib_timing, 0 },
  { "cat brain, fast tuned", suite_cat_fast, 0 }, { "benchmarks, fast tuned", suite_calib_fast, 0 } };
static void nothing(const int32_t *a) { (void)a; }
int main(void) {
  stdio_init_all(); cycles_on();
  uint32_t over = ~0u;
  for (int i = 0; i < 1000; i++) { void (*volatile f)(const int32_t *) = nothing; uint32_t s = save_and_disable_interrupts(), c0 = cycles(); f(0); uint32_t d = cycles() - c0; restore_interrupts(s); if (d < over) over = d; }
  uint64_t runs = 0; absolute_time_t next = make_timeout_time_ms(5000); uint32_t seed = 2463534242u;
  for (uint32_t round = 1;; round++) {
    Res *r; for (int s = 0; s < 4; s++) S4[s].f(&r, over, seed + round * 7919u + s, 2000);
    runs += 2000;
    if (time_reached(next)) {
      next = make_timeout_time_ms(30000);
      printf("\n=== PULSE BOARD SUITE (%s, 150 MHz) | %llu runs per handler | %.1f min ===\n", CHIP, (unsigned long long)runs, to_ms_since_boot(get_absolute_time()) / 60000.0);
      for (int s = 0; s < 4; s++) {
        int n = S4[s].f(&r, over, 0, 0); double worst = 0, least = 1e9;
        printf("-- %s\n", S4[s].name);
        for (int h = 0; h < n; h++) {
          if (r[h].bound <= 5) continue;
          double cps = (double)r[h].hi / r[h].bound; if (cps > worst) worst = cps; if (cps < least) least = cps;
          printf("   %-14s max %5lu cycles  bound %4ld steps  %.2f cycles/step  (min %lu)\n", r[h].name, (unsigned long)r[h].hi, (long)r[h].bound, cps, (unsigned long)r[h].lo);
        }
        printf("   worst %.2f, least %.2f cycles per step\n", worst, least);
      }
      printf("=== end (overhead %lu cycles subtracted) ===\n", (unsigned long)over);
    }
  }
}
