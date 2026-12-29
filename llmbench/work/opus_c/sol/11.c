#include "bench.h"
static int32_t buf[32];
static int32_t total = 0, pos = 0, phase = 0;
void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg == MSG_SAMPLE) {
        buf[pos] = a[0]; pos = (pos + 1) & 31;
        if (total < 32) total++;
        phase++;
        if (phase == 16) {
            phase = 0;
            int32_t m = buf[(pos - 1) & 31];
            for (int k = 1; k < total; k++) {
                int32_t v = buf[(pos - 1 - k) & 31];
                if (v > m) m = v;
            }
            act(ACT_MAX, m);
        }
    }
}
