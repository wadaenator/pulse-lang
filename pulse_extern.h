/* The passage between a Pulse program and C code of your own: "from: extern" and "to: extern".
   Pulse runs on one core, your C on the other. Neither ever waits for the other:
   - out: a ring that keeps the newest EXT_OUT values; if your C is too slow, the oldest are dropped and counted.
   - in:  a queue of EXT_IN messages per input; when it is full, pulse_give_... returns false. The Pulse side takes
          at most one per every:, so your C cannot break the rate that the compiler checked.
   One writer and one reader per ring, C11 atomics, no locks. Included by the generated program. */
#ifndef PULSE_EXTERN_H
#define PULSE_EXTERN_H
#include <stdatomic.h>
#include <stdbool.h>
#include <stdint.h>
#define EXT_OUT 32u
#define EXT_IN 8u
static struct { atomic_int act; atomic_int v; } ext_out[EXT_OUT];
static atomic_uint ext_out_w; static unsigned ext_out_r, ext_out_lost;
static struct { int32_t a[EXT_IN][4]; atomic_uint w, r; } ext_in[N_INPUT > 0 ? N_INPUT : 1];
static void pulse_extern_call(int act, int32_t v);   /* generated: calls your pulse_out_... */

/* Pulse side */
static inline void ext_push(int act, int32_t v) {
  unsigned w = atomic_load_explicit(&ext_out_w, memory_order_relaxed);
  atomic_store_explicit(&ext_out[w % EXT_OUT].act, act, memory_order_release); atomic_store_explicit(&ext_out[w % EXT_OUT].v, v, memory_order_release);
  atomic_store_explicit(&ext_out_w, w + 1, memory_order_release);
}
static inline bool ext_take(int input, int32_t a[4]) {
  unsigned r = atomic_load_explicit(&ext_in[input].r, memory_order_relaxed);
  if (r == atomic_load_explicit(&ext_in[input].w, memory_order_acquire)) return false;
  for (int i = 0; i < 4; i++) a[i] = ext_in[input].a[r % EXT_IN][i];
  atomic_store_explicit(&ext_in[input].r, r + 1, memory_order_release); return true;
}
/* C side */
bool pulse_give(int input, int32_t a, int32_t b, int32_t c, int32_t d) {
  unsigned w = atomic_load_explicit(&ext_in[input].w, memory_order_relaxed);
  if (w - atomic_load_explicit(&ext_in[input].r, memory_order_acquire) >= EXT_IN) return false;
  int32_t *s = ext_in[input].a[w % EXT_IN]; s[0] = a; s[1] = b; s[2] = c; s[3] = d;
  atomic_store_explicit(&ext_in[input].w, w + 1, memory_order_release); return true;
}
uint32_t pulse_out_lost(void) { return ext_out_lost; }
/* Hands the waiting values to your functions, oldest first. A slot counts only if the writer cannot have reached it
   while it was read, so at most EXT_OUT - 1 values wait. */
static inline void ext_deliver(void) {
  for (unsigned k = 0; k < EXT_OUT; k++) {
    unsigned w = atomic_load_explicit(&ext_out_w, memory_order_acquire); if (ext_out_r == w) return;
    if (w - ext_out_r >= EXT_OUT) { unsigned n = w - ext_out_r - (EXT_OUT - 1); ext_out_lost += n; ext_out_r += n; }
    int act = atomic_load_explicit(&ext_out[ext_out_r % EXT_OUT].act, memory_order_acquire), v = atomic_load_explicit(&ext_out[ext_out_r % EXT_OUT].v, memory_order_acquire);
    if (atomic_load_explicit(&ext_out_w, memory_order_acquire) - ext_out_r >= EXT_OUT) continue;
    ext_out_r++; pulse_extern_call(act, v);
  }
}
#endif
