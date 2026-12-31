/* The C half of cat.pulse: a cat on one line of your serial terminal.
   a, d: walk   w: middle   s: this code sleeps for 2 seconds. Pulse goes on: the longest wait stays at 10 or 11 ms. */
#include <stdio.h>
#include "pico/stdlib.h"
#include "program.gen.h"

static int place = 15, gap, answer; static uint32_t asked; static bool dirty = true;

void pulse_out_place(int32_t v) { place = v; answer = time_us_32() - asked; dirty = true; }
void pulse_out_gap(int32_t v) { gap = v; dirty = true; }

void loop(void) {
  int c = getchar_timeout_us(0);
  if (c == 's') { printf("\r%-90s", "  zzz: the C code sleeps for 2 seconds, Pulse does not"); sleep_ms(2000); dirty = true; }
  else if (c >= 0) { asked = time_us_32(); pulse_give_key(c); }
  static uint32_t drawn; if (time_us_32() - drawn > 500000) dirty = true;   /* also for a terminal that opens later */
  if (dirty) { dirty = false; drawn = time_us_32(); printf("\r|%*s=^.^=%*s|  answer %d us, longest wait %d ms   ", place, "", 30 - place, "", answer, gap); }
}
