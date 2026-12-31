/* Runs one Pulse program on a Pico 2: reads its inputs, runs the scheduler, drives its outputs.
   Inputs: timer, pin(0..28), adc(26..28). Outputs: pin(0..28), and log: one line on USB serial per act.
   With extern, C code of your own runs on core 0 (see cat.c): build with -DPROGRAM=cat.pulse -DWITH=cat.c.
   A program on one core runs on core 1, so that USB and printing on core 0 never get in its way. A program that
   uses both cores shares core 0 with USB and printing: there, keep the log short, it is not in the compiler's sums. */
#include <stdio.h>
#include <stdint.h>
#include "pico/stdlib.h"
#include "pico/multicore.h"
#include "hardware/adc.h"
#include "hardware/sync.h"

static spin_lock_t *lk; static uint32_t lk_save;
static inline void hal_lock(void) { uint32_t s = spin_lock_blocking(lk); lk_save = s; }
static inline void hal_unlock(void) { uint32_t s = lk_save; spin_unlock(lk, s); }
static void out(int act, int32_t v);
#define PULSE_REALTIME
#define PULSE_ACT(t, act, v) out((act), (v))
#define PULSE_BEGIN() do { } while (0)
#define PULSE_END(h) do { } while (0)
#define PULSE_LOCK() hal_lock()
#define PULSE_UNLOCK() hal_unlock()
#define PULSE_NOW() ((int64_t)time_us_64())
#include "program.gen.c"
#ifndef N_INPUT
#error "This program has no input lines, so nothing would ever happen. Add one, such as: input {:tick}, from: timer, every: 100.ms"
#endif
#if defined(PULSE_HAS_EXTERN) && !defined(WITH_C)
#error "This program uses extern: name the C file beside it, such as -DWITH=cat.c"
#endif
__attribute__((weak)) void setup(void) { }
__attribute__((weak)) void loop(void) { }
#if N_CORES == 2
#include "pulse_sched_mc.h"
#define GIVE(h, a, t) put_from(0, (h), (a), (t))
#define STEP0() advance_core(0, PULSE_NOW())
#else
#include "pulse_sched.h"
#define GIVE(h, a, t) put((h), (a), (t))
#define STEP0() advance(PULSE_NOW())
#endif

/* acts to the log wait in a small ring, one per core, until core 0 prints them */
#define LOGN 64
static struct { int act; int32_t v; } ring[2][LOGN]; static volatile uint32_t lw[2], lr[2], lost[2];
static void out(int act, int32_t v) {
  const PulseOutput *O = &pulse_outputs[act];
  if (O->dev == PIO_PIN) { gpio_put(O->n, O->active_low ? !v : !!v); return; }
#ifdef PULSE_HAS_EXTERN
  if (O->dev == PIO_EXTERN) { ext_push(act, v); return; }
#endif
  if (O->dev != PIO_LOG) return;
  uint c = get_core_num(), w = lw[c]; if (w - lr[c] >= LOGN) { lost[c]++; return; }
  ring[c][w % LOGN].act = act; ring[c][w % LOGN].v = v; __dmb(); lw[c] = w + 1;
}
static void print_one(void) {
  for (int c = 0; c < 2; c++) {
    if (lr[c] != lw[c]) { __dmb(); uint32_t r = lr[c]; int a = ring[c][r % LOGN].act; int32_t v = ring[c][r % LOGN].v; __dmb(); lr[c] = r + 1; printf("%s %ld\n", pulse_outputs[a].name, (long)v); return; }
    static uint32_t told[2]; if (lost[c] != told[c]) { printf("(%lu log lines lost: the program logs faster than USB can send)\n", (unsigned long)(lost[c] - told[c])); told[c] = lost[c]; }
  }
}

static int64_t due[N_INPUT > 0 ? N_INPUT : 1]; static int seen[N_INPUT > 0 ? N_INPUT : 1];
static void init_devices(void) {
  for (unsigned a = 0; a < sizeof pulse_outputs / sizeof pulse_outputs[0]; a++) { const PulseOutput *O = &pulse_outputs[a]; if (O->dev == PIO_PIN) { gpio_init(O->n); gpio_put(O->n, O->active_low); gpio_set_dir(O->n, GPIO_OUT); } }
  for (int i = 0; i < N_INPUT; i++) { const PulseInput *I = &pulse_inputs[i]; seen[i] = -1;
    if (I->dev == PIO_PIN) { gpio_init(I->n); gpio_set_dir(I->n, GPIO_IN); if (I->active_low) gpio_pull_up(I->n); else gpio_pull_down(I->n); }
    if (I->dev == PIO_ADC) { static bool on; if (!on) { adc_init(); on = true; } adc_gpio_init(I->n); } }
}
/* Read each input at its own interval: at most one message per input per interval. A pin only reports changes. */
static void read_inputs(int64_t now) {
  for (int i = 0; i < N_INPUT; i++) { const PulseInput *I = &pulse_inputs[i]; if (now < due[i]) continue;
#ifdef PULSE_HAS_EXTERN
    if (I->dev == PIO_EXTERN) { i32 e[4]; if (ext_take(i, e)) { due[i] = now + I->period_us; GIVE(I->handler, e, now); } continue; }   /* at once, but never closer together than every: */
#endif
    due[i] += I->period_us; if (due[i] <= now) due[i] = now + I->period_us;
    i32 a[4] = { 0, 0, 0, 0 }; bool give = I->dev == PIO_TIMER;
    if (I->dev == PIO_PIN) { int l = gpio_get(I->n); if (I->active_low) l = !l; give = l != seen[i]; seen[i] = l; a[0] = l; }
    if (I->dev == PIO_ADC) { adc_select_input(I->n - 26); a[0] = adc_read(); give = true; }
    if (give) GIVE(I->handler, a, now); }
}
static void program(void) { for (int i = 0; i < N_INPUT; i++) due[i] = PULSE_NOW(); for (;;) { read_inputs(PULSE_NOW()); STEP0(); } }
#if N_CORES == 2
static void second(void) { for (;;) advance_core(1, PULSE_NOW()); }
#endif

int main(void) {
  stdio_init_all(); lk = spin_lock_init(spin_lock_claim_unused(true)); sched_reset(); init_devices(); setup(); sleep_ms(2000);
  printf("Pulse is running\n");
#if N_CORES == 2
  (void)program; multicore_launch_core1(second); for (int i = 0; i < N_INPUT; i++) due[i] = PULSE_NOW();
  for (;;) { read_inputs(PULSE_NOW()); STEP0(); print_one(); }
#else
  (void)hal_lock; (void)hal_unlock; multicore_launch_core1(program);
  for (;;) { print_one();
#ifdef PULSE_HAS_EXTERN
    ext_deliver();
#endif
    loop(); }
#endif
}
