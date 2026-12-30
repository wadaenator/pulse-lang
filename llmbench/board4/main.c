/* Round 4 on the board. One run per boot: run the next program once, keep its result in RAM that survives a
   reboot, and reboot, so every run starts from fresh state. Three runs per program; unplugging starts over.
   E1-E3 replay recorded tables; E4, the storm, is generated here with the same xorshift as on the computer. */
#include <stdio.h>
#include <string.h>
#include "pico/stdlib.h"
#include "pico/multicore.h"
#include "hardware/sync.h"
#include "hardware/watchdog.h"
#include "progs.h"
#ifdef __riscv
#define ARCH "RISC-V"
#else
#define ARCH "Arm"
#endif
#define RUNS 3
#define MAGIC 0x50554c34u
typedef struct { int32_t ok, got, want, x[10]; } Res;
typedef struct { uint32_t magic, key, next; Res r[N_PROGS][RUNS]; } Store;
static Store __uninitialized_ram(store);
static spin_lock_t *L_user, *L_log;
static volatile uint64_t t0;
#define MAXLOG 17500
typedef struct __attribute__((packed)) { int32_t t, v; int8_t a; } Log;
static Log LOG[MAXLOG]; static volatile int n_log;
static const Prog *P;
uint32_t bench_time_us(void) { return (uint32_t)(time_us_64() - t0); }
void act(int a, int32_t v) { uint32_t s = spin_lock_blocking(L_log); int n = n_log; if (n < MAXLOG) { LOG[n].t = (int32_t)(time_us_64() - t0); LOG[n].a = (int8_t)a; LOG[n].v = v; n_log = n + 1; } spin_unlock(L_log, s); }
void bench_lock(void) { spin_lock_unsafe_blocking(L_user); } void bench_unlock(void) { spin_unlock_unsafe(L_user); }
static inline int32_t mix(int32_t s, int32_t j) { return (s * 33 + s / 32 + j) % 1048573; }
static int32_t G(int32_t v, int32_t W) { int32_t s = v; for (int32_t j = 0; j < W; j++) s = mix(s, j); return s; }
/* ---- the storm, exactly as harness/tasks4.js stormTrace() ---- */
typedef struct { uint32_t x; int p; int64_t t, end, step, nextTouch; int32_t id; } Gen;
static uint32_t xs(Gen *g) { uint32_t x = g->x; x ^= x << 13; x ^= x >> 17; x ^= x << 5; g->x = x; return x; }
static int64_t stepOf(int p) { return (1000000 * 2 + STORM_RATE[p]) / (2 * STORM_RATE[p]); }  /* Math.round(1e6 / rate) */
static void gen_init(Gen *g) { g->x = 2463534242u; g->p = 0; g->t = 5000; g->end = g->t + STORM_MS[0] * 1000; g->step = stepOf(0); g->id = 0; g->nextTouch = 5000 + (xs(g) % 3000); }
static int gen_next(Gen *g, int64_t *t, int *m, int32_t *a) {
  for (;;) {
    if (g->p >= 6) return 0;
    if (g->t >= g->end) { if (++g->p >= 6) return 0; g->end = g->t + STORM_MS[g->p] * 1000; g->step = stepOf(g->p); continue; }
    if (g->nextTouch <= g->t) { *t = g->nextTouch; *m = 1; a[0] = (int32_t)(xs(g) % 1000); a[1] = 0; g->nextTouch += 4000 + (xs(g) % 3000); return 1; }
    *t = g->t; *m = 0; a[0] = g->id++; a[1] = (int32_t)(xs(g) % 1048573); g->t += g->step; return 1;
  }
}
static int64_t arrival(int32_t id) { int64_t t = 5000; int32_t base = 0;
  for (int p = 0; p < 6; p++) { int64_t end = t + STORM_MS[p] * 1000, st = stepOf(p), n = (end - t + st - 1) / st; if (id < base + n) return t + (id - base) * st; t += n * st; base += (int32_t)n; }
  return -1; }
static int phaseOf(int32_t id) { int64_t t = 5000; int32_t base = 0;
  for (int p = 0; p < 6; p++) { int64_t end = t + STORM_MS[p] * 1000, st = stepOf(p), n = (end - t + st - 1) / st; if (id < base + n) return p; t += n * st; base += (int32_t)n; }
  return 5; }
