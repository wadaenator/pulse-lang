/* Two-core version of pulse_sched.h: one earliest-deadline-first scheduler per core, each with its own message
   pool, handler queues and clock. Every handler runs on the core of its process (Handler.core). A message for a
   handler on the other core goes into that core's inbox, a small ring guarded by a lock; each core moves its inbox
   into its own queues at the start of every advance(), so the queues themselves are only touched by their own core.
   Define PULSE_ACT, PULSE_BEGIN, PULSE_END, PULSE_LOCK and PULSE_UNLOCK first, and call advance_core(c, T) on core c.
   Both cores must use the same time base. Single-core programs keep using pulse_sched.h. */
#include <string.h>
#ifndef PULSE_PRE
#define PULSE_PRE() do { } while (0)
#define PULSE_POST() do { } while (0)
#endif
#define INBOX 64
typedef struct {
  Msg pool[POOL]; int16_t nxt[POOL], head[N_HANDLER], tail[N_HANDLER], free_h;
  int n_q; uint32_t seq; int64_t clk, job_end; int busy; long late_n, drop_n;
  struct { int h; int64_t t; i32 a[4]; } inbox[INBOX]; volatile int in_w, in_r; long in_lost;
  struct { int act, h; i32 a[4]; int32_t d; } out[MAX_OUT]; int n_out;
  int64_t tm_due[N_HANDLER]; i32 tm_a[N_HANDLER][4]; uint8_t tm_on[N_HANDLER];   /* timers of this core's handlers */
} Core;
static Core core_s[2]; static int count[N_PROC]; static int inited;
static void sched_reset(void) {
  memset(core_s, 0, sizeof core_s); memset(count, 0, sizeof count);
  for (int c = 0; c < 2; c++) { Core *C = &core_s[c];
    for (int i = 0; i < POOL; i++) C->nxt[i] = (int16_t)(i + 1 < POOL ? i + 1 : -1);
    C->free_h = 0; for (int h = 0; h < N_HANDLER; h++) C->head[h] = C->tail[h] = -1; }
  inited = 1;
}
static inline int earlier(Core *C, int i, int j) { return C->pool[i].due < C->pool[j].due || (C->pool[i].due == C->pool[j].due && C->pool[i].seq < C->pool[j].seq); }
static inline int pop(Core *C, int h) { int i = C->head[h]; C->head[h] = C->nxt[i]; if (C->head[h] < 0) C->tail[h] = -1; return i; }
static inline void release(Core *C, int i) { C->nxt[i] = C->free_h; C->free_h = (int16_t)i; }
/* Called only by the core that owns handler h. */
static void put_local(Core *C, int h, const i32 *a, int64_t t) {
  int pid = table[h].pid;
  if (count[pid] >= box_size[pid]) {           /* drop the oldest message of this process */
    int o = -1; for (int k = 0; k < N_HANDLER; k++) if (table[k].pid == pid && C->head[k] >= 0 && (o < 0 || C->pool[C->head[k]].seq < C->pool[C->head[o]].seq)) o = k;
    release(C, pop(C, o)); C->n_q--; count[pid]--; C->drop_n++;
  }
  int i = C->free_h; C->free_h = C->nxt[i];
  Msg *m = &C->pool[i]; m->h = h; m->t = t; m->due = t + table[h].deadline; m->seq = C->seq++; memcpy(m->a, a, 16);
  if (C->tail[h] < 0) { C->head[h] = C->tail[h] = (int16_t)i; C->nxt[i] = -1; }
  else if (!earlier(C, i, C->tail[h])) { C->nxt[C->tail[h]] = (int16_t)i; C->nxt[i] = -1; C->tail[h] = (int16_t)i; }
  else if (earlier(C, i, C->head[h])) { C->nxt[i] = C->head[h]; C->head[h] = (int16_t)i; }
  else { int p = C->head[h]; while (C->nxt[p] >= 0 && !earlier(C, i, C->nxt[p])) p = C->nxt[p]; C->nxt[i] = C->nxt[p]; C->nxt[p] = (int16_t)i; }
  C->n_q++; count[pid]++;
}
/* Safe from either core: a message for the core's own handler goes straight in, one for the other core into its inbox. */
static void put_from(int me, int h, const i32 *a, int64_t t) {
  if (!inited) sched_reset();
  int c = table[h].core; Core *C = &core_s[c];
  if (c == me) { if (!C->busy && C->clk < t) C->clk = t; put_local(C, h, a, t); return; }
  PULSE_LOCK();
  int w = C->in_w, n = (w + 1) % INBOX;
  if (n == C->in_r) C->in_lost++; else { C->inbox[w].h = h; C->inbox[w].t = t; memcpy(C->inbox[w].a, a, 16); C->in_w = n; }
  PULSE_UNLOCK();
}
static void drain(int me) {
  Core *C = &core_s[me];
  while (C->in_r != C->in_w) {
    PULSE_LOCK(); int r = C->in_r; int h = C->inbox[r].h; int64_t t = C->inbox[r].t; i32 a[4]; memcpy(a, C->inbox[r].a, 16); C->in_r = (r + 1) % INBOX; PULSE_UNLOCK();
    if (!C->busy && C->clk < t) C->clk = t;
    put_local(C, h, a, t);
  }
}
static void advance_core(int me, int64_t T) {
  if (!inited) sched_reset();
  Core *C = &core_s[me];
  drain(me);
  for (;;) {
    if (C->busy) {
      if (C->job_end > T) return;
      C->busy = 0; C->clk = C->job_end;
      int n = C->n_out; C->n_out = 0;
      for (int i = 0; i < n; i++) if (C->out[i].act >= 0) { PULSE_ACT(C->clk, C->out[i].act, C->out[i].a[0]); }
        else if (C->out[i].act == -2) { Core *D = &core_s[table[C->out[i].h].core]; int h = C->out[i].h; PULSE_LOCK(); D->tm_due[h] = C->clk + C->out[i].d; memcpy(D->tm_a[h], C->out[i].a, 16); D->tm_on[h] = 1; PULSE_UNLOCK(); }
        else put_from(me, C->out[i].h, C->out[i].a, C->clk);
      drain(me);
    }
    { int b = -1; PULSE_LOCK(); for (int h = 0; h < N_HANDLER; h++) if (C->tm_on[h] && C->tm_due[h] <= T && (b < 0 || C->tm_due[h] < C->tm_due[b])) b = h;
      if (b >= 0 && C->n_q && C->tm_due[b] > C->clk) b = -1;
      i32 a[4]; int64_t due = 0; if (b >= 0) { C->tm_on[b] = 0; memcpy(a, C->tm_a[b], 16); due = C->tm_due[b]; } PULSE_UNLOCK();
      if (b >= 0) { if (!C->n_q && C->clk < due) C->clk = due; put_local(C, b, a, due); continue; } }
    if (!C->n_q) { if (C->clk < T) C->clk = T; return; }
    if (C->clk >= T) return;
    /* Running for real, T is the time now. A core that has fallen behind (more work than its declared rates allow)
       starts the next job now, not at its lagging clock: otherwise messages it creates get early due times,
       and earliest-deadline-first would put them ahead of fresh outside messages such as a touch. */
    C->clk = T;
    PULSE_BEGIN();
    int b = -1; for (int k = 0; k < N_HANDLER; k++) if (C->head[k] >= 0 && (b < 0 || earlier(C, C->head[k], C->head[b]))) b = k;
    int i = pop(C, b); Msg m = C->pool[i]; release(C, i); const Handler *H = &table[m.h]; count[H->pid]--; C->n_q--;
    int late = C->clk + (int64_t)H->steps * US_PER_STEP > m.due; C->late_n += late;
    /* handlers on core 0 use NOW, S and outbox; those on core 1 use NOW1, S1 and outbox1 (pulse_rt.h) */
    int32_t steps;
    if (me == 0) { NOW = (i32)(C->clk / 1000); S = 5; n_out = 0; PULSE_PRE(); (late && H->late ? H->late : H->run)(m.a); PULSE_POST();
      memcpy(C->out, outbox, sizeof(outbox[0]) * n_out); C->n_out = n_out; steps = S; }
    else { NOW1 = (i32)(C->clk / 1000); S1 = 5; n_out1 = 0; PULSE_PRE(); (late && H->late ? H->late : H->run)(m.a); PULSE_POST();
      memcpy(C->out, outbox1, sizeof(outbox1[0]) * n_out1); C->n_out = n_out1; steps = S1; }
    PULSE_END(m.h);
    /* By default a job ends at its planned time, steps x US_PER_STEP, even if the chip was done sooner: outputs then
       come at the same moment on every chip, but a core cannot do more work than the plan allows. With PULSE_NOW()
       defined (the time now, on the same clock as T) a job ends when it is really done. */
#ifdef PULSE_NOW
    (void)steps; C->job_end = PULSE_NOW();
#else
    C->job_end = C->clk + (int64_t)steps * US_PER_STEP;
#endif
    C->busy = 1;
  }
}
