#include "bench.h"

static int32_t buf[9];
static int32_t pos = 0, cnt = 0;

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg != MSG_SAMPLE) return;
    buf[pos] = a[0];
    pos = (pos + 1) % 9;
    cnt++;
    if (cnt == 10) {
        int32_t s[9];
        cnt = 0;
        for (int i = 0; i < 9; i++) {
            int32_t v = buf[i];
            int j = i;
            while (j > 0 && s[j - 1] > v) { s[j] = s[j - 1]; j--; }
            s[j] = v;
        }
        act(ACT_MEDIAN, s[4]);
    }
}