#define MAXS 17000
static int32_t sv[MAXS]; static uint8_t seen[MAXS]; static int32_t tt[600], tx[600]; static int n_s, n_t;
static int32_t pre[6001];
/* ---- one run ---- */
static void core1_entry(void) { if (P->core1) P->core1(); else for (;;) P->adv(1, (int64_t)(time_us_64() - t0)); }
static inline int64_t now_us(void) { return (int64_t)(time_us_64() - t0); }
static void deliver(int m, const int32_t *a, int64_t t) {
  if (P->post) { while (now_us() < t) P->adv(0, now_us()); P->post(m, a, t); P->adv(0, now_us()); }
  else { while (now_us() < t) { } P->handle(m, a, (int32_t)(t / 1000)); }
}
static void run(Res *R) {
  memset(R, 0, sizeof *R); n_log = 0; if (P->reset) P->reset();
  t0 = time_us_64() + 50000; multicore_launch_core1(core1_entry);
  int64_t last = 0; int want_n = 0;
  if (P->task == 4) { Gen g; gen_init(&g); int64_t t; int m; int32_t a[2]; n_s = n_t = 0;
    while (gen_next(&g, &t, &m, a)) { if (m == 0) { if (n_s < MAXS) sv[n_s++] = a[1]; } else if (n_t < 600) { tt[n_t] = (int32_t)t; tx[n_t++] = a[0]; } deliver(m, a, t); last = t; } }
  else { const Ev *E = P->task == 1 ? ev_E1 : P->task == 2 ? ev_E2 : ev_E3; int n = P->task == 1 ? N_EV_E1 : P->task == 2 ? N_EV_E2 : N_EV_E3;
    for (int e = 0; e < n; e++) { deliver(E[e].m, E[e].a, E[e].t); last = E[e].t; }
    want_n = P->task == 1 ? N_WANT_E1 : P->task == 3 ? N_WANT_E3 : 0; if (P->task == 2) for (int e = 0; e < n; e++) want_n += E[e].m == 1 ? 2 : 0; }
  int64_t end = last + 300000;
  while (now_us() < end && (P->task == 4 || n_log < want_n)) { if (P->adv) P->adv(0, now_us()); }
  if (P->task != 4) { int64_t e2 = now_us() + 30000; while (now_us() < e2) { if (P->adv) P->adv(0, now_us()); } }
  multicore_reset_core1(); spin_unlock_unsafe(L_user); spin_unlock_unsafe(L_log);
  int n = n_log; R->got = n;
  if (P->task == 1 || P->task == 3) {   /* exact values in order; x0 worst latency, x1 mean, x2 late */
    const Want *W = P->task == 1 ? (P->lang[0] == 'c' ? want_E1_c : want_E1_pulse) : (P->lang[0] == 'c' ? want_E3_c : want_E3_pulse);
    int nw = P->task == 1 ? N_WANT_E1 : N_WANT_E3; int32_t lim = P->task == 1 ? 25000 : 15000; int64_t sum = 0;
    R->want = nw; R->ok = n == nw;
    for (int i = 0; i < nw && i < n; i++) { if (LOG[i].v != W[i].v) { R->ok = 0; break; } int32_t lat = LOG[i].t - W[i].t; if (lat > R->x[0]) R->x[0] = lat; sum += lat; if (lat > lim) R->x[2]++; }
    R->x[1] = nw ? (int32_t)(sum / nw) : 0; if (R->x[2]) R->ok = 0;   /* late counts as a failure */
  } else if (P->task == 2) {             /* pairs n,total: x0 torn, x1 stale, x2 worst answer µs, x3 late (>100 µs), x4 bad pairs */
    pre[0] = 0; int ns = 0; for (int e = 0; e < N_EV_E2; e++) if (ev_E2[e].m == 0 && ns < 6000) { pre[ns + 1] = pre[ns] + G(ev_E2[e].a[0], P->size) % 1000; ns++; }
    int qi = 0, li = 0; R->want = 0; for (int e = 0; e < N_EV_E2; e++) if (ev_E2[e].m == 1) R->want += 2;
    R->ok = n == R->want;
    for (int e = 0; e < N_EV_E2 && li + 1 < n; e++) { if (ev_E2[e].m != 1) continue; int32_t tq = ev_E2[e].t; qi++;
      Log *A = &LOG[li], *B = &LOG[li + 1]; li += 2;
      if (A->a != 0 || B->a != 1 || A->v < 0 || A->v > ns) { R->x[4]++; continue; }
      if (pre[A->v] != B->v) R->x[0]++;
      int need = 0, have = 0; for (int k = 0; k < N_EV_E2; k++) if (ev_E2[k].m == 0) { if (ev_E2[k].t <= tq - 2000) need++; if (ev_E2[k].t <= tq) have++; }
      if (A->v < need || A->v > have) R->x[1]++;
      int32_t lat = B->t - tq; if (lat > R->x[2]) R->x[2] = lat; if (lat > 100) R->x[3]++; }
    if (R->x[0] || R->x[1] || R->x[3] || R->x[4]) R->ok = 0;
  } else {                                /* storm: x0-5 on-time outs per step, x6 late outs, x7 wrong outs, x8 worst ack µs, x9 late acks */
    memset(seen, 0, sizeof seen); int ai = 0; R->want = n_s; R->ok = 1;
    for (int i = 0; i < n; i++) { Log *L = &LOG[i];
      if (L->a == 0) { if (ai >= n_t || L->v != tx[ai]) { R->ok = 0; R->x[7]++; } else { int32_t lat = L->t - tt[ai]; if (lat > R->x[8]) R->x[8] = lat; if (lat > 100) R->x[9]++; } ai++; continue; }
      int32_t low = L->v & 4095, g = L->v >> 12, best = -1;
      for (int32_t id = low; id < n_s; id += 4096) if (!seen[id] && arrival(id) <= L->t && G(sv[id], P->size) % 1000 == g) best = id;
      if (best < 0) { R->x[7]++; continue; }
      seen[best] = 1; if (L->t - arrival(best) > 20000) R->x[6]++; else R->x[phaseOf(best)]++; }
    if (ai != n_t || R->x[6] || R->x[7] || R->x[9]) R->ok = 0;
  }
}
static void print_res(int i, int r, const Res *R) {
  const Prog *Q = &PROGS[i]; const char *tn[] = { "", "E1", "E2", "E3", "E4" };
  printf("R %s %s %s run%d %s %d/%d", Q->lang, Q->model, tn[Q->task], r + 1, R->ok ? "OK" : "FAIL", (int)R->got, (int)R->want);
  if (Q->task == 1 || Q->task == 3) printf(" worst_us=%d mean_us=%d late=%d\n", (int)R->x[0], (int)R->x[1], (int)R->x[2]);
  else if (Q->task == 2) printf(" torn=%d stale=%d worst_answer_us=%d late=%d badpairs=%d\n", (int)R->x[0], (int)R->x[1], (int)R->x[2], (int)R->x[3], (int)R->x[4]);
  else printf(" ontime_per_step=%d,%d,%d,%d,%d,%d late_outs=%d wrong=%d worst_ack_us=%d late_acks=%d\n", (int)R->x[0], (int)R->x[1], (int)R->x[2], (int)R->x[3], (int)R->x[4], (int)R->x[5], (int)R->x[6], (int)R->x[7], (int)R->x[8], (int)R->x[9]);
}
int main(void) {
  stdio_init_all();
  L_user = spin_lock_init(spin_lock_claim_unused(true)); L_log = spin_lock_init(spin_lock_claim_unused(true));
  if (store.magic != MAGIC || store.key != PROGS_KEY || store.next > N_PROGS * RUNS) { memset(&store, 0, sizeof store); store.magic = MAGIC; store.key = PROGS_KEY; }
  sleep_ms(1500);
  if (store.next < N_PROGS * RUNS) {
    int i = store.next / RUNS, r = store.next % RUNS; P = &PROGS[i]; const char *tn[] = { "", "E1", "E2", "E3", "E4" };
    printf("round 4 (%s): run %d of %d: %s %s %s, run %d of %d ...\n", ARCH, store.next + 1, N_PROGS * RUNS, P->lang, P->model, tn[P->task], r + 1, RUNS);
    run(&store.r[i][r]); print_res(i, r, &store.r[i][r]);
    store.next++; sleep_ms(300); watchdog_reboot(0, 0, 0); for (;;) tight_loop_contents();
  }
  for (int pass = 1;; pass++) {
    printf("=== LLM BENCH ROUND 4 (two cores, %s, 150 MHz, C and Pulse): %d programs x %d runs, printout %d ===\n", ARCH, N_PROGS, RUNS, pass);
    for (int i = 0; i < N_PROGS; i++) for (int r = 0; r < RUNS; r++) print_res(i, r, &store.r[i][r]);
    printf("=== end === (unplug the board to run everything again)\n"); sleep_ms(20000);
  }
}
