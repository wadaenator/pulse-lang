/* Host for generated code.  replay < trace : same simulated clock as runtime.js, prints every action.
   bench < trace : real elapsed time per message on this machine. */
#include "brain.gen.c"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
static int64_t ns(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec * 1000000000LL + t.tv_nsec; }
static uint32_t *lat[N_HANDLER]; static long n_lat[N_HANDLER]; static int bench;
#define PULSE_ACT(t, act, v) do { if (!bench) printf("%lld %d %d\n", (long long)(t), act, v); } while (0)
#define PULSE_BEGIN() int64_t t0 = bench ? ns() : 0
#define PULSE_END(h) do { if (bench) { int64_t d = ns() - t0; lat[h][n_lat[h]++] = (uint32_t)d; } } while (0)
#include "pulse_sched.h"
static int cmp(const void *a, const void *b) { uint32_t x = *(const uint32_t *)a, y = *(const uint32_t *)b; return (x > y) - (x < y); }
int main(int argc, char **argv) {
  bench = argc > 1 && !strcmp(argv[1], "bench"); long long t; int h; i32 a[4];
  if (bench) for (int i = 0; i < N_HANDLER; i++) lat[i] = malloc(4u * 8000000u);
  while (scanf("%lld %d %d %d %d %d", &t, &h, a, a + 1, a + 2, a + 3) == 6) { advance(t); put(h, a, t); }
  advance(clk + 10000000);
  if (!bench) { printf("late %ld dropped %ld\n", late_n, drop_n); return 0; }
  for (int i = 0; i < N_HANDLER; i++) { long n = n_lat[i]; if (!n) continue; qsort(lat[i], n, 4, cmp); printf("%-14s n=%-8ld p50=%uns p99.9=%uns max=%uns\n", table[i].name, n, lat[i][n / 2], lat[i][n * 999 / 1000], lat[i][n - 1]); }
}
