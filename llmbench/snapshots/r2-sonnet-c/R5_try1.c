#include "bench.h"

static int32_t due[8], running[8];

void handle(int msg, const int32_t *a, int32_t now) {
    if (msg == MSG_START) {
        if (a[0] >= 0 && a[0] < 8) { due[a[0]] = now + a[1]; running[a[0]] = 1; }
    } else if (msg == MSG_CANCEL) {
        if (a[0] >= 0 && a[0] < 8) running[a[0]] = 0;
    } else if (msg == MSG_TICK) {
        for (int i = 0; i < 8; i++) {
            if (running[i] && due[i] <= now) { running[i] = 0; act(ACT_EXPIRED, i); }
        }
    }
}
