/* Times every handler of a compiled Pulse program with random inputs; prints min and max cycles and steps. */
#include <stdio.h>
#include "pico/stdlib.h"
#include "hardware/sync.h"
#ifdef __riscv
#include "hardware/riscv.h"
static void cycles_on(void) { riscv_clear_csr(RVCSR_MCOUNTINHIBIT_OFFSET, 1u); }
static inline __attribute__((always_inline)) uint32_t cycles(void) { return riscv_read_csr(RVCSR_MCYCLE_OFFSET); }
#else
#include "hardware/structs/m33.h"
static void cycles_on(void) { m33_hw->demcr |= M33_DEMCR_TRCENA_BITS; m33_hw->dwt_cyccnt = 0; m33_hw->dwt_ctrl |= M33_DWT_CTRL_CYCCNTENA_BITS; }
static inline __attribute__((always_inline)) uint32_t cycles(void) { __asm volatile("isb"); return m33_hw->dwt_cyccnt; }
#endif
#include "brain.gen.c"
static uint32_t x = 2463534242u;
static uint32_t rnd(void) { x ^= x << 13; x ^= x >> 17; x ^= x << 5; return x; }
static volatile i32 sink;
static void observe(void) { i32 v = Bench_g[0]; for (int i = 0; i < 50; i++) v += Bench_arr[i]; for (int i = 0; i < 4; i++) v += Bench_n[i].v; for (int i = 0; i < n_out; i++) v += outbox[i].a[0] + outbox[i].h; sink = v; n_out = 0; }
static void nothing(const i32 *a) { (void)a; }
int main(void) {
  stdio_init_all(); cycles_on();
  uint32_t over = ~0u; for (int i = 0; i < 100; i++) { void (*volatile f)(const i32 *) = nothing; uint32_t s = save_and_disable_interrupts(), c0 = cycles(); f(0); uint32_t d = cycles() - c0; restore_interrupts(s); if (d < over) over = d; }
  printf("CALIB overhead %lu\n", (unsigned long)over);
  for (int h = 0; h < N_HANDLER; h++) {
    uint32_t lo = ~0u, hi = 0; i32 slo = 0, shi = 0;
    for (int r = 0; r < 2000; r++) {
      i32 a[4] = { (i32)(rnd() % 100), 0, 0, 0 }; NOW += 1; S = 5;
      uint32_t s = save_and_disable_interrupts(), c0 = cycles(); table[h].run(a); uint32_t d = cycles() - c0 - over; restore_interrupts(s); observe();
      if (d < lo) { lo = d; slo = S; } if (d > hi) { hi = d; shi = S; }
    }
    printf("CALIB %s min %lu steps %ld max %lu steps %ld bound %ld\n", table[h].name, (unsigned long)lo, (long)slo, (unsigned long)hi, (long)shi, (long)table[h].steps);
  }
  printf("CALIB done\n");
  for (;;) tight_loop_contents();
}
