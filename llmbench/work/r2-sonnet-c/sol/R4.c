#include "bench.h"

static int32_t st = 0, len = 0, got = 0, sum = 0;

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg != MSG_BYTE) return;
    int32_t b = a[0];
    if (b == 255) { st = 1; return; }
    if (st == 1) {
        if (b < 1 || b > 16) { st = 0; act(ACT_BAD, 0); }
        else { len = b; got = 0; sum = 0; st = 2; }
    } else if (st == 2) {
        sum += b;
        if (++got == len) st = 3;
    } else if (st == 3) {
        st = 0;
        if (b == sum % 255) act(ACT_PACKET, sum);
        else act(ACT_BAD, len);
    }
}
