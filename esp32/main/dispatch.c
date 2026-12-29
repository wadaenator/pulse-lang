/* Dispatch cost: put, select, around (all of advance() except the handler) and flush, for 0 to 62 queued messages. */
#include <string.h>
#include "cycles_esp.h"
#include PROG
#undef US_PER_STEP
#define US_PER_STEP 10
static volatile uint32_t t_begin, t_pre, t_post;
#define PULSE_ACT(t, act, v) do { (void)(t); (void)(act); (void)(v); } while (0)
#define PULSE_BEGIN() do { t_begin = cycles(); } while (0)
#define PULSE_END(h) do { } while (0)
#define PULSE_PRE() do { t_pre = cycles(); } while (0)
#define PULSE_POST() do { t_post = cycles(); } while (0)
#include "pulse_sched_scan.h"
static uint32_t x = 2463534242u;
static uint32_t rnd(void) { x ^= x << 13; x ^= x >> 17; x ^= x << 5; return x; }
static int hid(const char *name) { for (int h = 0; h < N_HANDLER; h++) if (!strcmp(table[h].name, name)) return h; return -1; }
const int DK[] = { 0, 8, 16, 32, 48, 62 };
typedef struct { uint32_t put, put_drop, select, around, flush, total; } Worst;
Worst DW[6];
static void reset(void) { n_q = 0; memset(count, 0, sizeof count); busy = 0; clk = 0; n_out = 0; }
static void trial(int ki, int h_test, int drop, uint32_t over) {
  reset(); i32 a[4] = { 0 }; int left = DK[ki];
  for (int h = 0; h < N_HANDLER && left > 0; h++) { int pid = table[h].pid; if (pid == table[h_test].pid) continue;
    while (left > 0 && count[pid] < box_size[pid]) { a[0] = (i32)(rnd() % 50); put(h, a, 1000000000LL + left); left--; } }
  if (drop) { int pid = table[h_test].pid; while (count[pid] < box_size[pid]) { a[0] = 0; put(h_test, a, 1000000000LL); } }
  a[0] = (i32)(rnd() % 4); a[1] = 40 + (i32)(rnd() % 80); a[2] = (i32)(rnd() % 100); a[3] = 0;
  IRQ_OFF();
  uint32_t c0 = cycles(); put(h_test, a, 0); uint32_t c1 = cycles();
  uint32_t a0 = cycles(); advance(1); uint32_t a1 = cycles();
  busy = 0; clk = job_end;
  uint32_t f0 = cycles(); flush_out(clk); uint32_t f1 = cycles();
  IRQ_ON();
  #define NET(x) ((x) > over ? (x) - over : 0)
  uint32_t dput = NET(c1 - c0), sel = NET(t_pre - t_begin), around = NET((a1 - a0) - (t_post - t_pre)), fl = NET(f1 - f0);
  Worst *w = &DW[ki];
  if (drop) { if (dput > w->put_drop) w->put_drop = dput; } else if (dput > w->put) w->put = dput;
  if (sel > w->select) w->select = sel; if (around > w->around) w->around = around; if (fl > w->flush) w->flush = fl;
  uint32_t tot = dput + around + fl; if (tot > w->total) w->total = tot;
}
void dispatch_round(uint32_t over) {
  int loom = hid("Fear:loom"), go = hid("Motor:go");
  for (int ki = 0; ki < 6; ki++) for (int r = 0; r < 20; r++) { trial(ki, loom, 0, over); trial(ki, loom, 1, over); trial(ki, go, r & 1, over); }
}
