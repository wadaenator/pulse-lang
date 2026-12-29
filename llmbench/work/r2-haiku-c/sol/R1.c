#include "bench.h"

/* Pressure alarm: hysteresis on consecutive readings. */
static int32_t hi_run = 0;   /* consecutive readings > 800 (capped at 5) */
static int32_t lo_run = 0;   /* consecutive readings < 700 (capped at 20) */
static int alarm_on = 0;

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg != MSG_PRESSURE) return;
    int32_t p = a[0];

    if (p > 800) {
        if (hi_run < 5) hi_run++;
        lo_run = 0;
    } else if (p < 700) {
        if (lo_run < 20) lo_run++;
        hi_run = 0;
    } else {
        hi_run = 0;
        lo_run = 0;
    }

    if (!alarm_on && hi_run >= 5) {
        alarm_on = 1;
        act(ACT_ALARM, 1);
    } else if (alarm_on && lo_run >= 20) {
        alarm_on = 0;
        act(ACT_ALARM, 0);
    }
}
