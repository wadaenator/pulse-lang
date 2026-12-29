/* Pulse board suite 2: everything that needs no power meter.
   1. Autotuner on silicon: the cat brain and benchmarks under 10 flag sets, code in SRAM, interrupts off.
   2. Flash against SRAM: the brain's handlers placed in flash (everything else in SRAM), with a warm cache and with the cache emptied before every run.
   3. Interrupt isolation: the brain with interrupts on, on core 0 (USB and a 1 kHz timer) and alone on core 1.
   Prints the slowest case so far every 30 seconds over USB. */
#include <stdio.h>
#include "pico/stdlib.h"
#include "pico/multicore.h"
#include "hardware/sync.h"
#include "cycles.h"
int suite_cat_timing(Res **, uint32_t, uint32_t, int);
int suite_calib_timing(Res **, uint32_t, uint32_t, int);
int suite_cat_O2fast(Res **, uint32_t, uint32_t, int);
int suite_calib_O2fast(Res **, uint32_t, uint32_t, int);
int suite_cat_O3(Res **, uint32_t, uint32_t, int);
int suite_calib_O3(Res **, uint32_t, uint32_t, int);
int suite_cat_Os(Res **, uint32_t, uint32_t, int);
int suite_calib_Os(Res **, uint32_t, uint32_t, int);
int suite_cat_O1(Res **, uint32_t, uint32_t, int);
int suite_calib_O1(Res **, uint32_t, uint32_t, int);
int suite_cat_tuned(Res **, uint32_t, uint32_t, int);
int suite_calib_tuned(Res **, uint32_t, uint32_t, int);
int suite_cat_O2unroll(Res **, uint32_t, uint32_t, int);
int suite_calib_O2unroll(Res **, uint32_t, uint32_t, int);
int suite_cat_O3unrollall(Res **, uint32_t, uint32_t, int);
int suite_calib_O3unrollall(Res **, uint32_t, uint32_t, int);
int suite_cat_O3peel(Res **, uint32_t, uint32_t, int);
int suite_calib_O3peel(Res **, uint32_t, uint32_t, int);
int suite_cat_O2noinline(Res **, uint32_t, uint32_t, int);
int suite_calib_O2noinline(Res **, uint32_t, uint32_t, int);
int suite_cat_flash(Res **, uint32_t, uint32_t, int);
int suite_cat_cold(Res **, uint32_t, uint32_t, int);
int suite_cat_coldram(Res **, uint32_t, uint32_t, int);
int suite_cat_irq0(Res **, uint32_t, uint32_t, int);
int suite_cat_core1(Res **, uint32_t, uint32_t, int);

