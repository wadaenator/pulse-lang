/* Pulse scale test for Pico 2 / Pico 2 W: does energy grow in a straight line with the work?
   Core 1 runs N independent cats in real time, a tick every 1 ms, each replaying the recorded senses from its own
   starting point in the 20 s recording. Every cat has its own brain state, mailboxes and scheduler.
   One cycle: a long marker (6 s spin, 2 s sleep), IDLE for PHASE_MS (no brain), then for N = 1, 2, 4, 8, 16, 32 cats
   a short marker (3 s spin, 2 s sleep) and PHASE_MS with N cats, core 1 asleep between ticks.
   The analysis script uses the long marker to find the start of each cycle. Wi-Fi is never switched on. */
#include <stdio.h>
#include "pico/stdlib.h"
#include "pico/multicore.h"
#include "hardware/sync.h"
#include "hardware/clocks.h"
#include "hardware/timer.h"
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
#include "trace.h"
#include "cats.h"          /* generated: MAX_CATS, cat_advance[], cat_put[], cat_late[], cat_drop[] */
#define COUNT(a) ((int)(sizeof(a) / sizeof *(a)))
#ifndef PHASE_MS
#define PHASE_MS 40000
#endif
static const int NS[] = { 1, 2, 4, 8, 16, 32 };
volatile uint32_t scale_acts;
typedef struct { int n; uint64_t work; uint32_t slowest, acts, late_ticks; long late_msgs, dropped; } Report;
static volatile Report rep;
static void wake(uint a) { (void)a; }
static uint alarm_n;
static void sleep_until_t(absolute_time_t t) {
  hardware_alarm_set_target(alarm_n, t);
  uint32_t s = save_and_disable_interrupts(); while (!time_reached(t)) __wfi(); restore_interrupts(s);
}
static void marker(int spin_ms) {
  absolute_time_t hi = make_timeout_time_ms(spin_ms); while (!time_reached(hi)) tight_loop_contents();
  sleep_until_t(make_timeout_time_ms(2000));
}
static int idx[MAX_CATS], off[MAX_CATS];
static int local_ms(int k, int64_t m) { return (int)((m - 1 + off[k]) % 20000) + 1; }
static int first_at(int ms) { int i = 0; while (i < COUNT(senses) && senses[i].ms < ms) i++; return i; }
static void core1(void) {
  cycles_on();
  alarm_n = hardware_alarm_claim_unused(true); hardware_alarm_set_callback(alarm_n, wake);
  for (int k = 0; k < MAX_CATS; k++) off[k] = (k * 6203) % 20000;
  int64_t m = 0;
  for (;;) {
    for (int p = -1; p < COUNT(NS); p++) {
      int n = p < 0 ? 0 : NS[p];
      multicore_fifo_push_blocking(1000 + n);
      marker(p < 0 ? 6000 : 3000);
      multicore_fifo_push_blocking(2000 + n);
      for (int k = 0; k < n; k++) idx[k] = first_at(local_ms(k, m + 1));
      long late0 = 0, drop0 = 0; for (int k = 0; k < n; k++) { late0 += cat_late[k](); drop0 += cat_drop[k](); }
      absolute_time_t next = get_absolute_time(), end = delayed_by_ms(next, PHASE_MS);
      uint64_t work = 0; uint32_t slowest = 0, a0 = scale_acts, late = 0;
      while (!time_reached(end)) {
        next = delayed_by_us(next, 1000);
        if (n) {
          uint32_t c0 = cycles(); m++; int64_t t = m * 1000;
          for (int k = 0; k < n; k++) {
            cat_advance[k](t);
            int lm = local_ms(k, m); if (lm == 1) idx[k] = 0;
            while (idx[k] < COUNT(senses) && senses[idx[k]].ms == lm) { const In *s = &senses[idx[k]]; int32_t a[4] = { s->a[0], s->a[1], s->a[2], 0 }; cat_put[k](s->h, a, t); idx[k]++; }
          }
          uint32_t d = cycles() - c0; work += d; if (d > slowest) slowest = d;
        }
        if (time_reached(next)) { late++; continue; }
        sleep_until_t(next);
      }
      long lt = 0, dr = 0; for (int k = 0; k < n; k++) { lt += cat_late[k](); dr += cat_drop[k](); }
      rep.n = n; rep.work = work; rep.slowest = slowest; rep.acts = scale_acts - a0; rep.late_ticks = late; rep.late_msgs = lt - late0; rep.dropped = dr - drop0;
      multicore_fifo_push_blocking(3000 + n);
    }
  }
}
int main(void) {
  stdio_init_all(); sleep_ms(2000);
  multicore_launch_core1(core1);
  for (;;) {
    uint32_t msg = multicore_fifo_pop_blocking(); double hz = clock_get_hz(clk_sys), now = to_ms_since_boot(get_absolute_time()) / 1000.0;
    int n = msg % 1000;
    if (msg < 2000) { printf("\n[%.1f s] %s marker\n", now, n ? "short" : "long (start of cycle)"); continue; }
    if (msg < 3000) { printf("[%.1f s] === %d cats, %d s (%s, %lu MHz) ===\n", now, n, PHASE_MS / 1000, CORE, (unsigned long)(hz / 1e6)); continue; }
    if (!n) { printf("--- IDLE finished ---\n"); continue; }
    printf("--- %d cats finished: core 1 awake %.3f%% of the time, %.2f us per tick (%.3f us per cat), slowest tick %.1f us, ticks missed %lu, actions %lu, late messages %ld, dropped %ld ===\n",
           n, 100.0 * rep.work / (hz * PHASE_MS / 1000.0), rep.work * 1e6 / hz / PHASE_MS, rep.work * 1e6 / hz / PHASE_MS / n, rep.slowest * 1e6 / hz,
           (unsigned long)rep.late_ticks, (unsigned long)rep.acts, rep.late_msgs, rep.dropped);
  }
}
