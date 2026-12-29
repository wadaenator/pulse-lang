/* The original scheduler, kept for comparison (board suite 3): it scans every waiting message on each dispatch.
   Earliest-deadline-first scheduler on a simulated clock. Define PULSE_ACT, PULSE_BEGIN and PULSE_END first. */
#include <string.h>
/* Optional hooks around the handler call, used by the dispatch-cost measurement. */
#ifndef PULSE_PRE
#define PULSE_PRE() do { } while (0)
#define PULSE_POST() do { } while (0)
#endif
static Msg pool[POOL]; static int n_q, count[N_PROC]; static uint32_t seq; static int64_t clk, job_end; static int busy; static long late_n, drop_n;
static void put(int h, const i32 *a, int64_t t) {
  int pid = table[h].pid;
  if (count[pid] >= box_size[pid]) { int o = -1; for (int i = 0; i < n_q; i++) if (table[pool[i].h].pid == pid && (o < 0 || pool[i].seq < pool[o].seq)) o = i; pool[o] = pool[--n_q]; count[pid]--; drop_n++; }
  Msg *m = &pool[n_q++]; m->h = h; m->t = t; m->due = t + table[h].deadline; m->seq = seq++; memcpy(m->a, a, 16); count[pid]++;
}
static void flush_out(int64_t t) { int n = n_out; n_out = 0; for (int i = 0; i < n; i++) if (outbox[i].act >= 0) { PULSE_ACT(t, outbox[i].act, outbox[i].a[0]); } else put(outbox[i].h, outbox[i].a, t); }
static void advance(int64_t T) {
  for (;;) {
    if (busy) { if (job_end > T) return; busy = 0; clk = job_end; flush_out(clk); }
    if (!n_q) { if (clk < T) clk = T; return; }
    if (clk >= T) return;
    PULSE_BEGIN();
    int b = 0; for (int i = 1; i < n_q; i++) if (pool[i].due < pool[b].due || (pool[i].due == pool[b].due && pool[i].seq < pool[b].seq)) b = i;
    Msg m = pool[b]; pool[b] = pool[--n_q]; const Handler *H = &table[m.h]; count[H->pid]--;
    int late = clk + (int64_t)H->steps * US_PER_STEP > m.due; late_n += late;
    NOW = (i32)(clk / 1000); S = 5; PULSE_PRE(); (late && H->late ? H->late : H->run)(m.a); PULSE_POST();
    PULSE_END(m.h);
    job_end = clk + (int64_t)S * US_PER_STEP; busy = 1;
  }
}
