/* Earliest-deadline-first scheduler with one queue per handler. Same interface and the same choices as
   pulse_sched.h, but a dispatch no longer scans every waiting message.
   Each handler keeps its messages in a linked list sorted by deadline (ties by arrival). All messages of one
   handler share its relative deadline, and release times only move forward, so a new message almost always
   goes at the tail: enqueueing is constant time. Choosing the next job compares the heads of the N_HANDLER
   lists; dropping the oldest message of a full mailbox compares the heads of that process's handlers.
   Both depend on the number of handlers, which is fixed at compile time, not on how full the queue is.
   Messages live in one shared pool of POOL entries, as before. Define PULSE_ACT, PULSE_BEGIN and PULSE_END first. */
#include <string.h>
#ifndef PULSE_PRE
#define PULSE_PRE() do { } while (0)
#define PULSE_POST() do { } while (0)
#endif
static Msg pool[POOL]; static int16_t nxt[POOL], head[N_HANDLER], tail[N_HANDLER], free_h = -1; static int inited;
static int n_q, count[N_PROC]; static uint32_t seq; static int64_t clk, job_end; static int busy; static long late_n, drop_n;
static void sched_reset(void) {
  for (int i = 0; i < POOL; i++) nxt[i] = (int16_t)(i + 1 < POOL ? i + 1 : -1);
  free_h = 0; for (int h = 0; h < N_HANDLER; h++) head[h] = tail[h] = -1;
  n_q = 0; memset(count, 0, sizeof count); busy = 0; clk = 0; job_end = 0; seq = 0; inited = 1;
}
static inline int earlier(int i, int j) { return pool[i].due < pool[j].due || (pool[i].due == pool[j].due && pool[i].seq < pool[j].seq); }
static inline int pop(int h) { int i = head[h]; head[h] = nxt[i]; if (head[h] < 0) tail[h] = -1; return i; }
static inline void release(int i) { nxt[i] = (int16_t)free_h; free_h = i; }
static void put(int h, const i32 *a, int64_t t) {
  if (!inited) sched_reset();
  int pid = table[h].pid;
  if (count[pid] >= box_size[pid]) {           /* drop the oldest message of this process */
    int o = -1; for (int k = 0; k < N_HANDLER; k++) if (table[k].pid == pid && head[k] >= 0 && (o < 0 || pool[head[k]].seq < pool[head[o]].seq)) o = k;
    release(pop(o)); n_q--; count[pid]--; drop_n++;
  }
  int i = free_h; free_h = nxt[i];
  Msg *m = &pool[i]; m->h = h; m->t = t; m->due = t + table[h].deadline; m->seq = seq++; memcpy(m->a, a, 16);
  if (tail[h] < 0) { head[h] = tail[h] = (int16_t)i; nxt[i] = -1; }
  else if (!earlier(i, tail[h])) { nxt[tail[h]] = (int16_t)i; nxt[i] = -1; tail[h] = (int16_t)i; }
  else if (earlier(i, head[h])) { nxt[i] = head[h]; head[h] = (int16_t)i; }          /* only if time went backwards */
  else { int p = head[h]; while (nxt[p] >= 0 && !earlier(i, nxt[p])) p = nxt[p]; nxt[i] = nxt[p]; nxt[p] = (int16_t)i; }
  n_q++; count[pid]++;
}
/* Timers (send ... after d): at most one delayed message per handler; a new one replaces the old. */
static int64_t tm_due[N_HANDLER]; static i32 tm_a[N_HANDLER][4]; static uint8_t tm_on[N_HANDLER];
static void timer_set(int h, const i32 *a, int64_t due) { tm_due[h] = due; memcpy(tm_a[h], a, 16); tm_on[h] = 1; }
/* Gives the earliest due timer to the queue if it is due by T and not later than the work already waiting. */
/* The earliest timer due by T that comes before the next thing this core would do: before the running job ends,
   or, when idle, before the waiting work starts. Same order as the simulator (runtime.js). */
static int timer_fire(int64_t T) {
  int b = -1; for (int h = 0; h < N_HANDLER; h++) if (tm_on[h] && tm_due[h] <= T && (b < 0 || tm_due[h] < tm_due[b])) b = h;
  if (b < 0) return -1;
  if (busy ? tm_due[b] >= job_end && job_end <= T : n_q && tm_due[b] > clk) return -1;
  tm_on[b] = 0; return b;
}
static void flush_out(int64_t t) { int n = n_out; n_out = 0; for (int i = 0; i < n; i++) if (outbox[i].act >= 0) { PULSE_ACT(t, outbox[i].act, outbox[i].a[0]); } else if (outbox[i].act == -2) timer_set(outbox[i].h, outbox[i].a, t + outbox[i].d); else put(outbox[i].h, outbox[i].a, t); }
static void advance(int64_t T) {
  if (!inited) sched_reset();
  for (;;) {
    { int th = timer_fire(T); if (th >= 0) { if (!busy && clk < tm_due[th]) clk = tm_due[th]; put(th, tm_a[th], tm_due[th]); continue; } }
    if (busy) { if (job_end > T) return; busy = 0; clk = job_end; flush_out(clk); continue; }
    if (!n_q) { if (clk < T) clk = T; return; }
    if (clk >= T) return;
#ifdef PULSE_REALTIME
    /* Running for real, T is the time now: a core that has fallen behind starts its next job now, not at its
       lagging clock, so messages it creates do not get early deadlines that push ahead of fresh ones. */
    clk = T;
#endif
    PULSE_BEGIN();
    int b = -1; for (int k = 0; k < N_HANDLER; k++) if (head[k] >= 0 && (b < 0 || earlier(head[k], head[b]))) b = k;
    int i = pop(b); Msg m = pool[i]; release(i); const Handler *H = &table[m.h]; count[H->pid]--; n_q--;
    int late = clk + (int64_t)H->steps * US_PER_STEP > m.due; late_n += late;
    NOW = (i32)(clk / 1000); S = 5; PULSE_PRE(); (late && H->late ? H->late : H->run)(m.a); PULSE_POST();
    PULSE_END(m.h);
#ifdef PULSE_NOW   /* the job ends when it is really done, not at its planned time (see pulse_sched_mc.h) */
    job_end = PULSE_NOW(); busy = 1;
#else
    job_end = clk + (int64_t)S * US_PER_STEP; busy = 1;
#endif
  }
}
