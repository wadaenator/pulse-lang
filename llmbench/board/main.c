/* LLM benchmark timing firmware: replays each task's first 1,000 messages 5 times (shifted in time) through every
   passing C and Pulse solution, with interrupts off around each message, and prints cycles per message and a check
   of the actions against the reference. Runs everything once, then prints the results every 20 s. */
#include <stdio.h>
#include "timing.h"
#include "ev.h"
#include "progs.h"
#ifdef __riscv
static void cycles_on(void) { riscv_clear_csr(RVCSR_MCOUNTINHIBIT_OFFSET, 1u); }
#define CHIP "RISC-V"
#else
static void cycles_on(void) { m33_hw->demcr |= M33_DEMCR_TRCENA_BITS; m33_hw->dwt_cyccnt = 0; m33_hw->dwt_ctrl |= M33_DWT_CTRL_CYCCNTENA_BITS; }
#define CHIP "Arm"
#endif
int main(void) {
  stdio_init_all(); cycles_on(); sleep_ms(3000);
  enum { NP = sizeof PROGS / sizeof PROGS[0] };
  static Result res[NP];
  for (unsigned i = 0; i < NP; i++) PROGS[i].run(&res[i]);   /* run every program once, then keep printing the results */
  for (int round = 1;; round++) {
    printf("\n=== LLM BENCH (%s, 150 MHz, C and Pulse): %d programs, printout %d ===\n", CHIP, (int)NP, round);
    printf("lang model task events worst_cycles mean_cycles actions ok\n");
    for (unsigned i = 0; i < NP; i++) {
      Result *r = &res[i]; int ok = r->acts == PROGS[i].want_n && r->sum == PROGS[i].want_sum;
      printf("R %s %s %s %lu %lu %.1f %lu %s\n", PROGS[i].lang, PROGS[i].model, PROGS[i].task, (unsigned long)r->events, (unsigned long)r->worst, (double)r->total / r->events, (unsigned long)r->acts, ok ? "OK" : "WRONG");
    }
    printf("=== end ===\n");
    sleep_ms(20000);
  }
}
