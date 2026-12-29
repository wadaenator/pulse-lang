/* One cat: the generated brain plus its own scheduler. Built once per cat with CAT_ADVANCE, CAT_PUT set to
   unique names, so every cat has its own state, mailboxes and queues (everything here is static). */
#include "brain.gen.c"
extern volatile uint32_t scale_acts;
#define PULSE_ACT(t, act, v) do { (void)(t); (void)(act); (void)(v); scale_acts++; } while (0)
#define PULSE_BEGIN() do { } while (0)
#define PULSE_END(h) do { } while (0)
#include "pulse_sched.h"
void CAT_ADVANCE(int64_t t) { advance(t); }
void CAT_PUT(int h, const int32_t *a, int64_t t) { put(h, a, t); }
long CAT_LATE(void) { return late_n; }
long CAT_DROP(void) { return drop_n; }
