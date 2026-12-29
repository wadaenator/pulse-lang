/* Pulse cat, real-time power test for Pico 2 / Pico 2 W.
   Core 1 runs the brain in real time: a tick every 1 ms, replaying the recorded senses in a loop.
   Core 0 only handles USB and printing, so USB interrupts never reach the brain.
   Phases of 60 s: BUSY (core 1 spins between ticks), SLEEP (core 1 sleeps), IDLE (no brain, core 1 sleeps).
   Before every phase a marker shows on the power meter: 3 s with core 1 spinning, then 2 s with it asleep.
   The analysis script finds these markers in the meter log to cut out the phases. Wi-Fi is never switched on. */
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
#include "brain.gen.c"
#include "trace.h"
#define COUNT(a) ((int)(sizeof(a) / sizeof *(a)))
#ifndef PHASE_MS
#define PHASE_MS 60000
#endif
static volatile int n_act, n_wrong, checking = 1; static volatile uint32_t acts_total;
static void check(int64_t t, int act, int v) {
  acts_total++; if (!checking) return;
  if (n_act >= COUNT(wanted) || wanted[n_act].us != t || wanted[n_act].act != act || wanted[n_act].v != v) n_wrong++;
  n_act++;
}
#define PULSE_ACT(t, act, v) check(t, act, v)
#define PULSE_BEGIN() do { } while (0)
#define PULSE_END(h) do { } while (0)
#include "pulse_sched.h"
enum { BUSY, SLEEP, IDLE };
static const char *NAME[] = { "BUSY: core 1 spins between ticks", "SLEEP: core 1 sleeps between ticks", "IDLE: no brain, core 1 sleeps" };
typedef struct { int mode; uint64_t work; uint32_t slowest, acts, late_ticks; } Report;
static volatile Report rep;
static void wake(uint a) { (void)a; }
static void core1(void) {
  cycles_on();
  uint alarm = hardware_alarm_claim_unused(true); hardware_alarm_set_callback(alarm, wake);
  int64_t m = 1, base = 0; int i = 0;
  for (int mode = BUSY;; mode = (mode + 1) % 3) {
    multicore_fifo_push_blocking(200 + mode);
    { absolute_time_t hi = make_timeout_time_ms(3000); while (!time_reached(hi)) tight_loop_contents();
      absolute_time_t lo = make_timeout_time_ms(2000); hardware_alarm_set_target(alarm, lo);
      uint32_t s = save_and_disable_interrupts(); while (!time_reached(lo)) __wfi(); restore_interrupts(s); }
    multicore_fifo_push_blocking(mode);
    absolute_time_t next = get_absolute_time(), end = delayed_by_ms(next, PHASE_MS);
    uint64_t work = 0; uint32_t slowest = 0, a0 = acts_total, late = 0;
    while (!time_reached(end)) {
      next = delayed_by_us(next, 1000);
      if (mode != IDLE) {
        uint32_t c0 = cycles(); int64_t t = m * 1000;
        advance(t);
        while (i < COUNT(senses) && base + senses[i].ms == m) { i32 a[4] = { senses[i].a[0], senses[i].a[1], senses[i].a[2], 0 }; put(senses[i].h, a, t); i++; }
        uint32_t d = cycles() - c0; work += d; if (d > slowest) slowest = d;
        if (++m > base + 20000) { base += 20000; i = 0; checking = 0; }
      }
      if (time_reached(next)) { late++; continue; }
      if (mode == BUSY) while (!time_reached(next)) tight_loop_contents();
      else {
        hardware_alarm_set_target(alarm, next);
        uint32_t s = save_and_disable_interrupts();
        while (!time_reached(next)) __wfi();
        restore_interrupts(s);
      }
    }
    rep.mode = mode; rep.work = work; rep.slowest = slowest; rep.acts = acts_total - a0; rep.late_ticks = late;
    multicore_fifo_push_blocking(100 + mode);
  }
}
int main(void) {
  stdio_init_all(); sleep_ms(2000);
  int expect = 0; for (int k = 0; k < COUNT(wanted); k++) if (wanted[k].us <= 20000000) expect++;
  multicore_launch_core1(core1);
  for (;;) {
    uint32_t msg = multicore_fifo_pop_blocking();
    double hz = clock_get_hz(clk_sys);
    if (msg >= 200) { printf("\n[%.1f s] marker before phase: 3 s spin, 2 s sleep\n", to_ms_since_boot(get_absolute_time()) / 1000.0); continue; }
    if (msg < 100) { printf("[%.1f s] ", to_ms_since_boot(get_absolute_time()) / 1000.0); printf("\n=== %s, for 60 s (%s, %lu MHz) ===\nRead the meter in the second half of this phase.\n", NAME[msg], CORE, (unsigned long)(hz / 1e6)); continue; }
    printf("--- %s finished ---\n", NAME[rep.mode]);
    if (rep.mode != IDLE) printf("Core 1 awake doing brain work: %.3f%% of the time\nSlowest tick: %lu cycles, %.2f us (budget 1000 us)\nActions this phase: %lu, ticks missed: %lu\n",
        100.0 * rep.work / (hz * PHASE_MS / 1000.0), (unsigned long)rep.slowest, rep.slowest * 1e6 / hz, (unsigned long)rep.acts, (unsigned long)rep.late_ticks);
    if (!checking) printf("Same behaviour as the simulator for the first 20 s: %s (%d of %d actions)\n", n_wrong == 0 && n_act == expect ? "YES" : "NO", n_act - n_wrong, expect);
  }
}
