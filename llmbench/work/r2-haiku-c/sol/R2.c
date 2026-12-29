#include "bench.h"
#include <string.h>

/* Median of the last 9 samples, reported after every 10th sample. */
static int32_t win[9];
static int idx = 0;
static int cnt = 0;

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg != MSG_SAMPLE) return;

    win[idx] = a[0];
    idx = (idx + 1) % 9;

    if (++cnt == 10) {
        cnt = 0;
        int32_t t[9];
        memcpy(t, win, sizeof t);
        /* insertion sort of 9 values */
        for (int i = 1; i < 9; i++) {
            int32_t v = t[i];
            int j = i - 1;
            while (j >= 0 && t[j] > v) {
                t[j + 1] = t[j];
                j--;
            }
            t[j + 1] = v;
        }
        act(ACT_MEDIAN, t[4]);
    }
}
