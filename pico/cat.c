/* Pulse cat brain on a Pico 2 / Pico 2 W.
   1. Replays 20 s of recorded senses and checks every action against the simulator.
   2. Then feeds each handler random input for ever and keeps the slowest run, in clock cycles.
   All code runs from RAM. The Wi-Fi chip is never switched on. */
#include <stdio.h>
#include "pico/stdlib.h"
#include "hardware/sync.h"
#include "hardware/clocks.h"
#ifdef __riscv
#include "hardware/riscv.h"
static void cycles_on(void) { riscv_clear_csr(RVCSR_MCOUNTINHIBIT_OFFSET, 1u); }
static inline __attribute__((always_inline)) uint32_t cycles(void) { return riscv_read_csr(RVCSR_MCYCLE_OFFSET); }
#define CORE "RISC-V Hazard3"
#else
#include "hardware/structs/m33.h"
static void cycles_on(void) { m33_hw->demcr |= M33_DEMCR_TRCENA_BITS; m33_hw->dwt_cyccnt = 0; m33_hw->dwt_ctrl |= M33_DWT_CTRL_CYCCNTENA_BITS; }
static inline __attribute__((always_inline)) uint32_t cycles(void) { __asm volatile("isb"); return m33_hw->dwt_cyccnt; }
#define CORE "Arm Cortex-M33"
#endif
#include "brain.gen.c"
#include "trace.h"
#define COUNT(a) ((int)(sizeof(a) / sizeof *(a)))
static int n_act, n_wrong; static uint32_t overhead, slow_pick;
static void check(int64_t t, int act, int v) { if (n_act >= COUNT(wanted) || wanted[n_act].us != t || wanted[n_act].act != act || wanted[n_act].v != v) n_wrong++; n_act++; }
#define PULSE_ACT(t, act, v) check(t, act, v)
#define PULSE_BEGIN() uint32_t irq = save_and_disable_interrupts(), c0 = cycles()
#define PULSE_END(h) do { uint32_t d = cycles() - c0; restore_interrupts(irq); d = d > overhead ? d - overhead : 0; if (d > slow_pick) slow_pick = d; } while (0)
#include "pulse_sched.h"
static uint32_t slow_quiet[N_HANDLER], slow_usb[N_HANDLER], runs[N_HANDLER], x = 2463534242u;
static uint32_t rnd(void) { x ^= x << 13; x ^= x >> 17; x ^= x << 5; return x; }
static uint32_t once(int h, const i32 *a, bool late, bool quiet) {
  const Handler *H = &table[h]; void (*f)(const i32 *) = late && H->late ? H->late : H->run;
  uint32_t irq = quiet ? save_and_disable_interrupts() : 0, c0 = cycles(); f(a); uint32_t d = cycles() - c0;
  if (quiet) restore_interrupts(irq);
  n_out = 0; return d > overhead ? d - overhead : 0;
}
static void nothing(const i32 *a) { (void)a; }
static double us(uint32_t c) { return c * 1e6 / clock_get_hz(clk_sys); }
int main(void) {
  stdio_init_all(); cycles_on();
  overhead = ~0u; for (int i = 0; i < 100; i++) { void (*volatile f)(const i32 *) = nothing; uint32_t irq = save_and_disable_interrupts(), c0 = cycles(); f(0); uint32_t d = cycles() - c0; restore_interrupts(irq); if (d < overhead) overhead = d; }
  for (int i = 0; i < COUNT(senses); i++) { i32 a[4] = {senses[i].a[0], senses[i].a[1], senses[i].a[2], 0}; advance(senses[i].ms * 1000LL); put(senses[i].h, a, senses[i].ms * 1000LL); }
  advance(30000000);
  bool same = n_wrong == 0 && n_act == COUNT(wanted);
  for (;;) {
    absolute_time_t until = make_timeout_time_ms(5000);
    while (!time_reached(until)) for (int k = 0; k < 200; k++) for (int h = 0; h < N_HANDLER; h++) {
      i32 a[4]; bool wild = rnd() & 1; for (int i = 0; i < 4; i++) a[i] = wild ? (i32)rnd() : (i32)(rnd() % 300);
      bool quiet = rnd() & 1, late = !(rnd() & 7); NOW = (NOW + (i32)(rnd() & 63)) & 0x3fffffff; S = 0; uint32_t d = once(h, a, late, quiet), *m = quiet ? slow_quiet : slow_usb;
      if (d > m[h]) m[h] = d; 
      runs[h]++;
    }
    printf("\n--- Pulse cat on %s at %lu MHz ---\n", CORE, (unsigned long)(clock_get_hz(clk_sys) / 1000000));
    printf("Same behaviour as the simulator: %s (%d of %d actions)\n", same ? "YES" : "NO", n_act - n_wrong, COUNT(wanted));
    printf("Slowest choose-and-run during replay: %lu cycles, %.2f us\n", (unsigned long)slow_pick, us(slow_pick));
    printf("%-14s %10s  %-22s %-22s %s\n", "handler", "runs", "slowest, quiet", "slowest, USB active", "deadline");
    for (int h = 0; h < N_HANDLER; h++) printf("%-14s %10lu  %6lu cyc %8.2f us   %6lu cyc %8.2f us   %ld us\n", table[h].name, (unsigned long)runs[h], (unsigned long)slow_quiet[h], us(slow_quiet[h]), (unsigned long)slow_usb[h], us(slow_usb[h]), (long)table[h].deadline);
  }
}
