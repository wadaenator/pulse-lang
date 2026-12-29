#include "bench.h"

#define W 32

static int32_t buf[W];
static int32_t n = 0;      /* samples seen so far */
static int32_t pos = 0;    /* next write index */

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg == MSG_SAMPLE) {
        buf[pos] = a[0];
        pos = (pos + 1) % W;
        n = n + 1;
        if (n % 16 == 0) {
            int32_t cnt = n < W ? n : W;
            int32_t best = buf[(pos + W - 1) % W];
            int32_t j;
            for (j = 1; j < cnt; j++) {
                int32_t v = buf[(pos + W - 1 - j) % W];
                if (v > best) best = v;
            }
            act(ACT_MAX, best);
        }
    }
}
