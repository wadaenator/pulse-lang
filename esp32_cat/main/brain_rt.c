/* Runs from IRAM (linker.lf). Includes the generated brain and the scheduler, and times every handler with CCOUNT. */
#include <string.h>
#include "esp_cpu.h"
#include "brain.h"
#include "brain.gen.c"
volatile uint32_t brain_max_cycles[8], brain_runs[8];
static uint32_t c_pre, c_post;
#define PULSE_ACT(t, act, v) world_on_act((t), (act), (v))
#define PULSE_BEGIN() do { } while (0)
#define PULSE_PRE() do { c_pre = esp_cpu_get_cycle_count(); } while (0)
#define PULSE_POST() do { c_post = esp_cpu_get_cycle_count(); } while (0)
#define PULSE_END(h) do { uint32_t d_ = c_post - c_pre; if (d_ > brain_max_cycles[h]) brain_max_cycles[h] = d_; brain_runs[h]++; } while (0)
#include "pulse_sched.h"
void brain_post(int h, const int32_t *a, int64_t t) { if (h < 0) return; advance(t); put(h, a, t); }
void brain_advance(int64_t t) { advance(t); }
int brain_handler(const char *name) { for (int h = 0; h < N_HANDLER; h++) if (!strcmp(table[h].name, name)) return h; return -1; }
int brain_handlers(void) { return N_HANDLER; }
const char *brain_name(int h) { return table[h].name; }
long brain_late(void) { return late_n; }
long brain_dropped(void) { return drop_n; }
void brain_reset(void) { n_q = 0; memset(count, 0, sizeof count); busy = 0; clk = 0; job_end = 0; n_out = 0; seq = 0; late_n = drop_n = 0; }
