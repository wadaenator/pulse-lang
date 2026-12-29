/* Host build of the brain wrapper (the device build is brain_rt.c). */
#include <string.h>
#include "brain.h"
volatile uint32_t brain_max_cycles[8], brain_runs[8];
#define PULSE_ACT(t, act, v) world_on_act((t), (act), (v))
#define PULSE_BEGIN() do { } while (0)
#define PULSE_END(h) do { brain_runs[h]++; } while (0)
#include "brain.gen.c"
#ifdef SCHED_SCAN
#include "pulse_sched_scan.h"
#else
#include "pulse_sched.h"
#endif
void brain_post(int h, const int32_t *a, int64_t t) { if (h < 0) return; advance(t); put(h, a, t); }
void brain_advance(int64_t t) { advance(t); }
int brain_handler(const char *name) { for (int h = 0; h < N_HANDLER; h++) if (!strcmp(table[h].name, name)) return h; return -1; }
int brain_handlers(void) { return N_HANDLER; }
const char *brain_name(int h) { return table[h].name; }
long brain_late(void) { return late_n; }
long brain_dropped(void) { return drop_n; }
