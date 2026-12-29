/* One timing suite, compiled once per program, flag set and mode. All symbols are private to this file.
   IRQ_ON: leave interrupts on while timing. COLD: empty the flash cache before every run. */
#include "hardware/sync.h"
#include "hardware/xip_cache.h"
#include "cycles.h"
#define CAT2(a, b) a##b
#define CAT(a, b) CAT2(a, b)
#define table CAT(table_, SUITE)
#define box_size CAT(box_size_, SUITE)
#include PROG
static uint32_t x;
static uint32_t rnd(void) { x ^= x << 13; x ^= x >> 17; x ^= x << 5; return x; }
static i32 pick(void) { return (rnd() & 1) ? (i32)(rnd() % 200) - 50 : LIT[rnd() % N_LIT]; }
static Res res[N_HANDLER];
int CAT(suite_, SUITE)(Res **out, uint32_t over, uint32_t seed, int runs) {
  x = seed | 1;
  for (int h = 0; h < N_HANDLER; h++) {
    Res *r = &res[h]; if (!r->name) { r->name = table[h].name; r->lo = ~0u; r->bound = table[h].steps; }
    for (int k = 0; k < runs; k++) {
      i32 a[4] = { pick(), pick(), pick(), pick() }; NOW += (i32)(rnd() % 4000); S = 5;
#ifdef COLD
      xip_cache_invalidate_all();
#endif
#ifdef IRQ_ON
      void (*fn)(const i32 *) = table[h].run; __asm volatile("" ::: "memory");
      uint32_t c0 = cycles(); fn(a); uint32_t d = cycles() - c0 - over;
#else
      void (*fn)(const i32 *) = table[h].run; __asm volatile("" ::: "memory");
      uint32_t s = save_and_disable_interrupts(), c0 = cycles(); fn(a); uint32_t d = cycles() - c0 - over; restore_interrupts(s);
#endif
      observe();
      if (d < r->lo) r->lo = d; if (d > r->hi) { r->hi = d; r->shi = S; }
    }
  }
  *out = res; return N_HANDLER;
}
