/* Pulse board suite 4: the same dispatch measurement as suite 3, with the per-handler-queue scheduler (pulse_sched_q.h).
   For queue lengths from 0 to a full pool, it times, with interrupts off and all code in SRAM:
     put      enqueueing a message (and, when the mailbox is full, dropping the oldest)
     select   choosing the earliest-deadline message and preparing the handler call
     around   everything advance() does except the handler itself
     flush    sending the handler's outputs (actions, or messages that go through put)
   Prints the slowest case so far every 30 seconds over USB. */
#include <stdio.h>
#include "pico/stdlib.h"
#include "hardware/sync.h"
#include "cycles.h"
#include PROG
/* Integer simulated time, as in the power firmware: a fractional US_PER_STEP would make the scheduler use software double maths. */
#undef US_PER_STEP
#define US_PER_STEP 10
static volatile uint32_t t_begin, t_pre, t_post;
#define PULSE_ACT(t, act, v) do { (void)(t); (void)(act); (void)(v); } while (0)
#define PULSE_BEGIN() do { t_begin = cycles(); } while (0)
#define PULSE_END(h) do { } while (0)
#define PULSE_PRE() do { t_pre = cycles(); } while (0)
#define PULSE_POST() do { t_post = cycles(); } while (0)
#include "pulse_sched.h"
static uint32_t x = 2463534242u;
static uint32_t rnd(void) { x ^= x << 13; x ^= x >> 17; x ^= x << 5; return x; }
static int hid(const char *name) { for (int h = 0; h < N_HANDLER; h++) { const char *p = table[h].name, *q = name; while (*p && *p == *q) p++, q++; if (!*p && !*q) return h; } return -1; }
static const int K[] = { 0, 8, 16, 32, 48, 62 };          /* other messages already queued */
#define NK (int)(sizeof K / sizeof K[0])
typedef struct { uint32_t put, put_drop, select, around, flush, total; } Worst;
static Worst W[NK]; static uint32_t over;
static void reset(void) { sched_reset(); n_out = 0; }
static void trial(int ki, int h_test, int h_fill, int drop) {
  reset();
  i32 a[4];
  /* fill other processes' mailboxes (never the test's) with later-deadline messages, up to their limits */
  (void)h_fill; int left = K[ki];
  for (int h = 0; h < N_HANDLER && left > 0; h++) { int pid = table[h].pid; if (pid == table[h_test].pid) continue;
    while (left > 0 && count[pid] < box_size[pid]) { a[0] = (i32)(rnd() % 50); a[1] = a[2] = a[3] = 0; put(h, a, 0); left--; } }
  if (drop) { int pid = table[h_test].pid; while (count[pid] < box_size[pid]) { a[0] = 0; put(h_test, a, 0); } }
  a[0] = (i32)(rnd() % 4); a[1] = 40 + (i32)(rnd() % 80); a[2] = (i32)(rnd() % 100); a[3] = 0;
  uint32_t s = save_and_disable_interrupts();
  uint32_t c0 = cycles(); put(h_test, a, 0); uint32_t c1 = cycles();
  uint32_t d_put = c1 - c0 - over;
  /* make the test message run first: its deadline is the earliest */
  uint32_t a0 = cycles(); advance(1); uint32_t a1 = cycles();
  busy = 0; clk = job_end;
  uint32_t f0 = cycles(); flush_out(clk); uint32_t f1 = cycles();
  restore_interrupts(s);
  uint32_t sel = t_pre - t_begin - over, around = (a1 - a0) - (t_post - t_pre) - over, fl = f1 - f0 - over;
  Worst *w = &W[ki];
  if (drop) { if (d_put > w->put_drop) w->put_drop = d_put; } else if (d_put > w->put) w->put = d_put;
  if (sel > w->select) w->select = sel; if (around > w->around) w->around = around; if (fl > w->flush) w->flush = fl;
  uint32_t tot = d_put + around + fl; if (tot > w->total) w->total = tot;
}
static void nothing(void) { }
int main(void) {
  stdio_init_all(); cycles_on();
  over = ~0u; for (int i = 0; i < 1000; i++) { void (*volatile f)(void) = nothing; uint32_t s = save_and_disable_interrupts(), c0 = cycles(); (void)f; uint32_t d = cycles() - c0; restore_interrupts(s); if (d < over) over = d; }
  int loom = hid("Fear:loom"), patch = hid("Eye:patch"), go = hid("Motor:go");
  uint64_t trials = 0; absolute_time_t next = make_timeout_time_ms(5000);
  for (;;) {
    for (int ki = 0; ki < NK; ki++) for (int r = 0; r < 50; r++) { trial(ki, loom, patch, 0); trial(ki, loom, patch, 1); trial(ki, go, patch, r & 1); }
    trials += 150;
    if (time_reached(next)) {
      next = make_timeout_time_ms(30000);
      printf("\n=== PULSE BOARD SUITE 4: dispatch cost, one queue per handler (%s, 150 MHz) | %llu trials per queue length | %.1f min ===\n", CHIP, (unsigned long long)trials, to_ms_since_boot(get_absolute_time()) / 60000.0);
      printf("   queued   put  put+drop  select  around  flush   total (cycles; total = put with drop + around + flush)\n");
      uint32_t worst = 0;
      for (int ki = 0; ki < NK; ki++) { Worst *w = &W[ki]; printf("   %6d  %4lu  %8lu  %6lu  %6lu  %5lu  %6lu\n", K[ki], (unsigned long)w->put, (unsigned long)w->put_drop, (unsigned long)w->select, (unsigned long)w->around, (unsigned long)w->flush, (unsigned long)w->total); if (w->total > worst) worst = w->total; }
      printf("   worst dispatch: %lu cycles = %.2f us (scan-all scheduler: 2,714 on RISC-V, 2,875 on Arm at 62)\n", (unsigned long)worst, worst / 150.0);
      printf("=== end (overhead %lu cycles subtracted) ===\n", (unsigned long)over);
    }
  }
}
