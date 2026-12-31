/* Does the place of a loop in memory change its speed? Same instructions, 8 offsets, flash and RAM. */
#include <stdio.h>
#include "pico/stdlib.h"
#include "pico/multicore.h"
#include "hardware/sync.h"
#include "variants.h"
#ifdef __riscv
#define ARCH "RISC-V"
static inline uint32_t cyc(void) { uint32_t x; __asm volatile("csrr %0, mcycle" : "=r"(x)); return x; }
static void cyc_on(void) { __asm volatile("csrci mcountinhibit, 1"); }
#else
#define ARCH "Arm"
#include "hardware/structs/m33.h"
static inline uint32_t cyc(void) { return m33_hw->dwt_cyccnt; }
static void cyc_on(void) { m33_hw->demcr |= M33_DEMCR_TRCENA_BITS; m33_hw->dwt_cyccnt = 0; m33_hw->dwt_ctrl |= 1u; }
#endif
#define REP 50
static const char *NAME[] = {
#ifndef __riscv
  "firmware loop (Haiku, Opus E3)",
#endif
  "pulse s/32 (Haiku, Opus)", "pulse s>>5 (Sonnet)", "best C", "best Pulse" };
static uint32_t res[2][NK][2][8][2]; static int wrong;
static volatile int go, done1; static volatile Kern other;
static void __not_in_flash_func(core1)(void) {   /* first measures alone; then keeps running the same loop as company */
  cyc_on(); multicore_fifo_push_blocking(1);
  for (;;) { while (!go) tight_loop_contents(); Kern k = other; int32_t s = 5; while (go) s = k(s, 1048573); done1 = s; }
}
static void __not_in_flash_func(measure)(int busy) {
  for (int k = 0; k < NK; k++) for (int m = 0; m < 2; m++) for (int o = 0; o < 8; o++) {
    Kern f = KERN[k][m][o]; if (busy) { other = f; go = 1; busy_wait_us(200); }
    uint32_t lo = ~0u, hi = 0; uint32_t irq = save_and_disable_interrupts(); int32_t r = f(12345, 1048573);
    for (int i = 0; i < REP; i++) { uint32_t a = cyc(); r = f(12345, 1048573); uint32_t d = cyc() - a; if (d < lo) lo = d; if (d > hi) hi = d; }
    restore_interrupts(irq); go = 0; busy_wait_us(300);
    int32_t s = 12345; for (int j = 0; j < 1000; j++) s = (s * 33 + s / 32 + j) % 1048573;
    if (r != s) wrong++; res[busy][k][m][o][0] = lo; res[busy][k][m][o][1] = hi; }
}
int main(void) {
  stdio_init_all(); sleep_ms(3000); cyc_on(); multicore_launch_core1(core1); (void)multicore_fifo_pop_blocking();
  measure(0); measure(1);
  for (int pass = 1;; pass++) {
    printf("=== ALIGN TEST (%s, 150 MHz): cycles per 1000 rounds, fastest/slowest of %d, wrong=%d, printout %d ===\n", ARCH, REP, wrong, pass);
    for (int b = 0; b < 2; b++) for (int k = 0; k < NK; k++) for (int m = 0; m < 2; m++) {
      printf("A %s | %s | %s |", b ? "both cores" : "one core", NAME[k], m ? "RAM" : "flash");
      for (int o = 0; o < 8; o++) printf(" +%d:%u/%u", o * 2, (unsigned)res[b][k][m][o][0], (unsigned)res[b][k][m][o][1]); printf("\n"); }
    printf("=== end ===\n"); sleep_ms(10000);
  }
}
