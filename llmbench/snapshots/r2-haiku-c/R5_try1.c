#include "bench.h"

/* Eight software timers, expiring only on ticks. */
static int32_t expiry[8];
static int running[8];

void handle(int msg, const int32_t *a, int32_t now) {
    if (msg == MSG_START) {
        int id = a[0];
        expiry[id] = now + a[1];
        running[id] = 1;
    } else if (msg == MSG_CANCEL) {
        running[a[0]] = 0;
    } else if (msg == MSG_TICK) {
        for (int i = 0; i < 8; i++) {
            if (running[i] && expiry[i] <= now) {
                running[i] = 0;
                act(ACT_EXPIRED, i);
            }
        }
    }
}
