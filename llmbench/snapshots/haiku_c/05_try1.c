#include "bench.h"

static int32_t count = 0;
static int64_t sum = 0;

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg == MSG_SAMPLE) {
        sum += a[0];
        count = count + 1;
        if (count == 8) {
            act(ACT_AVG, (int32_t)(sum / 8));
            count = 0;
            sum = 0;
        }
    }
}
