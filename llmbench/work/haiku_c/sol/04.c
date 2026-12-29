#include "bench.h"

static int32_t last = 0;
static int32_t alarm_on = 0;

void handle(int msg, const int32_t *a, int32_t now) {
    (void)a;
    if (msg == MSG_BEAT) {
        last = now;
        if (alarm_on) {
            alarm_on = 0;
            act(ACT_ALARM, 0);
        }
    } else if (msg == MSG_TICK) {
        if (!alarm_on && now - last >= 50) {
            alarm_on = 1;
            act(ACT_ALARM, 1);
        }
    }
}
