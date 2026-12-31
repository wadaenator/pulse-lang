/* Round 3 on the board: each two-core solution runs once through its task in real time.
   Core 0 replays the recorded messages at their times; core 1 runs the solution's core-1 part.
   Every action is timed (time_us_64) and matched, per action, to the reference: right values in the right order,
   and the latency from the causing message. Results print every 20 s. */
#include <stdio.h>
#include "pico/stdlib.h"
#include "pico/multicore.h"
#include "hardware/sync.h"
#include "progs.h"
#ifdef __riscv
#define ARCH_NAME "RISC-V"
#else
#define ARCH_NAME "Arm"
#endif
static spin_lock_t *L_box, *L_user, *L_log;
static volatile uint64_t t0;
static uint32_t inbox[2][16]; static volatile int in_r[2], in_w[2];
#define MAXLOG 4000
static struct { int64_t t; int8_t a; int32_t v; } LOG[MAXLOG]; static volatile int n_log;
static volatile const Prog *cur; static volatile int stop1;
uint32_t bench_time_us(void) { return (uint32_t)(time_us_64() - t0); }
void act(int a, int32_t v) { uint32_t s = spin_lock_blocking(L_log); int n = n_log; if (n < MAXLOG) { LOG[n].t = (int64_t)(time_us_64() - t0); LOG[n].a = (int8_t)a; LOG[n].v = v; n_log = n + 1; } spin_unlock(L_log, s); }
void bench_lock(void) { spin_lock_unsafe_blocking(L_user); } void bench_unlock(void) { spin_unlock_unsafe(L_user); }
void bench_send(uint32_t v) { int o = 1 - (int)get_core_num(); for (;;) { uint32_t s = spin_lock_blocking(L_box); if ((in_w[o] + 1) % 16 != in_r[o]) { inbox[o][in_w[o]] = v; in_w[o] = (in_w[o] + 1) % 16; spin_unlock(L_box, s); return; } spin_unlock(L_box, s); } }
int bench_recv(uint32_t *v) { int me = (int)get_core_num(), r = 0; uint32_t s = spin_lock_blocking(L_box); if (in_r[me] != in_w[me]) { *v = inbox[me][in_r[me]]; in_r[me] = (in_r[me] + 1) % 16; r = 1; } spin_unlock(L_box, s); return r; }
static void core1_entry(void) {
  const Prog *P = (const Prog *)cur;
  if (P->core1) P->core1();
  else while (!stop1) P->adv(1, (int64_t)(time_us_64() - t0));
  for (;;) tight_loop_contents();
}
/* core 1 may be stopped while it holds a lock; release them all (core 0 holds none here) */
static void free_locks(void) { spin_unlock_unsafe(L_box); spin_unlock_unsafe(L_user); spin_unlock_unsafe(L_log); }
typedef struct { int ok, got, want, late[4]; int64_t worst[4]; uint64_t sum_lat[4]; int n_lat[4]; } Res;
static Res res[N_PROGS];
static void run(int i) {
  const Prog *P = &PROGS[i]; Res *R = &res[i];
  multicore_reset_core1(); free_locks(); stop1 = 0; n_log = 0; in_r[0] = in_w[0] = in_r[1] = in_w[1] = 0; cur = P;
  if (P->reset) P->reset();
  sleep_ms(20);
  t0 = time_us_64() + 50000; multicore_launch_core1(core1_entry);
  for (int e = 0; e < P->n_ev; e++) {
    const Ev *E = &P->ev[e];
    if (P->post) { while ((int64_t)(time_us_64() - t0) < E->t) P->adv(0, (int64_t)(time_us_64() - t0)); P->post(E->m, E->a, E->t); P->adv(0, (int64_t)(time_us_64() - t0)); }
    else { while ((int64_t)(time_us_64() - t0) < E->t) { } P->handle(E->m, E->a, (int32_t)(E->t / 1000)); }
  }
  int64_t end = P->ev[P->n_ev - 1].t + 300000;
  while ((int64_t)(time_us_64() - t0) < end && n_log < P->n_want) { if (P->adv) P->adv(0, (int64_t)(time_us_64() - t0)); }
  stop1 = 1; sleep_ms(5); multicore_reset_core1(); free_locks();
  /* match per action, in order */
  R->got = n_log; R->want = P->n_want; R->ok = 1;
  for (int a = 0; a < P->n_acts; a++) {
    int gi = 0; R->worst[a] = 0; R->late[a] = 0; R->sum_lat[a] = 0; R->n_lat[a] = 0;
    for (int w = 0; w < P->n_want; w++) { if (P->want[w].act != a) continue;
      while (gi < n_log && LOG[gi].a != a) gi++;
      if (gi >= n_log || LOG[gi].v != P->want[w].v) { R->ok = 0; break; }
      int64_t lat = LOG[gi].t - P->want[w].t; if (lat > R->worst[a]) R->worst[a] = lat; R->sum_lat[a] += lat > 0 ? lat : 0; R->n_lat[a]++;
      if (lat > P->lim[a]) R->late[a]++;
      gi++; }
  }
  if (n_log != P->n_want) R->ok = 0;
}
int main(void) {
  stdio_init_all();
  L_box = spin_lock_init(spin_lock_claim_unused(true)); L_user = spin_lock_init(spin_lock_claim_unused(true)); L_log = spin_lock_init(spin_lock_claim_unused(true));
  sleep_ms(3000);
  for (int k = 0; k < 3; k++) { printf("round 3 bench: %d programs, about %d s; starting in %d s\n", N_PROGS, N_PROGS * 4, 3 - k); sleep_ms(1000); }
  for (int i = 0; i < N_PROGS; i++) { printf("program %d of %d: %s %s %s ... ", i + 1, N_PROGS, PROGS[i].lang, PROGS[i].model, PROGS[i].task); run(i); printf("%d/%d actions\n", res[i].got, res[i].want); }
  for (int pass = 1;; pass++) {
    printf("=== LLM BENCH ROUND 3 AGAIN, EARLY RELEASE (two cores, %s, 150 MHz, C and Pulse): %d programs, printout %d ===\n", ARCH_NAME, N_PROGS, pass);
    printf("lang model task acts/wanted values worst_us_by_action mean_us_by_action late_by_action\n");
    for (int i = 0; i < N_PROGS; i++) { const Prog *P = &PROGS[i]; Res *R = &res[i];
      printf("R %s %s %s %d/%d %s", P->lang, P->model, P->task, R->got, R->want, R->ok ? "OK" : "WRONG");
      for (int a = 0; a < P->n_acts; a++) printf(" %lld", (long long)R->worst[a]);
      for (int a = 0; a < P->n_acts; a++) printf(" %.1f", R->n_lat[a] ? (double)R->sum_lat[a] / R->n_lat[a] : 0.0);
      for (int a = 0; a < P->n_acts; a++) printf(" %d", R->late[a]);
      printf("\n"); }
    printf("=== end ===\n"); sleep_ms(20000);
  }
}
