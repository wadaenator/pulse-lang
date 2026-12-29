#include "bench.h"

static int32_t run[8];
static int32_t exp_t[8];

void handle(int msg, const int32_t *a, int32_t now) {
    int i;
    if (msg == MSG_START) {
        int32_t id = a[0];
        if (id < 0 || id > 7) return;
        run[id] = 1;
        exp_t[id] = now + a[1];
    } else if (msg == MSG_CANCEL) {
        int32_t id = a[0];
        if (id < 0 || id > 7) return;
        run[id] = 0;
    } else if (msg == MSG_TICK) {
        for (i = 0; i < 8; i++) {
            if (run[i] && exp_t[i] <= now) {
                run[i] = 0;
                act(ACT_EXPIRED, i);
            }
        }
    }
}
