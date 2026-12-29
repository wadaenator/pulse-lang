#include "bench.h"
static int32_t cnt = 0;
static int64_t sum = 0;
void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg == MSG_SAMPLE) {
        sum += a[0]; cnt++;
        if (cnt == 8) { act(ACT_AVG, (int32_t)(sum / 8)); sum = 0; cnt = 0; }
    }
}