typedef int (*SuiteFn)(Res **, uint32_t, uint32_t, int);
static struct { const char *name; SuiteFn cat, calib; } TUNE[] = {
  { "timing", suite_cat_timing, suite_calib_timing },
  { "O2fast", suite_cat_O2fast, suite_calib_O2fast },
  { "O3", suite_cat_O3, suite_calib_O3 },
  { "Os", suite_cat_Os, suite_calib_Os },
  { "O1", suite_cat_O1, suite_calib_O1 },
  { "tuned", suite_cat_tuned, suite_calib_tuned },
  { "O2unroll", suite_cat_O2unroll, suite_calib_O2unroll },
  { "O3unrollall", suite_cat_O3unrollall, suite_calib_O3unrollall },
  { "O3peel", suite_cat_O3peel, suite_calib_O3peel },
  { "O2noinline", suite_cat_O2noinline, suite_calib_O2noinline }
};
#define NT (sizeof TUNE / sizeof TUNE[0])
static void nothing(const int32_t *a) { (void)a; }
static uint32_t overhead(void) { uint32_t over = ~0u; for (int i = 0; i < 1000; i++) { void (*volatile f)(const int32_t *) = nothing; uint32_t s = save_and_disable_interrupts(), c0 = cycles(); f(0); uint32_t d = cycles() - c0; restore_interrupts(s); if (d < over) over = d; } return over; }
static volatile uint32_t over1, rounds1, ticks;
static void core1(void) { cycles_on(); over1 = overhead(); Res *r; for (uint32_t k = 1;; k++) { suite_cat_core1(&r, over1, 99991u * k, 500); rounds1 = k; } }
static bool tick(repeating_timer_t *t) { (void)t; ticks++; return true; }
static double worst(SuiteFn f, int skip_tiny, uint32_t *patch, uint32_t *loom) {
  Res *r; int n = f(&r, 0, 0, 0); double w = 0;
  for (int h = 0; h < n; h++) { if (r[h].bound <= 5) continue; double c = (double)r[h].hi / r[h].bound; if (c > w) w = c;
    if (patch && r[h].name[0] == 'E') *patch = r[h].hi; if (loom && r[h].name[0] == 'F') *loom = r[h].hi; }
  return w;
}
static double least(SuiteFn f) { Res *r; int n = f(&r, 0, 0, 0); double l = 1e9; for (int h = 0; h < n; h++) { if (r[h].bound <= 5) continue; double c = (double)r[h].hi / r[h].bound; if (c < l) l = c; } return l; }
static void line(const char *name, SuiteFn f) {
  Res *r; int n = f(&r, 0, 0, 0); uint32_t mx = 0; for (int h = 0; h < n; h++) if (r[h].hi > mx) mx = r[h].hi;
  uint32_t p = 0, l = 0; double w = worst(f, 1, &p, &l);
  printf("   %-34s worst %.2f cycles/step  loom %4lu  patch %5lu cycles\n", name, w, (unsigned long)l, (unsigned long)p);
}
int main(void) {
  stdio_init_all(); cycles_on(); uint32_t over = overhead();
  repeating_timer_t rt; add_repeating_timer_ms(-1, tick, NULL, &rt);
  multicore_launch_core1(core1);
  uint64_t runs = 0; absolute_time_t next = make_timeout_time_ms(5000);
  for (uint32_t k = 1;; k++) {
    Res *r; uint32_t seed = 2463534242u + k * 7919u;
    for (unsigned i = 0; i < NT; i++) { TUNE[i].cat(&r, over, seed, 500); TUNE[i].calib(&r, over, seed + 1, 500); }
    suite_cat_flash(&r, over, seed, 500); suite_cat_cold(&r, over, seed, 100); suite_cat_coldram(&r, over, seed, 100);
    suite_cat_irq0(&r, over, seed, 500);
    runs += 500;
    if (time_reached(next)) {
      next = make_timeout_time_ms(30000);
      printf("\n=== PULSE BOARD SUITE 2 (%s) | %llu runs per handler | %.1f min ===\n", CHIP, (unsigned long long)runs, to_ms_since_boot(get_absolute_time()) / 60000.0);
      printf("-- 1. autotuner on silicon (code in SRAM, interrupts off)\n");
      for (unsigned i = 0; i < NT; i++) { uint32_t p = 0, l = 0; double wc = worst(TUNE[i].cat, 1, &p, &l), wb = worst(TUNE[i].calib, 1, 0, 0);
        printf("   %-12s need %.2f cycles/step (brain %.2f, benchmarks %.2f, least %.2f)  loom %4lu  patch %5lu\n", TUNE[i].name, wc > wb ? wc : wb, wc, wb, least(TUNE[i].calib), (unsigned long)l, (unsigned long)p); }
      printf("-- 2. flash against SRAM (timing mode, interrupts off)\n");
      line("SRAM", suite_cat_timing); line("flash, warm cache", suite_cat_flash);
      line("flash, cache emptied each run", suite_cat_cold); line("SRAM, cache emptied each run", suite_cat_coldram);
      printf("-- 3. interrupts on (timing mode, SRAM)\n");
      line("core 0, with USB and 1 kHz timer", suite_cat_irq0);
      printf("   (core 1 rounds: %lu, timer ticks: %lu)\n", (unsigned long)rounds1, (unsigned long)ticks);
      line("core 1, alone", suite_cat_core1);
      printf("=== end (overhead %lu cycles subtracted) ===\n", (unsigned long)over);
    }
  }
}
