#include "bench.h"

static int32_t buf[9];
static int32_t pos = 0;
static int32_t cnt = 0;

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg != MSG_SAMPLE) return;
    buf[pos] = a[0];
    pos = (pos + 1) % 9;
    cnt = (cnt + 1) % 10;
    if (cnt == 0) {
        int32_t t[9];
        int i, j;
        for (i = 0; i < 9; i++) t[i] = buf[i];
        for (i = 1; i < 9; i++) {
            int32_t x = t[i];
            j = i - 1;
            while (j >= 0 && t[j] > x) { t[j + 1] = t[j]; j--; }
            t[j + 1] = x;
        }
        act(ACT_MEDIAN, t[4]);
    }
}
